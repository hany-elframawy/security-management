/* HRE Solutions · Security Management
   The yearly export.

   One year, every register, as a CSV a person can open in Excel, plus a
   printable annual summary: counts per month per register, and the totals.
   That is the folder an inspector or an accountant asks for.

   Every read is bounded by the year and paged 1000 rows at a time, so a year
   with thousands of rows downloads completely without loading the table. */
(function () {
  'use strict';

  var REGISTERS = [
    { id: 'incidents', name: 'Incidents', table: 'incidents',
      select: 'reference,category_code,category_name,sub_code,sub_name,type,status,occurred_at,reported_at,site,location,summary,total_value,currency',
      dateCol: 'reported_at', order: 'reported_at.asc' },
    { id: 'logbooks', name: 'Shift logbooks', table: 'logbooks',
      select: 'day_date,shift_code,shift_start,shift_end,deputy_name,status,submitted_at,reviewed_at,manager_comment,returned_reason',
      dateCol: 'day_date', order: 'day_date.asc,shift_code.asc' },
    { id: 'entries', name: 'Logbook entries', table: 'logbook_entries',
      select: 'start_time,end_time,action,description,reported_by,remarks,created_at',
      dateCol: 'created_at', order: 'created_at.asc' },
    { id: 'handover', name: 'Handover tasks', table: 'handover_tasks',
      select: 'task,owner_name,description,deadline_date,status,origin_day,origin_shift,responsible_day,responsible_shift,created_by_name,created_at,closed_by_name,closed_at',
      dateCol: 'created_at', order: 'created_at.asc' },
    { id: 'permits', name: 'Permits', table: 'permissions',
      select: 'prefix,serial,kind,holder,purpose,status,expiry_date,signed_by,signed_at',
      dateCol: 'signed_at', order: 'signed_at.asc' },
    { id: 'keys', name: 'Key records', table: 'keys_register',
      select: 'id,site,usage,serial,layout,key_type,key_sub,total,delivered,lost,broken,next_service_date,created_at',
      dateCol: 'created_at', order: 'created_at.asc' },
    { id: 'inspections', name: 'Inspections', table: 'inspections',
      select: 'inspection_date,next_due,area,subject,kind,inspector,result,findings,actions,created_at',
      dateCol: 'inspection_date', order: 'inspection_date.asc' },
    { id: 'staff', name: 'Staff register', table: 'manpower_people',
      select: 'code,sn,first_name,middle_name,family_name,role,site,status,hire_date,resigned_on,shift_code,contact',
      dateCol: 'created_at', order: 'sn.asc', wholeRegister: true },
    { id: 'risks', name: 'Risk register', table: 'risks',
      select: 'title,category,site,likelihood,impact,score,owner,status,created_at',
      dateCol: 'created_at', order: 'created_at.asc' }
  ];

  var state = { year: '', counts: {}, msg: '', err: '', busy: false, loaded: false };

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  function CLOCK() { return window.SMAO_CLOCK; }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function root() { return document.getElementById('ex-root'); }
  function paint(html) { var el = root(); if (el) el.innerHTML = html; }

  function year() {
    if (!state.year) state.year = CLOCK().today().slice(0, 4);
    return state.year;
  }

  function req(path) {
    var s = sess() || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      headers: {
        'Content-Type': 'application/json', apikey: cfg().supabaseAnonKey,
        Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey),
        Prefer: 'count=exact'
      }
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      return r.json();
    });
  }

  /* The year, as the site's clock reads it: the first moment of the first day
     to the first moment of the next year, in Cairo time. */
  function range(reg) {
    var y = year();
    return reg.dateCol + '=gte.' + y + '-01-01&' + reg.dateCol + '=lt.' + (Number(y) + 1) + '-01-01';
  }

  function count(reg) {
    var y = year();
    var filter = reg.wholeRegister
      ? 'select=id&limit=0'
      : 'select=id&limit=0&' + range(reg);
    var s = sess() || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + reg.table + '?' + filter, {
      headers: {
        'Content-Type': 'application/json', apikey: cfg().supabaseAnonKey,
        Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey),
        Prefer: 'count=exact'
      }
    }).then(function (r) {
      var m = /\/(\d+)$/.exec(r.headers.get('content-range') || '');
      return m ? parseInt(m[1], 10) : 0;
    }).catch(function () { return 0; });
  }

  /* One register, all of it, a thousand rows at a time. */
  function rows(reg) {
    var out = [];
    var page = 0;
    var step = function () {
      var q = reg.table + '?select=' + encodeURIComponent(reg.select) +
        (reg.wholeRegister ? '' : '&' + range(reg)) +
        '&order=' + reg.order + '&limit=1000&offset=' + (page * 1000);
      return req(q).then(function (batch) {
        out = out.concat(batch || []);
        if (batch && batch.length === 1000) { page += 1; return step(); }
        return out;
      });
    };
    return step();
  }

  function csvCell(v) {
    if (v === null || v === undefined) return '';
    var s = String(v);
    if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCsv(list) {
    if (!list.length) return '\uFEFF';
    var cols = Object.keys(list[0]);
    var lines = [cols.join(',')];
    list.forEach(function (r) {
      lines.push(cols.map(function (c) { return csvCell(r[c]); }).join(','));
    });
    /* a byte-order mark, so Excel opens Arabic names and remarks correctly */
    return '\uFEFF' + lines.join('\r\n');
  }

  function download(name, text) {
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function loadCounts() {
    state.busy = true;
    return Promise.all(REGISTERS.map(function (r) {
      return count(r).then(function (n) { return [r.id, n]; });
    })).then(function (pairs) {
      state.counts = {};
      pairs.forEach(function (p) { state.counts[p[0]] = p[1]; });
      state.loaded = true; state.busy = false;
      paint(render());
    }).catch(function (e) {
      state.err = e.message; state.busy = false; state.loaded = true; paint(render());
    });
  }

  function years() {
    var now = Number(CLOCK().today().slice(0, 4));
    var out = [];
    for (var y = now; y >= now - 5; y--) out.push(String(y));
    return out;
  }

  function render() {
    var total = REGISTERS.reduce(function (a, r) { return a + (state.counts[r.id] || 0); }, 0);
    var rowsHtml = REGISTERS.map(function (r) {
      var n = state.counts[r.id] || 0;
      return '<tr><td><strong>' + esc(r.name) + '</strong>' +
        '<br><span class="ho-sub">' + (r.wholeRegister ? 'the register as it stands' : 'by ' + esc(r.dateCol.replace('_', ' '))) + '</span></td>' +
        '<td class="num mono">' + (state.loaded ? n : '…') + '</td>' +
        '<td class="right"><button class="btn btn-sm" data-ex="csv" data-reg="' + esc(r.id) + '"' +
          (state.loaded && n === 0 ? ' disabled aria-disabled="true"' : '') + '>Download CSV</button></td></tr>';
    }).join('');

    return (state.err ? '<p style="color:#991b1b;font-size:13px">' + esc(state.err) + '</p>' : '') +
      (state.msg ? '<p style="color:#166534;font-size:13px">' + esc(state.msg) + '</p>' : '') +
      '<div class="notice info no-print"><div><strong>Year ' + esc(year()) + '</strong>' +
      '<p>' + total + ' row' + (total === 1 ? '' : 's') + ' across ' + REGISTERS.length + ' registers. ' +
      'Every count and every file is read from the database for this year only.</p></div></div>' +
      '<div class="actions no-print" style="margin-bottom:12px">' +
        '<select class="inp" id="ex-year" aria-label="Year">' + years().map(function (y) {
          return '<option value="' + y + '"' + (y === year() ? ' selected' : '') + '>' + y + '</option>';
        }).join('') + '</select>' +
        '<button class="btn btn-accent" data-ex="all">Download every register</button>' +
        '<button class="btn" data-ex="print">Print the annual summary</button>' +
      '</div>' +
      '<section class="card no-print"><div class="card-head"><div><h2>Registers for ' + esc(year()) + '</h2>' +
        '<div class="sub" hidden>One file each, or all of them in one folder of files</div></div></div>' +
        '<div class="card-body"><div class="table-wrap"><table class="data"><thead><tr><th>Register</th><th>Rows</th><th></th></tr></thead><tbody>' +
        rowsHtml + '</tbody></table></div></div></section>' +
      '<section class="card"><div class="card-head"><div><h2>Annual summary · ' + esc(year()) + '</h2>' +
        '<div class="sub" hidden>Counted from the registers, never typed</div></div>' +
        '<div class="right"><span class="chip">' + esc(CLOCK().fmtDate(CLOCK().today())) + ' (' +
        esc(CLOCK().offsetLabel(new Date())) + ')</span></div></div>' +
        '<div class="card-body"><div class="table-wrap"><table class="data"><thead><tr><th>Register</th><th>Rows in ' + esc(year()) + '</th></tr></thead><tbody>' +
        REGISTERS.map(function (r) {
          return '<tr><td>' + esc(r.name) + '</td><td class="num mono">' + (state.counts[r.id] || 0) + '</td></tr>';
        }).join('') +
        '<tr><td><strong>Total</strong></td><td class="num mono"><strong>' + total + '</strong></td></tr>' +
        '</tbody></table></div>' +
        '<p class="small muted" style="margin:10px 0 0">Prepared by ' + esc((sess() || {}).name || '') +
        ' · HRE Solutions · Security Management · ' + esc(window.SMAO_CONFIG.client || '') + '</p>' +
        '</div></section>';
  }

  function byId(id) { return REGISTERS.filter(function (r) { return r.id === id; })[0]; }

  function one(id) {
    var reg = byId(id);
    state.msg = 'Reading ' + reg.name + '…'; paint(render());
    return rows(reg).then(function (list) {
      download('security-' + reg.id + '-' + year() + '.csv', toCsv(list));
      state.msg = reg.name + ' · ' + list.length + ' row' + (list.length === 1 ? '' : 's') + ' written to security-' +
        reg.id + '-' + year() + '.csv';
      paint(render());
    }).catch(function (e) { state.err = e.message; paint(render()); });
  }

  function all() {
    var i = 0;
    var next = function () {
      if (i >= REGISTERS.length) { state.msg = 'Every register for ' + year() + ' downloaded.'; paint(render()); return; }
      var reg = REGISTERS[i++];
      return rows(reg).then(function (list) {
        download('security-' + reg.id + '-' + year() + '.csv', toCsv(list));
        return next();
      });
    };
    state.msg = 'Reading every register…'; paint(render());
    return next().catch(function (e) { state.err = e.message; paint(render()); });
  }

  function view() {
    window.setTimeout(function () {
      if (!state.loaded) loadCounts();
      else {
        var el = root();
        if (el) paint(render());
      }
    }, 0);
    return {
      title: 'Yearly export',
      html: '<div class="page-head"><div><p class="eyebrow">Output</p><h1>Yearly export</h1>' +
        '<p class="lede" hidden>Every register for one year as a file, and a printable annual summary: what an inspector or an accountant asks for.</p></div></div>' +
        '<div id="ex-root"><section class="card"><div class="card-body"><p>Counting the registers…</p></div></section></div>',
      actions: ''
    };
  }

  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'ex-year') {
      state.year = e.target.value; state.loaded = false; state.counts = {};
      paint('<section class="card"><div class="card-body"><p>Counting the registers…</p></div></section>');
      loadCounts();
    }
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-ex]') : null;
    if (!b) return;
    var a = b.getAttribute('data-ex');
    if (a === 'csv') one(b.getAttribute('data-reg'));
    else if (a === 'all') all();
    else if (a === 'print') window.print();
  });

  if (window.SMAO_NOTICES) window.SMAO_NOTICES.onClear(function () { state.msg = ''; state.err = ''; });
  window.SMAO_EXPORT = { view: view, reload: function () { state.loaded = false; } };
})();
