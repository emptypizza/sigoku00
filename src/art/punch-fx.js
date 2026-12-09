import * as THREE from 'three';

function makeRing(color, opacity, inner, outer, segments) {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(new THREE.RingGeometry(inner, outer, segments), mat);
}

export function createPunchFx(scene) {
  const active = [];
  const shardGeo = new THREE.OctahedronGeometry(0.055, 0);

  function spawnSwing(x, y, z, yaw = 0) {
    const ring = makeRing(0xf7efe0, 0.42, 0.08, 0.16, 18);
    ring.position.set(x, y, z);
    ring.rotation.y = yaw;
    ring.renderOrder = 3;
    scene.add(ring);
    active.push({ kind: 'ring', mesh: ring, age: 0, life: 0.22, startOp: 0.42, grow: 2.3 });
  }

  function spawnHit(x, y, z) {
    const outer = makeRing(0xffcb6b, 0.88, 0.1, 0.22, 22);
    outer.position.set(x, y, z);
    outer.renderOrder = 4;
    scene.add(outer);
    active.push({ kind: 'billboard', mesh: outer, age: 0, life: 0.34, startOp: 0.88, grow: 3.1 });

    const inner = makeRing(0xe66844, 0.78, 0.06, 0.14, 18);
    inner.position.set(x, y, z);
    inner.rotation.x = Math.PI / 2;
    inner.renderOrder = 4;
    scene.add(inner);
    active.push({ kind: 'ring', mesh: inner, age: 0, life: 0.28, startOp: 0.78, grow: 2.6 });

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + (i % 2) * 0.22;
      const elev = ((i % 3) - 1) * 0.45;
      const speed = 2.6 + (i % 3) * 0.7;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 ? 0xffe4a3 : 0xeb7349,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const spark = new THREE.Mesh(shardGeo, mat);
      spark.position.set(x, y, z);
      spark.rotation.set(i * 0.7, a, 0);
      spark.renderOrder = 4;
      scene.add(spark);
      active.push({
        kind: 'spark',
        mesh: spark,
        age: 0,
        life: 0.32,
        vx: Math.cos(a) * speed,
        vy: elev * 2.1 + 0.65,
        vz: Math.sin(a) * speed,
      });
    }
  }

  function update(dt, camera) {
    for (let i = active.length - 1; i >= 0; i--) {
      const item = active[i];
      item.age += dt;
      const u = Math.min(1, item.age / item.life);
      if (item.kind === 'spark') {
        item.mesh.position.x += item.vx * dt;
        item.mesh.position.y += item.vy * dt;
        item.mesh.position.z += item.vz * dt;
        item.vy -= 4.2 * dt;
        const s = 1 - u * 0.85;
        item.mesh.scale.setScalar(s);
        item.mesh.material.opacity = 0.92 * (1 - u);
      } else {
        if (item.kind === 'billboard' && camera) item.mesh.quaternion.copy(camera.quaternion);
        const s = 1 + u * item.grow;
        item.mesh.scale.setScalar(s);
        item.mesh.material.opacity = item.startOp * (1 - u) * (1 - u * 0.3);
      }
      if (item.age >= item.life) {
        item.mesh.removeFromParent();
        if (item.mesh.geometry !== shardGeo) item.mesh.geometry.dispose();
        item.mesh.material.dispose();
        active.splice(i, 1);
      }
    }
  }

  return { spawnSwing, spawnHit, update };
}
