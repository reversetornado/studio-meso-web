/**
 * Content validation. Fails the build with a readable message instead of
 * shipping a broken page. Run on its own with `npm run check`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function validate(c, root) {
  const errs = [];
  const need = (cond, msg) => {
    if (!cond) errs.push(msg);
  };
  const file = (p, where) =>
    need(p && existsSync(join(root, 'public', p)), `${where}: image "${p}" not found in public/`);
  const url = (u, where) => {
    try {
      new URL(u);
    } catch {
      errs.push(`${where}: "${u}" is not a full URL (include https://)`);
    }
  };

  need(c.site?.name, 'site.name is required');
  url(c.site?.url, 'site.url');
  need(
    (c.site?.description || '').length <= 170,
    `site.description is ${c.site?.description?.length} characters; keep it under 170 for Google`,
  );
  need((c.site?.title || '').length <= 75, 'site.title is long; Google shows about 60-70 characters');
  file(c.site?.ogImage, 'site.ogImage');

  need(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.contact?.email || ''), 'contact.email looks invalid');
  need(
    /^\+\d{8,15}$/.test(c.contact?.phone || ''),
    'contact.phone must be international format, digits only, e.g. +919891503409',
  );
  need(
    /^\d{8,15}$/.test(c.contact?.whatsapp || ''),
    'contact.whatsapp must be digits only with country code, e.g. 919891503409',
  );
  if (c.contact?.uploadEndpoint) url(c.contact.uploadEndpoint, 'contact.uploadEndpoint');

  (c.social || []).forEach((s, i) => {
    need(s.id && s.label, `social[${i}] needs id and label`);
    url(s.url, `social[${i}] (${s.label})`);
  });

  need(
    c.process?.stages?.length === 4,
    'process.stages must have exactly 4 entries (the 3D model builds in four stages)',
  );
  need(c.process?.outcomes?.length >= 1, 'process.outcomes needs at least one entry');

  file(c.team?.lead?.photo, 'team.lead.photo');
  (c.team?.members || []).forEach((m, i) => {
    need(m.name && m.role && m.focus, `team.members[${i}] needs name, role and focus`);
    file(m.photo, `team.members[${i}] (${m.name})`);
  });

  const cats = new Set(c.categories || []);
  const ids = new Set();
  (c.projects || []).forEach((p, i) => {
    const w = `projects[${i}] (${p.name || p.id})`;
    need(/^[a-z0-9-]+$/.test(p.id || ''), `${w}: id must be lowercase letters, digits or dashes`);
    need(!ids.has(p.id), `${w}: duplicate id "${p.id}"`);
    ids.add(p.id);
    need(cats.has(p.category), `${w}: category "${p.category}" is not one of: ${[...cats].join(', ')}`);
    need(
      typeof p.ratio === 'number' && p.ratio > 0.3 && p.ratio < 4,
      `${w}: ratio must be width / height of the image, e.g. 1.5`,
    );
    file(p.image, w);
  });
  (c.services?.items || []).forEach((s, i) => {
    file(s.image, `services.items[${i}]`);
    need(cats.has(s.category), `services.items[${i}]: unknown category "${s.category}"`);
  });
  (c.clients?.logos || []).forEach((l, i) => file(l.image, `clients.logos[${i}] (${l.name})`));

  return errs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const errs = validate(JSON.parse(readFileSync(join(root, 'content/site.json'), 'utf8')), root);
  if (errs.length) {
    console.error('Content errors:\n  - ' + errs.join('\n  - '));
    process.exit(1);
  }
  console.log('content/site.json is valid.');
}
