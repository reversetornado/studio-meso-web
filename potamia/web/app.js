/* POTAMIA portal. One file, no build step. Reads /api/v1/portal on the server, or the bundled demo data. */
(() => {
"use strict";
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const inr = v => v == null ? "–" : Math.abs(v) >= 1e7 ? `₹${(v / 1e7).toFixed(2)} cr` : Math.abs(v) >= 1e5 ? `₹${(v / 1e5).toFixed(1)} L` : `₹${Math.round(v).toLocaleString("en-IN")}`;
const num = v => (v ?? 0).toLocaleString("en-IN");
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const fmtDate = s => s ? new Date(s + "T00:00:00").toLocaleDateString("en-IN", {day: "numeric", month: "short"}) : "–";
const monthLbl = s => new Date(s + "-01T00:00:00").toLocaleDateString("en-IN", {month: "short"});
const initials = n => n.split(" ").map(w => w[0]).slice(0, 2).join("");
const ST_ICON = {ok: "✓", warn: "!", bad: "✕"}, ST_WORD = {ok: "Healthy", warn: "Watch", bad: "Act now"};
const status = s => `<span class="st ${s}">${ST_ICON[s]} ${ST_WORD[s]}</span>`;
const STAGE_LBL = {brief: "Brief", concept: "Concept", client_review: "Client review", revisions: "Revisions", approved: "Approved",
  technical: "Technical drawings", production: "Production", site: "Site", handover: "Handover"};

const V = {};
let P = null, MODE = "demo", TOKEN = localStorage.getItem("potamia_token");
const state = {person: "Abhijeet Kumar", taskArea: "all", taskPerson: "all"};

/* ---------- tooltip ---------- */
const tip = $("#tip");
document.addEventListener("pointermove", e => {
  const t = e.target.closest && e.target.closest("[data-tip]");
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.getAttribute("data-tip"); tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.min(innerWidth - w - 8, e.clientX + 14) + "px";
  tip.style.top = (e.clientY - h - 12 < 0 ? e.clientY + 16 : e.clientY - h - 12) + "px";
});
document.addEventListener("pointerleave", () => tip.hidden = true);

/* ---------- theme ---------- */
const themeBtn = $("#theme");
const saved = localStorage.getItem("potamia_theme"); if (saved) document.documentElement.dataset.theme = saved;
themeBtn.onclick = () => {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "light" : "dark"; localStorage.setItem("potamia_theme", dark ? "light" : "dark");
};

/* ---------- charts (SVG, single axis, hover on every mark) ---------- */
function goalChart(g, meta) {
  const W = 480, H = 260, L = 46, R = 10, T = 16, B = 26, ms = g.months, n = ms.length;
  const max = Math.max(meta.target, g.projected_fy || 0) * 1.05;
  const x = i => L + (W - L - R) * (i + 1) / n, y = v => T + (H - T - B) * (1 - v / max);
  const ticks = [0, .25, .5, .75, 1].map(f => f * meta.target);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cumulative invoiced revenue against the target path">`;
  s += `<g class="grid">${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${(t / 1e7).toFixed(1)} cr</text>`).join("")}</g>`;
  ms.forEach((m, i) => s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${monthLbl(m.month)}</text>`);
  const path = pts => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
  s += `<path d="${path([[L, y(0)], ...ms.map((m, i) => [x(i), y(m.target_path)])])}" fill="none" stroke="var(--neutral)" stroke-width="2" stroke-dasharray="5 5"/>`;
  const act = ms.map((m, i) => [i, m]).filter(([, m]) => m.cumulative != null);
  const last = act[act.length - 1];
  if (last) {
    s += `<path d="${path([[x(last[0]), y(last[1].cumulative)], [x(n - 1), y(g.projected_fy)]])}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-dasharray="2 5" opacity=".8"/>`;
    s += `<path d="${path([[L, y(0)], ...act.map(([i, m]) => [x(i), y(m.cumulative)])])}" fill="none" stroke="var(--s1)" stroke-width="2.5"/>`;
    act.forEach(([i, m]) => s += `<circle cx="${x(i)}" cy="${y(m.cumulative)}" r="4" fill="var(--s1)" stroke="var(--panel)" stroke-width="2"/>`);
    s += `<text x="${x(n - 1) - 4}" y="${y(g.projected_fy) - 8}" text-anchor="end" style="fill:var(--ink)">On this pace: ${inr(g.projected_fy)}</text>`;
  }
  s += `<text x="${x(n - 1) - 4}" y="${y(meta.target) - 8}" text-anchor="end" style="fill:var(--ink)">Target ${inr(meta.target)}</text>`;
  ms.forEach((m, i) => {
    const w = (W - L - R) / n;
    s += `<rect class="hit" x="${x(i) - w / 2}" y="${T}" width="${w}" height="${H - T - B}" data-tip="${esc(monthLbl(m.month))}\nInvoiced in month: ${inr(m.invoiced)}\nCumulative: ${inr(m.cumulative)}\nTarget path: ${inr(m.target_path)}"/>`;
  });
  return s + "</svg>";
}

function monthlyChart(g) {
  const W = 480, H = 260, L = 46, R = 10, T = 16, B = 26, ms = g.months, n = ms.length;
  const need = g.run_rate_needed, max = Math.max(need, ...ms.map(m => m.invoiced || 0)) * 1.12;
  const bw = (W - L - R) / n, y = v => T + (H - T - B) * (1 - v / max);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly invoiced revenue against the monthly amount needed">`;
  s += `<g class="grid">${[0, .5, 1].map(f => f * max).map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${(t / 1e5).toFixed(0)} L</text>`).join("")}</g>`;
  ms.forEach((m, i) => {
    const cx = L + bw * i + bw / 2, v = m.invoiced || 0, h = H - B - y(v);
    s += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${monthLbl(m.month)}</text>`;
    if (m.invoiced != null && v > 0) s += `<path d="M${cx - bw * .3} ${H - B} V${y(v) + 4} q0 -4 4 -4 H${cx + bw * .3 - 4} q4 0 4 4 V${H - B}Z" fill="var(--s1)"/>`;
    s += `<rect class="hit" x="${cx - bw / 2}" y="${T}" width="${bw}" height="${H - T - B}" data-tip="${esc(monthLbl(m.month))}: ${m.invoiced == null ? "ahead" : inr(v)}\nNeeded from now: ${inr(need)} a month"/>`;
  });
  s += `<line x1="${L}" x2="${W - R}" y1="${y(need)}" y2="${y(need)}" stroke="var(--bad)" stroke-width="2" stroke-dasharray="6 4"/>`;
  s += `<text x="${W - R}" y="${y(need) - 6}" text-anchor="end" style="fill:var(--ink)">Needed each month from now: ${inr(need)}</text>`;
  return s + "</svg>";
}

function ring(p, label) {
  const r = 52, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, p));
  return `<svg width="132" height="132" viewBox="0 0 132 132" role="img" aria-label="${esc(label)}">
    <circle cx="66" cy="66" r="${r}" fill="none" stroke="var(--track)" stroke-width="12"/>
    <circle cx="66" cy="66" r="${r}" fill="none" stroke="var(--s1)" stroke-width="12" stroke-linecap="round"
      stroke-dasharray="${c * v} ${c}" transform="rotate(-90 66 66)"/>
    <text x="66" y="64" text-anchor="middle" style="font-size:26px;fill:var(--ink);font-weight:500">${Math.round(v * 100)}%</text>
    <text x="66" y="84" text-anchor="middle">of target</text></svg>`;
}

function activityChart(weeks) {
  const S = [["call", "Calls", "--s1"], ["mail", "Mails", "--s2"], ["whatsapp", "WhatsApp", "--s3"], ["meeting", "Meetings", "--s4"]];
  const W = 480, H = 240, L = 34, R = 8, T = 10, B = 26, n = weeks.length;
  const max = Math.max(1, ...weeks.map(w => S.reduce((a, [k]) => a + (w[k] || 0), 0))) * 1.1;
  const bw = (W - L - R) / n, y = v => T + (H - T - B) * (1 - v / max);
  let s = `<div class="legend">${S.map(([, l, c]) => `<span><i style="background:var(${c})"></i>${l}</span>`).join("")}</div>`;
  s += `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="BD activity per week">`;
  s += `<g class="grid">${[0, .5, 1].map(f => Math.round(f * max)).map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${t}</text>`).join("")}</g>`;
  weeks.forEach((w, i) => {
    const cx = L + bw * i + bw / 2; let acc = 0;
    S.forEach(([k, , c]) => {
      const v = w[k] || 0; if (!v) return;
      const y0 = y(acc), y1 = y(acc + v); acc += v;
      s += `<rect x="${cx - bw * .3}" y="${y1}" width="${bw * .6}" height="${Math.max(0, y0 - y1 - 2)}" rx="3" fill="var(${c})"/>`;
    });
    s += `<text x="${cx}" y="${H - 8}" text-anchor="middle">${fmtDate(w.week)}</text>`;
    s += `<rect class="hit" x="${cx - bw / 2}" y="${T}" width="${bw}" height="${H - T - B}" data-tip="Week of ${fmtDate(w.week)}\n${S.map(([k, l]) => `${l}: ${w[k] || 0}`).join("\n")}"/>`;
  });
  return s + "</svg>";
}

const bars = (rows, opt = {}) => `<div class="bars">${rows.map(r => {
  const max = opt.max || Math.max(1, ...rows.map(x => x.total ?? x.value));
  const segs = r.segs || [{v: r.value, c: opt.color || "var(--s1)"}];
  return `<div class="bar" data-tip="${esc(r.tip || `${r.label}: ${r.display ?? r.value}`)}"><span class="lbl">${esc(r.label)}</span>
    <span class="trk">${segs.filter(g => g.v > 0).map(g => `<i style="width:${100 * g.v / max}%;background:${g.c}"></i>`).join("")}</span>
    <span class="val">${esc(r.display ?? num(r.value))}</span></div>`;
}).join("")}</div>`;

const meter = (v, c) => `<div class="meter"><i style="width:${Math.min(100, v)}%;background:${c}"></i></div>`;
const kpi = (v, l, cls = "") => `<div class="kpi ${cls}"><b>${v}</b><span>${l}</span></div>`;
const card = (title, sub, body, cls = "") => `<div class="card ${cls}"><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ""}${body}</div>`;

function recList(recs, limit) {
  return `<div class="recs">${recs.slice(0, limit).map((r, i) => `<div class="rec"><span class="n">${i + 1}</span>
    <div><b>${esc(r.title)}</b><p>${esc(r.why)}</p><p class="act">→ ${esc(r.action)}</p></div>
    <span class="tag">${esc(r.area)} · ${esc(r.owner || "")}</span></div>`).join("")}</div>`;
}

/* ---------- v2: tabs, each screen leads to the next ---------- */
const TABS = [["home", "Today"], ["sales", "Sales"], ["design", "Design"], ["events", "Events"], ["team", "Team"], ["how", "How it works"]];
const route = () => { const [tab, sub] = (location.hash.slice(1) || "home").split("/"); return {tab: TABS.some(t => t[0] === tab) ? tab : "home", sub}; };
const go = (tab, sub) => `#${tab}${sub ? "/" + sub : ""}`;
const nextTab = tab => { const i = TABS.findIndex(t => t[0] === tab); return TABS[i + 1]; };
const nextBar = (tab, back, fwd) => {
  const nt = nextTab(tab);
  return `<div class="nextbar">${back ? `<a class="btn ghost" href="${back[0]}">← ${esc(back[1])}</a>` : "<span></span>"}
    ${fwd ? `<a class="btn" href="${fwd[0]}">${esc(fwd[1])} →</a>` : nt ? `<a class="btn" href="${go(nt[0])}">Next: ${esc(nt[1])} →</a>` : ""}</div>`;
};
const stepper = (tab, steps, cur) => `<div class="stepper">${steps.map((s, i) => `<a href="${go(tab, s.key)}" class="${s.key === cur ? "on" : ""}">
  <span class="s">Step ${i + 1}</span><span class="c">${esc(s.count)}</span><span class="t">${esc(s.label)}</span></a>`).join("")}</div>`;
const stepNav = (tab, steps, cur) => {
  const i = steps.findIndex(s => s.key === cur), p = steps[i - 1], n = steps[i + 1];
  return nextBar(tab, p ? [go(tab, p.key), p.label] : null, n ? [go(tab, n.key), "Next: " + n.label] : null);
};
const hint = (icon, html) => `<div class="hint"><span class="i">${icon}</span><div>${html}</div></div>`;
const first = n => (n || "").split(" ")[0];
const late = d => d && d < P.meta.as_of;
const F = k => (P.bd.funnel.find(f => f.step === k) || {count: 0}).count;

/* ----- 1. Today ----- */
V.home = () => {
  const g = P.goal, m = P.meta, d = P.design, bd = P.bd;
  const path = (g.months.find(x => x.month === m.as_of.slice(0, 7)) || {}).target_path || 0;
  const behind = g.projected_fy < m.target;
  const lateProj = d.projects.filter(p => p.health === "red").length, waiting = d.approvals_waiting.filter(a => a.days_waiting >= 5).length;
  const salesState = g.coverage >= m.coverage_goal ? "ok" : bd.followups_due ? "bad" : "warn";
  const designState = lateProj ? "bad" : waiting ? "warn" : "ok";
  const W = {ok: "Good", warn: "Watch", bad: "Needs help"};
  return `
  <div class="big-card">
    <p class="lead">This year we have billed <b>${inr(g.invoiced_ytd)}</b> of our <b>${inr(m.target)}</b> goal.</p>
    <p class="say">${behind ? `By today we should be near ${inr(path)}. To reach ${inr(m.target)} by March we need to bill about <b>${inr(g.run_rate_needed)} a month</b>. Lately we bill ${inr(g.run_rate_actual)} a month.` : `We are on track.`}</p>
    <div class="progress"><i style="width:${Math.min(100, 100 * g.invoiced_ytd / m.target)}%"></i><span class="mark" style="left:${Math.min(100, 100 * path / m.target)}%" data-tip="Where we should be today: ${inr(path)}"></span></div>
    <div class="progress-l"><span>₹0</span><span>▍ where we should be today</span><span>${inr(m.target)} by 31 Mar</span></div>
    <details class="more"><summary>See it month by month ▾</summary><div class="grid g2" style="margin-top:12px">
      <div><h3>Total billed vs the goal line</h3>${goalChart(g, m)}</div><div><h3>Billed each month vs what we need</h3>${monthlyChart(g)}</div></div></details>
  </div>
  <div class="tiles">
    <a class="tile" href="#sales"><div class="k">Money</div><div class="w"><span class="light ${behind ? "bad" : "ok"}"></span>${behind ? "Behind" : "On track"}</div>
      <p>${inr(g.receivable)} is billed but not yet paid to us.</p><span class="go">See the deals →</span></a>
    <a class="tile" href="#sales"><div class="k">Sales</div><div class="w"><span class="light ${salesState}"></span>${W[salesState]}</div>
      <p>${F("interested")} companies are interested. ${bd.followups_due} are waiting for our call back.</p><span class="go">Open Sales →</span></a>
    <a class="tile" href="#design"><div class="k">Design</div><div class="w"><span class="light ${designState}"></span>${W[designState]}</div>
      <p>${d.projects.length} projects running. ${lateProj} late, ${d.approvals_waiting.length} waiting on the client.</p><span class="go">Open Design →</span></a>
  </div>
  <div class="big-card"><h2 style="margin-bottom:12px">What to do today</h2>
    <div class="todo">${P.recommendations.slice(0, 3).map((r, i) => `<div class="it"><span class="n">${i + 1}</span>
      <div><b>${esc(r.title)}</b><p>${esc(r.action)}</p><p><small>Why: ${esc(r.why)} · <b style="font-size:12px">${esc(r.owner)}</b></small></p></div></div>`).join("")}</div>
    ${P.recommendations.length > 3 ? `<details class="more"><summary>${P.recommendations.length - 3} more ▾</summary><div class="todo" style="margin-top:10px">${P.recommendations.slice(3).map((r, i) => `<div class="it"><span class="n">${i + 4}</span><div><b>${esc(r.title)}</b><p>${esc(r.action)}</p></div></div>`).join("")}</div></details>` : ""}
  </div>
  ${nextBar("home")}`;
};

/* ----- 2. Sales: the SOP in 5 plain steps ----- */
const SALES = () => [
  {key: "find", label: "Find companies", count: num(F("listed"))},
  {key: "reach", label: "Reach out", count: num(F("campaign_sent"))},
  {key: "interested", label: "Interested", count: num(F("interested"))},
  {key: "meet", label: "Meetings", count: num(F("meeting"))},
  {key: "deals", label: "Deals", count: num(P.bd.open_deals.length)}];
V.sales = sub => {
  const steps = SALES(), cur = steps.some(s => s.key === sub) ? sub : "find", bd = P.bd;
  let body = "";
  if (cur === "find") {
    body = hint("🔎", `<b>Step 1: build the list.</b> We take exhibitor lists from fairs and websites, then find a real person to talk to (name, mobile, email), not info@ addresses.<br>
      ${num(F("listed"))} companies so far in ${bd.verticals.length} industries. We have a real contact person for ${num(F("poc_found"))}.`) +
      `<div class="section-t">By industry (owners shown are placeholders)</div><div class="cards">${bd.verticals.sort((a, b) => b.not_contacted - a.not_contacted).map(v => `<div class="ccard">
        <b>${esc(v.name)}</b><span class="m">Owner: ${esc(v.owner || "not set")}</span>
        <div class="row"><span>${num(v.companies)} companies</span><span>${num(v.with_poc)} with a contact</span></div>
        ${meter(pct(v.approached, v.companies), "var(--s2)")}<div class="row"><span class="m">${pct(v.approached, v.companies)}% contacted</span><span class="m">${num(v.not_contacted)} not yet</span></div></div>`).join("")}</div>`;
  } else if (cur === "reach") {
    body = hint("✉️", `<b>Step 2: reach out.</b> Kajal approves the mail and the call script. Mails go out in batches, then we call: <b>Mondays and Thursdays</b>, Indian companies first.
      We present MESO as a one-stop design studio, not just a stall maker.`) +
      `<div class="tiles">${[["Got our mail", F("campaign_sent")], ["Got a first call", F("called_r1")], ["On today's call list", bd.call_list_today]].map(([k, v]) => `<div class="tile"><div class="k">${k}</div><div class="w">${num(v)}</div></div>`).join("")}</div>
      <div class="big-card"><h2>Calls and mails each week</h2>${activityChart(bd.activity_weeks)}</div>`;
  } else if (cur === "interested") {
    const list = bd.interested.filter(i => !["meeting", "followed_up"].includes(i.step));
    body = hint("🙋", `<b>Step 3: they're interested.</b> Send a personal mail, call again (this call matters most), share our profile on WhatsApp or mail, then call within 1 to 2 days.`) +
      `<div class="section-t">${list.length} companies · ${list.filter(i => late(i.next_on)).length} call backs are late</div>
      <div class="cards">${list.sort((a, b) => (a.next_on || "").localeCompare(b.next_on || "")).map(i => `<div class="ccard ${late(i.next_on) ? "alert" : ""}"><b>${esc(i.company)}</b><span class="m">${esc(i.vertical)} · ${esc(first(i.owner))}</span>
        <div class="row"><span>${esc(i.next_action || "Call back")}</span>${late(i.next_on) ? `<span class="st bad">late, ${fmtDate(i.next_on)}</span>` : `<span class="m">${fmtDate(i.next_on)}</span>`}</div></div>`).join("")}</div>`;
  } else if (cur === "meet") {
    const list = bd.interested.filter(i => ["meeting", "followed_up"].includes(i.step));
    body = hint("🤝", `<b>Step 4: meet them.</b> Fix the meeting within a week of sharing the profile, then follow up on what was discussed.`) +
      `<div class="cards">${list.map(i => `<div class="ccard ${late(i.next_on) ? "alert" : ""}"><b>${esc(i.company)}</b><span class="m">${esc(i.vertical)} · ${esc(first(i.owner))}</span>
        <div class="row"><span>${esc(i.next_action || "Follow up")}</span>${late(i.next_on) ? `<span class="st bad">late, ${fmtDate(i.next_on)}</span>` : `<span class="m">${fmtDate(i.next_on)}</span>`}</div></div>`).join("") || "<p class='muted'>No meetings yet.</p>"}</div>`;
  } else {
    const open = bd.deals.filter(d => !["won", "lost"].includes(d.stage));
    body = hint("💰", `<b>Step 5: the deal.</b> When a company asks for a proposal, it becomes a deal with a value. Open deals add up to <b>${inr(open.reduce((a, d) => a + d.value, 0))}</b>.
      Not all of them close: at normal rates about <b>${inr(P.goal.pipeline_weighted)}</b> of it will turn into work. We still need ${inr(P.goal.gap)} this year, so we need more deals.`) +
      `<div class="section-t">Where the deals are</div><div class="cards">${bd.deals.map(d => `<div class="ccard"><b>${esc(d.label)}</b><span class="m">${d.count} deal${d.count === 1 ? "" : "s"}</span><div class="row"><span style="font-size:20px">${inr(d.value)}</span></div></div>`).join("")}</div>
      <div class="section-t">Open deals</div><div class="cards">${bd.open_deals.map(d => `<div class="ccard"><b>${esc(d.company)}</b><span class="m">${esc(d.title.split(" - ").pop())} · ${esc(first(d.owner))}</span>
        <div class="row"><span>${inr(d.value)}</span><span class="tag">${esc(d.stage)}</span><span class="m">close by ${fmtDate(d.close)}</span></div></div>`).join("")}</div>`;
  }
  return stepper("bd/ongoing", steps, cur) + body + (cur === "deals" ? nextBar("bd", [go("bd/ongoing", "meet"), "Meetings"], ["#bd/people", "See the BD people"]) : stepNav("bd/ongoing", steps, cur));
};

/* ----- 3. Design: a project's journey ----- */
const DGROUPS = [
  {key: "start", label: "Starting", stages: ["brief", "concept"], say: "Understanding the brief and making the first concept."},
  {key: "client", label: "With the client", stages: ["client_review", "revisions"], say: "The client is looking at our design, or we are making their changes."},
  {key: "approved", label: "Approved", stages: ["approved", "technical"], say: "Client said yes. Now the drawings for making it."},
  {key: "build", label: "Being built", stages: ["production", "site"], say: "Fabrication and work on site."},
  {key: "done", label: "Handed over", stages: ["handover"], say: "Finished and handed to the client."}];
V.design = sub => {
  const d = P.design;
  const steps = [{key: "attention", label: "Needs attention", count: d.projects.filter(p => p.health !== "green").length + d.approvals_waiting.filter(a => a.days_waiting >= 5).length},
    ...DGROUPS.map(g => ({...g, count: d.projects.filter(p => g.stages.includes(p.stage)).length}))];
  const cur = steps.some(s => s.key === sub) ? sub : "attention";
  const pcard = p => `<div class="ccard ${p.health === "red" ? "alert" : ""}"><b><span class="dot ${p.health}"></span>${esc(p.name)}</b><span class="m">${esc(p.category)} · ${esc(first(p.lead))} · ${STAGE_LBL[p.stage]}</span>
    ${meter(p.progress, p.health === "red" ? "var(--bad)" : "var(--s2)")}
    <div class="row"><span class="m">${p.progress}% done</span>${late(p.due) ? `<span class="st bad">late, was due ${fmtDate(p.due)}</span>` : `<span class="m">due ${fmtDate(p.due)}</span>`}</div></div>`;
  let body;
  if (cur === "attention") {
    const lateP = d.projects.filter(p => p.health !== "green"), wait = d.approvals_waiting;
    body = hint("⚠️", `<b>Start here.</b> ${d.projects.length} projects are running. These need someone today.`) +
      `<div class="section-t">Late or slipping</div><div class="cards">${lateP.map(pcard).join("") || "<p class='muted'>Nothing late.</p>"}</div>
      <div class="section-t">Waiting for the client to say yes</div><div class="cards">${wait.map(a => `<div class="ccard ${a.days_waiting >= 5 ? "alert" : ""}"><b>${esc(a.project)}</b><span class="m">${esc(a.deliverable)} · ${esc(first(a.owner))}</span>
        <div class="row"><span>Sent ${a.days_waiting} days ago</span>${a.days_waiting >= 5 ? `<span class="st bad">call them</span>` : ""}</div></div>`).join("")}</div>`;
  } else {
    const g = DGROUPS.find(x => x.key === cur), list = d.projects.filter(p => g.stages.includes(p.stage));
    body = hint("📐", `<b>${esc(g.label)}.</b> ${esc(g.say)}`) + `<div class="cards">${list.map(pcard).join("") || "<p class='muted'>No projects here right now.</p>"}</div>`;
  }
  return stepper("design/ongoing", steps, cur) + body +
    (cur === "done" ? nextBar("design", [go("design/ongoing", "build"), "Being built"], ["#design/people", "See the design team"]) : stepNav("design/ongoing", steps, cur));
};

/* ----- 4. Events ----- */
V.events = sub => {
  const e = P.events, steps = [{key: "soon", label: "Coming up", count: e.upcoming.length}, {key: "dates", label: "Dates to find", count: e.undated.length}, {key: "radar", label: "How we find them", count: "Auto"}];
  const cur = steps.some(s => s.key === sub) ? sub : "soon";
  let body;
  if (cur === "soon") body = hint("📅", "Fairs we want to work at. Each one is a list of companies that need a stand, so it feeds Sales step 1.") +
    `<div class="cards">${e.upcoming.map(x => `<div class="ccard"><div class="row" style="margin:0 0 8px"><span style="font-size:28px;font-weight:500">${x.days_away}<small class="m"> days</small></span>
      ${x.date_status === "confirmed" ? `<span class="st ok">✓ date checked</span>` : `<span class="st warn">date not checked</span>`}</div>
      <b>${esc(x.name)}</b><span class="m">${fmtDate(x.starts_on)} ${x.starts_on.slice(0, 4)} · ${esc(x.venue || "")}</span>
      ${x.history ? `<p style="margin:8px 0 0;font-size:13.5px">We built here for <b>${esc(x.history)}</b>. Ask them first.</p>` : ""}
      <p style="margin:8px 0 0;font-size:13.5px" class="m">To do: exhibitor list → contacts → mail</p></div>`).join("")}</div>`;
  else if (cur === "dates") body = hint("❓", "We want these, but the 2027 dates are not confirmed yet. The system checks organiser sites every Monday.") +
    `<div class="cards">${e.undated.map(x => `<div class="ccard"><b>${esc(x.name)}</b><span class="m">${esc(x.sector || "")}${x.venue ? " · " + esc(x.venue) : ""}</span>
      ${x.history ? `<p style="margin:8px 0 0;font-size:13.5px">We built here for <b>${esc(x.history)}</b></p>` : ""}</div>`).join("")}</div>`;
  else body = `<div class="big-card"><h2>Every Monday, by itself</h2><div class="todo" style="margin-top:12px">${[
    ["Look", "It checks fair organiser websites for upcoming events in our industries."],
    ["Suggest", "New fairs show up here as suggestions, with dates and links. It never guesses a date."],
    ["Decide", "Sandeep marks each one: go for it, or skip."],
    ["Start", "For a 'go' fair, the exhibitor list becomes Sales step 1."]].map(([a, b], i) => `<div class="it"><span class="n">${i + 1}</span><div><b>${a}</b><p>${b}</p></div></div>`).join("")}</div></div>`;
  return stepper("events", steps, cur) + body + (cur === "radar" ? nextBar("events", [go("events", "dates"), "Dates to find"]) : stepNav("events", steps, cur));
};

/* ----- 5. Team ----- */
V.team = sub => {
  const who = sub ? decodeURIComponent(sub) : null, me = P.people.find(p => p.name === who);
  const chips = `<div class="chips"><a href="#team" class="${me ? "" : "on"}">Everyone</a>${P.people.map(p => `<a href="${go("team", encodeURIComponent(p.name))}" class="${me && me.name === p.name ? "on" : ""}">${esc(first(p.name))}</a>`).join("")}</div>`;
  if (!me) return chips + `<div class="cards">${P.people.map(p => `<a class="ccard" style="text-decoration:none;color:inherit" href="${go("team", encodeURIComponent(p.name))}">
    <div class="prow"><span class="av">${initials(p.name)}</span><div><b>${esc(p.name)}</b><span class="m">${esc(p.title)}</span></div></div>
    <p style="margin:0">${p.open} things to do${p.overdue ? `, <span style="color:var(--bad)">${p.overdue} late</span>` : ""}${p.blocked ? `, ${p.blocked} stuck` : ""}.</p>
    <p class="m" style="margin:4px 0 0">${p.load >= 120 ? "Too much on the plate" : p.load >= 90 ? "Busy" : "Has room"} · ${p.done_week} done this week</p></a>`).join("")}</div>` + nextBar("team");
  const ts = P.tasks.filter(t => t.assignee === me.name && t.status !== "done");
  const group = (title, list) => list.length ? `<div class="section-t">${title}</div><div class="cards">${list.map(t => `<div class="ccard ${t.overdue ? "alert" : ""}"><b>${esc(t.title)}</b>
    <div class="row"><span class="tag">${esc({bd: "Sales", design: "Design", ops: "Office"}[t.area] || t.area)}</span>${t.status === "blocked" ? `<span class="st warn">stuck: ${esc(t.blocked_reason || "")}</span>` : `<span class="m">${t.overdue ? "was due " : "due "}${fmtDate(t.due)}</span>`}</div></div>`).join("")}</div>` : "";
  const wk = new Date(P.meta.as_of); wk.setDate(wk.getDate() + 7); const wks = wk.toISOString().slice(0, 10);
  return chips + `<div class="big-card"><div class="prow"><span class="av">${initials(me.name)}</span><div><h2>${esc(me.name)}</h2><span class="m">${esc(me.title)}</span></div></div></div>` +
    group("Late", ts.filter(t => t.overdue)) + group("This week", ts.filter(t => !t.overdue && t.due && t.due <= wks)) + group("Later", ts.filter(t => !t.overdue && (!t.due || t.due > wks))) +
    (ts.length ? "" : "<p class='muted'>Nothing open.</p>") + nextBar("team", ["#team", "Everyone"]);
};

/* ----- 6. How it works ----- */
V.how = sub => {
  const steps = [{key: "auto", label: "Runs by itself", count: P.automations.length}, {key: "crm", label: "What's a CRM?", count: "1 min"}, {key: "data", label: "Adding data", count: "Excel/PDF"}];
  const cur = steps.some(s => s.key === sub) ? sub : "auto";
  let body;
  if (cur === "auto") body = hint("⚙️", "These happen on their own once the portal is live. Anything that goes to a client waits for Kajal's OK first.") +
    `<div class="cards">${P.automations.map(a => `<div class="ccard"><b>${esc(a.name)}</b><span class="m">${esc(a.when)}</span><p style="margin:8px 0 0;font-size:14px">${esc(a.does)}</p>
      <div class="row"><span class="m">OK needed: ${esc(a.approval)}</span></div></div>`).join("")}</div>`;
  else if (cur === "crm") body = `<div class="big-card"><p class="lead">A CRM is one shared list of every company we talk to, what happened last time, and what we do next.</p>
    <p class="say">Your Excel tracker is already a small one. This portal is the bigger version: it remembers every call, reminds people, and shows the totals on its own.</p>
    <div class="todo">${[["Company", "Who we're talking to, and which industry it's in."], ["Contact person", "The real person there: name, mobile, email."],
      ["Step", "Where they are: found, mailed, called, interested, meeting, deal."], ["Next thing to do", "Every company always has one, with a date. That's what stops follow-ups being missed."],
      ["Deal", "When they ask for a proposal: what it's worth and when it might close."], ["Project", "When we win, the deal becomes a design project. Same record, start to finish."]]
      .map(([a, b], i) => `<div class="it"><span class="n">${i + 1}</span><div><b>${a}</b><p>${b}</p></div></div>`).join("")}</div></div>`;
  else body = `<div class="big-card"><h2>Three ways to put data in</h2><div class="todo" style="margin-top:12px">${[
    ["Upload a file", "Drop in the Excel tracker, the invoice list, or PDFs (tenders, certificates). Uploading the same file twice doesn't create copies."],
    ["Type it in", "Log a call or a meeting from your phone in a few taps."],
    ["It comes in by itself", "Website enquiries, event suggestions and reminders arrive on their own."]].map(([a, b], i) => `<div class="it"><span class="n">${i + 1}</span><div><b>${a}</b><p>${b}</p></div></div>`).join("")}</div></div>`;
  return stepper("how", steps, cur) + body + (cur === "data" ? nextBar("how", [go("how", "crm"), "What's a CRM?"], ["#home", "Back to Today"]) : stepNav("how", steps, cur));
};

/* ---------- shell: two tabs, each with Ongoing and People ---------- */
const TOP = [["goal", "Goal"], ["bd", "Business Dev"], ["design", "Design"]];
const route2 = () => { const [tab, view, sub] = (location.hash.slice(1) || "bd").split("/"); return {tab: ["bd", "design"].includes(tab) ? tab : "goal", view: view === "people" ? "people" : "ongoing", sub: sub ? decodeURIComponent(sub) : undefined}; };
const TEAMS = {bd: p => p.team === "leadership" || p.team === "bd" || /Brand|3D/.test(p.title || ""), design: p => p.team === "leadership" || p.team === "design"};

function goalStrip() {
  const g = P.goal, m = P.meta, behind = g.projected_fy < m.target;
  const path = (g.months.find(x => x.month === m.as_of.slice(0, 7)) || {}).target_path || 0;
  return `<details class="goal"><summary><span class="gl">Goal ${esc(m.fy_label)}: <b>${inr(g.invoiced_ytd)}</b> billed of <b>${inr(m.target)}</b></span>
    <span class="progress mini"><i style="width:${Math.min(100, 100 * g.invoiced_ytd / m.target)}%"></i><span class="mark" style="left:${Math.min(100, 100 * path / m.target)}%"></span></span>
    <span class="st ${behind ? "bad" : "ok"}">${behind ? "✕ Behind" : "✓ On track"}</span><span class="gm">details ▾</span></summary>
    <div class="goal-body"><p class="say" style="margin:10px 0">${behind ? `By today we should be near ${inr(path)}. To reach ${inr(m.target)} by March we need about <b>${inr(g.run_rate_needed)} a month</b>; lately we bill ${inr(g.run_rate_actual)}. ${inr(g.receivable)} is billed but not yet paid.` : "On track."}</p>
    <div class="grid g2"><div><h3>Total billed vs the goal line</h3>${goalChart(g, m)}</div><div><h3>Billed each month vs what we need</h3>${monthlyChart(g)}</div></div></div></details>`;
}

function bdOngoing(sub) {
  const bd = P.bd, recs = P.recommendations.filter(r => ["BD", "Events", "Goal"].includes(r.area)).slice(0, 3);
  const top = sub ? "" : `<div class="tiles">
    <div class="tile"><div class="k">Interested now</div><div class="w">${F("interested")}</div><p>${bd.followups_due} are waiting for our call back.</p></div>
    <div class="tile"><div class="k">Open deals</div><div class="w">${bd.open_deals.length}</div><p>Worth ${inr(P.goal.pipeline_total)}. About ${inr(P.goal.pipeline_weighted)} likely to close.</p></div>
    <div class="tile"><div class="k">Next fair</div><div class="w" style="font-size:20px">${esc((P.events.upcoming[0] || {}).name || "–")}</div><p>${P.events.upcoming[0] ? `in ${P.events.upcoming[0].days_away} days` : ""}</p></div></div>
    <div class="big-card"><h2 style="margin-bottom:12px">BD to-do today</h2><div class="todo">${recs.map((r, i) => `<div class="it"><span class="n">${i + 1}</span><div><b>${esc(r.title)}</b><p>${esc(r.action)}</p><p><small>${esc(r.why)} · <b>${esc(r.owner)}</b></small></p></div></div>`).join("")}</div></div>
    <div class="section-t">Where every company is: tap a step</div>`;
  const ev = sub ? "" : `<div class="section-t">Fairs coming up</div><div class="cards">${P.events.upcoming.map(x => `<div class="ccard"><div class="row" style="margin:0 0 6px"><span style="font-size:24px;font-weight:500">${x.days_away}<small class="m"> days</small></span>${x.date_status === "confirmed" ? `<span class="st ok">✓ date checked</span>` : `<span class="st warn">date not checked</span>`}</div>
      <b>${esc(x.name)}</b><span class="m">${fmtDate(x.starts_on)} · ${esc(x.venue || "")}</span>${x.history ? `<p style="margin:6px 0 0;font-size:13.5px">Built here for <b>${esc(x.history)}</b></p>` : ""}</div>`).join("")}</div>`;
  return top + V.sales(sub) + ev;
}

function designOngoing(sub) {
  const d = P.design, recs = P.recommendations.filter(r => r.area === "Design").slice(0, 3);
  const top = sub ? "" : `<div class="tiles">
    <div class="tile"><div class="k">Projects running</div><div class="w">${d.projects.length}</div><p>Worth ${inr(d.projects.reduce((a, p) => a + p.value, 0))}.</p></div>
    <div class="tile"><div class="k">Late</div><div class="w"><span class="light ${d.projects.some(p => p.health === "red") ? "bad" : "ok"}"></span>${d.projects.filter(p => p.health === "red").length}</div><p>${d.projects.filter(p => p.health === "amber").length} more are slipping.</p></div>
    <div class="tile"><div class="k">Waiting on client</div><div class="w">${d.approvals_waiting.length}</div><p>${d.approvals_waiting.filter(a => a.days_waiting >= 5).length} for more than 5 days.</p></div></div>
    ${recs.length ? `<div class="big-card"><h2 style="margin-bottom:12px">Design to-do today</h2><div class="todo">${recs.map((r, i) => `<div class="it"><span class="n">${i + 1}</span><div><b>${esc(r.title)}</b><p>${esc(r.action)}</p><p><small>${esc(r.why)} · <b>${esc(r.owner)}</b></small></p></div></div>`).join("")}</div></div>` : ""}
    <div class="section-t">Where every project is: tap a step</div>`;
  return top + V.design(sub) + hint("ℹ️", "These design steps are a first guess. They'll follow the design SOP once you share it.");
}

function people(tab, sub) {
  const team = P.people.filter(TEAMS[tab]), me = team.find(p => p.name === sub);
  const base = `${tab}/people`;
  const chips = `<div class="chips"><a href="#${base}" class="${me ? "" : "on"}">Everyone</a>${team.map(p => `<a href="${go(base, encodeURIComponent(p.name))}" class="${me && me.name === p.name ? "on" : ""}">${esc(first(p.name))}</a>`).join("")}</div>`;
  const area = tab === "bd" ? "bd" : "design";
  const mineT = p => P.tasks.filter(t => t.assignee === p.name && t.status !== "done" && (t.area === area || p.team === "leadership" ? t.area === area : true));
  if (!me) return chips + `<div class="cards">${team.map(p => { const ts = mineT(p), lt = ts.filter(t => t.overdue).length;
    const extra = tab === "bd" ? `${P.bd.interested.filter(i => i.owner === p.name).length} leads · ${P.bd.open_deals.filter(d => d.owner === p.name).length} deals`
      : `${P.design.projects.filter(x => x.lead === p.name).length} projects led`;
    return `<a class="ccard" style="text-decoration:none;color:inherit" href="${go(base, encodeURIComponent(p.name))}">
    <div class="prow"><span class="av">${initials(p.name)}</span><div><b>${esc(p.name)}</b><span class="m">${esc(p.title)}</span></div></div>
    <p style="margin:0">${ts.length} things to do${lt ? `, <span style="color:var(--bad)">${lt} late</span>` : ""}</p><p class="m" style="margin:4px 0 0">${extra}</p></a>`; }).join("")}</div>`;
  const ts = mineT(me);
  const wk = new Date(P.meta.as_of); wk.setDate(wk.getDate() + 7); const wks = wk.toISOString().slice(0, 10);
  const tcard = t => `<div class="ccard ${t.overdue ? "alert" : ""}"><b>${esc(t.title)}</b><div class="row">${t.status === "blocked" ? `<span class="st warn">stuck: ${esc(t.blocked_reason || "")}</span>` : `<span class="m">${t.overdue ? "was due " : "due "}${fmtDate(t.due)}</span>`}</div></div>`;
  const group = (title, list, f = tcard) => list.length ? `<div class="section-t">${title}</div><div class="cards">${list.map(f).join("")}</div>` : "";
  let own = "";
  if (tab === "bd") {
    own = group("Their companies", P.bd.interested.filter(i => i.owner === me.name), i => `<div class="ccard ${late(i.next_on) ? "alert" : ""}"><b>${esc(i.company)}</b><span class="m">${esc(i.vertical)}</span><div class="row"><span>${esc(i.next_action || "")}</span><span class="m">${fmtDate(i.next_on)}</span></div></div>`)
      + group("Their deals", P.bd.open_deals.filter(d => d.owner === me.name), d => `<div class="ccard"><b>${esc(d.company)}</b><div class="row"><span>${inr(d.value)}</span><span class="tag">${esc(d.stage)}</span></div></div>`);
  } else {
    own = group("Projects they lead", P.design.projects.filter(x => x.lead === me.name), p => `<div class="ccard ${p.health === "red" ? "alert" : ""}"><b><span class="dot ${p.health}"></span>${esc(p.name)}</b><span class="m">${STAGE_LBL[p.stage]}</span>${meter(p.progress, "var(--s2)")}<div class="row"><span class="m">${p.progress}% done</span><span class="m">due ${fmtDate(p.due)}</span></div></div>`);
  }
  return chips + `<div class="big-card"><div class="prow" style="margin:0"><span class="av">${initials(me.name)}</span><div><h2>${esc(me.name)}</h2><span class="m">${esc(me.title)}</span></div></div></div>` +
    group("Late", ts.filter(t => t.overdue)) + group("This week", ts.filter(t => !t.overdue && t.due && t.due <= wks)) + group("Later", ts.filter(t => !t.overdue && (!t.due || t.due > wks))) + own +
    (ts.length || own ? "" : "<p class='muted'>Nothing open.</p>");
}

/* ---------- Goal tab: the overall dashboard ---------- */
const DEAL_TYPE = d => { const s = (d.title || "").split(" - ").pop(); return s.charAt(0).toUpperCase() + s.slice(1); };
const sumBy = (rows, key, val) => Object.entries(rows.reduce((a, r) => (a[key(r)] = (a[key(r)] || 0) + val(r), a), {})).sort((a, b) => b[1] - a[1]);
function goalTab() {
  const g = P.goal, m = P.meta, d = P.design, bd = P.bd, behind = g.projected_fy < m.target;
  const path = (g.months.find(x => x.month === m.as_of.slice(0, 7)) || {}).target_path || 0;
  const lined = d.projects.filter(p => p.stage === "brief"), going = d.projects.filter(p => p.stage !== "brief");
  const soon = bd.open_deals.filter(x => x.stage === "negotiation");
  const projStreams = sumBy(d.projects, p => p.category, p => p.value);
  const dealStreams = sumBy(bd.open_deals, DEAL_TYPE, x => x.value);
  const vertStreams = sumBy(bd.open_deals, x => (bd.interested.find(i => i.company === x.company) || {}).vertical || "Other", x => x.value);
  const sbars = (rows, c) => bars(rows.map(([k, v]) => ({label: k, value: v, display: inr(v)})), {color: c});
  return `
  <div class="big-card">
    <p class="lead">This year we have billed <b>${inr(g.invoiced_ytd)}</b> of our <b>${inr(m.target)}</b> goal (2x last year's ${inr(m.baseline)}).</p>
    <p class="say">${behind ? `<span class="st bad">✕ Behind</span> By today we should be near ${inr(path)}. To reach ${inr(m.target)} by 31 March we need about <b>${inr(g.run_rate_needed)} a month</b>. Lately we bill ${inr(g.run_rate_actual)} a month.` : `<span class="st ok">✓ On track</span>`}</p>
    <div class="progress"><i style="width:${Math.min(100, 100 * g.invoiced_ytd / m.target)}%"></i><span class="mark" style="left:${Math.min(100, 100 * path / m.target)}%" data-tip="Where we should be today: ${inr(path)}"></span></div>
    <div class="progress-l"><span>₹0</span><span>▍ where we should be today</span><span>${inr(m.target)}</span></div>
    <div class="kpis" style="margin-top:16px">${kpi(inr(g.invoiced_ytd), "Billed so far")}${kpi(inr(g.gap), "Still to bill", behind ? "bad" : "")}${kpi(inr(g.receivable), "Billed, not yet paid")}${kpi(inr(g.pipeline_total), "Deals on the table")}${kpi(g.months_left, "Months left")}</div>
  </div>
  <div class="grid g2">
    ${card("Total billed vs the goal line", "Orange: what we billed. Grey dashes: the straight path to ₹6 cr. Dotted: where today's pace ends.", goalChart(g, m))}
    ${card("Billed each month", "Red line: what we now need every month", monthlyChart(g))}
  </div>

  <div class="section-t">Where we stand</div>
  <div class="grid g2">
    <a class="card linkcard" href="#design"><h2>Design</h2><p class="sub">Projects</p>
      <div class="kpis">${kpi(going.length, "Going on now")}${kpi(lined.length + soon.length, "Lined up")}${kpi(d.projects.filter(p => p.health === "red").length, "Late", "bad")}${kpi(d.approvals_waiting.length, "Waiting on client")}</div>
      <p class="m" style="margin:10px 0 6px">Lined up = ${lined.length} just briefed + ${soon.length} deals in final talks.</p>
      ${bars(d.stages.filter(x => x.count).map(x => ({label: STAGE_LBL[x.stage], value: x.count})), {color: "var(--s2)"})}
      <p class="go">Open Design →</p></a>
    <a class="card linkcard" href="#bd"><h2>Business Dev</h2><p class="sub">Companies and deals</p>
      <div class="kpis">${kpi(num(bd.companies), "Companies listed")}${kpi(F("interested"), "Interested")}${kpi(F("meeting"), "Meetings")}${kpi(bd.open_deals.length, "Open deals")}</div>
      <p class="m" style="margin:10px 0 6px">${bd.followups_due} interested companies are waiting for our call back.</p>
      ${bars([["Found", F("listed")], ["Contact found", F("poc_found")], ["Mailed", F("campaign_sent")], ["Called", F("called_r1")], ["Interested", F("interested")], ["Meeting", F("meeting")]].map(([k, v]) => ({label: k, value: v})), {max: bd.companies})}
      <p class="go">Open Business Dev →</p></a>
  </div>

  <div class="section-t">Revenue streams: where the money comes from</div>
  <div class="grid g3">
    ${card("Design work running", "Value of live projects, by type", sbars(projStreams, "var(--s2)"))}
    ${card("BD deals on the table", "Value of open deals, by what they want", sbars(dealStreams, "var(--s1)"))}
    ${card("BD deals by industry", "Which industries the deals come from", sbars(vertStreams, "var(--s3)"))}
  </div>

  <div class="section-t">People: tap anyone to see what they're on</div>
  <div class="cards">${P.people.map(p => { const lt = P.tasks.filter(t => t.assignee === p.name && t.overdue).length;
    return `<button class="ccard pcard" data-person="${esc(p.name)}"><div class="prow" style="margin:0"><span class="av">${initials(p.name)}</span><div style="text-align:left"><b>${esc(p.name)}</b><span class="m">${esc(p.title)}</span></div></div>
      <div class="row"><span>${p.open} open${lt ? ` · <span style="color:var(--bad)">${lt} late</span>` : ""}</span><span class="m">${p.load >= 120 ? "Overloaded" : p.load >= 90 ? "Busy" : "Has room"}</span></div></button>`; }).join("")}</div>
  <div id="modal" class="modal" hidden></div>`;
}

const STEP_LBL = s => (P.bd.funnel.find(f => f.step === s) || {}).label || s;
function personPopup(name) {
  const p = P.people.find(x => x.name === name); if (!p) return;
  const ts = P.tasks.filter(t => t.assignee === name && t.status !== "done");
  const projs = P.design.projects.filter(x => x.lead === name);
  const leads = P.bd.interested.filter(i => i.owner === name), deals = P.bd.open_deals.filter(x => x.owner === name);
  const row = (a, b, c, alert) => `<div class="mrow ${alert ? "alert" : ""}"><div><b>${a}</b>${b ? `<span class="m">${b}</span>` : ""}</div><div>${c}</div></div>`;
  const sec = (t, items) => items.length ? `<div class="section-t">${t}</div>${items.join("")}` : "";
  $("#modal").innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(name)}">
    <button class="x" aria-label="Close">✕</button>
    <div class="prow"><span class="av">${initials(name)}</span><div><h2>${esc(name)}</h2><span class="m">${esc(p.title)}</span></div></div>
    <div class="kpis">${kpi(p.open, "Open")}${kpi(p.overdue, "Late", p.overdue ? "bad" : "")}${kpi(p.blocked, "Stuck")}${kpi(p.done_week, "Done this week")}</div>
    ${sec("Projects they lead", projs.map(x => row(`<span class="dot ${x.health}"></span>${esc(x.name)}`, esc(x.category), `<span class="tag">${STAGE_LBL[x.stage]}</span><br><small class="m">${x.progress}% · due ${fmtDate(x.due)}</small>`, x.health === "red")))}
    ${sec("Tasks", ts.map(t => row(esc(t.title), t.project ? esc(t.project) : esc({bd: "Business Dev", design: "Design", ops: "Office"}[t.area] || ""),
      `<span class="tag">${t.status === "blocked" ? "Stuck" : t.status === "in_progress" ? "Doing" : t.status === "review" ? "For review" : "To do"}</span><br><small class="${t.overdue ? "" : "m"}" style="${t.overdue ? "color:var(--bad)" : ""}">${t.overdue ? "late, " : ""}${fmtDate(t.due)}</small>`, t.overdue)))}
    ${sec("Companies they're working", leads.map(i => row(esc(i.company), esc(i.vertical), `<span class="tag">${esc(STEP_LBL(i.step))}</span><br><small class="m">${esc(i.next_action || "")} ${fmtDate(i.next_on)}</small>`, late(i.next_on))))}
    ${sec("Deals", deals.map(x => row(esc(x.company), DEAL_TYPE(x), `<span class="tag">${esc(x.stage)}</span><br><small class="m">${inr(x.value)}</small>`)))}
    ${!ts.length && !projs.length && !leads.length ? "<p class='muted'>Nothing open right now.</p>" : ""}</div>`;
  const md = $("#modal"); md.hidden = false; document.body.style.overflow = "hidden";
  const close = () => { md.hidden = true; document.body.style.overflow = ""; };
  md.querySelector(".x").onclick = close; md.onclick = e => { if (e.target === md) close(); };
  document.onkeydown = e => { if (e.key === "Escape") close(); };
}
function bindPeople() { document.querySelectorAll("[data-person]").forEach(b => b.onclick = () => personPopup(b.dataset.person)); }

function render() {
  const {tab, view, sub} = route2();
  $("#tabs").innerHTML = TOP.map(([k, l]) => `<a href="#${k}" role="tab" class="${k === tab ? "on" : ""}">${l}</a>`).join("");
  $("#mode").className = "pill " + (MODE === "live" ? "live" : "sample");
  $("#mode").textContent = MODE === "live" ? "● Live" : `Demo · ${fmtDate(P.meta.as_of)}`;
  $("#banner").innerHTML = MODE === "live" ? "" : `<p class="demo-note">Demo: team, companies and fairs are real. Money, deals, projects and tasks are made up for now.</p>`;
  if (tab === "goal") { $("#view").innerHTML = goalTab(); bindPeople(); return; }
  const sv = `<div class="subtabs"><a href="#${tab}/ongoing" class="${view === "ongoing" ? "on" : ""}">Ongoing</a><a href="#${tab}/people" class="${view === "people" ? "on" : ""}">People</a></div>`;
  $("#view").innerHTML = sv + (view === "people" ? people(tab, sub) : tab === "bd" ? bdOngoing(sub) : designOngoing(sub));
}

async function signIn() {
  $("#view").innerHTML = `<div class="card signin"><img src="icons/glyph.png" alt="" width="56" style="border-radius:12px;background:var(--or)"><h2 style="margin:12px 0 4px">Sign in to POTAMIA</h2>
    <p class="muted">Use your Studio MESO Google account.</p><div id="gbtn" style="display:flex;justify-content:center"></div></div>`;
  const cfg = await fetch("api/v1/auth/config").then(r => r.ok ? r.json() : {}).catch(() => ({}));
  if (!cfg.google_client_id) return;
  const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.onload = () => {
    google.accounts.id.initialize({client_id: cfg.google_client_id, hd: cfg.domain, callback: async r => {
      const res = await fetch("api/v1/auth/google", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({id_token: r.credential})});
      if (res.ok) { TOKEN = (await res.json()).token; localStorage.setItem("potamia_token", TOKEN); boot(); }
    }});
    google.accounts.id.renderButton($("#gbtn"), {theme: "outline", size: "large"});
  }; document.head.appendChild(s);
}

async function boot() {
  try {
    const r = await fetch("api/v1/portal", {headers: TOKEN ? {Authorization: "Bearer " + TOKEN} : {}});
    if (r.status === 401) return signIn();
    if (r.ok && (r.headers.get("content-type") || "").includes("json")) { P = await r.json(); MODE = "live"; }
  } catch (e) { /* no server: demo */ }
  if (!P) { P = window.POTAMIA_DEMO; MODE = "demo"; }
  if (!P) { $("#view").textContent = "No data."; return; }
  render();
  if (MODE === "live" && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
addEventListener("hashchange", () => P && render());
boot();
})();
