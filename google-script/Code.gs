/**
 * Gym tracker companion script.
 * Runs under YOUR Google account. The app posts each saved session here; this script
 * creates/updates/deletes the matching Google Calendar event and keeps a backup file in Drive.
 *
 * Setup (once):
 *  1. script.google.com -> New project -> paste this file over Code.gs -> Save.
 *  2. Deploy -> New deployment -> type "Web app" -> Execute as: Me -> Who has access: Anyone -> Deploy.
 *  3. Approve the Calendar and Drive permissions when asked.
 *  4. Copy the Web app URL (ends in /exec) into the app: Home -> settings icon -> Google script URL.
 * Treat that URL like a password: anyone who has it can add gym events to your calendar.
 */
var BACKUP_NAME = 'gym-tracker-backup.json';
var CALENDAR_ID = ''; // leave empty for your main calendar, or paste a calendar ID

function doGet() {
  return out({ ok: true, message: 'Gym tracker script is running.' });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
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
    lock.releaseLock();
  }
}

function backupFile() {
  var it = DriveApp.getFilesByName(BACKUP_NAME);
  return it.hasNext() ? it.next() : null;
}
function writeBackup(data) {
  var text = JSON.stringify(data), f = backupFile();
  if (f) f.setContent(text); else DriveApp.createFile(BACKUP_NAME, text, 'application/json');
}
function readBackup() {
  var f = backupFile();
  return f ? JSON.parse(f.getBlob().getDataAsString()) : null;
}
function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
