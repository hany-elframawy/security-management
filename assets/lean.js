/* HRE Solutions · Security Management
   Lean: the KPI board, 5S, Kaizen, A3, the waste register, Gemba and standard
   work.

   Two rules hold the section together and the database enforces both:
   nothing enters without an owner, a date and a number, and it closes only if
   the number improved. The KPI board reads the system's own records rather than
   asking anyone to type the same figure twice. */
(function () {
  'use strict';

  var state = {
    kpis: [], readings: [], fiveS: [], items: [], live: {}, loaded: false, err: ''
  };

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function CLOCK() { return window.SMAO_CLOCK; }
  function me() { var s = sess() || {}; return s.name || s.username || 'Signed-in user'; }
  function todayKey() { return CLOCK().parts(new Date()).dayKey || new Date().toISOString().slice(0, 10); }
  function day(v) { return v ? CLOCK().fmtDate(String(v).slice(0, 10)) : '—'; }
  function num(n) { return n == null ? '—' : Number(n).toLocaleString('en-GB', { maximumFractionDigits: 1 }); }
  function money(n) { return Number(n || 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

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

  function count(path) {
    var s = sess() || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path + '&limit=1', {
      headers: {
        apikey: cfg().supabaseAnonKey, Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey),
        Prefer: 'count=exact', Range: '0-0'
      }
    }).then(function (r) {
      var m = (r.headers.get('content-range') || '').match(/\/(\d+)/);
      return m ? Number(m[1]) : null;
    }).catch(function () { return null; });
  }

  function monthStart() {
    var d = CLOCK().parts(new Date());
    return d.y + '-' + String(d.m).padStart(2, '0') + '-01';
  }

  function loadLive() {
    var from = monthStart();
    return Promise.all([
      count('incidents?select=id&occurred_on=gte.' + from),
      count('logbook_entries?select=id&created_at=gte.' + from),
      count('attendance_days?select=id'),
      count('roster_entries?select=id'),
      req('supply_items?select=id,minimum&limit=20000'),
      req('supply_stock?select=item_id,on_hand&limit=20000'),
      count('audit_actions?select=id&status=neq.verified&due_on=lt.' + todayKey()),
      count('risk_items?select=id&kind=eq.risk_action&due_on=lt.' + todayKey() + '&status=neq.closed')
    ]).then(function (r) {
      var items = r[4] || [], stock = r[5] || [];
      var below = stock.filter(function (s) {
        var it = items.filter(function (i) { return i.id === s.item_id; })[0];
        return it && Number(it.minimum || 0) > 0 && Number(s.on_hand) < Number(it.minimum);
      }).length;
      state.live = {
        incidents: r[0], logbook: r[1], attendance: r[2], roster: r[3], below: below,
        overdueAudit: r[6], overdueRisk: r[7]
      };
      return true;
    });
  }

  function load() {
    var q = function (p) { return req(p + (p.indexOf('?') < 0 ? '?' : '&') + 'limit=20000'); };
    return Promise.all([
      q('lean_kpis?select=*&order=code.asc'),
      q('lean_kpi_readings?select=*&order=on_date.desc'),
      q('lean_5s?select=*&order=week_start.desc'),
      q('lean_items?select=*&order=created_at.desc'),
      loadLive()
    ]).then(function (r) {
      state.kpis = r[0] || []; state.readings = r[1] || []; state.fiveS = r[2] || [];
      state.items = r[3] || [];
      state.loaded = true; state.err = '';
      return true;
    }).catch(function (e) { state.err = e.message; return false; });
  }

  function root() { return document.getElementById('view'); }
  function paint(html) { var el = root(); if (el) { el.innerHTML = html; bindAll(); } }

  function kpiByCode(code) { return state.kpis.filter(function (k) { return k.code === code; })[0]; }
  function readingOf(kpiId) {
    return state.readings.filter(function (r) { return r.kpi_id === kpiId; })
      .sort(function (a, b) { return String(b.on_date).localeCompare(String(a.on_date)); })[0];
  }
  function itemsOf(kind) { return state.items.filter(function (i) { return i.kind === kind; }); }

  function subBand(sub, code, note) {
    return '<div class="sub-band"><span class="sub-k">Main category</span><span class="sub-v">Lean</span>' +
      '<span class="sub-code">' + esc(code) + '</span>' +
      '<span class="sub-k">Subcategory</span><span class="sub-v">' + esc(sub) + '</span>' +
      (note ? '<span class="sub-main">' + esc(note) + '</span>' : '') + '</div>';
  }
  function pageHead(title, sub, actions) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1><p class="muted">' + esc(sub) + '</p></div>' +
      '<div class="actions">' + (actions || '') + '</div></div>';
  }
  function fld(label, control, required) {
    return '<label class="fld"><span class="fld-k">' + esc(label) + (required ? ' *' : '') + '</span>' + control + '</label>';
  }
  function statusChip(s) {
    if (s === 'closed') return '<span class="chip ok">closed</span>';
    if (s === 'improved') return '<span class="chip ok">improved</span>';
    if (s === 'dropped') return '<span class="flag warn">dropped</span>';
    return '<span class="chip">open</span>';
  }

  /* The live figure for each KPI, from the system's own records. */
  function liveFor(code) {
    var L = state.live || {};
    if (code === 'KPI-INC') return { value: null, note: (L.incidents == null ? 'the incident count could not be read' : L.incidents + ' incident reports this month') + '; per 1,000 hours needs the hours worked' };
    if (code === 'KPI-PAT') return { value: null, note: (L.logbook == null ? 'the logbook count could not be read' : L.logbook + ' shift logbook entries this month') + '; the percentage needs the planned patrols' };
    if (code === 'KPI-ATT') {
      if (!L.roster) return { value: null, note: 'no roster recorded yet' };
      return { value: Math.round((L.attendance / L.roster) * 1000) / 10, note: 'attendance days against roster entries' };
    }
    if (code === 'KPI-STK') return { value: L.below, note: 'items below their minimum on the store shelf' };
    if (code === 'KPI-ACT') return { value: (L.overdueAudit || 0) + (L.overdueRisk || 0), note: 'overdue audit and risk actions' };
    if (code === 'KPI-RES') return { value: null, note: 'response time is not timed by the system yet' };
    if (code === 'KPI-OVT') return { value: null, note: 'overtime hours are not recorded by the system yet' };
    return { value: null, note: '' };
  }

  /* ------------------------------------------------------------------- hub */
  function viewHub() {
    var open = state.items.filter(function (i) { return i.status === 'open'; });
    var improved = state.items.filter(function (i) { return i.status === 'closed' || i.status === 'improved'; });
    var thisWeek = state.fiveS[0];
    var tile = function (href, title, desc, chip) {
      return '<a class="tile" href="' + href + '"><div class="tile-top"><span class="tile-t">' + esc(title) + '</span>' + (chip || '') + '</div>' +
        '<p class="tile-d">' + esc(desc) + '</p></a>';
    };
    return {
      title: 'Lean',
      html: subBand('KPI board', 'LEN-000', 'Nothing enters without an owner, a date and a number; nothing closes unless the number improved') +
        pageHead('Lean', 'Seven subcategories, one rule: it counts only if the number moved',
          '<button class="btn btn-sm" data-ln="print">Print</button>') +
        '<div class="kpis">' +
        '<div class="kpi"><div class="k-k">Open items</div><div class="k-v">' + open.length + '</div><div class="k-s">each with an owner and a date</div></div>' +
        '<div class="kpi"><div class="k-k">Improved</div><div class="k-v">' + improved.length + '</div><div class="k-s">closed on a number</div></div>' +
        '<div class="kpi"><div class="k-k">5S this week</div><div class="k-v">' + (thisWeek ? thisWeek.total + '/25' : '—') + '</div><div class="k-s">' + (thisWeek ? esc(thisWeek.zone) : 'no walk recorded') + '</div></div>' +
        '<div class="kpi"><div class="k-k">Below minimum</div><div class="k-v">' + num((state.live || {}).below) + '</div><div class="k-s">on the store shelf</div></div>' +
        '</div>' +
        '<div class="tiles">' +
        tile('#/lean/kpi', 'KPI board', 'Incidents, patrol completion, response time, attendance, overtime, stock-outs and overdue actions, read from the records the system already holds.', '<span class="chip">' + state.kpis.length + ' measures</span>') +
        tile('#/lean/5s', '5S audits', 'The weekly walk, by the zone supervisor: sort, set in order, shine, standardise, sustain, out of 25.', '<span class="chip">' + state.fiveS.length + ' walks</span>') +
        tile('#/lean/kaizen', 'Kaizen ideas', 'Small changes with an owner, a date and a number.', '<span class="chip">' + itemsOf('kaizen').length + '</span>') +
        tile('#/lean/a3', 'A3 problem solving', 'One page per problem: the background, the cause, the counter-measure, the number.', '<span class="chip">' + itemsOf('a3').length + '</span>') +
        tile('#/lean/waste', 'Waste register', 'The eight wastes, with the cost of each.', '<span class="chip">' + itemsOf('waste').length + '</span>') +
        tile('#/lean/gemba', 'Gemba walks', 'What was seen on the ground, and what it changed.', '<span class="chip">' + itemsOf('gemba').length + '</span>') +
        tile('#/lean/standard', 'Standard work', 'The standard written down, and the number it holds.', '<span class="chip">' + itemsOf('standard').length + '</span>') +
        '</div>'
    };
  }

  /* ------------------------------------------------------------- KPI board */
  function viewKpi() {
    var rows = state.kpis.map(function (k) {
      var live = liveFor(k.code);
      var rd = readingOf(k.id);
      return '<tr><td class="mono">' + esc(k.code) + '</td>' +
        '<td><b>' + esc(k.name) + '</b><div class="small muted">Reads: ' + esc(k.source || '—') + '</div></td>' +
        '<td class="num">' + (live.value == null ? '—' : num(live.value)) + (k.unit && live.value != null ? ' ' + esc(k.unit) : '') + '</td>' +
        '<td class="num">' + (k.target == null ? '—' : num(k.target)) + '</td>' +
        '<td class="num">' + (rd ? num(rd.value) + ' <span class="small muted">' + day(rd.on_date) + '</span>' : '—') + '</td>' +
        '<td class="small muted">' + esc(live.note) + '</td>' +
        '<td><input class="inp" id="ln-val-' + esc(k.id) + '" type="number" step="0.1" placeholder="Value" style="width:90px"> ' +
        '<button class="btn btn-sm" data-ln="kpi-read" data-id="' + esc(k.id) + '">Record</button></td></tr>';
    }).join('');
    return {
      title: 'KPI board',
      html: subBand('KPI board', 'LEN-KPI-01', 'Read from the system, not typed a second time') +
        pageHead('KPI board', 'What the numbers are, where they come from, and what the target is',
          '<button class="btn btn-sm" data-ln="print">Print</button>') +
        '<div class="card"><div class="card-head"><h2>The board</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Code</th><th>Measure</th><th class="num">Now, live</th><th class="num">Target</th>' +
        '<th class="num">Last recorded</th><th>Where it comes from</th><th>Record a reading</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="card-foot"><span class="chip">A reading is kept with its date, so the board shows movement, not only today</span></div></div></div>'
    };
  }

  /* ------------------------------------------------------------------- 5S */
  function view5s() {
    var rows = state.fiveS.map(function (w) {
      return '<tr><td><b>' + esc(w.zone) + '</b></td><td>' + day(w.week_start) + '</td>' +
        '<td>' + esc(w.auditor_name || '—') + '</td>' +
        '<td class="num">' + w.sort + '</td><td class="num">' + w.set_in_order + '</td><td class="num">' + w.shine + '</td>' +
        '<td class="num">' + w.standardise + '</td><td class="num">' + w.sustain + '</td>' +
        '<td class="num"><b>' + w.total + '</b>/25</td>' +
        '<td>' + esc(w.worst_point || '—') + '</td>' +
        '<td>' + esc(w.action_owner || '—') + (w.action_due ? ' · ' + day(w.action_due) : '') + '</td></tr>';
    }).join('');
    return {
      title: '5S audits',
      html: subBand('5S audits', 'LEN-5S-01', 'The weekly walk, by the zone supervisor') +
        pageHead('5S audits', 'Five scores out of five, and the one point that must be fixed',
          '<button class="btn btn-sm" data-ln="print">Print</button>') +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Record this week’s walk</h2></div><div class="card-body"><div class="f-grid">' +
        fld('Zone', '<input class="inp" id="ln-5s-zone" placeholder="Zone 1 · Gate house">', true) +
        fld('Week starting', '<input class="inp" id="ln-5s-week" type="date" value="' + esc(todayKey()) + '">') +
        fld('Auditor', '<input class="inp" id="ln-5s-auditor" value="' + esc(me()) + '">') +
        '</div><div class="f-grid">' +
        fld('Sort', '<input class="inp" id="ln-5s-sort" type="number" min="0" max="5" value="3">') +
        fld('Set in order', '<input class="inp" id="ln-5s-set" type="number" min="0" max="5" value="3">') +
        fld('Shine', '<input class="inp" id="ln-5s-shine" type="number" min="0" max="5" value="3">') +
        fld('Standardise', '<input class="inp" id="ln-5s-std" type="number" min="0" max="5" value="3">') +
        fld('Sustain', '<input class="inp" id="ln-5s-sus" type="number" min="0" max="5" value="3">') +
        '</div>' +
        fld('The one point that must be fixed', '<input class="inp" id="ln-5s-worst" placeholder="What let the score down">') +
        '<div class="f-grid">' +
        fld('Owner', '<input class="inp" id="ln-5s-owner" placeholder="Who fixes it">') +
        fld('Date', '<input class="inp" id="ln-5s-due" type="date">') +
        '</div><div style="margin-top:10px"><button class="btn btn-primary btn-sm" data-ln="5s-save">Record the walk</button></div>' +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h2>Every walk</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Zone</th><th>Week</th><th>Auditor</th><th class="num">Sort</th><th class="num">Set</th><th class="num">Shine</th>' +
        '<th class="num">Standardise</th><th class="num">Sustain</th><th class="num">Total</th><th>Worst point</th><th>Owner and date</th>' +
        '</tr></thead><tbody>' + (rows || '<tr><td colspan="11" class="muted">No walk recorded yet.</td></tr>') + '</tbody></table></div></div></div>'
    };
  }

  /* ------------------------------------------------ the five registers */
  var KINDS = {
    kaizen: { label: 'Kaizen ideas', code: 'LEN-KZN-01', blurb: 'Small changes, each with an owner, a date and a number' },
    a3: { label: 'A3 problem solving', code: 'LEN-A3-01', blurb: 'One page per problem: the cause, the counter-measure, the number' },
    waste: { label: 'Waste register', code: 'LEN-WST-01', blurb: 'The eight wastes, with the cost of each' },
    gemba: { label: 'Gemba walks', code: 'LEN-GMB-01', blurb: 'What was seen on the ground, and what it changed' },
    standard: { label: 'Standard work', code: 'LEN-STD-01', blurb: 'The standard written down, and the number it holds' }
  };
  var WASTES = ['Defects', 'Overproduction', 'Waiting', 'Non-utilised talent', 'Transport', 'Inventory', 'Motion', 'Extra processing'];

  function viewRegister(kind) {
    var k = KINDS[kind];
    var rows = itemsOf(kind).map(function (i) {
      return '<tr><td><b>' + esc(i.title) + '</b><div class="small muted">' + esc(i.detail || '') + '</div></td>' +
        '<td>' + esc(i.zone || '—') + '</td><td>' + esc(i.owner_name) + '</td><td>' + day(i.due_on) + '</td>' +
        '<td class="num">' + (i.baseline_value == null ? '—' : num(i.baseline_value)) + '</td>' +
        '<td class="num">' + (i.result_value == null ? '—' : num(i.result_value)) + '</td>' +
        '<td>' + statusChip(i.status) + '</td>' +
        '<td>' + (i.status === 'open'
          ? '<input class="inp" id="ln-res-' + esc(i.id) + '" type="number" step="0.1" placeholder="Result" style="width:84px"> ' +
            '<button class="btn btn-sm" data-ln="item-close" data-id="' + esc(i.id) + '">Close on the number</button>'
          : '<span class="small muted">' + day(i.closed_on) + '</span>') + '</td></tr>';
    }).join('');
    var wasteSel = kind === 'waste'
      ? fld('Which waste', '<select class="inp" id="ln-waste">' + WASTES.map(function (w) { return '<option>' + esc(w) + '</option>'; }).join('') + '</select>')
      : '';
    return {
      title: k.label,
      html: subBand(k.label, k.code, k.blurb) +
        pageHead(k.label, 'Nothing enters without an owner, a date and a number; nothing closes unless the number improved',
          '<button class="btn btn-sm" data-ln="print">Print</button>') +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Add an item</h2></div><div class="card-body">' +
        '<div class="f-grid">' +
        fld('What it is', '<input class="inp" id="ln-title" placeholder="One line">', true) +
        fld('Zone', '<input class="inp" id="ln-zone" placeholder="Where">') +
        wasteSel +
        '</div>' +
        fld('Detail', '<input class="inp" id="ln-detail" placeholder="What is wrong, or what changes">') +
        '<div class="f-grid">' +
        fld('Owner', '<input class="inp" id="ln-owner" placeholder="Who owns it">', true) +
        fld('Date', '<input class="inp" id="ln-due" type="date">', true) +
        fld('The number now', '<input class="inp" id="ln-base" type="number" step="0.1" placeholder="Baseline">') +
        fld('The number wanted', '<input class="inp" id="ln-target" type="number" step="0.1" placeholder="Target">') +
        fld('Unit', '<input class="inp" id="ln-unit" placeholder="minutes, EGP, items">') +
        fld('Better when it', '<select class="inp" id="ln-dir"><option value="down">comes down</option><option value="up">goes up</option></select>') +
        (kind === 'waste' ? fld('Cost of the waste, EGP', '<input class="inp" id="ln-cost" type="number" step="0.01">') : '') +
        '</div><div style="margin-top:10px"><button class="btn btn-primary btn-sm" data-ln="item-add" data-kind="' + esc(kind) + '">Add</button></div>' +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h2>On the register</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Item</th><th>Zone</th><th>Owner</th><th>Date</th><th class="num">Before</th><th class="num">After</th><th>Status</th><th>Close it</th>' +
        '</tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="muted">Nothing on this register yet.</td></tr>') + '</tbody></table></div>' +
        '<div class="card-foot"><span class="chip">A closed item keeps its number: that is what makes the section worth reading</span></div></div></div>'
    };
  }

  /* ----------------------------------------------------------------- writes */
  function addReading(kpiId) {
    var v = (document.getElementById('ln-val-' + kpiId) || {}).value;
    if (v === '' || v == null) { window.alert('A reading is a number.'); return; }
    var body = { kpi_id: kpiId, on_date: todayKey(), value: Number(v), created_by_name: me() };
    var same = state.readings.filter(function (r) { return r.kpi_id === kpiId && String(r.on_date).slice(0, 10) === todayKey(); })[0];
    var write = same
      ? req('lean_kpi_readings?id=eq.' + encodeURIComponent(same.id), { method: 'PATCH', body: body })
      : req('lean_kpi_readings', { method: 'POST', body: body });
    write.then(load).then(function () { paint(viewKpi().html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function save5s() {
    var zone = ((document.getElementById('ln-5s-zone') || {}).value || '').trim();
    if (!zone) { window.alert('A 5S walk names the zone.'); return; }
    var body = {
      zone: zone,
      week_start: (document.getElementById('ln-5s-week') || {}).value || todayKey(),
      auditor_name: ((document.getElementById('ln-5s-auditor') || {}).value || '').trim() || me(),
      sort: Number((document.getElementById('ln-5s-sort') || {}).value || 0),
      set_in_order: Number((document.getElementById('ln-5s-set') || {}).value || 0),
      shine: Number((document.getElementById('ln-5s-shine') || {}).value || 0),
      standardise: Number((document.getElementById('ln-5s-std') || {}).value || 0),
      sustain: Number((document.getElementById('ln-5s-sus') || {}).value || 0),
      worst_point: ((document.getElementById('ln-5s-worst') || {}).value || '').trim() || null,
      action_owner: ((document.getElementById('ln-5s-owner') || {}).value || '').trim() || null,
      action_due: (document.getElementById('ln-5s-due') || {}).value || null,
      created_by_name: me()
    };
    var same = state.fiveS.filter(function (w) {
      return w.zone === body.zone && String(w.week_start).slice(0, 10) === String(body.week_start).slice(0, 10);
    })[0];
    var write = same
      ? req('lean_5s?id=eq.' + encodeURIComponent(same.id), { method: 'PATCH', body: body })
      : req('lean_5s', { method: 'POST', body: body });
    write.then(load).then(function () { paint(view5s().html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function addItem(kind) {
    var title = ((document.getElementById('ln-title') || {}).value || '').trim();
    var owner = ((document.getElementById('ln-owner') || {}).value || '').trim();
    var due = (document.getElementById('ln-due') || {}).value || '';
    var waste = (document.getElementById('ln-waste') || {}).value || '';
    if (!title || !owner || !due) { window.alert('An item needs what it is, an owner and a date.'); return; }
    var base = (document.getElementById('ln-base') || {}).value;
    var target = (document.getElementById('ln-target') || {}).value;
    if (base === '' && target === '') { window.alert('It needs a number: the baseline or the target.'); return; }
    var body = {
      kind: kind, title: kind === 'waste' && waste ? waste + ' · ' + title : title,
      detail: ((document.getElementById('ln-detail') || {}).value || '').trim() || null,
      zone: ((document.getElementById('ln-zone') || {}).value || '').trim() || null,
      owner_name: owner, due_on: due,
      baseline_value: base === '' ? null : Number(base),
      target_value: target === '' ? null : Number(target),
      unit: ((document.getElementById('ln-unit') || {}).value || '').trim() || null,
      direction: (document.getElementById('ln-dir') || {}).value || 'down',
      cost: (document.getElementById('ln-cost') || {}).value ? Number((document.getElementById('ln-cost') || {}).value) : null,
      status: 'open', created_by_name: me()
    };
    req('lean_items', { method: 'POST', body: body })
      .then(load).then(function () { paint(viewRegister(kind).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function closeItem(id) {
    var item = state.items.filter(function (i) { return i.id === id; })[0];
    if (!item) return;
    var v = (document.getElementById('ln-res-' + id) || {}).value;
    if (v === '' || v == null) { window.alert('It closes only with a result: give the number after the change.'); return; }
    req('lean_items?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH', body: { status: 'closed', result_value: Number(v) }
    }).then(load).then(function () { paint(viewRegister(item.kind).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  /* ----------------------------------------------------------------- events */
  function act(b) {
    var what = b.getAttribute('data-ln');
    var id = b.getAttribute('data-id');
    if (what === 'print') { window.print(); return; }
    if (what === 'kpi-read') { addReading(id); return; }
    if (what === '5s-save') { save5s(); return; }
    if (what === 'item-add') { addItem(b.getAttribute('data-kind')); return; }
    if (what === 'item-close') { closeItem(id); return; }
  }

  function bindAll() {
    var v = root();
    if (!v) return;
    Array.prototype.forEach.call(v.querySelectorAll('[data-ln]'), function (el) {
      el.onclick = function (e) { e.preventDefault(); act(el); };
    });
  }

  function done(out) { out.after = bindAll; return out; }

  function view(hash) {
    var path = String(hash || '').replace(/^#/, '');
    if (!state.loaded && !state.err) {
      return {
        title: 'Lean',
        html: '<div class="page-head"><div><h1>Lean</h1></div></div>' +
          '<section class="card"><div class="card-body"><p class="muted">Reading the Lean records…</p></div></section>',
        after: function () { load().then(function () { if (window.SMAO && window.SMAO.route) window.SMAO.route(); }); }
      };
    }
    if (state.err) {
      return {
        title: 'Lean',
        html: '<div class="page-head"><div><h1>Lean</h1></div></div>' +
          '<section class="card"><div class="card-body"><p>The section could not load: ' + esc(state.err) + '</p></div></section>'
      };
    }
    if (path === '/lean/kpi') return done(viewKpi());
    if (path === '/lean/5s') return done(view5s());
    if (path === '/lean/kaizen') return done(viewRegister('kaizen'));
    if (path === '/lean/a3') return done(viewRegister('a3'));
    if (path === '/lean/waste') return done(viewRegister('waste'));
    if (path === '/lean/gemba') return done(viewRegister('gemba'));
    if (path === '/lean/standard') return done(viewRegister('standard'));
    return done(viewHub());
  }

  window.SMAO_LEAN = { view: view, reload: load };
})();
