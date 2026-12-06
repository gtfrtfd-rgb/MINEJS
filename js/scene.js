import * as THREE from 'three';
import { atlasTex, tileRect } from './atlas.js';
import { DEFS } from './blocks.js';
import { fbm2 } from './noise.js';
import { settings } from './config.js';

export const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.domElement.className = 'game';
document.body.appendChild(renderer.domElement);

export const scene = new THREE.Scene();
const SKY = new THREE.Color(0x7fb2ff), SKYFOG = new THREE.Color(0xa9c8f2);
const WFOG = new THREE.Color(0x174a8c), WSKY = new THREE.Color(0x11386e);
scene.background = SKY.clone();
scene.fog = new THREE.Fog(SKYFOG.clone(), settings.RD*16*0.55, settings.RD*16*0.95);

export const camera = new THREE.PerspectiveCamera(72, innerWidth/innerHeight, 0.1, 900);
camera.rotation.order = 'YXZ';
scene.add(camera);

export const uTime = { value: 0 };

export const matOpaque = new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true, alphaTest: 0.5 });
export const matWater = new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true,
  transparent: true, depthWrite: false, side: THREE.DoubleSide });

/* Вода: волны + лёгкое мерцание яркости (без UV-сдвига, чтобы не цеплять соседние тайлы атласа) */
matWater.onBeforeCompile = sh => {
  sh.uniforms.uTime = uTime;
  sh.vertexShader = 'uniform float uTime;\nattribute float wave;\nvarying float vShimmer;\n' +
    sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 wpos = (modelMatrix * vec4(position, 1.0)).xyz;
      transformed.y += wave * (sin(uTime*1.7 + wpos.x*0.8 + wpos.z*1.2)*0.05
                             + sin(uTime*2.6 + wpos.x*1.5 - wpos.z*0.9)*0.028);
      vShimmer = 0.94 + 0.06 * sin(uTime*1.3 + wpos.x*0.9 + wpos.z*0.7);`);
  sh.fragmentShader = 'varying float vShimmer;\n' +
    sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= vShimmer;`);
};

/* Солнце */
const sun = new THREE.Mesh(new THREE.PlaneGeometry(30, 30),
  new THREE.MeshBasicMaterial({ color: 0xfff8cf, fog: false }));
scene.add(sun);
const sunDir = new THREE.Vector3(0.45, 0.72, -0.3).normalize();

/* Облака */
const cloudCv = document.createElement('canvas'); cloudCv.width = cloudCv.height = 128;
{
  const c = cloudCv.getContext('2d');
  for(let y = 0; y < 64; y++) for(let x = 0; x < 64; x++){
    const v = fbm2(x*0.11 + 900, y*0.11 + 900, 3);
    if(v > 0.24){ c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillRect(x*2, y*2, 2, 2); }
    else if(v > 0.14){ c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(x*2, y*2, 2, 2); }
  }
}
const cloudTex = new THREE.CanvasTexture(cloudCv);
cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
cloudTex.magFilter = THREE.NearestFilter; cloudTex.minFilter = THREE.NearestFilter;
cloudTex.repeat.set(5, 5);
const clouds = new THREE.Mesh(new THREE.PlaneGeometry(900, 900),
  new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
clouds.rotation.x = -Math.PI/2; clouds.position.y = 98; scene.add(clouds);

/* Подсветка блока под прицелом */
export const hl = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
  new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
hl.visible = false; scene.add(hl);

/* Рука с блоком */
const handGeo = new THREE.BoxGeometry(1, 1, 1);
{
  const cols = new Float32Array(24 * 3);
  const br = [0.62, 0.62, 1, 0.5, 0.82, 0.82]; // px nx py ny pz nz
  for(let f = 0; f < 6; f++) for(let v = 0; v < 4; v++){
    const i = (f*4 + v) * 3; cols[i] = cols[i+1] = cols[i+2] = br[f];
  }
  handGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
}
export const handMesh = new THREE.Mesh(handGeo, new THREE.MeshBasicMaterial({ map: atlasTex, vertexColors: true }));
export const handGroup = new THREE.Group();
handGroup.add(handMesh);
handGroup.position.set(0.52, -0.44, -0.78);
handMesh.scale.setScalar(0.36);
handMesh.rotation.y = 0.6;
camera.add(handGroup);

export function setHandBlock(id){
  const uv = handGeo.attributes.uv, t = DEFS[id].tiles;
  const set = (f, tt) => {
    const [a, b, c, d] = tileRect(tt);
    uv.setXY(f*4+0, a, d); uv.setXY(f*4+1, c, d);
    uv.setXY(f*4+2, a, b); uv.setXY(f*4+3, c, b);
  };
  set(0, t[2]); set(1, t[2]); set(2, t[0]); set(3, t[1]); set(4, t[2]); set(5, t[2]);
  uv.needsUpdate = true;
}

/* Туман: плавный переход в подводный */
export function updateFog(fogT){
  const RD = settings.RD;
  scene.fog.color.copy(SKYFOG).lerp(WFOG, fogT);
  scene.background.copy(SKY).lerp(WSKY, fogT);
  scene.fog.near = THREE.MathUtils.lerp(RD*16*0.55, 0, fogT);
  scene.fog.far  = THREE.MathUtils.lerp(RD*16*0.95, 18, fogT);
}

export function updateSky(camPos, playerPos, time){
  sun.position.copy(camPos).addScaledVector(sunDir, 300);
  sun.lookAt(camPos);
  clouds.position.set(playerPos.x, 98, playerPos.z);
  cloudTex.offset.set(playerPos.x/180 + time*0.008, -playerPos.z/180);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});