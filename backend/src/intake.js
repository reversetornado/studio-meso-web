/**
 * Everything that comes in besides the chat and the enquiry form:
 *
 *   POST /v1/applications        job / internship application (+ CV, portfolio link)
 *   POST /v1/callbacks           "call me back" request (optionally auto-dials, see voice.js)
 *   POST /v1/service             service care request from an existing client (+ photos)
 *   GET  /v1/service/:ticket     ticket status (needs ?email= that matches)
 *   POST /v1/voice/*             Twilio phone line webhooks (voice.js)
 *   email()                      Cloudflare Email Routing: mail to hey@ is forwarded,
 *                                logged and auto-replied
 *   GET  /v1/admin/health        every integration checked (Bearer ADMIN_TOKEN)
 *   scheduled()                  daily: retry Supabase pushes, health alert, digest
 *
 * Every item is stored in D1 first (table intake), then pushed to Supabase,
 * then the studio is alerted (WhatsApp + email) and the sender gets an honest
 * automatic reply.
 */
import { now, uid, json, fail, sha, limited, clean } from './util.js';
import { alertLead, forwardText } from './whatsapp.js';
import { push, upload, ping as pingSupabase, supabaseOn } from './supabase.js';
import { autoReply, autoReplyOn, isAutomated } from './mail.js';
import { triage, ping as pingClaude, aiOn } from './ai.js';
import { CRON as FOLLOWUP_CRON, runDue, followupsOn, followupStats } from './followup.js';
import { voiceOn, verifyTwilio, incoming, afterDial, hangup, autodial } from './voice.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IMG = /^image\/(jpeg|png|webp|heic|heif|gif)$/;
const DOC = /^application\/(pdf|msword|vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/;
const MB = 1024 * 1024;

/* ---------------- shared ---------------- */
/** Push to Supabase; if it fails, keep it in the outbox for the daily retry. */
export async function mirror(env, table, row) {
  const ok = await push(env, table, row);
  if (ok === false)
    await env.DB.prepare('INSERT INTO outbox (table_name, row, tries, created_at) VALUES (?, ?, 0, ?)')
      .bind(table, JSON.stringify(row), now())
      .run();
  return ok;
}

async function store(env, item) {
  const t = now();
  await env.DB.prepare(
    `INSERT INTO intake (id, kind, ref, name, email, phone, summary, data, files, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
  )
    .bind(
      item.id,
      item.kind,
      item.ref || null,
      item.name || '',
      item.email || '',
      item.phone || '',
      item.summary || '',
      JSON.stringify(item.data || {}),
      JSON.stringify(item.files || []),
      t,
      t,
    )
    .run();
  return t;
}

/** Save uploaded files to R2 (and Supabase Storage when on). */
export async function saveFiles(env, folder, files) {
  const keys = [];
  for (const [i, f] of files.entries()) {
    const key = `${folder}/${i + 1}-${(f.name || 'file').replace(/[^\w.-]/g, '_').slice(-60)}`;
    const buf = await f.arrayBuffer();
    if (env.PHOTOS) await env.PHOTOS.put(key, buf, { httpMetadata: { contentType: f.type } });
    if (supabaseOn(env)) await upload(env, key, buf, f.type);
    keys.push(key);
  }
  return keys;
}

const ipKey = async (req) => sha(req.headers.get('cf-connecting-ip') || 'local');

/** After storing: Claude note, alert, auto-reply. Runs after the response when ctx is given. */
function followUp(env, ctx, kind, d, alertTitle) {
  const job = (async () => {
    const note = await triage(env, kind, `${d.subject || ''}\n${d.summary || ''}`);
    await alertLead(
      env,
      { ...d, summary: `${note?.intent ? `[${note.intent}] ` : ''}${note?.summary || d.summary || ''}` },
      alertTitle,
    );
    if (note?.intent !== 'spam') await autoReply(env, kind, d, note?.reply_line);
    if (note) await env.DB.prepare("UPDATE intake SET data = json_set(data, '$.ai', json(?)) WHERE id = ?").bind(JSON.stringify(note), d.id).run().catch(() => {});
  })().catch((e) => console.error('follow-up failed', e?.message));
  if (ctx?.waitUntil) ctx.waitUntil(job);
  return job;
}

/* ---------------- applications ---------------- */
export async function application(env, req, h, ctx) {
  if (await limited(env, `app:${await ipKey(req)}`, 5, 60 * 60_000)) return fail(h, 429, 'Too many applications from this connection.');
  const form = await req.formData().catch(() => null);
  if (!form) return fail(h, 400, 'multipart form expected');
  if (clean(form.get('website'))) return json(h, { ok: true });
  const d = {
    id: uid(),
    kind: 'application',
    name: clean(form.get('name'), 120),
    email: clean(form.get('email'), 160),
    phone: clean(form.get('phone'), 40),
    role: clean(form.get('role'), 100),
    portfolio: clean(form.get('portfolio'), 300),
    summary: clean(form.get('message'), 3000),
  };
  if (!d.name) return fail(h, 400, 'name required');
  if (!EMAIL_RE.test(d.email)) return fail(h, 400, 'a valid email is required');
  if (d.portfolio && !/^https?:\/\//i.test(d.portfolio)) return fail(h, 400, 'portfolio must be a link (https://...)');
  const files = form.getAll('cv').filter((f) => typeof f === 'object' && f.size);
  if (files.length > 1) return fail(h, 400, 'one CV file');
  for (const f of files) {
    if (!DOC.test(f.type)) return fail(h, 400, 'CV must be a PDF or Word file');
    if (f.size > 10 * MB) return fail(h, 400, 'CV must be under 10 MB');
  }
  const keys = await saveFiles(env, `applications/${d.id}`, files);
  await store(env, { ...d, data: { role: d.role, portfolio: d.portfolio }, files: keys });
  await mirror(env, 'applications', { id: d.id, name: d.name, email: d.email, phone: d.phone, role: d.role, portfolio: d.portfolio, message: d.summary, cv: keys[0] || null, created_at: new Date().toISOString() });
  followUp(env, ctx, 'application', { ...d, project_type: `Job: ${d.role || 'open application'}` }, 'job application');
  return json(h, { ok: true, id: d.id });
}

/* ---------------- call-backs ---------------- */
export async function callback(env, req, h, ctx) {
  if (await limited(env, `cb:${await ipKey(req)}`, 6, 60 * 60_000)) return fail(h, 429, 'Too many requests from this connection.');
  const b = (req.headers.get('content-type') || '').includes('json') ? await req.json().catch(() => ({})) : Object.fromEntries(await req.formData().catch(() => new Map()));
  if (clean(b.website)) return json(h, { ok: true });
  const d = {
    id: uid(),
    kind: 'callback',
    name: clean(b.name, 120),
    phone: clean(b.phone, 40),
    email: clean(b.email, 160),
    best_time: clean(b.best_time, 80),
    topic: clean(b.topic, 300),
  };
  if (d.phone.replace(/\D/g, '').length < 8) return fail(h, 400, 'a phone number is required');
  d.summary = [d.topic, d.best_time && `Best time: ${d.best_time}`].filter(Boolean).join('. ');
  await store(env, { ...d, data: { best_time: d.best_time, topic: d.topic } });
  await mirror(env, 'callbacks', { id: d.id, name: d.name, phone: d.phone, email: d.email, best_time: d.best_time, topic: d.topic, created_at: new Date().toISOString() });
  const sid = await autodial(env, d);
  followUp(env, ctx, 'callback', d, sid ? 'call-back (ringing studio now)' : 'call-back request');
  return json(h, { ok: true, id: d.id, dialing: !!sid });
}

/* ---------------- service care ---------------- */
const ticketNo = () => 'MESO-' + Math.random().toString(36).slice(2, 7).toUpperCase();

export async function service(env, req, h, ctx) {
  if (await limited(env, `svc:${await ipKey(req)}`, 8, 60 * 60_000)) return fail(h, 429, 'Too many requests from this connection.');
  const form = await req.formData().catch(() => null);
  if (!form) return fail(h, 400, 'multipart form expected');
  if (clean(form.get('website'))) return json(h, { ok: true });
  const d = {
    id: uid(),
    kind: 'service',
    ticket: ticketNo(),
    name: clean(form.get('name'), 120),
    email: clean(form.get('email'), 160),
    phone: clean(form.get('phone'), 40),
    project: clean(form.get('project'), 200),
    urgency: clean(form.get('urgency'), 20) === 'urgent' ? 'urgent' : 'normal',
    summary: clean(form.get('message'), 3000),
  };
  if (!d.name || !d.summary) return fail(h, 400, 'name and a description are required');
  if (!EMAIL_RE.test(d.email) && d.phone.replace(/\D/g, '').length < 8) return fail(h, 400, 'email or phone required');
  const files = form.getAll('photos[]').filter((f) => typeof f === 'object' && f.size);
  if (files.length > 8) return fail(h, 400, 'up to 8 photos');
  for (const f of files) {
    if (!IMG.test(f.type)) return fail(h, 400, 'photos only');
    if (f.size > 10 * MB) return fail(h, 400, 'each photo must be under 10 MB');
  }
  const keys = await saveFiles(env, `service/${d.ticket}`, files);
  await store(env, { ...d, ref: d.ticket, data: { project: d.project, urgency: d.urgency }, files: keys });
  await mirror(env, 'service_tickets', { id: d.id, ticket: d.ticket, name: d.name, email: d.email, phone: d.phone, project: d.project, urgency: d.urgency, message: d.summary, photos: keys, status: 'new', created_at: new Date().toISOString() });
  followUp(env, ctx, 'service', { ...d, project_type: `Service ${d.ticket}${d.urgency === 'urgent' ? ' URGENT' : ''}`, city: d.project }, 'service care');
  return json(h, { ok: true, ticket: d.ticket });
}

export async function serviceStatus(env, h, ticket, email) {
  const row = await env.DB.prepare("SELECT ref, email, status, created_at, updated_at FROM intake WHERE kind = 'service' AND ref = ?")
    .bind(ticket)
    .first();
  // same answer for "no such ticket" and "wrong email", so tickets cannot be guessed
  if (!row || !email || row.email.toLowerCase() !== String(email).toLowerCase()) return fail(h, 404, 'not found');
  return json(h, { ticket: row.ref, status: row.status, opened: new Date(row.created_at).toISOString(), updated: new Date(row.updated_at).toISOString() });
}

/* ---------------- phone line (Twilio webhooks) ---------------- */
export async function voice(env, req, url, ctx) {
  if (!voiceOn(env)) return new Response('voice not configured', { status: 404 });
  const raw = await req.text();
  const params = new URLSearchParams(raw);
  const full = (env.PUBLIC_URL ? env.PUBLIC_URL.replace(/\/+$/, '') + url.pathname : url.origin + url.pathname) + url.search;
  if (!(await verifyTwilio(env, full, params, req.headers.get('x-twilio-signature'))))
    return new Response('bad signature', { status: 401 });
  const origin = env.PUBLIC_URL ? env.PUBLIC_URL.replace(/\/+$/, '') : url.origin;
  const p = url.pathname;
  if (p === '/v1/voice/incoming') return incoming(env, origin);
  if (p === '/v1/voice/after') return afterDial(params, origin);
  if (p === '/v1/voice/recording') {
    const d = {
      id: params.get('CallSid') || uid(),
      kind: 'voicemail',
      phone: params.get('From') || '',
      summary: `Voicemail, ${params.get('RecordingDuration') || '?'} s: ${params.get('RecordingUrl') || ''}`,
    };
    await store(env, { ...d, data: { recording: params.get('RecordingUrl'), duration: params.get('RecordingDuration') } }).catch(() => {});
    await mirror(env, 'voicemails', { id: d.id, phone: d.phone, recording_url: params.get('RecordingUrl'), duration_s: Number(params.get('RecordingDuration')) || null, created_at: new Date().toISOString() });
    const job = alertLead(env, { name: 'Caller', phone: d.phone, summary: d.summary }, 'voicemail');
    ctx?.waitUntil ? ctx.waitUntil(job) : await job;
    return hangup();
  }
  if (p === '/v1/voice/transcription') {
    const id = params.get('CallSid'),
      text = clean(params.get('TranscriptionText'), 3000);
    if (id && text) {
      await env.DB.prepare('UPDATE intake SET summary = summary || ? , updated_at = ? WHERE id = ?').bind(`\nTranscript: ${text}`, now(), id).run();
      await mirror(env, 'voicemails', { id, transcript: text });
      const job = forwardText(env, `Voicemail from ${params.get('From') || 'a caller'}: "${text}"`);
      ctx?.waitUntil ? ctx.waitUntil(job) : await job;
    }
    return new Response('ok');
  }
  return new Response('not found', { status: 404 });
}

/* ---------------- incoming email (Cloudflare Email Routing) ---------------- */
/**
 * Route hey@studiomeso.co.in to this Worker in Cloudflare Email Routing.
 * Each mail is forwarded to INBOX_FORWARD (your real inbox, must be a verified
 * destination), logged, pushed to Supabase, and the sender gets one automatic
 * reply (never to robots, mailing lists or the same sender twice in 24 h).
 */
export async function email(message, env, ctx) {
  if (env.INBOX_FORWARD) await message.forward(env.INBOX_FORWARD);
  const from = message.from || '';
  const subject = clean(message.headers.get('subject'), 200);
  const name = clean((message.headers.get('from') || '').replace(/<.*>/, '').replace(/"/g, ''), 120);
  const d = { id: uid(), kind: 'email', email: from, name, subject, summary: subject };
  await store(env, { ...d, data: { subject, to: message.to } });
  await mirror(env, 'inbound_emails', { id: d.id, from_email: from, from_name: name, subject, to_email: message.to, created_at: new Date().toISOString() });
  if (isAutomated(from, message.headers)) return;
  const seen = await env.DB.prepare("SELECT COUNT(*) AS n FROM intake WHERE kind = 'email' AND email = ? AND created_at > ?")
    .bind(from, now() - 24 * 3600_000)
    .first();
  if ((seen?.n || 0) > 1) return; // already answered today
  const job = autoReply(env, 'email', d);
  ctx?.waitUntil ? ctx.waitUntil(job) : await job;
}

/* ---------------- health ---------------- */
export async function healthReport(env) {
  const checks = {};
  const t0 = Date.now();
  try {
    await env.DB.prepare('SELECT 1').first();
    checks.database = { ok: true };
  } catch (e) {
    checks.database = { ok: false, error: e.message };
  }
  try {
    if (env.PHOTOS) await env.PHOTOS.list({ limit: 1 });
    checks.photos = { ok: !!env.PHOTOS };
  } catch (e) {
    checks.photos = { ok: false, error: e.message };
  }
  checks.claude = await pingClaude(env);
  checks.supabase = await pingSupabase(env);
  checks.whatsapp = { configured: !!(env.WA_TOKEN && env.WA_PHONE_ID && env.OWNER_WHATSAPP) };
  checks.email_alerts = { configured: !!(env.RESEND_API_KEY && env.ALERT_EMAIL) };
  checks.auto_reply = { configured: autoReplyOn(env) };
  checks.ai_triage = { configured: aiOn(env) };
  checks.voice = { configured: voiceOn(env), autodial: env.VOICE_AUTODIAL === 'on' };
  checks.inbound_email = { configured: !!env.INBOX_FORWARD };
  checks.whatsapp_followups = { configured: followupsOn(env), ...(await followupStats(env, now() - 24 * 3600_000).catch((e) => ({ ok: false, error: e.message }))) };
  const pending = await env.DB.prepare('SELECT COUNT(*) AS n FROM outbox').first().catch(() => ({ n: null }));
  checks.supabase_retry_queue = { pending: pending?.n ?? null };
  const since = now() - 24 * 3600_000;
  const leads = await env.DB.prepare('SELECT COUNT(*) AS n FROM leads WHERE created_at > ?').bind(since).first().catch(() => ({}));
  const items = await env.DB.prepare('SELECT kind, COUNT(*) AS n FROM intake WHERE created_at > ? GROUP BY kind').bind(since).all().catch(() => ({ results: [] }));
  const broken = Object.entries(checks)
    .filter(([, c]) => c.ok === false)
    .map(([k]) => k);
  return {
    ok: broken.length === 0,
    broken,
    checks,
    last24h: { leads: leads?.n ?? 0, ...Object.fromEntries((items.results || []).map((r) => [r.kind, r.n])) },
    ms: Date.now() - t0,
    at: new Date().toISOString(),
  };
}

/* ---------------- daily job (wrangler.toml [triggers]) ---------------- */
export async function scheduled(event, env, ctx) {
  if (event.cron === FOLLOWUP_CRON) return void (await runDue(env)); // every 15 minutes; the rest is once a day
  // 1. retry Supabase pushes that failed
  const rows = (await env.DB.prepare('SELECT id, table_name, row, tries FROM outbox ORDER BY id LIMIT 200').all()).results;
  for (const r of rows) {
    const ok = await push(env, r.table_name, JSON.parse(r.row));
    if (ok) await env.DB.prepare('DELETE FROM outbox WHERE id = ?').bind(r.id).run();
    else await env.DB.prepare('UPDATE outbox SET tries = tries + 1 WHERE id = ?').bind(r.id).run();
  }
  // 2. clear old rate-limit rows
  await env.DB.prepare('DELETE FROM rate WHERE reset_at < ?').bind(now()).run();
  // 3. health: tell the owner when something is broken, plus a short daily digest
  const rep = await healthReport(env);
  const d = rep.last24h;
  const fu = rep.checks.whatsapp_followups;
  const digest = `Studio MESO website, last 24 h: ${d.leads || 0} leads, ${d.application || 0} applications, ${d.callback || 0} call-backs, ${d.service || 0} service requests, ${d.voicemail || 0} voicemails, ${d.email || 0} emails.${fu.configured ? ` Follow-ups: ${fu.sent24h} sent, ${fu.failed24h} failed.` : ''}`;
  const msg = rep.ok ? digest : `Website backend needs attention: ${rep.broken.join(', ')} not working.\n\n${digest}`;
  if (!rep.ok || env.DAILY_DIGEST === 'on')
    await alertLead(env, { name: 'Website backend', summary: msg }, rep.ok ? 'daily digest' : 'health alert');
}
