/**
 * Phone line and call-backs, through Twilio Programmable Voice (an Indian
 * virtual number from Twilio, or Exotel with its Twilio-compatible
 * "Passthru/TwiML" flows, works the same way).
 *
 * Off until these are set:
 *   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_NUMBER  (the studio's virtual number, +91...)
 * Optional:
 *   STUDIO_PHONE    where live calls ring during studio hours (+9198...)
 *   VOICE_AUTODIAL  "on": a website call-back request rings the studio phone
 *                   first and connects the visitor when someone picks up
 *
 * Calls to the virtual number (webhook: <worker>/v1/voice/incoming):
 *   studio hours -> rings STUDIO_PHONE for 20 s; no answer -> voicemail
 *   after hours  -> greeting + voicemail
 * Each voicemail becomes a lead (with the recording and Twilio's transcript)
 * and a WhatsApp alert.
 */
const esc = (s = '') => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);
const twiml = (inner) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`, {
    headers: { 'content-type': 'text/xml' },
  });

export const voiceOn = (env) => !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_NUMBER);

/** Studio hours in India time: Mon to Sat, 9:00 to 18:00. */
export function inHours(d = new Date()) {
  const ist = new Date(d.getTime() + 5.5 * 3600_000);
  const day = ist.getUTCDay(),
    h = ist.getUTCHours() + ist.getUTCMinutes() / 60;
  return day !== 0 && h >= 9 && h < 18;
}

/** Twilio request signature: base64(HMAC-SHA1(token, url + sorted key/value pairs)). */
export async function verifyTwilio(env, url, params, header) {
  if (!env.TWILIO_AUTH_TOKEN || !header) return false;
  const data = url + [...params.keys()].sort().map((k) => k + params.get(k)).join('');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.TWILIO_AUTH_TOKEN),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const mac = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)))));
  if (mac.length !== header.length) return false;
  let diff = 0;
  for (let i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ header.charCodeAt(i);
  return diff === 0;
}

const voicemail = (origin) =>
  `<Say voice="Polly.Aditi">Please leave your name, number and a few words about your project after the tone. We will call you back.</Say>` +
  `<Record maxLength="120" playBeep="true" action="${origin}/v1/voice/recording" transcribe="true" transcribeCallback="${origin}/v1/voice/transcription"/>` +
  `<Say voice="Polly.Aditi">We did not catch a message. Goodbye.</Say>`;

export function incoming(env, origin, now = new Date()) {
  const hello = `<Say voice="Polly.Aditi">Hello, you have reached Studio MESO, spatial and communication design.</Say>`;
  if (env.STUDIO_PHONE && inHours(now))
    return twiml(
      `${hello}<Say voice="Polly.Aditi">Connecting you to the studio.</Say>` +
        `<Dial timeout="20" action="${origin}/v1/voice/after" callerId="${esc(env.TWILIO_NUMBER)}">${esc(env.STUDIO_PHONE)}</Dial>`,
    );
  return twiml(
    `${hello}<Say voice="Polly.Aditi">The studio is open Monday to Saturday, 9 a.m. to 6 p.m.</Say>${voicemail(origin)}`,
  );
}

export function afterDial(params, origin) {
  const st = params.get('DialCallStatus');
  if (st === 'completed' || st === 'answered') return twiml('<Hangup/>');
  return twiml(`<Say voice="Polly.Aditi">Sorry, everyone is busy right now.</Say>${voicemail(origin)}`);
}

export const hangup = () => twiml('<Say voice="Polly.Aditi">Thank you. Goodbye.</Say><Hangup/>');

/**
 * Website call-back with VOICE_AUTODIAL=on: ring the studio phone; when someone
 * answers, Twilio reads out who asked and connects the visitor.
 */
export async function autodial(env, req) {
  if (!voiceOn(env) || env.VOICE_AUTODIAL !== 'on' || !env.STUDIO_PHONE || !req.phone) return null;
  const to = req.phone.replace(/[^\d+]/g, '');
  const e164 = to.startsWith('+') ? to : to.length === 10 ? `+91${to}` : `+${to}`;
  const inner =
    `<Say voice="Polly.Aditi">Website call back request from ${esc(req.name || 'a visitor')}${req.topic ? `, about ${esc(req.topic)}` : ''}. Connecting now.</Say>` +
    `<Dial callerId="${esc(env.TWILIO_NUMBER)}">${esc(e164)}</Dial>`;
  const body = new URLSearchParams({
    To: env.STUDIO_PHONE,
    From: env.TWILIO_NUMBER,
    Twiml: `<Response>${inner}</Response>`,
  });
  try {
    const r = await fetch(
      `${env.TWILIO_API_URL || 'https://api.twilio.com'}/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Calls.json`,
      {
        method: 'POST',
        headers: {
          authorization: 'Basic ' + btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`),
          'content-type': 'application/x-www-form-urlencoded',
        },
        body,
      },
    );
    const d = await r.json().catch(() => ({}));
    if (!r.ok) console.error('autodial failed', r.status, JSON.stringify(d).slice(0, 200));
    return r.ok ? d.sid : null;
  } catch (e) {
    console.error('autodial failed', e.message);
    return null;
  }
}
