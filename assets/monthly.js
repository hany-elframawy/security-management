/* ==========================================================================
   HRE Solutions · Security Management
   Monthly security management report — assets/monthly.js

   One month in one document for the Security Manager: the incidents, the rates,
   the distribution against the normal curve, the manpower, the permissions, the
   keys and the risks. Every figure is counted at the moment the page is drawn,
   from the same functions the screens use, and each block names what it was
   counted from. Nothing in here is a typed number.

   Exports: Print / Save as PDF through the app's own print sheet, and a real
   .docx with the charts as pictures, built here from the same figures.
   ========================================================================== */
(function () {
  'use strict';

  /* app.js publishes window.SMAO at the end of its own load, and this file is
     loaded before it, so the handle is taken again whenever a view is drawn. */
  var A = window.SMAO || {};
  function syncA() { A = window.SMAO || A; }
  var MONTHS = A.monthNames || ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  var TYPE_COLOUR = {
    theft: '#b45309', sabotage: '#6d28d9', fire: '#b91c1c', injury: '#0e7490',
    collision: '#1d4ed8', harassment: '#9d174d', violence: '#7c2d12'
  };

  /* ------------------------------------------------------------- helpers */

  function esc(v) {
    if (A.esc) return A.esc(v);
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function monthLabel(y, m) { return MONTHS[m] + ' ' + y; }
  function daysIn(y, m) { return new Date(y, m + 1, 0).getDate(); }
  function n1(v) { return (Math.round((Number(v) || 0) * 10) / 10).toFixed(1); }
  function pct1(v) { return n1(v) + '%'; }
  function money(v, cur) {
    var n = Number(v) || 0;
    return (cur || 'EGP') + ' ' + n.toLocaleString('en-GB', { maximumFractionDigits: 0 });
  }
  /* The month a record falls in is read on the site's clock, Africa/Cairo,
     never on the device clock (assets/clock.js). */
  function dateOf(r) {
    var d = new Date(r.created_at || r.occurred_at || r.reported_at);
    return isNaN(d) ? null : d;
  }
  function sameMonth(d, y, m) {
    if (!d) return false;
    var k = window.SMAO_CLOCK.monthKey(d);
    return k === y + '-' + (m < 9 ? '0' + (m + 1) : (m + 1));
  }
  function roleLabel(role) {
    return { security_manager: 'Security Manager', deputy_security_manager: 'Deputy Security Manager',
      administrator: 'Administrator', admin: 'Administrator' }[role] || role || '';
  }
  function stamp() { return window.SMAO_CLOCK.fmtStamp(new Date()); }

  /* Which month the report is for. It lives in the URL so a month can be
     bookmarked and the back button works: #/reports/monthly-security?m=2026-12 */
  function picked() {
    var now = new Date();
    var hash = String(location.hash || '');
    var m = hash.match(/[?&]m=(\d{4})-(\d{1,2})/);
    if (m) {
      var y = Number(m[1]), mo = Number(m[2]) - 1;
      if (y > 1999 && y < 2200 && mo >= 0 && mo <= 11) return { year: y, month: mo };
    }
    return { year: now.getFullYear(), month: now.getMonth() };
  }

  /* -------------------------------------------------------------- reading
     Everything below reads the app's own data. Nothing is typed. */

  function gather(y, m) {
    var raw = A.records ? A.records() : [];
    /* Once saving is switched on the register is read from the database and may
       arrive as a promise. The report waits for it rather than counting nothing. */
    var pending = !!(raw && typeof raw.then === 'function');
    var all = pending ? [] : (raw || []);
    var types = A.incidentTypes || [];
    var g = {
      year: y, month: m, label: monthLabel(y, m), pending: pending,
      all: all, records: [], types: types,
      dated: 0, undated: 0,
      byType: {}, bySite: {}, byStatus: { pending: 0, closed: 0 },
      value: 0, valued: 0, unvalued: 0, recovered: 0,
      closeDays: [], closedWithDate: 0,
      series: [], prevCount: 0, prevLabel: '',
      total12: 0, mean: 0, sd: 0, monthsWith: 0, z: null,
      level: 'C', coverage: 0
    };
    types.forEach(function (t) { g.byType[t.id] = 0; });

    all.forEach(function (r) { if (dateOf(r)) g.dated += 1; else g.undated += 1; });

    g.records = all.filter(function (r) { return sameMonth(dateOf(r), y, m); });

    g.records.forEach(function (r) {
      g.byType[r.type] = (g.byType[r.type] || 0) + 1;
      g.byStatus[r.status] = (g.byStatus[r.status] || 0) + 1;
      var site = r.site || 'Not recorded';
      g.bySite[site] = (g.bySite[site] || 0) + 1;
      var v = Number(r.total_value);
      if (isFinite(v) && v > 0) { g.value += v; g.valued += 1; }
      else if (Array.isArray(r.items) && r.items.length) {
        var s = 0;
        r.items.forEach(function (it) {
          s += (Number(it.quantity) || 0) * (Number(it.unit_value) || 0);
          if (it.recovered) g.recovered += 1;
        });
        if (s > 0) { g.value += s; g.valued += 1; } else g.unvalued += 1;
      } else g.unvalued += 1;
      if (r.status === 'closed' && r.closed_at) {
        var d = (new Date(r.closed_at) - dateOf(r)) / 864e5;
        if (isFinite(d) && d >= 0) { g.closeDays.push(d); g.closedWithDate += 1; }
      }
    });

    /* Twelve months ending with the month on the report. */
    var i, d0;
    for (i = 11; i >= 0; i--) {
      d0 = new Date(y, m - i, 1);
      var yy = d0.getFullYear(), mm = d0.getMonth();
      var list = all.filter(function (r) { return sameMonth(dateOf(r), yy, mm); });
      var counts = {};
      types.forEach(function (t) { counts[t.id] = 0; });
      list.forEach(function (r) { counts[r.type] = (counts[r.type] || 0) + 1; });
      g.series.push({
        year: yy, month: mm, label: monthLabel(yy, mm),
        short: MONTHS[mm].slice(0, 3), count: list.length, byType: counts,
        current: (yy === y && mm === m)
      });
    }
    var prev = g.series[10];
    g.prevCount = prev ? prev.count : 0;
    g.prevLabel = prev ? prev.label : '';

    var total = 0;
    g.series.forEach(function (s) { total += s.count; if (s.count > 0) g.monthsWith += 1; });
    g.total12 = total;
    g.mean = total / 12;
    var sq = 0;
    g.series.forEach(function (s) { sq += Math.pow(s.count - g.mean, 2); });
    g.sd = Math.sqrt(sq / 12);
    g.z = g.sd > 0 ? (g.records.length - g.mean) / g.sd : null;
    g.coverage = g.dated;

    /* How much the normal curve can honestly carry. Three levels, decided by
       how many incidents and how many months actually sit behind the fit:
         A  twelve months, at least 24 incidents, at least 9 months with one
         B  at least 12 incidents over at least 5 months — drawn, marked indicative
         C  anything thinner — no curve, and the report says why */
    if (g.sd > 0 && g.total12 >= 24 && g.monthsWith >= 9) g.level = 'A';
    else if (g.sd > 0 && g.total12 >= 12 && g.monthsWith >= 5) g.level = 'B';
    else g.level = 'C';

    /* Manpower, from the register. */
    var hr = window.SMAO_HR;
    g.mp = (hr && hr.monthTurnover) ? hr.monthTurnover(y, m) : null;
    g.att = null;
    if (hr && hr.dayCode && hr.staff && hr.codes && Number(hr.year) === Number(y)) {
      var counts2 = {}, onRoll = 0, dim = daysIn(y, m), di;
      hr.codes.forEach(function (c) { counts2[c.code] = 0; });
      hr.staff.forEach(function (p, pi) {
        for (di = 1; di <= dim; di++) {
          if (hr.onRoll && !hr.onRoll(p, m, di)) continue;
          onRoll += 1;
          var c = hr.dayCode(pi, m, di);
          counts2[c] = (counts2[c] || 0) + 1;
        }
      });
      g.att = { counts: counts2, onRoll: onRoll, codes: hr.codes, year: hr.year };
    }

    /* Permissions: the serial counters say how many were issued. */
    g.perms = [];
    if (A.perms && A.printedCount) {
      Object.keys(A.perms).forEach(function (k) {
        var p = A.perms[k];
        g.perms.push({ label: p.title, short: p.short, prefix: p.prefix, issued: A.printedCount(p.prefix) });
      });
    }

    /* Keys, from the register. */
    g.keys = null;
    var kr = (window.SMAO_KEYS && window.SMAO_KEYS.records) ? window.SMAO_KEYS.records : [];
    if (kr.length) {
      var kt = { total: 0, delivered: 0, lost: 0, broken: 0, records: kr.length };
      kr.forEach(function (k) {
        kt.total += Number(k.total) || 0; kt.delivered += Number(k.delivered) || 0;
        kt.lost += Number(k.lost) || 0; kt.broken += Number(k.broken) || 0;
      });
      kt.stock = kt.total - kt.delivered - kt.lost - kt.broken;
      g.keys = kt;
    }

    /* Risk register. */
    g.risk = { rows: [], open: 0, bands: {}, overdueReview: 0, overdueAction: 0, example: false };
    var rs = A.riskSet ? A.riskSet() : { rows: [], example: false };
    g.risk.example = !!rs.example;
    var bands = A.riskBands || [];
    bands.forEach(function (b) { g.risk.bands[b.id] = 0; });
    var today = window.SMAO_CLOCK.today();
    (rs.rows || []).forEach(function (r) {
      if (r.status === 'Resolved') return;
      g.risk.open += 1;
      var score = (Number(r.likelihood) || 0) * (Number(r.impact) || 0);
      bands.forEach(function (b) { if (score >= b.min && score <= b.max) g.risk.bands[b.id] += 1; });
      if (r.review && r.review < today) g.risk.overdueReview += 1;
      if (r.target && r.target < today) g.risk.overdueAction += 1;
    });
    g.risk.rows = (rs.rows || []).filter(function (r) { return r.status !== 'Resolved'; });
    g.risk.bandList = bands;

    return g;
  }

  /* --------------------------------------------------------------- charts
     Inline SVG built from the figures, with presentation attributes only, so
     the same markup draws on the screen, prints, and can be turned into the
     picture that goes into the Word file. */

  var FONT = 'Helvetica, Arial, sans-serif';

  function svgOpen(w, h) {
    /* max-width keeps the chart at the size it was drawn for: on a wider screen
       it does not blow up into giant text, and on a narrower one it shrinks. */
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h +
      '" viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;max-width:' + w + 'px;height:auto" ' +
      'font-family="' + FONT + '">';
  }
  function txt(x, y, s, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" font-size="' + (o.size || 11) + '" fill="' + (o.fill || '#65758c') +
      '"' + (o.weight ? ' font-weight="' + o.weight + '"' : '') +
      (o.anchor ? ' text-anchor="' + o.anchor + '"' : '') + '>' + esc(s) + '</text>';
  }
  function line(x1, y1, x2, y2, o) {
    o = o || {};
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (o.stroke || '#e3e8ef') +
      '" stroke-width="' + (o.width || 1) + '"' + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + '/>';
  }

  /* Twelve months, the mean, and the band one standard deviation either side. */
  function trendSvg(g, opt) {
    var narrow = !!(opt && opt.narrow);
    var W = narrow ? 360 : 720, H = narrow ? 250 : 210;
    var L = narrow ? 30 : 42, R = narrow ? 10 : 14, T = narrow ? 14 : 16, B = narrow ? 34 : 30;
    var iw = W - L - R, ih = H - T - B;
    var counts = g.series.map(function (s) { return s.count; });
    var top = Math.max.apply(null, counts.concat([Math.ceil(g.mean + g.sd) + 1, 3]));
    var slot = iw / 12, bw = Math.min(narrow ? 16 : 34, slot * 0.56);
    var y = function (v) { return T + ih - (v / top) * ih; };
    var s = svgOpen(W, H);
    /* the normal band */
    var bTop = Math.max(T, y(g.mean + g.sd)), bBot = Math.min(T + ih, y(Math.max(0, g.mean - g.sd)));
    s += '<rect stroke="none" x="' + L + '" y="' + bTop.toFixed(1) + '" width="' + iw + '" height="' + Math.max(0, bBot - bTop).toFixed(1) +
      '" fill="#eef2f7"/>';
    /* gridlines */
    [0, top / 2, top].forEach(function (v) {
      s += line(L, y(v), W - R, y(v), { stroke: '#e9edf3' });
      s += txt(L - 8, y(v) + 4, String(Math.round(v)), { anchor: 'end' });
    });
    s += line(L, y(g.mean), W - R, y(g.mean), { stroke: '#1d4ed8', width: 1.4, dash: '5 4' });
    g.series.forEach(function (m, i) {
      var x = L + i * slot + (slot - bw) / 2;
      var h = Math.max(1.5, (m.count / top) * ih);
      s += '<rect stroke="none" x="' + x.toFixed(1) + '" y="' + (T + ih - h).toFixed(1) + '" width="' + bw.toFixed(1) +
        '" height="' + h.toFixed(1) + '" rx="2" fill="' + (m.current ? '#1d4ed8' : '#c3d0e2') + '"/>';
      if (m.count) s += txt((x + bw / 2).toFixed(1), (T + ih - h - (narrow ? 4 : 5)).toFixed(1), String(m.count),
        { anchor: 'middle', size: narrow ? 9 : 11, fill: m.current ? '#1d4ed8' : '#65758c', weight: '600' });
      s += txt((x + bw / 2).toFixed(1), H - (narrow ? 12 : 10), m.short,
        { anchor: 'middle', size: narrow ? 8.5 : 11, fill: m.current ? '#1d4ed8' : '#8b99ab' });
    });
    s += line(L, T + ih, W - R, T + ih, { stroke: '#cbd5e1' });
    s += '</svg>';
    return { svg: s, w: W, h: H };
  }

  /* The month, day by day. */
  function dailySvg(g, opt) {
    var narrow = !!(opt && opt.narrow);
    var W = narrow ? 360 : 720, H = narrow ? 240 : 176;
    var L = narrow ? 24 : 34, R = narrow ? 8 : 12, T = narrow ? 14 : 14, B = narrow ? 26 : 28;
    var iw = W - L - R, ih = H - T - B;
    var dim = daysIn(g.year, g.month);
    var perDay = {};
    g.records.forEach(function (r) {
      var d = dateOf(r);
      if (!d) return;
      var k = d.getDate();
      perDay[k] = (perDay[k] || 0) + 1;
    });
    var top = Math.max(1, Math.max.apply(null, Object.keys(perDay).map(function (k) { return perDay[k]; }).concat([1])));
    var slot = iw / dim, bw = Math.max(4, slot * 0.62);
    var y = function (v) { return T + ih - (v / top) * ih; };
    var s = svgOpen(W, H);
    [0, top].forEach(function (v) {
      s += line(L, y(v), W - R, y(v), { stroke: '#e9edf3' });
      s += txt(L - 7, y(v) + 4, String(v), { anchor: 'end' });
    });
    var d2;
    for (d2 = 1; d2 <= dim; d2++) {
      var n = perDay[d2] || 0;
      var x = L + (d2 - 1) * slot + (slot - bw) / 2;
      var h = Math.max(2, (n / top) * ih);
      if (n) {
        s += '<rect stroke="none" x="' + x.toFixed(1) + '" y="' + (T + ih - h).toFixed(1) + '" width="' + bw.toFixed(1) +
          '" height="' + h.toFixed(1) + '" rx="1.5" fill="#1d4ed8"/>';
      }
      if (n) s += txt((x + bw / 2).toFixed(1), (T + ih - h - 4).toFixed(1), String(n),
        { anchor: 'middle', size: narrow ? 9 : 9.5, fill: '#1d4ed8', weight: '600' });
      if (d2 === 1 || d2 % 5 === 0) s += txt((x + bw / 2).toFixed(1), H - 8, String(d2),
        { anchor: 'middle', size: narrow ? 8.5 : 9.5 });
    }
    s += line(L, T + ih, W - R, T + ih, { stroke: '#cbd5e1' });
    s += '</svg>';
    return { svg: s, w: W, h: H };
  }

  /* The bell curve: how many months carried each monthly total, with a normal
     curve fitted to the same twelve months. */
  function distSvg(g, opt) {
    var narrow = !!(opt && opt.narrow);
    var W = narrow ? 360 : 720, H = narrow ? 300 : 272;
    var L = narrow ? 28 : 42, R = narrow ? 10 : 16, T = narrow ? 26 : 18, B = narrow ? 52 : 58;
    var iw = W - L - R, ih = H - T - B;
    var axisMax = Math.max(3, Math.ceil(g.mean + 3 * (g.sd || 0)), Math.max.apply(null, g.series.map(function (s) { return s.count; })));
    var hist = {}, i;
    for (i = 0; i <= axisMax; i++) hist[i] = 0;
    g.series.forEach(function (s) { if (s.count <= axisMax) hist[s.count] += 1; });
    var pdf = function (x) {
      if (!g.sd) return 0;
      return Math.exp(-Math.pow(x - g.mean, 2) / (2 * g.sd * g.sd)) / (g.sd * Math.sqrt(2 * Math.PI));
    };
    var curveTop = g.sd ? 12 * pdf(g.mean) : 0;
    var yTop = Math.max(1, Math.max.apply(null, Object.keys(hist).map(function (k) { return hist[k]; }).concat([curveTop])));
    yTop = Math.ceil(yTop);
    var bandW = iw / (axisMax + 1);
    var xAt = function (v) { return L + (v + 0.5) * bandW; };
    var y = function (v) { return T + ih - (v / yTop) * ih; };
    var s = svgOpen(W, H);
    for (i = 0; i <= yTop; i += (yTop > 6 ? 2 : 1)) {
      s += line(L, y(i), W - R, y(i), { stroke: '#e9edf3' });
      s += txt(L - 7, y(i) + 4, String(i), { anchor: 'end' });
    }
    for (i = 0; i <= axisMax; i++) {
      var x = L + i * bandW + bandW * 0.18, bw = bandW * 0.64;
      var h = hist[i] ? Math.max(2, (hist[i] / yTop) * ih) : 1.5;
      s += '<rect stroke="none" x="' + x.toFixed(1) + '" y="' + (T + ih - h).toFixed(1) + '" width="' + bw.toFixed(1) +
        '" height="' + h.toFixed(1) + '" rx="2" fill="' + (hist[i] ? '#c3d0e2' : '#eef2f7') + '"/>';
      if (hist[i]) s += txt((x + bw / 2).toFixed(1), (T + ih - h - 5).toFixed(1), String(hist[i]),
        { anchor: 'middle', size: 10, weight: '600', fill: '#65758c' });
      s += txt((L + i * bandW + bandW / 2).toFixed(1), T + ih + 16, String(i), { anchor: 'middle', size: narrow ? 9 : 10 });
    }
    if (g.level !== 'C' && g.sd > 0) {
      var pts = [], step = (axisMax + 1) / 80, xx;
      for (xx = -0.5; xx <= axisMax + 0.5; xx += step) {
        pts.push((L + (xx + 0.5) * bandW).toFixed(1) + ',' + y(12 * pdf(xx)).toFixed(1));
      }
      s += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#1d4ed8" stroke-width="2.2"' +
        (g.level === 'B' ? ' stroke-dasharray="6 4"' : '') + '/>';
    }
    s += line(L, T + ih, W - R, T + ih, { stroke: '#cbd5e1' });
    if (narrow) {
      s += txt(L, H - 22, 'Incidents recorded in a month', { size: 9.5 });
      s += txt(L, H - 8, 'Bars: months at that count · Line: normal curve', { size: 9.5 });
    } else {
      s += txt(L, H - 6, 'Incidents recorded in a month', { size: 10 });
      s += txt(W - R, H - 6, 'Bars: months at that count  ·  Line: normal curve fitted to the same twelve months',
        { size: 10, anchor: 'end' });
    }
    s += '</svg>';
    return { svg: s, w: W, h: H };
  }

  /* ----------------------------------------------------------------- css */
  function injectCss() {
    if (document.getElementById('mr-css')) return;
    var css = [
      '.mr-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:18px}',
      '.mr-toolbar label{font-size:12px;color:#65758c}',
      '.mr-meta{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:0 0 22px;' +
        'border-bottom:1px solid #e3e8ef;padding-bottom:16px}',
      '.mr-meta .l{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:#8b99ab;font-weight:650}',
      '.mr-meta .v{margin-top:4px;font-size:13px;font-weight:600;color:#0f1a2b}',
      '.mr-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:2px 0 6px}',
      '.mr-kpi{border:1px solid #e3e8ef;border-radius:10px;padding:12px 13px;background:#fbfcfe}',
      '.mr-kpi .l{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#8b99ab;font-weight:650}',
      '.mr-kpi .v{font-size:24px;font-weight:680;letter-spacing:-.02em;line-height:1.15;margin-top:6px;' +
        'font-variant-numeric:tabular-nums;color:#0f1a2b}',
      '.mr-kpi .s{margin-top:4px;font-size:11.5px;color:#65758c;line-height:1.4}',
      '.mr-kpi.is-warn .v{color:#a16207}.mr-kpi.is-bad .v{color:#b91c1c}.mr-kpi.is-ok .v{color:#0f766e}',
      '.mr-note{font-size:11.5px;color:#8b99ab;line-height:1.55;margin:8px 0 0}',
      '.mr-note strong{color:#65758c}',
      '.mr-chart{margin:10px 0 4px;padding:12px 14px;border:1px solid #eef2f7;border-radius:10px;background:#fff}',
      '.mr-chart svg{display:block}',
      '.mr-cap{font-size:11px;color:#8b99ab;margin:6px 0 0}',
      '.mr-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}',
      '.mr-hbars{display:flex;flex-direction:column;gap:10px;margin:6px 0 2px}',
      '.mr-hb .top{display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;color:#35455c}',
      '.mr-hb .top b{font-variant-numeric:tabular-nums;color:#0f1a2b}',
      '.mr-hb .track{height:7px;border-radius:4px;background:#f0f3f7;overflow:hidden}',
      '.mr-hb .track span{display:block;height:100%;border-radius:4px}',
      'table.mr-table{width:100%;border-collapse:collapse;font-size:12px;margin:4px 0 2px}',
      'table.mr-table th{text-align:left;font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;' +
        'color:#8b99ab;font-weight:650;padding:0 8px 6px;border-bottom:1px solid #e3e8ef}',
      'table.mr-table td{padding:6px 8px;border-bottom:1px solid #f1f4f8;color:#0f1a2b;vertical-align:top}',
      'table.mr-table tr:last-child td{border-bottom:0}',
      'table.mr-table td.num,table.mr-table th.num{text-align:right;font-variant-numeric:tabular-nums}',
      'table.mr-table tfoot td{border-top:1px solid #cbd5e1;font-weight:650}',
      '.mr-find{margin:4px 0 0;padding-left:18px;font-size:12.5px;color:#35455c;line-height:1.6}',
      '.mr-find li{margin-bottom:6px}',
      '.mr-sign{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:26px;margin-top:26px;' +
        'border-top:1px solid #e3e8ef;padding-top:16px}',
      '.mr-sign .line{height:34px;border-bottom:1px solid #94a3b8;margin-bottom:6px}',
      '.mr-sign .who{font-size:11.5px;color:#65758c}',
      '.mr-sign .who b{display:block;font-size:12px;color:#0f1a2b;margin-bottom:2px}',
      '.mr-pill{display:inline-block;border-radius:99px;padding:1px 8px;font-size:10.5px;font-weight:650;' +
        'letter-spacing:.02em;border:1px solid transparent}',
      '.mr-pill.a{background:#e6f4f1;color:#0f766e;border-color:#bfe3db}',
      '.mr-pill.b{background:#fdf6e3;color:#a16207;border-color:#f0dfae}',
      '.mr-pill.c{background:#fdecec;color:#b91c1c;border-color:#f3c9c9}',
      '.mr-empty{border:1px dashed #cdd8e6;border-radius:10px;background:#fbfcfe;padding:16px 18px;margin:2px 0 4px}',
      '.mr-empty strong{font-size:13.5px;color:#0f1a2b}',
      '.mr-empty p{margin:6px 0 0;font-size:12px;color:#65758c;line-height:1.55;max-width:74ch}',
      '.mr-flag{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:#a16207;background:#fdf6e3;' +
        'border:1px solid #f0dfae;border-radius:8px;padding:5px 9px;margin:6px 0 0}',
      '@media (max-width:640px){' +
        'table.mr-table thead{display:none}' +
        'table.mr-table,table.mr-table tbody,table.mr-table tfoot{display:block}' +
        'table.mr-table tr{display:block;border:1px solid #e3e8ef;border-radius:9px;background:#fff;' +
          'padding:9px 12px;margin:0 0 8px}' +
        'table.mr-table td{display:flex;justify-content:space-between;align-items:baseline;gap:14px;' +
          'border:0;padding:2px 0;text-align:right}' +
        'table.mr-table td::before{content:attr(data-label);font-size:10px;letter-spacing:.05em;' +
          'text-transform:uppercase;color:#8b99ab;font-weight:650;text-align:left;flex:1 1 auto}' +
        'table.mr-table td:first-child{display:block;text-align:left;font-weight:650;font-size:12.5px;' +
          'padding:0 0 5px;border-bottom:1px solid #f1f4f8;margin-bottom:5px}' +
        'table.mr-table td:first-child::before{content:none}' +
        'table.mr-table td.num{text-align:right}' +
        'table.mr-table tfoot tr{border-color:#cbd5e1;background:#fbfcfe}' +
        '}' +
        '@media (max-width:820px){.mr-meta{grid-template-columns:repeat(2,minmax(0,1fr))}' +
        '.mr-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.mr-two{grid-template-columns:minmax(0,1fr)}' +
        '.mr-sign{grid-template-columns:minmax(0,1fr);gap:18px}}',
      '@media print{@page{size:A4;margin:14mm 12mm}' +
        '.mr-toolbar,.page-head,.no-print{display:none!important}' +
        '.report-sheet{border:0!important;box-shadow:none!important;border-radius:0!important;margin:0!important}' +
        '.sheet-body{padding:0!important}' +
        '.mr-chart,.mr-kpi,table.mr-table tr,.mr-sign{break-inside:avoid}' +
        '.mr-section{break-inside:auto}' +
        'h2.mr-h{break-after:avoid}}'
    ].join('\n');
    var st = document.createElement('style');
    st.id = 'mr-css';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ------------------------------------------------------------- building */

  function typeName(id) {
    var t = (A.incidentTypes || []).filter(function (x) { return x.id === id; })[0];
    return t ? t.name : id;
  }

  function kpi(label, value, sub, cls) {
    return '<div class="mr-kpi' + (cls ? ' ' + cls : '') + '"><div class="l">' + esc(label) + '</div>' +
      '<div class="v">' + value + '</div><div class="s">' + sub + '</div></div>';
  }

  function hbar(label, value, max, colour) {
    var w = max > 0 ? Math.round((value / max) * 100) : 0;
    return '<div class="mr-hb"><div class="top"><span>' + esc(label) + '</span><b>' + value + '</b></div>' +
      '<div class="track"><span style="width:' + w + '%;background:' + colour + '"></span></div></div>';
  }

  /* A table on a wide screen; on a phone each row becomes its own block with
     the column name beside each value, so nothing is cut off at the edge and
     nothing needs a sideways scroll. */
  function colLabel(h) { return typeof h === 'string' ? h : h.label; }
  function colClass(h) { return (typeof h === 'object' && h.num) ? ' class="num"' : ''; }
  function cell(c, i, head) {
    var val = (c && typeof c === 'object' && 'v' in c) ? c.v : c;
    return '<td' + colClass(head[i]) + ' data-label="' + esc(colLabel(head[i])) + '">' +
      (val == null ? '—' : val) + '</td>';
  }
  function table(head, rows, foot) {
    return '<div class="table-wrap"><table class="mr-table"><thead><tr>' + head.map(function (h) {
      return '<th' + colClass(h) + '>' + esc(colLabel(h)) + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows.map(function (r) {
      return '<tr>' + r.map(function (c, i) { return cell(c, i, head); }).join('') + '</tr>';
    }).join('') + '</tbody>' + (foot ? '<tfoot><tr>' + foot.map(function (c, i) {
      return cell(c, i, head);
    }).join('') + '</tr></tfoot>' : '') + '</table></div>';
  }

  function delta(now, before) {
    var d = now - before;
    if (!before) return now ? 'first month with records after a month with none' : 'same as ' + before;
    var pc = Math.round((d / before) * 1000) / 10;
    if (d === 0) return 'level with the previous month';
    return (d > 0 ? '+' : '') + d + ' (' + (pc > 0 ? '+' : '') + pc + '%) on the previous month';
  }

  function findings(g) {
    var out = [];
    var total = g.records.length;
    if (!total) {
      out.push('No incident was recorded in ' + g.label + '. The register holds ' + g.all.length +
        ' record' + (g.all.length === 1 ? '' : 's') + ' in total, and none of them falls in this month.');
    } else {
      out.push(total + ' incident' + (total === 1 ? '' : 's') + ' recorded in ' + g.label + ', ' + delta(total, g.prevCount) + '.');
      var top = Object.keys(g.byType).filter(function (k) { return g.byType[k] > 0; })
        .sort(function (a, b) { return g.byType[b] - g.byType[a]; })[0];
      if (top) {
        out.push(typeName(top) + ' was the most frequent type: ' + g.byType[top] + ' of ' + total +
          ' (' + Math.round(g.byType[top] / total * 100) + '%).');
      }
      var site = Object.keys(g.bySite).sort(function (a, b) { return g.bySite[b] - g.bySite[a]; })[0];
      if (site) out.push('Most records name ' + site + ' as the site (' + g.bySite[site] + ' of ' + total + ').');
      out.push(g.byStatus.closed + ' of ' + total + ' ' + (g.byStatus.closed === 1 ? 'is' : 'are') +
        ' closed and ' + (g.byStatus.pending || 0) + ' still pending' +
        (g.closedWithDate ? ', with an average of ' + n1(g.closeDays.reduce(function (a, b) { return a + b; }, 0) / g.closedWithDate) +
          ' days from record to closure' : '') + '.');
    }
    if (g.level === 'A' || g.level === 'B') {
      out.push('The month sits at ' + (g.z > 0 ? '+' : '') + n1(g.z) + ' standard deviations from the twelve-month mean of ' +
        n1(g.mean) + ' incidents a month' + (Math.abs(g.z) <= 1 ? ', inside the normal band.' : Math.abs(g.z) <= 2 ? ', outside one standard deviation.' : ', outside two standard deviations, which is unusual for this register.'));
    } else {
      out.push('There are not enough incidents in the last twelve months (' + g.total12 + ') for a normal curve to say anything: the report shows the counts and no curve.');
    }
    if (g.mp) {
      out.push('Turnover for ' + g.label + ' was ' + pct1(g.mp.rate) + ': ' + g.mp.left +
        (g.mp.left === 1 ? ' person resigned' : ' people resigned') + ' against an average headcount of ' + n1(g.mp.avg) + '.');
    }
    if (g.risk.open) {
      out.push(g.risk.open + ' risk' + (g.risk.open === 1 ? ' is' : 's are') + ' open in the register, ' +
        (g.risk.bands.critical || 0) + ' of them critical and ' + (g.risk.bands.high || 0) + ' high' +
        (g.risk.overdueAction ? ', with ' + g.risk.overdueAction + ' past their target date' : '') + '.');
    }
    if (g.keys && (g.keys.lost || g.keys.broken)) {
      out.push('The key register records ' + g.keys.lost + ' key' + (g.keys.lost === 1 ? '' : 's') + ' lost and ' +
        g.keys.broken + ' broken across ' + g.keys.records + ' key record' + (g.keys.records === 1 ? '' : 's') + '.');
    }
    return out;
  }

  /* ---------------------------------------------------------------- view */

  function view() {
    syncA();
    injectCss();
    var p = picked();
    var g = gather(p.year, p.month);
    var ref = 'MR-' + g.year + '-' + pad2(g.month + 1);
    var session = A.session ? A.session() : null;
    var sample = A.previewOn ? A.previewOn() : false;
    var total = g.records.length;
    var yearOpts = [], yy, y0 = new Date().getFullYear();
    for (yy = y0; yy >= y0 - 3; yy--) yearOpts.push(yy);
    if (yearOpts.indexOf(g.year) < 0) yearOpts.unshift(g.year);

    if (g.pending) {
      return {
        title: 'Monthly security report',
        html: '<div class="page-head"><div><p class="eyebrow">Output</p><h1>Monthly security report</h1>' +
          '<p class="lede">Reading the incident register…</p></div></div>' +
          '<section class="card"><div class="card-body"><p class="mr-note">The report waits for the register ' +
          'before it counts anything.</p></div></section>',
        after: function () {
          if (A.records) {
            var again = A.records();
            if (again && typeof again.then === 'function') {
              again.then(function () {
                window.dispatchEvent(new HashChangeEvent('hashchange'));
              }, function () {
                window.dispatchEvent(new HashChangeEvent('hashchange'));
              });
            }
          }
        }
      };
    }

    /* Charts are drawn at the width they will be read at, so the phone gets a
       tall chart with room for its labels instead of a shrunken desktop one. */
    var chartOpt = { narrow: (window.innerWidth || 1200) <= 640 };
    var picker = '<div class="mr-toolbar no-print">' +
      '<label for="mr-month">Month</label>' +
      '<select class="select" id="mr-month" data-mr="month" style="min-width:150px">' +
        MONTHS.map(function (m, i) {
          return '<option value="' + i + '"' + (i === g.month ? ' selected' : '') + '>' + m + '</option>';
        }).join('') + '</select>' +
      '<select class="select" id="mr-year" data-mr="year" style="min-width:110px">' +
        yearOpts.map(function (y) {
          return '<option value="' + y + '"' + (y === g.year ? ' selected' : '') + '>' + y + '</option>';
        }).join('') + '</select>' +
      '<button class="btn btn-primary" data-mr="print">Print / Save as PDF</button>' +
      '<button class="btn" data-mr="word"' + (sample ? ' disabled title="Sample rows are never exported"' : '') + '>Word</button>' +
      (sample ? '<span class="mr-flag">Sample data — layout review only, never exported</span>' : '') +
      '</div>';

    /* Sections are numbered as they are added, so a report with no incidents
       still reads 1, 2, 3 rather than skipping numbers. */
    var parts = [], n = 0;
    function add(title, body) {
      n += 1;
      parts.push('<h2 class="sheet-h">' + n + ' · ' + title + '</h2>' + body);
    }

    /* 1 · summary */
    var change = total - g.prevCount;
    add('SUMMARY',
      '<div class="mr-kpis">' + [
        kpi('Incidents in ' + g.label, total,
          (g.prevLabel ? 'Previous month, ' + g.prevLabel + ': ' + g.prevCount : 'No previous month on record') +
          (change ? ' · ' + (change > 0 ? '+' : '') + change : ''), change > 0 ? 'is-bad' : ''),
        kpi('Closed', g.byStatus.closed + ' of ' + total,
          total ? Math.round((g.byStatus.closed / total) * 100) + '% closed, ' + (g.byStatus.pending || 0) + ' pending'
            : 'Nothing to close', (g.byStatus.pending || 0) ? 'is-warn' : 'is-ok'),
        kpi('Against the twelve-month mean', n1(g.mean) + ' / month',
          (g.z == null ? 'No variation across the twelve months' : 'This month: ' + (g.z > 0 ? '+' : '') + n1(g.z) + ' σ'),
          (g.z != null && Math.abs(g.z) > 2) ? 'is-bad' : ''),
        kpi('Value recorded', g.valued ? money(g.value) : 'Not recorded',
          g.valued ? g.valued + ' of ' + total + ' records carry a value' : 'No record this month carries an item value', ''),
        kpi('Average headcount', g.mp ? n1(g.mp.avg) : '—',
          g.mp ? g.mp.left + ' resigned · turnover ' + pct1(g.mp.rate) : 'No staff register', ''),
        kpi('Open risks', g.risk.open,
          (g.risk.bands.critical || 0) + ' critical · ' + (g.risk.bands.high || 0) + ' high',
          (g.risk.bands.critical || 0) ? 'is-bad' : '')
      ].join('') + '</div>' +
      '<p class="mr-note">Each figure is counted when the report is drawn, from the register named in the last section. ' +
        g.all.length + ' record' + (g.all.length === 1 ? '' : 's') + ' sit in the incident register in total' +
        (g.undated ? ', ' + g.undated + ' of them without a usable date and so outside every month' : '') + '.</p>');

    /* 2 · the month itself */
    if (!total) {
      add('THE MONTH',
        '<div class="mr-empty"><strong>No incident was recorded in ' + esc(g.label) + '.</strong>' +
        '<p>The incident register holds ' + g.all.length + ' record' + (g.all.length === 1 ? '' : 's') + ' in total' +
        (g.undated ? ', ' + g.undated + ' of them without a usable date' : '') +
        ', and none of them is dated in this month. No count, rate or chart is drawn for the month itself, ' +
        'because there is nothing in it to count.</p></div>');
    } else {
      var maxType = Math.max(1, Math.max.apply(null, Object.keys(g.byType).map(function (k) { return g.byType[k]; })));
      var typeRows = [], typeBars = [];
      (A.incidentTypes || []).forEach(function (t) {
        var c = g.byType[t.id] || 0;
        var avg12 = g.series.reduce(function (a, x) { return a + (x.byType[t.id] || 0); }, 0) / 12;
        typeRows.push([esc(t.name), { v: c }, { v: total ? Math.round(c / total * 100) + '%' : '—' }, { v: n1(avg12) },
          { v: c > avg12 ? 'above' : (c === 0 ? 'none' : 'at or below') }]);
        typeBars.push(hbar(t.name, c, maxType, TYPE_COLOUR[t.id] || '#1d4ed8'));
      });
      var typeTable = table([
        'Incident type', { label: 'This month', num: true }, { label: 'Share', num: true },
        { label: 'Monthly average, 12 months', num: true }, 'Against that average'
      ], typeRows, ['<strong>All types</strong>', { v: '<strong>' + total + '</strong>' }, { v: total ? '100%' : '—' },
        { v: '<strong>' + n1(g.mean) + '</strong>' }, '']);

      var sites = Object.keys(g.bySite).sort(function (a, b) { return g.bySite[b] - g.bySite[a]; });
      var maxSite = Math.max(1, Math.max.apply(null, sites.map(function (x) { return g.bySite[x]; }).concat([1])));
      var siteTable = table(['Site', { label: 'Incidents', num: true }, { label: 'Share', num: true }],
        sites.map(function (x) {
          return [esc(x), { v: g.bySite[x] }, { v: total ? Math.round(g.bySite[x] / total * 100) + '%' : '—' }];
        }),
        ['<strong>All sites</strong>', { v: '<strong>' + total + '</strong>' }, { v: total ? '100%' : '—' }]);
      var siteBars = sites.map(function (x) { return hbar(x, g.bySite[x], maxSite, '#1d4ed8'); }).join('');

      var daily = dailySvg(g, chartOpt);
      var busiest = 0, busiestDay = 0, perDay = {};
      g.records.forEach(function (r) {
        var d = dateOf(r); if (!d) return;
        perDay[d.getDate()] = (perDay[d.getDate()] || 0) + 1;
        if (perDay[d.getDate()] > busiest) { busiest = perDay[d.getDate()]; busiestDay = d.getDate(); }
      });

      var statusTable = table(['Status', { label: 'Records', num: true }, { label: 'Share', num: true }],
        [['Pending, waiting for the Security Manager', { v: g.byStatus.pending || 0 },
          { v: total ? Math.round((g.byStatus.pending || 0) / total * 100) + '%' : '—' }],
         ['Closed', { v: g.byStatus.closed || 0 },
          { v: total ? Math.round((g.byStatus.closed || 0) / total * 100) + '%' : '—' }]],
        ['<strong>All records</strong>', { v: '<strong>' + total + '</strong>' }, { v: total ? '100%' : '—' }]);
      var closeLine = g.closedWithDate
        ? 'Average time from record to closure: <strong>' +
          n1(g.closeDays.reduce(function (a, b) { return a + b; }, 0) / g.closedWithDate) + ' days</strong> across ' +
          g.closedWithDate + ' closed record' + (g.closedWithDate === 1 ? '' : 's') + ' that carry a closure date.'
        : 'No closed record in this month carries a closure date, so no average is shown.';

      var lossTable = table(['Loss', { label: 'Value', num: true }], [
        ['Value recorded against this month\'s incidents', { v: g.valued ? money(g.value) : 'Not recorded' }],
        ['Records carrying a value', { v: g.valued + ' of ' + total }],
        ['Records without a value', { v: g.unvalued }],
        ['Items marked recovered', { v: g.recovered }]
      ]);

      add('INCIDENTS BY TYPE', typeTable + '<div class="mr-hbars">' + typeBars.join('') + '</div>');
      add('INCIDENTS BY SITE', sites.length
        ? siteTable + '<div class="mr-hbars">' + siteBars + '</div>'
        : '<p class="mr-note">No incident in this month names a site.</p>');
      add('THE MONTH, DAY BY DAY',
        '<div class="mr-chart">' + daily.svg + '</div>' +
        '<p class="mr-cap">' + (busiest
          ? 'The busiest day was the ' + busiestDay + ', with ' + busiest + ' incident' + (busiest === 1 ? '' : 's') + '.'
          : 'No incident was recorded on any day of this month.') + '</p>');
      add('STATUS AND TIMELINESS', statusTable + '<p class="mr-note">' + closeLine + '</p>');
      add('LOSSES', lossTable);
    }

    /* the twelve-month context */
    var distStats = table(['Measure', { label: 'Value', num: true }], [
      ['Incidents in ' + g.label, { v: total }],
      ['Twelve-month total', { v: g.total12 }],
      ['Twelve-month mean, per month', { v: n1(g.mean) }],
      ['Standard deviation', { v: g.sd ? n1(g.sd) : '—' }],
      ['This month against the mean', { v: g.z == null ? '—' : (g.z > 0 ? '+' : '') + n1(g.z) + ' σ' }],
      ['Months in the twelve with at least one incident', { v: g.monthsWith + ' of 12' }]
    ]);
    var levelPill = { A: '<span class="mr-pill a">Curve supported by the data</span>',
      B: '<span class="mr-pill b">Curve indicative only</span>',
      C: '<span class="mr-pill c">Not enough data for a curve</span>' }[g.level];
    var levelText = {
      A: 'The curve is fitted to the twelve months below: ' + g.total12 + ' incidents across ' + g.monthsWith +
        ' months that carry at least one. It describes those twelve months; it is not a forecast.',
      B: 'Indicative only. ' + g.total12 + ' incidents across ' + g.monthsWith + ' of the twelve months is thin: ' +
        'the curve is dashed because it describes this little history and cannot carry a prediction.',
      C: 'No curve is drawn. The last twelve months hold ' + g.total12 + ' incident' + (g.total12 === 1 ? '' : 's') +
        ' across ' + g.monthsWith + ' month' + (g.monthsWith === 1 ? '' : 's') + ', too little for a normal curve ' +
        'to mean anything. What the register supports is the counts above.'
    }[g.level];

    if (g.total12 === 0) {
      add('DISTRIBUTION AND NORMAL VARIATION',
        '<p class="mr-note" style="margin:0"><span class="mr-pill c">No data</span> &nbsp;The twelve months to ' +
        esc(g.label) + ' hold no incident at all, so there is no distribution to draw and no curve to fit. ' +
        'A curve drawn over nothing would be a decoration, not a finding.</p>');
    } else {
      var trend = trendSvg(g, chartOpt), dist = distSvg(g, chartOpt);
      add('DISTRIBUTION AND NORMAL VARIATION',
        '<p class="mr-note" style="margin:0 0 8px">' + levelPill + ' &nbsp;' + esc(levelText) + '</p>' +
        '<div class="mr-chart">' + trend.svg + '</div>' +
        '<p class="mr-cap">Twelve months to ' + esc(g.label) + '. The band is one standard deviation either side of ' +
          'the mean of ' + n1(g.mean) + ' incidents a month.</p>' +
        (g.level !== 'C' ? '<div class="mr-chart">' + dist.svg + '</div>' +
          '<p class="mr-cap">How many of the twelve months carried each monthly total, with the normal curve fitted ' +
          'to the same twelve.</p>' : '') +
        '<div style="max-width:420px">' + distStats + '</div>');
    }

    /* manpower and attendance */
    var mpTable = g.mp ? table(['Measure', { label: 'Value', num: true }], [
      ['Headcount on the first day', { v: g.mp.start }],
      ['Headcount on the last day', { v: g.mp.end }],
      ['Average headcount', { v: n1(g.mp.avg) }],
      ['Resigned in the month', { v: g.mp.left }],
      ['Turnover', { v: pct1(g.mp.rate) }]
    ]) : '<p class="mr-note">No manpower register is loaded, so no headcount is shown.</p>';
    var attTable = '';
    if (g.att) {
      var cts = g.att.counts, tot2 = g.att.onRoll;
      attTable = table(['Attendance code', { label: 'Person-days', num: true }, { label: 'Share', num: true }],
        g.att.codes.map(function (c) {
          var v = cts[c.code] || 0;
          return [esc(c.label), { v: v }, { v: tot2 ? n1((v / tot2) * 100) + '%' : '—' }];
        }),
        ['<strong>All person-days on roll</strong>', { v: '<strong>' + tot2 + '</strong>' }, { v: '100%' }]) +
        '<p class="mr-note">Counted from the attendance sheet for ' + esc(g.label) +
        ', one row per person per day, only for people on roll that day.</p>';
    } else {
      attTable = '<p class="mr-note">The attendance register covers ' +
        ((window.SMAO_HR && window.SMAO_HR.year) || 'its own year') + ', so no attendance is shown for ' +
        esc(g.label) + '.</p>';
    }
    add('MANPOWER AND ATTENDANCE', '<div class="mr-two"><div>' + mpTable + '</div><div>' + attTable + '</div></div>');

    /* permissions and keys */
    var permTable = g.perms.length ? table(['Permission', 'Serial prefix', { label: 'Issued to date', num: true }],
      g.perms.map(function (x) { return [esc(x.label), esc(x.prefix), { v: x.issued }]; })) : '';
    var keyTable = g.keys ? table(['Key register', { label: 'Keys', num: true }], [
      ['Key records', { v: g.keys.records }],
      ['Total keys', { v: g.keys.total }],
      ['Delivered', { v: g.keys.delivered }],
      ['Lost', { v: g.keys.lost }],
      ['Broken', { v: g.keys.broken }],
      ['Stock', { v: g.keys.stock }]
    ]) : '';
    add('SECURITY PERMISSIONS AND KEYS',
      '<div class="mr-two"><div>' + (permTable || '<p class="mr-note">No permission sheets are loaded.</p>') +
        '<p class="mr-note">A running total to date: the serial counters carry no dates.</p></div>' +
        '<div>' + keyTable + '<p class="mr-note">The register as it stands today; it carries no dates, so it is a ' +
        'snapshot, not a monthly figure.</p></div></div>');

    /* risk */
    var riskTable = g.risk.bandList.length ? table(['Band', 'Score', { label: 'Open now', num: true }, 'What it calls for'],
      g.risk.bandList.map(function (b) {
        return [esc(b.name), b.min + '–' + b.max, { v: g.risk.bands[b.id] || 0 }, esc(b.action)];
      }), ['<strong>All open risks</strong>', '', { v: '<strong>' + g.risk.open + '</strong>' }, '']) : '';
    add('RISK REGISTER', riskTable +
      (g.risk.example ? '<p class="mr-note">The risk register holds its built-in examples; these are not saved records.</p>' : ''));

    /* findings */
    add('FINDINGS', '<ul class="mr-find">' + findings(g).map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>');

    /* method */
    var methodTable = table(['Block', 'Counted from'], [
      ['Incidents, by type, by site, by day, status', 'The incident register, dated by the record date, filtered to ' + g.label + '.'],
      ['Twelve-month mean and standard deviation', 'The same register, twelve months ending ' + g.label + '.'],
      ['Normal curve', 'Fitted to those twelve monthly totals, not to the incidents themselves. ' + levelText],
      ['Value and recovery', 'The item values on each record; a record without one is counted as not recorded, never as zero.'],
      ['Headcount, resignations, turnover', 'Resigned ÷ average headcount × 100.'],
      ['Attendance', 'The attendance sheet for the month, one row per person per day.'],
      ['Permissions issued', 'The serial counters behind the four permission sheets, a running total to date, not a monthly count.'],
      ['Keys', 'The key register as it stands today.'],
      ['Risk', 'The risk register: open items, banded by likelihood × impact.']
    ].map(function (r) { return [esc(r[0]), esc(r[1])]; }));
    add('WHAT EACH FIGURE IS COUNTED FROM', methodTable);

    var prepared = session ? esc(session.name) + '<br>' + esc(roleLabel(session.role)) : '—';
    var html =
      '<div class="page-head"><div><p class="eyebrow">Output</p><h1>Monthly security report</h1>' +
        '<p class="lede">One month for the Security Manager: the incidents, the rates, the distribution against a ' +
        'normal curve, the manpower, the permissions, the keys and the risks. Every figure is counted when the ' +
        'report is drawn, and each block says what it was counted from.</p></div></div>' +
      picker +
      '<article class="report-sheet wide">' +
        '<header class="sheet-head">' +
          '<span class="sheet-logo">' + (A.icon ? A.icon('i-chart') : '') + '</span>' +
          '<div><div class="org">' + esc((A.config && A.config.organisation) || 'HRE Solutions') + '</div>' +
            '<div class="sub">Monthly security management report</div></div>' +
          '<div class="doc"><div class="t">Reference</div><div class="n">' + esc(ref) + '</div></div>' +
        '</header>' +
        '<div class="sheet-body">' +
          '<div class="mr-meta">' +
            '<div><div class="l">Month</div><div class="v">' + esc(g.label) + '</div></div>' +
            '<div><div class="l">Client</div><div class="v">' + esc((A.config && A.config.client) || 'National Sky') + '</div></div>' +
            '<div><div class="l">Prepared by</div><div class="v">' + prepared + '</div></div>' +
            '<div><div class="l">Generated</div><div class="v">' + esc(stamp()) + '</div></div>' +
          '</div>' +
          parts.join('') +
          '<div class="mr-sign">' +
            '<div><div class="line"></div><div class="who"><b>Prepared by</b>' +
              (session ? esc(session.name) + ' · ' + esc(roleLabel(session.role)) : 'Security Manager') + '</div></div>' +
            '<div><div class="line"></div><div class="who"><b>Reviewed and signed</b>Security Manager · date</div></div>' +
          '</div>' +
        '</div>' +
        '<footer class="sheet-foot"><span>' + esc((A.config && A.config.appName) || 'HRE Solutions') + ' · ' +
          esc((A.config && A.config.subName) || '') + '</span><span>·</span>' +
          '<span>Generated ' + esc(stamp()) + '</span><span class="pg">' + esc(ref) + '</span></footer>' +
        '<div class="sheet-rights">' + esc((A.config && A.config.rights) || '') + '</div>' +
      '</article>';

    return { title: 'Monthly security report', html: html, after: bind };
  }

  function bind() {
    var mo = document.getElementById('mr-month');
    var yr = document.getElementById('mr-year');
    var go = function () {
      var m = mo ? mo.value : picked().month;
      var y = yr ? yr.value : picked().year;
      location.hash = '#/reports/monthly-security?m=' + y + '-' + pad2(Number(m) + 1);
    };
    if (mo) mo.addEventListener('change', go);
    if (yr) yr.addEventListener('change', go);
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest ? e.target.closest('[data-mr]') : null;
    if (!el) return;
    var what = el.getAttribute('data-mr');
    if (what === 'print') window.print();
    if (what === 'word') exportWord();
  });

  /* -------------------------------------------------------- word (.docx)
     A real .docx, built here: the text is editable Word text, and the three
     charts are the same charts the screen draws, turned into pictures. The
     figures come from the same gather() the page uses, so the file can never
     disagree with what he sees. */

  var CRC = (function () {
    var t = new Uint32Array(256), n, c, k;
    for (n = 0; n < 256; n++) {
      c = n;
      for (k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(buf) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(s) { return new TextEncoder().encode(s); }

  /* Store-only zip: a .docx is a zip, and Word reads stored entries happily. */
  function zipStore(files) {
    var parts = [], central = [], offset = 0, total, out, pos = 0;
    files.forEach(function (f) {
      var name = utf8(f.name), data = f.data, crc = crc32(data);
      var lh = new Uint8Array(30 + name.length), dv = new DataView(lh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, 0, true);
      dv.setUint16(12, 0x21, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true);
      dv.setUint16(28, 0, true);
      lh.set(name, 30);
      parts.push(lh, data);
      var ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x21, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      ch.set(name, 46);
      central.push(ch);
      offset += lh.length + data.length;
    });
    var cdSize = central.reduce(function (n, c) { return n + c.length; }, 0);
    var end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    total = offset + cdSize + 22;
    out = new Uint8Array(total);
    parts.concat(central).concat([end]).forEach(function (b) { out.set(b, pos); pos += b.length; });
    return out;
  }

  function xe(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\u00a0/g, ' ');
  }
  function wrun(text, o) {
    o = o || {};
    return '<w:r><w:rPr>' + (o.bold ? '<w:b/>' : '') + (o.italic ? '<w:i/>' : '') +
      (o.size ? '<w:sz w:val="' + o.size + '"/><w:szCs w:val="' + o.size + '"/>' : '') +
      (o.color ? '<w:color w:val="' + o.color + '"/>' : '') + '</w:rPr>' +
      '<w:t xml:space="preserve">' + xe(text) + '</w:t></w:r>';
  }
  function wpara(text, o) {
    o = o || {};
    return '<w:p><w:pPr>' + (o.style ? '<w:pStyle w:val="' + o.style + '"/>' : '') +
      (o.align ? '<w:jc w:val="' + o.align + '"/>' : '') +
      (o.spacing ? '<w:spacing w:after="' + o.spacing + '"/>' : '') +
      (o.keepNext ? '<w:keepNext/>' : '') + '</w:pPr>' +
      (o.bold || o.size || o.color || o.italic ? wrun(text, o) : wrun(text, {})) + '</w:p>';
  }
  function wcell(text, o) {
    o = o || {};
    var w = o.width || 2000;
    return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' +
      (o.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : '') +
      '<w:vAlign w:val="top"/></w:tcPr>' +
      '<w:p><w:pPr><w:spacing w:before="30" w:after="30"/>' +
      (o.align ? '<w:jc w:val="' + o.align + '"/>' : '') + '</w:pPr>' +
      wrun(text, { bold: o.bold, size: 17, color: o.color }) + '</w:p></w:tc>';
  }
  function wtable(head, rows, foot, widths) {
    var total = 9638, n = head.length;
    var w = widths || head.map(function () { return Math.round(total / n); });
    var s = '<w:tbl><w:tblPr><w:tblW w:w="' + total + '" w:type="dxa"/>' +
      '<w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (b) {
        return '<w:' + b + ' w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>';
      }).join('') + '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>' +
      '<w:tblGrid>' + w.map(function (x) { return '<w:gridCol w:w="' + x + '"/>'; }).join('') + '</w:tblGrid>';
    s += '<w:tr>' + head.map(function (h, i) {
      return wcell(h.label || h, { width: w[i], bold: true, fill: 'EEF2F7', align: h.num ? 'right' : 'left' });
    }).join('') + '</w:tr>';
    rows.forEach(function (r) {
      s += '<w:tr>' + r.map(function (c, i) {
        var v = (c && typeof c === 'object') ? c.v : c;
        return wcell(v == null ? '—' : String(v).replace(/<[^>]+>/g, ''), {
          width: w[i], align: (head[i] && head[i].num) ? 'right' : 'left'
        });
      }).join('') + '</w:tr>';
    });
    if (foot) {
      s += '<w:tr>' + foot.map(function (c, i) {
        var v = (c && typeof c === 'object') ? c.v : c;
        return wcell(String(v == null ? '' : v).replace(/<[^>]+>/g, ''), {
          width: w[i], bold: true, align: (head[i] && head[i].num) ? 'right' : 'left'
        });
      }).join('') + '</w:tr>';
    }
    return s + '</w:tbl>' + wpara('', { size: 10, spacing: 60 });
  }
  function wimage(relId, wPx, hPx, id) {
    var cx = Math.round(wPx * 9525), cy = Math.round(hPx * 9525);
    return '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="60" w:after="120"/></w:pPr><w:r><w:drawing>' +
      '<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/>' +
      '<wp:docPr id="' + id + '" name="Chart ' + id + '"/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
      '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:nvPicPr><pic:cNvPr id="' + id + '" name="Chart ' + id + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="' + relId + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm>' +
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>' +
      '</wp:inline></w:drawing></w:r></w:p>';
  }

  function rasterise(svg, wPx, hPx) {
    return new Promise(function (resolve, reject) {
      var blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        try {
          var scale = 2, c = document.createElement('canvas');
          c.width = Math.round(wPx * scale);
          c.height = Math.round(hPx * scale);
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          resolve(c.toDataURL('image/png'));
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('chart could not be drawn')); };
      img.src = url;
    });
  }
  function pngBytes(dataUrl) {
    var b64 = String(dataUrl).split(',')[1] || '';
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function stylesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>' +
      '<w:sz w:val="20"/><w:szCs w:val="20"/><w:color w:val="0F1A2B"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="90" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MRTitle"><w:name w:val="MR Title"/><w:basedOn w:val="Normal"/>' +
      '<w:pPr><w:spacing w:after="40"/><w:pBdr><w:bottom w:val="single" w:sz="18" w:space="4" w:color="0F1A2B"/></w:pBdr></w:pPr>' +
      '<w:rPr><w:b/><w:sz w:val="38"/><w:color w:val="0F1A2B"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MRSub"><w:name w:val="MR Sub"/><w:basedOn w:val="Normal"/>' +
      '<w:rPr><w:sz w:val="19"/><w:color w:val="65758C"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MRH2"><w:name w:val="MR Heading 2"/><w:basedOn w:val="Normal"/>' +
      '<w:pPr><w:keepNext/><w:spacing w:before="300" w:after="90"/>' +
      '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="3" w:color="CBD5E1"/></w:pBdr></w:pPr>' +
      '<w:rPr><w:b/><w:sz w:val="22"/><w:color w:val="1D4ED8"/><w:caps/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MRSmall"><w:name w:val="MR Small"/><w:basedOn w:val="Normal"/>' +
      '<w:rPr><w:sz w:val="16"/><w:color w:val="65758C"/></w:rPr></w:style>' +
      '</w:styles>';
  }

  function docBody(g, imgs) {
    var ref = 'MR-' + g.year + '-' + pad2(g.month + 1);
    var session = A.session ? A.session() : null;
    var total = g.records.length;
    var cfg = A.config || {};
    var out = '';
    var change = total - g.prevCount;

    out += wpara('Monthly Security Management Report', { style: 'MRTitle' });
    out += wpara(g.label + '  ·  ' + ref + '  ·  ' + (cfg.client || 'National Sky') + '  ·  ' +
      (cfg.serviceProvider || 'Musanda Security Services'), { style: 'MRSub' });
    out += wpara('Generated ' + stamp() + ' by ' + ((cfg.appName || 'HRE Solutions')) +
      (session ? ' for ' + session.name : ''), { style: 'MRSmall', spacing: 200 });

    out += wpara('1 · Summary', { style: 'MRH2' });
    out += wtable(['Measure', { label: 'Value', num: true }, 'Reads as'], [
      ['Incidents in ' + g.label, { v: String(total) },
        g.prevLabel ? 'previous month ' + g.prevCount + (change ? ' (' + (change > 0 ? '+' : '') + change + ')' : '') : 'no previous month'],
      ['Closed', { v: g.byStatus.closed + ' of ' + total },
        total ? Math.round(g.byStatus.closed / total * 100) + '% closed, ' + (g.byStatus.pending || 0) + ' pending' : 'nothing to close'],
      ['Twelve-month mean', { v: n1(g.mean) + ' / month' },
        g.z == null ? 'no variation across the twelve months' : 'this month ' + (g.z > 0 ? '+' : '') + n1(g.z) + ' standard deviations'],
      ['Value recorded', { v: g.valued ? money(g.value) : 'Not recorded' },
        g.valued + ' of ' + total + ' records carry a value'],
      ['Average headcount', { v: g.mp ? n1(g.mp.avg) : '—' },
        g.mp ? g.mp.left + ' resigned, turnover ' + pct1(g.mp.rate) : 'no staff register'],
      ['Open risks', { v: String(g.risk.open) },
        (g.risk.bands.critical || 0) + ' critical, ' + (g.risk.bands.high || 0) + ' high']
    ], null, [3600, 1400, 4638]);
    out += wpara('Every figure is counted when the report is built, from the registers named in the last section.',
      { style: 'MRSmall' });

    out += wpara('2 · Incidents by type', { style: 'MRH2' });
    var tRows = (A.incidentTypes || []).map(function (t) {
      var n = g.byType[t.id] || 0;
      var avg12 = g.series.reduce(function (a, s) { return a + (s.byType[t.id] || 0); }, 0) / 12;
      return [t.name, { v: String(n) }, { v: total ? Math.round(n / total * 100) + '%' : '—' }, { v: n1(avg12) }];
    });
    out += wtable(['Incident type', { label: 'This month', num: true }, { label: 'Share', num: true },
      { label: 'Monthly average, 12 months', num: true }], tRows,
      ['All types', { v: String(total) }, { v: total ? '100%' : '—' }, { v: n1(g.mean) }], [3438, 2000, 1800, 2400]);

    out += wpara('3 · Incidents by site', { style: 'MRH2' });
    var sites = Object.keys(g.bySite).sort(function (a, b) { return g.bySite[b] - g.bySite[a]; });
    if (sites.length) {
      out += wtable(['Site', { label: 'Incidents', num: true }, { label: 'Share', num: true }],
        sites.map(function (s) { return [s, { v: String(g.bySite[s]) }, { v: total ? Math.round(g.bySite[s] / total * 100) + '%' : '—' }]; }),
        ['All sites', { v: String(total) }, { v: total ? '100%' : '—' }], [5638, 2000, 2000]);
    } else {
      out += wpara('No incident in this month names a site.', { style: 'MRSmall' });
    }

    out += wpara('4 · The month, day by day', { style: 'MRH2' });
    if (imgs.daily) out += wimage('rIdDaily', 640, Math.round(640 * imgs.dailyH / imgs.dailyW), 101);
    out += wpara('Incidents recorded on each day of ' + g.label + '.', { style: 'MRSmall' });

    out += wpara('5 · Status and timeliness', { style: 'MRH2' });
    out += wtable(['Status', { label: 'Records', num: true }, { label: 'Share', num: true }], [
      ['Pending, waiting for the Security Manager', { v: String(g.byStatus.pending || 0) },
        { v: total ? Math.round((g.byStatus.pending || 0) / total * 100) + '%' : '—' }],
      ['Closed', { v: String(g.byStatus.closed || 0) },
        { v: total ? Math.round((g.byStatus.closed || 0) / total * 100) + '%' : '—' }]
    ], ['All records', { v: String(total) }, { v: total ? '100%' : '—' }], [5638, 2000, 2000]);
    out += wpara(g.closedWithDate
      ? 'Average time from record to closure: ' +
        n1(g.closeDays.reduce(function (a, b) { return a + b; }, 0) / g.closedWithDate) + ' days across ' +
        g.closedWithDate + ' closed record' + (g.closedWithDate === 1 ? '' : 's') + ' that carry a closure date.'
      : 'No closed record in this month carries a closure date, so no average is shown.', { style: 'MRSmall' });

    out += wpara('6 · Distribution and normal variation', { style: 'MRH2' });
    out += wpara({
      A: 'Curve supported by the data. ',
      B: 'Curve indicative only. ',
      C: 'Not enough data for a curve. '
    }[g.level] + ({
      A: g.total12 + ' incidents across ' + g.monthsWith + ' of the twelve months; the curve describes those twelve months and is not a forecast.',
      B: g.total12 + ' incidents across ' + g.monthsWith + ' of the twelve months is thin: the curve is drawn dashed because it describes this little history and cannot carry a prediction.',
      C: 'The last twelve months hold ' + g.total12 + ' incident' + (g.total12 === 1 ? '' : 's') + ' across ' +
        g.monthsWith + ' month' + (g.monthsWith === 1 ? '' : 's') + ', too little for a normal curve to mean anything. What the register supports is the counts and the month-by-month line.'
    }[g.level]), { bold: false });
    if (imgs.trend) out += wimage('rIdTrend', 640, Math.round(640 * imgs.trendH / imgs.trendW), 102);
    out += wpara('Twelve months to ' + g.label + ', with the mean and one standard deviation either side.', { style: 'MRSmall' });
    if (imgs.dist) {
      out += wimage('rIdDist', 640, Math.round(640 * imgs.distH / imgs.distW), 103);
      out += wpara('Months at each monthly total, with the normal curve fitted to the same twelve months.', { style: 'MRSmall' });
    }
    out += wtable(['Measure', { label: 'Value', num: true }], [
      ['Incidents in ' + g.label, { v: String(total) }],
      ['Twelve-month total', { v: String(g.total12) }],
      ['Twelve-month mean, per month', { v: n1(g.mean) }],
      ['Standard deviation', { v: g.sd ? n1(g.sd) : '—' }],
      ['This month against the mean', { v: g.z == null ? '—' : (g.z > 0 ? '+' : '') + n1(g.z) + ' σ' }],
      ['Months with at least one incident', { v: g.monthsWith + ' of 12' }]
    ], null, [6638, 3000]);

    out += wpara('7 · Losses', { style: 'MRH2' });
    out += wtable(['Loss', { label: 'Value', num: true }], [
      ['Value recorded against this month\'s incidents', { v: g.valued ? money(g.value) : 'Not recorded' }],
      ['Records carrying a value', { v: g.valued + ' of ' + total }],
      ['Records without a value', { v: String(g.unvalued) }],
      ['Items marked recovered', { v: String(g.recovered) }]
    ], null, [6638, 3000]);

    out += wpara('8 · Manpower and attendance', { style: 'MRH2' });
    if (g.mp) {
      out += wtable(['Staff', { label: 'Value', num: true }], [
        ['Headcount on the first day', { v: String(g.mp.start) }],
        ['Headcount on the last day', { v: String(g.mp.end) }],
        ['Average headcount', { v: n1(g.mp.avg) }],
        ['Resigned in the month', { v: String(g.mp.left) }],
        ['Turnover', { v: pct1(g.mp.rate) }]
      ], null, [6638, 3000]);
    } else {
      out += wpara('No staff register loaded.', { style: 'MRSmall' });
    }
    if (g.att) {
      out += wtable(['Attendance code', { label: 'Person-days', num: true }, { label: 'Share', num: true }],
        g.att.codes.map(function (c) {
          var v = g.att.counts[c.code] || 0;
          return [c.label, { v: String(v) }, { v: g.att.onRoll ? n1(v / g.att.onRoll * 100) + '%' : '—' }];
        }),
        ['All person-days on roll', { v: String(g.att.onRoll) }, { v: '100%' }], [4638, 2500, 2500]);
      out += wpara('Counted from the attendance sheet for ' + g.label + ', one row per person per day, only for people on roll that day.',
        { style: 'MRSmall' });
    } else {
      out += wpara('The attendance register covers ' + ((window.SMAO_HR && window.SMAO_HR.year) || 'its own year') +
        ', so no attendance is shown for ' + g.label + '.', { style: 'MRSmall' });
    }

    out += wpara('9 · Security permissions and keys', { style: 'MRH2' });
    if (g.perms.length) {
      out += wtable(['Permission', 'Serial prefix', { label: 'Issued to date', num: true }],
        g.perms.map(function (p) { return [p.label, p.prefix, { v: String(p.issued) }]; }), null, [5638, 2000, 2000]);
      out += wpara('A running total to date: the serial counters carry no dates.', { style: 'MRSmall' });
    }
    if (g.keys) {
      out += wtable(['Key register', { label: 'Keys', num: true }], [
        ['Key records', { v: String(g.keys.records) }],
        ['Total keys', { v: String(g.keys.total) }],
        ['Delivered', { v: String(g.keys.delivered) }],
        ['Lost', { v: String(g.keys.lost) }],
        ['Broken', { v: String(g.keys.broken) }],
        ['Stock', { v: String(g.keys.stock) }]
      ], null, [6638, 3000]);
      out += wpara('The register as it stands today; it carries no dates, so it is a snapshot.', { style: 'MRSmall' });
    }

    out += wpara('10 · Risk register', { style: 'MRH2' });
    if (g.risk.bandList.length) {
      out += wtable(['Band', 'Score', { label: 'Open now', num: true }, 'What it calls for'],
        g.risk.bandList.map(function (b) {
          return [b.name, b.min + '–' + b.max, { v: String(g.risk.bands[b.id] || 0) }, b.action];
        }), ['All open risks', '', { v: String(g.risk.open) }, ''], [1600, 1200, 1400, 5438]);
      if (g.risk.example) out += wpara('The risk register holds its built-in examples; these are not saved records.', { style: 'MRSmall' });
    }

    out += wpara('11 · Findings', { style: 'MRH2' });
    findings(g).forEach(function (f) { out += wpara('•  ' + f); });

    out += wpara('12 · What each figure is counted from', { style: 'MRH2' });
    out += wtable(['Block', 'Counted from'], [
      ['Incidents, by type, by site, by day, status', 'The incident register, dated by the record date, filtered to ' + g.label + '.'],
      ['Twelve-month mean and standard deviation', 'The same register, twelve months ending ' + g.label + '.'],
      ['Normal curve', 'Fitted to those twelve monthly totals, not to the incidents themselves.'],
      ['Value and recovery', 'The item values on each record; a record without one is counted as not recorded, never as zero.'],
      ['Headcount, resignations, turnover', 'Resigned ÷ average headcount × 100.'],
      ['Attendance', 'The attendance sheet for the month, one row per person per day.'],
      ['Permissions issued', 'The serial counters behind the four permission sheets, a running total to date.'],
      ['Keys', 'The key register as it stands today.'],
      ['Risk', 'The risk register: open items banded by likelihood × impact.']
    ], null, [4000, 5638]);

    out += wpara('Prepared by ' + (session ? session.name + ' · ' + (session.role || '') : 'Security Manager') +
      '        Reviewed and signed ______________________', { spacing: 300 });
    out += wpara((cfg.appName || 'HRE Solutions') + ' · ' + (cfg.subName || '') + ' · ' + ref + ' · generated ' + stamp(),
      { style: 'MRSmall' });
    return out;
  }

  function buildDocx(g, imgs) {
    var files = [];
    var media = [];
    if (imgs.daily) media.push(['word/media/chart-daily.png', 'rIdDaily']);
    if (imgs.trend) media.push(['word/media/chart-trend.png', 'rIdTrend']);
    if (imgs.dist) media.push(['word/media/chart-dist.png', 'rIdDist']);

    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Default Extension="png" ContentType="image/png"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '</Types>';

    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>';

    var drels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      media.map(function (m) {
        return '<Relationship Id="' + m[1] + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="' +
          m[0].replace('word/', '') + '"/>';
      }).join('') + '</Relationships>';

    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>' +
      docBody(g, imgs) +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1020" w:right="1020" w:bottom="1020" w:left="1020" w:header="708" w:footer="708" w:gutter="0"/>' +
      '</w:sectPr></w:body></w:document>';

    files.push({ name: '[Content_Types].xml', data: utf8(ct) });
    files.push({ name: '_rels/.rels', data: utf8(rels) });
    files.push({ name: 'word/_rels/document.xml.rels', data: utf8(drels) });
    files.push({ name: 'word/styles.xml', data: utf8(stylesXml()) });
    files.push({ name: 'word/document.xml', data: utf8(doc) });
    if (imgs.daily) files.push({ name: 'word/media/chart-daily.png', data: pngBytes(imgs.daily) });
    if (imgs.trend) files.push({ name: 'word/media/chart-trend.png', data: pngBytes(imgs.trend) });
    if (imgs.dist) files.push({ name: 'word/media/chart-dist.png', data: pngBytes(imgs.dist) });
    return zipStore(files);
  }

  function saveFile(bytes, filename, mime) {
    if (A.saveBlob) { A.saveBlob(bytes, filename, mime); return; }
    var blob = new Blob([bytes], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }

  function exportWord() {
    syncA();
    if (A.previewOn && A.previewOn()) {
      window.alert('These rows are the layout sample, not saved records, so they are not exported. ' +
        'Turn the sample off to export the register.');
      return;
    }
    var btn = document.querySelector('[data-mr="word"]');
    var was = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Building the Word file…'; }
    var p = picked();
    var g = gather(p.year, p.month);
    var trend = trendSvg(g), daily = dailySvg(g), dist = distSvg(g);
    var jobs = [rasterise(trend.svg, trend.w, trend.h), rasterise(daily.svg, daily.w, daily.h)];
    if (g.level !== 'C') jobs.push(rasterise(dist.svg, dist.w, dist.h));
    Promise.all(jobs).then(function (pngs) {
      var imgs = {
        trend: pngs[0], trendW: trend.w, trendH: trend.h,
        daily: pngs[1], dailyW: daily.w, dailyH: daily.h
      };
      if (g.level !== 'C') { imgs.dist = pngs[2]; imgs.distW = dist.w; imgs.distH = dist.h; }
      var bytes = buildDocx(g, imgs);
      saveFile(bytes, 'Monthly security report - ' + g.label + '.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      if (btn) { btn.disabled = false; btn.textContent = was; }
    }).catch(function (err) {
      if (btn) { btn.disabled = false; btn.textContent = was; }
      window.alert('The Word file could not be built: ' + (err && err.message ? err.message : err));
    });
  }

  window.SMAO_MONTHLY = {
    view: view,
    exportWord: exportWord,
    gather: function (y, m) { syncA(); return gather(y, m); },
    charts: { trend: trendSvg, daily: dailySvg, dist: distSvg },
    buildDocx: buildDocx
  };
})();
