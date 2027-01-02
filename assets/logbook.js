/* HRE Solutions · Security Management
   Shift activities logbook and shift handover record.

   The operational day runs 07:00 to 07:00 the next morning, so the night
   shift belongs to the day whose morning handover opened it. Every time on
   these screens is 24-hour text, never a browser time control. */
(function () {
  'use strict';


  var CSS = '.lb-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}' +
    '.lb-tabs a{font-size:12px;padding:6px 12px;border:1px solid #dbe3ec;border-radius:99px;color:#475569;background:#fff;text-decoration:none}' +
    '.lb-tabs a.on{background:#0f172a;border-color:#0f172a;color:#fff}' +
    '.lb-day{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:14px}' +
    '.lb-day .cell{border:1px solid #e6ebf2;border-radius:10px;padding:10px 12px;background:#f8fafc}' +
    '.lb-day .k{font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:#64748b;font-weight:600}' +
    '.lb-day .v{font-size:13.5px;color:#0f172a;margin-top:2px}' +
    '.lb-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:center}' +
    '.lb-submit{border:1px solid #dbe3ec;border-radius:10px;padding:12px;background:#f8fafc;margin-top:14px}' +
    '.lb-submit h3{margin:0 0 4px;font-size:13px}' +
    '.lb-submit p{margin:0 0 10px;font-size:12px;color:#475569}' +
    '.lb-shiftblock{border:1px solid #e6ebf2;border-radius:10px;margin-bottom:14px;overflow:hidden;background:#fff}' +
    '.lb-shiftblock .hd{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;padding:10px 12px;background:#f1f5f9;border-bottom:1px solid #e6ebf2}' +
    '.lb-shiftblock .hd .nm{font-size:13px;font-weight:700;color:#0f172a}' +
    '.lb-shiftblock .hd .dm{font-size:11.5px;color:#475569;margin-top:2px}' +
    '.lb-shiftblock .bd{padding:10px 12px}' +
    '.ho-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}' +
    '.ho-form .full{grid-column:1/-1}' +
    '.ho-form label{display:block;font-size:11.5px;font-weight:600;color:#334155;margin-bottom:4px}' +
    '.ho-form .inp{border:1px solid #cbd5e1;border-radius:8px;padding:7px 9px;font-size:13px;color:#0f172a;background:#fff;width:100%}' +
    '.ho-chip{display:inline-block;font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 7px;border-radius:99px;border:1px solid transparent;white-space:nowrap}' +
    '.ho-chip.pend{background:#fff7ed;color:#9a3412;border-color:#fed7aa}' +
    '.ho-chip.closed{background:#ecfdf5;color:#166534;border-color:#bbf7d0}' +
    '.ho-chip.late{background:#fef2f2;color:#991b1b;border-color:#fecaca}' +
    '.ho-chip.zero{background:#f1f5f9;color:#475569;border-color:#e2e8f0}' +
    '.ho-chip.resp{background:#f0f9ff;color:#075985;border-color:#bae6fd}' +
    '.ho-sub{font-size:10.5px;color:#64748b}' +
    '.ho-stamp{font-size:11px;color:#64748b;line-height:1.45}' +
    '.ho-stamp b{color:#334155;font-weight:600}' +
    '.ho-note{border:1px solid #dbe3ec;border-radius:10px;padding:10px 12px;background:#f8fafc;margin-top:12px;font-size:12px;color:#475569}';
  function style() {
    if (document.getElementById('lb-style')) return;
    var st = document.createElement('style');
    st.id = 'lb-style'; st.textContent = CSS;
    document.head.appendChild(st);
  }

  var ACTIONS = ['Patrol round', 'Gate check', 'Handover', 'Key handover', 'Visitor escort',
    'Incident response', 'Radio check', 'Other'];

  var SHIFTS = [
    /* one vocabulary with the shifts table and the roster: AM, PM, NIGHT, DAY */
    { code: 'AM', name: 'Morning', start: '07:00', end: '15:00' },
    { code: 'PM', name: 'Evening', start: '15:00', end: '23:00' },
    { code: 'NIGHT', name: 'Night', start: '23:00', end: '07:00' },
    { code: 'DAY', name: 'Day work', start: '09:00', end: '17:00' }
  ];

  var state = { logbook: null, entries: [], manager: [], tasks: [], trail: [], clock: null, msg: '', err: '', busy: false, editing: null };
  /* the shift whose logbook is open; empty means the shift running now */
  var LB_SHIFT = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  /* Every date and every shift on these screens is read on the site's clock,
     Africa/Cairo, never on the device clock. See assets/clock.js */
  function CLOCK() { return window.SMAO_CLOCK; }
  function iso(d) {
    if (d instanceof Date) return CLOCK().parts(d).dayKey;
    if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
    return CLOCK().today();
  }
  function dayName(dayKey) {
    return CLOCK().fmtDayName(typeof dayKey === 'string' ? dayKey : iso(dayKey));
  }
  /* the shift running now, and the day it belongs to */
  function nowShift(now) {
    var ns = CLOCK().shiftNow(now);
    return { shift: shiftByCode(ns.shift.code), day: ns.day };
  }
  function shiftByCode(code) {
    for (var i = 0; i < SHIFTS.length; i++) if (SHIFTS[i].code === code) return SHIFTS[i];
    return SHIFTS[0];
  }

  function req(path, opts) {
    opts = opts || {};
    var s = sess() || {};
    var heads = {
      'Content-Type': 'application/json',
      apikey: cfg().supabaseAnonKey,
      Authorization: 'Bearer ' + (s.token || cfg().supabaseAnonKey)
    };
    if (opts.prefer) heads.Prefer = opts.prefer;
    if (opts.count) heads.Prefer = 'count=exact';
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      method: opts.method || 'GET', headers: heads, body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 200)); });
      if (opts.count) {
        var m = /\/(\d+)$/.exec(r.headers.get('content-range') || '');
        return m ? parseInt(m[1], 10) : 0;
      }
      return r.text();
    }).then(function (t) { return opts.count ? t : (t ? JSON.parse(t) : null); });
  }

  function root() { return document.getElementById('lb-root'); }

  function paint(html) {
    var el = root();
    if (el) el.innerHTML = html;
    if (window.SMAO_PEOPLE) window.SMAO_PEOPLE.attachAll();
  }
  function rerender() {
    var path = (location.hash || '').replace(/^#/, '');
    if (path.indexOf('/logbook/all') === 0) { loadAllDay(); return; }
    if (path.indexOf('/logbook/manage') === 0) { loadManager(); return; }
    if (path.indexOf('/handover/report') === 0) { loadHandoverReport(); return; }
    if (path.indexOf('/handover') === 0) { loadHandover(); return; }
    loadShift();
  }

  /* ------------------------------------------------------------ the shift */

  function ensureLogbook(day, shift) {
    var q = 'logbooks?select=*&day_date=eq.' + iso(day) + '&shift_code=eq.' + shift.code;
    return req(q).then(function (rows) {
      if (rows && rows.length) return rows[0];
      var s = sess() || {};
      /* The deputy on the shift, from the standing team, not whoever happened
         to open the logbook first. The signed-in name is only a fallback. */
      var team = ((window.SMAO && window.SMAO.db && window.SMAO.db.shiftTeam) || [])
        .filter(function (r) { return r.shift_code === shift.code && r.role === 'deputy'; })[0];
      return req('logbooks', {
        method: 'POST', prefer: 'return=representation',
        body: [{
          day_date: iso(day), shift_code: shift.code,
          shift_start: shift.start, shift_end: shift.end,
          deputy_name: (team && team.person_name) || s.name || '', status: 'open'
        }]
      }).then(function (made) {
        if (made && made.length) return made[0];
        return req(q).then(function (again) { return again[0]; });
      });
    });
  }

  function loadShift() {
    var ns = nowShift();
    var sh = LB_SHIFT ? shiftByCode(LB_SHIFT) : ns.shift;
    paint('<section class="card"><div class="card-body"><p>Opening the logbook…</p></div></section>');
    ensureLogbook(ns.day, sh).then(function (lb) {
      state.logbook = lb;
      return req('logbook_entries?select=*&logbook_id=eq.' + lb.id + '&order=start_time.asc');
    }).then(function (rows) {
      state.entries = rows || [];
      paint(renderShift());
    }).catch(function (e) {
      paint('<section class="card"><div class="card-body"><p>The logbook could not load: ' + esc(e.message) + '</p></div></section>');
    });
  }

  /* Every shift the site runs, so a shift other than the one on duty can be
     filled and read on the same day. */
  function shiftSelect(cur) {
    return '<select class="inp" id="lb-shift" aria-label="Shift" style="max-width:230px" ' +
      'onchange="window.SMAO_LOGBOOK.pickShift(this.value)">' +
      SHIFTS.map(function (s) {
        return '<option value="' + s.code + '"' + (s.code === cur ? ' selected' : '') + '>' +
          esc(s.name) + ' ' + esc(s.start) + '–' + esc(s.end) + '</option>';
      }).join('') + '</select>';
  }

  function renderShift() {
    var lb = state.logbook, e = state.entries;
    var first = e.length ? e[0].start_time : '—', last = e.length ? e[e.length - 1].start_time : '—';
    var chip = lb.status === 'open' ? 'Open · not submitted' :
      lb.status === 'submitted' ? 'Submitted · waiting for the Security Manager' :
      lb.status === 'approved' ? 'Reviewed by the Security Manager' : 'Returned to the deputy';
    var open = lb.status === 'open';
    var rows = e.map(function (r) {
      var acts = open
        ? '<td class="right no-print"><button class="btn btn-sm btn-ghost" data-lb="edit-entry" data-id="' + esc(r.id) + '">Edit</button> ' +
          '<button class="btn btn-sm btn-ghost" data-lb="del-entry" data-id="' + esc(r.id) + '">Delete</button></td>'
        : '<td class="no-print"></td>';
      return '<tr><td class="mono">' + esc(r.start_time) + '</td><td>' + esc(r.action) + '</td><td>' + esc(r.description) +
        '</td><td class="mono">' + esc(r.end_time) + '</td><td>' + esc(r.reported_by || '—') + '</td><td class="muted">' +
        esc(r.remarks || '—') + '</td>' + acts + '</tr>';
    }).join('');
    var open = lb.status === 'open';
    /* A returned shift is not open. It carries the reason it came back, and the
       deputy reopens it before correcting anything: the database keeps who
       reopened it, and when, in reopened_at and reopened_by. */
    var back = '<div class="lb-submit"><h3>Returned to the deputy</h3>' +
      '<p>' + (lb.manager_comment ? 'The Security Manager sent this shift back: “' + esc(lb.manager_comment) + '”'
        : 'The Security Manager sent this shift back to be corrected.') + '</p>' +
      (lb.returned_reason && lb.returned_reason !== lb.manager_comment
        ? '<p class="ho-stamp">Reason recorded: ' + esc(lb.returned_reason) + '</p>' : '') +
      '<div class="lb-actions"><button class="btn btn-accent" data-lb="reopen">Reopen this shift to correct it</button>' +
      '<button class="btn" data-lb="print">Print this shift</button></div>' +
      (state.err ? '<p style="color:#991b1b;font-size:12px">' + esc(state.err) + '</p>' : '') +
      (state.msg ? '<p style="color:#166534;font-size:12px">' + esc(state.msg) + '</p>' : '') + '</div>';
    var ed = state.editing ? e.filter(function (x) { return x.id === state.editing; })[0] : null;
    var form = open ? '<div class="lb-submit"><h3>' + (ed ? 'Correct this entry' : 'Add an entry') + '</h3>' +
      '<div class="ho-form" style="margin-top:8px">' +
      '<div><label>Start time (24 hour)</label><input class="inp" id="lb-start" placeholder="07:15" value="' + esc(ed ? ed.start_time : '') + '"></div>' +
      '<div><label>Action</label><select class="inp" id="lb-action">' + ACTIONS.map(function (a) {
        return '<option' + (ed && ed.action === a ? ' selected' : '') + '>' + esc(a) + '</option>'; }).join('') + '</select></div>' +
      '<div><label>End time (24 hour)</label><input class="inp" id="lb-end" placeholder="07:40" value="' + esc(ed ? ed.end_time : '') + '"></div>' +
      '<div class="full"><label>Description</label><textarea class="inp" id="lb-desc" rows="2">' + esc(ed ? ed.description : '') + '</textarea></div>' +
      '<div><label>Reported by</label><input class="inp" id="lb-by" value="' + esc(ed ? (ed.reported_by || '') : ((sess() || {}).name || '')) + '"></div>' +
      '<div><label>Remarks</label><input class="inp" id="lb-rem" value="' + esc(ed ? (ed.remarks || '') : '') + '"></div>' +
      '<div><label>Person involved: name</label><input class="inp" id="lb-person" autocomplete="off" data-person-picker="1" data-person-badge-target="lb-badge" placeholder="Start typing a name"></div>' +
      '<div><label>Badge or ID number (optional)</label><input class="inp" id="lb-badge" placeholder="Leave empty if there is none"></div></div>' +
      '<div class="lb-actions"><button class="btn btn-accent" data-lb="add-entry">' + (ed ? 'Save changes' : 'Save entry') + '</button>' +
      (ed ? '<button class="btn" data-lb="cancel-edit">Cancel</button>' : '') +
      '<button class="btn" data-lb="submit">Submit this shift to the Security Manager</button>' +
      '<button class="btn" data-lb="print">Print this shift</button></div>' +
      (state.err ? '<p style="color:#991b1b;font-size:12px">' + esc(state.err) + '</p>' : '') +
      (state.msg ? '<p style="color:#166534;font-size:12px">' + esc(state.msg) + '</p>' : '') + '</div>' :
      (lb.status === 'returned' ? back :
      '<div class="lb-submit"><h3>' + esc(chip) + '</h3><p>This shift is locked. Only the Security Manager can return it with a reason.</p>' +
      '<div class="lb-actions"><button class="btn" data-lb="print">Print this shift</button></div></div>');

    return '<div class="notice info" hidden><div><strong>' + esc(dayName(lb.day_date)) + ' · ' +
      esc(shiftByCode(lb.shift_code).name) + ' shift ' + esc(lb.shift_start) + '–' + esc(lb.shift_end) +
      '</strong><p>Deputy manager on this shift: <strong>' + esc(lb.deputy_name || 'not recorded') +
      '</strong>. The day runs 07:00 to 07:00 the next morning, so the night shift belongs to the day that began this morning.</p></div></div>' +
      '<div class="lb-day">' +
      '<div class="cell"><div class="k">Shift</div><div class="v">' + shiftSelect(lb.shift_code) + '</div></div>' +
      '<div class="cell"><div class="k">Entries</div><div class="v">' + e.length + '</div></div>' +
      '<div class="cell"><div class="k">First</div><div class="v mono">' + esc(first) + '</div></div>' +
      '<div class="cell"><div class="k">Last</div><div class="v mono">' + esc(last) + '</div></div>' +
      '<div class="cell"><div class="k">State</div><div class="v">' + esc(chip) + '</div></div></div>' +
      '<section class="card"><div class="card-head"><div><h2>Entries, in the order they happened</h2>' +
      '<div class="sub">' + e.length + ' entries · from the database</div></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Start</th><th>Action</th><th>Description</th>' +
      '<th>End</th><th>Reported by</th><th>Remarks</th><th class="no-print"></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" class="muted">No entries yet on this shift.</td></tr>') +
      '</tbody></table></div>' + form + '</section>';
  }

  function addEntry() {
    var g = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
    var start = g('lb-start'), end = g('lb-end'), action = g('lb-action'), desc = g('lb-desc');
    state.err = ''; state.msg = '';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end)) {
      state.err = 'The times must be 24-hour, like 07:15.'; paint(renderShift()); return;
    }
    if (!desc) { state.err = 'A description is needed.'; paint(renderShift()); return; }
    var who = document.getElementById('lb-person');
    var lb = state.logbook || {};
    if (state.editing) { saveEntryEdit(); return; }
    req('logbook_entries', { method: 'POST', prefer: 'return=representation', body: [{
      logbook_id: lb.id, start_time: start, end_time: end, action: action,
      description: desc, reported_by: g('lb-by'), remarks: g('lb-rem'),
      created_by_name: (sess() || {}).name || ''
    }] }).then(function (rows) {
      var entry = (rows || [])[0];
      if (!window.SMAO_PEOPLE || !who || !who.value.trim() || !entry) return null;
      return window.SMAO_PEOPLE.resolve(who).then(function (pid) {
        if (!pid) return null;
        var at = new Date();
        if (lb.day_date) at = new Date(lb.day_date + 'T' + (start || '00:00') + ':00+02:00');
        return window.SMAO_PEOPLE.record(pid, {
          kind: 'log', ref_id: entry.id, reference: null, occurred_at: at.toISOString(),
          title: action || null, detail: (desc || '').slice(0, 600),
          area: lb.shift_code || null, site: null, status: 'logged'
        }).then(function () {
          return req('logbook_entries?id=eq.' + entry.id, {
            method: 'PATCH', prefer: 'return=minimal', body: { person_id: pid }
          });
        });
      }).catch(function (e) { window.console.warn('person: ' + e.message); return null; });
    }).then(function () { state.msg = 'Entry saved.'; loadShift(); })
      .catch(function (e) { state.err = e.message; paint(renderShift()); });
  }

  /* Correcting an entry: the row is changed in place, so the shift keeps its
     order and the record keeps the times that were typed. */
  function saveEntryEdit() {
    var g = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
    var start = g('lb-start'), end = g('lb-end'), action = g('lb-action'), desc = g('lb-desc');
    state.err = ''; state.msg = '';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end)) {
      state.err = 'The times must be 24-hour, like 07:15.'; paint(renderShift()); return;
    }
    if (!desc) { state.err = 'A description is needed.'; paint(renderShift()); return; }
    var id = state.editing;
    req('logbook_entries?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH', prefer: 'return=minimal',
      body: { start_time: start, end_time: end, action: action, description: desc,
              reported_by: g('lb-by'), remarks: g('lb-rem') }
    }).then(function () {
      state.editing = null;
      state.msg = 'Entry corrected.';
      loadShift();
    }).catch(function (e) { state.err = e.message; paint(renderShift()); });
  }

  /* Deleting an entry: the deputy says yes first, and the row leaves the shift
     for good. The register above it is read again from the database after. */
  function deleteEntry(id) {
    var row = (state.entries || []).filter(function (x) { return x.id === id; })[0];
    var what = row ? (row.start_time + ' · ' + row.description) : 'this entry';
    if (!window.confirm('Delete ' + what + '? This cannot be undone.')) return;
    state.err = ''; state.msg = '';
    req('logbook_entries?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal' })
      .then(function () {
        if (state.editing === id) state.editing = null;
        state.msg = 'Entry deleted.';
        loadShift();
      })
      .catch(function (e) { state.err = e.message; paint(renderShift()); });
  }

  /* Reopening a returned shift: the status goes back to open, and the database
     stamps who did it and when. Nothing is deleted: the entries and the reason
     the shift came back stay on the record. */
  function reopenShift() {
    var lb = state.logbook || {};
    var s = sess() || {};
    state.err = ''; state.msg = '';
    if (lb.status !== 'returned') { state.err = 'Only a returned shift is reopened.'; paint(renderShift()); return; }
    req('logbooks?id=eq.' + lb.id, { method: 'PATCH', prefer: 'return=minimal', body: {
      status: 'open', reopened_at: new Date().toISOString(), reopened_by: s.uid || null
    } }).then(function () {
      state.msg = 'Shift reopened. Add what was missing, then submit it to the Security Manager again.';
      loadShift();
    }).catch(function (e) { state.err = e.message; paint(renderShift()); });
  }

  function submitShift() {
    var lb = state.logbook || {};
    var q = 'handover_tasks_live?select=id,task,status,responsible_day,responsible_shift' +
      '&responsible_day=eq.' + lb.day_date + '&responsible_shift=eq.' + lb.shift_code + '&status=eq.pending';
    state.err = ''; state.msg = '';
    req(q).then(function (rows) {
      var stuck = rows || [];
      if (stuck.length) {
        state.err = 'Nothing was sent. ' + stuck.length + ' task' + (stuck.length === 1 ? '' : 's') +
          ' on this shift ' + (stuck.length === 1 ? 'was' : 'were') + ' never handed over: ' +
          stuck.map(function (t) { return t.task; }).join('; ') +
          '. Open Shift handover, press "Hand this list to the next shift", then submit this shift.';
        paint(renderShift()); return;
      }
      req('logbooks?id=eq.' + state.logbook.id, { method: 'PATCH', prefer: 'return=minimal', body: {
        status: 'submitted', submitted_at: new Date().toISOString()
      } }).then(function () { state.msg = 'Sent to the Security Manager.'; loadShift(); })
        .catch(function (e) { state.err = e.message; paint(renderShift()); });
    }).catch(function (e) { state.err = e.message; paint(renderShift()); });
  }

  /* ------------------------------------------- the manager and the whole day */

  /* The manager's list is read a page at a time from the database, with the
     year chosen there: a logbook that has run for years never loads whole. */
  var LB_LIST = null, LB_YEAR = '';

  function lbListState() {
    if (!LB_LIST) {
      LB_LIST = window.SMAO_PAGED.state({
        table: 'logbooks', select: '*', order: 'day_date.desc,shift_code.asc',
        search: ['deputy_name'], dateCol: 'day_date', dateLabel: 'Shift day', key: 'lb-manage'
      });
    }
    return LB_LIST;
  }

  function lbFilters() {
    return LB_YEAR ? 'day_date=gte.' + LB_YEAR + '-01-01&day_date=lt.' + (Number(LB_YEAR) + 1) + '-01-01' : '';
  }

  function yearSelect(id) {
    var now = Number(CLOCK().today().slice(0, 4));
    var out = ['<select class="inp" id="' + id + '" aria-label="Year" style="max-width:150px"><option value="">Every year</option>'];
    for (var y = now; y >= now - 5; y--) out.push('<option value="' + y + '">' + y + '</option>');
    out.push('</select>');
    return out.join('');
  }

  function loadManager() {
    paint('<section class="card"><div class="card-body"><p>Reading the submitted shifts…</p></div></section>');
    var st = lbListState();
    st.filters = lbFilters();
    window.SMAO_PAGED.fetch(st).then(function () {
      state.manager = st.rows || [];
      /* how many shifts are waiting for review is a count of the register,
         not of the page on screen */
      return req('logbooks?select=id&status=eq.submitted&limit=0&' + (lbFilters() || 'id=not.is.null'), { count: true })
        .then(function (n) { state.waiting = n; })
        .catch(function () { state.waiting = null; });
    }).then(function () {
      paint(renderManager(st));
      var box = root();
      if (box) window.SMAO_PAGED.wire(box, st, loadManager);
      var y = document.getElementById('lb-year');
      if (y) {
        y.value = LB_YEAR;
        y.addEventListener('change', function () { LB_YEAR = y.value; st.page = 0; loadManager(); });
      }
    }).catch(function (e) {
      paint('<section class="card"><div class="card-body"><p>The list could not load: ' + esc(e.message) + '</p></div></section>');
    });
  }

  function renderManager(st) {
    st = st || lbListState();
    var list = state.manager;
    var sub = list.filter(function (r) { return r.status === 'submitted'; });
    var waiting = (typeof state.waiting === 'number') ? state.waiting : sub.length;
    var body = list.map(function (r) {
      var chip = r.status === 'submitted' ? 'Submitted · waiting for you' :
        r.status === 'approved' ? 'Reviewed' : r.status === 'returned' ? 'Returned to the deputy' : 'Open · not submitted';
      var acts = r.status === 'submitted' ?
        '<div class="lb-actions"><input class="inp" id="cm-' + r.id + '" placeholder="Comment back to the deputy" style="max-width:320px">' +
        '<button class="btn btn-accent btn-sm" data-lb="review" data-id="' + r.id + '" data-to="approved">Mark as reviewed</button>' +
        '<button class="btn btn-sm" data-lb="review" data-id="' + r.id + '" data-to="returned">Return to the deputy</button></div>' : '';
      return '<div class="lb-shiftblock"><div class="hd"><div><div class="nm">' +
        esc(dayName(r.day_date)) + ' · ' + esc(shiftByCode(r.shift_code).name) + ' ' +
        esc(r.shift_start) + '–' + esc(r.shift_end) + '</div><div class="dm">Deputy manager: ' +
        esc(r.deputy_name || '—') + '</div></div><span class="chip">' + esc(chip) + '</span></div>' +
        '<div class="bd">' + (r.manager_comment ? '<p class="ho-stamp"><b>Your comment</b> ' + esc(r.manager_comment) + '</p>' : '') +
        (r.reopened_at ? '<p class="ho-stamp"><b>Reopened by the deputy</b> ' + esc(CLOCK().fmtStamp(r.reopened_at)) + '</p>' : '') +
        acts + '</div></div>';
    }).join('');
    return '<div class="notice info"><div><strong>' + waiting + ' shift(s) waiting for review</strong>' +
      '<p>Reading is open to the administrator, the deputy manager, the Security Manager and the supervisors. Only the Security Manager reviews, comments and returns.</p></div></div>' +
      window.SMAO_PAGED.controls(st, { label: 'shifts', placeholder: 'Search the deputy manager' }) +
      '<section class="card"><div class="card-head"><div><h2>Shift logbooks</h2>' +
        '<div class="sub" hidden>Read from the database a page at a time</div></div>' +
        '<div class="right">' + yearSelect('lb-year') + '</div></div>' +
      '<div class="card-body">' + (body || '<p class="muted">No shifts' + (LB_YEAR ? ' in ' + esc(LB_YEAR) : '') + '.</p>') + '</div></section>';
  }

  function reviewShift(id, to) {
    var box = document.getElementById('cm-' + id);
    var comment = box ? box.value.trim() : '';
    req('logbooks?id=eq.' + id, { method: 'PATCH', prefer: 'return=minimal', body: {
      status: to, manager_comment: comment || null,
      reviewed_at: new Date().toISOString(), returned_reason: to === 'returned' ? (comment || 'See the comment') : null
    } }).then(loadManager).catch(function (e) { state.err = e.message; loadManager(); });
  }

  function loadAllDay() {
    paint('<section class="card"><div class="card-body"><p>Building the all-day logbook…</p></div></section>');
    var ns = nowShift();
    var day = iso(ns.day);
    req('logbooks?select=*&day_date=eq.' + day + '&order=shift_code.asc').then(function (lbs) {
      state.manager = lbs || [];
      var subs = (lbs || []).filter(function (l) { return l.status === 'approved' || l.status === 'submitted'; });
      return Promise.all(subs.map(function (l) {
        return req('logbook_entries?select=*&logbook_id=eq.' + l.id + '&order=start_time.asc')
          .then(function (rows) { return { lb: l, rows: rows || [] }; });
      }));
    }).then(function (blocks) {
      state.trail = blocks; paint(renderAllDay(day));
    }).catch(function (e) {
      paint('<section class="card"><div class="card-body"><p>The report could not load: ' + esc(e.message) + '</p></div></section>');
    });
  }

  function renderAllDay(day) {
    var all = state.manager, blocks = state.trail || [];
    var missing = SHIFTS.filter(function (s) {
      return !all.some(function (l) { return l.shift_code === s.code && (l.status === 'submitted' || l.status === 'approved'); });
    });
    var body = blocks.map(function (b) {
      var rows = b.rows.map(function (r) {
        return '<tr><td class="mono">' + esc(r.start_time) + '–' + esc(r.end_time) + '</td><td>' + esc(r.action) +
          '</td><td>' + esc(r.description) + '</td><td>' + esc(r.reported_by || '—') + '</td></tr>';
      }).join('');
      return '<div class="lb-shiftblock"><div class="hd"><div><div class="nm">' +
        esc(shiftByCode(b.lb.shift_code).name) + ' shift · ' + esc(b.lb.shift_start) + '–' + esc(b.lb.shift_end) + '</div>' +
        '<div class="dm">Deputy manager: ' + esc(b.lb.deputy_name || '—') + '</div></div></div><div class="bd">' +
        '<table class="data"><thead><tr><th>Time</th><th>Action</th><th>Description</th><th>Reported by</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="4" class="muted">No entries.</td></tr>') + '</tbody></table></div></div>';
    }).join('');
    var miss = missing.length ? '<p class="ho-stamp" style="color:#9a3412"><b>Not submitted:</b> ' +
      missing.map(function (s) { return s.name; }).join(', ') + '. A shift that is never submitted is shown here, not left out.</p>' : '';
    return '<div class="notice info"><div><strong>All day activities logbook · ' + esc(dayName(day)) + '</strong>' +
      '<p>Built only from the shifts that were submitted. The day began at 07:00 and ends at 07:00 tomorrow, so the night shift belongs to this same day. This copy cannot be edited.</p>' + miss + '</div></div>' +
      '<div class="lb-actions" style="margin-bottom:12px"><button class="btn" data-lb="print">Print A4</button></div>' + body +
      '<p class="ho-stamp" style="margin-top:16px">Deputy manager sign-off: ____________________________   Date: ____________</p>';
  }

  /* ------------------------------------------------------- the handover list */

  function loadHandover() {
    paint('<section class="card"><div class="card-body"><p>Reading the handover list…</p></div></section>');
    var all = function (page) {
      return req('handover_tasks_live?select=*&order=status.asc,deadline_date.asc,id.asc&limit=500&offset=' + (page * 500))
        .then(function (rows) {
          rows = rows || [];
          if (rows.length < 500) return rows;
          return all(page + 1).then(function (more) { return rows.concat(more); });
        });
    };
    all(0).then(function (rows) {
      state.tasks = rows || []; paint(renderHandover());
    }).catch(function (e) {
      paint('<section class="card"><div class="card-body"><p>The list could not load: ' + esc(e.message) + '</p></div></section>');
    });
  }

  function taskRow(t, n) {
    var ns = nowShift();
    var resp = t.responsible_day === iso(ns.day) && t.responsible_shift === ns.shift.code;
    var late = t.status === 'closed' ? t.overdue_at_close : t.overdue_shifts;
    return '<tr><td class="mono">' + n + '</td><td><strong>' + esc(t.task) + '</strong><br><span class="ho-sub">' +
      esc(t.description || '') + '</span></td><td>' + esc(t.owner_name) + '</td><td>' +
      (resp ? '<span class="ho-chip resp">This shift</span>' : esc(shiftByCode(t.responsible_shift).name + ', ' + t.responsible_day)) +
      '</td><td class="mono">' + esc(t.deadline_date) + '</td><td class="muted">' + esc(t.special_notes || '—') + '</td>' +
      '<td><span class="ho-chip ' + (t.status === 'closed' ? 'closed' : 'pend') + '">' + esc(t.status) + '</span></td>' +
      '<td>' + (late > 0 ? '<span class="ho-chip late">' + late + ' shift' + (late > 1 ? 's' : '') + '</span>' : '<span class="ho-chip zero">0</span>') + '</td>' +
      '<td class="ho-stamp"><b>Created</b> ' + esc(t.created_by_name) + '<br>' + esc(CLOCK().fmtStamp(t.created_at)) +
      (t.status === 'closed' ? '<br><b>Closed</b> ' + esc(t.closed_by_name) + '<br>' + esc(CLOCK().fmtStamp(t.closed_at)) : '') +
      '</td><td>' + (t.status === 'pending' ? '<button class="btn btn-sm" data-lb="close-task" data-id="' + t.id + '">Close</button>' : '') + '</td></tr>';
  }

  function renderHandover() {
    var list = state.tasks, ns = nowShift();
    var mine = list.filter(function (t) {
      return t.status === 'pending' && t.responsible_day === iso(ns.day) && t.responsible_shift === ns.shift.code; });
    var pending = list.filter(function (t) { return t.status === 'pending'; }).length;
    var closed = list.filter(function (t) { return t.status === 'closed'; }).length;
    var rows = mine.map(function (t, i) { return taskRow(t, i + 1); }).join('');
    /* A refused save has to be visible on this page too, not only on the logbook. */
    var notice = (state.err ? '<p style="color:#991b1b;font-size:13px;margin:0 0 10px"><strong>Nothing was saved.</strong> ' + esc(state.err) + '</p>' : '') +
                 (state.msg ? '<p style="color:#166534;font-size:13px;margin:0 0 10px">' + esc(state.msg) + '</p>' : '');
    return notice + '<div class="notice info"><div><strong>' + esc(dayName(ns.day)) + ' · ' + esc(ns.shift.name) + ' shift ' +
      esc(ns.shift.start) + '–' + esc(ns.shift.end) + '</strong><p>Responsibility for a task travels with it: whatever shift it is in, that shift\'s deputy chases it and closes it out.</p></div></div>' +
      '<div class="lb-day"><div class="cell"><div class="k">Tasks on this shift</div><div class="v">' + mine.length + '</div></div>' +
      '<div class="cell"><div class="k">Pending, all shifts</div><div class="v">' + pending + '</div></div>' +
      '<div class="cell"><div class="k">Closed</div><div class="v">' + closed + '</div></div></div>' +
      '<section class="card"><div class="card-head"><div><h2>Handover tasks on this shift</h2><div class="sub">' +
      mine.length + ' tasks · oldest deadline first</div></div><div class="right"><button class="btn btn-sm btn-accent" data-lb="new-task">New task</button></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Sn</th><th>Task</th><th>Owner</th><th>Responsible shift</th>' +
      '<th>Deadline</th><th>Special notes</th><th>Status</th><th>Overdue</th><th>Stamped by</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="10" class="muted">No tasks on this shift.</td></tr>') + '</tbody></table></div>' +
      '<div class="ho-note" id="lb-new" hidden><h3>New handover task</h3>' +
      '<div class="ho-form" style="margin-top:8px">' +
      '<div class="full"><label>Task</label><input class="inp" id="ht-task"></div>' +
      '<div><label>Owner</label><input class="inp" id="ht-owner" placeholder="Officer name"></div>' +
      '<div><label>Deadline date</label><input class="inp" id="ht-deadline" placeholder="2027-01-02"></div>' +
      '<div><label>Zone</label><select class="inp" id="ht-zone"><option value="">Whole site</option></select></div>' +
      '<div class="full"><label>Description</label><textarea class="inp" id="ht-desc" rows="2"></textarea></div>' +
      '<div class="full"><label>Special notes</label><textarea class="inp" id="ht-notes" rows="2"></textarea></div></div>' +
      '<div class="lb-actions"><button class="btn btn-accent" data-lb="save-task">Save task</button>' +
      '<button class="btn" data-lb="cancel-task">Cancel</button></div></div>' +
      '<div class="lb-actions"><button class="btn" data-lb="hand-over">Hand this list to the next shift</button>' +
      '<button class="btn" data-lb="print">Print this shift</button></div></section>';
  }

  function saveTask() {
    var g = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
    var ns = nowShift();
    if (!g('ht-task') || !g('ht-owner') || !/^\d{4}-\d{2}-\d{2}$/.test(g('ht-deadline'))) {
      state.err = 'A task, an owner and a deadline as 2027-01-02 are needed.'; paint(renderHandover()); return;
    }
    var s = sess() || {};
    req('handover_tasks', { method: 'POST', prefer: 'return=minimal', body: [{
      task: g('ht-task'), owner_name: g('ht-owner'), description: g('ht-desc'), zone_id: g('ht-zone') || null,
      deadline_date: g('ht-deadline'), special_notes: g('ht-notes'), status: 'pending',
      origin_day: iso(ns.day), origin_shift: ns.shift.code,
      responsible_day: iso(ns.day), responsible_shift: ns.shift.code,
      created_by_name: s.name || ''
    }] }).then(loadHandover).catch(function (e) { state.err = e.message; paint(renderHandover()); });
  }

  /* The zones a handover can cover, read once and dropped into the form. */
  function fillZones() {
    var sel = document.getElementById('ht-zone');
    if (!sel || sel.getAttribute('data-filled') === 'yes') return;
    req('locations?select=id,name&order=name.asc').then(function (rows) {
      sel.innerHTML = '<option value="">Whole site</option>' + (rows || []).map(function (l) {
        return '<option value="' + l.id + '">' + (l.name || l.id) + '</option>';
      }).join('');
      sel.setAttribute('data-filled', 'yes');
    }).catch(function () { /* the whole-site option stays */ });
  }

  function closeTask(id) {
    var s = sess() || {};
    var t = state.tasks.filter(function (x) { return x.id === id; })[0] || {};
    req('handover_tasks?id=eq.' + id, { method: 'PATCH', prefer: 'return=minimal', body: {
      status: 'closed', closed_by_name: s.name || '', closed_at: new Date().toISOString(),
      overdue_at_close: t.overdue_shifts || 0
    } }).then(loadHandover).catch(function (e) { state.err = e.message; paint(renderHandover()); });
  }

  /* every pending task moves to the next shift in the rota, as the same task */
  function handOver() {
    var ns = nowShift();
    var i = SHIFTS.map(function (s) { return s.code; }).indexOf(ns.shift.code);
    var next = SHIFTS[(i + 1) % 3];
    var nextDay = CLOCK().addDays(iso(ns.day), next.code === 'AM' ? 1 : 0);
    var pend = state.tasks.filter(function (t) { return t.status === 'pending'; });
    if (!pend.length) { state.msg = 'Nothing pending to hand over.'; paint(renderHandover()); return; }
    Promise.all(pend.map(function (t) {
      return req('handover_tasks?id=eq.' + t.id, { method: 'PATCH', prefer: 'return=minimal', body: {
        responsible_day: nextDay, responsible_shift: next.code
      } }).then(function () {
        return req('handover_task_shifts', { method: 'POST', prefer: 'return=minimal', body: [{
          task_id: t.id, day_date: nextDay, shift_code: next.code, note: 'carried at the handover'
        }] });
      });
    })).then(function () { state.msg = pend.length + ' task(s) handed to the ' + next.name + ' shift.'; loadHandover(); })
      .catch(function (e) { state.err = e.message; paint(renderHandover()); });
  }

  /* --------------------------------------------- the report and the counts */

  /* The handover report reads the register a page at a time and takes its
     figures from the database: with years of tasks, a report that counted the
     rows it happened to load would be wrong. */
  var HO_ALL = null, HO_PEND = null, HO_CLOSED = null, HO_YEAR = '', HO_COUNTS = {};

  function hoState(kind) {
    var key = kind === 'pending' ? HO_PEND : (kind === 'closed' ? HO_CLOSED : HO_ALL);
    if (!key) {
      key = window.SMAO_PAGED.state({
        table: 'handover_tasks_live', select: '*',
        order: kind === 'pending' ? 'deadline_date.asc' : 'deadline_date.desc',
        search: ['task', 'owner_name'], dateCol: 'deadline_date', dateLabel: 'Deadline', key: 'ho-' + kind
      });
      if (kind === 'pending') HO_PEND = key;
      else if (kind === 'closed') HO_CLOSED = key;
      else HO_ALL = key;
    }
    key.filters = hoFilters(kind);
    return key;
  }

  function hoFilters(kind) {
    var f = [];
    if (kind === 'pending') f.push('status=eq.pending');
    if (kind === 'closed') f.push('status=eq.closed');
    if (HO_YEAR) {
      f.push('deadline_date=gte.' + HO_YEAR + '-01-01');
      f.push('deadline_date=lt.' + (Number(HO_YEAR) + 1) + '-01-01');
    }
    return f.join('&');
  }

  function countOf(filter) {
    return req('handover_tasks_live?select=id&limit=0&' + (filter || 'id=not.is.null'), { count: true })
      .catch(function () { return 0; });
  }

  function loadHandoverReport() {
    paint('<section class="card"><div class="card-body"><p>Reading the handover tasks…</p></div></section>');
    req('app_clock?select=today,this_month,this_year').then(function (c) {
      state.clock = (c && c[0]) || null;
      var month = (state.clock && state.clock.this_month) || '';
      var year = (state.clock && state.clock.this_year) || '';
      return Promise.all([
        countOf(''), countOf('status=eq.pending'), countOf('status=eq.closed'),
        countOf('status=eq.pending&overdue_days=gt.0'),
        countOf(month ? 'cairo_month=eq.' + month : ''), countOf(month ? 'cairo_month=eq.' + month + '&status=eq.pending' : ''),
        countOf(year ? 'cairo_month=like.' + year + '-*' : ''), countOf(year ? 'cairo_month=like.' + year + '-*&status=eq.pending' : ''),
        req('handover_tasks_live?select=created_at&status=eq.pending&order=created_at.asc&limit=1')
      ]);
    }).then(function (r) {
      HO_COUNTS = {
        total: r[0], pending: r[1], closed: r[2], overdue: r[3],
        monthTotal: r[4], monthPending: r[5], yearTotal: r[6], yearPending: r[7],
        oldest: (r[8] && r[8][0]) ? r[8][0].created_at : null
      };
      return Promise.all([window.SMAO_PAGED.fetch(hoState('all')),
                           window.SMAO_PAGED.fetch(hoState('pending')),
                           window.SMAO_PAGED.fetch(hoState('closed'))]);
    }).then(function () {
      paint(renderHandoverReport());
      window.SMAO_PAGED.css();
      ['all', 'pending', 'closed'].forEach(function (kind) {
        var box = document.getElementById('ho-' + kind);
        if (box) window.SMAO_PAGED.wire(box, hoState(kind), function () { repaintHo(kind); });
      });
      var box = root();
      if (box) {
        var y = document.getElementById('ho-year');
        if (y) {
          y.value = HO_YEAR;
          y.addEventListener('change', function () { HO_YEAR = y.value; loadHandoverReport(); });
        }
      }
    }).catch(function (e) {
      paint('<section class="card"><div class="card-body"><p>The report could not load: ' + esc(e.message) + '</p></div></section>');
    });
  }

  function repaintHo(kind) {
    var st = hoState(kind);
    window.SMAO_PAGED.fetch(st).then(function () {
      var box = document.getElementById('ho-' + kind);
      if (box) {
        box.innerHTML = window.SMAO_PAGED.controls(st, { label: kind === 'closed' ? 'closed tasks' : 'tasks' }) +
          table(st.rows);
      }
    });
  }

  function table(list) {
    if (!list.length) return '<p class="muted">None.</p>';
    return '<div class="table-wrap"><table class="data"><thead><tr><th>Sn</th><th>Task</th><th>Owner</th>' +
      '<th>Responsible shift</th><th>Deadline</th><th>Status</th><th>Overdue (days)</th><th>Created by</th><th>Closed by</th></tr></thead><tbody>' +
      list.map(function (t, i) {
        var late = t.status === 'closed' ? t.overdue_at_close : (t.overdue_days || 0);
        return '<tr><td class="mono">' + (i + 1) + '</td><td>' + esc(t.task) + '</td><td>' + esc(t.owner_name) +
          '</td><td>' + (t.responsible_shift
            ? '<a class="xref" href="#/roster" title="Open the roster for this shift">' + esc(shiftByCode(t.responsible_shift).name + ', ' + t.responsible_day) + '</a>'
            : esc(t.responsible_day || '—')) + '</td><td class="mono">' +
          esc(t.deadline_date) + '</td><td><span class="ho-chip ' + (t.status === 'closed' ? 'closed' : 'pend') + '">' +
          esc(t.status) + '</span></td><td>' + (late > 0 ? '<span class="ho-chip late">' + late + '</span>' : '0') +
          '</td><td class="ho-stamp">' + esc(t.created_by_name) + '<br>' + esc(CLOCK().fmtStamp(t.created_at)) +
          '</td><td class="ho-stamp">' + (t.status === 'closed' ? esc(t.closed_by_name) + '<br>' +
          esc(CLOCK().fmtStamp(t.closed_at)) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function figuresCard(title, total, pending, closed) {
    return '<section class="card" style="margin-bottom:14px"><div class="card-head"><div><h2>' + esc(title) +
      '</h2><div class="sub" hidden>Counted by the database, not by the rows on screen</div></div></div><div class="card-body">' +
      '<div class="lb-day"><div class="cell"><div class="k">Total</div><div class="v" style="font-size:22px;font-weight:700">' +
      total + '</div></div><div class="cell"><div class="k">Pending</div><div class="v" style="font-size:22px;font-weight:700">' +
      pending + '</div></div><div class="cell"><div class="k">Closed</div><div class="v" style="font-size:22px;font-weight:700">' +
      closed + '</div></div></div></div></section>';
  }

  function renderHandoverReport() {
    var c = state.clock || {}, k = HO_COUNTS;
    var monthLabel = c.this_month ? dayName(c.this_month + '-01').replace(/^\w+, /, '') : '';
    var openNow = '<section class="card" style="margin-bottom:14px"><div class="card-head"><div><h2>Open now</h2>' +
      '<div class="sub" hidden>Every task still open, whenever it was raised</div></div></div>' +
      '<div class="card-body"><div class="lb-day">' +
      '<div class="cell"><div class="k">Open</div><div class="v" style="font-size:22px;font-weight:700">' + k.pending + '</div></div>' +
      '<div class="cell"><div class="k">Overdue</div><div class="v" style="font-size:22px;font-weight:700">' + k.overdue + '</div></div></div>' +
      '<p class="ho-stamp">' + (k.oldest ? 'Oldest open task raised ' + esc(CLOCK().fmtStamp(k.oldest)) + '.' : 'Nothing is open.') +
      '</p></div></section>';
    var card = function (kind, title, sub) {
      var st = hoState(kind);
      return '<section class="card" style="margin-bottom:14px"><div class="card-head"><div><h2>' + esc(title) +
        '</h2><div class="sub">' + esc(sub) + '</div></div></div><div class="card-body" id="ho-' + kind + '">' +
        window.SMAO_PAGED.controls(st, { label: kind === 'closed' ? 'closed tasks' : 'tasks' }) + table(st.rows) +
        '</div></section>';
    };
    return '<div class="notice info"><div><strong>Handover report</strong><p>Every handover task, in three sections. ' +
      'The figures are counted by the database; each list is read a page at a time.</p></div></div>' +
      '<div class="actions no-print" style="margin-bottom:12px">' + yearSelect('ho-year') +
      '<button class="btn" data-lb="print">Print A4</button></div>' +
      openNow +
      figuresCard('This month · ' + monthLabel, k.monthTotal, k.monthPending, k.monthTotal - k.monthPending) +
      figuresCard('This year · ' + (c.this_year || ''), k.yearTotal, k.yearPending, k.yearTotal - k.yearPending) +
      card('all', 'All tasks', k.total + ' tasks · ' + k.pending + ' pending · ' + k.closed + ' closed') +
      card('pending', 'Pending', k.pending + ' tasks, carried into every shift until somebody closes them') +
      card('closed', 'Closed', k.closed + ' tasks, each with who closed it and when');
  }

  /* ------------------------------------------------------------- the views */

  function tabs(active) {
    var items = [
      ['logbook', '#/logbook', 'Shift logbook'],
      ['manage', '#/logbook/manage', 'Security Manager'],
      ['allday', '#/logbook/all', 'All-day logbook'],
      ['handover', '#/handover', 'Handover list'],
      ['report', '#/handover/report', 'Handover report']
    ];
    return '<div class="lb-tabs">' + items.map(function (i) {
      return '<a href="' + i[1] + '"' + (i[0] === active ? ' class="on"' : '') + '>' + esc(i[2]) + '</a>';
    }).join('') + '</div>';
  }

  function head(eyebrow, title, lede) {
    return '<div class="page-head"><div><p class="eyebrow">' + esc(eyebrow) + '</p><h1>' + esc(title) +
      '</h1><p class="lede">' + esc(lede) + '</p></div></div>';
  }

  function view(path) {
    style();
    var active = 'logbook', title = 'Shift logbook', eyebrow = 'Activities', lede =
      'One logbook for each shift. The day runs 07:00 to 07:00 the next morning, and the logbook is stamped with the date it began and the name of that day.';
    if (path.indexOf('/logbook/manage') === 0) {
      active = 'manage'; title = 'Shift logbooks, for review'; eyebrow = 'Activities';
      lede = 'The Security Manager reads a submitted shift, comments on it, marks it reviewed, or returns it to the deputy with a reason.';
    } else if (path.indexOf('/logbook/all') === 0) {
      active = 'allday'; title = 'All day activities logbook'; eyebrow = 'Output';
      lede = 'The three shifts in one audit copy, built only from the shifts that were submitted.';
    } else if (path.indexOf('/handover/report') === 0) {
      active = 'report'; title = 'Handover report'; eyebrow = 'Output';
      lede = 'Every handover task in three sections, with who created it and who closed it, and the counts for the month and the year.';
    } else if (path.indexOf('/handover') === 0) {
      active = 'handover'; title = 'Shift handover record'; eyebrow = 'Activities';
      lede = 'Every shift hands its open tasks to the next one. A task carries forward as the same task until somebody closes it, and the shift holding it is responsible for the follow-up.';
    }
    window.setTimeout(function () {
      if (active === 'manage') loadManager();
      else if (active === 'allday') loadAllDay();
      else if (active === 'report') loadHandoverReport();
      else if (active === 'handover') loadHandover();
      else loadShift();
    }, 0);
    return { title: title, html: head(eyebrow, title, lede) + tabs(active) + '<div id="lb-root"></div>', actions: '' };
  }

  function counts() {
    if (!state.tasks || !state.tasks.length) { loadHandoverReport(); return; }
    var el = document.getElementById('lb-root');
    if (el) el.innerHTML = renderCounts();
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-lb]') : null;
    if (!b) return;
    var act = b.getAttribute('data-lb');
    if (act === 'add-entry') { addEntry(); }
    else if (act === 'submit') { submitShift(); }
    else if (act === 'reopen') { reopenShift(); }
    else if (act === 'edit-entry') { state.editing = b.getAttribute('data-id'); state.msg = ''; state.err = ''; paint(renderShift()); }
    else if (act === 'del-entry') { deleteEntry(b.getAttribute('data-id')); }
    else if (act === 'cancel-edit') { state.editing = null; paint(renderShift()); }
    else if (act === 'print') { window.print(); }
    else if (act === 'review') { reviewShift(b.getAttribute('data-id'), b.getAttribute('data-to')); }
    else if (act === 'new-task') {
      var f = document.getElementById('lb-new');
      if (f) f.hidden = false;
      fillZones();
    }
    else if (act === 'cancel-task') { var g = document.getElementById('lb-new'); if (g) g.hidden = true; }
    else if (act === 'save-task') { saveTask(); }
    else if (act === 'close-task') { closeTask(b.getAttribute('data-id')); }
    else if (act === 'hand-over') { handOver(); }
    else if (act === 'counts') { counts(); }
  });

  if (window.SMAO_NOTICES) window.SMAO_NOTICES.onClear(function () { state.msg = ''; state.err = ''; });
  window.SMAO_LOGBOOK = { view: view, rerender: rerender, counts: counts, ACTIONS: ACTIONS, SHIFTS: SHIFTS,
    pickShift: function (code) { LB_SHIFT = String(code || ''); loadShift(); } };
})();

