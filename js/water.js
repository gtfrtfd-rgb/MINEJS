import { WH } from './config.js';
import { AIR, WATER } from './blocks.js';
import { getBlock, getMeta, setBlock, onBlockChange } from './world.js';

/* Числовой ключ вместо строки — заметно меньше мусора и быстрее Set */
const wkey = (x, y, z) => ((x + 32768) * 65536 + (z + 32768)) * 128 + y;
const DIRS = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const q = new Set();

function schedule(x, y, z){
  if(y < 0 || y >= WH) return;
  q.add(wkey(x, y, z));
}

/* Планируем только релевантные клетки (раньше каждый setBlock слал 6 соседей вслепую) */
onBlockChange((x, y, z, id) => {
  if(id === WATER) schedule(x, y, z);
  for(const d of DIRS)
    if(getBlock(x+d[0], y+d[1], z+d[2]) === WATER) schedule(x+d[0], y+d[1], z+d[2]);
});

export function waterTick(budget = 400){
  if(!q.size) return;
  // снимок пакета: новые события не обрабатываются в том же тике (без мгновенных каскадов)
  const batch = [];
  for(const k of q){ batch.push(k); if(batch.length >= budget) break; }
  for(const k of batch){
    q.delete(k);
    const y = k % 128, a = (k - y) / 128;
    const z = (a % 65536) - 32768, x = Math.floor(a / 65536) - 32768;
    if(getBlock(x, y, z) !== WATER) continue;
    const L = getMeta(x, y, z) || 8;
    let sup = L >= 8 || getBlock(x, y+1, z) === WATER;
    if(!sup) for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){
      if(getBlock(x+d[0], y, z+d[1]) === WATER && (getMeta(x+d[0], y, z+d[1]) || 8) > L){ sup = true; break; }
    }
    if(!sup){ // вода «высыхает» без источника
      if(L <= 1) setBlock(x, y, z, AIR); else setBlock(x, y, z, WATER, L - 1);
      continue;
    }
    const below = getBlock(x, y-1, z);
    if(below === AIR || (below === WATER && (getMeta(x, y-1, z) || 8) < 8)){
      setBlock(x, y-1, z, WATER, 8); // падение — полный столб
    } else if(L > 1){
      for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nb = getBlock(x+d[0], y, z+d[1]);
        if(nb === AIR || (nb === WATER && (getMeta(x+d[0], y, z+d[1]) || 8) < L - 1))
          setBlock(x+d[0], y, z+d[1], WATER, L - 1);
      }
    }
  }
}

export const waterQueueSize = () => q.size;