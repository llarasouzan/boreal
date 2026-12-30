import { LAYERS, NOTES, ROWS, SCALES, STEPS, improvise, rowName } from './theory.js';
import { PRESETS, decode, encode } from './state.js';
import { Engine, renderSong } from './audio.js';
import { Aurora } from './aurora.js';
import { encodeWav } from './wav.js';

const $ = (id) => document.getElementById(id);
const STORAGE = 'boreal:musica';
const { Tooltip, Toast } = window.bootstrap;

function readStored() {
  try { return decode(localStorage.getItem(STORAGE)); } catch { return null; }
}

let song = decode(location.hash.slice(1)) ?? readStored() ?? PRESETS[0].make();
let layer = 0;
let drift = false;
const history = [];
const engine = new Engine(() => song);
const aurora = new Aurora($('aurora'));

/* ---------- Estado ---------- */

let saveTimer;
function save() {
  // Depois de editar, o link antigo não pode vencer a versão salva ao recarregar.
  if (location.hash) window.history.replaceState(null, '', location.pathname + location.search);
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(STORAGE, encode(song)); } catch { /* armazenamento bloqueado */ } }, 250);
}

function remember() {
  const snapshot = encode(song);
  if (history.at(-1) !== snapshot) history.push(snapshot);
  if (history.length > 60) history.shift();
  $('btnUndo').disabled = false;
}

function undo() {
  const last = history.pop();
  if (last) loadSong(decode(last));
  $('btnUndo').disabled = history.length === 0;
}

function loadSong(next) {
  song = next;
  engine.mix();
  renderAll();
  save();
}

function toast(message) {
  $('toast').querySelector('.toast-body').textContent = message;
  Toast.getOrCreateInstance($('toast'), { delay: 3200 }).show();
}

/* ---------- Camadas ---------- */

const tabs = LAYERS.map((info, i) => {
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'layer-tab';
  tab.id = `tab-${info.id}`;
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-controls', 'gridPanel');
  tab.style.setProperty('--tab', info.color);
  tab.innerHTML = `${info.name}<span class="mini" aria-hidden="true">${'<i></i>'.repeat(STEPS)}</span>`;
  tab.addEventListener('click', () => selectLayer(i));
  tab.addEventListener('keydown', (e) => {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!move) return;
    e.preventDefault();
    selectLayer((i + move + LAYERS.length) % LAYERS.length);
    tabs[layer].focus();
  });
  $('layers').append(tab);
  return tab;
});

function selectLayer(i) {
  layer = i;
  $('gridPanel').setAttribute('aria-labelledby', tabs[i].id);
  $('grid').style.setProperty('--layer', LAYERS[i].color);
  $('grid').style.setProperty('--glow', LAYERS[i].glow);
  renderAll();
}

/* ---------- Grade ---------- */

const pads = []; // pads[linha][passo]
const names = [];
for (let row = ROWS - 1; row >= 0; row--) {
  const name = document.createElement('span');
  name.className = 'row-name';
  name.setAttribute('aria-hidden', 'true');
  names[row] = name;
  $('grid').append(name);
  pads[row] = [];
  for (let step = 0; step < STEPS; step++) {
    const pad = document.createElement('button');
    pad.type = 'button';
    pad.className = `pad p${step < 8 ? 0 : 1}${step % 4 === 0 ? ' beat' : ''}`;
    pad.dataset.row = row;
    pad.dataset.step = step;
    pad.tabIndex = -1;
    pads[row][step] = pad;
    $('grid').append(pad);
  }
}
let focusPad = pads[ROWS - 1][0];
focusPad.tabIndex = 0;

const isOn = (row, step) => Boolean(song.grid[layer][row] & (1 << step));

function setPad(row, step, on) {
  if (isOn(row, step) === on) return;
  song.grid[layer][row] ^= 1 << step;
  pads[row][step].setAttribute('aria-pressed', on);
  renderMini(layer);
  save();
  if (on && !engine.playing) {
    engine.preview(layer, row);
    light(layer, row, step);
  }
}

let painting = null;
const padAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.pad');

$('grid').addEventListener('pointerdown', (e) => {
  const pad = e.target.closest('.pad');
  if (!pad || e.button !== 0) return;
  remember();
  const [row, step] = [Number(pad.dataset.row), Number(pad.dataset.step)];
  painting = !isOn(row, step);
  setPad(row, step, painting);
  moveFocus(pad, false);
});
addEventListener('pointermove', (e) => {
  if (painting === null) return;
  const pad = padAt(e);
  if (pad) setPad(Number(pad.dataset.row), Number(pad.dataset.step), painting);
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { painting = null; });

// detail === 0: clique vindo do teclado ou de tecnologia assistiva, sem ponteiro.
$('grid').addEventListener('click', (e) => {
  const pad = e.target.closest('.pad');
  if (!pad || e.detail !== 0) return;
  remember();
  const [row, step] = [Number(pad.dataset.row), Number(pad.dataset.step)];
  setPad(row, step, !isOn(row, step));
});

function moveFocus(pad, focus = true) {
  focusPad.tabIndex = -1;
  focusPad = pad;
  pad.tabIndex = 0;
  if (focus) {
    showPage(Number(pad.dataset.step) < 8 ? 0 : 1);
    pad.focus();
  }
}

$('grid').addEventListener('keydown', (e) => {
  const move = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key];
  const pad = e.target.closest('.pad');
  if (!move || !pad) return;
  e.preventDefault();
  const row = Math.max(0, Math.min(ROWS - 1, Number(pad.dataset.row) + move[0]));
  const step = (Number(pad.dataset.step) + move[1] + STEPS) % STEPS;
  moveFocus(pads[row][step]);
});

const pagerButtons = document.querySelectorAll('.pager button');
function showPage(page) {
  $('grid').dataset.page = page;
  pagerButtons.forEach((b) => {
    const active = Number(b.dataset.page) === page;
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', active);
  });
}
pagerButtons.forEach((b) => b.addEventListener('click', () => {
  const page = Number(b.dataset.page);
  showPage(page);
  moveFocus(pads[Number(focusPad.dataset.row)][page * 8], false);
}));

/* ---------- Desenho da interface ---------- */

function renderMini(i) {
  const any = song.grid[i].reduce((a, b) => a | b, 0);
  tabs[i].querySelectorAll('.mini i').forEach((dot, step) => dot.classList.toggle('on', Boolean(any & (1 << step))));
}

function renderAll() {
  tabs.forEach((tab, i) => {
    tab.setAttribute('aria-selected', i === layer);
    tab.tabIndex = i === layer ? 0 : -1;
    renderMini(i);
  });
  for (let row = 0; row < ROWS; row++) {
    const name = rowName(layer, row, song.root, song.scale);
    names[row].textContent = name;
    pads[row].forEach((pad, step) => {
      pad.setAttribute('aria-pressed', isOn(row, step));
      pad.setAttribute('aria-label', `${name}, linha ${row + 1}, passo ${step + 1}`);
    });
  }
  $('grid').setAttribute('aria-label', `Grade de ${LAYERS[layer].name}`);
  $('bpm').value = song.bpm;
  $('root').value = song.root;
  $('scale').value = song.scale;
  $('space').value = song.space;
  $('swing').value = song.swing;
  song.volumes.forEach((v, i) => { $(`vol-${i}`).value = v; });
  renderOutputs();
}

function renderOutputs() {
  $('bpmOut').textContent = `${song.bpm} bpm`;
  $('spaceOut').textContent = `${song.space}%`;
  $('swingOut').textContent = `${song.swing}%`;
  song.volumes.forEach((v, i) => { $(`volOut-${i}`).textContent = `${v}%`; });
}

/* ---------- Controles ---------- */

$('root').innerHTML = NOTES.map((n, i) => `<option value="${i}">${n}</option>`).join('');
$('scale').innerHTML = SCALES.map((s, i) => `<option value="${i}">${s.name}</option>`).join('');
$('volumes').innerHTML = LAYERS.map((l, i) => `
  <label class="form-label d-flex justify-content-between" for="vol-${i}"><span>${l.name}</span><output id="volOut-${i}"></output></label>
  <input type="range" class="form-range" id="vol-${i}" min="0" max="100" style="--range:${l.color}">`).join('');

function bindRange(id, write) {
  $(id).addEventListener('pointerdown', remember);
  $(id).addEventListener('input', (e) => {
    write(Number(e.target.value));
    renderOutputs();
    engine.mix();
    save();
  });
}
bindRange('bpm', (v) => { song.bpm = v; });
bindRange('space', (v) => { song.space = v; });
bindRange('swing', (v) => { song.swing = v; });
LAYERS.forEach((_, i) => bindRange(`vol-${i}`, (v) => { song.volumes[i] = v; }));

for (const key of ['root', 'scale']) {
  $(key).addEventListener('change', (e) => {
    remember();
    song[key] = Number(e.target.value);
    renderAll();
    save();
  });
}
$('drift').addEventListener('change', (e) => { drift = e.target.checked; });

PRESETS.forEach((preset) => {
  const li = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'dropdown-item';
  button.textContent = preset.name;
  button.addEventListener('click', () => {
    remember();
    loadSong(preset.make());
    play();
  });
  li.append(button);
  $('presetMenu').append(li);
});

async function play() {
  try {
    await engine.start();
  } catch {
    toast('O navegador bloqueou o som. Clique em Tocar de novo.');
  }
  renderPlay();
}
function toggle() {
  if (!engine.playing) return play();
  engine.stop();
  markStep(-1);
  renderPlay();
}
function renderPlay() {
  $('btnPlay').setAttribute('aria-pressed', engine.playing);
  $('btnPlay').innerHTML = engine.playing
    ? '<i class="bi bi-pause-fill" aria-hidden="true"></i><span>Pausar</span>'
    : '<i class="bi bi-play-fill" aria-hidden="true"></i><span>Tocar</span>';
}
$('btnPlay').addEventListener('click', toggle);

function doImprovise() {
  remember();
  loadSong({ ...song, grid: improvise() });
  play();
}
$('btnImprovise').addEventListener('click', doImprovise);
$('btnUndo').addEventListener('click', undo);
$('btnClear').addEventListener('click', () => {
  remember();
  song.grid[layer].fill(0);
  renderAll();
  save();
});

engine.onBar = () => {
  if (!drift) return;
  // Move uma nota dos sinos para uma linha vizinha.
  const lit = [];
  song.grid[0].forEach((mask, row) => { for (let s = 0; s < STEPS; s++) if (mask & (1 << s)) lit.push([row, s]); });
  if (!lit.length) return;
  const [row, step] = lit[Math.floor(Math.random() * lit.length)];
  const next = row === 0 ? 1 : row === ROWS - 1 ? row - 1 : row + (Math.random() < 0.5 ? -1 : 1);
  song.grid[0][row] &= ~(1 << step);
  song.grid[0][next] |= 1 << step;
  renderAll();
  save();
};

/* ---------- Compartilhar e exportar ---------- */

$('btnShare').addEventListener('click', async () => {
  const url = new URL(location.href);
  url.hash = encode(song);
  window.history.replaceState(null, '', url);
  try {
    await navigator.clipboard.writeText(url.href);
    toast('Link copiado. Quem abrir ouve a sua música.');
  } catch {
    toast('Não deu para copiar. O link está na barra de endereço.');
  }
});
addEventListener('hashchange', () => {
  const next = decode(location.hash.slice(1));
  if (next) { remember(); loadSong(next); }
});

$('btnExport').addEventListener('click', async (e) => {
  const button = e.currentTarget;
  button.disabled = true;
  toast('Preparando o arquivo…');
  try {
    const audio = await renderSong(structuredClone(song));
    const wav = encodeWav([audio.getChannelData(0), audio.getChannelData(1)], audio.sampleRate);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
    link.download = 'boreal.wav';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    toast('Pronto: boreal.wav, com quatro compassos.');
  } catch (error) {
    console.error(error);
    toast('Não foi possível gerar o arquivo. Tente de novo.');
  } finally {
    button.disabled = false;
  }
});

/* ---------- Céu ---------- */

function light(l, row, step) {
  aurora.hit(l, (step + 0.5) / STEPS, l === 3 ? 0.15 : row / (ROWS - 1), l === 3 ? 0.7 : 1);
  const mark = $('spectrum').children[l];
  mark.classList.add('lit');
  setTimeout(() => mark.classList.remove('lit'), 110);
}

let skyRow = null;
function playSky(e) {
  const box = $('aurora').getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
  const y = Math.max(0, Math.min(1, 1 - (e.clientY - box.top) / box.height));
  const row = Math.min(ROWS - 1, Math.floor(y * ROWS));
  const slot = `${row}:${Math.floor(x * STEPS)}`;
  if (slot === skyRow) return;
  skyRow = slot;
  engine.preview(layer, row);
  aurora.hit(layer, x, layer === 3 ? 0.15 : y, 1);
}
$('aurora').addEventListener('pointerdown', (e) => { if (e.button === 0) { skyRow = null; playSky(e); $('aurora').setPointerCapture(e.pointerId); } });
$('aurora').addEventListener('pointermove', (e) => { if (e.buttons & 1) playSky(e); });

function toggleImmersive(force) {
  const on = document.body.classList.toggle('immersive', force);
  const button = $('btnImmersive');
  button.setAttribute('aria-pressed', on);
  button.querySelector('i').className = `bi ${on ? 'bi-fullscreen-exit' : 'bi-arrows-fullscreen'}`;
  if (on) scrollTo(0, 0);
}
$('btnImmersive').addEventListener('click', () => toggleImmersive());

/* ---------- Teclado ---------- */

addEventListener('keydown', (e) => {
  if (document.querySelector('.modal.show, .offcanvas.show')) return;
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('select')) return;
  if (e.code === 'Space') {
    // Nos outros botões, Espaço continua acionando o próprio botão.
    if (e.target.matches('button:not(.pad), a')) return;
    e.preventDefault();
    if (!e.repeat) toggle();
  } else if (e.key >= '1' && e.key <= '4') selectLayer(Number(e.key) - 1);
  else if (e.key.toLowerCase() === 'i') doImprovise();
  else if (e.key.toLowerCase() === 'f') toggleImmersive();
  else if (e.key === 'Escape') toggleImmersive(false);
});
// Impede que soltar Espaço também "clique" na célula focada.
$('grid').addEventListener('keyup', (e) => { if (e.code === 'Space') e.preventDefault(); });

/* ---------- Espectro ---------- */

$('spectrum').innerHTML = LAYERS.map((l) => `<span style="left:${((l.nm - 380) / (700 - 380)) * 100}%"></span>`).join('');
$('emissions').innerHTML = LAYERS.toSorted((a, b) => a.nm - b.nm).map((l) => `<div><dt>${l.name}</dt><dd>${l.label}</dd><dd>${l.gas}</dd></div>`).join('');

/* ---------- Laço de animação ---------- */

let marked = -1;
function markStep(step) {
  for (let row = 0; row < ROWS; row++) {
    if (marked >= 0) pads[row][marked].classList.remove('now');
    if (step >= 0) pads[row][step].classList.add('now');
  }
  marked = step;
}

let skyVisible = true;
new IntersectionObserver(([entry]) => { skyVisible = entry.isIntersecting; }).observe($('sky'));

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (engine.playing) {
    for (const event of engine.due()) {
      markStep(event.step);
      for (const [l, row] of event.notes) light(l, row, event.step);
    }
  }
  if (skyVisible) aurora.frame(dt);
  requestAnimationFrame(loop);
}

document.querySelectorAll('[data-bs-toggle="tooltip"]').forEach((el) => new Tooltip(el, { trigger: 'hover', placement: 'bottom' }));
selectLayer(0);
requestAnimationFrame(loop);
