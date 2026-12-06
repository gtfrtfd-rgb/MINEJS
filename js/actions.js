import * as THREE from 'three';
import { camera } from './scene.js';
import { raycast } from './raycast.js';
import { getBlock, setBlock } from './world.js';
import { AIR, WATER, BEDROCK } from './blocks.js';
import { WH } from './config.js';
import { player, PW, PH } from './player.js';
import { spawnParticles } from './fx.js';
import { sfx } from './audio.js';
import { currentBlock } from './ui.js';

const _dir = new THREE.Vector3();

export function tryBreak(){
  const hit = raycast(camera.position, camera.getWorldDirection(_dir), 6);
  if(!hit || hit.id === BEDROCK) return;
  setBlock(hit.x, hit.y, hit.z, AIR);
  spawnParticles(hit.id, hit.x, hit.y, hit.z);
  sfx('dig', hit.id);
  player.swing = 1;
}

export function tryPlace(){
  const hit = raycast(camera.position, camera.getWorldDirection(_dir), 6);
  if(!hit) return;
  const tx = hit.x + hit.face[0], ty = hit.y + hit.face[1], tz = hit.z + hit.face[2];
  if(ty < 0 || ty >= WH) return;
  const cur = getBlock(tx, ty, tz);
  if(cur !== AIR && cur !== WATER) return;
  const id = currentBlock();
  if(id !== WATER){ // не ставить внутрь игрока
    const p = player.pos;
    if(tx < p.x + PW && tx + 1 > p.x - PW && ty < p.y + PH && ty + 1 > p.y && tz < p.z + PW && tz + 1 > p.z - PW) return;
  }
  if(setBlock(tx, ty, tz, id, id === WATER ? 8 : 0)){ sfx('place', id); player.swing = 1; }
}