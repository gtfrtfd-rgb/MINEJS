import { renderer } from './scene.js';
import * as ui from './ui.js';
import { player } from './player.js';
import { tryBreak, tryPlace } from './actions.js';
import { settings } from './config.js';
import { scanArea } from './streaming.js';

export const keys = {};
export let locked = false;
export const act = { breaking: false, placing: false, lastAct: 0 };

addEventListener('keydown', e => {
  if(e.code === 'Space') e.preventDefault();
  if(e.repeat) return;
  keys[e.code] = true;
  if(!ui.playing) return;
  // в паузе и меню горячие клавиши игры не работают
  if(e.code === 'KeyE' && (locked || ui.invOpen)){ ui.toggleInv(); return; }
  if(e.code === 'Escape' && ui.invOpen){ ui.toggleInv(false); return; }
  if(!locked) return;
  if(e.code === 'KeyF'){ player.flying = !player.flying; player.vel.y = 0; }
  if(e.code === 'F3'){ e.preventDefault(); ui.toggleDebug(); }
  if(e.code === 'BracketLeft'){ settings.RD = Math.max(settings.RD_MIN, settings.RD - 1); scanArea(player.pos.x, player.pos.z); }
  if(e.code === 'BracketRight'){ settings.RD = Math.min(settings.RD_MAX, settings.RD + 1); scanArea(player.pos.x, player.pos.z); }
  if(/^Digit[1-9]$/.test(e.code)) ui.selectSlot(+e.code[5] - 1);
});
addEventListener('keyup', e => keys[e.code] = false);
// сброс залипших клавиш при потере фокуса (alt-tab и т.п.)
addEventListener('blur', () => {
  for(const k in keys) delete keys[k];
  act.breaking = act.placing = false;
});

document.addEventListener('mousemove', e => {
  if(!locked) return;
  player.yaw -= e.movementX * 0.0022;
  player.pitch = Math.max(-1.56, Math.min(1.56, player.pitch - e.movementY * 0.0022));
});

renderer.domElement.addEventListener('mousedown', e => {
  if(!locked || ui.invOpen) return;
  if(e.button === 0){ act.breaking = true; tryBreak(); act.lastAct = performance.now(); }
  if(e.button === 2){ act.placing = true; tryPlace(); act.lastAct = performance.now(); }
});
addEventListener('mouseup', e => {
  if(e.button === 0) act.breaking = false;
  if(e.button === 2) act.placing = false;
});
addEventListener('wheel', e => { if(locked && !ui.invOpen) ui.selectSlot(ui.slot + (e.deltaY > 0 ? 1 : -1)); });
addEventListener('contextmenu', e => e.preventDefault());

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === renderer.domElement;
  ui.onLockChange(locked);
  if(!locked){
    act.breaking = act.placing = false;
    for(const k in keys) delete keys[k];
  }
});
renderer.domElement.addEventListener('click', () => {
  if(ui.playing && !locked && !ui.invOpen) ui.requestLock();
});