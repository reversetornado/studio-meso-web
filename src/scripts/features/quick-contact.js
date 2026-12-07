/**
 * Floating MESO mark + one-tap contact sheet.
 *
 * "Send photos of your space" delivery, in order of preference:
 *   1. contact.uploadEndpoint set in content/site.json -> POST multipart/form-data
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

  if (contact.uploadEndpoint) {
    const fd = new FormData();
    fd.append('name', name);
    fd.append('phone', phone);
    fd.append('source', 'website-quick-contact');
    files.forEach((f) => fd.append('photos[]', f, f.name));
    msg.textContent = 'Sending...';
    try {
      const r = await fetch(contact.uploadEndpoint, { method: 'POST', body: fd });
      if (!r.ok) throw new Error(r.status);
      msg.textContent = 'Sent. Thank you, we will call you back.';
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

export function initQuickContact() {
  $('#fab').addEventListener('click', open);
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
