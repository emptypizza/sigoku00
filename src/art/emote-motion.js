import * as THREE from 'three';
import { canEmote, EMOTE_MS } from '../emotes.js';

const target = new THREE.Vector3();
const smooth = THREE.MathUtils.smoothstep;

// The gesture is an upper-body layer. Never change the runner, feet or heading.
export function currentExpression(rig, state, t) {
  const e = rig.emote;
  if (!e) return null;
  const age = t - e.start;
  if (!canEmote(state) || rig.hit || rig.punch || age >= EMOTE_MS / 1000) {
    rig.emote = null;
    return null;
  }
  e.age = Math.max(0, age);
  e.weight = smooth(e.age, 0, 0.18) * (1 - smooth(e.age, 1.06, 1.5));
  return e;
}

export function poseExpression(r, e) {
  const { age, weight } = e;
  const body = r.torso.rotation, head = r.head.rotation;
  const hold = smooth(age, 0.06, 0.34) * (1 - smooth(age, 2.65, 3));
  const bob = Math.sin(age * 19);
  switch (e.kind) {
    case 'wave':
      head.z += 0.15 * hold;
      body.z += (0.07 + 0.035 * Math.sin(age * 11)) * weight;
      break;
    case 'laugh':
      body.x -= (0.21 - 0.086 * bob) * weight;
      r.torso.position.y += bob * 0.026 * weight;
      head.x += (0.18 + 0.09 * bob) * weight;
      break;
    case 'cry':
      head.x -= 0.22 * hold;
      head.z -= 0.17 * hold;
      body.x -= (0.1 + 0.026 * Math.sin(age * 23)) * weight;
      break;
    case 'shy':
      head.x -= 0.27 * hold;
      head.y += 0.19 * hold;
      body.z += Math.sin(age * 7) * 0.088 * weight;
      break;
    case 'wow': {
      const recoil = Math.exp(-age * 3) * weight;
      body.x += 0.47 * recoil;
      head.x += 0.18 * hold;
      r.torso.position.y += 0.048 * recoil;
      break;
    }
    case 'pout':
      head.y -= 0.6 * hold;
      head.x += 0.12 * hold;
      body.y -= 0.26 * weight;
      break;
    case 'sorry':
    case 'thanks': {
      const fold = smooth(age, 0.17, 0.56) * (1 - smooth(age, 0.76, 1.26));
      body.x -= (e.kind === 'sorry' ? 0.48 : 0.32) * fold;
      head.x -= 0.24 * fold;
      break;
    }
  }
}

// Elbows and palms follow the same torso rotation as the shoulders. The sleeve
// bones are built between these joints after blending with the current stride.
export function poseExpressionArm(torso, limb, elbow, wrist, e) {
  const { weight, age } = e;
  const s = limb.s;
  const swing = Math.sin(age * 14);
  let pitch = 0, roll = 0;
  function joint(v, x, y, z) {
    target.set(x * s, y, z).applyEuler(torso.rotation).add(torso.position);
    v.lerp(target, weight);
  }
  switch (e.kind) {
    case 'wave':
      if (s < 0) return;
      joint(elbow, 0.434, 0.423, -0.074);
      joint(wrist, 0.46 + swing * 0.093, 0.665 - 0.022 * swing ** 2, -0.109);
      roll = -swing * 0.51;
      break;
    case 'laugh':
      joint(elbow, 0.287, 0.177, -0.107);
      joint(wrist, 0.067, 0.14 + s * 0.036, -0.246);
      roll = s * 1.38;
      break;
    case 'cry':
      if (s < 0) return;
      joint(elbow, 0.29, 0.345, -0.203);
      joint(wrist, 0.129 + swing * 0.038, 0.55, -0.28);
      roll = 0.56;
      break;
    case 'shy':
      joint(elbow, 0.258, 0.124, -0.075);
      joint(wrist, 0.067 - swing * 0.012, 0.056 + swing * s * 0.018, -0.279);
      pitch = -0.47;
      roll = 1.03 * s;
      break;
    case 'wow':
      joint(elbow, 0.38, 0.265, -0.122);
      joint(wrist, 0.365, 0.47, -0.267);
      roll = -0.26 * s;
      break;
    case 'pout':
      joint(elbow, 0.225, 0.148 + s * 0.04, -0.156);
      joint(wrist, -0.067, 0.243 + s * 0.064, -0.24);
      roll = s * 1.47;
      break;
    case 'sorry':
    case 'thanks':
      joint(elbow, 0.254, 0.177, -0.076);
      joint(wrist, 0.049, e.kind === 'sorry' ? 0.184 : 0.334, -0.265);
      pitch = -0.2;
      roll = 0.11 * s;
      break;
  }
  limb.palm.rotation.set(weight * pitch, weight * s * 0.5, weight * roll);
}
