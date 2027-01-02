/* HRE Solutions · Security Management
   Policies and Procedures.

   He has no policy file to import, so this is a form he fills himself or fills
   from a Word file he uploads. A policy and a procedure are the same record
   with a different kind: a procedure names the policy it serves. Every document
   carries its owner, its last review date and its status, its steps, who has
   read it, and it prints. */
(function () {
  'use strict';

  var state = { docs: [], acks: [], amend: [], q: '', kind: 'all', status: 'all', owner: 'all', open: null, err: '', msg: '' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cfg() { return window.SMAO.config.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function token() { var s = sess() || {}; return s.token || cfg().supabaseAnonKey; }
  function headers(extra) {
    var h = { 'Content-Type': 'application/json', apikey: cfg().supabaseAnonKey, Authorization: 'Bearer ' + token() };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  function req(path, opts) {
    opts = opts || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      method: opts.method || 'GET', headers: headers(opts.headers), body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 200)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : null; });
  }
  /* the site's clock, Africa/Cairo, with the offset stated (assets/clock.js) */
  function stamp(iso) { return window.SMAO_CLOCK.fmtStamp(iso); }
  function day(iso) { return iso ? window.SMAO_CLOCK.fmtDate(String(iso).slice(0, 10)) : '—'; }
  /* The database keeps the approval workflow; the screen says it in his words. */
  function statusInfo(st) {
    if (st === 'effective') return { label: 'Approved', cls: 'ok' };
    if (st === 'draft') return { label: 'Draft', cls: '' };
    if (st === 'awaiting_om') return { label: 'Awaiting Operations Manager', cls: 'warn' };
    if (st === 'awaiting_ceo') return { label: 'Awaiting Executive Director', cls: 'warn' };
    if (st === 'superseded') return { label: 'Superseded', cls: '' };
    if (st === 'rejected') return { label: 'Rejected', cls: '' };
    return { label: st || 'Draft', cls: '' };
  }
  function chip(st) { var i = statusInfo(st); return '<span class="chip ' + i.cls + '">' + esc(i.label) + '</span>'; }
  function root() { return document.getElementById('view'); }
  function paint(html) { var el = root(); if (el) el.innerHTML = html; }
  function canEdit() {
    var s = sess() || {};
    return s.role === 'security_manager' || s.role === 'administrator';
  }

  /* The whole set is needed on this screen: a procedure looks its parent policy
     up, a revision chain is read from the same list, and the acknowledgements
     are counted against the document on screen. So it is read in pages until
     the table is exhausted, never cut off at a fixed number. */
  function fetchAll(path, size) {
    var out = [], page = 0;
    var step = function () {
      return req(path + '&limit=' + size + '&offset=' + (page * size)).then(function (rows) {
        out = out.concat(rows || []);
        if (rows && rows.length === size) { page += 1; return step(); }
        return out;
      });
    };
    return step();
  }

  function load() {
    paint('<section class="card"><div class="card-body"><p>Reading the controlled documents…</p></div></section>');
    return Promise.all([
      fetchAll('policy_documents?select=*,policy_steps(*)&order=kind.asc,number.asc,revision.desc', 1000),
      fetchAll('policy_acknowledgements?select=*&order=acknowledged_at.desc', 1000)
    ]).then(function (r) {
      state.docs = (r[0] || []).map(function (d) { d.steps = (d.policy_steps || []).slice().sort(function (a, b) { return a.position - b.position; }); return d; });
      state.acks = r[1] || [];
      state.loaded = true;
      return true;
    }).catch(function (e) {
      paint('<section class="card"><div class="card-body"><p>The section could not load: ' + esc(e.message) + '</p></div></section>');
      return false;
    });
  }

  /* The revision shown for a number is the one in force. A draft revision never
     displaces it: the draft is named on the row instead. Where nothing is in
     force yet, the newest revision is the one shown. */
  function current(list) {
    var by = {};
    list.forEach(function (d) { (by[d.number] = by[d.number] || []).push(d); });
    return Object.keys(by).map(function (n) {
      var revs = by[n];
      for (var i = 0; i < revs.length; i++) { if (revs[i].status === 'effective') return revs[i]; }
      return revs[0];
    });
  }
  /* a revision written after the one on screen, not yet in force */
  function draftAfter(d) {
    var out = null;
    state.docs.forEach(function (x) {
      if (x.number === d.number && x.revision > d.revision && x.status !== 'superseded') {
        if (!out || x.revision > out.revision) out = x;
      }
    });
    return out;
  }
  function owners() {
    var set = {};
    state.docs.forEach(function (d) { if (d.owner_name) set[d.owner_name] = 1; });
    return Object.keys(set).sort();
  }
  function ackCount(d) {
    return state.acks.filter(function (a) { return a.document_id === d.id && a.revision === d.revision; }).length;
  }
  function matches(d) {
    if (state.kind !== 'all' && d.kind !== state.kind) return false;
    if (state.status !== 'all') {
      var isDraft = d.status === 'draft';
      if (state.status === 'draft' && !isDraft) return false;
      if (state.status === 'approved' && d.status !== 'effective') return false;
      if (state.status === 'approval' && d.status !== 'awaiting_om' && d.status !== 'awaiting_ceo') return false;
    }
    if (state.owner !== 'all' && (d.owner_name || '') !== state.owner) return false;
    if (state.due) {
      if (!d.review_due) return false;
      var t = P.todayKey();
      if (String(d.review_due).slice(0, 10) > t.add60) return false;
    }
    var q = state.q.trim().toLowerCase();
    if (!q) return true;
    return [d.number, d.title, d.owner_name, d.body, d.statement].join(' ').toLowerCase().indexOf(q) >= 0;
  }

  /* The two registers. The route decides which one is open; each shows only its
     own kind, so a policy register holds policies and a procedure register holds
     procedures, and nothing has to be filtered by hand. */
  function lock() {
    var path = (location.hash || '').replace(/^#/, '');
    if (/^\/policy\/procedures/.test(path)) return 'procedure';
    if (/^\/policy(\/|$)/.test(path)) return 'policy';
    return null;
  }

  function listView() {
    var lk = lock();
    state.kind = lk || 'all';
    var docs = current(state.docs);
    var shown = docs.filter(matches);
    var pol = docs.filter(function (d) { return d.kind === 'policy'; });
    var pro = docs.filter(function (d) { return d.kind === 'procedure'; });
    var drafts = state.docs.filter(function (d) { return d.status === 'draft'; });
    var approved = docs.filter(function (d) { return d.status === 'effective'; });

    function row(d) {
      var parent = d.parent_id ? docs.filter(function (x) { return x.id === d.parent_id; })[0] : null;
      var later = draftAfter(d);
      return '<tr><td class="mono">' + esc(d.number) + '</td>' +
        '<td><a href="#/policy/' + esc(d.id) + '"><strong>' + esc(d.title) + '</strong></a>' +
          (parent ? '<div class="small muted">serves ' + esc(parent.number) + ' ' + esc(parent.title) + '</div>' : '') + '</td>' +
        '<td>' + esc(d.owner_name || '—') + '</td>' +
        '<td class="muted">' + esc(d.review_due ? day(d.review_due) : (d.last_reviewed ? day(d.last_reviewed) : '—')) + '</td>' +
        '<td>Rev ' + d.revision + (later ? '<div class="small muted">Rev ' + later.revision + ' draft in progress</div>' : '') + '</td>' +
        '<td>' + chip(d.status) + '</td>' +
        '<td class="num">' + ackCount(d) + '</td></tr>';
    }

    var rows = shown.length
      ? shown.map(row).join('')
      : '<tr><td colspan="7" class="muted">Nothing matches. Clear the search, or write the first policy above.</td></tr>';

    return '<div class="page-head"><div><p class="eyebrow">Policy and procedures</p><h1>' +
        (lk === 'procedure' ? 'Procedures' : 'Policy') + '</h1>' +
        '<p class="lede">' + (lk === 'procedure'
          ? 'Every procedure with the policy it serves. Open one to read its steps.'
          : 'Every policy with its owner, its next review and its status. Open one to read it, see the procedures underneath it, and who has read it.') +
        '</p></div></div>' +
      '<div class="po-top">' +
        '<div class="po-tile"><span class="k">Policies</span><span class="v">' + pol.length + '</span></div>' +
        '<div class="po-tile"><span class="k">Procedures</span><span class="v">' + pro.length + '</span></div>' +
        '<div class="po-tile"><span class="k">Drafts</span><span class="v">' + drafts.length + '</span></div>' +
        '<div class="po-tile"><span class="k">Approved</span><span class="v">' + approved.length + '</span></div>' +
      '</div>' +
      '<div class="actions k-topact no-print">' +
        (lk === 'procedure'
          ? '<a class="btn btn-accent" href="#/policy/new/procedure">New procedure</a>'
          : '<a class="btn btn-accent" href="#/policy/new/policy">New policy</a>') +
        '<button class="btn btn-ghost" data-po="print">Print the list</button>' +
      '</div>' +
      '<section class="card"><div class="card-head"><div><h2>Search</h2>' +
        '<div class="sub">By number, title, owner or a word in the text</div></div></div>' +
        '<div class="card-body"><div class="po-tools">' +
          '<input class="inp" id="po-q" type="search" placeholder="POL-SEC-01, fire, evacuation…" value="' + esc(state.q) + '" aria-label="Search documents">' +
          (lk ? '' : '<select class="inp" id="po-kind" aria-label="Kind"><option value="all">Policies and procedures</option>' +
            '<option value="policy"' + (state.kind === 'policy' ? ' selected' : '') + '>Policies only</option>' +
            '<option value="procedure"' + (state.kind === 'procedure' ? ' selected' : '') + '>Procedures only</option></select>') +
          '<label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="po-due"' +
            (state.due ? ' checked' : '') + '> Reviews due in 60 days</label>' +
          '<select class="inp" id="po-status" aria-label="Status"><option value="all">Any status</option>' +
            '<option value="approved"' + (state.status === 'approved' ? ' selected' : '') + '>Approved</option>' +
            '<option value="draft"' + (state.status === 'draft' ? ' selected' : '') + '>Draft</option>' +
            '<option value="approval"' + (state.status === 'approval' ? ' selected' : '') + '>In approval</option></select>' +
          '<select class="inp" id="po-owner" aria-label="Owner"><option value="all">Any owner</option>' +
            owners().map(function (o) { return '<option value="' + esc(o) + '"' + (state.owner === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') +
          '</select>' +
          '<span class="small muted">' + shown.length + ' of ' + docs.length + '</span>' +
        '</div></div></section>' +
      '<section class="card"><div class="card-head"><div><h2>Documents</h2>' +
        '<div class="sub">Newest revision of each number</div></div>' +
        '<div class="right">' + (canEdit() ? '<span class="chip ok">You can write here</span>' : '<span class="chip">Read only</span>') + '</div></div>' +
        '<div class="table-wrap"><table class="data"><thead><tr><th>Number</th><th>Title</th><th>Owner</th>' +
        '<th>Next review</th><th>Revision</th><th>Status</th><th class="num">Have read</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div class="card-foot"><span class="small muted">A draft is yours until it is approved. Approving needs the Operations Manager and then the Executive Director.</span></div></section>';
  }

  /* Today and today plus sixty, as calendar days on the site's clock. */
  function todayKey() {
    var t = (window.SMAO_CLOCK && window.SMAO_CLOCK.today) ? window.SMAO_CLOCK.today() : new Date().toISOString().slice(0, 10);
    var d = new Date(t + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + 60);
    return { today: String(t).slice(0, 10), add60: d.toISOString().slice(0, 10) };
  }

  if (window.SMAO_NOTICES) window.SMAO_NOTICES.onClear(function () { state.msg = ''; state.err = ''; });
  window.SMAO_POLICY = { state: state, load: load, listView: listView, esc: esc, chip: chip, day: day, stamp: stamp, req: req, canEdit: canEdit, sess: sess, todayKey: todayKey };
})();
/* ── the document, the form, and the actions ────────────────────────────── */
(function () {
  'use strict';
  var P = window.SMAO_POLICY;
  var esc = P.esc, state = P.state;

  function css() {
    if (document.getElementById('po-style')) return;
    var st = document.createElement('style');
    st.id = 'po-style';
    st.textContent = [
      '.po-top{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 12px}',
      '.po-tile{flex:1 1 150px;background:#fff;border:1px solid #e3e8ef;border-radius:12px;padding:12px 14px}',
      '.po-tile .k{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#64748b}',
      '.po-tile .v{display:block;font-size:26px;font-weight:700;color:#0f172a;font-variant-numeric:tabular-nums}',
      '.po-tools{display:flex;gap:10px;flex-wrap:wrap;align-items:center}',
      '.po-tools .inp{flex:1 1 180px}',
      '.po-doc .po-num{font-family:ui-monospace,monospace;font-size:12px;color:#1d4ed8;letter-spacing:.04em}',
      '.po-body p{margin:0 0 10px;line-height:1.65;color:#1f2937}',
      '.po-body .po-h{font-size:13px;font-weight:700;color:#0f1a2b;margin:16px 0 6px;letter-spacing:-.01em}',
      '@media print{.po-body p{margin:0 0 5px;line-height:1.45}.po-body .po-h{font-size:11pt;margin:9px 0 3px}.po-doc .card-body{padding:10px 0 0}.card{margin-bottom:8px}.sign-block .sg{padding:8px 10px}}',
      '.po-steps{margin:0;padding-left:22px}.po-steps li{margin:0 0 8px;line-height:1.55}',
      '.po-approve{margin-top:14px}',
      '.po-sigs{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:8px 0}',
      '.po-sig{border:1px solid #e3e8ef;border-radius:10px;padding:10px 12px;background:#fff;min-height:78px}',
      '.po-sig.blank{border-style:dashed;background:#fbfcfe}',
      '.po-lvl{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#64748b;margin-bottom:6px}',
      '.po-nm{font-weight:600;color:#0f172a}',
      '.po-nm .rule{display:block;border-bottom:1px solid #cbd5e1;height:16px}',
      '.po-ti{font-size:12px;color:#64748b;margin-top:4px}',
      '.po-state{margin:6px 0 0;font-size:13px;color:#334155}',
      '.po-form{display:grid;grid-template-columns:1fr 1fr;gap:12px}',
      '.po-form .wide{grid-column:1 / -1}',
      '@media (max-width:760px){.po-form{grid-template-columns:1fr}.po-sigs{grid-template-columns:1fr}}',
      '@media print{@page{size:A4;margin:16mm}.no-print{display:none!important}',
      '.card{box-shadow:none!important;border:none!important}.po-sig{break-inside:avoid}}'
    ].join('');
    document.head.appendChild(st);
  }

  function field(label, id, value, opts) {
    opts = opts || {};
    return '<div class="fld' + (opts.wide ? ' wide' : '') + '"><label class="f-lbl" for="' + id + '">' + esc(label) + '</label>' +
      (opts.area
        ? '<textarea class="inp" id="' + id + '" rows="' + (opts.rows || 6) + '">' + esc(value || '') + '</textarea>'
        : (opts.select
          ? '<select class="inp" id="' + id + '">' + opts.select + '</select>'
          : '<input class="inp" id="' + id + '" type="' + (opts.type || 'text') + '" value="' + esc(value || '') + '">')) +
      (opts.hint ? '<p class="f-hint">' + esc(opts.hint) + '</p>' : '') + '</div>';
  }

  /* Who signs which stage. The Operations Manager signs first, the Executive
     Director after him, and the document is in force only after both. */
  function signActions(d) {
    var s = P.sess() || {}, role = s.role || '', out = '';
    if (d.status === 'draft' && P.canEdit()) {
      out += '<button class="btn btn-accent" data-po="send-approval" data-id="' + esc(d.id) + '">Send to the Operations Manager</button>';
    }
    if (d.status === 'awaiting_om' && role === 'operation_manager') {
      out += '<button class="btn btn-accent" data-po="sign-om" data-id="' + esc(d.id) + '">Sign · Operations Manager</button>';
    }
    if (d.status === 'awaiting_ceo' && role === 'ceo') {
      out += '<button class="btn btn-accent" data-po="sign-ceo" data-id="' + esc(d.id) + '">Sign · Executive Director</button>';
    }
    return out ? '<div class="k-actions" style="margin-top:12px">' + out + '</div>' : '';
  }

  function approvalBlock(d) {
    function sig(label, level, n, t, at) {
      var signed = !!n;
      return '<div class="po-sig ' + (signed ? 'signed' : 'blank') + '"><div class="po-lvl">' + esc(label) + '</div>' +
        '<div class="po-nm">' + (signed ? esc(n) : '<span class="rule"></span>') + '</div>' +
        '<div class="po-ti">' + (signed ? esc(t || '') + (at ? ' · ' + P.stamp(at) : '') : esc(level)) + '</div></div>';
    }
    var line = d.status === 'effective' ? 'In force since ' + P.stamp(d.ceo_at || d.om_at) + '.'
      : d.status === 'awaiting_ceo' ? 'The Operations Manager signed on ' + P.stamp(d.om_at) + '. Not in force until the CEO signs.'
      : d.status === 'awaiting_om' ? 'Waiting for the Operations Manager. The Executive Director signs after him.'
      : d.status === 'rejected' ? 'Rejected. It never took effect.'
      : d.status === 'superseded' ? 'Superseded by a later revision. Kept for the record.'
      : 'Draft. Nobody has signed.';
    return '<section class="card po-approve"><div class="card-head"><div><h2>Approval</h2>' +
      '<div class="sub">Both signatures are needed before a document is in force</div></div></div>' +
      '<div class="card-body"><div class="po-sigs">' +
        sig('Prepared by', 'Name and title', d.prepared_name, d.prepared_title, d.prepared_at) +
        sig('Approved by, level 1', 'Operations Manager', d.om_name, d.om_title, d.om_at) +
        sig('Approved by, level 2', 'Executive Director', d.ceo_name, d.ceo_title, d.ceo_at) +
      '</div><p class="po-state">' + esc(line) + '</p>' + signActions(d) + '</div></section>';
  }

  function ackBlock(d) {
    var rows = state.acks.filter(function (a) { return a.document_id === d.id && a.revision === d.revision; });
    var mine = (P.sess() || {}).name || (P.sess() || {}).username || '';
    var already = rows.some(function (a) { return a.person_name === mine; });
    return '<section class="card"><div class="card-head"><div><h2>Who has read it</h2>' +
      '<div class="sub">' + rows.length + (rows.length === 1 ? ' person has' : ' people have') + ' read revision ' + d.revision + ' and agreed to it</div></div>' +
      '<div class="right no-print">' + (already ? '<span class="chip ok">You have read it</span>'
        : '<button class="btn btn-sm btn-accent" data-po="ack" data-id="' + esc(d.id) + '">Record that I have read it</button>') + '</div></div>' +
      (rows.length
        ? '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Role</th><th>Code</th><th>Read on</th></tr></thead><tbody>' +
          rows.map(function (a) {
            return '<tr><td><strong>' + esc(a.person_name) + '</strong></td><td>' + esc(a.role || '—') + '</td>' +
              '<td class="mono">' + esc(a.person_code || '—') + '</td><td class="muted">' + P.stamp(a.acknowledged_at) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div class="card-body"><p class="muted">Nobody has recorded reading this revision yet.</p></div>') +
      '</section>';
  }

  function docView(d) {
    var docs = state.docs;
    var kids = docs.filter(function (x) { return x.parent_id === d.id; });
    var parent = d.parent_id ? docs.filter(function (x) { return x.id === d.parent_id; })[0] : null;
    var steps = d.steps || [];
    var bodyText = d.body || '';
    /* One line is one block. A short line with no full stop is a heading, which
       is how a Word file reads once its text lands here: headings stand out and
       paragraphs are spaced, on the screen and on paper. */
    var bodyLines = bodyText.split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
    var bodyHtml = bodyLines.length
      ? bodyLines.map(function (l) {
          var isHead = l.split(/\s+/).length <= 8 && l.length <= 70 && !/[.,;:]$/.test(l) && /^[A-Z0-9]/.test(l);
          return isHead ? '<h3 class="po-h">' + esc(l) + '</h3>' : '<p>' + esc(l) + '</p>';
        }).join('')
      : '<p class="muted">No text yet. ' + (P.canEdit() ? 'Use Edit to write it or upload a Word file.' : '') + '</p>';
    return '<div class="actions k-topact no-print"><a class="btn btn-ghost" href="#/policy">All documents</a>' +
        (P.canEdit() ? '<a class="btn" href="#/policy/' + esc(d.id) + '/edit">Edit</a>' : '') +
        (P.canEdit() ? '<button class="btn" data-po="amend" data-id="' + esc(d.id) + '">Amend</button>' : '') +
        '<button class="btn btn-accent" data-po="print">Print or save as PDF</button></div>' +
      '<section class="card po-doc"><div class="card-head"><div>' +
        '<div class="po-num">' + esc(d.number) + ' · revision ' + d.revision + ' · ' + (d.kind === 'policy' ? 'Policy' : 'Procedure') + '</div>' +
        '<h2>' + esc(d.title) + '</h2>' +
        '<div class="sub">Owner: ' + esc(d.owner_name || '—') + ' · last review: ' + esc(d.last_reviewed ? P.day(d.last_reviewed) : '—') +
          (parent ? ' · serves ' + esc(parent.number) + ' ' + esc(parent.title) : '') + '</div></div>' +
        '<div class="right">' + P.chip(d.status) + '</div></div>' +
        '<div class="card-body po-body">' + bodyHtml + '</div></section>' +
      (steps.length
        ? '<section class="card"><div class="card-head"><div><h2>Steps</h2><div class="sub">Numbered, in the order they are carried out</div></div></div>' +
          '<div class="card-body"><ol class="po-steps">' + steps.map(function (s) { return '<li>' + esc(s.text) + '</li>'; }).join('') + '</ol></div></section>'
        : (d.kind === 'procedure'
          ? '<section class="card"><div class="card-body"><p class="muted">This procedure has no steps yet. ' +
            (P.canEdit() ? 'Use Edit to add them, one per line.' : '') + '</p></div></section>' : '')) +
      approvalBlock(d) + ackBlock(d) +
      (kids.length
        ? '<section class="card"><div class="card-head"><div><h2>Procedures under this policy</h2></div></div>' +
          '<div class="table-wrap"><table class="data"><thead><tr><th>Number</th><th>Title</th><th>Status</th></tr></thead><tbody>' +
          kids.map(function (k) { return '<tr><td class="mono">' + esc(k.number) + '</td><td><a href="#/policy/' + esc(k.id) + '">' +
            esc(k.title) + '</a></td><td>' + P.chip(k.status) + '</td></tr>'; }).join('') + '</tbody></table></div></section>' : '');
  }

  function formView(kind, id) {
    var d = id ? state.docs.filter(function (x) { return x.id === id; })[0] : null;
    var isProc = (d ? d.kind : kind) === 'procedure';
    var policies = state.docs.filter(function (x) { return x.kind === 'policy'; });
    var stepText = d && d.steps ? d.steps.map(function (s) { return s.text; }).join('\n') : '';
    var parentOpts = '<option value="">— none —</option>' + policies.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (d && d.parent_id === p.id ? ' selected' : '') + '>' + esc(p.number + ' · ' + p.title) + '</option>';
    }).join('');
    return '<div class="actions k-topact no-print"><a class="btn btn-ghost" href="#/policy">All documents</a></div>' +
      '<section class="card"><div class="card-head"><div><h2>' + (d ? 'Edit ' + (isProc ? 'procedure' : 'policy') : 'New ' + (isProc ? 'procedure' : 'policy')) + '</h2>' +
        '<div class="sub">' + (d ? esc(d.number) + ' · revision ' + d.revision : 'Nothing is saved until you press Save') + '</div></div></div>' +
      '<div class="card-body"><div class="po-form">' +
        field('Title', 'pof-title', d ? d.title : '', { wide: true, hint: 'One line naming the document' }) +
        field(isProc ? 'Procedure number' : 'Policy number', 'pof-number', d ? d.number : (isProc ? 'PRO-' : 'POL-'), { hint: 'For example POL-SEC-01' }) +
        field('Owner', 'pof-owner', d ? d.owner_name : '', { hint: 'Who is answerable for this document' }) +
        field('Last review date', 'pof-review', d && d.last_reviewed ? d.last_reviewed : '', { type: 'date' }) +
        (isProc ? field('Serves which policy', 'pof-parent', '', { select: parentOpts, wide: true }) : '') +
        '<div class="fld wide"><label class="f-lbl" for="po-docx">Fill the text from a Word file</label>' +
          '<input class="inp" id="po-docx" type="file" accept=".docx">' +
          '<p class="f-hint">Choose a .docx and its text lands in the box below, ready to edit. Nothing is uploaded anywhere: the file is read in this page.</p></div>' +
        field('Text', 'pof-text', d ? d.body : '', { area: true, rows: 14, wide: true, hint: 'Paste the policy or procedure here, or let the Word file fill it' }) +
        (isProc ? field('Steps', 'pof-steps', stepText, { area: true, rows: 8, wide: true, hint: 'One step per line. They are numbered in the order written.' }) : '') +
      '</div>' +
      '<div class="k-actions" style="margin-top:12px"><button class="btn btn-accent" data-po="save" data-id="' + esc(d ? d.id : '') + '" data-kind="' + (isProc ? 'procedure' : 'policy') + '">Save</button>' +
        '<span class="small muted" id="po-msg">' + (d ? 'Editing revision ' + d.revision : 'A new document starts as a draft.') + '</span></div>' +
      '</div></section>';
  }

  /* A .docx is a zip; the text lives in word/document.xml. Read it here, in the
     page, so the file never leaves the device. */
  function docxText(file) {
    return file.arrayBuffer().then(function (ab) {
      var buf = new Uint8Array(ab), dv = new DataView(ab);
      var eocd = -1;
      for (var i = buf.length - 22; i >= 0 && i > buf.length - 66000; i--) {
        if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      }
      if (eocd < 0) throw new Error('That file is not a Word document.');
      var count = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true), target = null;
      for (var n = 0; n < count; n++) {
        if (dv.getUint32(off, true) !== 0x02014b50) break;
        var nameLen = dv.getUint16(off + 28, true), extraLen = dv.getUint16(off + 30, true), commLen = dv.getUint16(off + 32, true);
        var method = dv.getUint16(off + 10, true), compSize = dv.getUint32(off + 20, true), localOff = dv.getUint32(off + 42, true);
        var name = new TextDecoder().decode(buf.subarray(off + 46, off + 46 + nameLen));
        if (name === 'word/document.xml') { target = { method: method, compSize: compSize, localOff: localOff }; break; }
        off += 46 + nameLen + extraLen + commLen;
      }
      if (!target) throw new Error('That Word file has no document text.');
      var lh = target.localOff;
      var ln = dv.getUint16(lh + 26, true), le = dv.getUint16(lh + 28, true);
      var start = lh + 30 + ln + le;
      var data = buf.subarray(start, start + target.compSize);
      var read = target.method === 0
        ? Promise.resolve(data)
        : new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
            .then(function (b) { return new Uint8Array(b); });
      return read.then(function (bytes) {
        var xml = new TextDecoder().decode(bytes);
        return xml.replace(/<w:tab[^>]*\/>/g, '\t')
          .replace(/<\/w:p>/g, '\n')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
          .replace(/\n{3,}/g, '\n\n').trim();
      });
    });
  }

  /* The section renders from what the page already loaded, so it draws at once
     and the rest of the app keeps working the way it does everywhere else. */
  window.SMAO_POLICY.view = function () {
    css();
    if (P.bind) P.bind();
    var path = (location.hash || '').replace(/^#/, '');
    var mNew = path.match(/^\/policy\/new\/(policy|procedure)$/);
    var mEdit = path.match(/^\/policy\/([0-9a-f-]{36})\/edit$/);
    var mDoc = path.match(/^\/policy\/([0-9a-f-]{36})$/);
    if (!P.state.loaded) {
      P.load().then(function () { if (window.SMAO && window.SMAO.route) window.SMAO.route(); });
      return { title: 'Policies and procedures', html: '<section class="card"><div class="card-body"><p>Reading the controlled documents…</p></div></section>' };
    }
    if (mNew) return { title: 'New ' + mNew[1], html: formView(mNew[1], null) };
    if (mEdit) return { title: 'Edit document', html: formView(null, mEdit[1]) };
    if (mDoc) {
      var d = P.state.docs.filter(function (x) { return x.id === mDoc[1]; })[0];
      return { title: d ? d.title : 'Document', html: d ? docView(d) : '<section class="card"><div class="card-body"><p>That document was not found.</p></div></section>' };
    }
    return { title: 'Policies and procedures', html: P.listView() };
  };
  window.SMAO_POLICY.formView = formView;
  window.SMAO_POLICY.docxText = docxText;
  window.SMAO_POLICY.docView = docView;
})();
/* ── actions: search, save, read receipt, print, Word file ──────────────── */
(function () {
  'use strict';
  var P = window.SMAO_POLICY;
  var esc = P.esc, state = P.state;
  var bound = false;

  function val(id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
  /* A number typed on an Arabic keyboard arrives in Arabic-Indic digits. They
     are turned into the digits the number is stored with, so nothing is lost. */
  function digits(v) {
    return String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
  }
  var NUMBER_OK = /^[A-Z]{2,6}-[A-Z0-9]+(-[A-Z0-9]+)*$/;
  function msg(text) {
    /* A database refusal is never printed raw: it goes through the plain-words
       reporter so the page says what happened instead of quoting a Postgres
       code. Ordinary validation sentences stay beside the button. */
    if (/^\d{3}\s*\{|"code":"\d{5}"|violates|permission denied/i.test(String(text))) {
      if (window.SMAO_FAIL) { window.SMAO_FAIL(new Error(String(text)), 'policy'); return; }
    }
    var m = document.getElementById('po-msg');
    if (m) { m.textContent = text; return; }
    /* The form pages have no message line of their own: say it where the eye
       already is, instead of writing it into nothing. */
    if (/^(Saving…|Reading )/.test(text)) return;
    if (window.SMAO_FAIL) window.SMAO_FAIL(new Error(text), 'policy');
  }

  function reload() {
    state.loaded = false;
    return P.load().then(function () { state.loaded = true; });
  }

  function save(el) {
    var id = el.getAttribute('data-id');
    var kind = el.getAttribute('data-kind');
    var title = val('pof-title'), number = digits(val('pof-number')).toUpperCase().replace(/\s+/g, '');
    if (!title) { msg('The title is needed.'); return; }
    if (!number) { msg('The number is needed.'); return; }
    /* The prefix on its own is not a number: POL- or PRO- names nothing and
       would give two documents the same reference. */
    if (!NUMBER_OK.test(number)) {
      msg('The number needs a part after the prefix, like POL-SEC-01. Nothing was saved.');
      return;
    }
    var chosen = val('pof-status');
    var row = {
      kind: kind, number: number, title: title,
      owner_name: val('pof-owner') || null,
      last_reviewed: val('pof-review') || null,
      body: val('pof-text') || null,
      docx_name: state.docxName || null
    };
    var cur = id ? state.docs.filter(function (x) { return x.id === id; })[0] : null;
    if (!cur) row.status = 'draft';
    else if (chosen === 'effective' && cur.status !== 'effective') row.status = 'effective';
    else if (chosen === 'draft' && cur.status === 'effective') row.status = 'draft';
    if (kind === 'procedure') {
      var parent = val('pof-parent');
      row.parent_id = parent || null;
    }
    msg('Saving…');
    var work = id
      ? P.req('policy_documents?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: row, headers: { Prefer: 'return=representation' } })
      : P.req('policy_documents', { method: 'POST', body: row, headers: { Prefer: 'return=representation' } });
    work.then(function (rows) {
      var docId = id || (rows && rows[0] && rows[0].id);
      if (!docId) throw new Error('The document was not saved.');
      var stepsRaw = val('pof-steps');
      if (kind !== 'procedure' || !stepsRaw) return docId;
      var lines = stepsRaw.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      return P.req('policy_steps?document_id=eq.' + encodeURIComponent(docId), { method: 'DELETE' })
        .then(function () {
          if (!lines.length) return docId;
          return P.req('policy_steps', { method: 'POST', body: lines.map(function (t, i) { return { document_id: docId, position: i + 1, text: t }; }) })
            .then(function () { return docId; });
        });
    }).then(function (docId) {
      return reload().then(function () {
        location.hash = '#/policy/' + docId;
        if (window.SMAO && window.SMAO.route) window.SMAO.route();
      });
    }).catch(function (err) { msg(err.message); });
  }

  function acknowledge(el) {
    var id = el.getAttribute('data-id');
    var d = state.docs.filter(function (x) { return x.id === id; })[0];
    var s = P.sess() || {};
    if (!d) return;
    el.disabled = true;
    P.req('policy_acknowledgements', {
      method: 'POST', headers: { Prefer: 'return=representation' },
      body: [{
        document_id: d.id, revision: d.revision,
        person_name: s.name || s.username || 'Signed-in user',
        person_code: s.code || null, role: s.role || null
      }]
    }).then(function () { return reload(); }).then(function () {
      if (window.SMAO && window.SMAO.route) window.SMAO.route();
    }).catch(function (err) { el.disabled = false; window.alert(err.message); });
  }

  /* Amending never overwrites a document. It opens a new revision as a draft and
     leaves the current revision exactly as it was: still readable, still in
     force. The old revision is marked superseded only when the new revision is
     approved and in force, which the database does (migration-policy-supersede). */
  /* Each stage writes its own name and stamp, and the status that follows it. */
  function policySign(el, stage) {
    var id = el.getAttribute('data-id');
    var s = P.sess() || {};
    var now = new Date().toISOString();
    var row = {};
    if (stage === 'send') row = { status: 'awaiting_om', prepared_name: s.name || s.username || '',
      prepared_title: 'Security Manager', prepared_at: now };
    if (stage === 'om') row = { status: 'awaiting_ceo', om_by: s.uid || null, om_name: s.name || s.username || '',
      om_title: 'Operations Manager', om_at: now };
    if (stage === 'ceo') row = { status: 'effective', ceo_by: s.uid || null, ceo_name: s.name || s.username || '',
      ceo_title: 'Executive Director', ceo_at: now, effective_date: window.SMAO_CLOCK.today() };
    if (!id || !row.status) return;
    el.disabled = true;
    P.req('policy_documents?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: row })
      .then(function () { return P.load(); })
      .then(function () { if (window.SMAO && window.SMAO.route) window.SMAO.route(); })
      .catch(function (err) { el.disabled = false; window.alert(err.message); });
  }

  function amend(el) {
    var id = el.getAttribute('data-id');
    var d = state.docs.filter(function (x) { return x.id === id; })[0];
    if (!d) return;
    var ok = window.confirm('Start revision ' + (d.revision + 1) + ' of ' + d.number +
      '? The current revision stays readable and stays in force until the new revision is approved.');
    if (!ok) return;
    el.disabled = true;
    var row = {
      kind: d.kind, number: d.number, title: d.title, revision: d.revision + 1,
      status: 'draft', owner_name: d.owner_name, body: d.body,
      parent_id: d.parent_id, review_due: d.review_due, last_reviewed: d.last_reviewed
    };
    P.req('policy_documents', { method: 'POST', headers: { Prefer: 'return=representation' }, body: [row] })
      .then(function (rows) {
        var made = rows && rows[0];
        if (!made) throw new Error('The new revision was not created.');
        var steps = (d.steps || []).map(function (st) {
          return { document_id: made.id, position: st.position, text: st.text };
        });
        /* Nothing is written back to the revision this came from. It stays in
           force, unmarked, until the new revision is approved. */
        if (!steps.length) return made;
        return P.req('policy_steps', { method: 'POST', headers: { Prefer: 'return=representation' }, body: steps })
          .then(function () { return made; });
      })
      .then(function (made) {
        return P.load().then(function () {
          location.hash = '#/policy/' + made.id + '/edit';
          if (window.SMAO && window.SMAO.route) window.SMAO.route();
        });
      })
      .catch(function (err) { el.disabled = false; window.alert(err.message); });
  }

  function bind() {
    if (bound) return;
    bound = true;

    document.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'po-q') {
        state.q = e.target.value;
        var host = document.getElementById('view');
        if (host) {
          var caret = e.target.selectionStart;
          host.innerHTML = P.listView();
          var again = document.getElementById('po-q');
          if (again) { again.focus(); try { again.setSelectionRange(caret, caret); } catch (err) {} }
        }
      }
    });

    document.addEventListener('change', function (e) {
      var id = e.target && e.target.id;
      /* Only the list's own filter redraws the list. The form's status and
         owner boxes used to redraw it too, which threw away a half-filled
         document and looked like a save that did nothing. */
      if (id === 'po-kind') {
        state.kind = e.target.value;
        var host = document.getElementById('view');
        if (host) host.innerHTML = P.listView();
        return;
      }
      if (id === 'po-due') {
        state.due = !!e.target.checked;
        var host2 = document.getElementById('view');
        if (host2) host2.innerHTML = P.listView();
        return;
      }
      if (id === 'pof-status') { state.status = e.target.value; return; }
      if (id === 'pof-owner') { state.owner = e.target.value; return; }
      if ((id === 'po-docx' || id === 'pof-docx') && e.target.files && e.target.files[0]) {
        var file = e.target.files[0];
        msg('Reading ' + file.name + '…');
        P.docxText(file).then(function (text) {
          var box = document.getElementById('pof-text');
          if (box) { box.value = text; box.dispatchEvent(new Event('input', { bubbles: true })); }
          state.docxName = file.name;
          msg('Filled from ' + file.name + ' · ' + text.split(/\s+/).filter(Boolean).length + ' words. Edit it if anything needs changing, then Save.');
        }).catch(function (err) { msg(err.message); });
      }
    });

    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-po]');
      if (!el) return;
      var what = el.getAttribute('data-po');
      if (what === 'print') { window.print(); return; }
      if (what === 'save') { save(el); return; }
      if (what === 'ack') { acknowledge(el); return; }
      if (what === 'amend') { amend(el); return; }
      if (what === 'send-approval') { policySign(el, 'send'); return; }
      if (what === 'sign-om') { policySign(el, 'om'); return; }
      if (what === 'sign-ceo') { policySign(el, 'ceo'); return; }
    });
  }

  P.bind = bind;
})();
