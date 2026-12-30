import test from "node:test"; import assert from "node:assert/strict"; import { randomBytes } from "node:crypto";
import { lock, unlock } from "../server/lock.js"; import { mail, mime } from "../server/gmail.js"; import { pick } from "../server/json.js"; import { ours } from "../server/who.js";
process.env.GOOGLE_TOKEN_KEY = randomBytes(32).toString("base64");
const raw = a => Buffer.from(mime(a), "base64url").toString();
test("keys are locked", () => { const l = lock("secret"); assert.equal(unlock(l), "secret"); assert.ok(!l.includes("secret")); assert.throws(() => unlock(l.slice(0, -6) + "AAAA==")) });
test("mail is built safely", () => { const m = raw({ to: ["a@example.com"], subject: "Bill ₹1\r\nBcc: x@example.com", body: "नमस्ते", attachments: [{ filename: "a.pdf", mimeType: "application/pdf", content: "QUJD" }] });
  assert.ok(!/^Bcc:/m.test(m)); assert.match(m, /filename="a.pdf"/); assert.ok(m.includes(Buffer.from("नमस्ते").toString("base64"))); assert.throws(() => mime({ to: ["a@example.com\r\nBcc: b@example.com"] })) });
test("mail is read", () => { const d = s => Buffer.from(s).toString("base64url"), x = mail({ id: "1", internalDate: "0", snippet: "hi", payload: { headers: [{ name: "From", value: '"Asha R" <asha@example.com>' }, { name: "Subject", value: "S" }], parts: [{ mimeType: "text/html", body: { data: d("<b>Hi</b>") } }] } }, 1); assert.equal(x.sender, "asha@example.com"); assert.equal(x.addressDisplayNames[0].displayName, "Asha R"); assert.equal(x.plaintextBody, "Hi") });
test("JSON is found", () => { assert.deepEqual(pick('Here it is:\n```json\n[{"a":"]}"}]\n```'), [{ a: "]}" }]); assert.deepEqual(pick('[note] {"a":1}'), { a: 1 }); assert.equal(pick("none"), undefined) });
test("other websites are refused", () => { assert.ok(ours({ headers: { host: "a.b", origin: "https://a.b" } })); assert.ok(!ours({ headers: { host: "a.b", origin: "https://evil.test" } })) });

import { sub, ring } from "../server/push.js";
test("only real push services are called", () => { const keys = { p256dh: "B".repeat(87), auth: "a".repeat(22) }; for (const h of ["fcm.googleapis.com", "web.push.apple.com", "updates.push.services.mozilla.com", "wns2-pn1p.notify.windows.com"]) assert.ok(sub({ endpoint: `https://${h}/x`, keys }), h);
  for (const e of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://169.254.169.254/", "https://evil.test/fcm.googleapis.com", "https://fcm.googleapis.com.evil.test/x", "https://fcm.googleapis.com:8080/x", "https://a@fcm.googleapis.com/x", ""]) assert.equal(sub({ endpoint: e, keys }), null, e); assert.equal(sub({ endpoint: "https://fcm.googleapis.com/x" }), null) });
test("a gone address is forgotten, others are kept", async () => { const d = [], l = ["a", "b", "c"].map(e => ({ sub: { endpoint: e }, t: "hi" })), n = await ring(l, async s => { if (s.endpoint !== "a") throw { statusCode: s.endpoint === "b" ? 410 : 500 } }, async e => d.push(e)); assert.equal(n, 1); assert.deepEqual(d, ["b"]) });
