import * as THREE from 'three';

export const ROAD_HALF_WIDTH = 7;
export const WALL_OFFSET = 10.5;
const SAMPLE_COUNT = 720;

function pts(list) {
  return list.map((p) => new THREE.Vector3(p[0], p[1] || 0, p[2]));
}

export const CIRCUITS = {
  sunspire: {
    id: 'sunspire',
    name: 'Sunspire Coast',
    tag: 'Sunset coastal loop',
    description: 'Cliff straight, flowing S-curves and a tight lighthouse hairpin. Brake at the numbered boards or run wide into the sand.',
    night: false,
    sky: 0xffb36b,
    fogColor: 0xf2a56b,
    fogNear: 90,
    fogFar: 420,
    sunColor: 0xffd9a0,
    sunIntensity: 2.6,
    sunPos: [-140, 70, -90],
    hemiSky: 0xffe3b3,
    hemiGround: 0x7a4a2b,
    ground: 0xc98d4e,
    offTrack: 0xe6c07a,
    points: pts([
      [0, 0, -120], [45, 1, -118], [85, 3, -100], [105, 6, -62], [92, 9, -24],
      [58, 11, -8], [34, 10, 18], [44, 8, 48], [76, 6, 62], [104, 4, 48],
      [112, 2, 12], [96, 1, -18], [70, 0, -38], [44, 0, -30], [26, 1, -4],
      [30, 2, 26], [12, 3, 52], [-16, 4, 58], [-34, 3, 34], [-30, 2, 2],
      [-48, 1, -22], [-78, 0, -34], [-102, 0, -62], [-96, 0, -98], [-58, 0, -118],
    ]),
    hairpinIndexHint: 0.52,
  },
  neon: {
    id: 'neon',
    name: 'Neon Canyon',
    tag: 'Night canyon sprint',
    description: 'Rock walls, glowing gate arches and long dark straights. Headlights and slipstream decide this one.',
    night: true,
    sky: 0x0a1030,
    fogColor: 0x101a3d,
    fogNear: 60,
    fogFar: 340,
    sunColor: 0x9db8ff,
    sunIntensity: 0.85,
    sunPos: [80, 120, 40],
    hemiSky: 0x33427a,
    hemiGround: 0x141020,
    ground: 0x2c2438,
    offTrack: 0x4a3a2c,
    points: pts([
      [0, 0, -130], [55, 2, -128], [95, 5, -105], [88, 9, -66], [48, 12, -48],
      [22, 10, -14], [38, 8, 22], [74, 6, 34], [108, 4, 18], [116, 2, -22],
      [92, 1, -54], [58, 0, -62], [30, 0, -40], [8, 1, -8], [-6, 3, 30],
      [-30, 5, 52], [-62, 4, 44], [-84, 2, 12], [-72, 1, -26], [-44, 0, -52],
      [-66, 0, -86], [-96, 0, -104], [-92, 0, -134], [-48, 0, -142],
    ]),
    hairpinIndexHint: 0.3,
  },
};

export function buildCircuitData(circuit) {
  const scaledPoints = circuit.points.map((p) => new THREE.Vector3(p.x, p.y * 0.4, p.z));
  const curve = new THREE.CatmullRomCurve3(scaledPoints, true, 'catmullrom', 0.6);
  const length = curve.getLength();
  const samples = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = i / SAMPLE_COUNT;
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const normal = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    samples.push({ u, s: u * length, pos, tan, normal, curvature: 0 });
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const next = samples[(i + 1) % SAMPLE_COUNT];
    const dTan = next.tan.clone().sub(prev.tan);
    const seg = (length / SAMPLE_COUNT) * 2;
    const crossY = prev.tan.x * next.tan.z - prev.tan.z * next.tan.x;
    const sign = crossY > 0 ? -1 : 1;
    samples[i].curvature = (dTan.length() / seg) * sign;
  }
  return { circuit, curve, length, samples, sampleCount: SAMPLE_COUNT };
}

export function sampleAt(data, s) {
  const L = data.length;
  let wrapped = ((s % L) + L) % L;
  const f = (wrapped / L) * data.sampleCount;
  const i0 = Math.floor(f) % data.sampleCount;
  const i1 = (i0 + 1) % data.sampleCount;
  const t = f - Math.floor(f);
  const a = data.samples[i0];
  const b = data.samples[i1];
  const pos = a.pos.clone().lerp(b.pos, t);
  const tan = a.tan.clone().lerp(b.tan, t).normalize();
  const normal = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
  const curvature = a.curvature + (b.curvature - a.curvature) * t;
  return { pos, tan, normal, curvature, s: wrapped, index: i0 };
}

export function positionAt(data, s, lateral) {
  const sm = sampleAt(data, s);
  const pos = sm.pos.clone().addScaledVector(sm.normal, lateral);
  pos.y = sm.pos.y;
  return { pos, tan: sm.tan, normal: sm.normal, curvature: sm.curvature };
}

export function curvatureAhead(data, s, lookAhead) {
  let worst = 0;
  let worstSign = 0;
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    const sm = sampleAt(data, s + (lookAhead * i) / steps);
    if (Math.abs(sm.curvature) > Math.abs(worst)) {
      worst = sm.curvature;
      worstSign = Math.sign(sm.curvature);
    }
  }
  return { curvature: worst, sign: worstSign };
}

export function optimalSpeedForCurvature(curvature, grip) {
  const k = Math.abs(curvature);
  if (k < 0.004) return 999;
  return Math.sqrt((grip * 9.8) / k) * 1.35;
}

function ribbonGeometry(data, innerOffset, outerOffset, yLift, uvRepeat) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const n = data.sampleCount;
  for (let i = 0; i <= n; i++) {
    const sm = data.samples[i % n];
    const inner = sm.pos.clone().addScaledVector(sm.normal, innerOffset);
    const outer = sm.pos.clone().addScaledVector(sm.normal, outerOffset);
    positions.push(inner.x, inner.y + yLift, inner.z, outer.x, outer.y + yLift, outer.z);
    const v = (i / n) * uvRepeat;
    uvs.push(0, v, 1, v);
    if (i < n) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function skirtGeometry(data, side) {
  const positions = [];
  const indices = [];
  const n = data.sampleCount;
  for (let i = 0; i <= n; i++) {
    const sm = data.samples[i % n];
    const inner = sm.pos.clone().addScaledVector(sm.normal, side * (WALL_OFFSET + 2.4));
    const outer = sm.pos.clone().addScaledVector(sm.normal, side * (WALL_OFFSET + 5.5));
    positions.push(inner.x, inner.y + 0.02, inner.z, outer.x, -0.35, outer.z);
    if (i < n) {
      const a = i * 2;
      if (side > 0) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      else indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function makeCanvasTexture(draw, w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roadTexture(night) {
  return makeCanvasTexture((g, w, h) => {
    g.fillStyle = night ? '#232733' : '#3a3f47';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 260; i++) g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    g.fillStyle = '#f5f7fa';
    g.fillRect(6, 0, 7, h);
    g.fillRect(w - 13, 0, 7, h);
    g.fillStyle = night ? '#8fd8ff' : '#ffd75e';
    g.fillRect(w / 2 - 4, 6, 8, 52);
  }, 256, 128);
}

function kerbTexture() {
  return makeCanvasTexture((g, w, h) => {
    g.fillStyle = '#e33f36'; g.fillRect(0, 0, w, h / 2);
    g.fillStyle = '#f7f7f7'; g.fillRect(0, h / 2, w, h / 2);
  }, 64, 64);
}

function checkerTexture() {
  return makeCanvasTexture((g, w, h) => {
    const cell = w / 8;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
      g.fillRect(x * cell, y * (h / 4), cell, h / 4);
    }
  }, 256, 64);
}

function boardTexture(text) {
  return makeCanvasTexture((g, w, h) => {
    g.fillStyle = '#10224d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffd75e'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#fff'; g.font = 'bold 64px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  }, 128, 128);
}

function addBox(group, w, h, d, color, x, y, z, opts) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...(opts || {}) });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function addCone(group, r, h, color, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function buildSunspireScenery(group, data) {
  const rand = seededRand(12345);
  let hairpinS = 0;
  let hairpinK = 0;
  for (const sm of data.samples) {
    if (Math.abs(sm.curvature) > hairpinK) { hairpinK = Math.abs(sm.curvature); hairpinS = sm.s; }
  }
  const lh = positionAt(data, hairpinS + 32, -23);
  const lighthouse = new THREE.Group();
  lighthouse.position.copy(lh.pos);
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.6 - i * 0.25, 2.9 - i * 0.25, 3.4, 10), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xd8402f : 0xf5efe2, roughness: 0.8 }));
    seg.position.y = 1.7 + i * 3.4;
    seg.castShadow = true;
    lighthouse.add(seg);
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffc94d, emissiveIntensity: 2.2 }));
  lamp.position.y = 18.6;
  lighthouse.add(lamp);
  addCone(lighthouse, 2.2, 2.4, 0x24304d, 0, 20.6, 0);
  group.add(lighthouse);

  for (let i = 0; i < 18; i++) {
    const s = (i / 18) * data.length + rand() * 18;
    const side = i % 2 ? 1 : -1;
    const p = positionAt(data, s, side * (15 + rand() * 14));
    const palm = new THREE.Group();
    palm.position.copy(p.pos);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 6.5, 6), new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.95 }));
    trunk.position.y = 3.2; trunk.rotation.z = 0.12 * side; trunk.castShadow = true;
    palm.add(trunk);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.4, 7), new THREE.MeshStandardMaterial({ color: 0x2e8b4f, roughness: 0.9, flatShading: true }));
    canopy.position.y = 6.8;
    canopy.castShadow = true;
    palm.add(canopy);
    const canopy2 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.1, 6), new THREE.MeshStandardMaterial({ color: 0x37a35c, roughness: 0.9, flatShading: true }));
    canopy2.position.y = 7.6;
    canopy2.castShadow = true;
    palm.add(canopy2);
    group.add(palm);
  }
  for (let i = 0; i < 18; i++) {
    const s = (i / 18) * data.length + rand() * 20;
    const side = i % 2 ? 1 : -1;
    const p = positionAt(data, s, side * (18 + rand() * 20));
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9 + rand() * 1.5, 0), new THREE.MeshStandardMaterial({ color: 0x9a7a5c, roughness: 1, flatShading: true }));
    rock.position.copy(p.pos); rock.position.y += 0.6;
    rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    rock.castShadow = true;
    group.add(rock);
  }
  const gs = positionAt(data, data.length * 0.02, 24);
  const stand = new THREE.Group();
  stand.position.copy(gs.pos);
  stand.lookAt(gs.pos.clone().add(gs.tan));
  for (let r = 0; r < 4; r++) addBox(stand, 26, 1.1, 1.6, [0xe8e2d4, 0xd8402f, 0x2f6fd0, 0xffc94d][r], 0, 1 + r * 1.15, r * 1.5);
  addBox(stand, 28, 0.4, 7, 0x24304d, 0, 6.2, 2.4);
  group.add(stand);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(520, 180), new THREE.MeshStandardMaterial({ color: 0x2f7fb8, roughness: 0.35, metalness: 0.2 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(-40, -1.2, -210);
  group.add(sea);
}

function buildNeonScenery(group, data) {
  const rand = seededRand(777);
  const neonColors = [0x27d3ff, 0xff4fd8, 0x7cff6b, 0xffc94d];
  for (let i = 0; i < 10; i++) {
    const s = (i / 10) * data.length + 14;
    const p = positionAt(data, s, 0);
    const gate = new THREE.Group();
    gate.position.copy(p.pos);
    gate.lookAt(p.pos.clone().add(p.tan));
    const color = neonColors[i % neonColors.length];
    const mat = new THREE.MeshStandardMaterial({ color: 0x10131f, emissive: color, emissiveIntensity: 2.6, roughness: 0.4 });
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.7, 8.5, 0.7), mat);
    left.position.set(-9.2, 4.25, 0);
    const right = left.clone(); right.position.x = 9.2;
    const top = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.7, 0.7), mat);
    top.position.y = 8.5;
    gate.add(left, right, top);
    const light = new THREE.PointLight(color, 18, 34, 1.6);
    light.position.y = 7;
    gate.add(light);
    group.add(gate);
  }
  for (let i = 0; i < 42; i++) {
    const s = (i / 42) * data.length + rand() * 14;
    const side = i % 2 ? 1 : -1;
    const p = positionAt(data, s, side * (14 + rand() * 10));
    const h = 7 + rand() * 16;
    const wall = new THREE.Mesh(new THREE.DodecahedronGeometry(3 + rand() * 3, 0), new THREE.MeshStandardMaterial({ color: 0x4a3550, roughness: 1, flatShading: true }));
    wall.scale.set(1, h / 5, 1);
    wall.position.copy(p.pos); wall.position.y += h / 4;
    wall.rotation.y = rand() * 3;
    wall.castShadow = true;
    group.add(wall);
  }
  for (let i = 0; i < 12; i++) {
    const s = (i / 12) * data.length + 8;
    const side = i % 2 ? 1 : -1;
    const p = positionAt(data, s, side * 12.5);
    const pole = new THREE.Group();
    pole.position.copy(p.pos);
    addBox(pole, 0.35, 7, 0.35, 0x222a3d, 0, 3.5, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbfe6ff, emissiveIntensity: 3 }));
    bulb.position.y = 7.2;
    pole.add(bulb);
    group.add(pole);
  }
}

function buildStartGantry(group, data) {
  const p = positionAt(data, 0, 0);
  const gantry = new THREE.Group();
  gantry.position.copy(p.pos);
  gantry.lookAt(p.pos.clone().add(p.tan));
  const dark = { color: 0x1c2438 };
  const left = addBox(gantry, 1, 9, 1, 0x1c2438, -9.5, 4.5, 0);
  const right = addBox(gantry, 1, 9, 1, 0x1c2438, 9.5, 4.5, 0);
  left.material = new THREE.MeshStandardMaterial(dark);
  right.material = new THREE.MeshStandardMaterial(dark);
  addBox(gantry, 20.5, 2.2, 1.2, 0x10224d, 0, 8.6, 0);
  const bannerTex = makeCanvasTexture((g, w, h) => {
    g.fillStyle = '#10224d'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffd75e'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ULTIMATE RACING 3D', w / 2, h / 2);
  }, 512, 64);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(19, 2), new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.7 }));
  banner.position.set(0, 8.6, -0.65);
  banner.rotation.y = Math.PI;
  gantry.add(banner);
  for (let i = 0; i < 5; i++) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff3b30, emissiveIntensity: 0.25 }));
    light.position.set(-3.2 + i * 1.6, 6.9, -0.7);
    light.name = 'gantry-light-' + i;
    gantry.add(light);
  }
  group.add(gantry);
  return gantry;
}

function buildBrakeBoards(group, data) {
  let tightest = 0;
  let tightestK = 0;
  for (const sm of data.samples) {
    if (Math.abs(sm.curvature) > tightestK) { tightestK = Math.abs(sm.curvature); tightest = sm.s; }
  }
  const boards = [];
  const labels = ['150', '100', '50'];
  const offsets = [-85, -55, -28];
  const side = Math.sign(sampleAt(data, tightest).curvature) > 0 ? -1 : 1;
  for (let i = 0; i < 3; i++) {
    const s = tightest + offsets[i];
    const p = positionAt(data, s, side * 9.6);
    const board = new THREE.Group();
    board.position.copy(p.pos);
    board.lookAt(p.pos.clone().sub(p.tan));
    addBox(board, 0.25, 2.2, 0.25, 0x333333, 0, 1.1, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshStandardMaterial({ map: boardTexture(labels[i]), roughness: 0.7, side: THREE.DoubleSide }));
    face.position.y = 3;
    board.add(face);
    group.add(board);
    boards.push({ s: ((s % data.length) + data.length) % data.length, label: labels[i] });
  }
  return { hairpinS: tightest, boards };
}

export function buildTrackScene(scene, data) {
  const { circuit } = data;
  const group = new THREE.Group();
  scene.background = new THREE.Color(circuit.sky);
  scene.fog = new THREE.Fog(circuit.fogColor, circuit.fogNear, circuit.fogFar);

  const hemi = new THREE.HemisphereLight(circuit.hemiSky, circuit.hemiGround, circuit.night ? 0.95 : 1.05);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(circuit.sunColor, circuit.sunIntensity);
  sun.position.set(circuit.sunPos[0], circuit.sunPos[1], circuit.sunPos[2]);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -55; sun.shadow.camera.right = 55;
  sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 420;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(sun.target);

  const skyTex = makeCanvasTexture((g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    if (circuit.night) {
      grad.addColorStop(0, '#04061a');
      grad.addColorStop(0.55, '#101c44');
      grad.addColorStop(0.82, '#27356e');
      grad.addColorStop(1, '#3a2a5e');
    } else {
      grad.addColorStop(0, '#33477e');
      grad.addColorStop(0.45, '#c96a5e');
      grad.addColorStop(0.72, '#ff9a5c');
      grad.addColorStop(1, '#ffd9a0');
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }, 64, 256);
  skyTex.wrapS = THREE.ClampToEdgeWrapping;
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(720, 24, 14), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  skyDome.renderOrder = -10;
  group.add(skyDome);

  const groundTex = makeCanvasTexture((g, w, h) => {
    g.fillStyle = circuit.night ? '#2c2438' : '#c98d4e';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = circuit.night ? 'rgba(255,255,255,0.045)' : 'rgba(90,50,20,0.09)';
      g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
    for (let i = 0; i < 300; i++) {
      g.fillStyle = circuit.night ? 'rgba(0,0,0,0.16)' : 'rgba(255,230,180,0.08)';
      g.fillRect(Math.random() * w, Math.random() * h, 4, 2);
    }
  }, 256, 256);
  groundTex.repeat.set(26, 26);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(560, 560), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.25;
  ground.receiveShadow = true;
  group.add(ground);

  const shoulder = new THREE.Mesh(ribbonGeometry(data, -WALL_OFFSET - 2.5, WALL_OFFSET + 2.5, 0.01, 90), new THREE.MeshStandardMaterial({ color: circuit.offTrack, roughness: 1 }));
  shoulder.receiveShadow = true;
  group.add(shoulder);

  const skirtMat = new THREE.MeshStandardMaterial({ color: circuit.night ? 0x241c30 : 0xb57a3e, roughness: 1 });
  const skirtL = new THREE.Mesh(skirtGeometry(data, -1), skirtMat);
  const skirtR = new THREE.Mesh(skirtGeometry(data, 1), skirtMat);
  skirtL.receiveShadow = true;
  skirtR.receiveShadow = true;
  group.add(skirtL, skirtR);

  const road = new THREE.Mesh(ribbonGeometry(data, -ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0.06, 120), new THREE.MeshStandardMaterial({ map: roadTexture(circuit.night), roughness: 0.92 }));
  road.receiveShadow = true;
  group.add(road);

  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTexture(), roughness: 0.85 });
  const kerbL = new THREE.Mesh(ribbonGeometry(data, -ROAD_HALF_WIDTH - 0.9, -ROAD_HALF_WIDTH, 0.09, 240), kerbMat);
  const kerbR = new THREE.Mesh(ribbonGeometry(data, ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + 0.9, 0.09, 240), kerbMat);
  kerbL.receiveShadow = true; kerbR.receiveShadow = true;
  group.add(kerbL, kerbR);

  const wallMat = new THREE.MeshStandardMaterial({ color: circuit.night ? 0x2a2138 : 0xd8d2c4, roughness: 0.9 });
  const wallStep = 3;
  const wallCount = Math.ceil(data.sampleCount / wallStep) * 2;
  const wallGeo = new THREE.BoxGeometry(0.6, 0.9, data.length / data.sampleCount * wallStep * 1.05);
  const walls = new THREE.InstancedMesh(wallGeo, wallMat, wallCount);
  walls.castShadow = false;
  walls.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let wallIdx = 0;
  for (let i = 0; i < data.sampleCount; i += wallStep) {
    const sm = data.samples[i];
    for (const side of [-1, 1]) {
      const pos = sm.pos.clone().addScaledVector(sm.normal, side * WALL_OFFSET);
      dummy.position.set(pos.x, pos.y + 0.45, pos.z);
      dummy.rotation.set(0, Math.atan2(sm.tan.x, sm.tan.z), 0);
      dummy.updateMatrix();
      walls.setMatrixAt(wallIdx++, dummy.matrix);
    }
  }
  walls.count = wallIdx;
  walls.instanceMatrix.needsUpdate = true;
  group.add(walls);

  const startP = positionAt(data, 0, 0);
  const startLine = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 3.2), new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.8 }));
  startLine.rotation.x = -Math.PI / 2;
  startLine.position.copy(startP.pos); startLine.position.y += 0.12;
  startLine.rotateZ(Math.atan2(startP.tan.x, startP.tan.z) + Math.PI / 2);
  group.add(startLine);

  const gantry = buildStartGantry(group, data);
  const brake = buildBrakeBoards(group, data);
  if (circuit.night) buildNeonScenery(group, data);
  else buildSunspireScenery(group, data);

  if (!circuit.night) {
    const sunSprite = new THREE.Mesh(new THREE.SphereGeometry(9, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffdf8a, fog: false }));
    sunSprite.position.set(-260, 55, -190);
    group.add(sunSprite);
  } else {
    const rand = seededRand(42);
    const starGeo = new THREE.BufferGeometry();
    const starPos = [];
    for (let i = 0; i < 400; i++) starPos.push((rand() - 0.5) * 700, 90 + rand() * 160, (rand() - 0.5) * 700);
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcfe4ff, size: 1.6, fog: false })));
  }

  scene.add(group);
  return { group, gantry, hairpinS: brake.hairpinS, brakeBoards: brake.boards, sun };
}

export function minimapOutline(data) {
  const pts2 = data.samples.map((sm) => ({ x: sm.pos.x, z: sm.pos.z }));
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts2) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const w = maxX - minX || 1;
  const h = maxZ - minZ || 1;
  const scale = Math.min(1 / w, 1 / h);
  const offX = (1 - w * scale) / 2;
  const offZ = (1 - h * scale) / 2;
  return {
    points: pts2.map((p) => ({ x: (p.x - minX) * scale + offX, y: (p.z - minZ) * scale + offZ })),
    project: (pos) => ({ x: (pos.x - minX) * scale + offX, y: (pos.z - minZ) * scale + offZ }),
  };
}
