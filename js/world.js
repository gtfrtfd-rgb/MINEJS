import { WH, SEA } from './config.js';
import { noise2, noise3, fbm2, hash2 } from './noise.js';
import { AIR, GRASS, DIRT, STONE, SAND, LOG, LEAVES, WATER, BEDROCK, SNOW, GRAVEL } from './blocks.js';

export const chunks = new Map();
export const dirtyChunks = new Set();       // очередь на перестроение меша
const edits = new Map();                    // правки игрока/воды: переживают выгрузку чанка
const hooks = [];                           // подписчики на изменение блока (вода)

export function onBlockChange(fn){ hooks.push(fn); }
export const ckey = (cx, cz) => ((cx + 32768) * 65536) + (cz + 32768);

export function getBlock(wx, wy, wz){
  if(wy < 0) return BEDROCK; if(wy >= WH) return AIR;
  const c = chunks.get(ckey(wx >> 4, wz >> 4));
  return c ? c.blocks[(wy << 8) | ((wz & 15) << 4) | (wx & 15)] : AIR;
}
export function getMeta(wx, wy, wz){
  if(wy < 0 || wy >= WH) return 0;
  const c = chunks.get(ckey(wx >> 4, wz >> 4));
  return c ? c.meta[(wy << 8) | ((wz & 15) << 4) | (wx & 15)] : 0;
}
export function getHmap(wx, wz){
  const c = chunks.get(ckey(wx >> 4, wz >> 4));
  return c ? c.hmap[((wz & 15) << 4) | (wx & 15)] : 0;
}

export function terrainHeight(x, z){
  const c = fbm2(x*0.0032, z*0.0032, 4);
  const d = fbm2(x*0.02 + 133.7, z*0.02 - 71.3, 3);
  const m = fbm2(x*0.008 - 300.5, z*0.008 + 271.8, 3);
  let h = 31 + c*21 + d*6;
  const mm = Math.max(0, m - 0.08); h += mm*mm*55;
  return Math.max(4, Math.min(WH - 8, Math.floor(h)));
}
function treeAt(wx, wz){
  if(hash2(wx, wz) < 0.0085){
    const h = terrainHeight(wx, wz);
    if(h > SEA + 1 && h < 52) return h;
  }
  return -1;
}

function computeHmap(c){
  for(let lz = 0; lz < 16; lz++) for(let lx = 0; lx < 16; lx++){
    const col = (lz << 4) | lx;
    for(let y = WH - 1; y >= 0; y--){
      const id = c.blocks[(y << 8) | col];
      if(id !== AIR && id !== WATER){ c.hmap[col] = y; break; }
    }
  }
}

function genChunk(cx, cz){
  const blocks = new Uint8Array(16*16*WH), meta = new Uint8Array(16*16*WH), hmap = new Uint8Array(256);
  const ox = cx*16, oz = cz*16;
  for(let lz = 0; lz < 16; lz++) for(let lx = 0; lx < 16; lx++){
    const wx = ox + lx, wz = oz + lz;
    const h = terrainHeight(wx, wz);
    let surf, under;
    if(h < SEA - 9){ surf = noise2(wx*0.03 + 55, wz*0.03 - 77) > 0.15 ? SAND : GRAVEL; under = STONE; }
    else if(h <= SEA + 1){ surf = SAND; under = SAND; }
    else if(h >= 64){ surf = SNOW; under = STONE; }
    else if(h >= 56){ surf = STONE; under = STONE; }
    else { surf = GRASS; under = DIRT; }
    for(let y = 0; y <= h; y++){
      let id;
      if(y === 0) id = BEDROCK;
      else if(y === h) id = surf;
      else if(y > h - 3) id = under;
      else id = STONE;
      if(id !== BEDROCK && y >= 5 && y <= h - 4 && noise3(wx*0.075, y*0.1, wz*0.075) > 0.44) id = AIR;
      blocks[(y << 8) | (lz << 4) | lx] = id;
    }
    if(h < SEA) for(let y = h + 1; y <= SEA; y++){
      const i = (y << 8) | (lz << 4) | lx; blocks[i] = WATER; meta[i] = 8;
    }
  }
  // деревья, в т.ч. из соседних чанков — кроны сшиваются
  const put = (bx, by, bz, id, keep) => {
    const lx = bx - ox, lz = bz - oz;
    if(lx < 0 || lx > 15 || lz < 0 || lz > 15 || by < 1 || by >= WH) return;
    const i = (by << 8) | (lz << 4) | lx;
    if(keep && blocks[i] !== AIR) return;
    blocks[i] = id;
  };
  for(let tz = -3; tz < 19; tz++) for(let tx = -3; tx < 19; tx++){
    const wx = ox + tx, wz = oz + tz, h = treeAt(wx, wz);
    if(h < 0) continue;
    const trunkH = 4 + Math.floor(hash2(wx*7, wz*13) * 3), top = h + trunkH;
    for(let ly = top - 2; ly <= top + 1; ly++){
      const rad = ly >= top ? 1 : 2;
      for(let dx = -rad; dx <= rad; dx++) for(let dz = -rad; dz <= rad; dz++){
        if(ly === top + 1 && Math.abs(dx) + Math.abs(dz) > 1) continue;
        if(Math.abs(dx) === rad && Math.abs(dz) === rad && hash2(wx + dx*31 + ly, wz + dz*17 + ly) < 0.55) continue;
        put(wx + dx, ly, wz + dz, LEAVES, true);
      }
    }
    for(let y = h + 1; y <= top; y++) put(wx, y, wz, LOG, false);
  }
  const c = { cx, cz, blocks, meta, hmap, mesh: null, wmesh: null, hasMesh: false, dirty: false };
  computeHmap(c);
  return c;
}

export function ensureChunkData(cx, cz){
  const k = ckey(cx, cz);
  let c = chunks.get(k);
  if(!c){
    c = genChunk(cx, cz);
    const em = edits.get(k);
    if(em){ // восстанавливаем постройки после выгрузки
      for(const [i, v] of em){ c.blocks[i] = v & 255; c.meta[i] = v >>> 8; }
      computeHmap(c);
    }
    chunks.set(k, c);
  }
  return c;
}

function touch(cx, cz){
  const c = chunks.get(ckey(cx, cz));
  if(c){ c.dirty = true; dirtyChunks.add(ckey(cx, cz)); }
}

export function setBlock(wx, wy, wz, id, lvl = 0){
  if(wy < 0 || wy >= WH) return false;
  const cx = wx >> 4, cz = wz >> 4, k = ckey(cx, cz), c = chunks.get(k);
  if(!c) return false;
  const lx = wx & 15, lz = wz & 15, i = (wy << 8) | (lz << 4) | lx;
  const old = c.blocks[i], oldM = c.meta[i];
  if(old === id && oldM === lvl) return false;
  c.blocks[i] = id; c.meta[i] = lvl;

  // запоминаем правку, чтобы постройки не терялись при выгрузке чанка
  let em = edits.get(k);
  if(!em){ em = new Map(); edits.set(k, em); }
  em.set(i, id | (lvl << 8));

  // карта высот
  const col = (lz << 4) | lx;
  const solidL = id !== AIR && id !== WATER;
  if(solidL){ if(wy > c.hmap[col]) c.hmap[col] = wy; }
  else if(wy === c.hmap[col]){
    let y = wy;
    while(y > 0){ const b = c.blocks[(y << 8) | col]; if(b !== AIR && b !== WATER) break; y--; }
    c.hmap[col] = y;
  }

  c.dirty = true; dirtyChunks.add(k);
  if(lx === 0) touch(cx-1, cz); if(lx === 15) touch(cx+1, cz);
  if(lz === 0) touch(cx, cz-1); if(lz === 15) touch(cx, cz+1);
  if(lx === 0 && lz === 0) touch(cx-1, cz-1); if(lx === 15 && lz === 0) touch(cx+1, cz-1);
  if(lx === 0 && lz === 15) touch(cx-1, cz+1); if(lx === 15 && lz === 15) touch(cx+1, cz+1);

  for(const fn of hooks) fn(wx, wy, wz, id, old);
  return true;
}