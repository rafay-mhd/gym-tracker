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
  target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 19V5M4 19h16M8 15l4-5 3 3 5-7"/></svg>',
  dumb: '<svg viewBox="0 0 24 24"><path d="M3 9v6M7 6v12M17 6v12M21 9v6M7 12h10"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2"/></svg>',
  sync: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 0 1-14 5M4 12a8 8 0 0 1 14-5M18 3v4h-4M6 21v-4h4"/></svg>',
  half: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4v16"/></svg>',
  db: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/></svg>',
  info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M5 5h14v10H9l-4 4z"/></svg>',
  pen: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  grip: '<svg viewBox="0 0 24 24"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg>',
};

const WITH = /\s*,\s*/;
const VERSION = '2026.12.14-1'; // shown in Settings > About; bump with each release
const KG_LB = 2.20462; // the log is always stored in kg; lb is display and entry only
const U = () => DB.settings.unit === 'lb' ? 'lb' : 'kg';
const toU = kg => U() === 'lb' ? kg * KG_LB : kg, fromU = v => U() === 'lb' ? v / KG_LB : v, fw = kg => fmt(toU(kg));
// Starting muscle groups; the owner edits them in the session editor. Combined ones (Upper, Legs) are routines.
const GRP0 = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Abs', 'Glutes', 'Quads', 'Hamstrings', 'Calves'];
const MUS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'glutes', 'quads', 'hamstrings', 'calves', 'adductors'];
const LEG = ['glutes', 'quads', 'hamstrings', 'calves', 'adductors'], ARM = ['biceps', 'triceps', 'forearms'];
const TAGM = { 'Full Body': MUS, Upper: ['chest', 'back', 'shoulders', ...ARM], Legs: LEG, Arms: ARM, Chest: ['chest'], Back: ['back'], Biceps: ['biceps'], Triceps: ['triceps'], Shoulders: ['shoulders'], Abs: ['abs'], Core: ['abs'] };
const ACC = ['#d4ff3a', '#ff7a1a', '#4da3ff', '#ff4d6d', '#f2f2f2'];

/* ---------- storage ---------- */
// shortcut: whole DB in one localStorage key (5 MB cap, roughly 10+ years of logs); move to IndexedDB if an export nears 4 MB.
const blank = () => ({ version: 1, exercises: [], templates: [], groups: [], sessions: [], trash: [], requests: [], bw: [], settings: { url: '', accent: ACC[0] }, queue: [] });
const arr = v => Array.isArray(v) ? v : [], txt = v => v == null ? '' : String(v);
// Stored data is read here and checked item by item by fill() at boot.
// Data that cannot be read is set aside under another key, so the next save does not wipe it.
let DB = blank(), RAW = {};
{ const raw = localStorage.getItem(KEY); try { RAW = JSON.parse(raw) || {}; } catch { try { localStorage.setItem(KEY + '.bad', raw); } catch { } } }
if (RAW.settings && typeof RAW.settings === 'object' && !Array.isArray(RAW.settings)) Object.assign(DB.settings, RAW.settings);
DB.settings.url = txt(DB.settings.url); DB.queue = arr(RAW.queue).map(String);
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
      if (!x.warm && x.r > 0 && (!b || beats(x, b))) b = { w: x.w, r: x.r };
  }
  return b;
}
// .005 kg of tolerance: a weight typed in lb does not convert back to exactly the stored kg.
const beats = (x, b) => x.w > b.w + .005 || (x.w > b.w - .005 && x.r > b.r);
const isPR = (x, b) => DB.settings.pr !== false && !!b && !x.warm && x.r > 0 && beats(x, b);

const GYM = { 'FitX Perlach': 'FitX Neuperlach', Putzbrunn: 'FitX Neuperlach' }; // same gym under three names
const DATE = /^\d{4}-\d\d-\d\d$/, TIME = /^\d\d:\d\d$/;
// Stored, imported and restored sessions are untrusted: coerce every field before it reaches the UI.
function clean(s) {
  s.tags = arr(s.tags).map(String);
  s.exercises = arr(s.exercises).filter(e => e && e.exId != null);
  for (const e of s.exercises) {
    e.exId = String(e.exId); e.note = txt(e.note); e.bench = txt(e.bench);
    e.sets = arr(e.sets).filter(Boolean).map(x => ({ w: num(x.w), r: Math.round(num(x.r)), note: txt(x.note), warm: !!x.warm }));
  }
  s.date = DATE.test(s.date) ? s.date : ymd();
  for (const k of ['start', 'end']) s[k] = TIME.test(s[k]) ? s[k] : '';
  for (const k of ['location', 'with', 'note', 'water']) s[k] = txt(s[k]);
  s.location = GYM[s.location] || s.location;
  s.bodyweight = num(s.bodyweight) || null;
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
// Everything that enters the app passes through here: stored data at start, an imported file, a Drive restore.
// Items are added by id; anything malformed is skipped or coerced, so a bad file cannot break a screen.
// Returns the sessions it added.
function fill(d) {
  d = d && typeof d === 'object' ? d : {};
  const add = [];
  for (const k of ['exercises', 'templates', 'groups', 'sessions', 'trash', 'requests']) {
    const ses = k === 'sessions' || k === 'trash', have = new Set((ses ? [...DB.sessions, ...DB.trash] : DB[k]).map(x => x.id));
    for (const x of arr(d[k])) {
      if (!x || typeof x !== 'object' || x.id == null || have.has(x.id = String(x.id))) continue;
      have.add(x.id);
      if (k === 'exercises') { x.name = txt(x.name).trim() || 'Unnamed'; x.muscles = arr(x.muscles).filter(m => MUS.includes(m)); }
      if (k === 'templates') {
        x.name = txt(x.name).trim(); x.exIds = arr(x.exIds).map(String);
        const t = DB.templates.find(t => t.name === x.name); // the same routine under another id, e.g. a default made on a fresh install
        if (t && !t.exIds.length) t.exIds = x.exIds;
        if (t || !x.name) continue;
      }
      if (k === 'groups') {
        x.name = txt(x.name).trim(); x.muscles = arr(x.muscles).filter(m => MUS.includes(m));
        if (!x.name || DB.groups.some(g => g.name.toLowerCase() === x.name.toLowerCase())) continue;
      }
      if (ses) { clean(x); if (k === 'trash') x.deletedAt = +x.deletedAt || Date.now(); else add.push(x); }
      if (k === 'requests') { x.text = txt(x.text); x.at = +x.at || Date.now(); }
      DB[k].push(x);
    }
  }
  for (const b of arr(d.bw)) if (b && DATE.test(b.date) && num(b.kg) > 0) setBw(b.date, num(b.kg));
  sortSes();
  return add;
}
// One-time: the starting muscle groups. Later imports and restores bring the owner's own list.
function seedGroups() {
  if (DB.settings.grp) return;
  for (const n of GRP0) if (!DB.groups.some(g => g.name === n)) DB.groups.push({ id: uid('g'), name: n, muscles: [n.toLowerCase()] });
  DB.settings.grp = true;
}
const grp = n => DB.groups.find(g => g.name === n);
// Exercises from all routines that work a muscle group, in routine order.
const grpEx = g => [...new Set(DB.templates.flatMap(t => t.exIds))].filter(id => exById(id)?.muscles.some(m => g.muscles.includes(m)));
// The exercises a picked routine or muscle group brings into a session.
const tagEx = n => { const tp = DB.templates.find(x => x.name === n), g = grp(n); return tp ? tp.exIds : g ? grpEx(g) : []; };
function merge(d) {
  const add = fill(d);
  for (const s of add) if (s.bodyweight) setBw(s.date, s.bodyweight);
  seedRoutines(); seedGroups(); persist();
  return add.length;
}

/* ---------- views ---------- */
let tab = 'home', cur = null, dirty = false, selM = null, sp = '';
const calD = new Date(); let calV = ['w', 'm', 'y'].includes(DB.settings.calv) ? DB.settings.calv : 'm'; // calendar anchor day and view
const title = s => s.tags.join(' · ') || 'Workout';
const head = (t, sub, plus = true) => `<header><div>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}<h1>${t}</h1></div>${plus ? `<button class="icon acc" data-a="new" aria-label="New session">${I.plus}</button>` : ''}</header>`;
const row = s => `<button class="ses" data-a="open" data-id="${esc(s.id)}"><span class="dt"><b>${day(s.date).getDate()}</b><small>${day(s.date).toLocaleDateString('en-GB', { month: 'short' })}</small></span><span class="mid"><b>${esc(title(s))}</b><small>${esc([s.location, s.with && 'with ' + s.with, s.exercises.length + ' exercises'].filter(Boolean).join(' · '))}</small></span>${I.chev}</button>`;
const EMPTY = '<p class="empty">No sessions yet</p>';

// Home calendar: week, month or year, each with its own gym-day count.
const cal = () => `<section class="card cal">${calIn()}</section>`;
function calIn() {
  const today = ymd(), by = {}, y = calD.getFullYear(), m = calD.getMonth(), mon3 = d => d.toLocaleDateString('en-GB', { month: 'short' });
  DB.sessions.forEach(s => (by[s.date] ||= []).push(s));
  // a day with two sessions opens a short list instead of only the last one
  const cell = (k, d) => by[k] ? `<button class="on${k === today ? ' today' : ''}" data-a="${by[k][1] ? 'day' : 'open'}" data-id="${esc(by[k][1] ? k : by[k][0].id)}" aria-label="${d}, ${esc(by[k].map(title).join(', '))}">${d}</button>` : `<i class="${k === today ? 'today' : ''}">${d}</i>`;
  const dow = `<div class="dow">${'MTWTFSS'.split('').map(d => `<i>${d}</i>`).join('')}</div>`;
  let ttl, from, to, grid;
  if (calV === 'w') {
    const ds = range(0, 6).map(i => new Date(y, m, calD.getDate() - (calD.getDay() + 6) % 7 + i)), a = ds[0], z = ds[6];
    from = ymd(a); to = ymd(z);
    ttl = `${a.getDate()}${a.getMonth() !== z.getMonth() ? ' ' + mon3(a) : ''} – ${z.getDate()} ${mon3(z)} ${z.getFullYear()}`;
    grid = dow + `<div class="days">${ds.map(d => cell(ymd(d), d.getDate())).join('')}</div>` +
      DB.sessions.filter(s => s.date >= from && s.date <= to).map(s => `<button class="wl" data-a="open" data-id="${esc(s.id)}"><b>${day(s.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</b><span>${esc([title(s), s.location].filter(Boolean).join(' · '))}</span></button>`).join('');
  } else if (calV === 'y') {
    from = y + '-01-01'; to = y + '-12-31'; ttl = String(y);
    const n = range(0, 11).map(i => new Set(DB.sessions.filter(s => s.date.startsWith(`${y}-${pad(i + 1)}`)).map(s => s.date)).size), max = Math.max(1, ...n);
    grid = `<div class="yr">${n.map((c, i) => `<button class="mt${c / max > .55 ? ' hi' : ''}" style="--o:${(c / max).toFixed(2)}" data-a="calMonth" data-m="${i}" aria-label="${mon3(new Date(y, i, 1))}: ${c} gym days"><small>${mon3(new Date(y, i, 1))}</small><b>${c}</b></button>`).join('')}</div>`;
  } else {
    const ym = `${y}-${pad(m + 1)}`, first = (new Date(y, m, 1).getDay() + 6) % 7, last = new Date(y, m + 1, 0).getDate();
    from = ym + '-01'; to = ym + '-31'; ttl = new Date(y, m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    grid = dow + `<div class="days">${'<i></i>'.repeat(first)}${range(1, last).map(d => cell(`${ym}-${pad(d)}`, d)).join('')}</div>`;
  }
  const days = new Set(DB.sessions.filter(s => s.date >= from && s.date <= to).map(s => s.date)).size, name = { w: 'week', m: 'month', y: 'year' }[calV];
  return `<div class="seg">${[['w', 'Week'], ['m', 'Month'], ['y', 'Year']].map(([k, l]) => `<button class="${calV === k ? 'on' : ''}" data-a="calView" data-k="${k}">${l}</button>`).join('')}</div>
    <div class="calh"><div><b>${ttl}</b><small>${days} gym ${days === 1 ? 'day' : 'days'}</small></div><div class="calb">${today >= from && today <= to ? '' : `<button class="chip sm" data-a="calNav" data-d="0">This ${name}</button>`}<button class="icon sm" data-a="calNav" data-d="-1" aria-label="Previous ${name}">${I.back}</button><button class="icon sm" data-a="calNav" data-d="1" aria-label="Next ${name}">${I.chev}</button></div></div>${grid}`;
}
function home() {
  const bw = DB.bw.at(-1), mon = new Date(); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7);
  const sun = new Date(mon); sun.setDate(sun.getDate() + 6);
  const wk = DB.sessions.filter(s => s.date >= ymd(mon) && s.date <= ymd(sun)).length, goal = DB.settings.goal;
  return head('Gym', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) +
    `<section class="duo"><button class="card stat" data-a="bw"><small>Body weight</small><b>${bw ? fw(bw.kg) : '–'}<i>${U()}</i></b><small>${bw ? dfmt(bw.date) : ''}</small></button>
    <div class="card stat"><small>This week</small><b>${wk}<i>${goal ? '/ ' + goal : wk === 1 ? 'session' : 'sessions'}</i></b>${goal ? `<span class="bar"><i style="width:${Math.min(100, wk / goal * 100)}%"></i></span>` : `<small>${DB.sessions.length} in total</small>`}</div></section>` +
    cal() + '<h2>Recent</h2>' + (DB.sessions.slice(-4).reverse().map(row).join('') || EMPTY);
}
function log() {
  let out = head('Log', DB.sessions.length + ' sessions'), last = ''; const cnt = {};
  DB.sessions.forEach(s => cnt[s.date.slice(0, 7)] = (cnt[s.date.slice(0, 7)] || 0) + 1);
  for (let i = DB.sessions.length - 1; i >= 0; i--) {
    const s = DB.sessions[i], k = s.date.slice(0, 7);
    if (k !== last) { out += `<h2 class="mh"><span>${day(s.date).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span><span>${cnt[k]} ${cnt[k] === 1 ? 'session' : 'sessions'}</span></h2>`; last = k; }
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
const metricOf = id => (DB.settings.metrics || {})[id] || DB.settings.metric || 'w'; // each exercise remembers its own chart
function series(id, m = metricOf(id)) {
  const pts = []; let anyW = false;
  for (const s of DB.sessions) {
    const sets = s.exercises.filter(e => e.exId === id).flatMap(e => e.sets).filter(x => !x.warm && (x.r > 0 || x.w > 0));
    if (!sets.length) continue;
    anyW = anyW || sets.some(x => x.w > 0); pts.push({ d: s.date, sets });
  }
  const f = !anyW ? x => x.r : m === 'w' ? x => toU(x.w) : x => toU(x.w) * (1 + x.r / 30); // Epley estimate
  // on a weight chart, a day done without added weight is left out instead of plotted as 0
  return { unit: anyW ? U() : 'reps', pts: pts.filter(p => !anyW || p.sets.some(x => x.w > 0)).map(p => ({ d: p.d, y: Math.max(...p.sets.map(f)) })) };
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
function pcard(id, name, pts, unit, m) {
  const a = pts[0], z = pts.at(-1), diff = z ? z.y - a.y : 0, cut = name.lastIndexOf(' ') + 1; // the pen stays on the line of the name's last word
  const sum = pts.length > 1 ? `${diff >= 0 ? '+' : '−'}${fmt(Math.abs(diff))} ${unit} over ${pts.length} sessions` : '';
  return `<section class="card pc"><div class="pch"><div>${id === 'bw' ? `<b>${esc(name)}</b>` : `<button class="pn" data-a="editEx" data-id="${esc(id)}" aria-label="Edit ${esc(name)}"><b>${esc(name.slice(0, cut))}<span>${esc(name.slice(cut))}${I.pen}</span></b></button>`}<small class="tip" data-d="${esc(sum)}">${esc(sum)}</small></div><div class="big">${z ? fmt(z.y) : '–'}<i>${unit}</i></div></div>${m ? `<div class="seg sm">${[['w', 'Top weight'], ['1rm', 'Est. 1RM']].map(([k, l]) => `<button class="${m === k ? 'on' : ''}" data-a="metric" data-id="${esc(id)}" data-k="${k}">${l}</button>`).join('')}</div>` : ''}${chart(id, pts, unit)}</section>`;
}
function exCard(x) { const r = series(x.id); return pcard(x.id, x.name, r.pts, r.unit, r.unit === 'reps' ? '' : metricOf(x.id)); }
function progress() {
  let out = head('Progress', '') + body() +
    `<div class="scroll">${MUS.map(m => `<button class="chip${selM === m ? ' on' : ''}" data-a="mus" data-m="${m}">${m}</button>`).join('')}</div>`;
  if (!selM) return out + pcard('bw', 'Body weight', DB.bw.map(b => ({ d: b.date, y: toU(b.kg) })), U());
  const cards = DB.exercises.filter(x => x.muscles.includes(selM)).map(x => ({ x, n: series(x.id).pts.length })).filter(c => c.n)
    .sort((a, b) => b.n - a.n).map(c => exCard(c.x)).join('');
  return out + (cards || '<p class="empty">Nothing logged yet</p>');
}
let scr; // the chart showing a picked point
function scrub(e) {
  const c = e.target.closest?.('.chart');
  if (c !== scr && scr?.isConnected) { // touching anywhere else puts the last chart back: summary line, dot on the latest point
    const o = charts[scr.dataset.c], [x, y] = o.xy.at(-1), tip = $('.tip', scr.closest('.card'));
    $('.dot', scr).setAttribute('cx', x); $('.dot', scr).setAttribute('cy', y); $('.cross', scr).style.opacity = ''; tip.textContent = tip.dataset.d;
  }
  if (!(scr = c)) return;
  const o = charts[c.dataset.c], r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * 320;
  let i = 0; o.xy.forEach((p, k) => { if (Math.abs(p[0] - px) < Math.abs(o.xy[i][0] - px)) i = k; });
  const [x, y] = o.xy[i], dot = $('.dot', c), cr = $('.cross', c);
  dot.setAttribute('cx', x); dot.setAttribute('cy', y); cr.setAttribute('x1', x); cr.setAttribute('x2', x); cr.style.opacity = 1;
  $('.tip', c.closest('.card')).textContent = `${fmt(o.pts[i].y)} ${o.unit} · ${dfmt(o.pts[i].d)}`;
}
document.addEventListener('pointermove', scrub); document.addEventListener('pointerdown', scrub);

const rw = (p, label, val = '', ic = 'info') => `<button class="rw" data-a="sp" data-p="${p}"><i class="ti">${I[ic]}</i><span><b>${label}</b></span><small>${esc(val)}</small>${I.chev}</button>`;
const tg = (k, label) => `<button class="rw" data-a="tg" data-k="${k}" role="switch" aria-checked="${DB.settings[k] !== false}"><span><b>${label}</b></span><i class="tgl${DB.settings[k] !== false ? ' on' : ''}"></i></button>`;
const pick = (k, v, label, on) => `<button class="rw${on ? ' on' : ''}" data-a="setv" data-k="${k}" data-v="${v}"><span><b>${label}</b></span><span class="ck">${I.check}</span></button>`;
const seg = (k, opts, v) => `<div class="seg">${opts.map(([o, l]) => `<button class="${v === o ? 'on' : ''}" data-a="setv" data-k="${k}" data-v="${o}">${l}</button>`).join('')}</div>`;
const shead = t => `<div class="nb"><button class="bk" data-a="sp" data-p="">${I.back}Settings</button><b>${t}</b><span></span></div>`;
// [name, sessions] for gyms or partners, most used first.
function tally(f, skip) {
  const n = {};
  DB.sessions.forEach(s => s !== skip && String(s[f] || '').split(f === 'with' ? WITH : /$^/).forEach(v => v && (n[v] = (n[v] || 0) + 1)));
  return Object.entries(n).sort((a, b) => b[1] - a[1]);
}
function exList(q) {
  const n = {}; q = q.trim().toLowerCase();
  DB.sessions.forEach(s => new Set(s.exercises.map(e => e.exId)).forEach(id => n[id] = (n[id] || 0) + 1));
  return DB.exercises.filter(x => x.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name))
    .map(x => `<button class="rw" data-a="editEx" data-id="${esc(x.id)}"><span><b>${esc(x.name)}</b><small>${esc(x.muscles.join(', ') || 'no muscles set')} · ${n[x.id] || 0} ${n[x.id] === 1 ? 'session' : 'sessions'}</small></span>${I.chev}</button>`).join('') || '<p class="empty">No matches</p>';
}
let rqT = ''; // a change request being written: survives leaving the page
const SP = {
  '': s => head('Settings', '', false) +
    `<section class="card rows">${rw('requests', 'Change requests', DB.requests.length ? DB.requests.length + ' open' : '', 'note')}</section>
    <h2>Training</h2><section class="card rows">${rw('training', 'Goal and units', (s.goal ? s.goal + ' a week · ' : '') + U(), 'target')}${rw('prog', 'Progress and PRs', s.metric === '1rm' ? 'Est. 1RM' : 'Top weight', 'chart')}</section>
    <h2>Your lists</h2><section class="card rows">${rw('exercises', 'Exercises', DB.exercises.length, 'dumb')}${rw('routines', 'Routines', DB.templates.length, 'list')}${rw('places', 'Gyms and partners', tally('location').length + ' · ' + tally('with').length, 'pin')}</section>
    <h2>App</h2><section class="card rows">${rw('sync', 'Google sync', !s.url ? 'Off' : s.err ? 'Error' : s.lastSync ? 'Connected' : 'Not synced', 'sync')}${rw('look', 'Appearance', '', 'half')}${rw('data', 'Data', '', 'db')}${rw('about', 'About', '', 'info')}</section><p class="ver">Version ${VERSION}</p>`,
  requests: s => shead('Change requests') + `<section class="card"><label>New request<textarea class="rq" rows="3">${esc(rqT)}</textarea></label>
    <button class="add acc" data-a="rqAdd">Save request</button>
    ${[...DB.requests].reverse().map(r => `<div class="rqi"><span><b>${esc(r.text)}</b><small>${new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span><button class="icon sm" data-a="rqDel" data-id="${esc(r.id)}" aria-label="Delete request">${I.x}</button></div>`).join('')}</section>`,
  training: s => shead('Goal and units') + `<h2>Weekly goal</h2><section class="card"><div class="stp"><button class="icon" data-a="goal" data-d="-1" aria-label="Fewer">${I.minus}</button><b>${s.goal ? s.goal + (s.goal === 1 ? ' session a week' : ' sessions a week') : 'Off'}</b><button class="icon" data-a="goal" data-d="1" aria-label="More">${I.plus}</button></div></section>
    <h2>Units</h2><section class="card">${seg('unit', [['kg', 'Kilograms'], ['lb', 'Pounds']], U())}</section>`,
  prog: s => shead('Progress and PRs') + `<h2>Default chart</h2><section class="card">${seg('metric', [['w', 'Top weight'], ['1rm', 'Est. 1RM']], s.metric || 'w')}</section>
    <h2>Records</h2><section class="card rows">${tg('pr', 'PR badges')}</section>`,
  exercises: () => shead('Exercises') + `<input class="xq" placeholder="Search ${DB.exercises.length} exercises" autocomplete="off"><section class="card rows xl">${exList('')}</section>`,
  routines: () => shead('Routines') + `<section class="card rows">${DB.templates.map(t => `<button class="rw" data-a="tplEdit" data-id="${esc(t.id)}"><span><b>${esc(t.name)}</b><small>${t.exIds.length} exercises</small></span>${I.chev}</button>`).join('')}</section><button class="add ghost" data-a="newTpl">+ New routine</button>`,
  places: () => shead('Gyms and partners') + ['location', 'with'].map(f => `<h2>${f === 'with' ? 'Partners' : 'Gyms'}</h2><section class="card rows">${tally(f).map(([v, n]) => `<button class="rw" data-a="rename" data-f="${f}" data-v="${esc(v)}"><span><b>${esc(v)}</b></span><small>${n}×</small>${I.pen}</button>`).join('') || '<p class="empty sm">None yet</p>'}</section>`).join(''),
  sync: s => shead('Google sync') + `<section class="card"><label>Google script URL<input class="nm" value="${esc(s.url)}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <p class="hint" id="sstat">${esc(syncStat())}</p>
    <div class="g2"><button class="add" data-a="syncNow">Back up now</button><button class="add" data-a="restore">Restore</button></div></section>
    <h2>What gets synced</h2><section class="card rows">${tg('cal', 'Calendar events')}${tg('bak', 'Drive backup')}</section>
    <h2>Event title</h2><section class="card rows">${[['a', 'Gym · Upper 2'], ['b', 'Upper 2 @ FitX Neuperlach'], ['c', 'Gym']].map(([v, l]) => pick('title', v, l, (s.title || 'a') === v)).join('')}</section>
    ${DB.sessions.some(x => !x.app) ? `<button class="add ghost" data-a="calPast">Add ${DB.sessions.filter(x => !x.app).length} past sessions to calendar</button>` : ''}`,
  look: s => shead('Appearance') + `<h2>Accent colour</h2><section class="card"><div class="chips">${ACC.map(c => `<button class="sw${c === s.accent ? ' on' : ''}" style="--c:${c}" data-a="accent" data-c="${c}" aria-label="Accent colour ${c}"></button>`).join('')}</div></section>`,
  data: () => shead('Data') + `<section class="card"><div class="g2"><label class="add file">Import file<input type="file" accept=".json,application/json" hidden></label><button class="add" data-a="export">Export file</button></div></section>
    <section class="card rows" style="margin-top:10px"><button class="rw" data-a="trash"><span><b>Deleted sessions</b></span><small>${DB.trash.length || ''}</small>${I.chev}</button></section>`,
  about: () => shead('About') + `<section class="card rows"><div class="rw"><span><b>Version</b></span><small>${VERSION}</small></div><div class="rw"><span><b>Sessions logged</b></span><small>${DB.sessions.length}</small></div></section>
    <button class="add ghost" data-a="update">Check for update</button><p class="hint">Muscle figure artwork: react-native-body-highlighter (MIT licence).</p>`,
};
const settings = () => (SP[sp] || SP[''])(DB.settings);
function bindSettings() {
  const v = $('#view'), u = $('.nm', v), f = $('[type=file]', v), q = $('.xq', v), r = $('.rq', v);
  if (u) u.oninput = e => { DB.settings.url = e.target.value.trim(); save(); $('#sstat').textContent = syncStat(); };
  if (r) r.oninput = () => rqT = r.value;
  if (f) f.onchange = async e => {
    const was = JSON.stringify(DB); // a file that fails half-way must leave nothing behind
    try { const d = JSON.parse(await e.target.files[0].text()); if (!d || typeof d !== 'object' || Array.isArray(d)) throw 0; const n = merge(d); toast(`Imported ${n} new ${n === 1 ? 'session' : 'sessions'}`); tab = 'log'; render(); }
    catch { DB = JSON.parse(was); toast('That file could not be read'); }
  };
  if (q) q.oninput = () => $('.xl', v).innerHTML = exList(q.value);
}
// Settings navigation. Timing and keyframes follow the Ionic framework's iOS page transition:
// 540 ms on cubic-bezier(.32,.72,0,1); the sub-page slides over from 99.5%; the list underneath sits at
// -33% and 80% opacity; the title fades; the back label travels about 100 px instead of riding the page.
const NAV = { duration: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 540, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'both' };
let rootY = 0, swipe = null, moving = false;
function ghost(top) {
  const g = $('#view').cloneNode(true);
  g.removeAttribute('id'); g.className = 'pgl'; g.style.top = -scrollY + 'px'; if (top) g.style.zIndex = 2;
  const nb = $('.nb', g); if (nb) nb.style.cssText = `position:relative;top:${scrollY}px`; // keep the stuck title bar where it was
  document.body.append(g);
  return g;
}
const litRow = p => $(`#view [data-p="${p}"]`); // the list row of a sub-page: stays lit during the move, then fades, as in iOS
const navEnd = (anims, v, g) => { anims.forEach(x => x.cancel()); g.remove(); v.classList.remove('edge'); document.body.classList.remove('moving'); moving = false; };
function go(p, back) {
  if (moving) return; moving = true;
  const from = sp, g = ghost(back), v = $('#view'), W = innerWidth;
  if (!back && !sp) rootY = scrollY;
  sp = p; render(true); scrollTo(0, back ? rootY : 0);
  const top = back ? g : v, under = back ? v : g, t = $('.nb b', top), b = $('.bk', top), row = back && litRow(from);
  if (row) row.classList.add('hit');
  document.body.classList.add('moving'); top.classList.add('edge');
  const a = [top.animate({ transform: back ? ['none', 'translateX(100%)'] : ['translateX(99.5%)', 'none'] }, NAV),
    under.animate({ transform: back ? ['translateX(-33%)', 'none'] : ['none', 'translateX(-33%)'], opacity: back ? [.8, 1] : [1, .8] }, NAV),
    t.animate({ opacity: back ? [.99, 0] : [.01, 1] }, NAV),
    b.animate({ opacity: back ? [.99, 0] : [.01, 1], transform: back ? ['none', `translateX(${124 - W}px)`] : [`translateX(${100 - .995 * W}px)`, 'none'] }, NAV)];
  Promise.all(a.map(x => x.finished)).finally(() => { navEnd(a, v, g); g.classList.remove('edge'); if (row) row.classList.remove('hit'); });
}
// Swipe right on a settings sub-page to go back. The page under the finger is moved, never replaced,
// until the gesture ends (replacing the touched element mid-gesture ends the touch on iOS).
addEventListener('touchstart', e => {
  if (swipe?.g) return; // a second finger must not drop a swipe that is under way (it left the page stuck half-way)
  const t = e.touches[0]; // not from inside a text field: dragging there selects text
  swipe = tab === 'settings' && sp && !moving && !cur && !$('.sheet') && !$('.dlg') && e.touches.length === 1 && !e.target.closest?.('input, textarea') ? { id: t.identifier, x: t.clientX, y: t.clientY } : null;
}, { passive: true });
addEventListener('touchmove', e => {
  if (!swipe) return;
  const t = [...e.touches].find(t => t.identifier === swipe.id); if (!t) return;
  const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y, v = $('#view'), W = innerWidth;
  if (!swipe.g) {
    if (Math.abs(dy) > 10 && Math.abs(dx) < 2 * Math.abs(dy)) return swipe = null; // a scroll or a diagonal drag
    if (dx < 10) return;
    const g = swipe.g = document.createElement('main'); // the Settings list, shown underneath
    g.className = 'pgl'; g.innerHTML = SP[''](DB.settings); g.style.top = -rootY + 'px';
    $(`[data-p="${sp}"]`, g)?.classList.add('hit'); document.body.append(g);
    moving = true; document.body.classList.add('moving'); v.classList.add('edge'); swipe.t = $('.nb b', v); swipe.b = $('.bk', v);
  }
  e.preventDefault();
  const d = Math.max(0, dx), k = d / W, now = Date.now(), inst = (d - (swipe.d || 0)) / Math.max(1, now - (swipe.at || now));
  swipe.v = .6 * inst + .4 * (swipe.v || 0); swipe.d = d; swipe.at = now; // smoothed speed, px per ms
  v.style.transform = `translateX(${d}px)`; swipe.g.style.transform = `translateX(${-33 * (1 - k)}%)`; swipe.g.style.opacity = .8 + .2 * k;
  swipe.t.style.opacity = swipe.b.style.opacity = 1 - k; swipe.b.style.transform = `translateX(${(124 - W) * k}px)`;
}, { passive: false });
const swipeEnd = e => {
  if (swipe && [...e.touches].some(t => t.identifier === swipe.id)) return; // another finger lifted, the swipe goes on
  const s = swipe, v = $('#view'), W = innerWidth; swipe = null;
  if (!s?.g) return;
  // Ionic's rule: finish when flicked right or dragged past half; the time left depends on the speed, capped at 540 ms.
  // A flick also needs 60 px of travel, so a small sideways twitch does not leave the page.
  const k = s.d / W, vel = s.v || 0, done = vel >= 0 && ((vel > .2 && s.d > 60) || s.d > W / 2), end = done ? 1 : 0, miss = (done ? 1 - k : k) * W;
  const o = { ...NAV, duration: miss > 5 ? Math.max(120, Math.min(miss / Math.max(Math.abs(vel), .001), 540)) : 0 }, from = sp;
  const a = [v.animate({ transform: [v.style.transform, `translateX(${end * W}px)`] }, o),
    s.g.animate({ transform: [s.g.style.transform, `translateX(${-33 * (1 - end)}%)`], opacity: [s.g.style.opacity, .8 + .2 * end] }, o),
    s.t.animate({ opacity: [s.t.style.opacity, 1 - end] }, o),
    s.b.animate({ opacity: [s.b.style.opacity, 1 - end], transform: [s.b.style.transform, `translateX(${(124 - W) * end}px)`] }, o)];
  Promise.all(a.map(x => x.finished)).finally(() => {
    if (done) {
      sp = ''; render(true); scrollTo(0, rootY);
      const row = litRow(from); if (row) { row.classList.add('hit'); requestAnimationFrame(() => requestAnimationFrame(() => row.classList.remove('hit'))); }
    }
    for (const el of [v, s.t, s.b]) el.style.transform = el.style.opacity = '';
    navEnd(a, v, s.g);
  });
};
addEventListener('touchend', swipeEnd); addEventListener('touchcancel', swipeEnd);

function render(still) {
  $('#view').classList.toggle('still', !!still); // skip the entrance animation for in-place updates
  $('#view').innerHTML = { home, log, progress, settings }[tab]();
  if (tab === 'settings') bindSettings();
  $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
}

/* ---------- session editor ---------- */
// Gyms / partners from past sessions, most used first; the chosen ones are marked.
function opts(f) {
  const sel = f === 'with' ? cur.with.split(WITH) : [cur.location];
  return tally(f, cur).slice(0, 6).map(([v, n]) => `<button class="opt${sel.includes(v) ? ' on' : ''}" data-a="quick" data-f="${f}" data-v="${esc(v)}"><b>${esc(v)}</b><small>${n}×</small><span class="ck">${I.check}</span></button>`).join('');
}
const topGym = () => tally('location')[0]?.[0] || '';
const setOpts = f => { const o = $('#o-' + f); if (o) o.innerHTML = opts(f); };
const F = {
  when: () => `<div class="g3" id="when"><label>Date<button class="field" data-a="pickDate">${dfmt(cur.date)}</button></label><label>In<button class="field" data-a="pickTime" data-k="start">${cur.start || '–'}</button></label><label>Out<button class="field${cur.end ? '' : ' ph'}" data-a="pickTime" data-k="end">${cur.end || (cur.start ? plus90(cur.start) : '–')}</button></label></div>`,
  where: () => `<label>Gym<input class="ans" data-s="location" value="${esc(cur.location)}" placeholder="Add a gym" autocomplete="off"></label><div class="opts" id="o-location">${opts('location')}</div>`,
  who: () => `<label>With<input class="ans" data-s="with" value="${esc(cur.with)}" placeholder="Add names" autocomplete="off"></label><div class="opts" id="o-with">${opts('with')}</div>`,
  what: () => '<h3>Routines</h3><div class="chips" id="rts"></div><h3>Muscle groups</h3><div class="chips" id="tags"></div>',
};
// New sessions are created one question at a time; wiz is the current step, -1 means the full editor.
const STEPS = [['when', 'When are you training?'], ['where', 'Where are you training?'], ['who', 'Who are you training with?'], ['what', 'What are you hitting?']];
let wiz = -1;
// The open session is remembered, so a relaunch mid-session reopens it.
function showEd() { const ed = $('#ed'); DB.settings.open = cur.id; save(); ed.hidden = false; ed.scrollTop = 0; requestAnimationFrame(() => ed.classList.add('show')); }
function renderWiz() {
  const [k, q] = STEPS[wiz];
  $('#ed').innerHTML = `<div class="edbar"><button class="txt" data-a="wizBack">${wiz ? 'Back' : 'Cancel'}</button><div class="dots">${STEPS.map((_, i) => `<i class="${i <= wiz ? 'on' : ''}"></i>`).join('')}</div>${wiz ? '<button class="txt" data-a="wizCancel">Cancel</button>' : '<span></span>'}</div>
    <div class="edbody wiz"><h1>${q}</h1>${F[k]()}<button class="add acc" data-a="wizNext">${wiz === STEPS.length - 1 ? 'Start logging' : 'Continue'}</button></div>`;
  renderTags(); $('#ed').scrollTop = 0;
}
// A session still marked open was never closed (the app was reloaded mid-session): it counts as changed, so it syncs on Done.
function openSes(s) { cur = s; dirty = DB.settings.open === s.id; wiz = -1; renderEd(); showEd(); }
function renderEd() {
  const s = cur;
  $('#ed').innerHTML = `<div class="edbar"><button class="txt" data-a="delSes">Delete</button><b id="edt"></b><button class="txt acc" data-a="closeEd">Done</button></div><div class="edbody">
    <details class="card meta"><summary><span class="mid"><b id="ms1"></b><small id="ms2"></small></span><span class="chip sm">Edit</span></summary>${F.when()}<div style="height:14px"></div>${F.where()}${F.who()}${F.what()}</details>
    <div id="exs"></div><div id="load"></div>
    <button class="add" data-a="addEx">${I.plus}Add exercise</button>
    <h3>Extras</h3>
    <div class="g2"><label>Water<input data-s="water" value="${esc(s.water)}"></label><label>Body weight<input data-s="bodyweight" inputmode="decimal" value="${s.bodyweight ? fw(s.bodyweight) : ''}" placeholder="${U()}"></label></div>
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
    $('#tags').innerHTML = DB.groups.map(g => `<button class="chip${on(g.name)}" data-a="tag" data-t="${esc(g.name)}">${esc(g.name)}</button>`).join('') +
      '<button class="chip ghost" data-a="newGrp">+ New</button>' + (DB.groups.length ? '<button class="chip ghost" data-a="grps">Edit</button>' : '');
  }
  renderLoad(); metaSum();
}
function renderLoad() {
  const box = $('#load'), base = cur.tags.filter(grp); let h = '';
  if (!box) return;
  if (!cur.exercises.length && base.length) {
    const p = DB.sessions.findLast(s => s !== cur && s.exercises.length && base.every(t => s.tags.includes(t)));
    if (p) h = `<button class="add ghost" data-a="loadLast" data-id="${esc(p.id)}">Load last ${esc(base.join(' + '))} · ${dfmt(p.date)} · ${p.exercises.length} exercises</button>`;
  }
  box.innerHTML = h;
}
function renderExs() {
  const box = $('#exs'); if (!box) return; // not on screen during the step-by-step flow
  box.innerHTML = cur.exercises.map((e, i) => {
    const x = exById(e.exId) || { name: 'Unknown exercise' }, l = latest(e.exId, cur), b = best(e.exId, cur); let n = 0;
    return `<article class="ex" data-i="${i}"><div class="exh"><span class="grip" data-grip aria-label="Drag to reorder">${I.grip}</span><div class="exn"><b>${esc(x.name)}</b><small>${l ? 'Last done ' + dfmt(l.s.date) : 'First time'}</small></div><button class="icon sm" data-a="rmEx" aria-label="Remove exercise">${I.x}</button></div>` +
      e.sets.map((s, j) => `<div class="set${isPR(s, b) ? ' pr' : ''}" data-si="${j}"><div class="sl"><button class="sn${s.warm ? ' w' : ''}" data-a="warm" aria-label="Toggle warm-up set">${s.warm ? 'W' : ++n}</button><input data-f="w" inputmode="decimal" value="${s.w ? fw(s.w) : ''}" placeholder="0" aria-label="Weight"><i>${U()}</i><em>×</em><input data-f="r" inputmode="numeric" value="${s.r || ''}" placeholder="0" aria-label="Reps"><span class="prb">PR</span><span class="sp"></span><button class="mini" data-a="setNote" aria-label="Set note">${I.note}</button><button class="mini" data-a="rmSet" aria-label="Remove set">${I.minus}</button></div>${s.note ? `<input class="snote" data-f="note" value="${esc(s.note)}" placeholder="Set note">` : ''}</div>`).join('') +
      `<div class="exf"><button class="chip sm ghost" data-a="addSet">+ Set</button><label class="bench">Setting<input data-e="bench" value="${esc(e.bench)}" placeholder="–"></label></div><textarea data-e="note" rows="1" placeholder="Exercise notes">${esc(e.note)}</textarea></article>`;
  }).join('');
  $$('#ed textarea').forEach(grow);
  renderLoad();
}
$('#ed').addEventListener('input', e => {
  const t = e.target, d = t.dataset, ex = t.closest('.ex');
  if (t.tagName === 'TEXTAREA') grow(t);
  if (d.s) {
    cur[d.s] = d.s === 'bodyweight' ? (fromU(num(t.value)) || null) : t.value;
    if (d.s === 'with' || d.s === 'location') setOpts(d.s);
    if (d.s === 'with') renderTags(); else metaSum();
  } else if (d.e) cur.exercises[+ex.dataset.i][d.e] = t.value;
  else if (d.f) {
    const st = t.closest('.set'), x = cur.exercises[+ex.dataset.i], set = x.sets[+st.dataset.si];
    if (d.f === 'w') { const kg = fromU(num(t.value)); if (fw(kg) !== fw(set.w)) set.w = kg; } // retyping the number shown (lb is rounded) must not shift the stored kg
    else set[d.f] = d.f === 'note' ? t.value : Math.round(num(t.value));
    if (d.f !== 'note') st.classList.toggle('pr', isPR(set, best(x.exId, cur)));
  }
  touch();
});
const bare = s => !s.exercises.length && !s.tags.length && !s.note && !s.water && !s.bodyweight;
// Entries nobody would miss are removed at once: no question, no bin.
// An exercise entry counts when it holds nothing, or when it sits in a session that was just started and is still exactly what the app filled in.
const blankEx = e => !e.note && e.sets.every(x => !x.w && !x.r && !x.note);
const fresh = (e, s) => blankEx(e) || (!!s.draft && JSON.stringify(e) === JSON.stringify(entry(e.exId, s)));
// A session counts when it was just started and nothing was typed into it, or when it holds nothing at all.
const junk = s => s.draft ? !s.note && !s.water && !s.bodyweight && s.exercises.every(e => fresh(e, s)) : bare(s);
function closeEd() {
  const s = cur, ed = $('#ed');
  if (s.draft && bare(s)) DB.sessions = DB.sessions.filter(x => x !== s); // a new session with nothing in it: discard. An older one is never dropped here.
  else if (s.bodyweight && DB.sessions.includes(s)) setBw(s.date, s.bodyweight);
  delete s.draft; delete DB.settings.open;
  if (dirty) { DB.settings.unsynced = true; if (s.app) enqueue(s.id); }
  cur = null; sortSes(); persist();
  ed.classList.remove('show'); setTimeout(() => { if (!cur) ed.hidden = true; }, 450);
  render(); flush();
}

// Reorder by dragging the grip. The dragged item follows the finger and the others slide out of the way.
// Nothing moves in the DOM until release: moving the touched element mid-drag ends the touch on iOS.
function dragInit(list, sel, done) {
  list.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-grip]'); if (!g) return;
    e.preventDefault();
    const items = $$(sel, list), it = g.closest(sel), from = items.indexOf(it), box = list.closest('#ed, .panel');
    const rc = items.map(x => x.getBoundingClientRect()), mid = rc.map(r => r.top + r.height / 2);
    const H = rc[from].height + (items.length > 1 ? rc[1].top - rc[0].bottom : 0), y0 = e.clientY, s0 = box.scrollTop;
    let y = y0, to = from, raf;
    it.classList.add('drag');
    const frame = () => {
      if (y < 110) box.scrollTop -= 10; else if (y > innerHeight - 110) box.scrollTop += 10; // auto-scroll near the screen edges
      const dy = y - y0 + box.scrollTop - s0, c = mid[from] + dy;
      to = mid.filter((m, j) => j !== from && m < c).length;
      items.forEach((x, j) => { if (j !== from) x.style.transform = j < from && j >= to ? `translateY(${H}px)` : j > from && j <= to ? `translateY(${-H}px)` : ''; });
      it.style.transform = `translateY(${dy}px) scale(1.02)`;
      raf = requestAnimationFrame(frame);
    };
    const mv = ev => { y = ev.clientY; };
    const up = () => {
      cancelAnimationFrame(raf);
      for (const n of ['pointermove', 'pointerup', 'pointercancel']) removeEventListener(n, n === 'pointermove' ? mv : up);
      const o = items.map((_, j) => j); o.splice(to, 0, o.splice(from, 1)[0]);
      done(o); // callers re-render the list, which drops the transforms
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    frame();
  });
}

/* ---------- sheets ---------- */
// iOS leaves fixed layers under the keyboard and scrolls the page while typing; sheets follow the visible area instead.
{
  const vv = globalThis.visualViewport, r = document.documentElement.style;
  const fit = () => { r.setProperty('--vvh', vv.height + 'px'); r.setProperty('--vvt', vv.offsetTop + 'px'); };
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit(); }
}
function sheet(html, cls = '') {
  const w = document.createElement('div'); w.className = 'sheet ' + cls;
  w.innerHTML = `<div class="bd" data-a="closeSheet"></div><div class="panel" role="dialog" aria-modal="true">${html}</div>`;
  document.body.append(w); requestAnimationFrame(() => w.classList.add('show'));
  return w;
}
function closeSheet(w) { w.classList.remove('show'); setTimeout(() => w.remove(), 400); w.onclose?.(); }
function refresh() {
  $$('.sheet').forEach(s => s.redraw?.());
  if (cur) { renderTags(); return renderExs(); }
  const q = $('#view .xq')?.value, x = $('#view .scroll')?.scrollLeft; render(true);
  if (x) $('#view .scroll').scrollLeft = x; // Progress: keep the muscle row where it was
  if (q) { $('#view .xq').value = q; $('#view .xl').innerHTML = exList(q); } // keep the exercise search as it was
}

// Bottom-sheet wheel picker: iOS opens its own date and time pickers in the middle of the screen.
function wheel(title, cols, onSet, clearable) {
  const H = 44, w = sheet(`<h3>${title}</h3><div class="wheel"><div class="band"></div>${cols.map(c => `<div class="col"><i></i><i></i>${c.items.map(x => `<i>${x}</i>`).join('')}<i></i><i></i></div>`).join('')}</div>
    <div class="g2"><button class="add ghost" data-a="${clearable ? 'wheelClear' : 'closeSheet'}">${clearable ? 'Clear' : 'Cancel'}</button><button class="add acc" data-a="wheelSet">Set</button></div>`);
  const els = $$('.col', w); els.forEach((el, i) => el.scrollTop = cols[i].at * H);
  w.read = () => els.map(el => Math.round(el.scrollTop / H)); w.onSet = onSet;
}
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
function setWhen(k, v) { cur[k] = v; touch(); const g = $('#when'); if (g) g.outerHTML = F.when(); metaSum(); renderExs(); } // "Last done" and PR badges depend on the date
function ask(msg, ok = 'OK', danger) {
  return new Promise(res => {
    const w = document.createElement('div'), at = Date.now(); w.className = 'dlg';
    w.innerHTML = `<div class="bd"></div><div class="box" role="alertdialog" aria-modal="true"><p>${esc(msg)}</p><div class="g2"><button class="add ghost" data-v="">Cancel</button><button class="add ${danger ? 'danger' : 'acc'}" data-v="1">${esc(ok)}</button></div></div>`;
    document.body.append(w); requestAnimationFrame(() => w.classList.add('show'));
    w.onclick = e => {
      const b = e.target.closest('[data-v]'); if ((!b && !e.target.classList.contains('bd')) || Date.now() - at < 350) return; // 350 ms: the second tap of a double tap must not answer the question
      w.classList.remove('show'); setTimeout(() => w.remove(), 300); res(!!b?.dataset.v);
    };
  });
}
function trashCur() {
  DB.sessions = DB.sessions.filter(x => x !== cur);
  if (!junk(cur)) { cur.deletedAt = Date.now(); DB.trash.push(cur); }
  if (cur.bodyweight) DB.bw = DB.bw.filter(b => b.date !== cur.date || b.kg !== cur.bodyweight); // its body weight goes with it
  dirty = true; closeEd(); // closeEd queues the calendar event removal
}
let pickCb;
function picker(cb, has) {
  pickCb = cb;
  const w = sheet('<input class="search" placeholder="Search or create an exercise" autocomplete="off"><div class="plist"></div>', 'tall');
  const inp = $('input', w), want = new Set((cur?.tags || []).flatMap(t => grp(t)?.muscles || TAGM[t] || [])), used = {};
  DB.sessions.forEach(s => s.exercises.forEach(e => used[e.exId] = s.date));
  const hit = x => x.muscles.some(m => want.has(m));
  (w.redraw = () => {
    const raw = inp.value.trim(), q = raw.toLowerCase();
    const list = DB.exercises.filter(x => !has.includes(x.id) && x.name.toLowerCase().includes(q))
      .sort((a, b) => (hit(b) - hit(a)) || (used[b.id] || '').localeCompare(used[a.id] || ''));
    $('.plist', w).innerHTML = (q && !DB.exercises.some(x => x.name.toLowerCase() === q) ? `<button class="prow new" data-a="create" data-n="${esc(raw)}">${I.plus}<b>Create “${esc(raw)}”</b></button>` : '') +
      list.map(x => `<div class="prow"><button data-a="pick" data-id="${esc(x.id)}"><span><b>${esc(x.name)}</b><small>${x.muscles.join(', ') || 'no muscles set'}</small></span></button><button class="icon sm" data-a="editEx" data-id="${esc(x.id)}" aria-label="Edit exercise">${I.pen}</button></div>`).join('');
  })();
  inp.oninput = w.redraw; inp.focus();
}
function exSheet(x) {
  const w = sheet(`<h3>Exercise</h3><label>Name<input class="nm" value="${esc(x.name)}"></label><p class="hint" style="margin-top:16px">Muscles</p>
    <div class="chips">${MUS.map(m => `<button class="chip${x.muscles.includes(m) ? ' on' : ''}" data-a="exMus" data-m="${m}" style="text-transform:capitalize">${m}</button>`).join('')}</div>
    <div class="g2"><button class="add ghost" data-a="exMerge">Merge into…</button><button class="add danger" data-a="exDel">Delete</button></div><button class="add acc" data-a="closeSheet">Done</button>`);
  w.x = x;
  w.onclose = () => { // the new name is taken on close, and only if no other exercise has it
    const v = $('.nm', w).value.trim();
    if (v && v !== x.name) { if (DB.exercises.some(e => e !== x && e.name.toLowerCase() === v.toLowerCase())) toast('That name is already used'); else { x.name = v; save(); } }
    refresh();
  };
}
function tplSheet(t, isNew) {
  const old = t.name;
  const w = sheet(`<h3>${isNew ? 'New routine' : 'Edit routine'}</h3><label>Name<input class="nm" value="${esc(t.name)}"></label>
    <div class="tlist"></div><button class="add ghost" data-a="tplAdd">+ Add exercise</button>
    <div class="g2"><button class="add danger" data-a="tplDel">Delete routine</button><button class="add acc" data-a="closeSheet">Done</button></div>`, 'tall');
  w.t = t; w.isNew = isNew;
  (w.redraw = () => $('.tlist', w).innerHTML = t.exIds.map((id, i) => `<div class="trow" data-i="${i}"><span class="grip" data-grip>${I.grip}</span><b>${esc(exById(id)?.name || 'Unknown')}</b><button class="icon sm" data-a="tplRm" aria-label="Remove">${I.x}</button></div>`).join(''))();
  dragInit($('.tlist', w), '.trow', o => { t.exIds = o.map(i => t.exIds[i]); save(); w.redraw(); });
  $('.nm', w).oninput = e => t.name = e.target.value;
  w.onclose = () => {
    t.name = t.name.trim();
    const low = t.name.toLowerCase(), clash = DB.groups.some(b => b.name.toLowerCase() === low) || DB.templates.some(x => x !== t && x.name.toLowerCase() === low);
    if (clash) toast('That name is already used');
    if (w.gone || ((!t.name || clash) && isNew)) DB.templates = DB.templates.filter(x => x !== t);
    else if (!t.name || clash) t.name = old;
    else {
      if (old && old !== t.name) [...DB.sessions, ...DB.trash].forEach(s => s.tags = s.tags.map(x => x === old ? t.name : x));
      if (isNew && cur && !cur.tags.includes(t.name)) { cur.tags.push(t.name); loadIds(t.exIds); dirty = true; }
    }
    save(); if (cur) { renderTags(); renderExs(); } else render(true);
  };
}
function grpSheet(g, isNew) {
  const w = sheet(`<h3>${isNew ? 'New muscle group' : 'Edit muscle group'}</h3><label>Name<input class="nm" value="${esc(g.name)}"></label><p class="hint" style="margin-top:16px">Muscles</p>
    <div class="chips">${MUS.map(m => `<button class="chip${g.muscles.includes(m) ? ' on' : ''}" data-a="exMus" data-m="${m}" style="text-transform:capitalize">${m}</button>`).join('')}</div>
    <div class="g2"><button class="add danger" data-a="grpDel">Delete</button><button class="add acc" data-a="closeSheet">Done</button></div>`);
  w.x = g; // exMus toggles w.x.muscles
  w.onclose = () => {
    const old = g.name, v = $('.nm', w).value.trim(), low = v.toLowerCase();
    const clash = [...DB.groups, ...DB.templates].some(x => x !== g && x.name.toLowerCase() === low);
    if (clash) toast('That name is already used');
    if (w.gone || (isNew && (!v || clash))) DB.groups = DB.groups.filter(x => x !== g);
    else if (v && !clash && v !== old) { g.name = v; if (old) [...DB.sessions, ...DB.trash].forEach(s => s.tags = s.tags.map(x => x === old ? v : x)); }
    save(); if (cur) renderTags(); else render(true);
  };
}

/* ---------- Google script sync: calendar event per session + Drive backup ---------- */
function eventOf(s) {
  const [y, m, d] = s.date.split('-').map(Number), st = s.start || '18:00', en = s.end || plus90(st);
  const [h, mi] = st.split(':').map(Number), [eh, em] = en.split(':').map(Number);
  const a = new Date(y, m - 1, d, h, mi), dur = ((eh * 60 + em) - (h * 60 + mi) + 1440) % 1440 || 90;
  const lines = [s.with && 'With ' + s.with + (s.follow ? ' (their schedule)' : ''),
  ...s.exercises.map(e => (exById(e.exId)?.name || '?') + ': ' + e.sets.map(x => (x.warm ? 'W ' : '') + fw(x.w) + '×' + x.r).join(', ')),
  s.water && 'Water: ' + s.water, s.note];
  const tags = s.tags.join(' + '), ts = DB.settings.title;
  const name = ts === 'c' ? 'Gym' : ts === 'b' ? (tags || 'Gym') + (s.location ? ' @ ' + s.location : '') : 'Gym' + (tags ? ' · ' + tags : '');
  return { op: 'upsert', id: s.id, title: name, start: a.toISOString(), end: new Date(+a + dur * 6e4).toISOString(), location: s.location || '', description: lines.filter(Boolean).join('\n') };
}
let flushing = false; const again = new Set();
function enqueue(id) { if (!DB.settings.url || DB.settings.cal === false) return; DB.queue = DB.queue.filter(x => x !== id).concat(id); if (flushing) again.add(id); }
async function post(body) {
  // text/plain keeps this a "simple" request, which Apps Script web apps need (no CORS preflight).
  // 60 s limit: a request that never answers would otherwise block every later sync.
  const r = await fetch(DB.settings.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) })
    .catch(e => { throw new Error(e.name === 'TimeoutError' ? 'Google took too long to answer' : 'Could not reach the script'); });
  const j = await r.json().catch(() => { throw new Error('Unexpected answer. Check the script URL.'); });
  if (!j.ok) throw new Error(j.error || 'Script error');
  return j;
}
async function flush(force) {
  if (!DB.settings.url || flushing || (!force && !DB.queue.length && !DB.settings.unsynced)) return;
  flushing = true; again.clear();
  if (DB.settings.cal === false) DB.queue = []; // calendar switched off: events still waiting are not sent
  const ids = DB.queue.slice(0, 20), last = DB.queue.length <= 20, { settings, queue, ...backup } = DB; // 20 events per call keeps Google's script well inside its limits
  try {
    const ops = ids.map(id => { const s = DB.sessions.find(x => x.id === id); return s ? eventOf(s) : { op: 'delete', id }; });
    // The backup goes with the last chunk only, and never from an app without sessions:
    // a new phone must not replace a full Drive backup with an empty one.
    await post({ ops, ...(last && settings.bak !== false && DB.sessions.length && { backup }) });
    DB.queue = DB.queue.filter(id => !ids.includes(id) || again.has(id));
    DB.settings.lastSync = Date.now(); DB.settings.err = ''; if (last) DB.settings.unsynced = false;
  } catch (e) { DB.settings.err = String(e.message || e); if (force) throw e; }
  finally { flushing = false; persist(); }
  if (DB.queue.length && !DB.settings.err) return flush(force); // next chunk
}
addEventListener('online', () => flush());
const syncStat = () => {
  const s = DB.settings;
  return !s.url ? 'Not connected'
    : (s.lastSync ? 'Last synced ' + new Date(s.lastSync).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Not synced yet') +
    (DB.queue.length ? ` · ${DB.queue.length} waiting` : '') + (s.err ? ` · last error: ${s.err}` : '');
};

/* ---------- actions ---------- */
const exI = t => +t.closest('.ex').dataset.i;
// Add a routine's exercises to the open session, each prefilled from the last time it was done.
const loadIds = ids => { for (const id of ids) if (exById(id) && !cur.exercises.some(e => e.exId === id)) cur.exercises.push(entry(id, cur)); };
const A = {
  tab(t) { tab = t.dataset.tab; sp = ''; render(); scrollTo(0, 0); },
  sp(t) { if (t.dataset.p) t.classList.add('hit'); go(t.dataset.p, !t.dataset.p); },
  new() {
    if (cur) return; // a double tap on + must not start two sessions
    const s = { id: uid('s'), app: true, draft: true, date: ymd(), start: hm(), end: '', location: topGym(), with: '', follow: false, tags: [], note: '', water: '', bodyweight: null, exercises: [] };
    DB.sessions.push(s); cur = s; dirty = true; wiz = 0; renderWiz(); showEd();
  },
  pickTime(t) {
    const k = t.dataset.k, [h, m] = (cur[k] || (k === 'end' ? plus90(cur.start || hm()) : hm())).split(':').map(Number);
    wheel(k === 'end' ? 'Clock out' : 'Clock in', [{ items: range(0, 23).map(pad), at: h }, { items: range(0, 59).map(pad), at: m }], v => setWhen(k, v ? pad(v[0]) + ':' + pad(v[1]) : ''), k === 'end');
  },
  pickDate() {
    const [y, m, d] = cur.date.split('-').map(Number), y0 = Math.min(y, 2025), ys = range(y0, new Date().getFullYear() + 1); // from the session's own year, so an older date is not moved
    wheel('Date', [{ items: range(1, 31), at: d - 1 }, { items: range(0, 11).map(i => new Date(2000, i, 1).toLocaleDateString('en-GB', { month: 'short' })), at: m - 1 }, { items: ys, at: Math.max(0, y - y0) }],
      v => { const yy = ys[Math.min(v[2], ys.length - 1)], mm = Math.min(v[1], 11); setWhen('date', `${yy}-${pad(mm + 1)}-${pad(Math.min(v[0] + 1, new Date(yy, mm + 1, 0).getDate()))}`); }); // 31 Feb -> last day of Feb
  },
  wheelSet(t) { const w = t.closest('.sheet'); w.onSet(w.read()); closeSheet(w); },
  wheelClear(t) { const w = t.closest('.sheet'); w.onSet(null); closeSheet(w); },
  wizNext() { if (++wiz < STEPS.length) return renderWiz(); wiz = -1; renderEd(); $('#ed').scrollTop = 0; },
  wizBack() {
    if (wiz > 0) { wiz--; return renderWiz(); }
    A.wizCancel();
  },
  wizCancel() {
    cur.exercises = []; cur.tags = []; cur.note = ''; dirty = false; closeEd(); // cancel: nothing is kept or synced
  },
  open(t) { const s = DB.sessions.find(s => s.id === t.dataset.id); if (!s) return; $$('.sheet').forEach(closeSheet); openSes(s); },
  day(t) { sheet(`<h3>${dfmt(t.dataset.id)}</h3>` + DB.sessions.filter(s => s.date === t.dataset.id).map(row).join('')); },
  closeEd, closeSheet(t) { closeSheet(t.closest('.sheet')); },
  async delSes() { if (junk(cur) || await ask('Delete this session?', 'Delete', true)) trashCur(); },
  trash() {
    purge();
    const left = s => Math.max(1, Math.ceil(30 - (Date.now() - s.deletedAt) / 864e5));
    const w = sheet('<h3>Deleted sessions</h3><div class="tl"></div><button class="add acc" data-a="closeSheet">Done</button>');
    (w.redraw = () => $('.tl', w).innerHTML = [...DB.trash].reverse().map(s => `<div class="ses"><span class="dt"><b>${day(s.date).getDate()}</b><small>${day(s.date).toLocaleDateString('en-GB', { month: 'short' })}</small></span><span class="mid"><b>${esc(title(s))}</b><small>${s.exercises.length} exercises · ${left(s)} ${left(s) === 1 ? 'day' : 'days'} left</small></span><button class="chip sm" data-a="untrash" data-id="${esc(s.id)}">Restore</button></div>`).join('') || '<p class="empty">Empty</p>')();
  },
  untrash(t) {
    const s = DB.trash.find(x => x.id === t.dataset.id); if (!s) return;
    DB.trash = DB.trash.filter(x => x !== s); delete s.deletedAt;
    DB.sessions.push(s); sortSes(); if (s.bodyweight) setBw(s.date, s.bodyweight); if (s.app) enqueue(s.id); // puts the calendar event back
    persist(); flush(); t.closest('.sheet').redraw(); render(); toast('Session restored');
  },
  calNav(t) {
    const d = +t.dataset.d;
    if (!d) calD.setTime(Date.now());
    else if (calV === 'w') calD.setDate(calD.getDate() + 7 * d);
    else if (calV === 'y') calD.setFullYear(calD.getFullYear() + d, 0, 1);
    else calD.setMonth(calD.getMonth() + d, 1);
    $('.cal').innerHTML = calIn();
  },
  calView(t) { calV = DB.settings.calv = t.dataset.k; save(); $('.cal').innerHTML = calIn(); },
  calMonth(t) { calV = 'm'; calD.setMonth(+t.dataset.m, 1); $('.cal').innerHTML = calIn(); }, // tap a month in the year view
  quick(t) {
    const f = t.dataset.f, v = t.dataset.v, inp = $(`#ed [data-s="${f}"]`);
    if (f === 'with') { const l = cur.with.split(WITH).filter(Boolean); cur.with = (l.includes(v) ? l.filter(x => x !== v) : [...l, v]).join(', '); }
    else cur[f] = cur[f] === v ? '' : v;
    if (inp) inp.value = cur[f];
    touch(); setOpts(f); renderTags();
  },
  tag(t) {
    const n = t.dataset.t, on = !cur.tags.includes(n), ids = tagEx(n);
    cur.tags = on ? [...cur.tags, n] : cur.tags.filter(x => x !== n);
    if (on) loadIds(ids);
    else { // un-picking takes its exercises out again, except ones already edited or brought in by another pick
      const keep = new Set(cur.tags.flatMap(tagEx));
      cur.exercises = cur.exercises.filter(e => !ids.includes(e.exId) || keep.has(e.exId) || JSON.stringify(e) !== JSON.stringify(entry(e.exId, cur)));
    }
    touch(); renderTags(); renderExs();
  },
  follow() { cur.follow = !cur.follow; touch(); renderTags(); },
  loadLast(t) { const seen = new Set(); cur.exercises = DB.sessions.find(s => s.id === t.dataset.id).exercises.filter(e => !seen.has(e.exId) && seen.add(e.exId)).map(e => entry(e.exId, cur)); touch(); renderExs(); },
  addEx() { picker(id => { cur.exercises.push(entry(id, cur)); touch(); renderExs(); }, cur.exercises.map(e => e.exId)); },
  async rmEx(t) { const e = cur.exercises[exI(t)]; if (!fresh(e, cur) && !await ask(`Remove ${exById(e.exId)?.name || 'this exercise'} from this session?`, 'Remove', true)) return; cur.exercises.splice(cur.exercises.indexOf(e), 1); touch(); renderExs(); },
  addSet(t) { const s = cur.exercises[exI(t)].sets; s.push({ ...(s.at(-1) || { w: 0, r: 0 }), note: '', warm: false }); touch(); renderExs(); },
  rmSet(t) { cur.exercises[exI(t)].sets.splice(+t.closest('.set').dataset.si, 1); touch(); renderExs(); },
  warm(t) { const s = cur.exercises[exI(t)].sets[+t.closest('.set').dataset.si]; s.warm = !s.warm; touch(); renderExs(); },
  setNote(t) { const st = t.closest('.set'); if (!$('.snote', st)) st.insertAdjacentHTML('beforeend', '<input class="snote" data-f="note" placeholder="Set note">'); $('.snote', st).focus(); },
  pick(t) { closeSheet(t.closest('.sheet')); pickCb(t.dataset.id); },
  create(t) { const x = { id: uid('ex'), name: t.dataset.n, muscles: [], bw: false }; DB.exercises.push(x); closeSheet(t.closest('.sheet')); pickCb(x.id); exSheet(x); },
  editEx(t) { exSheet(exById(t.dataset.id)); },
  exMus(t) { const x = t.closest('.sheet').x, m = t.dataset.m; x.muscles = x.muscles.includes(m) ? x.muscles.filter(k => k !== m) : [...x.muscles, m]; t.classList.toggle('on'); save(); },
  newTpl() { const t = { id: uid('t'), name: '', exIds: cur ? cur.exercises.map(e => e.exId) : [] }; DB.templates.push(t); tplSheet(t, true); },
  tpls() {
    if (DB.templates.length === 1) return tplSheet(DB.templates[0]);
    sheet('<h3>Routines</h3>' + DB.templates.map(t => `<button class="ses" data-a="tplOpen" data-id="${esc(t.id)}"><span class="mid"><b>${esc(t.name)}</b><small>${t.exIds.length} exercises</small></span>${I.chev}</button>`).join(''));
  },
  newGrp() { const g = { id: uid('g'), name: '', muscles: [] }; DB.groups.push(g); grpSheet(g, true); },
  grps() { sheet('<h3>Muscle groups</h3>' + DB.groups.map(g => `<button class="ses" data-a="grpOpen" data-id="${esc(g.id)}"><span class="mid"><b>${esc(g.name)}</b><small>${g.muscles.join(', ') || 'no muscles set'}</small></span>${I.chev}</button>`).join('')); },
  grpOpen(t) { closeSheet(t.closest('.sheet')); grpSheet(DB.groups.find(x => x.id === t.dataset.id)); },
  // a muscle group is only a label (sessions keep their tags), so it goes without a question
  grpDel(t) { const w = t.closest('.sheet'); w.gone = true; closeSheet(w); },
  tplOpen(t) { closeSheet(t.closest('.sheet')); tplSheet(DB.templates.find(x => x.id === t.dataset.id)); },
  tplAdd(t) { const w = t.closest('.sheet'); picker(id => { w.t.exIds.push(id); save(); w.redraw(); }, w.t.exIds); },
  tplRm(t) { const w = t.closest('.sheet'); w.t.exIds.splice(+t.closest('.trow').dataset.i, 1); save(); w.redraw(); },
  // a new or empty routine goes without a question
  async tplDel(t) { const w = t.closest('.sheet'); if (!w.isNew && w.t.exIds.length && !await ask('Delete this routine?', 'Delete', true)) return; w.gone = true; closeSheet(w); },
  mus(t) {
    const x = $('.scroll').scrollLeft; selM = selM === t.dataset.m ? null : t.dataset.m; render(true);
    const sc = $('.scroll'), on = $('.on', sc); sc.scrollLeft = x; // keep the chip row where it was
    if (on && !t.classList.contains('chip')) sc.scrollLeft += on.getBoundingClientRect().left - sc.getBoundingClientRect().left - (sc.clientWidth - on.offsetWidth) / 2; // picked on the figure: bring its chip into view
  },
  metric(t) { (DB.settings.metrics ||= {})[t.dataset.id] = t.dataset.k; save(); t.closest('.pc').outerHTML = exCard(exById(t.dataset.id)); },
  bw() {
    const w = sheet(`<h3>Body weight</h3><label>Today, in ${U()}<input class="nm" inputmode="decimal" value="${DB.bw.at(-1) ? fw(DB.bw.at(-1).kg) : ''}"></label><button class="add acc" data-a="bwSave">Save</button>`);
    $('.nm', w).focus();
  },
  bwSave(t) { const w = t.closest('.sheet'), kg = fromU(num($('.nm', w).value)); if (kg > 0) { setBw(ymd(), kg); persist(); } closeSheet(w); render(); },
  rqAdd() {
    const text = $('#view .rq').value.trim(); if (!text) return toast('Write the request first');
    DB.requests.push({ id: uid('r'), text, at: Date.now() }); rqT = ''; DB.settings.unsynced = true; persist(); render(true); flush(); toast('Request saved');
  },
  async rqDel(t) {
    if (!await ask('Delete this request?', 'Delete', true)) return;
    DB.requests = DB.requests.filter(r => r.id !== t.dataset.id); DB.settings.unsynced = true; persist(); render(true); flush();
  },
  setv(t) { const k = t.dataset.k; DB.settings[k] = t.dataset.v; save(); render(true); },
  tg(t) { // these switches default to on
    const k = t.dataset.k; DB.settings[k] = DB.settings[k] === false;
    save(); render(true);
  },
  goal(t) { DB.settings.goal = Math.max(0, Math.min(7, (DB.settings.goal || 0) + +t.dataset.d)); save(); render(true); },
  tplEdit(t) { tplSheet(DB.templates.find(x => x.id === t.dataset.id)); },
  rename(t) {
    const w = sheet(`<h3>Rename</h3><label>Name<input class="nm" value="${esc(t.dataset.v)}" autocomplete="off"></label><button class="add acc" data-a="renameSave">Save</button>`);
    w.f = t.dataset.f; w.v = t.dataset.v;
  },
  renameSave(t) {
    const w = t.closest('.sheet'), nv = $('.nm', w).value.trim(), f = w.f, old = w.v;
    if (nv && nv !== old) {
      for (const s of [...DB.sessions, ...DB.trash]) {
        if (f === 'location') { if (s.location === old) s.location = nv; }
        else s.with = [...new Set(String(s.with || '').split(WITH).filter(Boolean).map(x => x === old ? nv : x))].join(', ');
      }
      DB.settings.unsynced = true; persist();
    }
    closeSheet(w); render(true);
  },
  exMerge(t) {
    const w = t.closest('.sheet'), x = w.x;
    picker(async id => {
      const into = exById(id);
      if (!await ask(`Merge "${x.name}" into "${into.name}"?`, 'Merge', true)) return;
      for (const s of [...DB.sessions, ...DB.trash]) {
        let one = s.exercises.find(e => e.exId === id); // a session that has both keeps one entry with all the sets
        for (const e of s.exercises.filter(e => e.exId === x.id)) {
          if (one) { one.sets.push(...e.sets); s.exercises.splice(s.exercises.indexOf(e), 1); } else { e.exId = id; one = e; }
        }
      }
      for (const tp of DB.templates) tp.exIds = [...new Set(tp.exIds.map(i => i === x.id ? id : i))];
      DB.exercises = DB.exercises.filter(e => e !== x); DB.settings.unsynced = true; persist(); closeSheet(w);
    }, [x.id]);
  },
  async exDel(t) {
    const w = t.closest('.sheet'), x = w.x, all = [...DB.sessions, ...DB.trash];
    if (all.some(s => s.exercises.some(e => e.exId === x.id && !blankEx(e)))) return toast('It has logged sets. Merge it into another exercise instead.');
    // Never logged (made by mistake, say): gone at once together with its empty entries. Only one that sits in a routine is asked about.
    if (DB.templates.some(tp => tp.exIds.includes(x.id)) && !await ask(`Delete "${x.name}"?`, 'Delete', true)) return;
    for (const s of all) s.exercises = s.exercises.filter(e => e.exId !== x.id);
    DB.exercises = DB.exercises.filter(e => e !== x); DB.templates.forEach(tp => tp.exIds = tp.exIds.filter(i => i !== x.id)); persist(); closeSheet(w);
  },
  async calPast() {
    const list = DB.sessions.filter(s => !s.app);
    if (!DB.settings.url || DB.settings.cal === false) return toast('Connect the script and turn calendar events on first');
    if (!list.length) return toast('Every session already has an event');
    if (!await ask(`Add ${list.length} past sessions to your Google Calendar? Ones you already entered there by hand will appear twice.`, 'Add')) return;
    list.forEach(s => { s.app = true; enqueue(s.id); }); persist(); render(true); toast('Sending to your calendar…'); flush();
  },
  update() {
    const c = navigator.serviceWorker?.controller; if (!c) return toast('Update check is not available here');
    toast('Checking…'); c.postMessage('check');
  },
  accent(t) { DB.settings.accent = t.dataset.c; save(); applyAccent(); $$('.sw').forEach(b => b.classList.toggle('on', b === t)); },
  async syncNow() {
    if (!DB.settings.url) return toast('Paste the script URL first');
    if (flushing) return toast('Still syncing…');
    try { await flush(true); toast(DB.sessions.length ? 'Synced and backed up' : 'Connected'); } catch (e) { toast('Failed: ' + e.message); }
    const st = $('#sstat'); if (st) st.textContent = syncStat();
  },
  async restore() {
    if (!DB.settings.url) return toast('Paste the script URL first');
    try {
      // The backup is fetched and counted first, and nothing is replaced unless it holds sessions.
      toast('Checking the backup…');
      const b = (await post({ action: 'restore' })).backup, n = arr(b?.sessions).filter(x => x && x.id != null).length;
      if (!n) throw new Error('No backup found');
      if (!await ask(`Replace everything on this phone with the Drive backup of ${n} ${n === 1 ? 'session' : 'sessions'}?`, 'Replace', true)) return;
      DB = { ...blank(), settings: { ...DB.settings, seeded: true, grp: arr(b.groups).length > 0 } }; fill(b); seedGroups(); persist(); render(); toast('Restored'); // seeded: a backup already holds the routines as the owner left them
    } catch (e) { toast('Failed: ' + e.message); }
  },
  async export() {
    const { settings, queue, ...data } = DB, f = new File([JSON.stringify(data)], `gym-backup-${ymd()}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch { } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }
  },
};
// A sheet that is sliding away takes no more taps: a double tap on a row must not act twice.
document.addEventListener('click', e => { const t = e.target.closest?.('[data-a]'); if (t && !t.closest('.sheet:not(.show)')) A[t.dataset.a]?.(t, e); });

/* ---------- boot ---------- */
document.addEventListener('gesturestart', e => e.preventDefault());
const applyAccent = () => document.documentElement.style.setProperty('--acc', ACC.includes(DB.settings.accent) ? DB.settings.accent : ACC[0]);
const purge = () => { DB.trash = DB.trash.filter(s => Date.now() - s.deletedAt < 30 * 864e5); };
applyAccent(); fill(RAW); RAW = null; purge(); seedRoutines(); seedGroups(); render(); flush();
{ const o = DB.sessions.find(s => s.id === DB.settings.open); if (o) openSes(o); } // closed or reloaded mid-session: carry on where it stopped
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker; let had = !!sw.controller, upT;
  sw.register('sw.js').catch(() => { });
  // A newer version arrived in the background: reload, unless a session or sheet is open (then it applies on the next open).
  const fresh = () => { clearTimeout(upT); upT = setTimeout(() => { if (!cur && !$('.sheet') && !rqT) { persist(); location.reload(); } }, 1500); };
  sw.addEventListener('message', e => { if (e.data === 'updated') { toast('Updating…'); fresh(); } else if (e.data === 'current') toast('You have the latest version'); else if (e.data === 'offline') toast('No connection'); });
  sw.addEventListener('controllerchange', () => { if (had) fresh(); had = true; });
}
