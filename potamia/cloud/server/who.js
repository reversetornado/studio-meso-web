import { createClient } from "@supabase/supabase-js";
const opt = { auth: { persistSession: false, autoRefreshToken: false } };
export const boss = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, opt);
/* who is asking: the sign in is checked with Supabase on every call */
export async function who(req) {
  const t = (req.headers.authorization || "").replace(/^Bearer /, "") || (/(?:^|; )mw_t=([^;]+)/.exec(req.headers.cookie || "") || [])[1];
  if (!t) return null;
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { ...opt, global: { headers: { Authorization: `Bearer ${t}` } } });
  const { data, error } = await db.auth.getUser(t);
  if (error || !data.user) return null;
  const { data: me } = await db.rpc("os_hello");
  return me ? { uid: data.user.id, me, db, t } : null;
}
/* a call from another website is refused */
export const ours = req => { const o = req.headers.origin; try { return !o || new URL(o).host === req.headers.host } catch { return false } };
export const no = (res, code, error) => res.status(code).json({ error });
