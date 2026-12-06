import * as THREE from 'three';
import { SEA, settings } from './config.js';
import { chunks, terrainHeight, ensureChunkData } from './world.js';
import { buildChunkMesh } from './mesher.js';
import { scanArea, processBuildQueue } from './streaming.js';
import { waterTick, waterQueueSize } from './water.js';
import { player, physics, EYE } from './player.js';
import { camera, renderer, scene, uTime, hl, handGroup, handMesh, updateFog, updateSky } from './scene.js';
import { updateParticles } from './fx.js';
import { raycast } from './raycast.js';
import * as ui from './ui.js';
import * as input from './input.js';

/* Спавн: ищем сушу рядом с нулём */
{
  let sx = 0, sz = 0, found = false;
  for(let r = 0; r < 60 && !found; r++){
    for(let a = 0; a < Math.max(1, r*8); a++){
      const ang = a / (r*8 || 1) * Math.PI * 2;
      const x = Math.round(Math.cos(ang) * r * 10), z = Math.round(Math.sin(ang) * r * 10);
      const h = terrainHeight(x, z);
      if(h > SEA + 1 && h < 50){ sx = x; sz = z; found = true; break; }
    }
  }
  player.pos.set(sx + 0.5, terrainHeight(sx, sz) + 2.2, sz + 0.5);
}
for(let dx = -2; dx <= 2; dx++) for(let dz = -2; dz <= 2; dz++)
  buildChunkMesh(ensureChunkData(Math.floor(player.pos.x/16) + dx, Math.floor(player.pos.z/16) + dz));
scanArea(player.pos.x, player.pos.z);
ui.buildHotbar(); ui.selectSlot(0); ui.showMenu(false);

/* Главный цикл */
const _dir = new THREE.Vector3();
let last = performance.now(), waterAcc = 0, scanAcc = 0, fogT = 0;
let fps = 0, fpsN = 0, fpsT = 0, dbgT = 0;

function loop(){
  requestAnimationFrame(loop);
  const now = performance.now();
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  uTime.value += dt;

  const active = input.locked && !ui.invOpen;
  if(ui.playing && active) physics(dt, input.keys, true);

  // действия при удержании
  if(active && (input.act.breaking || input.act.placing) && now - input.act.lastAct > 250){
    input.act.lastAct = now;
    if(input.act.breaking) tryBreakRepeat(); else tryPlaceRepeat();
  }

  // стриминг чанков
  scanAcc += dt;
  if(scanAcc > 0.5){ scanAcc = 0; scanArea(player.pos.x, player.pos.z); }
  processBuildQueue(player.pos.x, player.pos.z, now + 7);

  // вода
  waterAcc += dt;
  if(waterAcc > 0.18){ waterAcc = 0; waterTick(); }

  // камера
  const bob = Math.sin(player.bobT * 2) * 0.045 * player.bobA;
  camera.position.set(player.pos.x, player.pos.y + EYE + bob, player.pos.z);
  camera.rotation.set(player.pitch, player.yaw, 0);

  // рука
  handGroup.position.set(0.52, -0.44 + Math.sin(player.bobT*2)*0.018*player.bobA, -0.78 - player.swing*0.12);
  handMesh.rotation.set(-player.swing*1.1, 0.6, -player.swing*0.4);

  // подсветка блока под прицелом
  if(ui.playing && active){
    const hit = raycast(camera.position, camera.getWorldDirection(_dir), 6);
    if(hit){ hl.visible = true; hl.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5); }
    else hl.visible = false;
  } else hl.visible = false;

  // подводный туман
  const target = player.headWater ? 1 : 0;
  fogT += (target - fogT) * Math.min(1, dt*6);
  updateFog(fogT);
  ui.setUnderwater(fogT > 0.4);

  updateSky(camera.position, player.pos, uTime.value);
  updateParticles(dt);
  renderer.render(scene, camera);

  // fps / отладка
  fpsN++; fpsT += dt;
  if(fpsT > 0.5){ fps = Math.round(fpsN / fpsT); fpsN = 0; fpsT = 0; }
  dbgT += dt;
  if(dbgT > 0.25 && ui.debugOn()){
    dbgT = 0;
    ui.updateDebug(
      `FPS: ${fps}<br>XYZ: ${player.pos.x.toFixed(1)} / ${player.pos.y.toFixed(1)} / ${player.pos.z.toFixed(1)}` +
      `<br>Чанк: ${Math.floor(player.pos.x/16)}, ${Math.floor(player.pos.z/16)} | загружено: ${chunks.size}` +
      `<br>Треугольники: ${renderer.info.render.triangles} | draw calls: ${renderer.info.render.calls}` +
      `<br>Вода в очереди: ${waterQueueSize()}${player.flying ? '<br>РЕЖИМ ПОЛЁТА' : ''}` +
      `<br>Прорисовка: ${settings.RD} чанков`
    );
  }
}

// повторные действия вынесены, чтобы не тянуть actions в input по кругу
import { tryBreak as tryBreakRepeat, tryPlace as tryPlaceRepeat } from './actions.js';

loop();