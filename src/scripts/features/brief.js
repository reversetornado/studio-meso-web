/**
 * Discovery brief pop-up: the studio's requirement sheet, one section at a
 * time. Progress is kept in localStorage. At the end the answers are compiled
 * into a Word-compatible file (download), an email, a WhatsApp message or
 * plain text to copy. Opened by any element with [data-brief].
 */
import { $, $$, siteData } from '../core/util.js';
import { state } from '../core/state.js';
import { blip } from './audio.js';

const KEY = 'meso-brief';
let dlg,
  form,
  step = 0,
  N = 0;

function answers() {
  const out = [];
  $$('.brief-sec[data-s]', dlg).forEach((sec) => {
    const h = sec.querySelector('h3')?.textContent;
    if (sec.classList.contains('brief-done')) return;
    const rows = [];
    $$('.bf', sec).forEach((f) => {
      const k = f.dataset.k;
      let v = '';
      if (f.classList.contains('bf-chips')) {
        v = $$('input:checked', f)
          .map((i) => i.value)
          .join(', ');
        const more = f.querySelector('.bf-more')?.value.trim();
        if (more) v = v ? `${v} (${more})` : more;
      } else v = f.querySelector('input,textarea').value.trim();
      if (v) rows.push([k, v]);
    });
    if (rows.length) out.push([h, rows]);
  });
  return out;
}

function asText(a) {
  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    `STUDIO MESO · PROJECT BRIEF\n${today}\n\n` +
    (a.length
      ? a.map(([h, rows]) => `${h.toUpperCase()}\n${rows.map(([k, v]) => `• ${k}: ${v}`).join('\n')}`).join('\n\n')
      : 'Nothing filled in yet.')
  );
}

function asDoc(a) {
  const e = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const body = a
    .map(
      ([h, rows]) =>
        `<h2>${e(h)}</h2><table>${rows.map(([k, v]) => `<tr><th>${e(k)}</th><td>${e(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`,
    )
    .join('');
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>Project brief</title><style>body{font-family:Calibri,Arial,sans-serif;color:#222}h1{color:#f1582d}h2{color:#f1582d;font-size:14pt;margin-top:18pt;border-bottom:1px solid #f1582d}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:6pt;vertical-align:top;text-align:left;font-size:10.5pt}th{width:38%;background:#fbf1ec}</style></head><body><h1>Studio MESO · Project brief</h1><p>${e(new Date().toDateString())}</p>${body}<p style="margin-top:24pt;color:#888">Thank you for filling the brief sheet. Feel free to skip anything that doesn't apply, it helps our design team carve out a more specific design for your project.</p></body></html>`;
}

function save() {
  try {
    const d = {};
    new FormData(form).forEach((v, k) => (d[k] = d[k] ? [].concat(d[k], v) : v));
    localStorage.setItem(KEY, JSON.stringify({ d, step }));
  } catch {}
}
function restore() {
  try {
    const { d, step: s } = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (!d) return;
    Object.entries(d).forEach(([k, v]) => {
      $$(`[name="${k}"]`, form).forEach((el) => {
        if (el.type === 'radio' || el.type === 'checkbox') el.checked = [].concat(v).includes(el.value);
        else el.value = v;
      });
    });
    step = s || 0;
  } catch {}
}

function go(i) {
  step = Math.max(0, Math.min(N, i));
  $$('.brief-sec', dlg).forEach((s) => s.classList.toggle('on', +s.dataset.s === step));
  $$('#briefSteps li', dlg).forEach((li, k) => {
    li.classList.toggle('on', k === step);
    li.classList.toggle('done', k < step);
  });
  $('#briefBar').style.transform = `scaleX(${step / N})`;
  dlg.querySelector('[data-step="-1"]').disabled = step === 0;
  dlg.querySelector('[data-step="1"]').hidden = step === N;
  if (step === N) $('#briefOut').textContent = asText(answers());
  dlg.querySelector('.brief-body').scrollTop = 0;
  const ol = $('#briefSteps'),
    li = $('#briefSteps li.on');
  if (li) ol.scrollTo({ left: li.offsetLeft - ol.clientWidth / 2 + li.offsetWidth / 2, behavior: 'smooth' });
  dlg.scrollTop = 0;
  blip(660 + step * 40, 0.4, 0.03);
  save();
}

function send(kind) {
  const a = answers(),
    text = asText(a),
    c = siteData.contact || {};
  const company = a[0]?.[1]?.find(([k]) => k === 'Company name')?.[1] || 'New project';
  const note = $('#briefNote');
  if (kind === 'file') {
    const blob = new Blob(['﻿', asDoc(a)], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const l = Object.assign(document.createElement('a'), {
      href: url,
      download: `Studio-MESO-brief-${company.replace(/[^\w]+/g, '-')}.doc`,
    });
    document.body.append(l);
    l.click();
    l.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    note.textContent =
      'Downloaded. Attach it to an email to us, or just tap “Email it to us” and we’ll get the text too.';
  } else if (kind === 'mail') {
    location.href = `mailto:${c.email}?subject=${encodeURIComponent(`Project brief: ${company}`)}&body=${encodeURIComponent(text.slice(0, 1800) + (text.length > 1800 ? '\n\n(Full brief attached as a file.)' : ''))}`;
    note.textContent = 'Your email app should be open now. If you downloaded the file, attach it there too.';
  } else if (kind === 'wa') {
    open(`https://wa.me/${c.whatsapp}?text=${encodeURIComponent(text.slice(0, 3000))}`, '_blank', 'noopener');
  } else if (kind === 'copy') {
    navigator.clipboard?.writeText(text).then(
      () => (note.textContent = 'Copied! Paste it anywhere you like.'),
      () => (note.textContent = 'Could not copy automatically. Select the text above and copy it.'),
    );
  }
  blip(880, 0.8, 0.04);
  if (kind !== 'copy') dispatchEvent(new Event('pet:cheer'));
}

export function openBrief() {
  if (!dlg) return;
  dlg.showModal();
  state.lenis?.stop();
  document.documentElement.classList.add('brief-open');
  go(step);
}

export function initBrief() {
  dlg = $('#brief');
  if (!dlg) return;
  form = $('#briefForm');
  N = $$('.brief-sec', dlg).length - 1;
  restore();
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-brief]');
    if (t) {
      e.preventDefault();
      openBrief();
    }
  });
  dlg.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (e.target === dlg) return dlg.close();
    if (!b) return;
    if (b.dataset.step) go(step + +b.dataset.step);
    else if (b.dataset.go) go(+b.dataset.go);
    else if (b.dataset.send) send(b.dataset.send);
    else if ('briefClose' in b.dataset) dlg.close();
  });
  dlg.addEventListener('close', () => {
    document.documentElement.classList.remove('brief-open');
    if (!document.body.classList.contains('page-open')) state.lenis?.start();
    save();
  });
  form.addEventListener('input', save);
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      e.preventDefault();
      go(step + 1);
    }
  });
}
