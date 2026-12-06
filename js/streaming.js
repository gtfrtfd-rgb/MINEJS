import { settings } from './config.js';
import { chunks, ckey, dirtyChunks, ensureChunkData } from './world.js';
import { buildChunkMesh, removeMeshes } from './mesher.js';

export function scanArea(px, pz){
  const pcx = Math.floor(px/16), pcz = Math.floor(pz/16), RD = settings.RD;
  for(let dx = -RD; dx <= RD; dx++) for(let dz = -RD; dz <= RD; dz++){
    if(dx*dx + dz*dz > (RD+0.4)*(RD+0.4)) continue;
    const cx = pcx+dx, cz = pcz+dz, c = chunks.get(ckey(cx, cz));
    if(!c || !c.hasMesh || c.dirty) dirtyChunks.add(ckey(cx, cz));
  }
  chunks.forEach((c, k) => {
    const d = Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz));
    if(c.hasMesh && d > RD + 2) removeMeshes(c);
    // данные далеких чанков всегда выгружаются — правки хранятся отдельно в world.edits
    if(d > RD + 8){
      if(c.hasMesh) removeMeshes(c);
      chunks.delete(k); dirtyChunks.delete(k);
    }
  });
}

export function processBuildQueue(px, pz, deadline){
  if(!dirtyChunks.size) return;
  const pcx = Math.floor(px/16), pcz = Math.floor(pz/16);
  // исправлено: раньше ключ чанка декодировался неверно и сортировка по дальности ломалась
  const arr = [...dirtyChunks].map(k => {
    const cx = Math.floor(k/65536) - 32768, cz = (k % 65536) - 32768;
    return { k, cx, cz, d: (cx-pcx)**2 + (cz-pcz)**2 };
  }).sort((a, b) => a.d - b.d);
  for(const it of arr){
    if(performance.now() > deadline) break;
    dirtyChunks.delete(it.k);
    if(Math.max(Math.abs(it.cx - pcx), Math.abs(it.cz - pcz)) > settings.RD + 1) continue;
    buildChunkMesh(ensureChunkData(it.cx, it.cz));
  }
}