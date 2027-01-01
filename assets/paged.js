/* HRE Solutions · Security Management
   One way to read a long register.

   Every list that can hold years of rows asks the database for one page at a
   time, with the count of the whole register, and searches in the database
   rather than in the browser. Nothing here loads a whole table.

   Usage:
     var st = SMAO_PAGED.state({ table: 'incidents', select: '*',
                                 order: 'reported_at.desc',
                                 search: ['reference', 'summary'],
                                 filters: 'status=neq.draft' });
     SMAO_PAGED.fetch(st).then(function (st) { paint(st.rows); });
     SMAO_PAGED.controls(st)   -> the search box, the page count and the arrows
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

  /* The state of one list: which page, how big, what is typed in the box. */
  function state(o) {
    return {
      table: o.table, select: o.select || '*', order: o.order || '',
      search: o.search || [], filters: o.filters || '',
      key: o.key || ('pg-' + Math.random().toString(36).slice(2, 8)),
      size: o.size || 25, page: 0, q: '', total: null, rows: [], error: '', loaded: false
    };
  }

  function url(st) {
    var parts = ['select=' + encodeURIComponent(st.select)];
    if (st.order) parts.push('order=' + st.order);
    if (st.filters) parts.push(st.filters);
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
    parts.push('limit=' + st.size);
    parts.push('offset=' + (st.page * st.size));
    return cfg().supabaseUrl + '/rest/v1/' + st.table + '?' + parts.join('&');
  }

  function fetch(st) {
    st.error = '';
    return fresh().then(function (s2) {
      return window.fetch(url(st), {
        headers: {
          'Content-Type': 'application/json',
          apikey: cfg().supabaseAnonKey,
          Authorization: 'Bearer ' + ((s2 && s2.token) || cfg().supabaseAnonKey),
          Prefer: 'count=exact'
        }
      });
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

  function pages(st) {
    if (!st.total) return 1;
    return Math.max(1, Math.ceil(st.total / st.size));
  }

  function controls(st, o) {
    o = o || {};
    var from = st.total ? (st.page * st.size) + 1 : 0;
    var to = st.total ? Math.min(st.total, (st.page + 1) * st.size) : 0;
    var label = o.label || 'rows';
    return '<div class="pg-bar no-print" data-pg="' + esc(st.key) + '">' +
      (st.search.length ? '<input class="inp pg-q" id="' + esc(st.key) + '-q" placeholder="' +
        esc(o.placeholder || 'Search every year') + '" value="' + esc(st.q) + '" autocomplete="off">' : '') +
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

  /* One handler for every list on the screen: typing searches, the arrows
     page, the size box resizes. */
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
      if (!e.target.classList || !e.target.classList.contains('pg-size')) return;
      st.size = Number(e.target.value) || 25; st.page = 0; reload();
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-pg-prev],[data-pg-next]') : null;
      if (!b) return;
      if (b.getAttribute('data-pg-prev')) st.page = Math.max(0, st.page - 1);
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
      '.pg-mid{display:flex;gap:8px;align-items:center;flex-wrap:wrap}' +
      '.pg-size{max-width:150px}';
    document.head.appendChild(st);
  }

  window.SMAO_PAGED = { state: state, fetch: fetch, controls: controls, wire: wire, css: css, esc: esc };
})();
