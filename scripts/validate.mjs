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
  if (c.contact?.enquiryEndpoint) url(c.contact.enquiryEndpoint, 'contact.enquiryEndpoint');

  if (c.contact?.whatsappFollowups) {
    need(c.contact.enquiryEndpoint, 'contact.whatsappFollowups needs contact.enquiryEndpoint');
    need(/STOP/.test(c.enquiry?.whatsappConsent || ''), 'enquiry.whatsappConsent must say how to stop (reply STOP)');
  }

  (c.social || []).forEach((s, i) => {
    need(s.id && s.label, `social[${i}] needs id and label`);
    url(s.url, `social[${i}] (${s.label})`);
  });

  need(
    c.process?.stages?.length >= 3 && c.process.stages.length <= 9,
    'process.stages needs 3 to 9 steps (the pavilion assembles across them)',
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
  const MODELS = ['exhibitions', 'museums', 'retail', 'offices', 'residential', 'branding'];
  (c.projects || []).forEach((p, i) => {
    if (p.featured)
      need(
        MODELS.includes(p.model),
        `projects[${i}] (${p.id}): featured projects need model, one of ${MODELS.join(', ')}`,
      );
    (p.images || []).forEach((im) => file(im, `projects[${i}] (${p.id}).images`));
  });
  const slugs = new Set();
  (c.insights?.items || []).forEach((it, i) => {
    const w = `insights.items[${i}] (${it.slug})`;
    need(
      /^[a-z0-9-]+$/.test(it.slug || '') && !slugs.has(it.slug),
      `${w}: slug must be unique, lowercase letters, digits or dashes`,
    );
    slugs.add(it.slug);
    need(it.title && it.kicker && it.summary, `${w}: title, kicker and summary are required`);
    need(it.description && it.description.length <= 170, `${w}: description needed, max 170 characters`);
    need(/^\d{4}-\d{2}$/.test(it.date || ''), `${w}: date must be YYYY-MM`);
    need(it.readMin > 0, `${w}: readMin must be a number of minutes`);
    file(it.image, w);
    need(Array.isArray(it.sections) && it.sections.length, `${w}: needs at least one section`);
    (it.sections || []).forEach((sec, j) =>
      need(sec.h && (sec.p || sec.list || sec.stats), `${w}.sections[${j}]: needs h and p, list or stats`),
    );
  });
  (c.services?.items || []).forEach((s, i) => {
    file(s.image, `services.items[${i}]`);
    need(cats.has(s.category), `services.items[${i}]: unknown category "${s.category}"`);
    // 3D models available to the discipline tour (src/scripts/scene/world.js)
    need(MODELS.includes(s.model), `services.items[${i}]: model must be one of ${MODELS.join(', ')}`);
    need(s.short && s.short.length <= 14, `services.items[${i}]: short label needed (max 14 characters)`);
    if (s.seo) {
      const w = `services.items[${i}].seo`;
      need(/^[a-z0-9-]+$/.test(s.seo.slug || ''), `${w}.slug must be lowercase letters, digits or dashes`);
      need(s.seo.metaTitle && s.seo.metaTitle.length <= 75, `${w}.metaTitle needed, max 75 characters`);
      need(s.seo.description && s.seo.description.length <= 170, `${w}.description needed, max 170 characters`);
      need(Array.isArray(s.seo.body) && s.seo.body.length, `${w}.body needs at least one paragraph`);
      need(
        (s.seo.faq || []).every((f) => f.q && f.a),
        `${w}.faq items need q and a`,
      );
    }
  });
  (c.locations?.places || []).forEach((p, i) => {
    const w = `locations.places[${i}] (${p.city})`;
    need(p.city && p.country, `${w}: city and country needed`);
    need(Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180, `${w}: lat/lon look wrong (lat -90..90, lon -180..180)`);
    (p.projects || []).forEach((id) => need(ids.has(id), `${w}: unknown project id "${id}"`));
  });
  (c.recognition?.items || []).forEach((a, i) =>
    need(a.year && a.event && a.award && a.client, `recognition.items[${i}] needs year, event, award and client`),
  );
  (c.clients?.groups || []).forEach((g, gi) =>
    g.items.forEach((l, i) => l.image && file(l.image, `clients.groups[${gi}].items[${i}] (${l.name})`)),
  );
  (c.projects || []).forEach((p) =>
    need(
      !p.industry || (c.industries || []).includes(p.industry),
      `projects.${p.id}.industry "${p.industry}" is not in industries`,
    ),
  );

  // content/events.json (loaded into c.radar by the build)
  if (c.radar) {
    const R = c.radar,
      ids = new Set(),
      iso = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
    need(iso(R.updated || ''), 'events.json: "updated" must be a date, YYYY-MM-DD');
    (R.items || []).forEach((e, i) => {
      const w = `events.json items[${i}] (${e.id || e.name})`;
      need(
        /^[a-z0-9-]+$/.test(e.id || '') && !ids.has(e.id),
        `${w}: id must be unique, lowercase letters, digits or dashes`,
      );
      ids.add(e.id);
      need(e.name && e.city && e.note, `${w}: name, city and note are required`);
      need(!e.start || iso(e.start), `${w}: start must be YYYY-MM-DD, or empty when not announced`);
      need(!e.end || (iso(e.end) && e.end >= e.start), `${w}: end must be YYYY-MM-DD, on or after start`);
      need(
        (e.sectors || []).length && e.sectors.every((s) => R.sectors?.[s]),
        `${w}: sectors must be keys of "sectors"`,
      );
      if (e.image) file(e.image, `${w}.image`);
      if (e.photo) {
        if (/^https?:/.test(e.photo)) url(e.photo, `${w}.photo`);
        else file(e.photo, `${w}.photo`);
        need(e.photoCredit, `${w}: photoCredit is required with photo (licensed images only)`);
      }
      if (e.url) url(e.url, `${w}.url`);
      if (e.source) url(e.source, `${w}.source`);
    });
  }

  return errs;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const c = JSON.parse(readFileSync(join(root, 'content/site.json'), 'utf8'));
  if (existsSync(join(root, 'content/events.json')))
    c.radar = JSON.parse(readFileSync(join(root, 'content/events.json'), 'utf8'));
  const errs = validate(c, root);
  if (errs.length) {
    console.error('Content errors:\n  - ' + errs.join('\n  - '));
    process.exit(1);
  }
  console.log('content/site.json and content/events.json are valid.');
}
