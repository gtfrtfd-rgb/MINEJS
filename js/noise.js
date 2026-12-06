import { SEED } from './config.js';

export function mulberry32(seed){
  let a = seed >>> 0;
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const PERM = new Uint8Array(512);
{
  const r = mulberry32(SEED), p = [...Array(256).keys()];
  for(let i = 255; i > 0; i--){ const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for(let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}

const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const lp = (a, b, t) => a + (b - a) * t;

const G2 = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
export function noise2(x, y){
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
  x -= Math.floor(x); y -= Math.floor(y);
  const u = fade(x), v = fade(y), p = PERM;
  const aa = p[p[X]+Y], ab = p[p[X]+Y+1], ba = p[p[X+1]+Y], bb = p[p[X+1]+Y+1];
  const g = (h, x, y) => { const G = G2[h & 7]; return G[0]*x + G[1]*y; };
  return lp(lp(g(aa,x,y), g(ba,x-1,y), u), lp(g(ab,x,y-1), g(bb,x-1,y-1), u), v);
}

const G3 = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
export function noise3(x, y, z){
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z), p = PERM;
  const A = p[X]+Y, AA = p[A]+Z, AB = p[A+1]+Z, B = p[X+1]+Y, BA = p[B]+Z, BB = p[B+1]+Z;
  const g = (h, x, y, z) => { const G = G3[h % 12]; return G[0]*x + G[1]*y + G[2]*z; };
  return lp(
    lp(lp(g(p[AA],x,y,z),   g(p[BA],x-1,y,z),   u), lp(g(p[AB],x,y-1,z),   g(p[BB],x-1,y-1,z),   u), v),
    lp(lp(g(p[AA+1],x,y,z-1), g(p[BA+1],x-1,y,z-1), u), lp(g(p[AB+1],x,y-1,z-1), g(p[BB+1],x-1,y-1,z-1), u), v), w);
}

export function fbm2(x, y, oct){
  let a = 1, f = 1, s = 0, n = 0;
  for(let i = 0; i < oct; i++){ s += noise2(x*f, y*f) * a; n += a; a *= 0.5; f *= 2; }
  return s / n;
}

export function hash2(x, z){
  let h = (x|0) * 374761393 + (z|0) * 668265263 + SEED;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}