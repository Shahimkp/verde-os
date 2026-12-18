// Supabase Edge Function: send-push
// Sends Web Push notifications (VAPID) to subscribed desktop & mobile devices even when the app is closed.
// Required Secrets:
//   VAPID_PUBLIC_KEY
//   VAPID_PRIVATE_KEY
//   VAPID_SUBJECT (e.g. "mailto:info@verdelabs.in")

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import webpush from "npm:web-push@3.6.7";

const FIRESTORE_COLLECTION_URL =
  "https://firestore.googleapis.com/v1/projects/verde-os/databases/(default)/documents/push_subscriptions";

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

async function hashEndpoint(endpoint: string): Promise<string> {
  const bytes = new TextEncoder().encode(endpoint);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function toFirestoreFields(sub: Record<string, string>) {
  const fields: Record<string, { stringValue: string }> = {};
  for (const [k, v] of Object.entries(sub)) {
    fields[k] = { stringValue: String(v || "") };
  }
  return { fields };
}

function fromFirestoreDoc(doc: { name?: string; fields?: Record<string, { stringValue?: string }> }) {
  const f = doc.fields || {};
  return {
    docId: doc.name ? doc.name.split("/").pop() || "" : "",
    empId: f.empId?.stringValue || "",
    userId: f.userId?.stringValue || "",
    email: f.email?.stringValue || "",
    empName: f.empName?.stringValue || "",
    deviceLabel: f.deviceLabel?.stringValue || "",
    platform: f.platform?.stringValue || "",
    endpoint: f.endpoint?.stringValue || "",
    p256dh: f.p256dh?.stringValue || "",
    auth: f.auth?.stringValue || "",
    updatedAt: f.updatedAt?.stringValue || "",
  };
}

async function listAllSubscriptions() {
  const docs: ReturnType<typeof fromFirestoreDoc>[] = [];
  let pageToken = "";
  for (let i = 0; i < 5; i++) {
    const url = `${FIRESTORE_COLLECTION_URL}?pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
    const res = await fetch(url);
    if (!res.ok) break;
    const json = await res.json().catch(() => ({}));
    if (Array.isArray(json.documents)) {
      for (const d of json.documents) {
        const parsed = fromFirestoreDoc(d);
        if (parsed.endpoint && parsed.p256dh && parsed.auth) {
          docs.push(parsed);
        }
      }
    }
    if (!json.nextPageToken) break;
    pageToken = json.nextPageToken;
  }
  return docs;
}

async function saveSubscription(data: Record<string, unknown>) {
  const sub = (data.subscription || {}) as Record<string, unknown>;
  const keys = (sub.keys || {}) as Record<string, string>;
  const endpoint = String(sub.endpoint || data.endpoint || "").trim();
  const p256dh = String(keys.p256dh || data.p256dh || "").trim();
  const auth = String(keys.auth || data.auth || "").trim();
  if (!endpoint || !p256dh || !auth) {
    throw new Error("Invalid Web Push subscription payload (missing endpoint/keys).");
  }

  const docId = await hashEndpoint(endpoint);
  const record = {
    empId: String(data.empId || "").trim(),
    userId: String(data.userId || "").trim(),
    email: String(data.email || "").trim().toLowerCase(),
    empName: String(data.empName || "").trim(),
    deviceLabel: String(data.deviceLabel || "").trim(),
    platform: String(data.platform || "").trim(),
    endpoint,
    p256dh,
    auth,
    updatedAt: new Date().toISOString(),
  };

  const res = await fetch(`${FIRESTORE_COLLECTION_URL}/${encodeURIComponent(docId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toFirestoreFields(record)),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Failed to persist push subscription (${res.status}): ${errText}`);
  }
  return docId;
}

async function deleteSubscriptionByDocId(docId: string) {
  if (!docId) return;
  await fetch(`${FIRESTORE_COLLECTION_URL}/${encodeURIComponent(docId)}`, {
    method: "DELETE",
  }).catch(() => {});
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const vapidPublic = (Deno.env.get("VAPID_PUBLIC_KEY") || "").trim();
    const vapidPrivate = (Deno.env.get("VAPID_PRIVATE_KEY") || "").trim();
    const vapidSubject = (Deno.env.get("VAPID_SUBJECT") || "mailto:info@verdelabs.in").trim();
    const payload = await req.json().catch(() => ({}));
    const action = String(payload.action || "send").toLowerCase();

    if (action === "health") {
      const subs = await listAllSubscriptions();
      return jsonResponse({
        ok: true,
        configured: Boolean(vapidPublic && vapidPrivate),
        vapidPublicKey: vapidPublic || null,
        subscriberCount: subs.length,
        devices: subs.map((s) => ({
          empId: s.empId,
          empName: s.empName,
          email: s.email,
          deviceLabel: s.deviceLabel,
          platform: s.platform,
          updatedAt: s.updatedAt,
        })),
      });
    }

    if (action === "subscribe") {
      const docId = await saveSubscription(payload);
      return jsonResponse({ ok: true, id: docId });
    }

    if (action === "unsubscribe") {
      const endpoint = String(payload.endpoint || "").trim();
      if (endpoint) {
        const docId = await hashEndpoint(endpoint);
        await deleteSubscriptionByDocId(docId);
      }
      return jsonResponse({ ok: true });
    }

    if (!vapidPublic || !vapidPrivate) {
      return jsonResponse(
        { ok: false, error: "VAPID keys are not configured in Supabase secrets." },
        500
      );
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

    const title = String(payload.title || "Verde Labs").trim();
    const body = String(payload.body || payload.message || "").trim();
    const url = String(payload.url || "/app/dashboard/index.html").trim();
    const type = String(payload.type || "general").trim();
    const tag = String(payload.tag || `verde-push-${Date.now()}`).trim();
    const includeSelf = Boolean(payload.includeSelf);
    const excludeEndpoint = String(payload.excludeEndpoint || "").trim();
    const excludeEmpId = String(payload.excludeEmpId || "").trim().toLowerCase();
    const rawTargets = Array.isArray(payload.targetEmpIds) ? payload.targetEmpIds : [];
    const targetTokens = rawTargets
      .map((x: unknown) => String(x || "").trim().toLowerCase())
      .filter((x: string) => x && x !== "unassigned");

    const isBroadcast = targetTokens.length === 0 || targetTokens.includes("all");

    const allSubs = await listAllSubscriptions();
    const recipients = allSubs.filter((s) => {
      if (!includeSelf && excludeEndpoint && s.endpoint === excludeEndpoint) {
        return false;
      }
      const subTokens = [s.empId, s.userId, s.email, s.empName]
        .map((x) => String(x || "").trim().toLowerCase())
        .filter(Boolean);

      if (!includeSelf && isBroadcast && excludeEmpId && subTokens.includes(excludeEmpId)) {
        return false;
      }
      if (!isBroadcast) {
        const matched = targetTokens.some((t) => subTokens.includes(t));
        if (!matched) return false;
      }
      return true;
    });

    const pushMessage = JSON.stringify({
      title,
      body,
      message: body,
      url,
      type,
      tag,
    });

    let sent = 0;
    let removed = 0;
    const errors: string[] = [];

    await Promise.all(
      recipients.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            pushMessage,
            { TTL: 86400, urgency: "high" }
          );
          sent++;
        } catch (err: unknown) {
          const e = err as { statusCode?: number; message?: string };
          if (e && (e.statusCode === 404 || e.statusCode === 410)) {
            removed++;
            await deleteSubscriptionByDocId(sub.docId);
          } else {
            errors.push(`${sub.empName || sub.docId}: ${e?.message || String(err)}`);
          }
        }
      })
    );

    return jsonResponse({
      ok: true,
      totalSubscribers: allSubs.length,
      targeted: recipients.length,
      sent,
      removed,
      deliveredDevices: recipients.map((r) => r.deviceLabel || r.platform || "Device"),
      errors: errors.slice(0, 5),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return jsonResponse({ ok: false, error: msg }, 500);
  }
});
