/**
 * Gym tracker companion script.
 * Runs under YOUR Google account. The app posts each saved session here; this script
 * creates/updates/deletes the matching Google Calendar event and keeps a backup file in Drive.
 *
 * Setup (once):
 *  1. script.google.com -> New project -> paste this file over Code.gs -> Save.
 *  2. Deploy -> New deployment -> type "Web app" -> Execute as: Me -> Who has access: Anyone -> Deploy.
 *  3. Approve the Calendar and Drive permissions when asked.
 *  4. Copy the Web app URL (ends in /exec) into the app: Settings -> Google sync -> Google script URL.
 * Treat that URL like a password: anyone who has it can add gym events to your calendar and read the backup.
 * After changing this file: Deploy -> Manage deployments -> edit -> Version: New version -> Deploy (the URL stays the same).
 */
var BACKUP_NAME = 'gym-tracker-backup.json';
var PREVIOUS_NAME = 'gym-tracker-backup-previous.json';
// Gym events go into your calendar with this name (your main calendar if none has it).
var CALENDAR_NAME = 'Sport';
// Shown when the script URL is opened in a browser, to check which version is deployed.
var SCRIPT_VERSION = '2026-12-14';

function gymCalendar() {
  // Matched loosely (case, spaces), so a stray space in the calendar's name still finds it.
  var want = CALENDAR_NAME.trim().toLowerCase();
  var hit = CalendarApp.getAllCalendars().filter(function (c) { return c.getName().trim().toLowerCase() === want; })[0];
  return hit || CalendarApp.getDefaultCalendar();
}
// Events made before the calendar was switched live in the main calendar, so look there too.
function findEvent(cal, evId) {
  if (!evId) return null;
  var cals = [cal, CalendarApp.getDefaultCalendar()];
  for (var i = 0; i < cals.length; i++) {
    try { var ev = cals[i].getEventById(evId); if (ev) return ev; } catch (err) { /* not in this calendar */ }
  }
  return null;
}

function doGet() {
  return out({ ok: true, message: 'Gym tracker script is running.', version: SCRIPT_VERSION, calendar: gymCalendar().getName() });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var req = JSON.parse(e.postData.contents);
    if (req.action === 'restore') return out({ ok: true, backup: readBackup() });

    var cal = gymCalendar();
    var props = PropertiesService.getScriptProperties();
    (req.ops || []).forEach(function (o) {
      var key = 'ev_' + o.id, evId = props.getProperty(key), ev = null;
      ev = findEvent(cal, evId);
      if (o.op === 'delete') {
        if (ev) { try { ev.deleteEvent(); } catch (err) { /* already gone */ } }
        props.deleteProperty(key);
        return;
      }
      var start = new Date(o.start), end = new Date(o.end);
      if (isNaN(start) || isNaN(end) || end <= start) throw new Error('Bad time for session ' + o.id);
      // An event still in the old calendar is replaced by a new one in the gym calendar.
      if (ev && ev.getOriginalCalendarId() !== cal.getId()) { try { ev.deleteEvent(); } catch (err) { /* already gone */ } ev = null; }
      if (ev) {
        ev.setTitle(String(o.title)); ev.setTime(start, end);
        ev.setLocation(String(o.location || '')); ev.setDescription(String(o.description || ''));
      } else {
        ev = cal.createEvent(String(o.title), start, end, { location: String(o.location || ''), description: String(o.description || '') });
        props.setProperty(key, ev.getId());
      }
    });
    if (req.backup) writeBackup(req.backup);
    return out({ ok: true, done: (req.ops || []).length });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (err) { /* the lock was never taken */ }
  }
}

// Run once from the editor (pick moveOldEvents, then Run): moves the gym events already made into the gym calendar.
// If it stops at the time limit, run it again; events already moved are skipped.
function moveOldEvents() {
  var cal = gymCalendar(), props = PropertiesService.getScriptProperties(), all = props.getProperties(), moved = 0;
  Object.keys(all).forEach(function (key) {
    if (key.indexOf('ev_') !== 0) return;
    var ev = findEvent(cal, all[key]);
    if (!ev || ev.getOriginalCalendarId() === cal.getId()) return;
    var copy = cal.createEvent(ev.getTitle(), ev.getStartTime(), ev.getEndTime(), { location: ev.getLocation(), description: ev.getDescription() });
    props.setProperty(key, copy.getId());
    ev.deleteEvent();
    moved++;
  });
  Logger.log(moved + ' events moved to ' + cal.getName());
}

function fileNamed(name) {
  var it = DriveApp.getFilesByName(name);
  while (it.hasNext()) { var f = it.next(); if (!f.isTrashed()) return f; } // a file in the Drive bin does not count
  return null;
}
function backupFile() { return fileNamed(BACKUP_NAME); }
function setFile(name, text) {
  var f = fileNamed(name);
  if (f) f.setContent(text); else DriveApp.createFile(name, text, 'application/json');
}
function writeBackup(data) {
  var f = backupFile();
  // A backup with fewer sessions than the one in Drive (a new phone, a mistake) does not erase it:
  // the old one is kept beside it as gym-tracker-backup-previous.json.
  if (f) {
    try {
      var old = f.getBlob().getDataAsString();
      if ((JSON.parse(old).sessions || []).length > (data.sessions || []).length) setFile(PREVIOUS_NAME, old);
    } catch (err) { /* an unreadable old backup is simply replaced */ }
  }
  setFile(BACKUP_NAME, JSON.stringify(data));
}
function readBackup() {
  var f = backupFile();
  return f ? JSON.parse(f.getBlob().getDataAsString()) : null;
}
function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
