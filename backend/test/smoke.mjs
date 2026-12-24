/**
 * End-to-end smoke test, no real accounts needed.
 *   1. npx wrangler d1 execute meso --local --file=schema.sql
 *   2. npm test
 * Starts fake Anthropic and WhatsApp servers, runs `wrangler dev` against
 * them, and walks a visitor chat, a WhatsApp takeover, an enquiry with a
 * photo, and the admin CSV.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';

const ORIGIN = 'http://localhost:8766';
const SECRET = 'app-secret';
const seen = { claude: [], wa: [], mail: [], supa: [], store: [], twilio: [] };
let wamidN = 0;
const RUN = Date.now().toString(36); // local D1 persists between runs, so ids must be unique

const fakeClaude = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    if (req.url.startsWith('/v1/models')) {
      res.setHeader('content-type', 'application/json');
      return res.end('{"data":[]}');
    }
    const body = JSON.parse(b);
    if (body.output_config?.format) {
      seen.triage = (seen.triage || 0) + 1;
      res.setHeader('content-type', 'application/json');
      return res.end(
        JSON.stringify({
          id: 'msg_t', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn',
          usage: { input_tokens: 1, output_tokens: 1 },
          content: [{ type: 'text', text: JSON.stringify({ intent: 'hot', summary: 'Store fit-out, ready to start.', reply_line: 'A store in Delhi sounds exciting.' }) }],
        }),
      );
    }
    seen.claude.push({ headers: req.headers, body });
    const last = body.messages.at(-1);
    const lastText =
      last.content
        .filter?.((c) => c.type === 'text')
        .map((c) => c.text)
        .join(' ') || '';
    let content, stop;
    if (last.content.some?.((c) => c.type === 'tool_result')) {
      content = [{ type: 'text', text: 'Thank you Asha, a designer will call you today.' }];
      stop = 'end_turn';
    } else if (/\d{10}/.test(lastText)) {
      content = [
        { type: 'thinking', thinking: 'save it', signature: 'sig' },
        { type: 'text', text: 'Saving your details.' },
        {
          type: 'tool_use',
          id: 'tu_1',
          name: 'save_lead',
          input: {
            name: 'Asha',
            phone: '9800000000',
            email: '',
            project_type: 'retail',
            city: 'Delhi',
            timeline: 'this month',
            budget: '',
            summary: 'Store fit-out, 1200 sq ft.',
            intent: 'hot',
          },
        },
      ];
      stop = 'tool_use';
    } else {
      content = [{ type: 'text', text: 'Lovely. Which city is the store in?' }];
      stop = 'end_turn';
    }
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model: body.model,
        content,
        stop_reason: stop,
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
    );
  });
});
const fakeWa = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    if (req.url.startsWith('/rest/v1/')) {
      if (req.method === 'GET') {
        res.setHeader('content-type', 'application/json');
        return res.end('[]');
      }
      seen.supa.push({ table: req.url.split('/')[3].split('?')[0], row: JSON.parse(b), auth: req.headers.authorization });
      res.statusCode = 201;
      return res.end();
    }
    if (req.url.startsWith('/storage/v1/')) {
      seen.store.push(req.url);
      res.setHeader('content-type', 'application/json');
      return res.end('{"Key":"x"}');
    }
    if (req.url.startsWith('/2010-04-01/')) {
      seen.twilio.push(Object.fromEntries(new URLSearchParams(b)));
      res.setHeader('content-type', 'application/json');
      return res.end('{"sid":"CA123"}');
    }
    if (req.url === '/emails') {
      seen.mail.push(JSON.parse(b));
      res.setHeader('content-type', 'application/json');
      return res.end('{"id":"em_1"}');
    }
    seen.wa.push(JSON.parse(b));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ messages: [{ id: `wamid.${RUN}.${++wamidN}` }] }));
  });
});
await new Promise((r) => fakeClaude.listen(8899, r));
await new Promise((r) => fakeWa.listen(8898, r));

writeFileSync(
  '.dev.vars',
  [
    'ANTHROPIC_API_KEY=test',
    'ANTHROPIC_BASE_URL=http://127.0.0.1:8899',
    `ALLOWED_ORIGINS=${ORIGIN}`,
    'ADMIN_TOKEN=admintoken',
    'WA_TOKEN=t',
    'WA_PHONE_ID=123',
    'OWNER_WHATSAPP=919999999999',
    'WA_GRAPH_URL=http://127.0.0.1:8898',
    `WA_APP_SECRET=${SECRET}`,
    'WA_VERIFY_TOKEN=verify',
    'RESEND_API_KEY=re_test',
    'ALERT_EMAIL=studio@example.com',
    'EMAIL_API_URL=http://127.0.0.1:8898/emails',
    'REPLY_FROM=Studio MESO <hey@example.com>',
    'SUPABASE_URL=http://127.0.0.1:8898',
    'SUPABASE_SERVICE_KEY=service-key',
    'TWILIO_ACCOUNT_SID=AC1',
    'TWILIO_AUTH_TOKEN=twtoken',
    'TWILIO_NUMBER=+911100000000',
    'TWILIO_API_URL=http://127.0.0.1:8898',
    'STUDIO_PHONE=+919999999999',
    'VOICE_AUTODIAL=on',
    'FOLLOWUPS=on',
  ].join('\n'),
);
// the local database keeps the hourly limits of earlier runs; start each run fresh
execFileSync('npx', ['wrangler', 'd1', 'execute', 'meso', '--local', '--command', 'DELETE FROM rate'], { stdio: 'ignore' });
const dev = spawn('npx', ['wrangler', 'dev', '--local', '--port', '8787', '--ip', '127.0.0.1', '--test-scheduled'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: true, // own process group, so the end of the test stops the server too, not only npx
});
let log = '';
dev.stdout.on('data', (d) => (log += d));
dev.stderr.on('data', (d) => (log += d));
const API = 'http://127.0.0.1:8787';
for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(`${API}/v1/health`)).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 1000));
}

let failures = 0;
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}`);
  if (!ok) failures++;
};
const post = (path, data) =>
  fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN },
    body: JSON.stringify(data),
  });

try {
  // CORS
  const bad = await fetch(`${API}/v1/chat`, {
    method: 'POST',
    headers: { origin: 'https://evil.example' },
    body: '{}',
  });
  check(bad.status === 403, 'unknown origin is refused');

  // chat turn 1
  let r = await post('/v1/chat', { message: 'We are opening a store', page: '/' });
  let d = await r.json();
  check(r.ok && d.conversationId && d.reply.includes('city'), `first reply: ${d.reply}`);
  const cid = d.conversationId;
  const req1 = seen.claude[0];
  check(req1.headers['anthropic-beta']?.includes('server-side-fallback-2026-07-01'), 'fallback beta header sent');
  check(
    req1.body.fallbacks === 'default' &&
      req1.body.thinking?.type === 'adaptive' &&
      req1.body.output_config?.effort === 'low',
    'fallbacks, adaptive thinking, low effort',
  );
  check(req1.body.tools.every((t) => t.strict === true) && !req1.body.tool_choice, 'strict tools, auto tool choice');
  check(
    req1.body.system[0].text.includes('PNB Dharohar') || req1.body.system[0].text.includes('Studio MESO'),
    'system prompt grounded in site.json',
  );

  // chat turn 2 -> save_lead -> WhatsApp alert
  r = await post('/v1/chat', { conversationId: cid, message: 'Delhi. I am Asha, 9800000000' });
  d = await r.json();
  check(d.reply.includes('Saving') && d.reply.includes('designer'), `tool turn reply: ${d.reply}`);
  check(
    seen.wa.some((m) => m.type === 'template' && m.to === '919999999999'),
    'WhatsApp template alert sent to owner',
  );
  const hist = seen.claude.at(-1).body.messages;
  check(
    hist.some((m) => m.role === 'assistant' && m.content.some((c) => c.type === 'thinking')),
    'assistant content (thinking) kept in history',
  );

  // owner swipe-replies on WhatsApp
  const wh = {
    entry: [
      {
        changes: [
          {
            value: {
              messages: [
                {
                  id: `wamid.owner.${RUN}`,
                  from: '919999999999',
                  type: 'text',
                  text: { body: 'Hi Asha, Kajal here. Calling you in 10 min.' },
                  context: { id: `wamid.${RUN}.1` },
                },
              ],
            },
          },
        ],
      },
    ],
  };
  const raw = JSON.stringify(wh);
  const sig = 'sha256=' + crypto.createHmac('sha256', SECRET).update(raw).digest('hex');
  check(
    (await fetch(`${API}/v1/whatsapp`, { method: 'POST', headers: { 'x-hub-signature-256': 'sha256=00' }, body: raw }))
      .status === 401,
    'webhook rejects bad signature',
  );
  r = await fetch(`${API}/v1/whatsapp`, { method: 'POST', headers: { 'x-hub-signature-256': sig }, body: raw });
  check(r.ok, 'webhook accepts signed owner reply');
  r = await fetch(`${API}/v1/chat/${cid}/updates?after=0`, { headers: { origin: ORIGIN } });
  d = await r.json();
  check(
    d.messages.length === 1 && d.messages[0].role === 'staff' && d.mode === 'human',
    'visitor sees the staff reply, chat in human mode',
  );

  // visitor writes while human mode -> forwarded, no AI call
  const nClaude = seen.claude.length;
  r = await post('/v1/chat', { conversationId: cid, message: 'Great, thanks!' });
  d = await r.json();
  check(
    d.reply === '' && seen.claude.length === nClaude && seen.wa.at(-1).type === 'text',
    'human mode forwards to WhatsApp without AI',
  );

  // verification handshake
  r = await fetch(`${API}/v1/whatsapp?hub.mode=subscribe&hub.verify_token=verify&hub.challenge=42`);
  check((await r.text()) === '42', 'webhook verification');

  // enquiry with a photo
  const fd = new FormData();
  fd.append('name', 'Ravi');
  fd.append('phone', '9811111111');
  fd.append('source', 'website-quick-contact');
  fd.append('photos[]', new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'room.jpg');
  r = await fetch(`${API}/v1/enquiries`, { method: 'POST', headers: { origin: ORIGIN }, body: fd });
  check(r.ok, 'enquiry with photo stored');
  const fd2 = new FormData();
  fd2.append('phone', '1');
  fd2.append('photos[]', new Blob(['x'], { type: 'text/html' }), 'x.html');
  r = await fetch(`${API}/v1/enquiries`, { method: 'POST', headers: { origin: ORIGIN }, body: fd2 });
  check(r.status === 400, 'non-image upload refused');

  // admin
  check(
    seen.mail.filter((m) => m.to[0] === 'studio@example.com' && m.subject.startsWith('New enquiry')).length >= 2,
    `email copy of alerts sent (${seen.mail.length})`,
  );
  check((await fetch(`${API}/v1/admin/leads.csv`)).status === 401, 'admin needs token');
  r = await fetch(`${API}/v1/admin/leads.csv`, { headers: { authorization: 'Bearer admintoken' } });
  const csv = await r.text();
  check(csv.includes('Asha') && csv.includes('Ravi') && csv.includes('enquiries/'), 'CSV has both leads and photo key');

  /* ---- new integrations ---- */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(500);
  check(seen.supa.some((x) => x.table === 'leads' && x.row.name === 'Asha' && x.auth === 'Bearer service-key'), 'chat lead pushed to Supabase');
  check(seen.supa.some((x) => x.table === 'leads' && x.row.name === 'Ravi' && x.row.photos?.length === 1), 'enquiry pushed to Supabase with photo');
  check(seen.store.some((u) => u.includes('/storage/v1/object/meso-uploads/enquiries/')), 'photo uploaded to Supabase Storage');

  // enquiry with email -> Claude triage + honest auto-reply
  const fe = new FormData();
  fe.append('name', 'Neha Rao');
  fe.append('email', 'neha@example.com');
  fe.append('type', 'Retail');
  fe.append('message', 'New store in Delhi, 1500 sq ft, start next month.');
  r = await fetch(`${API}/v1/enquiries`, { method: 'POST', headers: { origin: ORIGIN }, body: fe });
  check(r.ok, 'enquiry with email stored');
  await wait(800);
  const ar = seen.mail.find((m) => m.to[0] === 'neha@example.com');
  check(!!ar && /has reached our team/.test(ar.text) && ar.text.includes('A store in Delhi sounds exciting.'), 'auto-reply sent with Claude line');
  check(!!ar && ar.headers['Auto-Submitted'] === 'auto-replied', 'auto-reply marked as automatic (no mail loops)');
  check(seen.triage >= 1 && seen.wa.some((m) => JSON.stringify(m).includes('[hot]')), 'Claude triage note in the studio alert');

  // job application with CV
  const fa = new FormData();
  fa.append('name', 'Kabir');
  fa.append('email', 'kabir@example.com');
  fa.append('role', 'Interior designer');
  fa.append('portfolio', 'https://example.com/kabir');
  fa.append('cv', new Blob(['%PDF-1.4'], { type: 'application/pdf' }), 'cv.pdf');
  r = await fetch(`${API}/v1/applications`, { method: 'POST', headers: { origin: ORIGIN }, body: fa });
  check(r.ok, 'application stored');
  const fb = new FormData();
  fb.append('name', 'X');
  fb.append('email', 'x@example.com');
  fb.append('cv', new Blob(['<html>'], { type: 'text/html' }), 'cv.html');
  r = await fetch(`${API}/v1/applications`, { method: 'POST', headers: { origin: ORIGIN }, body: fb });
  check(r.status === 400, 'non-PDF/Word CV refused');

  // call-back -> autodial
  r = await post('/v1/callbacks', { name: 'Meera', phone: '9822222222', best_time: 'after 4 pm', topic: 'museum gallery' });
  d = await r.json();
  check(r.ok && d.dialing, 'call-back stored and studio phone rung');
  check(seen.twilio.at(-1)?.To === '+919999999999' && seen.twilio.at(-1).Twiml.includes('+919822222222'), 'autodial connects the visitor number');
  r = await post('/v1/callbacks', { name: 'Bad', phone: '12' });
  check(r.status === 400, 'call-back needs a real phone');

  // service care ticket + status
  const fs = new FormData();
  fs.append('name', 'Imperial team');
  fs.append('email', 'ops@example.com');
  fs.append('project', 'Imperial Fragrances pavilion');
  fs.append('urgency', 'urgent');
  fs.append('message', 'A light on the facade is off.');
  r = await fetch(`${API}/v1/service`, { method: 'POST', headers: { origin: ORIGIN }, body: fs });
  d = await r.json();
  check(r.ok && /^MESO-[A-Z0-9]{5}$/.test(d.ticket), `service ticket ${d.ticket}`);
  r = await fetch(`${API}/v1/service/${d.ticket}?email=ops@example.com`, { headers: { origin: ORIGIN } });
  check(r.ok && (await r.json()).status === 'new', 'ticket status with matching email');
  r = await fetch(`${API}/v1/service/${d.ticket}?email=other@example.com`, { headers: { origin: ORIGIN } });
  check(r.status === 404, 'ticket hidden from other emails');

  // phone line: Twilio signature
  const tw = async (path, params) => {
    const url = `${API}${path}`;
    const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
    const sig = crypto.createHmac('sha1', 'twtoken').update(data).digest('base64');
    return fetch(url, { method: 'POST', headers: { 'x-twilio-signature': sig, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  };
  r = await fetch(`${API}/v1/voice/incoming`, { method: 'POST', headers: { 'x-twilio-signature': 'bad' }, body: 'From=%2B91' });
  check(r.status === 401, 'phone webhook rejects bad signature');
  r = await tw('/v1/voice/incoming', { From: '+919833333333', CallSid: 'CA9' });
  const xml = await r.text();
  check(r.ok && xml.includes('<Response>') && (xml.includes('<Dial') || xml.includes('<Record')), 'incoming call answered (ring or voicemail)');
  r = await tw('/v1/voice/recording', { From: '+919833333333', CallSid: `CA${RUN}`, RecordingUrl: 'https://api.twilio.com/rec/1', RecordingDuration: '14' });
  check(r.ok && (await r.text()).includes('Hangup'), 'voicemail stored');
  await wait(300);
  check(seen.supa.some((x) => x.table === 'voicemails'), 'voicemail pushed to Supabase');

  // health
  check((await fetch(`${API}/v1/admin/health`)).status === 401, 'health details need the admin token');
  r = await fetch(`${API}/v1/admin/health`, { headers: { authorization: 'Bearer admintoken' } });
  d = await r.json();
  check(d.ok && d.checks.database.ok && d.checks.supabase.ok && d.checks.claude.ok && d.checks.voice.configured, `health: ${JSON.stringify(d.broken)}, ${JSON.stringify(d.last24h)}`);
  r = await fetch(`${API}/v1/admin/intake.json?kind=service`, { headers: { authorization: 'Bearer admintoken' } });
  check(r.ok && (await r.json()).length >= 1, 'admin intake list');

  // WhatsApp follow-ups: form with the box ticked -> first message, then STOP
  const num = `+9198${String(Date.now()).slice(-8)}`;
  const to = num.slice(1);
  const form = (ok) => {
    const x = new FormData();
    x.append('name', 'Isha Sen');
    x.append('phone', num);
    x.append('type', 'Store or restaurant');
    x.append('message', 'New cafe in Noida.');
    if (ok) x.append('whatsapp_ok', 'yes');
    return fetch(`${API}/v1/enquiries`, { method: 'POST', headers: { origin: ORIGIN }, body: x });
  };
  const hook = (value) => {
    const b = JSON.stringify({ entry: [{ changes: [{ value }] }] });
    const s = 'sha256=' + crypto.createHmac('sha256', SECRET).update(b).digest('hex');
    return fetch(`${API}/v1/whatsapp`, { method: 'POST', headers: { 'x-hub-signature-256': s }, body: b });
  };
  const toCustomer = () => seen.wa.filter((m) => m.to === to);
  await form(false);
  await wait(500);
  check(toCustomer().length === 0, 'box not ticked: customer gets no WhatsApp');
  await form(true);
  await wait(500);
  check(toCustomer().length === 1 && toCustomer()[0].template.name === 'meso_enquiry_received', 'box ticked: first WhatsApp sent');
  r = await hook({ contacts: [{ wa_id: to, profile: { name: 'Isha' } }], messages: [{ id: `wamid.c.${RUN}`, from: to, type: 'text', text: { body: 'STOP' } }] });
  check(r.ok && toCustomer().at(-1).text?.body.startsWith('Done.'), 'STOP confirmed to the customer');
  check(seen.wa.some((m) => m.to === '919999999999' && JSON.stringify(m).includes('WhatsApp STOP')), 'studio told about the STOP');
  r = await fetch(`${API}/v1/admin/followups.json`, { headers: { authorization: 'Bearer admintoken' } });
  d = (await r.json()).find((x) => x.phone === to);
  check(d?.status === 'stopped' && d.log.length === 1 && d.consent_text.includes('STOP'), 'admin list shows it stopped, with the consent wording');
  check((await fetch(`${API}/v1/admin/followups.json`)).status === 401, 'follow-up list needs the admin token');
  const nWa = seen.wa.length;
  r = await fetch(`${API}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent('*/15 * * * *')}`);
  await wait(300);
  check(r.ok && seen.wa.length === nWa, '15-minute job runs, sends nothing after STOP, and no daily digest');

  // daily job
  r = await fetch(`${API}/cdn-cgi/handler/scheduled`);
  await wait(500);
  check(r.ok && seen.wa.some((m) => JSON.stringify(m).includes('daily digest')), 'daily job sends the digest');
} catch (e) {
  console.log('ERROR', e);
  failures++;
} finally {
  try {
    process.kill(-dev.pid);
  } catch {}
  fakeClaude.close();
  fakeWa.close();
  rmSync('.dev.vars', { force: true });
  if (failures) console.log(log.slice(-3000));
  console.log(failures ? `${failures} failed` : 'all passed');
  process.exit(failures ? 1 : 0);
}
