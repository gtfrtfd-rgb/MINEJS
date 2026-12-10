import { STONE, COBBLE, BEDROCK, DIRT, GRASS, SAND, GRAVEL, LOG, PLANKS, LEAVES, GLASS, SNOW, WATER } from './blocks.js';

let AC = null, noiseBuf = null, master = null;

export function initAudio(){
  if(AC){ if(AC.state === 'suspended') AC.resume(); return; }
  AC = new (window.AudioContext || window.webkitAudioContext)();
  // общая шина + компрессор: много одновременных звуков не клиппят
  master = AC.createGain(); master.gain.value = 0.9;
  const comp = AC.createDynamicsCompressor();
  master.connect(comp); comp.connect(AC.destination);
  noiseBuf = AC.createBuffer(1, AC.sampleRate * 0.4, AC.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

const F = { [STONE]:340, [COBBLE]:340, [BEDROCK]:260, [DIRT]:700, [GRASS]:760, [SAND]:1000,
  [GRAVEL]:900, [LOG]:480, [PLANKS]:520, [LEAVES]:1500, [GLASS]:2100, [SNOW]:1200, [WATER]:800 };

export function sfx(kind, id){
  if(!AC) return;
  const t = AC.currentTime;
  const dur = kind === 'splash' ? 0.3 : kind === 'dig' ? 0.12 : kind === 'step' ? 0.1 : 0.07;
  const src = AC.createBufferSource(); src.buffer = noiseBuf;
  src.playbackRate.value = 0.9 + Math.random() * 0.2; // вариативность повторов
  const f = AC.createBiquadFilter();
  f.type = kind === 'splash' ? 'bandpass' : 'lowpass';
  const base = (F[id] || 800) * (0.85 + Math.random() * 0.3) * (kind === 'place' ? 1.35 : 1);
  f.frequency.setValueAtTime(base, t);
  if(kind === 'dig') f.frequency.exponentialRampToValueAtTime(base * 0.55, t + dur);
  if(kind === 'step') f.frequency.exponentialRampToValueAtTime(base * 0.7, t + dur);
  f.Q.value = kind === 'splash' ? 1.2 : kind === 'step' ? 1 : 0.8;
  const g = AC.createGain();
  g.gain.setValueAtTime(kind === 'splash' ? 0.35 : kind === 'step' ? 0.2 : 0.3, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t); src.stop(t + dur + 0.02);
}