/**
 * WhatsApp follow-ups to people who sent the enquiry form AND ticked the
 * WhatsApp box. Everything is off until FOLLOWUPS="on" in wrangler.toml.
 *
 *   step 0  at once   "we have your enquiry"        (Utility template)
 *   step 1  day 1     our work for that kind of project (Marketing templates)
 *   step 2  day 3     one question
 *   step 3  day 7     finished projects
 *   step 4  day 14    last message
 *
 * Rules:
 *   - no tick, no message; the exact wording they agreed to is stored
 *   - any reply ends the sequence and alerts the studio; STOP blocks the number
 *   - the studio can end it: swipe-reply /stop to the lead's alert
 *   - steps 1 to 4 go out Mon to Sat, 10:00 to 18:00 India time, 20 h apart or more
 *   - one sequence per number in 30 days
 *   - each step is claimed in the database before it is sent, so two runs
 *     can never send it twice
 *
 * Template wording to submit to Meta: README.md, "WhatsApp follow-ups".
 */
import content from '../../content/site.json' with { type: 'json' };
import { now, digits, clean } from './util.js';
import { alertLead, forwardText, sendTo } from './whatsapp.js';

const MIN = 60_000,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR,
  IST = 5.5 * HOUR;
const BATCH = 8; // D1 and fetch calls per run are limited on the Cloudflare free plan
const MAX_TRIES = 3;
export const CRON = '*/15 * * * *';

const link = (path) => new URL(path, content.site.url).href;
const TYPES = {
  exhibition: 'your exhibition or event',
  museum: 'your museum or experience space',
  retail: 'your store or restaurant',
  office: 'your office',
  residential: 'your home',
  branding: 'your branding project',
};
const typeKey = (s = '') =>
  [
    [/exhib|event/i, 'exhibition'],
    [/museum|experien/i, 'museum'],
    [/retail|store|restaurant/i, 'retail'],
    [/office/i, 'office'],
    [/home|resid/i, 'residential'],
    [/brand|communicat/i, 'branding'],
  ].find(([re]) => re.test(s))?.[1];
const about = (f) => TYPES[typeKey(f.project_type)] || 'your project';
const workLink = (f) => {
  const k = typeKey(f.project_type);
  const s = k && content.services.items.find((x) => typeKey(x.title) === k);
  return link(s?.seo?.slug ? `services/${s.seo.slug}/` : 'services/');
};
const first = (f) => clean(f.name, 60).split(/\s+/)[0] || 'there';

export const STEPS = [
  { day: 0, template: 'meso_enquiry_received', params: (f) => [first(f), about(f)] },
  { day: 1, template: 'meso_followup_work', params: (f) => [first(f), about(f), workLink(f)] },
  { day: 3, template: 'meso_followup_question', params: (f) => [first(f), about(f)] },
  { day: 7, template: 'meso_followup_projects', params: (f) => [first(f), link('projects/')] },
  { day: 14, template: 'meso_followup_last', params: (f) => [first(f), about(f)] },
];

export const followupsOn = (env) => env.FOLLOWUPS === 'on' && !!(env.WA_TOKEN && env.WA_PHONE_ID);

/** International digits without "+", as WhatsApp uses them. Bare 10-digit numbers are Indian mobiles. */
export function waNumber(s = '') {
  const plus = /^\s*(\+|00)/.test(s);
  let d = digits(s).replace(/^00/, '');
  if (!plus && /^0[6-9]\d{9}$/.test(d)) d = d.slice(1);
  if (!plus && /^[6-9]\d{9}$/.test(d)) return `91${d}`;
  if (/^91/.test(d)) return /^91[6-9]\d{9}$/.test(d) ? d : null;
  return plus && /^[1-9]\d{7,14}$/.test(d) ? d : null;
}

/* ---------------- sending hours ---------------- */
const inWindow = (t) => {
  const d = new Date(t + IST);
  return d.getUTCDay() !== 0 && d.getUTCHours() >= 10 && d.getUTCHours() < 18;
};
/** The first moment at or after t inside Mon to Sat, 10:00 to 18:00 India time. */
export function slot(t) {
  while (!inWindow(t)) {
    const local = t + IST;
    const midnight = local - (local % DAY);
    t = midnight + (new Date(local).getUTCHours() < 10 ? 0 : DAY) + 10 * HOUR - IST;
  }
  return t;
}

/* ---------------- start ---------------- */
/** Called once an enquiry is stored and is not spam. Returns the row's status, or null when not started. */
export async function enrol(env, lead, t = now()) {
  const phone = waNumber(lead.phone);
  if (!lead.consent || !phone) return null;
  const blocked = await env.DB.prepare('SELECT phone FROM wa_optouts WHERE phone = ?').bind(phone).first();
  if (blocked) return null;
  const on = followupsOn(env);
  // One statement, so two quick submits cannot both start a sequence.
  const r = await env.DB.prepare(
    `INSERT INTO followups (lead_id, phone, name, project_type, consent_text, step, next_at, status, created_at, updated_at)
     SELECT ?, ?, ?, ?, ?, 0, ?, ?, ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM followups WHERE phone = ? AND status <> 'off' AND created_at > ?)`,
  )
    .bind(lead.id, phone, lead.name || '', lead.project_type || '', content.enquiry.whatsappConsent, t, on ? 'active' : 'off', t, t, phone, t - 30 * DAY)
    .run();
  if (!r.meta.changes) return null;
  if (!on) return 'off'; // consent is kept, nothing is sent, now or later
  const f = await env.DB.prepare('SELECT * FROM followups WHERE lead_id = ?').bind(lead.id).first();
  await sendStep(env, f, t);
  return 'active';
}

/* ---------------- send one step ---------------- */
async function sendStep(env, f, t) {
  const step = STEPS[f.step];
  const next = STEPS[f.step + 1];
  const nextAt = next ? slot(Math.max(f.created_at + next.day * DAY, t + 20 * HOUR)) : t;
  // Claim first: move the row on, then send.
  const claim = await env.DB.prepare(
    `UPDATE followups SET step = step + 1, next_at = ?, status = ?, updated_at = ?
     WHERE lead_id = ? AND step = ? AND status = 'active' AND NOT EXISTS (SELECT 1 FROM wa_optouts WHERE phone = followups.phone)`,
  )
    .bind(nextAt, next ? 'active' : 'done', t, f.lead_id, f.step)
    .run();
  if (!claim.meta.changes) return false;

  const r = await sendTo(env, f.phone, {
    type: 'template',
    template: {
      name: step.template,
      language: { code: 'en' },
      components: [{ type: 'body', parameters: step.params(f).map((text) => ({ type: 'text', text })) }],
    },
  });
  await env.DB.prepare(
    'INSERT INTO followup_log (lead_id, step, template, wamid, status, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(f.lead_id, f.step, step.template, r.id || null, r.id ? 'sent' : r.unknown ? 'unknown' : 'failed', r.error || null, t)
    .run();
  if (r.id) {
    await env.DB.prepare('UPDATE followups SET tries = 0 WHERE lead_id = ?').bind(f.lead_id).run();
    return true;
  }
  if (r.unknown) return false; // no answer from Meta: it may have been delivered, so never repeat it
  if (r.code === 131050) {
    await optOut(env, f.phone, t);
    return false;
  }
  // Meta refused it, so nothing was sent: try this step again later, unless they replied meanwhile.
  const tries = (f.tries || 0) + 1;
  await env.DB.prepare(
    `UPDATE followups SET step = ?, tries = ?, next_at = ?, status = ? WHERE lead_id = ? AND step = ? AND status IN ('active', 'done')`,
  )
    .bind(f.step, tries, slot(t + HOUR), tries >= MAX_TRIES ? 'failed' : 'active', f.lead_id, f.step + 1)
    .run();
  return false;
}

/** Every 15 minutes (wrangler.toml [triggers]). */
export async function runDue(env, t = now()) {
  if (!followupsOn(env) || !inWindow(t)) return 0;
  // Long switched off, or failing for weeks: too late to be welcome, so let it go.
  await env.DB.prepare("UPDATE followups SET status = 'done', updated_at = ? WHERE status = 'active' AND created_at < ?").bind(t, t - 21 * DAY).run();
  const due = (
    await env.DB.prepare("SELECT * FROM followups WHERE status = 'active' AND next_at <= ? ORDER BY next_at LIMIT ?")
      .bind(t, BATCH)
      .all()
  ).results;
  let sent = 0;
  for (const f of due) {
    try {
      if (await sendStep(env, f, t)) sent++;
    } catch (e) {
      console.error('follow-up step failed', e?.message);
    }
  }
  return sent;
}

/* ---------------- stop ---------------- */
async function optOut(env, phone, t = now()) {
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO wa_optouts (phone, created_at) VALUES (?, ?)').bind(phone, t),
    env.DB.prepare("UPDATE followups SET status = 'stopped', updated_at = ? WHERE phone = ? AND status <> 'off'").bind(t, phone),
  ]);
}

const STOP =
  /^(please )?(stop|unsubscribe|opt ?out|stop (all|updates|messages|messaging( me)?|texting( me)?|sending( me)? messages)|do not message me|don'?t message me|band karo|बंद करो|रोकें)( please)?$/i;
export const isStop = (s = '') => STOP.test(s.trim().replace(/[.!\s]+$/g, '').replace(/[’]/g, "'").replace(/\s+/g, ' '));

/* ---------------- webhook: messages from customers ---------------- */
const textOf = (m) =>
  clean(m.text?.body || m.button?.text || m.interactive?.button_reply?.title || m.interactive?.list_reply?.title, 3000);

export async function customerMessage(env, m, profileName = '', t = now()) {
  const phone = digits(m.from);
  if (!phone || ['reaction', 'system', 'unsupported'].includes(m.type)) return;
  const text = textOf(m);
  const stop = isStop(text);
  // Stopping comes first and is safe to repeat, so a retried webhook can never lose it.
  if (stop) await optOut(env, phone, t);
  else
    await env.DB.prepare("UPDATE followups SET status = 'replied', updated_at = ? WHERE phone = ? AND status IN ('active', 'done')")
      .bind(t, phone)
      .run();
  // Meta can deliver the same message twice: alert once.
  const fresh = await env.DB.prepare('INSERT OR IGNORE INTO wa_customers (wamid, phone, inbound, created_at) VALUES (?, ?, 1, ?)')
    .bind(m.id, phone, t)
    .run();
  if (!fresh.meta.changes) return;

  const f = await env.DB.prepare('SELECT name, project_type FROM followups WHERE phone = ? ORDER BY created_at DESC LIMIT 1')
    .bind(phone)
    .first();
  if (stop) await sendTo(env, phone, { type: 'text', text: { body: 'Done. You will not get more automatic messages from Studio MESO.' } });
  const wamid = await alertLead(
    env,
    {
      name: f?.name || clean(profileName, 60) || 'WhatsApp contact',
      phone: `+${phone}`,
      project_type: f?.project_type,
      summary: stop ? 'Asked to stop automatic messages. They are now blocked.' : text || `[sent a ${m.type}; ask them to email it, this number cannot show files]`,
    },
    stop ? 'WhatsApp STOP' : 'WhatsApp reply',
  );
  if (wamid)
    await env.DB.prepare('INSERT OR IGNORE INTO wa_customers (wamid, phone, inbound, created_at) VALUES (?, ?, 0, ?)')
      .bind(wamid, phone, t)
      .run();
}

/* ---------------- webhook: the studio swipe-replies ---------------- */
/** Returns true when the quoted alert belongs to a customer or a form lead, and the reply was dealt with. */
export async function studioReply(env, quotedId, leadId, text, t = now()) {
  const c = quotedId && (await env.DB.prepare('SELECT phone FROM wa_customers WHERE wamid = ?').bind(quotedId).first());
  const f = leadId && (await env.DB.prepare('SELECT phone FROM followups WHERE lead_id = ?').bind(leadId).first());
  const phone = c?.phone || f?.phone;
  if (!phone) return false;
  if (text.toLowerCase() === '/stop') {
    await env.DB.prepare("UPDATE followups SET status = 'stopped', updated_at = ? WHERE phone = ? AND status = 'active'").bind(t, phone).run();
    await forwardText(env, `Follow-ups to +${phone} are off.`);
    return true;
  }
  // Free text is allowed only for 24 h after the customer last wrote.
  const last = await env.DB.prepare('SELECT MAX(created_at) AS at FROM wa_customers WHERE phone = ? AND inbound = 1').bind(phone).first();
  if (!last?.at || last.at < t - DAY) {
    await forwardText(env, `Not sent. WhatsApp allows a reply here only within 24 hours of the customer's last message. Please call +${phone}. To end their follow-ups, swipe-reply /stop.`);
    return true;
  }
  // A person is talking to them now, so the automatic messages end.
  await env.DB.prepare("UPDATE followups SET status = 'replied', updated_at = ? WHERE phone = ? AND status = 'active'").bind(t, phone).run();
  const r = await sendTo(env, phone, { type: 'text', text: { body: text } });
  if (!r.id) await forwardText(env, `Your reply to +${phone} may not have been delivered. Please call them.`);
  return true;
}

/* ---------------- webhook: delivery reports and WhatsApp's own "stop" button ---------------- */
export async function deliveryStatus(env, s, t = now()) {
  const code = s.errors?.[0]?.code;
  const r = await env.DB.prepare(
    `UPDATE followup_log SET status = ?, error = COALESCE(?, error) WHERE wamid = ? AND NOT (status = 'read' AND ? IN ('sent', 'delivered')) AND NOT (status = 'delivered' AND ? = 'sent')`,
  )
    .bind(s.status, code ? `${code} ${s.errors[0].title || ''}`.trim() : null, s.id, s.status, s.status)
    .run();
  if (s.status !== 'failed' || !r.meta.changes) return;
  if (code === 131050) await optOut(env, digits(s.recipient_id), t);
  // 131026: not reachable on WhatsApp, so later steps cannot arrive either
  if (code === 131026)
    await env.DB.prepare(
      "UPDATE followups SET status = 'failed', updated_at = ? WHERE status IN ('active', 'done') AND lead_id = (SELECT lead_id FROM followup_log WHERE wamid = ?)",
    )
      .bind(t, s.id)
      .run();
}
export async function preference(env, p, t = now()) {
  if (p.category === 'marketing_messages' && p.value === 'stop') await optOut(env, digits(p.wa_id), t);
}

/* ---------------- numbers for the health page and digest ---------------- */
export async function followupStats(env, since) {
  const by = (await env.DB.prepare('SELECT status, COUNT(*) AS n FROM followups GROUP BY status').all()).results;
  const sent = await env.DB.prepare("SELECT COUNT(*) AS n FROM followup_log WHERE created_at > ? AND status IN ('sent', 'delivered', 'read')").bind(since).first();
  const failed = await env.DB.prepare("SELECT COUNT(*) AS n FROM followup_log WHERE created_at > ? AND status IN ('failed', 'unknown')").bind(since).first();
  return { ...Object.fromEntries(by.map((r) => [r.status, r.n])), sent24h: sent?.n ?? 0, failed24h: failed?.n ?? 0 };
}
export const followupList = async (env) =>
  (
    await env.DB.prepare(
      `SELECT f.*, (SELECT json_group_array(json_object('step', l.step, 'template', l.template, 'status', l.status, 'error', l.error, 'at', l.created_at))
         FROM followup_log l WHERE l.lead_id = f.lead_id) AS log FROM followups f ORDER BY f.created_at DESC LIMIT 1000`,
    ).all()
  ).results.map((r) => ({ ...r, log: JSON.parse(r.log) }));
