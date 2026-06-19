// ---------- Date helpers (weeks start Monday) ----------
function mondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
  d.setDate(d.getDate() - day);
  return d;
}
function weekKey(date) {
  const m = mondayOf(date);
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
}
function keyToDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function addWeeks(key, n) {
  const d = keyToDate(key);
  d.setDate(d.getDate() + n * 7);
  return weekKey(d);
}
function quarterKey(date) {
  const q = Math.floor(date.getMonth() / 3) + 1;
  return `${date.getFullYear()}-Q${q}`;
}
function fmtRange(key) {
  const start = keyToDate(key);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const opts = { month: 'short', day: 'numeric' };
  return `${start.toLocaleDateString(undefined, opts)} – ${end.toLocaleDateString(undefined, opts)}`;
}

// ---------- Storage ----------
const KEY = 'weekly-todo-v1';
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; }
  catch { return {}; }
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

let state = load();
state.tasks = state.tasks || [];      // {id, text, done, week, rolled}
state.goals = state.goals || {};      // quarterKey -> text
state.pins = state.pins || {};        // weekKey -> url
state.titles = state.titles || {};    // weekKey -> title

const TODAY_KEY = weekKey(new Date());
let viewKey = TODAY_KEY;

// ---------- Rollover: incomplete tasks from past weeks move to current week ----------
function rollover() {
  let changed = false;
  for (const t of state.tasks) {
    if (!t.done && t.week < TODAY_KEY) {
      t.week = TODAY_KEY;
      t.rolled = true;
      changed = true;
    }
  }
  if (changed) save();
}
rollover();

// ---------- Elements ----------
const $ = (id) => document.getElementById(id);
const tasksEl = $('tasks');

// ---------- Render ----------
function render() {
  // Title + dates
  $('title').value = state.titles[viewKey] || '';
  $('title').placeholder = fmtRange(viewKey);
  $('daterange').textContent = fmtRange(viewKey);
  $('todayPill').innerHTML = viewKey === TODAY_KEY
    ? '<span class="today-pill">This Week</span>' : '';

  // Tasks for this week
  tasksEl.innerHTML = '';
  const weekTasks = state.tasks.filter(t => t.week === viewKey);
  for (const t of weekTasks) tasksEl.appendChild(taskRow(t));

  // Goals (per quarter)
  const qk = quarterKey(keyToDate(viewKey));
  $('goalsLabel').textContent = 'Goals · ' + qk.replace('-', ' ');
  $('goals').value = state.goals[qk] || '';

  // Pinterest
  const url = state.pins[viewKey] || '';
  $('pinUrl').value = url;
  renderPin(url);

  // Nav highlight
  $('thisBtn').classList.toggle('current', viewKey === TODAY_KEY);
}

function taskRow(t) {
  const li = document.createElement('li');
  li.className = 'task' + (t.done ? ' done' : '');

  const box = document.createElement('div');
  box.className = 'checkbox' + (t.done ? ' checked' : '');
  box.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#f7f5f2" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>';
  box.onclick = () => { t.done = !t.done; if (t.done) t.rolled = false; save(); render(); };

  const input = document.createElement('input');
  input.className = 'task-text';
  input.value = t.text;
  input.oninput = () => { t.text = input.value; save(); };

  li.appendChild(box);
  li.appendChild(input);

  if (t.rolled && !t.done) {
    const tag = document.createElement('span');
    tag.className = 'rolled';
    tag.textContent = 'rolled over';
    li.appendChild(tag);
  }

  const del = document.createElement('button');
  del.className = 'del';
  del.textContent = '×';
  del.onclick = () => { state.tasks = state.tasks.filter(x => x.id !== t.id); save(); render(); };
  li.appendChild(del);

  return li;
}

function fullUrl(url) {
  return /^https?:\/\//i.test(url) ? url : 'https://' + url;
}

function updatePinLink(url) {
  const link = $('pinLink');
  const empty = $('pinEmpty');
  if (url) {
    link.href = fullUrl(url);
    link.textContent = '📌 Open Board';
    link.style.display = 'block';
    empty.style.display = 'none';
  } else {
    link.style.display = 'none';
    empty.style.display = 'block';
  }
}

function buildPinEmbed(url) {
  const embed = $('pinEmbed');
  embed.innerHTML = '';
  if (!url) return;
  // Looks like a board: pinterest.com/<user>/<board>/
  const isBoard = /pinterest\.[a-z.]+\/[^/]+\/[^/]+/i.test(fullUrl(url));
  if (!isBoard) return;
  const a = document.createElement('a');
  a.setAttribute('data-pin-do', 'embedBoard');
  a.setAttribute('data-pin-board-width', '180');
  a.setAttribute('data-pin-scale-height', '160');
  a.setAttribute('data-pin-scale-width', '60');
  a.href = fullUrl(url);
  embed.appendChild(a);
  if (window.PinUtils && window.PinUtils.build) window.PinUtils.build();
}

function renderPin(url) {
  updatePinLink(url);
  buildPinEmbed(url);
}

// ---------- Add task ----------
function addTask(text) {
  text = text.trim();
  if (!text) return;
  state.tasks.push({
    id: Date.now() + '-' + Math.round(performance.now()),
    text, done: false, week: viewKey, rolled: false
  });
  save();
  render();
}

$('addBtn').onclick = () => {
  const v = $('addInput').value;
  if (v.trim()) { addTask(v); $('addInput').value = ''; $('addInput').focus(); }
};
$('addInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { addTask($('addInput').value); $('addInput').value = ''; }
});

// ---------- Editable fields ----------
$('title').oninput = () => { state.titles[viewKey] = $('title').value; save(); };
$('goals').oninput = () => {
  const qk = quarterKey(keyToDate(viewKey));
  state.goals[qk] = $('goals').value; save();
};
let pinDebounce;
$('pinUrl').oninput = () => {
  const v = $('pinUrl').value.trim();
  state.pins[viewKey] = v;
  save();
  updatePinLink(v);
  clearTimeout(pinDebounce);
  pinDebounce = setTimeout(() => buildPinEmbed(v), 700);
};

// ---------- Navigation ----------
$('prevBtn').onclick = () => { viewKey = addWeeks(viewKey, -1); render(); };
$('nextBtn').onclick = () => { viewKey = addWeeks(viewKey, 1); render(); };
$('thisBtn').onclick = () => { viewKey = TODAY_KEY; render(); };

render();

// ---------- Service worker (offline) ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
