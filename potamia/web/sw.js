// Installable app: caches the shell for offline open, shows push notifications.
const SHELL = ["./", "index.html", "app.css", "app.js", "desk.html", "desk.css", "desk.js", "icons/glyph.png", "icons/icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open("potamia-v2").then(c => c.addAll(SHELL))));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).pathname.includes("/api/")) return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
self.addEventListener("push", e => {
  const d = e.data ? e.data.json() : {title: "POTAMIA", body: ""};
  e.waitUntil(self.registration.showNotification(d.title, {body: d.body, icon: "icons/icon-512.png", data: d.link || "./"}));
});
self.addEventListener("notificationclick", e => { e.notification.close(); e.waitUntil(clients.openWindow(e.notification.data)); });
