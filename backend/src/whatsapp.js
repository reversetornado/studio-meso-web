/**
 * WhatsApp Cloud API (Meta). The studio phone gets:
 *   - a template alert for every new lead and every "please join" request
 *     (templates work even when the studio has not messaged this number in 24 h)
 *   - plain-text forwards of visitor messages while a person is handling the chat
 * The studio replies by swiping "Reply" on any of those messages; the webhook
 * maps the quoted message id back to the conversation.
 */
const graph = (env) => env.WA_GRAPH_URL || 'https://graph.facebook.com/v21.0';

async function send(env, body) {
  if (!env.WA_TOKEN || !env.WA_PHONE_ID || !env.OWNER_WHATSAPP) return null; // not configured yet
  const r = await fetch(`${graph(env)}/${env.WA_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.WA_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: env.OWNER_WHATSAPP, ...body }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error('whatsapp send failed', r.status, JSON.stringify(d).slice(0, 300));
    return null;
  }
  return d.messages?.[0]?.id || null;
}

/** Send to a customer. { id } when Meta accepted it, { error, code } when refused, { unknown } when there was no clear answer. */
export async function sendTo(env, to, body) {
  if (!env.WA_TOKEN || !env.WA_PHONE_ID) return { error: 'not configured' };
  try {
    const r = await fetch(`${graph(env)}/${env.WA_PHONE_ID}/messages`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.WA_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, ...body }),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.messages?.[0]?.id) return { id: d.messages[0].id };
    const error = `${r.status} ${d.error?.code || ''} ${d.error?.message || ''}`.trim().slice(0, 300);
    console.error('whatsapp customer send failed', error);
    return r.ok || r.status >= 500 ? { unknown: true, error } : { error, code: d.error?.code };
  } catch (e) {
    console.error('whatsapp customer send failed', e?.message);
    return { unknown: true, error: String(e?.message).slice(0, 300) };
  }
}

const clip = (s, n) =>
  String(s || '-')
    .replace(/\s+/g, ' ')
    .slice(0, n) || '-';

/**
 * Template "meso_lead_alert" (create it in WhatsApp Manager, category Utility, language en):
 *   "New enquiry ({{1}}): {{2}}, {{3}}. {{4}}  Phone: {{5}}. Reply to this message to answer them in the website chat."
 */
export async function alertLead(env, lead, title = 'website') {
  const [wamid] = await Promise.all([sendTemplate(env, lead, title), emailAlert(env, lead, title)]);
  return wamid;
}

function sendTemplate(env, lead, title) {
  return send(env, {
    type: 'template',
    template: {
      name: env.WA_TEMPLATE || 'meso_lead_alert',
      language: { code: 'en' },
      components: [
        {
          type: 'body',
          parameters: [
            clip(title, 40),
            clip(lead.name, 60),
            clip([lead.project_type, lead.city].filter(Boolean).join(', '), 80),
            clip(lead.summary, 500),
            clip(lead.phone || lead.email, 40),
          ].map((text) => ({ type: 'text', text })),
        },
      ],
    },
  });
}

/** Free-form text: allowed for 24 h after the studio last wrote to the business number. */
export function forwardText(env, text) {
  return send(env, { type: 'text', text: { body: clip(text, 3900) } });
}

export async function verifySignature(env, raw, header) {
  if (!env.WA_APP_SECRET || !header?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.WA_APP_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  const want = header.slice(7);
  if (want.length !== hex.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

/**
 * Optional email copy of every alert, through Resend (resend.com). Set the
 * secrets RESEND_API_KEY and ALERT_EMAIL (comma-separated for several people);
 * ALERT_FROM must be an address on a domain verified in Resend, and until then
 * "onboarding@resend.dev" works for sending to the Resend account's own email.
 * Email cannot be replied into the chat; WhatsApp swipe-reply does that.
 */
export async function emailAlert(env, lead, title) {
  if (!env.RESEND_API_KEY || !env.ALERT_EMAIL) return null;
  const lines = [
    ['Source', title],
    ['Name', lead.name],
    ['Phone', lead.phone],
    ['Email', lead.email],
    ['Project', [lead.project_type, lead.city].filter(Boolean).join(', ')],
    ['Summary', lead.summary],
  ].filter(([, v]) => v);
  try {
    const r = await fetch(env.EMAIL_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.ALERT_FROM || 'Studio MESO website <onboarding@resend.dev>',
        to: env.ALERT_EMAIL.split(',').map((x) => x.trim()),
        subject: `New enquiry (${clip(title, 40)}): ${clip(lead.name, 60)}`,
        text: lines.map(([k, v]) => `${k}: ${clip(v, 1500)}`).join('\n') + '\n\nFull history: admin CSV export.',
        ...(lead.email ? { reply_to: lead.email } : {}),
      }),
    });
    if (!r.ok) console.error('email alert failed', r.status, (await r.text()).slice(0, 300));
    return r.ok;
  } catch (e) {
    console.error('email alert failed', e.message);
    return null;
  }
}
