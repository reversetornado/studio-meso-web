/* Turns a saved copy of the OS into SQL for Supabase.
   node tools/move-data.mjs copy.json staff.json > seed.sql
   copy.json: {"w_pr/0": {"j": "...", "dn": 1}, ...}      staff.json: [["email", "Name", "a|m|e"], ...] in the same order as the OS.
   All three files hold private data: keep them out of the repository. */
import { readFileSync } from "node:fs";
const q = s => "'" + String(s).replace(/'/g, "''") + "'", [copy, staff] = process.argv.slice(2).map(f => JSON.parse(readFileSync(f, "utf8")));
console.log("begin;");
staff.forEach(([e, n, r], i) => console.log(`insert into os.staff (id, email, name, role) values (${i}, ${q(e.toLowerCase())}, ${q(n)}, ${q(r)}) on conflict (id) do update set email = excluded.email, name = excluded.name, role = excluded.role;`));
for (const [k, v] of Object.entries(copy)) { const [c, i] = k.split("/"); if (/^w_(on|backup)$/.test(c)) continue; const vault = c === "w_vault" || c === "w_meta";
  console.log(`insert into os.docs (col, id, body, dn) values (${q(c)}, ${q(i)}, ${q(vault ? JSON.stringify(v) : v.j)}::jsonb, ${vault ? "null" : +v.dn}) on conflict (col, id) do update set body = excluded.body, dn = excluded.dn;`) }
console.log("commit;");
