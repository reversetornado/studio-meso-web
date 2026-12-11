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
const PAGES = [
  ["overview", "Overview", "◎"], ["today", "My day", "☀"], ["bd", "Business dev", "↗"], ["design", "Design", "◧"],
  ["events", "Events", "◷"], ["people", "People & tasks", "☺"], ["automations", "Automations", "⚙"], ["crm", "CRM 101", "?"]];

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

/* ---------- pages ---------- */
const V = {};
V.overview = () => {
  const g = P.goal, m = P.meta, bd = P.bd, d = P.design;
  const got = g.invoiced_ytd / m.target;
  const behind = g.projected_fy < m.target;
  const funnelTop = bd.funnel.filter(f => ["poc_found", "campaign_sent", "interested", "meeting"].includes(f.step));
  return `
  <div class="grid" style="gap:14px">
    <div class="card hero">${ring(got, "Share of target invoiced")}
      <div><p class="muted" style="margin:0">The goal · ${esc(m.fy_label)} (${fmtDate(m.fy_start)} ${m.fy_start.slice(0, 4)} to ${fmtDate(m.fy_end)} ${m.fy_end.slice(0, 4)})</p>
        <div class="big">${inr(m.target)} <span class="muted" style="font-size:18px">invoiced · 2x of ${inr(m.baseline)}</span></div>
        <p style="margin:8px 0 12px">${behind ? `<span class="st bad">✕ Behind</span> At the current pace we land at <b>${inr(g.projected_fy)}</b>. We need <b>${inr(g.run_rate_needed)}</b> a month for ${g.months_left} months; recent pace is ${inr(g.run_rate_actual)}.`
        : `<span class="st ok">✓ On track</span> Projected ${inr(g.projected_fy)}.`}</p>
        <div class="kpis">${kpi(inr(g.invoiced_ytd), "Invoiced so far")}${kpi(inr(g.gap), "Still to invoice", behind ? "bad" : "")}
          ${kpi(inr(g.pipeline_weighted), "Weighted pipeline")}${kpi(g.coverage.toFixed(1) + "x", `Pipeline cover (goal ${m.coverage_goal}x)`, g.coverage < m.coverage_goal ? "bad" : "ok")}
          ${kpi(inr(g.receivable), "To collect")}</div></div></div>
    <div class="health">${P.health.map(h => `<div class="hcard" data-tip="${esc(h.why)}"><div class="lab"><span>${esc(h.label)}</span>${status(h.status)}</div>
      <div class="score">${h.score}</div>${meter(h.score, `var(--${h.status === "ok" ? "ok" : h.status === "warn" ? "warn" : "bad"})`)}</div>`).join("")}</div>
    <div class="grid g2">
      ${card("Revenue against the 2x path", "Cumulative invoiced (orange), straight-line path to target (grey, dashed), and where the current pace ends", goalChart(g, m))}
      ${card("Monthly invoicing", "Each month's invoiced revenue against what we now need every month (red line)", monthlyChart(g))}
    </div>
    <div class="grid g3">
      ${card("Today's moves for the goal", `${P.recommendations.length} suggestions, ranked by impact on the 2x goal`, recList(P.recommendations, 4) + `<p style="margin:10px 0 0"><a href="#today">See all, and your own day →</a></p>`, "span2")}
      ${card("Next events", "Fairs we target, and where we have built before",
        P.events.upcoming.slice(0, 4).map(e => `<div class="ev" style="grid-template-columns:56px 1fr"><div class="when"><b>${e.days_away}</b><small>days</small></div>
        <div><b style="font-weight:500">${esc(e.name)}</b><br><small class="muted">${fmtDate(e.starts_on)} · ${esc(e.venue || "")}${e.history ? ` · built for ${esc(e.history)}` : ""}</small></div></div>`).join("") +
        `<p style="margin:10px 0 0"><a href="#events">All events →</a></p>`)}
    </div>
    <div class="grid g2">
      ${card("BD at a glance", `${num(bd.companies)} companies across ${bd.verticals.length} verticals`,
        bars(funnelTop.map(f => ({label: f.label, value: f.count})), {max: bd.companies}) +
        `<div class="kpis" style="margin-top:12px">${kpi(bd.followups_due, "Follow-ups due", bd.followups_due ? "bad" : "")}${kpi(bd.open_deals.length, "Open deals")}${kpi(inr(g.pipeline_total), "Pipeline value")}</div>`)}
      ${card("Design at a glance", `${d.projects.length} live projects`,
        bars(d.stages.filter(x => x.count).map(x => ({label: STAGE_LBL[x.stage], value: x.count})), {color: "var(--s2)"}) +
        `<div class="kpis" style="margin-top:12px">${kpi(d.projects.filter(p => p.health === "red").length, "At risk", d.projects.some(p => p.health === "red") ? "bad" : "")}${kpi(d.approvals_waiting.length, "Awaiting client")}${kpi(d.avg_revisions, "Avg revisions")}</div>`)}
    </div>
  </div>`;
};

V.today = () => {
  const names = P.people.map(p => p.name);
  const me = P.people.find(p => p.name === state.person) || P.people[0];
  const mine = P.tasks.filter(t => t.assignee === me.name && t.status !== "done");
  const lead = ["leadership"].includes(me.team);
  return `<div class="filters"><select id="who">${names.map(n => `<option ${n === me.name ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
    <span class="muted" style="align-self:center">${esc(me.title)}</span></div>
  <div class="grid g2">
    ${card(`${esc(me.name.split(" ")[0])}'s day`, `${mine.length} open · ${me.overdue} overdue · ${me.done_week} done this week`,
      taskTable(mine, false) || `<p class="muted">Nothing open.</p>`)}
    ${card(lead ? "Suggestions for the goal" : "Team suggestions today", "Rules run every morning on live data. Each one says why, and what to do.", recList(P.recommendations, 10))}
  </div>
  ${me.team === "bd" || lead ? `<div style="margin-top:14px">${card("Calling day", `SOP: calling rounds on ${P.meta.call_days.join(" and ")}. Indian participants first, named POCs before generic numbers.`,
    `<div class="kpis">${kpi(P.bd.call_list_today, "Companies on the call list")}${kpi(P.bd.followups_due, "Follow-ups due (step 7 and 9)", "bad")}${kpi(P.bd.interested.length, "Interested, being worked")}</div>`)}</div>` : ""}`;
};

function taskTable(ts, showWho = true) {
  if (!ts.length) return "";
  return `<div class="tablewrap"><table><thead><tr><th>Task</th>${showWho ? "<th>Who</th>" : ""}<th>Area</th><th>Due</th><th>Status</th></tr></thead><tbody>${
    ts.map(t => `<tr><td>${esc(t.title)}${t.blocked_reason ? `<br><small class="muted">Blocked: ${esc(t.blocked_reason)}</small>` : ""}</td>
    ${showWho ? `<td>${esc(t.assignee || "–")}</td>` : ""}<td><span class="tag">${esc(t.area)}</span></td>
    <td>${t.overdue ? `<span class="st bad">✕ ${fmtDate(t.due)}</span>` : fmtDate(t.due)}</td>
    <td>${t.status === "blocked" ? `<span class="st warn">! blocked</span>` : esc(t.status.replace("_", " "))}</td></tr>`).join("")}</tbody></table></div>`;
}

V.bd = () => {
  const bd = P.bd, f = bd.funnel;
  const SOPNOTE = {campaign_sent: "approval: Kajal", called_r1: "Mon/Thu", followup_call: "extremely crucial", profile_shared: "approval: Kajal", called_after_profile: "within 1-2 days", meeting: "within 1 week"};
  const funnel = `<div class="bars funnel">${f.map((s, i) => `<div class="bar" data-tip="${esc(s.label)}: ${num(s.count)}${i ? `\n${pct(s.count, f[i - 1].count)}% of the step before` : ""}">
    <span class="step">${i + 1}</span><span class="lbl">${esc(s.label)}${SOPNOTE[s.step] ? ` <small class="muted">· ${SOPNOTE[s.step]}</small>` : ""}</span>
    <span class="trk"><i style="width:${100 * s.count / Math.max(1, f[0].count)}%;background:var(--s1)"></i></span>
    <span class="val">${num(s.count)}<small>${i ? pct(s.count, f[i - 1].count) + "% of prev" : "start"}</small></span></div>`).join("")}</div>`;
  const vmax = Math.max(...bd.verticals.map(v => v.companies));
  const vert = `<div class="legend"><span><i style="background:var(--s1)"></i>Interested</span><span><i style="background:var(--s2)"></i>Approached</span><span><i style="background:var(--neutral)"></i>Declined</span><span><i style="background:var(--track);border:1px solid var(--line)"></i>Not contacted</span></div>` +
    bars(bd.verticals.map(v => ({label: v.name, total: v.companies, display: num(v.companies),
      tip: `${v.name} (owner: ${v.owner || "unassigned"})\n${v.companies} companies, ${v.with_poc} with a named POC\nApproached ${v.approached} · interested ${v.interested} · declined ${v.declined}\nNot contacted ${v.not_contacted}`,
      segs: [{v: v.interested, c: "var(--s1)"}, {v: Math.max(0, v.approached - v.interested - v.declined), c: "var(--s2)"}, {v: v.declined, c: "var(--neutral)"}]})), {max: vmax});
  const deals = bars(bd.deals.map(d => ({label: `${d.label} (${d.count})`, value: d.value, display: inr(d.value),
    tip: `${d.label}: ${d.count} deals\nValue ${inr(d.value)}\nWeighted ${inr(d.weighted)}`})), {color: "var(--s2)"});
  return `<div class="kpis" style="margin-bottom:14px">${kpi(num(bd.companies), "Companies in the tracker")}${kpi(pct(f[1].count, f[0].count) + "%", "Have a named POC")}
    ${kpi(num(f[2].count), "Mail campaign sent")}${kpi(num(f[4].count), "Interested")}${kpi(num(f[9].count), "Meetings")}${kpi(inr(P.goal.pipeline_weighted), "Weighted pipeline")}</div>
  <div class="grid g2">
    ${card("Outreach and conversion SOP", "Every company sits at one of the 11 steps. Bars show how many reached each step.", funnel)}
    ${card("Verticals", "The major split of the tracker. Hover a bar for owner and POC coverage.", vert)}
    ${card("Weekly activity", "Calls, mails, WhatsApp and meetings logged per week", activityChart(bd.activity_weeks))}
    ${card("Deals by stage", "Once a lead wants a proposal it becomes a deal with a value", deals)}
  </div>
  <div class="grid g2" style="margin-top:14px">
    ${card("Interested leads", "Being worked now, with the next action and its date", `<div class="tablewrap"><table><thead><tr><th>Company</th><th>Vertical</th><th>SOP step</th><th>Next</th></tr></thead><tbody>${
      bd.interested.map(i => `<tr><td>${esc(i.company)}</td><td>${esc(i.vertical)}</td><td><span class="tag">${esc((f.find(s => s.step === i.step) || {}).label || i.step)}</span></td>
      <td style="min-width:120px">${esc(i.next_action || "–")}<br>${i.next_on && i.next_on < P.meta.as_of ? `<span class="st bad">✕ ${fmtDate(i.next_on)}</span>` : `<small class="muted">${fmtDate(i.next_on)}</small>`}</td></tr>`).join("")}</tbody></table></div>`)}
    ${card("Open deals", "Value, stage and expected close", `<div class="tablewrap"><table><thead><tr><th>Deal</th><th>Stage</th><th class="r">Value</th><th>Close</th></tr></thead><tbody>${
      bd.open_deals.map(d => `<tr><td>${esc(d.title)}<br><small class="muted">${esc(d.owner || "")}</small></td><td>${esc(d.stage)}</td><td class="r">${inr(d.value)}</td><td>${fmtDate(d.close)}</td></tr>`).join("")}</tbody></table></div>`)}
  </div>`;
};

V.design = () => {
  const d = P.design;
  const board = `<div class="board">${d.stages.map(s => `<div class="col"><h3>${STAGE_LBL[s.stage]} <span>${s.count}</span></h3>${
    d.projects.filter(p => p.stage === s.stage).map(p => `<div class="chip" data-tip="${esc(p.name)}\nLead: ${esc(p.lead)}\nDue ${fmtDate(p.due)} · ${p.revisions} revisions · ${inr(p.value)}">
      <b><span class="dot ${p.health}"></span>${esc(p.name)}</b><small>${esc(p.lead)} · due ${fmtDate(p.due)}</small></div>`).join("")}</div>`).join("")}</div>`;
  const cats = Object.entries(d.by_category).sort((a, b) => b[1] - a[1]);
  return `<div class="kpis" style="margin-bottom:14px">${kpi(d.projects.length, "Live projects")}${kpi(d.projects.filter(p => p.health === "red").length, "At risk", "bad")}
    ${kpi(d.approvals_waiting.length, "Waiting on client")}${kpi(d.approved_30d, "Approved in 30 days")}${kpi(d.avg_revisions, "Avg revisions per project")}
    ${kpi(inr(d.projects.reduce((a, p) => a + p.value, 0)), "Value in production")}</div>
  ${card("Project board", "Every live project by stage. Dot = health (green ok, amber watch, red late). Design SOP stages will be updated when you share it.", board)}
  <div class="grid g3" style="margin-top:14px">
    ${card("Projects", "Progress through the stages and due date", `<div class="tablewrap"><table><thead><tr><th>Project</th><th>Stage</th><th style="width:28%">Progress</th><th>Due</th></tr></thead><tbody>${
      d.projects.map(p => `<tr><td><span class="dot ${p.health}"></span>${esc(p.name)}<br><small class="muted">${esc(p.category)} · ${esc(p.lead)}</small></td>
      <td>${STAGE_LBL[p.stage]}</td><td>${meter(p.progress, p.health === "red" ? "var(--bad)" : "var(--s2)")}<small class="muted">${p.progress}%</small></td>
      <td>${p.due < P.meta.as_of ? `<span class="st bad">✕ ${fmtDate(p.due)}</span>` : fmtDate(p.due)}</td></tr>`).join("")}</tbody></table></div>`, "span2")}
    <div class="grid">
      ${card("Waiting on client approval", "Sent, no decision yet", d.approvals_waiting.map(a => `<div class="ev" style="grid-template-columns:56px 1fr"><div class="when"><b>${a.days_waiting}</b><small>days</small></div>
        <div>${esc(a.project)}<br><small class="muted">${esc(a.deliverable)} · ${esc(a.owner)}</small></div></div>`).join("") || `<p class="muted">None.</p>`)}
      ${card("Mix by category", "Live projects", bars(cats.map(([k, v]) => ({label: k, value: v})), {color: "var(--s2)"}))}
    </div>
  </div>`;
};

V.events = () => {
  const e = P.events;
  return `<div class="grid g3">
    ${card("Upcoming", "Dated events we target. Confirmed dates are checked against the organiser's site.", e.upcoming.map(x => `<div class="ev">
      <div class="when"><b>${x.days_away}</b><small>days</small></div>
      <div><b style="font-weight:500">${esc(x.name)}</b><br><small class="muted">${fmtDate(x.starts_on)} ${x.starts_on.slice(0, 4)} · ${esc(x.venue || x.city || "")} · ${esc(x.sector || "")}</small>
      ${x.history ? `<br><small>Built here before for <b>${esc(x.history)}</b></small>` : ""}</div>
      <div style="text-align:right">${x.date_status === "confirmed" ? `<span class="st ok">✓ date confirmed</span>` : `<span class="st warn">! date to confirm</span>`}<br><small class="muted">${x.leads} exhibitors listed</small></div></div>`).join(""), "span2")}
    ${card("How the event radar works", "", `<div class="flow"><span>Organiser sites</span><em>→</em><span>Radar every Monday</span><em>→</em><span>Suggested</span><em>→</em><span>BD marks Target</span><em>→</em><span>Exhibitor list (SOP 1)</span><em>→</em><span>POCs (SOP 2)</span><em>→</em><span>Campaign</span></div>
      <p class="muted" style="margin-top:12px;font-size:13.5px">The radar reads public event listings only, respects each site's robots rules, and never guesses a date: anything it can't confirm is marked "to confirm". Past clients at a fair get a re-book note first.</p>
      <div class="kpis">${kpi(e.repeat_events_next_quarter, "Fairs with past clients in the next 100 days")}</div>`)}
  </div>
  <div style="margin-top:14px">${card("Targets without dates yet", "From the exhibition target list and the fairs MESO has built at. Feed dates or let the radar find them.",
    `<div class="tablewrap"><table><thead><tr><th>Event</th><th>Sector</th><th>Where</th><th>MESO history</th></tr></thead><tbody>${
      e.undated.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.sector || "")}</td><td>${esc(x.venue || "–")}</td><td>${esc(x.history || "–")}</td></tr>`).join("")}</tbody></table></div>`)}</div>`;
};

V.people = () => {
  const areas = ["all", "bd", "design", "ops"], names = ["all", ...P.people.map(p => p.name)];
  const ts = P.tasks.filter(t => t.status !== "done" && (state.taskArea === "all" || t.area === state.taskArea) && (state.taskPerson === "all" || t.assignee === state.taskPerson));
  return `<div class="people">${P.people.map(p => `<div class="card"><div class="prow"><span class="av">${initials(p.name)}</span>
    <div><b style="font-weight:500">${esc(p.name)}</b><br><small class="muted">${esc(p.title)}</small></div></div>
    <div class="lab" style="display:flex;justify-content:space-between;font-size:12.5px" class="muted"><span class="muted">Load</span><span>${p.load}%</span></div>
    ${meter(p.load, p.load >= 120 ? "var(--bad)" : p.load >= 90 ? "var(--warn)" : "var(--ok)")}
    <div class="nums"><span><b>${p.open}</b>open</span><span><b style="${p.overdue ? "color:var(--bad)" : ""}">${p.overdue}</b>late</span><span><b>${p.blocked}</b>blocked</span><span><b>${p.done_week}</b>done wk</span></div></div>`).join("")}</div>
  <div style="margin-top:14px">${card("All open tasks", "Filter by area or person", `<div class="filters"><div class="seg">${areas.map(a => `<button data-area="${a}" class="${state.taskArea === a ? "on" : ""}">${a === "all" ? "All" : a.toUpperCase()}</button>`).join("")}</div>
    <select id="tp">${names.map(n => `<option ${n === state.taskPerson ? "selected" : ""} value="${esc(n)}">${n === "all" ? "Everyone" : esc(n)}</option>`).join("")}</select></div>` + (taskTable(ts) || `<p class="muted">No open tasks.</p>`))}</div>`;
};

V.automations = () => `<p class="muted" style="margin-top:0">What runs by itself once the server is up. Anything that reaches a client waits for approval first, as in the SOP.</p>
  <div class="auto">${P.automations.map(a => `<div class="card"><h3>${esc(a.name)}<span class="tag">${esc(a.when)}</span></h3><p style="margin:0;font-size:14px">${esc(a.does)}</p>
    <dl class="kv"><dt>Approval</dt><dd>${esc(a.approval)}</dd><dt>Sends via</dt><dd>${esc(a.channel)}</dd></dl></div>`).join("")}</div>
  <div style="margin-top:14px">${card("How data gets in", "", `<div class="flow"><span>Excel trackers</span><span>PDFs (tenders, certificates)</span><span>Invoice register</span><span>Website enquiries</span><em>→</em><span><b>potamia import</b> or upload</span><em>→</em><span>Database</span><em>→</em><span>This portal, phone app, notifications</span></div>
    <p class="muted" style="font-size:13.5px;margin-top:10px">From a terminal: <span class="mono">potamia import "BD tracker.xlsx" invoices.xlsx tenders/</span>. Imports can be run again any time; nothing is duplicated.</p>`)}</div>`;

V.crm = () => {
  const objs = [
    ["Company", "An organisation we might work for. One row per company, never duplicated. Has a vertical (IVF, Banks...) and an owner."],
    ["Contact", "A named person at the company: designation, mobile, email. The SOP says find specific POCs, so generic info@ addresses are flagged."],
    ["Lead status / SOP step", "Where the company is in the 11-step outreach SOP: listed, POC found, mailed, called, interested ... meeting."],
    ["Activity", "Every call, mail, WhatsApp and meeting, with outcome. This replaces the remarks column, and it's what the weekly chart counts."],
    ["Deal (opportunity)", "Created when an interested company wants a proposal. Has a value, a stage (qualified, brief, proposal, negotiation, won, lost) and an expected close."],
    ["Next action", "Every open lead and deal must have one, with a date. This is what stops follow-ups from slipping."],
    ["Project", "A won deal becomes a project for the design team, so BD and design share one record from first call to handover."],
  ];
  return `<div class="grid g2 crm">
    ${card("What a CRM is, in one line", "", `<p>A shared list of every company we talk to, what happened last, and what happens next, so nothing depends on one person's memory or one Excel file.</p>
      <p class="muted">Your BD tracker already is a small CRM. POTAMIA turns its rows and remarks into records that update themselves and remind people.</p>`)}
    ${card("How your SOP maps in", "", `<div class="flow">${P.bd.funnel.map((s, i) => `<span>${i + 1}. ${esc(s.label)}</span>`).join("<em>→</em>")}<em>→</em><span><b>Deal</b> → Won → Project</span></div>`)}
    ${card("The pieces", "", `<dl class="kv" style="grid-template-columns:150px 1fr;gap:10px 14px">${objs.map(([k, v]) => `<dt><b style="color:var(--ink);font-weight:500">${k}</b></dt><dd>${v}</dd>`).join("")}</dl>`, "span2")}
    ${card("A normal day in it", "", `<p><b>Morning:</b> each person opens My day: their calls, follow-ups due, approvals.</p><p><b>During the day:</b> log a call in two taps (outcome + next action). Mark interested, share profile.</p><p><b>Mon/Thu:</b> calling rounds from the generated list.</p><p><b>Weekly:</b> Abhijeet and Kajal review Overview: are we on the 2x path, is the pipeline 3x the gap?</p>`)}
    ${card("Why pipeline cover matters for 2x", "", `<p>Not every deal closes. If roughly a third of weighted pipeline turns into invoices, we need about <b>${P.meta.coverage_goal}x</b> the revenue still missing sitting in deals.</p>
      <p>Today: ${inr(P.goal.pipeline_weighted)} weighted against ${inr(P.goal.gap)} still to invoice = <b>${P.goal.coverage.toFixed(1)}x</b>.</p>`)}
  </div>`;
};

/* ---------- shell ---------- */
function nav() {
  const cur = (location.hash || "#overview").slice(1).split("?")[0];
  const link = ([k, l, ic]) => `<a href="#${k}" class="${k === cur ? "on" : ""}"><span class="ic">${ic}</span>${l}</a>`;
  $("#nav").innerHTML = PAGES.map(link).join("");
  $("#bottomnav").innerHTML = PAGES.map(link).join("");
  return PAGES.find(p => p[0] === cur) ? cur : "overview";
}

function render() {
  const page = nav();
  const [, label] = PAGES.find(p => p[0] === page);
  $("#title").textContent = label;
  $("#subtitle").textContent = `As of ${new Date(P.meta.as_of + "T00:00:00").toLocaleDateString("en-IN", {weekday: "long", day: "numeric", month: "long", year: "numeric"})}`;
  $("#mode").className = "pill " + (MODE === "live" ? "live" : "sample");
  $("#mode").textContent = MODE === "live" ? "● Live" : "Demo · sample numbers";
  $("#banner").innerHTML = MODE === "live" ? "" : `<div class="banner"><b>Demo.</b> Real: the team, the 752 companies and their SOP status from the BD contact sheet, the 11 verticals, target events and the fairs MESO has built at (2 dates confirmed with organisers). <b>Made up for the demo:</b> invoices, deals, project stages, tasks and call logs. These get replaced when the real files are imported.</div>`;
  $("#sidefoot").innerHTML = `${esc(P.meta.fy_label)} target ${inr(P.meta.target)}<br>${MODE === "live" ? "Connected to server" : "Demo data"}`;
  $("#view").innerHTML = V[page]();
  const who = $("#who"); if (who) who.onchange = e => { state.person = e.target.value; render(); };
  const tp = $("#tp"); if (tp) tp.onchange = e => { state.taskPerson = e.target.value; render(); };
  document.querySelectorAll("[data-area]").forEach(b => b.onclick = () => { state.taskArea = b.dataset.area; render(); });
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
