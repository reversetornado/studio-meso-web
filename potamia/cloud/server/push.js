/* only the push services of the browsers themselves, so nobody can make this server call another address */
const HOSTS = /^(fcm\.googleapis\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
export function sub(s) {
  let u; try { u = new URL(s?.endpoint) } catch { return null }
  const k = s.keys || {}, ok = x => typeof x === "string" && /^[\w+/=-]{8,200}$/.test(x);
  return u.protocol === "https:" && !u.port && !u.username && HOSTS.test(u.hostname) && u.href.length <= 1000 && ok(k.p256dh) && ok(k.auth) ? { endpoint: u.href, keys: { p256dh: k.p256dh, auth: k.auth } } : null;
}
/* sends each one. An address that is gone is forgotten */
export async function ring(list, send, drop) {
  let sent = 0;
  await Promise.all(list.map(async x => {
    try { await send(x.sub, JSON.stringify({ t: x.t, k: x.k || "" })); sent++ }
    catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) await drop(x.sub.endpoint); else console.error("push", e?.statusCode || e?.message) }
  }));
  return sent;
}
