/* Signs a person in, then opens the same OS page they know. The page asks window.claude for its data, mail and AI:
   here those answers come from Supabase and from this server. */
const $ = q => document.querySelector(q), say = (t, b) => { $("#t").textContent = t; $("#b").hidden = !b; if (b) $("#b").textContent = b };
const { url, key } = await (await fetch("/api/session")).json(), sb = supabase.createClient(url, key);
const SC = "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/gmail.compose https://www.googleapis.com/auth/calendar.events";
const go = () => sb.auth.signInWithOAuth({ provider: "google", options: { scopes: SC, redirectTo: location.origin, queryParams: { access_type: "offline", prompt: "consent" } } });
let ses = (await sb.auth.getSession()).data.session;
const api = async (p, body) => { const r = await fetch(p, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${(await sb.auth.getSession()).data.session?.access_token}` }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(j.error || "server_error"), { code: j.error || "server_error" }); return j };
const rpc = async (f, a) => { const { data, error } = await sb.rpc(f, a); if (error) throw Object.assign(Error(error.message), { code: error.code }); return data };

/* the data */
const snap = x => ({ id: x?.id, exists: !!x, data: () => x && ("j" in x.data ? { ...x.data, j: typeof x.data.j === "string" ? x.data.j : JSON.stringify(x.data.j) } : x.data) }), watch = {};
const doc = p => { const [c, i] = p.split("/"); return {
  get: async () => ({ ...snap(await rpc("os_get", { c, i })), id: i }),
  set: v => rpc("os_put", { c, i, v: typeof v.j === "string" && !/^w_(vault|backup)$/.test(c) ? { ...v, j: JSON.parse(v.j) } : v }), delete: () => rpc("os_del", { c, i }) } };
const list = async c => ({ metadata: { fromCache: false }, docs: (await rpc("os_list", { c })).map(snap) });
const later = {}, tell = c => { clearTimeout(later[c]); later[c] = setTimeout(async () => { try { const l = await list(c); (watch[c] || []).forEach(f => f(l)) } catch {} }, 250) };
const db = { doc, collection: c => ({ get: () => list(c), onSnapshot: f => { (watch[c] ??= []).push(f); return () => { watch[c] = watch[c].filter(x => x !== f) } } }) };

const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.onerror = no; r.readAsDataURL(b) });
const kit = {
  db,
  assets: { upload: async f => { const id = crypto.randomUUID(); const { error } = await sb.storage.from("files").upload("up/" + id, f, { contentType: f.type || "application/octet-stream" }); if (error) throw error; return { id, size: f.size } } },
  sample: { limits: async () => ({ webSearch: true, images: { max: 5 } }), json: async (text, o = {}) => (await api("/api/ask", { text, web: !!o.webSearch, images: await Promise.all((o.images || []).map(async b => ({ type: b.type, data: await b64(b) }))) })).json },
  mcp: { callTool: async (server, tool, args) => ({ payload: await api("/api/google", { server, tool, args }) }) }
};

async function open_() {
  let me; try { me = await api("/api/session", {}) } catch { say("This Google account is not in the studio list yet. Ask an admin to add your email, or use another account.", "Use another account"); $("#b").onclick = async () => { await sb.auth.signOut(); go() }; return }
  if (ses.provider_refresh_token) await api("/api/google", { keep: ses.provider_refresh_token }).catch(() => {});
  const { data, error } = await sb.storage.from("files").download("app/index.html"); if (error) return say("The page is not uploaded yet. See step 6 in the guide.");
  const page = await data.text(), mine = String(me.id);
  window.claude = { use: async n => { if (!kit[n]) throw { code: "none" }; return kit[n] }, who: me };
  try { localStorage.setItem("mw_me", mine) } catch {}
  sb.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_OUT") location.reload(); if (e === "TOKEN_REFRESHED" && s) { ses = s; api("/api/session", {}).catch(() => {}) } });
  sb.channel("os").on("postgres_changes", { event: "*", schema: "public", table: "os_tick" }, e => tell(e.new?.col || e.old?.col)).subscribe(s => { if (s === "SUBSCRIBED") Object.keys(watch).forEach(tell) });
  setInterval(() => { if (!document.hidden) Object.keys(watch).filter(c => c !== "w_on").forEach(tell) }, 18e4);      // a net under the live updates
  document.open(); document.write(page); document.close();
  /* the Google sign in already says who this is, so nobody can enter as someone else */
  const st = document.createElement("style"); st.textContent = `[data-lgw]:not([data-lgw="${mine}"]),[data-gg]{display:none!important}`; document.head.append(st);
  window.addEventListener("click", e => { const x = e.target.closest?.("[data-me],[data-lgw]"); if (x && (x.dataset.me ?? x.dataset.lgw) !== mine) { e.stopImmediatePropagation(); e.preventDefault() } }, true);
}
if (ses) open_(); else { say("Studio OS", "Continue with Google"); $("#b").onclick = go }
