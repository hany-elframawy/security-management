/* ==========================================================================
   Security management all in one
   Single-page shell: sections, incident forms, dashboard, reports.
   No build step, no external dependencies.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- config */

  var CONFIG = {
    appName: 'Security management all in one',
    organisation: 'Security management all in one',
    version: '0.1.0',
    /* Data source. 'local' keeps nothing but the empty shell in this browser.
       Switch to 'supabase' only after the incident schema and its access rules
       are agreed; the adapter below refuses to write until then. */
    db: {
      mode: 'local',            // 'local' | 'supabase'
      supabaseUrl: '',          // e.g. https://<project-ref>.supabase.co
      supabaseAnonKey: '',      // publishable / anon key only — never service_role
      table: 'incidents'
    }
  };

  /* The three forms. Field lists are deliberately absent: they come from the
     incident template the client is sending, and are agreed before they are
     written into FORM_SCHEMA. */
  var INCIDENT_TYPES = [
    { id: 'theft',    name: 'Theft Incident',    code: 'THF', cls: 'theft',
      icon: 'i-theft',    blurb: 'Reported theft of property, assets or equipment.' },
    { id: 'sabotage', name: 'Sabotage incident', code: 'SAB', cls: 'sabotage',
      icon: 'i-sabotage', blurb: 'Deliberate damage or interference with property or operations.' },
    { id: 'fire',     name: 'Fire incident',     code: 'FIR', cls: 'fire',
      icon: 'i-fire',     blurb: 'Fire, smoke or combustion events on a site.' }
  ];

  var FORM_SCHEMA = { theft: null, sabotage: null, fire: null };

  var STATUS = {
    open:      { label: 'Open',      cls: '' },
    in_review: { label: 'In review', cls: 'info' },
    closed:    { label: 'Closed',    cls: 'ok' }
  };

  /* ----------------------------------------------------------------- data */

  var Store = {
    key: 'smao.incidents.v1',
    read: function () {
      try {
        var raw = window.localStorage.getItem(this.key);
        return raw ? JSON.parse(raw) : [];
      } catch (e) { return []; }
    },
    /* Writes stay closed until the schema and access rules are settled. */
    write: function () {
      throw new Error('Saving is disabled until the incident schema and access rules are agreed.');
    },
    list: function () {
      return this.read().slice().sort(function (a, b) {
        return String(b.created_at).localeCompare(String(a.created_at));
      });
    }
  };

  var previewOn = false;

  /* Envelope-only sample rows for layout review. They carry no incident detail,
     because the forms have no fields yet. Nothing here is saved. */
  function sampleRecords() {
    var out = [];
    var today = new Date();
    var plan = [
      ['theft', 0], ['fire', 0], ['theft', 0], ['sabotage', 1], ['theft', 1],
      ['fire', 1], ['theft', 2], ['theft', 2], ['sabotage', 2], ['theft', 3],
      ['fire', 3], ['theft', 4], ['sabotage', 4], ['theft', 5], ['theft', 6],
      ['fire', 6], ['theft', 8], ['sabotage', 9]
    ];
    var seq = { THF: 0, SAB: 0, FIR: 0 };
    var statuses = ['closed', 'closed', 'open', 'closed', 'in_review'];
    plan.forEach(function (p, i) {
      var type = INCIDENT_TYPES.filter(function (t) { return t.id === p[0]; })[0];
      var d = new Date(today.getFullYear(), today.getMonth() - p[1], Math.min(26, 3 + ((i * 7) % 22)));
      seq[type.code] += 1;
      out.push({
        id: type.code + '-' + d.getFullYear() + '-' + String(seq[type.code]).padStart(4, '0'),
        type: type.id,
        status: statuses[i % statuses.length],
        created_at: d.toISOString(),
        sample: true
      });
    });
    return out;
  }

  function records() { return previewOn ? sampleRecords() : Store.list(); }

  function typeOf(id) {
    return INCIDENT_TYPES.filter(function (t) { return t.id === id; })[0] || null;
  }

  function computeStats(rows) {
    var s = {
      total: rows.length,
      byType: { theft: 0, sabotage: 0, fire: 0 },
      byStatus: { open: 0, in_review: 0, closed: 0 },
      months: [],
      thisMonth: 0,
      last30: 0
    };
    var now = new Date();
    var monthKeys = [];
    for (var i = 11; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthKeys.push({ key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
                       label: d.toLocaleString('en-US', { month: 'short' }), count: 0 });
    }
    var cutoff = new Date(now.getTime() - 30 * 864e5);
    rows.forEach(function (r) {
      if (s.byType[r.type] !== undefined) s.byType[r.type] += 1;
      if (s.byStatus[r.status] !== undefined) s.byStatus[r.status] += 1;
      var d = new Date(r.created_at);
      if (isNaN(d)) return;
      var k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      var m = monthKeys.filter(function (x) { return x.key === k; })[0];
      if (m) m.count += 1;
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) s.thisMonth += 1;
      if (d >= cutoff) s.last30 += 1;
    });
    s.months = monthKeys;
    return s;
  }

  /* -------------------------------------------------------------- helpers */

  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(id, cls) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') +
           '><use href="#' + id + '"/></svg>';
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function fmtStamp(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
           ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
  function statusChip(st) {
    var m = STATUS[st] || { label: '—', cls: '' };
    return '<span class="chip ' + m.cls + '">' + esc(m.label) + '</span>';
  }
  function typeTag(id) {
    var t = typeOf(id);
    if (!t) return '—';
    return '<span class="t-type t-' + t.cls + '"><span class="swatch"></span>' + esc(t.name) + '</span>';
  }
  function previewChip() {
    return previewOn ? '<span class="chip sample"><span class="dot"></span>Sample data — not saved</span>' : '';
  }
  function emptyState(title, text, iconId) {
    return '<div class="empty"><div class="ei">' + icon(iconId || 'i-report') + '</div>' +
      '<h4>' + esc(title) + '</h4><p>' + esc(text) + '</p></div>';
  }

  /* --------------------------------------------------------------- router */

  var ROUTES = [
    { re: /^\/?$/,                  view: viewHome,        nav: 'home',        title: 'Home',
      crumb: ['Home'] },
    { re: /^\/incidents$/,          view: viewIncidents,   nav: 'incidents',   title: 'Security incident report',
      crumb: ['Security incident report'] },
    { re: /^\/incidents\/new\/(theft|sabotage|fire)$/, view: viewForm, nav: 'incidents', title: 'Incident form',
      crumb: ['Security incident report', 'Form'] },
    { re: /^\/dashboard$/,          view: viewDashboard,   nav: 'dashboard',   title: 'Dashboard',
      crumb: ['Dashboard'] },
    { re: /^\/reports\/individual$/,  view: viewIndividual,  nav: 'individual',  title: 'Individual report',
      crumb: ['Reports', 'Individual report'] },
    { re: /^\/reports\/statistical$/, view: viewStatistical, nav: 'statistical', title: 'Statistical report',
      crumb: ['Reports', 'Statistical report'] }
  ];

  var lastCrumbExtra = null;

  function route() {
    var path = (location.hash || '#/').replace(/^#/, '') || '/';
    var match = null, params = null;
    for (var i = 0; i < ROUTES.length; i++) {
      var m = path.match(ROUTES[i].re);
      if (m) { match = ROUTES[i]; params = m; break; }
    }
    if (!match) { location.replace('#/'); return; }

    var out = match.view(params);
    document.getElementById('view').innerHTML = out.html;
    document.getElementById('view').focus({ preventScroll: true });

    var crumbs = (lastCrumbExtra || match.crumb).slice();
    lastCrumbExtra = null;
    document.getElementById('crumbs').innerHTML = renderCrumbs(crumbs);
    document.getElementById('topbar-actions').innerHTML = out.actions || '';

    Array.prototype.forEach.call(document.querySelectorAll('.nav a'), function (a) {
      if (a.getAttribute('data-nav') === match.nav) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    var pageTitle = out.title || match.title;
    document.title = pageTitle + ' · ' + CONFIG.appName;
    window.scrollTo(0, 0);
    if (out.after) out.after();
  }

  function renderCrumbs(items) {
    return items.map(function (c, i) {
      var last = i === items.length - 1;
      return (i ? '<span class="sep">/</span>' : '') +
        (last ? '<span class="here">' + esc(c) + '</span>' : esc(c));
    }).join('');
  }
  function crumbsFor(list) { lastCrumbExtra = list; }

  function go(hash) { location.hash = hash; }

  /* ---------------------------------------------------------------- views */

  function viewHome() {
    var rows = records();
    var s = computeStats(rows);
    var tiles = [
      { href: '#/incidents', icon: 'i-report', title: 'Security incident report',
        desc: 'The incident forms: Theft, Sabotage and Fire. Fields pending the incident template.',
        chip: '<span class="chip pending">Fields pending</span><span class="chip">3 forms</span>' },
      { href: '#/dashboard', icon: 'i-grid', title: 'Dashboard',
        desc: 'Live counts and breakdowns across every incident recorded in the workspace.',
        chip: '<span class="chip">' + s.total + ' records</span>' },
      { href: '#/reports/individual', icon: 'i-file', title: 'Individual report',
        desc: 'A single incident as a formal report, ready to print or save as PDF.',
        chip: '<span class="chip ok">Ready</span>' },
      { href: '#/reports/statistical', icon: 'i-chart', title: 'Statistical report',
        desc: 'Period statistics by type, status and month, ready to print or save as PDF.',
        chip: '<span class="chip ok">Ready</span>' }
    ];
    var tilesHtml = tiles.map(function (t) {
      return '<a class="tile" href="' + t.href + '">' +
        '<span class="tile-icon">' + icon(t.icon) + '</span>' +
        '<div style="min-width:0">' +
          '<h3>' + esc(t.title) + '</h3>' +
          '<p>' + esc(t.desc) + '</p>' +
          '<div class="tile-foot">' + t.chip + '</div>' +
        '</div>' +
        '<span class="go">' + icon('i-back') + '</span></a>';
    }).join('');

    var recent = rows.slice(0, 5);
    var recentTable = recent.length
      ? '<div class="table-wrap"><table class="data"><thead><tr>' +
        '<th>Reference</th><th>Type</th><th>Status</th><th>Recorded</th></tr></thead><tbody>' +
        recent.map(function (r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'Records appear here once the incident fields are agreed and the database is connected.');

    return {
      title: 'Home',
      html:
        '<section class="hero">' +
          '<h1>' + esc(CONFIG.appName) + '</h1>' +
          '<p>Security incident reporting, live statistics and formal reports in one place. ' +
          'Every section of the workspace opens from a button below.</p>' +
          '<div class="hero-meta">' +
            '<span class="chip pending"><span class="dot"></span>Form fields pending your template</span>' +
            '<span class="chip">Database not connected</span>' +
            '<span class="chip ok">Reports ready</span>' +
          '</div>' +
        '</section>' +
        '<div class="page-head"><div><h1>Sections</h1>' +
          '<p class="lede">Choose a section to begin.</p></div>' +
          '<div class="actions">' + previewToggle() + '</div></div>' +
        '<div class="tiles">' + tilesHtml + '</div>' +
        '<div class="two-col">' +
          '<section class="card">' +
            '<div class="card-head"><div><h2>Recent incidents</h2>' +
              '<div class="sub">Newest five records in the workspace</div></div>' +
              '<div class="right">' + previewChip() + '<a class="btn btn-sm" href="#/dashboard">Open dashboard</a></div></div>' +
            recentTable +
          '</section>' +
          '<section class="card">' +
            '<div class="card-head"><h2>Workspace status</h2></div>' +
            '<div class="card-body"><ul class="status-list">' +
              '<li><span class="k">Application</span><span class="v">v' + CONFIG.version + '</span></li>' +
              '<li><span class="k">Incident forms</span><span class="v"><span class="chip pending">Pending template</span></span></li>' +
              '<li><span class="k">Database</span><span class="v"><span class="chip">Not connected</span></span></li>' +
              '<li><span class="k">Records stored</span><span class="v">' + (previewOn ? '— (preview)' : s.total) + '</span></li>' +
              '<li><span class="k">Reports</span><span class="v"><span class="chip ok">Ready</span></span></li>' +
            '</ul></div>' +
          '</section>' +
        '</div>',
      actions: ''
    };
  }

  function previewToggle() {
    return '<button class="btn btn-sm" data-action="toggle-preview" title="Show or hide sample rows for layout review">' +
      (previewOn ? 'Hide sample data' : 'Show sample data') + '</button>';
  }

  function viewIncidents() {
    var rows = records();
    var cards = INCIDENT_TYPES.map(function (t) {
      var count = rows.filter(function (r) { return r.type === t.id; }).length;
      return '<article class="form-card fc-' + t.cls + '">' +
        '<div class="fc-top">' +
          '<div class="fc-icon">' + icon(t.icon) + '</div>' +
          '<h3>' + esc(t.name) + '</h3>' +
          '<p>' + esc(t.blurb) + '</p>' +
        '</div>' +
        '<div class="fc-body">' +
          '<div class="tile-foot"><span class="chip pending">Fields pending</span>' +
          '<span class="field-count">' + (FORM_SCHEMA[t.id] ? FORM_SCHEMA[t.id].length + ' fields' : 'No fields defined') + '</span></div>' +
        '</div>' +
        '<div class="fc-foot">' +
          '<a class="btn btn-primary btn-sm" href="#/incidents/new/' + t.id + '">Open form</a>' +
          '<span class="field-count">' + count + ' recorded</span>' +
        '</div>' +
      '</article>';
    }).join('');

    var table = rows.length
      ? '<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Type</th><th>Status</th><th>Recorded</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'Records appear here once the form fields are agreed and the database is connected.');

    return {
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Section one</p>' +
          '<h1>Security incident report</h1>' +
          '<p class="lede">Three incident forms. Each one opens a report that feeds the dashboard and both reports.</p>' +
        '</div><div class="actions">' + previewToggle() + '</div></div>' +
        '<div class="notice warn">' + icon('i-alert') +
          '<div><strong>Form fields are pending your incident template</strong>' +
          '<p>The three forms are in place, but their fields are not defined yet. When the template arrives it is analysed, ' +
          'the required elements are listed for your approval, and only then are the fields built into the forms.</p></div></div>' +
        '<div class="form-grid">' + cards + '</div>' +
        '<section class="card">' +
          '<div class="card-head"><div><h2>All incidents</h2>' +
            '<div class="sub">Every record in the workspace</div></div>' +
            '<div class="right">' + previewChip() + '</div></div>' +
          table +
        '</section>',
      actions: ''
    };
  }

  function viewForm(params) {
    var t = typeOf(params[1]);
    crumbsFor(['Security incident report', t.name]);
    var nextRef = t.code + '-' + new Date().getFullYear() + '-0001';
    var disabled = ' disabled aria-disabled="true" title="Disabled until the form fields are agreed"';

    return {
      title: t.name,
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Security incident report</p>' +
          '<h1>' + esc(t.name) + '</h1>' +
          '<p class="lede">' + esc(t.blurb) + '</p>' +
        '</div><div class="actions"><a class="btn btn-ghost" href="#/incidents">' + icon('i-back') + 'All forms</a></div></div>' +
        '<div class="notice warn">' + icon('i-alert') +
          '<div><strong>This form has no fields yet</strong>' +
          '<p>The field list is taken from your incident template and confirmed with you before anything is fixed here. ' +
          'Until then the form cannot be saved, and no incident data is stored.</p></div></div>' +

        '<section class="card" style="margin-bottom:16px">' +
          '<div class="card-head"><h2>Record identity</h2>' +
            '<div class="right"><span class="chip">System generated</span></div></div>' +
          '<div class="card-body"><div class="meta-grid">' +
            '<div class="meta-item"><div class="m-lbl">Reference</div><div class="m-val mono">' + esc(nextRef) + '</div></div>' +
            '<div class="meta-item"><div class="m-lbl">Incident type</div><div class="m-val">' + esc(t.name) + '</div></div>' +
            '<div class="meta-item"><div class="m-lbl">Status</div><div class="m-val">' + statusChip('open') + '</div></div>' +
            '<div class="meta-item"><div class="m-lbl">Recorded</div><div class="m-val muted">Set on save</div></div>' +
          '</div></div>' +
        '</section>' +

        '<section class="card">' +
          '<div class="card-head"><div><h2>Form fields</h2>' +
            '<div class="sub">Populated from the incident template</div></div>' +
            '<div class="right"><span class="chip pending">Pending</span></div></div>' +
          '<div class="card-body">' +
            '<div class="pending-box">' +
              '<div class="pb-icon">' + icon('i-report') + '</div>' +
              '<h4>Field set pending</h4>' +
              '<p>The sections and fields of the template will be listed here, in the template’s own order, for your review before they are built.</p>' +
              '<div class="skeleton" aria-hidden="true">' +
                '<div class="sk-row"><span class="sk-lbl"></span><span class="sk-in"></span></div>' +
                '<div class="sk-row"><span class="sk-lbl"></span><span class="sk-in"></span></div>' +
                '<div class="sk-row"><span class="sk-lbl"></span><span class="sk-in"></span></div>' +
                '<div class="sk-row"><span class="sk-lbl"></span><span class="sk-in"></span></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="card-foot">' +
            '<button class="btn btn-accent" ' + disabled + '>Save incident</button>' +
            '<button class="btn" ' + disabled + '>Save draft</button>' +
            '<a class="btn btn-ghost" href="#/incidents">Cancel</a>' +
          '</div>' +
        '</section>',
      actions: ''
    };
  }

  /* ------------------------------------------------------------ dashboard */

  function viewDashboard() {
    var rows = records();
    var s = computeStats(rows);
    var maxType = Math.max(1, s.byType.theft, s.byType.sabotage, s.byType.fire);
    var maxMonth = Math.max(1, Math.max.apply(null, s.months.map(function (m) { return m.count; })));

    var typeBars = INCIDENT_TYPES.map(function (t) {
      var v = s.byType[t.id] || 0;
      return '<div class="hbar"><div class="hb-top"><span class="t-type t-' + t.cls + '">' +
        '<span class="swatch"></span>' + esc(t.name) + '</span>' +
        '<span class="val">' + v + '</span></div>' +
        '<div class="track"><span style="width:' + Math.round(v / maxType * 100) + '%;background:var(--' + t.cls + ')"></span></div></div>';
    }).join('');

    var cols = s.months.map(function (m) {
      var h = Math.round(m.count / maxMonth * 100);
      return '<div class="col" title="' + esc(m.label) + ': ' + m.count + '">' +
        '<div class="bar' + (m.count ? ' has' : '') + '" style="height:' + Math.max(3, h) + '%"></div></div>';
    }).join('');
    var colLabels = s.months.map(function (m) {
      return '<span>' + esc(m.label.charAt(0)) + '</span>';
    }).join('');

    var donut = donutChart([
      { label: 'Open', value: s.byStatus.open, color: '#1d4ed8' },
      { label: 'In review', value: s.byStatus.in_review, color: '#a16207' },
      { label: 'Closed', value: s.byStatus.closed, color: '#0f766e' }
    ], s.total);

    var recent = rows.slice(0, 8);
    var recentTable = recent.length
      ? '<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Type</th><th>Status</th><th class="num">Recorded</th></tr></thead><tbody>' +
        recent.map(function (r) {
          return '<tr><td class="mono">' + esc(r.id) + '</td><td>' + typeTag(r.type) + '</td>' +
                 '<td>' + statusChip(r.status) + '</td><td class="num muted">' + fmtDate(r.created_at) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : emptyState('No incidents recorded yet',
          'Counts above are live. They stay at zero until incidents are recorded, which needs the form fields and a connected database.');

    return {
      title: 'Dashboard',
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Statistics</p>' +
          '<h1>Dashboard</h1>' +
          '<p class="lede">Live counts across every incident in the workspace. Figures update as records are added.</p>' +
        '</div><div class="actions">' + previewChip() + previewToggle() +
          '<a class="btn" href="#/reports/statistical">' + icon('i-chart') + 'Statistical report</a></div></div>' +

        '<div class="kpis">' +
          kpi('Total incidents', s.total, 'All records', 100) +
          kpi('Open', s.byStatus.open, 'Awaiting action', s.total ? Math.round(s.byStatus.open / s.total * 100) : 0) +
          kpi('Closed', s.byStatus.closed, 'Completed', s.total ? Math.round(s.byStatus.closed / s.total * 100) : 0) +
          kpi('This month', s.thisMonth, 'Recorded since the 1st', s.total ? Math.round(s.thisMonth / s.total * 100) : 0) +
        '</div>' +

        '<div class="charts">' +
          '<section class="chart-card"><h3>Incidents by type</h3><div class="hint">All records</div>' +
            '<div class="hbars">' + typeBars + '</div></section>' +
          '<section class="chart-card"><h3>Incidents by month</h3><div class="hint">Last 12 months</div>' +
            '<div class="cols">' + cols + '</div>' +
            '<div class="col-labels">' + colLabels + '</div></section>' +
          '<section class="chart-card"><h3>Status</h3><div class="hint">All records</div>' + donut + '</section>' +
        '</div>' +

        '<section class="card">' +
          '<div class="card-head"><div><h2>Recent incidents</h2>' +
            '<div class="sub">Newest eight records</div></div>' +
            '<div class="right"><a class="btn btn-sm" href="#/incidents">All incidents</a></div></div>' +
          recentTable +
        '</section>',
      actions: ''
    };
  }

  function kpi(label, value, sub, pct) {
    return '<div class="kpi"><div class="k-label">' + esc(label) + '</div>' +
      '<div class="k-value">' + value + '</div>' +
      '<div class="k-sub">' + esc(sub) + '</div>' +
      '<div class="k-bar"><span style="width:' + Math.max(0, Math.min(100, pct)) + '%"></span></div></div>';
  }

  function donutChart(items, total) {
    var R = 46, C = 2 * Math.PI * R;
    var offset = 0;
    var segs = items.map(function (it) {
      var frac = total ? it.value / total : 0;
      var len = frac * C;
      var seg = '<circle cx="56" cy="56" r="' + R + '" fill="none" stroke="' + it.color +
        '" stroke-width="14" stroke-dasharray="' + len + ' ' + (C - len) +
        '" stroke-dashoffset="' + (-offset) + '"></circle>';
      offset += len;
      return seg;
    }).join('');
    if (!total) {
      segs = '<circle cx="56" cy="56" r="' + R + '" fill="none" stroke="#eef2f7" stroke-width="14"></circle>';
    }
    var legend = items.map(function (it) {
      return '<div class="li"><span class="sw" style="background:' + it.color + '"></span>' +
        '<span class="nm">' + esc(it.label) + '</span><span class="vv">' + it.value + '</span></div>';
    }).join('');
    return '<div class="donut-wrap"><div class="donut"><svg viewBox="0 0 112 112">' + segs + '</svg>' +
      '<div class="center"><div><b>' + total + '</b><small>Total</small></div></div></div>' +
      '<div class="legend">' + legend + '</div></div>';
  }

  /* ------------------------------------------------------ individual report */

  var selectedRef = null;
  var reportFilterType = 'all';
  var statPeriod = 'all';

  function viewIndividual() {
    var rows = records();
    if (reportFilterType !== 'all') rows = rows.filter(function (r) { return r.type === reportFilterType; });
    var selected = rows.filter(function (r) { return r.id === selectedRef; })[0] || rows[0] || null;
    if (selected) selectedRef = selected.id;

    var options = rows.length
      ? rows.map(function (r) {
          return '<option value="' + esc(r.id) + '"' + (selected && r.id === selected.id ? ' selected' : '') + '>' +
            esc(r.id) + ' · ' + esc((typeOf(r.type) || {}).name || '') + ' · ' + fmtDate(r.created_at) + '</option>';
        }).join('')
      : '<option>No incidents recorded</option>';

    var sheet = reportSheet(selected, 'Incident report');

    return {
      title: 'Individual report',
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Output</p>' +
          '<h1>Individual report</h1>' +
          '<p class="lede">One incident as a formal report. Print it or save it as a PDF from the print dialog.</p>' +
        '</div><div class="actions">' + previewChip() + previewToggle() + '</div></div>' +

        '<div class="report-toolbar no-print">' +
          '<label class="small muted" for="rec-select">Report</label>' +
          '<select class="select" id="rec-select"' + (rows.length ? '' : ' disabled') + '>' + options + '</select>' +
          '<select class="select" id="rec-type" style="min-width:170px">' +
            '<option value="all"' + (reportFilterType === 'all' ? ' selected' : '') + '>All incident types</option>' +
            INCIDENT_TYPES.map(function (t) {
              return '<option value="' + t.id + '"' + (reportFilterType === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>';
            }).join('') +
          '</select>' +
          '<button class="btn btn-primary" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
        '</div>' +
        sheet,
      actions: ''
    };
  }

  function reportSheet(rec, docType) {
    var t = rec ? typeOf(rec.type) : null;
    var body = rec
      ? '<div class="sheet-placeholder">Incident detail is written here from the form fields once the incident template is analysed and its fields are agreed.</div>'
      : '<div class="sheet-placeholder">Select an incident to populate this report. The layout is shown with placeholder values.</div>' +
        '<div class="preview-flag"><span>Layout preview</span></div>';
    return '<article class="report-sheet">' +
      '<header class="sheet-head">' +
        '<span class="sheet-logo">' + icon('i-report') + '</span>' +
        '<div><div class="org">' + esc(CONFIG.organisation) + '</div>' +
          '<div class="sub">' + esc(docType) + '</div></div>' +
        '<div class="doc"><div class="t">Reference</div><div class="n">' + esc(rec ? rec.id : '—') + '</div></div>' +
      '</header>' +
      '<div class="sheet-body">' +
        '<h2>Incident</h2>' +
        '<div class="sheet-meta">' +
          sm('Reference', rec ? '<span class="mono">' + esc(rec.id) + '</span>' : '—') +
          sm('Incident type', t ? esc(t.name) : '—') +
          sm('Status', rec ? esc((STATUS[rec.status] || {}).label || '—') : '—') +
          sm('Recorded', rec ? esc(fmtStamp(rec.created_at)) : '—') +
          sm('Report generated', esc(fmtStamp(new Date().toISOString()))) +
          sm('Prepared by', '—') +
        '</div>' +
        '<h2>Incident detail</h2>' + body +
        '<div class="sign-block">' +
          '<div class="sg"><div class="line"></div><div class="cap">Prepared by (name and signature)</div></div>' +
          '<div class="sg"><div class="line"></div><div class="cap">Reviewed by (name and signature)</div></div>' +
          '<div class="sg"><div class="line"></div><div class="cap">Date</div></div>' +
        '</div>' +
      '</div>' +
      '<footer class="sheet-foot"><span>' + esc(CONFIG.appName) + '</span>' +
        '<span>·</span><span>Generated ' + esc(fmtStamp(new Date().toISOString())) + '</span>' +
        '<span class="pg">Page 1 of 1</span></footer>' +
    '</article>';
  }

  function sm(label, value) {
    return '<div class="sm"><div class="l">' + esc(label) + '</div><div class="v">' + value + '</div></div>';
  }

  /* ----------------------------------------------------- statistical report */

  function viewStatistical() {
    var all = records();
    var rows = all;
    if (statPeriod === '30d') {
      var cut = new Date(Date.now() - 30 * 864e5);
      rows = rows.filter(function (r) { return new Date(r.created_at) >= cut; });
    } else if (statPeriod === '12m') {
      var cut2 = new Date();
      cut2.setFullYear(cut2.getFullYear() - 1);
      rows = rows.filter(function (r) { return new Date(r.created_at) >= cut2; });
    }
    var s = computeStats(rows);
    var maxType = Math.max(1, s.byType.theft, s.byType.sabotage, s.byType.fire);
    var periodLabel = statPeriod === '30d' ? 'Last 30 days'
      : statPeriod === '12m' ? 'Last 12 months' : 'All records';

    var typeRows = INCIDENT_TYPES.map(function (t) {
      var v = s.byType[t.id] || 0;
      var pct = s.total ? Math.round(v / s.total * 100) : 0;
      return '<tr><td>' + esc(t.name) + '</td><td class="num">' + v + '</td>' +
        '<td class="num">' + pct + '%</td>' +
        '<td><div class="mini"><span style="width:' + Math.round(v / maxType * 100) + '%"></span></div></td></tr>';
    }).join('');

    var monthRows = s.months.slice().reverse().map(function (m) {
      return '<tr><td>' + esc(m.label) + '</td><td class="num">' + m.count + '</td></tr>';
    }).join('');

    var statusRows = Object.keys(STATUS).map(function (k) {
      var v = s.byStatus[k] || 0;
      var pct = s.total ? Math.round(v / s.total * 100) : 0;
      return '<tr><td>' + esc(STATUS[k].label) + '</td><td class="num">' + v + '</td><td class="num">' + pct + '%</td></tr>';
    }).join('');

    return {
      title: 'Statistical report',
      html:
        '<div class="page-head"><div>' +
          '<p class="eyebrow">Output</p>' +
          '<h1>Statistical report</h1>' +
          '<p class="lede">Aggregate figures for the selected period, ready to print or save as PDF.</p>' +
        '</div><div class="actions">' + previewChip() + previewToggle() + '</div></div>' +

        '<div class="report-toolbar no-print">' +
          '<label class="small muted" for="stat-period">Period</label>' +
          '<select class="select" id="stat-period" style="min-width:170px">' +
            '<option value="all"' + (statPeriod === 'all' ? ' selected' : '') + '>All records</option>' +
            '<option value="12m"' + (statPeriod === '12m' ? ' selected' : '') + '>Last 12 months</option>' +
            '<option value="30d"' + (statPeriod === '30d' ? ' selected' : '') + '>Last 30 days</option>' +
          '</select>' +
          '<button class="btn btn-primary" data-action="print">' + icon('i-print') + 'Print / Save as PDF</button>' +
        '</div>' +

        '<article class="report-sheet">' +
          '<header class="sheet-head">' +
            '<span class="sheet-logo">' + icon('i-chart') + '</span>' +
            '<div><div class="org">' + esc(CONFIG.organisation) + '</div>' +
              '<div class="sub">Statistical report</div></div>' +
            '<div class="doc"><div class="t">Period</div><div class="n">' + esc(periodLabel) + '</div></div>' +
          '</header>' +
          '<div class="sheet-body">' +
            '<h2>Summary</h2>' +
            '<div class="sheet-meta">' +
              sm('Total incidents', String(s.total)) +
              sm('Open', String(s.byStatus.open)) +
              sm('Closed', String(s.byStatus.closed)) +
              sm('In review', String(s.byStatus.in_review)) +
              sm('This month', String(s.thisMonth)) +
              sm('Generated', esc(fmtStamp(new Date().toISOString()))) +
            '</div>' +
            '<h2>Breakdown by type</h2>' +
            '<table class="report"><thead><tr><th>Incident type</th><th class="num">Count</th>' +
              '<th class="num">Share</th><th style="width:120px">Distribution</th></tr></thead><tbody>' +
              typeRows +
              '<tr class="total"><td>Total</td><td class="num">' + s.total + '</td><td class="num">100%</td><td></td></tr>' +
            '</tbody></table>' +
            '<h2>Breakdown by status</h2>' +
            '<table class="report"><thead><tr><th>Status</th><th class="num">Count</th><th class="num">Share</th></tr></thead><tbody>' +
              statusRows + '</tbody></table>' +
            '<h2>Breakdown by month</h2>' +
            '<table class="report"><thead><tr><th>Month</th><th class="num">Incidents</th></tr></thead><tbody>' +
              monthRows + '</tbody></table>' +
          '</div>' +
          '<footer class="sheet-foot"><span>' + esc(CONFIG.appName) + '</span><span>·</span>' +
            '<span>Generated ' + esc(fmtStamp(new Date().toISOString())) + '</span>' +
            '<span class="pg">Page 1 of 1</span></footer>' +
        '</article>',
      actions: ''
    };
  }

  /* ------------------------------------------------------------- bootstrap */

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) return;
    var action = el.getAttribute('data-action');
    if (action === 'toggle-preview') { previewOn = !previewOn; route(); }
    if (action === 'print') { window.print(); }
  });

  document.addEventListener('change', function (e) {
    if (e.target.id === 'rec-select') { selectedRef = e.target.value; route(); }
    if (e.target.id === 'rec-type') { reportFilterType = e.target.value; selectedRef = null; route(); }
    if (e.target.id === 'stat-period') { statPeriod = e.target.value; route(); }
  });

  var menuBtn = document.getElementById('menu-btn');
  var sidebar = document.getElementById('sidebar');
  var scrim = document.getElementById('scrim');
  function setMenu(open) {
    sidebar.classList.toggle('open', open);
    scrim.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
  }
  menuBtn.addEventListener('click', function () { setMenu(!sidebar.classList.contains('open')); });
  scrim.addEventListener('click', function () { setMenu(false); });

  window.addEventListener('hashchange', route);

  /* Expose the config so the next stage (Supabase wiring) has one entry point. */
  window.SMAO = { config: CONFIG, types: INCIDENT_TYPES, formSchema: FORM_SCHEMA, store: Store };

  route();
})();
