import * as THREE from 'three';

// Each actor draws a single transparent mesh: a soft backlight, a horizontal
// halo and camera-facing sparks orbiting at different depths around the body.
function geometry() {
  const mesh = new THREE.BufferGeometry();
  const vertices = [], indices = [];
  for (let layer = 0; layer < 26; layer++) {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) vertices.push(x, y, layer);
    const n = 4 * layer;
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  mesh.setIndex(indices);
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.65);
  return mesh;
}

function material(clock, good) {
  return new THREE.ShaderMaterial({
    uniforms: {
      clock,
      hue: { value: new THREE.Color(good ? 0xffb216 : 0xf72218) },
      light: { value: new THREE.Color(good ? 0xfff3a0 : 0xff7654) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      uniform float clock;
      varying vec2 p;
      varying float kind, pulse;
      void main() {
        p = position.xy;
        kind = position.z;
        float t = clock;
        vec4 v;
        if (kind < 0.5) {
          v = modelViewMatrix * vec4(0., 0.91, 0., 1.);
          float h = length(modelMatrix[1].xyz);
          v.xy += p * vec2(1.02, 1.36 * h);
          v.z -= 0.26;
          pulse = 0.95 + 0.05 * sin(2.4*t);
        } else if (kind < 1.5) {
          v = modelViewMatrix * vec4(p.x*0.92, 0.082, p.y*0.92, 1.);
          pulse = 0.86 + 0.14 * sin(2.4*t);
        } else {
          float seed = kind * 2.39996;
          float f = fract(kind * 0.618 + t * (0.22 + 0.08 * fract(kind * 0.37)));
          float a = seed + 0.62*t + f;
          float radius = 0.55 + 0.17 * sin(seed * 7. + f * 4.) - 0.1 * f;
          v = modelViewMatrix * vec4(radius * cos(a), 0.07 + 1.94 * f, radius * sin(a), 1.);
          // Fade foreground sparks where they would cross the face in the close-up.
          vec4 head = modelViewMatrix * vec4(0., 1.38, 0., 1.);
          float separation = length(v.xy - head.xy * (v.z / min(head.z, -0.01)));
          pulse = sin(f * 3.141593) * smoothstep(0.27, 0.43, separation);
          v.xy += p * vec2(0.032, 0.067) * pulse * (1. + 0.28 * sin(seed));
        }
        pulse *= 1. - smoothstep(16., 34., -v.z);
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: `
      uniform float clock;
      uniform vec3 hue, light;
      varying vec2 p;
      varying float kind, pulse;
      void main() {
        float r = length(p);
        float alpha;
        vec3 c = hue;
        if (kind < 0.5) {
          float a = atan(p.y, p.x);
          float wave = 0.035 * sin(7.*a + clock*2.2) + 0.022 * sin(11.*a - clock*3.);
          float edge = r + wave;
          float glow = 1. - smoothstep(0.27, 0.98, edge);
          float flame = exp(-abs(edge - 0.58)*18.);
          alpha = (0.64*glow + 0.25*flame) * smoothstep(-0.76, -0.34, p.y);
          c = mix(hue, light, 0.43*flame);
        } else if (kind < 1.5) {
          float a = atan(p.y, p.x);
          float d = abs(r - 0.68);
          float rim = 1. - smoothstep(0.006, 0.032, d);
          float arcs = smoothstep(-0.1, 0.45, sin(a*5. + clock*1.7));
          float thread = (1. - smoothstep(0.004, 0.02, abs(r-0.79))) * arcs;
          alpha = 0.36 * exp(-d * 9.) + rim * 0.66 + thread * 0.78;
          c = mix(hue, light, 0.7 * rim + 0.3 * thread);
        } else {
          float d = abs(p.x) + abs(p.y);
          alpha = 1. - smoothstep(0.18, 0.96, d);
          c = mix(light, hue, smoothstep(0.05, 0.5, d));
        }
        gl_FragColor = vec4(c, alpha * pulse);
        #include <colorspace_fragment>
      }`,
  });
}

export function createAuraLayer(scene) {
  const clock = { value: 0 };
  const shape = geometry();
  const gold = material(clock, true), red = material(clock, false);
  const active = new Map();
  function remove(rig) {
    active.get(rig)?.removeFromParent();
    active.delete(rig);
  }
  return {
    update(time, reducedMotion) { clock.value = reducedMotion ? 0 : time; },
    remove,
    sign(rig) { return active.get(rig)?.userData.sign ?? 0; },
    pose(rig, state, sign) {
      if (sign !== 1 && sign !== -1) {
        if (active.has(rig)) remove(rig);
        return;
      }
      let fx = active.get(rig);
      const color = sign === 1 ? gold : red;
      if (!fx) {
        fx = new THREE.Mesh(shape, color);
        fx.renderOrder = 2;
        scene.add(fx);
        active.set(rig, fx);
      }
      fx.material = color;
      fx.userData.sign = sign;
      fx.position.copy(rig.group.position);
      const seated = ['sit', 'meditate', 'pray', 'chant', 'bow'].includes(state.mode);
      fx.scale.y = seated ? 0.74 : 1;
    },
  };
}
