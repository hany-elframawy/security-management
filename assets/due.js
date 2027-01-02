/* HRE Solutions · Security Management
   The next 60 days: everything the register already carries a date for, that
   comes due inside the window or is already past it.

   What it reads:
     policies and procedures   review_due
     staff training            expires_on
     staff documents           expires_on
     staff certificates        expires_on
     handover tasks            deadline_date, while still pending
     permissions (permits)     expiry_date
     key records               next_service_date
     inspections               next_due
   A row that carries no date cannot fall due, so the page counts those rows
   and says how many there are rather than inventing a date for them. */
(function () {
  'use strict';

  var WINDOW_DAYS = 60;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cfg() { return window.SMAO.config.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function req(path) {
    var s = sess() || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      headers: {
        'Content-Type': 'application/json', apikey: cfg().supabaseAnonKey,
        Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey)
      }
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : []; });
  }

  /* A register is read in full: pages until it runs out, never a fixed cap. */
  function fetchAll(path, size) {
    var step = size || 1000, out = [], page = 0;
    var go = function () {
      return req(path + '&limit=' + step + '&offset=' + (page * step)).then(function (rows) {
        out = out.concat(rows || []);
        if (rows && rows.length === step) { page += 1; return go(); }
        return out;
      });
    };
    return go();
  }

  /* How many rows in a register carry no date at all: read as a count, never
     by loading the rows. */
  function countWhere(table, filter) {
    var s = sess() || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + table + '?select=id&limit=0&' + filter, {
      headers: {
        'Content-Type': 'application/json', apikey: cfg().supabaseAnonKey,
        Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey),
        Prefer: 'count=exact'
      }
    }).then(function (r) {
      var range = r.headers.get('content-range') || '';
      var m = /\/(\d+)$/.exec(range);
      return m ? parseInt(m[1], 10) : 0;
    }).catch(function () { return 0; });
  }

  /* dates are plain calendar days on the site's clock, so they are compared as
     text in ISO form and never shifted by a timezone. See assets/clock.js */
  function CLOCK() { return window.SMAO_CLOCK; }
  function iso(d) { return (d instanceof Date) ? CLOCK().parts(d).dayKey : CLOCK().today(); }
  function addDays(isoDay, n) { return CLOCK().addDays(isoDay, n); }
  function daysBetween(from, to) { return CLOCK().dayDiff(from, to); }
  function nice(isoDay) { return isoDay ? CLOCK().fmtDate(isoDay) : '—'; }
  function when(days) {
    if (days < 0) return 'overdue ' + (-days) + (days === -1 ? ' day' : ' days');
    if (days === 0) return 'today';
    if (days === 1) return 'tomorrow';
    return 'in ' + days + ' days';
  }
  function tone(days) {
    if (days < 0) return 'late';
    if (days <= 7) return 'soon';
    return '';
  }

  var state = { rows: [], today: '', err: '', loaded: false, undated: null };

  function row(kind, title, ref, owner, date, link) {
    var days = daysBetween(state.today, date);
    return { kind: kind, title: title, ref: ref || '', owner: owner || '', date: date, days: days, link: link || '' };
  }

  function load() {
    var root = document.getElementById('due-root');
    if (root) root.innerHTML = loading();
    return req('app_clock?select=today').catch(function () { return []; }).then(function (c) {
      state.today = (c && c[0] && c[0].today) ? String(c[0].today).slice(0, 10) : iso(new Date());
      var until = addDays(state.today, WINDOW_DAYS);
      return Promise.all([
        fetchAll('policy_documents?select=id,number,title,kind,status,review_due,owner_name&review_due=not.is.null&order=review_due.asc,id.asc'),
        fetchAll('staff_training?select=person_code,course,provider,expires_on&expires_on=not.is.null&order=expires_on.asc,person_code.asc'),
        fetchAll('staff_documents?select=person_code,kind,reference,expires_on&expires_on=not.is.null&order=expires_on.asc,person_code.asc'),
        fetchAll('staff_certificates?select=person_code,name,issuer,expires_on&expires_on=not.is.null&order=expires_on.asc,person_code.asc'),
        fetchAll('handover_tasks?select=id,task,owner_name,status,deadline_date&status=eq.pending&order=deadline_date.asc,id.asc'),
        fetchAll('manpower_people?select=code,first_name,middle_name,family_name&order=code.asc'),
        fetchAll('permissions?select=id,prefix,serial,kind,holder,expiry_date&expiry_date=not.is.null&order=expiry_date.asc,id.asc'),
        fetchAll('keys_register?select=id,serial,layout,site,next_service_date&next_service_date=not.is.null&order=next_service_date.asc,id.asc'),
        fetchAll('inspections?select=id,subject,area,inspector,result,next_due&next_due=not.is.null&order=next_due.asc,id.asc'),
        countWhere('permissions', 'expiry_date=is.null'),
        countWhere('keys_register', 'next_service_date=is.null'),
        countWhere('inspections', 'next_due=is.null')
      ]).then(function (r) {
        var people = {};
        (r[5] || []).forEach(function (p) {
          people[p.code] = [p.first_name, p.middle_name, p.family_name].filter(Boolean).join(' ');
        });
        var nameOf = function (code) { return people[code] || code || '—'; };
        var inWindow = function (d) { return d && String(d).slice(0, 10) <= until; };
        var rows = [];

        (r[0] || []).forEach(function (d) {
          if (!inWindow(d.review_due) || d.status === 'superseded') return;
          rows.push(row('Policies and procedures', d.title, d.number, d.owner_name || '',
            String(d.review_due).slice(0, 10), '#/policy/' + d.id));
        });
        (r[1] || []).forEach(function (t) {
          if (!inWindow(t.expires_on)) return;
          rows.push(row('Training', t.course, nameOf(t.person_code), t.provider || '',
            String(t.expires_on).slice(0, 10), '#/manpower/' + encodeURIComponent(t.person_code || '')));
        });
        (r[2] || []).forEach(function (d) {
          if (!inWindow(d.expires_on)) return;
          rows.push(row('Documents', d.kind || 'Document', nameOf(d.person_code), d.reference || '',
            String(d.expires_on).slice(0, 10), '#/manpower/' + encodeURIComponent(d.person_code || '')));
        });
        (r[3] || []).forEach(function (c) {
          if (!inWindow(c.expires_on)) return;
          rows.push(row('Certificates', c.name, nameOf(c.person_code), c.issuer || '',
            String(c.expires_on).slice(0, 10), '#/manpower/' + encodeURIComponent(c.person_code || '')));
        });
        (r[4] || []).forEach(function (t) {
          if (!inWindow(t.deadline_date)) return;
          rows.push(row('Handover tasks', t.task, 'Task', t.owner_name || '',
            String(t.deadline_date).slice(0, 10), '#/handover'));
        });
        (r[6] || []).forEach(function (p) {
          if (!inWindow(p.expiry_date)) return;
          var pcode = window.SMAO_PERMCODE ? window.SMAO_PERMCODE(p)
            : ((p.prefix || '') + '-' + ('000' + p.serial).slice(-4));
          rows.push(row('Permits', 'Permission ' + pcode,
            p.kind || '', p.holder || '', String(p.expiry_date).slice(0, 10), '#/permissions'));
        });
        (r[7] || []).forEach(function (k) {
          if (!inWindow(k.next_service_date)) return;
          rows.push(row('Key records', k.layout || k.serial || k.id, k.serial || '', k.site || '',
            String(k.next_service_date).slice(0, 10), '#/keys/' + encodeURIComponent(k.id)));
        });
        (r[8] || []).forEach(function (i) {
          if (!inWindow(i.next_due)) return;
          rows.push(row('Inspections', i.subject, i.area || '', i.inspector || '',
            String(i.next_due).slice(0, 10), '#/inspections'));
        });
        state.undated = { permits: r[9] || 0, keys: r[10] || 0, inspections: r[11] || 0 };

        rows.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
        state.rows = rows;
        state.loaded = true;
        return true;
      });
    }).catch(function (e) {
      state.err = e.message;
      return false;
    });
  }

  function section(title, kind, note) {
    var list = state.rows.filter(function (r) { return r.kind === kind; });
    var body = list.length ? '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th>Due</th><th>When</th><th>What</th><th>Reference</th><th>Owner</th></tr></thead><tbody>' +
      list.map(function (r) {
        return '<tr><td class="mono">' + esc(nice(r.date)) + '</td>' +
          '<td><span class="ho-chip ' + tone(r.days) + '">' + esc(when(r.days)) + '</span></td>' +
          '<td>' + (r.link ? '<a href="' + esc(r.link) + '">' + esc(r.title) + '</a>' : esc(r.title)) + '</td>' +
          '<td class="mono muted">' + esc(r.ref || '—') + '</td>' +
          '<td class="muted">' + esc(r.owner || '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>'
      : '<p class="muted">Nothing in this register comes due in the next ' + WINDOW_DAYS + ' days.</p>';
    return '<section class="card" style="margin-bottom:14px"><div class="card-head"><div><h2>' + esc(title) +
      '</h2><div class="sub">' + list.length + (list.length === 1 ? ' item' : ' items') + ' · ' + esc(note) +
      '</div></div></div><div class="card-body">' + body + '</div></section>';
  }

  function render() {
    var rows = state.rows;
    var late = rows.filter(function (r) { return r.days < 0; }).length;
    var week = rows.filter(function (r) { return r.days >= 0 && r.days <= 7; }).length;
    var rest = rows.filter(function (r) { return r.days > 7; }).length;
    var cell = function (label, n) {
      return '<div class="k-count"><span class="k-num">' + n + '</span><span class="k-lbl">' + esc(label) + '</span></div>';
    };
    return '<div class="notice info"><div><strong>The next ' + WINDOW_DAYS + ' days · from ' + esc(nice(state.today)) + ' to ' +
      esc(nice(addDays(state.today, WINDOW_DAYS))) + '</strong>' +
      '<p>Everything already carrying a date in the registers that comes due inside this window, or is already past it. ' +
      'The window starts on the database date, not the device clock.</p></div></div>' +
      '<div class="actions k-topact no-print"><button class="btn btn-accent" data-due="print">Print or save as PDF</button>' +
      '<button class="btn btn-ghost" data-due="reload">Read again</button></div>' +
      '<section class="card" style="margin-bottom:14px"><div class="card-body"><div class="k-counts">' +
      cell('Due in total', rows.length) + cell('Overdue', late) + cell('Next 7 days', week) + cell('8 to ' + WINDOW_DAYS + ' days', rest) +
      '</div><p class="small muted" style="margin:10px 0 0" hidden>Every figure is counted from the rows below it.</p></div></section>' +
      section('Policies and procedures', 'Policies and procedures', 'review due, by the review date on the document') +
      section('Training', 'Training', 'expiry of a course a person has taken') +
      section('Documents', 'Documents', 'expiry of a document held for a person') +
      section('Certificates', 'Certificates', 'expiry of a certificate held for a person') +
      section('Handover tasks', 'Handover tasks', 'deadline of a task still open') +
      section('Permits', 'Permits', 'the date a permission expires') +
      section('Key records', 'Key records', 'next inspection or service of the layout') +
      section('Inspections', 'Inspections', 'the date the next inspection is due') +
      undatedCard();
  }

  /* A row with no date cannot fall due. Rather than leave it out quietly, the
     page counts those rows and says so. */
  function undatedCard() {
    var u = state.undated || { permits: 0, keys: 0, inspections: 0 };
    var total = u.permits + u.keys + u.inspections;
    var line = function (label, n, link) {
      return '<tr><td>' + esc(label) + '</td><td class="num mono">' + n + '</td>' +
        '<td class="muted">' + (n ? '<a href="' + esc(link) + '">record the date there</a>' : 'every row carries a date') + '</td></tr>';
    };
    return '<section class="card"><div class="card-head"><div><h2>Rows with no date</h2>' +
      '<div class="sub">' + total + (total === 1 ? ' row carries' : ' rows carry') + ' no date, so it cannot come due here</div></div></div>' +
      '<div class="card-body"><div class="table-wrap"><table class="data"><thead><tr><th>Register</th><th>Rows with no date</th><th></th></tr></thead><tbody>' +
      line('Permits (expiry)', u.permits, '#/permissions') +
      line('Key records (next inspection or service)', u.keys, '#/keys') +
      line('Inspections (next due)', u.inspections, '#/inspections') +
      '</tbody></table></div></div></section>';
  }

  /* While the registers are read, the page says so and turns a ring, so the
     screen is never a blank square. */
  function loading() {
    if (!document.getElementById('due-spin-style')) {
      var st = document.createElement('style');
      st.id = 'due-spin-style';
      st.textContent = '@keyframes due-spin{to{transform:rotate(360deg)}}' +
        '.due-spin{width:22px;height:22px;border:3px solid #cbd5e1;border-top-color:#1d4ed8;border-radius:50%;' +
        'display:inline-block;animation:due-spin .8s linear infinite}';
      document.head.appendChild(st);
    }
    return '<section class="card"><div class="card-body" style="display:flex;align-items:center;gap:12px">' +
      '<span class="due-spin" aria-hidden="true"></span><p style="margin:0">Reading the registers…</p></div></section>';
  }

  function paint(html) {
    var root = document.getElementById('due-root');
    if (root) root.innerHTML = html;
  }

  function view() {
    if (!state.loaded) {
      window.setTimeout(function () {
        load().then(function (ok) { paint(ok ? render() : '<section class="card"><div class="card-body"><p>The list could not be read: ' + esc(state.err) + '</p></div></section>'); });
      }, 0);
      return {
        title: 'The next 60 days',
        html: '<div class="page-head"><div><p class="eyebrow">Output</p><h1>The next 60 days</h1>' +
          '<p class="lede">What the registers already carry a date for, that comes due inside sixty days or is already past: ' +
          'policies due for review, training, documents and certificates about to expire, and handover tasks with a deadline.</p></div></div>' +
          '<div id="due-root">' + loading() + '</div>',
        actions: ''
      };
    }
    window.setTimeout(function () {
      load().then(function (ok) { paint(ok ? render() : '<section class="card"><div class="card-body"><p>The list could not be read: ' + esc(state.err) + '</p></div></section>'); });
    }, 0);
    return {
      title: 'The next 60 days',
      html: '<div class="page-head"><div><p class="eyebrow">Output</p><h1>The next 60 days</h1>' +
        '<p class="lede">What the registers already carry a date for, that comes due inside sixty days or is already past: ' +
        'policies due for review, training, documents and certificates about to expire, and handover tasks with a deadline.</p></div></div>' +
        '<div id="due-root">' + loading() + '</div>',
      actions: ''
    };
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-due]') : null;
    if (!b) return;
    var a = b.getAttribute('data-due');
    if (a === 'print') { window.print(); }
    else if (a === 'reload') {
      state.loaded = false;
      load().then(function (ok) { paint(ok ? render() : '<section class="card"><div class="card-body"><p>The list could not be read: ' + esc(state.err) + '</p></div></section>'); });
    }
  });

  if (window.SMAO_NOTICES) window.SMAO_NOTICES.onClear(function () { state.err = ''; });
  window.SMAO_DUE = { view: view, reload: function () { state.loaded = false; } };
})();
