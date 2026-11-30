'use strict';
/* ---------- utils ---------- */
const KEY = 'gym.v2';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const uid = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad = n => String(n).padStart(2, '0');
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : 0; };
const fmt = n => String(Math.round(n * 100) / 100).replace('.', ',');
const plus90 = t => { const [h, m] = t.split(':').map(Number), x = (h * 60 + m + 90) % 1440; return pad(x / 60 | 0) + ':' + pad(x % 60); };
const day = d => new Date(d + 'T12:00');
const dfmt = d => day(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.slice(0, 4) != new Date().getFullYear() && { year: 'numeric' }) });
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); };

const I = {
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M5 5h14v10H9l-4 4z"/></svg>',
  pen: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  grip: '<svg viewBox="0 0 24 24"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg>',
};

const BASE = ['Arms', 'Chest', 'Back', 'Biceps', 'Triceps', 'Shoulders', 'Abs', 'Core'];
const MUS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'glutes', 'quads', 'hamstrings', 'calves', 'adductors'];
const LEG = ['glutes', 'quads', 'hamstrings', 'calves', 'adductors'], ARM = ['biceps', 'triceps', 'forearms'];
const TAGM = { 'Full Body': MUS, Upper: ['chest', 'back', 'shoulders', ...ARM], Legs: LEG, Arms: ARM, Chest: ['chest'], Back: ['back'], Biceps: ['biceps'], Triceps: ['triceps'], Shoulders: ['shoulders'], Abs: ['abs'], Core: ['abs'] };
const ACC = ['#d4ff3a', '#ff7a1a', '#4da3ff', '#ff4d6d', '#f2f2f2'];

/* ---------- storage ---------- */
// shortcut: whole DB in one localStorage key (5 MB cap, roughly 10+ years of logs); move to IndexedDB if an export nears 4 MB.
const blank = () => ({ version: 1, exercises: [], templates: [], sessions: [], trash: [], bw: [], settings: { url: '', accent: ACC[0] }, queue: [] });
let DB = blank();
try { DB = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch { }
let saveT;
const persist = () => { clearTimeout(saveT); try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch { toast('Storage full. Export a backup.'); } };
const save = () => { clearTimeout(saveT); saveT = setTimeout(persist, 250); };
addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', () => document.hidden && persist());

const exById = id => DB.exercises.find(e => e.id === id);
const sesKey = s => s.date + (s.start || '');
const sortSes = () => DB.sessions.sort((a, b) => sesKey(a).localeCompare(sesKey(b)));
function setBw(date, kg) {
  DB.bw = DB.bw.filter(b => b.date !== date).concat({ date, kg }).sort((a, b) => a.date.localeCompare(b.date));
}
// Most recent logged entry of an exercise at or before session c (excluding c itself).
function latest(exId, c) {
  for (let i = DB.sessions.length - 1; i >= 0; i--) {
    const s = DB.sessions[i];
    if (s === c || sesKey(s) > sesKey(c)) continue;
    const e = s.exercises.find(e => e.exId === exId);
    if (e) return { e, s };
  }
}
function entry(exId, c) {
  const l = latest(exId, c), s0 = { w: 0, r: 0, note: '', warm: false };
  return l ? { exId, note: l.e.note || '', bench: l.e.bench || '', sets: l.e.sets.map(s => ({ ...s })) }
    : { exId, note: '', bench: '', sets: [{ ...s0 }, { ...s0 }] };
}
function best(exId, c) {
  let b = null;
  for (const s of DB.sessions) {
    if (s === c || sesKey(s) > sesKey(c)) continue;
    for (const e of s.exercises) if (e.exId === exId) for (const x of e.sets)
      if (!x.warm && x.r > 0 && (!b || x.w > b.w || (x.w === b.w && x.r > b.r))) b = { w: x.w, r: x.r };
  }
  return b;
}
const isPR = (x, b) => !!b && !x.warm && x.r > 0 && (x.w > b.w || (x.w === b.w && x.r > b.r));

// Imported files are untrusted: coerce shapes before they reach the UI.
function clean(s) {
  s.tags = Array.isArray(s.tags) ? s.tags.map(String) : [];
  s.exercises = (Array.isArray(s.exercises) ? s.exercises : []).filter(e => e && e.exId);
  for (const e of s.exercises) e.sets = (Array.isArray(e.sets) ? e.sets : []).map(x => ({ w: num(x.w), r: Math.round(num(x.r)), note: String(x.note || ''), warm: !!x.warm }));
  s.date = /^\d{4}-\d\d-\d\d$/.test(s.date) ? s.date : ymd();
  return s;
}
// One-time: turn Upper / Legs / Full Body into routines, filled from the latest session logged under that name.
function seedRoutines() {
  if (DB.settings.seeded) return;
  ['Upper', 'Legs', 'Full Body'].forEach((name, i) => {
    let t = DB.templates.find(x => x.name === name);
    if (!t) DB.templates.splice(i, 0, t = { id: uid('t'), name, exIds: [] });
    const p = DB.sessions.findLast(s => s.tags.includes(name) && s.exercises.length);
    if (p && !t.exIds.length) t.exIds = [...new Set(p.exercises.map(e => e.exId))];
  });
  if (DB.sessions.length) DB.settings.seeded = true;
}
function merge(d) {
  let n = 0;
  for (const k of ['exercises', 'templates', 'sessions']) {
    const have = new Set(DB[k].map(x => x.id));
    for (const x of d[k] || []) if (x && x.id && !have.has(x.id)) {
      if (k === 'sessions') { clean(x); n++; }
      if (k === 'exercises') x.muscles = (x.muscles || []).filter(m => MUS.includes(m));
      DB[k].push(x);
    }
  }
  for (const b of d.bw || []) setBw(b.date, num(b.kg));
  for (const s of d.sessions || []) if (s.bodyweight) setBw(s.date, num(s.bodyweight));
  sortSes(); seedRoutines(); persist();
  return n;
}

/* ---------- views ---------- */
let tab = 'home', cur = null, dirty = false, selM = null, metric = 'w';
const calM = new Date(); calM.setDate(1);
const title = s => s.tags.join(' · ') || 'Workout';
const head = (t, sub, plus = true) => `<header><div><p class="sub">${esc(sub)}</p><h1>${t}</h1></div>${plus ? `<button class="icon acc" data-a="new" aria-label="New session">${I.plus}</button>` : ''}</header>`;
const row = s => `<button class="ses" data-a="open" data-id="${s.id}"><span class="dt"><b>${day(s.date).getDate()}</b><small>${day(s.date).toLocaleDateString('en-GB', { month: 'short' })}</small></span><span class="mid"><b>${esc(title(s))}</b><small>${esc([s.location, s.with && 'with ' + s.with, s.exercises.length + ' exercises'].filter(Boolean).join(' · '))}</small></span>${I.chev}</button>`;
const EMPTY = '<p class="empty">No sessions yet. Tap + to log your first one.</p>';

function cal() {
  const y = calM.getFullYear(), m = calM.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(), today = ymd(), by = {}, ym = `${y}-${pad(m + 1)}`;
  const days = new Set(DB.sessions.filter(s => s.date.startsWith(ym)).map(s => s.date)).size;
  DB.sessions.forEach(s => by[s.date] = s);
  let c = '<i></i>'.repeat(first);
  for (let d = 1; d <= n; d++) {
    const k = `${y}-${pad(m + 1)}-${pad(d)}`, s = by[k], t = k === today ? ' today' : '';
    c += s ? `<button class="on${t}" data-a="open" data-id="${s.id}" aria-label="${d}, ${esc(title(s))}">${d}</button>` : `<i class="${t}">${d}</i>`;
  }
  return `<section class="card cal"><div class="calh"><div><b>${calM.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b><small>${days} gym ${days === 1 ? 'day' : 'days'}</small></div><div class="calb">${today.startsWith(ym) ? '' : '<button class="chip sm" data-a="calNav" data-d="0">This month</button>'}<button class="icon sm" data-a="calNav" data-d="-1" aria-label="Previous month">${I.back}</button><button class="icon sm" data-a="calNav" data-d="1" aria-label="Next month">${I.chev}</button></div></div><div class="dow">${'MTWTFSS'.split('').map(d => `<i>${d}</i>`).join('')}</div><div class="days">${c}</div></section>`;
}
function home() {
  const bw = DB.bw.at(-1), mon = new Date(); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7);
  const wk = DB.sessions.filter(s => s.date >= ymd(mon)).length;
  return head('Gym', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) +
    `<section class="duo"><button class="card stat" data-a="bw"><small>Body weight</small><b>${bw ? fmt(bw.kg) : '–'}<i>kg</i></b><small>${bw ? dfmt(bw.date) : 'Tap to set'}</small></button>
    <div class="card stat"><small>This week</small><b>${wk}<i>${wk === 1 ? 'session' : 'sessions'}</i></b><small>${DB.sessions.length} in total</small></div></section>` +
    cal() + '<h2>Recent</h2>' + (DB.sessions.slice(-4).reverse().map(row).join('') || EMPTY);
}
function log() {
  let out = head('Log', DB.sessions.length + ' sessions'), last = '';
  for (let i = DB.sessions.length - 1; i >= 0; i--) {
    const s = DB.sessions[i], k = s.date.slice(0, 7);
    if (k !== last) { out += `<h2>${day(s.date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>`; last = k; }
    out += row(s);
  }
  return out + (DB.sessions.length ? '' : EMPTY);
}

/* progress */
function body() {
  const has = new Set(DB.exercises.flatMap(x => x.muscles));
  return '<svg class="body" viewBox="0 0 1448 1448" role="group" aria-label="Muscle map, front and back">' +
    BODY.map(([m, d]) => `<path ${m === 'n' ? 'class="n"' : `class="m${has.has(m) ? ' has' : ''}${selM === m ? ' on' : ''}" data-a="mus" data-m="${m}"`} d="${d}"/>`).join('') + '</svg>';
}
function series(id) {
  const pts = []; let anyW = false;
  for (const s of DB.sessions) {
    const sets = s.exercises.filter(e => e.exId === id).flatMap(e => e.sets).filter(x => !x.warm && (x.r > 0 || x.w > 0));
    if (!sets.length) continue;
    anyW = anyW || sets.some(x => x.w > 0); pts.push({ d: s.date, sets });
  }
  const f = !anyW ? x => x.r : metric === 'w' ? x => x.w : x => x.w * (1 + x.r / 30); // Epley estimate
  return { unit: anyW ? 'kg' : 'reps', pts: pts.map(p => ({ d: p.d, y: Math.max(...p.sets.map(f)) })) };
}
const charts = {};
function chart(id, pts, unit) {
  if (pts.length < 2) return `<p class="empty sm">${pts.length ? 'One session so far' : 'No data yet'}</p>`;
  const W = 320, H = 120, T = 10, B = 20, t = p => +day(p.d), x0 = t(pts[0]), x1 = t(pts.at(-1));
  let lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y)); if (hi === lo) { hi += 1; lo -= 1; }
  const xy = pts.map(p => [5 + (t(p) - x0) / (x1 - x0 || 1) * (W - 10), T + (hi - p.y) / (hi - lo) * (H - T - B)]);
  charts[id] = { pts, unit, xy };
  const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(''), e = xy.at(-1);
  return `<svg class="chart" data-c="${esc(id)}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Line chart, ${fmt(pts[0].y)} to ${fmt(pts.at(-1).y)} ${unit}">
    <line class="g" x1="0" x2="${W}" y1="${T}" y2="${T}"/><line class="g" x1="0" x2="${W}" y1="${H - B}" y2="${H - B}"/>
    <path class="area" d="${d}L${e[0]} ${H - B}L${xy[0][0]} ${H - B}Z"/><path class="ln" d="${d}" pathLength="1"/>
    <line class="cross" y1="${T}" y2="${H - B}"/><circle class="dot" cx="${e[0]}" cy="${e[1]}" r="4"/>
    <text class="ax" x="0" y="${T - 3}">${fmt(hi)} ${unit}</text><text class="ax" x="${W}" y="${H - B - 4}" text-anchor="end">${fmt(lo)} ${unit}</text>
    <text class="ax" x="0" y="${H - 5}">${dfmt(pts[0].d)}</text><text class="ax" x="${W}" y="${H - 5}" text-anchor="end">${dfmt(pts.at(-1).d)}</text></svg>`;
}
function pcard(id, name, pts, unit) {
  const a = pts[0], z = pts.at(-1), diff = z ? z.y - a.y : 0;
  const sum = pts.length > 1 ? `${diff >= 0 ? '+' : '−'}${fmt(Math.abs(diff))} ${unit} over ${pts.length} sessions` : '';
  return `<section class="card pc"><div class="pch"><div><b>${esc(name)}</b><small class="tip" data-d="${esc(sum)}">${esc(sum)}</small></div><div class="big">${z ? fmt(z.y) : '–'}<i>${unit}</i></div></div>${chart(id, pts, unit)}</section>`;
}
function progress() {
  let out = head('Progress', selM ? 'Tap the muscle again to clear' : 'Tap a muscle to see its exercises') + body() +
    `<div class="scroll">${MUS.map(m => `<button class="chip${selM === m ? ' on' : ''}" data-a="mus" data-m="${m}">${m}</button>`).join('')}</div>`;
  if (!selM) return out + pcard('bw', 'Body weight', DB.bw.map(b => ({ d: b.date, y: b.kg })), 'kg');
  out += `<div class="seg">${[['w', 'Top weight'], ['1rm', 'Est. 1RM']].map(([k, l]) => `<button class="${metric === k ? 'on' : ''}" data-a="metric" data-k="${k}">${l}</button>`).join('')}</div>`;
  const cards = DB.exercises.filter(x => x.muscles.includes(selM)).map(x => ({ x, s: series(x.id) })).filter(c => c.s.pts.length)
    .sort((a, b) => b.s.pts.length - a.s.pts.length).map(c => pcard(c.x.id, c.x.name, c.s.pts, c.s.unit)).join('');
  return out + (cards || `<p class="empty">No logged exercises for ${selM} yet.</p>`);
}
function scrub(e) {
  const c = e.target.closest?.('.chart'); if (!c) return;
  const o = charts[c.dataset.c], r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * 320;
  let i = 0; o.xy.forEach((p, k) => { if (Math.abs(p[0] - px) < Math.abs(o.xy[i][0] - px)) i = k; });
  const [x, y] = o.xy[i], dot = $('.dot', c), cr = $('.cross', c);
  dot.setAttribute('cx', x); dot.setAttribute('cy', y); cr.setAttribute('x1', x); cr.setAttribute('x2', x); cr.style.opacity = 1;
  $('.tip', c.closest('.card')).textContent = `${fmt(o.pts[i].y)} ${o.unit} · ${dfmt(o.pts[i].d)}`;
}
document.addEventListener('pointermove', scrub); document.addEventListener('pointerdown', scrub);

function settings() {
  const s = DB.settings;
  return head('Settings', 'Sync, look and data', false) + `<section class="card"><label>Google script URL<input class="nm" value="${esc(s.url)}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <p class="hint" id="sstat">${esc(syncStat())}</p>
    <div class="g2"><button class="add ghost" data-a="syncNow">Test and back up</button><button class="add ghost" data-a="restore">Restore from Drive</button></div></section>
    <h2>Accent</h2><section class="card"><div class="chips">${ACC.map(c => `<button class="sw${c === s.accent ? ' on' : ''}" style="--c:${c}" data-a="accent" data-c="${c}" aria-label="Accent colour ${c}"></button>`).join('')}</div></section>
    <h2>Data on this phone</h2><section class="card"><div class="g2"><label class="add ghost file">Import file<input type="file" accept=".json,application/json" hidden></label><button class="add ghost" data-a="export">Export file</button></div>
    <button class="add ghost" data-a="trash">Deleted sessions</button></section>`;
}
function bindSettings() {
  $('#view .nm').oninput = e => { DB.settings.url = e.target.value.trim(); save(); };
  $('#view [type=file]').onchange = async e => {
    try { const n = merge(JSON.parse(await e.target.files[0].text())); toast(`Imported ${n} new sessions`); tab = 'log'; render(); }
    catch { toast('That file could not be read'); }
  };
}
function render(still) {
  $('#view').classList.toggle('still', !!still); // skip the entrance animation for in-place updates
  $('#view').innerHTML = { home, log, progress, settings }[tab]();
  if (tab === 'settings') bindSettings();
  $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
}

/* ---------- session editor ---------- */
const WITH = /\s*,\s*/;
// Gyms / partners from past sessions, most used first; the chosen ones are marked.
function opts(f) {
  const n = {}, sel = f === 'with' ? cur.with.split(WITH) : [cur.location];
  DB.sessions.forEach(s => s !== cur && String(s[f] || '').split(f === 'with' ? WITH : /$^/).forEach(v => v && (n[v] = (n[v] || 0) + 1)));
  return Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 6).map(v => `<button class="opt${sel.includes(v) ? ' on' : ''}" data-a="quick" data-f="${f}" data-v="${esc(v)}"><b>${esc(v)}</b><small>${n[v]}×</small><span class="ck">${I.check}</span></button>`).join('');
}
const setOpts = f => { const o = $('#o-' + f); if (o) o.innerHTML = opts(f); };
const F = {
  when: () => `<div class="g3"><label>Date<input type="date" data-s="date" value="${cur.date}"></label><label>In<input type="time" data-s="start" value="${cur.start || ''}"></label><label>Out<input type="time" data-s="end" value="${cur.end || ''}"></label></div>`,
  where: () => `<label>Gym<input data-s="location" value="${esc(cur.location)}" placeholder="Type a gym" autocomplete="off"></label><div class="opts" id="o-location">${opts('location')}</div>`,
  who: () => `<label>With<input data-s="with" value="${esc(cur.with)}" placeholder="Names, separated by commas" autocomplete="off"></label><div class="opts" id="o-with">${opts('with')}</div>`,
  what: () => '<h3>Routines</h3><div class="chips" id="rts"></div><h3>Muscle groups</h3><div class="chips" id="tags"></div>',
};
// New sessions are created one question at a time; wiz is the current step, -1 means the full editor.
const STEPS = [['when', 'When are you training?'], ['where', 'Where are you training?'], ['who', 'Who are you training with?'], ['what', 'What are you hitting?']];
let wiz = -1;
function showEd() { const ed = $('#ed'); ed.hidden = false; ed.scrollTop = 0; requestAnimationFrame(() => ed.classList.add('show')); }
function renderWiz() {
  const [k, q] = STEPS[wiz];
  $('#ed').innerHTML = `<div class="edbar"><button class="txt" data-a="wizBack">${wiz ? 'Back' : 'Cancel'}</button><div class="dots">${STEPS.map((_, i) => `<i class="${i <= wiz ? 'on' : ''}"></i>`).join('')}</div><span></span></div>
    <div class="edbody wiz"><p class="sub">Step ${wiz + 1} of ${STEPS.length}</p><h1>${q}</h1>${F[k]()}<button class="add acc" data-a="wizNext">${wiz === STEPS.length - 1 ? 'Start logging' : 'Continue'}</button></div>`;
  renderTags(); $('#ed').scrollTop = 0;
}
function openSes(s) { cur = s; dirty = false; wiz = -1; renderEd(); showEd(); }
function renderEd() {
  const s = cur;
  $('#ed').innerHTML = `<div class="edbar"><button class="txt" data-a="delSes">Delete</button><b id="edt"></b><button class="txt acc" data-a="closeEd">Done</button></div><div class="edbody">
    <details class="card meta"><summary><span class="mid"><b id="ms1"></b><small id="ms2"></small></span><span class="chip sm">Edit</span></summary>${F.when()}<div style="height:14px"></div>${F.where()}${F.who()}${F.what()}</details>
    <div id="exs"></div><div id="load"></div>
    <button class="add" data-a="addEx">${I.plus}Add exercise</button>
    <h3>Extras</h3>
    <div class="g2"><label>Water<input data-s="water" value="${esc(s.water)}" placeholder="e.g. 2 l"></label><label>Body weight<input data-s="bodyweight" inputmode="decimal" value="${s.bodyweight ? fmt(s.bodyweight) : ''}" placeholder="kg"></label></div>
    <label style="margin-top:14px">Session notes<textarea data-s="note" rows="2">${esc(s.note)}</textarea></label></div>`;
  renderTags(); renderExs();
  dragInit($('#exs'), '.ex', o => { cur.exercises = o.map(i => cur.exercises[i]); touch(); renderExs(); });
}
// One-line summary of the session details shown above the exercises.
function metaSum() {
  const a = $('#ms1'); if (!a) return;
  a.textContent = [title(cur), cur.location].filter(Boolean).join(' · ');
  $('#ms2').textContent = [dfmt(cur.date), cur.start && cur.start + '–' + (cur.end || plus90(cur.start)), cur.with && 'with ' + cur.with].filter(Boolean).join(' · ');
  $('#edt').textContent = dfmt(cur.date);
}
const touch = () => { dirty = true; save(); };
const grow = t => { if (!CSS.supports('field-sizing', 'content')) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; } };
function renderTags() {
  const on = t => cur.tags.includes(t) ? ' on' : '', r = $('#rts');
  if (r) {
    r.innerHTML = DB.templates.map(t => `<button class="chip${on(t.name)}" data-a="tag" data-t="${esc(t.name)}">${esc(t.name)}</button>`).join('') +
      (cur.with ? `<button class="chip${cur.follow ? ' on' : ''}" data-a="follow">Following ${esc(cur.with)}'s schedule</button>` : '') +
      '<button class="chip ghost" data-a="newTpl">+ New</button>' + (DB.templates.length ? '<button class="chip ghost" data-a="tpls">Edit</button>' : '');
    $('#tags').innerHTML = BASE.map(t => `<button class="chip${on(t)}" data-a="tag" data-t="${t}">${t}</button>`).join('');
  }
  renderLoad(); metaSum();
}
function renderLoad() {
  const box = $('#load'), base = cur.tags.filter(t => BASE.includes(t)); let h = '';
  if (!box) return;
  if (!cur.exercises.length && base.length) {
    const p = DB.sessions.findLast(s => s !== cur && s.exercises.length && base.every(t => s.tags.includes(t)));
    if (p) h = `<button class="add ghost" data-a="loadLast" data-id="${p.id}">Load last ${esc(base.join(' + '))} · ${dfmt(p.date)} · ${p.exercises.length} exercises</button>`;
  }
  box.innerHTML = h;
}
function renderExs() {
  const box = $('#exs'); if (!box) return; // not on screen during the step-by-step flow
  box.innerHTML = cur.exercises.map((e, i) => {
    const x = exById(e.exId) || { name: 'Unknown exercise' }, l = latest(e.exId, cur), b = best(e.exId, cur); let n = 0;
    return `<article class="ex" data-i="${i}"><div class="exh"><span class="grip" data-grip aria-label="Drag to reorder">${I.grip}</span><div class="exn"><b>${esc(x.name)}</b><small>${l ? 'Last done ' + dfmt(l.s.date) : 'First time'}</small></div><button class="icon sm" data-a="rmEx" aria-label="Remove exercise">${I.x}</button></div>` +
      e.sets.map((s, j) => `<div class="set${isPR(s, b) ? ' pr' : ''}" data-si="${j}"><div class="sl"><button class="sn${s.warm ? ' w' : ''}" data-a="warm" aria-label="Toggle warm-up set">${s.warm ? 'W' : ++n}</button><input data-f="w" inputmode="decimal" value="${s.w ? fmt(s.w) : ''}" placeholder="0" aria-label="Weight"><i>${x.bw ? '+kg' : 'kg'}</i><em>×</em><input data-f="r" inputmode="numeric" value="${s.r || ''}" placeholder="0" aria-label="Reps"><span class="prb">PR</span><span class="sp"></span><button class="mini" data-a="setNote" aria-label="Set note">${I.note}</button><button class="mini" data-a="rmSet" aria-label="Remove set">${I.minus}</button></div>${s.note ? `<input class="snote" data-f="note" value="${esc(s.note)}" placeholder="Set note">` : ''}</div>`).join('') +
      `<div class="exf"><button class="chip sm ghost" data-a="addSet">+ Set</button><label class="bench">Setting<input data-e="bench" value="${esc(e.bench)}" placeholder="–"></label></div><textarea data-e="note" rows="1" placeholder="Exercise notes">${esc(e.note)}</textarea></article>`;
  }).join('');
  $$('#ed textarea').forEach(grow);
  renderLoad();
}
$('#ed').addEventListener('input', e => {
  const t = e.target, d = t.dataset, ex = t.closest('.ex');
  if (t.tagName === 'TEXTAREA') grow(t);
  if (d.s) {
    cur[d.s] = d.s === 'bodyweight' ? (num(t.value) || null) : t.value;
    if (d.s === 'with' || d.s === 'location') setOpts(d.s);
    if (d.s === 'with') renderTags(); else metaSum();
  } else if (d.e) cur.exercises[+ex.dataset.i][d.e] = t.value;
  else if (d.f) {
    const st = t.closest('.set'), x = cur.exercises[+ex.dataset.i], set = x.sets[+st.dataset.si];
    set[d.f] = d.f === 'note' ? t.value : d.f === 'r' ? Math.round(num(t.value)) : num(t.value);
    if (d.f !== 'note') st.classList.toggle('pr', isPR(set, best(x.exId, cur)));
  }
  touch();
});
function closeEd() {
  const s = cur, ed = $('#ed');
  if (!s.exercises.length && !s.tags.length && !s.note) DB.sessions = DB.sessions.filter(x => x !== s); // untouched session: discard
  else if (s.bodyweight && DB.sessions.includes(s)) setBw(s.date, s.bodyweight);
  if (dirty && s.app) enqueue(s.id);
  cur = null; sortSes(); persist();
  ed.classList.remove('show'); setTimeout(() => { if (!cur) ed.hidden = true; }, 450);
  render(); flush();
}

// Reorder by dragging the grip: the item jumps into place as the finger crosses a neighbour's midpoint.
// shortcut: no auto-scroll while dragging, add it if lists get longer than a screen often.
function dragInit(list, sel, done) {
  list.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-grip]'); if (!g) return;
    const it = g.closest(sel); e.preventDefault(); g.setPointerCapture(e.pointerId); it.classList.add('drag');
    const mv = ev => {
      for (const s of $$(sel, list)) {
        if (s === it) continue;
        const r = s.getBoundingClientRect(), mid = r.top + r.height / 2, after = s.compareDocumentPosition(it) & 4;
        if (after && ev.clientY < mid) { list.insertBefore(it, s); break; }
        if (!after && ev.clientY > mid) list.insertBefore(it, s.nextSibling);
      }
    };
    const up = () => { g.removeEventListener('pointermove', mv); it.classList.remove('drag'); done($$(sel, list).map(x => +x.dataset.i)); };
    g.addEventListener('pointermove', mv);
    g.addEventListener('pointerup', up, { once: true }); g.addEventListener('pointercancel', up, { once: true });
  });
}

/* ---------- sheets ---------- */
function sheet(html, cls = '') {
  const w = document.createElement('div'); w.className = 'sheet ' + cls;
  w.innerHTML = `<div class="bd" data-a="closeSheet"></div><div class="panel">${html}</div>`;
  document.body.append(w); requestAnimationFrame(() => w.classList.add('show'));
  return w;
}
function closeSheet(w) { w.classList.remove('show'); setTimeout(() => w.remove(), 400); w.onclose?.(); }
function refresh() { $$('.sheet').forEach(s => s.redraw?.()); if (cur) { renderTags(); renderExs(); } else render(); }

function ask(msg, ok = 'OK', danger) {
  return new Promise(res => {
    const w = document.createElement('div'); w.className = 'dlg';
    w.innerHTML = `<div class="bd"></div><div class="box" role="alertdialog"><p>${esc(msg)}</p><div class="g2"><button class="add ghost" data-v="">Cancel</button><button class="add ${danger ? 'danger' : 'acc'}" data-v="1">${esc(ok)}</button></div></div>`;
    document.body.append(w); requestAnimationFrame(() => w.classList.add('show'));
    w.onclick = e => {
      const b = e.target.closest('[data-v]'); if (!b && !e.target.classList.contains('bd')) return;
      w.classList.remove('show'); setTimeout(() => w.remove(), 300); res(!!b?.dataset.v);
    };
  });
}
function trashCur() {
  DB.sessions = DB.sessions.filter(x => x !== cur);
  if (cur.exercises.length || cur.tags.length || cur.note) { cur.deletedAt = Date.now(); DB.trash.push(cur); }
  dirty = true; closeEd(); // closeEd queues the calendar event removal
}
let pickCb;
function picker(cb, has) {
  pickCb = cb;
  const w = sheet('<input class="search" placeholder="Search or create an exercise" autocomplete="off"><div class="plist"></div>', 'tall');
  const inp = $('input', w), want = new Set((cur?.tags || []).flatMap(t => TAGM[t] || [])), used = {};
  DB.sessions.forEach(s => s.exercises.forEach(e => used[e.exId] = s.date));
  const hit = x => x.muscles.some(m => want.has(m));
  (w.redraw = () => {
    const raw = inp.value.trim(), q = raw.toLowerCase();
    const list = DB.exercises.filter(x => !has.includes(x.id) && x.name.toLowerCase().includes(q))
      .sort((a, b) => (hit(b) - hit(a)) || (used[b.id] || '').localeCompare(used[a.id] || ''));
    $('.plist', w).innerHTML = (q && !DB.exercises.some(x => x.name.toLowerCase() === q) ? `<button class="prow new" data-a="create" data-n="${esc(raw)}">${I.plus}<b>Create “${esc(raw)}”</b></button>` : '') +
      list.map(x => `<div class="prow"><button data-a="pick" data-id="${x.id}"><span><b>${esc(x.name)}</b><small>${x.muscles.join(', ') || 'no muscles set'}</small></span></button><button class="icon sm" data-a="editEx" data-id="${x.id}" aria-label="Edit exercise">${I.pen}</button></div>`).join('');
  })();
  inp.oninput = w.redraw; inp.focus();
}
function exSheet(x) {
  const w = sheet(`<h3>Exercise</h3><label>Name<input class="nm" value="${esc(x.name)}"></label><p class="hint" style="margin-top:16px">Muscles it trains</p>
    <div class="chips">${MUS.map(m => `<button class="chip${x.muscles.includes(m) ? ' on' : ''}" data-a="exMus" data-m="${m}" style="text-transform:capitalize">${m}</button>`).join('')}</div>
    <p class="hint" style="margin-top:16px">For dips, pull-ups and similar: log only the added weight.</p>
    <div class="chips"><button class="chip${x.bw ? ' on' : ''}" data-a="exBw">Body-weight exercise</button></div><button class="add acc" data-a="closeSheet">Done</button>`);
  w.x = x; $('.nm', w).oninput = e => { x.name = e.target.value.trim() || x.name; save(); };
  w.onclose = refresh;
}
function tplSheet(t, isNew) {
  const old = t.name;
  const w = sheet(`<h3>${isNew ? 'New routine' : 'Edit routine'}</h3><label>Name<input class="nm" value="${esc(t.name)}" placeholder="e.g. Upper 2"></label>
    <p class="hint">These are the default exercises. A new session always starts from this list with your latest weights and notes. Removing one during a session does not change the list.</p>
    <div class="tlist"></div><button class="add ghost" data-a="tplAdd">+ Add exercise</button>
    <div class="g2"><button class="add danger" data-a="tplDel">Delete routine</button><button class="add acc" data-a="closeSheet">Done</button></div>`, 'tall');
  w.t = t;
  (w.redraw = () => $('.tlist', w).innerHTML = t.exIds.map((id, i) => `<div class="trow" data-i="${i}"><span class="grip" data-grip>${I.grip}</span><b>${esc(exById(id)?.name || 'Unknown')}</b><button class="icon sm" data-a="tplRm" aria-label="Remove">${I.x}</button></div>`).join(''))();
  dragInit($('.tlist', w), '.trow', o => { t.exIds = o.map(i => t.exIds[i]); save(); w.redraw(); });
  $('.nm', w).oninput = e => t.name = e.target.value;
  w.onclose = () => {
    t.name = t.name.trim();
    const clash = BASE.includes(t.name) || DB.templates.some(x => x !== t && x.name === t.name);
    if (clash) toast('That name is already used');
    if (w.gone || ((!t.name || clash) && isNew)) DB.templates = DB.templates.filter(x => x !== t);
    else if (!t.name || clash) t.name = old;
    else {
      if (old && old !== t.name) DB.sessions.forEach(s => s.tags = s.tags.map(x => x === old ? t.name : x));
      if (isNew && cur && !cur.tags.includes(t.name)) { cur.tags.push(t.name); dirty = true; }
    }
    save(); if (cur) renderTags();
  };
}

/* ---------- Google script sync: calendar event per session + Drive backup ---------- */
function eventOf(s) {
  const [y, m, d] = s.date.split('-').map(Number), st = s.start || '18:00', en = s.end || plus90(st);
  const [h, mi] = st.split(':').map(Number), [eh, em] = en.split(':').map(Number);
  const a = new Date(y, m - 1, d, h, mi), dur = ((eh * 60 + em) - (h * 60 + mi) + 1440) % 1440 || 90;
  const lines = [s.with && 'With ' + s.with + (s.follow ? ' (their schedule)' : ''),
  ...s.exercises.map(e => (exById(e.exId)?.name || '?') + ': ' + e.sets.map(x => (x.warm ? 'W ' : '') + fmt(x.w) + '×' + x.r).join(', ')),
  s.water && 'Water: ' + s.water, s.note];
  return { op: 'upsert', id: s.id, title: 'Gym' + (s.tags.length ? ' · ' + s.tags.join(' + ') : ''), start: a.toISOString(), end: new Date(+a + dur * 6e4).toISOString(), location: s.location || '', description: lines.filter(Boolean).join('\n') };
}
let flushing = false; const again = new Set();
function enqueue(id) { if (!DB.settings.url) return; DB.queue = DB.queue.filter(x => x !== id).concat(id); if (flushing) again.add(id); }
async function post(body) {
  // text/plain keeps this a "simple" request, which Apps Script web apps need (no CORS preflight).
  const r = await fetch(DB.settings.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'Script error');
  return j;
}
async function flush(force) {
  if (!DB.settings.url || flushing || (!force && !DB.queue.length)) return;
  flushing = true; again.clear();
  const ids = [...DB.queue], { settings, queue, ...backup } = DB;
  const ops = ids.map(id => { const s = DB.sessions.find(x => x.id === id); return s ? eventOf(s) : { op: 'delete', id }; });
  try {
    await post({ ops, backup });
    DB.queue = DB.queue.filter(id => !ids.includes(id) || again.has(id));
    DB.settings.lastSync = Date.now(); DB.settings.err = '';
  } catch (e) { DB.settings.err = String(e.message || e); if (force) throw e; }
  finally { flushing = false; persist(); }
}
addEventListener('online', () => flush());
const syncStat = () => {
  const s = DB.settings;
  return !s.url ? 'Not connected. Calendar events and Drive backups are off.'
    : (s.lastSync ? 'Last synced ' + new Date(s.lastSync).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Not synced yet') +
    (DB.queue.length ? ` · ${DB.queue.length} waiting` : '') + (s.err ? ` · last error: ${s.err}` : '');
};

/* ---------- actions ---------- */
const exI = t => +t.closest('.ex').dataset.i;
const A = {
  tab(t) { tab = t.dataset.tab; render(); scrollTo(0, 0); },
  new() {
    const s = { id: uid('s'), app: true, date: ymd(), start: hm(), end: '', location: DB.sessions.at(-1)?.location || '', with: '', follow: false, tags: [], note: '', water: '', bodyweight: null, exercises: [] };
    DB.sessions.push(s); cur = s; dirty = true; wiz = 0; renderWiz(); showEd();
  },
  wizNext() { if (++wiz < STEPS.length) return renderWiz(); wiz = -1; renderEd(); $('#ed').scrollTop = 0; },
  wizBack() {
    if (wiz > 0) { wiz--; return renderWiz(); }
    cur.exercises = []; cur.tags = []; cur.note = ''; dirty = false; closeEd(); // cancel: nothing is kept or synced
  },
  open(t) { openSes(DB.sessions.find(s => s.id === t.dataset.id)); },
  closeEd, closeSheet(t) { closeSheet(t.closest('.sheet')); },
  async delSes() { if (await ask('Delete this session? You can restore it from Settings for 30 days.', 'Delete', true)) trashCur(); },
  trash() {
    purge();
    const w = sheet('<h3>Deleted sessions</h3><p class="hint">Kept for 30 days after deletion, then removed for good.</p><div class="tl"></div><button class="add acc" data-a="closeSheet">Done</button>');
    (w.redraw = () => $('.tl', w).innerHTML = [...DB.trash].reverse().map(s => `<div class="ses"><span class="dt"><b>${day(s.date).getDate()}</b><small>${day(s.date).toLocaleDateString('en-GB', { month: 'short' })}</small></span><span class="mid"><b>${esc(title(s))}</b><small>${s.exercises.length} exercises · ${Math.max(1, Math.ceil(30 - (Date.now() - s.deletedAt) / 864e5))} days left</small></span><button class="chip sm" data-a="untrash" data-id="${s.id}">Restore</button></div>`).join('') || '<p class="empty">Nothing deleted in the last 30 days.</p>')();
  },
  untrash(t) {
    const s = DB.trash.find(x => x.id === t.dataset.id); if (!s) return;
    DB.trash = DB.trash.filter(x => x !== s); delete s.deletedAt;
    DB.sessions.push(s); sortSes(); if (s.app) enqueue(s.id); // puts the calendar event back
    persist(); flush(); t.closest('.sheet').redraw(); render(); toast('Session restored');
  },
  calNav(t) { const d = +t.dataset.d, n = new Date(); if (d) calM.setMonth(calM.getMonth() + d); else calM.setFullYear(n.getFullYear(), n.getMonth(), 1); $('.cal').outerHTML = cal(); },
  quick(t) {
    const f = t.dataset.f, v = t.dataset.v, inp = $(`#ed [data-s="${f}"]`);
    if (f === 'with') { const l = cur.with.split(WITH).filter(Boolean); cur.with = (l.includes(v) ? l.filter(x => x !== v) : [...l, v]).join(', '); }
    else cur[f] = cur[f] === v ? '' : v;
    if (inp) inp.value = cur[f];
    touch(); setOpts(f); renderTags();
  },
  tag(t) {
    const n = t.dataset.t, on = !cur.tags.includes(n), tp = DB.templates.find(x => x.name === n);
    cur.tags = on ? [...cur.tags, n] : cur.tags.filter(x => x !== n);
    if (on && tp) for (const id of tp.exIds) if (exById(id) && !cur.exercises.some(e => e.exId === id)) cur.exercises.push(entry(id, cur));
    touch(); renderTags(); renderExs();
  },
  follow() { cur.follow = !cur.follow; touch(); renderTags(); },
  loadLast(t) { const seen = new Set(); cur.exercises = DB.sessions.find(s => s.id === t.dataset.id).exercises.filter(e => !seen.has(e.exId) && seen.add(e.exId)).map(e => entry(e.exId, cur)); touch(); renderExs(); },
  addEx() { picker(id => { cur.exercises.push(entry(id, cur)); touch(); renderExs(); }, cur.exercises.map(e => e.exId)); },
  async rmEx(t) { const i = exI(t); if (!await ask(`Remove ${exById(cur.exercises[i].exId)?.name || 'this exercise'} from this session?`, 'Remove', true)) return; cur.exercises.splice(i, 1); touch(); renderExs(); },
  addSet(t) { const s = cur.exercises[exI(t)].sets; s.push({ ...(s.at(-1) || { w: 0, r: 0 }), note: '', warm: false }); touch(); renderExs(); },
  rmSet(t) { cur.exercises[exI(t)].sets.splice(+t.closest('.set').dataset.si, 1); touch(); renderExs(); },
  warm(t) { const s = cur.exercises[exI(t)].sets[+t.closest('.set').dataset.si]; s.warm = !s.warm; touch(); renderExs(); },
  setNote(t) { const st = t.closest('.set'); if (!$('.snote', st)) st.insertAdjacentHTML('beforeend', '<input class="snote" data-f="note" placeholder="Set note">'); $('.snote', st).focus(); },
  pick(t) { closeSheet(t.closest('.sheet')); pickCb(t.dataset.id); },
  create(t) { const x = { id: uid('ex'), name: t.dataset.n, muscles: [], bw: false }; DB.exercises.push(x); closeSheet(t.closest('.sheet')); pickCb(x.id); exSheet(x); },
  editEx(t) { exSheet(exById(t.dataset.id)); },
  exMus(t) { const x = t.closest('.sheet').x, m = t.dataset.m; x.muscles = x.muscles.includes(m) ? x.muscles.filter(k => k !== m) : [...x.muscles, m]; t.classList.toggle('on'); save(); },
  exBw(t) { const x = t.closest('.sheet').x; x.bw = !x.bw; t.classList.toggle('on'); save(); },
  newTpl() { const t = { id: uid('t'), name: '', exIds: cur.exercises.map(e => e.exId) }; DB.templates.push(t); tplSheet(t, true); },
  tpls() {
    if (DB.templates.length === 1) return tplSheet(DB.templates[0]);
    sheet('<h3>Routines</h3>' + DB.templates.map(t => `<button class="ses" data-a="tplOpen" data-id="${t.id}"><span class="mid"><b>${esc(t.name)}</b><small>${t.exIds.length} exercises</small></span>${I.chev}</button>`).join(''));
  },
  tplOpen(t) { closeSheet(t.closest('.sheet')); tplSheet(DB.templates.find(x => x.id === t.dataset.id)); },
  tplAdd(t) { const w = t.closest('.sheet'); picker(id => { w.t.exIds.push(id); save(); w.redraw(); }, w.t.exIds); },
  tplRm(t) { const w = t.closest('.sheet'); w.t.exIds.splice(+t.closest('.trow').dataset.i, 1); save(); w.redraw(); },
  async tplDel(t) { const w = t.closest('.sheet'); if (!await ask('Delete this routine? Logged sessions keep their data.', 'Delete', true)) return; w.gone = true; closeSheet(w); },
  mus(t) { selM = selM === t.dataset.m ? null : t.dataset.m; render(true); },
  metric(t) { metric = t.dataset.k; render(true); },
  bw() {
    const w = sheet(`<h3>Body weight</h3><label>Today, in kg<input class="nm" inputmode="decimal" value="${DB.bw.at(-1) ? fmt(DB.bw.at(-1).kg) : ''}"></label><button class="add acc" data-a="bwSave">Save</button>`);
    $('.nm', w).focus();
  },
  bwSave(t) { const w = t.closest('.sheet'), kg = num($('.nm', w).value); if (kg > 0) { setBw(ymd(), kg); persist(); } closeSheet(w); render(); },
  accent(t) { DB.settings.accent = t.dataset.c; save(); applyAccent(); $$('.sw').forEach(b => b.classList.toggle('on', b === t)); },
  async syncNow() {
    if (!DB.settings.url) return toast('Paste the script URL first');
    try { await flush(true); toast('Synced and backed up'); } catch (e) { toast('Failed: ' + e.message); }
    const st = $('#sstat'); if (st) st.textContent = syncStat();
  },
  async restore() {
    if (!DB.settings.url) return toast('Paste the script URL first');
    if (!await ask('Replace everything on this phone with the Drive backup?', 'Replace', true)) return;
    try {
      const j = await post({ action: 'restore' }); if (!j.backup) throw new Error('No backup found');
      DB = { ...blank(), ...j.backup, settings: DB.settings, queue: [] }; DB.sessions.forEach(clean); sortSes(); persist(); render(); toast('Restored');
    } catch (e) { toast('Failed: ' + e.message); }
  },
  async export() {
    const { settings, queue, ...data } = DB, f = new File([JSON.stringify(data)], `gym-backup-${ymd()}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }
  },
};
document.addEventListener('click', e => { const t = e.target.closest?.('[data-a]'); if (t) A[t.dataset.a]?.(t, e); });

/* ---------- boot ---------- */
document.addEventListener('gesturestart', e => e.preventDefault());
const applyAccent = () => document.documentElement.style.setProperty('--acc', ACC.includes(DB.settings.accent) ? DB.settings.accent : ACC[0]);
const purge = () => { DB.trash = DB.trash.filter(s => Date.now() - s.deletedAt < 30 * 864e5); };
applyAccent(); DB.sessions.forEach(clean); purge(); sortSes(); seedRoutines(); render(); flush();
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker; let had = !!sw.controller, upT;
  sw.register('sw.js').catch(() => { });
  // A newer version arrived in the background: reload, unless a session or sheet is open (then it applies on the next open).
  const fresh = () => { clearTimeout(upT); upT = setTimeout(() => { if (!cur && !$('.sheet')) { persist(); location.reload(); } }, 1500); };
  sw.addEventListener('message', e => e.data === 'updated' && fresh());
  sw.addEventListener('controllerchange', () => { if (had) fresh(); had = true; });
}
