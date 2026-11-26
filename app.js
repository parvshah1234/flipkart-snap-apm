// Nobody Alone · working prototype (plain HTML/CSS/JS, local demo data, runs offline).
// One shared state seen from three roles: a family member (in the Flipkart app), an Ekart delivery
// agent, and a district health desk. Any person on the family list can get a doorstep check; the agent
// and district screens show whoever was booked. All names, numbers and places are demonstration data.
'use strict';

const STORE_KEY = 'nobodyAlone.v3';
const DEMO_OTP = '4821';
const USER = { name: 'Ananya Sen', phone: '9810074321' };
const AGENT = 'Raju K.';

/* ---------- demo data ---------- */

const ADDRESSES = [
  { id: 'a1', text: 'Flat 3A, Lake View Apartments, Salt Lake, Kolkata 700091', note: 'Used for 14 of your orders' },
  { id: 'a2', text: 'Room 214, Kailash Hostel, New Delhi 110016', note: 'Your delivery address' },
];

const NEEDS = [
  ['bed', 'Can’t get out of bed without help'],
  ['meds', 'Takes daily medicines'],
  ['phone', 'Can’t reach or use a phone'],
  ['food', 'May need food or water'],
  ['child', 'A child may be alone with them'],
];

const VISIT_NEEDS = [
  ['doctor', 'Needs a doctor today'],
  ['meds', 'Has missed medicines'],
  ['food', 'Needs food or water'],
  ['none', 'No urgent need'],
];

const RELATIONS = ['Neighbour', 'Relative', 'Friend', 'Nurse or carer', 'Other'];

const OTHER_TASKS = [
  { id: 't2', place: 'Rabindra Sarani, Flat 1C', area: 'Salt Lake', dist: '3.4 km', who: 'Man, 81, lives alone', needs: 'Takes daily medicines', requested: '09:20', status: 'open' },
  { id: 't3', place: 'Lake Town, House 14', area: 'Lake Town', dist: '5.0 km', who: 'Woman, 74', needs: 'May need food or water', requested: '09:31', status: 'open' },
  { id: 't1', place: 'CA Block, Flat 6B', area: 'Salt Lake', dist: '1.2 km', who: 'Man, 77', needs: 'Takes daily medicines', requested: '08:10', status: 'done', result: 'Visit completed 09:05 · nephew agreed to stay · next check 15:00' },
];

// minutesAgo keeps district timestamps behind the demo clock.
const FACILITIES = [
  { id: 'dhb', name: 'District Hospital B', dist: '4 km', minutesAgo: 14 },
  { id: 'mc', name: 'Medical College', dist: '9 km', minutesAgo: 22 },
  { id: 'chcb', name: 'CHC Barasat', dist: '12 km', minutesAgo: 12 },
  { id: 'chcs', name: 'CHC Salt Lake', dist: '2 km', minutesAgo: 27 },
];

function demoPeople() {
  return [
    {
      id: 'p1', name: 'Kamla Sen', relation: 'Mother', place: 'Salt Lake, Kolkata', phone: null, addressId: 'a1',
      age: '68', needsHelp: true, caredBy: 'p2', userAdded: false,
      log: [['—', 'No phone of their own. Their status comes from doorstep checks.', 'Nobody Alone']],
    },
    {
      id: 'p2', name: 'Suresh Sen', relation: 'Father', place: 'Salt Lake, Kolkata', phone: '9830112458', addressId: 'a1',
      age: '72', needsHelp: false, userAdded: false, alert: false,
      activity: { kind: 'none', last: 'outgoing call at 17:58 yesterday' },
      log: [
        ['17:58', 'Outgoing call, yesterday, before the Snap.', 'Operator record'],
        ['Since', 'No calls, SMS or PhonePe payments from this number since the Snap.', 'PhonePe and Flipkart. Operator call records connect from Day 2.'],
        ['09:31', 'SMS sent: “3 people are looking for you. Give a free missed call to 1800 123 4567 to tell them you are safe.” No missed call yet.', 'Nobody Alone'],
      ],
    },
    {
      id: 'p3', name: 'Rohan Sen', relation: 'Brother', place: 'Pune', phone: '9811043217', addressId: null,
      age: '26', needsHelp: false, userAdded: false, alert: false, disputed: false,
      activity: { kind: 'ok', time: '09:40', what: 'UPI payment', source: 'PhonePe' },
      log: [['09:40', 'UPI payment from this number.', 'PhonePe'], ['09:12', 'Flipkart app opened on this number.', 'Flipkart']],
    },
  ];
}

const blankAdd = () => ({ name: '', rel: '', place: '', phone: '', noPhone: false, needsHelp: false, status: 'idle', errors: {}, result: null });
const blankBook = (personId) => ({ personId, address: null, otherAddress: '', age: '', needs: [], note: '', otp: 'none', otpInput: '', otpError: '', errors: [] });

function freshVisit() {
  return {
    step: 1, arrivedAt: null, answered: null, calledAt: null, callNote: '',
    presence: '', needs: [], seen: '', checkedAt: null,
    carer: { name: '', rel: 'Neighbour', phone: '', agreed: false }, handoverAt: null,
    next: 'Tomorrow 10:00', kit: true, errors: {},
  };
}

function initialState() {
  return {
    clock: '09:44',
    people: demoPeople(),
    cases: [],
    nextId: 100, // above the demo people's ids (p1 to p3)
    verified: false,
    addDraft: blankAdd(),
    book: blankBook(null),
    dest: {},
    destError: {},
    sen: 'available', senAskedAt: null, senAcceptedAt: null,
    guideOpen: false,
    agentFilter: 'open',
    facilityFilter: 'all',
    ui: { editNote: null, noteDraft: '', confirmCancel: null },
    flash: null,
  };
}

/* ---------- state ---------- */

let state = load();
let lastRoute = '';

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return Object.assign(initialState(), JSON.parse(raw));
  } catch (e) { /* storage unavailable: start fresh */ }
  return initialState();
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}

function addMin(t, m) {
  const [h, mm] = t.split(':').map(Number);
  const total = (((h * 60 + mm + m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// The demo clock moves forward by a plausible amount for each event.
function tick(m) {
  state.clock = addMin(state.clock, m);
  return state.clock;
}

/* ---------- helpers ---------- */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const label = (list, key) => (list.find(([k]) => k === key) || [key, key])[1];
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const first = (name) => String(name).trim().split(/\s+/)[0];
const shortName = (name) => { const parts = String(name).trim().split(/\s+/); return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0]; };
const maskPhone = (p) => `+91 ${p.slice(0, 2)}••• ••${p.slice(-3)}`;
const facility = (id) => FACILITIES.find((f) => f.id === id);
const personById = (id) => state.people.find((p) => p.id === id);
const caseById = (id) => state.cases.find((c) => c.id === id);
const activeCase = (pid) => [...state.cases].reverse().find((c) => c.personId === pid);
const addrParts = (a) => a.split(',').map((s) => s.trim());
const addrShort = (a) => addrParts(a).slice(0, 2).join(', ');
const addrArea = (a) => addrParts(a)[2] || addrParts(a)[1] || '';
const newId = (prefix) => `${prefix}${state.nextId++}`;

function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 2600);
}

function flash(kind, text) { state.flash = { kind, text }; }

function takeFlash() {
  if (!state.flash) return '';
  const f = state.flash;
  state.flash = null;
  save();
  return `<div class="notice ${f.kind} flash" role="status"><p>${f.text}</p></div>`;
}

function section(title, rows, empty) {
  return `<section>
    <h2>${title} <span class="count">${rows.length}</span></h2>
    ${rows.length ? `<ul class="list">${rows.join('')}</ul>` : `<p class="empty">${empty}</p>`}
  </section>`;
}

function row({ name, meta = '', mark, status, statusClass = '', known = '', source = '', next = '', actions = '', avatar = '' }) {
  const body = `
    <div class="row-head"><span class="name">${name}</span>${meta ? `<span class="meta">${meta}</span>` : ''}</div>
    <p class="status ${statusClass}"><span class="mark ${mark}" aria-hidden="true"></span>${status}</p>
    ${known ? `<p class="known">${known}</p>` : ''}
    ${source ? `<p class="source">${source}</p>` : ''}
    ${next ? `<p class="next"><span class="label">Next:</span> ${next}</p>` : ''}
    ${actions ? `<div class="actions">${actions}</div>` : ''}`;
  return avatar
    ? `<li class="row with-avatar"><span class="avatar" aria-hidden="true">${avatar}</span><div>${body}</div></li>`
    : `<li class="row">${body}</li>`;
}

const initials = (name) => String(name).trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

// Title card at the top of every screen.
function pageHead(title, sub = '', back = null) {
  return `${back ? `<a class="back" href="${back[0]}">${back[1]}</a>` : ''}
    <div class="page-head"><h1 tabindex="-1">${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div>`;
}

// At most one primary action per screen; later candidates fall back to secondary styling.
function makePrimary() {
  let used = false;
  return (extra = '') => {
    if (used) return `btn ${extra}`;
    used = true;
    return `btn primary ${extra}`;
  };
}

/* ---------- case lifecycle ---------- */

function assignWaiting() {
  let changed = false;
  state.cases.forEach((c) => {
    if (c.status === 'requested') {
      c.status = 'assigned';
      c.assignedAt = tick(13);
      changed = true;
    }
  });
  if (changed) save();
  return changed;
}

function scheduleAssignment() {
  clearTimeout(scheduleAssignment.t);
  scheduleAssignment.t = setTimeout(() => { if (assignWaiting()) render(); }, 1600);
}

function scheduleSenReply() {
  setTimeout(() => {
    if (state.sen === 'asked') {
      state.sen = 'accepted';
      state.senAcceptedAt = tick(2);
      save();
      render();
    }
  }, 1600);
}

function isConfirmed(p) {
  const c = activeCase(p.id);
  if (c && c.status === 'completed') return true;
  return Boolean(p.phone && p.activity && p.activity.kind === 'ok' && !p.disputed);
}

function presenceOptions(name) {
  const n = first(name);
  return [
    ['alone', `${n} is at home, alone`],
    ['with', `${n} is at home, someone is with them`],
    ['nobody', 'Nobody is inside'],
    ['noentry', 'Couldn’t get in'],
  ];
}

function caseRecord(c) {
  const v = c.visit, r = c.referral, items = [];
  items.push([c.requestedAt, 'Doorstep check requested', 'You']);
  if (c.assignedAt) items.push([c.assignedAt, `${AGENT} accepted the request. The visit has not happened yet.`, 'Ekart, Salt Lake hub']);
  if (v.arrivedAt) items.push([v.arrivedAt, v.answered === 'no' ? 'Arrived at the door. No answer.' : 'Arrived at the door. Someone answered.', AGENT]);
  if (v.calledAt) items.push([v.calledAt, `Called you from the door${v.callNote ? `. Noted: “${esc(v.callNote)}”` : '.'}`, AGENT]);
  if (v.checkedAt) {
    const needs = v.needs.filter((n) => n !== 'none').map((n) => lower(label(VISIT_NEEDS, n)));
    items.push([v.checkedAt, `${label(presenceOptions(c.name), v.presence)}.${needs.length ? ` Reported: ${needs.join(', ')}.` : ' No urgent need reported.'}${v.seen ? ` “${esc(v.seen)}”` : ''}`, AGENT]);
  }
  if (v.handoverAt) items.push([v.handoverAt, `${esc(v.carer.name)} (${lower(v.carer.rel)}) agreed in person to look after ${esc(first(c.name))} today.`, `Recorded by ${AGENT}`]);
  if (c.escalatedAt) items.push([c.escalatedAt, 'Escalated to the hub coordinator. Who is with them is not confirmed.', AGENT]);
  if (c.completedAt) items.push([c.completedAt, `Visit completed${v.kit ? '. Left water, ORS and food.' : '.'} Next check ${lower(v.next)}.`, AGENT]);
  if (r) items.push([r.createdAt, '108 request created: needs a doctor today. Waiting for a destination.', 'Doorstep check']);
  if (r && r.status === 'sent') items.push([r.sentAt, `108 accepted. Going to ${facility(r.facility).name}. The ambulance has not arrived yet.`, '108 dispatch']);
  return items;
}

/* ---------- shared chrome ---------- */

function protoBar(role) {
  const link = (href, text, r) => `<a href="${href}" ${role === r ? 'aria-current="page"' : ''}>${text}</a>`;
  return `<div class="proto-inner">
    <span class="proto-label">Prototype · demonstration data</span>
    <nav aria-label="View the prototype as">
      <span>View as</span>
      ${link('#/family', 'Family member', 'family')}
      ${link('#/agent', 'Ekart agent', 'agent')}
      ${link('#/district', 'District health desk', 'district')}
    </nav>
    <button type="button" data-act="reset">Reset demo</button>
    <details id="guide" ${state.guideOpen ? 'open' : ''}>
      <summary>How to try it</summary>
      <ol>
        <li>As a family member, request a doorstep check for anyone who may be alone. The demo list starts with three people; you can add your own.</li>
        <li>As the Ekart agent, open the new care visit and complete it. Tick “Needs a doctor today” to create a 108 request.</li>
        <li>As the district desk, fill the anaesthetist gap and send the 108 destination.</li>
        <li>Back as the family member, open the request to see the full record.</li>
      </ol>
    </details>
  </div>`;
}

function appBar(role) {
  const titles = {
    family: ['Flipkart', 'Nobody Alone', shortName(USER.name)],
    agent: ['Ekart', 'Nobody Alone · Agent app', `${AGENT} · Salt Lake hub`],
    district: ['Flipkart', 'Nobody Alone · District desk', 'North district'],
  };
  const [logo, plus, who] = titles[role];
  return `<div class="appbar-inner">
    <div class="product"><span class="logo">${logo}</span><span class="plus">${plus}</span></div>
    <div class="clock">Day 1 after the Snap · <b>${state.clock}</b><br>${who}</div>
  </div>`;
}

/* ---------- family: status of each person ---------- */

function describe(p) {
  const c = activeCase(p.id);
  const n = esc(first(p.name));
  const view = c ? `#/family/case/${c.id}` : '';
  if (c && c.status === 'requested') {
    return { bucket: 'progress', mark: 'info', status: `Doorstep check requested ${c.requestedAt} · waiting for an agent to accept`, next: 'an agent at the nearest Ekart hub accepts the request.', link: ['View request', view] };
  }
  if (c && c.status === 'assigned') {
    return {
      bucket: 'progress', mark: 'info',
      status: c.visit.arrivedAt ? `${AGENT} is at the door · visit in progress` : `Accepted by ${AGENT} at ${c.assignedAt} · visit not yet done`,
      next: c.visit.arrivedAt ? `${AGENT} records who is with ${n}.` : `${AGENT} visits within about 2 hours and calls you from the door.`,
      link: ['View request', view],
    };
  }
  if (c && c.status === 'escalated') {
    return { bucket: 'attention', urgent: true, mark: 'urgent', status: 'Visit couldn’t confirm who is with them', known: `${AGENT} escalated at ${c.escalatedAt}. The Ekart hub coordinator is following up.`, next: 'the hub coordinator calls you within an hour.', link: ['View record', view] };
  }
  if (c && c.status === 'completed') {
    const r = c.referral;
    const doctor = r ? (r.status === 'sent'
      ? ` 108 accepted at ${r.sentAt}; going to ${facility(r.facility).name}, not yet arrived.`
      : ' A 108 request was created; the district desk is choosing a hospital.') : '';
    return {
      bucket: 'confirmed', mark: 'ok', status: `Visit completed ${c.completedAt}`,
      known: `${esc(c.visit.carer.name)} (${lower(c.visit.carer.rel)}) agreed in person to look after ${n} today.${doctor}`,
      source: `Recorded by ${AGENT}, Ekart`, next: `check ${lower(c.visit.next)} by ${AGENT}`, link: ['View record', view],
    };
  }
  if (p.phone) {
    const a = p.activity;
    if (a.kind === 'ok' && !p.disputed) {
      return { bucket: 'confirmed', mark: 'ok', status: `Activity confirmed ${a.time}`, known: `${a.what} from their number. This shows the phone was used, not who used it.`, source: `Source: ${a.source}`, dispute: true };
    }
    if (a.kind === 'ok') {
      return { bucket: 'attention', mark: 'attn', status: 'Not confirmed', known: `You reported that the ${a.time} activity wasn’t ${n}. It no longer counts as confirmation.`, undo: true, offerBook: true };
    }
    const alert = p.alert ? 'we’ll alert you if their number is used. You don’t need to keep calling.' : 'turn on an alert instead of redialing.';
    if (a.kind === 'unavailable') {
      return { bucket: 'attention', mark: 'none', status: 'Operator data not available yet', known: 'Call and SMS records for this operator connect from Day 2. PhonePe and Flipkart show no activity from their number since the Snap.', next: alert, alert: true, offerBook: true, book: p.needsHelp };
    }
    return { bucket: 'attention', mark: 'none', status: 'Contact not established', known: `No calls, SMS or PhonePe payments from their number since the Snap.${a.last ? ` Last activity: ${a.last}.` : ''} This doesn’t mean they have disappeared.`, next: alert, alert: true, offerBook: true, book: p.needsHelp };
  }
  const carer = p.caredBy && personById(p.caredBy);
  return {
    bucket: 'attention', mark: 'attn', status: 'Not confirmed since the Snap',
    known: `No phone of their own.${carer ? ` Usually looked after by ${esc(carer.name)}${isConfirmed(carer) ? '.' : ', whose contact is not established.'}` : ''}`,
    next: 'request a doorstep check. An Ekart delivery agent near the address visits and calls you from the door.',
    book: true,
  };
}

function personActions(p, d, P) {
  const acts = [];
  if (d.link) acts.push(`<a class="${P()}" href="${d.link[1]}">${d.link[0]}</a>`);
  const booking = d.book && !activeCase(p.id);
  if (booking) acts.push(`<a class="${P()}" href="#/family/book/${p.id}">Request a doorstep check</a>`);
  if (d.alert) {
    acts.push(p.alert
      ? `<button type="button" class="btn link" data-act="alert-off" data-id="${p.id}">Turn off alert</button>`
      : `<button type="button" class="btn" data-act="alert-on" data-id="${p.id}">Alert me if their number is used</button>`);
  }
  if (!booking && d.offerBook && !activeCase(p.id)) acts.push(`<a class="btn link" href="#/family/book/${p.id}">Request a doorstep check</a>`);
  if (d.dispute) acts.push(`<button type="button" class="btn link" data-act="dispute" data-id="${p.id}">Not ${esc(first(p.name))}? Report it</button>`);
  if (d.undo) acts.push(`<button type="button" class="btn link" data-act="undispute" data-id="${p.id}">Undo report</button>`);
  acts.push(`<a class="btn link" href="#/family/person/${p.id}">Details</a>`);
  return acts.join('');
}

function personRow(p, d, P) {
  return row({
    name: esc(p.name),
    meta: `${esc(p.relation)}${p.place ? ` · ${esc(p.place)}` : ''}${p.phone ? '' : ' · no phone'}`,
    mark: d.mark, status: d.status, statusClass: d.urgent ? 'urgent' : '',
    known: d.known || '', source: d.source || '', next: d.next || '',
    actions: personActions(p, d, P), avatar: initials(p.name),
  });
}

/* ---------- family: home ---------- */

function familyHome() {
  if (state.cases.some((c) => c.status === 'requested')) scheduleAssignment();
  const P = makePrimary();
  const described = state.people.map((p) => ({ p, d: describe(p) }));
  // People who can't get help on their own come first.
  const rank = ({ p, d }) => (d.urgent ? 0 : d.book ? 1 : p.needsHelp ? 2 : 3);
  const pick = (bucket) => described.filter((x) => x.d.bucket === bucket).sort((a, b) => rank(a) - rank(b));
  const rowsFor = (bucket) => pick(bucket).map(({ p, d }) => personRow(p, d, P));
  const attention = rowsFor('attention');
  const progress = rowsFor('progress');
  const confirmed = rowsFor('confirmed');

  return `${takeFlash()}
    ${pageHead('Family check', 'Each status shows what we know, where it came from and who acts next.')}
    ${section('Needs attention', attention, 'Nothing needs your attention right now.')}
    ${progress.length ? section('In progress', progress, '') : ''}
    ${section('Confirmed', confirmed, 'Nothing confirmed yet. Confirmations appear here with their source and time.')}
    <div class="actions"><a class="btn" href="#/family/add">Add someone to check</a></div>`;
}

/* ---------- family: person details ---------- */

function personView(id) {
  const p = personById(id);
  if (!p) return notFound('#/family', 'Family check');
  const d = describe(p);
  const P = makePrimary();
  const caresFor = state.people.filter((x) => x.caredBy === p.id);
  const carer = p.caredBy && personById(p.caredBy);
  const cases = state.cases.filter((c) => c.personId === p.id);
  return `${takeFlash()}${pageHead(esc(p.name), `${esc(p.relation)}${p.place ? ` · ${esc(p.place)}` : ''} · ${p.phone ? maskPhone(p.phone) : 'no phone of their own'}`, ['#/family', 'Family check'])}
    <div class="state"><p class="status ${d.urgent ? 'urgent' : ''}"><span class="mark ${d.mark}" aria-hidden="true"></span>${d.status}</p>
      ${d.known ? `<p>${d.known}</p>` : ''}</div>
    <section><h2>What we know</h2>
      <ol class="record">${p.log.map(([t, what, src]) => `<li><time>${t}</time><div>${what}<p class="source">${src}</p></div></li>`).join('')}
        ${p.alertAt && p.alert ? `<li><time>${p.alertAt}</time><div>You turned on an alert for activity on this number.<p class="source">You</p></div></li>` : ''}</ol>
    </section>
    ${caresFor.length || carer ? `<section><h2>Care</h2><div class="panel">
      ${carer ? `<p>Usually looked after by <a href="#/family/person/${carer.id}">${esc(carer.name)}</a>.</p>` : ''}
      ${caresFor.map((x) => `<p>Looks after <a href="#/family/person/${x.id}">${esc(x.name)}</a>${x.phone ? '' : ', who has no phone of their own'}.</p>`).join('')}
    </div></section>` : ''}
    ${cases.length ? `<section><h2>Doorstep checks</h2><ul class="list">${cases.map((c) => `<li class="row"><a class="name" href="#/family/case/${c.id}">Requested ${c.requestedAt}</a><p class="meta">${esc(addrShort(c.address))}</p></li>`).join('')}</ul></section>` : ''}
    <div class="actions" style="margin-top:24px">${personActions(p, { ...d, link: null }, P).replace(/<a class="btn link" href="#\/family\/person\/[^"]+">Details<\/a>/, '')}
      ${p.userAdded ? `<button type="button" class="btn link danger" data-act="remove-person" data-id="${p.id}">Remove from list</button>` : ''}
      ${!activeCase(p.id) && !d.book && !d.offerBook ? `<a class="btn link" href="#/family/book/${p.id}">Request a doorstep check</a>` : ''}</div>`;
}

/* ---------- family: add someone ---------- */

function addView() {
  const d = state.addDraft;
  const e = d.errors;
  let result = '';
  if (d.status === 'loading') {
    result = `<div class="state" role="status"><p class="loading"><span class="spinner" aria-hidden="true"></span>Checking PhonePe and Flipkart activity for ${maskPhone(d.phone)}…</p></div>`;
  } else if (d.status === 'done') {
    const r = d.result;
    result = `<div class="state" role="status">
        <p class="status"><span class="mark ${r.kind === 'ok' ? 'ok' : 'none'}" aria-hidden="true"></span>${r.title}</p>
        <p>${r.text}</p><p class="source">${r.source}</p>
        <div class="actions">
          <button type="button" class="btn primary" data-act="add-confirm">Add to family check</button>
          <button type="button" class="btn link" data-act="add-again">Change details</button>
        </div></div>`;
  }
  const locked = d.status === 'loading' || d.status === 'done';
  const dis = locked ? 'disabled' : '';
  const inv = (k) => (e[k] ? `aria-invalid="true" aria-describedby="add-${k}-err"` : '');
  const msg = (k) => (e[k] ? `<p class="error" id="add-${k}-err">${e[k]}</p>` : '');
  return `${pageHead('Add someone to check', 'If they have a phone, we look for activity on their number since the Snap. We never show their location.', ['#/family', 'Family check'])}
    <form class="form-block" data-form="add" novalidate>
      <div class="field"><label class="field-label" for="add-name">Name</label>
        <input id="add-name" type="text" data-field="add.name" value="${esc(d.name)}" autocomplete="off" ${inv('name')} ${dis}>${msg('name')}</div>
      <div class="grid2 field">
        <div><label class="field-label" for="add-rel">Relationship</label>
          <input id="add-rel" type="text" data-field="add.rel" value="${esc(d.rel)}" placeholder="e.g. Aunt" autocomplete="off" ${inv('rel')} ${dis}>${msg('rel')}</div>
        <div><label class="field-label" for="add-place">Town or area <span class="meta">(optional)</span></label>
          <input id="add-place" type="text" data-field="add.place" value="${esc(d.place)}" autocomplete="off" ${dis}></div>
      </div>
      <div class="field"><label class="field-label" for="add-phone">Mobile number</label>
        <p class="field-help" id="add-phone-help">10 digits, without +91. Demo: numbers starting with 7 show “operator data not available”.</p>
        <input id="add-phone" type="tel" inputmode="numeric" maxlength="10" data-field="add.phone" value="${esc(d.phone)}"
          aria-describedby="add-phone-help${e.phone ? ' add-phone-err' : ''}" ${e.phone ? 'aria-invalid="true"' : ''} ${d.noPhone || locked ? 'disabled' : ''}>
        ${msg('phone')}</div>
      <div class="choices field">
        <label class="choice"><input type="checkbox" data-field="add.noPhone" ${d.noPhone ? 'checked' : ''} ${dis}><span>They don’t have a phone of their own</span></label>
        <label class="choice"><input type="checkbox" data-field="add.needsHelp" ${d.needsHelp ? 'checked' : ''} ${dis}><span>They need help at home<small>For example, they can’t get out of bed or need daily medicines. We’ll suggest a doorstep check if they aren’t confirmed.</small></span></label>
      </div>
      ${locked ? '' : `<div class="actions"><button type="submit" class="btn primary">${d.noPhone ? 'Add to family check' : 'Check activity'}</button><a class="btn link" href="#/family">Cancel</a></div>`}
    </form>
    ${result ? `<div style="margin-top:12px">${result}</div>` : ''}`;
}

function lookup(phone) {
  if (phone.startsWith('7')) {
    return { kind: 'unavailable', title: 'Operator data not available yet', text: 'Call and SMS records for this operator connect from Day 2. PhonePe and Flipkart show no activity from this number since the Snap.', source: 'Checked: PhonePe, Flipkart' };
  }
  if (Number(phone.slice(-1)) % 2 === 0) {
    return { kind: 'ok', time: addMin(state.clock, -Number(phone.slice(-1)) - 3), what: 'Flipkart app opened', source: 'Flipkart', title: '', text: 'Flipkart app opened on this number. This shows the phone was used, not who used it.' };
  }
  return { kind: 'none', title: 'Contact not established', text: 'No PhonePe or Flipkart activity from this number since the Snap. This doesn’t mean they have disappeared.', source: 'Checked: PhonePe, Flipkart. Operator records connect from Day 2.' };
}

/* ---------- family: book a doorstep check ---------- */

function bookView(pid) {
  const p = personById(pid);
  if (!p) return notFound('#/family', 'Family check');
  const existing = activeCase(pid);
  if (existing) {
    return `${pageHead('Request a doorstep check', '', ['#/family', 'Family check'])}
      <p class="empty">There is already a doorstep check for ${esc(p.name)}. <a href="#/family/case/${existing.id}">View it</a>.</p>`;
  }
  if (state.book.personId !== pid) {
    state.book = blankBook(pid);
    state.book.address = p.addressId || null;
    state.book.age = p.age || '';
  }
  const b = state.book;
  const err = (k) => b.errors.find((x) => x.k === k);
  const verified = state.verified;
  const otp = verified
    ? `<p class="status"><span class="mark ok" aria-hidden="true"></span>${maskPhone(USER.phone)} verified</p>`
    : b.otp === 'sent'
      ? `<p class="field-help">Code sent to ${maskPhone(USER.phone)}. Demo code: ${DEMO_OTP}.</p>
         <div class="inline"><label class="sr" for="otp">Verification code</label>
           <input id="otp" type="text" inputmode="numeric" maxlength="4" data-field="book.otpInput" value="${esc(b.otpInput)}" ${b.otpError ? 'aria-invalid="true" aria-describedby="otp-err"' : ''}>
           <button type="button" class="btn" data-act="otp-verify">Verify</button></div>
         ${b.otpError ? `<p class="error" id="otp-err">${b.otpError}</p>` : ''}`
      : `<p class="field-help">We verify requests so nobody can send an agent to a stranger’s door.</p>
         <button type="button" class="btn" data-act="otp-send">Send code to ${maskPhone(USER.phone)}</button>`;

  return `${pageHead('Request a doorstep check', `For ${esc(p.name)}. An Ekart delivery agent near the address visits, calls you from the door and records who will look after ${esc(first(p.name))} today.`, ['#/family', 'Family check'])}
    ${b.errors.length ? `<div class="errors" role="alert"><b>Check these before sending:</b><ul>${b.errors.map((x) => `<li><a href="#${x.f}" data-act="focus" data-target="${x.f}">${x.m}</a></li>`).join('')}</ul></div>` : ''}
    <form class="form-block" data-form="book" novalidate>
      <fieldset class="field"><legend>Address for the visit</legend>
        <div class="choices">
          ${ADDRESSES.map((a, i) => `<label class="choice"><input type="radio" name="addr" value="${a.id}" data-field="book.address" ${b.address === a.id ? 'checked' : ''} ${i === 0 ? 'id="addr-0"' : ''}>
            <span>${a.text}<small>${a.note}</small></span></label>`).join('')}
          <label class="choice"><input type="radio" name="addr" value="other" data-field="book.address" ${b.address === 'other' ? 'checked' : ''}>
            <span>A different address</span></label>
        </div>
        ${b.address === 'other' ? `<div class="field"><label class="field-label" for="addr-other">Full address</label>
          <textarea id="addr-other" data-field="book.otherAddress" ${err('addrOther') ? 'aria-invalid="true"' : ''}>${esc(b.otherAddress)}</textarea></div>` : ''}
        ${err('addr') || err('addrOther') ? `<p class="error">${(err('addr') || err('addrOther')).m}</p>` : ''}
      </fieldset>

      <div class="field" style="margin-top:24px"><label class="field-label" for="age">Age <span class="meta">(optional)</span></label>
        <input id="age" type="text" inputmode="numeric" maxlength="3" data-field="book.age" value="${esc(b.age)}" style="max-width:120px"></div>

      <hr class="form-divider">
      <fieldset class="field" style="margin-top:0"><legend>What might they need?</legend>
        <p class="field-help">Choose all that apply. The agent sees these.</p>
        <div class="choices">
          ${NEEDS.map(([k, t], i) => `<label class="choice"><input type="checkbox" value="${k}" data-field="book.needs" ${b.needs.includes(k) ? 'checked' : ''} ${i === 0 ? 'id="need-0"' : ''}><span>${t}</span></label>`).join('')}
        </div>
        ${err('needs') ? `<p class="error">${err('needs').m}</p>` : ''}
      </fieldset>

      <div class="field" style="margin-top:24px"><label class="field-label" for="note">Note for the agent <span class="meta">(optional)</span></label>
        <p class="field-help">Things only family knows, such as where a spare key is or who nearby can help.</p>
        <textarea id="note" maxlength="200" data-field="book.note">${esc(b.note)}</textarea>
        <div class="actions" style="margin-top:4px;justify-content:space-between">
          <button type="button" class="btn demo" data-act="fill-note">Demo: fill example note</button>
          <span class="counter" id="note-count">${b.note.length}/200</span></div>
      </div>

      <hr class="form-divider">
      <fieldset class="field" style="margin-top:0" id="otp-block" tabindex="-1"><legend>Verify your number</legend>${otp}
        ${err('otp') ? `<p class="error">${err('otp').m}</p>` : ''}</fieldset>

      <div class="notice" style="margin-top:24px"><p>The agent sees the address, what they might need and your note. They don’t see your order history or why this address was chosen.</p></div>

      <div class="actions" style="margin-top:20px">
        <button type="submit" class="btn primary">Send request</button>
        <a class="btn link" href="#/family">Cancel</a>
      </div>
    </form>`;
}

/* ---------- family: one doorstep check ---------- */

function caseView(cid) {
  const c = caseById(cid);
  if (!c) {
    return `${pageHead('Doorstep check', '', ['#/family', 'Family check'])}
      <p class="empty">This request doesn’t exist or was cancelled. <a href="#/family">Back to family check</a>.</p>`;
  }
  if (c.status === 'requested') scheduleAssignment();
  const v = c.visit, n = esc(first(c.name));
  const P = makePrimary();
  let status, detail = '', who = '', action = '';
  if (c.status === 'requested') {
    status = `<p class="loading" role="status"><span class="spinner" aria-hidden="true"></span>Waiting for an agent at the nearest Ekart hub to accept</p>`;
    detail = '<p>Requests are usually accepted within 15 minutes.</p>';
    who = 'Ekart Salt Lake hub';
  } else if (c.status === 'assigned') {
    status = v.arrivedAt
      ? `<p class="status"><span class="mark info" aria-hidden="true"></span>${AGENT} is at the door · visit in progress</p>`
      : `<p class="status"><span class="mark info" aria-hidden="true"></span>Accepted by ${AGENT} at ${c.assignedAt} · visit not yet done</p>`;
    detail = v.arrivedAt ? `<p>The visit isn’t closed until a named person agrees to look after ${n}.</p>` : '<p>Expected within about 2 hours. The agent will call you from the door.</p>';
    who = `${AGENT}, Ekart delivery agent`;
    action = `<button type="button" class="${P()}" data-act="call" data-who="the Ekart hub coordinator">Call the hub coordinator</button>`;
  } else if (c.status === 'escalated') {
    status = `<p class="status urgent"><span class="mark urgent" aria-hidden="true"></span>Visit couldn’t confirm who is with ${n}</p>`;
    detail = `<p>${AGENT} escalated at ${c.escalatedAt}. The hub coordinator is contacting local police.</p>`;
    who = 'Hub coordinator, Ekart Salt Lake';
    action = `<button type="button" class="${P()}" data-act="call" data-who="the hub coordinator">Call the coordinator</button>`;
  } else {
    status = `<p class="status"><span class="mark ok" aria-hidden="true"></span>Visit completed ${c.completedAt} · next check ${lower(v.next)}</p>`;
    detail = `<p>${esc(v.carer.name)} (${lower(v.carer.rel)}) agreed in person at ${v.handoverAt} to look after ${n} today.</p>`;
    who = `${esc(v.carer.name)}, ${lower(v.carer.rel)}`;
    action = `<button type="button" class="${P()}" data-act="call" data-who="${esc(v.carer.name)}">Call ${esc(first(v.carer.name))}</button>`;
  }
  const r = c.referral;
  const doctor = r ? `<div class="notice ${r.status === 'sent' ? '' : 'attn'}">
      <p><b>Needs a doctor today.</b> ${r.status === 'sent'
        ? `108 accepted at ${r.sentAt}. Going to ${facility(r.facility).name}. The ambulance has not arrived yet.`
        : `${AGENT} created a 108 request. The district health desk is choosing a hospital with a complete team.`}</p>
      <p class="source">Source: ${r.status === 'sent' ? '108 dispatch' : 'doorstep check'}</p></div>` : '';

  const editable = c.status === 'requested' || (c.status === 'assigned' && !v.arrivedAt);
  const editing = state.ui.editNote === c.id;
  const confirming = state.ui.confirmCancel === c.id;
  const details = editing
    ? `<form data-form="note" novalidate><label class="field-label" for="note-edit">Note for the agent</label>
        <textarea id="note-edit" maxlength="200" data-field="ui.noteDraft">${esc(state.ui.noteDraft)}</textarea>
        <div class="actions"><button type="submit" class="btn">Save note</button><button type="button" class="btn link" data-act="note-cancel">Cancel</button></div></form>`
    : `<dl class="kv">
        <dt>Address</dt><dd>${esc(c.address)}</dd>
        <dt>They might need</dt><dd>${c.needs.map((x) => label(NEEDS, x)).join('; ')}</dd>
        <dt>Your note</dt><dd>${c.note ? `“${esc(c.note)}”` : '<span class="meta">No note</span>'}</dd>
      </dl>
      ${editable ? `<div class="actions"><button type="button" class="btn link" data-act="note-edit" data-id="${c.id}">Edit note</button>
        ${confirming
          ? `<span>Cancel this request?</span><button type="button" class="btn" data-act="cancel-confirm" data-id="${c.id}">Yes, cancel it</button><button type="button" class="btn link" data-act="cancel-keep">Keep it</button>`
          : `<button type="button" class="btn link danger" data-act="cancel-ask" data-id="${c.id}">Cancel request</button>`}</div>` : ''}`;

  const stages = [
    ['Requested', c.requestedAt],
    ['Accepted', c.assignedAt],
    ['At the door', v.arrivedAt],
    c.status === 'escalated' ? ['Escalated', c.escalatedAt, 'stop'] : ['Carer named', v.handoverAt],
  ];
  const firstOpen = stages.findIndex(([, t]) => !t);
  const tracker = `<ol class="tracker" aria-label="Progress">${stages.map(([name, t, cls], i) => {
    const stage = cls || (t ? 'done' : i === firstOpen ? 'current' : '');
    return `<li class="${stage}"><b>${name}</b><small>${t || (i === firstOpen ? 'Next' : 'Pending')}</small></li>`;
  }).join('')}</ol>`;

  return `${takeFlash()}${pageHead(`Doorstep check for ${esc(c.name)}`, `Requested ${c.requestedAt} by you · ${esc(addrShort(c.address))}`, ['#/family', 'Family check'])}
    <div class="state" aria-live="polite">${status}${detail}${tracker}</div>
    ${doctor}
    <section><h2>Responsible now</h2>
      <div class="panel"><p><b>${who}</b></p>${action ? `<div class="actions">${action}</div>` : ''}</div></section>
    <section><h2>Record</h2>
      <ol class="record track">${caseRecord(c).map(([t, what, src]) => `<li><time>${t}</time><div>${what}<p class="source">${src}</p></div></li>`).join('')}</ol>
    </section>
    <section><h2>Your request</h2><div class="panel">${details}</div></section>`;
}

/* ---------- agent ---------- */

function caseTask(c) {
  const done = c.status === 'completed' || c.status === 'escalated';
  return {
    id: c.id, place: addrShort(c.address), area: addrArea(c.address), dist: c.dist,
    who: c.age ? `${first(c.name)}, ${c.age}` : first(c.name),
    needs: c.needs.map((x) => label(NEEDS, x)).join('; '), requested: c.requestedAt,
    status: done ? 'done' : 'open', isNew: !c.visit.arrivedAt && !done,
    result: c.status === 'completed' ? `Visit completed ${c.completedAt} · ${esc(c.visit.carer.name)} agreed to stay · next check ${lower(c.visit.next)}`
      : c.status === 'escalated' ? `Escalated to hub ${c.escalatedAt} · not confirmed` : '',
  };
}

function agentList() {
  if (assignWaiting()) save();
  const tasks = [...state.cases.slice().reverse().map(caseTask), ...OTHER_TASKS];
  const open = tasks.filter((t) => t.status === 'open');
  const done = tasks.filter((t) => t.status === 'done');
  const f = state.agentFilter;
  const shown = f === 'open' ? open : done;
  const P = makePrimary();
  const rows = shown.map((t) => `<li class="row">
      <div class="row-head"><a class="name" href="#/agent/task/${t.id}">${esc(t.place)}</a>${t.isNew ? '<span class="tag">New</span>' : ''}</div>
      <p class="meta">${esc(t.area)} · ${t.dist} · requested ${t.requested}</p>
      <p class="known">${esc(t.who)} · ${t.needs}</p>
      ${t.result ? `<p class="status"><span class="mark ${t.result.startsWith('Escalated') ? 'urgent' : 'ok'}" aria-hidden="true"></span>${t.result}</p>` : ''}
      ${t.status === 'open' ? `<div class="actions"><a class="${P()}" href="#/agent/task/${t.id}">Open visit</a></div>` : ''}
    </li>`);
  return `${takeFlash()}${pageHead('Care visits', 'Deliveries are paused today. Visit the newest high-need request first.')}
    <section style="margin-top:12px">
      <div class="filter" role="group" aria-label="Show visits">
        <button type="button" data-act="agent-filter" data-v="open" aria-pressed="${f === 'open'}">Open (${open.length})</button>
        <button type="button" data-act="agent-filter" data-v="done" aria-pressed="${f === 'done'}">Completed (${done.length})</button>
      </div>
      ${rows.length ? `<ul class="list">${rows.join('')}</ul>`
        : `<p class="empty">${f === 'open' ? 'No open visits. New requests from families and the hub appear here.' : 'No completed visits yet today.'}</p>`}
    </section>`;
}

function visitRules() {
  return `<section><h2>Rules for every visit</h2>
    <ul class="list" style="padding:4px 16px">
      <li style="padding:6px 0">Never force entry.</li>
      <li style="padding:6px 0">Never take a child anywhere. Call Childline (1098) and wait with a neighbour or guard.</li>
      <li style="padding:6px 0">Respect a refusal and record it.</li>
      <li style="padding:6px 0">If you can’t confirm who is with the person, escalate to the hub. Don’t close the visit.</li>
    </ul></section>`;
}

function agentTask(id) {
  if (assignWaiting()) save();
  const bg = OTHER_TASKS.find((x) => x.id === id);
  if (bg) {
    return `${pageHead(bg.place, `${bg.area} · ${bg.dist} · requested ${bg.requested}`, ['#/agent', 'Care visits'])}
      <section><div class="panel"><dl class="kv"><dt>Person</dt><dd>${bg.who}</dd><dt>Might need</dt><dd>${bg.needs}</dd>
        ${bg.result ? `<dt>Status</dt><dd>${bg.result}</dd>` : ''}</dl></div></section>
      <div class="notice"><p>This visit is background demo data. Request a doorstep check as a family member to try the visit steps.</p></div>`;
  }
  const c = caseById(id);
  if (!c) {
    return `${pageHead('Visit unavailable', '', ['#/agent', 'Care visits'])}
      <p class="empty">This request was cancelled or doesn’t exist.</p>`;
  }
  const closed = c.status === 'completed' || c.status === 'escalated';
  return `${takeFlash()}${pageHead(esc(addrShort(c.address)), `${esc(addrParts(c.address).slice(2).join(', '))} · ${c.dist} · requested ${c.requestedAt}`, ['#/agent', 'Care visits'])}
    ${closed ? closedNotice(c) : ''}
    <section><h2>What the family told us</h2>
      <div class="panel"><dl class="kv">
        <dt>Person</dt><dd>${esc(c.name)}${c.age ? `, ${esc(c.age)}` : ''}</dd>
        <dt>Might need</dt><dd>${c.needs.map((x) => label(NEEDS, x)).join('; ')}</dd>
        <dt>Family note</dt><dd>${c.note ? `“${esc(c.note)}”` : '<span class="meta">No note</span>'}</dd>
        <dt>Requested by</dt><dd>${esc(shortName(USER.name))}, family member · calls go through the app</dd>
      </dl></div></section>
    <section><h2>Visit</h2>${visitSteps(c, closed)}</section>
    ${visitRules()}`;
}

function closedNotice(c) {
  const v = c.visit;
  if (c.status === 'escalated') {
    return `<div class="notice urgent"><p><b>Escalated to the hub at ${c.escalatedAt}.</b> Who is with ${esc(first(c.name))} is not confirmed. Wait at the address if it is safe; the coordinator will call you.</p></div>`;
  }
  return `<div class="notice ok"><p><b>Visit completed ${c.completedAt}.</b> Handed over to ${esc(v.carer.name)}. Next check ${lower(v.next)}.</p>
    ${c.referral ? '<p>A 108 request was created. The district health desk chooses the hospital.</p>' : ''}</div>`;
}

function visitSteps(c, closed) {
  const v = c.visit;
  const steps = [
    { n: 1, title: 'Arrive at the address', summary: v.arrivedAt && `Arrived ${v.arrivedAt}` },
    { n: 2, title: 'Knock and wait', summary: v.answered === 'yes' ? 'Someone answered' : v.calledAt ? `No answer · called the family ${v.calledAt}` : '' },
    { n: 3, title: `Check on ${esc(first(c.name))}`, summary: v.checkedAt && `${label(presenceOptions(c.name), v.presence)}${v.needs.includes('doctor') ? ' · needs a doctor today' : ''}` },
    { n: 4, title: 'Hand over to a named person', summary: v.handoverAt && `${esc(v.carer.name)} (${lower(v.carer.rel)}) agreed at ${v.handoverAt}` },
    { n: 5, title: 'Set the next check and close', summary: c.completedAt && `Closed ${c.completedAt} · next check ${lower(v.next)}` },
  ];
  return `<ol class="steps">${steps.map((s) => {
    const isCurrent = !closed && v.step === s.n;
    const isDone = s.n < v.step || (closed && s.summary);
    const cls = isCurrent ? 'current' : isDone ? 'done' : 'later';
    return `<li class="step ${cls}">
      <span class="step-num" aria-hidden="true">${s.n}</span>
      <div><h3>${s.title}${isDone ? '<span class="sr"> (done)</span>' : ''}</h3>
        ${isDone && s.summary ? `<p class="step-summary">${s.summary}${!closed ? ` · <button type="button" class="btn link" data-act="visit-goto" data-id="${c.id}" data-step="${s.n}">Change</button>` : ''}</p>` : ''}
        ${isCurrent ? `<div class="step-body">${stepBody(c, s.n)}</div>` : ''}
      </div></li>`;
  }).join('')}</ol>`;
}

function stepBody(c, n) {
  const v = c.visit, e = v.errors, id = c.id, name = esc(first(c.name));
  if (n === 1) {
    return `<p>Go to the address with care kit A (water, ORS, food, adult diapers).</p>
      <div class="actions"><button type="button" class="btn primary" data-act="arrive" data-id="${id}">I’ve arrived</button></div>`;
  }
  if (n === 2) {
    if (v.answered === 'no') {
      if (!v.calledAt) {
        return `<p>Nobody answered. Call the family from the door; they may know who has a key.</p>
          <div class="actions"><button type="button" class="btn primary" data-act="call-requester" data-id="${id}">Call the family</button>
          <button type="button" class="btn link" data-act="knock-reset" data-id="${id}">Back</button></div>`;
      }
      return `<p class="status"><span class="mark ok" aria-hidden="true"></span>Call connected at ${v.calledAt}</p>
        <div class="field"><label class="field-label" for="call-note">What did the family tell you?</label>
          <textarea id="call-note" data-field="visit.callNote" data-id="${id}" ${e.callNote ? 'aria-invalid="true" aria-describedby="call-note-err"' : ''}>${esc(v.callNote)}</textarea>
          ${e.callNote ? `<p class="error" id="call-note-err">${e.callNote}</p>` : ''}
          <div class="actions" style="margin-top:6px"><button type="button" class="btn demo" data-act="fill-call" data-id="${id}">Demo: fill from family note</button></div></div>
        <div class="actions"><button type="button" class="btn primary" data-act="call-done" data-id="${id}">Continue</button>
          <button type="button" class="btn link danger" data-act="escalate" data-id="${id}">Can’t get in · escalate to hub</button></div>`;
    }
    return `<p>Knock and wait a minute. Did anyone answer?</p>
      <div class="actions"><button type="button" class="btn" data-act="knock-yes" data-id="${id}">Someone answered</button>
      <button type="button" class="btn" data-act="knock-no" data-id="${id}">No answer</button></div>`;
  }
  if (n === 3) {
    return `<fieldset><legend>Who is inside?</legend>
        <div class="choices">${presenceOptions(c.name).map(([k, t], i) => `<label class="choice"><input type="radio" name="presence" value="${k}" data-field="visit.presence" data-id="${id}" ${v.presence === k ? 'checked' : ''} ${i === 0 ? 'id="presence-0"' : ''}><span>${esc(t)}</span></label>`).join('')}</div>
        ${e.presence ? `<p class="error">${e.presence}</p>` : ''}</fieldset>
      ${v.presence === 'nobody' || v.presence === 'noentry'
        ? `<div class="notice urgent"><p>Don’t force entry. ${v.presence === 'nobody' ? 'An empty home doesn’t tell us where they are.' : ''} Escalate so the hub coordinator can follow up.</p></div>
           <div class="actions"><button type="button" class="btn primary" data-act="escalate" data-id="${id}">Escalate to hub</button></div>`
        : `<fieldset><legend>Does ${name} need anything urgently?</legend>
            <div class="choices">${VISIT_NEEDS.map(([k, t]) => `<label class="choice"><input type="checkbox" value="${k}" data-field="visit.needs" data-id="${id}" ${v.needs.includes(k) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
            ${e.needs ? `<p class="error">${e.needs}</p>` : ''}</fieldset>
          <div class="field"><label class="field-label" for="seen">What you saw <span class="meta">(optional)</span></label>
            <textarea id="seen" data-field="visit.seen" data-id="${id}">${esc(v.seen)}</textarea>
            <div class="actions" style="margin-top:6px"><button type="button" class="btn demo" data-act="fill-seen" data-id="${id}">Demo: fill example</button></div></div>
          <div class="actions"><button type="button" class="btn primary" data-act="save-check" data-id="${id}">Save check</button></div>`}`;
  }
  if (n === 4) {
    const k = v.carer;
    return `<p>The visit stays open until a named person agrees to look after ${name} today.</p>
      <div class="grid2">
        <div><label class="field-label" for="carer-name">Name</label>
          <input id="carer-name" type="text" data-field="visit.carer.name" data-id="${id}" value="${esc(k.name)}" ${e.name ? 'aria-invalid="true" aria-describedby="carer-name-err"' : ''}>
          ${e.name ? `<p class="error" id="carer-name-err">${e.name}</p>` : ''}</div>
        <div><label class="field-label" for="carer-rel">Relationship</label>
          <select id="carer-rel" data-field="visit.carer.rel" data-id="${id}">${RELATIONS.map((r) => `<option ${k.rel === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label class="field-label" for="carer-phone">Their mobile number</label>
        <input id="carer-phone" type="tel" inputmode="numeric" maxlength="10" data-field="visit.carer.phone" data-id="${id}" value="${esc(k.phone)}" ${e.phone ? 'aria-invalid="true" aria-describedby="carer-phone-err"' : ''}>
        ${e.phone ? `<p class="error" id="carer-phone-err">${e.phone}</p>` : ''}</div>
      <label class="choice boxed"><input type="checkbox" data-field="visit.carer.agreed" data-id="${id}" ${k.agreed ? 'checked' : ''}>
        <span>They agreed, in person, to look after ${name} today<small>The family will see their name and number.</small></span></label>
      ${e.agreed ? `<p class="error">${e.agreed}</p>` : ''}
      <div class="actions"><button type="button" class="btn demo" data-act="fill-carer" data-id="${id}">Demo: fill example</button></div>
      <div class="actions"><button type="button" class="btn primary" data-act="handover" data-id="${id}">Record handover</button>
        <button type="button" class="btn link danger" data-act="escalate" data-id="${id}">No one can take over · escalate to hub</button></div>`;
  }
  return `<div class="field"><label class="field-label" for="next-check">Next check</label>
      <select id="next-check" data-field="visit.next" data-id="${id}">${['Today 18:00', 'Tomorrow 10:00', 'Tomorrow 16:00'].map((o) => `<option ${v.next === o ? 'selected' : ''}>${o}</option>`).join('')}</select></div>
    <label class="choice boxed"><input type="checkbox" data-field="visit.kit" data-id="${id}" ${v.kit ? 'checked' : ''}><span>Left water, ORS and food</span></label>
    ${v.needs.includes('doctor') ? '<div class="notice attn"><p>Closing creates a 108 request because you reported they need a doctor today.</p></div>' : ''}
    <div class="actions"><button type="button" class="btn primary" data-act="complete" data-id="${id}">Complete visit</button></div>`;
}

/* ---------- district ---------- */

function teams() {
  const accepted = state.sen === 'accepted';
  return {
    dhb: { obs: 'yes', anaes: accepted ? 'wait' : 'no', nurse: 'yes', blood: 'yes' },
    mc: { obs: 'yes', anaes: 'yes', nurse: 'yes', blood: 'yes' },
    chcb: { obs: 'no', anaes: accepted ? 'moved' : 'yes', nurse: 'yes', blood: 'no' },
    chcs: { obs: 'yes', anaes: 'no', nurse: 'no', blood: 'no' },
  };
}

function canOperate(t) {
  const vals = [t.obs, t.anaes, t.nurse, t.blood];
  if (vals.every((x) => x === 'yes')) return 'yes';
  if (vals.every((x) => x === 'yes' || x === 'wait')) return 'wait';
  return 'no';
}

function districtView() {
  const P = makePrimary();
  const T = teams();
  const arrive = state.senAcceptedAt ? addMin(state.senAcceptedAt, 36) : '';
  const waiting = state.cases.filter((c) => c.referral && c.referral.status === 'waiting');
  const sentList = state.cases.filter((c) => c.referral && c.referral.status === 'sent');
  const attention = waiting.map((c) => {
    const v = c.visit;
    const reported = v.needs.filter((x) => x !== 'none' && x !== 'doctor').map((x) => lower(label(VISIT_NEEDS, x)));
    const opts = FACILITIES.map((f) => {
      const s = canOperate(T[f.id]);
      const note = s === 'yes' ? 'complete team' : s === 'wait' ? `complete when the anaesthetist arrives, about ${arrive}` : 'can’t take emergencies: team incomplete';
      return `<option value="${f.id}" ${s === 'no' ? 'disabled' : ''} ${state.dest[c.id] === f.id ? 'selected' : ''}>${f.name} · ${f.dist} · ${note}</option>`;
    }).join('');
    return row({
      name: 'Patient waiting for a destination', mark: 'urgent', statusClass: 'urgent',
      status: `${esc(shortName(c.name))}${c.age ? `, ${esc(c.age)}` : ''} · needs a doctor today${reported.length ? `; ${reported.join(', ')}` : ''}`,
      known: `${v.seen ? `Agent’s note: “${esc(v.seen)}” ` : ''}Referred by an Ekart doorstep check at ${c.referral.createdAt}. Pickup is in ${esc(addrArea(c.address))}; the full address is shared with 108 only.`,
      actions: `<div style="width:100%"><label class="field-label" for="dest-${c.id}">Send to</label>
          <select id="dest-${c.id}" data-field="dest" data-id="${c.id}"><option value="">Choose a hospital with a complete team</option>${opts}</select>
          ${state.destError[c.id] ? `<p class="error">${state.destError[c.id]}</p>` : ''}</div>
        <button type="button" class="${P()}" data-act="send-referral" data-id="${c.id}">Send destination to 108</button>`,
    });
  });

  if (state.sen !== 'accepted') {
    attention.push(row({
      name: 'District Hospital B', meta: '4 km', mark: 'attn',
      status: 'Can’t operate: no anaesthetist confirmed',
      known: `Dr R. Sen, anaesthetist, replied “available” at ${addMin(state.clock, -12)} from CHC Barasat, which has no surgeon today.`,
      source: 'Source: SMS roll call',
      actions: state.sen === 'asked'
        ? `<p class="loading" role="status"><span class="spinner" aria-hidden="true"></span>Request sent ${state.senAskedAt} · waiting for Dr Sen to reply</p>`
        : `<button type="button" class="${P()}" data-act="ask-sen">Ask Dr Sen to cover District Hospital B</button>`,
    }));
  }

  const f = state.facilityFilter;
  const rows = FACILITIES.filter((fac) => {
    const s = canOperate(T[fac.id]);
    return f === 'all' || (f === 'no' ? s === 'no' : s !== 'no');
  });
  const cell = (v) => ({
    yes: '<span class="v-yes">Yes</span>', no: '<span class="v-no">No</span>',
    wait: `<span class="v-wait">Arriving ${arrive}</span>`, moved: '<span class="v-muted">Moved to Hospital B</span>',
  }[v]);
  const op = (s) => ({ yes: '<span class="v-yes">Yes</span>', wait: `<span class="v-wait">From ${arrive}</span>`, no: '<span class="v-no">No</span>' }[s]);
  const table = rows.length ? `<div class="table-wrap"><table class="stack">
      <thead><tr><th scope="col">Facility</th><th scope="col">Surgeon or OBG</th><th scope="col">Anaesthetist</th><th scope="col">Theatre nurse</th><th scope="col">Blood</th><th scope="col">Can operate</th><th scope="col" class="num">Last confirmed</th></tr></thead>
      <tbody>${rows.map((fac) => {
        const t = T[fac.id];
        return `<tr><td><b>${fac.name}</b> <span class="meta">${fac.dist} away</span></td>
          <td data-label="Surgeon or OBG">${cell(t.obs)}</td><td data-label="Anaesthetist">${cell(t.anaes)}</td>
          <td data-label="Theatre nurse">${cell(t.nurse)}</td><td data-label="Blood">${cell(t.blood)}</td>
          <td data-label="Can operate">${op(canOperate(t))}</td>
          <td data-label="Last confirmed" class="num">${fac.id === 'dhb' && state.senAcceptedAt ? `${state.senAcceptedAt} · Dr Sen` : `${addMin(state.clock, -fac.minutesAgo)} · roll call`}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<p class="empty">No facilities match this filter.</p>';

  const sent = sentList.length
    ? `<section><h2>Sent to 108</h2><ol class="record">${sentList.map((c) => `<li><time>${c.referral.sentAt}</time><div>${esc(shortName(c.name))}${c.age ? `, ${esc(c.age)}` : ''} → ${facility(c.referral.facility).name}. 108 accepted; the ambulance has not arrived yet.<p class="source">108 dispatch</p></div></li>`).join('')}</ol></section>` : '';

  return `${takeFlash()}${pageHead('Emergency teams', `Staff roll call by SMS since 08:00 · 214 of 431 staff replied · last reply ${addMin(state.clock, -12)}`)}
    ${state.sen === 'accepted' ? `<div class="notice"><p>Dr R. Sen accepted at ${state.senAcceptedAt} and is travelling to District Hospital B, arriving about ${arrive}. Not yet arrived.</p></div>` : ''}
    ${section('Needs attention', attention, 'Nothing needs attention. Patients referred by doorstep checks appear here.')}
    ${sent}
    <section><h2>Facilities</h2>
      <div class="filter" role="group" aria-label="Show facilities">
        <button type="button" data-act="fac-filter" data-v="all" aria-pressed="${f === 'all'}">All</button>
        <button type="button" data-act="fac-filter" data-v="no" aria-pressed="${f === 'no'}">Can’t operate</button>
        <button type="button" data-act="fac-filter" data-v="yes" aria-pressed="${f === 'yes'}">Can operate</button>
      </div>
      ${table}
      <p class="source" style="margin-top:8px">A hospital can operate only when all four roles are confirmed. Ambulances are sent only to hospitals that can.</p>
    </section>`;
}

function notFound(href, text) {
  return `${pageHead('Page not found', '', [href, text])}
    <p class="empty">This page doesn’t exist. <a href="${href}">Go back to ${text}</a>.</p>`;
}

/* ---------- render ---------- */

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return parts.length ? parts : ['family'];
}

function render() {
  const parts = route();
  const role = ['family', 'agent', 'district'].includes(parts[0]) ? parts[0] : 'family';
  const key = parts.join('/');
  let html;
  if (role === 'family') {
    html = !parts[1] ? familyHome()
      : parts[1] === 'person' ? personView(parts[2])
      : parts[1] === 'add' ? addView()
      : parts[1] === 'book' ? bookView(parts[2])
      : parts[1] === 'case' ? caseView(parts[2])
      : notFound('#/family', 'Family check');
  } else if (role === 'agent') {
    html = parts[1] === 'task' ? agentTask(parts[2]) : agentList();
  } else {
    html = districtView();
  }
  document.getElementById('proto').innerHTML = protoBar(role);
  const bar = document.getElementById('appbar');
  bar.className = `appbar ${role === 'district' ? 'wide' : ''}`;
  bar.innerHTML = appBar(role);
  const main = document.getElementById('main');
  main.className = `page ${role === 'district' ? 'wide' : ''}`;
  main.innerHTML = html;
  document.title = `${(main.querySelector('h1') || {}).textContent || 'Nobody Alone'} · Nobody Alone`;
  if (key !== lastRoute) {
    lastRoute = key;
    const h1 = main.querySelector('h1');
    if (h1) h1.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  save();
}

/* ---------- input binding ---------- */

function toggleIn(arr, v, on) {
  const i = arr.indexOf(v);
  if (on && i < 0) arr.push(v);
  if (!on && i >= 0) arr.splice(i, 1);
}

function setField(el) {
  const path = el.dataset.field;
  const c = el.dataset.id ? caseById(el.dataset.id) : null;
  const v = c ? c.visit : null;
  const val = el.type === 'checkbox' ? el.checked : el.value;
  switch (path) {
    case 'add.name': state.addDraft.name = val; break;
    case 'add.rel': state.addDraft.rel = val; break;
    case 'add.place': state.addDraft.place = val; break;
    case 'add.phone': state.addDraft.phone = val.replace(/\D/g, '').slice(0, 10); break;
    case 'add.noPhone': state.addDraft.noPhone = val; render(); break;
    case 'add.needsHelp': state.addDraft.needsHelp = val; break;
    case 'book.address': state.book.address = val; state.book.errors = state.book.errors.filter((x) => x.k !== 'addr'); render(); break;
    case 'book.otherAddress': state.book.otherAddress = val; break;
    case 'book.age': state.book.age = val.replace(/\D/g, '').slice(0, 3); break;
    case 'book.needs':
      toggleIn(state.book.needs, el.value, el.checked);
      if (state.book.needs.length) state.book.errors = state.book.errors.filter((x) => x.k !== 'needs');
      break;
    case 'book.note': state.book.note = val; { const n = document.getElementById('note-count'); if (n) n.textContent = `${val.length}/200`; } break;
    case 'book.otpInput': state.book.otpInput = val.replace(/\D/g, ''); break;
    case 'ui.noteDraft': state.ui.noteDraft = val; break;
    case 'visit.callNote': v.callNote = val; break;
    case 'visit.presence': v.presence = val; render(); break;
    case 'visit.needs':
      toggleIn(v.needs, el.value, el.checked);
      if (el.value === 'none' && el.checked) v.needs = ['none'];
      else if (el.checked) v.needs = v.needs.filter((x) => x !== 'none');
      render(); break;
    case 'visit.seen': v.seen = val; break;
    case 'visit.carer.name': v.carer.name = val; break;
    case 'visit.carer.rel': v.carer.rel = val; break;
    case 'visit.carer.phone': v.carer.phone = val.replace(/\D/g, '').slice(0, 10); break;
    case 'visit.carer.agreed': v.carer.agreed = el.checked; break;
    case 'visit.next': v.next = val; break;
    case 'visit.kit': v.kit = el.checked; break;
    case 'dest': state.dest[el.dataset.id] = val; state.destError[el.dataset.id] = ''; break;
    default: break;
  }
  save();
}

document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-field]');
  if (el && el.type !== 'radio' && el.type !== 'checkbox' && el.tagName !== 'SELECT') setField(el);
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-field]');
  if (!el || !(el.type === 'radio' || el.type === 'checkbox' || el.tagName === 'SELECT')) return;
  const path = el.dataset.field, value = el.value;
  setField(el);
  // Some choices re-render the form; put focus back on the same choice.
  if (!document.body.contains(el)) {
    const again = document.querySelector(`[data-field="${path}"][value="${CSS.escape(value)}"]`) || document.querySelector(`[data-field="${path}"]`);
    if (again) again.focus();
  }
});

/* ---------- forms ---------- */

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const kind = form.dataset.form;

  if (kind === 'add') {
    const d = state.addDraft;
    d.errors = {};
    if (!d.name.trim()) d.errors.name = 'Enter a name so you can recognise this person later.';
    if (!d.rel.trim()) d.errors.rel = 'Enter how they’re related to you.';
    if (!d.noPhone && !/^[6-9]\d{9}$/.test(d.phone)) d.errors.phone = 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9, or tick “They don’t have a phone”.';
    if (Object.keys(d.errors).length) {
      render();
      const firstBad = document.querySelector('form[data-form="add"] [aria-invalid="true"]');
      if (firstBad) firstBad.focus();
      return;
    }
    if (d.noPhone) { addPerson(null); return; }
    d.status = 'loading';
    render();
    setTimeout(() => {
      if (state.addDraft.status !== 'loading') return;
      const r = lookup(state.addDraft.phone);
      if (r.kind === 'ok') r.title = `Activity confirmed ${r.time}`;
      state.addDraft.result = r;
      state.addDraft.status = 'done';
      render();
    }, 1100);
  }

  if (kind === 'book') {
    const b = state.book;
    const p = personById(b.personId);
    b.errors = [];
    if (!b.address) b.errors.push({ k: 'addr', f: 'addr-0', m: 'Choose the address for the visit.' });
    if (b.address === 'other' && !b.otherAddress.trim()) b.errors.push({ k: 'addrOther', f: 'addr-other', m: 'Enter the full address, or choose a saved one.' });
    if (!b.needs.length) b.errors.push({ k: 'needs', f: 'need-0', m: 'Choose at least one thing they might need.' });
    if (!state.verified) b.errors.push({ k: 'otp', f: 'otp-block', m: 'Verify your number.' });
    if (b.errors.length) {
      render();
      const box = document.querySelector('.errors');
      if (box) { box.setAttribute('tabindex', '-1'); box.focus(); }
      return;
    }
    const address = b.address === 'other' ? b.otherAddress.trim().replace(/\s+/g, ' ') : ADDRESSES.find((a) => a.id === b.address).text;
    const c = {
      id: newId('c'), personId: p.id, name: p.name, relation: p.relation, age: b.age || p.age || '',
      address, dist: `${(1.2 + (state.nextId % 5) * 0.9).toFixed(1)} km`,
      needs: [...b.needs], note: b.note.trim(), status: 'requested', requestedAt: tick(8),
      visit: freshVisit(), referral: null,
    };
    state.cases.push(c);
    state.book = blankBook(null);
    flash('info', 'Request sent. Each update appears here with its time and source.');
    scheduleAssignment();
    go(`#/family/case/${c.id}`);
  }

  if (kind === 'note') {
    const c = caseById(state.ui.editNote);
    if (c) c.note = state.ui.noteDraft.trim();
    state.ui.editNote = null;
    flash('info', 'Note updated. The agent sees the new note.');
    render();
  }
});

function addPerson(result) {
  const d = state.addDraft;
  const p = {
    id: newId('p'), name: d.name.trim(), relation: d.rel.trim(), place: d.place.trim(),
    phone: d.noPhone ? null : d.phone, addressId: null, age: '', needsHelp: d.needsHelp, userAdded: true,
    alert: false, disputed: false, log: [],
  };
  if (p.phone) {
    const r = result;
    p.activity = r.kind === 'ok'
      ? { kind: 'ok', time: r.time, what: r.what, source: r.source }
      : { kind: r.kind, last: '' };
    p.log.push([r.kind === 'ok' ? r.time : state.clock, r.text, r.source]);
  } else {
    p.log.push(['—', 'No phone of their own. Their status comes from doorstep checks.', 'Nobody Alone']);
  }
  state.people.push(p);
  state.addDraft = blankAdd();
  flash('info', `${esc(p.name)} added.${p.phone ? '' : ' Without a phone, a doorstep check is the way to confirm who is with them.'}`);
  go('#/family');
}

/* ---------- actions ---------- */

const visitOf = (el) => { const c = caseById(el.dataset.id); return c ? [c, c.visit] : [null, null]; };

const actions = {
  skip(e) { e.preventDefault(); document.getElementById('main').focus(); return false; },
  reset() {
    state = initialState();
    lastRoute = '';
    try { localStorage.removeItem(STORE_KEY); } catch (err) { /* ignore */ }
    go('#/family');
    toast('Demo reset.');
    return false;
  },
  focus(e, el) { e.preventDefault(); const t = document.getElementById(el.dataset.target); if (t) t.focus(); return false; },

  'alert-on'(e, el) { const p = personById(el.dataset.id); p.alert = true; p.alertAt = state.clock; toast('Alert on. We’ll notify you if their number is used.'); },
  'alert-off'(e, el) { personById(el.dataset.id).alert = false; toast('Alert turned off.'); },
  dispute(e, el) { personById(el.dataset.id).disputed = true; toast('Reported. That activity no longer counts as confirmation.'); },
  undispute(e, el) { personById(el.dataset.id).disputed = false; toast('Report undone.'); },
  'remove-person'(e, el) {
    state.people = state.people.filter((p) => p.id !== el.dataset.id);
    flash('info', 'Removed from your list.');
    go('#/family');
    return false;
  },

  'add-again'() { Object.assign(state.addDraft, { status: 'idle', result: null, errors: {} }); },
  'add-confirm'() { addPerson(state.addDraft.result); return false; },

  'otp-send'() { state.book.otp = 'sent'; state.book.otpError = ''; },
  'otp-verify'() {
    if (state.book.otpInput === DEMO_OTP) { state.verified = true; state.book.otpError = ''; state.book.errors = state.book.errors.filter((x) => x.k !== 'otp'); }
    else state.book.otpError = 'That code doesn’t match. Check the SMS and try again.';
  },
  'fill-note'() { state.book.note = 'Spare key is with the neighbour in flat 2B. Blood-pressure tablet is due at 9 am.'; },

  'note-edit'(e, el) { state.ui.editNote = el.dataset.id; state.ui.noteDraft = caseById(el.dataset.id).note; },
  'note-cancel'() { state.ui.editNote = null; },
  'cancel-ask'(e, el) { state.ui.confirmCancel = el.dataset.id; },
  'cancel-keep'() { state.ui.confirmCancel = null; },
  'cancel-confirm'(e, el) {
    state.cases = state.cases.filter((c) => c.id !== el.dataset.id);
    state.ui.confirmCancel = null;
    flash('info', `Request cancelled at ${state.clock}. No agent will visit.`);
    go('#/family');
    return false;
  },
  call(e, el) { toast(`Demo: calls to ${el.dataset.who} aren’t placed in this prototype.`); return false; },

  'agent-filter'(e, el) { state.agentFilter = el.dataset.v; },
  arrive(e, el) { const [, v] = visitOf(el); v.arrivedAt = tick(75); v.step = 2; },
  'knock-yes'(e, el) { const [, v] = visitOf(el); v.answered = 'yes'; v.step = 3; },
  'knock-no'(e, el) { const [, v] = visitOf(el); v.answered = 'no'; },
  'knock-reset'(e, el) { const [, v] = visitOf(el); v.answered = null; },
  'call-requester'(e, el) { const [, v] = visitOf(el); v.calledAt = tick(1); },
  'fill-call'(e, el) { const [c, v] = visitOf(el); v.callNote = c.note || 'Spare key is with the neighbour in flat 2B.'; },
  'call-done'(e, el) {
    const [, v] = visitOf(el);
    if (!v.callNote.trim()) { v.errors = { callNote: 'Note what the family told you, even if it was “no key”.' }; return; }
    v.errors = {};
    v.step = 3;
  },
  'fill-seen'(e, el) { const [, v] = visitOf(el); v.seen = 'In bed, alert. Mild fever. Missed the 9 am blood-pressure tablet.'; },
  'save-check'(e, el) {
    const [, v] = visitOf(el);
    v.errors = {};
    if (!v.presence) v.errors.presence = 'Choose who is inside.';
    else if (!v.needs.length) v.errors.needs = 'Choose at least one option, or “No urgent need”.';
    if (Object.keys(v.errors).length) return;
    v.checkedAt = tick(7);
    v.step = 4;
  },
  'fill-carer'(e, el) { const [, v] = visitOf(el); Object.assign(v.carer, { name: 'Sunita Sharma', rel: 'Neighbour', phone: '9830041210', agreed: true }); },
  handover(e, el) {
    const [, v] = visitOf(el);
    const k = v.carer;
    v.errors = {};
    if (!k.name.trim()) v.errors.name = 'Enter their name.';
    if (!/^[6-9]\d{9}$/.test(k.phone)) v.errors.phone = 'Enter a 10-digit mobile number.';
    if (!k.agreed) v.errors.agreed = 'Only record a handover if they agreed in person.';
    if (Object.keys(v.errors).length) return;
    k.name = k.name.trim();
    v.handoverAt = tick(3);
    v.step = 5;
  },
  complete(e, el) {
    const [c, v] = visitOf(el);
    c.status = 'completed';
    c.completedAt = tick(3);
    if (v.needs.includes('doctor')) c.referral = { status: 'waiting', createdAt: c.completedAt, facility: null };
    state.agentFilter = 'open';
    flash('ok', `Visit closed. The family can now see ${esc(v.carer.name)}’s name and number.`);
  },
  escalate(e, el) {
    const [c] = visitOf(el);
    c.status = 'escalated';
    c.escalatedAt = tick(5);
    flash('urgent', 'Escalated. The hub coordinator will call you. Don’t force entry.');
  },
  'visit-goto'(e, el) {
    const [, v] = visitOf(el);
    const n = Number(el.dataset.step);
    v.step = n;
    v.errors = {};
    if (n <= 2) { v.answered = null; v.calledAt = null; }
    if (n <= 3) v.checkedAt = null;
    if (n <= 4) v.handoverAt = null;
  },

  'ask-sen'() { state.sen = 'asked'; state.senAskedAt = tick(5); scheduleSenReply(); },
  'send-referral'(e, el) {
    const c = caseById(el.dataset.id);
    const dest = state.dest[c.id];
    if (!dest) { state.destError[c.id] = 'Choose a hospital first.'; return; }
    if (canOperate(teams()[dest]) === 'no') { state.destError[c.id] = 'That hospital can’t take emergencies right now.'; return; }
    c.referral.status = 'sent';
    c.referral.facility = dest;
    c.referral.sentAt = tick(3);
    state.destError[c.id] = '';
    toast(`Sent to 108: ${facility(dest).name}.`);
  },
  'fac-filter'(e, el) { state.facilityFilter = el.dataset.v; },
};

// After an in-place update, keep keyboard focus on the control that replaced the one pressed.
const FOCUS_NEXT = {
  'alert-on': 'alert-off', 'alert-off': 'alert-on', dispute: 'undispute', undispute: 'dispute',
  'cancel-ask': 'cancel-keep', 'cancel-keep': 'cancel-ask', 'note-edit': 'note-cancel', 'note-cancel': 'note-edit',
  'knock-no': 'call-requester', 'call-requester': 'call-done', 'knock-reset': 'knock-no',
};

function restoreFocus(act, v, id) {
  const sel = (a) => document.querySelector(`[data-act="${a}"]${v ? `[data-v="${v}"]` : ''}${id ? `[data-id="${id}"]` : ''}`) || document.querySelector(`[data-act="${a}"]${v ? `[data-v="${v}"]` : ''}`);
  if (act === 'otp-send') { const otp = document.getElementById('otp'); if (otp) return otp.focus(); }
  const invalid = document.querySelector('.step-body [aria-invalid="true"]');
  if (invalid) return invalid.focus();
  const target = sel(act) || (FOCUS_NEXT[act] && sel(FOCUS_NEXT[act]));
  if (target) return target.focus();
  const cur = document.querySelector('.step.current .step-body button, .step.current .step-body input');
  if (cur) return cur.focus();
  const h1 = document.querySelector('main h1');
  if (h1) h1.focus();
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  const result = fn(e, el);
  save();
  if (result !== false) {
    render();
    restoreFocus(el.dataset.act, el.dataset.v, el.dataset.id);
  }
});

document.addEventListener('toggle', (e) => {
  if (e.target.id === 'guide') { state.guideOpen = e.target.open; save(); }
}, true);

window.addEventListener('hashchange', render);

if (state.cases.some((c) => c.status === 'requested')) scheduleAssignment();
if (state.sen === 'asked') scheduleSenReply();
render();
