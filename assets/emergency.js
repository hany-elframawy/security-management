/* HRE Solutions · Security Management
   Emergency plans, one per zone.

   Every zone the workspace covers carries its own plan: the scenarios, the
   exits and the evacuation route, the assembly point, the emergency numbers,
   who does what, the steps for each scenario, and where the extinguishers and
   the first aid kit are. It prints, and it carries its approval. */
(function () {
  'use strict';
  var SCEN = [
    ['fire', 'Fire', 'steps_fire'],
    ['evac', 'Evacuation', 'steps_evac'],
    ['explosion', 'Explosion', 'steps_explosion'],
    ['threat', 'Security threat', 'steps_threat'],
    ['power', 'Power cut', 'steps_power']
  ];
  var state = { plans: [], zones: [], loaded: false, err: '' };
  var bound = false;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cfg() { return window.SMAO.config.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function headers(extra) {
    var s = sess() || {};
    var h = { 'Content-Type': 'application/json', apikey: cfg().supabaseAnonKey, Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey) };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  function req(path, opts) {
    opts = opts || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      method: opts.method || 'GET', headers: headers(opts.headers), body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : null; });
  }
  /* the site's clock, Africa/Cairo, with the offset stated (assets/clock.js) */
  function day(v) { return v ? window.SMAO_CLOCK.fmtDate(String(v).slice(0, 10)) : '—'; }
  function stamp(v) { return window.SMAO_CLOCK.fmtStamp(v); }
  function canEdit() { var r = (sess() || {}).role; return r === 'security_manager' || r === 'administrator' || r === 'deputy_security_manager'; }
  /* A plan is approved by the Security Manager or the Administrator. */
  function canApprove() { var r = (sess() || {}).role; return r === 'security_manager' || r === 'administrator'; }
  function approverName() { return 'Security Manager'; }

  function css() {
    if (document.getElementById('em-style')) return;
    var st = document.createElement('style');
    st.id = 'em-style';
    st.textContent = [
      '.em-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}',
      '.em-card{background:#fff;border:1px solid #e3e8ef;border-radius:12px;padding:14px}',
      '.em-card h3{margin:0 0 4px;font-size:16px}',
      '.em-row{display:flex;gap:8px;margin:6px 0;font-size:13px}',
      '.em-row .k{width:120px;color:#64748b;flex:0 0 auto}',
      '.em-row .v{color:#0f172a}',
      '.em-none{color:#b45309;font-size:13px}',
      '.em-form{display:grid;grid-template-columns:1fr 1fr;gap:12px}',
      '.em-form .wide{grid-column:1/-1}',
      '.em-steps{margin:4px 0 0;padding-left:20px;font-size:13px;line-height:1.5}',
      '@media (max-width:760px){.em-form{grid-template-columns:1fr}}',
      '@media print{@page{size:A4;margin:16mm}.no-print{display:none!important}.em-card{break-inside:avoid;border:none;padding:0}}'
    ].join('');
    document.head.appendChild(st);
  }

  function load() {
    /* The zones come from the same list the Zones screen shows, so a zone that
       is on the register always has a place for its plan. */
    var zones = (window.SMAO && typeof window.SMAO.zones === 'function')
      ? Promise.resolve(window.SMAO.zones())
      : req('locations?select=id,name&order=name.asc');
    return Promise.all([
      req('zone_emergency_plans?select=*&order=zone_name.asc'),
      zones
    ]).then(function (r) {
      state.plans = r[0] || []; state.zones = r[1] || []; state.loaded = true; return true;
    }).catch(function (e) { state.err = e.message; state.loaded = true; return false; });
  }

  function planFor(zoneId) { return state.plans.filter(function (p) { return p.zone_id === zoneId; })[0] || null; }

  function listView() {
    var cards = state.zones.map(function (z) {
      var p = planFor(z.id);
      if (!p) {
        return '<div class="em-card"><h3>' + esc(z.name) + '</h3>' +
          '<p class="em-none" hidden>No emergency plan yet.</p>' +
          (canEdit() ? '<a class="btn btn-sm btn-accent" href="#/emergency/' + esc(z.id) + '">Write the plan</a>' : '') + '</div>';
      }
      return '<div class="em-card"><h3>' + esc(p.zone_name) + (p.is_sample ? ' <span class="chip pending">Sample</span>' : '') + '</h3>' +
        '<div class="em-row"><span class="k">Assembly point</span><span class="v">' + esc(p.assembly || '—') + '</span></div>' +
        '<div class="em-row"><span class="k">Exits</span><span class="v">' + esc(p.exits || '—') + '</span></div>' +
        '<div class="em-row"><span class="k">Equipment</span><span class="v">' + esc(p.equipment || '—') + '</span></div>' +
        '<div class="em-row"><span class="k">Status</span><span class="v">' + (p.status === 'approved' ? 'Approved ' + stamp(p.approved_at) : 'Draft') + '</span></div>' +
        '<a class="btn btn-sm" href="#/emergency/' + esc(z.id) + '">Open the plan</a></div>';
    }).join('');
    return '<div class="actions k-topact no-print"><button class="btn btn-accent" data-em="print">Print all plans</button>' +
        '<a class="btn btn-ghost" href="#/locations">Zones</a></div>' +
      (state.err ? '<section class="card"><div class="card-body"><p>The plans could not load: ' + esc(state.err) + '</p></div></section>' : '') +
      '<section class="card"><div class="card-head"><div><h2>Plans by zone</h2>' +
        '<div class="sub">' + state.plans.length + ' of ' + state.zones.length + ' zones have a plan</div></div></div>' +
        '<div class="card-body"><div class="em-grid">' + (cards || '<p class="muted" hidden>No zones are registered yet.</p>') + '</div></div></section>';
  }

  function planView(zoneId) {
    var z = state.zones.filter(function (x) { return x.id === zoneId; })[0];
    var p = planFor(zoneId);
    if (!z) return '<section class="card"><div class="card-body"><p>That zone was not found.</p></div></section>';
    if (!p) return formView(z, null);
    var scen = SCEN.map(function (s) {
      var text = p[s[2]] || '';
      return '<section class="card"><div class="card-head"><div><h2>' + esc(s[1]) + '</h2></div></div>' +
        '<div class="card-body">' + (text
          ? '<ol class="em-steps">' + text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ol>'
          : '<p class="muted" hidden>No steps written for this scenario.</p>') + '</div></section>';
    }).join('');
    return '<div class="actions k-topact no-print"><a class="btn btn-ghost" href="#/emergency">All plans</a>' +
        (canEdit() ? '<a class="btn" href="#/emergency/' + esc(zoneId) + '?edit=1">Edit</a>' : '') +
        (p.status !== 'approved' && canApprove() ? '<button class="btn btn-accent" data-em="approve-plan" data-zone="' + esc(p.zone_id) + '" data-name="' + esc(p.zone_name) + '">Approve this plan</button>' : '') +
        '<button class="btn btn-accent" data-em="print">Print or save as PDF</button></div>' +
      '<section class="card"><div class="card-head"><div><h2>' + esc(p.zone_name) + ' · emergency plan</h2>' +
        '<div class="sub">' + (p.status === 'approved' ? 'Approved by ' + esc(p.approved_by || '') + ' on ' + stamp(p.approved_at) : 'Draft, not approved') +
        ' · reviewed ' + day(p.reviewed_on) + '</div></div>' +
        '</div>' +
        '<div class="card-body">' +
          (p.status === 'approved' ? '' : '<div class="em-row"><span class="k">Approver</span><span class="v">' + esc(approverName()) + '</span></div>') +
          '<div class="em-row"><span class="k">Emergency exits</span><span class="v">' + esc(p.exits || '—') + '</span></div>' +
          '<div class="em-row"><span class="k">Evacuation route</span><span class="v">' + esc(p.route || '—') + '</span></div>' +
          '<div class="em-row"><span class="k">Assembly point</span><span class="v">' + esc(p.assembly || '—') + '</span></div>' +
          '<div class="em-row"><span class="k">Emergency numbers</span><span class="v">' + esc(p.numbers || '—') + '</span></div>' +
          '<div class="em-row"><span class="k">Who does what</span><span class="v">' + esc(p.roles || '—') + '</span></div>' +
          '<div class="em-row"><span class="k">Extinguishers, first aid</span><span class="v">' + esc(p.equipment || '—') + '</span></div>' +
        '</div></section>' + scen;
  }

  function field(label, id, value, opts) {
    opts = opts || {};
    return '<div class="fld' + (opts.wide ? ' wide' : '') + '"><label class="f-lbl" for="' + id + '">' + esc(label) + '</label>' +
      (opts.area ? '<textarea class="inp" id="' + id + '" rows="' + (opts.rows || 5) + '">' + esc(value || '') + '</textarea>'
                 : '<input class="inp" id="' + id + '" type="text" value="' + esc(value || '') + '">') +
      (opts.hint ? '<p class="f-hint">' + esc(opts.hint) + '</p>' : '') + '</div>';
  }

  function formView(z, p) {
    p = p || {};
    return '<div class="actions k-topact no-print"><a class="btn btn-ghost" href="#/emergency">All plans</a></div>' +
      '<section class="card"><div class="card-head"><div><h2>' + esc(z.name) + ' · emergency plan</h2>' +
        '<div class="sub" hidden>One step per line in each scenario; they are numbered in the order written</div></div></div>' +
        '<div class="card-body"><div class="em-form">' +
          field('Emergency exits', 'em-exits', p.exits, { hint: 'Every exit, with where it leads' }) +
          field('Assembly point', 'em-assembly', p.assembly, { hint: 'Where everyone gathers and who counts them' }) +
          field('Evacuation route', 'em-route', p.route, { wide: true, area: true, rows: 3 }) +
          field('Emergency numbers', 'em-numbers', p.numbers, { wide: true, area: true, rows: 3, hint: 'Police, fire, ambulance, the site manager, the control room' }) +
          field('Who does what', 'em-roles', p.roles, { wide: true, area: true, rows: 3, hint: 'Each post and what it does when the alarm sounds' }) +
          field('Extinguishers and first aid', 'em-equipment', p.equipment, { wide: true, area: true, rows: 3, hint: 'Where each extinguisher and the first aid kit are kept, and who checks them' }) +
          field('Last review date', 'em-review', p.reviewed_on || '', { hint: 'The date this plan was last looked at' }) +
          SCEN.map(function (s) { return field(s[1] + ' · steps', 'em-' + s[0], p[s[2]], { wide: true, area: true, rows: 4 }); }).join('') +
        '</div>' +
        '<div class="k-actions" style="margin-top:12px"><button class="btn btn-accent" data-em="save" data-zone="' + esc(z.id) + '" data-name="' + esc(z.name) + '">Save the plan</button>' +
        (p.status === 'approved' || !canApprove() ? '' : '<button class="btn" data-em="approve" data-zone="' + esc(z.id) + '" data-name="' + esc(z.name) + '">Approve this plan</button>') +
        '<span class="small muted" id="em-msg"></span></div></div></section>';
  }

  function val(id) { var e = document.getElementById(id); return e ? String(e.value || '').trim() : ''; }
  function msg(t) { var m = document.getElementById('em-msg'); if (m) m.textContent = t; }

  function collect(zoneId, zoneName) {
    var row = { zone_id: zoneId, zone_name: zoneName, reviewed_on: val('em-review') || null,
      exits: val('em-exits') || null, route: val('em-route') || null, assembly: val('em-assembly') || null,
      numbers: val('em-numbers') || null, roles: val('em-roles') || null, equipment: val('em-equipment') || null };
    SCEN.forEach(function (s) { row[s[2]] = val('em-' + s[0]) || null; });
    return row;
  }

  function save(el, approve) {
    var zoneId = el.getAttribute('data-zone'), zoneName = el.getAttribute('data-name');
    var row = collect(zoneId, zoneName);
    var s = sess() || {};
    if (approve) { row.status = 'approved'; row.approved_by = s.name || s.username || 'Signed-in user'; row.approved_at = new Date().toISOString(); }
    msg('Saving…');
    req('zone_emergency_plans?on_conflict=zone_id', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: [row]
    }).then(function () {
      return load();
    }).then(function () {
      /* Saving or approving closes the form: the plan comes back as the read
         view, so the new status is what the person sees. */
      location.hash = '#/emergency/' + encodeURIComponent(zoneId);
      if (window.SMAO && window.SMAO.route) window.SMAO.route();
    }).catch(function (e) { msg(e.message); });
  }

  /* Approval from the plan itself: only the status and the signature change,
     the text of the plan is left exactly as it is. */
  function approvePlan(el) {
    var zoneId = el.getAttribute('data-zone');
    var s = sess() || {};
    if (!zoneId) return;
    el.disabled = true;
    req('zone_emergency_plans?zone_id=eq.' + encodeURIComponent(zoneId), {
      method: 'PATCH', headers: { Prefer: 'return=minimal' },
      body: { status: 'approved', approved_by: s.name || s.username || 'Signed-in user', approved_at: new Date().toISOString() }
    }).then(function () { return load(); }).then(function () {
      if (window.SMAO && window.SMAO.route) window.SMAO.route();
    }).catch(function (e) { el.disabled = false; msg(e.message); });
  }

  function bind() {
    if (bound) return;
    bound = true;
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-em]');
      if (!el) return;
      var what = el.getAttribute('data-em');
      if (what === 'print') { window.print(); return; }
      if (what === 'save') { save(el, false); return; }
      if (what === 'approve') {
        if (!canApprove()) { window.alert('This role cannot approve a plan.'); return; }
        save(el, true); return;
      }
      if (what === 'approve-plan') { approvePlan(el); return; }
    });
  }

  if (window.SMAO_NOTICES) window.SMAO_NOTICES.onClear(function () { state.err = ''; });
  window.SMAO_EMERGENCY = {
    state: state, load: load, bind: bind,
    view: function () {
      css(); bind();
      var path = (location.hash || '').replace(/^#/, '').split('?')[0];
      var m = path.match(/^\/emergency\/([^\/]+)$/);
      if (!state.loaded) {
        load().then(function () { if (window.SMAO && window.SMAO.route) window.SMAO.route(); });
        return { title: 'Emergency plans', html: '<section class="card"><div class="card-body"><p>Reading the emergency plans…</p></div></section>' };
      }
      if (m) {
        var zoneId = decodeURIComponent(m[1]);
        var z = state.zones.filter(function (x) { return x.id === zoneId; })[0];
        var p = planFor(zoneId);
        var editing = /edit=1/.test(location.hash || '');
        var html = (z && (!p || editing)) ? formView(z, p) : planView(zoneId);
        return { title: z ? z.name + ' · emergency plan' : 'Emergency plan', html: html };
      }
      return { title: 'Emergency plans', html: listView() };
    }
  };
})();
