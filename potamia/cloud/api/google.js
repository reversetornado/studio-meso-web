import { who, ours, no, boss } from "../server/who.js";
import { lock, unlock } from "../server/lock.js";
import { mail, mime } from "../server/gmail.js";
const G = "https://gmail.googleapis.com/gmail/v1/users/me", C = "https://www.googleapis.com/calendar/v3/calendars/primary/events", have = new Map();
async function key(uid) {
  const h = have.get(uid); if (h && h.till > Date.now()) return h.t;
  const { data } = await boss().rpc("os_google", { u: uid }); if (!data) throw { code: "not_connected" };
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, refresh_token: unlock(data), grant_type: "refresh_token" }) }), j = await r.json();
  if (!j.access_token) throw { code: "not_connected" };
  have.set(uid, { t: j.access_token, till: Date.now() + (j.expires_in - 120) * 1e3 }); return j.access_token;
}
const TOOLS = {
  Gmail: {
    search_threads: async (g, a) => { const l = await g(`${G}/threads?${new URLSearchParams({ q: String(a.query || ""), maxResults: Math.min(50, +a.pageSize || 20) })}`), threads = [];
      for (let i = 0; i < (l.threads || []).length; i += 8) threads.push(...await Promise.all(l.threads.slice(i, i + 8).map(async t => { const x = await g(`${G}/threads/${t.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`); return { id: x.id, messages: (x.messages || []).map(m => mail(m)) } }))); return { threads } },
    get_thread: async (g, a) => { const x = await g(`${G}/threads/${encodeURIComponent(a.threadId)}?format=full`); return { id: x.id, messages: (x.messages || []).map(m => mail(m, 1)) } },
    send_message: (g, a) => post(g, a, `${G}/messages/send`, m => m), create_draft: (g, a) => post(g, a, `${G}/drafts`, message => ({ message }))
  },
  "Google Calendar": {
    list_events: async (g, a) => { const r = await g(`${C}?${new URLSearchParams({ timeMin: a.startTime, timeMax: a.endTime, maxResults: Math.min(250, +a.pageSize || 100), singleEvents: "true", orderBy: "startTime" })}`); return { summary: r.summary, events: (r.items || []).map(e => ({ ...e, conferenceUrl: e.hangoutLink })) } },
    create_event: async (g, a) => { const e = await g(`${C}?${new URLSearchParams({ sendUpdates: a.notificationLevel === "ALL" ? "all" : "none", conferenceDataVersion: "1" })}`, { summary: a.summary, description: a.description, start: { dateTime: a.startTime }, end: { dateTime: a.endTime }, attendees: a.attendees,
      ...(a.overrideReminders ? { reminders: { useDefault: false, overrides: a.overrideReminders } } : {}), ...(a.addGoogleMeetUrl ? { conferenceData: { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } } } : {}) }); return { ...e, conferenceUrl: e.hangoutLink } },
    delete_event: async (g, a) => { await g(`${C}/${encodeURIComponent(a.eventId)}?sendUpdates=${a.notificationLevel === "ALL" ? "all" : "none"}`, null, "DELETE"); return {} }
  }
};
async function post(g, a, url, f) {
  let reply, threadId; if (a.replyThreadId) { const t = await g(`${G}/threads/${encodeURIComponent(a.replyThreadId)}?format=metadata&metadataHeaders=Message-ID`); threadId = t.id; reply = t.messages?.at(-1)?.payload?.headers?.find(h => /^message-id$/i.test(h.name))?.value }
  const r = await g(url, f({ raw: mime(a, reply), ...(threadId ? { threadId } : {}) })); return { id: r.id };
}
export default async function (req, res) {
  if (req.method !== "POST" || !ours(req)) return no(res, 405, "no");
  const u = await who(req); if (!u) return no(res, 401, "signed_out");
  const { server, tool, args = {}, keep } = req.body || {};
  try {
    if (keep) { const { error } = await boss().rpc("os_google", { u: u.uid, t: lock(String(keep)) }); if (error) throw error; have.delete(u.uid); return res.json({ ok: 1 }) }
    const T = Object.hasOwn(TOOLS, server) && Object.hasOwn(TOOLS[server], tool) && TOOLS[server][tool]; if (!T) return no(res, 404, "not_connected");
    const t = await key(u.uid), g = async (url, body, method) => { const r = await fetch(url, { method: method || (body ? "POST" : "GET"), headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); if (!r.ok) throw { code: r.status === 401 || r.status === 403 ? "not_connected" : "server_error", s: r.status }; return r.status === 204 ? {} : r.json() };
    res.json(await T(g, args));
  } catch (e) { console.error("google", tool, e?.code || e?.message, e?.s || ""); no(res, 502, e?.code || "server_error") }
}
