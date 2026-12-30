import { who, ours, no } from "../server/who.js";
export default async function (req, res) {
  if (req.method === "GET") return res.json({ url: process.env.SUPABASE_URL, key: process.env.SUPABASE_ANON_KEY });   // both are meant to be public
  if (req.method !== "POST" || !ours(req)) return no(res, 405, "no");
  const u = await who({ headers: { authorization: req.headers.authorization } });
  res.setHeader("Set-Cookie", `mw_t=${u ? u.t : ""}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${u ? 3600 : 0}`);
  u ? res.json(u.me) : no(res, 401, "signed_out");
}
