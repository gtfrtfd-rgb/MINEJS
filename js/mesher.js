import * as THREE from 'three';
import { WH, SEA, CAVE, AOF } from './config.js';
import { DEFS, AIR, WATER, GLASS, BEDROCK, T } from './blocks.js';
import { ensureChunkData } from './world.js';
import { tileRect } from './atlas.js';
import { scene, matOpaque, matWater } from './scene.js';

const FACES = [
  {dir:[-1,0,0],axis:0,a1:1,a2:2,corners:[{pos:[0,1,0],uv:[0,1]},{pos:[0,0,0],uv:[0,0]},{pos:[0,1,1],uv:[1,1]},{pos:[0,0,1],uv:[1,0]}]},
  {dir:[1,0,0], axis:0,a1:1,a2:2,corners:[{pos:[1,1,1],uv:[0,1]},{pos:[1,0,1],uv:[0,0]},{pos:[1,1,0],uv:[1,1]},{pos:[1,0,0],uv:[1,0]}]},
  {dir:[0,-1,0],axis:1,a1:0,a2:2,corners:[{pos:[1,0,1],uv:[1,0]},{pos:[0,0,1],uv:[0,0]},{pos:[1,0,0],uv:[1,1]},{pos:[0,0,0],uv:[0,1]}]},
  {dir:[0,1,0], axis:1,a1:0,a2:2,corners:[{pos:[0,1,1],uv:[1,1]},{pos:[1,1,1],uv:[0,1]},{pos:[0,1,0],uv:[1,0]},{pos:[1,1,0],uv:[0,0]}]},
  {dir:[0,0,-1],axis:2,a1:0,a2:1,corners:[{pos:[1,0,0],uv:[0,0]},{pos:[0,0,0],uv:[1,0]},{pos:[1,1,0],uv:[0,1]},{pos:[0,1,0],uv:[1,1]}]},
  {dir:[0,0,1], axis:2,a1:0,a2:1,corners:[{pos:[0,0,1],uv:[0,0]},{pos:[1,0,1],uv:[1,0]},{pos:[0,1,1],uv:[0,1]},{pos:[1,1,1],uv:[1,1]}]},
];

export function buildChunkMesh(c){
  const { cx, cz, blocks, meta } = c;

  /* Кэш соседства 3×3: без Map-поиска на каждый сэмпл (было узким местом) */
  const nb = [], hm = [], nm = [];
  for(let dx = -1; dx <= 1; dx++) for(let dz = -1; dz <= 1; dz++){
    const n = ensureChunkData(cx + dx, cz + dz), j = (dx+1)*3 + (dz+1);
    nb[j] = n.blocks; hm[j] = n.hmap; nm[j] = n.meta;
  }
  const getW = (wx, wy, wz) => {
    if(wy < 0) return BEDROCK; if(wy >= WH) return AIR;
    const b = nb[((wx >> 4) - cx + 1) * 3 + ((wz >> 4) - cz + 1)];
    return b ? b[(wy << 8) | ((wz & 15) << 4) | (wx & 15)] : AIR;
  };
  const getM = (wx, wy, wz) => {
    if(wy < 0 || wy >= WH) return 0;
    const m = nm[((wx >> 4) - cx + 1) * 3 + ((wz >> 4) - cz + 1)];
    return m ? m[(wy << 8) | ((wz & 15) << 4) | (wx & 15)] : 0;
  };
  const getH = (wx, wz) => hm[((wx >> 4) - cx + 1) * 3 + ((wz >> 4) - cz + 1)][((wz & 15) << 4) | (wx & 15)];

  const occl = (wx, wy, wz) => DEFS[getW(wx, wy, wz)].opaque ? 1 : 0;
  /* Мягкий градиент света у поверхности вместо жёсткого порога */
  const lightAt = (wx, wy, wz) => {
    const h = getH(wx, wz);
    if(wy >= h) return 1;
    const d = h - wy;
    return d >= 7 ? CAVE : 1 - d * ((1 - CAVE) / 7);
  };
  const aoAt = (bx, by, bz, s1, s2) => {
    const a = occl(bx+s1[0], by+s1[1], bz+s1[2]), b = occl(bx+s2[0], by+s2[1], bz+s2[2]);
    if(a && b) return 0;
    return 3 - (a + b + occl(bx+s1[0]+s2[0], by+s1[1]+s2[1], bz+s1[2]+s2[2]));
  };

  const pos=[], uv=[], col=[], idx=[], wpos=[], wuv=[], wcol=[], wwave=[], widx=[];
  const E = 0.0006, span = 0.25 - 2*E;
  const ox = cx*16, oz = cz*16;

  for(let y = 0; y < WH; y++) for(let z = 0; z < 16; z++) for(let x = 0; x < 16; x++){
    const i = (y << 8) | (z << 4) | x, id = blocks[i];
    if(id === AIR) continue;
    const def = DEFS[id], wx = ox + x, wz = oz + z;

    if(id === WATER){
      const L = meta[i] || 8;
      const above = getW(wx, y+1, wz);
      const hTop = above === WATER ? 1 : 0.1 + L*0.1; // под другой водой — полный куб, без щелей
      const waveOn = above === AIR ? 1 : 0;
      const lSelf = lightAt(wx, y, wz);
      const tint = Math.max(0.62, 1 - Math.max(0, SEA - y) * 0.018); // лёгкое затемнение с глубиной
      for(let f = 0; f < 6; f++){
        const F = FACES[f];
        const nx = wx+F.dir[0], ny = y+F.dir[1], nz = wz+F.dir[2];
        const nid = getW(nx, ny, nz);
        if(DEFS[nid].opaque) continue;
        let y0 = 0, y1 = hTop, waveTop = 0, waveBot = 0;
        if(nid === WATER){
          if(F.dir[1] !== 0) continue; // верх/низ между водой не рисуем
          // боковая грань между уровнями: рисуем только выступающую часть (не было — дырки)
          const nL = getM(nx, ny, nz) || 8;
          const nTop = getW(nx, ny+1, nz) === WATER ? 1 : 0.1 + nL*0.1;
          if(nTop >= hTop - 1e-4) continue;
          y0 = nTop; y1 = hTop;
          // края боковой грани должны волноваться вместе с верхними гранями обоих уровней
          waveTop = waveOn;
          waveBot = getW(nx, ny+1, nz) === AIR ? 1 : 0;
        } else {
          waveTop = waveOn;
        }
        const [u0, v0] = tileRect(T.water);
        const sh = F.dir[1] > 0 ? 1 : F.dir[1] < 0 ? 0.6 : (F.dir[2] !== 0 ? 0.85 : 0.75);
        const b = sh * Math.max(lightAt(nx, ny, nz), lSelf*0.9) * tint;
        const vi = wpos.length / 3;
        for(let k = 0; k < 4; k++){
          const cn = F.corners[k], top = cn.pos[1] === 1;
          wpos.push(x + cn.pos[0], y + (top ? y1 : y0), z + cn.pos[2]);
          wuv.push(u0 + cn.uv[0]*span, v0 + cn.uv[1]*span);
          wcol.push(b, b, b);
          wwave.push(top ? waveTop : waveBot);
        }
        widx.push(vi, vi+1, vi+2, vi+2, vi+1, vi+3);
      }
      continue;
    }

    for(let f = 0; f < 6; f++){
      const F = FACES[f];
      const nx = wx+F.dir[0], ny = y+F.dir[1], nz = wz+F.dir[2];
      const nid = getW(nx, ny, nz);
      if(DEFS[nid].opaque) continue;
      if(id === GLASS && nid === GLASS) continue;
      const t = F.dir[1] > 0 ? def.tiles[0] : F.dir[1] < 0 ? def.tiles[1] : def.tiles[2];
      const [u0, v0] = tileRect(t);
      const sh = F.dir[1] > 0 ? 1 : F.dir[1] < 0 ? 0.55 : (F.dir[2] !== 0 ? 0.82 : 0.65);
      const base = sh * lightAt(nx, ny, nz);
      const bx = nx, by = ny, bz = nz;
      const ao = [];
      for(let k = 0; k < 4; k++){
        const cn = F.corners[k];
        const s1 = [0,0,0], s2 = [0,0,0];
        s1[F.a1] = cn.pos[F.a1] ? 1 : -1;
        s2[F.a2] = cn.pos[F.a2] ? 1 : -1;
        ao[k] = aoAt(bx, by, bz, s1, s2);
      }
      const vi = pos.length / 3;
      for(let k = 0; k < 4; k++){
        const cn = F.corners[k];
        pos.push(x + cn.pos[0], y + cn.pos[1], z + cn.pos[2]);
        uv.push(u0 + cn.uv[0]*span, v0 + cn.uv[1]*span);
        const b = base * AOF[ao[k]];
        col.push(b, b, b);
      }
      if(ao[0] + ao[3] > ao[1] + ao[2]) idx.push(vi, vi+1, vi+3, vi, vi+3, vi+2);
      else idx.push(vi, vi+1, vi+2, vi+2, vi+1, vi+3);
    }
  }

  removeMeshes(c);
  if(idx.length){
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    c.mesh = new THREE.Mesh(g, matOpaque);
    c.mesh.position.set(ox, 0, oz); scene.add(c.mesh);
  }
  if(widx.length){
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(wcol, 3));
    g.setAttribute('wave', new THREE.Float32BufferAttribute(wwave, 1));
    g.setIndex(widx);
    c.wmesh = new THREE.Mesh(g, matWater);
    c.wmesh.position.set(ox, 0, oz); scene.add(c.wmesh);
  }
  c.dirty = false; c.hasMesh = true;
}

export function removeMeshes(c){
  if(c.mesh){ scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; }
  if(c.wmesh){ scene.remove(c.wmesh); c.wmesh.geometry.dispose(); c.wmesh = null; }
  c.hasMesh = false;
}