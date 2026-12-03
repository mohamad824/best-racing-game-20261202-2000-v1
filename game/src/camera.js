import * as THREE from 'three';

export function createCameraRig(camera) {
  return {
    camera,
    mode: 'chase',
    smoothPos: new THREE.Vector3(0, 6, -12),
    smoothLook: new THREE.Vector3(),
    orbitAngle: 0.6,
    orbitPitch: 0.32,
    orbitDist: 11,
    shake: 0,
    initialized: false,
  };
}

export function toggleCameraMode(rig) {
  rig.mode = rig.mode === 'chase' ? 'hood' : 'chase';
  rig.initialized = false;
  return rig.mode;
}

export function updateRaceCamera(rig, carPos, carTan, speed, driftAngle, dt, scraping) {
  const camera = rig.camera;
  const speedRatio = Math.min(1, Math.abs(speed) / 68);
  const targetFov = 62 + speedRatio * 16;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
  }
  if (scraping) rig.shake = Math.min(0.35, rig.shake + dt * 2);
  else rig.shake = Math.max(0, rig.shake - dt * 1.4);

  const shakeX = rig.shake > 0 ? (Math.sin(performance.now() * 0.09) * rig.shake * 0.4) : 0;
  const shakeY = rig.shake > 0 ? (Math.cos(performance.now() * 0.11) * rig.shake * 0.3) : 0;

  if (rig.mode === 'hood') {
    const eye = carPos.clone().add(new THREE.Vector3(0, 1.25, 0)).addScaledVector(carTan, 0.4);
    const look = carPos.clone().addScaledVector(carTan, 18).add(new THREE.Vector3(0, 0.7, 0));
    camera.position.copy(eye);
    camera.lookAt(look.x + shakeX, look.y + shakeY, look.z);
    rig.initialized = true;
    return;
  }

  const backDist = 9.5 + speedRatio * 2.2;
  const height = 3.6 + speedRatio * 0.5;
  const desired = carPos.clone().addScaledVector(carTan, -backDist).add(new THREE.Vector3(0, height, 0));
  const lookTarget = carPos.clone().addScaledVector(carTan, 9).add(new THREE.Vector3(0, 1.1, 0));
  if (!rig.initialized) {
    rig.smoothPos.copy(desired);
    rig.smoothLook.copy(lookTarget);
    rig.initialized = true;
  }
  const posLerp = 1 - Math.exp(-dt * 7);
  const lookLerp = 1 - Math.exp(-dt * 9);
  rig.smoothPos.lerp(desired, posLerp);
  rig.smoothLook.lerp(lookTarget, lookLerp);
  camera.position.set(rig.smoothPos.x + shakeX, rig.smoothPos.y + shakeY, rig.smoothPos.z);
  camera.lookAt(rig.smoothLook);
}

export function updateTitleCamera(rig, carPos, dt, autoRotate) {
  const camera = rig.camera;
  if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  if (autoRotate) rig.orbitAngle += dt * 0.25;
  const x = carPos.x + Math.sin(rig.orbitAngle) * rig.orbitDist;
  const z = carPos.z + Math.cos(rig.orbitAngle) * rig.orbitDist;
  const y = carPos.y + 2.2 + rig.orbitPitch * 6;
  camera.position.set(x, y, z);
  camera.lookAt(carPos.x, carPos.y + 0.8, carPos.z);
}

export function applyOrbitDrag(rig, dx, dy) {
  rig.orbitAngle -= dx * 0.008;
  rig.orbitPitch = Math.max(0.05, Math.min(0.85, rig.orbitPitch + dy * 0.004));
}

export function frameShotCamera(camera, carPos, carTan, opts) {
  const back = (opts && opts.back) || 10;
  const height = (opts && opts.height) || 3.8;
  const side = (opts && opts.side) || 0;
  const sideVec = new THREE.Vector3(-carTan.z, 0, carTan.x);
  const pos = carPos.clone().addScaledVector(carTan, -back).addScaledVector(sideVec, side).add(new THREE.Vector3(0, height, 0));
  const look = carPos.clone().addScaledVector(carTan, (opts && opts.lookAhead) || 10).add(new THREE.Vector3(0, 1, 0));
  camera.position.copy(pos);
  camera.lookAt(look);
  camera.fov = (opts && opts.fov) || 66;
  camera.updateProjectionMatrix();
}
