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
    /* one vocabulary with the shifts table and the roster: AM, PM, NIGHT */
    { code: 'AM', name: 'Morning', start: '07:00', end: '15:00' },
    { code: 'PM', name: 'Evening', start: '15:00', end: '23:00' },
    { code: 'NIGHT', name: 'Night', start: '23:00', end: '07:00' }
  ];

  var state = { logbook: null, entries: [], manager: [], tasks: [], trail: [], clock: null, msg: '', err: '', busy: false };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function iso(d) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function dayName(d) {
    return d.toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'short', year: 'numeric' });
  }
  /* the shift running now, and the day it belongs to */
  function nowShift(now) {
    now = now || new Date();
    var h = now.getHours(), d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (h >= 7 && h < 15) return { shift: SHIFTS[0], day: d };
    if (h >= 15 && h < 23) return { shift: SHIFTS[1], day: d };
    if (h >= 23) return { shift: SHIFTS[2], day: d };
    d.setDate(d.getDate() - 1);
    return { shift: SHIFTS[2], day: d };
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
    return window.fetch(cfg().supabaseUrl + '/rest/v1/' + path, {
      method: opts.method || 'GET', headers: heads, body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 200)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : null; });
  }

  function root() { return document.getElementById('lb-root'); }

  function paint(html) {
    var el = root();
    if (el) el.innerHTML = html;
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
    paint('<section class="card"><div class="card-body"><p>Opening the logbook…</p></div></section>');
    ensureLogbook(ns.day, ns.shift).then(function (lb) {
      state.logbook = lb;
      return req('logbook_entries?select=*&logbook_id=eq.' + lb.id + '&order=start_time.asc');
    }).then(function (rows) {
      state.entries = rows || [];
      paint(renderShift());
    }).catch(function (e) {
      paint('<section class="card"><div class="card-body"><p>The logbook could not load: ' + esc(e.message) + '</p></div></section>');
    });
  }

  function renderShift() {
    var lb = state.logbook, e = state.entries;
    var first = e.length ? e[0].start_time : '—', last = e.length ? e[e.length - 1].start_time : '—';
    var chip = lb.status === 'open' ? 'Open · not submitted' :
      lb.status === 'submitted' ? 'Submitted · waiting for the Security Manager' :
      lb.status === 'approved' ? 'Reviewed by the Security Manager' : 'Returned to the deputy';
    var rows = e.map(function (r) {
      return '<tr><td class="mono">' + esc(r.start_time) + '</td><td>' + esc(r.action) + '</td><td>' + esc(r.description) +
        '</td><td class="mono">' + esc(r.end_time) + '</td><td>' + esc(r.reported_by || '—') + '</td><td class="muted">' +
        esc(r.remarks || '—') + '</td></tr>';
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
    var form = open ? '<div class="lb-submit"><h3>Add an entry</h3>' +
      '<div class="ho-form" style="margin-top:8px">' +
      '<div><label>Start time (24 hour)</label><input class="inp" id="lb-start" placeholder="07:15"></div>' +
      '<div><label>Action</label><select class="inp" id="lb-action">' + ACTIONS.map(function (a) {
        return '<option>' + esc(a) + '</option>'; }).join('') + '</select></div>' +
      '<div><label>End time (24 hour)</label><input class="inp" id="lb-end" placeholder="07:40"></div>' +
      '<div class="full"><label>Description</label><textarea class="inp" id="lb-desc" rows="2"></textarea></div>' +
      '<div><label>Reported by</label><input class="inp" id="lb-by" value="' + esc((sess() || {}).name || '') + '"></div>' +
      '<div><label>Remarks</label><input class="inp" id="lb-rem"></div></div>' +
      '<div class="lb-actions"><button class="btn btn-accent" data-lb="add-entry">Save entry</button>' +
      '<button class="btn" data-lb="submit">Submit this shift to the Security Manager</button>' +
      '<button class="btn" data-lb="print">Print this shift</button></div>' +
      (state.err ? '<p style="color:#991b1b;font-size:12px">' + esc(state.err) + '</p>' : '') +
      (state.msg ? '<p style="color:#166534;font-size:12px">' + esc(state.msg) + '</p>' : '') + '</div>' :
      (lb.status === 'returned' ? back :
      '<div class="lb-submit"><h3>' + esc(chip) + '</h3><p>This shift is locked. Only the Security Manager can return it with a reason.</p>' +
      '<div class="lb-actions"><button class="btn" data-lb="print">Print this shift</button></div></div>');

    return '<div class="notice info"><div><strong>' + esc(dayName(new Date(lb.day_date + 'T00:00:00'))) + ' · ' +
      esc(shiftByCode(lb.shift_code).name) + ' shift ' + esc(lb.shift_start) + '–' + esc(lb.shift_end) +
      '</strong><p>Deputy manager on this shift: <strong>' + esc(lb.deputy_name || 'not recorded') +
      '</strong>. The day runs 07:00 to 07:00 the next morning, so the night shift belongs to the day that began this morning.</p></div></div>' +
      '<div class="lb-day">' +
      '<div class="cell"><div class="k">Shift</div><div class="v">' + esc(shiftByCode(lb.shift_code).name) + ' ' + esc(lb.shift_start) + '–' + esc(lb.shift_end) + '</div></div>' +
      '<div class="cell"><div class="k">Entries</div><div class="v">' + e.length + '</div></div>' +
      '<div class="cell"><div class="k">First</div><div class="v mono">' + esc(first) + '</div></div>' +
      '<div class="cell"><div class="k">Last</div><div class="v mono">' + esc(last) + '</div></div>' +
      '<div class="cell"><div class="k">State</div><div class="v">' + esc(chip) + '</div></div></div>' +
      '<section class="card"><div class="card-head"><div><h2>Entries, in the order they happened</h2>' +
      '<div class="sub">' + e.length + ' entries · from the database</div></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Start</th><th>Action</th><th>Description</th>' +
      '<th>End</th><th>Reported by</th><th>Remarks</th></tr></thead><tbody>' +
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
    req('logbook_entries', { method: 'POST', prefer: 'return=minimal', body: [{
      logbook_id: state.logbook.id, start_time: start, end_time: end, action: action,
      description: desc, reported_by: g('lb-by'), remarks: g('lb-rem'),
      created_by_name: (sess() || {}).name || ''
    }] }).then(function () { state.msg = 'Entry saved.'; loadShift(); })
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

  function loadManager() {
    paint('<section class="card"><div class="card-body"><p>Reading the submitted shifts…</p></div></section>');
    req('logbooks?select=*&order=day_date.desc,shift_code.asc&limit=60').then(function (rows) {
      state.manager = rows || []; paint(renderManager());
    }).catch(function (e) {
      paint('<section class="card"><div class="card-body"><p>The list could not load: ' + esc(e.message) + '</p></div></section>');
    });
  }

  function renderManager() {
    var list = state.manager;
    var sub = list.filter(function (r) { return r.status === 'submitted'; });
    var body = list.map(function (r) {
      var chip = r.status === 'submitted' ? 'Submitted · waiting for you' :
        r.status === 'approved' ? 'Reviewed' : r.status === 'returned' ? 'Returned to the deputy' : 'Open · not submitted';
      var acts = r.status === 'submitted' ?
        '<div class="lb-actions"><input class="inp" id="cm-' + r.id + '" placeholder="Comment back to the deputy" style="max-width:320px">' +
        '<button class="btn btn-accent btn-sm" data-lb="review" data-id="' + r.id + '" data-to="approved">Mark as reviewed</button>' +
        '<button class="btn btn-sm" data-lb="review" data-id="' + r.id + '" data-to="returned">Return to the deputy</button></div>' : '';
      return '<div class="lb-shiftblock"><div class="hd"><div><div class="nm">' +
        esc(dayName(new Date(r.day_date + 'T00:00:00'))) + ' · ' + esc(shiftByCode(r.shift_code).name) + ' ' +
        esc(r.shift_start) + '–' + esc(r.shift_end) + '</div><div class="dm">Deputy manager: ' +
        esc(r.deputy_name || '—') + '</div></div><span class="chip">' + esc(chip) + '</span></div>' +
        '<div class="bd">' + (r.manager_comment ? '<p class="ho-stamp"><b>Your comment</b> ' + esc(r.manager_comment) + '</p>' : '') +
        (r.reopened_at ? '<p class="ho-stamp"><b>Reopened by the deputy</b> ' + esc(String(r.reopened_at).slice(0, 16).replace('T', ' ')) + '</p>' : '') +
        acts + '</div></div>';
    }).join('');
    return '<div class="notice info"><div><strong>' + sub.length + ' shift(s) waiting for review</strong>' +
      '<p>Reading is open to the administrator, the deputy manager, the Security Manager and the supervisors. Only the Security Manager reviews, comments and returns.</p></div></div>' +
      '<section class="card"><div class="card-head"><div><h2>Shift logbooks</h2><div class="sub">' + list.length + ' shifts</div></div></div>' +
      '<div class="card-body">' + (body || '<p class="muted">No shifts yet.</p>') + '</div></section>';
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
    return '<div class="notice info"><div><strong>All day activities logbook · ' + esc(dayName(new Date(day + 'T00:00:00'))) + '</strong>' +
      '<p>Built only from the shifts that were submitted. The day began at 07:00 and ends at 07:00 tomorrow, so the night shift belongs to this same day. This copy cannot be edited.</p>' + miss + '</div></div>' +
      '<div class="lb-actions" style="margin-bottom:12px"><button class="btn" data-lb="print">Print A4</button></div>' + body +
      '<p class="ho-stamp" style="margin-top:16px">Deputy manager sign-off: ____________________________   Date: ____________</p>';
  }

  /* ------------------------------------------------------- the handover list */

  function loadHandover() {
    paint('<section class="card"><div class="card-body"><p>Reading the handover list…</p></div></section>');
    req('handover_tasks_live?select=*&order=status.asc,deadline_date.asc&limit=500').then(function (rows) {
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
      '<td class="ho-stamp"><b>Created</b> ' + esc(t.created_by_name) + '<br>' + esc((t.created_at || '').slice(0, 16).replace('T', ' ')) +
      (t.status === 'closed' ? '<br><b>Closed</b> ' + esc(t.closed_by_name) + '<br>' + esc((t.closed_at || '').slice(0, 16).replace('T', ' ')) : '') +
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
      task: g('ht-task'), owner_name: g('ht-owner'), description: g('ht-desc'),
      deadline_date: g('ht-deadline'), special_notes: g('ht-notes'), status: 'pending',
      origin_day: iso(ns.day), origin_shift: ns.shift.code,
      responsible_day: iso(ns.day), responsible_shift: ns.shift.code,
      created_by_name: s.name || ''
    }] }).then(loadHandover).catch(function (e) { state.err = e.message; paint(renderHandover()); });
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
    var nextDay = new Date(ns.day);
    if (next.code === 'AM') nextDay.setDate(nextDay.getDate() + 1);
    var pend = state.tasks.filter(function (t) { return t.status === 'pending'; });
    if (!pend.length) { state.msg = 'Nothing pending to hand over.'; paint(renderHandover()); return; }
    Promise.all(pend.map(function (t) {
      return req('handover_tasks?id=eq.' + t.id, { method: 'PATCH', prefer: 'return=minimal', body: {
        responsible_day: iso(nextDay), responsible_shift: next.code
      } }).then(function () {
        return req('handover_task_shifts', { method: 'POST', prefer: 'return=minimal', body: [{
          task_id: t.id, day_date: iso(nextDay), shift_code: next.code, note: 'carried at the handover'
        }] });
      });
    })).then(function () { state.msg = pend.length + ' task(s) handed to the ' + next.name + ' shift.'; loadHandover(); })
      .catch(function (e) { state.err = e.message; paint(renderHandover()); });
  }

  /* --------------------------------------------- the report and the counts */

  function loadHandoverReport() {
    paint('<section class="card"><div class="card-body"><p>Reading the handover tasks…</p></div></section>');
    /* the period cards read the database clock, not the device clock, so a
       wrong phone cannot move a month */
    req('app_clock?select=today,this_month,this_year').then(function (c) {
      state.clock = (c && c[0]) || null;
      return req('handover_tasks_live?select=*&order=deadline_date.asc&limit=2000');
    }).then(function (rows) {
      state.tasks = rows || []; paint(renderHandoverReport());
    }).catch(function (e) {
      paint('<section class="card"><div class="card-body"><p>The report could not load: ' + esc(e.message) + '</p></div></section>');
    });
  }

  function table(list) {
    if (!list.length) return '<p class="muted">None.</p>';
    return '<div class="table-wrap"><table class="data"><thead><tr><th>Sn</th><th>Task</th><th>Owner</th>' +
      '<th>Responsible shift</th><th>Deadline</th><th>Status</th><th>Overdue (days)</th><th>Created by</th><th>Closed by</th></tr></thead><tbody>' +
      list.map(function (t, i) {
        var late = t.status === 'closed' ? t.overdue_at_close : (t.overdue_days || 0);
        return '<tr><td class="mono">' + (i + 1) + '</td><td>' + esc(t.task) + '</td><td>' + esc(t.owner_name) +
          '</td><td>' + esc(shiftByCode(t.responsible_shift).name + ', ' + t.responsible_day) + '</td><td class="mono">' +
          esc(t.deadline_date) + '</td><td><span class="ho-chip ' + (t.status === 'closed' ? 'closed' : 'pend') + '">' +
          esc(t.status) + '</span></td><td>' + (late > 0 ? '<span class="ho-chip late">' + late + '</span>' : '0') +
          '</td><td class="ho-stamp">' + esc(t.created_by_name) + '<br>' + esc((t.created_at || '').slice(0, 16).replace('T', ' ')) +
          '</td><td class="ho-stamp">' + (t.status === 'closed' ? esc(t.closed_by_name) + '<br>' +
          esc((t.closed_at || '').slice(0, 16).replace('T', ' ')) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function renderHandoverReport() {
    var all = state.tasks;
    var pend = all.filter(function (t) { return t.status === 'pending'; });
    var clos = all.filter(function (t) { return t.status === 'closed'; });
    return '<div class="notice info"><div><strong>Handover report</strong><p>Every handover task, in three sections. The counts are read from the rows below, never typed.</p></div></div>' +
      '<div class="lb-actions" style="margin-bottom:12px"><button class="btn" data-lb="print">Print A4</button></div>' +
      '<section class="card" style="margin-bottom:14px"><div class="card-head"><div><h2>All tasks</h2><div class="sub">' +
      all.length + ' tasks · ' + pend.length + ' pending · ' + clos.length + ' closed</div></div></div><div class="card-body">' +
      table(all) + '</div></section>' +
      '<section class="card" style="margin-bottom:14px"><div class="card-head"><div><h2>Pending</h2><div class="sub">' +
      pend.length + ' tasks, carried into every shift until somebody closes them</div></div></div><div class="card-body">' +
      table(pend) + '</div></section>' +
      '<section class="card"><div class="card-head"><div><h2>Closed</h2><div class="sub">' + clos.length +
      ' tasks, each with who closed it and when</div></div></div><div class="card-body">' + table(clos) + '</div></section>' +
      '<h2 style="margin:22px 0 10px;font-size:15px">Counts</h2>' + renderCounts();
  }

  function countsCard(title, list) {
    var pend = list.filter(function (t) { return t.status === 'pending'; }).length;
    var clos = list.filter(function (t) { return t.status === 'closed'; }).length;
    return '<section class="card" style="margin-bottom:14px"><div class="card-head"><div><h2>' + esc(title) +
      '</h2><div class="sub">Handover tasks raised in this period only — open items outside it are named below and counted in Open now</div></div></div><div class="card-body">' +
      '<div class="lb-day"><div class="cell"><div class="k">Total</div><div class="v" style="font-size:22px;font-weight:700">' +
      list.length + '</div></div><div class="cell"><div class="k">Pending</div><div class="v" style="font-size:22px;font-weight:700">' +
      pend + '</div></div><div class="cell"><div class="k">Closed</div><div class="v" style="font-size:22px;font-weight:700">' +
      clos + '</div></div></div><p class="ho-stamp">Total = pending + closed: ' + list.length + ' = ' + pend + ' + ' + clos + '.</p></div></section>';
  }

  function openNowCard(list) {
    var pend = list.filter(function (t) { return t.status === 'pending'; });
    var late = pend.filter(function (t) { return (t.overdue_days || 0) > 0; });
    var worst = pend.reduce(function (a, t) { return Math.max(a, t.overdue_days || 0); }, 0);
    var oldest = pend.slice().sort(function (a, b) { return String(a.created_at).localeCompare(String(b.created_at)); })[0];
    return '<section class="card" style="margin-bottom:14px"><div class="card-head"><div><h2>Open now</h2>' +
      '<div class="sub">Every task still open, whenever it was raised — not filtered by month or year</div></div></div>' +
      '<div class="card-body"><div class="lb-day">' +
      '<div class="cell"><div class="k">Open</div><div class="v" style="font-size:22px;font-weight:700">' + pend.length + '</div></div>' +
      '<div class="cell"><div class="k">Overdue</div><div class="v" style="font-size:22px;font-weight:700">' + late.length + '</div></div>' +
      '<div class="cell"><div class="k">Longest overdue</div><div class="v" style="font-size:22px;font-weight:700">' + worst +
      (worst === 1 ? ' day' : ' days') + '</div></div></div>' +
      '<p class="ho-stamp">' + (oldest ? 'Oldest open task raised ' + esc(String(oldest.created_at).slice(0, 10)) + '.' : 'Nothing is open.') +
      ' Every open task is listed under Pending above.</p></div></section>';
  }

  function outsideLine(list, period) {
    var out = list.filter(function (t) { return t.status === 'pending' && !period.some(function (p) { return p.id === t.id; }); });
    if (!out.length) return '';
    return '<p class="ho-stamp" style="color:#9a3412"><b>' + out.length + ' open task' + (out.length === 1 ? '' : 's') +
      ' from outside this period</b> ' + (out.length === 1 ? 'is' : 'are') + ' still open and counted in Open now and in Pending above.</p>';
  }

  function renderCounts() {
    var list = state.tasks;
    var c = state.clock || {};
    var monthKey = c.this_month || '', yearKey = c.this_year || '';
    var label = monthKey ? dayName(new Date(Number(monthKey.slice(0, 4)), Number(monthKey.slice(5, 7)) - 1, 1)).replace(/^\w+, /, '') : '';
    var month = list.filter(function (t) { return t.cairo_month === monthKey; });
    var year = list.filter(function (t) { return String(t.cairo_month || '').slice(0, 4) === yearKey; });
    return openNowCard(list) +
      countsCard('This month · ' + label + ' (raised in this month, by the database clock)', month) +
      outsideLine(list, month) +
      countsCard('This year · ' + yearKey + ' (raised in this year, by the database clock)', year) +
      outsideLine(list, year);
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
    else if (act === 'print') { window.print(); }
    else if (act === 'review') { reviewShift(b.getAttribute('data-id'), b.getAttribute('data-to')); }
    else if (act === 'new-task') { var f = document.getElementById('lb-new'); if (f) f.hidden = false; }
    else if (act === 'cancel-task') { var g = document.getElementById('lb-new'); if (g) g.hidden = true; }
    else if (act === 'save-task') { saveTask(); }
    else if (act === 'close-task') { closeTask(b.getAttribute('data-id')); }
    else if (act === 'hand-over') { handOver(); }
    else if (act === 'counts') { counts(); }
  });

  window.SMAO_LOGBOOK = { view: view, rerender: rerender, counts: counts, ACTIONS: ACTIONS, SHIFTS: SHIFTS };
})();

