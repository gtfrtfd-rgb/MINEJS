import * as THREE from 'three';
import { T } from './blocks.js';

/* Процедурный атлас 4×4 тайла по 16px */
const atlas = document.createElement('canvas');
atlas.width = atlas.height = 64;
const actx = atlas.getContext('2d', { willReadFrequently: true });
export const tileAvg = [];

function lcg(seed){
  let s = seed >>> 0 || 1;
  return () => { s = Math.imul(s, 48271) % 2147483647; if(s < 0) s += 2147483647; return s / 2147483647; };
}
const C = (r, g, b, a = 1) => `rgba(${r|0},${g|0},${b|0},${a})`;

function genTile(i, fn){
  actx.save(); actx.translate((i % 4) * 16, ((i / 4) | 0) * 16);
  actx.beginPath(); actx.rect(0, 0, 16, 16); actx.clip();
  fn(actx); actx.restore();
}
function fillNoise(c, r, base, vmin, vspan, extra){
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    let v = vmin + r() * vspan;
    if(extra){
      const e = extra(x, y, v);
      if(e === null) continue; // пиксель уже нарисован в extra
      v = e;
    }
    c.fillStyle = C(base[0]*v, base[1]*v, base[2]*v); c.fillRect(x, y, 1, 1);
  }
}
function drawDirt(c, r){
  fillNoise(c, r, [134,96,67], 0.7, 0.45, (x, y, v) => {
    if(r() < 0.10) v *= 0.72;
    if(r() < 0.05){ c.fillStyle = C(148*v, 140*v, 132*v); c.fillRect(x, y, 1, 1); return null; }
    return v;
  });
}
function drawStone(c, r){
  // крупные сглаженные пятна — база рельефа
  let v = new Float32Array(256);
  for(let i = 0; i < 256; i++) v[i] = r();
  for(let p = 0; p < 2; p++){
    const w = new Float32Array(256);
    for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
      let s = 0;
      for(let dy = -1; dy <= 1; dy++) for(let dx = -1; dx <= 1; dx++)
        s += v[((y+dy+16)%16)*16 + ((x+dx+16)%16)];
      w[y*16+x] = s / 9;
    }
    v = w;
  }
  // основа: больше контраста и мелкой крошки
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    let g = 100 + v[y*16+x] * 68;
    const n = r();
    if(n < 0.12) g *= 0.82;
    else if(n > 0.9) g *= 1.14;
    c.fillStyle = C(g, g, g*1.03); c.fillRect(x, y, 1, 1);
  }
  // трещины с подсвеченным краем
  for(let i = 0; i < 6; i++){
    let x = (r()*16)|0, y = (r()*16)|0;
    const len = 3 + ((r()*5)|0);
    for(let k = 0; k < len; k++){
      const g = 58 + r()*22;
      c.fillStyle = C(g, g, g*1.03); c.fillRect(x, y, 1, 1);
      if(r() < 0.4){
        const g2 = 142 + r()*36;
        c.fillStyle = C(g2, g2, g2*1.04); c.fillRect((x + 1) & 15, y, 1, 1);
      }
      x = (x + (r() < 0.3 ? 1 : r() < 0.5 ? 15 : 0)) & 15;
      y = (y + 1) & 15;
    }
  }
  // редкие светлые вкрапления
  for(let i = 0; i < 12; i++){
    const x = (r()*16)|0, y = (r()*16)|0, g = 162 + r()*30;
    c.fillStyle = C(g, g, g*1.04); c.fillRect(x, y, 1, 1);
  }
}

genTile(T.grass_top, c => { const r = lcg(11); fillNoise(c, r, [110,178,66], 0.78, 0.4, (x,y,v) => { if(r() < 0.12) v *= 0.78; return v; }); });
genTile(T.dirt, c => drawDirt(c, lcg(22)));
genTile(T.grass_side, c => {
  const r = lcg(33); drawDirt(c, r);
  for(let x = 0; x < 16; x++){
    let d = 2 + (r() < 0.55 ? 1 : 0) + (r() < 0.2 ? 1 : 0);
    for(let y = 0; y < d; y++){ const v = 0.75 + r()*0.4; c.fillStyle = C(105*v, 172*v, 62*v); c.fillRect(x, y, 1, 1); }
    const v = 0.5 + r()*0.15; c.fillStyle = C(80*v, 120*v, 45*v); c.fillRect(x, d, 1, 1);
  }
});
genTile(T.stone, c => drawStone(c, lcg(44)));
genTile(T.sand, c => { const r = lcg(55); fillNoise(c, r, [221,205,159], 0.85, 0.2, (x,y,v) => { if(r() < 0.08) v *= 0.85; return v; }); });
genTile(T.log_side, c => {
  const r = lcg(66); const col = [];
  for(let x = 0; x < 16; x++) col.push(0.75 + r()*0.4);
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    let v = col[x] * (0.88 + r()*0.2); if(r() < 0.08) v *= 0.68;
    c.fillStyle = C(106*v, 84*v, 53*v); c.fillRect(x, y, 1, 1);
  }
});
genTile(T.log_top, c => {
  const r = lcg(77);
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    const d = Math.max(Math.abs(x-7.5), Math.abs(y-7.5));
    let col;
    if(d > 6.5){ const v = 0.75 + r()*0.35; col = C(106*v, 84*v, 53*v); }
    else { const ring = (d|0) % 2, v = (ring ? 0.82 : 1.02) * (0.9 + r()*0.15); col = C(178*v, 143*v, 88*v); }
    c.fillStyle = col; c.fillRect(x, y, 1, 1);
  }
});
genTile(T.leaves, c => {
  const r = lcg(88);
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    let v = 0.5 + r()*0.85; if(r() < 0.16) v *= 0.42;
    c.fillStyle = C(58*v, 112*v, 38*v); c.fillRect(x, y, 1, 1);
  }
});
genTile(T.planks, c => {
  const r = lcg(99);
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    const row = (y/4)|0; let v = 0.82 + r()*0.3;
    if(y % 4 === 0) v *= 0.62; if(x === ((row*5+3) % 16)) v *= 0.7;
    c.fillStyle = C(162*v, 131*v, 80*v); c.fillRect(x, y, 1, 1);
  }
});
genTile(T.cobble, c => {
  const r = lcg(101);
  const pts = [];
  for(let gy = 0; gy < 4; gy++) for(let gx = 0; gx < 4; gx++)
    pts.push([gx*4 + r()*4, gy*4 + r()*4, 0.78 + r()*0.4]);
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    let f1 = 99, f2 = 99, b = 1;
    for(const p of pts){
      let dx = Math.abs(x - p[0]); dx = Math.min(dx, 16 - dx);
      let dy = Math.abs(y - p[1]); dy = Math.min(dy, 16 - dy);
      const d = Math.sqrt(dx*dx + dy*dy);
      if(d < f1){ f2 = f1; f1 = d; b = p[2]; } else if(d < f2) f2 = d;
    }
    let col;
    if(f2 - f1 < 1.25){ const v = 0.75 + r()*0.3; col = C(62*v, 62*v, 62*v); }
    else { const v = b * (0.9 + r()*0.15); col = C(128*v, 128*v, 128*v); }
    c.fillStyle = col; c.fillRect(x, y, 1, 1);
  }
});
genTile(T.glass, c => {
  c.clearRect(0, 0, 16, 16);
  c.fillStyle = C(205,224,228);
  c.fillRect(0,0,16,1); c.fillRect(0,15,16,1); c.fillRect(0,0,1,16); c.fillRect(15,0,1,16);
  c.fillStyle = C(232,242,246);
  for(const [x,y] of [[3,2],[2,3],[5,2],[4,3],[3,4],[2,5],[12,11],[11,12],[13,12]]) c.fillRect(x, y, 1, 1);
});
genTile(T.bedrock, c => {
  const r = lcg(202);
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    const v = 0.25 + r()*0.75;
    c.fillStyle = C(52*v+18, 52*v+18, 54*v+18); c.fillRect(x, y, 1, 1);
  }
});
genTile(T.snow, c => { const r = lcg(303); fillNoise(c, r, [238,244,248], 0.92, 0.1); });
genTile(T.gravel, c => {
  const r = lcg(404);
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    let v = 0.6 + r()*0.5;
    if(r() < 0.08) c.fillStyle = C(172*v, 168*v, 162*v);
    else if(r() < 0.3) c.fillStyle = C(120*v, 106*v, 95*v);
    else c.fillStyle = C(134*v, 132*v, 130*v);
    c.fillRect(x, y, 1, 1);
  }
});
genTile(T.water, c => {
  const r = lcg(505);
  for(let y = 0; y < 16; y++) for(let x = 0; x < 16; x++){
    const v = 0.8 + r()*0.25 + Math.sin((x + y*1.7) * 0.7) * 0.06;
    c.fillStyle = C(52*v, 110*v, 222*v, 0.78); c.fillRect(x, y, 1, 1);
  }
});

// средние цвета тайлов — для частиц
for(let t = 0; t < 15; t++){
  const d = actx.getImageData((t%4)*16, ((t/4)|0)*16, 16, 16).data;
  let r = 0, g = 0, b = 0, n = 0;
  for(let i = 0; i < d.length; i += 4){
    if(d[i+3] > 120){ r += d[i]; g += d[i+1]; b += d[i+2]; n++; }
  }
  tileAvg[t] = n ? [r/n/255, g/n/255, b/n/255] : [0.5, 0.5, 0.5];
}

export const atlasTex = new THREE.CanvasTexture(atlas);
atlasTex.magFilter = THREE.NearestFilter;
atlasTex.minFilter = THREE.NearestFilter;
atlasTex.generateMipmaps = false;

export function tileRect(t){
  const tx = t % 4, ty = (t / 4) | 0, E = 0.0006;
  return [tx/4 + E, 1 - (ty+1)/4 + E, (tx+1)/4 - E, 1 - ty/4 - E]; // u0,v0,u1,v1
}

/* Тайл с затемнением (для иконок и фона меню), альфа сохраняется */
export function shadeTile(tile, k){
  const cv = document.createElement('canvas'); cv.width = cv.height = 16;
  const c = cv.getContext('2d');
  const sx = (tile % 4) * 16, sy = ((tile / 4) | 0) * 16;
  c.drawImage(atlas, sx, sy, 16, 16, 0, 0, 16, 16);
  if(k < 1){
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = `rgb(${255*k|0},${255*k|0},${255*k|0})`; c.fillRect(0, 0, 16, 16);
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(atlas, sx, sy, 16, 16, 0, 0, 16, 16);
  }
  return cv;
}