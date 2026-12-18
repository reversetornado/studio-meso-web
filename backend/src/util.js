/** Shared helpers: HTTP, hashing, rate limits, input cleaning. */
export const now = () => Date.now();
export const uid = () => crypto.randomUUID();

/* ---------------- http helpers ---------------- */
export function cors(env, req) {
  const origin = req.headers.get('origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const ok = allowed.includes(origin);
  return ok
    ? {
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'GET,POST,OPTIONS',
        'access-control-allow-headers': 'content-type',
        'access-control-max-age': '86400',
        vary: 'origin',
      }
    : { vary: 'origin' };
}
export const json = (h, data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...h } });
export const fail = (h, status, error) => json(h, { error }, status);

export async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

/** Fixed-window counter in D1. Returns true when the caller is over the limit. */
export async function limited(env, key, max, windowMs) {
  const t = now();
  const row = await env.DB.prepare('SELECT count, reset_at FROM rate WHERE key = ?').bind(key).first();
  if (!row || row.reset_at < t) {
    await env.DB.prepare('INSERT OR REPLACE INTO rate (key, count, reset_at) VALUES (?, 1, ?)')
      .bind(key, t + windowMs)
      .run();
    return false;
  }
  if (row.count >= max) return true;
  await env.DB.prepare('UPDATE rate SET count = count + 1 WHERE key = ?').bind(key).run();
  return false;
}

export function safeEq(a = '', b = '') {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export const isAdmin = (env, req) =>
  safeEq(req.headers.get('authorization') || '', `Bearer ${env.ADMIN_TOKEN || ''}`) && !!env.ADMIN_TOKEN;

export const digits = (s = '') => String(s).replace(/\D/g, '');
export const clean = (s, n = 500) =>
  String(s ?? '')
    .trim()
    .slice(0, n);

