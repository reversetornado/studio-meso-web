/** Contact page enquiry form (stage 1: prepares the enquiry; nothing is sent). */
import { $, siteData } from '../core/util.js';

export function initEnquiry() {
  const f = $('#enqForm');
  if (!f) return;
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!f.reportValidity()) return;
    const v = (n) => f.elements[n].value.trim();
    const txt = `Hello Studio MESO,\n\nName: ${v('name')}\nCompany: ${v('company') || '-'}\nEmail: ${v('email')}\nPhone: ${v('phone') || '-'}\nProject: ${v('type')}\n\n${v('message')}`;
    location.href = `mailto:${siteData.contact.email}?subject=${encodeURIComponent('Project enquiry: ' + v('type'))}&body=${encodeURIComponent(txt)}`;
  });
}
