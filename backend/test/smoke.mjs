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
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';

const ORIGIN = 'http://localhost:8766';
const SECRET = 'app-secret';
const seen = { claude: [], wa: [], mail: [] };
let wamidN = 0;
const RUN = Date.now().toString(36); // local D1 persists between runs, so ids must be unique

const fakeClaude = http.createServer((req, res) => {
  let b = '';
  req.on('data', (c) => (b += c));
  req.on('end', () => {
    const body = JSON.parse(b);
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
  ].join('\n'),
);
const dev = spawn('npx', ['wrangler', 'dev', '--local', '--port', '8787', '--ip', '127.0.0.1'], {
  stdio: ['ignore', 'pipe', 'pipe'],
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
    seen.mail.length >= 2 &&
      seen.mail.every((m) => m.to[0] === 'studio@example.com' && m.subject.startsWith('New enquiry')),
    `email copy of alerts sent (${seen.mail.length})`,
  );
  check((await fetch(`${API}/v1/admin/leads.csv`)).status === 401, 'admin needs token');
  r = await fetch(`${API}/v1/admin/leads.csv`, { headers: { authorization: 'Bearer admintoken' } });
  const csv = await r.text();
  check(csv.includes('Asha') && csv.includes('Ravi') && csv.includes('enquiries/'), 'CSV has both leads and photo key');
} catch (e) {
  console.log('ERROR', e);
  failures++;
} finally {
  dev.kill();
  fakeClaude.close();
  fakeWa.close();
  rmSync('.dev.vars', { force: true });
  if (failures) console.log(log.slice(-3000));
  console.log(failures ? `${failures} failed` : 'all passed');
  process.exit(failures ? 1 : 0);
}
