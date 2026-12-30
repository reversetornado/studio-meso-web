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
  set: async v => { const b = typeof v.j === "string" && !/^w_(vault|backup)$/.test(c) ? { ...v, j: JSON.parse(v.j) } : v; await rpc("os_put", { c, i, v: b }); if (c === "w_no") ringOut(i, b.j) }, delete: () => rpc("os_del", { c, i }) } };
const list = async c => ({ metadata: { fromCache: false }, docs: (await rpc("os_list", { c })).map(snap) });
const later = {}, tell = c => { clearTimeout(later[c]); later[c] = setTimeout(async () => { try { const l = await list(c); (watch[c] || []).forEach(f => f(l)) } catch {} }, 250) };
const db = { doc, collection: c => ({ get: () => list(c), onSnapshot: f => { (watch[c] ??= []).push(f); return () => { watch[c] = watch[c].filter(x => x !== f) } } }) };

/* alerts on this phone or computer, also when the page is closed */
let mine_ = null, reg = null, ask_ = null, said = new Set();
const can = () => "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
const ringOut = (i, n) => { const id = i + "_" + n?.ti; if (!n || n.fr !== mine_ || Date.now() - n.ti > 3e5 || said.has(id)) return; said.add(id); api("/api/push", { id: i }).catch(() => {}) };
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const join_ = async () => { const { key } = await (await fetch("/api/push")).json(); if (!key) throw Error("not_set"); await navigator.serviceWorker.ready; const s = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }); await api("/api/push", { save: s.toJSON() }) };
const state = () => ({ granted: "granted", denied: "denied" })[Notification.permission] || "prompt";
addEventListener("beforeinstallprompt", e => { e.preventDefault(); ask_ = e });
/* the same shape as the desktop app gives, so the page needs only one way */
const desk = () => can() && reg ? {
  push: 1,
  notification: { show: async o => { await reg.showNotification("Studio MESO", { body: o.body, icon: "/icon-192.png" }) } },
  permissions: { state: async n => n === "notifications" ? state() : "unavailable", request: async () => { if (await Notification.requestPermission() === "granted") await join_(); return { notifications: state() } } },
  app: { dock: { setIcon: async () => {}, setBadge: async t => { try { await (+t ? navigator.setAppBadge?.(+t) : navigator.clearAppBadge?.()) } catch {} } } }
} : { hint: /iPhone|iPad/.test(navigator.userAgent) ? "On an iPhone press Share, then Add to Home Screen. Open it from there and turn alerts on." : "This browser cannot ring. Open this page in Chrome or Edge.", install: { state: async () => ask_ ? "available" : "unavailable", request: async () => { const a = ask_; ask_ = null; await a.prompt(); return (await a.userChoice).outcome === "accepted" ? "installed" : "cancelled" } } };

const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.onerror = no; r.readAsDataURL(b) });
const kit = {
  db, get desktop() { return desk() },
  assets: { upload: async f => { const id = crypto.randomUUID(); const { error } = await sb.storage.from("files").upload("up/" + id, f, { contentType: f.type || "application/octet-stream" }); if (error) throw error; return { id, size: f.size } } },
  sample: { limits: async () => ({ webSearch: true, images: { max: 5 } }), json: async (text, o = {}) => (await api("/api/ask", { text, web: !!o.webSearch, images: await Promise.all((o.images || []).map(async b => ({ type: b.type, data: await b64(b) }))) })).json },
  mcp: { callTool: async (server, tool, args) => ({ payload: await api("/api/google", { server, tool, args }) }) }
};

async function open_() {
  let me; try { me = await api("/api/session", {}) } catch { say("This Google account is not in the studio list yet. Ask an admin to add your email, or use another account.", "Use another account"); $("#b").onclick = async () => { await sb.auth.signOut(); go() }; return }
  if (ses.provider_refresh_token) await api("/api/google", { keep: ses.provider_refresh_token }).catch(() => {});
  const { data, error } = await sb.storage.from("files").download("app/index.html"); if (error) return say("The page is not uploaded yet. See step 6 in the guide.");
  const page = await data.text(), mine = String(me.id); mine_ = me.id;
  if ("serviceWorker" in navigator) { reg = await navigator.serviceWorker.register("/sw.js").catch(() => null); if (reg && can() && state() === "granted") join_().catch(() => {}) }
  window.claude = { use: async n => { if (!kit[n]) throw { code: "none" }; return kit[n] }, who: me };
  try { localStorage.setItem("mw_me", mine) } catch {}
  sb.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_OUT") (async () => { try { await (await reg?.pushManager?.getSubscription())?.unsubscribe() } catch {} location.reload() })(); if (e === "TOKEN_REFRESHED" && s) { ses = s; api("/api/session", {}).catch(() => {}) } });
  sb.channel("os").on("postgres_changes", { event: "*", schema: "public", table: "os_tick" }, e => tell(e.new?.col || e.old?.col)).subscribe(s => { if (s === "SUBSCRIBED") Object.keys(watch).forEach(tell) });
  setInterval(() => { if (!document.hidden) Object.keys(watch).filter(c => c !== "w_on").forEach(tell) }, 18e4);      // a net under the live updates
  document.open(); document.write(page); document.close();
  /* the Google sign in already says who this is, so nobody can enter as someone else */
  const st = document.createElement("style"); st.textContent = `[data-lgw]:not([data-lgw="${mine}"]),[data-gg]{display:none!important}`; document.head.append(st);
  if (!document.querySelector("link[rel=manifest]")) for (const [rel, href] of [["manifest", "/manifest.webmanifest"], ["apple-touch-icon", "/icon-full.png"]]) document.head.append(Object.assign(document.createElement("link"), { rel, href }));
  window.addEventListener("click", e => { const x = e.target.closest?.("[data-me],[data-lgw]"); if (x && (x.dataset.me ?? x.dataset.lgw) !== mine) { e.stopImmediatePropagation(); e.preventDefault() } }, true);
}
if (ses) open_(); else { say("Studio OS", "Continue with Google"); $("#b").onclick = go }
