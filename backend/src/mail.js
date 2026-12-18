/**
 * Automated email replies, through Resend (resend.com). Uses the same
 * RESEND_API_KEY as the studio alerts. Off until these are set:
 *   RESEND_API_KEY
 *   REPLY_FROM     e.g. "Studio MESO <hey@studiomeso.co.in>" (domain verified in Resend)
 * Optional:
 *   AUTO_REPLY     "off" to stop visitor auto-replies without removing the key
 *
 * A reply is sent only AFTER the message is safely stored, and it says only
 * what is true: we received it, and when the studio usually answers.
 */
import content from '../../content/site.json';

const { contact, site } = content;

const HOURS = `${contact.hours}, Monday to Saturday`;

const SUBJECTS = {
  enquiry: 'We have your enquiry',
  application: 'We have your application',
  callback: 'We will call you back',
  service: 'Your service request',
  email: 'Re: ',
  voicemail: 'We got your voicemail',
};

function body(kind, d, aiLine) {
  const hi = d.name ? `Hello ${d.name.split(' ')[0]},` : 'Hello,';
  const lines = {
    enquiry: 'Thank you for writing to Studio MESO. Your enquiry has reached our team, and a designer will get back to you, usually within working hours on the same day.',
    application: `Thank you for applying${d.role ? ` for ${d.role}` : ''} at Studio MESO. Our team reads every application. If your profile fits a current opening, we will contact you to talk further.`,
    callback: `Thank you. We have your request for a call back${d.best_time ? ` (${d.best_time})` : ''}. Someone from the studio will call you on ${d.phone || 'the number you gave'}.`,
    service: `Thank you. We have logged your service request as ${d.ticket}. Our project care team will contact you${d.urgency === 'urgent' ? ' as a priority' : ' within working hours'}.`,
    email: 'Thank you for your email. It has reached the Studio MESO team, and we will reply within working hours.',
    voicemail: 'Thank you for your voicemail. Our team will call you back within working hours.',
  };
  return [
    hi,
    '',
    lines[kind] || lines.enquiry,
    ...(aiLine ? ['', aiLine] : []),
    '',
    `Studio hours: ${HOURS}.`,
    `WhatsApp or call: ${contact.phoneDisplay}`,
    `Email: ${contact.email}`,
    '',
    'Warm regards,',
    `Team ${site.name}`,
    site.url,
    '',
    '(This is an automatic reply so you know your message arrived. A person from the studio will follow up.)',
  ].join('\n');
}

export const autoReplyOn = (env) => !!(env.RESEND_API_KEY && env.REPLY_FROM && env.AUTO_REPLY !== 'off');

/** Send one auto-reply. kind: enquiry | application | callback | service | email | voicemail */
export async function autoReply(env, kind, d, aiLine = '') {
  if (!autoReplyOn(env) || !d.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return null;
  const subject = kind === 'email' ? `${SUBJECTS.email}${(d.subject || 'your email').slice(0, 120)}` : SUBJECTS[kind];
  try {
    const r = await fetch(env.EMAIL_API_URL || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.REPLY_FROM,
        to: [d.email],
        subject,
        text: body(kind, d, aiLine),
        reply_to: contact.email,
        headers: { 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' },
      }),
    });
    if (!r.ok) console.error('auto-reply failed', r.status, (await r.text()).slice(0, 300));
    return r.ok;
  } catch (e) {
    console.error('auto-reply failed', e.message);
    return null;
  }
}

/** Mail that must never get an auto-reply (prevents loops with other robots). */
export function isAutomated(from = '', headers = {}) {
  const get = (k) => (typeof headers.get === 'function' ? headers.get(k) : headers[k]) || '';
  return (
    /(no-?reply|mailer-daemon|postmaster|bounce|notifications?@)/i.test(from) ||
    /auto-(replied|generated)/i.test(get('auto-submitted')) ||
    /bulk|list|junk/i.test(get('precedence')) ||
    !!get('list-id')
  );
}
