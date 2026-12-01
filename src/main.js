import './style.css';
import { load, save } from './store.js';

const $ = (sel, el = document) => el.querySelector(sel);

/* ---------------------------------------------------------- dates */
// Dates are plain local "YYYY-MM-DD" strings, so they sort and compare as text.
const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return fmt(d);
};
const todayStr = () => fmt(new Date());
const niceDate = (s, withYear = false) =>
  parse(s).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  });

/* ---------------------------------------------------------- state */
const state = {
  habits: load(),
  tab: 'active',
  menu: null, // id of the habit whose options are open
  open: new Set(), // expanded habits; empty on load, so everything starts collapsed
  today: todayStr(),
};

const persist = () => save(state.habits);
const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* ---------------------------------------------------------- derived */
// h.done[date]: absent = unknown, true = done, false = not done, number = done with a value
const dayList = (h) => Array.from({ length: h.days }, (_, i) => addDays(h.start, i));
const endDate = (h) => addDays(h.start, h.days - 1);
const lastDay = (h) => (h.endedOn && h.endedOn < endDate(h) ? h.endedOn : endDate(h));
const isOver = (h) => Boolean(h.endedOn) || state.today > endDate(h);

const isDone = (v) => v === true || typeof v === 'number';
const fmtNum = (n) => String(Math.round(n * 100) / 100);
const unitText = (h) => (h.unit ? ` ${h.unit}` : '');

function stats(h) {
  const t = state.today;
  const days = dayList(h);
  const last = lastDay(h);
  const done = days.filter((d) => isDone(h.done[d])).length;
  const notDone = days.filter((d) => h.done[d] === false).length;
  const unknown = days.filter((d) => d <= t && d <= last && h.done[d] === undefined).length;
  const total = days.reduce((s, d) => (typeof h.done[d] === 'number' ? s + h.done[d] : s), 0);
  const dayNo = days.indexOf(t) + 1; // 0 when the habit hasn't started yet
  return { done, notDone, unknown, total, dayNo, pct: Math.round((done / h.days) * 100) };
}

/* ---------------------------------------------------------- templates */
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

function cellHTML(h, d, i, readonly) {
  const t = state.today;
  const last = lastDay(h);
  const v = h.done[d];
  const st = v === undefined ? 'unknown' : v === false ? 'no' : 'done';
  const cls = ['cell'];
  if (st === 'done') cls.push('done');
  else if (d > t || d > last) cls.push('future');
  else cls.push(st);
  if (typeof v === 'number') cls.push('num');
  if (d === t && !readonly) cls.push('today');
  const disabled = readonly || d > t;
  const label = {
    unknown: 'not logged',
    no: 'not done',
    done: typeof v === 'number' ? fmtNum(v) + unitText(h) : 'done',
  }[st];
  const content = st === 'done' ? (typeof v === 'number' ? fmtNum(v) : CHECK) : i + 1;
  return `<button class="${cls.join(' ')}" data-day="${d}"
    aria-label="Day ${i + 1}, ${niceDate(d)}, ${label}" ${disabled ? 'disabled' : ''}>${content}</button>`;
}

const gridHTML = (h, readonly) =>
  dayList(h)
    .map((d, i) => cellHTML(h, d, i, readonly))
    .join('');

function metaText(h) {
  const s = stats(h);
  if (!s.dayNo) return `Starts ${niceDate(h.start)}, runs ${h.days} days`;
  const total = h.type === 'number' ? `, total ${fmtNum(s.total)}${unitText(h)}` : '';
  return `Day ${s.dayNo} of ${h.days}, ${s.done} done${total}`;
}

const CHEVRON = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

const titleHTML = (h, expanded) =>
  `<h2><button class="head-toggle" data-act="toggle" aria-expanded="${expanded}">
     <span class="name">${esc(h.name)}</span>${CHEVRON}
   </button></h2>`;

function activeCard(h) {
  const expanded = state.open.has(h.id);
  const menuOpen = state.menu === h.id;
  const s = stats(h);

  if (!expanded) {
    return `
  <article class="card collapsed" data-id="${h.id}">
   <header class="card-head">
      <div class="head-main">
        ${titleHTML(h, false)}
        <p class="meta">${metaText(h)}</p>
      </div>
      <button class="icon-btn small" data-act="menu" aria-label="Options" aria-expanded="${menuOpen}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg>
      </button>
    </header>
    <div class="bar"><i style="width:${s.pct}%"></i></div>
    </article>`;
  }

  return `
  <article class="card" data-id="${h.id}">
    <header class="card-head">
      <div class="head-main">
        ${titleHTML(h, true)}
        <p class="meta">${metaText(h)}</p>
      </div>
      <button class="icon-btn small" data-act="menu" aria-label="Options" aria-expanded="${menuOpen}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg>
      </button>
    </header>
    <div class="bar"><i style="width:${s.pct}%"></i></div>
    <div class="grid">${gridHTML(h, false)}</div>
    ${
      menuOpen
        ? `<div class="menu">
             <button data-act="end">End and move to history</button>
             <button data-act="delete" class="danger">Delete</button>
           </div>`
        : ''
    }
  </article>`;
}

function historyCard(h) {
  const expanded = state.open.has(h.id);
  const s = stats(h);
  const complete = s.done === h.days;
  const badge = `<span class="badge ${complete ? 'ok' : ''}">${complete ? 'Completed' : 'Incomplete'}</span>`;
  if (!expanded) {
    return `
  <article class="card collapsed" data-id="${h.id}">
    <header class="card-head">${titleHTML(h, false)}${badge}</header>
  </article>`;
  }
  return `
  <article class="card" data-id="${h.id}">
    <header class="card-head">
      <div class="head-main">
        ${titleHTML(h, true)}
        <p class="meta">${niceDate(h.start, true)} to ${niceDate(lastDay(h), true)}</p>
      </div>
      ${badge}
    </header>
    <p class="stats">
      <span><b>${s.done}</b> done</span>
      <span><b>${s.notDone}</b> not done</span>
      <span><b>${s.unknown}</b> unknown</span>
      <span><b>${s.pct}%</b> of ${h.days} days</span>
      ${h.type === 'number' ? `<span><b>${fmtNum(s.total)}</b>${esc(unitText(h))} total</span>` : ''}
    </p>
    <div class="grid mini">${gridHTML(h, true)}</div>
    <div class="foot"><button class="link danger" data-act="delete">Delete</button></div>
  </article>`;
}

const cardHTML = (h) => (isOver(h) ? historyCard(h) : activeCard(h));

/* ---------------------------------------------------------- render */
const listEl = $('#list');

function render() {
  state.today = todayStr();
  const active = state.habits.filter((h) => !isOver(h));
  const history = state.habits
    .filter(isOver)
    .sort((a, b) => lastDay(b).localeCompare(lastDay(a)));

  $('#date').textContent = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  $('#count-active').textContent = active.length ? active.length : '';
  $('#count-history').textContent = history.length ? history.length : '';

  document.querySelectorAll('.tabs [role=tab]').forEach((b) =>
    b.setAttribute('aria-selected', String(b.dataset.tab === state.tab))
  );
  $('#fab').hidden = state.tab !== 'active';

  if (state.tab === 'active') {
    listEl.innerHTML = active.length
      ? active.map(activeCard).join('')
      : `<div class="empty"><h2>Nothing to track yet</h2><p>Tap the + button to add your first habit.</p></div>`;
  } else {
    listEl.innerHTML = history.length
      ? history.map(historyCard).join('')
      : `<div class="empty"><h2>No history yet</h2><p>Habits move here when their last day has passed.</p></div>`;
  }
}

/* ---------------------------------------------------------- interactions */
listEl.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  const card = e.target.closest('.card');
  if (!btn || !card) return;
  const h = state.habits.find((x) => x.id === card.dataset.id);
  if (!h) return;

  // Day cells. Check habits cycle unknown -> done -> not done -> unknown.
  // Number habits open a sheet so the value can be entered or edited.
  if (btn.dataset.day) {
    const d = btn.dataset.day;
    if (h.type === 'number') return openValue(h, d);
    const v = h.done[d];
    if (v === undefined) {
      h.done[d] = true;
      navigator.vibrate?.(12);
    } else if (isDone(v)) h.done[d] = false;
    else delete h.done[d];
    persist();
    patchCell(h, d);
    return;
  }

  switch (btn.dataset.act) {
    case 'toggle':
      if (state.open.has(h.id)) {
        state.open.delete(h.id);
        if (state.menu === h.id) state.menu = null;
      } else {
        state.open.add(h.id);
      }
      card.outerHTML = cardHTML(h);
      break;
    case 'menu':
      state.menu = state.menu === h.id ? null : h.id;
      render();
      break;
    case 'end':
      if (confirm(`End "${h.name}" now and move it to history?`)) {
        h.endedOn = state.today;
        state.menu = null;
        persist();
        render();
        toast('Moved to history');
      }
      break;
    case 'delete':
      if (confirm(`Delete "${h.name}"? This can't be undone.`)) {
        state.habits = state.habits.filter((x) => x.id !== h.id);
        state.menu = null;
        persist();
        render();
      }
      break;
  }
});

document.querySelector('.tabs').addEventListener('click', (e) => {
  const tab = e.target.closest('[data-tab]');
  if (!tab) return;
  state.tab = tab.dataset.tab;
  state.menu = null;
  render();
});

/* ---------------------------------------------------------- cell patching + number sheet */
function patchCell(h, d) {
  const card = listEl.querySelector(`.card[data-id="${h.id}"]`);
  if (!card) return;
  const i = dayList(h).indexOf(d);
  $(`[data-day="${d}"]`, card).outerHTML = cellHTML(h, d, i, false);
  $('.meta', card).textContent = metaText(h);
  $('.bar i', card).style.width = `${stats(h).pct}%`;
}

const valueDialog = $('#value-dialog');
const valueInput = $('#v-input');
let valueCtx = null;

function openValue(h, d) {
  valueCtx = { id: h.id, d };
  const cur = h.done[d];
  $('#v-title').textContent = h.name;
  $('#v-day').textContent = niceDate(d, true);
  $('#v-label').textContent = h.unit ? `How many (${h.unit})` : 'How many';
  valueInput.value = typeof cur === 'number' ? cur : '';
  valueDialog.showModal();
  valueInput.focus();
}

function applyValue(kind) {
  const h = state.habits.find((x) => x.id === valueCtx?.id);
  if (!h) return;
  const { d } = valueCtx;
  if (kind === 'save') {
    const n = parseFloat(valueInput.value);
    if (!Number.isFinite(n) || n < 0) return toast('Enter a number');
    h.done[d] = n;
    navigator.vibrate?.(12);
  } else if (kind === 'no') h.done[d] = false;
  else delete h.done[d];
  persist();
  patchCell(h, d);
  valueDialog.close();
}
$('#v-save').addEventListener('click', () => applyValue('save'));
$('#v-no').addEventListener('click', () => applyValue('no'));
$('#v-unknown').addEventListener('click', () => applyValue('unknown'));
valueInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') applyValue('save');
});

/* ---------------------------------------------------------- add habit */
const addDialog = $('#add-dialog');
const nameInput = $('#h-name');
const startInput = $('#h-start');
const daysInput = $('#h-days');
const chips = $('#chips');
const typeChips = $('#type-chips');
const unitRow = $('#unit-row');
const unitInput = $('#h-unit');
let newType = 'check';

function syncChips() {
  chips.querySelectorAll('button').forEach((b) =>
    b.classList.toggle('on', b.dataset.days === daysInput.value)
  );
}

function syncType() {
  typeChips.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.type === newType));
  unitRow.hidden = newType !== 'number';
}

$('#fab').addEventListener('click', () => {
  nameInput.value = '';
  startInput.value = todayStr();
  daysInput.value = 21;
  newType = 'check';
  unitInput.value = '';
  syncChips();
  syncType();
  addDialog.showModal();
  nameInput.focus();
});

chips.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  daysInput.value = b.dataset.days;
  syncChips();
});
daysInput.addEventListener('input', syncChips);

typeChips.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  newType = b.dataset.type;
  syncType();
});

$('#add-form').addEventListener('submit', () => {
  const name = nameInput.value.trim();
  const days = Math.min(365, Math.max(1, parseInt(daysInput.value, 10) || 21));
  if (!name || !startInput.value) return;
  const id = uid();
  state.open.add(id); // a habit you just added opens expanded
  state.habits.push({
    id,
    name,
    type: newType,
    unit: newType === 'number' ? unitInput.value.trim().slice(0, 20) : '',
    start: startInput.value,
    days,
    done: {},
    endedOn: null,
    createdAt: Date.now(),
  });
  persist();
  state.tab = 'active';
  render();
});

/* ---------------------------------------------------------- export / import */
const dataDialog = $('#data-dialog');
$('#open-data').addEventListener('click', () => dataDialog.showModal());

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function sanitize(list) {
  if (!Array.isArray(list)) throw new Error('Not a habit list');
  return list
    .filter(
      (h) =>
        h &&
        typeof h.name === 'string' &&
        h.name.trim() &&
        DATE_RE.test(h.start) &&
        Number.isInteger(h.days) &&
        h.days > 0 &&
        h.days <= 3650
    )
    .map((h) => ({
      id: String(h.id || uid()),
      name: h.name.trim().slice(0, 60),
      type: h.type === 'number' ? 'number' : 'check',
      unit: typeof h.unit === 'string' ? h.unit.slice(0, 20) : '',
      start: h.start,
      days: h.days,
      done: Object.fromEntries(
        Object.keys(h.done || {})
          .filter(
            (k) =>
              DATE_RE.test(k) &&
              (h.done[k] === true || h.done[k] === false || Number.isFinite(h.done[k]))
          )
          .map((k) => [k, h.done[k]])
      ),
      endedOn: DATE_RE.test(h.endedOn) ? h.endedOn : null,
      createdAt: Number(h.createdAt) || Date.now(),
    }));
}

$('#export').addEventListener('click', () => {
  const payload = {
    app: 'habit-tracker',
    version: 1,
    exportedAt: new Date().toISOString(),
    habits: state.habits,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `habits-${todayStr()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Exported');
});

$('#import-file').addEventListener('change', async (e) => {
  const input = e.target;
  const file = input.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const habits = sanitize(data.habits ?? data);
    if (!confirm(`Replace your current habits with the ${habits.length} from this file?`)) return;
    state.habits = habits;
    state.menu = null;
    persist();
    render();
    dataDialog.close();
    toast('Imported');
  } catch {
    toast("That file isn't a valid habit export");
  } finally {
    input.value = '';
  }
});

/* ---------------------------------------------------------- dialogs + toast */
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
  // tap on the dimmed backdrop closes the sheet
  if (e.target instanceof HTMLDialogElement) e.target.close();
});

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ---------------------------------------------------------- day rollover */
const checkRollover = () => {
  if (todayStr() !== state.today) render();
};
document.addEventListener('visibilitychange', () => !document.hidden && checkRollover());
setInterval(checkRollover, 60_000);

/* ---------------------------------------------------------- go */
render();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
