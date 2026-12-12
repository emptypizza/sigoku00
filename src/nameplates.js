import * as THREE from 'three';
import { createBubbles } from './emote-bubbles.js';

export function createNameplates(container) {
  const nodes = new Map();
  const bubbles = createBubbles(container);
  const headWorld = new THREE.Vector3();
  const anchor = new THREE.Vector3();
  const camPos = new THREE.Vector3();

  function ensureNode(key, name, isSelf) {
    let entry = nodes.get(key);
    if (!entry) {
      const el = document.createElement('div');
      el.className = isSelf ? 'nameplate self' : 'nameplate';
      el.hidden = true;
      container.appendChild(el);
      entry = { el, label: '' };
      nodes.set(key, entry);
    }
    if (entry.label !== name) {
      entry.label = name;
      entry.el.textContent = name;
    }
    return entry;
  }

  function update(camera, localActor, peersMap, hideSelf = false) {
    if (!container) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;

    const active = [];
    if (!hideSelf && localActor?.name && localActor.rig?.head) {
      active.push({
        key: '__self__',
        rig: localActor.rig,
        state: localActor.state,
        name: localActor.name,
        self: true,
      });
    }
    if (peersMap) {
      for (const [id, peer] of peersMap) {
        if (!peer?.name || !peer.rig?.head) continue;
        active.push({
          key: id,
          rig: peer.rig,
          state: peer.draw || peer.target || {},
          name: peer.name,
          self: false,
        });
      }
    }

    const activeKeys = new Set();
    const anchors = [];
    camera.updateMatrixWorld();
    camera.getWorldPosition(camPos);

    for (const actor of active) {
      activeKeys.add(actor.key);
      const entry = ensureNode(actor.key, actor.name, actor.self);
      actor.rig.head.getWorldPosition(headWorld);
      anchor.set(headWorld.x, Math.max(headWorld.y + 0.34, (actor.state.y || 0) + 0.62), headWorld.z);

      const dist = camPos.distanceTo(anchor);
      if (dist > 28) {
        entry.el.hidden = true;
        continue;
      }

      anchor.project(camera);
      if (
        anchor.z > 1 ||
        anchor.z < -1 ||
        Math.abs(anchor.x) > 1.12 ||
        Math.abs(anchor.y) > 1.12
      ) {
        entry.el.hidden = true;
        continue;
      }

      const x = (anchor.x * 0.5 + 0.5) * width;
      const y = (-anchor.y * 0.5 + 0.5) * height;
      const fade = dist <= 14 ? 1 : Math.max(0, 1 - (dist - 14) / 14);
      const alpha = fade * (actor.self ? 0.82 : 1);
      anchors.push({
        x, y, dist, alpha, key: actor.key, self: actor.self, speech: actor.rig.speech,
        label: entry.el, halfWidth: 10 + entry.label.length * 6.5,
      });
    }

    for (const [key, entry] of nodes) {
      if (!activeKeys.has(key)) {
        entry.el.remove();
        nodes.delete(key);
      }
    }
    bubbles.update(anchors, width, height);
  }

  return { update, clearSpeech: bubbles.clear };
}
