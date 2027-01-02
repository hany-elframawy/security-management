/* HRE Solutions · Security Management
   One clock for the whole system.

   Records are stored in UTC. Every screen, print and export shows them in the
   site's own time, Africa/Cairo, with the offset stated, so one record reads
   the same for everyone wherever it is opened and whatever the device clock
   says. Egypt moves between UTC+2 and UTC+3, so the offset is read from the
   moment being printed, never fixed.

   Calendar days (a deadline, a shift date, an expiry) are days, not moments:
   they are printed as they are stored and never shifted by a timezone. */
(function () {
  /* One place that holds the little message line under a save. Every screen
     writes its own; none of them survives a move to another screen, so a
     message about the last thing saved is never left hanging over a new page.
     This file loads before every other module, so each of them can register. */
  window.SMAO_NOTICES = {
    clearers: [],
    onClear: function (fn) { if (typeof fn === 'function') this.clearers.push(fn); },
    clear: function () {
      this.clearers.forEach(function (fn) { try { fn(); } catch (e) {} });
    }
  };
  window.addEventListener('hashchange', function () {
    if (window.SMAO_NOTICES) window.SMAO_NOTICES.clear();
  });

  'use strict';

  var TZ = 'Africa/Cairo';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WEEKDAY = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
  var DAY_NUM = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  var partsFmt = null;
  function formatter() {
    if (!partsFmt) {
      partsFmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: TZ, hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short'
      });
    }
    return partsFmt;
  }

  /* The wall clock in Cairo for one moment. */
  function parts(v) {
    var d = (v instanceof Date) ? v : new Date(v);
    if (!d || isNaN(d.getTime())) return null;
    var out = { date: d };
    formatter().formatToParts(d).forEach(function (p) {
      if (p.type === 'year') out.y = +p.value;
      else if (p.type === 'month') out.m = +p.value;
      else if (p.type === 'day') out.d = +p.value;
      else if (p.type === 'hour') out.h = +p.value;
      else if (p.type === 'minute') out.mi = +p.value;
      else if (p.type === 'second') out.s = +p.value;
      else if (p.type === 'weekday') out.wd = p.value;
    });
    out.dayKey = out.y + '-' + pad(out.m) + '-' + pad(out.d);
    out.dow = DAY_NUM[out.wd];
    return out;
  }

  var offFmt = null;
  /* The offset in force at that moment, written UTC+2 or UTC+3. */
  function offsetLabel(v) {
    var d = (v instanceof Date) ? v : new Date(v);
    if (!d || isNaN(d.getTime())) return '';
    if (!offFmt) offFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, timeZoneName: 'shortOffset' });
    var name = '';
    offFmt.formatToParts(d).forEach(function (p) { if (p.type === 'timeZoneName') name = p.value; });
    var m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(name || '');
    if (!m) return name || 'UTC';
    return 'UTC' + m[1] + m[2] + (m[3] && m[3] !== '00' ? ':' + m[3] : '');
  }

  /* A plain calendar day, stored as YYYY-MM-DD, is a day and not a moment. */
  function isDay(v) { return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()); }

  function dayParts(dayKey) {
    var p = String(dayKey).slice(0, 10).split('-');
    var y = +p[0], m = +p[1], d = +p[2];
    if (!y || !m || !d) return null;
    return { y: y, m: m, d: d, dayKey: String(dayKey).slice(0, 10) };
  }

  function fmtDate(v) {
    if (v === null || v === undefined || v === '') return '—';
    if (isDay(v)) {
      var p = dayParts(v);
      return p ? pad(p.d) + ' ' + MONTHS[p.m - 1] + ' ' + p.y : '—';
    }
    var q = parts(v);
    return q ? pad(q.d) + ' ' + MONTHS[q.m - 1] + ' ' + q.y : '—';
  }

  /* A moment: date, 24-hour time and the offset in force. */
  function fmtStamp(v) {
    if (v === null || v === undefined || v === '') return '—';
    if (isDay(v)) return fmtDate(v);
    var q = parts(v);
    if (!q) return '—';
    return pad(q.d) + ' ' + MONTHS[q.m - 1] + ' ' + q.y + ', ' + pad(q.h) + ':' + pad(q.mi) +
      ' (' + offsetLabel(q.date) + ')';
  }

  function fmtTime(v) {
    var q = parts(v);
    return q ? pad(q.h) + ':' + pad(q.mi) : '—';
  }

  /* Friday, 01 Jan 2027 */
  function fmtDayName(dayKey) {
    var p = dayParts(dayKey);
    if (!p) return '—';
    var wd = new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay();
    var names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return names[wd] + ', ' + pad(p.d) + ' ' + MONTHS[p.m - 1] + ' ' + p.y;
  }

  function today() {
    var q = parts(new Date());
    return q ? q.dayKey : '';
  }

  function addDays(dayKey, n) {
    var p = dayParts(dayKey);
    if (!p) return '';
    var d = new Date(Date.UTC(p.y, p.m - 1, p.d));
    d.setUTCDate(d.getUTCDate() + (n || 0));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  function dayDiff(from, to) {
    var a = dayParts(from), b = dayParts(to);
    if (!a || !b) return 0;
    return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  }

  function monthKey(v) {
    if (isDay(v)) return String(v).slice(0, 7);
    var q = parts(v);
    return q ? q.y + '-' + pad(q.m) : '';
  }

  function yearOf(v) {
    if (isDay(v)) return String(v).slice(0, 4);
    var q = parts(v);
    return q ? String(q.y) : '';
  }

  var SHIFTS = [
    { code: 'AM', name: 'Morning', start: '07:00', end: '15:00' },
    { code: 'PM', name: 'Evening', start: '15:00', end: '23:00' },
    { code: 'NIGHT', name: 'Overnight', start: '23:00', end: '07:00' }
  ];

  /* The shift on duty now, read on the site's clock, and the day that shift
     belongs to: the operational day runs 07:00 to 07:00, so the overnight
     shift belongs to the day whose morning handover opened it. */
  function shiftNow(v) {
    var q = parts(v || new Date());
    if (!q) return { shift: SHIFTS[0], day: today() };
    var h = q.h;
    if (h >= 7 && h < 15) return { shift: SHIFTS[0], day: q.dayKey };
    if (h >= 15 && h < 23) return { shift: SHIFTS[1], day: q.dayKey };
    if (h >= 23) return { shift: SHIFTS[2], day: q.dayKey };
    return { shift: SHIFTS[2], day: addDays(q.dayKey, -1) };
  }

  function shiftByCode(code) {
    for (var i = 0; i < SHIFTS.length; i++) if (SHIFTS[i].code === code) return SHIFTS[i];
    return SHIFTS[0];
  }

  window.SMAO_CLOCK = {
    TZ: TZ,
    SHIFTS: SHIFTS,
    parts: parts,
    offsetLabel: offsetLabel,
    fmtDate: fmtDate,
    fmtStamp: fmtStamp,
    fmtTime: fmtTime,
    fmtDayName: fmtDayName,
    today: today,
    addDays: addDays,
    dayDiff: dayDiff,
    monthKey: monthKey,
    yearOf: yearOf,
    shiftNow: shiftNow,
    shiftByCode: shiftByCode,
    /* a fresh UTC stamp for a write: storage stays in UTC */
    stampUTC: function () { return new Date().toISOString(); }
  };
})();
