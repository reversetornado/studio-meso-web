/** "Leave a note": visitors comment on the site through Meso Jr. (email or WhatsApp). */
import { $, siteData } from '../core/util.js';

export function initNote() {
  const f = $('#noteForm');
  if (!f) return;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = $('#noteMsg').value.trim();
    if (!msg) return $('#noteMsg').focus();
    const name = $('#noteName').value.trim();
    const c = siteData.contact || {};
    const text = `A note from the website${name ? `, from ${name}` : ''}:\n\n${msg}`;
    const via = e.submitter?.dataset.via || 'mail';
    if (via === 'wa') open(`https://wa.me/${c.whatsapp}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    else
      location.href = `mailto:${c.email}?subject=${encodeURIComponent('A note from the website')}&body=${encodeURIComponent(text)}`;
    $('#noteOk').hidden = false;
    dispatchEvent(new Event('pet:cheer'));
  });
}
