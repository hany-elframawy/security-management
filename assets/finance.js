/* HRE Solutions · Security Management
   Business and assets: the business case, the project budget, the equipment
   register.

   The chain runs both ways, and the database holds it:
   a funded case writes its own budget lines; a budget line carries what it
   still has to buy; a bought item lands in the register against that line and
   that case, with its movement history. */
(function () {
  'use strict';

  var state = {
    cases: [], options: [], risks: [], budget: [], planned: [], equipment: [], moves: [],
    incidents: [], riskReg: [], budgets: [], transfers: [], actuals: {},
    loaded: false, busy: false, err: ''
  };

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function CLOCK() { return window.SMAO_CLOCK; }
  function me() { var s = sess() || {}; return s.name || s.username || 'Signed-in user'; }
  function todayKey() { return CLOCK().parts(new Date()).dayKey || new Date().toISOString().slice(0, 10); }
  function day(v) { return v ? CLOCK().fmtDate(String(v).slice(0, 10)) : '—'; }
  function stamp(v) { return v ? CLOCK().fmtStamp(v) : '—'; }
  function money(n) { return Number(n || 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num(n) { return Number(n || 0).toLocaleString('en-GB', { maximumFractionDigits: 2 }); }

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

  function load() {
    var q = function (p) { return req(p + (p.indexOf('?') < 0 ? '?' : '&') + 'limit=20000'); };
    return Promise.all([
      q('business_cases?select=*&order=created_at.desc'),
      q('business_case_options?select=*&order=position.asc'),
      q('business_case_risks?select=*&order=position.asc'),
      q('budget_lines?select=*&order=code.asc'),
      q('equipment_planned?select=*&order=created_at.asc'),
      q('equipment?select=*&order=code.asc'),
      q('equipment_moves?select=*&order=created_at.asc'),
      q('incidents?select=id,total_value,occurred_at,reported_at,is_sample,status'),
      q('risks?select=id,title,category,site,likelihood,impact,score,status'),
      q('budgets?select=*&order=created_at.desc'),
      q('budget_transfers?select=*&order=created_at.desc'),
      req('rpc/smao_budget_actuals', { method: 'POST', body: {} })
    ]).then(function (r) {
      state.cases = r[0] || []; state.options = r[1] || []; state.risks = r[2] || [];
      state.budget = r[3] || []; state.planned = r[4] || []; state.equipment = r[5] || [];
      state.moves = r[6] || []; state.incidents = r[7] || []; state.riskReg = r[8] || [];
      state.budgets = r[9] || []; state.transfers = r[10] || [];
      state.actuals = {};
      (r[11] || []).forEach(function (a) { state.actuals[a.line_id] = Number(a.actual || 0); });
      state.loaded = true; state.err = '';
      return true;
    }).catch(function (e) { state.err = e.message; return false; });
  }

  function root() { return document.getElementById('view'); }
  function paint(html) { var el = root(); if (el) { el.innerHTML = html; bindAll(); } }

  function caseById(id) { return state.cases.filter(function (c) { return c.id === id; })[0]; }
  function optionsOf(id) { return state.options.filter(function (o) { return o.case_id === id; }); }
  function risksOf(id) { return state.risks.filter(function (r) { return r.case_id === id; }); }
  function linesOfCase(id) { return state.budget.filter(function (b) { return b.case_id === id; }); }
  function plannedOf(lineId) { return state.planned.filter(function (p) { return p.budget_line_id === lineId; }); }
  function lineByCode(code) { return state.budget.filter(function (b) { return b.code === code; })[0]; }
  function equipmentById(id) { return state.equipment.filter(function (e) { return e.id === id; })[0]; }
  function movesOf(id) { return state.moves.filter(function (m) { return m.equipment_id === id; }); }
  function variance(b) { return Number(b.planned || 0) - Number(b.spent || 0) - Number(b.committed || 0); }

  function money0(n) { return 'EGP ' + money(n); }

  /* -------------------------------------------------- the numbers a case works out
     Nothing here is typed: every figure is read from the rows the system holds.
     The past three years are the three closed years before this one; the loss is
     the money on the incidents recorded in them; the risk comes from the
     register; the expected loss is only a fallback when no year has a record. */
  var YEARS_BACK = 3;

  function yearOf(v) { return v ? Number(String(v).slice(0, 4)) : null; }

  function lossByYear() {
    var y = Number(CLOCK().parts(new Date()).year) || new Date().getFullYear();
    var rows = [];
    for (var i = YEARS_BACK; i >= 1; i--) {
      var yy = y - i;
      var list = (state.incidents || []).filter(function (it) {
        if (it.is_sample) return false;
        if (!(Number(it.total_value || 0) > 0)) return false;
        return yearOf(it.occurred_at || it.reported_at) === yy;
      });
      rows.push({ year: yy, count: list.length,
        value: list.reduce(function (a, it) { return a + Number(it.total_value || 0); }, 0) });
    }
    var total = rows.reduce(function (a, r) { return a + r.value; }, 0);
    var count = rows.reduce(function (a, r) { return a + r.count; }, 0);
    var withData = rows.filter(function (r) { return r.count > 0; }).length;
    return { rows: rows, total: total, count: count, has: count > 0,
      average: withData ? total / withData : 0, label: rows[0].year + '-' + rows[rows.length - 1].year };
  }

  function riskIndex(c) {
    var area = String(c.area || '').trim().toLowerCase();
    var reg = (state.riskReg || []).filter(function (r) {
      if (r.status !== 'open') return false;
      if (!area) return true;
      return String(r.category || '').trim().toLowerCase() === area ||
             String(r.site || '').trim().toLowerCase() === area;
    });
    var scores = reg.map(function (r) {
      return Number(r.score != null ? r.score : Number(r.likelihood || 0) * Number(r.impact || 0));
    }).filter(function (n) { return n > 0; });
    var after = risksOf(c.id).map(function (r) { return r.after_score; })
      .filter(function (n) { return n != null && Number(n) > 0; }).map(Number);
    var before = scores.length ? scores.reduce(function (a, b) { return a + b; }, 0) / scores.length : null;
    var res = after.length ? after.reduce(function (a, b) { return a + b; }, 0) / after.length : null;
    var idx = before == null ? null : Math.round(before / 25 * 100);
    var ridx = res == null ? null : Math.round(res / 25 * 100);
    return { rows: reg, index: idx, residual: ridx,
      reduction: (idx != null && ridx != null && idx > 0) ? Math.round((idx - ridx) / idx * 100) : null };
  }

  function calc(c) {
    var loss = lossByYear();
    var exp = (c.expected_annual_loss != null && Number(c.expected_annual_loss) > 0) ? Number(c.expected_annual_loss) : null;
    var usingExpected = !loss.has && exp != null;
    var annualLoss = loss.has ? loss.average : (usingExpected ? exp : null);
    var risk = riskIndex(c);
    var shareManual = (c.share_prevented_pct != null && String(c.share_prevented_pct) !== '') ? Number(c.share_prevented_pct) : null;
    var share = (risk.reduction != null && risk.reduction > 0) ? risk.reduction : shareManual;
    var e = Number(c.escalation_pct || 0) / 100;
    var capex = Number(c.capex || 0), opex = Number(c.opex || 0);
    var y1 = capex + opex, y2 = opex * (1 + e), y3 = opex * Math.pow(1 + e, 2);
    var cost3 = y1 + y2 + y3;
    var avoidedYr = (annualLoss != null && share != null) ? annualLoss * share / 100 : null;
    var avoided3 = avoidedYr == null ? null : avoidedYr * 3;
    var roi = (avoided3 != null && cost3 > 0) ? (avoided3 - cost3) / cost3 * 100 : null;
    var net = avoided3 == null ? null : avoided3 - cost3;
    var payback = (avoidedYr != null && avoidedYr > 0 && y1 > 0) ? y1 / (avoidedYr / 12) : null;
    return { loss: loss, expected: exp, usingExpected: usingExpected, annualLoss: annualLoss,
      risk: risk, share: share, shareManual: shareManual, y1: y1, y2: y2, y3: y3, cost3: cost3,
      avoidedYr: avoidedYr, avoided3: avoided3, roi: roi, net: net, payback: payback,
      expectedWord: usingExpected ? 'expected' : 'recorded' };
  }

  function conclusionLine(cal) {
    if (cal.net == null || !(cal.cost3 > 0)) return '';
    var amount = 'EGP ' + money(Math.abs(cal.net));
    var line = cal.net > 0 ? 'Almost saving ' + amount + ' over three years.'
      : (cal.net < 0 ? 'Almost costing ' + amount + ' over three years.' : 'Breaking even over three years.');
    if (cal.usingExpected) line = line.replace(' over three years.', ' over three years, on the expected loss.');
    return '<div class="card" style="margin-top:16px"><div class="card-body">' +
      '<p style="color:#0f1a2b;font-size:19px;font-weight:800;margin:0">' + esc(line) + '</p></div></div>';
  }

  function subBand(sub, code, note) {
    return '<div class="sub-band"><span class="sub-k">Main category</span><span class="sub-v">Business and assets</span>' +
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
  function stateChip(s) {
    if (s === 'funded') return '<span class="chip ok">funded</span>';
    if (s === 'rejected') return '<span class="flag low">rejected</span>';
    if (s === 'draft') return '<span class="chip">draft</span>';
    return '<span class="flag info">' + esc(String(s).replace(/_/g, ' ')) + '</span>';
  }

  function printCss() {
    if (document.getElementById('fa-print')) return;
    var st = document.createElement('style');
    st.id = 'fa-print';
    st.textContent = [
      '@media print{@page{size:A4 portrait;margin:12mm}',
      '.sidebar,.topbar,.crumbs,.nav,.env,.actions,.btn,.no-print{display:none!important}',
      'body{background:#fff!important;color:#000!important}',
      '.main,#view{padding:0!important;margin:0!important;max-width:none!important}',
      '.card{box-shadow:none!important;border:1px solid #000!important;break-inside:avoid}',
      '.card-head{border-bottom:1px solid #000!important;background:#fff!important}',
      '.chip,.flag{border:1px solid #000!important;background:#fff!important;color:#000!important}',
      '.sub-band{background:#fff!important;border:1px solid #000!important;border-left:4px solid #000!important}',
      '.sub-band .sub-k,.sub-band .sub-v,.sub-band .sub-code,.sub-band .sub-main{color:#000!important;background:#fff!important}',
      'table.data th,table.data td{border-bottom:1px solid #000!important;color:#000!important}',
      'table.data th{background:#fff!important}',
      '.inp{border:0!important;border-bottom:1px dotted #000!important}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ------------------------------------------------------------------- hub */
  function viewHub() {
    var funded = state.cases.filter(function (c) { return c.status === 'funded'; });
    var capex = state.budget.filter(function (b) { return b.kind === 'capex'; });
    var opex = state.budget.filter(function (b) { return b.kind === 'opex'; });
    var sum = function (rows, k) { return rows.reduce(function (a, r) { return a + Number(r[k] || 0); }, 0); };
    var tile = function (href, title, desc, chip) {
      return '<a class="tile" href="' + href + '"><div class="tile-top"><span class="tile-t">' + esc(title) + '</span>' + (chip || '') + '</div>' +
        '<p class="tile-d">' + esc(desc) + '</p></a>';
    };
    return {
      title: 'Business and assets',
      html: subBand('Business cases', 'FIN-000', 'A funded case writes the budget; a budget line buys the equipment; the equipment keeps its history') +
        pageHead('Business and assets', 'The board case, the money and the kit that comes out of it',
          '<button class="btn btn-sm" data-fa="print">Print</button>') +
        '<div class="kpis">' +
        '<div class="kpi"><div class="k-k">Cases</div><div class="k-v">' + state.cases.length + '</div><div class="k-s">' + funded.length + ' funded</div></div>' +
        '<div class="kpi"><div class="k-k">Planned, capital</div><div class="k-v">' + num(sum(capex, 'planned')) + '</div><div class="k-s">' + capex.length + ' capex lines</div></div>' +
        '<div class="kpi"><div class="k-k">Planned, running</div><div class="k-v">' + num(sum(opex, 'planned')) + '</div><div class="k-s">' + opex.length + ' opex lines</div></div>' +
        '<div class="kpi"><div class="k-k">Equipment on the register</div><div class="k-v">' + state.equipment.length + '</div><div class="k-s">' + state.planned.filter(function (p) { return p.status !== 'bought'; }).length + ' still to buy</div></div>' +
        '</div>' +
        '<div class="tiles">' +
        tile('#/assets/cases', 'Business cases', 'The board template and the feasibility study: the problem, the options, the risk on ISO 31000, the money, the return and the recommendation.', '<span class="chip">' + state.cases.length + '</span>') +
        tile('#/assets/budgets', 'Budgets', 'A budget for the year: its lines, the money moved between them, and the same money read month by month.', '<span class="chip">' + (state.budgets || []).length + ' budgets</span>') +
        tile('#/assets/budget', 'Project budget', 'Capex and opex, each line with planned, spent, committed and the variance. A supply request approved today lands here as a commitment.', '<span class="chip">' + state.budget.length + ' lines</span>') +
        tile('#/assets/equipment', 'Equipment register', 'Every item: code, serial, holder, state, purchase, warranty, value, and where it came from.', '<span class="chip">' + state.equipment.length + ' items</span>') +
        '</div>'
    };
  }

  /* -------------------------------------------------------- business cases */
  function viewCases() {
    var rows = state.cases.map(function (c) {
      return '<tr><td class="mono">' + esc(c.number) + '</td>' +
        '<td><b>' + esc(c.title) + '</b><div class="small muted">' + esc(c.area || '') + '</div></td>' +
        '<td>' + esc(c.owner_name || '—') + '</td>' +
        '<td class="num">' + num(c.capex) + '</td><td class="num">' + num(c.opex) + '</td>' +
        '<td>' + stateChip(c.status) + '</td>' +
        '<td>' + linesOfCase(c.id).length + '</td>' +
        '<td><a class="btn btn-sm" href="#/assets/cases/' + esc(c.id) + '">Open</a></td></tr>';
    }).join('');
    return {
      title: 'Business cases',
      html: subBand('Business cases', 'FIN-BC-01', 'One template for every case, so two can be compared') +
        pageHead('Business cases', 'The board case: the problem, the options, the risk, the money, the return, the recommendation',
          '<button class="btn btn-sm" data-fa="print">Print</button>' +
          '<a class="btn btn-primary btn-sm" href="#/assets/cases/new">New case</a>') +
        '<div class="card"><div class="card-head"><h2>Every case</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Number</th><th>Case</th><th>Owner</th><th class="num">Capex</th><th class="num">Opex</th>' +
        '<th>Status</th><th class="num">Budget lines</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="8" class="muted">No case yet.</td></tr>') + '</tbody></table></div></div></div>'
    };
  }

  function viewCaseForm() {
    return {
      title: 'New business case',
      html: subBand('Business cases', 'FIN-BC-01', 'Draft first; nothing reaches the budget until both signatures are on it') +
        pageHead('New business case', 'Write it once, in the same headings every time',
          '<a class="btn btn-sm" href="#/assets/cases">Cancel</a>' +
          '<button class="btn btn-primary btn-sm" data-fa="case-save">Save the draft</button>') +
        '<div class="card"><div class="card-body"><div class="f-grid">' +
        fld('Title', '<input class="inp" id="fa-title" placeholder="What the case is for">', true) +
        fld('Area', '<input class="inp" id="fa-area" placeholder="Perimeter, Zone 1, Control room…">') +
        fld('Owner', '<input class="inp" id="fa-owner" value="' + esc(me()) + '">') +
        '</div></div></div>' +
        '<div class="card" style="margin-top:16px"><div class="card-head"><h2>The problem</h2></div><div class="card-body">' +
        '<textarea class="inp" id="fa-problem" rows="3" placeholder="What is wrong now, in plain words"></textarea></div></div>' +
        '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Money and return</h2></div><div class="card-body"><div class="f-grid">' +
        fld('Capital cost, capex', '<input class="inp" id="fa-capex" type="number" step="0.01" value="0">') +
        fld('Running cost, opex', '<input class="inp" id="fa-opex" type="number" step="0.01" value="0">') +
        fld('Escalation, % a year', '<input class="inp" id="fa-esc" type="number" step="0.01" value="0">') +
        fld('Share prevented, %', '<input class="inp" id="fa-share" type="number" step="0.01" placeholder="from the risk">') +
        fld('Expected annual loss', '<input class="inp" id="fa-exp" type="number" step="0.01" placeholder="only if no records">') +
        '</div>' +
        fld('The return', '<textarea class="inp" id="fa-return" rows="2" placeholder="What the money buys back: less loss, fewer incidents, less overtime…"></textarea>') +
        '</div></div>' +
        '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Recommendation</h2></div><div class="card-body">' +
        '<textarea class="inp" id="fa-reco" rows="3" placeholder="Which option is recommended, and why"></textarea>' +
        '<div class="small muted" style="margin-top:8px">The options and the ISO 31000 risk table are added on the case itself, once it exists.</div>' +
        '</div></div>'
    };
  }

  /* The numbers card: three inputs, then everything the case works out for
     itself. Each loss row carries the incidents that produced the money. */
  function numbersCard(c, cal) {
    var li = function (k, v) {
      return '<li><span class="k">' + esc(k) + '</span><span class="v">' + v + '</span></li>';
    };
    var lossRows = cal.loss.rows.map(function (r) {
      return li(String(r.year), r.count + ' incidents · EGP ' + money(r.value));
    }).join('') +
      li(cal.loss.label, cal.loss.count + ' incidents · EGP ' + money(cal.loss.total)) +
      (cal.usingExpected ? '' : li('Average a year', cal.annualLoss == null ? '—' : 'EGP ' + money(cal.annualLoss)));
    var expectedRow = cal.usingExpected
      ? li('Expected annual loss (no records)', 'EGP ' + money(cal.expected))
      : '';
    var roiRows = li('Loss avoided a year', cal.avoidedYr == null ? '—' : 'EGP ' + money(cal.avoidedYr)) +
      li('Loss avoided over three years', cal.avoided3 == null ? '—' : 'EGP ' + money(cal.avoided3)) +
      li('ROI over three years', cal.roi == null ? '—' : (Math.round(cal.roi * 10) / 10) + '%') +
      li('Payback', cal.payback == null ? '—' : Math.round(cal.payback) + ' months');
    return '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>The numbers</h2>' +
      '<div class="right"><span class="chip">' + (cal.usingExpected ? 'expected loss' : 'recorded loss') + '</span></div></div>' +
      '<div class="card-body">' +
        '<div class="f-grid">' +
          fld('Escalation, % a year', '<input class="inp" id="fa-esc-num" type="number" step="0.01" value="' + (c.escalation_pct == null ? 0 : c.escalation_pct) + '">') +
          fld('Share prevented, %', '<input class="inp" id="fa-share-num" type="number" step="0.01" placeholder="' + (cal.risk.reduction == null ? '' : cal.risk.reduction) + '" value="' + (cal.shareManual == null ? '' : cal.shareManual) + '">') +
          fld('Expected annual loss', '<input class="inp" id="fa-exp-num" type="number" step="0.01" placeholder="only if no records" value="' + (c.expected_annual_loss == null ? '' : c.expected_annual_loss) + '">') +
        '</div>' +
        '<div style="margin:10px 0 14px"><button class="btn btn-sm btn-primary" data-fa="case-numbers" data-id="' + esc(c.id) + '">Save</button></div>' +
        '<h3 style="margin:6px 0 6px">Cost of loss, past three years</h3>' +
        '<ul class="status-list">' + lossRows + expectedRow + '</ul>' +
        '<h3 style="margin:16px 0 6px">Cost of the solution, next three years</h3>' +
        '<ul class="status-list">' +
          li('Year 1', 'EGP ' + money(cal.y1)) +
          li('Year 2', 'EGP ' + money(cal.y2)) +
          li('Year 3', 'EGP ' + money(cal.y3)) +
          li('Total', 'EGP ' + money(cal.cost3)) +
        '</ul>' +
        '<h3 style="margin:16px 0 6px">ROI if accepted' + (cal.usingExpected ? ', on the expected loss' : '') + '</h3>' +
        '<ul class="status-list">' + roiRows + '</ul>' +
      '</div></div>';
  }

  function viewCase(id) {
    var c = caseById(id);
    if (!c) return { title: 'Business case', html: '<div class="page-head"><h1>Case not found</h1></div>' };
    var opts = optionsOf(id), rks = risksOf(id), lines = linesOfCase(id);
    var cal = calc(c);
    var steps = [['draft', 'Draft'], ['submitted', 'Submitted'], ['operations_manager', 'Operations Manager'],
      ['executive_director', 'Executive Director'], ['funded', 'Funded']];
    var at = steps.map(function (s) { return s[0]; }).indexOf(c.status);
    var chain = steps.map(function (s, i) {
      var cls = c.status === 'rejected' ? (i <= 1 ? 'done' : '') : (i < at ? 'done' : (i === at ? 'now' : ''));
      return '<span class="step ' + cls + '">' + (i + 1) + ' · ' + esc(s[1]) + '</span>';
    }).join('<span class="step-arrow">›</span>');

    var actions = '<button class="btn btn-sm" data-fa="print">Print</button>';
    var role = (sess() || {}).role || '';
    var canFund = ['security_manager', 'deputy_security_manager', 'administrator',
      'general_manager_operations', 'ceo'].indexOf(role) >= 0;
    if (canFund) actions += '<button class="btn btn-primary btn-sm" data-fa="case-fund" data-id="' + esc(c.id) + '">Fund and create budget lines</button>';
    if (c.status === 'draft') actions += '<button class="btn btn-primary btn-sm" data-fa="case-submit" data-id="' + esc(c.id) + '">Submit</button>';
    if (c.status === 'submitted') actions += '<button class="btn btn-primary btn-sm" data-fa="case-sign1" data-id="' + esc(c.id) + '">Sign as Operations Manager</button>';
    if (c.status === 'operations_manager') actions += '<button class="btn btn-primary btn-sm" data-fa="case-sign2" data-id="' + esc(c.id) + '">Sign as Executive Director and fund</button>';
    if (c.status !== 'funded' && c.status !== 'rejected') actions += '<button class="btn btn-sm" data-fa="case-reject" data-id="' + esc(c.id) + '">Reject</button>';

    var optRows = opts.map(function (o) {
      return '<tr><td class="mono">' + o.position + '</td><td><b>' + esc(o.label) + '</b>' + (o.do_nothing ? ' <span class="chip">do nothing</span>' : '') +
        '<div class="small muted">' + esc(o.detail || '') + '</div></td><td class="num">' + money(o.cost) + '</td></tr>';
    }).join('');
    var riskRows = cal.risk.rows.map(function (r) {
      var sc = (r.score != null ? r.score : Number(r.likelihood || 0) * Number(r.impact || 0));
      return '<tr><td><b>' + esc(r.title) + '</b></td><td>' + esc(r.category || r.site || '—') + '</td>' +
        '<td class="num">' + (r.likelihood == null ? '—' : r.likelihood) + '</td>' +
        '<td class="num">' + (r.impact == null ? '—' : r.impact) + '</td>' +
        '<td class="num"><b>' + (sc || '—') + '</b></td></tr>';
    }).join('');
    var lineRows = lines.map(function (b) {
      return '<tr><td class="mono">' + esc(b.code) + '</td><td>' + esc(b.name) + '</td><td>' + esc(b.kind) + '</td>' +
        '<td class="num">' + money(b.planned) + '</td><td class="num">' + money(b.spent) + '</td>' +
        '<td class="num">' + money(b.committed) + '</td><td class="num">' + money(variance(b)) + '</td>' +
        '<td><a class="btn btn-sm" href="#/assets/budget/' + esc(b.code) + '">Open</a></td></tr>';
    }).join('');
    var equip = state.equipment.filter(function (e) { return e.case_id === id; }).map(function (e) {
      return '<tr><td class="mono">' + esc(e.code) + '</td><td>' + esc(e.description) + '</td>' +
        '<td>' + esc(e.serial || '—') + '</td><td class="num">' + money(e.value) + '</td>' +
        '<td><a class="btn btn-sm" href="#/assets/equipment/' + esc(e.id) + '">Open</a></td></tr>';
    }).join('');

    return {
      title: c.number + ' · ' + c.title,
      html: subBand('Business cases', c.number, c.area || '') +
        pageHead(c.title, c.number + ' · owner ' + (c.owner_name || '—'),
          actions) +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Status</h2>' +
        '<div class="right">' + stateChip(c.status) + '</div></div><div class="card-body">' +
        '<div class="steps">' + chain + '</div>' +
        '<div class="small muted" style="margin-top:10px">A case is funded only after the Operations Manager and the Executive Director have both signed it. ' +
        'Nothing is written into the budget before that, and the two signatures are kept with their times.</div>' +
        (c.status === 'rejected' ? '<div class="small muted">Rejected by ' + esc(c.rejected_by || '—') + ' on ' + stamp(c.rejected_at) + ': ' + esc(c.rejected_reason || '') + '</div>' : '') +
        '</div></div>' +
        '<div class="two-col"><div>' +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>The problem</h2></div><div class="card-body">' +
        '<p>' + esc(c.problem || 'Not written yet.') + '</p></div></div>' +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Options</h2>' +
        '<div class="right"><span class="chip">' + opts.length + '</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th style="width:30px">#</th><th>Option</th><th class="num">Cost</th></tr></thead><tbody>' +
        (optRows || '<tr><td colspan="3" class="muted">No option yet. The first one should always be do nothing.</td></tr>') +
        '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--line-2)">' +
        '<input class="inp" id="fa-opt-label" placeholder="Option, or do nothing" style="width:44%"> ' +
        '<input class="inp" id="fa-opt-cost" type="number" step="0.01" placeholder="Cost" style="width:16%"> ' +
        '<input class="inp" id="fa-opt-detail" placeholder="What it means" style="width:28%"> ' +
        '<button class="btn btn-sm" data-fa="option-add" data-id="' + esc(c.id) + '">Add option</button></div>' +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h2>Risk, from the register</h2></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Risk</th><th>Area</th><th class="num">Likelihood</th><th class="num">Impact</th><th class="num">Score</th>' +
        '</tr></thead><tbody>' + (riskRows || '<tr><td colspan="5" class="muted">No risk on the register for this area.</td></tr>') +
        '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--line-2)"><ul class="status-list">' +
        '<li><span class="k">Risk index</span><span class="v">' + (cal.risk.index == null ? '—' : cal.risk.index + ' / 100') + '</span></li>' +
        '<li><span class="k">Residual index</span><span class="v">' + (cal.risk.residual == null ? '—' : cal.risk.residual + ' / 100') + '</span></li>' +
        '<li><span class="k">Reduction</span><span class="v">' + (cal.risk.reduction == null ? '—' : cal.risk.reduction + '%') + '</span></li>' +
        '</ul></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--line-2)">' +
        '<input class="inp" id="fa-after" type="number" min="1" max="25" placeholder="Residual score" style="width:18%"> ' +
        '<button class="btn btn-sm" data-fa="after-add" data-id="' + esc(c.id) + '">Add residual</button></div>' +
        '</div></div>' +
        '</div><div>' +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Money</h2></div><div class="card-body">' +
        '<ul class="status-list">' +
        '<li><span class="k">Capital, capex</span><span class="v">EGP ' + money(c.capex) + '</span></li>' +
        '<li><span class="k">Running, opex</span><span class="v">EGP ' + money(c.opex) + '</span></li>' +
        '<li><span class="k">Payback</span><span class="v">' + (cal.payback == null ? '—' : Math.round(cal.payback) + ' months') + '</span></li>' +
        '</ul><div class="small" style="margin-top:8px">' + esc(c.return_note || 'The return is not written yet.') + '</div>' +
        '</div></div>' +
        numbersCard(c, cal) +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Recommendation</h2></div><div class="card-body">' +
        '<p>' + esc(c.recommendation || 'Not written yet.') + '</p></div></div>' +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>What this case created</h2></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Line</th><th>Name</th><th>Kind</th><th class="num">Planned</th><th class="num">Spent</th><th class="num">Committed</th><th class="num">Variance</th><th></th>' +
        '</tr></thead><tbody>' + (lineRows || '<tr><td colspan="8" class="muted">Nothing yet. The budget lines appear when the case is funded.</td></tr>') +
        '</tbody></table></div></div></div>' +
        '<div class="card"><div class="card-head"><h2>Equipment bought against it</h2></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Code</th><th>Item</th><th>Serial</th><th class="num">Value</th><th></th></tr></thead><tbody>' +
        (equip || '<tr><td colspan="5" class="muted">No item yet.</td></tr>') + '</tbody></table></div></div></div>' +
        '</div></div>' +
        conclusionLine(cal)
    };
  }

  /* --------------------------------------------------------- project budget */
  function viewBudget() {
    var capex = state.budget.filter(function (b) { return b.kind === 'capex'; });
    var opex = state.budget.filter(function (b) { return b.kind === 'opex'; });
    var sum = function (rows, k) { return rows.reduce(function (a, r) { return a + Number(r[k] || 0); }, 0); };
    var all = state.budget;
    var table = function (title, rows) {
      return '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>' + esc(title) + '</h2>' +
        '<div class="right"><span class="chip">' + rows.length + ' lines</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Code</th><th>Line</th><th>From</th><th class="num">Planned</th><th class="num">Spent</th>' +
        '<th class="num">Committed</th><th class="num">Variance</th><th></th></tr></thead><tbody>' +
        (rows.map(function (b) {
          var c = b.case_id ? caseById(b.case_id) : null;
          var v = variance(b);
          return '<tr><td class="mono">' + esc(b.code) + '</td><td><b>' + esc(b.name) + '</b></td>' +
            '<td>' + esc(c ? c.number : 'standing') + '</td>' +
            '<td class="num">' + money(b.planned) + '</td><td class="num">' + money(b.spent) + '</td>' +
            '<td class="num">' + money(b.committed) + '</td>' +
            '<td class="num">' + (v < 0 ? '<b style="color:#b91c1c">' + money(v) + '</b>' : money(v)) + '</td>' +
            '<td><a class="btn btn-sm" href="#/assets/budget/' + esc(b.code) + '">Open</a></td></tr>';
        }).join('') || '<tr><td colspan="8" class="muted">No line yet.</td></tr>') +
        '</tbody></table></div><div class="card-foot"><span class="chip">Variance = planned − spent − committed. A negative variance is over the line.</span></div></div></div>';
    };
    return {
      title: 'Project budget',
      html: subBand('Project budget', 'FIN-BUD-01', 'Capex and opex, line by line') +
        pageHead('Project budget', 'Planned, spent, committed and the variance on every line',
          '<button class="btn btn-sm" data-fa="print">Print</button>') +
        '<div class="kpis">' +
        '<div class="kpi"><div class="k-k">Planned</div><div class="k-v">' + num(sum(all, 'planned')) + '</div><div class="k-s">both kinds</div></div>' +
        '<div class="kpi"><div class="k-k">Spent</div><div class="k-v">' + num(sum(all, 'spent')) + '</div><div class="k-s">invoiced</div></div>' +
        '<div class="kpi"><div class="k-k">Committed</div><div class="k-v">' + num(sum(all, 'committed')) + '</div><div class="k-s">approved, not yet spent</div></div>' +
        '<div class="kpi"><div class="k-k">Variance</div><div class="k-v">' + num(sum(all, 'planned') - sum(all, 'spent') - sum(all, 'committed')) + '</div><div class="k-s">left to commit</div></div>' +
        '</div>' +
        table('Capital, capex', capex) + table('Running cost, opex', opex) +
        '<div class="card"><div class="card-body"><div class="small"><b>Where the commitments come from.</b> A supply request approved in the Supply chain section is written here as a commitment on its budget line, ' +
        'before the invoice arrives. A funded business case writes its own lines.</div></div></div>'
    };
  }

  function viewLine(code) {
    var b = lineByCode(code);
    if (!b) return { title: 'Budget line', html: '<div class="page-head"><h1>Line not found</h1></div>' };
    var c = b.case_id ? caseById(b.case_id) : null;
    var pl = plannedOf(b.id);
    var equip = state.equipment.filter(function (e) { return e.budget_line_id === b.id; });
    var v = variance(b);
    var rows = pl.map(function (p) {
      var done = p.status === 'bought';
      return '<tr><td><b>' + esc(p.description) + '</b></td><td class="num">' + num(p.qty) + '</td>' +
        '<td class="num">' + money(p.unit_value) + '</td>' +
        '<td class="num">' + money(Number(p.qty) * Number(p.unit_value)) + '</td>' +
        '<td>' + (done ? '<span class="chip ok">bought</span>' : '<span class="chip">' + esc(p.status.replace('_', ' ')) + '</span>') + '</td>' +
        '<td>' + (done ? '' :
          '<input class="inp" id="fa-ser-' + esc(p.id) + '" placeholder="Serial" style="width:22%"> ' +
          '<input class="inp" id="fa-loc-' + esc(p.id) + '" placeholder="Location" style="width:24%"> ' +
          '<input class="inp" id="fa-war-' + esc(p.id) + '" type="date" style="width:24%"> ' +
          '<button class="btn btn-sm" data-fa="equip-buy" data-id="' + esc(p.id) + '">Register the item</button>') + '</td></tr>';
    }).join('');
    return {
      title: b.code,
      html: subBand('Project budget', b.code, (c ? c.number + ' · ' : 'standing line · ') + b.kind) +
        pageHead(b.name, b.code + ' · ' + b.kind + (c ? ' · from ' + c.number : ''),
          '<button class="btn btn-sm" data-fa="print">Print</button>' +
          (c ? '<a class="btn btn-sm" href="#/assets/cases/' + esc(c.id) + '">The case</a>' : '')) +
        '<div class="kpis">' +
        '<div class="kpi"><div class="k-k">Planned</div><div class="k-v">' + num(b.planned) + '</div></div>' +
        '<div class="kpi"><div class="k-k">Spent</div><div class="k-v">' + num(b.spent) + '</div></div>' +
        '<div class="kpi"><div class="k-k">Committed</div><div class="k-v">' + num(b.committed) + '</div></div>' +
        '<div class="kpi"><div class="k-k">Variance</div><div class="k-v">' + num(v) + '</div></div>' +
        '</div>' +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Equipment to procure against this line</h2>' +
        '<div class="right"><span class="chip">' + pl.filter(function (p) { return p.status !== 'bought'; }).length + ' still to buy</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Item</th><th class="num">Qty</th><th class="num">Unit value</th><th class="num">Total</th><th>Status</th><th>Buy it</th>' +
        '</tr></thead><tbody>' + (rows || '<tr><td colspan="6" class="muted">Nothing planned against this line yet.</td></tr>') + '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--line-2)">' +
        '<input class="inp" id="fa-eq-desc" placeholder="What is to be bought" style="width:38%"> ' +
        '<input class="inp" id="fa-eq-qty" type="number" step="1" value="1" style="width:10%"> ' +
        '<input class="inp" id="fa-eq-val" type="number" step="0.01" placeholder="Unit value" style="width:16%"> ' +
        '<button class="btn btn-sm" data-fa="equip-plan" data-id="' + esc(b.id) + '">Add to procure</button></div>' +
        '</div></div>' +
        '<div class="card"><div class="card-head"><h2>Items on the register from this line</h2></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Code</th><th>Item</th><th>Serial</th><th>State</th><th class="num">Value</th><th></th></tr></thead><tbody>' +
        (equip.map(function (e) {
          return '<tr><td class="mono">' + esc(e.code) + '</td><td>' + esc(e.description) + '</td>' +
            '<td>' + esc(e.serial || '—') + '</td><td>' + esc(e.state.replace('_', ' ')) + '</td>' +
            '<td class="num">' + money(e.value) + '</td>' +
            '<td><a class="btn btn-sm" href="#/assets/equipment/' + esc(e.id) + '">Open</a></td></tr>';
        }).join('') || '<tr><td colspan="6" class="muted">Nothing bought against this line yet.</td></tr>') +
        '</tbody></table></div></div></div>'
    };
  }

  /* ------------------------------------------------------ equipment register */
  function viewEquipment() {
    var rows = state.equipment.map(function (e) {
      return '<tr><td class="mono">' + esc(e.code) + '</td>' +
        '<td><b>' + esc(e.description) + '</b></td>' +
        '<td class="mono">' + esc(e.serial || '—') + '</td>' +
        '<td class="num">' + num(e.qty) + '</td>' +
        '<td>' + esc(e.location || '—') + '</td>' +
        '<td>' + esc(e.held_by_name || '—') + '</td>' +
        '<td>' + (e.state === 'in_use' ? '<span class="chip ok">in use</span>' :
          e.state === 'damaged' ? '<span class="flag warn">damaged</span>' :
          e.state === 'written_off' ? '<span class="flag low">written off</span>' : '<span class="chip">in store</span>') + '</td>' +
        '<td>' + day(e.bought_on) + '</td><td>' + day(e.warranty_to) + '</td>' +
        '<td class="num">' + money(e.value) + '</td>' +
        '<td><a class="btn btn-sm" href="#/assets/equipment/' + esc(e.id) + '">Open</a></td></tr>';
    }).join('');
    return {
      title: 'Equipment register',
      html: subBand('Equipment register', 'FIN-EQ-01', 'Every item: its code, its holder and where it came from') +
        pageHead('Equipment register', 'Capex items with a code, a serial, a holder and a movement history',
          '<button class="btn btn-sm" data-fa="print">Print</button>') +
        '<div class="card"><div class="card-head"><h2>Equipment</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Code</th><th>Item</th><th>Serial</th><th class="num">Qty</th><th>Location</th><th>Held by</th>' +
        '<th>State</th><th>Bought</th><th>Warranty</th><th class="num">Value</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="11" class="muted">Nothing on the register yet. Items arrive from a budget line.</td></tr>') +
        '</tbody></table></div><div class="card-foot"><span class="chip">Nothing is deleted: a written-off item keeps its history</span></div></div></div>'
    };
  }

  function viewEquipmentItem(id) {
    var e = equipmentById(id);
    if (!e) return { title: 'Equipment', html: '<div class="page-head"><h1>Item not found</h1></div>' };
    var line = e.budget_line_id ? state.budget.filter(function (b) { return b.id === e.budget_line_id; })[0] : null;
    var c = e.case_id ? caseById(e.case_id) : null;
    var mv = movesOf(id);
    return {
      title: e.code,
      html: subBand('Equipment register', e.code, 'Every movement, kept') +
        pageHead(e.description, e.code + ' · ' + (e.serial || 'no serial'),
          '<button class="btn btn-sm" data-fa="print">Print</button>' +
          '<a class="btn btn-sm" href="#/assets/equipment">The register</a>') +
        '<div class="two-col"><div>' +
        '<div class="card"><div class="card-head"><h2>' + esc(e.code) + ' · movement history</h2></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Movement</th><th>Person</th><th>Date</th><th>Note</th></tr></thead><tbody>' +
        (mv.map(function (m) {
          return '<tr><td><b>' + esc(m.kind.replace('_', ' ')) + '</b></td><td>' + esc(m.person_name || '—') + '</td>' +
            '<td>' + day(m.on_date) + '</td><td class="small">' + esc(m.note || '') + '</td></tr>';
        }).join('') || '<tr><td colspan="4" class="muted">No movement recorded.</td></tr>') +
        '</tbody></table></div><div class="card-foot"><span class="chip">Nothing is deleted: a written-off item keeps its history</span></div></div></div>' +
        '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Record a movement</h2></div><div class="card-body">' +
        '<div class="f-grid">' +
        fld('Movement', '<select class="inp" id="fa-mv-kind"><option value="issued">Issued to a person</option>' +
          '<option value="returned">Returned</option><option value="fitted">Fitted</option>' +
          '<option value="moved">Moved</option><option value="damaged">Damaged</option>' +
          '<option value="written_off">Written off</option></select>') +
        fld('Person', '<input class="inp" id="fa-mv-person" placeholder="Who holds it now">') +
        fld('Date', '<input class="inp" id="fa-mv-date" type="date" value="' + esc(todayKey()) + '">') +
        '</div>' +
        fld('Note', '<input class="inp" id="fa-mv-note" placeholder="Short note">') +
        '<div style="margin-top:10px"><button class="btn btn-primary btn-sm" data-fa="move-add" data-id="' + esc(e.id) + '">Record</button></div>' +
        '</div></div></div><div>' +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>The item</h2></div><div class="card-body">' +
        '<ul class="status-list">' +
        '<li><span class="k">State</span><span class="v">' + esc(e.state.replace('_', ' ')) + '</span></li>' +
        '<li><span class="k">Quantity</span><span class="v">' + num(e.qty) + '</span></li>' +
        '<li><span class="k">Location</span><span class="v">' + esc(e.location || '—') + '</span></li>' +
        '<li><span class="k">Held by</span><span class="v">' + esc(e.held_by_name || '—') + '</span></li>' +
        '<li><span class="k">Bought</span><span class="v">' + day(e.bought_on) + '</span></li>' +
        '<li><span class="k">Warranty to</span><span class="v">' + day(e.warranty_to) + '</span></li>' +
        '<li><span class="k">Value</span><span class="v">EGP ' + money(e.value) + '</span></li>' +
        '</ul></div></div>' +
        '<div class="card"><div class="card-head"><h2>Where it came from</h2></div><div class="card-body">' +
        '<ul class="status-list">' +
        '<li><span class="k">Business case</span><span class="v">' + esc(c ? c.number : '—') + '</span></li>' +
        '<li><span class="k">Budget line</span><span class="v">' + esc(line ? line.code : '—') + '</span></li>' +
        '<li><span class="k">Committed on the line</span><span class="v">EGP ' + money(line ? line.committed : 0) + '</span></li>' +
        '</ul><div class="small muted" style="margin-top:10px">The chain runs both ways: from the case to the kit on the shelf, and from the kit back to the decision that bought it.</div>' +
        '</div></div></div></div>'
    };
  }

  /* -------------------------------------------------------------- budgets
     A budget is a named pot for a year: lines added by hand, money moved
     between them, and the same money read again month by month. A transfer
     never changes the pot: it only changes which line holds the money. */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function budgetById(id) { return (state.budgets || []).filter(function (b) { return b.id === id; })[0]; }
  function linesOfBudget(id) { return (state.budget || []).filter(function (b) { return b.budget_id === id; }); }
  function transfersOf(id) { return (state.transfers || []).filter(function (t) { return t.budget_id === id; }); }
  function movedIn(lineId) {
    return transfersOf().filter(function (t) { return t.to_line === lineId; })
      .reduce(function (a, t) { return a + Number(t.amount || 0); }, 0);
  }
  function movedOut(lineId) {
    return (state.transfers || []).filter(function (t) { return t.from_line === lineId; })
      .reduce(function (a, t) { return a + Number(t.amount || 0); }, 0);
  }
  function lineLeft(l) { return Number(l.planned || 0) + movedIn(l.id) - movedOut(l.id); }
  function lineActual(l) { return Number((state.actuals || {})[l.id] || 0); }
  function lineCommitted(l) { return l.status === 'committed' ? Number(l.planned || 0) : 0; }
  function lineRemaining(l) { return lineLeft(l) - lineActual(l); }
  function shareUsed(l) {
    var base = lineLeft(l);
    return base > 0 ? Math.round(lineActual(l) / base * 1000) / 10 : null;
  }
  function sumOf(rows, k) { return rows.reduce(function (a, r) { return a + Number(r[k] || 0); }, 0); }

  function canMove() {
    var role = (sess() || {}).role || '';
    return ['security_manager', 'deputy_security_manager', 'administrator',
      'general_manager_operations', 'ceo'].indexOf(role) >= 0;
  }

  function budgetKpis(b, lines) {
    var capex = lines.filter(function (l) { return l.kind === 'capex'; });
    var opex = lines.filter(function (l) { return l.kind === 'opex'; });
    return '<div class="kpis">' +
      '<div class="kpi"><div class="k-k">Total approved budget</div><div class="k-v">' + num(b.approved) + '</div>' +
        '<div class="k-s">' + esc(b.currency) + ' · ' + b.year + '</div></div>' +
      '<div class="kpi"><div class="k-k">Capex</div><div class="k-v">' + num(sumOf(capex, 'planned')) + '</div>' +
        '<div class="k-s">' + capex.length + ' lines</div></div>' +
      '<div class="kpi"><div class="k-k">Opex</div><div class="k-v">' + num(sumOf(opex, 'planned')) + '</div>' +
        '<div class="k-s">' + opex.length + ' lines</div></div>' +
      '<div class="kpi"><div class="k-k">Lines</div><div class="k-v">' + lines.length + '</div>' +
        '<div class="k-s">' + lines.filter(function (l) { return l.status === 'committed'; }).length + ' committed</div></div>' +
      '</div>' +
      '<div class="kpis">' +
      '<div class="kpi"><div class="k-k">Planned</div><div class="k-v">' + num(sumOf(lines, 'planned')) + '</div>' +
        '<div class="k-s">all lines</div></div>' +
      '<div class="kpi"><div class="k-k">Committed</div><div class="k-v">' +
        num(lines.reduce(function (a, l) { return a + lineCommitted(l); }, 0)) + '</div>' +
        '<div class="k-s">activated lines</div></div>' +
      '<div class="kpi"><div class="k-k">Actual</div><div class="k-v">' +
        num(lines.reduce(function (a, l) { return a + lineActual(l); }, 0)) + '</div>' +
        '<div class="k-s">from the records</div></div>' +
      '<div class="kpi"><div class="k-k">Remaining</div><div class="k-v">' +
        num(lines.reduce(function (a, l) { return a + lineRemaining(l); }, 0)) + '</div>' +
        '<div class="k-s">left on the lines</div></div>' +
      '</div>';
  }

  function monthlyTable(b, lines) {
    var rows = MONTHS.map(function (name, i) {
      var m = i + 1;
      var inMonth = lines.filter(function (l) { return Number(l.month) === m; });
      var cx = sumOf(inMonth.filter(function (l) { return l.kind === 'capex'; }), 'planned');
      var ox = sumOf(inMonth.filter(function (l) { return l.kind === 'opex'; }), 'planned');
      return '<tr><td><b>' + name + '</b></td><td class="num">' + money(cx) + '</td>' +
        '<td class="num">' + money(ox) + '</td><td class="num"><b>' + money(cx + ox) + '</b></td></tr>';
    }).join('');
    var loose = lines.filter(function (l) { return l.month == null; });
    var lx = sumOf(loose.filter(function (l) { return l.kind === 'capex'; }), 'planned');
    var lo = sumOf(loose.filter(function (l) { return l.kind === 'opex'; }), 'planned');
    var allCx = sumOf(lines.filter(function (l) { return l.kind === 'capex'; }), 'planned');
    var allOx = sumOf(lines.filter(function (l) { return l.kind === 'opex'; }), 'planned');
    return '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th>Month</th><th class="num">Capex</th><th class="num">Opex</th><th class="num">Total</th>' +
      '</tr></thead><tbody>' + rows +
      '<tr><td><b>Unassigned</b></td><td class="num">' + money(lx) + '</td><td class="num">' + money(lo) +
        '</td><td class="num"><b>' + money(lx + lo) + '</b></td></tr>' +
      '<tr><td><b>Total</b></td><td class="num"><b>' + money(allCx) + '</b></td>' +
        '<td class="num"><b>' + money(allOx) + '</b></td>' +
        '<td class="num"><b>' + money(allCx + allOx) + '</b></td></tr>' +
      '</tbody></table></div>';
  }

  function viewBudgets() {
    var rows = (state.budgets || []).map(function (b) {
      var lines = linesOfBudget(b.id);
      return '<tr><td class="mono">' + esc(b.code || '—') + '</td>' +
        '<td><b>' + esc(b.name) + '</b></td><td class="num">' + b.year + '</td>' +
        '<td>' + esc(b.currency) + '</td>' +
        '<td class="num">' + money(b.approved) + '</td>' +
        '<td class="num">' + money(sumOf(lines, 'planned')) + '</td>' +
        '<td class="num">' + lines.length + '</td>' +
        '<td><a class="btn btn-sm" href="#/assets/budgets/' + esc(b.id) + '">Open</a></td></tr>';
    }).join('');
    return {
      title: 'Budgets',
      html: subBand('Project budget', 'FIN-BUD-02', '') +
        pageHead('Budgets', 'Each budget for a year, with its lines and its moves',
          '<a class="btn btn-primary btn-sm" href="#/assets/budgets/new">New budget</a>') +
        '<div class="card"><div class="card-head"><h2>Every budget</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Code</th><th>Budget</th><th class="num">Year</th><th>Currency</th>' +
        '<th class="num">Approved</th><th class="num">Planned</th><th class="num">Lines</th><th></th>' +
        '</tr></thead><tbody>' + (rows || '<tr><td colspan="8" class="muted">No budget yet.</td></tr>') +
        '</tbody></table></div></div></div>'
    };
  }

  function viewBudgetForm() {
    var y = Number(CLOCK().parts(new Date()).year) || new Date().getFullYear();
    return {
      title: 'New budget',
      html: subBand('Project budget', 'FIN-BUD-02', '') +
        pageHead('New budget', 'Name, year and currency; the lines come next',
          '<a class="btn btn-sm" href="#/assets/budgets">Cancel</a>' +
          '<button class="btn btn-primary btn-sm" data-fa="budget-new">Save the budget</button>') +
        '<div class="card"><div class="card-body"><div class="f-grid">' +
        fld('Name', '<input class="inp" id="bg-name" placeholder="Security budget">', true) +
        fld('Year', '<input class="inp" id="bg-year" type="number" step="1" value="' + y + '">') +
        fld('Currency', '<input class="inp" id="bg-cur" value="EGP">') +
        fld('Total approved budget', '<input class="inp" id="bg-approved" type="number" step="0.01" value="0">') +
        '</div></div></div>'
    };
  }

  function viewBudgetPage(id) {
    var b = budgetById(id);
    if (!b) return { title: 'Budget', html: '<div class="page-head"><h1>Budget not found</h1></div>' };
    var lines = linesOfBudget(id);
    var trs = transfersOf(id);
    var lineRows = lines.map(function (l) {
      var st = l.status === 'committed'
        ? '<span class="chip ok">committed</span>'
        : '<span class="chip">planned</span>';
      var act = canMove() && l.status !== 'committed'
        ? ' <button class="btn btn-sm" data-fa="line-activate" data-id="' + esc(l.id) + '" data-budget="' + esc(b.id) + '">Activate</button>'
        : '';
      var sh = shareUsed(l);
      return '<tr><td class="mono">' + esc(l.code) + '</td><td><b>' + esc(l.name) + '</b></td>' +
        '<td>' + esc(l.kind) + '</td><td>' + (l.month == null ? 'Unassigned' : MONTHS[Number(l.month) - 1]) + '</td>' +
        '<td>' + st + act + '</td>' +
        '<td class="num">' + money(l.planned) + '</td>' +
        '<td class="num">' + money(lineCommitted(l)) + '</td>' +
        '<td class="num">' + money(lineActual(l)) + '</td>' +
        '<td class="num"><b>' + money(lineRemaining(l)) + '</b></td>' +
        '<td class="num">' + (sh == null ? '—' : sh + '%') + '</td></tr>';
    }).join('');
    var opts = lines.map(function (l) {
      return '<option value="' + esc(l.id) + '">' + esc(l.code + ' · ' + l.name) + '</option>';
    }).join('');
    var moveForm = canMove() && lines.length > 1
      ? '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Move money between lines</h2></div>' +
        '<div class="card-body"><div class="f-grid">' +
        fld('From', '<select class="inp" id="bg-from">' + opts + '</select>') +
        fld('To', '<select class="inp" id="bg-to">' + opts + '</select>') +
        fld('Amount', '<input class="inp" id="bg-amt" type="number" step="0.01">') +
        fld('Reason', '<input class="inp" id="bg-why">') +
        fld('Date', '<input class="inp" id="bg-on" type="date" value="' + todayKey() + '">') +
        '</div><div style="margin-top:10px"><button class="btn btn-primary btn-sm" data-fa="budget-move" data-id="' + esc(b.id) + '">Move</button></div></div></div>'
      : '';
    var trRows = trs.map(function (t) {
      var f = lines.filter(function (l) { return l.id === t.from_line; })[0] || {};
      var to = lines.filter(function (l) { return l.id === t.to_line; })[0] || {};
      return '<tr><td>' + esc(day(t.moved_on)) + '</td><td class="mono">' + esc(f.code || '—') + '</td>' +
        '<td class="mono">' + esc(to.code || '—') + '</td><td class="num">' + money(t.amount) + '</td>' +
        '<td>' + esc(t.reason || '—') + '</td><td>' + esc(t.moved_by || '—') + '</td>' +
        '<td>' + esc(stamp(t.created_at)) + '</td></tr>';
    }).join('');
    var kindOpts = '<option value="capex">capex</option><option value="opex">opex</option>';
    var monthOpts = '<option value="">Unassigned</option>' + MONTHS.map(function (m, i) {
      return '<option value="' + (i + 1) + '">' + m + '</option>';
    }).join('');
    return {
      title: b.name,
      html: subBand('Project budget', b.code || 'FIN-BUD-02', '') +
        pageHead(b.name, b.year + ' · ' + b.currency,
          '<button class="btn btn-sm" data-fa="print">Print</button>' +
          '<a class="btn btn-sm" href="#/assets/budgets">Budgets</a>') +
        budgetKpis(b, lines) +
        '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Lines</h2>' +
        '<div class="right"><span class="chip">' + lines.length + '</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Code</th><th>Line</th><th>Kind</th><th>Month</th><th>Status</th>' +
        '<th class="num">Planned</th><th class="num">Committed</th><th class="num">Actual</th>' +
        '<th class="num">Remaining</th><th class="num">Used</th>' +
        '</tr></thead><tbody>' + (lineRows || '<tr><td colspan="10" class="muted">No line yet.</td></tr>') +
        '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--line-2)">' +
        '<input class="inp" id="bg-lname" placeholder="Line name" style="width:34%"> ' +
        '<select class="inp" id="bg-lkind" style="width:12%">' + kindOpts + '</select> ' +
        '<input class="inp" id="bg-lamt" type="number" step="0.01" placeholder="Planned" style="width:16%"> ' +
        '<select class="inp" id="bg-lmonth" style="width:16%">' + monthOpts + '</select> ' +
        '<button class="btn btn-sm" data-fa="budget-line" data-id="' + esc(b.id) + '">Add line</button></div>' +
        '</div></div>' +
        moveForm +
        '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Month by month</h2></div>' +
        '<div class="card-body" style="padding:0">' + monthlyTable(b, lines) + '</div></div>' +
        '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Transfers</h2>' +
        '<div class="right"><span class="chip">' + trs.length + '</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Date</th><th>From</th><th>To</th><th class="num">Amount</th><th>Reason</th><th>By</th><th>Recorded</th>' +
        '</tr></thead><tbody>' + (trRows || '<tr><td colspan="7" class="muted">No transfer yet.</td></tr>') +
        '</tbody></table></div></div></div>'
    };
  }

  function saveBudget() {
    var name = ((document.getElementById('bg-name') || {}).value || '').trim();
    if (!name) { window.alert('A budget needs a name.'); return; }
    var body = {
      name: name,
      year: Number((document.getElementById('bg-year') || {}).value || new Date().getFullYear()),
      currency: ((document.getElementById('bg-cur') || {}).value || 'EGP').trim(),
      approved: Number((document.getElementById('bg-approved') || {}).value || 0),
      created_by_name: me()
    };
    req('budgets', { method: 'POST', prefer: 'return=representation', body: body })
      .then(function (rows) { return load().then(function () { location.hash = '#/assets/budgets/' + rows[0].id; }); })
      .catch(function (e) { window.alert(e.message); });
  }

  function addBudgetLine(id) {
    var name = ((document.getElementById('bg-lname') || {}).value || '').trim();
    if (!name) { window.alert('A line needs a name.'); return; }
    var monthEl = document.getElementById('bg-lmonth');
    var body = {
      budget_id: id, name: name,
      kind: ((document.getElementById('bg-lkind') || {}).value || 'opex'),
      planned: Number((document.getElementById('bg-lamt') || {}).value || 0),
      month: monthEl && monthEl.value ? Number(monthEl.value) : null,
      code: 'BL-' + String(Date.now()).slice(-6)
    };
    req('budget_lines', { method: 'POST', body: body })
      .then(load).then(function () { paint(viewBudgetPage(id).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function activateLine(lineId, budgetId) {
    req('rpc/smao_line_activate', { method: 'POST', body: { p_line: lineId } })
      .then(load).then(function () { paint(viewBudgetPage(budgetId).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function moveMoney(id) {
    var v = function (k) { var el = document.getElementById(k); return el ? el.value : ''; };
    var from = v('bg-from'), to = v('bg-to'), amt = Number(v('bg-amt') || 0);
    if (!from || !to) { window.alert('Choose the line the money comes from and the line it goes to.'); return; }
    if (from === to) { window.alert('A transfer needs two different lines.'); return; }
    if (!(amt > 0)) { window.alert('The amount must be more than zero.'); return; }
    req('rpc/smao_budget_transfer', { method: 'POST', body: {
      p_budget: id, p_from: from, p_to: to, p_amount: amt,
      p_reason: v('bg-why') || null, p_moved_on: v('bg-on') || null } })
      .then(load).then(function () { paint(viewBudgetPage(id).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  /* ----------------------------------------------------------------- writes */
  function saveCase() {
    var title = ((document.getElementById('fa-title') || {}).value || '').trim();
    if (!title) { window.alert('A case needs a title.'); return; }
    var body = {
      title: title,
      area: ((document.getElementById('fa-area') || {}).value || '').trim() || null,
      owner_name: ((document.getElementById('fa-owner') || {}).value || '').trim() || me(),
      problem: ((document.getElementById('fa-problem') || {}).value || '').trim() || null,
      recommendation: ((document.getElementById('fa-reco') || {}).value || '').trim() || null,
      return_note: ((document.getElementById('fa-return') || {}).value || '').trim() || null,
      escalation_pct: Number((document.getElementById('fa-esc') || {}).value || 0),
      share_prevented_pct: (document.getElementById('fa-share') || {}).value === '' || (document.getElementById('fa-share') || {}).value == null ? null : Number((document.getElementById('fa-share') || {}).value),
      expected_annual_loss: (document.getElementById('fa-exp') || {}).value === '' || (document.getElementById('fa-exp') || {}).value == null ? null : Number((document.getElementById('fa-exp') || {}).value),
      capex: Number((document.getElementById('fa-capex') || {}).value || 0),
      opex: Number((document.getElementById('fa-opex') || {}).value || 0),
      status: 'draft', created_by_name: me()
    };
    req('business_cases', { method: 'POST', prefer: 'return=representation', body: body })
      .then(function (rows) { return load().then(function () { location.hash = '#/assets/cases/' + rows[0].id; }); })
      .catch(function (e) { window.alert(e.message); });
  }

  function patchCase(id, body) {
    return req('business_cases?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: body })
      .then(load).then(function () { paint(viewCase(id).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function addOption(id) {
    var label = ((document.getElementById('fa-opt-label') || {}).value || '').trim();
    if (!label) { window.alert('Name the option, even if it is do nothing.'); return; }
    var pos = optionsOf(id).length + 1;
    req('business_case_options', {
      method: 'POST',
      body: {
        case_id: id, position: pos, label: label,
        detail: ((document.getElementById('fa-opt-detail') || {}).value || '').trim() || null,
        cost: Number((document.getElementById('fa-opt-cost') || {}).value || 0),
        do_nothing: /do nothing/i.test(label)
      }
    }).then(load).then(function () { paint(viewCase(id).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function addRisk(id) {
    var risk = ((document.getElementById('fa-risk') || {}).value || '').trim();
    if (!risk) { window.alert('Write the risk.'); return; }
    req('business_case_risks', {
      method: 'POST',
      body: {
        case_id: id, position: risksOf(id).length + 1, risk: risk,
        likelihood: Number((document.getElementById('fa-l') || {}).value || 3),
        impact: Number((document.getElementById('fa-i') || {}).value || 3),
        after_score: (document.getElementById('fa-after') || {}).value === '' ? null : Number((document.getElementById('fa-after') || {}).value)
      }
    }).then(load).then(function () { paint(viewCase(id).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function fundCase(id) {
    var b = document.querySelector('[data-fa="case-fund"]');
    if (b) b.disabled = true;
    req('rpc/smao_case_fund', { method: 'POST', body: { p_case: id } })
      .then(function (res) {
        var out = Array.isArray(res) ? res[0] : res;
        return load().then(function () {
          paint(viewCase(id).html);
          if (out && out.funded === false) {
            window.alert('The budget lines are written. Both signatures are needed before the case is funded.');
          }
        });
      })
      .catch(function (e) { if (b) b.disabled = false; window.alert(e.message); });
  }

  function saveNumbers(id) {
    var v = function (k) {
      var el = document.getElementById(k);
      if (!el) return null;
      return String(el.value || '').trim() === '' ? null : Number(el.value);
    };
    patchCase(id, {
      escalation_pct: v('fa-esc-num') == null ? 0 : v('fa-esc-num'),
      share_prevented_pct: v('fa-share-num'),
      expected_annual_loss: v('fa-exp-num')
    });
  }

  function addAfter(id) {
    var el = document.getElementById('fa-after');
    var n = el ? Number(el.value) : NaN;
    if (!n || n < 1 || n > 25) { window.alert('A residual score is a number from 1 to 25.'); return; }
    var row = { case_id: id, position: risksOf(id).length + 1, risk: 'Residual of the case risk', likelihood: 1, impact: 1, after_score: n };
    req('business_case_risks', { method: 'POST', body: row })
      .then(load).then(function () { paint(viewCase(id).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function planEquipment(lineId) {
    var desc = ((document.getElementById('fa-eq-desc') || {}).value || '').trim();
    if (!desc) { window.alert('Say what is to be bought.'); return; }
    var line = state.budget.filter(function (b) { return b.id === lineId; })[0] || {};
    req('equipment_planned', {
      method: 'POST',
      body: {
        budget_line_id: lineId, description: desc,
        qty: Number((document.getElementById('fa-eq-qty') || {}).value || 1),
        unit_value: Number((document.getElementById('fa-eq-val') || {}).value || 0)
      }
    }).then(load).then(function () { paint(viewLine(line.code).html); })
      .catch(function (e) { window.alert(e.message); });
  }

  function buyEquipment(plannedId) {
    var p = state.planned.filter(function (x) { return x.id === plannedId; })[0];
    if (!p) return;
    var line = state.budget.filter(function (b) { return b.id === p.budget_line_id; })[0] || {};
    var body = {
      description: p.description,
      qty: p.qty,
      serial: ((document.getElementById('fa-ser-' + plannedId) || {}).value || '').trim() || null,
      location: ((document.getElementById('fa-loc-' + plannedId) || {}).value || '').trim() || null,
      warranty_to: (document.getElementById('fa-war-' + plannedId) || {}).value || null,
      bought_on: todayKey(),
      value: Number(p.qty) * Number(p.unit_value),
      budget_line_id: p.budget_line_id,
      case_id: line.case_id || null,
      planned_id: p.id,
      state: 'in_store',
      created_by_name: me()
    };
    req('equipment', { method: 'POST', prefer: 'return=representation', body: body })
      .then(function (rows) {
        return req('equipment_planned?id=eq.' + encodeURIComponent(p.id), {
          method: 'PATCH', body: { status: 'bought', equipment_id: rows[0].id }
        }).then(function () { return rows[0]; });
      })
      .then(function (row) { return load().then(function () { location.hash = '#/assets/equipment/' + row.id; }); })
      .catch(function (e) { window.alert(e.message); });
  }

  function addMove(id) {
    var kind = (document.getElementById('fa-mv-kind') || {}).value || 'issued';
    var person = ((document.getElementById('fa-mv-person') || {}).value || '').trim();
    var on = (document.getElementById('fa-mv-date') || {}).value || todayKey();
    var note = ((document.getElementById('fa-mv-note') || {}).value || '').trim() || null;
    var e = equipmentById(id) || {};
    var patch = {};
    if (kind === 'issued') { patch.state = 'in_use'; patch.held_by_name = person || null; }
    if (kind === 'returned') { patch.state = 'in_store'; patch.held_by_name = null; }
    if (kind === 'damaged') { patch.state = 'damaged'; }
    if (kind === 'written_off') { patch.state = 'written_off'; }
    if (kind === 'moved') { patch.location = note || e.location; }
    req('equipment_moves', {
      method: 'POST',
      body: { equipment_id: id, kind: kind, on_date: on, person_name: person || null, note: note, created_by_name: me() }
    }).then(function () {
      return Object.keys(patch).length
        ? req('equipment?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: patch })
        : null;
    }).then(load).then(function () { paint(viewEquipmentItem(id).html); })
      .catch(function (err) { window.alert(err.message); });
  }

  /* ----------------------------------------------------------------- events */
  function act(b) {
    var what = b.getAttribute('data-fa');
    var id = b.getAttribute('data-id');
    if (what === 'print') { window.print(); return; }
    if (what === 'case-save') { saveCase(); return; }
    if (what === 'case-submit') { patchCase(id, { status: 'submitted' }); return; }
    if (what === 'case-sign1') { patchCase(id, { status: 'operations_manager', sig1_by: me(), sig1_at: new Date().toISOString() }); return; }
    if (what === 'case-sign2') {
      patchCase(id, { status: 'funded', sig2_by: me(), sig2_at: new Date().toISOString() });
      return;
    }
    if (what === 'case-reject') {
      var why = window.prompt('Why is the case rejected? The reason stays on the record.');
      if (why == null) return;
      patchCase(id, { status: 'rejected', rejected_by: me(), rejected_at: new Date().toISOString(), rejected_reason: why });
      return;
    }
    if (what === 'option-add') { addOption(id); return; }
    if (what === 'risk-add') { addRisk(id); return; }
    if (what === 'after-add') { addAfter(id); return; }
    if (what === 'case-numbers') { saveNumbers(id); return; }
    if (what === 'case-fund') { fundCase(id); return; }
    if (what === 'budget-new') { saveBudget(); return; }
    if (what === 'budget-line') { addBudgetLine(id); return; }
    if (what === 'budget-move') { moveMoney(id); return; }
    if (what === 'line-activate') { activateLine(id, b.getAttribute('data-budget')); return; }
    if (what === 'equip-plan') { planEquipment(id); return; }
    if (what === 'equip-buy') { buyEquipment(id); return; }
    if (what === 'move-add') { addMove(id); return; }
  }

  function bindAll() {
    var v = root();
    if (!v) return;
    Array.prototype.forEach.call(v.querySelectorAll('[data-fa]'), function (el) {
      el.onclick = function (e) { e.preventDefault(); act(el); };
    });
  }

  /* ---------------------------------------------------------------- routing */
  function done(out) { out.after = bindAll; return out; }

  function view(hash) {
    printCss();
    var path = String(hash || '').replace(/^#/, '');
    var m;
    if (!state.loaded && !state.err) {
      return {
        title: 'Business and assets',
        html: '<div class="page-head"><div><h1>Business and assets</h1></div></div>' +
          '<section class="card"><div class="card-body"><p class="muted">Reading the business and asset records…</p></div></section>',
        after: function () {
          load().then(function () { if (window.SMAO && window.SMAO.route) window.SMAO.route(); });
        }
      };
    }
    if (state.err) {
      return {
        title: 'Business and assets',
        html: '<div class="page-head"><div><h1>Business and assets</h1></div></div>' +
          '<section class="card"><div class="card-body"><p>The section could not load: ' + esc(state.err) + '</p></div></section>'
      };
    }
    if (path === '/assets/budgets') return done(viewBudgets());
    if (path === '/assets/budgets/new') return done(viewBudgetForm());
    if ((m = path.match(/^\/assets\/budgets\/([0-9a-f-]{36})$/))) return done(viewBudgetPage(m[1]));
    if (path === '/assets/cases/new') return done(viewCaseForm());
    if ((m = path.match(/^\/assets\/cases\/([0-9a-f-]{36})$/))) return done(viewCase(m[1]));
    if (path === '/assets/cases') return done(viewCases());
    if ((m = path.match(/^\/assets\/budget\/([A-Za-z0-9-]+)$/))) return done(viewLine(m[1]));
    if (path === '/assets/budget') return done(viewBudget());
    if ((m = path.match(/^\/assets\/equipment\/([0-9a-f-]{36})$/))) return done(viewEquipmentItem(m[1]));
    if (path === '/assets/equipment') return done(viewEquipment());
    return done(viewHub());
  }

  window.SMAO_FINANCE = { view: view, reload: load };
})();
