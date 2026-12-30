/* turns what Google gives into the shape the page already reads, and the other way round */
const head = (m, n) => m.payload?.headers?.find(h => h.name.toLowerCase() === n)?.value || "";
const addr = s => { const m = /^\s*"?([^"<]*)"?\s*<([^>]+)>/.exec(s || ""); return m ? { displayName: m[1].trim(), emailAddress: m[2].trim() } : { displayName: "", emailAddress: (s || "").trim() } };
const plain = p => { if (!p) return ""; if (p.mimeType === "text/plain" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8"); for (const x of p.parts || []) { const t = plain(x); if (t) return t } return "" };
const html = p => { if (!p) return ""; if (p.mimeType === "text/html" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8").replace(/<(style|script)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"); for (const x of p.parts || []) { const t = html(x); if (t) return t } return "" };
export const mail = (m, body) => { const f = addr(head(m, "from")); return { id: m.id, sender: f.emailAddress, addressDisplayNames: [f], subject: head(m, "subject"), snippet: m.snippet || "", date: new Date(+m.internalDate || 0).toISOString(), labelIds: m.labelIds || [], ...(body ? { plaintextBody: plain(m.payload) || html(m.payload) } : {}) } };
const one = s => String(s ?? "").replace(/[\r\n]+/g, " "), OK = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;
const word = s => /^[\x20-\x7e]*$/.test(one(s)) ? one(s) : `=?UTF-8?B?${Buffer.from(one(s)).toString("base64")}?=`;
const wrap = b => b.replace(/.{1,76}/g, "$&\r\n");
export function mime(a, reply) {
  const L = x => (Array.isArray(x) ? x : x ? [x] : []).map(String), all = [...L(a.to), ...L(a.cc), ...L(a.bcc)];
  if (all.length > 100 || all.some(x => !OK.test(x))) throw Object.assign(Error("address"), { code: "bad_address" });
  const h = [["To", L(a.to)], ["Cc", L(a.cc)], ["Bcc", L(a.bcc)]].filter(x => x[1].length).map(([k, v]) => `${k}: ${v.join(", ")}`);
  h.push(`Subject: ${word(a.subject)}`, "MIME-Version: 1.0"); if (reply) h.push(`In-Reply-To: ${one(reply)}`, `References: ${one(reply)}`);
  const text = `Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(Buffer.from(String(a.body ?? "")).toString("base64"))}`, F = a.attachments || [];
  if (!F.length) return Buffer.from(h.join("\r\n") + "\r\n" + text).toString("base64url");
  const b = "studio" + Math.random().toString(36).slice(2) + Date.now();
  const files = F.map(f => { const n = one(f.filename).replace(/["\\]/g, ""), t = /^[\w.+-]+\/[\w.+-]+$/.test(f.mimeType || "") ? f.mimeType : "application/octet-stream"; return `--${b}\r\nContent-Type: ${t}; name="${word(n)}"\r\nContent-Disposition: attachment; filename="${word(n)}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(String(f.content).replace(/[^A-Za-z0-9+/=]/g, ""))}` });
  return Buffer.from(`${h.join("\r\n")}\r\nContent-Type: multipart/mixed; boundary="${b}"\r\n\r\n--${b}\r\n${text}${files.join("")}--${b}--\r\n`).toString("base64url");
}
