/* HRE Solutions · Security Management
   The next 60 days: everything the register already carries a date for, that
   comes due inside the window or is already past it.

   What it reads, and only what exists:
     policies and procedures   review_due
     staff training            expires_on
     staff documents           expires_on
     staff certificates        expires_on
     handover tasks            deadline_date, while still pending
   Permits, keys and inspections carry no expiry date in this system yet, so the
   page says so at the foot instead of inventing a date for them. */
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

  /* dates are plain calendar days, so they are compared as text in ISO form */
  function iso(d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function addDays(isoDay, n) {
    var d = new Date(isoDay + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return iso(d);
  }
  function daysBetween(from, to) {
    var a = new Date(from + 'T00:00:00'), b = new Date(to + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }
  function nice(isoDay) {
    if (!isoDay) return '—';
    return new Date(isoDay + 'T00:00:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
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

  var state = { rows: [], today: '', err: '', loaded: false };

  function row(kind, title, ref, owner, date, link) {
    var days = daysBetween(state.today, date);
    return { kind: kind, title: title, ref: ref || '', owner: owner || '', date: date, days: days, link: link || '' };
  }

  function load() {
    var root = document.getElementById('due-root');
    if (root) root.innerHTML = '<section class="card"><div class="card-body"><p>Reading the registers…</p></div></section>';
    return req('app_clock?select=today').catch(function () { return []; }).then(function (c) {
      state.today = (c && c[0] && c[0].today) ? String(c[0].today).slice(0, 10) : iso(new Date());
      var until = addDays(state.today, WINDOW_DAYS);
      return Promise.all([
        req('policy_documents?select=id,number,title,kind,status,review_due,owner_name&review_due=not.is.null&order=review_due.asc&limit=500'),
        req('staff_training?select=person_code,course,provider,expires_on&expires_on=not.is.null&order=expires_on.asc&limit=1000'),
        req('staff_documents?select=person_code,kind,reference,expires_on&expires_on=not.is.null&order=expires_on.asc&limit=1000'),
        req('staff_certificates?select=person_code,name,issuer,expires_on&expires_on=not.is.null&order=expires_on.asc&limit=1000'),
        req('handover_tasks?select=id,task,owner_name,status,deadline_date&status=eq.pending&order=deadline_date.asc&limit=1000'),
        req('manpower_people?select=code,first_name,middle_name,family_name&limit=2000')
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
      '</div><p class="small muted" style="margin:10px 0 0">Every figure is counted from the rows below it.</p></div></section>' +
      section('Policies and procedures', 'Policies and procedures', 'review due, by the review date on the document') +
      section('Training', 'Training', 'expiry of a course a person has taken') +
      section('Documents', 'Documents', 'expiry of a document held for a person') +
      section('Certificates', 'Certificates', 'expiry of a certificate held for a person') +
      section('Handover tasks', 'Handover tasks', 'deadline of a task still open') +
      '<section class="card"><div class="card-head"><div><h2>What this list cannot show yet</h2></div></div>' +
      '<div class="card-body"><p class="small muted">Security permissions carry the date they were issued and signed, ' +
      'but no expiry date, so a permit cannot fall due here. Key records carry the counts of a layout, not a date. ' +
      'Inspections have no register in the system yet. Each of those needs a date field before it can appear on this list, ' +
      'and the list says so rather than guessing one.</p></div></section>';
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
          '<div id="due-root"><section class="card"><div class="card-body"><p>Reading the registers…</p></div></section></div>',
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
        '<div id="due-root"><section class="card"><div class="card-body"><p>Reading the registers…</p></div></section></div>',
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

  window.SMAO_DUE = { view: view, reload: function () { state.loaded = false; } };
})();
