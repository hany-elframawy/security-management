/* HRE Solutions · Security Management
   Risk Management: one register for each subcategory.

   Risk Assessment keeps its own long-standing register. The seven registers
   below share one table and are told apart by kind. Near Misses and Risk
   Actions are placed on the same 5 by 5 matrix as the risk register: the score
   is likelihood times impact, computed by the database and never typed.

   The field lists for these registers are still being agreed, so each one opens
   as an empty register with the columns it will carry and nothing to fill in
   yet. */
(function () {
  'use strict';

  var KINDS = {
    near_miss:            { name: 'Near Misses',            scored: true,
      blurb: 'Events that could have hurt someone or damaged something, and did not. Placed on the same 5 by 5 matrix as the risk register.' },
    risk_action:          { name: 'Risk Actions',           scored: true,
      blurb: 'The actions taken against a risk, who owns them and when they are due. Scored on the same 5 by 5 matrix.' },
    method_statement:     { name: 'Method Statements',      scored: false,
      blurb: 'The safe method for a piece of work, agreed before the work starts.' },
    hazardous_substance:  { name: 'Hazardous Substances',   scored: false,
      blurb: 'What is held on site, where it is kept and how it is handled.' },
    fire_risk_assessment: { name: 'Fire Risk Assessment',   scored: false,
      blurb: 'The fire risk of each zone, its findings and the actions that follow.' },
    insurance:            { name: 'Insurance',              scored: false,
      blurb: 'The policies that cover the site, their cover and their renewal dates.' },
    risk_review:          { name: 'Risk Reviews',           scored: false,
      blurb: 'The scheduled reviews of the risk register and what each one changed.' }
  };

  var state = { kind: null, list: null };

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  function CLOCK() { return window.SMAO_CLOCK; }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function root() { return document.getElementById('rr-root'); }
  function paint(html) { var el = root(); if (el) el.innerHTML = html; }

  function req(path, opts) {
    opts = opts || {};
    var s = sess() || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers: {
        'Content-Type': 'application/json', apikey: cfg().supabaseAnonKey,
        Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey)
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : []; });
  }

  function band(kind) {
    var k = KINDS[kind];
    return '<div class="sub-band">' +
      '<span class="sub-k">Subcategory</span>' +
      '<span class="sub-v">' + esc(k.name) + '</span>' +
      '<span class="sub-main">Risk Management' + (k.scored ? ' · scored on the 5 by 5 matrix' : '') + '</span>' +
      '</div>';
  }

  function table(rows, scored) {
    if (!rows.length) {
      return '<p class="muted">No entries in this register yet. The fields for it are being agreed, and nothing is entered here until they are settled.</p>';
    }
    return '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th>Reference</th><th>Title</th><th>Zone</th><th>Date</th>' +
      (scored ? '<th>L</th><th>I</th><th>Score</th>' : '') +
      '<th>Owner</th><th>Status</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td class="mono">' + esc(r.reference || '—') + '</td>' +
          '<td>' + esc(r.title || '—') + '</td>' +
          '<td class="muted">' + esc(r.site || '—') + '</td>' +
          '<td class="mono">' + esc(r.occurred_on ? CLOCK().fmtDate(r.occurred_on) : (r.due_on ? CLOCK().fmtDate(r.due_on) : '—')) + '</td>' +
          (scored ? '<td>' + esc(r.likelihood == null ? '—' : r.likelihood) + '</td>' +
                    '<td>' + esc(r.impact == null ? '—' : r.impact) + '</td>' +
                    '<td><strong>' + esc(r.score == null ? '—' : r.score) + '</strong></td>' : '') +
          '<td class="muted">' + esc(r.owner || '—') + '</td>' +
          '<td class="muted">' + esc(r.status || '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function load(kind) {
    if (!state.list || state.kind !== kind) {
      state.kind = kind;
      state.list = window.SMAO_PAGED.state({
        table: 'risk_items', select: '*', order: 'created_at.desc',
        search: ['reference', 'title', 'site', 'owner'],
        filters: 'kind=eq.' + kind, key: 'rr-' + kind
      });
    }
    return window.SMAO_PAGED.fetch(state.list);
  }

  function view(kind) {
    var k = KINDS[kind];
    if (!k) return { title: 'Risk Management', html: '<section class="card"><div class="card-body"><p>That register is not one of the risk registers.</p></div></section>' };
    window.SMAO_PAGED.css();
    window.setTimeout(function () {
      load(kind).then(function () {
        paint('<section class="card"><div class="card-head"><div><h2>' + esc(k.name) + '</h2>' +
          '<div class="sub">' + esc(k.blurb) + '</div></div>' +
          '<div class="right"><span class="chip sub">' + (state.list.total == null ? '—' : state.list.total) +
          (state.list.total === 1 ? ' entry' : ' entries') + '</span></div></div>' +
          '<div class="card-body">' +
          (state.list.error ? '<p style="color:#991b1b;font-size:13px">The register could not be read: ' + esc(state.list.error) + '</p>' : '') +
          (state.list.rows.length ? window.SMAO_PAGED.controls(state.list, { label: k.name.toLowerCase(), placeholder: 'Search this register' }) : '') +
          table(state.list.rows, k.scored) +
          '</div></section>');
        var el = root();
        if (el) window.SMAO_PAGED.wire(el, state.list, function () {
          load(kind).then(function () { paint(el.innerHTML); view(kind); });
        });
      });
    }, 0);
    return {
      title: k.name,
      html: '<div class="page-head"><div><p class="eyebrow">Risk Management</p><h1>' + esc(k.name) + '</h1>' +
        '<p class="lede">' + esc(k.blurb) + '</p></div>' +
        '<div class="actions"><a class="btn btn-ghost" href="#/risk">Risk register</a></div></div>' +
        band(kind) +
        '<div id="rr-root"><section class="card"><div class="card-body"><p>Reading the register…</p></div></section></div>',
      actions: ''
    };
  }

  window.SMAO_RISKREG = { view: view, kinds: KINDS };
})();
