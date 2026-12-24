/** Follow-up rules with a fake clock, database and WhatsApp. Run: node --test test/followup.test.mjs */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { enrol, runDue, slot, waNumber, isStop, customerMessage, studioReply, deliveryStatus, preference, STEPS } from '../src/followup.js';

const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const ist = (s) => Date.parse(`${s}+05:30`);
const OWNER = '919999999999', ASHA = '919800000000';
const T0 = ist('2027-01-04T11:00:00'); // a Monday
const lead = (o = {}) => ({ id: 'L1', name: 'Asha Rao', phone: '98000 00000', project_type: 'Store or restaurant', consent: true, ...o });

let env, out, answer;
beforeEach(() => {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  env = { FOLLOWUPS: 'on', WA_TOKEN: 't', WA_PHONE_ID: '1', OWNER_WHATSAPP: OWNER, DB: { prepare: (s) => stmt(s), batch: async (l) => { for (const x of l) await x.run(); } }, db };
  out = [];
  answer = null;
  let n = 0;
  globalThis.fetch = async (_, o) => {
    const m = JSON.parse(o.body);
    if (m.to !== OWNER && answer) return answer(m);
    out.push({ ...m, id: `w${++n}` });
    return Response.json({ messages: [{ id: `w${n}` }] });
  };
  console.error = () => {};
});
const mine = () => out.filter((m) => m.to !== OWNER);
const names = () => mine().map((m) => m.template?.name || 'text');
const row = () => env.db.prepare("SELECT * FROM followups WHERE lead_id = 'L1'").get();
/** Run the 15-minute job from a to b; returns when each message went out. */
async function clock(a, b) {
  const sent = [];
  for (let t = a; t <= b; t += 15 * MIN) for (let i = await runDue(env, t); i > 0; i--) sent.push(t);
  return sent;
}

test('phone numbers', () => {
  for (const s of ['9800000000', '098000 00000', '+91 98000-00000', '919800000000', '0091 9800000000']) assert.equal(waNumber(s), ASHA, s);
  assert.equal(waNumber('+971 50 123 4567'), '971501234567');
  for (const s of ['', '12345', '0120 4567890', '1234567890', '+91 12345']) assert.equal(waNumber(s), null, s);
});

test('sending hours: Mon to Sat, 10 to 18 India time', () => {
  assert.equal(slot(ist('2027-01-04T11:00:00')), ist('2027-01-04T11:00:00'));
  assert.equal(slot(ist('2027-01-04T03:00:00')), ist('2027-01-04T10:00:00'));
  assert.equal(slot(ist('2027-01-04T18:00:00')), ist('2027-01-05T10:00:00'));
  assert.equal(slot(ist('2027-01-09T19:00:00')), ist('2027-01-11T10:00:00')); // Saturday evening -> Monday
  assert.equal(slot(ist('2027-01-10T12:00:00')), ist('2027-01-11T10:00:00')); // Sunday
});

test('full sequence: five messages, right days, once each', async () => {
  await enrol(env, lead(), T0);
  const at = await clock(T0, T0 + 40 * DAY);
  assert.deepEqual(names(), STEPS.map((s) => s.template));
  assert.deepEqual(at.map((t) => Math.round((t - T0) / DAY)), [1, 3, 7, 14]);
  assert.equal(row().status, 'done');
  const work = mine()[1].template.components[0].parameters.map((p) => p.text);
  assert.deepEqual(work.slice(0, 2), ['Asha', 'your store or restaurant']);
  assert.match(work[2], /^https:\/\/\S+\/services\/retail-store/);
});

test('late-night enquiry: acknowledged at once, the rest in hours', async () => {
  const t = ist('2027-01-08T23:30:00'); // Friday night
  await enrol(env, lead(), t);
  assert.equal(mine().length, 1);
  const at = await clock(t, t + 20 * DAY);
  assert.equal(at.length, 4);
  for (const x of at) assert.equal(slot(x), x);
});

test('nothing without consent, a usable number, or the switch', async () => {
  assert.equal(await enrol(env, lead({ consent: false }), T0), null);
  assert.equal(await enrol(env, lead({ phone: '12' }), T0), null);
  env.FOLLOWUPS = 'off';
  assert.equal(await enrol(env, lead(), T0), 'off');
  env.FOLLOWUPS = 'on'; // switching on later must not message old leads
  await clock(T0, T0 + 2 * DAY);
  assert.equal(mine().length, 0);
  assert.match(row().consent_text, /STOP/);
});

test('any reply ends it and alerts the studio once', async () => {
  await enrol(env, lead(), T0);
  const m = { id: 'in1', from: ASHA, type: 'text', text: { body: 'Can you stop by our office tomorrow?' } };
  await customerMessage(env, m, 'Asha', T0 + HOUR);
  await customerMessage(env, m, 'Asha', T0 + HOUR); // Meta retries
  assert.equal(row().status, 'replied');
  assert.equal(out.filter((x) => x.to === OWNER).length, 1);
  await clock(T0, T0 + 30 * DAY);
  assert.equal(mine().length, 1);
});

test('STOP wording', () => {
  for (const s of ['STOP', 'stop.', 'Please stop', 'Unsubscribe', 'stop messages', 'Don’t message me']) assert.ok(isStop(s), s);
  for (const s of ['stop by our office', 'non-stop work', 'Can you stop the leak?', '']) assert.ok(!isStop(s), s);
});

test('STOP blocks the number for good, even after a new enquiry', async () => {
  await enrol(env, lead(), T0);
  await customerMessage(env, { id: 'in1', from: ASHA, type: 'button', button: { text: 'Stop' } }, '', T0 + HOUR);
  assert.equal(row().status, 'stopped');
  assert.equal(await enrol(env, lead({ id: 'L2' }), T0 + 60 * DAY), null);
  await clock(T0, T0 + 30 * DAY);
  assert.deepEqual(names(), ['meso_enquiry_received', 'text']);
});

test("WhatsApp's own stop setting is respected", async () => {
  await enrol(env, lead(), T0);
  await preference(env, { wa_id: ASHA, category: 'marketing_messages', value: 'stop' }, T0 + HOUR);
  await clock(T0, T0 + 30 * DAY);
  assert.equal(mine().length, 1);
});

test('studio: /stop, reply inside 24 h, refusal after', async () => {
  await enrol(env, lead(), T0);
  assert.equal(await studioReply(env, 'alert', 'L1', 'Hello Asha', T0 + HOUR), true); // customer never wrote
  assert.equal(mine().length, 1);
  assert.match(out.at(-1).text.body, /Not sent/);
  await studioReply(env, 'alert', 'L1', '/stop', T0 + HOUR);
  assert.equal(row().status, 'stopped');
  await customerMessage(env, { id: 'in1', from: ASHA, type: 'text', text: { body: 'Hi' } }, '', T0 + 2 * HOUR);
  const alert = out.filter((m) => m.to === OWNER).at(-1).id;
  await studioReply(env, alert, null, 'Calling you at 4', T0 + 3 * HOUR);
  assert.equal(mine().at(-1).text.body, 'Calling you at 4');
  await studioReply(env, alert, null, 'Still there?', T0 + 30 * HOUR);
  assert.equal(mine().at(-1).text.body, 'Calling you at 4');
  assert.equal(await studioReply(env, 'other', null, 'x', T0), false);
});

test('one sequence per number in 30 days', async () => {
  await enrol(env, lead(), T0);
  assert.equal(await enrol(env, lead({ id: 'L2' }), T0 + DAY), null);
  assert.equal(await enrol(env, lead({ id: 'L3' }), T0 + 31 * DAY), 'active');
});

test('two jobs at the same moment send once', async () => {
  await enrol(env, lead(), T0);
  const t = slot(T0 + DAY);
  await Promise.all([runDue(env, t), runDue(env, t)]);
  assert.equal(mine().length, 2);
});

test('refused by Meta: three tries, then it gives up', async () => {
  let n = 0;
  answer = () => (n++, Response.json({ error: { code: 132001, message: 'Template does not exist' } }, { status: 404 }));
  await enrol(env, lead(), T0);
  await clock(T0, T0 + 5 * DAY);
  assert.equal(n, 3);
  assert.equal(row().status, 'failed');
});

test('a refusal that clears up: the step is sent once and the rest follow', async () => {
  answer = () => Response.json({ error: { code: 130429 } }, { status: 429 });
  await enrol(env, lead(), T0);
  answer = null;
  await clock(T0, T0 + 30 * DAY);
  assert.deepEqual(names(), STEPS.map((s) => s.template));
});

test('no answer from Meta: never repeated', async () => {
  let n = 0;
  answer = () => { n++; throw new Error('timeout'); };
  await enrol(env, lead(), T0);
  await clock(T0, T0 + 6 * HOUR);
  assert.equal(n, 1);
});

test('after a long outage there is no burst, and stale sequences end', async () => {
  await enrol(env, lead(), T0);
  const at = await clock(T0 + 10 * DAY, T0 + 20 * DAY);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= 20 * HOUR);
  env.db.exec("UPDATE followups SET status = 'active', step = 1, next_at = 0");
  await runDue(env, T0 + 28 * DAY);
  assert.equal(row().status, 'done');
});

test('delivery reports: late ones ignored, unreachable numbers end', async () => {
  await enrol(env, lead(), T0);
  const id = mine()[0].id;
  const st = () => env.db.prepare('SELECT status FROM followup_log').get().status;
  await deliveryStatus(env, { id, status: 'read' }, T0);
  await deliveryStatus(env, { id, status: 'delivered' }, T0);
  assert.equal(st(), 'read');
  await deliveryStatus(env, { id, status: 'failed', recipient_id: ASHA, errors: [{ code: 131026, title: 'Undeliverable' }] }, T0);
  assert.equal(row().status, 'failed');
});
