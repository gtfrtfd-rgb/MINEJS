import * as THREE from 'three';
import { scene } from './scene.js';
import { tileAvg } from './atlas.js';
import { DEFS } from './blocks.js';
import { getBlock } from './world.js';

const PMAX = 400;
const pPos = new Float32Array(PMAX*3), pCol = new Float32Array(PMAX*3);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
pGeo.setDrawRange(0, 0);
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true }));
points.frustumCulled = false; scene.add(points);
const parts = [];

export function spawnParticles(id, bx, by, bz){
  const col = tileAvg[DEFS[id].tiles[2]];
  for(let i = 0; i < 14; i++){
    if(parts.length >= PMAX) parts.shift();
    const f = 0.7 + Math.random()*0.5;
    parts.push({
      x: bx + 0.2 + Math.random()*0.6, y: by + 0.2 + Math.random()*0.6, z: bz + 0.2 + Math.random()*0.6,
      vx: (Math.random()-0.5)*3.5, vy: Math.random()*4 + 1.5, vz: (Math.random()-0.5)*3.5,
      life: 0.35 + Math.random()*0.4, r: col[0]*f, g: col[1]*f, b: col[2]*f
    });
  }
}

export function updateParticles(dt){
  let n = 0;
  const drag = Math.max(0, 1 - 2.5*dt);
  for(let i = parts.length - 1; i >= 0; i--){
    const p = parts[i];
    p.life -= dt;
    if(p.life <= 0){ parts.splice(i, 1); continue; }
    p.vy -= 20*dt;
    p.vx *= drag; p.vz *= drag;
    const ny = p.y + p.vy*dt;
    if(p.vy < 0 && DEFS[getBlock(Math.floor(p.x), Math.floor(ny), Math.floor(p.z))].solid){
      p.vy = 0; p.vx *= 0.5; p.vz *= 0.5;
    } else p.y = ny;
    // горизонтальные коллизии — частицы больше не пролетают сквозь стены
    const nx = p.x + p.vx*dt;
    if(DEFS[getBlock(Math.floor(nx), Math.floor(p.y), Math.floor(p.z))].solid) p.vx = 0; else p.x = nx;
    const nz = p.z + p.vz*dt;
    if(DEFS[getBlock(Math.floor(p.x), Math.floor(p.y), Math.floor(nz))].solid) p.vz = 0; else p.z = nz;
    pPos[n*3] = p.x; pPos[n*3+1] = p.y; pPos[n*3+2] = p.z;
    pCol[n*3] = p.r; pCol[n*3+1] = p.g; pCol[n*3+2] = p.b; n++;
  }
  pGeo.setDrawRange(0, n);
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.color.needsUpdate = true;
}