import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
const key = () => { const k = Buffer.from(process.env.GOOGLE_TOKEN_KEY || "", "base64"); if (k.length !== 32) throw Error("GOOGLE_TOKEN_KEY must be 32 bytes"); return k };
export const lock = s => { const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv), b = Buffer.concat([c.update(s, "utf8"), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString("base64") };
export const unlock = s => { const b = Buffer.from(s, "base64"), d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8") };
