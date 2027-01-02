/* HRE Solutions · Security Management
   Risk Management: one register for each subcategory.

   Risk Assessment keeps its own long-standing register. The seven registers
   below share one table and are told apart by kind. Near Misses and Risk
   Actions are placed on the same 5 by 5 matrix as the risk register: the score
   is likelihood times impact, computed by the database and never typed.

   Each register carries the fields agreed for it, in the order agreed. */
(function () {
  'use strict';

  var KINDS = {
    near_miss: {
      name: 'Near Misses', scored: true, titleField: 'what',
      blurb: 'Events that could have hurt someone or damaged something, and did not. Placed on the same 5 by 5 matrix as the risk register.',
      fields: [
        { id: 'occurred_at', label: 'Date and time', type: 'datetime', required: true, wide: false, cairo: true },
        { id: 'zone', label: 'Zone', type: 'zone' },
        { id: 'person_name', label: 'Person', type: 'person' },
        { id: 'person_kind', label: 'Person category', type: 'select',
          options: ['Security personnel', 'Outsider', 'National Sky', 'Normal company', 'Labour'] },
        { id: 'what', label: 'What almost happened', type: 'textarea', required: true, wide: true, rows: 3 },
        { id: 'prevented', label: 'What prevented it', type: 'textarea', wide: true, rows: 2 },
        { id: 'severity', label: 'Severity had it happened', type: 'select',
          options: ['1 Insignificant', '2 Minor', '3 Moderate', '4 Major', '5 Severe'] },
        { id: 'immediate_action', label: 'Immediate action', type: 'textarea', wide: true, rows: 2 },
        { id: 'reported_by', label: 'Reported by', type: 'text' }
      ],
      cols: ['occurred_at', 'zone', 'what', 'person_name', 'likelihood', 'impact', 'score']
    },
    risk_action: {
      name: 'Risk Actions', scored: true, titleField: 'action',
      blurb: 'The actions taken against a risk, who owns them and when they are due. Scored on the same 5 by 5 matrix.',
      fields: [
        { id: 'action', label: 'Action', type: 'text', required: true, wide: true },
        { id: 'serves', label: 'The risk it serves', type: 'text', wide: true },
        { id: 'owner', label: 'Owner', type: 'text' },
        { id: 'due_on', label: 'Due date', type: 'date' },
        { id: 'priority', label: 'Priority', type: 'select', options: ['Low', 'Medium', 'High', 'Critical'] },
        { id: 'status', label: 'Status', type: 'select',
          options: ['open', 'in progress', 'done', 'overdue'], required: true },
        { id: 'closure_notes', label: 'Closure notes', type: 'textarea', wide: true, rows: 2 }
      ],
      cols: ['action', 'serves', 'owner', 'due_on', 'priority', 'status', 'likelihood', 'impact', 'score']
    },
    method_statement: {
      name: 'Method Statements', titleField: 'task',
      blurb: 'The safe method for a piece of work, agreed before the work starts.',
      fields: [
        { id: 'task', label: 'Task name', type: 'text', required: true, wide: true },
        { id: 'company_name', label: 'Company', type: 'company' },
        { id: 'linked_assessment', label: 'Linked risk assessment', type: 'text' },
        { id: 'hazards', label: 'Hazards', type: 'textarea', wide: true, rows: 2 },
        { id: 'controls', label: 'Control measures', type: 'textarea', wide: true, rows: 3 },
        { id: 'ppe', label: 'PPE required', type: 'text', wide: true },
        { id: 'prepared_by', label: 'Prepared by', type: 'text' },
        { id: 'approved_by', label: 'Approved by', type: 'text' },
        { id: 'valid_from', label: 'Valid from', type: 'date' },
        { id: 'valid_to', label: 'Valid to', type: 'date' },
        { id: 'attachment', label: 'Attachment', type: 'file', wide: true }
      ],
      cols: ['task', 'company_name', 'prepared_by', 'valid_from', 'valid_to', 'status']
    },
    hazardous_substance: {
      name: 'Hazardous Substances', titleField: 'substance',
      blurb: 'What is held on site, where it is kept and how it is handled.',
      fields: [
        { id: 'substance', label: 'Substance', type: 'text', required: true, wide: true },
        { id: 'supplier', label: 'Supplier', type: 'text' },
        { id: 'quantity', label: 'Quantity on site', type: 'text' },
        { id: 'location', label: 'Location', type: 'zone' },
        { id: 'classification', label: 'Hazard classification', type: 'text', wide: true },
        { id: 'sds', label: 'Safety data sheet', type: 'file', wide: true },
        { id: 'storage', label: 'Storage conditions', type: 'textarea', wide: true, rows: 2 },
        { id: 'first_aid', label: 'First aid', type: 'textarea', wide: true, rows: 2 },
        { id: 'disposal', label: 'Disposal', type: 'textarea', wide: true, rows: 2 },
        { id: 'review_on', label: 'Review date', type: 'date' }
      ],
      cols: ['substance', 'supplier', 'quantity', 'location', 'classification', 'review_on']
    },
    fire_risk_assessment: {
      name: 'Fire Risk Assessment', titleField: 'zone',
      blurb: 'The fire risk of each zone, its findings and the actions that follow.',
      fields: [
        { id: 'zone', label: 'Zone', type: 'zone', required: true },
        { id: 'assessed_on', label: 'Assessment date', type: 'date', required: true },
        { id: 'assessor', label: 'Assessor', type: 'text' },
        { id: 'fire_hazards', label: 'Fire hazards', type: 'textarea', wide: true, rows: 2 },
        { id: 'people_at_risk', label: 'People at risk', type: 'textarea', wide: true, rows: 2 },
        { id: 'controls', label: 'Existing controls: alarm, extinguishers, exits, signage', type: 'textarea', wide: true, rows: 3 },
        { id: 'rating', label: 'Risk rating', type: 'select', options: ['Low', 'Medium', 'High', 'Very high'] },
        { id: 'actions', label: 'Actions required', type: 'textarea', wide: true, rows: 2 },
        { id: 'next_review', label: 'Next review date', type: 'date' },
        { id: 'linked_policy', label: 'Linked to the fire policy', type: 'text', wide: true }
      ],
      cols: ['zone', 'assessed_on', 'assessor', 'rating', 'next_review']
    },
    insurance: {
      name: 'Insurance', titleField: 'insurer',
      blurb: 'The policies that cover the site, their cover and their renewal dates.',
      fields: [
        { id: 'insurer', label: 'Insurer', type: 'text', required: true },
        { id: 'policy_no', label: 'Policy number', type: 'text' },
        { id: 'cover_type', label: 'Cover type', type: 'text' },
        { id: 'covered_parties', label: 'Covered parties', type: 'text', wide: true },
        { id: 'limit', label: 'Limit', type: 'money' },
        { id: 'excess', label: 'Excess', type: 'money' },
        { id: 'from_on', label: 'From', type: 'date' },
        { id: 'to_on', label: 'To', type: 'date' },
        { id: 'premium', label: 'Premium', type: 'money' },
        { id: 'certificate', label: 'Certificate', type: 'file', wide: true },
        { id: 'broker', label: 'Broker', type: 'text' }
      ],
      cols: ['insurer', 'policy_no', 'cover_type', 'from_on', 'to_on', 'premium']
    },
    risk_review: {
      name: 'Risk Reviews', titleField: 'assessment',
      blurb: 'The scheduled reviews of the risk register and what each one changed.',
      fields: [
        { id: 'assessment', label: 'Which assessment', type: 'text', required: true, wide: true },
        { id: 'review_on', label: 'Review date', type: 'date', required: true },
        { id: 'reviewer', label: 'Reviewer', type: 'text' },
        { id: 'changed', label: 'What changed', type: 'textarea', wide: true, rows: 3 },
        { id: 'outcome', label: 'Outcome', type: 'select', options: ['no change', 'updated', 'closed'] },
        { id: 'next_review', label: 'Next review date', type: 'date' }
      ],
      cols: ['assessment', 'review_on', 'reviewer', 'outcome', 'next_review']
    }
  };

  var state = { kind: null, list: null, editing: null, err: '', msg: '' };

  function esc(s) { return window.SMAO_PAGED.esc(s); }

  /* Every register prints. On paper the chrome goes, the fields become fill
     lines, and each card stays whole on the page. */
  function printCss() {
    if (document.getElementById('rr-print')) return;
    var st = document.createElement('style');
    st.id = 'rr-print';
    st.textContent = [
      '@media print{',
      '  .sidebar,.topbar,.crumbs,.nav,.env,.actions,.btn,.k-topact,.no-print{display:none!important}',
      '  body{background:#fff!important}',
      '  .main,#view{padding:0!important;margin:0!important}',
      '  .page-head{margin:0 0 8px!important;padding:0!important;border:0!important}',
      '  .page-head h1{font-size:17pt!important}',
      '  .card{box-shadow:none!important;border:1px solid #b9c2cd!important;break-inside:avoid;page-break-inside:avoid;margin-bottom:10px!important}',
      '  .card-head{border-bottom:1px solid #b9c2cd!important}',
      '  .inp{border:0!important;border-bottom:1px dotted #333!important;border-radius:0!important;background:transparent!important;padding:2px 0!important}',
      '  textarea.inp{border:1px solid #b9c2cd!important;min-height:44px}',
      '  .table-wrap{border:0!important}',
      '  table.data th,table.data td{border-bottom:1px solid #d7dde5!important}',
      '  .sub-band{background:#fff!important;border:1px solid #b9c2cd!important;border-left:4px solid #000!important}',
      '  .m-sig,.po-sig{border:1px solid #b9c2cd!important;background:#fff!important}',
      '}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function printSheet(title, bodyHtml) {
    /* a paper copy carries its own heading, so a printed page is never a
       screenshot of a screen */
    var host = document.getElementById('rr-print-sheet');
    if (!host) {
      host = document.createElement('div');
      host.id = 'rr-print-sheet';
      host.style.display = 'none';
      document.body.appendChild(host);
    }
    host.innerHTML = '<h1 style="font-size:17pt;margin:0 0 2px">' + esc(title) + '</h1>' +
      '<div style="font-size:10pt;color:#444;margin-bottom:10px">HRE Solutions · Security Management System · Project National Sky</div>' +
      bodyHtml;
    return host;
  }
  function CLOCK() { return window.SMAO_CLOCK; }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function root() { return document.getElementById('rr-root'); }
  function paint(html) { var el = root(); if (el) el.innerHTML = html; }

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
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 180)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : []; });
  }

  function zones() {
    return (window.SMAO && window.SMAO.zones) ? window.SMAO.zones() : [];
  }

  /* Cairo wall clock to the UTC instant the database stores. */
  function cairoOffsetMinutes(d) {
    var p = window.SMAO_CLOCK.parts(d);
    if (!p) return 0;
    var utc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
    var wall = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi);
    return Math.round((wall - utc) / 60000);
  }

  function toUtcIso(day, hhmm) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
    if (!m) return null;
    var t = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '00:00'));
    var h = t ? parseInt(t[1], 10) : 0, mi = t ? parseInt(t[2], 10) : 0;
    var guess = Date.UTC(+m[1], +m[2] - 1, +m[3], h, mi, 0);
    for (var k = 0; k < 3; k++) {
      var off = cairoOffsetMinutes(new Date(guess));
      var next = Date.UTC(+m[1], +m[2] - 1, +m[3], h, mi, 0) - off * 60000;
      if (next === guess) break;
      guess = next;
    }
    return new Date(guess).toISOString();
  }

  /* ------------------------------------------------------------- the form */

  function fieldHtml(f, row) {
    var id = 'f-' + f.id;
    var v = row ? (row[f.id] !== undefined ? row[f.id] : (row.data && row.data[f.id])) : '';
    if (v === null || v === undefined) v = '';
    var attrs = ' id="' + id + '" name="' + f.id + '" data-rrfield="' + f.id + '"';
    var req = f.required ? '<span class="req" aria-hidden="true">*</span>' : '';
    var hint = f.hint ? '<p class="f-hint">' + esc(f.hint) + '</p>' : '';
    var control;
    switch (f.type) {
      case 'textarea':
        control = '<textarea class="inp ta" rows="' + (f.rows || 3) + '"' + attrs + '>' + esc(v) + '</textarea>';
        break;
      case 'date':
        control = '<input class="inp" type="date"' + attrs + ' value="' + esc(String(v).slice(0, 10)) + '">';
        break;
      case 'datetime':
        var d = v ? String(v).slice(0, 10) : '';
        var t = v && String(v).length > 10 ? CLOCK().fmtTime(v) : '';
        control = '<div class="dtpair"><input class="inp" type="date"' + attrs + ' value="' + esc(d) + '">' +
          '<input class="inp dt-time" type="text" inputmode="numeric" maxlength="5" data-rrtime="' + f.id + '" placeholder="HH:MM" value="' + esc(t) + '">' +
          '<span class="dt-hint">Cairo time, 24h</span></div>';
        break;
      case 'yesno':
        control = '<div class="radio-row">' + [['yes', 'Yes'], ['no', 'No']].map(function (o) {
          return '<label><input type="radio" name="' + id + '" data-rrfield="' + f.id + '" value="' + o[0] + '"' +
            (String(v) === o[0] ? ' checked' : '') + '> ' + o[1] + '</label>';
        }).join('') + '</div>';
        break;
      case 'select':
        control = '<select class="inp"' + attrs + '><option value="">Select</option>' +
          f.options.map(function (o) {
            return '<option' + (String(v) === o ? ' selected' : '') + '>' + esc(o) + '</option>';
          }).join('') + '</select>';
        break;
      case 'zone':
        control = '<select class="inp"' + attrs + '><option value="">Select a zone</option>' +
          zones().map(function (z) {
            var n = z.name || z;
            return '<option' + (String(v) === n ? ' selected' : '') + '>' + esc(n) + '</option>';
          }).join('') +
          (v && !zones().some(function (z) { return (z.name || z) === v; })
            ? '<option selected>' + esc(v) + '</option>' : '') + '</select>';
        break;
      case 'person':
        control = '<input class="inp" type="text" autocomplete="off"' + attrs + ' data-person-picker="1" value="' + esc(v) + '">';
        break;
      case 'company':
        control = '<input class="inp" type="text" autocomplete="off"' + attrs + ' data-person-picker="1" data-registry="company" value="' + esc(v) + '">';
        break;
      case 'file':
        control = '<input class="inp" type="text"' + attrs + ' value="' + esc(v) + '" placeholder="Name of the document held on file">' +
          '<p class="f-hint" hidden>The document is named here. The file itself is not stored yet, so its verification is declared below.</p>';
        break;
      case 'money':
        control = '<div class="money"><input class="inp" type="number" step="0.01" min="0"' + attrs + ' value="' + esc(v) + '">' +
          '<span class="dt-hint">EGP</span></div>';
        break;
      default:
        control = '<input class="inp" type="text"' + attrs + ' value="' + esc(v) + '">';
    }
    return '<div class="fld' + (f.wide ? ' wide' : '') + '"><label class="f-lbl" for="' + id + '">' + esc(f.label) + req + '</label>' +
      control + hint + '</div>';
  }

  var DECL_FIELDS = [
    { id: 'attachments_checked', label: 'Attachments checked and verified', type: 'yesno', wide: true,
      hint: 'Declared by the person who checked the document named on this record' },
    { id: 'checked_by', label: 'Checked by', type: 'text' },
    { id: 'checked_on', label: 'Date checked', type: 'date' }
  ];

  function hasDocs(k) {
    return k.fields.some(function (f) { return f.type === 'file'; });
  }

  function formHtml(kind, row) {
    var k = KINDS[kind];
    var scored = k.scored;
    return '<section class="card"><div class="card-head"><div><h2>' + (row ? 'Edit entry' : 'New entry') + '</h2>' +
      '<div class="sub">' + esc(k.name) + '</div></div></div>' +
      '<div class="card-body"><div class="f-grid">' +
      k.fields.map(function (f) { return fieldHtml(f, row); }).join('') +
      (hasDocs(k) ? DECL_FIELDS.map(function (f) { return fieldHtml(f, row); }).join('') : '') +
      (scored ? '<div class="fld wide"><label class="f-lbl">Score on the 5 by 5 matrix</label>' +
        '<div class="f-grid" style="margin:0">' +
        '<div class="fld"><label class="f-lbl" for="f-likelihood">Likelihood (1-5)</label>' +
        '<select class="inp" id="f-likelihood" data-rrfield="likelihood"><option value="">Select</option>' +
        [1, 2, 3, 4, 5].map(function (n) {
          var cur = row && row.likelihood === n;
          return '<option value="' + n + '"' + (cur ? ' selected' : '') + '>' + n + '</option>';
        }).join('') + '</select></div>' +
        '<div class="fld"><label class="f-lbl" for="f-impact">Impact (1-5)</label>' +
        '<select class="inp" id="f-impact" data-rrfield="impact"><option value="">Select</option>' +
        [1, 2, 3, 4, 5].map(function (n) {
          var cur = row && row.impact === n;
          return '<option value="' + n + '"' + (cur ? ' selected' : '') + '>' + n + '</option>';
        }).join('') + '</select></div>' +
        '<div class="fld"><label class="f-lbl">Score</label><div class="inp auto" id="rr-score">' +
        (row && row.score != null ? row.score : '—') + '</div>' +
        '<p class="f-hint" hidden>Likelihood times impact. The database computes it; it is never typed.</p></div>' +
        '</div></div>' : '') +
      '</div>' +
      '<div class="actions" style="margin-top:12px">' +
      '<button class="btn" data-rr="print" data-kind="' + kind + '">Print or save as PDF</button>' +
      '<button class="btn btn-accent" data-rr="save" data-kind="' + kind + '"' + (row ? ' data-id="' + esc(row.id) + '"' : '') + '>Save</button>' +
      '<button class="btn btn-ghost" data-rr="cancel">Cancel</button>' +
      '<span class="small muted" id="rr-msg"></span></div></div></section>';
  }

  /* ------------------------------------------------------------- the list */

  function cell(row, col) {
    if (col === 'likelihood' || col === 'impact' || col === 'score') {
      return row[col] == null ? '—' : String(row[col]);
    }
    var v = row[col] !== undefined ? row[col] : (row.data ? row.data[col] : undefined);
    if (v === undefined || v === null || v === '') return '—';
    if (/^\d{4}-\d{2}-\d{2}/.test(String(v)) && col !== 'quantity' && col !== 'policy_no') {
      return CLOCK().fmtStamp(v);
    }
    return String(v);
  }

  function head(col) {
    return col.replace(/_/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  function listHtml(kind) {
    var k = KINDS[kind];
    var st = state.list;
    if (!st) return '<p>Reading…</p>';
    if (st.error) return '<p style="color:#991b1b;font-size:13px">The register could not be read: ' + esc(st.error) + '</p>';
    if (!st.rows.length) {
      return '<p class="muted" hidden>No entries in this register yet. Press “New entry” to record the first one.</p>';
    }
    return window.SMAO_PAGED.controls(st, { label: k.name.toLowerCase(), placeholder: 'Search this register' }) +
      '<div class="table-wrap"><table class="data"><thead><tr>' +
      k.cols.map(function (c) { return '<th>' + esc(head(c)) + '</th>'; }).join('') +
      '<th></th></tr></thead><tbody>' +
      st.rows.map(function (r) {
        return '<tr>' + k.cols.map(function (c) {
          var raw = (r[c] !== undefined ? r[c] : (r.data ? r.data[c] : ''));
          var strong = (c === 'score' || c === k.titleField);
          return '<td' + (strong ? '><strong>' : ' class="muted">') + esc(cell(r, c)) + '</td>';
        }).join('') +
          '<td class="right"><button class="btn btn-sm btn-ghost" data-rr="edit" data-id="' + esc(r.id) + '">Open</button></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function load(kind) {
    if (!state.list || state.kind !== kind) {
      state.kind = kind;
      state.list = window.SMAO_PAGED.state({
        table: 'risk_items', select: '*', order: 'created_at.desc',
        search: ['title', 'site', 'owner', 'status'],
        filters: 'kind=eq.' + kind, key: 'rr-' + kind
      });
    }
    return window.SMAO_PAGED.fetch(state.list);
  }

  function render(kind) {
    var k = KINDS[kind];
    load(kind).then(function () {
      paint('<section class="card"><div class="card-head"><div><h2>' + esc(k.name) + '</h2>' +
        '<div class="sub">' + esc(k.blurb) + '</div></div>' +
        '<div class="right"><button class="btn btn-sm" data-rr="print">Print or save as PDF</button>' +
        '<span class="chip sub" style="margin-left:8px">' + (state.list.total == null ? '—' : state.list.total) +
        (state.list.total === 1 ? ' entry' : ' entries') + '</span>' +
        '<button class="btn btn-accent btn-sm" data-rr="new" style="margin-left:8px">New entry</button></div></div>' +
        '<div class="card-body">' + listHtml(kind) + '</div></section>' +
        (state.editing ? formHtml(kind, state.editing) : ''));
      var el = root();
      if (el) {
        window.SMAO_PAGED.wire(el, state.list, function () { render(kind); });
        if (window.SMAO_PEOPLE) window.SMAO_PEOPLE.attachAll();
      }
      var lk = document.getElementById('f-likelihood'), im = document.getElementById('f-impact'), sc = document.getElementById('rr-score');
      var calc = function () {
        var l = parseInt(lk && lk.value, 10), i = parseInt(im && im.value, 10);
        if (sc) sc.textContent = (l && i) ? String(l * i) : '—';
      };
      if (lk) lk.addEventListener('change', calc);
      if (im) im.addEventListener('change', calc);
    });
  }

  /* --------------------------------------------------------------- saving */

  function values(kind) {
    var k = KINDS[kind], out = {}, missing = [];
    (hasDocs(k) ? k.fields.concat(DECL_FIELDS) : k.fields).forEach(function (f) {
      if (f.type === 'yesno') {
        var picked = document.querySelector('input[name="f-' + f.id + '"]:checked');
        if (picked) out[f.id] = picked.value;
        return;
      }
      var el = document.getElementById('f-' + f.id);
      if (!el) return;
      if (f.type === 'file') {
        var nm = String(el.value || '').trim();
        if (nm) out[f.id] = nm;
        return;
      }
      var v = String(el.value || '').trim();
      if (f.required && !v) { missing.push(f.label); return; }
      if (f.type === 'datetime') {
        var t = document.querySelector('[data-rrtime="' + f.id + '"]');
        var time = t ? String(t.value || '').trim() : '';
        if (v && /^\d{1,2}:\d{2}$/.test(time)) {
          out[f.id] = toUtcIso(v, time);
        } else if (v) {
          out[f.id] = toUtcIso(v, '00:00');
        }
        return;
      }
      if (v) out[f.id] = v;
    });
    return { values: out, missing: missing };
  }

  function save(el) {
    var kind = el.getAttribute('data-kind');
    var id = el.getAttribute('data-id');
    var k = KINDS[kind];
    var v = values(kind);
    if (v.missing.length) {
      var m = document.getElementById('rr-msg');
      if (m) m.textContent = 'Still needed: ' + v.missing.join(', ') + '. Nothing was saved.';
      return;
    }
    var data = Object.assign({}, v.values);
    if (hasDocs(k)) {
      var named = k.fields.some(function (f) { return f.type === 'file' && v.values[f.id]; });
      if (named && String(v.values.attachments_checked || '') !== 'yes') {
        var md = document.getElementById('rr-msg');
        if (md) md.textContent = 'A document is named on this record: tick that it was checked and verified, with who checked it and when. Nothing was saved.';
        return;
      }
      if (named && (!v.values.checked_by || !v.values.checked_on)) {
        var md2 = document.getElementById('rr-msg');
        if (md2) md2.textContent = 'The declaration needs who checked the document and the date it was checked. Nothing was saved.';
        return;
      }
    }
    var row = {
      kind: kind,
      title: String(v.values[k.titleField] || k.name).slice(0, 200),
      data: data
    };
    ['zone', 'location'].forEach(function (f) { if (v.values[f]) row.site = v.values[f]; });
    if (v.values.owner) row.owner = v.values.owner;
    if (v.values.reported_by) row.owner = row.owner || v.values.reported_by;
    if (v.values.status) row.status = v.values.status;
    if (v.values.priority) row.priority = v.values.priority;
    if (v.values.person_kind) row.person_kind = v.values.person_kind;
    if (v.values.occurred_at) row.occurred_on = String(v.values.occurred_at).slice(0, 10);
    if (v.values.due_on) row.due_on = v.values.due_on;
    if (k.scored) {
      var l = document.getElementById('f-likelihood'), i = document.getElementById('f-impact');
      var lv = l && l.value ? parseInt(l.value, 10) : null;
      var iv = i && i.value ? parseInt(i.value, 10) : null;
      if (!lv || !iv) {
        var mm = document.getElementById('rr-msg');
        if (mm) mm.textContent = 'This register is scored on the 5 by 5 matrix: likelihood and impact are both needed. Nothing was saved.';
        return;
      }
      row.likelihood = lv; row.impact = iv;
    }
    var pin = document.getElementById('f-person_name');
    var cin = document.getElementById('f-company_name');
    var chain = Promise.resolve(null);
    if (pin && pin.value.trim() && window.SMAO_PEOPLE) {
      chain = window.SMAO_PEOPLE.resolve(pin).then(function (pid) { if (pid) row.person_id = pid; });
    }
    if (cin && cin.value.trim() && window.SMAO_PEOPLE) {
      chain = chain.then(function () {
        return window.SMAO_PEOPLE.resolveCompany(cin).then(function (cid) { if (cid) row.company_id = cid; });
      });
    }
    var msg = document.getElementById('rr-msg');
    if (msg) msg.textContent = 'Saving…';
    chain.then(function () {
      var body = [row];
      if (id) {
        return req('risk_items?id=eq.' + encodeURIComponent(id), {
          method: 'PATCH', prefer: 'return=representation', body: row
        });
      }
      return req('risk_items', { method: 'POST', prefer: 'return=representation', body: body });
    }).then(function () {
      state.editing = null;
      render(kind);
    }).catch(function (e) {
      var m2 = document.getElementById('rr-msg');
      if (m2) m2.textContent = e.message;
    });
  }

  /* --------------------------------------------------------------- screens */

  function band(kind) {
    var k = KINDS[kind];
    return '<div class="sub-band">' +
      '<span class="sub-k">Subcategory</span>' +
      '<span class="sub-v">' + esc(k.name) + '</span>' +
      '<span class="sub-main">Risk Management' + (k.scored ? ' · scored on the 5 by 5 matrix' : '') + '</span>' +
      '</div>';
  }

  function view(kind) {
    var k = KINDS[kind];
    if (!k) return { title: 'Risk Management', html: '<section class="card"><div class="card-body"><p>That register is not one of the risk registers.</p></div></section>' };
    window.SMAO_PAGED.css();
    printCss();
    state.editing = null;
    window.setTimeout(function () { render(kind); }, 0);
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

  /* clicks inside the register */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-rr]') : null;
    if (!t) return;
    var act = t.getAttribute('data-rr');
    var kind = state.kind;
    if (!kind) return;
    if (act === 'new') { state.editing = {}; render(kind); return; }
    if (act === 'cancel') { state.editing = null; render(kind); return; }
    if (act === 'edit') {
      var id = t.getAttribute('data-id');
      var row = (state.list.rows || []).filter(function (r) { return r.id === id; })[0];
      state.editing = row || null;
      render(kind);
      return;
    }
    if (act === 'print') { printCss(); window.print(); return; }
    if (act === 'save') { save(t); }
  });

  if (window.SMAO_NOTICES) window.SMAO_NOTICES.onClear(function () { state.msg = ''; state.err = ''; });
  window.SMAO_RISKREG = { view: view, kinds: KINDS };
})();
