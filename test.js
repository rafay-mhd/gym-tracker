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
    { id: 'bad', date: 'nope', tags: null, exercises: [{ exId: 'row', sets: [{ w: '12,5', r: '8/9' }] }, null] },
  ],
});
assert.equal(n, 4);
assert.deepEqual(exById('dips').muscles, ['chest', 'triceps']);            // unknown muscle dropped
const bad = DB.sessions.find(s => s.id === 'bad');
assert.deepEqual(bad.exercises[0].sets[0], { w: 12.5, r: 8, note: '', warm: false });  // coerced
DB.sessions = DB.sessions.filter(s => s !== bad);
assert.equal(DB.bw.at(-1).kg, 80);
// Upper / Legs / Full Body become routines, filled from the latest session with that name (once).
assert.deepEqual(DB.templates.map(x => x.name), ['Upper', 'Legs', 'Full Body', 'Upper 2']);
const U2 = DB.templates[3];
assert.deepEqual(DB.templates[1].exIds, ['dips']); assert.deepEqual(DB.templates[0].exIds, []);
DB.templates.splice(1, 1); seedRoutines(); assert.equal(DB.templates.length, 3);   // a deleted default stays deleted

// New Upper 2 session: template list is used (dips is back), values come from the LATEST time each was done.
A.new(); assert.equal(wiz, 0); const s = cur; s.date = '2026-11-30';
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

// Deleting moves a session to the 30-day bin; restore brings it back; old entries are purged.
openSes(s); trashCur();
assert.ok(!DB.sessions.includes(s) && DB.trash.includes(s) && cur === null);
A.untrash({ dataset: { id: s.id }, closest: () => ({ redraw() { } }) });
assert.ok(DB.sessions.includes(s) && !DB.trash.length && !('deletedAt' in s));
DB.trash.push({ id: 'old', deletedAt: Date.now() - 31 * 864e5 }, { id: 'recent', deletedAt: Date.now() - 29 * 864e5 }); purge();
assert.deepEqual(DB.trash.map(x => x.id), ['recent']); DB.trash = [];

// Progress series and every view render without throwing.
metric = 'w'; assert.deepEqual(series('dips').pts.map(p => p.y), [5, 12.5]);
metric = '1rm'; assert.equal(series('row').pts[0].y, 60 * (1 + 7 / 30));  // warm-up ignored
for (const t of ['home', 'log', 'progress', 'settings']) { tab = t; render(); }
assert.ok(settings().includes('Deleted sessions') && !home().includes('data-a="settings"'));
selM = 'back'; assert.ok(progress().includes('Row'));
assert.ok(body().includes('class="m has on" data-a="mus" data-m="back"') && MUS.every(m => BODY.some(p => p[0] === m))); // every muscle is tappable on the figure
assert.ok(home().includes('data-a="open"') && log().includes('Upper 2'));

if (fs.existsSync('private/import.json')) {                                // real notes, when present
  DB = blank(); const k = merge(JSON.parse(fs.readFileSync('private/import.json', 'utf8')));
  for (const s of DB.sessions) for (const e of s.exercises) assert.ok(exById(e.exId), 'unknown exercise ' + e.exId);
  for (const m of MUS) { selM = m; progress(); } home(); log();
  DB.sessions.forEach(s => { openSes(s); eventOf(s); }); cur = null;
  console.log('real import ok:', k, 'sessions,', DB.exercises.length, 'exercises,', DB.templates.length, 'routines');
}
console.log('all checks passed');
`;
vm.runInThisContext(fs.readFileSync(__dirname + '/body.js', 'utf8') + fs.readFileSync(__dirname + '/app.js', 'utf8') + tests, { filename: 'app.js' });
