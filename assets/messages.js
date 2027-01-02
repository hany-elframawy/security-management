/* HRE Solutions · Security Management
   The bell in the top bar, and the messages between the people on the system.

   The bell carries what the system already produces: approvals waiting on the
   signed-in user, the audits assigned to him, corrective actions past their
   date, findings still open, and the messages nobody has read yet. Nothing is
   generated twice: each line opens the screen that owns it.

   A message is one row: who sent it, who receives it, when, and whether it has
   been read. A thread is the rows that share a thread id, oldest first. */
(function () {
  'use strict';

  var st = { thread: '', list: null, staff: null, err: '', busy: false };

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function CLOCK() { return window.SMAO_CLOCK; }
  function stamp(v) { return v ? CLOCK().fmtStamp(v) : '—'; }
  function today() { return CLOCK().today(); }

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
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 200)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : []; });
  }

  function css() {
    if (document.getElementById('msg-style')) return;
    var s = document.createElement('style');
    s.id = 'msg-style';
    s.textContent =
      '.bell-slot{position:relative;display:inline-flex;align-items:center}' +
      '.bell{position:relative;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9px;border:1px solid var(--line);background:#fff;color:#0f1a2b;cursor:pointer}' +
      '.bell:hover{background:#f1f5f9}' +
      '.bell-count{position:absolute;top:-5px;right:-5px;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#dc2626;color:#fff;font-size:10.5px;font-weight:800;line-height:17px;text-align:center}' +
      '.bell-panel{position:absolute;top:42px;right:0;width:360px;max-height:70vh;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 30px rgba(15,26,43,.18);z-index:60}' +
      '.bell-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line);position:sticky;top:0;background:#fff}' +
      '.bell-body{padding:6px 0}' +
      '.bell-group{padding:6px 12px 2px;font-size:10px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:#94a3b8}' +
      '.bell-item{display:flex;gap:8px;align-items:flex-start;padding:7px 12px;text-decoration:none;color:#0f1a2b;border-bottom:1px solid #f1f5f9}' +
      '.bell-item:hover{background:#f8fafc}' +
      '.bell-t{flex:1;font-size:12.5px;line-height:1.35}' +
      '.bell-w{font-size:10.5px;color:#94a3b8;white-space:nowrap}' +
      '.bell-dot{width:7px;height:7px;border-radius:50%;background:#dc2626;margin-top:5px;flex:none}' +
      '.bell-empty{padding:14px 12px;color:#64748b;font-size:12.5px}' +
      '.bell-foot{display:flex;gap:8px;padding:10px 12px;border-top:1px solid var(--line);position:sticky;bottom:0;background:#fff}' +
      '.msg-list{display:flex;flex-direction:column}' +
      '.msg-row{display:flex;gap:10px;align-items:flex-start;padding:11px 14px;border-bottom:1px solid #eef2f7;text-decoration:none;color:#0f1a2b}' +
      '.msg-row:hover{background:#f8fafc}' +
      '.msg-row.unread{background:#f6f9ff}' +
      '.msg-who{font-weight:700;font-size:13px}' +
      '.msg-sub{font-size:12.5px;color:#334155}' +
      '.msg-snip{font-size:12px;color:#64748b;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:640px}' +
      '.msg-time{margin-left:auto;font-size:11px;color:#94a3b8;white-space:nowrap}' +
      '.msg-thread{display:flex;flex-direction:column;gap:10px;padding:4px 0}' +
      '.msg-bubble{max-width:76%;padding:9px 12px;border-radius:12px;background:#f1f5f9;border:1px solid #e2e8f0}' +
      '.msg-bubble.mine{margin-left:auto;background:#eef6ff;border-color:#cfe3fb}' +
      '.msg-meta{font-size:11px;color:#64748b;margin-bottom:3px}' +
      '.msg-body{font-size:13px;line-height:1.45;white-space:pre-wrap}' +
      '.msg-form{display:flex;flex-direction:column;gap:10px;max-width:760px}' +
      '.msg-write{min-height:240px;line-height:1.6;font-size:13.5px;resize:vertical;padding:10px 12px}' +
      '.msg-subject{font-size:14px;padding:10px 12px}' +
      '.msg-label{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#94a3b8}' +
      '.msg-actions{display:flex;gap:8px;align-items:center}' +
      '.mail-tabs{display:flex;gap:6px;align-items:center;margin-bottom:12px}' +
      '.mail-tab{padding:7px 12px;border:1px solid var(--line);border-radius:9px;background:#fff;text-decoration:none;color:#0f1a2b;font-size:12.5px;font-weight:700}' +
      '.mail-tab.on{background:#0f1a2b;color:#fff;border-color:#0f1a2b}' +
      '.mail-head{border-bottom:1px solid var(--line);padding-bottom:12px;margin-bottom:14px}' +
      '.mail-subject{margin:0 0 8px;font-size:20px;line-height:1.25}' +
      '.mail-from{font-size:14px;font-weight:700}' +
      '.mail-role{font-size:11px;font-weight:600;color:#64748b}' +
      '.mail-meta{font-size:11.5px;color:#64748b;margin-top:3px}' +
      '.mail-body{font-size:13.5px;line-height:1.65;white-space:pre-wrap;margin:0 0 16px}' +
      '.mail-earlier{display:flex;flex-direction:column;gap:14px}' +
      '.mail-earlier-item{border-left:3px solid #e2e8f0;padding-left:12px}' +
      '.mail-fixed{padding:10px 12px;border:1px solid var(--line);border-radius:9px;background:#f8fafc;font-size:13px}';
    document.head.appendChild(s);
  }

  /* ------------------------------------------------------------- the bell */

  function items() {
    var s = sess() || {};
    var uid = s.uid, role = s.role || '', name = s.name || '';
    if (!uid) return Promise.resolve({ items: [], unread: 0, count: 0 });
    var get = function (p) { return req(p).catch(function () { return []; }); };
    var polStatus = role === 'operation_manager' ? 'awaiting_om' : (role === 'ceo' ? 'awaiting_ceo' : '');
    var approver = ['security_manager', 'administrator', 'operation_manager',
      'general_manager_operations', 'ceo'].indexOf(role) >= 0;
    return Promise.all([
      get('notification_seen?select=seen_at&user_id=eq.' + uid),
      get('app_messages?select=id,thread_id,sender_name,subject,body,sent_at&recipient_id=eq.' + uid +
        '&read_at=is.null&order=sent_at.desc&limit=25'),
      polStatus ? get('policy_documents?select=id,number,title,updated_at&status=eq.' + polStatus +
        '&order=updated_at.desc&limit=10') : Promise.resolve([]),
      approver ? get('supply_requests?select=id,number,created_at&status=eq.submitted&order=created_at.desc&limit=10')
        : Promise.resolve([]),
      approver ? get('leave_records?select=id,person_name,leave_kind,created_at&status=eq.pending&order=created_at.desc&limit=10')
        : Promise.resolve([]),
      get('audit_plan?select=id,year,month,area,created_at&status=eq.assigned&auditor_name=eq.' +
        encodeURIComponent(name) + '&limit=10'),
      get('audit_actions?select=id,action,owner_name,due_on&status=neq.verified&due_on=lt.' + today() +
        '&order=due_on.asc&limit=10'),
      get('audit_findings?select=id,description,severity,created_at&status=eq.open&order=created_at.desc&limit=10')
    ]).then(function (r) {
      var seen = (r[0] && r[0][0] && r[0][0].seen_at) || null;
      var out = [];
      var unread = 0;
      var fresh = function (at) { return !seen || (at && String(at) > String(seen)); };
      (r[1] || []).forEach(function (m) {
        unread += 1;
        out.push({ group: 'Messages', text: (m.sender_name || '') + ' · ' + (m.subject || String(m.body || '').slice(0, 70)),
          href: '#/messages/' + m.thread_id, at: m.sent_at, fresh: true, dot: true });
      });
      (r[2] || []).forEach(function (p) {
        out.push({ group: 'Approvals', text: p.number + ' · ' + (p.title || ''), href: '#/policy/' + p.id,
          at: p.updated_at, fresh: fresh(p.updated_at) });
      });
      (r[3] || []).forEach(function (p) {
        out.push({ group: 'Approvals', text: p.number + ' · supply request', href: '#/supply/requests/' + p.id,
          at: p.created_at, fresh: fresh(p.created_at) });
      });
      (r[4] || []).forEach(function (l) {
        out.push({ group: 'Approvals', text: (l.person_name || '') + ' · ' + (l.leave_kind || 'leave'),
          href: '#/leave/record/' + l.id, at: l.created_at, fresh: fresh(l.created_at) });
      });
      (r[5] || []).forEach(function (a) {
        out.push({ group: 'My audits', text: 'Audit · ' + (a.area || '') + ' · ' + a.month + '/' + a.year,
          href: '#/audits/mine', at: a.created_at, fresh: fresh(a.created_at) });
      });
      (r[6] || []).forEach(function (a) {
        out.push({ group: 'Overdue actions', text: (a.action || '') + ' · ' + (a.owner_name || ''),
          href: '#/audits/actions', at: a.due_on, fresh: fresh(a.due_on) });
      });
      (r[7] || []).forEach(function (f) {
        out.push({ group: 'Findings', text: String(f.description || '').slice(0, 90),
          href: '#/audits/findings', at: f.created_at, fresh: fresh(f.created_at) });
      });
      var count = out.filter(function (x) { return x.fresh; }).length;
      return { items: out, unread: unread, count: count };
    });
  }

  function panelHtml(data) {
    if (!data.items.length) return '<div class="bell-empty">Nothing waiting.</div>';
    var groups = [];
    data.items.forEach(function (i) { if (groups.indexOf(i.group) < 0) groups.push(i.group); });
    return groups.map(function (g) {
      return '<div class="bell-group">' + esc(g) + '</div>' +
        data.items.filter(function (i) { return i.group === g; }).map(function (i) {
          return '<a class="bell-item" href="' + esc(i.href) + '">' +
            (i.dot ? '<span class="bell-dot"></span>' : '') +
            '<span class="bell-t">' + esc(i.text) + '</span>' +
            '<span class="bell-w">' + esc(i.at ? stamp(i.at).replace(/ \(UTC\+2\)$/, '') : '') + '</span></a>';
        }).join('');
    }).join('');
  }

  function refresh() {
    var badge = document.getElementById('bell-count');
    var body = document.getElementById('bell-body');
    if (!badge && !body) return Promise.resolve();
    return items().then(function (data) {
      if (badge) {
        badge.textContent = String(data.count);
        badge.hidden = !data.count;
      }
      if (body) body.innerHTML = panelHtml(data);
      return data;
    }).catch(function () { return { items: [], count: 0 }; });
  }

  function markAllRead() {
    var s = sess() || {};
    if (!s.uid) return Promise.resolve();
    return req('notification_seen?on_conflict=user_id', {
      method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
      body: [{ user_id: s.uid, seen_at: new Date().toISOString() }]
    }).catch(function () { return null; })
      .then(function () {
        return req('app_messages?recipient_id=eq.' + s.uid + '&read_at=is.null', {
          method: 'PATCH', prefer: 'return=minimal', body: { read_at: new Date().toISOString() }
        }).catch(function () { return null; });
      })
      .then(function () { return refresh(); });
  }

  /* The bell sits in the top bar, to the left of the name. */
  function mount() {
    css();
    var slot = document.getElementById('bell-slot');
    if (!slot) return;
    var s = sess();
    if (!s) { slot.innerHTML = ''; return; }
    if (!slot.innerHTML) {
      slot.innerHTML =
        '<button class="bell" id="bell-btn" aria-label="Notifications" title="Notifications">' +
          '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>' +
          '<span class="bell-count" id="bell-count" hidden>0</span>' +
        '</button>' +
        '<div class="bell-panel" id="bell-panel" hidden>' +
          '<div class="bell-head"><strong>Notifications</strong>' +
            '<button class="btn btn-sm btn-ghost" id="bell-read">Mark all read</button></div>' +
          '<div class="bell-body" id="bell-body"></div>' +
          '<div class="bell-foot"><a class="btn btn-sm btn-ghost" href="#/messages">Inbox</a>' +
            '<a class="btn btn-sm btn-accent" href="#/messages/new">New message</a></div>' +
        '</div>';
      var btn = document.getElementById('bell-btn');
      var panel = document.getElementById('bell-panel');
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        panel.hidden = !panel.hidden;
        if (!panel.hidden) refresh();
      });
      document.addEventListener('click', function (e) {
        if (!panel.hidden && !panel.contains(e.target) && e.target !== btn) panel.hidden = true;
      });
      var read = document.getElementById('bell-read');
      if (read) read.addEventListener('click', function (e) { e.stopPropagation(); markAllRead(); });
    }
    return refresh();
  }

  /* --------------------------------------------------------------- the mail */

  var ROLE = {
    security_manager: 'Security Manager', deputy_security_manager: 'Deputy Security Manager',
    administrator: 'Administrator', admin: 'Administrator', supervisor: 'Shift supervisor',
    security_officer: 'Security officer', operation_manager: 'Operations Manager',
    general_manager_operations: 'General Manager – Operations', ceo: 'CEO'
  };
  function roleName(r) { return ROLE[r] || r || ''; }

  function staffList() {
    if (st.staff) return Promise.resolve(st.staff);
    return req('rpc/smao_staff_list', { method: 'POST', body: {} }).then(function (rows) {
      st.staff = rows || [];
      return st.staff;
    }).catch(function () { st.staff = []; return []; });
  }

  function who(list, id, fallbackName) {
    var p = (list || []).filter(function (x) { return x.id === id; })[0];
    if (p) return { name: p.full_name || p.username || '', role: roleName(p.role) };
    return { name: fallbackName || '', role: '' };
  }

  function baseSubject(v) { return String(v || '(no subject)').replace(/^(Re|Fwd):\s*/i, ''); }

  function personLine(p) { return p.name + (p.role ? ' · ' + p.role : ''); }

  function mailTabs(kind, unread) {
    return '<div class="mail-tabs">' +
      '<a class="mail-tab' + (kind === 'inbox' ? ' on' : '') + '" href="#/messages">Inbox' +
        (unread ? ' <span class="chip pending">' + unread + '</span>' : '') + '</a>' +
      '<a class="mail-tab' + (kind === 'sent' ? ' on' : '') + '" href="#/messages/sent">Sent</a>' +
      '<a class="btn btn-sm btn-accent" style="margin-left:auto" href="#/messages/new">New message</a>' +
    '</div>';
  }

  function viewMail(kind) {
    var s = sess() || {};
    window.setTimeout(function () {
      Promise.all([
        req('app_messages?select=*&or=(sender_id.eq.' + s.uid + ',recipient_id.eq.' + s.uid + ')&order=sent_at.desc&limit=1000'),
        staffList()
      ]).then(function (r) {
        var rows = r[0] || [];
        var staff = r[1] || [];
        var by = {}, order = [], unread = 0;
        rows.forEach(function (m) {
          if (m.recipient_id === s.uid && !m.read_at) unread += 1;
          var mine = kind === 'sent' ? m.sender_id === s.uid : m.recipient_id === s.uid;
          if (!mine) return;
          var t = by[m.thread_id];
          if (!t) { t = by[m.thread_id] = { id: m.thread_id, last: m, unread: 0 }; order.push(t); }
          if (m.recipient_id === s.uid && !m.read_at) t.unread += 1;
          if (String(m.sent_at) > String(t.last.sent_at)) t.last = m;
        });
        var el = document.getElementById('msg-root');
        if (!el) return;
        el.innerHTML = mailTabs(kind, unread) + (order.length
          ? '<section class="card" style="padding:0"><div class="msg-list">' + order.map(function (t) {
              var m = t.last;
              var party = kind === 'sent'
                ? who(staff, m.recipient_id, m.recipient_name)
                : who(staff, m.sender_id, m.sender_name);
              return '<a class="msg-row' + (t.unread ? ' unread' : '') + '" href="#/messages/' + esc(t.id) + '">' +
                (t.unread ? '<span class="bell-dot" style="margin-top:6px"></span>' : '<span style="width:7px"></span>') +
                '<div style="min-width:0;flex:1">' +
                  '<div class="msg-who">' + esc(party.name) + (party.role ? ' <span class="mail-role">' + esc(party.role) + '</span>' : '') + '</div>' +
                  '<div class="msg-sub">' + esc(m.subject || '(no subject)') + '</div>' +
                  '<div class="msg-snip">' + esc(String(m.body || '').replace(/\s+/g, ' ').slice(0, 100)) + '</div>' +
                '</div>' +
                '<div class="msg-time">' + esc(stamp(m.sent_at)) + '</div></a>';
            }).join('') + '</div></section>'
          : '<section class="card"><div class="card-body"><p class="muted">' +
              (kind === 'sent' ? 'Nothing sent yet.' : 'Nothing in the inbox.') + '</p></div></section>');
      }).catch(function (e) {
        var el = document.getElementById('msg-root');
        if (el) el.innerHTML = '<section class="card"><div class="card-body"><p>The mailbox could not be read: ' + esc(e.message) + '</p></div></section>';
      });
    }, 0);
    return {
      title: kind === 'sent' ? 'Sent' : 'Inbox',
      html: '<div class="page-head"><div><p class="eyebrow">Workspace</p><h1>' +
        (kind === 'sent' ? 'Sent' : 'Inbox') + '</h1></div></div>' +
        '<div id="msg-root"><section class="card"><div class="card-body"><p class="muted">Reading the mail…</p></div></section></div>',
      actions: ''
    };
  }

  function viewMessage(id) {
    var s = sess() || {};
    window.setTimeout(function () {
      Promise.all([
        req('app_messages?select=*&thread_id=eq.' + encodeURIComponent(id) + '&order=sent_at.asc'),
        staffList()
      ]).then(function (r) {
        var rows = r[0] || [];
        var staff = r[1] || [];
        var el = document.getElementById('msg-root');
        if (!el) return;
        if (!rows.length) { el.innerHTML = '<section class="card"><div class="card-body"><p>That message is not there.</p></div></section>'; return; }
        var last = rows[rows.length - 1];
        var earlier = rows.slice(0, -1).reverse();
        var from = who(staff, last.sender_id, last.sender_name);
        var to = who(staff, last.recipient_id, last.recipient_name);
        el.innerHTML =
          '<section class="card"><div class="card-body">' +
            '<div class="mail-head">' +
              '<h2 class="mail-subject">' + esc(last.subject || '(no subject)') + '</h2>' +
              '<div class="mail-from">' + esc(from.name) + (from.role ? ' <span class="mail-role">' + esc(from.role) + '</span>' : '') + '</div>' +
              '<div class="mail-meta">To ' + esc(personLine(to)) + ' · ' + esc(stamp(last.sent_at)) + '</div>' +
            '</div>' +
            '<div class="mail-body">' + esc(last.body || '') + '</div>' +
            '<div class="msg-actions"><a class="btn btn-accent" href="#/messages/reply/' + esc(id) + '">Reply</a>' +
              '<a class="btn btn-ghost" href="#/messages/forward/' + esc(id) + '">Forward</a>' +
              '<a class="btn btn-ghost" href="#/messages">Inbox</a></div>' +
          '</div></section>' +
          (earlier.length ? '<section class="card"><div class="card-head"><h2>Earlier in this conversation</h2></div>' +
            '<div class="card-body"><div class="mail-earlier">' + earlier.map(function (m) {
              var f = who(staff, m.sender_id, m.sender_name);
              return '<div class="mail-earlier-item">' +
                '<div class="mail-meta">' + esc(personLine(f)) + ' · ' + esc(stamp(m.sent_at)) + '</div>' +
                '<div class="mail-body" style="margin:6px 0 0">' + esc(m.body || '') + '</div></div>';
            }).join('') + '</div></div></section>' : '');
        req('app_messages?thread_id=eq.' + encodeURIComponent(id) + '&recipient_id=eq.' + s.uid + '&read_at=is.null', {
          method: 'PATCH', prefer: 'return=minimal', body: { read_at: new Date().toISOString() }
        }).catch(function () { return null; }).then(function () { return refresh(); });
      }).catch(function (e) {
        var el = document.getElementById('msg-root');
        if (el) el.innerHTML = '<section class="card"><div class="card-body"><p>The message could not be read: ' + esc(e.message) + '</p></div></section>';
      });
    }, 0);
    return {
      title: 'Message',
      html: '<div id="msg-root"><section class="card"><div class="card-body"><p class="muted">Reading the message…</p></div></section></div>',
      actions: ''
    };
  }

  function viewCompose(mode, threadId) {
    var s = sess() || {};
    window.setTimeout(function () {
      Promise.all([
        staffList(),
        threadId ? req('app_messages?select=*&thread_id=eq.' + encodeURIComponent(threadId) + '&order=sent_at.asc') : Promise.resolve([])
      ]).then(function (r) {
        var staff = r[0] || [];
        var rows = r[1] || [];
        var el = document.getElementById('msg-root');
        if (!el) return;
        var last = rows.length ? rows[rows.length - 1] : null;
        var replyTo = null, subject = '', quoted = '';
        if (last) {
          var from = who(staff, last.sender_id, last.sender_name);
          var otherId = last.sender_id === s.uid ? last.recipient_id : last.sender_id;
          var otherName = last.sender_id === s.uid ? last.recipient_name : last.sender_name;
          replyTo = who(staff, otherId, otherName);
          replyTo.id = otherId;
          subject = (mode === 'forward' ? 'Fwd: ' : 'Re: ') + baseSubject(last.subject);
          quoted = '\n\n----- Original message -----\nFrom: ' + personLine(from) +
            '\nSent: ' + stamp(last.sent_at) + '\nSubject: ' + (last.subject || '(no subject)') +
            '\n\n' + String(last.body || '');
        }
        var options = staff.filter(function (p) { return p.id !== s.uid; }).map(function (p) {
          return '<option value="' + esc(p.id) + '" data-name="' + esc(p.full_name || p.username || '') + '">' +
            esc((p.full_name || p.username || '') + ' · ' + roleName(p.role)) + '</option>';
        }).join('');
        var toField = (mode === 'reply' && replyTo)
          ? '<div class="mail-fixed" id="msg-to-fixed">' + esc(personLine(replyTo)) + '</div>'
          : '<select class="inp" id="msg-to">' + options + '</select>';
        el.innerHTML =
          '<section class="card"><div class="card-body"><div class="msg-form">' +
            '<div class="fld"><label class="msg-label" for="msg-to">To</label>' + toField + '</div>' +
            '<div class="fld"><label class="msg-label" for="msg-subject">Subject</label>' +
              '<input class="inp msg-subject" id="msg-subject" autocomplete="off" value="' + esc(subject) + '"></div>' +
            '<div class="fld"><label class="msg-label" for="msg-body">Message</label>' +
              '<textarea class="inp msg-write" id="msg-body" rows="14"></textarea></div>' +
            '<div class="msg-actions"><button class="btn btn-accent" id="msg-send">Send</button>' +
              '<span class="small" id="msg-out"></span></div>' +
          '</div></div></section>';
        var bodyBox = document.getElementById('msg-body');
        bodyBox.value = quoted;
        var grow = function () {
          bodyBox.style.height = 'auto';
          bodyBox.style.height = Math.max(260, bodyBox.scrollHeight + 4) + 'px';
        };
        bodyBox.addEventListener('input', grow);
        grow();
        bodyBox.focus();
        try { bodyBox.setSelectionRange(0, 0); } catch (e) {}
        var send = document.getElementById('msg-send');
        send.addEventListener('click', function () {
          var out = document.getElementById('msg-out');
          var body = String((document.getElementById('msg-body') || {}).value || '').trim();
          var subj = String((document.getElementById('msg-subject') || {}).value || '').trim();
          var to = '', toName = '';
          if (mode === 'reply' && replyTo) { to = replyTo.id; toName = replyTo.name; }
          else {
            var sel = document.getElementById('msg-to');
            if (!sel || !sel.value) { out.textContent = 'Choose who the message goes to.'; return; }
            var opt = sel.options[sel.selectedIndex];
            to = sel.value; toName = opt.getAttribute('data-name') || opt.textContent;
          }
          if (!body) { out.textContent = 'Write the message first.'; return; }
          var id = (mode === 'reply' && threadId) ? threadId
            : ((window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + '-x');
          send.disabled = true;
          req('app_messages', {
            method: 'POST', prefer: 'return=minimal',
            body: [{ thread_id: id, sender_id: s.uid, sender_name: s.name || s.username || '',
              recipient_id: to, recipient_name: toName, subject: subj || null, body: body }]
          }).then(function () { location.hash = '#/messages/' + id; window.SMAO.route && window.SMAO.route(); })
            .catch(function (e) { send.disabled = false; out.textContent = 'Not sent: ' + e.message; });
        });
      }).catch(function (e) {
        var el = document.getElementById('msg-root');
        if (el) el.innerHTML = '<section class="card"><div class="card-body"><p>The people list could not be read: ' + esc(e.message) + '</p></div></section>';
      });
    }, 0);
    var title = mode === 'reply' ? 'Reply' : (mode === 'forward' ? 'Forward' : 'New message');
    return {
      title: title,
      html: '<div class="page-head"><div><p class="eyebrow">Messages</p><h1>' + title + '</h1></div>' +
        '<div class="actions"><a class="btn btn-ghost" href="#/messages">Inbox</a></div></div>' +
        '<div id="msg-root"><section class="card"><div class="card-body"><p class="muted">Reading the people…</p></div></section></div>',
      actions: ''
    };
  }

  function view(hash) {
    css();
    st.staff = null;
    var path = String(hash || '').replace(/^#/, '');
    var m;
    if (path === '/messages/new') return viewCompose('new', '');
    if (path === '/messages/sent') return viewMail('sent');
    if ((m = path.match(/^\/messages\/reply\/([0-9a-fA-F-]{8,})$/))) return viewCompose('reply', m[1]);
    if ((m = path.match(/^\/messages\/forward\/([0-9a-fA-F-]{8,})$/))) return viewCompose('forward', m[1]);
    if ((m = path.match(/^\/messages\/([0-9a-fA-F-]{8,})$/))) return viewMessage(m[1]);
    return viewMail('inbox');
  }

  window.SMAO_MSG = { view: view, mount: mount, refresh: refresh };
})();
