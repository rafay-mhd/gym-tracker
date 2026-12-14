// Headless smoke test: `node test.js`. Loads app.js against a stub DOM and checks the logic
// (prefill from latest, PRs, calendar event times, import, view rendering). It cannot check layout.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const el = () => new Proxy(function () { }, {
  get: (t, k) => k in t ? t[k] : k === 'dataset' || k === 'style' || k === 'classList' ? el() : k === Symbol.toPrimitive ? () => '' : el(),
  set: (t, k, v) => (t[k] = v, true), apply: () => el(),
});
Object.assign(global, {
  document: { querySelector: () => el(), querySelectorAll: () => [], addEventListener() { }, createElement: () => el(), body: el(), documentElement: el(), hidden: false },
  localStorage: { getItem: () => null, setItem() { } }, addEventListener() { }, requestAnimationFrame() { }, scrollTo() { }, CSS: { supports: () => true },
});
global.assert = assert; global.fs = fs;
Object.defineProperty(global, 'navigator', { value: {}, configurable: true });

const tests = `
const S = (id, date, tags, exs, extra = {}) => ({ id, date, start: null, end: null, location: 'FitX', with: '', follow: false, tags, note: '', water: '', bodyweight: null, exercises: exs, ...extra });
const E = (exId, ...sets) => ({ exId, note: 'n-' + exId + '-' + sets[0][0], bench: '6', sets: sets.map(([w, r, warm]) => ({ w, r, note: '', warm: !!warm })) });
const n = merge({
  exercises: [{ id: 'dips', name: 'Dips', muscles: ['chest', 'triceps', 'bogus'], bw: true }, { id: 'row', name: 'Row', muscles: ['back'], bw: false }],
  templates: [{ id: 't1', name: 'Upper 2', exIds: ['dips', 'row'] }],
  sessions: [
    S('a', '2026-11-01', ['Upper 2'], [E('dips', [5, 8]), E('row', [50, 8, true], [60, 7])]),
    S('b', '2026-11-10', ['Legs'], [E('dips', [10, 8], [12.5, 6])], { bodyweight: 80 }),   // dips PR on a leg day
    S('c', '2026-11-20', ['Upper 2'], [E('row', [60, 8])]),                                   // dips removed that day
    { id: 'bad', date: 'nope', location: 'Putzbrunn', tags: null, exercises: [{ exId: 'row', sets: [{ w: '12,5', r: '8/9' }] }, null] },
  ],
});
assert.equal(n, 4);
assert.deepEqual(exById('dips').muscles, ['chest', 'triceps']);            // unknown muscle dropped
const bad = DB.sessions.find(s => s.id === 'bad');
assert.deepEqual(bad.exercises[0].sets[0], { w: 12.5, r: 8, note: '', warm: false });  // coerced
assert.equal(bad.location, 'FitX Neuperlach');                              // same gym under another name
DB.sessions = DB.sessions.filter(s => s !== bad);
assert.equal(DB.bw.at(-1).kg, 80);
// Upper / Legs / Full Body become routines, filled from the latest session with that name (once).
assert.deepEqual(DB.templates.map(x => x.name), ['Upper', 'Legs', 'Full Body', 'Upper 2']);
const U2 = DB.templates[3];
assert.deepEqual(DB.templates[1].exIds, ['dips']); assert.deepEqual(DB.templates[0].exIds, []);
DB.templates.splice(1, 1); seedRoutines(); assert.equal(DB.templates.length, 3);   // a deleted default stays deleted

// New Upper 2 session: template list is used (dips is back), values come from the LATEST time each was done.
A.new(); assert.equal(wiz, 0); const s = cur; s.date = '2026-11-30';
assert.equal(s.location, 'FitX');                                          // default gym = most used one
setWhen('end', '20:15'); assert.ok(F.when().includes('20:15')); setWhen('end', ''); assert.ok(F.when().includes('field ph'));
A.quick({ dataset: { f: 'location', v: 'Other' } }); A.quick({ dataset: { f: 'with', v: 'Max' } }); A.quick({ dataset: { f: 'with', v: 'Izy' } }); A.quick({ dataset: { f: 'with', v: 'Max' } });
assert.ok(s.location === 'Other' && s.with === 'Izy');
A.wizNext(); A.wizNext(); A.wizNext();
A.tag({ dataset: { t: 'Upper 2' } });
assert.deepEqual(s.exercises.map(e => e.exId), ['dips', 'row']);
assert.deepEqual(s.exercises[0].sets.map(x => x.w), [10, 12.5]);          // from the leg day, not the older upper day
assert.equal(s.exercises[0].note, 'n-dips-10');
assert.equal(s.exercises[1].sets[0].w, 60);
assert.deepEqual(U2.exIds, ['dips', 'row']);                              // template untouched
A.wizNext(); assert.equal(wiz, -1);                                        // last step opens the full editor

// PRs: compared with earlier sessions only.
const b = best('dips', s);
assert.deepEqual(b, { w: 12.5, r: 6 });
assert.ok(!isPR({ w: 12.5, r: 6 }, b) && isPR({ w: 12.5, r: 7 }, b) && isPR({ w: 15, r: 1 }, b) && !isPR({ w: 15, r: 5, warm: true }, b));

// Calendar event: default out = in + 1.5 h, and an out time past midnight lands on the next day.
s.start = '17:00'; s.end = '';
let ev = eventOf(s); assert.equal((new Date(ev.end) - new Date(ev.start)) / 6e4, 90);
s.start = '23:30'; s.end = '00:45';
ev = eventOf(s); assert.equal((new Date(ev.end) - new Date(ev.start)) / 6e4, 75);
assert.equal(ev.title, 'Gym · Upper 2');
assert.ok(ev.description.includes('Dips: 10×8, 12,5×6'));

// Removing an exercise in the session does not edit the routine; closing keeps the session.
s.exercises.splice(0, 1); closeEd();
assert.ok(DB.sessions.includes(s) && U2.exIds.length === 2);
// An untouched new session is discarded on close.
A.new(); const empty = cur; closeEd(); assert.ok(!DB.sessions.includes(empty));
A.new(); const cancelled = cur; A.tag({ dataset: { t: 'Upper 2' } }); A.wizBack(); assert.ok(!DB.sessions.includes(cancelled) && !DB.queue.length); // Cancel on step 1
A.new(); const later = cur; A.wizNext(); A.wizNext(); A.wizCancel(); assert.ok(!DB.sessions.includes(later) && !DB.queue.length); // Cancel on step 3

// Deleting moves a session to the 30-day bin; restore brings it back; old entries are purged.
openSes(s); trashCur();
assert.ok(!DB.sessions.includes(s) && DB.trash.includes(s) && cur === null);
A.untrash({ dataset: { id: s.id }, closest: () => ({ redraw() { } }) });
assert.ok(DB.sessions.includes(s) && !DB.trash.length && !('deletedAt' in s));
DB.trash.push({ id: 'old', deletedAt: Date.now() - 31 * 864e5 }, { id: 'recent', deletedAt: Date.now() - 29 * 864e5 }); purge();
assert.deepEqual(DB.trash.map(x => x.id), ['recent']); DB.trash = [];

// Home calendar: week / month / year views, each with a gym-day count.
calD.setFullYear(2026, 10, 30);
calV = 'm'; assert.ok(cal().includes('November 2026') && cal().includes('4 gym days'));
calV = 'w'; assert.ok(cal().includes('30 Nov – 6 Dec 2026') && cal().includes('1 gym day<'));
calV = 'y'; assert.ok(cal().includes('<b>2026</b>') && cal().includes('4 gym days') && cal().includes('Nov: 4 gym days'));
A.calMonth({ dataset: { m: '1' } }); assert.ok(calV === 'm' && cal().includes('February 2026') && cal().includes('0 gym days'));
A.calNav({ dataset: { d: '-1' } }); assert.ok(cal().includes('January 2026') && cal().includes('This month')); calV = 'm';

// Style classes must not collide: the sliding page layer once shared the name of the dashed buttons and broke them all.
{ const css = fs.readFileSync('style.css', 'utf8'); assert.ok(!css.split('}').some(r => r.trim().split(',').some(x => x.trim().split('{')[0] === '.ghost')) && css.includes('.add.ghost{') && css.includes('.chip.ghost{')); }

// Change requests are stored locally and flagged for the next backup.
const q0 = document.querySelector;
document.querySelector = () => ({ value: '  drag is broken  ', classList: { toggle() { }, add() { }, remove() { } }, set innerHTML(v) { }, set oninput(v) { }, set onchange(v) { }, textContent: '' });
A.rqAdd(); assert.ok(DB.requests.length === 1 && DB.requests[0].text === 'drag is broken' && DB.settings.unsynced);
sp = 'requests'; assert.ok(settings().includes('drag is broken') && !/claude|(?<![a-z])ai(?![a-z])/i.test(Object.keys(SP).map(k => SP[k](DB.settings)).join('')));
document.querySelector = q0;

// Progress series and every view render without throwing.
assert.deepEqual(series('dips', 'w').pts.map(p => p.y), [5, 12.5]);
assert.equal(series('row', '1rm').pts[0].y, 60 * (1 + 7 / 30));            // warm-up ignored
// The chart toggle is per exercise: switching Row to Est. 1RM leaves Dips on top weight.
DB.settings.metrics = { row: '1rm' };
assert.ok(exCard(exById('row')).includes('class="on" data-a="metric" data-id="row" data-k="1rm"') && exCard(exById('dips')).includes('class="on" data-a="metric" data-id="dips" data-k="w"'));
selM = 'back'; assert.ok(!progress().includes('Tap a muscle'));
for (const t of ['home', 'log', 'progress', 'settings']) { tab = t; render(); }
for (const k of Object.keys(SP)) { sp = k; render(); }                     // every settings page renders
sp = 'data'; assert.ok(settings().includes('Deleted sessions') && !home().includes('data-a="settings"'));
// Units: stored in kg, shown in lb. Weekly goal shows on Home. PR badges can be switched off.
DB.settings.unit = 'lb'; assert.equal(fw(100), '220,46'); assert.ok(Math.abs(fromU(220.462) - 100) < 1e-9); DB.settings.unit = 'kg';
DB.settings.goal = 4; assert.ok(home().includes('/ 4')); DB.settings.goal = 0;
DB.settings.pr = false; assert.ok(!isPR({ w: 999, r: 9 }, { w: 1, r: 1 })); DB.settings.pr = true;
// Calendar title styles, and renaming a gym across sessions.
DB.settings.title = 'b'; assert.equal(eventOf(s).title, 'Upper 2 @ Other'); DB.settings.title = 'c'; assert.equal(eventOf(s).title, 'Gym'); delete DB.settings.title;
A.renameSave({ closest: () => ({ f: 'location', v: 'FitX', querySelector: () => ({ value: ' Home Gym ' }), classList: { remove() { } }, remove() { } }) });
assert.ok(DB.sessions.some(x => x.location === 'Home Gym') && !DB.sessions.some(x => x.location === 'FitX'));
selM = 'back'; assert.ok(progress().includes('Row'));
assert.ok(body().includes('class="m has on" data-a="mus" data-m="back"') && MUS.every(m => BODY.some(p => p[0] === m))); // every muscle is tappable on the figure
assert.ok(home().includes('data-a="open"') && log().includes('Upper 2') && log().includes('November 2026</span><span>4 sessions'));

// ----- findings of the December 2026 test round -----
// Done never deletes an older session, even when emptied by hand; a new one holding only a body weight is kept too.
openSes(s); const keepEx = s.exercises, keepTags = s.tags; s.exercises = []; s.tags = []; s.note = ''; closeEd();
assert.ok(DB.sessions.includes(s)); s.exercises = keepEx; s.tags = keepTags;
A.new(); const bwOnly = cur; A.new(); assert.equal(cur, bwOnly);          // a double tap on + starts one session
assert.equal(DB.settings.open, bwOnly.id);                                 // remembered for a relaunch mid-session
cur.bodyweight = 79; closeEd();
assert.ok(DB.sessions.includes(bwOnly) && DB.bw.some(x => x.kg === 79) && !('draft' in bwOnly) && !('open' in DB.settings));
openSes(bwOnly); trashCur(); assert.ok(!DB.bw.some(x => x.kg === 79) && DB.trash.includes(bwOnly)); DB.trash = [];
// Un-picking a routine takes its untouched exercises out again; an edited one stays.
A.new(); const un = cur; A.tag({ dataset: { t: 'Upper 2' } }); assert.equal(un.exercises.length, 2);
un.exercises[1].sets[0].r = 99; A.tag({ dataset: { t: 'Upper 2' } });
assert.deepEqual(un.exercises.map(e => e.exId), ['row']); A.wizBack(); assert.ok(!DB.sessions.includes(un));
// Import and restore go through fill(): broken items are coerced or skipped, nothing throws, markup cannot run.
const before = DB.sessions.length;
assert.equal(merge({ sessions: 'x', bw: [{ date: null, kg: 'x' }, null], exercises: [{ id: 7 }, 5], templates: [{ id: 'tx' }, { id: 'u2', name: 'Upper 2', exIds: ['zzz'] }],
  trash: [{ id: 'gone', deletedAt: 'x', exercises: [{ exId: 'row', sets: [null] }] }], requests: [{ id: 'r9', text: 3 }] }), 0);
assert.ok(DB.sessions.length === before && exById('7').name === 'Unnamed' && !DB.templates.some(t => t.id === 'tx' || t.id === 'u2') && DB.trash[0].id === 'gone' && DB.requests.some(r => r.text === '3'));
assert.ok(!DB.bw.some(x => !x.date || !(x.kg > 0)));
assert.equal(merge({ sessions: [{ id: '"><img src=x onerror=alert(1)>', start: '<b>', end: 5, with: ['A', 'B'], exercises: 3 }, { id: 'gone' }] }), 1); // a binned id is not brought back
const evil = DB.sessions.find(x => x.id.includes('img'));
assert.ok(evil.start === '' && evil.end === '' && evil.with === 'A,B' && !row(evil).includes('<img') && !log().includes('<img'));
openSes(evil); closeEd();                                                  // opens without throwing
DB.sessions = DB.sessions.filter(x => x !== evil); DB.trash = []; DB.requests = DB.requests.filter(r => r.id !== 'r9'); DB.exercises = DB.exercises.filter(x => x.id !== '7');
// A fresh install has empty default routines: importing fills them instead of adding a second copy.
DB.templates.push({ id: 'te', name: 'Empty', exIds: [] }); fill({ templates: [{ id: 'other', name: 'Empty', exIds: ['row'] }] });
assert.deepEqual(DB.templates.at(-1), { id: 'te', name: 'Empty', exIds: ['row'] }); DB.templates.pop();
// In lb, a weight typed back as shown is not a PR.
assert.ok(!isPR({ w: 60.00127, r: 8 }, { w: 60, r: 8 }) && isPR({ w: 60.00127, r: 9 }, { w: 60, r: 8 }) && isPR({ w: 60.01, r: 1 }, { w: 60, r: 8 }));
// A day with two sessions opens a list from the month grid.
calV = 'm'; calD.setFullYear(2026, 10, 30); DB.sessions.push(clean({ id: 'twin', date: '2026-11-30', tags: ['Arms'] })); sortSes();
assert.ok(cal().includes('data-a="day" data-id="2026-11-30"')); DB.sessions = DB.sessions.filter(x => x.id !== 'twin');
// A weight chart leaves out a day done without added weight instead of plotting 0.
DB.sessions.push(clean({ id: 'nw', date: '2026-11-25', exercises: [{ exId: 'dips', sets: [{ w: 0, r: 12 }] }] })); sortSes();
assert.deepEqual(series('dips', 'w').pts.map(p => p.y), [5, 12.5]); DB.sessions = DB.sessions.filter(x => x.id !== 'nw');
// Entries nobody would miss go at once, with no question and no bin: a session just started with nothing typed,
// an exercise still exactly as prefilled. Anything typed into, and any older session, still asks and goes to the bin.
A.new(); const jn = cur; A.tag({ dataset: { t: 'Upper 2' } }); assert.ok(junk(jn) && fresh(jn.exercises[0], jn) && !junk(s));
A.rmEx({ closest: () => ({ dataset: { i: '0' } }) }); assert.equal(jn.exercises.length, 1);  // untouched: removed without the question
jn.exercises[0].sets[0].r = 77; assert.ok(!junk(jn) && !fresh(jn.exercises[0], jn));
jn.exercises = [entry('row', jn)]; A.delSes();
assert.ok(cur === null && !DB.sessions.includes(jn) && !DB.trash.includes(jn));

// Muscle groups: the starting list; picking one brings in the routine exercises that work it, un-picking takes them out.
assert.deepEqual(DB.groups.map(g => g.name), GRP0); assert.ok(!grp('Arms') && grp('Forearms'));
A.new(); const mg = cur; A.tag({ dataset: { t: 'Triceps' } }); assert.deepEqual(mg.exercises.map(e => e.exId), ['dips']);
A.tag({ dataset: { t: 'Back' } }); A.tag({ dataset: { t: 'Triceps' } }); assert.deepEqual(mg.exercises.map(e => e.exId), ['row']);
A.wizCancel();
// Imported groups are matched by name and checked; a deleted starting group stays deleted.
fill({ groups: [{ id: 'gx', name: 'chest', muscles: ['chest'] }, { id: 'gy', name: 'Neck', muscles: ['neck', 'back'] }] });
assert.equal(DB.groups.length, GRP0.length + 1); assert.deepEqual(grp('Neck').muscles, ['back']);
DB.groups = DB.groups.filter(g => g.name !== 'Calves'); seedGroups(); assert.ok(!grp('Calves'));

if (fs.existsSync('private/import.json')) {                                // real notes, when present
  DB = blank(); const k = merge(JSON.parse(fs.readFileSync('private/import.json', 'utf8')));
  for (const s of DB.sessions) for (const e of s.exercises) assert.ok(exById(e.exId), 'unknown exercise ' + e.exId);
  for (const m of MUS) { selM = m; progress(); } home(); log();
  DB.sessions.forEach(s => { openSes(s); eventOf(s); }); cur = null;
  console.log('real import ok:', k, 'sessions,', DB.exercises.length, 'exercises,', DB.templates.length, 'routines');
}
(async () => {
  // Sync: an app without sessions never sends a backup (it would replace the Drive copy with nothing),
  // and with several chunks of calendar events the backup rides on the last one only.
  let sent = [];
  globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body)); return { json: async () => ({ ok: true, backup: { sessions: [null] } }) }; };
  const full = DB; DB = blank(); DB.settings.url = 'x';
  await flush(true); assert.ok(sent.length === 1 && !('backup' in sent[0]));
  DB = full; DB.settings.url = 'x'; DB.queue = Array.from({ length: 25 }, (_, i) => 'q' + i); sent = [];
  await flush(true);
  assert.ok(sent.length === 2 && sent[0].ops.length === 20 && !sent[0].backup && sent[1].backup.sessions.length === DB.sessions.length && !DB.queue.length && !DB.settings.unsynced);
  // Restore: a backup without usable sessions is refused and the phone keeps its data.
  const n0 = DB.sessions.length; await A.restore(); assert.ok(n0 > 0 && DB.sessions.length === n0);
  console.log('all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
`;
vm.runInThisContext(fs.readFileSync(__dirname + '/body.js', 'utf8') + fs.readFileSync(__dirname + '/app.js', 'utf8') + tests, { filename: 'app.js' });
