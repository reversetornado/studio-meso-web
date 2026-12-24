// Installable app: keeps the page itself for poor connections, and shows alerts. Never stores team data.
const CACHE = "meso-v3";
const SHELL = ["index.html", "app.css", "app.js", "desk.html", "desk.css", "desk.js", "icons/glyph.png", "icons/icon-512.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/api/")) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && r.type === "basic" && !r.redirected) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(async () => (await caches.match(e.request, {ignoreSearch: true})) || (e.request.mode === "navigate" ? caches.match("desk.html") : Response.error())));
});
self.addEventListener("push", e => {
  let d = {title: "Studio MESO OS", body: ""}; try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title, {body: d.body, icon: "icons/icon-512.png", data: d.link || "/desk.html"}));
});
self.addEventListener("notificationclick", e => { e.notification.close(); const to = new URL(e.notification.data, location.origin).href;
  e.waitUntil(clients.matchAll({type: "window", includeUncontrolled: true}).then(async w => { const c = w.find(x => x.url.includes("/desk.html")); if (c) { await c.focus(); return c.navigate(to).catch(() => clients.openWindow(to)); } return clients.openWindow(to); })); });
