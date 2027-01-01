/* HRE Solutions · Security Management
   One way to read a long register.

   Every list that can hold years of rows asks the database for one page at a
   time, with the count of the whole register, and searches in the database
   rather than in the browser. Nothing here loads a whole table.

   A list can also be cut to a date range (state.dateCol with from and to) and
   taken out as a CSV file: the export reads every row the search and the dates
   match, a thousand at a time, not only the page on screen.

   Usage:
     var st = SMAO_PAGED.state({ table: 'incidents', select: '*',
                                 order: 'reported_at.desc',
                                 search: ['reference', 'summary'],
                                 dateCol: 'reported_at',
                                 filters: 'status=neq.draft' });
     SMAO_PAGED.fetch(st).then(function (st) { paint(st.rows); });
     SMAO_PAGED.controls(st)   -> the search box, the dates, the export, the pages
     SMAO_PAGED.wire(root, st, function () { reload and paint }) */
(function () {
  'use strict';

  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }

  function fresh() {
    return (window.SMAO && window.SMAO.auth && window.SMAO.auth.fresh)
      ? window.SMAO.auth.fresh()
      : Promise.resolve(sess() || {});
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* The state of one list: which page, how big, what is typed in the box,
     which days are asked for. */
  function state(o) {
    return {
      table: o.table, select: o.select || '*', order: o.order || '',
      search: o.search || [], filters: o.filters || '',
      dateCol: o.dateCol || '', dateLabel: o.dateLabel || 'Date',
      key: o.key || ('pg-' + Math.random().toString(36).slice(2, 8)),
      size: o.size || 25, page: 0, q: '', from: '', to: '',
      total: null, rows: [], error: '', loaded: false
    };
  }

  /* The search and the dates are added to the same query, so the database
     counts and returns only the rows that match both. */
  function queryParts(st, withPage) {
    var parts = ['select=' + encodeURIComponent(st.select)];
    if (st.order) parts.push('order=' + st.order);
    if (st.filters) parts.push(st.filters);
    if (st.dateCol) {
      if (st.from) parts.push(st.dateCol + '=gte.' + st.from);
      if (st.to) parts.push(st.dateCol + '=lte.' + st.to);
    }
    var q = String(st.q || '').trim();
    if (q && st.search.length) {
      /* the database does the searching, so it reaches every year, not the
         rows this browser happens to hold */
      var safe = q.replace(/[(),*]/g, ' ').trim();
      if (safe) {
        parts.push('or=(' + st.search.map(function (c) {
          return c + '.ilike.*' + encodeURIComponent(safe) + '*';
        }).join(',') + ')');
      }
    }
    if (withPage) {
      parts.push('limit=' + st.size);
      parts.push('offset=' + (st.page * st.size));
    }
    return parts;
  }

  function url(st) {
    return cfg().supabaseUrl + '/rest/v1/' + st.table + '?' + queryParts(st, true).join('&');
  }

  function headers(s2, count) {
    var h = {
      'Content-Type': 'application/json',
      apikey: cfg().supabaseAnonKey,
      Authorization: 'Bearer ' + ((s2 && s2.token) || cfg().supabaseAnonKey)
    };
    if (count) h.Prefer = 'count=exact';
    return h;
  }

  function fetch(st) {
    st.error = '';
    return fresh().then(function (s2) {
      return window.fetch(url(st), { headers: headers(s2, true) });
    }).then(function (r) {
      var range = r.headers.get('content-range') || '';
      var m = /\/(\d+)$/.exec(range);
      if (m) st.total = parseInt(m[1], 10);
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      return r.json();
    }).then(function (rows) {
      st.rows = rows || [];
      if (st.total === null) st.total = st.rows.length;
      st.loaded = true;
      return st;
    }).catch(function (e) {
      st.error = e.message;
      st.loaded = true;
      return st;
    });
  }

  /* ---- the whole match, for the export ---- */

  function fetchAll(st) {
    var size = 1000, all = [], offset = 0;
    function step() {
      return fresh().then(function (s2) {
        var parts = queryParts(st, false);
        parts.push('limit=' + size);
        parts.push('offset=' + offset);
        return window.fetch(cfg().supabaseUrl + '/rest/v1/' + st.table + '?' + parts.join('&'),
          { headers: headers(s2, false) });
      }).then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
        return r.json();
      }).then(function (rows) {
        rows = rows || [];
        all = all.concat(rows);
        if (rows.length < size) return all;
        offset += size;
        return step();
      });
    }
    return step();
  }

  function csvCell(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') v = JSON.stringify(v);
    v = String(v);
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  function toCsv(rows) {
    var cols = [];
    rows.forEach(function (r) {
      Object.keys(r).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); });
    });
    var lines = [cols.join(',')];
    rows.forEach(function (r) {
      lines.push(cols.map(function (c) { return csvCell(r[c]); }).join(','));
    });
    /* the byte-order mark lets Excel read Arabic names as they were saved */
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }

  function save(name, text) {
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    window.setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  function exportName(st) {
    var bits = [st.table];
    if (st.from) bits.push('from-' + st.from);
    if (st.to) bits.push('to-' + st.to);
    return bits.join('_') + '.csv';
  }

  function exportCsv(st, button) {
    var was = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Preparing…'; }
    return fetchAll(st).then(function (rows) {
      if (!rows.length) {
        if (button) { button.disabled = false; button.textContent = was; }
        window.alert('Nothing matches the search and the dates, so the file would be empty.');
        return;
      }
      save(exportName(st), toCsv(rows));
      if (button) {
        button.disabled = false;
        button.textContent = 'Exported ' + rows.length;
        window.setTimeout(function () { button.textContent = was; }, 2500);
      }
    }).catch(function (e) {
      if (button) { button.disabled = false; button.textContent = was; }
      window.alert('The export could not be read: ' + e.message);
    });
  }

  /* How long a dated record has left: lapsed, due within the warning, or
     still valid. One rule for every register that carries a date. */
  function clock() {
    return window.SMAO_CLOCK || (typeof window.CLOCK === 'function' ? window.CLOCK() : null);
  }

  function lapse(dateStr, warnDays) {
    if (!dateStr) return null;
    var c = clock();
    if (!c) return null;
    var days = c.dayDiff(c.today(), String(dateStr).slice(0, 10));
    if (days === null || days === undefined || isNaN(days)) return null;
    if (days < 0) return { days: days, cls: 'late', text: 'lapsed ' + (-days) + ' day' + (days === -1 ? '' : 's') + ' ago' };
    if (days === 0) return { days: 0, cls: 'pend', text: 'lapses today' };
    if (days <= (warnDays || 30)) return { days: days, cls: 'pend', text: 'in ' + days + ' days' };
    return { days: days, cls: 'ok', text: 'in ' + days + ' days' };
  }

  function lapseChip(dateStr, warnDays) {
    var l = lapse(dateStr, warnDays);
    if (!l) return '<span class="muted">no date</span>';
    return '<span class="ho-chip ' + l.cls + '">' + esc(l.text) + '</span>';
  }

  function pages(st) {
    if (!st.total) return 1;
    return Math.max(1, Math.ceil(st.total / st.size));
  }

  function controls(st, o) {
    o = o || {};
    var from = st.total ? (st.page * st.size) + 1 : 0;
    var to = st.total ? Math.min(st.total, (st.page + 1) * st.size) : 0;
    var label = o.label || 'rows';
    var dates = st.dateCol
      ? '<div class="pg-dates">' +
          '<input class="inp pg-from" id="' + esc(st.key) + '-from" type="date" value="' + esc(st.from) +
            '" aria-label="' + esc(st.dateLabel) + ' from" title="' + esc(st.dateLabel) + ' from">' +
          '<span class="small muted">to</span>' +
          '<input class="inp pg-to" id="' + esc(st.key) + '-to" type="date" value="' + esc(st.to) +
            '" aria-label="' + esc(st.dateLabel) + ' to" title="' + esc(st.dateLabel) + ' to">' +
          ((st.from || st.to) ? '<button class="btn btn-sm btn-ghost" data-pg-clear="' + esc(st.key) + '">Clear dates</button>' : '') +
        '</div>'
      : '';
    return '<div class="pg-bar no-print" data-pg="' + esc(st.key) + '">' +
      '<div class="pg-row">' +
        (st.search.length ? '<input class="inp pg-q" id="' + esc(st.key) + '-q" placeholder="' +
          esc(o.placeholder || 'Search every year') + '" value="' + esc(st.q) + '" autocomplete="off">' : '') +
        dates +
        '<button class="btn btn-sm" data-pg-export="' + esc(st.key) + '"' +
          (st.total ? '' : ' disabled aria-disabled="true"') + '>Export CSV</button>' +
      '</div>' +
      '<div class="pg-mid"><span class="small muted">' + from + '–' + to + ' of ' +
        (st.total === null ? '…' : st.total) + ' ' + esc(label) + '</span>' +
        '<button class="btn btn-sm" data-pg-prev="' + esc(st.key) + '"' + (st.page <= 0 ? ' disabled aria-disabled="true"' : '') + '>Previous</button>' +
        '<span class="small muted">page ' + (st.page + 1) + ' of ' + pages(st) + '</span>' +
        '<button class="btn btn-sm" data-pg-next="' + esc(st.key) + '"' + (st.page + 1 >= pages(st) ? ' disabled aria-disabled="true"' : '') + '>Next</button>' +
      '</div>' +
      (o.sizes === false ? '' : '<select class="inp pg-size" data-pg-size="' + esc(st.key) + '" aria-label="Rows on a page">' +
        [25, 50, 100, 200].map(function (n) {
          return '<option value="' + n + '"' + (n === st.size ? ' selected' : '') + '>' + n + ' a page</option>';
        }).join('') + '</select>') +
      '</div>';
  }

  /* One handler for every list on the screen: typing searches, the dates cut
     the range, the arrows page, the size box resizes, the button exports. */
  function wire(root, st, reload) {
    if (!root || root.getAttribute('data-pg-wired')) return;
    root.setAttribute('data-pg-wired', '1');
    var timer = null;
    root.addEventListener('input', function (e) {
      if (!e.target.classList || !e.target.classList.contains('pg-q')) return;
      var v = e.target.value;
      window.clearTimeout(timer);
      timer = window.setTimeout(function () { st.q = v; st.page = 0; reload(); }, 320);
    });
    root.addEventListener('change', function (e) {
      if (!e.target.classList) return;
      if (e.target.classList.contains('pg-size')) {
        st.size = Number(e.target.value) || 25; st.page = 0; reload();
        return;
      }
      if (e.target.classList.contains('pg-from')) { st.from = e.target.value || ''; st.page = 0; reload(); return; }
      if (e.target.classList.contains('pg-to')) { st.to = e.target.value || ''; st.page = 0; reload(); return; }
    });
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-pg-prev],[data-pg-next],[data-pg-export],[data-pg-clear]') : null;
      if (!t) return;
      if (t.getAttribute('data-pg-export')) { exportCsv(st, t); return; }
      if (t.getAttribute('data-pg-clear')) { st.from = ''; st.to = ''; st.page = 0; reload(); return; }
      if (t.getAttribute('data-pg-prev')) st.page = Math.max(0, st.page - 1);
      else st.page = Math.min(pages(st) - 1, st.page + 1);
      reload();
    });
  }

  function css() {
    if (document.getElementById('pg-style')) return;
    var st = document.createElement('style');
    st.id = 'pg-style';
    st.textContent =
      '.pg-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin:0 0 10px}' +
      '.pg-bar .inp{max-width:280px}' +
      '.pg-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}' +
      '.pg-dates{display:flex;gap:6px;align-items:center}' +
      '.pg-dates .inp{max-width:160px}' +
      '.pg-mid{display:flex;gap:8px;align-items:center;flex-wrap:wrap}' +
      '.pg-size{max-width:150px}';
    document.head.appendChild(st);
  }

  window.SMAO_PAGED = { state: state, fetch: fetch, controls: controls, wire: wire, css: css, esc: esc,
                        fetchAll: fetchAll, toCsv: toCsv, exportCsv: exportCsv, lapse: lapse, lapseChip: lapseChip };
})();
