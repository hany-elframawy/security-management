/* HRE Solutions · Security and Risk Management System
   Attendance — a proposal for the client to judge.

   Nothing here is agreed yet: the layout, the codes and the totals are a first
   proposal, built so he can look at a month and at a year and tell us what to
   change. The people are sample rows until the Manpower register is filled. */
(function () {
  'use strict';

  var PEOPLE = [
    { sn: 1, name: 'Hassan', middle: 'Ali', family: 'Al Amri', role: 'Security Manager', code: 'EMP-1001' },
    { sn: 2, name: 'Omar', middle: 'Said', family: 'Fahmy', role: 'Deputy Security Manager', code: 'EMP-1002' },
    { sn: 3, name: 'Youssef', middle: 'Kamal', family: 'Nabil', role: 'Shift supervisor', code: 'EMP-1003' },
    { sn: 4, name: 'Karim', middle: 'Adel', family: 'Hassan', role: 'Security officer', code: 'EMP-1004' },
    { sn: 5, name: 'Tarek', middle: 'Sami', family: 'Mostafa', role: 'Security officer', code: 'EMP-1005' },
    { sn: 6, name: 'Ahmed', middle: 'Sobhy', family: 'Rashad', role: 'Security officer', code: 'EMP-1006' },
    { sn: 7, name: 'Mahmoud', middle: 'Refaat', family: 'Saleh', role: 'Gate controller', code: 'EMP-1007' },
    { sn: 8, name: 'Nadia', middle: 'Fouad', family: 'Ibrahim', role: 'Control room operator', code: 'EMP-1008' }
  ];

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
  var YEAR = 2026;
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
    return PEOPLE.map(function (p, i) {
      var days = daysInMonth(month), cells = [], t = { D: 0, O: 0, L: 0, S: 0, PH: 0, COD: 0, A: 0 };
      for (var d = 1; d <= days; d++) {
        var c = dayCode(i, month, d);
        cells.push(c); t[c] += 1;
      }
      var hours = t.D * HOURS_PER_DAY;
      return { person: p, cells: cells, totals: t, hours: hours };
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
    }).join('') + '<span class="att-lg muted">Hours count ' + HOURS_PER_DAY + ' a day, present and late.</span></div>';
  }

  function viewMonth(month) {
    var idx = Math.max(0, Math.min(11, month - 1));
    var days = daysInMonth(idx), rows = monthRows(idx), tot = monthTotals(idx);
    var dayHead = '';
    for (var d = 1; d <= days; d++) {
      var wd = new Date(YEAR, idx, d).getDay();
      dayHead += '<th class="att-day' + (wd === 5 ? ' wk' : '') + '">' + d + '</th>';
    }
    var body = rows.map(function (r) {
      var cells = r.cells.map(function (c) { return '<td class="att-cell ' + c.toLowerCase() + '">' + c + '</td>'; }).join('');
      return '<tr><td class="att-sn">' + r.person.sn + '</td>' +
        '<td class="att-name"><strong>' + esc(r.person.name + ' ' + r.person.family) + '</strong>' +
        '<div class="small muted">' + esc(r.person.role) + ' · ' + esc(r.person.code) + '</div></td>' +
        cells +
        '<td class="att-tot d">' + r.totals.D + '</td><td class="att-tot o">' + r.totals.O + '</td>' +
        '<td class="att-tot l">' + r.totals.L + '</td><td class="att-tot s">' + r.totals.S + '</td>' +
        '<td class="att-tot ph">' + r.totals.PH + '</td><td class="att-tot cod">' + r.totals.COD + '</td><td class="att-tot a">' + r.totals.A + '</td>' +
        '<td class="att-tot"><strong>' + r.hours + '</strong></td></tr>';
    }).join('');

    return head('Attendance · ' + YEAR, MONTHS[idx],
        'One sheet for the month, one row for each person on site: a code in every day, then the totals at the end of the month. ' +
        'This is a proposal, so tell us what to keep and what to change.') +
      '<div class="actions k-topact no-print"><a class="btn btn-ghost" href="#/attendance/' + YEAR + '">Whole year</a>' +
        '<button class="btn btn-accent" data-action="print">Print this month</button>' +
        '<span class="chip pending">Proposal · sample rows</span></div>' +
      monthTabs(idx) + legend() +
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
      '</tbody></table></div></section>' +
      '<section class="card"><div class="card-body"><p class="small muted">Hours are ' + HOURS_PER_DAY + ' for each duty day. ' +
        'Off, leave, sick, public holiday and absent days carry no hours. The totals row is the sum of every person above it.</p></div></section>';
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

    return head('Attendance · ' + YEAR, 'The year, month by month',
        'Each month with its totals, so the whole year reads at a glance. Open a month to see the day-by-day sheet. ' +
        'This is a proposal, so tell us what to keep and what to change.') +
      '<div class="actions k-topact no-print"><a class="btn btn-ghost" href="#/attendance/' + YEAR + '/1">Open January</a>' +
        '<button class="btn btn-accent" data-action="print">Print the year</button>' +
        '<span class="chip pending">Proposal · sample rows</span></div>' +
      monthTabs(-1) +
      '<section class="card"><div class="card-head"><div><h2>' + YEAR + '</h2>' +
        '<div class="sub">' + PEOPLE.length + ' people · 12 months</div></div></div>' +
        '<div class="table-wrap"><table class="data"><thead><tr><th>Month</th><th class="num">Days</th>' +
        '<th class="num">Duty</th><th class="num">Off</th><th class="num">Leave</th><th class="num">Sick</th>' +
        '<th class="num">Public holiday</th><th class="num">COD</th><th class="num">Absent</th><th class="num">Hours</th></tr></thead><tbody>' + rows +
        '<tr class="k-total"><td><strong>Year</strong></td><td class="num">365</td>' +
        '<td class="num">' + year.duty + '</td><td class="num">' + year.off + '</td><td class="num">' + year.leave + '</td>' +
        '<td class="num">' + year.sick + '</td><td class="num">' + year.holiday + '</td><td class="num">' + year.cod + '</td><td class="num">' + year.absent + '</td>' +
        '<td class="num"><strong>' + year.hours + '</strong></td></tr>' +
        '</tbody></table></div></section>' +
      '<section class="card"><div class="card-body"><p class="small muted">Every code gets its own column, so a month reads at a glance. ' +
        'Hours are ' + HOURS_PER_DAY + ' for each duty day. ' +
        'Every figure here is added up from the month sheets, not typed.</p></div></section>';
  }

  /* ---------------------------------------------------------------- Manpower
     The people on site: SN, Name, Middle Name, Family name, role, Employee Code.
     Kept apart from Users & accounts, which holds the logins. */
  var STAFF = PEOPLE.map(function (p) {
    return { sn: p.sn, name: p.name, middle: p.middle, family: p.family, role: p.role, code: p.code, site: 'National Sky' };
  });
  var staffState = { q: '', role: '' };

  function fullName(p) { return [p.name, p.middle, p.family].filter(Boolean).join(' '); }

  function staffFiltered() {
    var q = staffState.q.trim().toLowerCase();
    return STAFF.filter(function (p) {
      if (staffState.role && p.role !== staffState.role) return false;
      if (!q) return true;
      return [p.name, p.middle, p.family, fullName(p), p.code, p.role].join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }

  function staffRowsHtml(list) {
    if (!list.length) {
      return '<div class="k-empty"><p><strong>Nobody matches that search.</strong></p>' +
        '<p class="small muted">Clear the search to see the whole register.</p></div>';
    }
    return '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th class="num">SN</th><th>Name</th><th>Middle name</th><th>Family name</th><th>Role</th><th>Employee code</th><th></th>' +
      '</tr></thead><tbody>' + list.map(function (p) {
        return '<tr><td class="num muted">' + p.sn + '</td><td><strong>' + esc(p.name) + '</strong></td>' +
          '<td>' + esc(p.middle || '—') + '</td><td>' + esc(p.family || '—') + '</td>' +
          '<td class="muted">' + esc(p.role) + '</td><td class="mono">' + esc(p.code) + '</td>' +
          '<td class="right"><a class="btn btn-sm btn-ghost" href="#/manpower/' + encodeURIComponent(p.code) + '">Open</a></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function viewManpower() {
    var list = staffFiltered();
    var roles = STAFF.map(function (p) { return p.role; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).sort();
    return head('Workspace', 'Manpower',
        'The people on site, held by the administrator. This is the register the attendance sheets read from. ' +
        'It is separate from Users and accounts, which holds the sign-ins.') +
      '<div class="actions k-topact"><a class="btn btn-accent" href="#/manpower/new">New person</a>' +
        '<a class="btn btn-ghost" href="#/attendance">Attendance</a>' +
        '<button class="btn" data-action="blank-pdf" data-type="manpower">Blank form (PDF)</button>' +
        '<button class="btn btn-ghost" data-kaction="manpower-docx">Blank form (Word)</button>' +
        '<span class="chip pending">Preview records · saving off</span></div>' +
      '<section class="card"><div class="card-head"><div><h2>Register</h2>' +
        '<div class="sub">' + list.length + ' of ' + STAFF.length + ' people</div></div></div>' +
        '<div class="k-tools"><input class="inp" id="m-q" type="search" placeholder="Search name, employee code or role" aria-label="Search manpower" value="' + esc(staffState.q) + '">' +
        '<select class="inp" id="m-role" aria-label="Filter by role"><option value="">All roles</option>' +
        roles.map(function (r) { return '<option value="' + esc(r) + '"' + (staffState.role === r ? ' selected' : '') + '>' + esc(r) + '</option>'; }).join('') +
        '</select></div>' +
        '<div id="m-body">' + staffRowsHtml(list) + '</div></section>';
  }

  function viewStaff(code) {
    var p = STAFF.filter(function (x) { return x.code === code; })[0];
    if (!p) {
      return head('Manpower', 'Person', 'That record is not in the register.') +
        '<section class="card"><div class="card-body"><p>No one with the employee code <span class="mono">' + esc(code) + '</span>.</p>' +
        '<p><a class="btn" href="#/manpower">Back to the register</a></p></div></section>';
    }
    function row(k, v, mono) { return '<tr><th scope="row">' + esc(k) + '</th><td' + (mono ? ' class="mono"' : '') + '>' + v + '</td></tr>'; }
    return head('Manpower', fullName(p),
        'One person on site. The attendance sheet reads this record, so the name and code stay the same in both places.') +
      '<div class="actions k-topact"><a class="btn btn-ghost" href="#/manpower">Back to the register</a>' +
        '<a class="btn btn-accent" href="#/manpower/' + encodeURIComponent(p.code) + '/edit">Update</a>' +
        '<a class="btn" href="#/attendance">Open the attendance sheet</a></div>' +
      '<section class="card"><div class="card-head"><div><h2>The person</h2>' +
        '<div class="sub">' + esc(p.site) + '</div></div></div>' +
        '<div class="table-wrap"><table class="data k-fields"><tbody>' +
          row('SN', p.sn) + row('Name', esc(p.name)) + row('Middle name', esc(p.middle || '—')) +
          row('Family name', esc(p.family || '—')) + row('Role', esc(p.role)) +
          row('Employee code', esc(p.code), true) + row('Site', esc(p.site)) +
        '</tbody></table></div></section>';
  }

  function staffField(id, label, value) {
    return '<div class="fld"><label class="f-lbl" for="' + id + '">' + esc(label) + '</label>' +
      '<input class="inp" id="' + id + '" value="' + esc(value == null ? '' : value) + '"></div>';
  }

  function viewStaffForm(code) {
    var p = code ? STAFF.filter(function (x) { return x.code === code; })[0] : null;
    var editing = !!p;
    p = p || { sn: STAFF.length + 1, name: '', middle: '', family: '', role: '', code: '' };
    return head('Manpower', editing ? 'Update ' + fullName(p) : 'New person',
        'The fields are the ones he named, in his order. The employee code is what the attendance sheet uses to match the person.') +
      '<div class="actions k-topact"><a class="btn btn-ghost" href="' + (editing ? '#/manpower/' + encodeURIComponent(p.code) : '#/manpower') + '">Cancel</a>' +
        '<span class="chip pending">Session only until saving is switched on</span></div>' +
      '<section class="card"><div class="card-body"><div class="grid2">' +
        staffField('ms-sn', 'SN', p.sn) + staffField('ms-code', 'Employee code', p.code) +
        staffField('ms-name', 'Name', p.name) + staffField('ms-middle', 'Middle name', p.middle) +
        staffField('ms-family', 'Family name', p.family) + staffField('ms-role', 'Role', p.role) +
        staffField('ms-site', 'Site', p.site) +
      '</div>' +
      '<div class="k-actions"><button class="btn btn-accent" data-kaction="staff-save" data-code="' + esc(p.code) + '">' +
        (editing ? 'Save changes' : 'Add to the register') + '</button>' +
        '<span class="small muted">Saved to the register in this session. Nothing is written to the database yet.</span></div>' +
      '</div></section>';
  }

  function readStaff() {
    function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
    return { sn: parseInt(v('ms-sn'), 10) || (STAFF.length + 1), name: v('ms-name'), middle: v('ms-middle'),
             family: v('ms-family'), role: v('ms-role'), code: v('ms-code'), site: v('ms-site') || 'National Sky' };
  }

  var booted = false;
  function bind() {
    if (booted) return;
    booted = true;
    document.addEventListener('input', function (e) {
      if (e.target.id === 'm-q') {
        staffState.q = e.target.value;
        var body = document.getElementById('m-body');
        if (body) body.innerHTML = staffRowsHtml(staffFiltered());
      }
    });
    document.addEventListener('change', function (e) {
      if (e.target.id === 'm-role') {
        staffState.role = e.target.value;
        var body = document.getElementById('m-body');
        if (body) body.innerHTML = staffRowsHtml(staffFiltered());
      }
    });
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-kaction]');
      if (!el) return;
      if (el.getAttribute('data-kaction') === 'staff-save') {
        var data = readStaff();
        var code = el.getAttribute('data-code');
        var hit = code ? STAFF.filter(function (x) { return x.code === code; })[0] : null;
        if (hit) {
          hit.sn = data.sn; hit.name = data.name; hit.middle = data.middle;
          hit.family = data.family; hit.role = data.role; hit.code = data.code || hit.code; hit.site = data.site;
          location.hash = '#/manpower/' + hit.code;
        } else if (data.name) {
          STAFF.push(data);
          location.hash = '#/manpower/' + data.code;
        }
      }
      if (el.getAttribute('data-kaction') === 'manpower-docx') { downloadManpowerDocx(); }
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

  function view() {
    bind();
    var path = (location.hash || '').replace(/^#/, '');
    var m = path.match(/^\/attendance\/(\d{4})(?:\/(\d{1,2}))?$/);
    if (m && m[2]) return { title: 'Attendance · ' + MONTHS[Number(m[2]) - 1], html: viewMonth(Number(m[2])) };
    if (m) return { title: 'Attendance · ' + YEAR, html: viewYear() };
    if (/^\/manpower$/.test(path)) return { title: 'Manpower', html: viewManpower() };
    if (/^\/manpower\/new$/.test(path)) return { title: 'New person', html: viewStaffForm(null) };
    var sm = path.match(/^\/manpower\/([^/]+)\/edit$/);
    if (sm) return { title: 'Update person', html: viewStaffForm(decodeURIComponent(sm[1])) };
    var sd = path.match(/^\/manpower\/(.+)$/);
    if (sd) return { title: 'Person', html: viewStaff(decodeURIComponent(sd[1])) };
    return { title: 'Attendance · ' + YEAR, html: viewYear() };
  }

  window.SMAO_HR = { view: view, people: PEOPLE, staff: STAFF };
})();
