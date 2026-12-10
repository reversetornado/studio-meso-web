/**
 * Chat in the contact sheet.
 *
 * Two modes, chosen by content/site.json -> contact.chatEndpoint:
 *
 *  1. Live (endpoint set): messages go to the backend in backend/ (Cloudflare
 *     Worker). An AI assistant answers, saves the lead, and alerts the studio
 *     on WhatsApp. When someone at the studio replies from their phone, the
 *     reply shows here (polled from /v1/chat/:id/updates) marked "Studio MESO team".
 *       POST {endpoint}/v1/chat            { conversationId?, message, page }
 *            -> { conversationId, reply, cursor }
 *       GET  {endpoint}/v1/chat/:id/updates?after=cursor
 *            -> { messages: [{ id, role: 'assistant'|'staff', text }], cursor }
 *
 *  2. Guided (no endpoint, or the backend is unreachable): a short scripted
 *     brief (type, city, timing, name, phone) that ends in a pre-filled
 *     WhatsApp message and email to the studio. No lead is lost.
 */
import { state } from '../core/state.js';
import { $, siteData, escapeHtml } from '../core/util.js';
import { blip } from './audio.js';

const KEY = 'meso-chat';
const TIMING = ['This month', 'In 1 to 3 months', 'Later this year', 'Just exploring'];

let log, chips, endpoint, convo, cursor, pollT, step, brief;

const save = () => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ convo, cursor, html: log.innerHTML }));
  } catch {}
};

function say(text, who = 'bot', opts = {}) {
  const el = document.createElement('div');
  el.className = `msg ${who}${opts.staff ? ' bot staff' : ''}`;
  el.innerHTML = opts.html ? text : escapeHtml(text);
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
  save();
  return el;
}

function typing(on) {
  $('.msg.typing', log)?.remove();
  if (on) {
    const t = say('', 'bot');
    t.classList.add('typing');
    t.innerHTML = '<i></i><i></i><i></i>';
  }
}

function setChips(list) {
  chips.innerHTML = (list || []).map((c) => `<button class="chip" type="button">${escapeHtml(c)}</button>`).join('');
}

/* ---------------- guided mode ---------------- */
const STEPS = [
  { k: 'type', ask: null },
  { k: 'city', ask: 'Lovely. Which city is the project in?' },
  { k: 'when', ask: 'And when would you like to start?', chips: TIMING },
  { k: 'name', ask: 'What name should we use for you?' },
  { k: 'phone', ask: 'And the best phone or WhatsApp number to reach you?' },
];

function guided(text) {
  brief[STEPS[step].k] = text;
  state.brief = brief; // lets the photo form prefill name and phone
  step++;
  if (step < STEPS.length) {
    const s = STEPS[step];
    setTimeout(() => {
      say(s.ask);
      setChips(s.chips);
    }, 450);
    return;
  }
  const { contact } = siteData;
  const msg = `Hello Studio MESO, I'd like to discuss a project.\nType: ${brief.type}\nCity: ${brief.city}\nStart: ${brief.when}\nName: ${brief.name}\nPhone: ${brief.phone}`;
  const wa = `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(msg)}`;
  const mail = `mailto:${contact.email}?subject=${encodeURIComponent(`Project enquiry: ${brief.type}, ${brief.city}`)}&body=${encodeURIComponent(msg)}`;
  setTimeout(() => {
    say(
      `Thank you, ${escapeHtml(brief.name)}. Your brief is ready. Send it to the studio on WhatsApp and the team will reply personally, usually within a few working hours.<br><a class="btn btn-primary btn-sm" href="${wa}" target="_blank" rel="noopener">Send on WhatsApp</a> <a class="btn btn-sm" href="${mail}">Email instead</a>`,
      'bot',
      { html: true },
    );
    setChips([]);
    window.gtag?.('event', 'generate_lead', { method: 'chat_guided', project_type: brief.type });
  }, 450);
}

/* ---------------- live mode ---------------- */
async function live(text) {
  typing(true);
  try {
    const r = await fetch(`${endpoint}/v1/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ conversationId: convo, message: text, page: location.pathname + location.hash }),
    });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    convo = d.conversationId;
    cursor = d.cursor ?? cursor;
    typing(false);
    if (d.reply) say(d.reply);
    setChips(d.chips || []);
    poll();
  } catch {
    typing(false);
    endpoint = ''; // fall back for the rest of this visit
    say('Our assistant is offline for a moment, so let me take your brief directly.');
    step = 0;
    brief = {};
    guided(text);
  }
}

function poll() {
  clearTimeout(pollT);
  if (!endpoint || !convo) return;
  pollT = setTimeout(
    async () => {
      try {
        const r = await fetch(
          `${endpoint}/v1/chat/${encodeURIComponent(convo)}/updates?after=${encodeURIComponent(cursor || '')}`,
        );
        if (r.ok) {
          const d = await r.json();
          for (const m of d.messages || []) {
            say(m.text, 'bot', { staff: m.role === 'staff' });
            if (m.role === 'staff') blip(880, 0.6, 0.05);
          }
          cursor = d.cursor ?? cursor;
          save();
        }
      } catch {}
      if (!$('#sheet').hidden || document.visibilityState === 'visible') poll();
    },
    document.hidden ? 20000 : 5000,
  );
}

function send(text) {
  text = text.trim();
  if (!text) return;
  say(text, 'me');
  setChips([]);
  blip(720, 0.3, 0.03);
  if (endpoint) live(text);
  else guided(text);
}

export function initChat() {
  log = $('#chatLog');
  chips = $('#chatChips');
  if (!log) return;
  endpoint = (siteData.contact?.chatEndpoint || '').replace(/\/$/, '');
  step = 0;
  brief = {};
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (s && endpoint && s.convo) {
      ({ convo, cursor } = s);
      log.innerHTML = s.html;
      poll();
    }
  } catch {}
  if (!log.children.length) {
    say(siteData.chat?.hello || 'Hello. What are you planning?');
    setChips(siteData.chat?.chips);
  }
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (b) send(b.textContent);
  });
  $('#chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const i = $('#chatText');
    send(i.value);
    i.value = '';
  });
}
