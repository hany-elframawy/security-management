/* HRE Solutions · Security and Risk Management System
   Keys Management — the key register.

   The field list is the client's, exactly as he named it:
     Key usage, Key serial number, Key layout serial, Total keys,
     Delivered keys, Lost keys, Broken keys, Stock,
     Key type (Master / Normal), Sub type (Metal / Card),
     User name 1, User name 2, User name 3.

   Total and stock are never typed. Stock is what is left once the delivered,
   lost and broken keys are taken off the total, and the record shows the
   arithmetic that got there.

   Nothing here is stored yet: saving stays off until the schema and the access
   rules are settled, so this register runs on preview records. */
(function () {
  'use strict';

  var KEYS = [
    { id: 'KEY-0001', site: 'National Sky', usage: 'Main gate', serial: 'MK-4417', layout: 'LAY-112', type: 'Master', sub: 'Metal',
      users: ['Hassan Al Amri', '', ''], total: 12, delivered: 8, lost: 1, broken: 0 },
    { id: 'KEY-0002', site: 'National Sky', usage: 'Main gate', serial: 'NR-2210', layout: 'LAY-112', type: 'Normal', sub: 'Card',
      users: ['Omar Fahmy', 'Youssef Nabil', 'Karim Adel'], total: 60, delivered: 44, lost: 3, broken: 2 },
    { id: 'KEY-0003', site: 'National Sky', usage: 'Electrical room', serial: 'MK-4418', layout: 'LAY-118', type: 'Master', sub: 'Metal',
      users: ['Hassan Al Amri', '', ''], total: 6, delivered: 4, lost: 0, broken: 0 },
    { id: 'KEY-0004', site: 'National Sky', usage: 'Roof access', serial: 'NR-2211', layout: 'LAY-118', type: 'Normal', sub: 'Metal',
      users: ['Tarek Sami', '', ''], total: 10, delivered: 6, lost: 1, broken: 1 },
    { id: 'KEY-0005', site: 'Al Yasmin', usage: 'Store room', serial: 'NR-3102', layout: 'LAY-203', type: 'Normal', sub: 'Metal',
      users: ['Ahmed Sobhy', 'Mahmoud Refaat', ''], total: 24, delivered: 18, lost: 2, broken: 0 },
    { id: 'KEY-0006', site: 'Al Yasmin', usage: 'Car park', serial: 'CD-0090', layout: 'LAY-204', type: 'Normal', sub: 'Card',
      users: ['Reception desk', '', ''], total: 40, delivered: 31, lost: 4, broken: 1 },
    { id: 'KEY-0007', site: 'Al Waha', usage: 'Archive', serial: 'MK-5001', layout: 'LAY-301', type: 'Master', sub: 'Metal',
      users: ['Sherif Kamal', '', ''], total: 4, delivered: 3, lost: 0, broken: 0 },
    { id: 'KEY-0008', site: 'Al Waha', usage: 'Archive', serial: 'NR-5002', layout: 'LAY-301', type: 'Normal', sub: 'Metal',
      users: ['Sherif Kamal', 'Nadia Fouad', ''], total: 18, delivered: 12, lost: 1, broken: 2 }
  ];

  var SITES = ['National Sky', 'Al Yasmin', 'Al Waha'];
  var USAGES = ['Main gate', 'Store room', 'Electrical room', 'Roof access', 'Car park', 'Archive'];

  var state = { q: '', site: '', usage: '', type: '', sub: '', notice: '' };
  var booted = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* stock is what remains once delivered, lost and broken come off the total */
  /* Counts typed on an Arabic keyboard arrive in Arabic-Indic digits, which
     parseInt reads as nothing. They are turned into plain digits first, so a
     typed ١٠ is stored as 10 and not as 0. */
  function digits(v) {
    return String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
  }
  function toCount(v) { var x = parseInt(digits(v), 10); return isNaN(x) || x < 0 ? 0 : x; }

  function stockOf(r) {
    var left = (r.total || 0) - (r.delivered || 0) - (r.lost || 0) - (r.broken || 0);
    return left < 0 ? 0 : left;
  }
  function arithmetic(r) {
    return r.total + ' total − ' + r.delivered + ' delivered − ' + r.lost + ' lost − ' + r.broken +
      ' broken = ' + stockOf(r) + ' in stock';
  }
  function sum(list, f) {
    return list.reduce(function (a, r) { return a + (r[f] || 0); }, 0);
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    return KEYS.filter(function (r) {
      if (state.site && r.site !== state.site) return false;
      if (state.usage && r.usage !== state.usage) return false;
      if (state.type && r.type !== state.type) return false;
      if (state.sub && r.sub !== state.sub) return false;
      if (!q) return true;
      return [r.id, r.usage, r.serial, r.layout, r.site, r.type, r.sub].concat(r.users).join(' ')
        .toLowerCase().indexOf(q) !== -1;
    });
  }

  function head(eyebrow, title, lede) {
    return '<div class="page-head"><div><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + esc(title) + '</h1>' +
      '<p class="lede">' + lede + '</p></div></div>';
  }

  function countsStrip(list) {
    var cells = [
      ['Records', list.length],
      ['Total keys', sum(list, 'total')],
      ['Delivered', sum(list, 'delivered')],
      ['Lost', sum(list, 'lost')],
      ['Broken', sum(list, 'broken')],
      ['In stock', list.reduce(function (a, r) { return a + stockOf(r); }, 0)]
    ];
    return '<section class="card"><div class="card-body"><div class="k-counts">' +
      cells.map(function (c) {
        return '<div class="k-count"><span class="k-num">' + c[1] + '</span><span class="k-lbl">' + esc(c[0]) + '</span></div>';
      }).join('') + '</div>' +
      '<p class="small muted" style="margin:10px 0 0">Every figure above is worked out from the records listed below, not typed. ' +
      'Stock is the total left after the delivered, lost and broken keys are taken off.</p></div></section>';
  }

  function typeChips(list) {
    var m = list.filter(function (r) { return r.type === 'Master'; }).length;
    var n = list.filter(function (r) { return r.type === 'Normal'; }).length;
    var metal = list.filter(function (r) { return r.sub === 'Metal'; }).length;
    var card = list.filter(function (r) { return r.sub === 'Card'; }).length;
    return '<div class="k-chips"><span class="chip">Master ' + m + '</span><span class="chip">Normal ' + n + '</span>' +
      '<span class="chip">Metal ' + metal + '</span><span class="chip">Card ' + card + '</span></div>';
  }

  function toolbar() {
    function opts(values, current, label) {
      return '<option value="">' + label + '</option>' + values.map(function (v) {
        return '<option value="' + esc(v) + '"' + (current === v ? ' selected' : '') + '>' + esc(v) + '</option>';
      }).join('');
    }
    return '<div class="k-tools">' +
      '<input class="inp" id="k-q" type="search" placeholder="Search serial, layout, user, usage" aria-label="Search the key register" value="' + esc(state.q) + '">' +
      '<select class="inp" id="k-site" aria-label="Filter by zone">' + opts(SITES, state.site, 'All zones') + '</select>' +
      '<select class="inp" id="k-usage" aria-label="Filter by key usage">' + opts(USAGES, state.usage, 'All key usages') + '</select>' +
      '<select class="inp" id="k-type" aria-label="Filter by key type">' + opts(['Master', 'Normal'], state.type, 'Master and Normal') + '</select>' +
      '<select class="inp" id="k-sub" aria-label="Filter by sub type">' + opts(['Metal', 'Card'], state.sub, 'Metal and Card') + '</select>' +
      '<button class="btn btn-sm btn-ghost" data-kaction="clear">Clear filters</button>' +
    '</div>';
  }

  function rowsHtml(list) {
    if (!list.length) {
      return '<div class="k-empty"><p><strong>No key record matches those filters.</strong></p>' +
        '<p class="small muted">Clear the filters to see the whole register.</p></div>';
    }
    return '<div class="table-wrap"><table class="data k-table"><thead><tr>' +
      '<th>Key usage</th><th>Zone</th><th>Key serial</th><th>Layout serial</th>' +
      '<th>Issued on</th><th>Next service</th><th>Type</th><th>Sub type</th>' +
      '<th class="num">Total</th><th class="num">Delivered</th><th class="num">Lost</th><th class="num">Broken</th>' +
      '<th class="num">Stock</th><th></th></tr></thead><tbody>' +
      list.map(function (r) {
        return '<tr>' +
          '<td><strong>' + esc(r.usage) + '</strong></td>' +
          '<td class="muted">' + esc(r.site) + '</td>' +
          '<td class="mono">' + esc(r.serial) + '</td>' +
          '<td class="mono muted">' + (r.location_id
            ? '<a class="xref" href="#/locations/' + encodeURIComponent(r.location_id) + '" title="Open the zone this key serves">' + esc(r.layout) + '</a>'
            : esc(r.layout)) + '</td>' +
          '<td class="mono">' + (r.issued ? esc(window.SMAO_CLOCK.fmtDate(r.issued)) : '<span class="muted">—</span>') + '</td>' +
          '<td>' + (r.service
            ? '<span class="mono">' + esc(window.SMAO_CLOCK.fmtDate(r.service)) + '</span> ' + window.SMAO_PAGED.lapseChip(r.service, 30)
            : '<span class="muted">—</span>') + '</td>' +
          '<td><span class="chip' + (r.type === 'Master' ? ' ok' : '') + '">' + esc(r.type) + '</span></td>' +
          '<td><span class="chip">' + esc(r.sub) + '</span></td>' +
          '<td class="num">' + r.total + '</td>' +
          '<td class="num">' + r.delivered + '</td>' +
          '<td class="num">' + r.lost + '</td>' +
          '<td class="num">' + r.broken + '</td>' +
          '<td class="num"><strong>' + stockOf(r) + '</strong></td>' +
          '<td class="right"><a class="btn btn-sm btn-ghost" href="#/keys/' + encodeURIComponent(r.id) + '">Open</a> ' +
          '<a class="btn btn-sm" href="#/keys/' + encodeURIComponent(r.id) + '/edit">Update</a></td>' +
        '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function viewRegister() {
    /* Offline the register cannot be read. The example rows are not the
       register, so they are not shown as if they were: a counter of 174 keys
       that do not exist is worse than no counter. */
    if (window.SMAO && window.SMAO.config && window.SMAO.config.db.mode === 'supabase' && !navigator.onLine) {
      return head('Workspace', 'Keys Management', 'The key register, read from the database.') +
        '<div class="notice info"><div><strong>There is no connection.</strong>' +
        '<p>The key register is read from the database, so nothing is shown here until the connection comes back. ' +
        'Nothing you type is stored while the app is offline.</p></div></div>';
    }
    var list = filtered();
    /* the list itself is read a page at a time once the frame is painted */
    window.setTimeout(loadKeyPage, 0);
    var saved = state.notice ? '<div class="notice info"><div><strong>' + esc(state.notice) + '</strong></div></div>' : '';
    return head('Workspace', 'Keys Management',
        'Every key held in the workspace: its usage, its serial, the layout it belongs to, who holds it, and how many are ' +
        'delivered, lost, broken or still in stock. Counts and stock are worked out from the register, never typed.') +
      '<div class="actions k-topact"><a class="btn btn-accent" href="#/keys/new">New key record</a>' +
      '<button class="btn" data-action="blank-pdf" data-type="keysrecord">Blank key record (PDF)</button>' +
      '<button class="btn btn-ghost" data-kaction="keysrecord-docx">Blank key record (Word)</button>' +
      '<span class="chip pending">Preview records · saving off</span></div>' +
      saved + '<div id="k-counts">' + countsStrip(list) + '</div>' +
      '<section class="card"><div class="card-head"><div><h2>Key register</h2>' +
        '<div class="sub">' + list.length + ' of ' + KEYS.length + ' records</div></div>' + typeChips(list) + '</div>' +
        toolbar() +
        '<div id="k-body"><p class="muted">Reading the register…</p></div>' +
      '</section>';
  }

  function usersText(r) {
    var u = r.users.filter(function (x) { return x; });
    return u.length ? u.join(', ') : '—';
  }

  function viewRecord(id) {
    var r = KEYS.filter(function (x) { return x.id === id; })[0];
    if (!r) {
      return head('Workspace', 'Key record', 'That record is not in the register.') +
        '<section class="card"><div class="card-body"><p>No key record with the reference <span class="mono">' +
        esc(id) + '</span>.</p><p><a class="btn" href="#/keys">Back to the register</a></p></div></section>';
    }
    function row(k, v, mono) {
      return '<tr><th scope="row">' + esc(k) + '</th><td' + (mono ? ' class="mono"' : '') + '>' + v + '</td></tr>';
    }
    return head('Keys Management', r.usage + ' · ' + r.id,
        'One key record: what the key opens, its serial and layout, who holds it, and the count it carries.') +
      '<div class="actions k-topact"><a class="btn btn-ghost" href="#/keys">Back to the register</a>' +
        '<a class="btn btn-accent" href="#/keys/' + encodeURIComponent(r.id) + '/edit">Update this record</a>' +
        '<a class="btn" href="#/keys/' + encodeURIComponent(r.id) + '/delivery">Key delivery sheet</a>' +
        '<button class="btn" data-action="blank-pdf" data-type="keys">Blank delivery PDF</button>' +
        '<button class="btn btn-ghost" data-kaction="delivery-docx">Delivery form (Word)</button>' +
        '<span class="chip ok">' + (liveKeyRegister() ? 'From the database' : 'Example rows') + '</span></div>' +
      '<div class="k-detail">' +
        '<section class="card"><div class="card-head"><div><h2>The key</h2>' +
          '<div class="sub">' + esc(r.site) + '</div></div>' + '<div class="right"><span class="chip' +
          (r.type === 'Master' ? ' ok' : '') + '">' + esc(r.type) + '</span><span class="chip">' + esc(r.sub) + '</span></div></div>' +
          '<div class="table-wrap"><table class="data k-fields"><tbody>' +
            row('Key usage', esc(r.usage)) +
            row('Key serial number', esc(r.serial), true) +
            row('Key layout serial', esc(r.layout), true) +
            row('Key type', esc(r.type)) +
            row('Sub type', esc(r.sub)) +
            row('Zone', esc(r.site)) +
            row('User name 1', esc(r.users[0] || '—')) +
            row('User name 2', esc(r.users[1] || '—')) +
            row('User name 3', esc(r.users[2] || '—')) +
            row('Next inspection or service', r.service ? esc(window.SMAO_CLOCK.fmtDate(r.service)) : '<span class="muted">no date recorded</span>') +
          '</tbody></table></div></section>' +
        '<section class="card"><div class="card-head"><div><h2>The count</h2>' +
          '<div class="sub">Worked out, not typed</div></div>' +
          '<div class="right"><span class="chip">' + stockOf(r) + ' in stock</span></div></div>' +
          '<div class="table-wrap"><table class="data k-fields"><tbody>' +
            row('Total keys', r.total) +
            row('Delivered keys', r.delivered) +
            row('Lost keys', r.lost) +
            row('Broken keys', r.broken) +
            row('Stock', '<strong>' + stockOf(r) + '</strong>') +
          '</tbody></table></div>' +
          '<div class="card-body"><div class="k-math"><span class="k-math-lbl">How stock is reached</span>' +
            '<p class="mono k-math-line">' + esc(arithmetic(r)) + '</p>' +
            '<p class="small muted">Delivered, lost and broken keys all leave the store, so stock is the total with those three taken off. ' +
            'The total keys and the stock change the moment any of those figures change.</p></div></div>' +
        '</section>' +
      '</div>';
  }

  /* ---- General inventory report: the register as a whole ---- */
  function inventoryModel(list) {
    var sites = {}, usages = {};
    list.forEach(function (r) {
      var s = sites[r.site] || (sites[r.site] = { name: r.site, records: 0, total: 0, delivered: 0, lost: 0, broken: 0, stock: 0 });
      s.records++; s.total += r.total; s.delivered += r.delivered; s.lost += r.lost; s.broken += r.broken; s.stock += stockOf(r);
      var u = usages[r.usage] || (usages[r.usage] = { name: r.usage, records: 0, total: 0, delivered: 0, lost: 0, broken: 0, stock: 0 });
      u.records++; u.total += r.total; u.delivered += r.delivered; u.lost += r.lost; u.broken += r.broken; u.stock += stockOf(r);
    });
    function by(key, value) { return list.filter(function (r) { return r[key] === value; }); }
    function agg(rows) {
      return { records: rows.length, total: sum(rows, 'total'), delivered: sum(rows, 'delivered'), lost: sum(rows, 'lost'),
               broken: sum(rows, 'broken'), stock: rows.reduce(function (a, r) { return a + stockOf(r); }, 0) };
    }
    return {
      all: agg(list),
      master: agg(by('type', 'Master')), normal: agg(by('type', 'Normal')),
      metal: agg(by('sub', 'Metal')), card: agg(by('sub', 'Card')),
      sites: Object.keys(sites).sort().map(function (k) { return sites[k]; }),
      usages: Object.keys(usages).sort().map(function (k) { return usages[k]; })
    };
  }

  function num(n) { return String(n); }

  function breakdown(title, rows) {
    return '<section class="card k-report-block"><div class="card-head"><div><h2>' + esc(title) + '</h2>' +
      '<div class="sub">' + rows.length + ' ' + (rows.length === 1 ? 'line' : 'lines') + '</div></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>' + (title === 'By zone' ? 'Zone' : 'Key usage') +
      '</th><th class="num">Records</th><th class="num">Total</th><th class="num">Delivered</th><th class="num">Lost</th>' +
      '<th class="num">Broken</th><th class="num">Stock</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td><strong>' + esc(r.name) + '</strong></td><td class="num">' + r.records + '</td><td class="num">' + r.total +
          '</td><td class="num">' + r.delivered + '</td><td class="num">' + r.lost + '</td><td class="num">' + r.broken +
          '</td><td class="num"><strong>' + r.stock + '</strong></td></tr>';
      }).join('') +
      '<tr class="k-total"><td>All ' + (title === 'By zone' ? 'sites' : 'key usages') + '</td><td class="num">' +
      rows.reduce(function (a, r) { return a + r.records; }, 0) + '</td><td class="num">' +
      rows.reduce(function (a, r) { return a + r.total; }, 0) + '</td><td class="num">' +
      rows.reduce(function (a, r) { return a + r.delivered; }, 0) + '</td><td class="num">' +
      rows.reduce(function (a, r) { return a + r.lost; }, 0) + '</td><td class="num">' +
      rows.reduce(function (a, r) { return a + r.broken; }, 0) + '</td><td class="num"><strong>' +
      rows.reduce(function (a, r) { return a + r.stock; }, 0) + '</strong></td></tr>' +
      '</tbody></table></div></section>';
  }

  function viewInventoryReport() {
    var list = filtered();
    var m = inventoryModel(list);
    /* the site's clock, Africa/Cairo (assets/clock.js) */
    var stamp = window.SMAO_CLOCK.fmtDate(window.SMAO_CLOCK.today());
    var filterText = [state.site || 'All zones', state.usage || 'All key usages', state.type || 'Master and Normal',
      state.sub || 'Metal and Card'].join(' · ');

    function stat(label, v) { return '<div class="k-count"><span class="k-num">' + v + '</span><span class="k-lbl">' + esc(label) + '</span></div>'; }

    return head('Reports', 'General inventory report',
        'The key register as a whole: what is held, what is delivered, what is lost, broken or still in stock, and how each figure was reached.') +
      '<div class="actions k-topact no-print">' +
        '<button class="btn btn-accent" data-kaction="print-sheet">Print or save as PDF</button>' +
        '<button class="btn" data-kaction="inventory-docx">Download Word</button>' +
        '<button class="btn" data-action="blank-pdf" data-type="keyscount">Blank count sheet (PDF)</button>' +
        '<button class="btn btn-ghost" data-kaction="keyscount-docx">Blank count sheet (Word)</button>' +
        '<button class="btn btn-ghost" data-kaction="inventory-pdf">Download PDF</button>' +
        '<a class="btn btn-ghost" href="#/keys">Back to the register</a>' +
        '<span class="chip pending">Preview records</span></div>' +
      '<div class="k-report" id="k-sheet">' +
        '<div class="k-sheet-head">' +
          '<div class="k-sheet-brand"><span class="k-sheet-mark"><svg viewBox="0 0 64 64" width="18" height="18" aria-hidden="true">' +
            '<path d="M32 8l18 6.6v15.2C50 41 42.4 50.6 32 54.4 21.6 50.6 14 41 14 29.8V14.6z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>' +
            '<circle cx="32" cy="29" r="4.6" fill="#1d4ed8"/><path d="M32 33.6v9" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></span>' +
            '<div><div class="k-org">HRE Solutions</div><div class="k-sub2">Security and Risk Management System</div>' +
            '<div class="k-sub3">Reports · general inventory report</div></div></div>' +
          '<div class="k-ref">Generated<div class="k-refbox">' + esc(stamp) + '</div></div>' +
        '</div>' +
        '<p class="k-filters">Filters: ' + esc(filterText) + '</p>' +
        '<div class="k-counts k-counts-report">' +
          stat('Records', m.all.records) + stat('Total keys', m.all.total) + stat('Delivered', m.all.delivered) +
          stat('Lost', m.all.lost) + stat('Broken', m.all.broken) + stat('In stock', m.all.stock) +
        '</div>' +
        '<h4>By key type and sub type</h4>' +
        '<div class="table-wrap"><table class="data"><thead><tr><th>Group</th><th class="num">Records</th><th class="num">Total</th>' +
          '<th class="num">Delivered</th><th class="num">Lost</th><th class="num">Broken</th><th class="num">Stock</th></tr></thead><tbody>' +
          [['Master', m.master], ['Normal', m.normal], ['Metal', m.metal], ['Card', m.card]].map(function (g) {
            var a = g[1];
            return '<tr><td><strong>' + g[0] + '</strong></td><td class="num">' + a.records + '</td><td class="num">' + a.total +
              '</td><td class="num">' + a.delivered + '</td><td class="num">' + a.lost + '</td><td class="num">' + a.broken +
              '</td><td class="num"><strong>' + a.stock + '</strong></td></tr>';
          }).join('') +
        '</tbody></table></div>' +
        breakdown('By zone', m.sites) +
        breakdown('By key usage', m.usages) +
        '<section class="card k-report-block"><div class="card-head"><div><h2>How the figures are reached</h2></div></div>' +
          '<div class="card-body"><p>Each record carries the total keys on its layout and the number delivered, lost and broken. ' +
          'Stock is what remains: <span class="mono">stock = total − delivered − lost − broken</span>.</p>' +
          '<p>The report adds those up twice over: once for the whole register, and once inside each group above. ' +
          'For example, one record reads <span class="mono">' + esc(arithmetic(list[0] || { total: 0, delivered: 0, lost: 0, broken: 0 })) + '</span>, ' +
          'and the totals row is the sum of every record\'s stock.</p>' +
          '<p>Nothing in this report is typed by hand: change a record in the register and every figure here moves with it.</p></div></section>' +
        '<div class="k-sheet-foot"><span>HRE Solutions · Security and Risk Management System</span>' +
          '<span>All rights reserved to HRE Solutions · Hany Elframawy</span></div>' +
      '</div>';
  }

  /* ---- update an existing record ---- */
  function viewEdit(id) {
    var r = KEYS.filter(function (x) { return x.id === id; })[0];
    if (!r) return viewRecord(id);
    function opts(values, current) {
      return values.map(function (v) {
        return '<option value="' + esc(v) + '"' + (current === v ? ' selected' : '') + '>' + esc(v) + '</option>';
      }).join('');
    }
    function fld(fid, label, value, hint, type) {
      return '<div class="fld"><label class="f-lbl" for="' + fid + '">' + esc(label) + '</label>' +
        '<input class="inp" id="' + fid + '" type="' + (type === 'number' ? 'text' : (type || 'text')) + '" value="' + esc(value == null ? '' : value) + '"' +
        (type === 'number' ? ' inputmode="numeric" pattern="[0-9\u0660-\u0669\u06F0-\u06F9]*" placeholder="0"' : '') + '>' +
        (hint ? '<p class="f-hint">' + esc(hint) + '</p>' : '') + '</div>';
    }
    return head('Keys Management', 'Update ' + r.usage + ' · ' + r.id,
        'Change the count, the holder names or the classification. Stock is recalculated from the numbers, never typed.') +
      '<div class="actions k-topact"><a class="btn btn-ghost" href="#/keys/' + encodeURIComponent(r.id) + '">Cancel</a>' +
        '</div>' +
      '<section class="card"><div class="card-head"><div><h2>The key</h2>' +
        '<div class="sub">' + esc(r.site) + ' · ' + esc(r.serial) + '</div></div></div>' +
        '<div class="card-body"><div class="grid2">' +
          '<div class="fld"><label class="f-lbl" for="ke-usage">Key usage</label><select class="inp" id="ke-usage">' + opts(USAGES, r.usage) + '</select></div>' +
          '<div class="fld"><label class="f-lbl" for="ke-site">Zone</label><select class="inp" id="ke-site">' + opts(SITES, r.site) + '</select></div>' +
          fld('ke-serial', 'Key serial number', r.serial) +
          fld('ke-layout', 'Key layout serial', r.layout) +
          fld('ke-issued', 'Issued on', r.issued, 'The day the key was issued and handed over.', 'date') +
          fld('ke-service', 'Next inspection or service', r.service, 'The day this layout is next due for inspection or service.', 'date') +
          '<div class="fld"><label class="f-lbl" for="ke-type">Key type</label><select class="inp" id="ke-type">' + opts(['Master', 'Normal'], r.type) + '</select></div>' +
          '<div class="fld"><label class="f-lbl" for="ke-sub">Sub type</label><select class="inp" id="ke-sub">' + opts(['Metal', 'Card'], r.sub) + '</select></div>' +
          fld('ke-u1', 'User name 1', r.users[0]) +
          fld('ke-u2', 'User name 2', r.users[1]) +
          fld('ke-u3', 'User name 3', r.users[2]) +
        '</div></div></section>' +
      '<section class="card"><div class="card-head"><div><h2>The count</h2>' +
        '<div class="sub">Stock follows the numbers as you change them</div></div></div>' +
        '<div class="card-body"><div class="grid2">' +
          fld('ke-total', 'Total keys', r.total, 'How many keys the layout holds.', 'number') +
          fld('ke-delivered', 'Delivered keys', r.delivered, '', 'number') +
          fld('ke-lost', 'Lost keys', r.lost, '', 'number') +
          fld('ke-broken', 'Broken keys', r.broken, '', 'number') +
        '</div>' +
        '<div class="k-math"><span class="k-math-lbl">Stock</span>' +
          '<p class="mono k-math-line" id="ke-math-line">' + esc(arithmetic(r)) + '</p></div>' +
        '<div class="k-actions"><button class="btn btn-accent" data-kaction="save" data-id="' + esc(r.id) + '">Save changes</button>' +
          '<a class="btn btn-ghost" href="#/keys/' + encodeURIComponent(r.id) + '">Cancel</a>' +
          '<span class="small muted">Saved to the register in this session. Nothing is written to the database yet.</span></div>' +
        '</div></section>';
  }

  function readEdit() {
    function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
    function n(id) { return toCount(v(id)); }
    return {
      usage: v('ke-usage'), site: v('ke-site'), serial: v('ke-serial'), layout: v('ke-layout'),
      type: v('ke-type'), sub: v('ke-sub'), issued: v('ke-issued'), service: v('ke-service'),
      users: [v('ke-u1'), v('ke-u2'), v('ke-u3')],
      total: n('ke-total'), delivered: n('ke-delivered'), lost: n('ke-lost'), broken: n('ke-broken')
    };
  }

  /* The new-record form uses its own field ids (kf-*). */
  function readNew() {
    function v(id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
    function n(id) { return toCount(v(id)); }
    return {
      usage: v('kf-usage'), site: v('kf-site'), serial: v('kf-serial'), layout: v('kf-layout'),
      type: v('kf-type'), sub: v('kf-sub'), issued: v('kf-issued'), service: v('kf-service'),
      users: [v('kf-u1'), v('kf-u2'), v('kf-u3')],
      total: n('kf-total'), delivered: n('kf-delivered'), lost: n('kf-lost'), broken: n('kf-broken')
    };
  }

  function refreshEditMath() {
    var line = document.getElementById('ke-math-line');
    if (!line) return;
    var e = readEdit();
    var left = e.total - e.delivered - e.lost - e.broken;
    if (left < 0) left = 0;
    line.textContent = e.total + ' total − ' + e.delivered + ' delivered − ' + e.lost + ' lost − ' +
      e.broken + ' broken = ' + left + ' in stock';
  }

  /* ---- the printable delivery sheet, filled from the record ---- */
  function viewDelivery(id) {
    var r = KEYS.filter(function (x) { return x.id === id; })[0];
    if (!r) return viewRecord(id);
    function line(v) { return '<div class="k-line">' + esc(v || '') + '</div>'; }
    function cell(label, value, wide) {
      return '<div class="k-cell' + (wide ? ' wide' : '') + '"><div class="k-lab">' + esc(label) + '</div>' + line(value) + '</div>';
    }
    var sheet =
      '<div class="k-sheet" id="k-sheet">' +
        '<div class="k-sheet-head">' +
          '<div class="k-sheet-brand">' +
            '<span class="k-sheet-mark"><svg viewBox="0 0 64 64" width="18" height="18" aria-hidden="true">' +
              '<path d="M32 8l18 6.6v15.2C50 41 42.4 50.6 32 54.4 21.6 50.6 14 41 14 29.8V14.6z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>' +
              '<circle cx="32" cy="29" r="4.6" fill="#1d4ed8"/><path d="M32 33.6v9" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg></span>' +
            '<div><div class="k-org">HRE Solutions</div><div class="k-sub2">Security and Risk Management System</div>' +
            '<div class="k-sub3">Keys Management · key delivery form</div></div>' +
          '</div>' +
          '<div class="k-ref">Reference<div class="k-refbox">' + esc(r.id) + '</div></div>' +
        '</div>' +
        '<h4>1  The key</h4>' +
        '<div class="k-grid">' +
          cell('Key usage', r.usage) + cell('Zone', r.site) +
          cell('Key serial number', r.serial) + cell('Key layout serial', r.layout) +
          cell('Key type', r.type) + cell('Sub type', r.sub) +
          cell('Number of keys delivered', r.delivered) + cell('In stock after delivery', stockOf(r)) +
        '</div>' +
        '<h4>2  The handover</h4>' +
        '<div class="k-grid">' +
          cell('Date of delivery', '') + cell('Time', '') +
          cell('Delivered by (name)', '') + cell('Delivered by (role)', '') +
          cell('Received by (name)', r.users.filter(function (u) { return u; }).join(' / ')) + cell('Received by (ID or role)', '') +
          cell('Received by (contact)', '') + cell('Department', '') +
        '</div>' +
        '<p class="k-confirm">The person named above receives the key described on this sheet, for the use stated, and undertakes to keep it in their charge, ' +
        'not to pass it to anyone else, and to report it at once if it is lost, broken or no longer needed.</p>' +
        '<div class="k-sign"><div><div class="k-rule"></div><div class="k-cap">Received by — name and signature</div>' +
          '<div class="k-rule sm"></div><div class="k-cap">Date</div></div>' +
          '<div><div class="k-rule"></div><div class="k-cap">Issued by — name and signature</div>' +
          '<div class="k-rule sm"></div><div class="k-cap">Date</div></div></div>' +
        '<div class="k-sheet-foot"><span>HRE Solutions · Security and Risk Management System</span>' +
          '<span>All rights reserved to HRE Solutions · Hany Elframawy</span></div>' +
      '</div>';

    return head('Keys Management', 'Key delivery sheet',
        'The sheet signed when this key is handed over. Print it, have the receiver sign it and the issuer countersign it.') +
      '<div class="actions k-topact no-print"><a class="btn btn-ghost" href="#/keys/' + encodeURIComponent(r.id) + '">Back to the record</a>' +
        '<button class="btn btn-accent" data-kaction="print-sheet">Print this sheet</button>' +
        '<button class="btn" data-action="blank-pdf" data-type="keys">Blank delivery PDF</button>' +
        '<button class="btn btn-ghost" data-kaction="delivery-docx">Delivery form (Word)</button></div>' +
      sheet;
  }

  /* ---- the Word delivery form, loaded on demand ---- */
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
  function downloadInventoryPdf() {
    var go = function () {
      var b64 = (window.SMAO_PDF || {}).inventory;
      if (b64) saveBlob(b64Bytes(b64), 'general-inventory-report.pdf', 'application/pdf');
    };
    if ((window.SMAO_PDF || {}).inventory) return go();
    var sc = document.createElement('script');
    sc.src = 'reports/pdf-inventory.js';
    sc.onload = go;
    document.head.appendChild(sc);
  }

  function downloadKeysCountDocx() {
    var go = function () {
      if (window.SMAO_EXPORT_DOCX_KEYSCOUNT) {
        saveBlob(b64Bytes(window.SMAO_EXPORT_DOCX_KEYSCOUNT), 'keys-inventory-count-sheet.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      }
    };
    if (window.SMAO_EXPORT_DOCX_KEYSCOUNT) return go();
    var sc = document.createElement('script');
    sc.src = 'forms/docx-keyscount-data.js';
    sc.onload = go;
    document.head.appendChild(sc);
  }

  function downloadInventoryDocx() {
    var go = function () {
      if (window.SMAO_EXPORT_DOCX_INVENTORY) {
        saveBlob(b64Bytes(window.SMAO_EXPORT_DOCX_INVENTORY), 'general-inventory-report.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      }
    };
    if (window.SMAO_EXPORT_DOCX_INVENTORY) return go();
    var sc = document.createElement('script');
    sc.src = 'reports/docx-inventory-data.js';
    sc.onload = go;
    document.head.appendChild(sc);
  }

  function downloadKeysRecordDocx() {
    var go = function () {
      if (window.SMAO_EXPORT_DOCX_KEYSRECORD) {
        saveBlob(b64Bytes(window.SMAO_EXPORT_DOCX_KEYSRECORD), 'key-record-form.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      }
    };
    if (window.SMAO_EXPORT_DOCX_KEYSRECORD) return go();
    var sc = document.createElement('script');
    sc.src = 'forms/docx-keysrecord-data.js';
    sc.onload = go;
    document.head.appendChild(sc);
  }

  function downloadDeliveryDocx() {
    var go = function () {
      if (window.SMAO_EXPORT_DOCX_KEYS) {
        saveBlob(b64Bytes(window.SMAO_EXPORT_DOCX_KEYS), 'key-delivery-form.docx',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      }
    };
    if (window.SMAO_EXPORT_DOCX_KEYS) return go();
    var sc = document.createElement('script');
    sc.src = 'exports/docx-keys-data.js';
    sc.onload = go;
    document.head.appendChild(sc);
  }

  function viewNew() {
    function fld(id, label, value, hint, type) {
      return '<div class="fld"><label class="f-lbl" for="' + id + '">' + esc(label) + '</label>' +
        '<input class="inp" id="' + id + '" type="' + (type === 'number' ? 'text' : (type || 'text')) + '" value="' + esc(value == null ? '' : value) + '"' +
        (type === 'number' ? ' inputmode="numeric" pattern="[0-9\u0660-\u0669\u06F0-\u06F9]*"' : '') + '>' +
        (hint ? '<p class="f-hint">' + esc(hint) + '</p>' : '') + '</div>';
    }
    function sel(id, label, values, hint) {
      return '<div class="fld"><label class="f-lbl" for="' + id + '">' + esc(label) + '</label>' +
        '<select class="inp" id="' + id + '">' + values.map(function (v) {
          return '<option value="' + esc(v) + '">' + esc(v) + '</option>';
        }).join('') + '</select>' + (hint ? '<p class="f-hint">' + esc(hint) + '</p>' : '') + '</div>';
    }
    return head('Keys Management', 'New key record',
        'The fields are the ones you named, in your order. Total and stock are not typed: stock is worked out from the counts as you fill them in.') +
      '<div class="actions k-topact"><a class="btn btn-ghost" href="#/keys">Back to the register</a></div>' +
      '<section class="card"><div class="card-head"><div><h2>The key</h2>' +
        '<div class="sub">What it opens, and which layout it belongs to</div></div>' +
        '<div class="right"><span class="chip ok">Saved to the database</span></div></div>' +
        '<div class="card-body"><div class="grid2">' +
          sel('kf-usage', 'Key usage', USAGES, 'What the key opens.') +
          sel('kf-site', 'Zone', SITES, 'From the Zones list.') +
          fld('kf-serial', 'Key serial number', '', 'The number stamped on the key itself.') +
          fld('kf-layout', 'Key layout serial', '', 'The layout this key was cut from.') +
          fld('kf-issued', 'Issued on', window.SMAO_CLOCK.today(), 'The day the key was issued and handed over.', 'date') +
          fld('kf-service', 'Next inspection or service', '', 'The day this layout is next due for inspection or service.', 'date') +
          sel('kf-type', 'Key type', ['Master', 'Normal']) +
          sel('kf-sub', 'Sub type', ['Metal', 'Card']) +
          fld('kf-u1', 'User name 1', '') +
          fld('kf-u2', 'User name 2', '') +
          fld('kf-u3', 'User name 3', '') +
        '</div></div></section>' +
      '<section class="card"><div class="card-head"><div><h2>The count</h2>' +
        '<div class="sub">Stock is worked out from the total and the three losses</div></div></div>' +
        '<div class="card-body"><div class="grid2">' +
          fld('kf-total', 'Total keys', '', 'How many keys the layout holds.', 'number') +
          fld('kf-delivered', 'Delivered keys', '', 'Handed out and held by a user.', 'number') +
          fld('kf-lost', 'Lost keys', '', 'Reported lost and not recovered.', 'number') +
          fld('kf-broken', 'Broken keys', '', 'Damaged and taken out of use.', 'number') +
        '</div>' +
        '<div class="k-math" id="kf-math"><span class="k-math-lbl">Stock</span>' +
          '<p class="mono k-math-line" id="kf-math-line">0 total − 0 delivered − 0 lost − 0 broken = 0 in stock</p></div>' +
        '<div class="k-actions">' +
        (canEditKeys() ? '<button class="btn btn-accent" data-kaction="create">Add to the register</button>'
                       : '<button class="btn btn-accent" disabled aria-disabled="true">Only the Security Manager adds a key record</button>') +
        '<button class="btn" data-kaction="validate">Review the fields</button>' +
        '<span class="small muted">The record is written to the database, and the stock line is worked out from the numbers you enter.</span></div>' +
        '</div></section>';
  }

  /* ---- live arithmetic on the new-record form ---- */
  function refreshMath() {
    var line = document.getElementById('kf-math-line');
    if (!line) return;
    function n(id) { return toCount((document.getElementById(id) || {}).value); }
    var t = n('kf-total'), d = n('kf-delivered'), l = n('kf-lost'), b = n('kf-broken');
    var left = t - d - l - b;
    if (left < 0) left = 0;
    line.textContent = t + ' total − ' + d + ' delivered − ' + l + ' lost − ' + b + ' broken = ' + left + ' in stock';
    line.classList.toggle('over', t - d - l - b < 0);
  }

  /* The register is read from the database a page at a time, with the search
     and the four filters done there, so a register that has been running for
     years never loads whole into the browser. */
  var K_PAGE = null;

  function keyFilters() {
    var f = [];
    if (state.site) f.push('site=eq.' + encodeURIComponent(state.site));
    if (state.usage) f.push('usage=eq.' + encodeURIComponent(state.usage));
    if (state.type) f.push('key_type=eq.' + encodeURIComponent(state.type));
    if (state.sub) f.push('key_sub=eq.' + encodeURIComponent(state.sub));
    return f.join('&');
  }

  function keyState() {
    if (!K_PAGE) {
      K_PAGE = window.SMAO_PAGED.state({
        table: 'keys_register', select: 'id,site,usage,serial,layout,location_id,key_type,key_sub,users,total,delivered,lost,broken,issued_on,next_service_date',
        order: 'id.asc', search: ['serial', 'layout', 'usage'],
        dateCol: 'issued_on', dateLabel: 'Issued on', key: 'keys', size: 25
      });
    }
    return K_PAGE;
  }

  function paintCounts(st) {
    var box = document.getElementById('k-counts');
    if (!box) return;
    var rows = st.rows || [];
    box.innerHTML = countsStrip(rows).replace(
      'Every figure above is worked out from the records listed below, not typed.',
      'Every figure above is worked out from the records on this page, not typed; the register holds ' +
      (st.total === null ? '…' : st.total) + ' record' + (st.total === 1 ? '' : 's') + ' in all.');
  }

  function loadKeyPage() {
    if (!window.SMAO_PAGED) return Promise.resolve();
    window.SMAO_PAGED.css();
    var st = keyState();
    st.q = state.q;
    st.filters = keyFilters();
    var body = document.getElementById('k-body');
    if (!body) return Promise.resolve();
    return window.SMAO_PAGED.fetch(st).then(function () {
      KEYS.length = 0;
      st.rows.forEach(function (r) {
        KEYS.push({
          id: r.id, site: r.site || '', usage: r.usage || '', serial: r.serial || '', layout: r.layout || '',
          location_id: r.location_id || '',
          type: r.key_type || '', sub: r.key_sub || '', users: r.users || ['', '', ''],
          issued: r.issued_on || '', service: r.next_service_date || '',
          total: r.total || 0, delivered: r.delivered || 0, lost: r.lost || 0, broken: r.broken || 0
        });
      });
      body.innerHTML = (st.error
        ? '<p style="color:#991b1b;font-size:13px">The register could not be read: ' + esc(st.error) + '</p>'
        : window.SMAO_PAGED.controls(st, { label: 'records', placeholder: 'Search serial, layout, usage' }) +
          (st.rows.length ? rowsHtml(KEYS) : '<p class="muted">No key record matches.</p>'));
      paintCounts(st);
      window.SMAO_PAGED.wire(body, st, loadKeyPage);
    });
  }

  function renderBody() {
    loadKeyPage();
  }

  function bind() {
    if (booted) return;
    booted = true;

    document.addEventListener('input', function (e) {
      if (e.target.id === 'k-q') { state.q = e.target.value; renderBody(); }
      if (/^kf-(total|delivered|lost|broken)$/.test(e.target.id || '')) refreshMath();
      if (/^ke-(total|delivered|lost|broken)$/.test(e.target.id || '')) refreshEditMath();
    });
    document.addEventListener('change', function (e) {
      var map = { 'k-site': 'site', 'k-usage': 'usage', 'k-type': 'type', 'k-sub': 'sub' };
      var key = map[e.target.id];
      if (key) { state[key] = e.target.value; renderBody(); }
    });
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-kaction]');
      if (!el) return;
      var a = el.getAttribute('data-kaction');
      if (a === 'clear') {
        state = { q: '', site: '', usage: '', type: '', sub: '' };
        var q = document.getElementById('k-q');
        if (q) q.value = '';
        ['k-site', 'k-usage', 'k-type', 'k-sub'].forEach(function (id) {
          var s = document.getElementById(id);
          if (s) s.value = '';
        });
        renderBody();
      }
      if (a === 'save') {
        var id = el.getAttribute('data-id');
        var rec = KEYS.filter(function (x) { return x.id === id; })[0];
        var kdb = window.SMAO && window.SMAO.db;
        if (!canEditKeys()) { window.alert('Only the Security Manager changes the key register.'); return; }
        if (rec) {
          var e2 = readEdit();
          rec.usage = e2.usage; rec.site = e2.site; rec.serial = e2.serial; rec.layout = e2.layout;
          rec.type = e2.type; rec.sub = e2.sub; rec.users = e2.users;
          rec.total = e2.total; rec.delivered = e2.delivered; rec.lost = e2.lost; rec.broken = e2.broken;
          rec.service = e2.service;
          if (kdb && window.SMAO.config.db.writesEnabled && liveKeyRegister()) {
            kdb.updateKey(id, { site: e2.site, usage: e2.usage, serial: e2.serial, layout: e2.layout,
                key_type: e2.type, key_sub: e2.sub, users: e2.users, issued_on: e2.issued || null,
                next_service_date: e2.service || null,
                total: e2.total, delivered: e2.delivered, lost: e2.lost, broken: e2.broken })
              .then(function () { return kdb.loadKeys(); })
              .then(function () { syncKeysFromDb(); location.hash = '#/keys/' + id; var h = document.getElementById('view'); if (h) h.innerHTML = view().html; })
              .catch(function (err) { window.alert(err.message); });
            return;
          }
          location.hash = '#/keys/' + id;
        }
        return;
      }
      if (a === 'create') {
        var kdb2 = window.SMAO && window.SMAO.db;
        if (!canEditKeys()) { window.alert('Only the Security Manager changes the key register.'); return; }
        if (!kdb2 || !window.SMAO.config.db.writesEnabled) { window.alert('Saving is switched off in this build.'); return; }
        var e3 = readNew();
        /* Every counter on this screen is summed from these four numbers, so a
           record is not saved with none of them: it would put a zero into the
           register and every count would read 0. */
        var trouble = '';
        if (!e3.serial) trouble = 'The key serial number is needed.';
        else if (!e3.total) trouble = 'The total keys is needed: a record with 0 keys would add 0 to every counter.';
        else if (e3.delivered + e3.lost + e3.broken > e3.total) {
          trouble = 'Delivered, lost and broken add up to ' + (e3.delivered + e3.lost + e3.broken) +
            ', more than the total of ' + e3.total + '.';
        }
        if (trouble) {
          var box3 = document.getElementById('kf-math-line');
          if (box3) { box3.textContent = trouble; box3.parentNode.classList.add('over'); }
          return;
        }
        var row = { id: nextKeyId(), site: e3.site, usage: e3.usage, serial: e3.serial, layout: e3.layout,
                    key_type: e3.type, key_sub: e3.sub, users: e3.users, issued_on: e3.issued || null,
                    next_service_date: e3.service || null,
                    total: e3.total, delivered: e3.delivered, lost: e3.lost, broken: e3.broken };
        kdb2.createKey(row).then(function () { return kdb2.loadKeys(); })
          .then(function () {
            syncKeysFromDb();
            state.notice = 'Key record ' + row.id + ' saved. The register now holds ' + KEYS.length +
              (KEYS.length === 1 ? ' record' : ' records') + ' and ' + sum(KEYS, 'total') +
              (sum(KEYS, 'total') === 1 ? ' key' : ' keys') + ' in total.';
            location.hash = '#/keys';
            var h2 = document.getElementById('view'); if (h2) h2.innerHTML = view().html;
          })
          .catch(function (err) { window.alert(err.message); });
        return;
      }
      if (a === 'print-sheet') { window.print(); return; }
      if (a === 'delivery-docx') { downloadDeliveryDocx(); return; }
      if (a === 'keysrecord-docx') { downloadKeysRecordDocx(); return; }
      if (a === 'inventory-docx') { downloadInventoryDocx(); return; }
      if (a === 'keyscount-docx') { downloadKeysCountDocx(); return; }
      if (a === 'inventory-pdf') { downloadInventoryPdf(); return; }
      if (a === 'validate') {
        var ids = ['kf-usage', 'kf-serial', 'kf-layout', 'kf-total', 'kf-delivered', 'kf-lost', 'kf-broken'];
        var missing = ids.filter(function (id) { return !((document.getElementById(id) || {}).value || '').trim(); });
        var box = document.getElementById('kf-math');
        if (box) {
          box.classList.toggle('warn', missing.length > 0);
          var msg = document.getElementById('kf-math-line');
          if (missing.length && msg) {
            msg.textContent = missing.length + ' field' + (missing.length === 1 ? '' : 's') + ' still empty. ' +
              'Nothing is saved until the empty fields are filled.';
          } else if (msg) {
            refreshMath();
          }
        }
      }
    });

    var style = document.createElement('style');
    style.textContent = [
      '.k-counts{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}',
      '@media(max-width:900px){.k-counts{grid-template-columns:repeat(3,1fr)}}',
      '.k-count{border:1px solid var(--line,#e2e8f0);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:2px}',
      '.k-num{font-size:22px;font-weight:650;font-variant-numeric:tabular-nums;letter-spacing:-.01em}',
      '.k-lbl{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted,#64748b)}',
      '.k-tools{display:flex;flex-wrap:wrap;gap:8px;padding:12px 16px;border-top:1px solid var(--line,#e2e8f0);border-bottom:1px solid var(--line,#e2e8f0);align-items:center}',
      '.k-tools .inp{max-width:220px}',
      '.k-chips{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}',
      '.k-table td.num,.k-table th.num{text-align:right;font-variant-numeric:tabular-nums}',
      '.k-empty{padding:28px 16px;text-align:center}',
      '.k-topact{display:flex;gap:10px;align-items:center;margin:0 0 14px}',
      '.k-detail{display:grid;grid-template-columns:1fr 1fr;gap:16px}',
      '@media(max-width:1000px){.k-detail{grid-template-columns:1fr}}',
      '.k-fields th{width:45%;text-align:left;font-weight:500;color:var(--muted,#64748b)}',
      '.k-math{margin-top:14px;padding:12px 14px;border:1px solid var(--line,#e2e8f0);border-radius:10px;background:var(--panel,#f8fafc)}',
      '.k-math-lbl{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted,#64748b)}',
      '.k-math-line{margin:6px 0 0;font-size:14px}',
      '.k-math.over .k-math-line,.k-math.warn .k-math-line{color:#b42318}',
      '.k-actions{display:flex;gap:12px;align-items:center;margin-top:16px;flex-wrap:wrap}',
      '.k-sheet{background:#fff;color:#0f1a2b;border:1px solid var(--line,#e2e8f0);border-radius:10px;padding:26px 30px;max-width:820px;box-shadow:0 1px 3px rgba(15,26,43,.06)}',
      '.k-sheet-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f1a2b;padding-bottom:10px}',
      '.k-sheet-brand{display:flex;gap:10px;align-items:center}',
      '.k-sheet-mark{width:28px;height:28px;border-radius:7px;background:#0b1220;color:#fff;display:flex;align-items:center;justify-content:center}',
      '.k-org{font-size:15px;font-weight:700}', '.k-sub2{font-size:10px;color:#65758c}',
      '.k-sub3{font-size:9.5px;letter-spacing:.09em;text-transform:uppercase;color:#65758c;margin-top:2px}',
      '.k-ref{text-align:right;font-size:10px;color:#65758c}',
      '.k-refbox{border:1px solid #94a3b8;border-radius:3px;padding:3px 8px;margin-top:4px;font-family:ui-monospace,monospace;color:#0f1a2b}',
      '.k-sheet h4{font-size:11px;margin:16px 0 8px;padding:4px 8px;background:#eef2f7;border-left:3px solid #0f1a2b;letter-spacing:.03em}',
      '.k-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 18px}',
      '.k-cell.wide{grid-column:1/-1}', '.k-lab{font-size:10px;font-weight:600;margin-bottom:3px}',
      '.k-line{border:1px solid #94a3b8;border-radius:3px;height:24px;font-size:12px;padding:3px 7px}',
      '.k-confirm{border:1px solid #e2e8f0;background:#f8fafc;border-radius:4px;padding:8px 10px;font-size:11px;color:#475569;margin:14px 0 0}',
      '.k-sign{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin-top:18px}',
      '.k-rule{border-bottom:1px solid #64748b;height:30px}', '.k-rule.sm{height:20px;margin-top:12px}',
      '.k-cap{font-size:9.5px;color:#65758c;margin-top:3px}',
      '.k-sheet-foot{margin-top:20px;border-top:1px solid #cbd5e1;padding-top:6px;display:flex;justify-content:space-between;font-size:9px;color:#8b99ab}',
      '.k-report{background:#fff;border:1px solid var(--line,#e2e8f0);border-radius:10px;padding:22px 26px;box-shadow:0 1px 3px rgba(15,26,43,.06)}',
      '.k-report .k-sheet-head{margin-bottom:6px}', '.k-filters{font-size:11px;color:#65758c;margin:8px 0 14px}',
      '.k-counts-report{margin:4px 0 16px}',
      '.k-report h4{font-size:11px;margin:16px 0 6px;padding:4px 8px;background:#eef2f7;border-left:3px solid #0f1a2b;letter-spacing:.03em}',
      '.k-report-block{margin:0 0 14px;border:0;box-shadow:none}',
      '.k-report-block .card-head{padding:0 0 6px}', '.k-report .data{font-size:12px}',
      '.k-report tr.k-total td{border-top:2px solid #cbd5e1;font-weight:600}',
      '@media print{@page{size:A4;margin:14mm}.sidebar,.topbar,.crumbs,.no-print,.page-head,.env{display:none!important}' +
        '.app{display:block!important}main{padding:0!important}.k-sheet{border:0;box-shadow:none;max-width:none;padding:0}}'
    ].join('\n');
    document.head.appendChild(style);
  }

  /* The register lives in the database. When it holds rows they replace the
     built-in examples; while it is empty the examples stay, marked as samples. */
  function syncKeysFromDb() {
    var db = window.SMAO && window.SMAO.db;
    if (!db || !db.keys || !db.keys.length) return false;
    KEYS.length = 0;
    db.keys.forEach(function (r) {
      KEYS.push({
        id: r.id, site: r.site || '', usage: r.usage || '', serial: r.serial || '', layout: r.layout || '',
        type: r.key_type || '', sub: r.key_sub || '', users: r.users || ['', '', ''],
        issued: r.issued_on || '', service: r.next_service_date || '',
        total: r.total || 0, delivered: r.delivered || 0, lost: r.lost || 0, broken: r.broken || 0
      });
    });
    return true;
  }
  function liveKeyRegister() {
    var db = window.SMAO && window.SMAO.db;
    return !!(db && db.keys && db.keys.length);
  }
  function canEditKeys() {
    var s = window.SMAO && window.SMAO.auth ? window.SMAO.auth.session() : null;
    return !!(s && s.role === 'security_manager');
  }
  function nextKeyId() {
    var top = 0;
    KEYS.forEach(function (k) { var m = String(k.id || '').match(/KEY-(\d+)/); if (m && Number(m[1]) > top) top = Number(m[1]); });
    (window.SMAO && window.SMAO.db && window.SMAO.db.keys ? window.SMAO.db.keys : []).forEach(function (k) {
      var m = String(k.id || '').match(/KEY-(\d+)/); if (m && Number(m[1]) > top) top = Number(m[1]);
    });
    return 'KEY-' + String(top + 1).padStart(4, '0');
  }

  function view() {
    syncKeysFromDb();
    bind();
    var path = (location.hash || '').replace(/^#/, '');
    if (/^\/reports\/inventory$/.test(path)) return { title: 'General inventory report', html: viewInventoryReport() };
    if (/^\/keys\/new$/.test(path)) return { title: 'New key record', html: viewNew(), after: refreshMath };
    var me = path.match(/^\/keys\/([^/]+)\/edit$/);
    if (me) return { title: 'Update key record', html: viewEdit(decodeURIComponent(me[1])), after: refreshEditMath };
    var md = path.match(/^\/keys\/([^/]+)\/delivery$/);
    if (md) return { title: 'Key delivery sheet', html: viewDelivery(decodeURIComponent(md[1])) };
    var m = path.match(/^\/keys\/(.+)$/);
    if (m) return { title: 'Key record', html: viewRecord(decodeURIComponent(m[1])) };
    return { title: 'Keys Management', html: viewRegister() };
  }

  window.SMAO_KEYS = { view: view, stockOf: stockOf, records: KEYS };
})();
