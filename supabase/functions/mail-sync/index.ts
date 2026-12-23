// Supabase Edge Function: mail-sync
// Reads Inbox / Sent messages from the configured IMAP mailbox (Titan / GoDaddy / Gmail)
// using the same SMTP_HOST / SMTP_USER / SMTP_PASS / IMAP_HOST secrets as send-cold-mail.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function resolveImapHost(smtpHost: string): string {
  const envHost = (Deno.env.get("IMAP_HOST") || "").trim();
  if (envHost) return envHost;
  const lower = smtpHost.toLowerCase();
  if (lower === "smtpout.secureserver.net") return "imap.secureserver.net";
  if (lower === "smtp.titan.email") return "imap.titan.email";
  if (lower === "smtp.gmail.com") return "imap.gmail.com";
  return smtpHost.replace(/^smtp(?:out)?\./i, "imap.");
}

function imapQuote(val: string): string {
  return `"${String(val).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

async function readImapUntil(
  conn: Deno.TlsConn,
  matcher: (buf: string) => boolean,
  timeoutMs = 12000
): Promise<string> {
  const decoder = new TextDecoder();
  let acc = "";
  const buf = new Uint8Array(8192);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const remaining = Math.max(200, deadline - Date.now());
    const readPromise = conn.read(buf);
    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), remaining));
    const n = await Promise.race([readPromise, timeoutPromise]);
    if (n === null) break;
    acc += decoder.decode(buf.subarray(0, n));
    if (matcher(acc)) return acc;
  }
  return acc;
}

function decodeMimeWords(input: string): string {
  if (!input) return "";
  const joined = input.replace(/(\?=)\s+(=\?)/g, "$1$2");
  return joined.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_m, _charset, enc, data) => {
    try {
      if (enc.toUpperCase() === "B") {
        const bin = atob(data.replace(/\s+/g, ""));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder().decode(bytes);
      } else {
        const qp = data.replace(/_/g, " ").replace(/=([0-9A-F]{2})/gi, (_: string, hex: string) =>
          String.fromCharCode(parseInt(hex, 16))
        );
        const bytes = new Uint8Array(qp.length);
        for (let i = 0; i < qp.length; i++) bytes[i] = qp.charCodeAt(i);
        return new TextDecoder().decode(bytes);
      }
    } catch {
      return data;
    }
  });
}

function decodeQuotedPrintable(str: string): string {
  const cleaned = str.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
      bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(cleaned.charCodeAt(i) & 0xff);
    }
  }
  try {
    return new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(bytes));
  } catch {
    return cleaned;
  }
}

function decodeTransferEncoding(body: string, encoding: string): string {
  const enc = (encoding || "").toLowerCase().trim();
  if (enc === "base64") {
    try {
      const bin = atob(body.replace(/\s+/g, ""));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    } catch {
      return body;
    }
  }
  if (enc === "quoted-printable") {
    return decodeQuotedPrintable(body);
  }
  return body;
}

function htmlToPlainText(html: string): string {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|tr|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseHeaders(rawHeaders: string): Record<string, string> {
  const unfolded = rawHeaders.replace(/\r?\n[ \t]+/g, " ");
  const map: Record<string, string> = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = decodeMimeWords(line.slice(idx + 1).trim());
    map[key] = val;
  }
  return map;
}

function extractBodyParts(rawMessage: string): { text: string; html: string } {
  const splitIdx = rawMessage.search(/\r?\n\r?\n/);
  if (splitIdx === -1) return { text: "", html: "" };
  const rawHead = rawMessage.slice(0, splitIdx);
  const rawBody = rawMessage.slice(splitIdx).replace(/^\r?\n\r?\n/, "");
  const headers = parseHeaders(rawHead);
  const ct = (headers["content-type"] || "text/plain").toLowerCase();
  const cte = headers["content-transfer-encoding"] || "";

  const boundaryMatch = (headers["content-type"] || "").match(/boundary="?([^";\r\n]+)"?/i);
  if (ct.includes("multipart/") && boundaryMatch && boundaryMatch[1]) {
    const boundary = boundaryMatch[1];
    const parts = rawBody.split(new RegExp(`--${boundary.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:--)?`));
    let foundText = "";
    let foundHtml = "";
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed || trimmed === "--") continue;
      const sub = extractBodyParts(part.replace(/^\r?\n/, ""));
      if (sub.text && !foundText) foundText = sub.text;
      if (sub.html && !foundHtml) foundHtml = sub.html;
    }
    return {
      text: foundText || (foundHtml ? htmlToPlainText(foundHtml) : ""),
      html: foundHtml,
    };
  }

  const decoded = decodeTransferEncoding(rawBody, cte);
  if (ct.includes("text/html")) {
    return { text: htmlToPlainText(decoded), html: decoded };
  }
  if (ct.includes("text/plain") || !ct.includes("application/")) {
    return { text: decoded.trim(), html: "" };
  }
  return { text: "", html: "" };
}

function parseAddress(raw: string): { name: string; email: string } {
  const str = decodeMimeWords(raw || "").trim();
  const m = str.match(/^(?:"?([^"<]*)"?\s*)?<([^>]+@[^>]+)>/);
  if (m) {
    return {
      name: (m[1] || "").trim() || m[2].split("@")[0],
      email: m[2].trim().toLowerCase(),
    };
  }
  const emailMatch = str.match(/([^\s<>]+@[^\s<>]+)/);
  if (emailMatch) {
    const em = emailMatch[1].toLowerCase();
    return { name: em.split("@")[0], email: em };
  }
  return { name: str, email: "" };
}

async function connectImap(host: string, port: number, user: string, pass: string) {
  const conn = await Deno.connectTls({ hostname: host, port });
  const greeting = await readImapUntil(conn, (s) => /^\* (OK|PREAUTH)/im.test(s), 8000);
  if (!greeting) {
    try { conn.close(); } catch { }
    throw new Error("No IMAP greeting received from " + host);
  }
  const encoder = new TextEncoder();
  await conn.write(encoder.encode(`A1 LOGIN ${imapQuote(user)} ${imapQuote(pass)}\r\n`));
  const loginRes = await readImapUntil(conn, (s) => /^A1 (OK|NO|BAD)\b/im.test(s), 8000);
  if (!/^A1 OK\b/im.test(loginRes)) {
    try { conn.close(); } catch { }
    throw new Error("IMAP login failed for " + user);
  }
  return conn;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "sync").trim();

    const smtpUser = (Deno.env.get("SMTP_USER") || Deno.env.get("GMAIL_USER") || "").trim();
    const rawPass = (Deno.env.get("SMTP_PASS") || Deno.env.get("GMAIL_APP_PASSWORD") || "").trim();
    const smtpHost = (Deno.env.get("SMTP_HOST") || "smtp.gmail.com").trim();
    const smtpPass = smtpHost === "smtp.gmail.com" ? rawPass.replace(/\s+/g, "") : rawPass;
    const imapHost = resolveImapHost(smtpHost);
    const imapPort = Number(Deno.env.get("IMAP_PORT") || "993") || 993;

    if (!smtpUser || !smtpPass) {
      return jsonResponse({ ok: false, error: "Mailbox credentials not configured in Supabase secrets." }, 500);
    }

    if (action === "status") {
      return jsonResponse({
        ok: true,
        mailbox: smtpUser,
        imapHost,
        imapPort,
      });
    }

    const conn = await connectImap(imapHost, imapPort, smtpUser, smtpPass);
    const encoder = new TextEncoder();

    try {
      if (action === "markRead" || action === "star") {
        const uid = Number(body.uid);
        const folder = String(body.folder || "INBOX");
        if (!uid) return jsonResponse({ ok: false, error: "UID required" }, 400);
        await conn.write(encoder.encode(`A2 SELECT ${imapQuote(folder)}\r\n`));
        await readImapUntil(conn, (s) => /^A2 (OK|NO|BAD)\b/im.test(s), 6000);

        const flag = action === "star" ? "\\Flagged" : "\\Seen";
        const op = body.value === false ? "-FLAGS.SILENT" : "+FLAGS.SILENT";
        await conn.write(encoder.encode(`A3 UID STORE ${uid} ${op} (${flag})\r\n`));
        await readImapUntil(conn, (s) => /^A3 (OK|NO|BAD)\b/im.test(s), 6000);
        await conn.write(encoder.encode(`A4 LOGOUT\r\n`));
        return jsonResponse({ ok: true });
      }

      // Default: sync INBOX (latest N messages)
      const folder = String(body.folder || "INBOX");
      const limit = Math.min(50, Math.max(5, Number(body.limit || 25)));

      await conn.write(encoder.encode(`A2 SELECT ${imapQuote(folder)}\r\n`));
      const selRes = await readImapUntil(conn, (s) => /^A2 (OK|NO|BAD)\b/im.test(s), 8000);
      if (!/^A2 OK\b/im.test(selRes)) {
        return jsonResponse({ ok: false, error: `Could not open folder ${folder}` }, 400);
      }

      const existsMatch = selRes.match(/\* (\d+) EXISTS/i);
      const totalExists = existsMatch ? parseInt(existsMatch[1], 10) : 0;
      if (totalExists === 0) {
        await conn.write(encoder.encode(`A3 LOGOUT\r\n`));
        return jsonResponse({ ok: true, mailbox: smtpUser, folder, total: 0, messages: [] });
      }

      const startSeq = Math.max(1, totalExists - limit + 1);
      const seqRange = `${startSeq}:${totalExists}`;

      await conn.write(
        encoder.encode(`A3 FETCH ${seqRange} (UID FLAGS RFC822.SIZE BODY.PEEK[])\r\n`)
      );
      const fetchRaw = await readImapUntil(conn, (s) => /^A3 (OK|NO|BAD)\b/im.test(s), 20000);
      await conn.write(encoder.encode(`A4 LOGOUT\r\n`));

      // Parse each * <seq> FETCH (... {size}\r\n<raw>\r\n)
      const messages: Record<string, unknown>[] = [];
      const fetchStartRe = /\* (\d+) FETCH \(([^\r\n]*?)\{(\d+)\}\r?\n/g;
      let match: RegExpExecArray | null;
      while ((match = fetchStartRe.exec(fetchRaw)) !== null) {
        const meta = match[2];
        const literalLen = parseInt(match[3], 10);
        const contentStart = match.index + match[0].length;
        const rawEmail = fetchRaw.slice(contentStart, contentStart + literalLen);

        const uidMatch = meta.match(/UID (\d+)/i);
        const uid = uidMatch ? parseInt(uidMatch[1], 10) : 0;
        const flagsMatch = meta.match(/FLAGS \(([^)]*)\)/i);
        const flags = flagsMatch ? flagsMatch[1] : "";
        const isRead = /\\Seen/i.test(flags);
        const isStarred = /\\Flagged/i.test(flags);

        const headerEnd = rawEmail.search(/\r?\n\r?\n/);
        const rawHead = headerEnd !== -1 ? rawEmail.slice(0, headerEnd) : rawEmail;
        const headers = parseHeaders(rawHead);
        const parts = extractBodyParts(rawEmail);

        const fromParsed = parseAddress(headers["from"] || "");
        const toParsed = parseAddress(headers["to"] || "");
        const subject = headers["subject"] || "(No Subject)";
        const messageId = headers["message-id"] || "";
        const inReplyTo = headers["in-reply-to"] || "";
        const references = headers["references"] || "";
        let isoDate = "";
        try {
          const dt = new Date(headers["date"] || "");
          if (!isNaN(dt.getTime())) isoDate = dt.toISOString();
        } catch { }
        if (!isoDate) isoDate = new Date().toISOString();

        const lowerFrom = fromParsed.email.toLowerCase();
        const lowerSubj = subject.toLowerCase();
        const isBounce =
          lowerFrom.includes("mailer-daemon") ||
          lowerFrom.includes("postmaster@") ||
          lowerSubj.includes("delivery failure") ||
          lowerSubj.includes("undeliverable") ||
          lowerSubj.includes("mail delivery failed") ||
          lowerSubj.includes("returned mail");

        const normalizedText = parts.text.replace(/\r\n/g, "\n").trim();
        const snippet = normalizedText.replace(/\s+/g, " ").trim().slice(0, 180);

        messages.push({
          id: `MAIL-${folder}-${uid || messageId || crypto.randomUUID()}`,
          uid,
          folder,
          direction: folder.toLowerCase().includes("sent") ? "outbound" : "inbound",
          mailbox: smtpUser,
          messageId,
          inReplyTo,
          references,
          fromName: fromParsed.name,
          fromEmail: fromParsed.email,
          toEmail: toParsed.email || smtpUser,
          subject,
          snippet,
          bodyText: normalizedText.slice(0, 20000),
          bodyHtml: parts.html.slice(0, 35000),
          date: isoDate,
          isRead,
          isStarred,
          isBounce,
          isReply: !isBounce && (Boolean(inReplyTo) || /^re:/i.test(subject.trim())),
        });
      }

      messages.sort((a, b) => String(b.date).localeCompare(String(a.date)));

      return jsonResponse({
        ok: true,
        mailbox: smtpUser,
        imapHost,
        folder,
        total: totalExists,
        messages,
      });
    } finally {
      try { conn.close(); } catch { }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return jsonResponse({ ok: false, error: msg || "Failed to sync mailbox" }, 500);
  }
});
