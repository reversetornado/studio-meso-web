/* Studio MESO OS: the desks where the team adds and updates work. No build step.
   Talks to /api/v1. Sample data is used only when the page itself ships window.DESK_DEMO (see demo/). */
{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => iso(new Date());
const day = s => s ? new Date(s.slice(0, 10) + "T00:00:00").toLocaleDateString("en-IN", {day: "numeric", month: "short", year: s.slice(0, 4) === today().slice(0, 4) ? undefined : "numeric"}) : "";
const inr = v => v == null ? "" : v >= 1e7 ? `₹${(v / 1e7).toFixed(2)} cr` : v >= 1e5 ? `₹${+(v / 1e5).toFixed(2)} L` : `₹${v.toLocaleString("en-IN")}`;
const sum = (a, f) => a.reduce((t, x) => t + (f(x) || 0), 0);
const by = (k, dir = 1) => (a, b) => ((a[k] || "9999") < (b[k] || "9999") ? -1 : (a[k] || "9999") > (b[k] || "9999") ? 1 : 0) * dir;
const tag = (t, c = "") => `<span class="tag ${c}">${esc(t)}</span>`;

/* ---------- words shown for each stored value ---------- */
const L = {
  task: {proposed: "Suggested", todo: "To do", in_progress: "Doing", blocked: "Stuck", review: "For review", done: "Done", cancelled: "Cancelled"},
  area: {bd: "Sales", design: "Design", ops: "Office"}, prio: {1: "High", 2: "Normal", 3: "Low"},
  deal: {qualified: "New", brief: "Brief", proposal: "Proposal sent", negotiation: "Negotiation", won: "Won", lost: "Lost"},
  lead: {open: "Open", interested: "Interested", client: "Client", declined: "Declined"},
  sop: {listed: "In the list", poc_found: "Contact person found", campaign_sent: "Mail campaign sent", called_r1: "First call done", interested: "Interested", personal_mail: "Personal mail sent",
    followup_call: "Follow-up call done", profile_shared: "Profile shared", called_after_profile: "Called after profile", meeting: "Meeting fixed", followed_up: "Followed up after meeting"},
  stage: {brief: "Brief", concept: "Concept", client_review: "Client review", revisions: "Revisions", approved: "Approved", technical: "Technical drawings", production: "Production", site: "On site", handover: "Handed over"},
  health: {green: "On track", amber: "Watch", red: "Needs help"},
  deliv: {draft: "Being made", sent: "With client", changes: "Changes asked", approved: "Approved"},
  kind: {moodboard: "Moodboard", concept_deck: "Concept deck", render: "3D render", drawing: "Drawing", boq: "BOQ"},
  act: {call: "Call", mail: "Mail", whatsapp: "WhatsApp", meeting: "Meeting", note: "Note"},
  out: {connected: "Connected", no_answer: "No answer", interested: "Interested", declined: "Declined", sent: "Sent", replied: "Replied"},
  po: {draft: "Needs approval", approved: "Approved", ordered: "Ordered", received: "Received", cancelled: "Cancelled"},
  snag: {open: "Open", fixed: "Fixed"}, leave: {pending: "Waiting", approved: "Approved", declined: "Declined"},
  lkind: {casual: "Casual", sick: "Sick", earned: "Earned", unpaid: "Unpaid"},
  team: {leadership: "Leadership", bd: "Sales", design: "Design", ops: "Office & accounts"},
  roles: {founder: "Founder", gm: "General manager", approver: "Approver", bd: "Sales", bd_support: "Sales support", designer: "Designer", finance: "Office & accounts"},
};
const HC = {green: "ok", amber: "warn", red: "bad"};

/* ---------- forms: [field, label, type, options, required, only when editing] ---------- */
const F = {
  tasks: ["task", ["title", "What needs doing", "text", , 1], ["assignee_id", "Who", "people"], ["due_on", "Due", "date"], ["status", "Status", "pick", L.task], ["priority", "Priority", "pickn", L.prio],
    ["area", "Desk", "pick", L.area], ["project_id", "Project", "projects"], ["blocked_reason", "If stuck, why", "text"]],
  opportunities: ["deal", ["title", "Deal", "text", , 1], ["company_id", "Company", "companies", , 1], ["stage", "Stage", "pick", L.deal], ["value_inr", "Value before GST, in ₹", "money"], ["owner_id", "Owner", "people"],
    ["expected_close", "Expected to close", "date"], ["next_action", "Next step", "text"], ["next_action_on", "Next step on", "date"], ["lost_reason", "If lost, why", "text"]],
  companies: ["company", ["name", "Company", "text", , 1], ["lead_status", "Interest", "pick", L.lead], ["sop_step", "Last step done", "pick", L.sop], ["owner_id", "Owner", "people"], ["city", "City", "text"], ["website", "Website", "text"],
    ["next_action", "Next step", "text"], ["next_action_on", "Next step on", "date"], ["notes", "Notes", "area"], ["do_not_contact", "Do not contact them", "bool"]],
  contacts: ["contact", ["name", "Name", "text", , 1], ["designation", "Role", "text"], ["phone", "Phone", "text"], ["email", "Email", "text"]],
  activities: ["call or message", ["kind", "What was it", "pick", L.act, 1], ["outcome", "Result", "pick", L.out], ["notes", "What was said", "area"]],
  projects: ["project", ["name", "Project", "text", , 1], ["code", "Project code", "text", , 1], ["category", "Type", "pick", Object.fromEntries(["Exhibition", "Museum & experience", "Retail", "Office", "F&B", "Architecture"].map(x => [x, x])), 1],
    ["stage", "Stage", "pick", L.stage], ["health", "How is it going", "pick", L.health], ["company_id", "Client", "companies"], ["lead_designer_id", "Lead", "people"], ["value_inr", "Value before GST, in ₹", "money"], ["starts_on", "Start", "date"], ["due_on", "Handover", "date"]],
  deliverables: ["design item", ["title", "What is it", "text", , 1], ["project_id", "Project", "projects", , 1], ["kind", "Type", "pick", L.kind, 1], ["version", "Version", "num"], ["status", "Status", "pick", L.deliv]],
  vendors: ["vendor", ["name", "Vendor", "text", , 1], ["category", "What they supply", "text"], ["contact_name", "Contact person", "text"], ["phone", "Phone", "text"], ["email", "Email", "text"], ["gstin", "GSTIN", "text"], ["notes", "Notes", "area"]],
  purchase_orders: ["purchase order", ["number", "PO number", "text", , 1], ["vendor_id", "Vendor", "vendors", , 1], ["project_id", "Project", "projects"], ["expected_on", "Needed by", "date"], ["amount_inr", "Amount before GST, in ₹", "money", , 1], ["gst_inr", "GST, in ₹", "money"], ["items", "Items", "area", , 1]],
  site_logs: ["site log", ["project_id", "Project", "projects", , 1], ["log_on", "Date", "date", , 1], ["progress", "Site work done, %", "num"], ["workers", "Workers on site", "num"], ["work_done", "What got done today", "area", , 1], ["issues", "Problems, if any", "area"]],
  snags: ["snag", ["title", "What is wrong", "text", , 1], ["project_id", "Project", "projects", , 1], ["owner_id", "Who fixes it", "people"], ["due_on", "Fix by", "date"], ["status", "Status", "pick", L.snag]],
  invoices: ["invoice", ["number", "Invoice number", "text", , 1], ["client", "Client", "text", , 1], ["project_id", "Project", "projects"], ["issued_on", "Date", "date", , 1], ["amount_inr", "Amount before GST, in ₹", "money", , 1], ["gst_inr", "GST, in ₹", "money"], ["paid_inr", "Received so far, in ₹", "money"], ["due_on", "Payment due", "date"]],
  people: ["person", ["name", "Name", "text", , 1], ["email", "Work email, used to sign in", "text"], ["title", "Job title", "text"], ["team", "Team", "pick", L.team], ["phone", "Phone", "text"], ["roles", "What they can do", "roles"], ["active", "Working here now", "bool"]],
  leaves: ["leave request", ["person_id", "Who", "people", , 1], ["kind", "Type", "pick", L.lkind], ["starts_on", "First day", "date", , 1], ["ends_on", "Last day", "date", , 1], ["reason", "Reason", "text"]],
};
const START = {tasks: {status: "todo", priority: 2, area: "design"}, opportunities: {stage: "qualified"}, companies: {lead_status: "open", sop_step: "listed"}, activities: {kind: "call"}, projects: {stage: "brief", health: "green"},
  deliverables: {status: "draft", version: 1}, snags: {status: "open"}, people: {team: "design", roles: ["designer"], active: true}, leaves: {kind: "casual"}};

/* ---------- data: the server, or sample rows held in this page ---------- */
let DB = {}, ME = null, TOKEN = null;
try { TOKEN = localStorage.getItem("potamia_token"); } catch {}
const demo = window.DESK_DEMO;
const ENT = Object.keys(F).filter(e => e !== "activities");
class ApiError extends Error {}
async function http(path, opt = {}) {
  let r;
  try { r = await fetch("api/v1/" + path, {...opt, headers: {"content-type": "application/json", ...(TOKEN && {Authorization: "Bearer " + TOKEN})}}); }
  catch { throw new ApiError("No connection. Nothing was saved; try again."); }
  if (r.status === 401) { signIn(); throw new ApiError("Please sign in again."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(typeof d.detail === "string" ? d.detail : "Could not save. Try again.");
  return d;
}
const live = {
  me: () => http("me"),
  async all(e) { const out = []; for (let o = 0; ; o += 1000) { const p = await http(`${e}?limit=1000&offset=${o}`); out.push(...p); if (p.length < 1000) return out; } },
  history: id => http(`activities?limit=1000&company_id=${id}`),
  save: (e, id, d) => http(id ? `${e}/${id}` : e, {method: id ? "PATCH" : "POST", body: JSON.stringify(d)}),
};
const mock = {
  rows: demo, who: 1,
  async me() { return demo.me(mock.who, mock.rows); },
  async all(e) { const r = structuredClone(mock.rows[e] || []); return e === "leaves" && !ME.leader ? r.filter(x => x.person_id === mock.who) : r; },
  async history(id) { return mock.rows.activities.filter(a => a.company_id === id); },
  async save(e, id, d) {
    const t = mock.rows[e] ||= [], o = id ? t.find(x => x.id === id) : {id: Math.max(0, ...t.map(x => x.id)) + 1};
    if (e === "purchase_orders") { if (!id) d.status = "draft"; if (d.status === "ordered" || d.status === "received") d[d.status + "_on"] = today(); }
    if (e === "leaves" && !id) { d.status = "pending"; if (!ME.leader) d.person_id = mock.who; }
    if (e === "tasks" && d.status) d.done_on = d.status === "done" ? today() : null;
    if (e === "deliverables" && d.status === "sent") d.sent_on = today();
    if (e === "activities") d.happened_at = new Date().toISOString();
    if (e === "site_logs" && !id) d.person_id = mock.who;
    Object.assign(o, d); if (!id) t.push(o); return o;
  },
};
const api = demo ? mock : live;
const rows = e => DB[e] || [];
const get = (e, id) => rows(e).find(x => x.id === id);
const nm = (e, id) => (get(e, id) || {}).name || "";
const can = e => ME.write.includes(e);
async function load() {
  ME = await api.me();
  const want = ENT.filter(e => ME.read.includes(e));
  const got = await Promise.all(want.map(e => api.all(e)));
  DB = Object.fromEntries(want.map((e, i) => [e, got[i]]));
}

/* ---------- small pieces ---------- */
const active = () => rows("people").filter(p => p.active !== false);
const openT = () => rows("tasks").filter(t => !["done", "cancelled"].includes(t.status));
const late = d => d && d < today();
const due = d => d ? `<span class="${late(d) ? "late" : ""}">${late(d) ? "Late, was due" : d === today() ? "Due today," : "Due"} ${day(d)}</span>` : "No date";
const add = (e, label, pre) => can(e) ? `<button class="btn" data-new="${e}" data-pre="${esc(JSON.stringify(pre || {}))}">${label}</button>` : "";
const head = (t, sub, acts = "") => `<div class="head"><div><h1>${t}</h1><p>${sub}</p></div><div class="acts">${acts}</div></div>`;
const empty = t => `<p class="empty">${t}</p>`;
const sec = (t, body, act = "") => `<section class="sec"><div class="head" style="margin-bottom:10px"><h2>${t}</h2><div class="acts">${act}</div></div>${body}</section>`;
const num = (v, l, href, bad) => `<${href ? `a href="${href}"` : "div"} class="num ${bad ? "bad" : ""}"><b>${v}</b><span>${l}</span></${href ? "a" : "div"}>`;
const taskItem = t => `<div class="item">${t.status === "done" ? "" : `<button class="tick" data-done="${t.id}" aria-label="Mark done: ${esc(t.title)}"></button>`}<button class="t" data-edit="tasks:${t.id}"><b>${esc(t.title)}</b>
  <small>${[esc(nm("people", t.assignee_id)) || "Nobody yet", esc(nm("projects", t.project_id)), t.status === "done" ? `Done ${day(t.done_on)}` : due(t.due_on)].filter(Boolean).join(" · ")}</small></button>${tag(L.task[t.status], t.status === "blocked" ? "bad" : t.status === "review" ? "warn" : "")}</div>`;
const list = (a, f, none) => a.length ? `<div class="list">${a.map(f).join("")}</div>` : empty(none);
/* cols: [heading, html(row), right-align] ; the first column opens the row */
const table = (e, a, cols, none, open = "edit") => a.length ? `<div class="scroll"><table class="stack"><thead><tr>${cols.map(c => `<th class="${c[2] ? "r" : ""}">${c[0]}</th>`).join("")}</tr></thead><tbody>${a.map(r =>
  `<tr data-${open}="${e}:${r.id}">${cols.map((c, i) => `<td data-l="${c[0]}" class="${c[2] ? "r" : ""}">${i ? c[1](r) : `<button class="t">${c[1](r)}</button>`}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : empty(none);
const board = (e, field, stages, a, card, total) => `<div class="board">${Object.entries(stages).map(([k, l]) => { const c = a.filter(x => x[field] === k);
  return `<div class="col" data-drop="${e}:${field}:${k}"><header>${l}<span>${total && c.length ? total(c) : c.length}</span></header>${c.map(x => `<div class="card" ${can(e) ? `draggable="true"` : ""} data-id="${x.id}">${card(x)}${can(e) ? `
  <select data-move="${e}:${field}:${x.id}" aria-label="Move to">${Object.entries(stages).map(([v, t]) => `<option value="${v}" ${v === k ? "selected" : ""}>${t}</option>`).join("")}</select>` : ""}</div>`).join("")}</div>`; }).join("")}</div>`;
const S = {q: "", who: "", area: ""};
const match = (...f) => !S.q || f.join(" ").toLowerCase().includes(S.q.toLowerCase());
const search = ph => `<input id="q" type="search" placeholder="${ph}" aria-label="${ph}" value="${esc(S.q)}">`;
const opts = (o, v, blank) => (blank != null ? `<option value="">${blank}</option>` : "") + o.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v ?? "") ? "selected" : ""}>${esc(l)}</option>`).join("");
const tabs = (desk, cur, o) => `<div class="tabs">${o.map(([k, l]) => `<a href="#${desk}-${k}" class="${k === cur ? "on" : ""}" ${k === cur ? `aria-current="page"` : ""}>${l}</a>`).join("")}</div>`;

/* ---------- approvals: only the founder and GM get these ---------- */
const waiting = () => !ME.leader ? [] : [
  ...rows("purchase_orders").filter(p => p.status === "draft").map(p => ({e: "purchase_orders", id: p.id, t: `${p.number}: ${nm("vendors", p.vendor_id)}`, s: `${inr(p.amount_inr)} before GST · ${nm("projects", p.project_id) || "No project"}`, no: "cancelled"})),
  ...rows("leaves").filter(l => l.status === "pending").map(l => ({e: "leaves", id: l.id, t: `${nm("people", l.person_id)}: ${L.lkind[l.kind]} leave`, s: `${day(l.starts_on)} to ${day(l.ends_on)}${l.reason ? " · " + l.reason : ""}`, no: "declined"}))];
const approval = w => `<div class="item"><button class="t" data-edit="${w.e}:${w.id}"><b>${esc(w.t)}</b><small>${esc(w.s)}</small></button><button class="btn alt" data-set="${w.e}:${w.id}:${w.no}">Decline</button><button class="btn" data-set="${w.e}:${w.id}:approved">Approve</button></div>`;

/* ---------- desks ---------- */
const dealsOpen = () => rows("opportunities").filter(o => !["won", "lost"].includes(o.stage));
const lastLog = p => rows("site_logs").filter(l => l.project_id === p).sort(by("log_on", -1))[0];
const unpaid = i => i.amount_inr + i.gst_inr - i.paid_inr;
const V = {
  today() {
    const mine = openT().filter(t => t.assignee_id === ME.id).sort(by("due_on")), w = waiting();
    const calls = rows("companies").filter(c => c.next_action_on && c.next_action_on <= today() && !c.do_not_contact && c.lead_status !== "declined" && (ME.leader || c.owner_id === ME.id)).sort(by("next_action_on"));
    const lateAll = openT().filter(t => late(t.due_on)), red = rows("projects").filter(p => p.health === "red" && p.stage !== "handover"), snags = rows("snags").filter(s => s.status === "open");
    const h = new Date().getHours();
    return head(`Good ${h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"}, ${esc((ME.name || "").split(" ")[0])}`, new Date().toLocaleDateString("en-IN", {weekday: "long", day: "numeric", month: "long"}), add("tasks", "Add task", {assignee_id: ME.id}))
      + `<div class="nums">${num(lateAll.length, "late tasks in the team", "#tasks", lateAll.length)}${num(inr(sum(dealsOpen(), d => d.value_inr)) || "₹0", `in ${dealsOpen().length} open deals`, "#sales")}${num(red.length, "projects need help", "#projects", red.length)}${num(snags.length, "open snags on site", "#site-snags")}</div>`
      + (w.length ? sec("Waiting for your approval", list(w, approval)) : "")
      + `<div class="two">${sec("Your tasks", list(mine, taskItem, "Nothing on your list."))}${sec(ME.leader ? "Calls and follow-ups due" : "Your calls and follow-ups due", list(calls.slice(0, 12), c => `<button class="item" data-open="companies:${c.id}"><span><b>${esc(c.name)}</b><small>${esc(c.next_action || "Follow up")} · ${due(c.next_action_on)}</small></span>${tag(nm("people", c.owner_id) || "No owner")}</button>`, "No calls due today.") + (calls.length > 12 ? `<p style="margin-top:8px"><a href="#sales-companies">See all ${calls.length}</a></p>` : ""))}</div>`;
  },
  tasks() {
    const a = rows("tasks").filter(t => (!S.who || t.assignee_id === +S.who) && (!S.area || t.area === S.area) && match(t.title, nm("projects", t.project_id), nm("people", t.assignee_id)));
    const cols = {todo: L.task.todo, in_progress: L.task.in_progress, blocked: L.task.blocked, review: L.task.review, done: "Done this week"}, wk = iso(new Date(Date.now() - 7 * 864e5));
    return head("Tasks", "Who is doing what. Drag a card, or use its menu, to move it.", add("tasks", "Add task", {assignee_id: ME.id}))
      + `<div class="tools">${search("Search tasks")}<select id="f-who" aria-label="Person">${opts(active().map(p => [p.id, p.name]), S.who, "Everyone")}</select><select id="f-area" aria-label="Desk">${opts(Object.entries(L.area), S.area, "All desks")}</select></div>`
      + board("tasks", "status", cols, a.filter(t => t.status !== "done" || t.done_on >= wk).sort(by("due_on")), t => `<button class="t" data-edit="tasks:${t.id}">${esc(t.title)}</button><small>${esc(nm("people", t.assignee_id)) || "Nobody yet"}</small><small>${t.status === "done" ? "" : due(t.due_on)}</small>${t.status === "blocked" && t.blocked_reason ? `<small>${esc(t.blocked_reason)}</small>` : ""}`);
  },
  sales(sub = "deals") {
    const top = head("Sales", `${inr(sum(dealsOpen(), d => d.value_inr)) || "₹0"} in open deals`, add("companies", "Add company", {owner_id: ME.id}).replace('"btn"', '"btn alt"') + add("opportunities", "Add deal", {owner_id: ME.id})) + tabs("sales", sub, [["deals", "Deals"], ["companies", "Companies"]]);
    if (sub === "companies") {
      const a = rows("companies").filter(c => (!S.who || c.owner_id === +S.who) && match(c.name, c.city, c.notes)).sort(by("next_action_on"));
      return top + `<div class="tools">${search("Search companies")}<select id="f-who" aria-label="Owner">${opts(active().map(p => [p.id, p.name]), S.who, "Every owner")}</select></div>`
        + table("companies", a.slice(0, 200), [["Company", c => esc(c.name)], ["Interest", c => tag(L.lead[c.lead_status], c.lead_status === "interested" ? "ok" : "")], ["Last step", c => esc(L.sop[c.sop_step])], ["Next step", c => c.next_action_on || c.next_action ? `${esc(c.next_action)} <span class="${late(c.next_action_on) ? "late" : ""}">${day(c.next_action_on)}</span>` : ""], ["Owner", c => esc(nm("people", c.owner_id))]], "No companies match.", "open")
        + (a.length > 200 ? `<p class="empty">Showing 200 of ${a.length}. Search to find the rest.</p>` : "");
    }
    return top + `<div class="tools">${search("Search deals")}</div>` + board("opportunities", "stage", L.deal, rows("opportunities").filter(o => match(o.title, nm("companies", o.company_id))).sort(by("next_action_on")),
      o => `<button class="t" data-edit="opportunities:${o.id}">${esc(o.title)}</button><small>${esc(nm("companies", o.company_id))} · ${inr(o.value_inr)}</small><small>${["won", "lost"].includes(o.stage) ? esc(o.lost_reason) : o.next_action ? `${esc(o.next_action)} <span class="${late(o.next_action_on) ? "late" : ""}">${day(o.next_action_on)}</span>` : "No next step"}</small>`, c => inr(sum(c, x => x.value_inr)));
  },
  projects(sub) {
    if (+sub) return project(+sub);
    const a = rows("projects").filter(p => match(p.name, p.code, nm("people", p.lead_designer_id))).sort(by("due_on"));
    return head("Projects", `${a.filter(p => p.stage !== "handover").length} running`, add("projects", "Add project")) + `<div class="tools">${search("Search projects")}</div>`
      + table("projects", a, [["Project", p => esc(p.name)], ["Stage", p => tag(L.stage[p.stage])], ["Going", p => tag(L.health[p.health], HC[p.health])], ["Lead", p => esc(nm("people", p.lead_designer_id))], ["Handover", p => p.stage === "handover" ? day(p.due_on) : `<span class="${late(p.due_on) ? "late" : ""}">${day(p.due_on)}</span>`], ["Open tasks", p => openT().filter(t => t.project_id === p.id).length, 1]], "No projects yet.", "open");
  },
  design() {
    return head("Design", "Moodboards, renders, drawings and BOQs, from draft to client approval.", add("deliverables", "Add design item")) + `<div class="tools">${search("Search design items")}</div>`
      + board("deliverables", "status", L.deliv, rows("deliverables").filter(d => match(d.title, nm("projects", d.project_id))), d => `<button class="t" data-edit="deliverables:${d.id}">${esc(d.title)}, v${d.version}</button><small>${esc(nm("projects", d.project_id))}</small><small>${esc(L.kind[d.kind] || d.kind)}${d.status === "sent" && d.sent_on ? ` · sent ${day(d.sent_on)}` : ""}</small>`);
  },
  purchases(sub = "orders") {
    const po = rows("purchase_orders"), top = head("Purchases", `${inr(sum(po.filter(p => ["approved", "ordered"].includes(p.status)), p => p.amount_inr)) || "₹0"} approved and on the way`, add("vendors", "Add vendor").replace('"btn"', '"btn alt"') + add("purchase_orders", "New purchase order", {number: nextPo()})) + tabs("purchases", sub, [["orders", "Orders"], ["vendors", "Vendors"]]);
    if (sub === "vendors") return top + `<div class="tools">${search("Search vendors")}</div>` + table("vendors", rows("vendors").filter(v => match(v.name, v.category)), [["Vendor", v => esc(v.name)], ["Supplies", v => esc(v.category)], ["Contact", v => esc([v.contact_name, v.phone].filter(Boolean).join(", "))], ["Ordered so far", v => inr(sum(po.filter(p => p.vendor_id === v.id && ["ordered", "received"].includes(p.status)), p => p.amount_inr)) || "₹0", 1]], "No vendors yet.");
    return top + `<div class="tools">${search("Search orders")}</div>` + orders(po.filter(p => match(p.number, p.items, nm("vendors", p.vendor_id), nm("projects", p.project_id))));
  },
  site(sub = "logs") {
    const on = rows("projects").filter(p => ["production", "site"].includes(p.stage));
    const top = head("Site", "Daily site reports and snags.", add("snags", "Add snag").replace('"btn"', '"btn alt"') + add("site_logs", "Add today's log", {log_on: today()}))
      + (on.length ? `<div class="nums">${on.map(p => { const l = lastLog(p.id); return `<a class="num" href="#projects-${p.id}"><b>${l ? l.progress + "%" : "No log"}</b><span>${esc(p.name)}${l ? `<br>${l.workers} workers, ${day(l.log_on)}` : ""}</span><div class="meter"><i style="width:${l ? l.progress : 0}%"></i></div></a>`; }).join("")}</div>` : "") + tabs("site", sub, [["logs", "Daily logs"], ["snags", "Snags"]]);
    return top + (sub === "snags" ? snagList(rows("snags")) : logList(rows("site_logs")));
  },
  finance() {
    const a = rows("invoices").sort(by("issued_on", -1)), od = a.filter(i => unpaid(i) > 0 && late(i.due_on));
    return head("Finance", "Invoices and money still to come in.", add("invoices", "Add invoice", {issued_on: today()}))
      + `<div class="nums">${num(inr(sum(a, i => i.amount_inr)) || "₹0", "invoiced, before GST")}${num(inr(sum(a, i => i.paid_inr)) || "₹0", "received, with GST")}${num(inr(sum(a, unpaid)) || "₹0", "still to come, with GST")}${num(inr(sum(od, unpaid)) || "₹0", `overdue on ${od.length} invoices`, "", od.length)}</div><div class="tools">${search("Search invoices")}</div>`
      + invoices(a.filter(i => match(i.number, i.client)));
  },
  team(sub = "people") {
    const top = head("Team", "People, workload and leave.", add("leaves", "Ask for leave", {person_id: ME.id}).replace('"btn"', '"btn alt"') + add("people", "Add person")) + tabs("team", sub, [["people", "People"], ["leave", "Leave"]]);
    if (sub === "leave") return top + table("leaves", rows("leaves").sort(by("starts_on", -1)), [["Who", l => esc(nm("people", l.person_id))], ["Type", l => esc(L.lkind[l.kind])], ["Days", l => `${day(l.starts_on)} to ${day(l.ends_on)}`], ["Reason", l => esc(l.reason)], ["Status", l => tag(L.leave[l.status], {pending: "warn", approved: "ok", declined: "bad"}[l.status])]], "No leave requests.");
    const wk = iso(new Date(Date.now() - 7 * 864e5)), T = p => openT().filter(t => t.assignee_id === p.id);
    return top + table("people", active(), [["Person", p => esc(p.name)], ["Job", p => esc(p.title)], ["Open tasks", p => T(p).length, 1], ["Late", p => { const n = T(p).filter(t => late(t.due_on)).length; return n ? tag(n, "bad") : 0; }, 1], ["Stuck", p => T(p).filter(t => t.status === "blocked").length, 1], ["Done this week", p => rows("tasks").filter(t => t.assignee_id === p.id && t.status === "done" && t.done_on >= wk).length, 1]], "No people yet.", "open");
  },
};
const nextPo = () => { const y = new Date().getFullYear(), n = Math.max(0, ...rows("purchase_orders").map(p => +((p.number.match(new RegExp(`^PO-${y}-(\\d+)$`)) || [])[1] || 0))); return `PO-${y}-${String(n + 1).padStart(3, "0")}`; };
const poNext = p => p.status === "draft" ? (ME.leader ? ["approved", "Approve"] : null) : {approved: ["ordered", "Mark ordered"], ordered: ["received", "Mark received"]}[p.status];
const orders = a => table("purchase_orders", [...a].reverse(), [["Order", p => `${esc(p.number)}, ${esc(nm("vendors", p.vendor_id))}`], ["Items", p => esc(p.items)], ["Project", p => esc(nm("projects", p.project_id))], ["Before GST", p => inr(p.amount_inr), 1], ["Needed by", p => p.status === "received" ? `Came ${day(p.received_on)}` : `<span class="${late(p.expected_on) && p.status !== "cancelled" ? "late" : ""}">${day(p.expected_on)}</span>`], ["Status", p => tag(L.po[p.status], {draft: "warn", received: "ok"}[p.status])],
  ["Next", p => { const n = poNext(p); return n ? `<button class="btn alt" data-set="purchase_orders:${p.id}:${n[0]}">${n[1]}</button>` : ""; }]], "No purchase orders yet.");
const logList = a => list([...a].sort(by("log_on", -1)), l => `<button class="item" data-edit="site_logs:${l.id}"><span><b>${esc(nm("projects", l.project_id))}, ${day(l.log_on)}</b><small>${esc(l.work_done)}</small>${l.issues ? `<br><small class="late">Problem: ${esc(l.issues)}</small>` : ""}<br><small>${esc(nm("people", l.person_id))} · ${l.workers} workers</small></span>${tag(l.progress + "%")}</button>`, "No site logs yet.");
const snagList = a => list([...a].sort((x, y) => (y.status === "open") - (x.status === "open")), s => `<div class="item"><button class="t" data-edit="snags:${s.id}"><b>${esc(s.title)}</b><small>${esc(nm("projects", s.project_id))} · ${esc(nm("people", s.owner_id)) || "Nobody yet"} · ${s.status === "open" ? due(s.due_on) : "Fixed " + day(s.fixed_on)}</small></button>${s.status === "open" ? `<button class="btn alt" data-set="snags:${s.id}:fixed">Mark fixed</button>` : tag("Fixed", "ok")}</div>`, "No snags.");
const invoices = a => table("invoices", a, [["Invoice", i => esc(i.number)], ["Client", i => esc(i.client)], ["Date", i => day(i.issued_on)], ["With GST", i => inr(i.amount_inr + i.gst_inr), 1], ["Still to come", i => unpaid(i) > 0 ? inr(unpaid(i)) : "₹0", 1], ["Status", i => unpaid(i) <= 0 ? tag("Paid", "ok") : late(i.due_on) ? tag("Overdue", "bad") : tag(i.paid_inr ? "Part paid" : "Unpaid", "warn")]], "No invoices yet.");

function project(id) {
  const p = get("projects", id); if (!p) return empty("This project was not found.");
  const f = e => rows(e).filter(x => x.project_id === id), l = lastLog(id), pre = {project_id: id};
  return `<p style="margin-bottom:12px"><a href="#projects" style="color:var(--act)">All projects</a></p>` + head(esc(p.name), [p.code, p.category, nm("companies", p.company_id), nm("people", p.lead_designer_id) && `Lead: ${nm("people", p.lead_designer_id)}`].filter(Boolean).map(esc).join(" · "), can("projects") ? `<button class="btn alt" data-edit="projects:${id}">Edit project</button>` : "")
    + `<div class="nums">${num(L.stage[p.stage], "stage")}${num(L.health[p.health], "how it is going", "", p.health === "red")}${num(day(p.due_on) || "Not set", "handover", "", late(p.due_on) && p.stage !== "handover")}${num(l ? l.progress + "%" : "No log", "site work done")}${"value_inr" in p ? num(inr(p.value_inr), "value, before GST") : ""}</div>`
    + `<div class="two">${sec("Tasks", list(f("tasks").filter(t => t.status !== "cancelled").sort((a, b) => (a.status === "done") - (b.status === "done")), taskItem, "No tasks yet."), add("tasks", "Add task", pre))}${sec("Design items", list(f("deliverables"), d => `<button class="item" data-edit="deliverables:${d.id}"><span><b>${esc(d.title)}, v${d.version}</b><small>${esc(L.kind[d.kind] || d.kind)}</small></span>${tag(L.deliv[d.status], {approved: "ok", changes: "warn"}[d.status])}</button>`, "Nothing yet."), add("deliverables", "Add item", pre))}</div>`
    + sec("Purchases", orders(f("purchase_orders")), add("purchase_orders", "New order", {...pre, number: nextPo()}))
    + `<div class="two">${sec("Site logs", logList(f("site_logs")), add("site_logs", "Add log", {...pre, log_on: today()}))}${sec("Snags", snagList(f("snags")), add("snags", "Add snag", pre))}</div>`
    + (DB.invoices ? sec("Invoices", invoices(f("invoices")), add("invoices", "Add invoice", {...pre, client: nm("companies", p.company_id), issued_on: today()})) : "");
}

/* ---------- pop-ups ---------- */
const dlg = $("#dlg"); let FORM = null;
const show = html => { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; };
async function company(id) {
  const c = get("companies", id); if (!c) return;
  const h = await api.history(id), k = rows("contacts").filter(x => x.company_id === id), d = rows("opportunities").filter(o => o.company_id === id);
  FORM = null;
  show(`<button class="x" data-close aria-label="Close">✕</button><h2>${esc(c.name)}</h2><p style="color:var(--dim);margin-bottom:14px">${esc([c.city, L.sop[c.sop_step], nm("people", c.owner_id)].filter(Boolean).join(" · "))}</p>
    ${c.do_not_contact ? `<p class="err">Do not contact this company.</p>` : ""}
    <div class="acts" style="margin-bottom:20px">${c.do_not_contact ? "" : add("activities", "Log a call or message", {company_id: id})}${can("companies") ? `<button class="btn alt" data-edit="companies:${id}">Edit</button>` : ""}${add("opportunities", "Add deal", {company_id: id, owner_id: ME.id}).replace('"btn"', '"btn alt"')}</div>
    ${c.notes ? `<p style="margin-bottom:20px;white-space:pre-line">${esc(c.notes)}</p>` : ""}
    ${sec("Contacts", list(k, x => `<button class="item" data-edit="contacts:${x.id}"><span><b>${esc(x.name || "No name")}</b><small>${esc([x.designation, x.phone, x.email].filter(Boolean).join(" · "))}</small></span>${x.opted_out ? tag("Opted out", "bad") : ""}</button>`, "No contact person yet."), add("contacts", "Add contact", {company_id: id}))}
    ${d.length ? sec("Deals", list(d, o => `<button class="item" data-edit="opportunities:${o.id}"><span><b>${esc(o.title)}</b><small>${inr(o.value_inr)}</small></span>${tag(L.deal[o.stage])}</button>`)) : ""}
    ${sec("History", list([...h].sort(by("happened_at", -1)).slice(0, 30), a => `<div class="item"><span><b>${esc(L.act[a.kind] || a.kind)}${a.outcome ? ": " + esc(L.out[a.outcome] || a.outcome) : ""}</b><small>${day(a.happened_at)} · ${esc(nm("people", a.person_id))}</small>${a.notes ? `<br>${esc(a.notes)}` : ""}</span></div>`, "Nothing logged yet."))}`);
}
function person(id) {
  const p = get("people", id), t = openT().filter(x => x.assignee_id === id).sort(by("due_on")), pr = rows("projects").filter(x => x.lead_designer_id === id && x.stage !== "handover"); if (!p) return;
  FORM = null;
  show(`<button class="x" data-close aria-label="Close">✕</button><h2>${esc(p.name)}</h2><p style="color:var(--dim);margin-bottom:14px">${esc([p.title, p.phone].filter(Boolean).join(" · "))}</p><div class="acts" style="margin-bottom:20px">${add("tasks", "Give a task", {assignee_id: id})}${can("people") ? `<button class="btn alt" data-edit="people:${id}">Edit</button>` : ""}</div>
    ${sec("Open tasks", list(t, taskItem, "Nothing open."))}${pr.length ? sec("Leads these projects", list(pr, x => `<button class="item" data-open="projects:${x.id}"><b>${esc(x.name)}</b>${tag(L.health[x.health], HC[x.health])}</button>`)) : ""}`);
}
const nameOf = (e, x) => e === "projects" ? `${x.code} ${x.name}` : x.name;
function field([k, label, type, o, req], v, e) {
  const id = `f_${k}`, a = `id="${id}" name="${k}" ${req ? "required" : ""}`, wide = type === "area" || type === "roles" || k === "title" || (k === "name" && e !== "contacts");
  if (type === "bool") return `<label class="chk w"><input type="checkbox" id="${id}" name="${k}" ${v ? "checked" : ""}>${label}</label>`;
  if (type === "roles") return `<fieldset class="w"><legend>${label}</legend>${Object.entries(L.roles).map(([r, l]) => `<label><input type="checkbox" id="r_${r}" data-role="${r}" ${(v || []).includes(r) ? "checked" : ""}>${l}</label>`).join("")}</fieldset>`;
  let c;
  if (type === "pick" || type === "pickn") c = `<select ${a}>${opts(v != null && !(v in o) ? [[v, v], ...Object.entries(o)] : Object.entries(o), v, v == null ? "Choose" : null)}</select>`;
  else if (type === "companies") c = `<input ${a} list="cos" autocomplete="off" placeholder="Start typing" value="${esc(nm("companies", v))}"><datalist id="cos">${rows("companies").map(x => `<option value="${esc(x.name)}">`).join("")}</datalist>`;
  else if (["people", "projects", "vendors"].includes(type)) c = `<select ${a}>${opts((type === "people" ? rows(type).filter(p => p.active !== false || p.id === v) : rows(type)).map(x => [x.id, nameOf(type, x)]), v, "Choose")}</select>`;
  else if (type === "area") c = `<textarea ${a}>${esc(v)}</textarea>`;
  else c = `<input ${a} type="${type === "date" ? "date" : "text"}" ${type === "money" || type === "num" ? `inputmode="numeric"` : ""} value="${esc(v)}">`;
  return `<label class="${wide ? "w" : ""}">${label}${req || type.startsWith("pick") ? "" : " (optional)"}${c}${type === "money" ? `<small data-hint="${k}">${v ? inr(v) : ""}</small>` : ""}</label>`;
}
function openForm(e, id, pre = {}, draft) {
  const row = id ? get(e, id) : {...START[e], ...pre}; if (!row) return;
  const [name, ...all] = F[e], lock = id && e === "purchase_orders" && row.status !== "draft";
  const fs = all.filter(f => !(e === "leaves" && f[0] === "person_id" && !ME.leader) && !(f[0] === "value_inr" && e === "projects" && id && !("value_inr" in row)));
  const may = can(e) && !(e === "leaves" && !ME.leader && id && row.status !== "pending");
  FORM = {e, id, pre, row, fs};
  const extra = !id || !may ? "" : e === "purchase_orders" && row.status !== "received" ? (row.status === "cancelled" ? `<button type="button" class="btn alt" data-set="${e}:${id}:draft">Reopen as draft</button>` : `${row.status === "approved" ? `<button type="button" class="btn alt" data-set="${e}:${id}:draft">Back to draft</button>` : ""}<button type="button" class="btn alt" data-set="${e}:${id}:cancelled">Cancel this order</button>`) : e === "tasks" && row.status !== "cancelled" ? `<button type="button" class="btn alt" data-set="tasks:${id}:cancelled">Cancel this task</button>` : "";
  show(`<form id="form" novalidate><h2>${id ? (may ? "Edit " : "") : e === "leaves" ? "Ask for leave" : "Add "}${!id && e === "leaves" ? "" : name}</h2>${lock ? `<p class="w">This order is ${L.po[row.status].toLowerCase()}. Only the date it is needed by and the project can change.</p>` : ""}${fs.map(f => field(f, row[f[0]], e)).join("")}<p class="err" role="alert"></p>
    <div class="row">${extra}<button type="button" class="btn alt" data-close>${may ? "Close" : "Back"}</button>${may ? `<button class="btn">Save</button>` : ""}</div></form>`);
  const el = $("#form").elements;
  if (lock) for (const k of ["number", "vendor_id", "amount_inr", "gst_inr", "items"]) el[k].disabled = true;
  if (!may) for (const x of el) if (x.name || x.dataset.role) x.disabled = true;
  if (draft) for (const [k, v] of draft) { const x = document.getElementById(k); if (x) x.type === "checkbox" ? x.checked = v : x.value = v; }
}
function read() {
  const out = {}, el = $("#form").elements;
  for (const [k, label, type, , req] of FORM.fs) {
    let v;
    if (type === "roles") v = [...(FORM.row.roles || []).filter(r => !(r in L.roles)), ...[...document.querySelectorAll("[data-role]:checked")].map(x => x.dataset.role)];
    else {
      const x = el[k]; if (x.disabled) continue;
      v = type === "bool" ? x.checked : x.value.trim();
      if (req && v === "") { x.focus(); throw new ApiError(`Fill in: ${label}`); }
      if (type === "bool") {} else if (v === "") v = ["money", "num"].includes(type) ? (type === "num" && k === "version" ? 1 : 0) : null;
      else if (type === "money" || type === "num") { v = v.replace(/[,₹\s%]/g, ""); if (!/^\d+$/.test(v)) { x.focus(); throw new ApiError(`Use whole numbers only: ${label}`); } v = +v; }
      else if (type === "companies") { const c = rows("companies").find(c => c.name.toLowerCase() === v.toLowerCase()); if (!c) { x.focus(); throw new ApiError(`"${v}" is not in your companies yet. Add the company first.`); } v = c.id; }
      else if (["people", "projects", "vendors", "pickn"].includes(type)) v = +v;
    }
    if (FORM.id ? JSON.stringify(v) !== JSON.stringify(FORM.row[k] ?? (["money", "num"].includes(type) ? 0 : type === "bool" ? false : null)) : v !== null) out[k] = v;
  }
  if (!FORM.id) for (const [k, v] of Object.entries(FORM.pre)) if (!(k in out) && !FORM.fs.some(f => f[0] === k)) out[k] = v;
  if (FORM.e === "opportunities" && (out.stage ?? FORM.row.stage) === "lost" && !(out.lost_reason ?? FORM.row.lost_reason)) { el.lost_reason.focus(); throw new ApiError("Say why the deal was lost."); }
  return out;
}
let tt; const toast = m => { const t = $("#toast"); t.textContent = m; t.className = "on"; clearTimeout(tt); tt = setTimeout(() => t.className = "", 3500); };
let busy = false;
async function save(e, id, d, msg = "Saved") {
  if (busy) return false; busy = true;
  try { const r = await api.save(e, id, d); const back = e === "activities" || e === "contacts" ? r.company_id : 0; await load(); dlg.close(); draw(); toast(msg); if (e === "activities") nextStep(back); else if (back) company(back); return true; }
  catch (x) { const box = dlg.open && $("#form .err"); if (box) box.textContent = x.message; else toast(x.message); draw(); return false; }
  finally { busy = false; }
}
/* after logging a call, set the next step straight away so nothing is forgotten */
function nextStep(id) { if (can("companies")) { openForm("companies", id); const h = $("#form h2"); h.textContent = "Logged. What is the next step?"; $("#f_next_action").focus(); } else company(id); }
function move(e, f, id, to) {
  const row = get(e, id); if (!row || row[f] === to) return;
  if (e === "opportunities" && to === "lost" && !row.lost_reason) { draw(); openForm(e, id); $("#f_stage").value = "lost"; $("#f_lost_reason").focus(); return; }
  if (e === "tasks" && to === "blocked" && !row.blocked_reason) { draw(); openForm(e, id); $("#f_status").value = "blocked"; $("#f_blocked_reason").focus(); return; }
  save(e, id, {[f]: to}, "Moved");
}

/* ---------- page ---------- */
const NAV = [["today", "Today"], ["tasks", "Tasks"], ["sales", "Sales"], ["projects", "Projects"], ["design", "Design"], ["purchases", "Purchases"], ["site", "Site"], ["finance", "Finance"], ["team", "Team"]];
let last = "";
const route = () => { const [d, ...r] = location.hash.slice(1).split("-"); return [NAV.some(n => n[0] === d) && (d !== "finance" || DB.invoices) ? d : "today", r.join("-") || undefined]; };
function draw() {
  const [d, sub] = route();
  if (location.hash !== last) { S.q = ""; last = location.hash; }
  const n = {today: waiting().length, tasks: openT().filter(t => t.assignee_id === ME.id).length};
  $("#nav").innerHTML = NAV.filter(([k]) => k !== "finance" || DB.invoices).map(([k, l]) => `<a href="#${k}" class="${k === d ? "on" : ""}" ${k === d ? `aria-current="page"` : ""}>${l}${n[k] ? `<i>${n[k]}</i>` : ""}</a>`).join("");
  $("#who").textContent = ME.name;
  $("#foot").innerHTML = demo ? `<label>See it as<select id="as">${opts(active().map(p => [p.id, `${p.name}, ${p.title}`]), mock.who)}</select></label><span>Sample names and numbers. Changes last until you refresh.</span>` : `<a class="link" href="index.html">Goal and charts</a><button class="btn alt" id="out">Sign out</button>`;
  const y = $(".board")?.scrollLeft; $("#view").innerHTML = V[d](sub); if (y) { const b = $(".board"); if (b) b.scrollLeft = y; }
}
async function signIn() {
  dlg.open && dlg.close(); $("#nav").innerHTML = $("#foot").innerHTML = "";
  $("#view").innerHTML = `<div class="signin"><h1>Sign in</h1><p>Use your Studio MESO Google account.</p><div id="gbtn"></div><p class="err" role="alert"></p></div>`;
  const c = await fetch("api/v1/auth/config").then(r => r.json()).catch(() => ({}));
  if (!c.google_client_id) { $(".signin .err").textContent = "Google sign-in is not set up on this server yet."; return; }
  const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client";
  s.onload = () => { google.accounts.id.initialize({client_id: c.google_client_id, hd: c.domain, callback: async r => {
    const q = await fetch("api/v1/auth/google", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({id_token: r.credential})}), j = await q.json().catch(() => ({}));
    if (!q.ok) { $(".signin .err").textContent = j.detail || "Could not sign in."; return; }
    TOKEN = j.token; try { localStorage.setItem("potamia_token", TOKEN); } catch {} start();
  }}); google.accounts.id.renderButton($("#gbtn"), {theme: "outline", size: "large"}); };
  document.head.append(s);
}
document.addEventListener("click", ev => {
  if (ev.target.id === "out") { TOKEN = ME = null; DB = {}; try { localStorage.removeItem("potamia_token"); } catch {} $("#who").textContent = ""; return signIn(); }
  const t = ev.target.closest("[data-close],[data-done],[data-set],[data-new],[data-edit],[data-open]"); if (!t) return; const d = t.dataset;
  if ("close" in d) return dlg.close();
  if (d.done) return save("tasks", +d.done, {status: "done"}, "Done");
  if (d.set) { const [e, id, v] = d.set.split(":"); return save(e, +id, {status: v}, v === "approved" ? "Approved" : "Updated"); }
  if (d.new) return openForm(d.new, 0, JSON.parse(d.pre));
  const [e, id] = (d.edit || d.open).split(":");
  if (d.edit) return openForm(e, +id);
  if (e === "projects") { dlg.open && dlg.close(); location.hash = `projects-${id}`; scrollTo(0, 0); } else e === "companies" ? company(+id).catch(x => toast(x.message)) : person(+id);
});
document.addEventListener("submit", ev => { ev.preventDefault(); if (ev.target.id !== "form") return;
  try { const d = read(); if (FORM.id && !Object.keys(d).length) return dlg.close(); save(FORM.e, FORM.id, d); } catch (x) { if (!(x instanceof ApiError)) throw x; $("#form .err").textContent = x.message; } });
document.addEventListener("change", async ev => { const t = ev.target;
  if (t.dataset.move) { const [e, f, id] = t.dataset.move.split(":"); move(e, f, +id, t.value); }
  if (t.id === "f-who" || t.id === "f-area") { S[t.id.slice(2)] = t.value; draw(); }
  if (t.id === "as") { mock.who = +t.value; await load(); draw(); } });
document.addEventListener("input", ev => { const t = ev.target;
  if (t.id === "q") { S.q = t.value; const p = t.selectionStart; draw(); const q = $("#q"); q.focus(); q.setSelectionRange(p, p); }
  const h = t.name && $(`[data-hint="${t.name}"]`); if (h) { const v = t.value.replace(/[,₹\s]/g, ""); h.textContent = /^\d+$/.test(v) ? inr(+v) : ""; } });
let drag = null;
document.addEventListener("dragstart", e => { drag = e.target.closest?.(".card")?.dataset.id; });
document.addEventListener("dragover", e => { const c = e.target.closest(".col"); document.querySelectorAll(".over").forEach(x => x !== c && x.classList.remove("over")); if (c && drag) { e.preventDefault(); c.classList.add("over"); } });
document.addEventListener("drop", e => { const c = e.target.closest(".col"); if (!c || !drag) return; e.preventDefault(); const [ent, f, to] = c.dataset.drop.split(":"); c.classList.remove("over"); move(ent, f, +drag, to); drag = null; });
document.addEventListener("dragend", () => { drag = null; document.querySelectorAll(".over").forEach(x => x.classList.remove("over")); });
dlg.addEventListener("close", () => { if (!dlg.open) FORM = null; });  // fires late: a new form may already be open
addEventListener("hashchange", () => { if (ME) { draw(); scrollTo(0, 0); } });
/* pick up other people's changes, never while someone is typing */
const idle = () => ME && !demo && !dlg.open && !busy && !drag && document.visibilityState === "visible" && !/INPUT|SELECT/.test(document.activeElement?.tagName);
const refresh = () => idle() && load().then(() => idle() && draw()).catch(() => {});
setInterval(refresh, 60000); document.addEventListener("visibilitychange", refresh);
async function start(d = {}) {
  if (demo && d.rows) { mock.rows = Object.assign(d.rows, {me: demo.me}); mock.who = d.who; }
  try { await load(); draw(); if (d.form) openForm(d.form.e, d.form.id, d.form.pre, d.form.vals); }
  catch (x) { if (x instanceof ApiError) { if (!$(".signin")) $("#view").innerHTML = empty(esc(x.message)); } else throw x; }
}
const hot = window.claude?.hot;
hot?.snapshot(() => ({rows: demo && JSON.parse(JSON.stringify(mock.rows)), who: mock.who, form: FORM && {e: FORM.e, id: FORM.id, pre: FORM.pre, vals: [...$("#form").elements].filter(x => x.id).map(x => [x.id, x.type === "checkbox" ? x.checked : x.value])}}));
hot?.ready ? hot.ready(start) : start();
}
