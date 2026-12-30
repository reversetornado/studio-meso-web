/* rings when work comes in, also when the page is closed. It keeps no copy of the page, so everyone always has the newest one */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json() } catch {}
  e.waitUntil(self.registration.showNotification("Studio MESO", { body: String(d.t || "Something new for you"), icon: "/icon-192.png", badge: "/icon-192.png" }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => { const w = await self.clients.matchAll({ type: "window", includeUncontrolled: true }); return w[0] ? w[0].focus() : self.clients.openWindow("/") })());
});
