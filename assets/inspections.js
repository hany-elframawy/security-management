/* HRE Solutions · Security Management
   The inspection register.

   Every inspection carried out on site, with the date it was done and the date
   the next one is due. It is a register of its own because an inspection is
   not an incident, a permit or a key: it has its own date, its own findings
   and its own next due date, and the 60-day list reads it from here.

   The list pages and searches in the database, so it holds up over years. */
(function () {
  'use strict';

  var RESULTS = [
    { id: 'ok', name: 'No findings' },
    { id: 'actions', name: 'Actions required' },
    { id: 'fail', name: 'Failed' }
  ];
  var KINDS = ['Fire safety', 'First aid', 'Electrical', 'Equipment', 'Housekeeping',
    'Perimeter and gates', 'CCTV', 'Lighting', 'Vehicles', 'Other'];

  var state = {
    list: null, form: null, msg: '', err: '', busy: false
  };

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  function CLOCK() { return window.SMAO_CLOCK; }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function root() { return document.getElementById('ins-root'); }
  function paint(html) { var el = root(); if (el) el.innerHTML = html; }

  function canWrite() {
    var r = (sess() || {}).role;
    return r === 'security_manager' || r === 'deputy_security_manager' || r === 'administrator' || r === 'admin';
  }

  function req(path, opts) {
    opts = opts || {};
    var s = sess() || {};
    var heads = {
      'Content-Type': 'application/json',
      apikey: cfg().supabaseAnonKey,
      Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey)
    };
    if (opts.prefer) heads.Prefer = opts.prefer;
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      method: opts.method || 'GET', headers: heads,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 180)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : null; });
  }

  function listState() {
    if (!state.list) {
      state.list = window.SMAO_PAGED.state({
        table: 'inspections', select: '*', order: 'inspection_date.desc',
        search: ['subject', 'area', 'inspector', 'kind'],
        dateCol: 'inspection_date', dateLabel: 'Inspected', key: 'ins'
      });
    }
    return state.list;
  }

  function load() {
    var st = listState();
    paint('<section class="card"><div class="card-body"><p>Reading the register…</p></div></section>');
    return window.SMAO_PAGED.fetch(st).then(function () {
      paint(render());
      var el = root();
      if (el) window.SMAO_PAGED.wire(el, st, function () { load(); });
    });
  }

  function resultChip(id) {
    var r = RESULTS.filter(function (x) { return x.id === id; })[0] || RESULTS[0];
    var cls = id === 'fail' ? 'late' : (id === 'actions' ? 'pend' : 'closed');
    return '<span class="ho-chip ' + cls + '">' + esc(r.name) + '</span>';
  }

  function render() {
    var st = listState();
    var rows = st.rows.map(function (r) {
      var due = r.next_due ? CLOCK().dayDiff(CLOCK().today(), r.next_due) : null;
      var dueCell = r.next_due
        ? '<span class="mono">' + esc(CLOCK().fmtDate(r.next_due)) + '</span>' +
          (due !== null && due < 0 ? ' <span class="ho-chip late">overdue ' + (-due) + '</span>'
            : (due !== null && due <= 7 ? ' <span class="ho-chip pend">in ' + due + '</span>' : ''))
        : '<span class="muted">—</span>';
      return '<tr><td class="mono">' + esc(CLOCK().fmtDate(r.inspection_date)) + '</td>' +
        '<td>' + dueCell + '</td>' +
        '<td>' + (r.zone_id
          ? '<a class="xref" href="#/locations/' + encodeURIComponent(r.zone_id) + '" title="Open the zone inspected">' + esc(r.area || '—') + '</a>'
          : esc(r.area || '—')) + '</td>' +
        '<td><strong>' + esc(r.subject) + '</strong>' +
          (r.findings ? '<br><span class="ho-sub">' + esc(String(r.findings).slice(0, 120)) + '</span>' : '') + '</td>' +
        '<td>' + esc(r.kind || '—') + '</td>' +
        '<td>' + esc(r.inspector || '—') + '</td>' +
        '<td>' + resultChip(r.result) + '</td></tr>';
    }).join('');

    var body = st.error
      ? '<p style="color:#991b1b;font-size:13px">The register could not be read: ' + esc(st.error) + '</p>'
      : (rows
        ? '<div class="table-wrap"><table class="data"><thead><tr><th>Inspected</th><th>Next due</th><th>Area</th>' +
          '<th>Subject and findings</th><th>Kind</th><th>Inspector</th><th>Result</th></tr></thead><tbody>' +
          rows + '</tbody></table></div>'
        : '<p class="muted" hidden>No inspections in the register yet.</p>');

    return (state.err ? '<p style="color:#991b1b;font-size:13px"><strong>Nothing was saved.</strong> ' + esc(state.err) + '</p>' : '') +
      (state.msg ? '<p style="color:#166534;font-size:13px">' + esc(state.msg) + '</p>' : '') +
      window.SMAO_PAGED.controls(st, { label: 'inspections', placeholder: 'Search subject, area, inspector' }) +
      '<section class="card"><div class="card-head"><div><h2>The inspection register</h2>' +
        '<div class="sub">' + (st.total === null ? '…' : st.total) + ' inspection' + (st.total === 1 ? '' : 's') +
        ' · newest first</div></div>' +
        '<div class="right"><button class="btn btn-sm" data-ins="print">Print this list</button>' +
        (canWrite() ? ' <button class="btn btn-sm btn-accent" data-ins="new">New inspection</button>' : '') +
        '</div></div><div class="card-body">' + body + '</div></section>' +
      (state.form ? formHtml() : '');
  }

  function field(id, label, hint, type, value) {
    return '<div class="fld"><label class="f-lbl" for="' + id + '">' + esc(label) + '</label>' +
      '<input class="inp" id="' + id + '" type="' + (type || 'text') + '" value="' + esc(value || '') + '"' +
      (type === 'date' ? ' placeholder="2027-01-31"' : '') + ' autocomplete="off">' +
      (hint ? '<p class="f-hint">' + esc(hint) + '</p>' : '') + '</div>';
  }

  function formHtml() {
    return '<section class="card"><div class="card-head"><div><h2>New inspection</h2>' +
      '<div class="sub" hidden>The date it was done, and the date the next one is due</div></div></div>' +
      '<div class="card-body"><div class="grid2">' +
        field('ins-date', 'Date of the inspection', 'A calendar day, 2027-01-31.', 'date') +
        field('ins-next', 'Next inspection due', 'Leave it empty if no next date is set yet.', 'date') +
        field('ins-area', 'Area or zone', 'Where it was carried out.') +
        field('ins-subject', 'What was inspected', 'The equipment, the room, the system.') +
        '<div class="fld"><label class="f-lbl" for="ins-kind">Kind</label>' +
          '<select class="inp" id="ins-kind">' + KINDS.map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('') + '</select></div>' +
        field('ins-inspector', 'Inspector', 'Who carried it out.') +
        '<div class="fld"><label class="f-lbl" for="ins-result">Result</label>' +
          '<select class="inp" id="ins-result">' + RESULTS.map(function (r) {
            return '<option value="' + r.id + '">' + esc(r.name) + '</option>'; }).join('') + '</select></div>' +
      '</div>' +
      '<div class="fld"><label class="f-lbl" for="ins-findings">Findings</label>' +
        '<textarea class="inp" id="ins-findings" rows="3"></textarea></div>' +
      '<div class="fld"><label class="f-lbl" for="ins-actions">Actions and who owns them</label>' +
        '<textarea class="inp" id="ins-actions" rows="3"></textarea></div>' +
      '<div class="k-actions">' +
        '<button class="btn btn-accent" data-ins="save">Save the inspection</button>' +
        '<button class="btn" data-ins="cancel">Cancel</button>' +
      '</div></div></section>';
  }

  function save() {
    var v = function (id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; };
    state.err = ''; state.msg = '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v('ins-date'))) {
      state.err = 'The inspection needs its date, written as 2027-01-31.'; paint(render()); return;
    }
    if (v('ins-next') && !/^\d{4}-\d{2}-\d{2}$/.test(v('ins-next'))) {
      state.err = 'The next date, if given, is written as 2027-01-31.'; paint(render()); return;
    }
    if (!v('ins-subject')) { state.err = 'Say what was inspected.'; paint(render()); return; }
    var s = sess() || {};
    req('inspections', {
      method: 'POST', prefer: 'return=minimal',
      body: [{
        inspection_date: v('ins-date'), next_due: v('ins-next') || null,
        area: v('ins-area') || null, subject: v('ins-subject'), kind: v('ins-kind') || null,
        inspector: v('ins-inspector') || null, result: v('ins-result') || 'ok',
        findings: v('ins-findings') || null, actions: v('ins-actions') || null,
        created_by_name: s.name || ''
      }]
    }).then(function () {
      state.msg = 'Inspection saved.'; state.form = false; state.list.page = 0; return load();
    }).catch(function (e) { state.err = e.message; paint(render()); });
  }

  function view() {
    window.SMAO_PAGED.css();
    window.setTimeout(function () { load(); }, 0);
    return {
      title: 'Inspections',
      html: '<div class="page-head"><div><p class="eyebrow">Workspace</p><h1>Inspections</h1>' +
        '<p class="lede" hidden>Every inspection on site, with the date it was done and the date the next one is due.</p></div></div>' +
        '<div id="ins-root"><section class="card"><div class="card-body"><p>Reading the register…</p></div></section></div>',
      actions: ''
    };
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-ins]') : null;
    if (!b) return;
    var a = b.getAttribute('data-ins');
    if (a === 'new') { state.form = true; state.msg = ''; paint(render()); }
    else if (a === 'cancel') { state.form = false; paint(render()); }
    else if (a === 'save') { save(); }
    else if (a === 'print') { window.print(); }
  });

  if (window.SMAO_NOTICES) window.SMAO_NOTICES.onClear(function () { state.msg = ''; state.err = ''; });
  window.SMAO_INSPECTIONS = { view: view, reload: function () { state.list = null; } };
})();
