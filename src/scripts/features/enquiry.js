/**
 * Enquiry forms (contact page and the home page pop-up).
 *
 * The sending address is ONE setting: content/site.json -> contact.enquiryEndpoint.
 *  - set:   the form POSTs multipart/form-data there (name, email, phone, type,
 *           message, source, photos[]) and opens thank-you/ when the server says ok
 *  - empty: nothing leaves the page. The visitor is never told the message was
 *           sent; they get the enquiry ready to send by WhatsApp or email.
 */
import { $$, siteData } from '../core/util.js';

const MAX_FILES = 8;
const MAX_MB = 10;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[\d\s()-]{8,20}$/;

function check(f, files) {
  const v = (n) => f.elements[n].value.trim();
  const errs = {};
  if (!v('name')) errs.name = 'Please tell us your name.';
  if (!v('email')) errs.email = 'Please add your email so we can reply.';
  else if (!EMAIL.test(v('email'))) errs.email = 'That email looks incomplete. Check for a typo, like name@company.com.';
  if (v('phone') && !PHONE.test(v('phone'))) errs.phone = 'Use digits only, with the country code, like +91 98915 03409.';
  if (!v('message')) errs.message = 'A few lines about the project help us reply properly.';
  else if (v('message').length < 10) errs.message = 'Please write a little more, at least 10 characters.';
  if (files.length > MAX_FILES) errs.photos = `Up to ${MAX_FILES} photos, please. You picked ${files.length}.`;
  else if (files.some((x) => !x.type.startsWith('image/'))) errs.photos = 'Photos only, please (JPG, PNG, HEIC or WebP).';
  else if (files.some((x) => x.size > MAX_MB * 1024 * 1024)) errs.photos = `Each photo must be under ${MAX_MB} MB.`;
  return errs;
}

function show(f, errs) {
  const LABEL = { name: 'Name', email: 'Email', phone: 'Phone', message: 'Project', photos: 'Photos' };
  for (const n of ['name', 'email', 'phone', 'message', 'photos']) {
    const el = f.elements[n];
    const msg = f.querySelector(`#${f.dataset.source}${n[0].toUpperCase() + n.slice(1)}Err`);
    el.setAttribute('aria-invalid', String(!!errs[n]));
    el.closest('label, .enq-files')?.classList.toggle('bad', !!errs[n]);
    if (msg) msg.textContent = errs[n] || '';
  }
  const sum = f.querySelector('.enq-sum');
  const keys = Object.keys(errs);
  sum.hidden = !keys.length;
  sum.textContent = keys.length
    ? `Please check ${keys.length === 1 ? 'one field' : keys.length + ' fields'}: ${keys.map((k) => LABEL[k]).join(', ')}.`
    : '';
  if (keys.length) f.elements[keys[0]].focus();
}

function textOf(f) {
  const v = (n) => f.elements[n].value.trim();
  return `Hello Studio MESO,\n\nName: ${v('name')}\nCompany: ${v('company') || '-'}\nEmail: ${v('email')}\nPhone: ${v('phone') || '-'}\nProject: ${v('type')}\n\n${v('message')}`;
}

export function initEnquiry() {
  const { contact } = siteData;
  const endpoint = contact.enquiryEndpoint || '';
  $$('[data-enq]').forEach((f) => {
    let files = [];
    const input = f.elements.photos;
    const prev = f.querySelector('.enq-prev');
    const draw = () => {
      prev.replaceChildren(
        ...files.map((file, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'enq-thumb';
          b.setAttribute('aria-label', `Remove photo ${file.name}`);
          const im = new Image();
          im.alt = '';
          im.src = URL.createObjectURL(file);
          b.append(im);
          b.onclick = () => {
            files.splice(i, 1);
            draw();
          };
          return b;
        }),
      );
      if (files.length) {
        const n = document.createElement('span');
        n.className = 'enq-count';
        n.textContent = `${files.length} photo${files.length > 1 ? 's' : ''}. Tap one to remove it.`;
        prev.append(n);
      }
    };
    input.addEventListener('change', () => {
      files = [...files, ...input.files];
      input.value = '';
      draw();
      show(f, (({ photos }) => (photos ? { photos } : {}))(check(f, files)));
    });
    // fix messages as people type, once they have tried to send
    f.addEventListener('input', () => f.dataset.tried && show(f, check(f, files)));

    const ready = f.querySelector('.enq-ready');
    const grid = f.querySelector('.enq-grid');
    f.querySelector('[data-edit]').addEventListener('click', () => {
      ready.hidden = true;
      grid.hidden = false;
      f.elements.name.focus();
    });
    f.querySelector('[data-send="copy"]').addEventListener('click', async (e) => {
      try {
        await navigator.clipboard.writeText(textOf(f));
        e.target.textContent = 'Copied';
      } catch {
        e.target.textContent = 'Select the text below to copy';
      }
    });
    ready.querySelector('[data-send="wa"]').addEventListener('click', () => window.mesoTrack?.('whatsapp_click', { from: 'enquiry' }));
    ready.querySelector('[data-send="mail"]').addEventListener('click', () => window.mesoTrack?.('email_click', { from: 'enquiry' }));

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      f.dataset.tried = '1';
      const errs = check(f, files);
      show(f, errs);
      if (Object.keys(errs).length) return;
      if (f.elements.website.value) return; // bots fill the hidden field
      const txt = textOf(f);

      if (!endpoint) {
        // no sending address yet: hand the visitor a ready-made message
        ready.querySelector('[data-send="wa"]').href = `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(txt)}`;
        ready.querySelector('[data-send="mail"]').href = `mailto:${contact.email}?subject=${encodeURIComponent('Project enquiry: ' + f.elements.type.value)}&body=${encodeURIComponent(txt)}`;
        ready.querySelector('.enq-text').textContent = txt;
        ready.querySelector('.enq-photos').hidden = !files.length;
        grid.hidden = true;
        ready.hidden = false;
        ready.focus();
        return;
      }

      const btn = f.querySelector('[type=submit]');
      const label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = 'Sending…';
      const fd = new FormData();
      for (const n of ['name', 'email', 'phone', 'type']) fd.append(n, f.elements[n].value.trim());
      const co = f.elements.company.value.trim();
      fd.append('message', (co ? `Company: ${co}\n\n` : '') + f.elements.message.value.trim());
      fd.append('source', `website-${f.dataset.source}`);
      files.forEach((x) => fd.append('photos[]', x, x.name));
      try {
        const r = await fetch(endpoint, { method: 'POST', body: fd });
        if (!r.ok) throw new Error(r.status);
        window.mesoTrack?.('enquiry_sent', { form: f.dataset.source, photos: files.length });
        location.href = 'thank-you/';
      } catch {
        btn.disabled = false;
        btn.innerHTML = label;
        const sum = f.querySelector('.enq-sum');
        sum.hidden = false;
        sum.textContent = `Your enquiry could not be sent just now, so nothing has reached us yet. Please try again, or WhatsApp us on ${contact.phoneDisplay}.`;
        sum.focus?.();
      }
    });
  });
}
