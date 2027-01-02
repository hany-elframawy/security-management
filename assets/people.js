/* HRE Solutions · Security Management
   People: one registry, and one history per person.

   A person is registered once, by name and badge number. Every incident and
   every log entry is recorded against that row, so a person's history is one
   list rather than a search through two registers.

   The name field searches the registry as it is typed: the match shows the
   person's badge, kind and how many events they already have, and a click
   fills the record with that person. A name that is not there yet registers
   once, and is offered to every later record. */
(function () {
  'use strict';

  var state = { list: null, q: '', person: null, events: null, err: '' };

  function esc(s) { return window.SMAO_PAGED.esc(s); }
  /* The badge box that belongs to a name box. The badge is optional: a person
     can be recorded by name alone, and nothing about it blocks a save. */
  function badgeBox(input) {
    var id = input && input.getAttribute('data-person-badge-target');
    return document.getElementById(id || 'f-person_badge');
  }
  function CLOCK() { return window.SMAO_CLOCK; }
  function cfg() { return window.SMAO_CONFIG.db; }
  function sess() { return window.SMAO.auth ? window.SMAO.auth.session() : null; }
  function root() { return document.getElementById('pp-root'); }
  function paint(html) { var el = root(); if (el) el.innerHTML = html; }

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
      method: opts.method || 'GET', headers: heads,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error(r.status + ' ' + t.slice(0, 160)); });
      return r.text();
    }).then(function (t) { return t ? JSON.parse(t) : null; });
  }

  /* The registry search is a read: asked for as a GET, so an empty answer is an
     empty list and never a failed write. */
  function findPeople(q, limit) {
    return req('rpc/smao_find_people?p_q=' + encodeURIComponent(q) + '&p_limit=' + (limit || 8))
      .catch(function () { return []; });
  }

  /* Companies at the location are reused the same way people are: recorded once,
     offered to every later record. Labour is a company-shaped entry too. */
  function findCompanies(q, limit) {
    return req('rpc/smao_find_companies?p_q=' + encodeURIComponent(q) + '&p_limit=' + (limit || 8))
      .catch(function () { return []; });
  }

  function registryOf(input) {
    return (input && input.getAttribute('data-registry')) === 'company' ? 'company' : 'person';
  }

  /* ------------------------------------------------------------- the search */

  var timers = {};

  function attach(input) {
    if (!input || input.getAttribute('data-person-attached')) return;
    input.setAttribute('data-person-attached', '1');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');

    var box = document.createElement('div');
    box.className = 'pp-drop';
    box.hidden = true;
    input.parentNode.style.position = 'relative';
    input.parentNode.appendChild(box);

    input.addEventListener('input', function () {
      input.removeAttribute('data-person-id');
      input.removeAttribute('data-company-id');
      var q = input.value.trim();
      window.clearTimeout(timers[input.id]);
      if (q.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
      timers[input.id] = window.setTimeout(function () { search(input, box, q); }, 220);
    });

    input.addEventListener('blur', function () {
      window.setTimeout(function () { box.hidden = true; }, 180);
    });
  }

  function search(input, box, q) {
    var reg = registryOf(input);
    var lookup = reg === 'company' ? findCompanies(q, 8) : findPeople(q, 8);
    lookup.then(function (rows) {
      if (reg === 'company') {
        var list2 = rows || [];
        box.innerHTML = list2.length ? list2.map(function (c) {
          return '<div class="pp-row" data-pp-company="' + esc(c.id) + '" data-pp-name="' + esc(c.name) + '">' +
            '<span class="pp-name">' + esc(c.name) + '</span>' +
            '<span class="pp-meta">' + esc(c.kind === 'labour' ? 'labour' : 'company') + ' · ' +
            (c.uses || 0) + (c.uses === 1 ? ' incident' : ' incidents') + '</span></div>';
        }).join('') + '<div class="pp-row pp-none"><button class="btn btn-sm" data-pp-newcompany="' + esc(q) + '">Register a new company</button></div>'
          : '<div class="pp-row pp-none">No company recorded as “' + esc(q) + '”. ' +
            '<button class="btn btn-sm btn-accent" data-pp-newcompany="' + esc(q) + '">Register this company</button></div>';
        box.hidden = false;
        return;
      }
      var list = rows || [];
      if (!list.length) {
        box.innerHTML = '<div class="pp-row pp-none">No one registered as “' + esc(q) + '”. ' +
          '<button class="btn btn-sm btn-accent" data-pp-new="' + esc(q) + '">Register this person</button></div>';
        box.hidden = false;
        return;
      }
      box.innerHTML = list.map(function (p) {
        return '<div class="pp-row" data-pp-pick="' + esc(p.id) + '" data-pp-name="' + esc(p.full_name) +
          '" data-pp-badge="' + esc(p.badge_no || '') + '">' +
          '<span class="pp-name">' + esc(p.full_name) + '</span>' +
          '<span class="pp-meta">' + esc(p.badge_no ? 'Badge ' + p.badge_no : 'no badge') + ' · ' + esc(p.kind) +
          ' · ' + (p.events || 0) + (p.events === 1 ? ' event' : ' events') +
          (p.last_event ? ' · last ' + esc(CLOCK().fmtDate(p.last_event)) : '') + '</span>' +
          '</div>';
      }).join('') +
        (list.length === 8 ? '' : '<div class="pp-row pp-none"><button class="btn btn-sm" data-pp-new="' + esc(q) + '">Register a new person</button></div>');
      box.hidden = false;
    }).catch(function () { box.hidden = true; });
  }

  document.addEventListener('click', function (e) {
    var comp = e.target.closest ? e.target.closest('[data-pp-company]') : null;
    if (comp) {
      var ci = comp.closest('.fld') ? comp.closest('.fld').querySelector('[data-person-attached]') : null;
      if (ci) {
        ci.value = comp.getAttribute('data-pp-name');
        ci.setAttribute('data-company-id', comp.getAttribute('data-pp-company'));
        ci.dispatchEvent(new Event('change', { bubbles: true }));
      }
      var cb = comp.parentNode;
      if (cb) cb.hidden = true;
      return;
    }
    var newComp = e.target.closest ? e.target.closest('[data-pp-newcompany]') : null;
    if (newComp) {
      var cname = newComp.getAttribute('data-pp-newcompany');
      registerCompany(cname, 'company').then(function (row) {
        var fld2 = newComp.closest('.fld');
        var in2 = fld2 ? fld2.querySelector('[data-person-attached]') : null;
        if (in2 && row) { in2.value = row.name; in2.setAttribute('data-company-id', row.id); }
        var b2 = newComp.closest('.pp-drop');
        if (b2) b2.hidden = true;
      }).catch(function (err) { window.alert(err.message); });
      return;
    }
    var pick = e.target.closest ? e.target.closest('[data-pp-pick]') : null;
    if (pick) {
      var input = pick.closest('.fld') ? pick.closest('.fld').querySelector('[data-person-attached]') : null;
      if (input) {
        input.value = pick.getAttribute('data-pp-name');
        input.setAttribute('data-person-id', pick.getAttribute('data-pp-pick'));
        var badgeField = badgeBox(input);
        if (badgeField && pick.getAttribute('data-pp-badge')) badgeField.value = pick.getAttribute('data-pp-badge');
        input.dispatchEvent(new Event('change', { bubbles: true }));
      }
      var box = pick.parentNode;
      if (box) box.hidden = true;
      return;
    }
    var fresh = e.target.closest ? e.target.closest('[data-pp-new]') : null;
    if (fresh) {
      var name = fresh.getAttribute('data-pp-new');
      var badge = window.prompt('Badge or ID number for ' + name + ' (leave empty if there is none)', '');
      register(name, badge).then(function (row) {
        var fld = fresh.closest('.fld');
        var input = fld ? fld.querySelector('[data-person-attached]') : null;
        if (input && row) {
          input.value = row.full_name;
          input.setAttribute('data-person-id', row.id);
          var bf = badgeBox(input);
          if (bf) bf.value = row.badge_no || '';
        }
        var b = fresh.closest('.pp-drop');
        if (b) b.hidden = true;
      }).catch(function (err) { window.alert(err.message); });
    }
  });

  /* The person category chosen on the record, mapped to the register's own
     kind: security personnel are staff, an outsider is a visitor. */
  function kindOf() {
    var sel = document.getElementById('f-person_kind');
    var v = sel ? String(sel.value || '') : '';
    if (v === 'Outsider') return 'visitor';
    if (v === 'National Sky') return 'other';
    return 'staff';
  }

  function register(name, badge) {
    var s = sess() || {};
    return req('people', {
      method: 'POST', prefer: 'return=representation',
      body: [{
        full_name: name, badge_no: (badge || '').trim() || null,
        kind: kindOf(), created_by_name: s.name || ''
      }]
    }).then(function (rows) { return rows && rows[0]; })
      .catch(function (err) {
        /* A badge already on the register belongs to that person: reuse it
           rather than fail the save. */
        if (!/40[9]|duplicate|unique/i.test(err.message)) throw err;
        return findPeople(name, 20).then(function (rows) {
          var hit = (rows || []).filter(function (p) {
            return String(p.full_name).toLowerCase() === name.toLowerCase() ||
              (badge && String(p.badge_no || '').toLowerCase() === String(badge).toLowerCase());
          })[0];
          if (hit) return hit;
          return req('people', { method: 'POST', prefer: 'return=representation',
            body: [{ full_name: name, badge_no: null, kind: 'staff', created_by_name: s.name || '' }] })
            .then(function (r2) { return r2 && r2[0]; });
        });
      });
  }

  function registerCompany(name, kind) {
    var s = sess() || {};
    return req('companies', {
      method: 'POST', prefer: 'return=representation',
      body: [{ name: String(name).trim(), kind: kind || 'company', created_by_name: s.name || '' }]
    }).then(function (rows) { return rows && rows[0]; })
      .catch(function (err) {
        if (!/40[9]|duplicate|unique/i.test(err.message)) throw err;
        return findCompanies(name, 20).then(function (rows) {
          return (rows || []).filter(function (c) {
            return String(c.name).toLowerCase() === String(name).trim().toLowerCase();
          })[0];
        });
      });
  }

  /* The company a record is filed against: the one picked, one found by the name
     typed, or a new row so the next record finds it. */
  function resolveCompany(input) {
    if (!input || !input.value.trim()) return Promise.resolve(null);
    var id = input.getAttribute('data-company-id');
    if (id) return Promise.resolve(id);
    var name = input.value.trim();
    var kind = input.id === 'f-labour_name' ? 'labour' : 'company';
    return findCompanies(name, 20).then(function (rows) {
      var hit = (rows || []).filter(function (c) {
        return String(c.name).toLowerCase() === name.toLowerCase();
      })[0];
      if (hit) return hit.id;
      return registerCompany(name, kind).then(function (row) { return row ? row.id : null; });
    });
  }

  /* The person a record is being filed against: the one picked, or one found
     by the name typed, or a new row if the name is new. */
  function resolve(input) {
    if (!input) return Promise.resolve(null);
    var id = input.getAttribute('data-person-id');
    if (id) return Promise.resolve(id);
    var name = String(input.value || '').trim();
    if (!name) return Promise.resolve(null);
    return findPeople(name, 20).then(function (rows) {
      var exact = (rows || []).filter(function (p) {
        return String(p.full_name).toLowerCase() === name.toLowerCase();
      })[0];
      if (exact) return exact.id;
      var bb = badgeBox(input);
      return register(name, bb ? bb.value : '')
        .then(function (row) { return row ? row.id : null; });
    });
  }

  function attachAll() {
    Array.prototype.slice.call(document.querySelectorAll('[data-person-picker]')).forEach(attach);
  }

  /* Forms are painted into the page after it loads, so the search is attached
     to any name box that appears, not only to the ones present at start. */
  function watch() {
    attachAll();
    if (!window.MutationObserver) return;
    new window.MutationObserver(function () { attachAll(); })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
  else watch();

  /* One event on a person's history. */
  function record(personId, ev) {
    if (!personId) return Promise.resolve(null);
    return req('person_events', {
      method: 'POST', prefer: 'return=minimal',
      body: [Object.assign({ person_id: personId }, ev)]
    }).catch(function () { return null; });
  }

  /* ------------------------------------------------------------ the screens */

  function loadList() {
    if (!state.list) {
      state.list = window.SMAO_PAGED.state({
        table: 'people', select: 'id,full_name,badge_no,kind,employer,active,created_at',
        order: 'full_name.asc', search: ['full_name', 'badge_no', 'employer'], key: 'ppl'
      });
    }
    return window.SMAO_PAGED.fetch(state.list);
  }

  function listHtml() {
    var st = state.list;
    if (!st) return '<p class="muted">Reading…</p>';
    if (st.error) return '<p style="color:#991b1b;font-size:13px">The register could not be read: ' + esc(st.error) + '</p>';
    if (!st.rows.length) return '<p class="muted" hidden>Nobody is registered yet. A person registers the first time they are named in an incident or a log entry.</p>';
    return window.SMAO_PAGED.controls(st, { label: 'people', placeholder: 'Search name, badge or employer' }) +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Badge</th><th>Kind</th><th>Employer</th><th></th></tr></thead><tbody>' +
      st.rows.map(function (p) {
        return '<tr><td><a href="#/people/' + esc(p.id) + '"><strong>' + esc(p.full_name) + '</strong></a></td>' +
          '<td class="mono">' + esc(p.badge_no || '—') + '</td>' +
          '<td class="muted">' + esc(p.kind || '—') + '</td>' +
          '<td class="muted">' + esc(p.employer || '—') + '</td>' +
          '<td class="right"><a class="btn btn-sm btn-ghost" href="#/people/' + esc(p.id) + '">Open</a></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function viewList() {
    window.SMAO_PAGED.css();
    window.setTimeout(function () {
      loadList().then(function () {
        paint(listHtml());
        var el = root();
        if (el) window.SMAO_PAGED.wire(el, state.list, function () { loadList().then(function () { paint(listHtml()); }); });
      });
    }, 0);
    return {
      title: 'People and their history',
      html: '<div class="page-head"><div><p class="eyebrow">Workspace</p><h1>People and their history</h1>' +
        '<p class="lede" hidden>Everyone the system has a record for, with the badge number they are known by and the history behind them.</p></div></div>' +
        '<div id="pp-root"><section class="card"><div class="card-body"><p>Reading the register…</p></div></section></div>',
      actions: ''
    };
  }

  /* The whole history, in pages: a person's record never stops at a row count. */
  function allEvents(id) {
    var out = [], page = 0;
    var go = function () {
      return req('person_events?select=*&person_id=eq.' + encodeURIComponent(id) +
        '&order=occurred_at.desc,id.asc&limit=500&offset=' + (page * 500)).then(function (rows) {
        rows = rows || [];
        out = out.concat(rows);
        if (rows.length === 500) { page += 1; return go(); }
        return out;
      });
    };
    return go();
  }

  function viewPerson(id) {
    window.setTimeout(function () {
      Promise.all([
        req('people?select=*&id=eq.' + encodeURIComponent(id)).then(function (r) { return (r || [])[0] || null; }),
        allEvents(id)
      ]).then(function (out) {
        state.person = out[0]; state.events = out[1] || [];
        paint(personHtml());
      }).catch(function (e) {
        paint('<section class="card"><div class="card-body"><p>The history could not be read: ' + esc(e.message) + '</p></div></section>');
      });
    }, 0);
    return {
      title: 'Person history',
      html: '<div class="page-head"><div><p class="eyebrow">Workspace</p><h1>Person history</h1>' +
        '<p class="lede" hidden>Every incident and every log entry recorded against this person, newest first.</p></div>' +
        '<div class="actions">' + (canEditPerson()
          ? '<a class="btn btn-accent" href="#/people/' + encodeURIComponent(id) + '/edit">Edit</a>' : '') +
          '<a class="btn btn-ghost" href="#/people">Everyone</a></div></div>' +
        '<div id="pp-root"><section class="card"><div class="card-body"><p>Reading the history…</p></div></section></div>',
      actions: ''
    };
  }

  /* Who may change a person's own record. */
  function canEditPerson() {
    var s = sess() || {};
    return ['security_manager', 'administrator', 'deputy_security_manager'].indexOf(s.role) >= 0;
  }

  /* The person's own record, open for a change. The record page reads; this
     page is the only one that writes. */
  function personFormHtml(p) {
    function f(id, label, val) {
      return '<div class="fld"><label class="f-lbl" for="' + id + '">' + label + '</label>' +
        '<input class="inp" id="' + id + '" value="' + esc(val == null ? '' : val) + '"></div>';
    }
    return '<section class="card"><div class="card-body"><div class="grid2">' +
      f('pv-name', 'Name', p.full_name) + f('pv-badge', 'Badge', p.badge_no) +
      f('pv-kind', 'Kind', p.kind) + f('pv-employer', 'Employer', p.employer) +
      f('pv-phone', 'Phone', p.phone) + f('pv-staff', 'Staff code', p.staff_code) +
      '</div>' +
      '<div class="fld"><label class="f-lbl" for="pv-notes">Notes</label>' +
        '<textarea class="inp" id="pv-notes" rows="4">' + esc(p.notes || '') + '</textarea></div>' +
      '<div class="k-actions"><button class="btn btn-accent" id="pv-save">Save changes</button>' +
        '<a class="btn btn-ghost" href="#/people/' + encodeURIComponent(p.id) + '">Cancel</a>' +
        '<span class="small" id="pv-msg"></span></div></div></section>';
  }

  function wirePersonForm(id) {
    var b = document.getElementById('pv-save');
    if (!b) return;
    b.addEventListener('click', function () {
      var val = function (i) { var e = document.getElementById(i); return e ? e.value : ''; };
      /* An empty box is no value, not an empty string: the staff code points
         at a row in the staff register, and '' points at nothing. */
      var clean = function (i) { var v = String(val(i) || '').trim(); return v === '' ? null : v; };
      var body = {
        full_name: String(val('pv-name') || '').trim(),
        badge_no: clean('pv-badge'), kind: clean('pv-kind'),
        employer: clean('pv-employer'), phone: clean('pv-phone'), staff_code: clean('pv-staff'),
        notes: clean('pv-notes')
      };
      var m = document.getElementById('pv-msg');
      if (!String(body.full_name).trim()) { if (m) m.textContent = 'A name is needed.'; return; }
      b.disabled = true;
      req('people?id=eq.' + encodeURIComponent(id), { method: 'PATCH', prefer: 'return=minimal', body: body })
        .then(function () { location.hash = '#/people/' + id; })
        .catch(function (e) {
          b.disabled = false;
          if (m) m.textContent = 'Not saved: ' + e.message;
        });
    });
  }

  function viewPersonEdit(id) {
    window.setTimeout(function () {
      req('people?select=*&id=eq.' + encodeURIComponent(id)).then(function (r) {
        var p = (r || [])[0] || null;
        if (!p) { paint('<section class="card"><div class="card-body"><p>That person is not in the register.</p></div></section>'); return; }
        paint(canEditPerson() ? personFormHtml(p)
          : '<section class="card"><div class="card-body"><p>Your role cannot change this record.</p></div></section>');
        wirePersonForm(id);
      }).catch(function (e) {
        paint('<section class="card"><div class="card-body"><p>The record could not be read: ' + esc(e.message) + '</p></div></section>');
      });
    }, 0);
    return {
      title: 'Edit person',
      html: '<div class="page-head"><div><p class="eyebrow">Workspace</p><h1>Edit person</h1></div>' +
        '<div class="actions"><a class="btn btn-ghost" href="#/people/' + encodeURIComponent(id) + '">Back to the record</a></div></div>' +
        '<div id="pp-root"><section class="card"><div class="card-body"><p>Reading the record…</p></div></section></div>',
      actions: ''
    };
  }

  function personHtml() {
    var p = state.person;
    if (!p) return '<section class="card"><div class="card-body"><p>That person is not in the register.</p></div></section>';
    var evs = state.events || [];
    var incidents = evs.filter(function (e) { return e.kind === 'incident'; });
    var logs = evs.filter(function (e) { return e.kind === 'log'; });
    var repeat = incidents.length > 1;
    return '<section class="card"><div class="card-head"><div><h2>' + esc(p.full_name) + '</h2>' +
      '<div class="sub">' + esc(p.badge_no ? 'Badge ' + p.badge_no : 'No badge recorded') + ' · ' + esc(p.kind || '—') +
      (p.employer ? ' · ' + esc(p.employer) : '') + '</div></div>' +
      '<div class="right"><span class="chip ' + (repeat ? 'late' : 'ok') + '">' +
      (repeat ? 'Repeat: ' + incidents.length + ' incidents' : incidents.length + ' incident') + '</span></div></div>' +
      '<div class="card-body"><div class="lb-day">' +
      '<div class="cell"><div class="k">Incidents</div><div class="v" style="font-size:22px;font-weight:700">' + incidents.length + '</div></div>' +
      '<div class="cell"><div class="k">Log entries</div><div class="v" style="font-size:22px;font-weight:700">' + logs.length + '</div></div>' +
      '<div class="cell"><div class="k">Last event</div><div class="v">' + (evs.length ? esc(CLOCK().fmtStamp(evs[0].occurred_at)) : '—') + '</div></div>' +
      '</div></div></section>' +
      '<section class="card"><div class="card-head"><div><h2>The history</h2>' +
      '<div class="sub">' + evs.length + (evs.length === 1 ? ' event' : ' events') + ', newest first</div></div></div>' +
      '<div class="card-body">' + (evs.length
        ? '<div class="table-wrap"><table class="data"><thead><tr><th>When</th><th>Kind</th><th>Category</th><th>What</th><th>Area</th><th>Status</th><th></th></tr></thead><tbody>' +
          evs.map(function (e) {
            return '<tr><td class="mono">' + esc(CLOCK().fmtStamp(e.occurred_at)) + '</td>' +
              '<td>' + (e.kind === 'incident' ? '<span class="chip pend">Incident</span>' : '<span class="chip">Log</span>') + '</td>' +
              '<td class="muted">' + esc([e.category_name, e.sub_name].filter(Boolean).join(' · ') || '—') + '</td>' +
              '<td>' + esc(e.title || e.detail || '—') + '</td>' +
              '<td class="muted">' + esc(e.area || e.site || '—') + '</td>' +
              '<td class="muted">' + esc(e.status || '—') + '</td>' +
              '<td class="right">' + (e.kind === 'incident' && e.reference
                ? '<a class="btn btn-sm btn-ghost" href="#/reports/individual" data-action="open-report" data-ref="' + esc(e.reference) + '">Open report</a>' : '') +
              '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<p class="muted" hidden>Nothing recorded against this person yet.</p>') +
      '</div></section>';
  }

  if (window.SMAO_NOTICES) window.SMAO_NOTICES.onClear(function () { state.err = ''; });
  window.SMAO_PEOPLE = {
    attachAll: attachAll, resolve: resolve, record: record, register: register,
    resolveCompany: resolveCompany, registerCompany: registerCompany,
    viewList: viewList, viewPerson: viewPerson, viewPersonEdit: viewPersonEdit
  };
})();
