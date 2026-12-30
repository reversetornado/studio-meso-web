import webpush from "web-push";
import { who, ours, no, boss } from "../server/who.js";
import { sub, ring } from "../server/push.js";
export default async function (req, res) {
  if (req.method === "GET") return res.json({ key: process.env.PUSH_PUBLIC_KEY || "" });        // meant to be public
  if (req.method !== "POST" || !ours(req)) return no(res, 405, "no");
  const u = await who(req); if (!u) return no(res, 401, "signed_out");
  if (!process.env.PUSH_PUBLIC_KEY || !process.env.PUSH_PRIVATE_KEY) return no(res, 503, "not_set");
  const db = boss(), { save, id } = req.body || {}, run = async (f, a) => { const { data, error } = await db.rpc(f, a); if (error) throw error; return data };
  try {
    if (save) { const s = sub(save); if (!s) return no(res, 400, "bad_address"); await run("os_push_save", { u: u.uid, s }); return res.json({ ok: 1 }) }
    if (typeof id !== "string" || id.length > 40) return no(res, 400, "no");
    webpush.setVapidDetails(process.env.PUSH_CONTACT || "https://" + req.headers.host, process.env.PUSH_PUBLIC_KEY, process.env.PUSH_PRIVATE_KEY);
    const n = await ring(await run("os_push_for", { u: u.uid, i: id }) || [], (s, b) => webpush.sendNotification(s, b, { TTL: 86400, urgency: "high", timeout: 8000 }), e => run("os_push_drop", { e }));
    res.json({ sent: n });
  } catch (e) { console.error("push", e?.code || e?.message); no(res, 502, "server_error") }
}
