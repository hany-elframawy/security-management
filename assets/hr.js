/* HRE Solutions · Security and Risk Management System
   Attendance — a proposal for the client to judge.

   Nothing here is agreed yet: the layout, the codes and the totals are a first
   proposal, built so he can look at a month and at a year and tell us what to
   change. The people are sample rows until the Manpower register is filled. */
(function () {
  'use strict';

  /* Eighty people, the size the register will carry. The names are sample rows
     so the sheet can be judged at real size; the Security Manager heads the list. */
  var FIRST = ['Hassan','Omar','Youssef','Karim','Tarek','Ahmed','Mahmoud','Sherif','Mostafa','Nadia',
               'Khaled','Amr','Sami','Waleed','Hany','Ayman','Hesham','Nabil','Fady','Rami'];
  var MIDDLE = ['Ali','Said','Kamal','Adel','Sami','Sobhy','Refaat','Fouad','Ibrahim','Hassan',
                'Nasser','Farid','Zaki','Hamdy','Anwar','Galal','Maged','Rashad','Tawfik','Bakr'];
  var FAMILY = ['Al Amri','Fahmy','Nabil','Hassan','Mostafa','Rashad','Saleh','Kamal','Ibrahim','Fouad',
                'El Sayed','Abdel Aziz','Mansour','Zaki','Hegazy','Shaker','Ramzy','Salem','Fathy','Othman'];
  var ROLES = ['Shift supervisor','Security officer','Gate controller','Control room operator','Patrol officer','Store keeper'];

  var PEOPLE = (function () {
    var out = [{ sn: 1, name: 'Hassan', middle: 'Ali', family: 'Al Amri', role: 'Security Manager', code: 'EMP-1001' }];
    for (var i = 2; i <= 80; i++) {
      out.push({
        sn: i,
        name: FIRST[(i * 7) % FIRST.length],
        middle: MIDDLE[(i * 3) % MIDDLE.length],
        family: FAMILY[(i * 11) % FAMILY.length],
        role: ROLES[(i * 5) % ROLES.length],
        code: 'EMP-' + (1000 + i)
      });
    }
    return out;
  })();

  /* The codes he named: duty, off, leave, sick, late, absent.
     Each one has its own colour, and every code gets its own total column. */
  var CODES = [
    { code: 'D', label: 'Duty', cls: 'p' },
    { code: 'O', label: 'Off', cls: 'o' },
    { code: 'L', label: 'Leave', cls: 'l' },
    { code: 'S', label: 'Sick', cls: 's' },
    { code: 'PH', label: 'Public holiday', cls: 'ph' },
    { code: 'COD', label: 'Military service reserve call', cls: 'cod' },
    { code: 'A', label: 'Absent', cls: 'a' }
  ];
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  /* The year the attendance sheet is showing. It follows the calendar unless
     the route names another year, so the sheet does not stop at 2026. */
  var YEAR = Number(window.SMAO_CLOCK.today().slice(0, 4));
  var attState = { q: '', role: '', site: '', page: 0, size: 25 };
  var HOURS_PER_DAY = 8;

  /* A fixed, repeatable pattern per person and day: same sheet every time it
     opens, so the proposal can be judged rather than re-rolled. */
  function dayCode(personIndex, month, day) {
    var seed = (personIndex + 1) * 37 + (month + 1) * 11 + day * 7;
    var r = seed % 100;
    var weekday = new Date(YEAR, month, day).getDay(); /* 0 Sun … 6 Sat */
    if (weekday === 5) return 'O';      /* Friday: off */
    if (r < 4) return 'A';              /* absent */
    if (r < 9) return 'L';              /* leave */
    if (r < 12) return 'S';             /* sick */
    if (r < 17) return 'PH';            /* public holiday */
    if (r < 21) return 'COD';           /* military service reserve call */
    return 'D';                         /* duty */
  }

  function daysInMonth(month) { return new Date(YEAR, month + 1, 0).getDate(); }

  function monthRows(month) {
    return STAFF.map(function (p, i) {
      var days = daysInMonth(month), cells = [], meta = [], t = { D: 0, O: 0, L: 0, S: 0, PH: 0, COD: 0, A: 0 };
      for (var d = 1; d <= days; d++) {
        if (!onRoll(p, month, d)) { cells.push(''); meta.push(null); continue; }
        /* A day saved in the database wins over the built-in sheet. */
        var key = p.code + '|' + dayKey(month, d);
        var saved = (window.SMAO && window.SMAO.db && window.SMAO.db.att) ? window.SMAO.db.att[key] : null;
        var m = (window.SMAO && window.SMAO.db && window.SMAO.db.attMeta) ? window.SMAO.db.attMeta[key] : null;
        if (!saved) { cells.push(''); meta.push(null); continue; }
        cells.push(saved); meta.push(m || { source: 'manual' }); t[saved] = (t[saved] || 0) + 1;
      }
      var hours = t.D * HOURS_PER_DAY;
      return { person: p, cells: cells, meta: meta, totals: t, hours: hours };
    });
  }

  function monthTotals(month) {
    var rows = monthRows(month);
    var sum = { D: 0, O: 0, L: 0, S: 0, PH: 0, COD: 0, A: 0, hours: 0 };
    rows.forEach(function (r) {
      sum.D += r.totals.D; sum.O += r.totals.O; sum.L += r.totals.L;
      sum.S += r.totals.S; sum.PH += r.totals.PH; sum.COD += r.totals.COD; sum.A += r.totals.A; sum.hours += r.hours;
    });
    return sum;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function head(eyebrow, title, lede) {
    return '<div class="page-head"><div><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + esc(title) + '</h1>' +
      '<p class="lede">' + lede + '</p></div></div>';
  }

  function monthTabs(current) {
    return '<div class="att-months no-print">' + MONTHS.map(function (m, i) {
      return '<a class="att-mtab' + (i === current ? ' on' : '') + '" href="#/attendance/' + YEAR + '/' + (i + 1) + '">' + m.slice(0, 3) + '</a>';
    }).join('') + '<a class="att-mtab year" href="#/attendance/' + YEAR + '">Whole year</a></div>';
  }

  function legend() {
    return '<div class="att-legend">' + CODES.map(function (c) {
      return '<span class="att-lg"><span class="att-code ' + c.cls + '">' + c.code + '</span>' + c.label + '</span>';
    }).join('') + '<span class="att-lg muted">Hours count ' + HOURS_PER_DAY + ' a duty day.</span></div>';
  }

  function attFiltered(month) {
    var q = attState.q.trim().toLowerCase();
    var last = daysInMonth(month);
    return monthRows(month).filter(function (r) {
      if (r.person.resigned && dayKey(month, 1) >= r.person.resigned) return false;  /* resigned before the month began */
      if (attState.role && r.person.role !== attState.role) return false;
      if (attState.site && (r.person.site || 'National Sky') !== attState.site) return false;
      if (!q) return true;
      return [r.person.name, r.person.middle, r.person.family, r.person.code, r.person.role].join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }

  function viewMonth(month) {
    var idx = Math.max(0, Math.min(11, month - 1));
    var days = daysInMonth(idx), all = attFiltered(idx), tot = monthTotals(idx);
    var pages = Math.max(1, Math.ceil(all.length / attState.size));
    if (attState.page >= pages) attState.page = pages - 1;
    if (attState.page < 0) attState.page = 0;
    var rows = all.slice(attState.page * attState.size, (attState.page + 1) * attState.size);
    var roles = PEOPLE.map(function (p) { return p.role; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
    var sites = PEOPLE.map(function (p) { return p.site || 'National Sky'; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
    var dayHead = '';
    for (var d = 1; d <= days; d++) {
      var wd = new Date(YEAR, idx, d).getDay();
      dayHead += '<th class="att-day' + (wd === 5 ? ' wk' : '') + '">' + d + '</th>';
    }
    /* how many people carry each code on each day, counted from the cells */
    var daily = CODES.map(function (c) {
      var per = [];
      for (var d = 0; d < days; d++) {
        per.push(all.reduce(function (n, r) { return n + (r.cells[d] === c.code ? 1 : 0); }, 0));
      }
      return { code: c, per: per };
    });
    var foot = daily.map(function (row) {
      return '<tr class="att-countrow"><td class="att-sn"><span class="att-code ' + row.code.cls + '">' + row.code.code + '</span></td>' +
        '<td class="att-countlabel">' + esc(row.code.label) + '</td>' +
        row.per.map(function (n) { return '<td class="att-cell att-count' + (n ? ' on ' + row.code.cls : '') + '">' + (n || '') + '</td>'; }).join('') +
        '<td colspan="7" class="att-countspacer"></td></tr>';
    }).join('');

    var canEdit = canEditAttendance();
    var body = rows.map(function (r) {
      var cells = r.cells.map(function (c, di) {
        var day = di + 1;
        var m = r.meta ? r.meta[di] : null;
        var fromRoster = !!(m && m.source === 'roster');
        var stale = !!(m && m.stale);
        var cls = 'att-cell ' + (c ? c.toLowerCase() : 'gone') +
          (fromRoster ? ' from-roster' : '') + (stale ? ' is-stale' : '');
        var tip = m
          ? (fromRoster ? 'Rostered on the ' + (m.shift || '') + ' shift, ' + (stale ? 'changed after approval, not reflected yet' : 'approved') : 'Entered by hand')
          : '';
        if (canEdit) {
          return '<td class="' + cls + ' editable" data-kaction="att-cell" data-person="' + esc(r.person.code) + '"' +
            ' data-day="' + esc(dayKey(idx, day)) + '" role="button" tabindex="0" title="' +
            esc((c ? 'Change ' : 'Set ') + r.person.name + ' on ' + day + (tip ? ' · ' + tip : '')) + '">' + (c || '') + '</td>';
        }
        return '<td class="' + cls + '"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + (c || '') + '</td>';
      }).join('');
      return '<tr><td class="att-sn">' + r.person.sn + '</td>' +
        '<td class="att-name"><strong>' + esc(r.person.name + ' ' + r.person.family) + '</strong>' +
        (r.person.sample ? ' <span class="chip sample">sample</span>' : '') +
        '<div class="small muted">' + esc(r.person.role) + ' · ' + esc(r.person.code) + '</div></td>' +
        cells +
        '<td class="att-tot d">' + r.totals.D + '</td><td class="att-tot o">' + r.totals.O + '</td>' +
        '<td class="att-tot l">' + r.totals.L + '</td><td class="att-tot s">' + r.totals.S + '</td>' +
        '<td class="att-tot ph">' + r.totals.PH + '</td><td class="att-tot cod">' + r.totals.COD + '</td><td class="att-tot a">' + r.totals.A + '</td>' +
        '<td class="att-tot"><strong>' + r.hours + '</strong></td></tr>';
    }).join('');

    var fromRoster = 0, staleDays = [];
    rows.forEach(function (r) {
      (r.meta || []).forEach(function (m, di) {
        if (!m) return;
        if (m.source === 'roster') fromRoster += 1;
        if (m.stale) {
          var d = String(di + 1);
          if (staleDays.indexOf(d) < 0) staleDays.push(d);
        }
      });
    });
    var rosterNote = (fromRoster || staleDays.length)
      ? '<div class="notice ' + (staleDays.length ? 'warn' : 'info') + ' no-print" hidden>' +
          '<div><strong>' + fromRoster + (fromRoster === 1 ? ' day' : ' days') + ' written by an approved roster</strong>' +
          '<p>' + (staleDays.length
            ? 'The roster changed after approval on ' + staleDays.length + ' day' + (staleDays.length === 1 ? '' : 's') +
              ' (' + staleDays.slice(0, 8).map(function (d) { return MONTHS[idx].slice(0, 3) + ' ' + d; }).join(', ') +
              (staleDays.length > 8 ? '…' : '') + '). Those days are marked in the sheet and are not reflected until the shift is approved again.'
            : 'A cell with a dot came from the approved roster; a cell without one was entered by hand.') +
          '</p></div></div>'
      : '';
    return head('Attendance · ' + YEAR, MONTHS[idx],
        'One sheet for the month, one row for each person on site: a code in every day, then the totals at the end of the month. ' +
        'This is a proposal, so tell us what to keep and what to change.') +
      '<div class="actions k-topact no-print"><a class="btn btn-ghost" href="#/attendance/' + YEAR + '">Whole year</a>' +
        '<button class="btn btn-accent" data-action="print">Print this month</button>' +
        '<button class="btn" data-kaction="att-word" data-month="' + idx + '">Download the month as a document</button>' +
        (sampleCount() ? '<span class="chip pending">Sample team · ' + sampleCount() + ' people</span>'
                       : (liveRegister() ? '<span class="chip ok">Live register</span>' : '<span class="chip pending">Sample rows</span>')) + '</div>' +
      monthTabs(idx) + legend() + rosterNote + sampleNote('register') +
      (canEditAttendance()
        ? '<p class="small muted no-print" style="margin:-4px 0 10px" hidden>Click any day to change its code. Every change is saved to the database straight away.</p>'
        : (liveRegister() ? '' : '<p class="small muted no-print" style="margin:-4px 0 10px" hidden>This is the sample sheet, so the days cannot be changed. Add people to the manpower register and the sheet becomes editable.</p>')) +
      '<div class="k-tools no-print">' +
        '<input class="inp" id="a-q" type="search" placeholder="Search name, code or role" aria-label="Search the sheet" value="' + esc(attState.q) + '">' +
        '<select class="inp" id="a-role" aria-label="Filter by role"><option value="">All roles</option>' +
          roles.map(function (r) { return '<option value="' + esc(r) + '"' + (attState.role === r ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select>' +
        '<select class="inp" id="a-site" aria-label="Filter by zone"><option value="">All zones</option>' +
          sites.map(function (r) { return '<option value="' + esc(r) + '"' + (attState.site === r ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') + '</select>' +
        '<span class="small muted">' + all.length + ' of ' + STAFF.length + ' people</span>' +
      '</div>' +
      '<section class="card"><div class="table-wrap"><table class="data att-table"><thead><tr>' +
        '<th class="att-sn">SN</th><th class="att-name">Name</th>' + dayHead +
        '<th class="att-tot d">D</th><th class="att-tot o">O</th><th class="att-tot l">L</th><th class="att-tot s">S</th>' +
        '<th class="att-tot ph">PH</th><th class="att-tot cod">COD</th><th class="att-tot a">A</th><th class="att-tot">Hours</th>' +
      '</tr></thead><tbody>' + body +
      '<tr class="att-sumrow"><td></td><td><strong>All staff</strong></td><td colspan="' + days + '" class="muted small">' +
        days + ' days in ' + MONTHS[idx] + '</td>' +
        '<td class="att-tot d">' + tot.D + '</td><td class="att-tot o">' + tot.O + '</td><td class="att-tot l">' + tot.L + '</td>' +
        '<td class="att-tot s">' + tot.S + '</td><td class="att-tot ph">' + tot.PH + '</td><td class="att-tot cod">' + tot.COD + '</td><td class="att-tot a">' + tot.A + '</td>' +
        '<td class="att-tot"><strong>' + tot.hours + '</strong></td></tr>' +
      '</tbody><tfoot>' + foot + '</tfoot></table></div></section>' +
      '<div class="att-pager no-print"><button class="btn btn-sm" data-kaction="att-page" data-dir="-1"' + (attState.page === 0 ? ' disabled' : '') + '>Previous</button>' +
        '<span>Showing ' + (all.length ? (attState.page * attState.size + 1) : 0) + '–' + Math.min(all.length, (attState.page + 1) * attState.size) + ' of ' + all.length + '</span>' +
        '<button class="btn btn-sm" data-kaction="att-page" data-dir="1"' + (attState.page >= pages - 1 ? ' disabled' : '') + '>Next</button></div>' +
      '';
  }

  function viewYear() {
    var rows = MONTHS.map(function (name, i) {
      var t = monthTotals(i), days = daysInMonth(i);
      return '<tr><td><a href="#/attendance/' + YEAR + '/' + (i + 1) + '"><strong>' + name + '</strong></a></td>' +
        '<td class="num muted">' + days + '</td>' +
        '<td class="num">' + t.D + '</td><td class="num">' + t.O + '</td><td class="num">' + t.L + '</td>' +
        '<td class="num">' + t.S + '</td><td class="num">' + t.PH + '</td><td class="num">' + t.COD + '</td><td class="num">' + t.A + '</td>' +
        '<td class="num"><strong>' + t.hours + '</strong></td></tr>';
    }).join('');

    var year = { duty: 0, off: 0, leave: 0, sick: 0, holiday: 0, cod: 0, absent: 0, hours: 0 };
    for (var i = 0; i < 12; i++) {
      var t = monthTotals(i);
      year.duty += t.D; year.off += t.O; year.leave += t.L;
      year.sick += t.S; year.holiday += t.PH; year.cod += t.COD; year.absent += t.A; year.hours += t.hours;
    }

    var marked = year.duty + year.off + year.leave + year.sick + year.holiday + year.cod + year.absent;
    return head('Attendance · ' + YEAR, 'The year, month by month', '') +
      '<div class="actions k-topact no-print"><a class="btn btn-ghost" href="#/attendance/' + YEAR + '/1">Open January</a>' +
        '<button class="btn btn-accent" data-action="print">Print the year</button>' +
        '<button class="btn" data-kaction="att-year-word">Download the year as a document</button>' +
        (sampleCount() ? '<span class="chip pending">Sample team · ' + sampleCount() + ' people</span>'
                       : (liveRegister() ? '<span class="chip ok">Live register</span>' : '<span class="chip pending">Sample rows</span>')) + '</div>' +
      monthTabs(-1) + sampleNote('register') +
      '<section class="card"><div class="card-head"><div><h2>' + YEAR + '</h2>' +
        '<div class="sub">' + STAFF.length + ' people · 12 months</div></div></div>' +
        (marked ? '<div class="table-wrap"><table class="data"><thead><tr><th>Month</th><th class="num">Days</th>' +
        '<th class="num">Duty</th><th class="num">Off</th><th class="num">Leave</th><th class="num">Sick</th>' +
        '<th class="num">Public holiday</th><th class="num">COD</th><th class="num">Absent</th><th class="num">Hours</th></tr></thead><tbody>' + rows +
        '<tr class="k-total"><td><strong>Year</strong></td><td class="num">365</td>' +
        '<td class="num">' + year.duty + '</td><td class="num">' + year.off + '</td><td class="num">' + year.leave + '</td>' +
        '<td class="num">' + year.sick + '</td><td class="num">' + year.holiday + '</td><td class="num">' + year.cod + '</td><td class="num">' + year.absent + '</td>' +
        '<td class="num"><strong>' + year.hours + '</strong></td></tr>' +
        '</tbody></table></div>'
         : '<div class="k-empty"><p><strong>Nothing is marked yet.</strong></p>' +
           '<p class="small muted" hidden>Approving a roster fills its shift, and anything you mark on a month shows here.</p></div>') +
      '</section>';
  }

  /* ---------------------------------------------------------------- Manpower
     The people on site: SN, Name, Middle Name, Family name, role, Employee Code.
     Kept apart from Users & accounts, which holds the logins. */
  var STAFF = PEOPLE.map(function (p) {
    return { sn: p.sn, name: p.name, middle: p.middle, family: p.family, role: p.role, code: p.code,
             site: 'National Sky', resigned: null };
  });
  /* Two of the eighty sample people carry a leaving date, so the turnover block
     has something to show before real records exist. Replace them with real
     resignations; the arithmetic is the same either way. */
  STAFF[13].resigned = '2026-09-15';
  STAFF[41].resigned = '2026-11-20';

  /* The register lives in the database. When it holds people they replace the
     sample rows entirely; while it is empty the sample rows stay, still marked
     as samples, so the sheets are not blank before the first person is added. */
  function syncFromDb() {
    var db = window.SMAO && window.SMAO.db;
    if (!db || !db.people) return false;
    if (staffState.preview) return false;   /* the sample sheet is on screen on purpose */
    STAFF.length = 0;
    db.people.forEach(function (r) {
      STAFF.push({
        sn: r.sn || (STAFF.length + 1),
        name: r.first_name || '', middle: r.middle_name || '', family: r.family_name || '',
        role: r.role || '', code: r.code, site: r.site || 'National Sky',
        shift: r.shift_code || '', hire: r.hire_date || '', contact: r.contact || '', original: r.original_code || '',
        status: r.status || (r.resigned_on ? 'resigned' : 'active'),
        resigned: r.resigned_on || null, sample: !!r.is_sample
      });
    });
    return true;
  }
  function liveRegister() {
    var db = window.SMAO && window.SMAO.db;
    /* The register is live whenever the database answers, even with nobody in it. */
    return !!(db && db.people && !staffState.preview);
  }
  function nextEmployeeCode() {
    var top = 1000;
    STAFF.forEach(function (p) {
      var m = String(p.code || '').match(/EMP-(\d+)/);
      if (m && Number(m[1]) > top) top = Number(m[1]);
    });
    (window.SMAO && window.SMAO.db && window.SMAO.db.people ? window.SMAO.db.people : []).forEach(function (r) {
      var m = String(r.code || '').match(/EMP-(\d+)/);
      if (m && Number(m[1]) > top) top = Number(m[1]);
    });
    return 'EMP-' + (top + 1);
  }
  function canEditAttendance() {
    var s = window.SMAO && window.SMAO.auth ? window.SMAO.auth.session() : null;
    if (!s || !(s.role === 'administrator' || s.role === 'security_manager')) return false;
    /* Only a person on the register can carry attendance: the sample sheet is
       not in the database, so its cells stay read-only until real people exist. */
    return liveRegister();
  }

  /* Sample data: the client asked for the team and the attendance to be samples
     until official operation begins, so every sample row says so and can be
     removed in one step. The flag is on the row, so a real record is never
     caught by the clear. */
  function sampleCount() {
    return STAFF.filter(function (p) { return p.sample; }).length;
  }
  function sampleNote(where) {
    var n = sampleCount();
    if (!n) return '';
    var canClear = canEditAttendance() || (window.SMAO && window.SMAO.auth && window.SMAO.auth.session() &&
      window.SMAO.auth.session().role === 'administrator');
    return '<div class="notice info no-print" id="sample-note" hidden>' +
      '<div><strong>Sample data · ' + n + ' sample ' + (n === 1 ? 'person' : 'people') + ' in the ' + where + '</strong>' +
      '<p>Every one is marked (sample) in its name. They exist so the ' + where + ', the attendance and the roster can be ' +
      'worked through before official operation. When the real team arrives, clear them in one step: the sample people, their ' +
      'attendance days and their roster entries all go, and nothing real is touched.</p>' +
      (canClear ? '<p><button class="btn btn-sm" data-kaction="clear-sample">Clear sample data</button>' +
        ' <span class="small muted" hidden>Removes only rows flagged as sample.</span></p>'
        : '<p class="small muted" hidden>Only the Security Manager or the Administrator can clear it.</p>') +
      '</div></div>';
  }

  /* The little code picker that opens on a day cell. */
  function attPicker(personCode, day, current) {
    var box = document.getElementById('att-picker');
    if (box) box.remove();
    box = document.createElement('div');
    box.id = 'att-picker';
    box.className = 'att-picker';
    box.innerHTML = CODES.map(function (c) {
      return '<button type="button" class="att-pick ' + c.cls + (c.code === current ? ' is-on' : '') + '"' +
        ' data-kaction="att-set" data-person="' + esc(personCode) + '" data-day="' + esc(day) + '" data-code="' + esc(c.code) + '">' +
        '<span class="att-code ' + c.cls + '">' + esc(c.code) + '</span> ' + esc(c.label) + '</button>';
    }).join('') + '<button type="button" class="att-pick cancel" data-kaction="att-cancel">Cancel</button>';
    document.body.appendChild(box);
    return box;
  }

  function canEditManpower() {
    var s = window.SMAO && window.SMAO.auth ? window.SMAO.auth.session() : null;
    return !!(s && (s.role === 'security_manager' || s.role === 'administrator'));
  }

  function activeStaff() { return STAFF.filter(function (p) { return !p.resigned; }); }
  function archivedStaff() { return STAFF.filter(function (p) { return !!p.resigned; }); }
  function dayKey(month, day) {
    return YEAR + '-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
  }
  function onRoll(p, month, day) {
    if (!p.resigned) return true;
    return dayKey(month, day) < p.resigned;   /* gone from the resignation date onward */
  }
  var staffState = { q: '', role: '', site: '', status: '', page: 0, size: 25, preview: false };

  function fullName(p) { return [p.name, p.middle, p.family].filter(Boolean).join(' '); }

  /* The register and its archive are read a page at a time from the database,
     with the search, the title and the status done there. A register that has
     been running for years never loads whole into the browser. */
  var STAFF_PAGE = null, ARCH_PAGE = null;

  function staffStateFor(archive) {
    if (archive) {
      if (!ARCH_PAGE) {
        ARCH_PAGE = window.SMAO_PAGED.state({
          table: 'manpower_people',
          select: 'code,sn,first_name,middle_name,family_name,role,site,status,hire_date,resigned_on,shift_code,contact,original_code,is_sample',
          order: 'resigned_on.desc', search: ['first_name', 'middle_name', 'family_name', 'code', 'role'],
          filters: 'status=eq.resigned', dateCol: 'resigned_on', dateLabel: 'Left on', key: 'staff-arch'
        });
      }
      return ARCH_PAGE;
    }
    if (!STAFF_PAGE) {
      STAFF_PAGE = window.SMAO_PAGED.state({
        table: 'manpower_people',
        select: 'code,sn,first_name,middle_name,family_name,role,site,status,hire_date,resigned_on,shift_code,contact,original_code,is_sample',
        order: 'sn.asc', search: ['first_name', 'middle_name', 'family_name', 'code', 'role'],
        dateCol: 'hire_date', dateLabel: 'Hired', key: 'staff'
      });
    }
    return STAFF_PAGE;
  }

  function staffRowShape(r, i) {
    return {
      sn: r.sn || (i + 1),
      name: r.first_name || '', middle: r.middle_name || '', family: r.family_name || '',
      role: r.role || '', code: r.code, site: r.site || 'National Sky',
      shift: r.shift_code || '', hire: r.hire_date || '', contact: r.contact || '', original: r.original_code || '',
      status: r.status || (r.resigned_on ? 'resigned' : 'active'),
      resigned: r.resigned_on || null, sample: !!r.is_sample
    };
  }

  function paintStaff(archive) {
    var st = staffStateFor(archive);
    var box = document.getElementById(archive ? 'm-arch' : 'm-body');
    if (!box) return Promise.resolve();
    if (archive) {
      st.filters = 'status=eq.resigned';
    } else {
      var f = [];
      if (staffState.role) f.push('role=eq.' + encodeURIComponent(staffState.role));
      if (staffState.status) f.push('status=eq.' + encodeURIComponent(staffState.status));
      f.push('status=neq.resigned');
      st.filters = f.join('&');
      st.q = staffState.q;
    }
    box.innerHTML = '<p class="muted">Reading…</p>';
    return window.SMAO_PAGED.fetch(st).then(function () {
      var shaped = st.rows.map(staffRowShape);
      box.innerHTML = (st.error
        ? '<p style="color:#991b1b;font-size:13px">The register could not be read: ' + esc(st.error) + '</p>'
        : window.SMAO_PAGED.controls(st, {
            label: archive ? 'archived' : 'people',
            placeholder: 'Search name, employee code or title'
          }) + staffTable(shaped, archive));
      window.SMAO_PAGED.wire(box, st, function () { paintStaff(archive); });
    });
  }

  function loadStaffPages() {
    if (!window.SMAO_PAGED) return;
    window.SMAO_PAGED.css();
    paintStaff(false);
    paintStaff(true);
  }

  function staffFiltered() {
    var q = staffState.q.trim().toLowerCase();
    return STAFF.filter(function (p) {
      if (staffState.role && p.role !== staffState.role) return false;
      if (staffState.status && (p.status || 'active') !== staffState.status) return false;
      if (staffState.site && (p.site || 'National Sky') !== staffState.site) return false;
      if (!q) return true;
      return [p.name, p.middle, p.family, fullName(p), p.code, p.original, p.role, p.shift].join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }

  function staffRowsHtml(list) {
    if (!list.length) {
      return '<div class="k-empty"><p><strong>Nobody matches that search.</strong></p>' +
        '<p class="small muted" hidden>Clear the search to see the whole register.</p></div>';
    }
    return '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th class="num">SN</th><th>Name</th><th>Middle name</th><th>Family name</th><th>Title</th><th>Shift</th><th>Status</th><th>Hiring date</th><th>Original Co. Code</th><th>Employee code</th><th></th>' +
      '</tr></thead><tbody>' + list.map(function (p) {
        return '<tr><td class="num muted">' + p.sn + '</td><td><strong>' + esc(p.name) + '</strong></td>' +
          '<td>' + esc(p.middle || '—') + '</td><td>' + esc(p.family || '—') + '</td>' +
          '<td class="muted">' + esc(p.role || '—') + '</td><td class="muted">' + esc(p.shift || '—') + '</td>' +
          '<td>' + statusChip(p.status) + '</td>' +
          '<td class="muted">' + esc(p.hire || '—') + '</td><td class="mono">' + esc(p.original || '—') + '</td>' +
          '<td class="mono">' + esc(p.code) + '</td>' +
          '<td class="right"><a class="btn btn-sm btn-ghost" href="#/manpower/' + encodeURIComponent(p.code) + '">Open</a></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function staffTable(list, archived) {
    if (!list.length) {
      return '<div class="k-empty"><p><strong>' + (archived ? 'Nobody has been archived.' : 'Nobody matches that search.') + '</strong></p>' +
        '<p class="small muted">' + (archived ? 'A person moves here when they are marked resigned.' : 'Clear the search to see the whole register.') + '</p></div>';
    }
    return '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th class="num">SN</th><th>Name</th><th>Middle name</th><th>Family name</th><th>Title</th><th>Shift</th><th>Status</th><th>Hiring date</th><th>Original Co. Code</th><th>Employee code</th>' +
      (archived ? '<th>Resigned</th>' : '') + '<th></th></tr></thead><tbody>' +
      list.map(function (p) {
        return '<tr><td class="num muted">' + p.sn + '</td><td><strong>' + esc(p.name) + '</strong></td>' +
          '<td>' + esc(p.middle || '—') + '</td><td>' + esc(p.family || '—') + '</td>' +
          '<td class="muted">' + esc(p.role || '—') + '</td><td class="muted">' + esc(p.shift || '—') + '</td>' +
          '<td>' + statusChip(p.status) + '</td>' +
          '<td class="muted">' + esc(p.hire || '—') + '</td><td class="mono">' + esc(p.original || '—') + '</td>' +
          '<td class="mono">' + esc(p.code) + '</td>' +
          (archived ? '<td class="muted">' + esc(p.resigned) + '</td>' : '') +
          '<td class="right"><a class="btn btn-sm btn-ghost" href="#/manpower/' + encodeURIComponent(p.code) + '">Open</a>' +
          (archived ? ' <button class="btn btn-sm" data-kaction="staff-restore" data-code="' + esc(p.code) + '">Restore</button>' : '') +
          '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ------------------------------------------------------------- turnover
     Turnover for a month = people whose leaving date falls in that month,
     divided by the average headcount for the month: the headcount on the first
     day plus the headcount on the last day, over two. Nothing typed. */
  function monthKey(y, m) { return y + '-' + String(m + 1).padStart(2, '0'); }
  function resignedIn(y, m) {
    var k = monthKey(y, m);
    return STAFF.filter(function (p) { return p.resigned && String(p.resigned).slice(0, 7) === k; }).length;
  }
  function headcountOn(y, m, day) {
    var k = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    return STAFF.filter(function (p) { return !p.resigned || String(p.resigned) > k; }).length;
  }
  function monthTurnover(y, m) {
    var days = new Date(y, m + 1, 0).getDate();
    var start = headcountOn(y, m, 1);
    var end = headcountOn(y, m, days);
    var avg = (start + end) / 2;
    var left = resignedIn(y, m);
    var rate = avg > 0 ? (left / avg) * 100 : 0;
    return { year: y, month: m, label: MONTHS[m] + ' ' + y, left: left, start: start, end: end,
             avg: Math.round(avg * 10) / 10, rate: Math.round(rate * 10) / 10 };
  }
  function turnoverSeries(n) {
    var now = new Date();
    var out = [];
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push(monthTurnover(d.getFullYear(), d.getMonth()));
    }
    return out;
  }
  function turnoverNow() {
    var now = new Date();
    return monthTurnover(now.getFullYear(), now.getMonth());
  }
  function pct(n) { return (Math.round(n * 10) / 10).toFixed(1) + '%'; }

  function turnoverBox() {
    var t = turnoverNow();
    return '<section class="card"><div class="card-head"><div><h2>Turnover, ' + esc(t.label) + '</h2></div>' +
        '<div class="right"><span class="chip ' + (t.left ? 'info' : 'ok') + '">' + pct(t.rate) + '</span></div></div>' +
      '<div class="card-body"><p class="lede" style="margin:0" hidden>' +
        (t.left
          ? t.left + (t.left === 1 ? ' person resigned' : ' people resigned') + ' in ' + esc(t.label) + '.'
          : 'Nobody resigned in ' + esc(t.label) + ', so the rate is 0.0%.') +
      '</p></div></section>';
  }

  /* ------------------------------------------------------------- titles
     The titles are his, not the code's: he adds, renames and reorders them,
     and the hierarchy follows the order. A title that people are on cannot be
     deleted from under them. */
  function titlesList() {
    var db = window.SMAO && window.SMAO.db;
    return (db && db.titles) || [];
  }
  function titlesCard() {
    var list = titlesList();
    if (!list.length) return '';
    var counts = {};
    STAFF.forEach(function (p) { var k = String(p.role || '').toLowerCase(); counts[k] = (counts[k] || 0) + 1; });
    return '<section class="card"><div class="card-head"><div><h2>Titles</h2></div>' +
        '<div class="right"><span class="chip">' + list.length + '</span></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th class="num">Order</th><th>Title</th><th>On the chart</th><th class="num">People</th><th></th>' +
      '</tr></thead><tbody>' + list.map(function (t, i) {
        var n = counts[String(t.name).toLowerCase()] || 0;
        return '<tr><td class="num muted">' + (i + 1) + '</td>' +
          '<td><strong>' + esc(t.name) + '</strong></td>' +
          '<td class="muted">' + (t.scope === 'chain' ? 'Chain' : 'Per shift') + '</td>' +
          '<td class="num">' + n + '</td>' +
          '<td class="right">' +
            '<button class="btn btn-sm btn-ghost" data-kaction="title-up" data-id="' + esc(t.id) + '">Up</button> ' +
            '<button class="btn btn-sm btn-ghost" data-kaction="title-down" data-id="' + esc(t.id) + '">Down</button> ' +
            '<button class="btn btn-sm btn-ghost" data-kaction="title-rename" data-id="' + esc(t.id) + '" data-name="' + esc(t.name) + '">Rename</button> ' +
            '<button class="btn btn-sm" data-kaction="title-del" data-id="' + esc(t.id) + '" data-name="' + esc(t.name) + '" data-count="' + n + '">Delete</button>' +
          '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="card-body"><div class="k-actions">' +
        '<input class="inp" id="title-new" placeholder="New title" style="max-width:260px">' +
        '<button class="btn btn-accent" data-kaction="title-add">Add title</button>' +
      '</div></div></section>';
  }

  function titlesReload() {
    var db = window.SMAO && window.SMAO.db;
    var done = function () { var h = document.getElementById('view'); if (h) { var o = view(); h.innerHTML = o.html; } };
    if (db && db.loadTitles) return db.loadTitles().then(done);
    done(); return Promise.resolve();
  }
  function titleWrite(method, path, body) {
    var db = window.SMAO.db;
    return window.SMAO.auth.fresh().then(function (s2) {
      var h = db.h(s2);
      h['Content-Type'] = 'application/json';
      if (method !== 'DELETE') h.Prefer = 'return=representation';
      return window.fetch(db.url(path), { method: method, headers: h, body: body ? JSON.stringify(body) : undefined });
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused the change (' + r.status + '). ' + t.slice(0, 140)); });
      return method === 'DELETE' ? true : r.json();
    });
  }

  function viewManpower() {
    var list = staffFiltered();
    window.setTimeout(loadStaffPages, 0);
    var active = list.filter(function (p) { return (p.status || 'active') !== 'resigned'; });
    var archived = list.filter(function (p) { return (p.status || 'active') === 'resigned'; });
    var roles = STAFF.map(function (p) { return p.role; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
    if (!STAFF.length && !staffState.preview) {
      return head('Workspace', 'Project staff management', '') +
        '<div class="actions k-topact"><a class="btn btn-accent" href="#/manpower/new">New person</a>' +
          '<button class="btn btn-ghost" data-kaction="staff-preview">Show sample data</button></div>' +
        '<section class="card"><div class="card-head"><div><h2>Register</h2></div>' +
          '<div class="right"><span class="chip">0 people</span></div></div>' +
          '<div class="k-empty"><p><strong>The register is empty.</strong></p>' +
          '<p><a class="btn btn-accent" href="#/manpower/new">New person</a></p></div></section>' +
        titlesCard();
    }
    return head('Workspace', 'Project staff management', '') +
      (staffState.preview ? '<div class="notice info no-print"><div><strong>Sample data — not saved</strong>' +
        '<p>This is the built-in sample sheet, shown for a look at the layout. Nothing here is a real person and nothing can be saved from it.</p>' +
        '<p><button class="btn btn-sm" data-kaction="staff-preview">Hide sample data</button></p></div></div>' : '') +
      turnoverBox() + sampleNote('register') +
      '<div class="actions k-topact"><a class="btn btn-accent" href="#/manpower/new">New person</a>' +
        '<a class="btn btn-ghost" href="#/attendance">Attendance</a>' +
        '<button class="btn" data-action="blank-pdf" data-type="manpower">Blank form (PDF)</button>' +
        '<button class="btn btn-ghost" data-kaction="manpower-docx">Blank form (Word)</button>' +
        (liveRegister() ? '<span class="chip ok">Live register</span>' : '<span class="chip pending">Preview records · saving off</span>') + '</div>' +
      '<section class="card"><div class="card-head"><div><h2>Register</h2>' +
        '<div class="sub" hidden>Read from the database a page at a time</div></div></div>' +
        '<div class="k-tools"><input class="inp" id="m-q" type="search" placeholder="Search name, employee code or title" aria-label="Search the staff register" value="' + esc(staffState.q) + '">' +
        '<select class="inp" id="m-role" aria-label="Filter by title"><option value="">All titles</option>' +
        roles.map(function (r) { return '<option value="' + esc(r) + '"' + (staffState.role === r ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') +
        '</select>' +
        '<select class="inp" id="m-status" aria-label="Filter by status">' +
          ['', 'active', 'suspended', 'resigned'].map(function (v) {
            var label = v ? v.charAt(0).toUpperCase() + v.slice(1) : 'Any status';
            return '<option value="' + v + '"' + (staffState.status === v ? ' selected' : '') + '>' + label + '</option>';
          }).join('') +
        '</select></div>' +
        '<div id="m-body"><p class="muted">Reading the register…</p></div>' +
        '</section>' +
      '<section class="card"><div class="card-head"><div><h2>Archived</h2>' +
        '<div class="sub" hidden>Resigned · still searchable, out of the attendance sheet</div></div>' +
        '<div class="right"><span class="chip">Archive</span></div></div>' +
        '<div id="m-arch"><p class="muted">Reading the archive…</p></div>' +
        '</section>' +
      titlesCard() +
      '<section class="card"><div class="card-head"><div><h2>Bulk import</h2>' +
        '<div class="sub" hidden>Paste rows from a spreadsheet, one person per line</div></div></div>' +
        '<div class="card-body"><p class="small muted">Columns in this order, separated by a tab or a comma: ' +
        'SN, Name, Middle name, Family name, role, Employee code. A header line is skipped.</p>' +
        '<textarea class="inp" id="m-import" rows="6" placeholder="2, Omar, Said, Fahmy, Security officer, EMP-1002" style="width:100%;font-family:ui-monospace,monospace;font-size:12px"></textarea>' +
        '<div class="k-actions"><button class="btn btn-accent" data-kaction="staff-import">Add these people</button>' +
        '<span class="small muted" id="m-import-note" hidden>Nothing is imported until you press the button.</span></div></div></section>';
  }

  function viewStaff(code) {
    var p = STAFF.filter(function (x) { return x.code === code; })[0];
    if (!p) {
      return head('Project staff management', 'Person', 'That record is not in the register.') +
        '<section class="card"><div class="card-body"><p>No one with the employee code <span class="mono">' + esc(code) + '</span>.</p>' +
        '<p><a class="btn" href="#/manpower">Back to the register</a></p></div></section>';
    }
    function row(k, v, mono) { return '<tr><th scope="row">' + esc(k) + '</th><td' + (mono ? ' class="mono"' : '') + '>' + v + '</td></tr>'; }
    return head('Project staff management', fullName(p), '') +
      '<div class="actions k-topact"><a class="btn btn-ghost" href="#/manpower">Back to the register</a>' +
        '<a class="btn btn-accent" href="#/manpower/' + encodeURIComponent(p.code) + '/edit">Update</a>' +
        '<a class="btn" href="#/attendance">Open the attendance sheet</a></div>' +
      '<section class="card"><div class="card-head"><div><h2>The person</h2>' +
        '<div class="sub">' + esc(p.site) + '</div></div></div>' +
        '<div class="table-wrap"><table class="data k-fields"><tbody>' +
          row('SN', p.sn) + row('Name', esc(p.name)) + row('Middle name', esc(p.middle || '—')) +
          row('Family name', esc(p.family || '—')) + row('Title', esc(p.role || '—')) +
          row('Shift', esc(p.shift ? p.shift : 'Not on a shift')) +
          row('Hiring date', esc(p.hire || '—')) + row('Original Co. Code', esc(p.original || '—'), true) + row('Contact', esc(p.contact || '—')) +
          row('Employee code', esc(p.code), true) + row('Zone', esc(p.site)) +
          row('Status', statusChip(p.status) + (p.resigned ? ' <span class="small muted">from ' + esc(p.resigned) + '</span>' : '')) +
          row('Sign-in account', signInCell(p)) +
        '</tbody></table></div>' +
        '<div class="card-body">' + (function () {
          if (p.status === 'suspended') return '<p class="small"><strong>This person is suspended.</strong> Their sign-in is closed and nothing in the app opens for them until the status is set back to active.</p>';
          if (p.resigned) return '<p class="small muted" hidden>Resigned people keep no sign-in. If they had one, it is closed.</p>';
          return '';
        })() + '</div>' +
        '<div class="card-body">' + (p.resigned
          ? '<p class="small muted">Archived on ' + esc(p.resigned) + '. Their attendance before that date is kept, and they no longer appear in the sheet or the counts.</p>' +
            '<button class="btn" data-kaction="staff-restore" data-code="' + esc(p.code) + '">Restore to the active register</button>'
          : '<label class="f-lbl" for="m-resign">Mark as resigned, from this date</label>' +
            '<div class="k-actions" style="margin-top:6px"><input class="inp" id="m-resign" type="date" style="max-width:200px">' +
            '<button class="btn" data-kaction="staff-resign" data-code="' + esc(p.code) + '">Mark resigned</button>' +
            '<span class="small muted" hidden>They move to Archived, and leave the attendance sheet from that date.</span></div>') +
        '</div></section>';
  }

  function signInCell(p) {
    var accs = (window.SMAO && window.SMAO.accounts) ? window.SMAO.accounts() : [];
    var hit = accs.filter(function (a) { return a.personCode && a.personCode === p.code; })[0];
    if (hit) return '<span class="mono">' + esc(hit.username) + '</span> <span class="small muted">(' + esc(hit.role) + ')</span>';
    var loose = accs.filter(function (a) { return a.fromDb && !a.personCode && a.name === fullName(p); })[0];
    if (loose) return '<span class="chip pending">No account linked</span> <span class="small muted">an account named ' + esc(loose.username) + ' is not linked to this person</span>';
    return '<span class="chip pending">No account</span>';
  }

  function statusChip(status) {
    var s = status || 'active';
    if (s === 'resigned') return '<span class="chip">Resigned</span>';
    if (s === 'suspended') return '<span class="chip warn">Suspended</span>';
    return '<span class="chip ok">Active</span>';
  }

  function staffField(id, label, value) {
    return '<div class="fld"><label class="f-lbl" for="' + id + '">' + esc(label) + '</label>' +
      '<input class="inp" id="' + id + '" value="' + esc(value == null ? '' : value) + '"></div>';
  }

  /* The titles, in the order the hierarchy reads them. A person added with one
     of these lands under that title on the Hierarchy screen at once. */
  var STAFF_TITLES = ['Executive Director', 'GM Operations', 'Operations Manager',
    'Security Manager', 'Deputy Security Manager', 'Shift Supervisor', 'Security Officer'];
  function staffTitleOptions(current) {
    var out = '<option value=""' + (!current ? ' selected' : '') + '>Choose a title</option>';
    var known = false;
    STAFF_TITLES.forEach(function (t) {
      if (current && current === t) known = true;
      out += '<option value="' + esc(t) + '"' + (current === t ? ' selected' : '') + '>' + esc(t) + '</option>';
    });
    if (current && !known) out += '<option value="' + esc(current) + '" selected>' + esc(current) + '</option>';
    return out;
  }

  function viewStaffForm(code) {
    var p = code ? STAFF.filter(function (x) { return x.code === code; })[0] : null;
    var editing = !!p;
    p = p || { sn: STAFF.length + 1, name: '', middle: '', family: '', role: '', code: '' };
    return head('Project staff management', editing ? 'Update ' + fullName(p) : 'New person', '') +
      '<div class="actions k-topact"><a class="btn btn-ghost" href="' + (editing ? '#/manpower/' + encodeURIComponent(p.code) : '#/manpower') + '">Cancel</a>' +
        (canEditManpower() ? '<span class="chip ok">Saved to the database</span>' : '<span class="chip">Read only for your role</span>') + '</div>' +
      '<section class="card"><div class="card-body"><div class="grid2">' +
        staffField('ms-sn', 'SN', p.sn) +
        '<div class="fld"><label class="f-lbl" for="ms-code">Employee code</label>' +
          '<input class="inp" id="ms-code" value="' + esc(p.code || '') + '" readonly>' +
          '<p class="f-hint">' + (editing ? 'The code never changes: the attendance sheet matches the person by it.' : 'Made by the register when you save, never typed: ' + esc(nextEmployeeCode()) + '.') + '</p></div>' +
        staffField('ms-name', 'Name', p.name) + staffField('ms-middle', 'Middle name', p.middle) +
        staffField('ms-family', 'Family name', p.family) +
        '<div class="fld"><label class="f-lbl" for="ms-role">Title</label>' +
          '<select class="inp" id="ms-role">' + staffTitleOptions(p.role) + '</select></div>' +
        '<div class="fld"><label class="f-lbl" for="ms-shift">Shift</label>' +
          '<select class="inp" id="ms-shift">' +
            '<option value=""' + (!p.shift ? ' selected' : '') + '>Not on a shift</option>' +
            ['AM', 'PM', 'NIGHT', 'DAY'].map(function (c) {
              return '<option value="' + c + '"' + (p.shift === c ? ' selected' : '') + '>' + c + '</option>';
            }).join('') +
          '</select></div>' +
        staffField('ms-hire', 'Hiring date', p.hire || '') + staffField('ms-contact', 'Contact', p.contact) +
        staffField('ms-original', 'Original Co. Code', p.original || '') +
        staffField('ms-site', 'Zone', p.site) +
        '<div class="fld"><label class="f-lbl" for="ms-status">Status</label>' +
          '<select class="inp" id="ms-status">' +
            ['active', 'suspended', 'resigned'].map(function (v) {
              var cur = (p.status || (p.resigned ? 'resigned' : 'active'));
              return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + v.charAt(0).toUpperCase() + v.slice(1) + '</option>';
            }).join('') +
          '</select></div>' +
        staffField('ms-resigned', 'Leaving date', p.resigned || '') +
      '</div>' +
      '<div class="k-actions">' + (canEditManpower()
        ? '<button class="btn btn-accent" data-kaction="staff-save" data-code="' + esc(p.code) + '">' +
          (editing ? 'Save changes' : 'Add to the register') + '</button>'
        : '<button class="btn btn-accent" disabled aria-disabled="true">Your role cannot change the register</button>') +
        '<span class="small muted" hidden>A person is written to the database, so the attendance sheet and the turnover figures read the same record.</span></div>' +
      '</div></section>';
  }

  function readStaff() {
    function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
    return { sn: parseInt(v('ms-sn'), 10) || ((window.SMAO && window.SMAO.db && window.SMAO.db.people ? window.SMAO.db.people.length : STAFF.length) + 1), name: v('ms-name'), middle: v('ms-middle'),
             family: v('ms-family'), role: v('ms-role'), code: v('ms-code'), site: v('ms-site') || 'National Sky',
             shift: v('ms-shift'), hire: v('ms-hire') || null, contact: v('ms-contact') || null,
             original: v('ms-original') || null, status: v('ms-status') || 'active',
             resigned: v('ms-resigned') || null };
  }

  var booted = false;
  function bind() {
    if (booted) return;
    booted = true;
    document.addEventListener('input', function (e) {
      if (e.target.id === 'm-q') { staffState.q = e.target.value; if (STAFF_PAGE) STAFF_PAGE.page = 0; paintStaff(false); return; }
      if (e.target.id === 'a-q') {
        attState.q = e.target.value; attState.page = 0;
        var pth = (location.hash || '').replace(/^#/, '');
        var am = pth.match(/^\/attendance\/\d{4}\/(\d{1,2})$/);
        var hostA = document.getElementById('view');
        if (am && hostA) hostA.innerHTML = viewMonth(Number(am[1])).html;
      }
      if (e.target.id === 'm-q') {
        staffState.q = e.target.value;
        var body = document.getElementById('m-body');
        if (body) body.innerHTML = staffRowsHtml(staffFiltered());
      }
    });
    document.addEventListener('change', function (e) {
      if (e.target.id === 'a-role' || e.target.id === 'a-site') {
        if (e.target.id === 'a-role') attState.role = e.target.value; else attState.site = e.target.value;
        attState.page = 0;
        var pth2 = (location.hash || '').replace(/^#/, '');
        var am2 = pth2.match(/^\/attendance\/\d{4}\/(\d{1,2})$/);
        var hostB = document.getElementById('view');
        if (am2 && hostB) hostB.innerHTML = viewMonth(Number(am2[1])).html;
      }
      if (e.target.id === 'm-role') {
        staffState.role = e.target.value;
        if (STAFF_PAGE) STAFF_PAGE.page = 0;
        paintStaff(false);
      }
      if (e.target.id === 'm-status') {
        staffState.status = e.target.value;
        if (STAFF_PAGE) STAFF_PAGE.page = 0;
        paintStaff(false);
      }
    });
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-kaction]');
      if (!el) return;
      if (el.getAttribute('data-kaction') === 'title-add') {
        var nm0 = ((document.getElementById('title-new') || {}).value || '').trim();
        if (!nm0) { window.alert('Type the title first.'); return; }
        var maxSort = 0;
        titlesList().forEach(function (t) { if (Number(t.sort_order) > maxSort) maxSort = Number(t.sort_order); });
        titleWrite('POST', 'staff_titles', { name: nm0, sort_order: maxSort + 10, scope: 'shift' })
          .then(titlesReload).catch(function (e) { window.alert(e.message); });
        return;
      }
      if (el.getAttribute('data-kaction') === 'title-rename') {
        var id0 = el.getAttribute('data-id'), oldName = el.getAttribute('data-name');
        var nn = window.prompt('Rename "' + oldName + '" to:', oldName);
        if (!nn || !nn.trim() || nn.trim() === oldName) return;
        var newName = nn.trim();
        titleWrite('PATCH', 'staff_titles?id=eq.' + encodeURIComponent(id0), { name: newName })
          .then(function () {
            /* everyone on the old title moves with it, so nobody is orphaned */
            var db = window.SMAO.db;
            return window.fetch(db.url('manpower_people?role=eq.' + encodeURIComponent(oldName)), {
              method: 'PATCH', headers: (function () { var h = db.h(window.SMAO.auth.session()); h['Content-Type'] = 'application/json'; return h; })(),
              body: JSON.stringify({ role: newName })
            });
          })
          .then(function () { return window.SMAO.db.loadPeople(); })
          .then(titlesReload)
          .catch(function (e) { window.alert(e.message); });
        return;
      }
      if (el.getAttribute('data-kaction') === 'title-up' || el.getAttribute('data-kaction') === 'title-down') {
        var dir = el.getAttribute('data-kaction') === 'title-up' ? -1 : 1;
        var list0 = titlesList().slice();
        var idx = -1;
        for (var i0 = 0; i0 < list0.length; i0++) if (list0[i0].id === el.getAttribute('data-id')) idx = i0;
        var jdx = idx + dir;
        if (idx < 0 || jdx < 0 || jdx >= list0.length) return;
        var a0 = list0[idx], b0 = list0[jdx];
        titleWrite('PATCH', 'staff_titles?id=eq.' + encodeURIComponent(a0.id), { sort_order: Number(b0.sort_order) })
          .then(function () { return titleWrite('PATCH', 'staff_titles?id=eq.' + encodeURIComponent(b0.id), { sort_order: Number(a0.sort_order) }); })
          .then(titlesReload).catch(function (e) { window.alert(e.message); });
        return;
      }
      if (el.getAttribute('data-kaction') === 'title-del') {
        var used = Number(el.getAttribute('data-count') || 0);
        var nmDel = el.getAttribute('data-name');
        if (used > 0) {
          window.alert('"' + nmDel + '" is used by ' + used + (used === 1 ? ' person' : ' people') +
            ', so it cannot be deleted. Move them to another title first.');
          return;
        }
        if (!window.confirm('Delete the title "' + nmDel + '"?')) return;
        titleWrite('DELETE', 'staff_titles?id=eq.' + encodeURIComponent(el.getAttribute('data-id')))
          .then(titlesReload).catch(function (e) { window.alert(e.message); });
        return;
      }
      if (el.getAttribute('data-kaction') === 'staff-preview') {
        staffState.preview = !staffState.preview;
        if (staffState.preview) {
          STAFF.length = 0;
          PEOPLE.forEach(function (p) { STAFF.push(p); });
        } else {
          syncFromDb();
        }
        var hostP = document.getElementById('view');
        if (hostP) { var outP = view(); hostP.innerHTML = outP.html; }
        return;
      }
      if (el.getAttribute('data-kaction') === 'staff-save') {
        var data = readStaff();
        var code = el.getAttribute('data-code');
        var db = window.SMAO && window.SMAO.db;
        if (!data.name) { window.alert('The first name is needed.'); return; }
        if (data.status === 'resigned' && !data.resigned) {
          window.alert('A leaving date is needed when the status is Resigned.');
          return;
        }
        var leaving = data.status === 'resigned' ? (data.resigned || null) : null;
        var row = { first_name: data.name, middle_name: data.middle || null, family_name: data.family || null,
                    role: data.role || null, site: data.site || 'National Sky', sn: data.sn,
                    shift_code: data.shift || null, hire_date: data.hire || null, contact: data.contact || null,
                    original_code: data.original || null, status: data.status || 'active',
                    resigned_on: leaving };
        if (!canEditManpower()) { window.alert('Your role cannot change the staff register.'); return; }
        var done = function (person) {
          return (db ? db.loadPeople() : Promise.resolve()).then(function () {
            syncFromDb();
            location.hash = '#/manpower/' + ((person && person.code) || data.code);
            var host = document.getElementById('view');
            if (host) { var out = view(); host.innerHTML = out.html; }
          });
        };
        if (!db || !window.SMAO.config.db.writesEnabled) {
          /* No database in this build: keep the register in the page, as before. */
          var hit0 = code ? STAFF.filter(function (x) { return x.code === code; })[0] : null;
          if (hit0) { hit0.name = data.name; hit0.middle = data.middle; hit0.family = data.family; hit0.role = data.role; hit0.site = data.site; hit0.resigned = data.resigned; }
          else { data.code = data.code || nextEmployeeCode(); STAFF.push(data); }
          location.hash = '#/manpower/' + (code || data.code);
          return;
        }
        if (code) {
          db.updatePerson(code, row).then(done).catch(function (err) { window.alert(err.message); });
        } else {
          /* the code comes from the database, so two people adding a person at
             the same moment are handed two codes, not the same one */
          db.nextStaffCode().then(function (made) { row.code = made; return db.createPerson(row); })
            .then(done).catch(function (err) { window.alert(err.message); });
        }
        return;
      }
      if (el.getAttribute('data-kaction') === 'clear-sample') {
        var dbx = window.SMAO && window.SMAO.db;
        if (!dbx || !window.SMAO.config.db.writesEnabled) {
          window.alert('The sample rows live in the database, so there is nothing to clear in this build.');
          return;
        }
        if (!window.confirm('Remove every sample person, every sample attendance day and every sample roster entry? ' +
            'Real records are not touched. This cannot be undone.')) return;
        window.SMAO.auth.fresh().then(function (s2) {
          return window.fetch(dbx.url('rpc/smao_clear_sample_data'), {
            method: 'POST',
            headers: (function () { var h = dbx.h(s2); h['Content-Type'] = 'application/json'; return h; })(),
            body: '{}'
          });
        }).then(function (r) {
          if (!r.ok) return r.text().then(function (t) { throw new Error('The database refused (' + r.status + '). ' + t.slice(0, 160)); });
          return r.json();
        }).then(function (out) {
          return Promise.all([dbx.loadPeople(), dbx.loadAttendance(), dbx.loadRoster ? dbx.loadRoster() : null]);
        }).then(function () {
          syncFromDb();
          var host = document.getElementById('view');
          if (host) { var o = view(); host.innerHTML = o.html; }
          window.alert('Sample data cleared. The register, the attendance and the roster now hold only real records.');
        }).catch(function (err) { window.alert(err.message); });
        return;
      }
      if (el.getAttribute('data-kaction') === 'manpower-docx') { downloadManpowerDocx(); }
      var ka = el.getAttribute('data-kaction');
      if (ka === 'att-word') {
        var mi = Number(el.getAttribute('data-month'));
        saveWordDoc('Attendance ' + MONTHS[mi] + ' ' + YEAR, attMonthDocHtml(mi),
          'attendance-' + YEAR + '-' + String(mi + 1).padStart(2, '0') + '.doc');
        return;
      }
      if (ka === 'att-year-word') {
        saveWordDoc('Attendance ' + YEAR, attYearDocHtml(), 'attendance-' + YEAR + '.doc');
        return;
      }
      if (ka === 'att-page') {
        attState.page += Number(el.getAttribute('data-dir'));
        var path = (location.hash || '').replace(/^#/, '');
        var mm = path.match(/^\/attendance\/\d{4}\/(\d{1,2})$/);
        if (mm) { var host = document.getElementById('view'); if (host) { host.innerHTML = viewMonth(Number(mm[1])); } }
      }
      if (ka === 'att-cell') {
        var box0 = attPicker(el.getAttribute('data-person'), el.getAttribute('data-day'), el.textContent.trim());
        var rect = el.getBoundingClientRect();
        box0.style.top = (rect.bottom + window.scrollY + 4) + 'px';
        box0.style.left = Math.max(8, rect.left + window.scrollX - 70) + 'px';
        return;
      }
      if (ka === 'att-cancel') {
        var bc = document.getElementById('att-picker');
        if (bc) bc.remove();
        return;
      }
      if (ka === 'att-set') {
        var pcode = el.getAttribute('data-person'), aday = el.getAttribute('data-day'), acode = el.getAttribute('data-code');
        if (!canEditAttendance()) { window.alert('Your role cannot change attendance.'); return; }
        var adb = window.SMAO && window.SMAO.db;
        if (!adb || !window.SMAO.config.db.writesEnabled) { window.alert('Saving is switched off in this build.'); return; }
        adb.setAttendance(pcode, aday, acode).then(function () {
          var bx = document.getElementById('att-picker'); if (bx) bx.remove();
          var p2 = (location.hash || '').replace(/^#/, '');
          var m2 = p2.match(/^\/attendance\/\d{4}\/(\d{1,2})$/);
          if (m2) { var h2 = document.getElementById('view'); if (h2) h2.innerHTML = viewMonth(Number(m2[1])); }
        }).catch(function (err) { window.alert(err.message); });
        return;
      }
      if (ka === 'staff-resign') {
        var code2 = el.getAttribute('data-code');
        var when = (document.getElementById('m-resign') || {}).value || '';
        var db2 = window.SMAO && window.SMAO.db;
        if (!canEditManpower()) { window.alert('Your role cannot change the staff register.'); return; }
        if (when && db2 && window.SMAO.config.db.writesEnabled) {
          db2.updatePerson(code2, { resigned_on: when, status: 'resigned' }).then(function () { return db2.loadPeople(); })
            .then(function () { syncFromDb(); location.hash = '#/manpower/' + code2; var h = document.getElementById('view'); if (h) h.innerHTML = view().html; })
            .catch(function (err) { window.alert(err.message); });
          return;
        }
        var rec2 = STAFF.filter(function (x) { return x.code === code2; })[0];
        if (rec2 && when) {
          rec2.resigned = when;
          var hostR = document.getElementById('view');
          if (hostR) hostR.innerHTML = viewStaff(code2).html;
        }
      }
      if (ka === 'staff-restore') {
        var code3 = el.getAttribute('data-code');
        var db3 = window.SMAO && window.SMAO.db;
        if (!canEditManpower()) { window.alert('Your role cannot change the staff register.'); return; }
        if (db3 && window.SMAO.config.db.writesEnabled) {
          db3.updatePerson(code3, { resigned_on: null, status: 'active' }).then(function () { return db3.loadPeople(); })
            .then(function () { syncFromDb(); location.hash = '#/manpower/' + code3; var h3 = document.getElementById('view'); if (h3) h3.innerHTML = view().html; })
            .catch(function (err) { window.alert(err.message); });
          return;
        }
        var rec3 = STAFF.filter(function (x) { return x.code === code3; })[0];
        if (rec3) {
          rec3.resigned = null;
          var hostS = document.getElementById('view');
          if (hostS) hostS.innerHTML = viewManpower().html;
        }
      }
      if (ka === 'staff-page') {
        staffState.page += Number(el.getAttribute('data-dir'));
        var host2 = document.getElementById('view');
        if (host2) { host2.innerHTML = viewManpower().html; }
      }
      if (ka === 'staff-import') {
        var box = document.getElementById('m-import');
        var note = document.getElementById('m-import-note');
        var lines = (box ? box.value : '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
        var added = 0, skipped = 0;
        lines.forEach(function (line) {
          var parts = line.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(function (x) { return x.replace(/^"|"$/g, '').trim(); });
          if (parts.length < 6) { skipped++; return; }
          if (/^sn$/i.test(parts[0])) return;
          var rec = { sn: parseInt(parts[0], 10) || (STAFF.length + 1), name: parts[1], middle: parts[2], family: parts[3], role: parts[4], code: parts[5], site: parts[6] || 'National Sky' };
          if (!rec.name || !rec.code) { skipped++; return; }
          if (STAFF.some(function (x) { return x.code === rec.code; })) { skipped++; return; }
          STAFF.push(rec); added++;
        });
        if (box) box.value = '';
        if (note) note.textContent = added + ' added' + (skipped ? ', ' + skipped + ' skipped (missing columns or a duplicate employee code)' : '') + '.';
        var host3 = document.getElementById('view');
        if (host3) host3.innerHTML = viewManpower().html;
        var note2 = document.getElementById('m-import-note');
        if (note2) note2.textContent = added + ' added' + (skipped ? ', ' + skipped + ' skipped' : '') + '.';
      }
    });

    var st = document.createElement('style');
    st.textContent = [
      '.att-months{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}',
      '.att-mtab{padding:6px 11px;border:1px solid #e2e8f0;border-radius:7px;font-size:12.5px;color:#334155;text-decoration:none;background:#fff}',
      '.att-mtab:hover{border-color:#94a3b8}',
      '.att-mtab.on{background:#0b1220;border-color:#0b1220;color:#fff}',
      '.att-mtab.year{margin-left:auto;font-weight:600}',
      '.att-legend{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin:0 0 12px;font-size:12px;color:#475569}',
      '.att-lg{display:inline-flex;align-items:center;gap:6px}',
      '.att-code{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:5px;font-size:11px;font-weight:700}',
      '.att-code.p{background:#dcfce7;color:#166534}.att-code.a{background:#fee2e2;color:#991b1b}',
      '.att-code.o{background:#e2e8f0;color:#475569}.att-code.ph{background:#ede9fe;color:#5b21b6}',
      '.att-code.cod{background:#ccfbf1;color:#0f766e}',
      '.att-code.l{background:#dbeafe;color:#1e40af}.att-code.s{background:#fef3c7;color:#92400e}',
      '.att-code.t{background:#ffedd5;color:#9a3412}.att-code.h{background:#e2e8f0;color:#475569}',
      '.att-table{font-size:11.5px}',
      '.att-table th.att-day{text-align:center;padding:4px 2px;min-width:24px;font-size:10.5px}',
      '.att-table th.att-day.wk{background:#eef2f7}',
      '.att-cell{text-align:center;padding:3px 0;font-weight:600;font-variant-numeric:tabular-nums}',
      '.att-cell.p{color:#166534;background:#f0fdf4}.att-cell.a{color:#991b1b;background:#fef2f2}',
      '.att-cell.o{color:#475569;background:#f8fafc}.att-cell.ph{color:#5b21b6;background:#f5f3ff;font-size:10px}',
      '.att-cell.cod{color:#0f766e;background:#f0fdfa;font-size:9px}',
      '.att-cell.l{color:#1e40af;background:#eff6ff}.att-cell.s{color:#92400e;background:#fffbeb}',
      '.att-cell.t{color:#9a3412;background:#fff7ed}',
      '.att-tot{text-align:right;font-variant-numeric:tabular-nums;font-weight:600;background:#f8fafc}',
      '.att-tot.d{color:#166534}.att-tot.o{color:#64748b}.att-tot.l{color:#1e40af}',
      '.att-tot.s{color:#92400e}.att-tot.ph{color:#5b21b6}.att-tot.cod{color:#0f766e}.att-tot.a{color:#991b1b}',
      '.att-sn{width:38px;text-align:center;color:#64748b}',
      '.att-table th.att-day{position:sticky;top:0;background:#f8fafc;z-index:2}',
      '.att-table thead th{position:sticky;top:0;z-index:3}',
      '.att-name{position:sticky;left:0;background:#fff;z-index:1;box-shadow:1px 0 0 #e2e8f0}',
      '.att-sn{position:sticky;left:0;background:#fff;z-index:1}',
      '.att-table tbody tr:hover td{background:#f8fafc}',
      '.att-pager{display:flex;gap:8px;align-items:center;margin:10px 0 0;font-size:12.5px;color:#475569}',
      '.att-table tfoot tr{position:sticky;bottom:0;background:#fff;z-index:4}',
      '.att-table tfoot td{border-top:1px solid #e2e8f0}',
      '.att-countrow td{height:20px;padding:1px 0}',
      '.att-countlabel{font-size:11px;color:#475569;white-space:nowrap;position:sticky;left:38px;background:#fff;z-index:5;box-shadow:1px 0 0 #e2e8f0}',
      '.att-count{font-size:10.5px;font-weight:700;color:#cbd5e1}',
      '.att-count.on{color:#0f1a2b}',
      '.att-countspacer{background:#fff}',
      '.att-cell.gone{background:#f1f5f9}',
      '@media print{.att-table tfoot tr{position:static}}',
      '.k-tools{display:flex;flex-wrap:wrap;gap:8px;padding:12px 16px;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;align-items:center}',
      '.k-tools .inp{max-width:240px}',
      '.k-actions{display:flex;gap:12px;align-items:center;margin-top:14px;flex-wrap:wrap}',
      '.k-empty{padding:28px 16px;text-align:center}',
      '.att-name{min-width:190px}',
      '.att-sumrow td{border-top:2px solid #cbd5e1;background:#f8fafc}',
      '@media print{.att-months,.att-legend,.k-topact,.no-print{display:none!important}.att-table{font-size:8pt}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function b64Bytes(b64) {
    var bin = atob(b64), len = bin.length, out = new Uint8Array(len);
    for (var i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function saveBlob(bytes, name, type) {
    var blob = new Blob([bytes], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }
  function downloadManpowerDocx() {
    var go = function () {
      if (window.SMAO_EXPORT_DOCX_MANPOWER) saveBlob(b64Bytes(window.SMAO_EXPORT_DOCX_MANPOWER), 'manpower-form.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    };
    if (window.SMAO_EXPORT_DOCX_MANPOWER) return go();
    var sc = document.createElement('script');
    sc.src = 'forms/docx-manpower-data.js';
    sc.onload = go;
    document.head.appendChild(sc);
  }

  /* ------------------------------------------------ the document export
     The same sheet the screen shows, written as a Word file the office can
     open: the month's day-by-day grid with every person, the totals, and the
     count of each code for every day. */
  function docCss() {
    return '@page{size:A4 landscape;margin:10mm}' +
      'body{font-family:Helvetica,Arial,sans-serif;font-size:9pt;color:#0f1a2b}' +
      'h1{font-size:14pt;margin:0 0 2pt}.sub{font-size:8.5pt;color:#65758c;margin-bottom:8pt}' +
      'table{border-collapse:collapse;width:100%}' +
      'th,td{border:1px solid #94a3b8;padding:2pt 3pt;font-size:7pt;text-align:left}' +
      'th{background:#eef2f7}.num{text-align:right}.foot{margin-top:10pt;border-top:1px solid #cbd5e1;padding-top:4pt;font-size:7pt;color:#8b99ab}';
  }

  function attMonthDocHtml(idx) {
    var days = daysInMonth(idx), all = attFiltered(idx), tot = monthTotals(idx);
    var head1 = '<tr><th>SN</th><th>Name</th><th>Role</th><th>Code</th>';
    for (var d = 1; d <= days; d++) head1 += '<th>' + d + '</th>';
    head1 += '<th>D</th><th>O</th><th>L</th><th>S</th><th>PH</th><th>COD</th><th>A</th><th>Hours</th></tr>';
    var body = all.map(function (r) {
      var cells = r.cells.map(function (c) { return '<td>' + (c || '') + '</td>'; }).join('');
      return '<tr><td>' + r.person.sn + '</td><td>' + esc(r.person.name + ' ' + r.person.family) + '</td>' +
        '<td>' + esc(r.person.role) + '</td><td>' + esc(r.person.code) + '</td>' + cells +
        '<td class="num">' + r.totals.D + '</td><td class="num">' + r.totals.O + '</td><td class="num">' + r.totals.L + '</td>' +
        '<td class="num">' + r.totals.S + '</td><td class="num">' + r.totals.PH + '</td><td class="num">' + r.totals.COD + '</td>' +
        '<td class="num">' + r.totals.A + '</td><td class="num">' + r.hours + '</td></tr>';
    }).join('');
    var counts = CODES.map(function (c) {
      var per = '';
      for (var d = 0; d < days; d++) {
        per += '<td class="num">' + all.reduce(function (n, r) { return n + (r.cells[d] === c.code ? 1 : 0); }, 0) + '</td>';
      }
      return '<tr><td colspan="4">' + esc(c.code + ' · ' + c.label) + '</td>' + per + '<td colspan="8"></td></tr>';
    }).join('');
    return '<h1>Attendance · ' + MONTHS[idx] + ' ' + YEAR + '</h1>' +
      '<div class="sub">' + all.length + ' people on the sheet · ' + days + ' days · every figure added up from the month sheets, none typed</div>' +
      '<table><thead>' + head1 + '</thead><tbody>' + body +
      '<tr><td colspan="4"><strong>All staff</strong></td>' +
      '<td colspan="' + days + '">' + days + ' days in ' + MONTHS[idx] + '</td>' +
      '<td class="num">' + tot.D + '</td><td class="num">' + tot.O + '</td><td class="num">' + tot.L + '</td><td class="num">' + tot.S + '</td>' +
      '<td class="num">' + tot.PH + '</td><td class="num">' + tot.COD + '</td><td class="num">' + tot.A + '</td>' +
      '<td class="num"><strong>' + tot.hours + '</strong></td></tr>' +
      '</tbody></table>' +
      '<h2 style="font-size:10pt;margin:12pt 0 4pt">How many carry each code, day by day</h2>' +
      '<table><thead><tr><th colspan="4">Code</th>' +
      (function () { var h = ''; for (var d = 1; d <= days; d++) h += '<th>' + d + '</th>'; return h; })() +
      '</tr></thead><tbody>' + counts + '</tbody></table>' +
      '<div class="foot">HRE Solutions · Security and Risk Management System · Attendance for ' + MONTHS[idx] + ' ' + YEAR + '</div>';
  }

  function attYearDocHtml() {
    var rows = MONTHS.map(function (name, i) {
      var t = monthTotals(i);
      return '<tr><td>' + name + '</td><td class="num">' + daysInMonth(i) + '</td>' +
        '<td class="num">' + t.D + '</td><td class="num">' + t.O + '</td><td class="num">' + t.L + '</td>' +
        '<td class="num">' + t.S + '</td><td class="num">' + t.PH + '</td><td class="num">' + t.COD + '</td>' +
        '<td class="num">' + t.A + '</td><td class="num">' + t.hours + '</td></tr>';
    }).join('');
    var y = { D: 0, O: 0, L: 0, S: 0, PH: 0, COD: 0, A: 0, hours: 0 };
    for (var i = 0; i < 12; i++) {
      var t = monthTotals(i);
      y.D += t.D; y.O += t.O; y.L += t.L; y.S += t.S; y.PH += t.PH; y.COD += t.COD; y.A += t.A; y.hours += t.hours;
    }
    return '<h1>Attendance · ' + YEAR + '</h1>' +
      '<div class="sub">The year, month by month · ' + PEOPLE.length + ' people</div>' +
      '<table><thead><tr><th>Month</th><th class="num">Days</th><th class="num">Duty</th><th class="num">Off</th>' +
      '<th class="num">Leave</th><th class="num">Sick</th><th class="num">Public holiday</th><th class="num">COD</th>' +
      '<th class="num">Absent</th><th class="num">Hours</th></tr></thead><tbody>' + rows +
      '<tr><td><strong>Year</strong></td><td class="num">365</td><td class="num"><strong>' + y.D + '</strong></td>' +
      '<td class="num"><strong>' + y.O + '</strong></td><td class="num"><strong>' + y.L + '</strong></td>' +
      '<td class="num"><strong>' + y.S + '</strong></td><td class="num"><strong>' + y.PH + '</strong></td>' +
      '<td class="num"><strong>' + y.COD + '</strong></td><td class="num"><strong>' + y.A + '</strong></td>' +
      '<td class="num"><strong>' + y.hours + '</strong></td></tr></tbody></table>' +
      '<div class="foot">HRE Solutions · Security and Risk Management System · Attendance for ' + YEAR + '</div>';
  }

  function saveWordDoc(title, bodyHtml, filename) {
    var html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" ' +
      'xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' + docCss() + '</style></head>' +
      '<body>' + bodyHtml + '</body></html>';
    saveBlob(new TextEncoder().encode(html), filename, 'application/msword');
  }

  function view() {
    syncFromDb();
    bind();
    var path = (location.hash || '').replace(/^#/, '');
    var m = path.match(/^\/attendance\/(\d{4})(?:\/(\d{1,2}))?$/);
    if (m) {
      YEAR = Number(m[1]);
      if (window.SMAO_HR) window.SMAO_HR.year = YEAR;
    }
    if (m && m[2]) return { title: 'Attendance · ' + MONTHS[Number(m[2]) - 1], html: viewMonth(Number(m[2])) };
    if (m) return { title: 'Attendance · ' + YEAR, html: viewYear() };
    if (/^\/manpower$/.test(path)) return { title: 'Project staff management', html: viewManpower() };
    if (/^\/manpower\/new$/.test(path)) return { title: 'New person', html: viewStaffForm(null) };
    var sm = path.match(/^\/manpower\/([^/]+)\/edit$/);
    if (sm) return { title: 'Update person', html: viewStaffForm(decodeURIComponent(sm[1])) };
    var sd = path.match(/^\/manpower\/(.+)$/);
    if (sd) return { title: 'Person', html: viewStaff(decodeURIComponent(sd[1])) };
    return { title: 'Attendance · ' + YEAR, html: viewYear() };
  }

  window.SMAO_HR = { view: view, people: PEOPLE, staff: STAFF, codes: CODES, dayCode: dayCode,
                     onRoll: onRoll, year: YEAR, months: MONTHS,
                     turnover: turnoverNow, turnoverSeries: turnoverSeries, monthTurnover: monthTurnover };
})();
