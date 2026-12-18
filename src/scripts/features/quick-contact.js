/**
 * Floating MESO mark + one-tap contact sheet.
 *
 * "Send photos of your space" delivery, in order of preference:
 *   1. contact.enquiryEndpoint (the site's one sending address) set in content/site.json -> POST multipart/form-data
 *      fields: name, phone, source, photos[] (see docs/ARCHITECTURE.md)
 *   2. Phones (Web Share with files): opens the share sheet with the photos
 *      attached so the visitor picks Mail or WhatsApp
 *   3. Otherwise: opens a pre-filled email and asks the visitor to attach them
 */
import { $, siteData, escapeHtml } from '../core/util.js';
import { state } from '../core/state.js';
import { blip } from './audio.js';

let files = [];
let lastFocus = null;

function open() {
  lastFocus = document.activeElement;
  const sheet = $('#sheet'),
    scrim = $('#scrim');
  sheet.hidden = false;
  scrim.hidden = false;
  requestAnimationFrame(() => {
    sheet.classList.add('show');
    scrim.classList.add('show');
  });
  document.body.classList.add('sheet-open');
  state.lenis?.stop();
  sheet.querySelector('.qa-i')?.focus({ preventScroll: true });
  blip(660, 0.5, 0.05);
}

function close() {
  const sheet = $('#sheet'),
    scrim = $('#scrim');
  sheet.classList.remove('show');
  scrim.classList.remove('show');
  document.body.classList.remove('sheet-open');
  if (state.entered && !state.pageOpen) state.lenis?.start();
  setTimeout(() => {
    sheet.hidden = true;
    scrim.hidden = true;
  }, 400);
  lastFocus?.focus?.({ preventScroll: true });
}

function preview() {
  $('#upPrev').innerHTML =
    files
      .slice(0, 8)
      .map((f) => `<img src="${URL.createObjectURL(f)}" alt="${escapeHtml(f.name)}">`)
      .join('') + (files.length > 8 ? `<span class="up-more">+${files.length - 8}</span>` : '');
  $('#upForm').hidden = files.length === 0;
  // with photos picked, the chat log gives up height so the sheet never needs
  // a second scrollbar; name and phone carry over from the chat if given
  $('#sheet').classList.toggle('has-photos', files.length > 0);
  const b = state.brief || {};
  if (b.name && !$('#upName').value) $('#upName').value = b.name;
  if (b.phone && !$('#upPhone').value) $('#upPhone').value = b.phone;
  const log = $('#chatLog');
  log.scrollTop = log.scrollHeight;
  $('#upMsg').textContent = files.length ? `${files.length} photo${files.length > 1 ? 's' : ''} ready.` : '';
}

async function send() {
  const { contact } = siteData;
  const name = $('#upName').value.trim(),
    phone = $('#upPhone').value.trim();
  const msg = $('#upMsg');
  const note = `Hello Studio MESO, here are photos of my space.\nName: ${name || '-'}\nPhone: ${phone || '-'}`;

  const endpoint = contact.enquiryEndpoint || contact.uploadEndpoint;
  if (endpoint) {
    const fd = new FormData();
    fd.append('name', name);
    fd.append('phone', phone);
    fd.append('source', 'website-quick-contact');
    files.forEach((f) => fd.append('photos[]', f, f.name));
    msg.textContent = 'Sending...';
    try {
      const r = await fetch(endpoint, { method: 'POST', body: fd });
      if (!r.ok) throw new Error(r.status);
      msg.textContent = 'Sent. Thank you, we will call you back.';
      window.mesoTrack?.('enquiry_sent', { method: 'photos' });
      blip(880, 1, 0.05);
      files = [];
      preview();
    } catch {
      msg.textContent = `Could not send right now. Please email the photos to ${contact.email}.`;
    }
    return;
  }

  if (navigator.canShare && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, title: 'Photos of my space', text: `${note}\n\nPlease send to ${contact.email}` });
      msg.textContent = `Shared. If you chose Mail, send it to ${contact.email}.`;
    } catch {
      /* visitor cancelled */
    }
    return;
  }

  location.href = `mailto:${contact.email}?subject=${encodeURIComponent('Photos of my space')}&body=${encodeURIComponent(note + '\n\n(Photos attached)')}`;
  msg.textContent = `Your mail app is opening with ${contact.email} filled in. Attach the photos you picked, then send.`;
}

/* ---------- studio clock (India time) beside the chat button ---------- */
const IST = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
const IST24 = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false });
function studioClock() {
  const pill = $('#fabTime'),
    line = $('#sheetTime');
  if (!pill) return;
  const tick = () => {
    const now = new Date();
    const parts = Object.fromEntries(IST.formatToParts(now).map((p) => [p.type, p.value]));
    const h = +IST24.format(now);
    const time = `${parts.hour}:${parts.minute} ${(parts.dayPeriod || '').toUpperCase()}`;
    // studio hours: Mon to Sat, 9 am to 6 pm India time
    const open = parts.weekday !== 'Sun' && h >= 9 && h < 18;
    pill.classList.toggle('open', open);
    pill.querySelector('span').textContent = `${time} IST`;
    pill.querySelector('b').textContent = open ? 'Studio open' : 'Studio closed';
    // the mascot's greeting at the end of the page follows India time too
    const hi = $('#byeHi');
    if (hi)
      hi.textContent =
        h < 5 || h >= 22
          ? 'Up late? So are our ideas.'
          : h < 12
            ? 'Good morning!'
            : h < 17
              ? 'Good afternoon!'
              : 'Good evening!';
    const greet =
      h < 5
        ? 'Up late? Us too.'
        : h < 12
          ? 'Good morning!'
          : h < 17
            ? 'Good afternoon!'
            : h < 22
              ? 'Good evening!'
              : 'Up late? Us too.';
    const sh = $('#sheetHi');
    if (sh) sh.textContent = greet;
    // the "ring us anytime" card at the end carries the same clock
    const rc = $('#reachClock');
    if (rc) {
      rc.innerHTML = `${parts.hour}:${parts.minute}<small>${(parts.dayPeriod || '').toUpperCase()}</small>`;
      const ro = $('#reachOpen');
      ro.classList.toggle('open', open);
      ro.querySelector('span').textContent = open
        ? 'We’re in the studio, pick up the phone'
        : parts.weekday === 'Sun'
          ? 'Sunday rest, we’ll call you back Monday'
          : h < 9
            ? 'Coffee first, we open at 9 am'
            : 'Done for the day, back at 9 am';
    }
    const sc = $('#sheetClock');
    if (sc) sc.textContent = `${time} in Delhi`;
    if (line)
      line.textContent = open
        ? 'Kajal and the team are in the studio right now. Most messages get a reply within the hour.'
        : parts.weekday === 'Sun'
          ? 'It’s Sunday, so the studio is resting. Leave a note and we’ll reply first thing Monday.'
          : 'The studio opens at 9 am. Leave a note and it’ll be the first thing we read.';
    pill.querySelector('b').textContent = open ? 'Studio open' : h < 9 ? 'Opens at 9 am' : 'Back at 9 am';
  };
  tick();
  setInterval(tick, 30000);
}

export function initQuickContact() {
  studioClock();
  // the same button opens and closes, so closing happens where you tapped
  $('#fab').addEventListener('click', () => (document.body.classList.contains('sheet-open') ? close() : open()));
  $('#scrim').addEventListener('click', close);
  $('#sheet').addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) close();
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#sheet').hidden) close();
  });
  $('#upFiles').addEventListener('change', (e) => {
    files = [...e.target.files];
    preview();
  });
  $('#upSend').addEventListener('click', send);
}
