import * as THREE from 'three';
import { getBlock } from './world.js';
import { DEFS, WATER } from './blocks.js';
import { sfx } from './audio.js';
import { camera } from './scene.js';

export const PW = 0.3, PH = 1.8, EYE = 1.62;
export const player = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(),
  yaw: 0, pitch: 0, onGround: false, inWater: false, headWater: false, flying: false,
  swing: 0, bobT: 0, bobA: 0, stepDist: 0
};
const solid = id => DEFS[id].solid;

function collideAxis(axis, delta){
  const p = player.pos;
  p.setComponent(axis, p.getComponent(axis) + delta);
  const minx = Math.floor(p.x - PW), maxx = Math.floor(p.x + PW - 1e-7);
  const miny = Math.floor(p.y),      maxy = Math.floor(p.y + PH - 1e-7);
  const minz = Math.floor(p.z - PW), maxz = Math.floor(p.z + PW - 1e-7);
  for(let by = miny; by <= maxy; by++) for(let bz = minz; bz <= maxz; bz++) for(let bx = minx; bx <= maxx; bx++){
    if(!solid(getBlock(bx, by, bz))) continue;
    if(axis === 0){ p.x = delta > 0 ? bx - PW - 1e-4 : bx + 1 + PW + 1e-4; player.vel.x = 0; }
    else if(axis === 1){ p.y = delta > 0 ? by - PH - 1e-4 : by + 1 + 1e-4; player.vel.y = 0; return true; }
    else { p.z = delta > 0 ? bz - PW - 1e-4 : bz + 1 + PW + 1e-4; player.vel.z = 0; }
    return true;
  }
  return false;
}

const NOKEYS = {};
let fovT = 72;

export function physics(dt, keys, active){
  const K = active ? keys : NOKEYS;
  const p = player, v = p.vel;
  const inW = p.inWater;

  const mf = ((K.KeyW || K.ArrowUp) ? 1 : 0) - ((K.KeyS || K.ArrowDown) ? 1 : 0);
  const mr = ((K.KeyD || K.ArrowRight) ? 1 : 0) - ((K.KeyA || K.ArrowLeft) ? 1 : 0);
  const sprint = (K.ShiftLeft || K.ShiftRight) && mf > 0 && !inW;
  let wx = 0, wz = 0;
  if(mf || mr){
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const rx = Math.cos(p.yaw),  rz = -Math.sin(p.yaw);
    wx = fx*mf + rx*mr; wz = fz*mf + rz*mr;
    const l = Math.hypot(wx, wz); wx /= l; wz /= l;
  }

  if(p.flying){
    const spd = (K.ShiftLeft || K.ShiftRight) && mf < 0 ? 14 : (sprint ? 18 : 11);
    v.x += (wx*spd - v.x) * Math.min(1, dt*10);
    v.z += (wz*spd - v.z) * Math.min(1, dt*10);
    const ty = (K.Space ? 9 : 0) + (K.ShiftLeft || K.ShiftRight ? -9 : 0);
    v.y += (ty - v.y) * Math.min(1, dt*10);
  } else if(inW){
    const spd = 2.4;
    v.x += (wx*spd - v.x) * Math.min(1, dt*6);
    v.z += (wz*spd - v.z) * Math.min(1, dt*6);
    v.y += (-2.2 - v.y) * Math.min(1, dt*2.5);
    // у поверхности всплываем сильнее — легче выбраться на берег
    if(K.Space){ const target = p.headWater ? 3.8 : 5.2; v.y += (target - v.y) * Math.min(1, dt*6); }
    if(K.ShiftLeft || K.ShiftRight) v.y += (-4.2 - v.y) * Math.min(1, dt*6);
  } else {
    const spd = sprint ? 7.2 : 4.4;
    v.x += (wx*spd - v.x) * Math.min(1, dt * (p.onGround ? 14 : 3.5));
    v.z += (wz*spd - v.z) * Math.min(1, dt * (p.onGround ? 14 : 3.5));
    v.y -= 26*dt; if(v.y < -42) v.y = -42;
    if(K.Space && p.onGround) v.y = 8.7;
  }

  // подшаги против туннелирования
  const mv = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt;
  const steps = Math.min(10, Math.max(1, Math.ceil(mv / 0.3)));
  const sdt = dt / steps;
  let hitWall = false;
  p.onGround = false;
  for(let s = 0; s < steps; s++){
    const down = v.y < 0;
    if(collideAxis(1, v.y*sdt) && down) p.onGround = true;
    if(collideAxis(0, v.x*sdt)) hitWall = true;
    if(collideAxis(2, v.z*sdt)) hitWall = true;
  }
  if(inW && hitWall && (K.Space || mf !== 0) && !p.flying) v.y = Math.max(v.y, 7.6);

  // вода вокруг
  const bx = Math.floor(p.x), by = Math.floor(p.y), bz = Math.floor(p.z);
  const wasIn = p.inWater;
  p.inWater = getBlock(bx, by, bz) === WATER || getBlock(bx, by+1, bz) === WATER ||
    getBlock(Math.floor(p.x - PW), by, bz) === WATER || getBlock(Math.floor(p.x + PW), by, bz) === WATER;
  p.headWater = getBlock(bx, Math.floor(p.y + EYE), bz) === WATER;
  if(!wasIn && p.inWater && Math.abs(v.y) > 5) sfx('splash', WATER);

  // шаги: звук через каждые ~1.6 блока пути по материалу под ногами
  const hs = Math.hypot(v.x, v.z);
  if(p.onGround && !inW && !p.flying && hs > 0.6){
    p.stepDist += hs * dt;
    if(p.stepDist > 1.6){
      p.stepDist = 0;
      const ground = getBlock(bx, by - 1, bz);
      if(DEFS[ground].solid) sfx('step', ground);
    }
  } else p.stepDist = 0;

  // покачивание: амплитуда плавно гаснет при остановке (раньше камера «застревала» со смещением)
  const wantBob = p.onGround && hs > 0.5 ? 1 : 0;
  p.bobA += (wantBob - p.bobA) * Math.min(1, dt*8);
  if(wantBob) p.bobT += dt * hs * 1.7;

  const tf = p.flying && sprint ? 82 : (sprint ? 78 : 72);
  fovT += (tf - fovT) * Math.min(1, dt*8);
  camera.fov = fovT; camera.updateProjectionMatrix();
  p.swing = Math.max(0, p.swing - dt*4.5);
}