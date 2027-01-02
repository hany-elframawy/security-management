/* HRE Solutions · Security Management
   Audits: the plan, the checklists, the audits, the findings and the corrective
   actions.

   The rule the whole section is built on: the audit does not repeat the
   inspection. Inspections, 5S and near misses are the daily work; the audit
   reads those records and asks one question — is it happening, and is it
   changing anything. Every checklist item therefore names the record it reads.

   An audit that ends at a percentage is useless. It ends in findings, each with
   an owner, a date and a re-check. The database refuses to close an audit while
   a finding has no action, and refuses to call an action verified without a
   re-check date and a name. */
(function () {
  'use strict';

  var state = {
    checklists: [], items: [], rules: [], plan: [], audits: [], results: [],
    findings: [], actions: [], runs: [], counts: {}, loaded: false, busy: false, err: ''
  };

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function CLOCK() { return window.SMAO_CLOCK; }
  function me() { var s = sess() || {}; return s.name || s.username || 'Signed-in user'; }
  function todayKey() { return CLOCK().parts(new Date()).dayKey || new Date().toISOString().slice(0, 10); }
  function day(v) { return v ? CLOCK().fmtDate(String(v).slice(0, 10)) : '—'; }
  function stamp(v) { return v ? CLOCK().fmtStamp(v) : '—'; }
  function num(n) { return Number(n || 0).toLocaleString('en-GB', { maximumFractionDigits: 1 }); }
  function monthName(m) {
    return ['January', 'February', 'March', 'April', 'May', 'June', 'July',
      'August', 'September', 'October', 'November', 'December'][Number(m) - 1] || '';
  }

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
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 240)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : []; });
  }

  /* A count, not a copy: the audit reads how many records exist, it does not
     pull them across. */
  function count(path) {
    var s = sess() || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path + '&limit=1', {
      headers: {
        apikey: cfg().supabaseAnonKey, Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey),
        Prefer: 'count=exact', Range: '0-0'
      }
    }).then(function (r) {
      var cr = r.headers.get('content-range') || '';
      var m = cr.match(/\/(\d+)/);
      return m ? Number(m[1]) : null;
    }).catch(function () { return null; });
  }

  var SOURCES = [
    ['logbook', 'logbook_entries?select=id'],
    ['handover', 'handover_tasks?select=id'],
    ['incidents', 'incidents?select=id'],
    ['near_miss', 'risk_items?select=id&kind=eq.near_miss'],
    ['inspections', 'inspections?select=id'],
    ['keys', 'keys_register?select=id'],
    ['risk_actions', 'risk_items?select=id&kind=eq.risk_action&status=neq.closed'],
    ['stock', 'supply_stock?select=id'],
    ['supply_requests', 'supply_requests?select=id'],
    ['receipts', 'supply_receipts?select=id'],
    ['issued', 'supply_issues?select=id'],
    ['roster', 'roster_entries?select=id'],
    ['attendance', 'attendance_days?select=id'],
    ['certs', 'staff_certificates?select=id'],
    ['training', 'staff_training?select=id'],
    ['people', 'people?select=id']
  ];

  function load() {
    var q = function (p) { return req(p + (p.indexOf('?') < 0 ? '?' : '&') + 'limit=20000'); };
    return Promise.all([
      q('audit_checklists?select=*&order=code.asc'),
      q('audit_checklist_items?select=*&order=position.asc'),
      q('audit_assignment_rules?select=*'),
      q('audit_plan?select=*&order=year.desc,month.desc'),
      q('audit_audits?select=*&order=created_at.desc'),
      q('audit_results?select=*'),
      q('audit_findings?select=*&order=created_at.desc'),
      q('audit_actions?select=*&order=created_at.desc'),
      q('self_audit_runs?select=*&order=run_at.desc&limit=500'),
      Promise.all(SOURCES.map(function (s) { return count(s[1]); }))
    ]).then(function (r) {
      state.checklists = r[0] || []; state.items = r[1] || []; state.rules = r[2] || [];
      state.plan = r[3] || []; state.audits = r[4] || []; state.results = r[5] || [];
      state.findings = r[6] || []; state.actions = r[7] || [];
      state.runs = r[8] || [];
      state.counts = {};
      (r[9] || []).forEach(function (n, i) { state.counts[SOURCES[i][0]] = n; });
      state.loaded = true; state.err = '';
      return true;
    }).catch(function (e) { state.err = e.message; return false; });
  }

  /* The month's assignment is made by the database, not by hand: opening the
     section asks it to fill in every month of this year up to today. */
  function assignMonths() {
    return req('rpc/audit_assign_through', { method: 'POST', body: {} })
      .catch(function () { return null; });
  }

  function root() { return document.getElementById('view'); }
  function paint(html) { var el = root(); if (el) { el.innerHTML = html; bindAll(); } }

  function checklistById(id) { return state.checklists.filter(function (c) { return c.id === id; })[0]; }
  function itemsOf(id) {
    return state.items.filter(function (i) { return i.checklist_id === id; })
      .sort(function (a, b) { return Number(a.position) - Number(b.position); });
  }
  function isSM() { var s = sess() || {}; return s.role === 'security_manager'; }
  function monthBack(n) {
    var t = todayKey().split('-');
    var y = Number(t[0]), m = Number(t[1]);
    for (var i = 0; i < n; i++) { m -= 1; if (m === 0) { m = 12; y -= 1; } }
    return { year: y, month: m };
  }

  function auditById(id) { return state.audits.filter(function (a) { return a.id === id; })[0]; }
  function resultsOf(id) { return state.results.filter(function (r) { return r.audit_id === id; }); }
  function findingsOf(id) { return state.findings.filter(function (f) { return f.audit_id === id; }); }
  function actionsOf(fid) { return state.actions.filter(function (a) { return a.finding_id === fid; }); }
  function resultOf(auditId, itemId) {
    return state.results.filter(function (r) { return r.audit_id === auditId && r.item_id === itemId; })[0];
  }
  function findingFor(auditId, itemId) {
    return state.findings.filter(function (f) { return f.audit_id === auditId && f.item_id === itemId; })[0];
  }

  function sevFlag(s) {
    if (s === 'critical') return '<span class="flag low">Critical</span>';
    if (s === 'major') return '<span class="flag warn">Major</span>';
    if (s === 'minor') return '<span class="flag info">Minor</span>';
    return '<span class="chip">Observation</span>';
  }
  function statusChip(s) {
    if (s === 'closed' || s === 'verified' || s === 'done') return '<span class="chip ok">' + esc(s) + '</span>';
    if (s === 'missed') return '<span class="flag low">missed</span>';
    return '<span class="chip">' + esc(s || 'open') + '</span>';
  }

  function subBand(sub, code, note) {
    return '<div class="sub-band"><span class="sub-k">Main category</span><span class="sub-v">Audits</span>' +
      '<span class="sub-code">' + esc(code) + '</span>' +
      '<span class="sub-k">Subcategory</span><span class="sub-v">' + esc(sub) + '</span>' +
      (note ? '<span class="sub-main">' + esc(note) + '</span>' : '') + '</div>';
  }
  function pageHead(title, sub, actions) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1><p class="muted">' + esc(sub) + '</p></div>' +
      '<div class="actions">' + (actions || '') + '</div></div>';
  }
  function fld(label, control, req2) {
    return '<label class="fld"><span class="fld-k">' + esc(label) + (req2 ? ' *' : '') + '</span>' + control + '</label>';
  }
  function printCss() {
    if (document.getElementById('au-print')) return;
    var st = document.createElement('style');
    st.id = 'au-print';
    st.textContent = [
      '@media print{',
      '  @page{size:A4 portrait;margin:12mm 12mm}',
      '  .sidebar,.topbar,.crumbs,.nav,.env,.actions,.btn,.no-print,.au-actions{display:none!important}',
      '  body{background:#fff!important;color:#000!important}',
      '  .main,#view{padding:0!important;margin:0!important;max-width:none!important}',
      '  .page-head{margin:0 0 8px!important;border:0!important;padding:0!important}',
      '  .card{box-shadow:none!important;border:1px solid #000!important;break-inside:avoid}',
      '  .card-head{border-bottom:1px solid #000!important;background:#fff!important}',
      '  .chip,.flag{border:1px solid #000!important;background:#fff!important;color:#000!important}',
      '  .sub-band{background:#fff!important;border:1px solid #000!important;border-left:4px solid #000!important;color:#000!important}',
      '  .sub-band .sub-k,.sub-band .sub-v,.sub-band .sub-code,.sub-band .sub-main{color:#000!important;background:#fff!important;border-color:#000!important}',
      '  .inp,select.inp,textarea.inp{border:0!important;border-bottom:1px dotted #000!important;border-radius:0!important;background:#fff!important;padding:1px 0!important}',
      '  table.data th,table.data td{border-bottom:1px solid #000!important;color:#000!important}',
      '  table.data th{background:#fff!important}',
      '  .au-sheet-print{display:block!important}',
      '}',
      '.au-sheet{display:none;color:#000}',
      '@media print{body.sheet-print #view>*:not(.au-sheet){display:none!important}',
      '  .au-sheet{display:block!important}}',
      '.au-sheet .sh-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:10px}',
      '.au-sheet .sh-co b{font-size:11pt}',
      '.au-sheet .sh-co div{font-size:8.5pt}',
      '.au-sheet .sh-t{text-align:right}',
      '.au-sheet .sh-t h1{font-size:15pt;margin:0 0 2px}',
      '.au-sheet .sh-t div{font-size:8.5pt}',
      '.au-sheet table{width:100%;border-collapse:collapse;font-size:9pt}',
      '.au-sheet th,.au-sheet td{border:1px solid #000;padding:4px 6px;vertical-align:top;text-align:left}',
      '.au-sheet th{background:#eee;font-size:8.5pt;text-transform:uppercase;letter-spacing:.03em}',
      '.au-sheet .sh-sec{margin:12px 0 4px;font-size:9pt;font-weight:700;text-transform:uppercase;letter-spacing:.04em}',
      '.au-sheet .sh-meta .k{width:140px;background:#eee;font-weight:600}',
      '.au-sign{display:none;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:26px}',
      '@media print{.au-sign{display:grid}}',
      '.au-sign div{border-top:1px solid #000;padding-top:4px;font-size:9pt}',
      '.au-sign div span{display:block;margin-bottom:22px;font-size:8.5pt}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function auditSheet(a, cl, items, results, findings) {
    var stampNow = (function () { try { return CLOCK().fmtStamp(new Date().toISOString()); } catch (e) { return ''; } })();
    var rows = items.map(function (it, i) {
      var r = results.filter(function (x) { return x.item_id === it.id; })[0] || {};
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(it.item) +
        '<div style="font-size:8pt">Reads: ' + esc(it.verifies || '—') + '</div></td>' +
        '<td>' + (r.result ? r.result.toUpperCase() : '—') + '</td>' +
        '<td>' + esc(r.evidence || '') + '</td></tr>';
    }).join('');
    var frows = findings.map(function (f) {
      var acts = actionsOf(f.id);
      return '<tr><td>' + esc(f.severity.toUpperCase()) + (f.repeated ? ' · repeated' : '') + '</td>' +
        '<td>' + esc(f.description) + '<div style="font-size:8pt">' + esc(f.item_text || '') + '</div></td>' +
        '<td>' + (acts.length ? acts.map(function (x) {
          return esc(x.owner_name) + ' · due ' + day(x.due_on) + ' · ' + esc(x.status);
        }).join('<br>') : 'no action recorded') + '</td></tr>';
    }).join('');
    return '<div class="au-sheet">' +
      '<div class="sh-head"><div class="sh-co"><b>HRE Solutions</b>' +
      '<div>Security and Risk Management System</div>' +
      '<div>Project National Sky · Service provider Musanda Security Services</div></div>' +
      '<div class="sh-t"><h1>Audit report</h1><div>' + esc(a.number || '') + '</div>' +
      '<div>Printed ' + esc(stampNow) + '</div></div></div>' +
      '<table class="sh-meta"><tbody>' +
      '<tr><td class="k">Audit</td><td>' + esc(a.number || '') + '</td><td class="k">Date</td><td>' + day(a.audit_date) + '</td></tr>' +
      '<tr><td class="k">Auditor</td><td>' + esc(a.auditor_name || '—') + '</td><td class="k">Area</td><td>' + esc(a.area || '—') + '</td></tr>' +
      '<tr><td class="k">Checklist</td><td>' + esc(cl ? cl.name : '—') + '</td><td class="k">Score</td><td>' +
        (a.score == null ? '—' : num(a.score) + '%') + ' (' + a.items_pass + ' pass, ' + a.items_fail + ' fail, ' + a.items_na + ' n/a)</td></tr>' +
      '</tbody></table>' +
      '<div class="sh-sec">What was checked, and what it read</div>' +
      '<table><thead><tr><th style="width:28px">#</th><th>Item</th><th style="width:70px">Result</th><th style="width:180px">Evidence</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4">Nothing scored yet.</td></tr>') + '</tbody></table>' +
      '<div class="sh-sec">Findings and what fixes them</div>' +
      '<table><thead><tr><th style="width:110px">Severity</th><th>Finding</th><th style="width:200px">Owner, date and re-check</th></tr></thead><tbody>' +
      (frows || '<tr><td colspan="3">No findings recorded.</td></tr>') + '</tbody></table>' +
      '<div class="au-sign"><div><span>Auditor</span>Name and signature</div>' +
      '<div><span>Area owner</span>Name and signature</div>' +
      '<div><span>Security Manager</span>Name and signature</div></div>' +
      '</div>';
  }

  /* ------------------------------------------------------------------ hub */
  function viewHub() {
    var thisMonth = state.plan.filter(function (p) {
      var d = CLOCK().parts(new Date());
      return Number(p.year) === Number(d.y) && Number(p.month) === Number(d.m);
    });
    var mine = thisMonth.filter(function (p) { return p.auditor_name === me(); });
    var openF = state.findings.filter(function (f) { return f.status === 'open'; });
    var late = state.actions.filter(function (a) {
      return a.status !== 'verified' && a.due_on && String(a.due_on) < todayKey();
    });
    var tile = function (href, title, desc, chip) {
      return '<a class="tile" href="' + href + '"><div class="tile-top"><span class="tile-t">' + esc(title) + '</span>' + (chip || '') + '</div>' +
        '<p class="tile-d">' + esc(desc) + '</p></a>';
    };
    return {
      title: 'Audits',
      html: subBand('Audit plan', 'AUD-000', 'The audit verifies the daily records; it does not repeat the inspection') +
        pageHead('Audits', 'Six subcategories, one question: is it happening, and is it changing anything',
          '<button class="btn btn-sm" data-au="print">Print</button>') +
        '<div class="kpis">' +
        '<div class="kpi"><div class="k-k">This month assigned</div><div class="k-v">' + thisMonth.length + '</div><div class="k-s">' + mine.length + ' are yours</div></div>' +
        '<div class="kpi"><div class="k-k">Audits recorded</div><div class="k-v">' + state.audits.length + '</div><div class="k-s">' + state.audits.filter(function (a) { return a.status === 'closed'; }).length + ' closed</div></div>' +
        '<div class="kpi"><div class="k-k">Open findings</div><div class="k-v">' + openF.length + '</div><div class="k-s">' + openF.filter(function (f) { return f.repeated; }).length + ' repeated</div></div>' +
        '<div class="kpi"><div class="k-k">Actions past their date</div><div class="k-v">' + late.length + '</div><div class="k-s">owner and date on every one</div></div>' +
        '</div>' +
        '<div class="tiles">' +
        tile('#/audits/plan', 'Audit plan', 'Which audit, which area, which auditor, which month. The month is assigned by the database at the start of it.', '<span class="chip">' + thisMonth.length + ' this month</span>') +
        tile('#/audits/checklists', 'Checklists', 'Templates with sections and items. Every item names the record it reads, so the audit never repeats the inspection.', '<span class="chip">' + state.checklists.length + ' templates</span>') +
        tile('#/audits/register', 'Audits', 'The register: number, date, auditor, scope, score, status.', '<span class="chip">' + state.audits.length + ' recorded</span>') +
        tile('#/audits/findings', 'Findings', 'Critical, major, minor or observation, tied to the checklist item, with the evidence. A repeat escalates itself.', '<span class="chip">' + openF.length + ' open</span>') +
        tile('#/audits/actions', 'Corrective actions', 'Owner, due date, status. An action closes only when a re-check confirms it.', '<span class="chip">' + state.actions.length + ' actions</span>') +
        tile('#/audits/mine', 'My audits', 'What each auditor carries this month, and what is overdue.', '<span class="chip">' + mine.length + ' mine</span>') +
        '</div>'
    };
  }

  /* ----------------------------------------------------------------- plan */
  function viewPlan() {
    var d = CLOCK().parts(new Date());
    var year = Number(d.y);
    var rows = state.plan.filter(function (p) { return Number(p.year) === year; })
      .sort(function (a, b) { return Number(b.month) - Number(a.month) || String(a.area).localeCompare(String(b.area)); });
    var body = rows.map(function (p) {
      var cl = checklistById(p.checklist_id);
      return '<tr><td>' + esc(monthName(p.month)) + ' ' + p.year + '</td>' +
        '<td><b>' + esc(p.area) + '</b></td>' +
        '<td>' + esc(cl ? cl.name : '—') + '<div class="small muted">' + esc(cl ? cl.code : '') + '</div></td>' +
        '<td>' + esc(p.auditor_name) + '</td>' +
        '<td>' + statusChip(p.status) + '</td>' +
        '<td>' + (p.audit_id
          ? '<a class="btn btn-sm" href="#/audits/' + esc(p.audit_id) + '">Open</a>'
          : '<button class="btn btn-primary btn-sm" data-au="audit-start" data-id="' + esc(p.id) + '">Start the audit</button>') +
        '</td></tr>';
    }).join('');
    var rules = state.rules.filter(function (r) { return r.active; }).map(function (r) {
      var cl = checklistById(r.checklist_id);
      return '<tr><td><b>' + esc(r.area) + '</b></td><td>' + esc(cl ? cl.name : '—') + '</td>' +
        '<td>' + esc(r.auditor_name) + '</td></tr>';
    }).join('');
    return {
      title: 'Audit plan',
      html: subBand('Audit plan', 'AUD-PLN-01', 'Assigned by the database at the start of each month') +
        pageHead('Audit plan', 'Every month, every area, one auditor named',
          '<button class="btn btn-sm" data-au="print">Print</button>' +
          '<a class="btn btn-sm" href="#/audits/self">Self audit reports</a>' +
          (isSM() ? '<select class="inp" id="self-period" style="max-width:160px;display:inline-block">' +
            '<option value="0">This month</option><option value="1">Last month</option></select>' +
            '<button class="btn btn-primary btn-sm" data-au="self-run">Run self auditor</button>' : '') +
          '<button class="btn btn-sm" data-au="assign-now">Assign this month now</button>') +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>This year</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Month</th><th>Area</th><th>Checklist</th><th>Auditor</th><th>Status</th><th></th></tr></thead><tbody>' +
        (body || '<tr><td colspan="6" class="muted">Nothing assigned yet this year.</td></tr>') +
        '</tbody></table></div></div></div>' +
        '<div class="card"><div class="card-head"><h2>The standing rules</h2></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Area</th><th>Checklist</th><th>Auditor</th></tr></thead><tbody>' + (rules || '<tr><td colspan="3" class="muted">No rules.</td></tr>') +
        '</tbody></table></div><div class="card-foot"><span class="chip">One rule per area: the same audit, the same person, every month</span></div></div></div>'
    };
  }

  /* ------------------------------------------------------------ checklists */
  function viewChecklists() {
    var rows = state.checklists.map(function (c) {
      var items = itemsOf(c.id);
      return '<tr><td class="mono">' + esc(c.code) + '</td>' +
        '<td><b>' + esc(c.name) + '</b><div class="small muted">' + esc(c.note || '') + '</div></td>' +
        '<td>' + esc(c.area) + '</td><td class="num">' + items.length + '</td>' +
        '<td><a class="btn btn-sm" href="#/audits/checklists/' + esc(c.id) + '">Open</a></td></tr>';
    }).join('');
    return {
      title: 'Checklists',
      html: subBand('Checklists', 'AUD-CHK-01', 'Each item names the record it reads') +
        pageHead('Checklists', 'Templates: sections, items, and the record each item verifies',
          '<button class="btn btn-sm" data-au="print">Print</button>') +
        '<div class="card"><div class="card-head"><h2>Templates</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Code</th><th>Checklist</th><th>Area</th><th class="num">Items</th><th></th></tr></thead><tbody>' +
        rows + '</tbody></table></div></div></div>'
    };
  }

  function viewChecklist(id) {
    var c = checklistById(id);
    if (!c) return { title: 'Checklist', html: '<div class="page-head"><h1>Checklist not found</h1></div>' };
    var items = itemsOf(id);
    var sections = [];
    items.forEach(function (i) { if (sections.indexOf(i.section) < 0) sections.push(i.section); });
    var body = sections.map(function (s) {
      var rows = items.filter(function (i) { return i.section === s; }).map(function (i, n) {
        var live = state.counts[i.source_key];
        return '<tr><td class="mono">' + (n + 1) + '</td>' +
          '<td><b>' + esc(i.item) + '</b></td>' +
          '<td>' + esc(i.verifies || '—') +
          '<div class="small muted">' + (live == null ? 'record' : live + ' on record') + '</div></td>' +
          '<td style="width:90px">' + (isSM()
            ? '<input class="inp" type="number" min="0" step="0.5" data-witem="' + esc(i.id) + '" value="' + Number(i.weight == null ? 1 : i.weight) + '">'
            : String(Number(i.weight == null ? 1 : i.weight))) + '</td>' +
          '<td>' + (i.source_link ? '<a class="btn btn-sm" href="' + esc(i.source_link) + '">Open the record</a>' : '') + '</td></tr>';
      }).join('');
      return '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>' + esc(s) + '</h2>' +
        '<div class="right"><span class="chip">' + items.filter(function (i) { return i.section === s; }).length + ' items</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th style="width:34px">#</th><th>Item</th><th>It reads</th><th>Weight</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div></div>';
    }).join('');
    return {
      title: c.name,
      html: subBand('Checklists', c.code, c.area) +
        pageHead(c.name, c.note || 'Sections and items',
          '<button class="btn btn-sm" data-au="print">Print</button>' +
          (isSM() ? '<button class="btn btn-primary btn-sm" data-au="weights-save">Save weights</button>' : '') +
          '<a class="btn btn-sm" href="#/audits/checklists">All checklists</a>') +
        body
    };
  }

  /* --------------------------------------------------------------- register */
  function viewRegister() {
    var rows = state.audits.map(function (a) {
      var cl = checklistById(a.checklist_id);
      return '<tr><td class="mono">' + esc(a.number) + '</td><td>' + day(a.audit_date) + '</td>' +
        '<td>' + esc(a.auditor_name || '—') + '</td><td>' + esc(a.area || '—') + '</td>' +
        '<td>' + esc(cl ? cl.name : '—') + '</td>' +
        '<td class="num">' + (a.score == null ? '—' : num(a.score) + '%') + '</td>' +
        '<td class="num">' + findingsOf(a.id).length + '</td>' +
        '<td>' + statusChip(a.status) + '</td>' +
        '<td><a class="btn btn-sm" href="#/audits/' + esc(a.id) + '">Open</a></td></tr>';
    }).join('');
    return {
      title: 'Audits',
      html: subBand('Audits', 'AUD-REG-01', 'The register: number, date, auditor, scope, score, status') +
        pageHead('Audits', 'Every audit ever recorded stays on this list',
          '<button class="btn btn-sm" data-au="print">Print</button>' +
          '<a class="btn btn-primary btn-sm" href="#/audits/mine">Start from my list</a>') +
        '<div class="card"><div class="card-head"><h2>Audit register</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Number</th><th>Date</th><th>Auditor</th><th>Area</th><th>Checklist</th>' +
        '<th class="num">Score</th><th class="num">Findings</th><th>Status</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="9" class="muted">No audit has been recorded yet.</td></tr>') +
        '</tbody></table></div></div></div>'
    };
  }

  /* ------------------------------------------------------------ one audit */
  function viewAudit(id) {
    var a = auditById(id);
    if (!a) return { title: 'Audit', html: '<div class="page-head"><h1>Audit not found</h1></div>' };
    var cl = checklistById(a.checklist_id);
    var items = itemsOf(a.checklist_id);
    var res = resultsOf(id);
    var finds = findingsOf(id);
    var scored = res.length;
    var nPass = res.filter(function (r) { return r.result === 'pass'; }).length;
    var nFail = res.filter(function (r) { return r.result === 'fail'; }).length;
    var passRate = (nPass + nFail) ? Math.round((nPass / (nPass + nFail)) * 100) + '%' : '—';
    /* What the auditor was sent to do, from the plan row this audit came from. */
    var plan = a.plan_id ? state.plan.filter(function (p) { return p.id === a.plan_id; })[0] : null;
    var sections = [];
    items.forEach(function (i) { if (sections.indexOf(i.section) < 0) sections.push(i.section); });

    var scoreCard = '<div class="kpis">' +
      '<div class="kpi"><div class="k-k">Scored</div><div class="k-v">' + scored + ' / ' + items.length + '</div><div class="k-s">of the checklist</div></div>' +
      '<div class="kpi"><div class="k-k">Pass rate</div><div class="k-v">' + passRate + '</div><div class="k-s">pass against pass and fail</div></div>' +
      '<div class="kpi"><div class="k-k">Findings</div><div class="k-v">' + finds.length + '</div><div class="k-s">' + finds.filter(function (f) { return f.repeated; }).length + ' repeated</div></div>' +
      '<div class="kpi"><div class="k-k">Open actions</div><div class="k-v">' + state.actions.filter(function (x) { return x.audit_id === id && x.status !== 'verified'; }).length + '</div><div class="k-s">with an owner and a date</div></div>' +
      '</div>';

    var table = sections.map(function (s) {
      var rows = items.filter(function (i) { return i.section === s; }).map(function (i, n) {
        var r = resultOf(id, i.id) || {};
        var f = findingFor(id, i.id);
        var btn = function (val, label, cls) {
          var on = r.result === val;
          return '<button class="btn btn-sm' + (on ? ' ' + (cls || 'btn-primary') : '') + '" data-au="res-set" data-id="' + esc(i.id) + '" data-val="' + val + '">' + label + '</button>';
        };
        var live = state.counts[i.source_key];
        return '<tr><td class="mono">' + (n + 1) + '</td>' +
          '<td><b>' + esc(i.item) + '</b>' +
          '<div class="small muted">Reads: ' + (i.source_link
            ? '<a href="' + esc(i.source_link) + '">' + esc(i.verifies || i.source_link) + '</a>'
            : esc(i.verifies || '—')) + (live == null ? '' : ' · ' + live + ' on record') + '</div></td>' +
          '<td class="au-actions" style="white-space:nowrap">' + btn('pass', 'Pass', 'btn-primary') + ' ' +
            btn('fail', 'Fail', 'btn-primary') + ' ' + btn('na', 'N/A', 'btn-primary') + '</td>' +
          '<td><input class="inp" data-ev="' + esc(i.id) + '" value="' + esc(r.evidence || '') + '" placeholder="What the record shows"></td>' +
          '<td>' + (f ? sevFlag(f.severity) + (f.repeated ? ' <span class="flag low">repeated</span>' : '') : (r.result === 'fail' ? '<span class="flag warn">finding to record</span>' : '')) + '</td></tr>';
      }).join('');
      return '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>' + esc(s) + '</h2></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th style="width:34px">#</th><th>Item</th><th style="width:190px">Result</th><th style="width:240px">Evidence</th><th style="width:150px">Finding</th></tr></thead><tbody>' +
        rows + '</tbody></table></div></div></div>';
    }).join('');

    var toRecord = items.filter(function (i) {
      var r = resultOf(id, i.id);
      return r && r.result === 'fail' && !findingFor(id, i.id);
    });
    var recordCard = toRecord.length ? '<div class="card" style="margin-bottom:16px;border-left:5px solid #b45309">' +
      '<div class="card-head"><h2>Failed items with no finding yet</h2><div class="right"><span class="flag warn">' + toRecord.length + '</span></div></div>' +
      '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
      '<th>Item</th><th style="width:150px">Severity</th><th>What is wrong</th><th style="width:120px"></th></tr></thead><tbody>' +
      toRecord.map(function (i) {
        return '<tr><td><b>' + esc(i.item) + '</b></td>' +
          '<td><select class="inp" id="au-sev-' + esc(i.id) + '">' +
          '<option value="observation">Observation</option><option value="minor" selected>Minor</option>' +
          '<option value="major">Major</option><option value="critical">Critical</option></select></td>' +
          '<td><input class="inp" id="au-desc-' + esc(i.id) + '" placeholder="What the record shows, and what is missing"></td>' +
          '<td><button class="btn btn-primary btn-sm" data-au="finding-new" data-id="' + esc(i.id) + '">Record</button></td></tr>';
      }).join('') + '</tbody></table></div></div></div>' : '';

    var findingsCard = '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Findings</h2>' +
      '<div class="right"><span class="chip">' + finds.length + '</span></div></div>' +
      '<div class="card-body" style="padding:0">' + (finds.length ? '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th style="width:120px">Severity</th><th>Finding</th><th>Corrective actions</th><th style="width:120px"></th></tr></thead><tbody>' +
        finds.map(function (f) {
          var acts = actionsOf(f.id);
          return '<tr><td>' + sevFlag(f.severity) + (f.repeated ? '<div class="small muted">repeated · was ' + esc(f.escalated_from || '—') + '</div>' : '') + '</td>' +
            '<td><b>' + esc(f.description) + '</b><div class="small muted">' + esc(f.item_text || '') + '</div>' +
            (f.evidence ? '<div class="small muted">Evidence: ' + esc(f.evidence) + '</div>' : '') + '</td>' +
            '<td>' + (acts.length ? acts.map(function (x) {
              return '<div class="small">' + esc(x.action) + ' — <b>' + esc(x.owner_name) + '</b>, due ' + day(x.due_on) + ' ' +
                statusChip(x.status) +
                (x.status !== 'verified' ? ' <button class="btn btn-sm" data-au="action-done" data-id="' + esc(x.id) + '">Done</button>' +
                  ' <button class="btn btn-sm" data-au="action-verify" data-id="' + esc(x.id) + '">Re-checked</button>' : '') + '</div>';
            }).join('') : '<div class="small muted">No action yet. A finding without an owner and a date is not a finding.</div>') +
            '<div class="small" style="margin-top:6px"><input class="inp" id="au-act-' + esc(f.id) + '" placeholder="What will be done" style="width:46%"> ' +
            '<input class="inp" id="au-own-' + esc(f.id) + '" placeholder="Owner" style="width:22%"> ' +
            '<input class="inp" id="au-due-' + esc(f.id) + '" type="date" style="width:22%"> ' +
            '<button class="btn btn-sm" data-au="action-new" data-id="' + esc(f.id) + '">Add action</button></div></td>' +
            '<td>' + (f.status === 'open' ? '<button class="btn btn-sm" data-au="finding-close" data-id="' + esc(f.id) + '">Close</button>' : '<span class="chip ok">closed</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<div class="card-body"><p class="muted">No findings yet. A clean audit is still a result: it says the records exist and they are working.</p></div>') +
      '</div></div>';

    var actions = '<div class="actions">' +
      '<button class="btn btn-sm" data-au="print">Print</button>' +
      '<a class="btn btn-sm" href="#/audits/register">The register</a>' +
      (a.status === 'open' ? '<button class="btn btn-primary btn-sm" data-au="audit-close" data-id="' + esc(a.id) + '">Close the audit</button>' : '<span class="chip ok">closed</span>') +
      '</div>';

    var actionCard = '<div class="card" style="margin-bottom:16px"><div class="card-head">' +
        '<div><h2>Required action</h2></div>' +
        '<div class="right">' + statusChip(a.status) + '</div></div>' +
      '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><tbody>' +
        '<tr><th scope="row">Audit</th><td class="mono">' + esc(a.number) + '</td></tr>' +
        '<tr><th scope="row">Auditor</th><td>' + esc(a.auditor_name || '—') + '</td></tr>' +
        '<tr><th scope="row">Date</th><td>' + day(a.audit_date) + '</td></tr>' +
        '<tr><th scope="row">Area</th><td>' + esc(a.area || '—') + '</td></tr>' +
        (plan ? '<tr><th scope="row">Month</th><td>' + esc(monthName(plan.month) + ' ' + plan.year) + '</td></tr>' : '') +
        '<tr><th scope="row">Checklist</th><td>' + (cl ? '<span class="mono">' + esc(cl.code) + '</span> ' + esc(cl.name) : '—') + '</td></tr>' +
        '<tr><th scope="row">Items</th><td>' + items.length + '</td></tr>' +
        (cl && cl.note ? '<tr><th scope="row">Checks</th><td>' + esc(cl.note) + '</td></tr>' : '') +
      '</tbody></table></div></div></div>';

    var resultCard = '<div class="card" style="margin-bottom:16px"><div class="card-head">' +
        '<div><h2>Score and notes</h2></div></div>' +
      '<div class="card-body"><div class="grid2">' +
        '<div class="fld"><label class="f-lbl" for="au-score">Score (%)</label>' +
          '<input class="inp" id="au-score" type="number" min="0" max="100" step="1" value="' +
            (a.score == null ? '' : Number(a.score)) + '"></div>' +
      '</div>' +
      '<div class="fld"><label class="f-lbl" for="au-notes">Notes</label>' +
        '<textarea class="inp" id="au-notes" rows="4">' + esc(a.summary || '') + '</textarea></div>' +
      '<div class="k-actions"><button class="btn btn-accent" data-au="score-save" data-id="' + esc(a.id) + '">Save score</button>' +
        (a.score == null && !a.summary ? '' : '<span class="small muted">Saved ' + esc(stamp(a.closed_at || a.created_at)) + '</span>') +
      '</div></div></div>';

    return {
      title: 'Audit ' + a.number,
      html: subBand('Audits', a.number, a.area || '') +
        pageHead('Audit ' + a.number, 'Auditor ' + (a.auditor_name || '—') + ' · ' + day(a.audit_date) +
          ' · ' + (cl ? cl.name : 'no checklist'), actions) +
        actionCard + scoreCard + recordCard + table + resultCard + findingsCard + auditSheet(a, cl, items, res, finds)
    };
  }

  /* ---------------------------------------------------------- self auditor */
  function runById(id) { return (state.runs || []).filter(function (r) { return r.id === id; })[0]; }

  function viewSelfRuns() {
    var rows = (state.runs || []).map(function (r) {
      return '<tr><td class="mono"><a href="#/audits/self/' + esc(r.id) + '">' + esc(monthName(r.month) + ' ' + r.year) + '</a></td>' +
        '<td><b>' + (r.total == null ? '—' : num(r.total) + ' / 100') + '</b></td>' +
        '<td>' + r.items_scored + ' / ' + r.items_total + '</td>' +
        '<td>' + esc(r.method === 'auto' ? 'Automatic' : 'By the Security Manager') + '</td>' +
        '<td>' + esc(r.run_by || '—') + '</td>' +
        '<td class="muted">' + stamp(r.run_at) + '</td></tr>';
    }).join('');
    return {
      title: 'Self audit',
      html: subBand('Self audit', 'AUD-SELF-01', 'The system checked against itself') +
        pageHead('Self audit', 'Every run, with its date and its total',
          '<a class="btn btn-sm" href="#/audits/plan">Audit plan</a>') +
        '<div class="card"><div class="card-head"><h2>Runs</h2><div class="right"><span class="chip">' + (state.runs || []).length + '</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Period</th><th>Total</th><th>Items scored</th><th>Run</th><th>By</th><th>When</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="6" class="muted">No run yet.</td></tr>') +
        '</tbody></table></div></div></div>'
    };
  }

  function viewSelfRun(id) {
    var r = runById(id);
    if (!r) {
      return {
        title: 'Self audit',
        html: '<div id="self-root"><section class="card"><div class="card-body"><p class="muted">Reading the run…</p></div></section></div>',
        actions: '',
        after: function () {
          req('self_audit_runs?select=*&id=eq.' + encodeURIComponent(id)).then(function (rows) {
            var row = (rows || [])[0];
            var box = document.getElementById('self-root');
            if (!box) return;
            if (!row) { box.innerHTML = '<section class="card"><div class="card-body"><p>That run is not there.</p></div></section>'; return; }
            state.runs = (state.runs || []).concat([row]);
            var out = viewSelfRun(id);
            box.innerHTML = out.html;
            if (out.after) out.after();
          }).catch(function (e) {
            var box = document.getElementById('self-root');
            if (box) box.innerHTML = '<section class="card"><div class="card-body"><p>The run could not be read: ' + esc(e.message) + '</p></div></section>';
          });
        }
      };
    }
    var items = r.report || [];
    var missing = items.filter(function (i) { return i.missing; });
    var rows = items.map(function (i) {
      return '<tr><td class="mono">' + esc(i.checklist || '') + '</td>' +
        '<td><b>' + esc(i.item || '') + '</b><div class="small muted">' + esc(i.section || '') + '</div></td>' +
        '<td>' + esc(i.verifies || '—') + '</td>' +
        '<td class="num">' + (i.weight == null ? '—' : i.weight) + '</td>' +
        '<td class="num">' + (i.records == null ? '—' : i.records) + '</td>' +
        '<td class="num"><b>' + (i.score == null ? '—' : i.score) + '</b></td>' +
        '<td>' + (i.score === 100 ? '<span class="chip ok">Done</span>'
          : i.score === 0 ? '<span class="flag warn">Not done</span>'
          : '<span class="chip">—</span>') +
          (i.missing ? '<div class="small muted">' + esc(i.missing) + '</div>' : '') + '</td></tr>';
    }).join('');
    return {
      title: 'Self audit ' + monthName(r.month) + ' ' + r.year,
      html: subBand('Self audit', 'AUD-SELF-01', monthName(r.month) + ' ' + r.year) +
        pageHead('Self audit · ' + monthName(r.month) + ' ' + r.year,
          (r.method === 'auto' ? 'Automatic run' : 'Run by the Security Manager') + ' · ' + stamp(r.run_at),
          '<button class="btn btn-sm" data-au="print">Print</button>' +
          '<a class="btn btn-sm" href="#/audits/self">All runs</a>') +
        '<div class="kpis">' +
          '<div class="kpi"><div class="k-k">Total</div><div class="k-v">' + (r.total == null ? '—' : num(r.total) + ' / 100') + '</div><div class="k-s">weighted average</div></div>' +
          '<div class="kpi"><div class="k-k">Items scored</div><div class="k-v">' + r.items_scored + ' / ' + r.items_total + '</div><div class="k-s">of every checklist</div></div>' +
          '<div class="kpi"><div class="k-k">Missing</div><div class="k-v">' + missing.length + '</div><div class="k-s">items with no record</div></div>' +
          '<div class="kpi"><div class="k-k">Run by</div><div class="k-v" style="font-size:16px">' + esc(r.run_by || '—') + '</div><div class="k-s">' + (r.method === 'auto' ? 'automatic' : 'manual') + '</div></div>' +
        '</div>' +
        '<div class="card"><div class="card-head"><h2>Items</h2><div class="right"><span class="chip">' + items.length + '</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Checklist</th><th>Item</th><th>Reads</th><th>Weight</th><th>Records</th><th>Score</th><th>Result</th></tr></thead><tbody>' +
        rows + '</tbody></table></div></div></div>'
    };
  }

  /* -------------------------------------------------------------- findings */
  function viewFindings() {
    var rows = state.findings.map(function (f) {
      var a = auditById(f.audit_id) || {};
      var acts = actionsOf(f.id);
      return '<tr><td>' + sevFlag(f.severity) + (f.repeated ? '<div class="small muted">repeated</div>' : '') + '</td>' +
        '<td><b>' + esc(f.description) + '</b><div class="small muted">' + esc(f.item_text || '') + '</div></td>' +
        '<td>' + esc(a.number || '—') + '<div class="small muted">' + day(a.audit_date) + '</div></td>' +
        '<td>' + (acts.length ? acts.map(function (x) { return esc(x.owner_name) + ' · ' + day(x.due_on) + ' · ' + esc(x.status); }).join('<br>') : '<span class="flag warn">no action</span>') + '</td>' +
        '<td>' + statusChip(f.status) + '</td>' +
        '<td><a class="btn btn-sm" href="#/audits/' + esc(f.audit_id) + '">Open</a></td></tr>';
    }).join('');
    return {
      title: 'Findings',
      html: subBand('Findings', 'AUD-FND-01', 'Critical, major, minor or observation — and a repeat escalates itself') +
        pageHead('Findings', 'What the audits found, and who owns it',
          '<button class="btn btn-sm" data-au="print">Print</button>') +
        '<div class="card"><div class="card-head"><h2>Every finding</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th style="width:130px">Severity</th><th>Finding</th><th>Audit</th><th>Corrective action</th><th>Status</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="6" class="muted">No findings yet.</td></tr>') + '</tbody></table></div></div></div>'
    };
  }

  /* --------------------------------------------------------------- actions */
  function viewActions() {
    var late = 0;
    var rows = state.actions.map(function (x) {
      var f = state.findings.filter(function (y) { return y.id === x.finding_id; })[0] || {};
      var a = auditById(x.audit_id) || {};
      var isLate = x.status !== 'verified' && x.due_on && String(x.due_on) < todayKey();
      if (isLate) late++;
      return '<tr><td><b>' + esc(x.action) + '</b><div class="small muted">' + esc(f.description || '') + '</div></td>' +
        '<td>' + esc(x.owner_name) + '</td><td>' + day(x.due_on) + (isLate ? ' <span class="flag low">late</span>' : '') + '</td>' +
        '<td>' + statusChip(x.status) + (x.recheck_on ? '<div class="small muted">re-checked ' + day(x.recheck_on) + ' by ' + esc(x.recheck_by || '') + '</div>' : '') + '</td>' +
        '<td>' + esc(a.number || '—') + '</td>' +
        '<td>' + (x.status !== 'verified'
          ? '<button class="btn btn-sm" data-au="action-done" data-id="' + esc(x.id) + '">Done</button> ' +
            '<button class="btn btn-sm" data-au="action-verify" data-id="' + esc(x.id) + '">Re-checked</button>'
          : '<span class="chip ok">verified</span>') + '</td></tr>';
    }).join('');
    return {
      title: 'Corrective actions',
      html: subBand('Corrective actions', 'AUD-ACT-01', 'Owner, date, and a re-check before it closes') +
        pageHead('Corrective actions', 'An action closes only when a re-check confirms it',
          '<button class="btn btn-sm" data-au="print">Print</button>') +
        '<div class="kpis">' +
        '<div class="kpi"><div class="k-k">Actions</div><div class="k-v">' + state.actions.length + '</div><div class="k-s">from every audit</div></div>' +
        '<div class="kpi"><div class="k-k">Past their date</div><div class="k-v">' + late + '</div><div class="k-s">still open</div></div>' +
        '<div class="kpi"><div class="k-k">Verified</div><div class="k-v">' + state.actions.filter(function (x) { return x.status === 'verified'; }).length + '</div><div class="k-s">after a re-check</div></div>' +
        '</div>' +
        '<div class="card"><div class="card-head"><h2>Every action</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Action</th><th>Owner</th><th>Due</th><th>Status</th><th>Audit</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="6" class="muted">No corrective action has been raised yet.</td></tr>') + '</tbody></table></div></div></div>'
    };
  }

  /* -------------------------------------------------------------- my audits */
  function viewMine() {
    var d = CLOCK().parts(new Date());
    var mine = state.plan.filter(function (p) {
      return Number(p.year) === Number(d.y) && Number(p.month) === Number(d.m) && p.auditor_name === me();
    });
    var myFindings = state.findings.filter(function (f) {
      var a = auditById(f.audit_id) || {};
      return a.auditor_name === me() && f.status === 'open';
    });
    var cards = mine.map(function (p) {
      var cl = checklistById(p.checklist_id);
      return '<div class="card" style="margin-bottom:14px"><div class="card-head"><h2>' + esc(p.area) + '</h2>' +
        '<div class="right">' + statusChip(p.status) + '</div></div>' +
        '<div class="card-body"><ul class="status-list">' +
        '<li><span class="k">Checklist</span><span class="v">' + esc(cl ? cl.name : '—') + '</span></li>' +
        '<li><span class="k">Month</span><span class="v">' + esc(monthName(p.month)) + ' ' + p.year + '</span></li>' +
        '<li><span class="k">Items</span><span class="v">' + (cl ? itemsOf(cl.id).length : 0) + '</span></li>' +
        '</ul><div style="margin-top:10px">' + (p.audit_id
          ? '<a class="btn btn-primary btn-sm" href="#/audits/' + esc(p.audit_id) + '">Continue the audit</a>'
          : '<button class="btn btn-primary btn-sm" data-au="audit-start" data-id="' + esc(p.id) + '">Start the audit</button>') +
        '</div></div></div>';
    }).join('');
    return {
      title: 'My audits',
      html: subBand('My audits', 'AUD-MY-01', 'What this auditor carries this month') +
        pageHead('My audits', me() + ' · ' + esc(monthName(d.m)) + ' ' + d.y,
          '<button class="btn btn-sm" data-au="print">Print</button>' +
          '<a class="btn btn-sm" href="#/audits/plan">The whole plan</a>') +
        (cards || '<div class="card"><div class="card-body"><p class="muted">Nothing is assigned to you this month. The assignment is made by the database at the start of the month.</p></div></div>') +
        '<div class="card"><div class="card-head"><h2>Your open findings</h2><div class="right"><span class="chip">' + myFindings.length + '</span></div></div>' +
        '<div class="card-body" style="padding:0">' + (myFindings.length ? '<div class="table-wrap"><table class="data"><thead><tr>' +
          '<th style="width:120px">Severity</th><th>Finding</th><th>Action</th></tr></thead><tbody>' +
          myFindings.map(function (f) {
            var acts = actionsOf(f.id);
            return '<tr><td>' + sevFlag(f.severity) + '</td><td>' + esc(f.description) + '</td>' +
              '<td>' + (acts.length ? esc(acts[0].owner_name) + ' · due ' + day(acts[0].due_on) : '<span class="flag warn">no action</span>') + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="card-body"><p class="muted">No open finding under your name.</p></div>') +
        '</div></div>'
    };
  }

  /* ---------------------------------------------------------------- writes */
  function startAudit(planId) {
    var p = state.plan.filter(function (x) { return x.id === planId; })[0];
    if (!p) return;
    var cl = checklistById(p.checklist_id);
    state.busy = true;
    req('audit_audits', {
      method: 'POST', prefer: 'return=representation',
      body: {
        audit_date: todayKey(), auditor_name: p.auditor_name, area: p.area,
        checklist_id: p.checklist_id, plan_id: p.id, status: 'open', created_by_name: me()
      }
    }).then(function (rows) {
      var a = rows[0];
      return req('audit_plan?id=eq.' + encodeURIComponent(p.id), {
        method: 'PATCH', body: { status: 'done', audit_id: a.id }
      }).then(function () { return a; });
    }).then(function (a) {
      state.busy = false;
      return load().then(function () { location.hash = '#/audits/' + a.id; });
    }).catch(function (e) { state.busy = false; window.alert(e.message); });
  }

  function setResult(itemId, val) {
    var auditId = currentAuditId();
    if (!auditId) return;
    var ev = (document.querySelector('[data-ev="' + itemId + '"]') || {}).value || null;
    state.busy = true;
    req('audit_results?on_conflict=audit_id,item_id', {
      method: 'POST', prefer: 'resolution=merge-duplicates,return=representation',
      body: { audit_id: auditId, item_id: itemId, result: val, evidence: ev }
    }).then(function () { state.busy = false; return load(); })
      .then(function () { paint(viewAudit(auditId).html); })
      .catch(function (e) { state.busy = false; window.alert(e.message); });
  }

  function addFinding(itemId) {
    var auditId = currentAuditId();
    if (!auditId) return;
    var item = state.items.filter(function (i) { return i.id === itemId; })[0] || {};
    var sev = (document.getElementById('au-sev-' + itemId) || {}).value || 'minor';
    var desc = ((document.getElementById('au-desc-' + itemId) || {}).value || '').trim();
    if (!desc) { window.alert('A finding says what is wrong. Write one line.'); return; }
    var r = resultOf(auditId, itemId) || {};
    state.busy = true;
    req('audit_findings', {
      method: 'POST', prefer: 'return=representation',
      body: { audit_id: auditId, item_id: itemId, item_text: item.item, severity: sev, description: desc, evidence: r.evidence || null }
    }).then(function () { state.busy = false; return load(); })
      .then(function () { paint(viewAudit(auditId).html); })
      .catch(function (e) { state.busy = false; window.alert(e.message); });
  }

  function addAction(findingId) {
    var auditId = currentAuditId();
    var f = state.findings.filter(function (x) { return x.id === findingId; })[0] || {};
    var action = ((document.getElementById('au-act-' + findingId) || {}).value || '').trim();
    var owner = ((document.getElementById('au-own-' + findingId) || {}).value || '').trim();
    var due = (document.getElementById('au-due-' + findingId) || {}).value || '';
    if (!action || !owner || !due) { window.alert('An action needs what will be done, an owner and a date.'); return; }
    state.busy = true;
    req('audit_actions', {
      method: 'POST', prefer: 'return=representation',
      body: { finding_id: findingId, audit_id: f.audit_id || auditId, action: action, owner_name: owner, due_on: due }
    }).then(function () { state.busy = false; return load(); })
      .then(function () { paint(viewAudit(currentAuditId() || auditId).html); })
      .catch(function (e) { state.busy = false; window.alert(e.message); });
  }

  function actionDone(id) {
    req('audit_actions?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { status: 'done' } })
      .then(load).then(function () { repaint(); })
      .catch(function (e) { window.alert(e.message); });
  }

  function actionVerify(id) {
    var on = window.prompt('Re-check date, as YYYY-MM-DD. The action closes only after this.', todayKey());
    if (!on) return;
    var by = window.prompt('Who re-checked it?', me());
    if (!by) return;
    req('audit_actions?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH', body: { status: 'verified', recheck_on: on, recheck_by: by, closed_at: new Date().toISOString() }
    }).then(load).then(function () { repaint(); })
      .catch(function (e) { window.alert(e.message); });
  }

  function closeFinding(id) {
    req('audit_findings?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { status: 'closed' } })
      .then(load).then(function () { repaint(); })
      .catch(function (e) { window.alert(e.message); });
  }

  function closeAudit(id) {
    var summary = window.prompt('Close the audit. One line on what it found:', '');
    if (summary == null) return;
    req('audit_audits?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH', body: { status: 'closed', summary: summary || null }
    }).then(load).then(function () { repaint(); })
      .catch(function (e) { window.alert(e.message); });
  }

  function currentAuditId() {
    var m = String(location.hash || '').match(/#\/audits\/([0-9a-f-]{36})/);
    return m ? m[1] : null;
  }

  function repaint() {
    var id = currentAuditId();
    if (id) { paint(viewAudit(id).html); return; }
    if (window.SMAO && window.SMAO.route) window.SMAO.route();
  }

  /* ---------------------------------------------------------------- events */
  function act(b) {
    var what = b.getAttribute('data-au');
    var id = b.getAttribute('data-id');
    if (what === 'print') {
      var sheet = document.querySelector('.au-sheet');
      if (sheet) {
        document.body.classList.add('sheet-print');
        var clear = function () { document.body.classList.remove('sheet-print'); window.removeEventListener('afterprint', clear); };
        window.addEventListener('afterprint', clear);
        window.print();
        setTimeout(clear, 1500);
      } else { window.print(); }
      return;
    }
    if (what === 'audit-start') { startAudit(id); return; }
    if (what === 'res-set') { setResult(id, b.getAttribute('data-val')); return; }
    if (what === 'finding-new') { addFinding(id); return; }
    if (what === 'finding-close') { closeFinding(id); return; }
    if (what === 'action-new') { addAction(id); return; }
    if (what === 'action-done') { actionDone(id); return; }
    if (what === 'action-verify') { actionVerify(id); return; }
    if (what === 'score-save') {
      var sEl = document.getElementById('au-score');
      var nEl = document.getElementById('au-notes');
      var raw = sEl ? String(sEl.value || '').trim() : '';
      var notes = nEl ? String(nEl.value || '').trim() : '';
      var sc = raw === '' ? null : Number(raw);
      if (sc !== null && (isNaN(sc) || sc < 0 || sc > 100)) { window.alert('The score is a number from 0 to 100.'); return; }
      b.disabled = true;
      req('audit_audits?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH', body: { score: sc, summary: notes || null }
      }).then(load).then(function () { repaint(); })
        .catch(function (e) { b.disabled = false; window.alert(e.message); });
      return;
    }
    if (what === 'audit-close') { closeAudit(id); return; }
    if (what === 'self-run') {
      var sel = document.getElementById('self-period');
      var back = sel ? Number(sel.value || 0) : 0;
      var p = monthBack(back);
      b.disabled = true;
      req('rpc/smao_self_audit_run', { method: 'POST',
        body: { p_year: p.year, p_month: p.month, p_by: me(), p_method: 'manual' } })
        .then(function () {
          return load().then(function () { location.hash = '#/audits/self'; });
        })
        .catch(function (e) { b.disabled = false; window.alert(e.message); });
      return;
    }
    if (what === 'weights-save') {
      var list = Array.prototype.slice.call(document.querySelectorAll('[data-witem]')).map(function (inp) {
        return { id: inp.getAttribute('data-witem'), weight: Number(inp.value) };
      }).filter(function (x) { return !isNaN(x.weight) && x.weight >= 0; });
      b.disabled = true;
      Promise.all(list.map(function (x) {
        return req('audit_checklist_items?id=eq.' + encodeURIComponent(x.id), { method: 'PATCH', body: { weight: x.weight } });
      })).then(load).then(function () {
        b.disabled = false;
        if (window.SMAO && window.SMAO.route) window.SMAO.route();
      }).catch(function (e) { b.disabled = false; window.alert(e.message); });
      return;
    }
    if (what === 'assign-now') {
      assignMonths().then(load).then(function () { paint(viewPlan().html); });
      return;
    }
  }

  function bindAll() {
    var v = root();
    if (!v) return;
    Array.prototype.forEach.call(v.querySelectorAll('[data-au]'), function (el) {
      el.onclick = function (e) { e.preventDefault(); act(el); };
    });
  }

  /* The end of the month runs itself: the first time the section is opened
     after a month has closed, that month is scored if it has no automatic run. */
  var autoTried = false;
  function autoRun() {
    if (autoTried || !isSM()) return;
    autoTried = true;
    var p = monthBack(1);
    var done = (state.runs || []).filter(function (r) {
      return Number(r.year) === p.year && Number(r.month) === p.month && r.method === 'auto';
    })[0];
    if (done) return;
    req('rpc/smao_self_audit_run', { method: 'POST',
      body: { p_year: p.year, p_month: p.month, p_by: 'Automatic (end of month)', p_method: 'auto' } })
      .then(function () { return load(); })
      .catch(function () { return null; });
  }

  /* --------------------------------------------------------------- routing */
  /* The page's own work runs too: a view that reads one record still gets its
     read done after the buttons are wired. */
  function done(out) {
    var mine = out.after;
    out.after = function () { bindAll(); if (mine) mine(); };
    return out;
  }

  function view(hash) {
    printCss();
    var path = String(hash || '').replace(/^#/, '');
    var m;
    if (!state.loaded && !state.err) {
      return {
        title: 'Audits',
        html: '<div class="page-head"><div><h1>Audits</h1></div></div>' +
          '<section class="card"><div class="card-body"><p class="muted">Reading the audit records…</p></div></section>',
        after: function () {
          assignMonths().then(load).then(function () {
            autoRun();
            if (window.SMAO && window.SMAO.route) window.SMAO.route();
          });
        }
      };
    }
    if (state.err) {
      return {
        title: 'Audits',
        html: '<div class="page-head"><div><h1>Audits</h1></div></div>' +
          '<section class="card"><div class="card-body"><p>The section could not load: ' + esc(state.err) + '</p></div></section>'
      };
    }
    if ((m = path.match(/^\/audits\/checklists\/([^\/]+)$/))) return done(viewChecklist(m[1]));
    if (path === '/audits/checklists') return done(viewChecklists());
    if (path === '/audits/plan') return done(viewPlan());
    if (path === '/audits/register') return done(viewRegister());
    if (path === '/audits/findings') return done(viewFindings());
    if (path === '/audits/actions') return done(viewActions());
    if (path === '/audits/mine') return done(viewMine());
    if (path === '/audits/self') return done(viewSelfRuns());
    if ((m = path.match(/^\/audits\/self\/([0-9a-f-]{36})$/))) return done(viewSelfRun(m[1]));
    if ((m = path.match(/^\/audits\/([0-9a-f-]{36})$/))) return done(viewAudit(m[1]));
    return done(viewHub());
  }

  window.SMAO_AUDITS = { view: view, reload: load };
})();
