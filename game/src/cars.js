import * as THREE from 'three';

export const CAR_TYPES = {
  vex: {
    id: 'vex', name: 'Vex Dart', tag: 'Sleek wedge · top speed',
    topSpeed: 72, accel: 21, grip: 1.0, drift: 0.55, brake: 30,
    bars: { speed: 96, accel: 78, grip: 62, drift: 48 },
    color: 0xff5a2a, accent: 0x1c2438,
  },
  koda: {
    id: 'koda', name: 'Koda GT', tag: 'Balanced coupe · all-rounder',
    topSpeed: 66, accel: 22, grip: 1.12, drift: 0.7, brake: 32,
    bars: { speed: 82, accel: 84, grip: 80, drift: 66 },
    color: 0x2f7fe0, accent: 0xf2f5fa,
  },
  rune: {
    id: 'rune', name: 'Rune Drifter', tag: 'Wide-arch drift car · grip & slide',
    topSpeed: 62, accel: 23, grip: 1.22, drift: 1.0, brake: 31,
    bars: { speed: 74, accel: 88, grip: 92, drift: 98 },
    color: 0x8a3ffc, accent: 0xffd75e,
  },
};

export const RIVAL_LIVERIES = [
  { name: 'Mira Vale', color: 0xe83e6b, accent: 0xffffff },
  { name: 'Tomas Rook', color: 0x27b56b, accent: 0x10224d },
  { name: 'Ilsa Quinn', color: 0xffc94d, accent: 0x8a2be2 },
  { name: 'Dario Fen', color: 0xf2f5fa, accent: 0xe33f36 },
  { name: 'Nia Solace', color: 0x27d3ff, accent: 0x1c2438 },
  { name: 'Piotr Hale', color: 0xff7a1a, accent: 0x2c4a12 },
  { name: 'Sana Iqbal', color: 0x2c3550, accent: 0xff4fd8 },
];

function bodyMat(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25 });
}

function addPart(group, geo, mat, x, y, z, rx, ry, rz) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (rx) mesh.rotation.x = rx;
  if (ry) mesh.rotation.y = ry;
  if (rz) mesh.rotation.z = rz;
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

function buildWheels(group, positions, radius, width) {
  const wheels = [];
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.95 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0xc9d2e0, roughness: 0.3, metalness: 0.8 });
  for (const p of positions) {
    const wheel = new THREE.Group();
    wheel.position.set(p[0], radius, p[1]);
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 14), tyreMat);
    tyre.rotation.z = Math.PI / 2;
    tyre.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius * 0.45, width + 0.03, 8), hubMat);
    hub.rotation.z = Math.PI / 2;
    wheel.add(tyre, hub);
    group.add(wheel);
    wheels.push(wheel);
  }
  return wheels;
}

function addLightsAndDetails(group, opts) {
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2b8, emissiveIntensity: 2.4 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 1.6 });
  const hw = opts.halfW;
  const fl = opts.frontZ;
  const rl = opts.rearZ;
  addPart(group, new THREE.BoxGeometry(0.5, 0.16, 0.08), headMat, -hw + 0.35, 0.62, fl);
  addPart(group, new THREE.BoxGeometry(0.5, 0.16, 0.08), headMat, hw - 0.35, 0.62, fl);
  const tailL = addPart(group, new THREE.BoxGeometry(0.55, 0.15, 0.08), tailMat.clone(), -hw + 0.38, 0.66, rl);
  const tailR = addPart(group, new THREE.BoxGeometry(0.55, 0.15, 0.08), tailMat.clone(), hw - 0.38, 0.66, rl);
  const coneMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending });
  const cones = [];
  for (const sx of [-hw + 0.35, hw - 0.35]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 11, 10, 1, true), coneMat);
    cone.position.set(sx, 0.62, fl + 5.2);
    cone.rotation.x = -Math.PI / 2 - 0.06;
    cone.visible = false;
    group.add(cone);
    cones.push(cone);
  }
  return { tailL, tailR, cones };
}

export function buildCarMesh(typeId, livery) {
  const color = livery ? livery.color : CAR_TYPES[typeId].color;
  const accent = livery ? livery.accent : CAR_TYPES[typeId].accent;
  const paint = bodyMat(color);
  const accentMat = bodyMat(accent);
  const glass = new THREE.MeshStandardMaterial({ color: 0x101c2e, roughness: 0.15, metalness: 0.7 });
  const group = new THREE.Group();
  let wheels;
  let details;

  if (typeId === 'vex') {
    addPart(group, new THREE.BoxGeometry(1.9, 0.42, 4.6), paint, 0, 0.42, 0);
    addPart(group, new THREE.BoxGeometry(1.7, 0.3, 1.5), paint, 0, 0.36, 2.35, 0.28);
    addPart(group, new THREE.BoxGeometry(1.35, 0.5, 2.0), glass, 0, 0.82, -0.25, -0.1);
    addPart(group, new THREE.BoxGeometry(0.5, 0.1, 4.2), accentMat, 0, 0.66, 0.1);
    addPart(group, new THREE.BoxGeometry(1.95, 0.09, 0.5), accentMat, 0, 0.95, -2.2);
    addPart(group, new THREE.BoxGeometry(0.12, 0.4, 0.4), accentMat, -0.8, 0.72, -2.2);
    addPart(group, new THREE.BoxGeometry(0.12, 0.4, 0.4), accentMat, 0.8, 0.72, -2.2);
    addPart(group, new THREE.BoxGeometry(1.5, 0.32, 0.35), glass, 0, 0.48, 2.55);
    wheels = buildWheels(group, [[-0.95, 1.55], [0.95, 1.55], [-0.95, -1.55], [0.95, -1.55]], 0.36, 0.3);
    details = addLightsAndDetails(group, { halfW: 0.95, frontZ: 2.62, rearZ: -2.32 });
  } else if (typeId === 'rune') {
    addPart(group, new THREE.BoxGeometry(2.15, 0.55, 4.3), paint, 0, 0.52, 0);
    addPart(group, new THREE.BoxGeometry(2.3, 0.3, 1.1), accentMat, 0, 0.38, 1.85);
    addPart(group, new THREE.BoxGeometry(2.3, 0.3, 1.1), accentMat, 0, 0.38, -1.85);
    addPart(group, new THREE.BoxGeometry(1.3, 0.5, 1.9), glass, 0, 0.95, -0.2);
    addPart(group, new THREE.BoxGeometry(1.34, 0.09, 1.7), paint, 0, 1.23, -0.2);
    addPart(group, new THREE.BoxGeometry(0.55, 0.12, 3.6), accentMat, 0, 0.84, 0.25);
    addPart(group, new THREE.BoxGeometry(2.1, 0.1, 0.55), accentMat, 0, 1.12, -2.05);
    addPart(group, new THREE.BoxGeometry(0.14, 0.5, 0.45), paint, -0.95, 0.85, -2.05);
    addPart(group, new THREE.BoxGeometry(0.14, 0.5, 0.45), paint, 0.95, 0.85, -2.05);
    addPart(group, new THREE.BoxGeometry(0.7, 0.22, 0.9), glass, 0, 0.78, 1.55);
    wheels = buildWheels(group, [[-1.12, 1.45], [1.12, 1.45], [-1.12, -1.45], [1.12, -1.45]], 0.4, 0.38);
    details = addLightsAndDetails(group, { halfW: 1.07, frontZ: 2.16, rearZ: -2.16 });
  } else {
    addPart(group, new THREE.BoxGeometry(2.0, 0.52, 4.4), paint, 0, 0.5, 0);
    addPart(group, new THREE.BoxGeometry(1.3, 0.48, 2.1), glass, 0, 0.95, -0.3);
    addPart(group, new THREE.BoxGeometry(1.34, 0.09, 1.8), paint, 0, 1.22, -0.3);
    addPart(group, new THREE.BoxGeometry(1.85, 0.18, 0.9), paint, 0, 0.68, 1.95, 0.16);
    addPart(group, new THREE.BoxGeometry(0.5, 0.1, 3.8), accentMat, 0, 0.8, 0.05);
    addPart(group, new THREE.BoxGeometry(1.9, 0.09, 0.45), accentMat, 0, 1.0, -2.1);
    addPart(group, new THREE.BoxGeometry(0.12, 0.42, 0.4), accentMat, -0.82, 0.78, -2.1);
    addPart(group, new THREE.BoxGeometry(0.12, 0.42, 0.4), accentMat, 0.82, 0.78, -2.1);
    addPart(group, new THREE.BoxGeometry(0.62, 0.2, 0.7), glass, 0, 0.82, 1.35);
    wheels = buildWheels(group, [[-1.0, 1.5], [1.0, 1.5], [-1.0, -1.5], [1.0, -1.5]], 0.38, 0.33);
    details = addLightsAndDetails(group, { halfW: 1.0, frontZ: 2.21, rearZ: -2.21 });
  }

  group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  for (const cone of details.cones) cone.castShadow = false;
  return { group, wheels, tailL: details.tailL, tailR: details.tailR, cones: details.cones };
}

export function setBrakeLights(carMesh, on) {
  const intensity = on ? 3.6 : 1.6;
  if (carMesh.tailL) carMesh.tailL.material.emissiveIntensity = intensity;
  if (carMesh.tailR) carMesh.tailR.material.emissiveIntensity = intensity;
}

export function setHeadlightCones(carMesh, on) {
  for (const cone of carMesh.cones || []) cone.visible = on;
}

export function spinWheels(carMesh, speed, dt, steerAngle) {
  for (let i = 0; i < carMesh.wheels.length; i++) {
    const wheel = carMesh.wheels[i];
    wheel.rotation.x += (speed * dt) / 0.38;
    if (i < 2) wheel.rotation.y = -steerAngle * 0.5;
  }
}

export function silhouettePath(typeId) {
  if (typeId === 'vex') return 'M8 46 L30 44 L52 30 L96 26 L150 28 L196 40 L224 44 L224 52 L8 52 Z';
  if (typeId === 'rune') return 'M8 44 L26 42 L44 28 L92 22 L146 24 L176 34 L224 40 L224 52 L8 52 Z';
  return 'M8 45 L28 43 L48 29 L94 24 L148 26 L188 38 L224 43 L224 52 L8 52 Z';
}
