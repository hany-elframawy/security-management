/* HRE Solutions · Security Management
   Supply chain: catalogue, requests, receipts, store stock, issued to staff and
   returns.

   Three rules hold the section together, and the database enforces them:
   1. A receipt updates stock, not the request. Stock moves on a receipt, an
      issue and a return, and never on a request.
   2. An approved request is written into the project budget as a commitment.
   3. An issue names a person from the people registry, so a leaver's kit and a
      damaged item both trace back to a holder. */
(function () {
  'use strict';

  var state = {
    items: [], stock: [], requests: [], lines: [], receipts: [], rlines: [],
    issues: [], returns: [], manpower: [], budget: [], loaded: false, busy: false,
    err: '', msg: '', edit: null, showItem: false
  };

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function CLOCK() { return window.SMAO_CLOCK; }
  function me() { var s = sess() || {}; return s.name || s.username || 'Signed-in user'; }
  /* Approval of a request is a budget commitment, so it is held by the roles
     above the requester: the Operations Manager signs it, and the Security
     Manager, the GM Operations, the Executive Director and the Administrator
     can sign it too. */
  var APPROVERS = ['security_manager', 'operation_manager', 'general_manager_operations', 'ceo', 'administrator'];
  function canApprove() { var s = sess() || {}; return APPROVERS.indexOf(s.role) >= 0; }
  function approverName() { return 'Operations Manager'; }
  function todayKey() { return CLOCK().parts(new Date()).key || new Date().toISOString().slice(0, 10); }
  function day(v) { return v ? CLOCK().fmtDate(String(v).slice(0, 10)) : '—'; }
  function stamp(v) { return v ? CLOCK().fmtStamp(v) : '—'; }
  function money(n) {
    return Number(n || 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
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
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 200)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : []; });
  }

  /* Everything is read at once and nothing is capped: a stock list that stops
     at a hundred rows is a stock list that lies. */
  function load() {
    var q = function (p) { return req(p + (p.indexOf('?') < 0 ? '?' : '&') + 'limit=20000'); };
    return Promise.all([
      q('supply_items?select=*&order=code.asc'),
      q('supply_stock?select=*'),
      q('supply_requests?select=*&order=created_at.desc'),
      q('supply_request_lines?select=*&order=position.asc'),
      q('supply_receipts?select=*&order=received_on.desc'),
      q('supply_receipt_lines?select=*'),
      q('supply_issues?select=*&order=issued_on.desc'),
      q('supply_returns?select=*&order=returned_on.desc'),
      q('budget_lines?select=*'),
      q('manpower_people?select=code,sn,first_name,middle_name,family_name,role,resigned_on&order=sn.asc'),
      q('store_locations?select=*&order=code.asc')
    ]).then(function (r) {
      state.items = r[0] || []; state.stock = r[1] || []; state.requests = r[2] || [];
      state.lines = r[3] || []; state.receipts = r[4] || []; state.rlines = r[5] || [];
      state.issues = r[6] || []; state.returns = r[7] || []; state.budget = r[8] || []; state.manpower = r[9] || []; state.stores = r[10] || [];
      state.loaded = true;
      state.err = '';
      return true;
    }).catch(function (e) {
      state.err = e.message;
      return false;
    });
  }

  function root() { return document.getElementById('view'); }
  function paint(html) { var el = root(); if (el) { el.innerHTML = html; bindAll(); } }

  /* ---------------------------------------------------------------- print */
  function printCss() {
    if (document.getElementById('sc-print')) return;
    var st = document.createElement('style');
    st.id = 'sc-print';
    st.textContent = [
      '@media print{',
      '  @page{size:A4 portrait;margin:12mm 12mm}',
      '  .sidebar,.topbar,.crumbs,.nav,.env,.actions,.btn,.k-topact,.no-print,.sc-actions{display:none!important}',
      '  body{background:#fff!important;color:#000!important}',
      '  .main,#view{padding:0!important;margin:0!important;max-width:none!important}',
      '  .page-head{margin:0 0 8px!important;border:0!important;padding:0!important}',
      '  .page-head h1{font-size:16pt!important;color:#000!important}',
      '  .card{box-shadow:none!important;border:1px solid #000!important;break-inside:avoid;page-break-inside:avoid;margin-bottom:8px!important}',
      '  .card-head{border-bottom:1px solid #000!important;background:#fff!important}',
      '  .card-body,.card-foot{background:#fff!important}',
      '  .chip,.flag{border:1px solid #000!important;background:#fff!important;color:#000!important}',
      '  .sub-band{background:#fff!important;border:1px solid #000!important;border-left:4px solid #000!important;color:#000!important}',
      '  .sub-band .sub-k,.sub-band .sub-v,.sub-band .sub-code,.sub-band .sub-main{color:#000!important;background:#fff!important;border-color:#000!important}',
      '  .inp,select.inp,textarea.inp{border:0!important;border-bottom:1px dotted #000!important;border-radius:0!important;background:#fff!important;color:#000!important;padding:1px 0!important}',
      '  table.data th,table.data td{border-bottom:1px solid #000!important;color:#000!important}',
      '  table.data th{background:#fff!important}',
      '  .sc-bar,.kpi .k-bar{display:none!important}',
      '  .sc-print-head{display:block!important}',
      '}',
      '.sc-print-head{display:none;font-size:9.5pt;color:#333;margin-bottom:6px}',
      '.sc-print-head b{color:#000}',
      '.sc-sign{display:none;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:14px}',
      '@media print{.sc-sign{display:grid}}',
      '.sc-sign div{border-top:1px solid #000;padding-top:4px;font-size:9pt}',
      '.sc-sign div span{display:block;margin-bottom:22px;font-size:8.5pt;color:#333}',
      '.sc-sheet{display:none;color:#000}',
      '@media print{body.sheet-print #view>*:not(.sc-sheet){display:none!important}',
      '  .sc-sheet{display:block!important}}',
      '.sc-sheet .sh-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:10px}',
      '.sc-sheet .sh-co b{font-size:11pt}',
      '.sc-sheet .sh-co div{font-size:8.5pt}',
      '.sc-sheet .sh-t{text-align:right}',
      '.sc-sheet .sh-t h1{font-size:15pt;margin:0 0 2px}',
      '.sc-sheet .sh-t div{font-size:8.5pt}',
      '.sc-sheet table{width:100%;border-collapse:collapse;font-size:9pt}',
      '.sc-sheet th,.sc-sheet td{border:1px solid #000;padding:4px 6px;vertical-align:top;text-align:left}',
      '.sc-sheet th{background:#eee;font-size:8.5pt;text-transform:uppercase;letter-spacing:.03em}',
      '.sc-sheet .num{text-align:right}',
      '.sc-sheet .sh-meta .k{width:140px;background:#eee;font-weight:600}',
      '.sc-sheet .sh-sec{margin:12px 0 4px;font-size:9pt;font-weight:700;text-transform:uppercase;letter-spacing:.04em}',
      '.sc-sheet .sh-reason{border:1px solid #000;min-height:46px;padding:6px;font-size:9pt}',
      '.sc-sheet .sh-foot{margin-top:8px;font-size:8.5pt;display:flex;justify-content:space-between;gap:20px}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function printHead(title, ref) {
    return '<div class="sc-print-head"><b>HRE Solutions</b> · Security and Risk Management System · ' +
      'Project National Sky · Service provider Musanda Security Services<br>' +
      '<b>' + esc(title) + '</b>' + (ref ? ' · ' + esc(ref) : '') +
      ' · printed ' + esc(CLOCK().fmtStamp(new Date().toISOString())) + '</div>';
  }

  function subBand(sub, code, note) {
    return '<div class="sub-band"><span class="sub-k">Main category</span><span class="sub-v">Supply chain</span>' +
      '<span class="sub-code">' + esc(code) + '</span>' +
      '<span class="sub-k">Subcategory</span><span class="sub-v">' + esc(sub) + '</span>' +
      '' + '</div>';
  }

  function pageHead(title, sub, actions) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1></div>' +
      '<div class="actions">' + (actions || '') + '</div></div>';
  }

  /* ------------------------------------------------------------- the data */
  function itemById(id) { return state.items.filter(function (i) { return i.id === id; })[0] || null; }
  function requestById(id) { return state.requests.filter(function (r) { return r.id === id; })[0] || null; }
  function linesOf(id) { return state.lines.filter(function (l) { return l.request_id === id; }); }
  function receiptsOf(id) { return state.receipts.filter(function (r) { return r.request_id === id; }); }
  function rlinesOf(receiptId) { return state.rlines.filter(function (l) { return l.receipt_id === receiptId; }); }
  function itemTotal(req) {
    return linesOf(req.id).reduce(function (a, l) { return a + Number(l.line_total || 0); }, 0);
  }
  function sizesOf(item) {
    if (!item || !item.sizes) return [''];
    return String(item.sizes).split(/[·,]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function stockRow(itemId, size) {
    return state.stock.filter(function (s) { return s.item_id === itemId && (s.size || '') === (size || ''); })[0] || null;
  }
  function onHand(itemId, size) { var r = stockRow(itemId, size); return r ? Number(r.on_hand) : 0; }

  /* A store is chosen where the stock moves: on a receipt, an issue and a
     return. The stock row is kept per item, per size and per store, so the
     same item in Store A and Store B is two counts, not one. */
  function stores() { return state.stores || []; }
  function storeName(code) {
    var s = stores().filter(function (x) { return x.code === code; })[0];
    return s ? s.name : (code ? 'Store ' + code : 'No store');
  }
  function storeOptions(sel) {
    return '<option value="">— no store —</option>' + stores().map(function (s) {
      return '<option value="' + esc(s.code) + '"' + (sel === s.code ? ' selected' : '') + '>' + esc(s.name) + '</option>';
    }).join('');
  }
  function stockByStore() {
    var map = {};
    state.stock.forEach(function (r) {
      var k = r.item_id + '|' + (r.size || '');
      if (!map[k]) map[k] = { item_id: r.item_id, size: r.size || '', by: {}, total: 0 };
      var st = r.store_code || '';
      map[k].by[st] = (map[k].by[st] || 0) + Number(r.on_hand || 0);
      map[k].total += Number(r.on_hand || 0);
    });
    return map;
  }
  /* every row the store holds: a real stock row, or an item that has a minimum
     and no stock row yet (which is zero, and therefore below its minimum) */
  function stockRows() {
    var out = [], seen = {};
    state.stock.forEach(function (s) {
      var it = itemById(s.item_id);
      if (!it) return;
      seen[s.item_id + '|' + (s.size || '')] = 1;
      out.push({ item: it, size: s.size || '', on_hand: Number(s.on_hand) });
    });
    state.items.forEach(function (it) {
      if (!it.stocked) return;
      sizesOf(it).forEach(function (sz) {
        if (seen[it.id + '|' + sz]) return;
        out.push({ item: it, size: sz, on_hand: 0 });
      });
    });
    return out;
  }
  function belowMinimum() {
    return stockRows().filter(function (r) { return Number(r.item.minimum || 0) > 0 && r.on_hand < Number(r.item.minimum); })
      .sort(function (a, b) { return (a.on_hand - a.item.minimum) - (b.on_hand - b.item.minimum); });
  }
  function statusChip(st) {
    var map = {
      draft: ['Draft', ''], submitted: ['Submitted', 'info'], approved: ['Approved', 'ok'],
      sent_to_hq: ['Sent to HQ', 'info'], received: ['Received', 'ok'], closed: ['Closed', ''],
      rejected: ['Rejected', 'sample'], in_use: ['In use', 'ok'], returned: ['Returned', ''],
      written_off: ['Written off', 'sample']
    };
    var m = map[st] || [st, ''];
    return '<span class="chip ' + m[1] + '">' + esc(m[0]) + '</span>';
  }
  function flag(kind, text) { return '<span class="flag ' + kind + '">' + esc(text) + '</span>'; }

  /* ---------------------------------------------------------------- hub */
  function viewHub() {
    var below = belowMinimum().length;
    var openReq = state.requests.filter(function (r) {
      return ['draft', 'submitted', 'approved', 'sent_to_hq'].indexOf(r.status) >= 0;
    }).length;
    var held = state.issues.filter(function (i) { return i.status === 'in_use'; }).length;
    function tile(href, title, desc, chip) {
      return '<a class="tile" href="' + href + '"><span class="tile-icon">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-db"/></svg></span>' +
        '<div style="min-width:0"><h3>' + esc(title) + '</h3><p>' + esc(desc) + '</p>' +
        '<div class="tile-foot">' + chip + '</div></div></a>';
    }
    return {
      title: 'Supply chain',
      html: subBand('Overview', 'SUP-00', 'What the site asks HQ for, and what arrives') +
        pageHead('Supply chain', 'The catalogue, the requests, the receipts, the stock on site and what each person holds') +
        '<div class="tiles">' +
          tile('#/supply/catalogue', 'Catalogue', 'The items that can be requested, with their unit, their sizes and the minimum level on site.', '<span class="chip">' + state.items.length + ' items</span>') +
          tile('#/supply/requests', 'Requests', 'The requisition itself: who asked, for which zone, the lines, and where it has reached.', '<span class="chip">' + openReq + ' open</span>') +
          tile('#/supply/receipts', 'Receipts', 'Receiving from HQ, compared to the request line by line, so a short delivery is recorded against its line.', '<span class="chip">' + state.receipts.length + ' receipts</span>') +
          tile('#/supply/stock', 'Store stock', 'What is on site against the minimum for each item. Anything below its minimum surfaces here on its own.', below ? flag('low', below + ' below minimum') : '<span class="chip ok">All at minimum</span>') +
          tile('#/supply/issued', 'Issued to staff', 'What was handed to a named person, when it is due for replacement, and what a leaver still holds.', '<span class="chip">' + held + ' held</span>') +
          tile('#/supply/returns', 'Returns and replacements', 'Returned and replaced items with the reason kept: damaged, wrong size or expired.', '<span class="chip">' + state.returns.length + ' returned</span>') +
        '</div>' +
        '<div class="card"><div class="card-head"><h2>The three rules this section is built on</h2></div><div class="card-body">' +
        '<ul class="rule-list">' +
        '<li><span class="n">1</span><span><b>A receipt updates stock, not the request.</b> The receipt is compared to the request line by line, so a short delivery or a damaged item is recorded against that line.</span></li>' +
        '<li><span class="n">2</span><span><b>An approved request is a commitment in the project budget.</b> It is written when the request is approved, not when the invoice arrives.</span></li>' +
        '<li><span class="n">3</span><span><b>Issuing to a person links to the people registry.</b> You know who holds what, when it is due for replacement, and who held an item before it was damaged.</span></li>' +
        '</ul></div></div>'
    };
  }

  /* ------------------------------------------------------------ catalogue */
  function viewCatalogue() {
    var rows = state.items.map(function (it) {
      return '<tr><td class="mono">' + esc(it.code) + '</td>' +
        '<td><b>' + esc(it.name) + '</b>' + (it.is_sample ? ' <span class="chip pending">Sample</span>' : '') +
          (it.note ? '<div class="small muted">' + esc(it.note) + '</div>' : '') + '</td>' +
        '<td>' + esc(it.unit) + '</td><td>' + esc(it.sizes || '—') + '</td>' +
        '<td class="num">' + num(it.minimum) + '</td>' +
        '<td>' + (it.stocked ? '<span class="chip ok">Stocked</span>' : '<span class="chip">Not stocked</span>') + '</td>' +
        '<td class="num">' + (it.last_price == null ? '—' : money(it.last_price)) + '</td>' +
        '<td><button class="btn btn-sm" data-sc="item-edit" data-id="' + esc(it.id) + '">Edit</button></td></tr>';
    }).join('');

    var form = state.showItem ? itemForm() : '';

    return {
      title: 'Catalogue',
      html: subBand('Catalogue', 'SUP-CAT-01', 'The items that can be requested, with unit, sizes and minimum level') +
        pageHead('Catalogue', state.items.length + ' items · stocked items carry a minimum level for this zone',
          '<button class="btn btn-sm" data-sc="print">Print</button>' +
          '<button class="btn btn-primary btn-sm" data-sc="item-new">Add an item</button>') +
        printHead('Catalogue', state.items.length + ' items') +
        form +
        '<div class="card"><div class="card-head"><h2>Items</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Catalogue</th><th>Item</th><th>Unit</th><th>Sizes</th><th class="num">Minimum on site</th>' +
        '<th>Stocked</th><th class="num">Last price</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="8" class="muted">The catalogue is empty. Add the first item above.</td></tr>') +
        '</tbody></table></div>' +
        '<div class="card-foot" hidden><span class="chip">Sizes belong to the item, so a request and a receipt always name the same size</span></div>' +
        '</div></div>'
    };
  }

  function itemForm() {
    var it = state.edit || {};
    return '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>' +
      (it.id ? 'Edit item' : 'Add an item') + '</h2></div><div class="card-body">' +
      '<div class="f-grid">' +
      fld('Code', '<input class="inp" id="sc-code" value="' + esc(it.code || '') + '" placeholder="CAT-011">') +
      fld('Unit', '<input class="inp" id="sc-unit" value="' + esc(it.unit || 'piece') + '" placeholder="piece">') +
      fld('Item name', '<input class="inp" id="sc-name" value="' + esc(it.name || '') + '" placeholder="Security uniform shirt">', true) +
      fld('Sizes this item comes in', '<input class="inp" id="sc-sizes" value="' + esc(it.sizes || '') + '" placeholder="S · M · L · XL">', true) +
      fld('Minimum level on site', '<input class="inp" id="sc-min" type="number" min="0" step="1" value="' + esc(it.minimum == null ? 0 : it.minimum) + '">') +
      fld('Stocked on site', '<select class="inp" id="sc-stocked"><option value="yes"' + (it.stocked === false ? '' : ' selected') + '>Yes</option>' +
        '<option value="no"' + (it.stocked === false ? ' selected' : '') + '>No</option></select>') +
      fld('Last price', '<input class="inp" id="sc-price" type="number" min="0" step="0.01" value="' + esc(it.last_price == null ? '' : it.last_price) + '">') +
      '</div><div class="card-foot" style="padding-left:0;padding-right:0;border:0">' +
      '<button class="btn btn-primary btn-sm" data-sc="item-save">Save</button>' +
      '<button class="btn btn-sm" data-sc="item-cancel">Cancel</button></div></div></div>';
  }

  function fld(label, control, wide) {
    return '<div class="fld' + (wide ? ' wide' : '') + '"><label class="f-lbl">' + esc(label) + '</label>' + control + '</div>';
  }

  /* -------------------------------------------------------------- requests */
  function requestRows() {
    if (!state.requests.length) return '<tr><td colspan="8" class="muted">No request has been raised yet.</td></tr>';
    return state.requests.map(function (r) {
      var ls = linesOf(r.id);
      var total = ls.reduce(function (a, l) { return a + Number(l.line_total || 0); }, 0);
      return '<tr><td class="mono">' + esc(r.number) + '</td>' +
        '<td>' + esc(r.requester_name || '—') + '<div class="small muted">' + esc(r.zone || '—') + '</div></td>' +
        '<td>' + esc(r.reason ? String(r.reason).slice(0, 70) + (String(r.reason).length > 70 ? '…' : '') : '—') + '</td>' +
        '<td>' + day(r.needed_by) + '</td>' +
        '<td class="num">' + ls.length + '</td>' +
        '<td class="num">' + money(total) + '</td>' +
        '<td>' + statusChip(r.status) + '</td>' +
        '<td><a class="btn btn-sm" href="#/supply/requests/' + esc(r.id) + '">Open</a></td></tr>';
    }).join('');
  }

  function viewRequests() {
    var open = state.requests.filter(function (r) { return ['draft', 'submitted', 'approved', 'sent_to_hq'].indexOf(r.status) >= 0; }).length;
    var committed = state.requests.reduce(function (a, r) { return a + (r.status === 'approved' || r.status === 'sent_to_hq' ? Number(r.committed || 0) : 0); }, 0);
    return {
      title: 'Supply requests',
      html: subBand('Requests', 'SUP-REQ-01', 'The requisition: requester, zone, lines, needed-by date, reason') +
        pageHead('Supply requests', 'Every request with where it has reached',
          '<button class="btn btn-sm" data-sc="print">Print</button>' +
          '<a class="btn btn-primary btn-sm" href="#/supply/requests/new">New request</a>') +
        printHead('Supply requests', open + ' open') +
        '<div class="kpis">' +
        kpi('Requests', state.requests.length, open + ' still open') +
        kpi('Committed in the budget', money(committed), 'approved and sent to HQ', 'EGP') +
        kpi('Awaiting delivery', state.requests.filter(function (r) { return r.status === 'sent_to_hq'; }).length, 'sent to HQ') +
        kpi('Received', state.requests.filter(function (r) { return r.status === 'received' || r.status === 'closed'; }).length, 'delivered by HQ') +
        '</div>' +
        '<div class="card"><div class="card-head"><h2>All requests</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Number</th><th>Requester</th><th>Reason</th><th>Needed by</th><th class="num">Lines</th>' +
        '<th class="num">Total EGP</th><th>Status</th><th></th></tr></thead><tbody>' +
        requestRows() + '</tbody></table></div>' +
        '<div class="card-foot" hidden><span class="chip">An approved request is a commitment in the budget, before anything is delivered</span></div>' +
        '</div></div>'
    };
  }

  function kpi(label, value, sub, unit) {
    return '<div class="kpi"><div class="k-label">' + esc(label) + '</div>' +
      '<div class="k-value">' + (unit ? '<span style="font-size:14px;font-weight:600;color:var(--muted)">' + esc(unit) + '</span> ' : '') + esc(String(value)) + '</div>' +
      '<div class="k-sub">' + esc(sub) + '</div></div>';
  }

  function lineRow(l, i) {
    var it = l.item_id ? itemById(l.item_id) : null;
    var opts = '<option value="">— choose an item —</option>' + state.items.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (l.item_id === x.id ? ' selected' : '') + '>' +
        esc(x.code + ' · ' + x.name) + '</option>';
    }).join('');
    var sizes = it ? sizesOf(it) : [''];
    var sizeOpts = sizes.map(function (s) {
      return '<option value="' + esc(s) + '"' + ((l.size || '') === s ? ' selected' : '') + '>' + esc(s || '—') + '</option>';
    }).join('');
    return '<tr data-line="' + i + '">' +
      '<td class="mono">' + (i + 1) + '</td>' +
      '<td><select class="inp" data-l="item">' + opts + '</select></td>' +
      '<td><select class="inp" data-l="size">' + sizeOpts + '</select></td>' +
      '<td><input class="inp" data-l="qty" type="number" min="0" step="1" value="' + (l.qty == null ? '' : l.qty) + '"></td>' +
      '<td><input class="inp" data-l="price" type="number" min="0" step="0.01" value="' + (l.unit_price == null ? '' : l.unit_price) + '"></td>' +
      '<td class="num" data-l="total">' + money((l.qty || 0) * (l.unit_price || 0)) + '</td>' +
      '<td><button class="btn btn-sm" data-sc="line-del">Remove</button></td></tr>';
  }

  function viewRequestForm() {
    var r = state.edit || {};
    var ls = r.id ? linesOf(r.id) : [{}, {}];
    var zoneOpts = ['<option value="">— choose a zone —</option>'].concat(
      (window.SMAO && window.SMAO.zones ? window.SMAO.zones() : []).map(function (z) {
        var name = typeof z === 'string' ? z : (z.name || '');
        return '<option value="' + esc(name) + '"' + (r.zone === name ? ' selected' : '') + '>' + esc(name) + '</option>';
      })).join('');
    return {
      title: r.id ? 'Edit request' : 'New supply request',
      html: subBand('Requests', 'SUP-REQ-01', r.id ? esc(r.number) : 'A new requisition') +
        pageHead(r.id ? 'Request ' + r.number : 'New supply request',
          'The lines name a catalogue item and a size, so the receipt can be compared to the line that asked for it',
          '<button class="btn btn-sm" data-sc="req-cancel">Cancel</button>' +
          '<button class="btn btn-sm" data-sc="req-save">Save draft</button>' +
          '<button class="btn btn-primary btn-sm" data-sc="req-submit">Submit</button>') +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Request</h2></div>' +
        '<div class="card-body"><div class="f-grid">' +
        fld('Requester', '<input class="inp" id="sc-req-by" value="' + esc(r.requester_name || me()) + '">') +
        fld('Zone', '<select class="inp" id="sc-req-zone">' + zoneOpts + '</select>') +
        fld('Needed by', '<input class="inp" id="sc-req-needed" type="date" value="' + esc(r.needed_by || '') + '">') +
        fld('Budget line', '<select class="inp" id="sc-req-budget">' + state.budget.map(function (b) {
          return '<option value="' + esc(b.code) + '"' + ((r.budget_code || 'BUD-SUP') === b.code ? ' selected' : '') + '>' +
            esc(b.code + ' · ' + b.name) + '</option>';
        }).join('') + '</select>') +
        fld('Reason for the request', '<textarea class="inp" id="sc-req-reason" rows="3">' + esc(r.reason || '') + '</textarea>', true) +
        '</div></div></div>' +
        '<div class="card"><div class="card-head"><h2>Lines</h2><div class="right">' +
        '<button class="btn btn-sm" data-sc="line-add">Add line</button></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th style="width:34px">#</th><th>Item</th><th style="width:120px">Size</th><th style="width:90px" class="num">Qty</th>' +
        '<th style="width:120px" class="num">Unit price</th><th style="width:110px" class="num">Line total</th><th></th>' +
        '</tr></thead><tbody id="sc-lines">' + ls.map(lineRow).join('') + '</tbody></table></div>' +
        '<div class="card-foot" hidden><span class="chip">Every line carries its catalogue code, so the receipt is compared to it</span></div>' +
        '</div></div>'
    };
  }

  function readLines() {
    var out = [];
    var rows = document.querySelectorAll('#sc-lines tr');
    Array.prototype.forEach.call(rows, function (tr) {
      var itemId = (tr.querySelector('[data-l="item"]') || {}).value || '';
      var size = (tr.querySelector('[data-l="size"]') || {}).value || '';
      var qty = Number((tr.querySelector('[data-l="qty"]') || {}).value || 0);
      var price = Number((tr.querySelector('[data-l="price"]') || {}).value || 0);
      if (!itemId || !qty) return;
      var it = itemById(itemId) || {};
      out.push({
        item_id: itemId, item_code: it.code || '', item_name: it.name || '', size: size,
        qty: qty, unit: it.unit || 'piece', unit_price: price, position: out.length + 1
      });
    });
    return out;
  }

  function saveRequest(submit) {
    var by = (document.getElementById('sc-req-by') || {}).value || '';
    var zone = (document.getElementById('sc-req-zone') || {}).value || '';
    var needed = (document.getElementById('sc-req-needed') || {}).value || null;
    var reason = (document.getElementById('sc-req-reason') || {}).value || '';
    var budget = (document.getElementById('sc-req-budget') || {}).value || 'BUD-SUP';
    var lines = readLines();
    if (!by.trim()) { window.alert('The requester is needed.'); return; }
    if (!lines.length) { window.alert('A request needs at least one line with an item and a quantity.'); return; }
    var r = state.edit || {};
    var row = {
      requester_name: by, zone: zone || null, needed_by: needed || null, reason: reason || null,
      budget_code: budget, created_by_name: r.created_by_name || me()
    };
    if (submit) row.status = 'submitted';
    state.busy = true;
    var work = r.id
      ? req('supply_requests?id=eq.' + encodeURIComponent(r.id), { method: 'PATCH', body: row, prefer: 'return=representation' })
      : req('supply_requests', { method: 'POST', body: row, prefer: 'return=representation' });
    work.then(function (rows) {
      var made = rows && rows[0];
      if (!made) throw new Error('The request was not saved.');
      return req('supply_request_lines?request_id=eq.' + encodeURIComponent(made.id), { method: 'DELETE' })
        .then(function () {
          return req('supply_request_lines', {
            method: 'POST', prefer: 'return=representation',
            body: lines.map(function (l) { l.request_id = made.id; return l; })
          });
        })
        .then(function () { return made; });
    }).then(function (made) {
      state.busy = false; state.edit = null;
      return load().then(function () { location.hash = '#/supply/requests/' + made.id; });
    }).catch(function (e) { state.busy = false; window.alert(e.message); });
  }

  function budgetLine(code) {
    return state.budget.filter(function (b) { return b.code === (code || 'BUD-SUP'); })[0] || state.budget[0] || null;
  }

  function setStatus(r, status, extra) {
    var row = { status: status };
    Object.keys(extra || {}).forEach(function (k) { row[k] = extra[k]; });
    return req('supply_requests?id=eq.' + encodeURIComponent(r.id), { method: 'PATCH', body: row });
  }

  /* An approved request is a commitment: the total is added to its budget line
     the moment it is approved, and taken back off if it is rejected. */
  function commitBudget(r, sign) {
    var bl = budgetLine(r.budget_code);
    if (!bl) return Promise.resolve();
    var total = itemTotal(r);
    var next = Number(bl.committed || 0) + sign * total;
    if (next < 0) next = 0;
    return req('budget_lines?id=eq.' + encodeURIComponent(bl.id), {
      method: 'PATCH', body: { committed: next }
    });
  }

  function viewRequest(id) {
    var r = requestById(id);
    if (!r) return { title: 'Supply request', html: '<div class="page-head"><div><h1>Request not found</h1></div></div>' };
    var ls = linesOf(r.id);
    var total = ls.reduce(function (a, l) { return a + Number(l.line_total || 0); }, 0);
    var received = receiptsOf(r.id);
    var bl = budgetLine(r.budget_code);
    var canEdit = r.status === 'draft' || r.status === 'submitted';
    var steps = [['draft', 'Draft'], ['submitted', 'Submitted'], ['approved', 'Approved'],
      ['sent_to_hq', 'Sent to HQ'], ['received', 'Received'], ['closed', 'Closed']];
    var order = steps.map(function (s) { return s[0]; });
    var at = order.indexOf(r.status);
    var chain = steps.map(function (s, i) {
      var cls = r.status === 'rejected' ? (i <= 1 ? 'done' : '') : (i < at ? 'done' : (i === at ? 'now' : ''));
      return '<span class="step ' + cls + '">' + (i + 1) + ' · ' + esc(s[1]) + '</span>';
    }).join('<span class="step-arrow">›</span>') +
      (r.status === 'rejected' ? '<span class="step-arrow">|</span><span class="step rej">Rejected — ' + esc(r.rejected_reason || 'no reason recorded') + '</span>' : '');

    var actions = '<button class="btn btn-sm" data-sc="print">Print</button>';
    if (canEdit) actions += '<a class="btn btn-sm" href="#/supply/requests/' + esc(r.id) + '/edit">Edit</a>';
    if (r.status === 'draft') actions += '<button class="btn btn-sm" data-sc="req-submit-one" data-id="' + esc(r.id) + '">Submit</button>';
    if (r.status === 'submitted' && canApprove()) actions += '<button class="btn btn-primary btn-sm" data-sc="req-approve" data-id="' + esc(r.id) + '">Approve</button>' +
      '<button class="btn btn-sm" data-sc="req-reject" data-id="' + esc(r.id) + '">Reject</button>';
    if (r.status === 'approved') actions += '<button class="btn btn-primary btn-sm" data-sc="req-send" data-id="' + esc(r.id) + '">Send to HQ</button>';
    if (r.status === 'approved' || r.status === 'sent_to_hq' || r.status === 'received') {
      actions += '<a class="btn btn-primary btn-sm" href="#/supply/requests/' + esc(r.id) + '/receive">Receive from HQ</a>';
    }
    if (r.status === 'received') actions += '<button class="btn btn-sm" data-sc="req-close" data-id="' + esc(r.id) + '">Close request</button>';

    var linesHtml = ls.map(function (l, i) {
      return '<tr><td class="mono">' + (i + 1) + '</td>' +
        '<td><b>' + esc(l.item_name) + '</b><div class="small muted">' + esc(l.item_code || '') + '</div></td>' +
        '<td>' + esc(l.size || '—') + '</td><td class="num">' + num(l.qty) + '</td><td>' + esc(l.unit) + '</td>' +
        '<td class="num">' + money(l.unit_price) + '</td><td class="num">' + money(l.line_total) + '</td></tr>';
    }).join('');

    var commitment = (r.status === 'approved' || r.status === 'sent_to_hq' || r.status === 'received' || r.status === 'closed')
      ? '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Recorded as a commitment</h2>' +
        '<div class="right"><span class="chip ok">' + esc(r.status === 'approved' ? 'Approved' : 'Committed') + '</span></div></div>' +
        '<div class="card-body"><ul class="status-list">' +
        '<li><span class="k">Budget line</span><span class="v">' + esc((bl && bl.code) || r.budget_code || 'BUD-SUP') + '</span></li>' +
        '<li><span class="k">Committed by this request</span><span class="v">EGP ' + money(r.committed || total) + '</span></li>' +
        '<li><span class="k">Budget line committed in total</span><span class="v">EGP ' + money(bl && bl.committed) + '</span></li>' +
        '<li><span class="k">Written when</span><span class="v">' + stamp(r.approved_at) + '</span></li>' +
        '</ul><div class="small muted" style="margin-top:8px" hidden>The commitment is written on approval, not when the invoice arrives.</div>' +
        '</div></div>'
      : '';

    var receiptsHtml = received.length ? '<div class="card"><div class="card-head"><h2>Receipts against this request</h2></div>' +
      '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
      '<th>Received on</th><th>Delivery note</th><th>Received by</th><th class="num">Lines</th><th></th></tr></thead><tbody>' +
      received.map(function (rc) {
        return '<tr><td>' + day(rc.received_on) + '</td><td>' + esc(rc.delivery_note || '—') + '</td>' +
          '<td>' + esc(rc.received_by || '—') + '</td><td class="num">' + rlinesOf(rc.id).length + '</td>' +
          '<td><a class="btn btn-sm" href="#/supply/receipts/' + esc(rc.id) + '">Open</a></td></tr>';
      }).join('') + '</tbody></table></div></div></div>' : '';

    return {
      title: 'Request ' + r.number,
      html: subBand('Requests', 'SUP-REQ-01', r.number + ' · ' + (r.zone || 'no zone')) +
        pageHead('Supply request ' + r.number, 'Raised ' + stamp(r.created_at) + ' by ' + (r.requester_name || '—'),
          actions) +
        printHead('Supply request', r.number) +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Status</h2>' +
        '<div class="right">' + statusChip(r.status) + '</div></div><div class="card-body">' +
        '<div class="steps">' + chain + '</div>' +
        (r.status === 'rejected' ? '<div class="small muted" style="margin-top:10px">Rejected by ' + esc(r.rejected_by || '—') +
          ' on ' + stamp(r.rejected_at) + '. The request stays readable: nothing is deleted.</div>' : '') +
        '</div></div>' +
        '<div class="two-col"><div>' +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Request</h2>' +
        '<div class="right"><span class="chip">' + esc(r.number) + '</span></div></div><div class="card-body">' +
        '<ul class="status-list">' +
        '<li><span class="k">Requester</span><span class="v">' + esc(r.requester_name || '—') + '</span></li>' +
        '<li><span class="k">Zone</span><span class="v">' + esc(r.zone || '—') + '</span></li>' +
        '<li><span class="k">Needed by</span><span class="v">' + day(r.needed_by) + '</span></li>' +
        '<li><span class="k">Reason</span><span class="v" style="max-width:60ch;text-align:right;white-space:normal">' + esc(r.reason || '—') + '</span></li>' +
        '<li><span class="k">Total</span><span class="v">EGP ' + money(total) + '</span></li>' +
        (r.status === 'submitted' ? '<li><span class="k">Approver</span><span class="v">' + esc(approverName()) + '</span></li>' : '') +
        '</ul></div></div>' +
        '<div class="card"><div class="card-head"><h2>Lines</h2><div class="right"><span class="chip">' + ls.length + ' lines</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th style="width:34px">#</th><th>Item</th><th>Size</th><th class="num">Qty</th><th>Unit</th>' +
        '<th class="num">Unit price</th><th class="num">Line total</th></tr></thead><tbody>' + linesHtml + '</tbody></table></div>' +
        '<div style="display:flex;justify-content:flex-end;gap:30px;padding:12px 18px;border-top:1px solid var(--line-2);background:#fcfdfe">' +
        '<span class="small muted">Total lines <b style="color:var(--ink)">' + ls.length + '</b></span>' +
        '<span>Total <b>EGP ' + money(total) + '</b></span></div>' +
        '</div></div></div>' +
        '<div>' + commitment + receiptsHtml +
        '<div class="card"><div class="card-head"><h2>What a printed copy carries</h2></div><div class="card-body">' +
        '<div class="small muted">The request prints as an A4 sheet in black and white: the project and provider at the top, the lines as a table, ' +
        'the reason in its own box, the budget commitment, and three signature blocks — requested by, approved by, received by the store.</div>' +
        '<div class="sc-sign"><div><span>Requested by</span>Name and signature</div><div><span>Approved by</span>Name and signature</div><div><span>Received by the store</span>Name and signature</div></div>' +
        '</div></div></div></div>' + requisitionSheet(r, ls, total, bl)
    };
  }

  /* The paper copy: one A4 sheet, black and white, the lines as a table, the
     reason in its own box, the commitment, and three blocks to sign. */
  function requisitionSheet(r, ls, total, bl) {
    var stampNow = (function () { try { return CLOCK().fmtStamp(new Date().toISOString()); } catch (e) { return ''; } })();
    var meta = [['Request number', r.number], ['Requester', r.requester_name || '—'],
      ['Zone', r.zone || '—'], ['Needed by', day(r.needed_by)],
      ['Status', (r.status || '').replace(/_/g, ' ')], ['Budget line', (bl && bl.code) || r.budget_code || 'BUD-SUP'],
      ['Raised', stamp(r.created_at)], ['Approved', r.approved_at ? stamp(r.approved_at) : '—']];
    var metaHtml = '';
    for (var i = 0; i < meta.length; i += 2) {
      metaHtml += '<tr><td class="k">' + esc(meta[i][0]) + '</td><td>' + esc(meta[i][1]) + '</td>' +
        '<td class="k">' + esc(meta[i + 1][0]) + '</td><td>' + esc(meta[i + 1][1]) + '</td></tr>';
    }
    var rows = ls.map(function (l, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(l.item_name) + ' <span class="mono">' + esc(l.item_code || '') + '</span></td>' +
        '<td>' + esc(l.size || '—') + '</td><td class="num">' + num(l.qty) + '</td><td>' + esc(l.unit || '') + '</td>' +
        '<td class="num">' + money(l.unit_price) + '</td><td class="num">' + money(l.line_total) + '</td></tr>';
    }).join('');
    return '<div class="sc-sheet">' +
      '<div class="sh-head"><div class="sh-co"><b>HRE Solutions</b>' +
      '<div>Security and Risk Management System</div>' +
      '<div>Project National Sky · Service provider Musanda Security Services</div></div>' +
      '<div class="sh-t"><h1>Supply requisition</h1><div>' + esc(r.number || '') + '</div>' +
      '<div>Printed ' + esc(stampNow) + '</div></div></div>' +
      '<table class="sh-meta"><tbody>' + metaHtml + '</tbody></table>' +
      '<div class="sh-sec">Items requested</div>' +
      '<table><thead><tr><th style="width:28px">#</th><th>Item</th><th>Size</th><th class="num">Qty</th>' +
      '<th>Unit</th><th class="num">Unit price</th><th class="num">Line total</th></tr></thead><tbody>' + rows +
      '<tr><td colspan="6" style="text-align:right;font-weight:700">Total, EGP</td>' +
      '<td class="num" style="font-weight:700">' + money(total) + '</td></tr></tbody></table>' +
      '<div class="sh-sec">Reason for the request</div>' +
      '<div class="sh-reason">' + esc(r.reason || '') + '</div>' +
      '<div class="sh-foot"><span><b>Budget line</b> ' + esc((bl && bl.code) || r.budget_code || 'BUD-SUP') + '</span>' +
      '<span><b>Recorded as a commitment</b> EGP ' + money(r.committed || total) + '</span>' +
      '<span><b>Lines</b> ' + ls.length + '</span></div>' +
      '<div class="sc-sign"><div><span>Requested by</span>Name and signature</div>' +
      '<div><span>Approved by</span>Name and signature</div>' +
      '<div><span>Received by the store</span>Name and signature</div></div>' +
      '</div>';
  }

  /* ---------------------------------------------------------- receiving */
  function viewReceive(id) {
    var r = requestById(id);
    if (!r) return { title: 'Receiving', html: '<div class="page-head"><div><h1>Request not found</h1></div></div>' };
    var ls = linesOf(r.id);
    var rows = ls.map(function (l, i) {
      return '<tr data-rl="' + i + '" data-line-id="' + esc(l.id) + '">' +
        '<td class="mono">' + (i + 1) + '</td>' +
        '<td><b>' + esc(l.item_name) + '</b><div class="small muted">' + esc(l.item_code || '') + '</div></td>' +
        '<td>' + esc(l.size || '—') + '</td>' +
        '<td class="num">' + num(l.qty) + '</td>' +
        '<td><input class="inp" data-r="received" type="number" min="0" step="1" value="' + num(l.qty) + '"></td>' +
        '<td><input class="inp" data-r="damaged" type="number" min="0" step="1" value="0"></td>' +
        '<td class="num" data-r="tostock">' + num(l.qty) + '</td>' +
        '<td><select class="inp" data-r="store">' + storeOptions('A') + '</select></td>' +
        '<td><input class="inp" data-r="note" placeholder="Short, torn, wrong size…"></td></tr>';
    }).join('');
    return {
      title: 'Receiving ' + r.number,
      html: subBand('Receipts', 'SUP-RCP-01', 'Receiving from HQ · compared to the request line by line') +
        pageHead('Receiving ' + r.number, 'Each line is compared to what was asked for. The receipt updates stock, not the request.',
          '<button class="btn btn-sm" data-sc="print">Print</button>' +
          '<button class="btn btn-primary btn-sm" data-sc="rcpt-save" data-id="' + esc(r.id) + '">Post to stock</button>') +
        printHead('Receiving from HQ', r.number) +
        '<div class="card" style="margin-bottom:16px;border-left:5px solid #0f766e"><div class="card-body" style="padding:14px 18px">' +
        '<div class="small"><b>The receipt updates stock, not the request.</b> A shortage or a damaged item is recorded against its own line, ' +
        'and the request stays open with the short quantity still outstanding.</div></div></div>' +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Delivery</h2></div><div class="card-body"><div class="f-grid">' +
        fld('Received on', '<input class="inp" id="sc-rc-on" type="date" value="' + esc(todayKey()) + '">') +
        fld('Received by', '<input class="inp" id="sc-rc-by" value="' + esc(me()) + '">') +
        fld('Delivery note from HQ', '<input class="inp" id="sc-rc-note" placeholder="HQ-DN-0000">') +
        '</div></div></div>' +
        '<div class="card"><div class="card-head"><h2>Requested against received</h2>' +
        '<div class="right"><span class="chip">' + ls.length + ' lines</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th style="width:34px">#</th><th>Item</th><th>Size</th><th class="num">Requested</th>' +
        '<th style="width:100px" class="num">Received</th><th style="width:100px" class="num">Damaged</th>' +
        '<th class="num">To stock</th><th style="width:130px">Store</th><th style="width:220px">Condition note</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="card-foot" hidden><span class="chip">To stock = received minus damaged. Stock changes when this receipt is saved.</span></div>' +
        '</div></div>'
    };
  }

  function saveReceipt(id) {
    var r = requestById(id);
    if (!r) return;
    var on = (document.getElementById('sc-rc-on') || {}).value || todayKey();
    var by = (document.getElementById('sc-rc-by') || {}).value || me();
    var note = (document.getElementById('sc-rc-note') || {}).value || '';
    var rows = document.querySelectorAll('#view tr[data-line-id]');
    var got = [];
    Array.prototype.forEach.call(rows, function (tr) {
      var lineId = tr.getAttribute('data-line-id');
      var rec = Number((tr.querySelector('[data-r="received"]') || {}).value || 0);
      var dam = Number((tr.querySelector('[data-r="damaged"]') || {}).value || 0);
      var nt = (tr.querySelector('[data-r="note"]') || {}).value || '';
      var st = (tr.querySelector('[data-r="store"]') || {}).value || '';
      got.push({ line_id: lineId, received_qty: rec, damaged_qty: dam, condition_note: nt || null, store_code: st });
    });
    if (!got.length) { window.alert('There is nothing to receive on this request.'); return; }
    state.busy = true;
    req('supply_receipts', {
      method: 'POST', prefer: 'return=representation',
      body: { request_id: r.id, received_on: on, received_by: by, delivery_note: note || null, created_by_name: me() }
    }).then(function (rows2) {
      var rc = rows2 && rows2[0];
      if (!rc) throw new Error('The receipt was not saved.');
      return req('supply_receipt_lines', {
        method: 'POST', prefer: 'return=representation',
        body: got.map(function (g) { g.receipt_id = rc.id; return g; })
      }).then(function () { return rc; });
    }).then(function (rc) {
      /* the request records that it arrived, and stays open while anything is short */
      var short = false;
      got.forEach(function (g) {
        var line = state.lines.filter(function (l) { return l.id === g.line_id; })[0];
        if (line && Number(g.received_qty) < Number(line.qty)) short = true;
      });
      return setStatus(r, r.status === 'closed' ? 'closed' : 'received', {
        hq_reference: note || r.hq_reference || null
      }).then(function () { return { rc: rc, short: short }; });
    }).then(function (out) {
      state.busy = false;
      return load().then(function () { location.hash = '#/supply/receipts/' + out.rc.id; });
    }).catch(function (e) { state.busy = false; window.alert(e.message); });
  }

  /* -------------------------------------------------------------- receipts */
  function viewReceipts() {
    var rows = state.receipts.map(function (rc) {
      var rq = requestById(rc.request_id);
      var rls = rlinesOf(rc.id);
      var short = 0, damaged = 0;
      rls.forEach(function (l) {
        var line = state.lines.filter(function (x) { return x.id === l.line_id; })[0];
        if (line && Number(l.received_qty) < Number(line.qty)) short += Number(line.qty) - Number(l.received_qty);
        damaged += Number(l.damaged_qty || 0);
      });
      return '<tr><td class="mono">' + esc(rq ? rq.number : '—') + '</td>' +
        '<td>' + day(rc.received_on) + '</td>' +
        '<td>' + esc(rc.delivery_note || '—') + '</td>' +
        '<td>' + esc(rc.received_by || '—') + '</td>' +
        '<td class="num">' + rls.length + '</td>' +
        '<td>' + (short ? flag('low', short + ' short') : '<span class="chip ok">Complete</span>') + '</td>' +
        '<td>' + (damaged ? flag('warn', damaged + ' damaged') : '—') + '</td>' +
        '<td><a class="btn btn-sm" href="#/supply/receipts/' + esc(rc.id) + '">Open</a></td></tr>';
    }).join('');
    return {
      title: 'Receipts',
      html: subBand('Receipts', 'SUP-RCP-01', 'Receiving from HQ, compared to the request line by line') +
        pageHead('Receipts', 'Every delivery received from HQ',
          '<button class="btn btn-sm" data-sc="print">Print</button>') +
        printHead('Receipts', state.receipts.length + ' receipts') +
        '<div class="card"><div class="card-head"><h2>All receipts</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Request</th><th>Received on</th><th>Delivery note</th><th>Received by</th>' +
        '<th class="num">Lines</th><th>Short</th><th>Damaged</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="8" class="muted">Nothing has been received yet.</td></tr>') +
        '</tbody></table></div><div class="card-foot">' +
        '<span class="chip">A receipt is opened from the request it belongs to, so the lines always match</span></div>' +
        '</div></div>'
    };
  }

  function viewReceipt(id) {
    var rc = state.receipts.filter(function (x) { return x.id === id; })[0];
    if (!rc) return { title: 'Receipt', html: '<div class="page-head"><div><h1>Receipt not found</h1></div></div>' };
    var rq = requestById(rc.request_id) || {};
    var rls = rlinesOf(rc.id);
    var rows = rls.map(function (l, i) {
      var line = state.lines.filter(function (x) { return x.id === l.line_id; })[0] || {};
      var short = Number(line.qty || 0) - Number(l.received_qty || 0);
      var toStock = Number(l.received_qty || 0) - Number(l.damaged_qty || 0);
      var flagCell = (short > 0 && Number(l.damaged_qty || 0) > 0) ? flag('low', 'Short and damaged')
        : short > 0 ? flag('low', 'Short')
        : Number(l.damaged_qty || 0) > 0 ? flag('warn', 'Damaged')
        : '<span class="chip ok">Complete</span>';
      return '<tr><td class="mono">' + (i + 1) + '</td>' +
        '<td><b>' + esc(line.item_name || '—') + '</b><div class="small muted">' + esc(line.item_code || '') + '</div></td>' +
        '<td>' + esc(line.size || '—') + '</td>' +
        '<td class="num">' + num(line.qty) + '</td>' +
        '<td class="num">' + num(l.received_qty) + '</td>' +
        '<td class="num">' + (short > 0 ? '<b style="color:#b91c1c">' + num(short) + '</b>' : '—') + '</td>' +
        '<td class="num">' + (Number(l.damaged_qty || 0) ? '<b style="color:#b45309">' + num(l.damaged_qty) + '</b>' : '—') + '</td>' +
        '<td class="num">' + num(toStock) + '</td>' +
        '<td>' + esc(l.condition_note || '—') + '</td>' +
        '<td>' + flagCell + '</td></tr>';
    }).join('');
    var outstanding = rls.reduce(function (a, l) {
      var line = state.lines.filter(function (x) { return x.id === l.line_id; })[0] || {};
      return a + Math.max(0, Number(line.qty || 0) - Number(l.received_qty || 0));
    }, 0);
    return {
      title: 'Receipt ' + (rq.number || ''),
      html: subBand('Receipts', 'SUP-RCP-01', 'Received ' + day(rc.received_on)) +
        pageHead('Receiving ' + (rq.number || ''), 'Delivery note ' + (rc.delivery_note || '—') + ' · received by ' + (rc.received_by || '—'),
          '<button class="btn btn-sm" data-sc="print">Print</button>' +
          '<a class="btn btn-sm" href="#/supply/requests/' + esc(rc.request_id) + '">Open the request</a>') +
        printHead('Receiving from HQ · comparison sheet', rq.number || '') +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Requested against received</h2>' +
        '<div class="right">' + (outstanding ? flag('low', outstanding + ' outstanding') : '<span class="chip ok">Nothing outstanding</span>') + '</div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th style="width:34px">#</th><th>Item</th><th>Size</th><th class="num">Requested</th><th class="num">Received</th>' +
        '<th class="num">Short</th><th class="num">Damaged</th><th class="num">To stock</th><th>Condition note</th><th>Line</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="card-foot" hidden><span class="chip">Stock moved by this receipt, not by the request</span></div></div></div>' +
        '<div class="sc-sign"><div><span>Received by</span>Name, signature and date</div>' +
        '<div><span>Checked against the delivery note</span>Name, signature and date</div>' +
        '<div><span>Entered in store stock</span>Name, signature and date</div></div>' +
        receiptSheet(rc, rq, rls, outstanding)
    };
  }

  /* The paper copy of a receipt: what was asked for against what arrived, the
     short and the damaged quantities, and three blocks to sign. */
  function receiptSheet(rc, rq, rls, outstanding) {
    var stampNow = (function () { try { return CLOCK().fmtStamp(new Date().toISOString()); } catch (e) { return ''; } })();
    var rows = rls.map(function (l, i) {
      var line = state.lines.filter(function (x) { return x.id === l.line_id; })[0] || {};
      var short = Number(line.qty || 0) - Number(l.received_qty || 0);
      var toStock = Number(l.received_qty || 0) - Number(l.damaged_qty || 0);
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(line.item_name || '—') +
        ' <span class="mono">' + esc(line.item_code || '') + '</span></td>' +
        '<td>' + esc(line.size || '—') + '</td>' +
        '<td class="num">' + num(line.qty) + '</td><td class="num">' + num(l.received_qty) + '</td>' +
        '<td class="num">' + (short > 0 ? num(short) : '—') + '</td>' +
        '<td class="num">' + (Number(l.damaged_qty || 0) ? num(l.damaged_qty) : '—') + '</td>' +
        '<td class="num">' + num(toStock) + '</td>' +
        '<td>' + esc(l.condition_note || '') + '</td></tr>';
    }).join('');
    var meta = [['Request', rq.number || '—'], ['Delivery note', rc.delivery_note || '—'],
      ['Received on', day(rc.received_on)], ['Received by', rc.received_by || '—'],
      ['Lines', String(rls.length)], ['Outstanding', outstanding ? num(outstanding) + ' still due' : 'nothing']];
    var metaHtml = '';
    for (var i = 0; i < meta.length; i += 2) {
      metaHtml += '<tr><td class="k">' + esc(meta[i][0]) + '</td><td>' + esc(meta[i][1]) + '</td>' +
        '<td class="k">' + esc(meta[i + 1][0]) + '</td><td>' + esc(meta[i + 1][1]) + '</td></tr>';
    }
    return '<div class="sc-sheet">' +
      '<div class="sh-head"><div class="sh-co"><b>HRE Solutions</b>' +
      '<div>Security and Risk Management System</div>' +
      '<div>Project National Sky · Service provider Musanda Security Services</div></div>' +
      '<div class="sh-t"><h1>Receiving from HQ</h1><div>' + esc(rq.number || '') + '</div>' +
      '<div>Printed ' + esc(stampNow) + '</div></div></div>' +
      '<table class="sh-meta"><tbody>' + metaHtml + '</tbody></table>' +
      '<div class="sh-sec">Requested against received</div>' +
      '<table><thead><tr><th style="width:28px">#</th><th>Item</th><th>Size</th><th class="num">Requested</th>' +
      '<th class="num">Received</th><th class="num">Short</th><th class="num">Damaged</th>' +
      '<th class="num">To stock</th><th>Condition note</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="sh-foot"><span><b>To stock</b> received minus damaged</span>' +
      '<span><b>Stock moves on the receipt</b>, not on the request</span>' +
      '<span><b>Outstanding</b> ' + (outstanding ? num(outstanding) : '0') + '</span></div>' +
      '<div class="sc-sign"><div><span>Received by</span>Name, signature and date</div>' +
      '<div><span>Checked against the delivery note</span>Name, signature and date</div>' +
      '<div><span>Entered in store stock</span>Name, signature and date</div></div>' +
      '</div>';
  }

  /* ------------------------------------------------------------- stock */
  function viewStock() {
    var rows = stockRows();
    var below = belowMinimum();
    var belowHtml = below.map(function (r) {
      return '<tr><td><b>' + esc(r.item.name) + '</b><div class="small muted">' + esc(r.item.code) + '</div></td>' +
        '<td>' + esc(r.size || '—') + '</td><td class="num">' + num(r.on_hand) + '</td>' +
        '<td class="num">' + num(r.item.minimum) + '</td>' +
        '<td class="num"><b style="color:#b91c1c">' + num(Number(r.item.minimum) - r.on_hand) + '</b></td>' +
        '<td><a class="btn btn-sm" href="#/supply/requests/new">Request it</a></td></tr>';
    }).join('');
    var all = rows.sort(function (a, b) { return (a.item.code || '').localeCompare(b.item.code || ''); }).map(function (r) {
      var min = Number(r.item.minimum || 0);
      var ok = min === 0 ? true : r.on_hand >= min;
      var pct = min ? Math.min(100, Math.round(r.on_hand / min * 100)) : 100;
      return '<tr><td class="mono">' + esc(r.item.code) + '</td><td>' + esc(r.item.name) + '</td>' +
        '<td>' + esc(r.size || '—') + '</td><td class="num">' + num(r.on_hand) + '</td>' +
        '<td class="num">' + num(min) + '</td>' +
        '<td><div class="k-bar sc-bar" style="width:90px"><span style="width:' + pct + '%;background:' + (ok ? '#0f766e' : '#dc2626') + '"></span></div></td>' +
        '<td>' + (ok ? '<span class="chip ok">At minimum</span>' : flag('low', 'Below minimum — reorder')) + '</td></tr>';
    }).join('');
    var awaiting = state.requests.filter(function (r) { return r.status === 'sent_to_hq' || r.status === 'approved'; }).length;
    return {
      title: 'Store stock',
      html: subBand('Store stock', 'SUP-STK-01', 'What is actually on site, against the minimum for each item') +
        pageHead('Store stock', 'Counted ' + day(todayKey()) + ' · every item and size held',
          '<button class="btn btn-sm" data-sc="print">Print</button>' +
          '<a class="btn btn-primary btn-sm" href="#/supply/requests/new">New request</a>') +
        printHead('Store stock', rows.length + ' rows') +
        '<div class="kpis">' +
        kpi('Items in the catalogue', state.items.length, state.items.filter(function (i) { return i.stocked; }).length + ' stocked') +
        kpi('Below minimum', below.length, below.length ? 'due for reorder' : 'nothing below') +
        kpi('Awaiting delivery', awaiting, 'approved or sent to HQ') +
        kpi('Issued to staff', state.issues.filter(function (i) { return i.status === 'in_use'; }).length, 'items still held') +
        '</div>' +
        (below.length ? '<div class="card" style="margin-bottom:16px;border-color:#fbd5d5;background:#fffafa">' +
          '<div class="card-head"><h2>Due for reorder</h2><div class="right">' + flag('low', below.length + ' items') + '</div></div>' +
          '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
          '<th>Item</th><th>Size</th><th class="num">On site</th><th class="num">Minimum</th><th class="num">Short of minimum</th><th></th>' +
          '</tr></thead><tbody>' + belowHtml + '</tbody></table></div>' +
          '<div class="card-foot" hidden><span class="chip">An item below its minimum surfaces here on its own</span></div></div></div>' : '') +
        '<div class="card"><div class="card-head"><h2>All stock</h2>' +
        '<div class="right"><span class="chip">' + rows.length + ' rows</span><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Catalogue</th><th>Item</th><th>Size</th><th class="num">On site</th><th class="num">Minimum</th>' +
        '<th>Against the minimum</th><th>Status</th></tr></thead><tbody>' +
        (all || '<tr><td colspan="7" class="muted">Nothing is held yet. Add items to the catalogue, then receive them.</td></tr>') +
        '</tbody></table></div><div class="card-foot">' +
        '<span class="chip">Stock moves on a receipt, an issue, a return or a write-off — never on a request</span></div>' +
        '</div></div>'
    };
  }


  /* ---------------------------------------------------------- store inventory */
  /* One inventory per store, and one for everything on site. A line that has
     no store, a count below zero, an item below its minimum with nothing on
     order, and a catalogue item never received are the four things a store
     count misses, so they are listed rather than left to be noticed. */
  function viewInventory() {
    var byStore = stockByStore();
    var keys = Object.keys(byStore);
    var stList = stores();
    var sumIn = function (code) {
      var t = 0;
      keys.forEach(function (k) { t += byStore[k].by[code] || 0; });
      return t;
    };
    var itemOf = function (k) { return itemById(byStore[k].item_id) || {}; };
    var sortedKeys = keys.sort(function (a, b) {
      var x = itemOf(a), y = itemOf(b);
      return String(x.code || '').localeCompare(String(y.code || '')) ||
        String(byStore[a].size).localeCompare(String(byStore[b].size));
    });

    var storeCards = stList.map(function (s) {
      var lines = sortedKeys.filter(function (k) { return (byStore[k].by[s.code] || 0) !== 0; });
      var body = lines.map(function (k) {
        var it = itemOf(k);
        var q = byStore[k].by[s.code] || 0;
        var min = Number(it.minimum || 0);
        return '<tr><td class="mono">' + esc(it.code || '—') + '</td><td>' + esc(it.name || '—') + '</td>' +
          '<td>' + esc(byStore[k].size || '—') + '</td><td class="num"><b>' + num(q) + '</b></td>' +
          '<td class="num">' + num(min) + '</td>' +
          '<td>' + (min && q < min ? flag('low', 'Below minimum') : '<span class="chip ok">At minimum</span>') + '</td></tr>';
      }).join('');
      return '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>' + esc(s.name) + '</h2>' +
        '<div class="right"><span class="chip">' + lines.length + ' lines</span>' +
        '<span class="chip ok">' + num(sumIn(s.code)) + ' on hand</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Catalogue</th><th>Item</th><th>Size</th><th class="num">In this store</th><th class="num">Minimum</th><th>Status</th>' +
        '</tr></thead><tbody>' +
        (body || '<tr><td colspan="6" class="muted">Nothing is held in this store.</td></tr>') +
        '</tbody></table></div></div></div>';
    }).join('');

    var noStore = sortedKeys.filter(function (k) { return (byStore[k].by[''] || 0) !== 0; });

    var allRows = sortedKeys.map(function (k) {
      var it = itemOf(k);
      var min = Number(it.minimum || 0);
      var cells = stList.map(function (s) {
        var q = byStore[k].by[s.code] || 0;
        return '<td class="num">' + (q ? num(q) : '—') + '</td>';
      }).join('');
      return '<tr><td class="mono">' + esc(it.code || '—') + '</td><td>' + esc(it.name || '—') + '</td>' +
        '<td>' + esc(byStore[k].size || '—') + '</td>' + cells +
        '<td class="num">' + ((byStore[k].by[''] || 0) ? num(byStore[k].by['']) : '—') + '</td>' +
        '<td class="num"><b>' + num(byStore[k].total) + '</b></td><td class="num">' + num(min) + '</td></tr>';
    }).join('');

    /* the suggestions: what a store count misses */
    var openReq = {};
    state.requests.forEach(function (r) {
      if (r.status === 'sent_to_hq' || r.status === 'approved') openReq[r.id] = true;
    });
    var onOrder = {};
    state.lines.forEach(function (l) {
      if (openReq[l.request_id]) onOrder[l.item_id + '|' + (l.size || '')] = true;
    });
    var sug = [];
    noStore.forEach(function (k) {
      var it = itemOf(k);
      sug.push(['No store', esc(it.code || '') + ' · ' + esc(it.name || '') + (byStore[k].size ? ' · ' + esc(byStore[k].size) : '') +
        ' — ' + num(byStore[k].by['']) + ' on hand with no store', '#/supply/stock']);
    });
    sortedKeys.forEach(function (k) {
      if (byStore[k].total < 0) {
        var it = itemOf(k);
        sug.push(['Count below zero', esc(it.code || '') + ' · ' + esc(it.name || '') + ' — ' + num(byStore[k].total) + ' on hand, recount it', '#/supply/stock']);
      }
    });
    state.items.forEach(function (it) {
      var min = Number(it.minimum || 0);
      if (!min) return;
      var total = 0, anyKey = false;
      keys.forEach(function (k) { if (byStore[k].item_id === it.id) { total += byStore[k].total; anyKey = true; } });
      if (total < min && !onOrder[it.id + '|']) {
        sug.push(['Below minimum, nothing on order', esc(it.code) + ' · ' + esc(it.name) + ' — ' + num(total) + ' of ' + num(min) + ' minimum',
          '#/supply/requests/new']);
      }
      if (!anyKey) {
        sug.push(['Never received', esc(it.code) + ' · ' + esc(it.name) + ' — no stock line at all', '#/supply/requests/new']);
      }
    });
    state.stock.forEach(function (r) {
      if (!itemById(r.item_id)) {
        sug.push(['Item not in the catalogue', 'A stock line points at an item that is no longer in the catalogue', '#/supply/stock']);
      }
    });
    var sugHtml = sug.length
      ? sug.map(function (x) {
          return '<tr><td>' + flag('warn', esc(x[0])) + '</td><td>' + x[1] + '</td>' +
            '<td><a class="btn btn-sm" href="' + x[2] + '">Open</a></td></tr>';
        }).join('')
      : '<tr><td colspan="3" class="muted">Nothing is missing.</td></tr>';

    return {
      title: 'Store inventory',
      html: subBand('Store inventory', 'SUP-INV-01', 'One inventory per store, and one for everything on site') +
        pageHead('Store inventory', '', '<button class="btn btn-sm" data-sc="print">Print</button>') +
        printHead('Store inventory', day(todayKey())) +
        '<div class="kpis">' +
        kpi('Stores', stList.length, stList.map(function (s) { return s.name; }).join(' · ')) +
        kpi('Lines held', keys.length, 'item and size') +
        kpi('On site, all stores', keys.reduce(function (a, k) { return a + byStore[k].total; }, 0), 'every store together') +
        kpi('No store', noStore.length, noStore.length ? 'to be allocated' : 'all allocated') +
        '</div>' +
        storeCards +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>All stored items</h2>' +
        '<div class="right"><span class="chip">' + keys.length + ' lines</span><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Catalogue</th><th>Item</th><th>Size</th>' +
        stList.map(function (s) { return '<th class="num">' + esc(s.name) + '</th>'; }).join('') +
        '<th class="num">No store</th><th class="num">Total</th><th class="num">Minimum</th>' +
        '</tr></thead><tbody>' +
        (allRows || '<tr><td colspan="' + (6 + stList.length) + '" class="muted">Nothing is held yet.</td></tr>') +
        '</tbody></table></div></div></div>' +
        '<div class="card"><div class="card-head"><h2>Suggestions</h2>' +
        '<div class="right">' + (sug.length ? flag('warn', sug.length + ' to look at') : '<span class="chip ok">Nothing to look at</span>') + '</div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>What</th><th>Where</th><th></th></tr></thead><tbody>' + sugHtml + '</tbody></table></div></div></div>'
    };
  }

  /* ------------------------------------------------------------- issued */
  function personHref(id) { return '#/people/' + encodeURIComponent(id); }

  function viewIssued() {
    var rows = state.issues.map(function (i) {
      return '<tr><td>' + (i.person_id
        ? '<a class="lnk" href="' + personHref(i.person_id) + '">' + esc(i.person_name || '—') + '</a>'
        : esc(i.person_name || '—')) + (i.person_code ? ' <span class="mono small muted">' + esc(i.person_code) + '</span>' : '') + '</td>' +
        '<td><b>' + esc(i.item_name) + '</b><div class="small muted">' + esc(i.item_code || '') + '</div></td>' +
        '<td>' + esc(i.size || '—') + '</td><td class="num">' + num(i.qty) + '</td>' +
        '<td>' + day(i.issued_on) + '</td><td>' + day(i.replacement_due) + '</td>' +
        '<td>' + statusChip(i.status) + '</td>' +
        '<td>' + (i.status === 'in_use' ? '<button class="btn btn-sm" data-sc="return-new" data-issue="' + esc(i.id) + '">Return</button>' : '—') + '</td></tr>';
    }).join('');
    var returns = state.returns.map(function (x) {
      return '<tr><td>' + esc(x.person_name || '—') + '</td><td>' + esc(x.item_name) + '</td>' +
        '<td>' + esc(x.size || '—') + '</td><td class="num">' + num(x.qty) + '</td>' +
        '<td>' + flag(x.reason === 'damaged' ? 'warn' : 'info', x.reason.replace('_', ' ')) + '</td>' +
        '<td>' + day(x.returned_on) + '</td><td>' + esc(x.replaced_with || '—') + '</td>' +
        '<td>' + (x.back_to_stock ? '<span class="chip ok">Back to store</span>' : flag('low', 'Written off')) + '</td></tr>';
    }).join('');
    return {
      title: 'Issued to staff',
      html: subBand('Issued to staff', 'SUP-ISS-01', 'What was handed to a named person, and what a leaver still holds') +
        pageHead('Issued to staff', 'Every item is held by a person in the register, with its size and its replacement date',
          '<button class="btn btn-sm" data-sc="print">Print</button>') +
        printHead('Issued to staff', state.issues.length + ' issued') +
        issueForm() +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Held by people</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Person</th><th>Item</th><th>Size</th><th class="num">Qty</th><th>Issued</th><th>Replacement due</th>' +
        '<th>Status</th><th></th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="8" class="muted">Nothing has been issued yet.</td></tr>') +
        '</tbody></table></div><div class="card-foot">' +
        '<span class="chip">A name here is a link to the person in the registry</span></div></div></div>' +
        '<div class="card"><div class="card-head"><h2>Returns and replacements</h2>' +
        '<div class="right"><span class="chip">The reason is kept, not a free note</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Person</th><th>Item</th><th>Size</th><th class="num">Qty</th><th>Reason</th><th>Returned</th>' +
        '<th>Replaced with</th><th>Back to stock</th></tr></thead><tbody>' +
        (returns || '<tr><td colspan="8" class="muted">Nothing has been returned yet.</td></tr>') +
        '</tbody></table></div></div></div>'
    };
  }

  /* The people come from the manpower register: the name and the employee
     number, so a name on an issue is always one of the register's people. */
  function personOptions() {
    var rows = (state.manpower || []).slice().sort(function (a, b) {
      return String(a.code).localeCompare(String(b.code));
    });
    var name = function (p) {
      return [p.first_name, p.middle_name, p.family_name].filter(Boolean).join(' ');
    };
    return '<option value="">— choose a person —</option>' + rows.map(function (p) {
      return '<option value="' + esc(p.code) + '" data-name="' + esc(name(p)) + '" data-role="' + esc(p.role || '') + '">' +
        esc(p.code + ' · ' + name(p)) + (p.resigned_on ? ' · left' : '') + '</option>';
    }).join('');
  }

  function issueForm() {
    var itemOpts = '<option value="">— choose an item —</option>' + state.items.map(function (x) {
      return '<option value="' + esc(x.id) + '">' + esc(x.code + ' · ' + x.name) + '</option>';
    }).join('');
    return '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Issue an item</h2>' +
      '<div class="right"><button class="btn btn-primary btn-sm" data-sc="issue-save">Issue</button></div></div>' +
      '<div class="card-body"><div class="f-grid">' +
      fld('Person', '<select class="inp" id="sc-is-person">' + personOptions() + '</select>', true) +
      fld('Item', '<select class="inp" id="sc-is-item">' + itemOpts + '</select>') +
      fld('Size', '<input class="inp" id="sc-is-size" placeholder="L, 34, XL…">') +
      fld('Quantity', '<input class="inp" id="sc-is-qty" type="number" min="1" step="1" value="1">') +
      fld('Issued on', '<input class="inp" id="sc-is-on" type="date" value="' + esc(todayKey()) + '">') +
      fld('Replacement due', '<input class="inp" id="sc-is-due" type="date">') +
      fld('Store', '<select class="inp" id="sc-is-store">' + storeOptions('A') + '</select>') +
      '</div></div></div>';
  }

  function saveIssue() {
    var person = document.getElementById('sc-is-person') || {};
    var personOpt = person.options && person.selectedIndex >= 0 ? person.options[person.selectedIndex] : null;
    var personName = personOpt ? (personOpt.getAttribute('data-name') || '') : '';
    var itemId = (document.getElementById('sc-is-item') || {}).value || '';
    var size = (document.getElementById('sc-is-size') || {}).value || '';
    var qty = Number((document.getElementById('sc-is-qty') || {}).value || 1);
    var on = (document.getElementById('sc-is-on') || {}).value || todayKey();
    var due = (document.getElementById('sc-is-due') || {}).value || null;
    if (!person.value) { window.alert('An issue names a person from the manpower register.'); return; }
    if (!itemId) { window.alert('Choose the item being issued.'); return; }
    var it = itemById(itemId) || {};
    var row = {
      item_id: itemId, item_code: it.code || '', item_name: it.name || '', size: size || '',
      qty: qty, issued_on: on, replacement_due: due, person_name: personName,
      store_code: (document.getElementById('sc-is-store') || {}).value || '',
      person_code: person.value, person_id: null, created_by_name: me()
    };
    /* The name is saved first, so a search that fails never swallows the issue;
       the link to the register is added after it, when the name resolves. */
    postIssue(row, person);
  }

  function postIssue(row, input) {
    state.busy = true;
    req('supply_issues', { method: 'POST', prefer: 'return=representation', body: row })
      .then(function (rows) {
        var made = rows && rows[0];
        if (!made || row.person_id || !input || !window.SMAO_PEOPLE) return made;
        return window.SMAO_PEOPLE.resolve(input).then(function (pid) {
          if (!pid) return made;
          return req('supply_issues?id=eq.' + encodeURIComponent(made.id), {
            method: 'PATCH', body: { person_id: pid }
          }).then(function () { return made; });
        }).catch(function () { return made; });
      })
      .then(function () { state.busy = false; return load(); })
      .then(function () { paint(viewIssued().html); })
      .catch(function (e) { state.busy = false; window.alert(e.message); });
  }

  /* ------------------------------------------------------------- returns */
  function viewReturns() {
    var held = state.issues.filter(function (i) { return i.status === 'in_use'; });
    var pick = '<option value="">— choose an issued item —</option>' + held.map(function (i) {
      return '<option value="' + esc(i.id) + '">' + esc((i.person_name || '') + ' · ' + i.item_name + (i.size ? ' · ' + i.size : '')) + '</option>';
    }).join('');
    var rows = state.returns.map(function (x) {
      return '<tr><td>' + esc(x.person_name || '—') + '</td><td><b>' + esc(x.item_name) + '</b><div class="small muted">' + esc(x.item_code || '') + '</div></td>' +
        '<td>' + esc(x.size || '—') + '</td><td class="num">' + num(x.qty) + '</td>' +
        '<td>' + flag(x.reason === 'damaged' ? 'warn' : 'info', x.reason.replace('_', ' ')) + '</td>' +
        '<td>' + day(x.returned_on) + '</td><td>' + esc(x.replaced_with || '—') + '</td>' +
        '<td>' + (x.back_to_stock ? '<span class="chip ok">Back to store</span>' : flag('low', 'Written off')) + '</td></tr>';
    }).join('');
    return {
      title: 'Returns and replacements',
      html: subBand('Returns and replacements', 'SUP-RET-01', 'Damaged, wrong size or expired — the reason is kept') +
        pageHead('Returns and replacements', 'What came back, why, and what replaced it',
          '<button class="btn btn-sm" data-sc="print">Print</button>') +
        printHead('Returns and replacements', state.returns.length + ' returned') +
        '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Record a return</h2>' +
        '<div class="right"><button class="btn btn-primary btn-sm" data-sc="return-save">Record</button></div></div>' +
        '<div class="card-body"><div class="f-grid">' +
        fld('Issued item', '<select class="inp" id="sc-rt-issue">' + pick + '</select>', true) +
        fld('Reason', '<select class="inp" id="sc-rt-reason"><option value="damaged">Damaged</option>' +
          '<option value="wrong_size">Wrong size</option><option value="expired">Expired</option></select>') +
        fld('Quantity', '<input class="inp" id="sc-rt-qty" type="number" min="1" step="1" value="1">') +
        fld('Returned on', '<input class="inp" id="sc-rt-on" type="date" value="' + esc(todayKey()) + '">') +
        fld('Replaced with', '<input class="inp" id="sc-rt-with" placeholder="A new unit, or the right size">') +
        fld('Back to stock', '<select class="inp" id="sc-rt-stock"><option value="no">No — written off</option>' +
          '<option value="yes">Yes — usable again</option></select>') +
        '</div></div></div>' +
        '<div class="card"><div class="card-head"><h2>Returned and replaced</h2>' +
        '<div class="right"><span class="chip">Showing every row — no cap</span></div></div>' +
        '<div class="card-body" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Person</th><th>Item</th><th>Size</th><th class="num">Qty</th><th>Reason</th><th>Returned</th>' +
        '<th>Replaced with</th><th>Back to stock</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="8" class="muted">Nothing has been returned yet.</td></tr>') +
        '</tbody></table></div><div class="card-foot">' +
        '<span class="chip">A written-off item is kept on the record, not deleted</span></div></div></div>'
    };
  }

  function saveReturn() {
    var issueId = (document.getElementById('sc-rt-issue') || {}).value || '';
    if (!issueId) { window.alert('Choose the issued item that came back.'); return; }
    var iss = state.issues.filter(function (i) { return i.id === issueId; })[0] || {};
    var row = {
      issue_id: issueId, item_id: iss.item_id || null, item_code: iss.item_code || '',
      item_name: iss.item_name || '', size: iss.size || '', person_name: iss.person_name || '',
      qty: Number((document.getElementById('sc-rt-qty') || {}).value || 1),
      reason: (document.getElementById('sc-rt-reason') || {}).value || 'damaged',
      returned_on: (document.getElementById('sc-rt-on') || {}).value || todayKey(),
      replaced_with: (document.getElementById('sc-rt-with') || {}).value || null,
      back_to_stock: ((document.getElementById('sc-rt-stock') || {}).value || 'no') === 'yes',
      created_by_name: me()
    };
    state.busy = true;
    req('supply_returns', { method: 'POST', prefer: 'return=representation', body: row })
      .then(function () {
        return req('supply_issues?id=eq.' + encodeURIComponent(issueId), {
          method: 'PATCH', body: { status: row.back_to_stock ? 'returned' : 'written_off', returned_on: row.returned_on }
        });
      })
      .then(function () { state.busy = false; return load(); })
      .then(function () { paint(viewReturns().html); })
      .catch(function (e) { state.busy = false; window.alert(e.message); });
  }

  /* ------------------------------------------------------------- events */
  function recalcTotals() {
    var rows = document.querySelectorAll('#sc-lines tr');
    Array.prototype.forEach.call(rows, function (tr) {
      var q = Number((tr.querySelector('[data-l="qty"]') || {}).value || 0);
      var p = Number((tr.querySelector('[data-l="price"]') || {}).value || 0);
      var cell = tr.querySelector('[data-l="total"]');
      if (cell) cell.textContent = money(q * p);
    });
    var rowsR = document.querySelectorAll('#view tr[data-line-id]');
    Array.prototype.forEach.call(rowsR, function (tr) {
      var rec = Number((tr.querySelector('[data-r="received"]') || {}).value || 0);
      var dam = Number((tr.querySelector('[data-r="damaged"]') || {}).value || 0);
      var cell = tr.querySelector('[data-r="tostock"]');
      if (cell) cell.textContent = num(Math.max(0, rec - dam));
    });
  }

  function itemPicked(select) {
    var it = itemById(select.value);
    var tr = select.closest('tr');
    var sizeSel = tr.querySelector('[data-l="size"]');
    var price = tr.querySelector('[data-l="price"]');
    if (sizeSel) {
      sizeSel.innerHTML = (it ? sizesOf(it) : ['']).map(function (s) {
        return '<option value="' + esc(s) + '">' + esc(s || '—') + '</option>';
      }).join('');
    }
    if (price && it && it.last_price != null && !Number(price.value)) price.value = it.last_price;
    recalcTotals();
  }

  /* Every button is bound to the element the page actually shows. The app
     paints the view itself, so binding is done again after each paint: a
     listener left on the old markup would be thrown away with it. */
  function act(b) {
    if (!b) return;
    var what = b.getAttribute('data-sc');
    var id = b.getAttribute('data-id');
    if (what === 'print') {
      var sheet = document.querySelector('.sc-sheet');
      if (sheet) {
        document.body.classList.add('sheet-print');
        var clear = function () { document.body.classList.remove('sheet-print'); window.removeEventListener('afterprint', clear); };
        window.addEventListener('afterprint', clear);
        window.print();
        setTimeout(clear, 1500);
      } else { window.print(); }
      return;
    }
    if (what === 'item-new') { state.edit = null; state.showItem = true; paint(viewCatalogue().html); return; }
    if (what === 'item-edit') {
      state.edit = itemById(id); state.showItem = true; paint(viewCatalogue().html); return;
    }
    if (what === 'item-cancel') { state.edit = null; state.showItem = false; paint(viewCatalogue().html); return; }
    if (what === 'item-save') { saveItem(); return; }
    if (what === 'line-add') {
      var body = document.getElementById('sc-lines');
      if (body) { body.insertAdjacentHTML('beforeend', lineRow({}, body.children.length)); recalcTotals(); }
      return;
    }
    if (what === 'line-del') {
      var tr = b.closest('tr'); if (tr) tr.parentNode.removeChild(tr); recalcTotals(); return;
    }
    if (what === 'req-save') { saveRequest(false); return; }
    if (what === 'req-submit') { saveRequest(true); return; }
    if (what === 'req-cancel') { location.hash = '#/supply/requests'; return; }
    if (what === 'req-submit-one') {
      var r1 = requestById(id);
      if (r1) setStatus(r1, 'submitted').then(load).then(function () { paint(viewRequest(id).html); });
      return;
    }
    if (what === 'req-approve') {
      var r2 = requestById(id);
      if (!r2) return;
      if (!canApprove()) { window.alert('This role cannot approve a request.'); return; }
      setStatus(r2, 'approved', { approved_by: me(), approved_at: new Date().toISOString(), committed: itemTotal(r2) })
        .then(function () { return commitBudget(r2, 1); })
        .then(load).then(function () { paint(viewRequest(id).html); })
        .catch(function (err) { window.alert(err.message); });
      return;
    }
    if (what === 'req-reject') {
      var r3 = requestById(id);
      if (!r3) return;
      var why = window.prompt('Why is this request rejected? The reason stays on the record.');
      if (why == null) return;
      var wasApproved = r3.status === 'approved' || r3.status === 'sent_to_hq';
      setStatus(r3, 'rejected', { rejected_by: me(), rejected_at: new Date().toISOString(), rejected_reason: why || 'No reason given' })
        .then(function () { return wasApproved ? commitBudget(r3, -1) : null; })
        .then(load).then(function () { paint(viewRequest(id).html); })
        .catch(function (err) { window.alert(err.message); });
      return;
    }
    if (what === 'req-send') {
      var r4 = requestById(id);
      if (r4) setStatus(r4, 'sent_to_hq', { sent_at: new Date().toISOString() }).then(load).then(function () { paint(viewRequest(id).html); });
      return;
    }
    if (what === 'req-close') {
      var r5 = requestById(id);
      if (!r5) return;
      var note = window.prompt('Closing the request. Anything still outstanding is written here, so the record says why.');
      if (note == null) return;
      setStatus(r5, 'closed', { closed_at: new Date().toISOString(), close_note: note || null })
        .then(load).then(function () { paint(viewRequest(id).html); });
      return;
    }
    if (what === 'rcpt-save') { saveReceipt(id); return; }
    if (what === 'issue-save') { saveIssue(); return; }
    if (what === 'return-new') {
      location.hash = '#/supply/returns';
      window.setTimeout(function () {
        var sel = document.getElementById('sc-rt-issue');
        if (sel) { sel.value = b.getAttribute('data-issue'); sel.focus(); }
      }, 400);
      return;
    }
    if (what === 'return-save') { saveReturn(); return; }
  }

  function bindAll() {
    var v = root();
    if (!v) return;
    Array.prototype.forEach.call(v.querySelectorAll('[data-sc]'), function (el) {
      el.onclick = function (e) { e.preventDefault(); act(el); };
    });
    Array.prototype.forEach.call(v.querySelectorAll('input,select,textarea'), function (el) {
      el.oninput = recalcTotals;
      el.onchange = function () {
        if (this.getAttribute('data-l') === 'item') itemPicked(this);
        recalcTotals();
      };
    });
  }

  function saveItem() {
    var code = ((document.getElementById('sc-code') || {}).value || '').trim().toUpperCase();
    var name = ((document.getElementById('sc-name') || {}).value || '').trim();
    if (!code || !name) { window.alert('An item needs a code and a name.'); return; }
    var row = {
      code: code, name: name,
      unit: ((document.getElementById('sc-unit') || {}).value || 'piece').trim() || 'piece',
      sizes: ((document.getElementById('sc-sizes') || {}).value || '').trim() || null,
      minimum: Number((document.getElementById('sc-min') || {}).value || 0),
      stocked: ((document.getElementById('sc-stocked') || {}).value || 'yes') === 'yes',
      last_price: (document.getElementById('sc-price') || {}).value === '' ? null : Number((document.getElementById('sc-price') || {}).value),
      created_by_name: me()
    };
    var cur = state.edit;
    state.busy = true;
    var work = cur && cur.id
      ? req('supply_items?id=eq.' + encodeURIComponent(cur.id), { method: 'PATCH', body: row })
      : req('supply_items', { method: 'POST', body: row });
    work.then(function () { state.busy = false; state.edit = null; state.showItem = false; return load(); })
      .then(function () { paint(viewCatalogue().html); })
      .catch(function (e) { state.busy = false; window.alert(e.message); });
  }

  /* ------------------------------------------------------------- routing */
  function done(out) {
    out.after = bindAll;
    return out;
  }

  function view(hash) {
    printCss();
    var path = String(hash || '').replace(/^#/, '');
    var m;
    if (!state.loaded && !state.err) {
      return {
        title: 'Supply chain',
        html: '<div class="page-head"><div><h1>Supply chain</h1></div></div>' +
          '<section class="card"><div class="card-body"><p class="muted">Reading the supply records…</p></div></section>',
        after: function () {
          load().then(function () {
            if (window.SMAO && window.SMAO.route) window.SMAO.route();
          });
        }
      };
    }
    if (state.err) {
      return {
        title: 'Supply chain',
        html: '<div class="page-head"><div><h1>Supply chain</h1></div></div>' +
          '<section class="card"><div class="card-body"><p>The section could not load: ' + esc(state.err) + '</p></div></section>'
      };
    }
    if ((m = path.match(/^\/supply\/requests\/([^\/]+)\/receive$/))) return done(viewReceive(m[1]));
    if ((m = path.match(/^\/supply\/requests\/([^\/]+)\/edit$/))) {
      state.edit = requestById(m[1]);
      return done(viewRequestForm());
    }
    if (path === '/supply/requests/new') { state.edit = null; return done(viewRequestForm()); }
    if ((m = path.match(/^\/supply\/requests\/([^\/]+)$/))) return done(viewRequest(m[1]));
    if (path === '/supply/requests') return done(viewRequests());
    if ((m = path.match(/^\/supply\/receipts\/([^\/]+)$/))) return done(viewReceipt(m[1]));
    if (path === '/supply/receipts') return done(viewReceipts());
    if (path === '/supply/stock') return done(viewStock());
    if (path === '/supply/inventory') return done(viewInventory());
    if (path === '/supply/issued') return done(viewIssued());
    if (path === '/supply/returns') return done(viewReturns());
    if (path === '/supply/catalogue') return done(viewCatalogue());
    return done(viewHub());
  }

  window.SMAO_SUPPLY = { view: view, reload: load };
})();
