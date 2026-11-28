import * as THREE from 'three';
import { Facets, seededRandom, mixColor } from './mesh.js';

const noiseGLSL = `
float hash21(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float softNoise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),
    mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x),f.y);
}
float cloudNoise(vec2 p){
  return .56*softNoise(p)+.27*softNoise(2.09*p+4.7)+.12*softNoise(4.23*p-9.)+.05*softNoise(8.01*p);
}`;

function buildSky(scene, time) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(460, 28, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { time },
      fog: false,
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 viewPos=viewMatrix*vec4(position+cameraPosition,1.);
        gl_Position=projectionMatrix*viewPos;
        gl_Position.z=gl_Position.w;
      }`,
      fragmentShader: `
      varying vec3 ray; uniform float time;
      ${noiseGLSL}
      void main(){
        vec3 dir=normalize(ray), sunshine=normalize(vec3(-.56,.18,-.81));
        float elevation=max(0.,dir.y);
        float glow=pow(max(0.,dot(sunshine,dir)),8.);
        vec3 col=mix(vec3(.78,.84,.77),vec3(.096,.39,.56),pow(elevation,.51));
        col=mix(col,vec3(1.,.72,.43),glow*.64);
        vec2 p=dir.xz/(elevation+.115);
        vec2 weather=vec2(time*.002,0.);
        float cloud=cloudNoise(p*vec2(1.3,2.7)+weather);
        float folds=cloudNoise(p*vec2(2.8,5.5)+weather+1.8);
        float veil=smoothstep(.49,.70,cloud)*smoothstep(.013,.12,elevation);
        vec3 vapour=mix(vec3(.60,.71,.74),vec3(1.,.94,.79),folds*.65+.15+glow*.3);
        col=mix(col,vapour,veil*.80);
        float angle=length(dir-sunshine);
        col+=vec3(.22,.13,.055)*exp(-angle*8.);
        col=mix(col,vec3(1.,.96,.74),1.-smoothstep(.027,.030,angle));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
}

function buildSea(scene, time, seaLevel) {
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(1900, 1900),
    new THREE.ShaderMaterial({
      uniforms: { time },
      vertexShader: `
      varying vec3 worldPoint;
      void main(){vec4 world=modelMatrix*vec4(position,1.);worldPoint=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}
    `,
      fragmentShader: `
      uniform float time; varying vec3 worldPoint;
      ${noiseGLSL}
      void main(){
        vec2 p=worldPoint.xz;
        float distanceToCamera=length(worldPoint-cameraPosition);
        vec3 dir=normalize(worldPoint-cameraPosition);
        float shoals=softNoise(p*.049)+.15*softNoise(p*.17);
        vec3 col=mix(vec3(.018,.19,.231),vec3(.060,.46,.43),smoothstep(.18,.90,shoals));
        float tide=sin(p.y*9.6+softNoise(p*vec2(.71,1.92))*6.+time*.95);
        float crest=smoothstep(.90,.995,tide)*smoothstep(.5,.77,softNoise(vec2(p.x*1.45,p.y*3.1)-time*.095));
        float lightPath=pow(max(0.,dot(normalize(vec2(-.46,-.85)),dir.xz)),16.);
        col+=crest*vec3(.14,.22,.19)*(1.-smoothstep(38.,145.,distanceToCamera));
        float broad=softNoise(vec2(p.x*.4,p.y*1.45)+vec2(0.,-.28*time));
        col+=vec3(.42,.29,.12)*smoothstep(.66,.89,broad)*lightPath;
        col=mix(col,vec3(.60,.73,.68),1.-exp(-distanceToCamera*.0044));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(0, seaLevel, -75);
  scene.add(sea);
}

// Soft, overlapping ridge profiles retain a clear sea passage when looking back from the summit.
function buildHorizon(scene) {
  const far = new Facets(),
    rand = seededRandom(916);
  const ridges = [
    [-130, -90, 70, 45, 30],
    [-135, -181, 85, 47, 51],
    [94, -163, 56, 48, 34],
    [137, -230, 85, 65, 55],
    [-63, -225, 54, 37, 37],
    [21, -264, 93, 61, 54],
    [135, -72, 63, 47, 36],
    [151, 42, 66, 50, 43],
    [-150, 66, 76, 49, 47],
    [-83, 140, 72, 36, 35],
    [91, 169, 67, 37, 29],
    [-156, -270, 125, 60, 66],
    [8, 220, 118, 49, 31],
    [15, -345, 172, 73, 79],
  ];
  for (const [x, z, w, d, h] of ridges) {
    const segments = 25,
      levels = 8,
      rings = [];
    const radii = Array.from({ length: segments }, () => 0.85 + 0.25 * rand());
    for (let j = 0; j < levels; j++) {
      const k = j / (levels - 1),
        ring = [];
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * 2 * Math.PI;
        const r = (1 - k * 0.97) * radii[i] * (1 + Math.sin(k * 10 + i * 0.8) * 0.045);
        const peakVariation = 0.72 + 0.24 * Math.sin(a * 3 + 0.4) + 0.12 * Math.cos(a * 5);
        ring.push([
          x + Math.cos(a) * w * r + k * w * 0.14,
          -6 + Math.pow(k, 0.76) * h + (j === 0 ? 0 : Math.sin(k * Math.PI) * peakVariation * h * 0.45),
          z + Math.sin(a) * d * r - k * d * 0.18,
        ]);
      }
      rings.push(ring);
    }
    const upland = mixColor(0x4b7372, 0x69867c, rand());
    far.rings(rings, (j, i) => mixColor(0x52777b, upland, Math.min(1, 0.23 + j * 0.13 + rand() * 0.16)));
  }
  scene.add(far.mesh());
}

function buildGulls(scene) {
  const rand = seededRandom(17),
    gulls = [];
  const wingMaterial = new THREE.MeshBasicMaterial({ color: 0xe3e4cd, side: THREE.DoubleSide });
  const tipMaterial = new THREE.MeshBasicMaterial({ color: 0x526473, side: THREE.DoubleSide });
  for (let i = 0; i < 12; i++) {
    const gull = new THREE.Group(),
      wings = [];
    for (const s of [-1, 1]) {
      const root = new THREE.Group(),
        flesh = new Facets(),
        tip = new Facets();
      flesh.quad(
        [0, 0, 0.09],
        [s * 0.39, 0.055, 0.01],
        [s * 0.55, 0.015, -0.13],
        [0, 0.025, -0.115],
        0xffffff,
      );
      tip.triangle(
        [s * 0.39, 0.055, 0.01],
        [s * 0.79, -0.045, -0.22],
        [s * 0.55, 0.015, -0.13],
        0xffffff,
      );
      root.add(flesh.mesh(wingMaterial), tip.mesh(tipMaterial));
      gull.add(root);
      wings.push(root);
    }
    const flight = i < 7 ? [-24, 10, -30] : [12, 17, -144];
    gulls.push({
      gull,
      wings,
      base: flight,
      r: 5 + rand() * 10,
      phase: i * 0.44 + rand() * 0.19,
      height: rand() * 3,
    });
    scene.add(gull);
  }
  return (t) => {
    for (const { gull, wings, base, r, phase, height } of gulls) {
      const a = t * 0.105 + phase;
      gull.position.set(
        base[0] + Math.cos(a) * r,
        base[1] + height + Math.sin(a * 1.3) * 0.75,
        base[2] + Math.sin(a) * r * 0.56,
      );
      gull.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a) * 0.56);
      const flap = Math.sin(t * 4.4 + phase * 2) * (0.12 + 0.13 * Math.sin(phase + t * 0.75));
      wings[0].rotation.z = -flap;
      wings[1].rotation.z = flap;
    }
  };
}

export function addAtmosphere(scene, seaLevel) {
  scene.fog = new THREE.FogExp2(0xb5ccd0, 0.0058);
  scene.add(new THREE.HemisphereLight(0xfff3dc, 0xa9c1c9, 1.82));
  const sun = new THREE.DirectionalLight(0xffd19b, 2.55);
  sun.position.set(-56, 42, 17);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xc1e4e6, 0.68);
  rim.position.set(22, 18, 31);
  scene.add(rim);
  const time = { value: 0 };
  buildSky(scene, time);
  buildSea(scene, time, seaLevel);
  buildHorizon(scene);
  const birds = buildGulls(scene);
  return (t) => {
    time.value = t;
    birds(t);
  };
}
