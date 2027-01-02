/* HRE Solutions · Security Management
   The two curves on the dashboard: the self audit month by month, and the
   audits the auditor ran by hand. Both are drawn from the rows themselves. */
(function () {
  'use strict';
  var done = false;

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }

  function req(path) {
    var s = sess() || {};
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      headers: { apikey: cfg().supabaseAnonKey, Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey) }
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      return r.json();
    });
  }

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* A smooth curve through the points: each point gets a control handle from
     its neighbours, so the line bends instead of stepping. */
  function curve(pts) {
    if (!pts.length) return '';
    if (pts.length === 1) return 'M' + pts[0][0] + ',' + pts[0][1];
    var d = 'M' + pts[0][0] + ',' + pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      var t = 0.18;
      var c1x = p1[0] + (p2[0] - p0[0]) * t, c1y = p1[1] + (p2[1] - p0[1]) * t;
      var c2x = p2[0] - (p3[0] - p1[0]) * t, c2y = p2[1] - (p3[1] - p1[1]) * t;
      d += ' C' + c1x.toFixed(1) + ',' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ',' + c2y.toFixed(1) +
           ' ' + p2[0].toFixed(1) + ',' + p2[1].toFixed(1);
    }
    return d;
  }

  function chart(rows, color) {
    var W = 1040, H = 260, L = 40, R = 16, T = 18, B = 36;
    if (!rows.length) return '<p class="muted" hidden>No runs yet.</p>';
    var n = rows.length;
    var step = n > 1 ? (W - L - R) / (n - 1) : 0;
    var x = function (i) { return n > 1 ? L + step * i : (L + R) / 2 + (W - L - R) / 2; };
    var y = function (v) { return T + (H - T - B) * (1 - Math.max(0, Math.min(100, v)) / 100); };
    var pts = rows.map(function (r, i) { return [x(i), y(r.value)]; });
    var grid = [0, 25, 50, 75, 100].map(function (v) {
      return '<line x1="' + L + '" y1="' + y(v) + '" x2="' + (W - R) + '" y2="' + y(v) + '" stroke="#eef2f7"/>' +
        '<text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="10" fill="#94a3b8">' + v + '</text>';
    }).join('');
    var dots = pts.map(function (p, i) {
      return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="#fff" stroke="' + color + '" stroke-width="2"/>' +
        '<text x="' + p[0] + '" y="' + (p[1] - 9) + '" text-anchor="middle" font-size="10" fill="#0f1a2b">' + rows[i].value + '</text>';
    }).join('');
    var labels = rows.map(function (r, i) {
      return '<text x="' + x(i) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="10.5" fill="#64748b">' + esc(r.label) + '</text>';
    }).join('');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="dash-svg" style="display:block;width:100%;height:auto" role="img">' +
      grid +
      '<path d="' + curve(pts) + '" fill="none" stroke="' + color + '" stroke-width="2.6" stroke-linecap="round"/>' +
      dots + labels + '</svg>';
  }

  function selfSeries(runs) {
    var by = {}, order = [];
    (runs || []).forEach(function (r) {
      var k = r.year + '-' + r.month;
      if (!by[k]) { by[k] = { key: k, label: MON[r.month - 1] + ' ' + String(r.year).slice(2), at: r.year * 12 + r.month, n: 0, sum: 0 }; order.push(by[k]); }
      by[k].n += 1; by[k].sum += Number(r.total || 0);
    });
    order.sort(function (a, b) { return a.at - b.at; });
    return order.map(function (o) { return { label: o.label, value: Math.round((o.sum / o.n) * 10) / 10 }; });
  }

  function manualSeries(audits) {
    var rows = (audits || []).filter(function (a) { return a.score !== null && a.score !== undefined && a.created_at; });
    rows.sort(function (a, b) { return String(a.created_at) < String(b.created_at) ? -1 : 1; });
    return rows.map(function (a) {
      var d = String(a.created_at).slice(0, 10).split('-');
      return { label: Number(d[2]) + ' ' + MON[Number(d[1]) - 1], value: Math.round(Number(a.score)) };
    });
  }

  function paint(runs, audits) {
    var slot = document.getElementById('dash-charts');
    if (!slot) return;
    var self = selfSeries(runs);
    var man = manualSeries(audits);
    slot.innerHTML =
      '<section class="card"><div class="card-head"><div><h2>Self audit · month to month</h2></div></div>' +
        '<div class="card-body">' + chart(self, '#2563eb') + '</div></section>' +
      '<section class="card"><div class="card-head"><div><h2>Manual audits · ' + man.length + ' runs</h2></div></div>' +
        '<div class="card-body">' + chart(man, '#0f766e') + '</div></section>';
  }

  function mount() {
    var slot = document.getElementById('dash-charts');
    if (!slot) return;
    if (slot.getAttribute('data-done') === '1') return;
    slot.setAttribute('data-done', '1');
    slot.innerHTML = '<section class="card"><div class="card-body"><p class="muted">Reading the runs…</p></div></section>';
    Promise.all([
      req('self_audit_runs?select=year,month,method,total&order=run_at.asc&limit=1000'),
      req('audit_audits?select=id,created_at,score&order=created_at.asc&limit=1000')
    ]).then(function (r) { paint(r[0], r[1]); })
      .catch(function (e) {
        slot.innerHTML = '<section class="card"><div class="card-body"><p>The runs could not be read: ' + esc(e.message) + '</p></div></section>';
      });
  }

  /* The dashboard repaints itself, so the slot is looked for whenever the page
     changes. */
  document.addEventListener('DOMContentLoaded', function () {
    var box = document.getElementById('view');
    if (!box || !window.MutationObserver) return;
    new MutationObserver(function () { mount(); }).observe(box, { childList: true, subtree: true });
    mount();
  });

  window.SMAO_DASH = { mount: mount };
})();
