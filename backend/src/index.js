/**
 * Studio MESO backend (Cloudflare Worker).
 *
 *   POST /v1/chat                       visitor message -> assistant reply
 *   GET  /v1/chat/:id/updates?after=N   replies the studio sent from WhatsApp
 *   POST /v1/enquiries                  enquiry form / photos (multipart)
 *   GET  /v1/whatsapp                   Meta webhook verification
 *   POST /v1/whatsapp                   studio replies arriving from WhatsApp
 *   GET  /v1/admin/leads.csv            all leads (Bearer ADMIN_TOKEN)
 *   GET  /v1/admin/conversations/:id    one transcript (Bearer ADMIN_TOKEN)
 *   GET  /v1/admin/photo/<key>          an uploaded photo (Bearer ADMIN_TOKEN)
 *   GET  /v1/health
 *
 * Bindings (wrangler.toml): DB (D1), PHOTOS (R2). Secrets: see README.md.
 */
import { runTurn } from './agent.js';
import { alertLead, forwardText, verifySignature } from './whatsapp.js';

const now = () => Date.now();
const uid = () => crypto.randomUUID();

/* ---------------- http helpers ---------------- */
function cors(env, req) {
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
const json = (h, data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...h } });
const fail = (h, status, error) => json(h, { error }, status);

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

/** Fixed-window counter in D1. Returns true when the caller is over the limit. */
async function limited(env, key, max, windowMs) {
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

function safeEq(a = '', b = '') {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const isAdmin = (env, req) =>
  safeEq(req.headers.get('authorization') || '', `Bearer ${env.ADMIN_TOKEN || ''}`) && !!env.ADMIN_TOKEN;

const digits = (s = '') => String(s).replace(/\D/g, '');
const clean = (s, n = 500) =>
  String(s ?? '')
    .trim()
    .slice(0, n);

/* ---------------- storage ---------------- */
async function addEvent(env, conversationId, role, text) {
  const r = await env.DB.prepare('INSERT INTO events (conversation_id, role, text, created_at) VALUES (?, ?, ?, ?)')
    .bind(conversationId, role, text, now())
    .run();
  return r.meta.last_row_id;
}
async function linkWa(env, wamid, conversationId, leadId = null) {
  if (wamid)
    await env.DB.prepare(
      'INSERT OR IGNORE INTO wa_links (wamid, conversation_id, lead_id, created_at) VALUES (?, ?, ?, ?)',
    )
      .bind(wamid, conversationId, leadId, now())
      .run();
}

async function upsertLead(env, conversationId, input, page) {
  const t = now();
  const existing = await env.DB.prepare('SELECT id FROM leads WHERE conversation_id = ?').bind(conversationId).first();
  const f = ['name', 'phone', 'email', 'project_type', 'city', 'timeline', 'budget', 'summary', 'intent'].map((k) =>
    clean(input[k], k === 'summary' ? 1200 : 200),
  );
  if (existing) {
    await env.DB.prepare(
      `UPDATE leads SET name=?, phone=?, email=?, project_type=?, city=?, timeline=?, budget=?, summary=?, intent=?, updated_at=? WHERE id=?`,
    )
      .bind(...f, t, existing.id)
      .run();
    return { id: existing.id, isNew: false };
  }
  const id = uid();
  await env.DB.prepare(
    `INSERT INTO leads (id, conversation_id, source, name, phone, email, project_type, city, timeline, budget, summary, intent, page, created_at, updated_at)
     VALUES (?, ?, 'chat', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, conversationId, ...f, page || '', t, t)
    .run();
  return { id, isNew: true };
}

/* ---------------- chat ---------------- */
async function chat(env, req, h, ctx) {
  const body = await req.json().catch(() => null);
  const message = clean(body?.message, 2000);
  if (!message) return fail(h, 400, 'message required');
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  const ipHash = await sha(ip + (env.ADMIN_TOKEN || ''));
  if (await limited(env, `chat:${ipHash}`, 30, 10 * 60_000))
    return fail(h, 429, 'Too many messages. Please try again in a few minutes.');

  let id = clean(body.conversationId, 64);
  let convo = id ? await env.DB.prepare('SELECT * FROM conversations WHERE id = ?').bind(id).first() : null;
  if (!convo) {
    id = uid();
    await env.DB.prepare('INSERT INTO conversations (id, created_at, updated_at, page, ip_hash) VALUES (?, ?, ?, ?, ?)')
      .bind(id, now(), now(), clean(body.page, 200), ipHash)
      .run();
    convo = { id, mode: 'ai', turns: 0, page: clean(body.page, 200) };
  }
  if (convo.turns >= 60) return fail(h, 429, 'This chat is very long. Please call or WhatsApp the studio.');

  await addEvent(env, id, 'visitor', message);
  await env.DB.prepare('UPDATE conversations SET turns = turns + 1, updated_at = ? WHERE id = ?').bind(now(), id).run();

  // A person is handling this chat: forward to their WhatsApp, no AI reply.
  if (convo.mode === 'human') {
    const wamid = await forwardText(
      env,
      `Website chat ${id.slice(0, 6)}: ${message}\n\n(Swipe-reply to answer. Reply /ai to hand back to the assistant.)`,
    );
    await linkWa(env, wamid, id);
    const cursor = await addEvent(env, id, 'system', 'forwarded');
    return json(h, { conversationId: id, reply: '', cursor });
  }

  // Build the Claude history and run one turn.
  const rows = await env.DB.prepare('SELECT role, content FROM api_messages WHERE conversation_id = ? ORDER BY id')
    .bind(id)
    .all();
  const history = rows.results.map((r) => ({ role: r.role, content: JSON.parse(r.content) }));
  const userContent = [];
  if (convo.pending_note)
    userContent.push({
      type: 'text',
      text: `(Note: meanwhile a person from the studio wrote to the visitor: ${convo.pending_note})`,
    });
  userContent.push({ type: 'text', text: message });
  const user = { role: 'user', content: userContent };

  let lead = null;
  const runTool = async (name, input) => {
    if (name === 'save_lead') {
      lead = await upsertLead(env, id, input, convo.page);
      if (lead.isNew) {
        const wamid = await alertLead(env, input, 'chat');
        await linkWa(env, wamid, id, lead.id);
      }
      return lead.isNew ? 'Lead saved and the studio has been alerted.' : 'Lead updated.';
    }
    if (name === 'request_human') {
      const wamid = await alertLead(
        env,
        {
          name: 'Website visitor',
          summary: `Asks for a person: ${clean(input.reason, 300)}. Last message: ${message}`,
        },
        'please join',
      );
      await linkWa(env, wamid, id);
      return 'The studio has been asked to join this chat.';
    }
    return 'Unknown tool';
  };

  let out;
  try {
    out = await runTurn(env, [...history, user], runTool);
  } catch (e) {
    console.error('claude error', e?.status, e?.message);
    return fail(h, 502, 'assistant unavailable');
  }

  const t = now();
  const stmts = [user, ...out.appended].map((m) =>
    env.DB.prepare('INSERT INTO api_messages (conversation_id, role, content, created_at) VALUES (?, ?, ?, ?)').bind(
      id,
      m.role,
      JSON.stringify(m.content),
      t,
    ),
  );
  stmts.push(env.DB.prepare('UPDATE conversations SET pending_note = NULL WHERE id = ?').bind(id));
  await env.DB.batch(stmts);
  const reply = out.text || 'Thank you. Someone from the studio will get back to you shortly.';
  const cursor = await addEvent(env, id, 'assistant', reply);
  return json(h, { conversationId: id, reply, cursor });
}

async function updates(env, h, id, after) {
  const convo = await env.DB.prepare('SELECT mode FROM conversations WHERE id = ?').bind(id).first();
  if (!convo) return fail(h, 404, 'not found');
  const rows = await env.DB.prepare(
    "SELECT id, role, text FROM events WHERE conversation_id = ? AND id > ? AND role = 'staff' ORDER BY id LIMIT 50",
  )
    .bind(id, Number(after) || 0)
    .all();
  const last = await env.DB.prepare('SELECT MAX(id) AS m FROM events WHERE conversation_id = ?').bind(id).first();
  return json(h, { messages: rows.results, cursor: last?.m || Number(after) || 0, mode: convo.mode });
}

/* ---------------- enquiries + photos ---------------- */
const MAX_FILES = 8,
  MAX_BYTES = 10 * 1024 * 1024;

async function enquiry(env, req, h) {
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  if (await limited(env, `enq:${await sha(ip)}`, 8, 60 * 60_000))
    return fail(h, 429, 'Too many enquiries from this connection.');
  const form = await req.formData().catch(() => null);
  if (!form) return fail(h, 400, 'multipart form expected');
  if (clean(form.get('website'))) return json(h, { ok: true }); // honeypot field: bots fill it
  const lead = {
    name: clean(form.get('name'), 120),
    phone: clean(form.get('phone'), 40),
    email: clean(form.get('email'), 160),
    project_type: clean(form.get('type'), 60),
    city: clean(form.get('city'), 80),
    summary: clean(form.get('message'), 2000),
  };
  if (!lead.phone && !lead.email) return fail(h, 400, 'phone or email required');
  const files = form.getAll('photos[]').filter((f) => typeof f === 'object' && f.size);
  if (files.length > MAX_FILES) return fail(h, 400, `up to ${MAX_FILES} photos`);
  for (const f of files) {
    if (!/^image\/(jpeg|png|webp|heic|heif|gif)$/.test(f.type)) return fail(h, 400, 'photos only');
    if (f.size > MAX_BYTES) return fail(h, 400, 'each photo must be under 10 MB');
  }

  const id = uid(),
    t = now(),
    keys = [];
  for (const [i, f] of files.entries()) {
    const key = `enquiries/${id}/${i + 1}-${(f.name || 'photo').replace(/[^\w.-]/g, '_').slice(-60)}`;
    await env.PHOTOS.put(key, f.stream(), { httpMetadata: { contentType: f.type } });
    keys.push(key);
  }
  await env.DB.prepare(
    `INSERT INTO leads (id, source, name, phone, email, project_type, city, summary, photos, page, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      files.length ? 'photos' : 'enquiry',
      lead.name,
      lead.phone,
      lead.email,
      lead.project_type,
      lead.city,
      lead.summary,
      JSON.stringify(keys),
      clean(form.get('source'), 80),
      t,
      t,
    )
    .run();
  const wamid = await alertLead(
    env,
    { ...lead, summary: `${lead.summary || ''}${files.length ? ` (${files.length} photos)` : ''}` },
    files.length ? 'photos' : 'form',
  );
  await linkWa(env, wamid, null, id);
  return json(h, { ok: true, id });
}

/* ---------------- WhatsApp webhook ---------------- */
async function whatsapp(env, req) {
  const raw = await req.text();
  if (!(await verifySignature(env, raw, req.headers.get('x-hub-signature-256'))))
    return new Response('bad signature', { status: 401 });
  const body = JSON.parse(raw || '{}');
  const owner = digits(env.OWNER_WHATSAPP);
  for (const entry of body.entry || [])
    for (const ch of entry.changes || [])
      for (const m of ch.value?.messages || []) {
        if (digits(m.from) !== owner || m.type !== 'text') continue;
        const text = clean(m.text?.body, 3000);
        const link = m.context?.id
          ? await env.DB.prepare('SELECT conversation_id, lead_id FROM wa_links WHERE wamid = ?')
              .bind(m.context.id)
              .first()
          : null;
        if (!link?.conversation_id) {
          if (!link)
            await forwardText(
              env,
              'To answer a website visitor, swipe-reply to their alert or message. Leads from the form are in the admin CSV.',
            );
          continue;
        }
        const cid = link.conversation_id;
        if (text.toLowerCase() === '/ai') {
          await env.DB.prepare("UPDATE conversations SET mode = 'ai' WHERE id = ?").bind(cid).run();
          await forwardText(env, `Chat ${cid.slice(0, 6)} handed back to the assistant.`);
          continue;
        }
        await addEvent(env, cid, 'staff', text);
        await env.DB.prepare(
          "UPDATE conversations SET mode = 'human', updated_at = ?, pending_note = COALESCE(pending_note || ' / ', '') || ? WHERE id = ?",
        )
          .bind(now(), text.slice(0, 500), cid)
          .run();
        await linkWa(env, m.id, cid);
      }
  return new Response('ok');
}

/* ---------------- admin ---------------- */
async function leadsCsv(env) {
  const rows = (await env.DB.prepare('SELECT * FROM leads ORDER BY created_at DESC LIMIT 5000').all()).results;
  const cols = [
    'created_at',
    'source',
    'status',
    'intent',
    'name',
    'phone',
    'email',
    'project_type',
    'city',
    'timeline',
    'budget',
    'summary',
    'photos',
    'page',
    'conversation_id',
    'id',
  ];
  const cell = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // keep spreadsheet formulas from running
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = rows.map((r) =>
    cols.map((c) => cell(c === 'created_at' ? new Date(r[c]).toISOString() : r[c])).join(','),
  );
  return new Response([cols.join(','), ...lines].join('\n'), {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': 'attachment; filename="meso-leads.csv"',
    },
  });
}

/* ---------------- router ---------------- */
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const h = cors(env, req);
    const p = url.pathname;
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
      if (p === '/v1/health') return json(h, { ok: true });

      if (p.startsWith('/v1/chat') || p === '/v1/enquiries') {
        if (!h['access-control-allow-origin'] && req.headers.get('origin')) return fail(h, 403, 'origin not allowed');
        if (p === '/v1/chat' && req.method === 'POST') return await chat(env, req, h, ctx);
        const m = p.match(/^\/v1\/chat\/([\w-]{8,64})\/updates$/);
        if (m && req.method === 'GET') return await updates(env, h, m[1], url.searchParams.get('after'));
        if (p === '/v1/enquiries' && req.method === 'POST') return await enquiry(env, req, h);
      }

      if (p === '/v1/whatsapp') {
        if (req.method === 'GET') {
          const ok =
            url.searchParams.get('hub.mode') === 'subscribe' &&
            safeEq(url.searchParams.get('hub.verify_token') || '', env.WA_VERIFY_TOKEN || '');
          return ok ? new Response(url.searchParams.get('hub.challenge')) : new Response('forbidden', { status: 403 });
        }
        if (req.method === 'POST') return await whatsapp(env, req);
      }

      if (p.startsWith('/v1/admin/')) {
        if (!isAdmin(env, req)) return new Response('unauthorized', { status: 401 });
        if (p === '/v1/admin/leads.csv') return await leadsCsv(env);
        const c = p.match(/^\/v1\/admin\/conversations\/([\w-]+)$/);
        if (c) {
          const ev = await env.DB.prepare(
            'SELECT role, text, created_at FROM events WHERE conversation_id = ? ORDER BY id',
          )
            .bind(c[1])
            .all();
          return json({}, ev.results);
        }
        if (p.startsWith('/v1/admin/photo/')) {
          const obj = await env.PHOTOS.get(decodeURIComponent(p.slice('/v1/admin/photo/'.length)));
          return obj
            ? new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType || 'image/jpeg' } })
            : new Response('not found', { status: 404 });
        }
      }
      return fail(h, 404, 'not found');
    } catch (e) {
      console.error('unhandled', e?.stack || e);
      return fail(h, 500, 'server error');
    }
  },
};
