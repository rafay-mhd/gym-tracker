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
var CALENDAR_ID = ''; // leave empty for your main calendar, or paste a calendar ID

function doGet() {
  return out({ ok: true, message: 'Gym tracker script is running.' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var req = JSON.parse(e.postData.contents);
    if (req.action === 'restore') return out({ ok: true, backup: readBackup() });

    var cal = CALENDAR_ID ? CalendarApp.getCalendarById(CALENDAR_ID) : CalendarApp.getDefaultCalendar();
    var props = PropertiesService.getScriptProperties();
    (req.ops || []).forEach(function (o) {
      var key = 'ev_' + o.id, evId = props.getProperty(key), ev = null;
      if (evId) { try { ev = cal.getEventById(evId); } catch (err) { ev = null; } }
      if (o.op === 'delete') {
        if (ev) { try { ev.deleteEvent(); } catch (err) { /* already gone */ } }
        props.deleteProperty(key);
        return;
      }
      var start = new Date(o.start), end = new Date(o.end);
      if (isNaN(start) || isNaN(end) || end <= start) throw new Error('Bad time for session ' + o.id);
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
