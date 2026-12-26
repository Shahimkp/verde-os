// Supabase Edge Function: send-cold-mail
// Sends Cold Mail via custom domain SMTP or Gmail SMTP using Supabase Secrets:
//   SMTP_HOST          = optional SMTP host (default: "smtp.gmail.com"; e.g. "smtpout.secureserver.net" for GoDaddy)
//   SMTP_PORT          = optional SMTP port (default: 465)
//   SMTP_USER          = mailbox email address (falls back to GMAIL_USER)
//   SMTP_PASS          = mailbox password / Google App Password (falls back to GMAIL_APP_PASSWORD)
//   SMTP_FROM_NAME     = optional sender display name (falls back to GMAIL_FROM_NAME, default: "Verde Labs")

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import nodemailer from "npm:nodemailer@6.9.15";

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

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Convert an HTML snippet to readable plain text while preserving paragraph breaks. */
function htmlToPlainText(html: string): string {
  return String(html || "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|tr|h[1-6])\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Wrap an HTML body fragment in a clean, minimal HTML email document if needed. */
function wrapHtmlDocument(fragment: string): string {
  if (/<!doctype|<html/i.test(fragment)) return fragment;
  return (
    '<!DOCTYPE html><html><body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Arial,sans-serif;font-size:14px;line-height:1.6;color:#18181b;">' +
    fragment +
    "</body></html>"
  );
}

function resolveImapHost(smtpHost: string): string {
  const envHost = (Deno.env.get("IMAP_HOST") || "").trim();
  if (envHost) return envHost;
  const lower = smtpHost.toLowerCase();
  if (lower === "smtpout.secureserver.net") return "imap.secureserver.net";
  if (lower === "smtp.titan.email") return "imap.titan.email";
  return smtpHost.replace(/^smtp(?:out)?\./i, "imap.");
}

function imapQuote(val: string): string {
  return `"${String(val).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

async function readImapUntil(
  conn: Deno.TlsConn,
  matcher: (buf: string) => boolean,
  timeoutMs = 8000
): Promise<string> {
  const decoder = new TextDecoder();
  let acc = "";
  const buf = new Uint8Array(4096);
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

function pickSentFolder(listOutput: string): string {
  const lines = listOutput.split(/\r?\n/);
  // 1. Prefer special-use \Sent attribute
  for (const line of lines) {
    if (/\\Sent\b/i.test(line)) {
      const m = line.match(/"([^"]+)"\s*$/) || line.match(/([^\s"]+)\s*$/);
      if (m && m[1]) return m[1];
    }
  }
  // 2. Fallback to common Sent folder names
  const candidates = ["[Gmail]/Sent Mail", "Sent", "INBOX.Sent", "Sent Items", "Sent Messages"];
  const found: string[] = [];
  for (const line of lines) {
    if (!line.startsWith("* LIST")) continue;
    const m = line.match(/"([^"]+)"\s*$/) || line.match(/([^\s"]+)\s*$/);
    if (m && m[1]) found.push(m[1]);
  }
  for (const cand of candidates) {
    const hit = found.find((f) => f.toLowerCase() === cand.toLowerCase());
    if (hit) return hit;
  }
  return "Sent";
}

async function appendToImapSent(
  imapHost: string,
  imapPort: number,
  user: string,
  pass: string,
  rawMime: Uint8Array
): Promise<{ saved: boolean; folder?: string; warning?: string }> {
  let conn: Deno.TlsConn | null = null;
  try {
    conn = await Deno.connectTls({ hostname: imapHost, port: imapPort });
    const encoder = new TextEncoder();

    const greeting = await readImapUntil(conn, (s) => /^\* (OK|PREAUTH)/im.test(s));
    if (!greeting) return { saved: false, warning: "No IMAP greeting received." };

    await conn.write(encoder.encode(`A1 LOGIN ${imapQuote(user)} ${imapQuote(pass)}\r\n`));
    const loginRes = await readImapUntil(conn, (s) => /^A1 (OK|NO|BAD)\b/im.test(s));
    if (!/^A1 OK\b/im.test(loginRes)) {
      return { saved: false, warning: "IMAP login failed." };
    }

    await conn.write(encoder.encode('A2 LIST "" "*"\r\n'));
    const listRes = await readImapUntil(conn, (s) => /^A2 (OK|NO|BAD)\b/im.test(s));
    const sentFolder = pickSentFolder(listRes);

    await conn.write(encoder.encode(`A3 APPEND ${imapQuote(sentFolder)} (\\Seen) {${rawMime.byteLength}}\r\n`));
    const contRes = await readImapUntil(conn, (s) => /^\+/m.test(s) || /^A3 (NO|BAD)\b/im.test(s));
    if (!/^\+/m.test(contRes)) {
      return { saved: false, folder: sentFolder, warning: "IMAP server did not accept APPEND continuation." };
    }

    await conn.write(rawMime);
    await conn.write(encoder.encode("\r\n"));
    const appendRes = await readImapUntil(conn, (s) => /^A3 (OK|NO|BAD)\b/im.test(s));
    const saved = /^A3 OK\b/im.test(appendRes);

    await conn.write(encoder.encode("A4 LOGOUT\r\n")).catch(() => {});
    return saved
      ? { saved: true, folder: sentFolder }
      : { saved: false, folder: sentFolder, warning: "IMAP APPEND did not return OK." };
  } catch (err) {
    return { saved: false, warning: err instanceof Error ? err.message : String(err) };
  } finally {
    try { conn?.close(); } catch (_) {}
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const payload = await req.json().catch(() => ({}));
    const smtpUser = (Deno.env.get("SMTP_USER") || Deno.env.get("GMAIL_USER") || "").trim();
    const rawPass = (Deno.env.get("SMTP_PASS") || Deno.env.get("GMAIL_APP_PASSWORD") || "").trim();
    const smtpHost = (Deno.env.get("SMTP_HOST") || "smtp.gmail.com").trim();
    const smtpPort = Number(Deno.env.get("SMTP_PORT") || "465") || 465;
    const smtpSecure = Deno.env.get("SMTP_SECURE")
      ? Deno.env.get("SMTP_SECURE") === "true"
      : smtpPort === 465;
    // Only strip internal spaces for Gmail App Passwords; custom mailbox passwords may keep spaces if intentional
    const smtpPass = smtpHost === "smtp.gmail.com" ? rawPass.replace(/\s+/g, "") : rawPass;
    const defaultFromName = (Deno.env.get("SMTP_FROM_NAME") || Deno.env.get("GMAIL_FROM_NAME") || "Verde Labs").trim();
    const senderDomain = smtpUser.includes("@") ? smtpUser.split("@")[1].toLowerCase() : "";

    if (payload.action === "health") {
      return jsonResponse({
        ok: true,
        configured: Boolean(smtpUser && smtpPass),
        fromEmail: smtpUser ? smtpUser.replace(/(^.).+(@.*$)/, "$1***$2") : null,
        senderDomain,
        isCustomDomain: Boolean(senderDomain && senderDomain !== "gmail.com" && senderDomain !== "googlemail.com"),
        smtpHost,
      });
    }

    if (!smtpUser || !smtpPass) {
      return jsonResponse(
        {
          ok: false,
          code: "GMAIL_NOT_CONFIGURED",
          error: "SMTP secrets (SMTP_USER/SMTP_PASS or GMAIL_USER/GMAIL_APP_PASSWORD) are not set in Supabase Edge Function secrets.",
        },
        400
      );
    }

    const createTransporter = () =>
      nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });

    if (payload.action === "verify") {
      const transporter = createTransporter();
      await transporter.verify();
      return jsonResponse({
        ok: true,
        verified: true,
        smtpHost,
        smtpPort,
        fromEmail: smtpUser.replace(/(^.).+(@.*$)/, "$1***$2"),
      });
    }

    const toEmail = String(payload.toEmail || "").trim();
    const toName = String(payload.toName || "").trim();
    const subject = String(payload.subject || "").trim();
    const bodyHtml = String(payload.bodyHtml || "").trim();
    const bodyText = String(payload.bodyText || "").trim();
    const plainTextOnly = Boolean(payload.plainTextOnly);
    const fromName = String(payload.fromName || defaultFromName).trim();
    const replyTo = String(payload.replyTo || "").trim();
    const inReplyTo = String(payload.inReplyTo || "").trim();
    const references = String(payload.references || "").trim();

    if (!toEmail || !isValidEmail(toEmail)) {
      return jsonResponse({ ok: false, error: "Valid recipient To email is required." }, 400);
    }
    if (!subject) {
      return jsonResponse({ ok: false, error: "Email subject is required." }, 400);
    }
    if (!bodyHtml && !bodyText) {
      return jsonResponse({ ok: false, error: "Email body is required." }, 400);
    }

    const transporter = createTransporter();

    const formattedText = bodyText || htmlToPlainText(bodyHtml);
    const mailOptions: Record<string, unknown> = {
      from: `"${fromName.replace(/"/g, "")}" <${smtpUser}>`,
      to: toName ? `"${toName.replace(/"/g, "")}" <${toEmail}>` : toEmail,
      subject,
      text: formattedText,
      date: new Date(),
      messageId: `<${crypto.randomUUID().replace(/-/g, "")}@${senderDomain || "gmail.com"}>`,
    };
    if (inReplyTo) mailOptions.inReplyTo = inReplyTo;
    if (references) mailOptions.references = references;

    if (replyTo && isValidEmail(replyTo) && replyTo.toLowerCase() !== smtpUser.toLowerCase()) {
      mailOptions.replyTo = replyTo;
    }

    if (!plainTextOnly && bodyHtml) {
      mailOptions.html = wrapHtmlDocument(bodyHtml);
    }

    const info = await transporter.sendMail(mailOptions);

    // Save a copy to the primary mailbox's Sent folder via IMAP APPEND (for non-Gmail SMTP)
    // and also mirror to Gmail's Sent folder if GMAIL_USER / GMAIL_APP_PASSWORD are configured.
    let savedToSent = smtpHost === "smtp.gmail.com";
    let sentFolder = savedToSent ? "Sent" : undefined;
    let imapWarning: string | undefined;

    const gmailArchiveUser = (Deno.env.get("GMAIL_ARCHIVE_USER") || Deno.env.get("GMAIL_USER") || "").trim();
    const gmailArchivePass = (Deno.env.get("GMAIL_ARCHIVE_APP_PASSWORD") || Deno.env.get("GMAIL_APP_PASSWORD") || "").replace(/\s+/g, "").trim();
    const shouldMirrorGmail = Boolean(
      gmailArchiveUser &&
      gmailArchivePass &&
      (smtpHost !== "smtp.gmail.com" || gmailArchiveUser.toLowerCase() !== smtpUser.toLowerCase())
    );
    let savedToGmailSent = smtpHost === "smtp.gmail.com" && !shouldMirrorGmail;
    let gmailSentFolder: string | undefined = savedToGmailSent ? "[Gmail]/Sent Mail" : undefined;
    let gmailWarning: string | undefined;

    if (smtpHost !== "smtp.gmail.com" || shouldMirrorGmail) {
      try {
        const mimeCompiler = nodemailer.createTransport({
          streamTransport: true,
          newline: "crlf",
          buffer: true,
        });
        const compiled = await mimeCompiler.sendMail(mailOptions);
        const rawMime = compiled && compiled.message
          ? (compiled.message instanceof Uint8Array ? compiled.message : new Uint8Array(compiled.message))
          : null;
        if (rawMime) {
          const tasks: Promise<void>[] = [];
          if (smtpHost !== "smtp.gmail.com") {
            const imapHost = resolveImapHost(smtpHost);
            const imapPort = Number(Deno.env.get("IMAP_PORT") || "993") || 993;
            tasks.push(
              appendToImapSent(imapHost, imapPort, smtpUser, smtpPass, rawMime).then((r) => {
                savedToSent = r.saved;
                sentFolder = r.folder;
                imapWarning = r.warning;
              })
            );
          }
          if (shouldMirrorGmail) {
            tasks.push(
              appendToImapSent("imap.gmail.com", 993, gmailArchiveUser, gmailArchivePass, rawMime).then((r) => {
                savedToGmailSent = r.saved;
                gmailSentFolder = r.folder;
                gmailWarning = r.warning;
              })
            );
          }
          const bgTask = Promise.allSettled(tasks);
          // Return immediately after SMTP succeeds while Titan & Gmail Sent archiving finishes in background
          const rt = (globalThis as unknown as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
          if (rt && typeof rt.waitUntil === "function") {
            rt.waitUntil(bgTask);
            savedToSent = smtpHost !== "smtp.gmail.com";
            savedToGmailSent = shouldMirrorGmail;
          } else {
            await bgTask;
          }
        }
      } catch (imapErr) {
        const msg = imapErr instanceof Error ? imapErr.message : String(imapErr);
        if (smtpHost !== "smtp.gmail.com") imapWarning = msg;
        if (shouldMirrorGmail) gmailWarning = msg;
      }
    }

    return jsonResponse({
      ok: true,
      messageId: info.messageId || "",
      from: smtpUser,
      accepted: info.accepted || [toEmail],
      savedToSent,
      sentFolder: sentFolder || null,
      imapWarning: imapWarning || null,
      savedToGmailSent,
      gmailSentFolder: gmailSentFolder || null,
      gmailWarning: gmailWarning || null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return jsonResponse({ ok: false, error: message || "Failed to send email via Gmail SMTP" }, 500);
  }
});
