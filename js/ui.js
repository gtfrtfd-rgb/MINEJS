import { DEFS, T, GRASS, DIRT, STONE, COBBLE, PLANKS, LOG, LEAVES, SAND, GRAVEL, SNOW, GLASS, WATER, BEDROCK } from './blocks.js';
import { shadeTile } from './atlas.js';
import { renderer, setHandBlock } from './scene.js';
import { initAudio } from './audio.js';
import { settings } from './config.js';
import { player } from './player.js';
import { scanArea } from './streaming.js';

/* Изометрическая иконка блока */
function blockIcon(id, size = 48){
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
  const k = size/48, d = DEFS[id];
  c.setTransform(k, 0.5*k, -k, 0.5*k, 24*k, 10*k); c.drawImage(shadeTile(d.tiles[0], 1), 0, 0);
  c.setTransform(k, 0.5*k, 0, k, 8*k, 18*k);       c.drawImage(shadeTile(d.tiles[2], 0.72), 0, 0);
  c.setTransform(k, -0.5*k, 0, k, 24*k, 26*k);     c.drawImage(shadeTile(d.tiles[2], 0.55), 0, 0);
  c.setTransform(1, 0, 0, 1, 0, 0);
  return cv;
}

/* Хотбар */
export const hotbarItems = [GRASS, DIRT, STONE, SAND, LOG, PLANKS, LEAVES, GLASS, COBBLE];
export let slot = 0;
export const currentBlock = () => hotbarItems[slot];

const hotbarEl = document.getElementById('hotbar');
const tipEl = document.getElementById('tip');
let tipTimer = null;

export function buildHotbar(){
  hotbarEl.innerHTML = '';
  hotbarItems.forEach((id, i) => {
    const s = document.createElement('div'); s.className = 'slot' + (i === slot ? ' sel' : '');
    const n = document.createElement('div'); n.className = 'num'; n.textContent = i + 1;
    s.appendChild(blockIcon(id)); s.appendChild(n);
    s.addEventListener('click', () => selectSlot(i));
    hotbarEl.appendChild(s);
  });
}
export function selectSlot(i){
  slot = (i + 9) % 9;
  [...hotbarEl.children].forEach((s, j) => s.classList.toggle('sel', j === slot));
  setHandBlock(hotbarItems[slot]);
  tipEl.textContent = DEFS[hotbarItems[slot]].name;
  tipEl.style.opacity = 1;
  clearTimeout(tipTimer); tipTimer = setTimeout(() => tipEl.style.opacity = 0, 1400);
}

/* Инвентарь */
const INV_ITEMS = [GRASS, DIRT, STONE, COBBLE, PLANKS, LOG, LEAVES, SAND, GRAVEL, SNOW, GLASS, WATER, BEDROCK];
const invEl = document.getElementById('inv'), invGrid = document.getElementById('invgrid');
INV_ITEMS.forEach(id => {
  const s = document.createElement('div'); s.className = 'islot'; s.title = DEFS[id].name;
  s.appendChild(blockIcon(id, 44));
  s.addEventListener('click', () => { hotbarItems[slot] = id; buildHotbar(); selectSlot(slot); });
  invGrid.appendChild(s);
});

export let invOpen = false;
export function toggleInv(force){
  const open = force !== undefined ? force : !invOpen;
  if(open === invOpen) return;
  invOpen = open;
  invEl.style.display = open ? 'block' : 'none';
  if(open) document.exitPointerLock();
  else {
    requestLock();
    setTimeout(() => {
      if(document.pointerLockElement !== renderer.domElement && playing && !invOpen) showMenu(true);
    }, 250);
  }
}

/* Меню / пауза */
const menuEl = document.getElementById('menu');
const mainPanel = document.getElementById('menu-main');
const settingsPanel = document.getElementById('menu-settings');
const titleEl = document.getElementById('titletext');
const subtitleEl = document.getElementById('subtitle');
const splashEl = document.getElementById('splash');
const playBtn = document.getElementById('playbtn');
const rangeEl = document.getElementById('rd-range');
const rdValueEl = document.getElementById('rd-value');

const SPLASHES = ['Бесконечный мир!', 'Кубики!', '100% JavaScript!', 'Осторожно, вода!',
  'Теперь со звуком шагов!', 'Смотри, горизонт!'];
const RD_KEY = 'minejs.rd';
/* Дальность прорисовки хранится между запусками */
try {
  const saved = parseInt(localStorage.getItem(RD_KEY), 10);
  if(Number.isFinite(saved)) settings.RD = Math.max(settings.RD_MIN, Math.min(settings.RD_MAX, saved));
} catch { /* localStorage может быть недоступен */ }

rangeEl.min = settings.RD_MIN;
rangeEl.max = settings.RD_MAX;
rangeEl.value = settings.RD;
rdValueEl.textContent = settings.RD;

menuEl.style.backgroundImage = `url(${shadeTile(T.dirt, 0.32).toDataURL()})`;
export let playing = false;
export let settingsOpen = false;

function setSettingsOpen(open){
  settingsOpen = open;
  mainPanel.style.display = open ? 'none' : 'flex';
  settingsPanel.style.display = open ? 'flex' : 'none';
  if(open){
    rangeEl.value = settings.RD;
    rdValueEl.textContent = settings.RD;
    rangeEl.focus();
  }
}
export function closeSettings(){ if(settingsOpen) setSettingsOpen(false); }

document.getElementById('settingsbtn').addEventListener('click', () => setSettingsOpen(true));
document.getElementById('settingsback').addEventListener('click', () => setSettingsOpen(false));
rangeEl.addEventListener('input', () => {
  const v = Math.max(settings.RD_MIN, Math.min(settings.RD_MAX, parseInt(rangeEl.value, 10) || settings.RD));
  settings.RD = v;
  rdValueEl.textContent = v;
  try { localStorage.setItem(RD_KEY, String(v)); } catch { /* ignore */ }
  scanArea(player.pos.x, player.pos.z); // сразу применяем новую дальность
});

/* Захват курсора не должен ронять игру: при отказе возвращаем меню паузы */
function lockFailed(){
  if(playing && !invOpen && document.pointerLockElement !== renderer.domElement) showMenu(true);
}
export function requestLock(){
  try {
    const req = renderer.domElement.requestPointerLock();
    if(req && typeof req.catch === 'function') req.catch(lockFailed);
  } catch {
    lockFailed();
  }
}

export function showMenu(pause){
  menuEl.style.display = 'grid';
  menuEl.classList.toggle('paused', pause);
  titleEl.textContent = pause ? 'ПАУЗА' : 'MINEJS';
  subtitleEl.textContent = pause ? 'Игра приостановлена' : 'Клон Minecraft на чистом JavaScript + Three.js';
  playBtn.textContent = pause ? 'Продолжить' : 'Играть';
  splashEl.textContent = SPLASHES[(Math.random() * SPLASHES.length) | 0];
  setSettingsOpen(false);
  document.getElementById('cross').style.display = 'none';
  hotbarEl.style.display = 'none';
}
playBtn.addEventListener('click', () => {
  initAudio(); playing = true; menuEl.style.display = 'none';
  setSettingsOpen(false);
  requestLock();
});
/* Продолжить игру из паузы (ESC или кнопка) */
export function resume(){
  if(settingsOpen){ setSettingsOpen(false); return; }
  if(!playing) return;
  initAudio();
  menuEl.style.display = 'none';
  requestLock();
}

/* Реакция на захват/освобождение курсора.
   Исправлено: хотбар раньше никогда не показывался (display:none навсегда). */
export function onLockChange(locked){
  document.getElementById('cross').style.display = locked ? 'block' : 'none';
  hotbarEl.style.display = (locked || invOpen) ? 'flex' : 'none';
  if(locked){ menuEl.style.display = 'none'; setSettingsOpen(false); }
  else if(playing && !invOpen) showMenu(true);
}

/* Подводный оверлей и отладка */
const uwEl = document.getElementById('uw');
export function setUnderwater(on){ uwEl.style.display = on ? 'block' : 'none'; }

const dbgEl = document.getElementById('dbg');
export function toggleDebug(){ dbgEl.style.display = dbgEl.style.display === 'block' ? 'none' : 'block'; }
export const debugOn = () => dbgEl.style.display === 'block';
export function updateDebug(html){ dbgEl.innerHTML = html; }