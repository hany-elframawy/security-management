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

  var state = { q: '', site: '', usage: '', type: '', sub: '' };
  var booted = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* stock is what remains once delivered, lost and broken come off the total */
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
      '<select class="inp" id="k-site" aria-label="Filter by site">' + opts(SITES, state.site, 'All sites') + '</select>' +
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
      '<th>Key usage</th><th>Site</th><th>Key serial</th><th>Layout serial</th><th>Type</th><th>Sub type</th>' +
      '<th class="num">Total</th><th class="num">Delivered</th><th class="num">Lost</th><th class="num">Broken</th>' +
      '<th class="num">Stock</th><th></th></tr></thead><tbody>' +
      list.map(function (r) {
        return '<tr>' +
          '<td><strong>' + esc(r.usage) + '</strong></td>' +
          '<td class="muted">' + esc(r.site) + '</td>' +
          '<td class="mono">' + esc(r.serial) + '</td>' +
          '<td class="mono muted">' + esc(r.layout) + '</td>' +
          '<td><span class="chip' + (r.type === 'Master' ? ' ok' : '') + '">' + esc(r.type) + '</span></td>' +
          '<td><span class="chip">' + esc(r.sub) + '</span></td>' +
          '<td class="num">' + r.total + '</td>' +
          '<td class="num">' + r.delivered + '</td>' +
          '<td class="num">' + r.lost + '</td>' +
          '<td class="num">' + r.broken + '</td>' +
          '<td class="num"><strong>' + stockOf(r) + '</strong></td>' +
          '<td class="right"><a class="btn btn-sm btn-ghost" href="#/keys/' + encodeURIComponent(r.id) + '">Open</a></td>' +
        '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  function viewRegister() {
    var list = filtered();
    return head('Workspace', 'Keys Management',
        'Every key held in the workspace: its usage, its serial, the layout it belongs to, who holds it, and how many are ' +
        'delivered, lost, broken or still in stock. Counts and stock are worked out from the register, never typed.') +
      '<div class="actions k-topact"><a class="btn btn-accent" href="#/keys/new">New key record</a>' +
      '<span class="chip pending">Preview records · saving off</span></div>' +
      countsStrip(list) +
      '<section class="card"><div class="card-head"><div><h2>Key register</h2>' +
        '<div class="sub">' + list.length + ' of ' + KEYS.length + ' records</div></div>' + typeChips(list) + '</div>' +
        toolbar() +
        '<div id="k-body">' + rowsHtml(list) + '</div>' +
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
        '<span class="chip pending">Saving off</span></div>' +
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
            row('Site', esc(r.site)) +
            row('User name 1', esc(r.users[0] || '—')) +
            row('User name 2', esc(r.users[1] || '—')) +
            row('User name 3', esc(r.users[2] || '—')) +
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

  function viewNew() {
    function fld(id, label, value, hint, type) {
      return '<div class="fld"><label class="f-lbl" for="' + id + '">' + esc(label) + '</label>' +
        '<input class="inp" id="' + id + '" type="' + (type || 'text') + '" value="' + esc(value == null ? '' : value) + '"' +
        (type === 'number' ? ' min="0" step="1"' : '') + '>' +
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
        '<div class="right"><span class="chip pending">Not saved</span></div></div>' +
        '<div class="card-body"><div class="grid2">' +
          sel('kf-usage', 'Key usage', USAGES, 'What the key opens.') +
          sel('kf-site', 'Site', SITES, 'From the Sites list.') +
          fld('kf-serial', 'Key serial number', '', 'The number stamped on the key itself.') +
          fld('kf-layout', 'Key layout serial', '', 'The layout this key was cut from.') +
          sel('kf-type', 'Key type', ['Master', 'Normal']) +
          sel('kf-sub', 'Sub type', ['Metal', 'Card']) +
          fld('kf-u1', 'User name 1', '') +
          fld('kf-u2', 'User name 2', '') +
          fld('kf-u3', 'User name 3', '') +
        '</div></div></section>' +
      '<section class="card"><div class="card-head"><div><h2>The count</h2>' +
        '<div class="sub">Stock is worked out from the total and the three losses</div></div></div>' +
        '<div class="card-body"><div class="grid2">' +
          fld('kf-total', 'Total keys', '0', 'How many keys the layout holds.', 'number') +
          fld('kf-delivered', 'Delivered keys', '0', 'Handed out and held by a user.', 'number') +
          fld('kf-lost', 'Lost keys', '0', 'Reported lost and not recovered.', 'number') +
          fld('kf-broken', 'Broken keys', '0', 'Damaged and taken out of use.', 'number') +
        '</div>' +
        '<div class="k-math" id="kf-math"><span class="k-math-lbl">Stock</span>' +
          '<p class="mono k-math-line" id="kf-math-line">0 total − 0 delivered − 0 lost − 0 broken = 0 in stock</p></div>' +
        '<div class="k-actions"><button class="btn btn-accent" data-kaction="validate">Review the fields</button>' +
        '<span class="small muted">Saving stays off until the database rules and sign-in are in place, so nothing typed here is stored.</span></div>' +
        '</div></section>';
  }

  /* ---- live arithmetic on the new-record form ---- */
  function refreshMath() {
    var line = document.getElementById('kf-math-line');
    if (!line) return;
    function n(id) {
      var v = parseInt((document.getElementById(id) || {}).value, 10);
      return isNaN(v) || v < 0 ? 0 : v;
    }
    var t = n('kf-total'), d = n('kf-delivered'), l = n('kf-lost'), b = n('kf-broken');
    var left = t - d - l - b;
    if (left < 0) left = 0;
    line.textContent = t + ' total − ' + d + ' delivered − ' + l + ' lost − ' + b + ' broken = ' + left + ' in stock';
    line.classList.toggle('over', t - d - l - b < 0);
  }

  function renderBody() {
    var body = document.getElementById('k-body');
    if (body) body.innerHTML = rowsHtml(filtered());
  }

  function bind() {
    if (booted) return;
    booted = true;

    document.addEventListener('input', function (e) {
      if (e.target.id === 'k-q') { state.q = e.target.value; renderBody(); }
      if (/^kf-(total|delivered|lost|broken)$/.test(e.target.id || '')) refreshMath();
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
      if (a === 'validate') {
        var ids = ['kf-usage', 'kf-serial', 'kf-layout', 'kf-total', 'kf-delivered', 'kf-lost', 'kf-broken'];
        var missing = ids.filter(function (id) { return !((document.getElementById(id) || {}).value || '').trim(); });
        var box = document.getElementById('kf-math');
        if (box) {
          box.classList.toggle('warn', missing.length > 0);
          var msg = document.getElementById('kf-math-line');
          if (missing.length && msg) {
            msg.textContent = missing.length + ' field' + (missing.length === 1 ? '' : 's') + ' still empty. ' +
              'Nothing is saved until saving is switched on.';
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
      '.k-actions{display:flex;gap:12px;align-items:center;margin-top:16px;flex-wrap:wrap}'
    ].join('\n');
    document.head.appendChild(style);
  }

  function view() {
    bind();
    var path = (location.hash || '').replace(/^#/, '');
    if (/^\/keys\/new$/.test(path)) return { title: 'New key record', html: viewNew(), after: refreshMath };
    var m = path.match(/^\/keys\/(.+)$/);
    if (m) return { title: 'Key record', html: viewRecord(decodeURIComponent(m[1])) };
    return { title: 'Keys Management', html: viewRegister() };
  }

  window.SMAO_KEYS = { view: view, stockOf: stockOf, records: KEYS };
})();
