import { getBlock } from './world.js';
import { AIR, WATER } from './blocks.js';

/* Voxel DDA */
export function raycast(o, d, maxD){
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const sx = d.x > 0 ? 1 : -1, sy = d.y > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
  const dx = Math.abs(1/d.x), dy = Math.abs(1/d.y), dz = Math.abs(1/d.z);
  let tx = d.x !== 0 ? (sx > 0 ? (x+1-o.x) : (o.x-x)) * dx : Infinity;
  let ty = d.y !== 0 ? (sy > 0 ? (y+1-o.y) : (o.y-y)) * dy : Infinity;
  let tz = d.z !== 0 ? (sz > 0 ? (z+1-o.z) : (o.z-z)) * dz : Infinity;
  let face = [0,0,0], t = 0;
  while(t <= maxD){
    const id = getBlock(x, y, z);
    if(id !== AIR && id !== WATER) return { x, y, z, id, face, dist: t };
    if(tx < ty && tx < tz){ x += sx; t = tx; tx += dx; face = [-sx,0,0]; }
    else if(ty < tz){ y += sy; t = ty; ty += dy; face = [0,-sy,0]; }
    else { z += sz; t = tz; tz += dz; face = [0,0,-sz]; }
  }
  return null;
}