/* HRE Solutions · Security Management
   Five registers: permits, training, compliance, leave, emergency contacts.
   One shape for all five: a table read a page at a time from the database, a
   form that writes a row, and the same date range and export as every other
   long register. No prose: a label, a column, a value. */
(function () {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cfg() { return window.SMAO.config.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function clock() { return window.SMAO_CLOCK; }

  function req(path, opts) {
    opts = opts || {};
    var s = sess() || {};
    var heads = {
      'Content-Type': 'application/json', apikey: cfg().supabaseAnonKey,
      Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey)
    };
    if (opts.prefer) heads.Prefer = opts.prefer;
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      method: opts.method || 'GET', headers: heads,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 200)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : null; });
  }

  var REGS = {
    permits: {
      table: 'work_permits', title: 'Permits', nav: 'manpower', eyebrow: 'People management',
      order: 'expires_on.asc', search: ['person_name', 'permit_number', 'permit_kind'],
      dateCol: 'expires_on', dateLabel: 'Expires on', label: 'permits',
      cols: [['Person', 'person_name'], ['Kind', 'permit_kind'], ['Number', 'permit_number', 'mono'],
             ['Issued', 'issued_on', 'date'], ['Expires', 'expires_on', 'expire'], ['Status', 'status', 'chip']],
      fields: [['person_name', 'Person', 'text'], ['permit_kind', 'Kind', 'text'],
               ['permit_number', 'Number', 'text'], ['issued_on', 'Issued on', 'date'],
               ['expires_on', 'Expires on', 'date']],
      statuses: ['valid', 'expired', 'cancelled']
    },
    training: {
      table: 'training_records', title: 'Training and certifications', nav: 'manpower', eyebrow: 'People management',
      order: 'expires_on.asc', search: ['person_name', 'course', 'provider'],
      dateCol: 'expires_on', dateLabel: 'Expires on', label: 'records',
      cols: [['Person', 'person_name'], ['Course', 'course'], ['Provider', 'provider'],
             ['Completed', 'completed_on', 'date'], ['Expires', 'expires_on', 'expire'], ['Status', 'status', 'chip']],
      fields: [['person_name', 'Person', 'text'], ['course', 'Course', 'text'], ['provider', 'Provider', 'text'],
               ['completed_on', 'Completed on', 'date'], ['expires_on', 'Expires on', 'date']],
      statuses: ['valid', 'expired', 'cancelled']
    },
    compliance: {
      table: 'compliance_items', title: 'Compliance', nav: 'manpower', eyebrow: 'People management',
      order: 'due_on.asc', search: ['requirement', 'reference', 'owner_name'],
      dateCol: 'due_on', dateLabel: 'Due on', label: 'items',
      cols: [['Requirement', 'requirement'], ['Reference', 'reference', 'mono'], ['Owner', 'owner_name'],
             ['Due', 'due_on', 'expire'], ['Status', 'status', 'chip']],
      fields: [['requirement', 'Requirement', 'text'], ['reference', 'Reference', 'text'],
               ['owner_name', 'Owner', 'text'], ['due_on', 'Due on', 'date']],
      statuses: ['open', 'met', 'overdue']
    },
    leave: {
      table: 'leave_records', title: 'Leave and absence', nav: 'manpower', eyebrow: 'People management',
      order: 'from_day.desc', search: ['person_name', 'leave_kind'],
      dateCol: 'from_day', dateLabel: 'From', label: 'records',
      cols: [['Person', 'person_name'], ['Kind', 'leave_kind'], ['From', 'from_day', 'date'],
             ['To', 'to_day', 'date'], ['Days', '', 'days'], ['Status', 'status', 'chip'],
             ['Approved by', 'approved_by']],
      approvers: ['security_manager', 'administrator'],
      fields: [['person_name', 'Person', 'text'], ['leave_kind', 'Kind', 'text'],
               ['from_day', 'From', 'date'], ['to_day', 'To', 'date']],
      statuses: ['approved', 'pending', 'refused']
    },
    'emergency-contacts': {
      table: 'emergency_contacts', title: 'Emergency contacts', nav: 'manpower', eyebrow: 'People management',
      order: 'contact_name.asc', search: ['contact_name', 'contact_role', 'phone', 'site'],
      dateCol: '', dateLabel: '', label: 'contacts',
      cols: [['Name', 'contact_name'], ['Role', 'contact_role'], ['Phone', 'phone', 'mono'], ['Site', 'site'],
             ['', 'is_sample', 'sample']],
      fields: [['contact_name', 'Name', 'text'], ['contact_role', 'Role', 'text'],
               ['phone', 'Phone', 'text'], ['site', 'Site', 'text']],
      statuses: []
    }
  };

  var STATES = {};

  function stateOf(key) {
    var r = REGS[key];
    if (!STATES[key]) {
      STATES[key] = {
        st: window.SMAO_PAGED.state({
          table: r.table, select: '*', order: r.order, search: r.search,
          dateCol: r.dateCol, dateLabel: r.dateLabel, key: 'reg-' + key
        }),
        form: false, msg: '', err: ''
      };
      if (window.SMAO_NOTICES) window.SMAO_NOTICES.onClear(function () { STATES[key].msg = ''; STATES[key].err = ''; });
    }
    return STATES[key];
  }

  /* Who signs a leave record off. The approver's name and the moment are kept
     on the row, so the record says who approved it. */
  function canApproveReg(r) {
    var s = sess() || {};
    return !!(r && r.approvers && r.approvers.indexOf(s.role) >= 0);
  }

  function canWrite() {
    var s = sess();
    return !!(s && s.token) && !!(window.SMAO.config.db.writesEnabled);
  }

  function daysBetween(a, b) {
    if (!a || !b) return '';
    return String(clock().dayDiff(a, b));
  }

  function cell(r, col) {
    var value = r[col[1]];
    if (col[2] === 'date') return value ? esc(clock().fmtDate(value)) : '<span class="muted">—</span>';
    if (col[2] === 'expire') {
      if (!value) return '<span class="muted">—</span>';
      return esc(clock().fmtDate(value)) + ' ' + window.SMAO_PAGED.lapseChip(value, 30);
    }
    if (col[2] === 'chip') return value ? '<span class="chip">' + esc(value) + '</span>' : '<span class="muted">—</span>';
    if (col[2] === 'sample') return r.is_sample ? '<span class="chip pending">Sample</span>' : '';
    if (col[2] === 'days') {
      var d = daysBetween(r.from_day, r.to_day);
      return d === '' ? '<span class="muted">—</span>' : String(Number(d) + 1);
    }
    return value ? esc(value) : '<span class="muted">—</span>';
  }

  function table(key, st) {
    var r = REGS[key];
    if (st.error) return '<p style="color:#991b1b;font-size:13px">The register could not be read: ' + esc(st.error) + '</p>';
    if (!st.rows.length) return '<p class="muted" hidden>No rows in the register.</p>';
    var withActions = canApproveReg(r);
    return '<div class="table-wrap"><table class="data"><thead><tr>' +
      r.cols.map(function (c) { return '<th>' + esc(c[0]) + '</th>'; }).join('') +
      '<th></th>' +
      '</tr></thead><tbody>' +
      st.rows.map(function (row) {
        var href = '#/' + key + '/record/' + esc(row.id);
        return '<tr>' + r.cols.map(function (c, ci) {
          var body = cell(row, c);
          /* The first column is the record's name: it opens the record. */
          if (ci === 0) body = '<a href="' + href + '">' + body + '</a>';
          return '<td' + (c[2] === 'mono' ? ' class="mono"' : '') + '>' + body + '</td>';
        }).join('') +
          '<td class="right">' +
            (withActions && row.status !== 'approved'
              ? '<button class="btn btn-sm btn-accent" data-rg="approve" data-key="' + esc(key) + '" data-id="' + esc(row.id) + '">Approve</button> ' +
                '<button class="btn btn-sm" data-rg="refuse" data-key="' + esc(key) + '" data-id="' + esc(row.id) + '">Refuse</button> '
              : '') +
            (canWrite() ? '<a class="btn btn-sm btn-ghost" href="#/' + key + '/edit/' + esc(row.id) + '">Edit</a>' : '') +
          '</td>' +
          '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function formHtml(key) {
    var r = REGS[key];
    var fields = r.fields.map(function (f) {
      return '<div class="fld"><label class="f-lbl" for="rg-' + f[0] + '">' + esc(f[1]) + '</label>' +
        '<input class="inp" id="rg-' + f[0] + '" type="' + f[2] + '"' +
        (f[2] === 'date' ? ' placeholder="2027-01-31"' : '') + ' autocomplete="off"></div>';
    }).join('');
    var status = r.statuses.length
      ? '<div class="fld"><label class="f-lbl" for="rg-status">Status</label><select class="inp" id="rg-status">' +
        r.statuses.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join('') + '</select></div>'
      : '';
    return '<section class="card"><div class="card-head"><div><h2>' + esc(r.title) + '</h2></div></div>' +
      '<div class="card-body"><div class="grid2">' + fields + status + '</div>' +
      '<div class="actions" style="margin-top:12px">' +
      '<button class="btn btn-accent" data-rg="save" data-key="' + esc(key) + '">Save</button>' +
      '<button class="btn" data-rg="cancel" data-key="' + esc(key) + '">Cancel</button>' +
      '</div></div></section>';
  }

  function paint(key) {
    var el = document.getElementById('rg-root');
    if (!el) return;
    var s = stateOf(key);
    el.innerHTML = (s.err ? '<p style="color:#991b1b;font-size:13px"><strong>Nothing was saved.</strong> ' + esc(s.err) + '</p>' : '') +
      (s.msg ? '<p style="color:#166534;font-size:13px">' + esc(s.msg) + '</p>' : '') +
      window.SMAO_PAGED.controls(s.st, { label: REGS[key].label, placeholder: 'Search' }) +
      '<section class="card"><div class="card-head"><div><h2>' + esc(REGS[key].title) + '</h2>' +
      '<div class="sub">' + (s.st.total === null ? '…' : s.st.total) + '</div></div>' +
      '<div class="right">' + (canWrite() ? '<button class="btn btn-sm btn-accent" data-rg="new" data-key="' + esc(key) + '">New</button>' : '') +
      '</div></div><div class="card-body">' + table(key, s.st) + '</div></section>' +
      (s.form ? formHtml(key) : '');
    window.SMAO_PAGED.wire(el, s.st, function () { load(key); });
  }

  function load(key) {
    var s = stateOf(key);
    return window.SMAO_PAGED.fetch(s.st).then(function () { paint(key); });
  }

  function save(key) {
    var r = REGS[key], s = stateOf(key);
    var row = {};
    r.fields.forEach(function (f) {
      var el = document.getElementById('rg-' + f[0]);
      var v = el ? String(el.value || '').trim() : '';
      row[f[0]] = v || null;
    });
    var missing = r.fields.filter(function (f) { return !row[f[0]]; })[0];
    if (missing) { s.err = ''; s.msg = ''; paint(key); window.alert('Put the ' + missing[1] + ' in first.'); return; }
    var st = document.getElementById('rg-status');
    if (st) row.status = st.value;
    s.err = ''; s.msg = '';
    req(r.table, { method: 'POST', prefer: 'return=representation', body: [row] })
      .then(function () {
        s.form = false;
        s.msg = 'Saved.';
        return load(key);
      })
      .catch(function (e) { s.err = e.message; paint(key); });
  }

  function decide(key, id, approve) {
    var s = stateOf(key), r = REGS[key], who = sess() || {};
    s.err = ''; s.msg = '';
    var row = { status: approve ? 'approved' : 'refused',
      approved_by: approve ? (who.name || who.username || '') : null,
      approved_at: approve ? new Date().toISOString() : null };
    req(r.table + '?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: row })
      .then(function () { s.msg = approve ? 'Approved.' : 'Refused.'; return load(key); })
      .catch(function (e) { s.err = e.message; paint(key); });
  }

  /* One row of a register, read only. The register links to it; the record
     carries the only way in to a change. */
  function one(key, id) {
    return req(REGS[key].table + '?select=*&id=eq.' + encodeURIComponent(id))
      .then(function (rows) { return (rows || [])[0] || null; });
  }

  function recordHtml(key, row) {
    var r = REGS[key];
    var rows = r.fields.map(function (f) {
      var v = row[f[0]];
      var shown = v == null || v === '' ? '<span class="muted">—</span>'
        : (f[2] === 'date' ? esc(clock().fmtDate(String(v).slice(0, 10))) : esc(v));
      return '<tr><th scope="row">' + esc(f[1]) + '</th><td>' + shown + '</td></tr>';
    }).join('');
    if (r.statuses.length) rows += '<tr><th scope="row">Status</th><td>' + (row.status ? '<span class="chip">' + esc(row.status) + '</span>' : '<span class="muted">—</span>') + '</td></tr>';
    if ('approved_by' in row) {
      rows += '<tr><th scope="row">Approved by</th><td>' + (row.approved_by ? esc(row.approved_by) : '<span class="muted">—</span>') + '</td></tr>';
      rows += '<tr><th scope="row">Approved at</th><td>' + (row.approved_at ? esc(clock().fmtStamp(row.approved_at)) : '<span class="muted">—</span>') + '</td></tr>';
    }
    if (row.is_sample) rows += '<tr><th scope="row">Sample</th><td><span class="chip pending">Sample</span></td></tr>';
    return '<div class="page-head"><div><p class="eyebrow">' + esc(r.eyebrow) + '</p><h1>' + esc(r.title) + '</h1></div>' +
        '<div class="actions">' +
          (canWrite() ? '<a class="btn btn-accent" href="#/' + key + '/edit/' + esc(row.id) + '">Edit</a>' : '') +
          '<a class="btn btn-ghost" href="#/' + key + '">Back to the register</a></div></div>' +
      '<section class="card"><div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><tbody>' +
        rows + '</tbody></table></div></div></section>';
  }

  function record(key, id) {
    return {
      title: REGS[key].title,
      html: '<div id="rg-one"><section class="card"><div class="card-body"><p class="muted">Reading the record…</p></div></section></div>',
      actions: '',
      after: function () {
        one(key, id).then(function (row) {
          var box = document.getElementById('rg-one');
          if (!box) return;
          box.innerHTML = row ? recordHtml(key, row)
            : '<section class="card"><div class="card-body"><p>That record is not in the register.</p></div></section>';
        }).catch(function (e) {
          var box = document.getElementById('rg-one');
          if (box) box.innerHTML = '<section class="card"><div class="card-body"><p>The record could not be read: ' + esc(e.message) + '</p></div></section>';
        });
      }
    };
  }

  function editHtml(key, row) {
    var r = REGS[key];
    var fields = r.fields.map(function (f) {
      var v = row[f[0]];
      return '<div class="fld"><label class="f-lbl" for="rg-' + f[0] + '">' + esc(f[1]) + '</label>' +
        '<input class="inp" id="rg-' + f[0] + '" type="' + f[2] + '"' +
        (f[2] === 'date' ? ' placeholder="2027-01-31"' : '') + ' autocomplete="off" value="' +
        esc(v == null ? '' : (f[2] === 'date' ? String(v).slice(0, 10) : v)) + '"></div>';
    }).join('');
    var status = r.statuses.length
      ? '<div class="fld"><label class="f-lbl" for="rg-status">Status</label><select class="inp" id="rg-status">' +
        r.statuses.map(function (s) { return '<option' + (row.status === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></div>'
      : '';
    return '<div class="page-head"><div><p class="eyebrow">' + esc(r.eyebrow) + '</p><h1>' + esc(r.title) + '</h1></div>' +
        '<div class="actions"><a class="btn btn-ghost" href="#/' + key + '/record/' + esc(row.id) + '">Cancel</a></div></div>' +
      '<section class="card"><div class="card-body"><div class="grid2">' + fields + status + '</div>' +
        '<div class="k-actions"><button class="btn btn-accent" data-rg="update" data-key="' + esc(key) + '" data-id="' + esc(row.id) + '">Save changes</button>' +
        '<span class="small" id="rg-one-msg"></span></div></div></section>';
  }

  function edit(key, id) {
    return {
      title: REGS[key].title,
      html: '<div id="rg-one"><section class="card"><div class="card-body"><p class="muted">Reading the record…</p></div></section></div>',
      actions: '',
      after: function () {
        one(key, id).then(function (row) {
          var box = document.getElementById('rg-one');
          if (!box) return;
          if (!row) { box.innerHTML = '<section class="card"><div class="card-body"><p>That record is not in the register.</p></div></section>'; return; }
          if (!canWrite()) { box.innerHTML = '<section class="card"><div class="card-body"><p>Your role cannot change this register.</p></div></section>'; return; }
          box.innerHTML = editHtml(key, row);
          bindAll(box);
        }).catch(function (e) {
          var box = document.getElementById('rg-one');
          if (box) box.innerHTML = '<section class="card"><div class="card-body"><p>The record could not be read: ' + esc(e.message) + '</p></div></section>';
        });
      }
    };
  }

  /* The change is written on the row the record page showed. */
  function update(key, id, b) {
    var r = REGS[key];
    var row = {};
    r.fields.forEach(function (f) {
      var el = document.getElementById('rg-' + f[0]);
      var v = el ? String(el.value || '').trim() : '';
      row[f[0]] = v || null;
    });
    var missing = r.fields.filter(function (f) { return !row[f[0]]; })[0];
    var msg = document.getElementById('rg-one-msg');
    if (missing) { if (msg) msg.textContent = 'Put the ' + missing[1] + ' in first.'; return; }
    var st = document.getElementById('rg-status');
    if (st) row.status = st.value;
    if (b) b.disabled = true;
    req(r.table + '?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: row })
      .then(function () { location.hash = '#/' + key + '/record/' + id; })
      .catch(function (e) {
        if (b) b.disabled = false;
        if (msg) msg.textContent = 'Not saved: ' + e.message;
      });
  }

  function bindAll(scope) {
    var v = scope || document.getElementById('view');
    if (!v) return;
    Array.prototype.forEach.call(v.querySelectorAll('[data-rg]'), function (el) {
      if (el.getAttribute('data-rg') !== 'update') return;
      el.onclick = function (e) { e.preventDefault(); update(el.getAttribute('data-key'), el.getAttribute('data-id'), el); };
    });
  }

  function view(key) {
    return function () {
      var s = stateOf(key);
      s.form = false;
      if (window.SMAO_PAGED) window.SMAO_PAGED.css();
      window.setTimeout(function () { load(key); }, 0);
      return {
        title: REGS[key].title,
        html: '<div class="page-head"><div><p class="eyebrow">' + esc(REGS[key].eyebrow) + '</p>' +
          '<h1>' + esc(REGS[key].title) + '</h1></div></div><div id="rg-root"></div>',
        actions: ''
      };
    };
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-rg]') : null;
    if (!b) return;
    var act = b.getAttribute('data-rg'), key = b.getAttribute('data-key');
    if (!REGS[key]) return;
    var s = stateOf(key);
    if (act === 'new') { s.form = true; s.msg = ''; s.err = ''; paint(key); }
    else if (act === 'cancel') { s.form = false; paint(key); }
    else if (act === 'save') { save(key); }
    else if (act === 'approve') { decide(key, b.getAttribute('data-id'), true); }
    else if (act === 'refuse') { decide(key, b.getAttribute('data-id'), false); }
  });

  window.SMAO_REGS = { view: view, keys: Object.keys(REGS), record: record, edit: edit };
})();
