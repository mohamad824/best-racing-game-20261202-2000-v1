import * as THREE from 'three';
import { CIRCUITS, buildCircuitData, buildTrackScene, positionAt, sampleAt, minimapOutline } from './track.js';
import { CAR_TYPES, RIVAL_LIVERIES, buildCarMesh, setBrakeLights, setHeadlightCones, spinWheels } from './cars.js';
import { createCarState, placeOnGrid, stepPlayerPhysics, updateSlipstream, resetCarToTrack } from './physics.js';
import { createRivalDriver, stepRivalPhysics, rankCars, gapToCarAhead } from './rivals.js';
import { createCameraRig, toggleCameraMode, updateRaceCamera, updateTitleCamera, applyOrbitDrag, frameShotCamera } from './camera.js';
import { createHud, setHudVisible, showPopup, updatePopupTimer, setCountdownLights, updateHud, drawMinimap, createTitleScreen, createResultsScreen, formatTime } from './hud.js';
import { createAudioEngine, startAudio, updateEngineAudio, playCountdownBeep, playFinishJingle, playScrapeSound } from './audio.js';
import { getShotName, stageShot } from './shots.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.domElement.className = 'webgl';
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 900);
const rig = createCameraRig(camera);
const audio = createAudioEngine();
const hud = createHud(app);

const game = {
  state: 'title',
  selectedCar: 'rune',
  selectedTrack: 'sunspire',
  data: null,
  trackScene: null,
  outline: null,
  cars: [],
  player: null,
  rivals: [],
  drivers: [],
  raceTime: 0,
  countdown: 0,
  countdownStage: -1,
  goTime: 0,
  launchArmed: false,
  finalLapAnnounced: false,
  shotMode: getShotName(),
  shotFrozen: false,
  elapsed: 0,
};

const input = { throttle: false, brake: false, left: false, right: false, drift: false, boost: false };
const keysDown = new Set();

function statsFor(typeId) {
  const c = CAR_TYPES[typeId];
  return { topSpeed: c.topSpeed, accel: c.accel, grip: c.grip, drift: c.drift, brake: c.brake };
}

function clearScene() {
  while (scene.children.length) {
    const child = scene.children[0];
    scene.remove(child);
    child.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
      }
    });
  }
}

const smokePool = [];
const sparkPool = [];
function initParticles() {
  const smokeTexCanvas = document.createElement('canvas');
  smokeTexCanvas.width = 64; smokeTexCanvas.height = 64;
  const g = smokeTexCanvas.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const smokeTex = new THREE.CanvasTexture(smokeTexCanvas);
  for (let i = 0; i < 90; i++) {
    const mat = new THREE.SpriteMaterial({ map: smokeTex, color: 0xcfd4de, transparent: true, opacity: 0, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    scene.add(sprite);
    smokePool.push({ sprite, life: 0, maxLife: 1, vel: new THREE.Vector3() });
  }
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(240 * 3);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkPoints = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffc94d, size: 0.38, transparent: true, opacity: 0.95 }));
  sparkPoints.frustumCulled = false;
  scene.add(sparkPoints);
  game.sparkPoints = sparkPoints;
  game.sparkPos = sparkPos;
  for (let i = 0; i < 240; i++) sparkPool.push({ life: 0, pos: new THREE.Vector3(0, -50, 0), vel: new THREE.Vector3() });
}

function emitSmoke(pos, strength, age) {
  for (const p of smokePool) {
    if (p.life <= 0) {
      p.maxLife = 0.7 + Math.random() * 0.5;
      const ageFrac = age ? Math.min(0.92, age) : 0;
      p.life = p.maxLife * (1 - ageFrac);
      p.sprite.visible = true;
      p.sprite.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.25 + ageFrac * 1.2, (Math.random() - 0.5) * 0.8));
      const sc = 1.2 + ageFrac * 3.2;
      p.sprite.scale.set(sc, sc, 1);
      p.vel.set((Math.random() - 0.5) * 1.5, 1.6 + Math.random(), (Math.random() - 0.5) * 1.5);
      p.sprite.material.opacity = 0.42 * strength * (1 - ageFrac * 0.7);
      return;
    }
  }
}

function emitSparks(pos, count) {
  let emitted = 0;
  for (const p of sparkPool) {
    if (p.life <= 0) {
      p.life = 0.25 + Math.random() * 0.3;
      p.pos.copy(pos);
      p.vel.set((Math.random() - 0.5) * 9, Math.random() * 5 + 1, (Math.random() - 0.5) * 9);
      emitted++;
      if (emitted >= count) return;
    }
  }
}

function updateParticles(dt) {
  for (const p of smokePool) {
    if (p.life > 0) {
      p.life -= dt;
      p.sprite.position.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      const sc = 1.2 + t * 3.2;
      p.sprite.scale.set(sc, sc, 1);
      p.sprite.material.opacity = 0.42 * (1 - t);
      if (p.life <= 0) p.sprite.visible = false;
    }
  }
  for (let i = 0; i < sparkPool.length; i++) {
    const p = sparkPool[i];
    if (p.life > 0) {
      p.life -= dt;
      p.vel.y -= 14 * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.life <= 0) p.pos.set(0, -50, 0);
    }
    game.sparkPos[i * 3] = p.pos.x;
    game.sparkPos[i * 3 + 1] = p.pos.y;
    game.sparkPos[i * 3 + 2] = p.pos.z;
  }
  if (game.sparkPoints) game.sparkPoints.geometry.attributes.position.needsUpdate = true;
}

function placeCarMesh(car) {
  const placed = positionAt(game.data, car.s, car.lateral);
  car.worldPos = placed.pos;
  car.worldTan = placed.tan;
  car.mesh.group.position.copy(placed.pos);
  const heading = Math.atan2(placed.tan.x, placed.tan.z);
  car.mesh.group.rotation.y = heading + (car.driftAngle || 0) - (car.steerVisual || 0) * 0.06;
  car.mesh.group.rotation.z = -(car.steerVisual || 0) * 0.03;
}

function setupRace(trackId, carId) {
  clearScene();
  smokePool.length = 0;
  sparkPool.length = 0;
  game.data = buildCircuitData(CIRCUITS[trackId]);
  game.trackScene = buildTrackScene(scene, game.data);
  const sp = CIRCUITS[trackId].sunPos;
  game.sunOffset = new THREE.Vector3(sp[0], sp[1], sp[2]).multiplyScalar(0.85);
  game.outline = minimapOutline(game.data);
  initParticles();

  game.cars = [];
  game.rivals = [];
  game.drivers = [];

  const playerState = createCarState('player', carId, statsFor(carId));
  playerState.displayName = 'You';
  playerState.mesh = buildCarMesh(carId, null);
  playerState.dotColor = '#ffd75e';
  scene.add(playerState.mesh.group);
  game.player = playerState;
  game.cars.push(playerState);

  const rivalTypes = ['vex', 'koda', 'rune', 'koda', 'vex', 'rune', 'koda'];
  RIVAL_LIVERIES.forEach((livery, i) => {
    const typeId = rivalTypes[i];
    const rival = createCarState('rival-' + i, typeId, statsFor(typeId));
    rival.displayName = livery.name;
    rival.mesh = buildCarMesh(typeId, livery);
    rival.dotColor = '#' + livery.color.toString(16).padStart(6, '0');
    scene.add(rival.mesh.group);
    game.rivals.push(rival);
    game.cars.push(rival);
    game.drivers.push(createRivalDriver(i, livery, typeId, rival.stats));
  });

  const gridOrder = [game.rivals[0], game.player, game.rivals[1], game.rivals[2], game.rivals[3], game.rivals[4], game.rivals[5], game.rivals[6]];
  gridOrder.forEach((car, idx) => {
    placeOnGrid(car, idx, game.data.length);
    car.lapStartTime = 0;
    car.bestLap = Infinity;
    car.driftScore = 0;
    car.boostMeter = 0;
    placeCarMesh(car);
  });

  const night = CIRCUITS[trackId].night;
  for (const car of game.cars) setHeadlightCones(car.mesh, night);
  if (night) {
    const headlight = new THREE.SpotLight(0xfff2b8, 220, 70, 0.5, 0.45, 1.2);
    headlight.castShadow = false;
    scene.add(headlight);
    scene.add(headlight.target);
    game.headlight = headlight;
  } else {
    game.headlight = null;
  }

  game.raceTime = 0;
  game.finalLapAnnounced = false;
  rig.initialized = false;
  rankCars(game.cars);
}

const titleScreen = createTitleScreen(app, {
  onSelectCar(id) { game.selectedCar = id; titleScreen.refresh(game.selectedCar, game.selectedTrack); setupRace(game.selectedTrack, game.selectedCar); setHudVisible(hud, false); },
  onSelectTrack(id) { game.selectedTrack = id; titleScreen.refresh(game.selectedCar, game.selectedTrack); setupRace(game.selectedTrack, game.selectedCar); setHudVisible(hud, false); },
  onStart() { startCountdown(); },
});
const resultsScreen = createResultsScreen(app, {
  onRaceAgain() { resultsScreen.hide(); startCountdown(); },
  onChangeSetup() { resultsScreen.hide(); showTitle(); },
});
titleScreen.refresh(game.selectedCar, game.selectedTrack);

function showTitle() {
  game.state = 'title';
  setupRace(game.selectedTrack, game.selectedCar);
  setHudVisible(hud, false);
  setCountdownLights(hud, 'off');
  resultsScreen.hide();
  titleScreen.show();
  titleScreen.refresh(game.selectedCar, game.selectedTrack);
}

function startCountdown() {
  startAudio(audio);
  titleScreen.hide();
  resultsScreen.hide();
  setupRace(game.selectedTrack, game.selectedCar);
  setHudVisible(hud, true);
  game.state = 'countdown';
  game.countdown = 3.6;
  game.countdownStage = -1;
  game.launchArmed = false;
  showPopup(hud, '', 'Get ready…', 1);
}

function beginRacing() {
  game.state = 'racing';
  game.raceTime = 0;
  game.goTime = game.elapsed;
  for (const car of game.cars) car.lapStartTime = 0;
  setCountdownLights(hud, 'go');
  showPopup(hud, 'GO!', '', 1.1);
  playCountdownBeep(audio, true);
  if (game.launchArmed) {
    game.player.speed = 9;
    game.player.boostMeter = Math.min(1, game.player.boostMeter + 0.35);
    showPopup(hud, 'GO!', 'LAUNCH BONUS!', 1.4);
  }
  setTimeout(() => setCountdownLights(hud, 'off'), 900);
}

function computeGrade(position, driftScore, bestLap) {
  let score = (9 - position) * 10 + Math.min(25, driftScore / 60);
  if (position === 1) score += 18;
  if (score >= 95) return 'S';
  if (score >= 72) return 'A';
  if (score >= 48) return 'B';
  return 'C';
}

function finishRace() {
  game.state = 'finished';
  const ranked = rankCars(game.cars);
  const playerPos = game.player.position;
  const rows = ranked.map((car, i) => {
    let timeText;
    if (car.finished) timeText = formatTime(car.finishTime);
    else if (i === 0) timeText = formatTime(game.raceTime);
    else {
      const gapM = ranked[0].totalProgress - car.totalProgress;
      timeText = '+' + (gapM / Math.max(12, car.speed)).toFixed(1) + 's';
    }
    return {
      position: i + 1,
      name: car.displayName,
      carName: CAR_TYPES[car.typeId].name,
      timeText,
      isPlayer: car === game.player,
    };
  });
  resultsScreen.show({
    grade: computeGrade(playerPos, game.player.driftScore, game.player.bestLap),
    position: playerPos,
    totalTime: game.player.finishTime || game.raceTime,
    bestLap: game.player.bestLap,
    driftScore: game.player.driftScore,
    rows,
  });
  showPopup(hud, playerPos === 1 ? 'YOU WIN!' : 'FINISH P' + playerPos, '', 2.5);
  playFinishJingle(audio);
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'drift') showPopup(hud, 'DRIFT +' + ev.points, 'Nice slide!', 1.3, 'popup-drift');
    if (ev.type === 'slipstream') showPopup(hud, '', 'Boost charging — press SHIFT!', 1.1, 'popup-slip');
    if (ev.type === 'scrape') { playScrapeSound(audio); }
  }
}

function stepSimulation(dt) {
  if (game.state === 'countdown') {
    game.countdown -= dt;
    const stage = game.countdown > 2.6 ? 0 : game.countdown > 1.7 ? 1 : game.countdown > 0.8 ? 2 : 3;
    if (stage !== game.countdownStage) {
      game.countdownStage = stage;
      if (stage >= 1 && stage <= 3) {
        setCountdownLights(hud, stage);
        showPopup(hud, String(4 - stage), '', 0.85);
        playCountdownBeep(audio, false);
      }
    }
    if (game.countdown <= 0.35 && input.throttle) game.launchArmed = true;
    if (game.countdown <= 0) beginRacing();
    return;
  }
  if (game.state !== 'racing' && game.state !== 'finished') return;

  game.raceTime += dt;
  const events = [];
  const playerInput = game.state === 'finished'
    ? { throttle: false, brake: true, left: false, right: false, drift: false, boost: false }
    : { ...input, boost: input.boost };
  if (input.boost && game.player.boostMeter > 0.02 && game.state === 'racing') game.player.boosting = true;
  stepPlayerPhysics(game.player, playerInput, game.data, dt, game.raceTime, events);
  updateSlipstream(game.player, game.rivals, dt, events);
  for (let i = 0; i < game.rivals.length; i++) {
    stepRivalPhysics(game.rivals[i], game.drivers[i], game.data, dt, game.raceTime, game.player.totalProgress);
  }
  handleEvents(events);

  if (game.player.justCrossedLine) {
    if (game.player.lap === 3 && !game.finalLapAnnounced) {
      game.finalLapAnnounced = true;
      showPopup(hud, 'FINAL LAP!', '', 1.8);
    } else if (game.player.lap === 2) {
      showPopup(hud, 'LAP 2', 'Best ' + formatTime(game.player.bestLap), 1.4);
    }
  }
  if (game.player.finished && game.state === 'racing') finishRace();

  const ranked = rankCars(game.cars);
  const gap = gapToCarAhead(game.player, ranked);
  updateHud(hud, {
    lap: game.player.lap,
    raceTime: game.raceTime,
    bestLap: game.player.bestLap,
    position: game.player.position,
    gap,
    speedKmh: game.player.speed * 3.6,
    boostMeter: game.player.boostMeter,
    drifting: game.player.drifting,
    driftScore: game.player.driftScore,
    slipstream: game.player.slipstream,
    wrongWay: game.player.wrongWay,
  });
}

function updateVisuals(dt) {
  for (const car of game.cars) {
    placeCarMesh(car);
    spinWheels(car.mesh, car.speed, dt, car.steerVisual || 0);
    setBrakeLights(car.mesh, !!car.braking);
    if (car.drifting && Math.abs(car.speed) > 8) {
      const rear = car.worldPos.clone().addScaledVector(car.worldTan, -1.8);
      emitSmoke(rear, 1);
      if (Math.random() < 0.25) emitSparks(rear, 2);
    }
    if (car.scraping) {
      const side = car.worldPos.clone();
      side.y += 0.4;
      emitSparks(side, 5);
    }
    if (car.offTrack && Math.abs(car.speed) > 8 && Math.random() < 0.4) {
      emitSmoke(car.worldPos.clone().addScaledVector(car.worldTan, -1.5), 0.6);
    }
  }
  updateParticles(dt);

  if (game.headlight && game.player.worldPos) {
    game.headlight.position.copy(game.player.worldPos).add(new THREE.Vector3(0, 1, 0));
    game.headlight.target.position.copy(game.player.worldPos).addScaledVector(game.player.worldTan, 24);
  }

  if (game.trackScene && game.trackScene.sun && game.player.worldPos) {
    const sun = game.trackScene.sun;
    const offset = game.sunOffset || new THREE.Vector3(-140, 70, -90);
    sun.position.copy(game.player.worldPos).add(offset);
    sun.target.position.copy(game.player.worldPos);
    sun.target.updateMatrixWorld();
  }

  if (game.state === 'title') {
    updateTitleCamera(rig, game.player.worldPos, dt, !dragging);
  } else if (game.shotFrozen && game.shotCamera) {
    frameShotCamera(camera, game.shotCamera.pos, game.shotCamera.tan, game.shotCamera.opts);
  } else if (game.player.worldPos) {
    updateRaceCamera(rig, game.player.worldPos, game.player.worldTan, game.player.speed, game.player.driftAngle, dt, game.player.scraping);
  }

  if (game.state === 'racing' || game.state === 'countdown' || game.shotFrozen) {
    drawMinimap(hud, game.outline, game.cars, 0);
  }
  updatePopupTimer(hud, dt);
  updateEngineAudio(audio, game.player.speed, input.throttle, game.player.drifting, game.state === 'racing');
}

let lastTime = performance.now();
let accumulator = 0;
const FIXED_DT = 1 / 60;
function mainLoop(now) {
  requestAnimationFrame(mainLoop);
  let frameDt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  game.elapsed += frameDt;
  if (!game.shotFrozen) {
    accumulator += frameDt;
    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 5) {
      stepSimulation(FIXED_DT);
      accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === 5) accumulator = 0;
  } else if (game.shotTick) {
    game.shotTick(frameDt);
  }
  updateVisuals(frameDt);
  renderer.render(scene, camera);
}

function refreshInput() {
  input.throttle = keysDown.has('KeyW') || keysDown.has('ArrowUp');
  input.brake = keysDown.has('KeyS') || keysDown.has('ArrowDown');
  input.left = keysDown.has('KeyA') || keysDown.has('ArrowLeft');
  input.right = keysDown.has('KeyD') || keysDown.has('ArrowRight');
  input.drift = keysDown.has('Space');
  input.boost = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight');
}

const menuFocus = { carIndex: 2, trackIndex: 0 };
const carOrder = ['vex', 'koda', 'rune'];
const trackOrder = ['sunspire', 'neon'];

window.addEventListener('keydown', (e) => {
  startAudio(audio);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keysDown.add(e.code);
  refreshInput();
  if (game.state === 'title') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      menuFocus.carIndex = (menuFocus.carIndex + 2) % 3;
      game.selectedCar = carOrder[menuFocus.carIndex];
      titleScreen.refresh(game.selectedCar, game.selectedTrack);
      setupRace(game.selectedTrack, game.selectedCar);
      setHudVisible(hud, false);
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      menuFocus.carIndex = (menuFocus.carIndex + 1) % 3;
      game.selectedCar = carOrder[menuFocus.carIndex];
      titleScreen.refresh(game.selectedCar, game.selectedTrack);
      setupRace(game.selectedTrack, game.selectedCar);
      setHudVisible(hud, false);
    }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'KeyW' || e.code === 'KeyS') {
      menuFocus.trackIndex = 1 - menuFocus.trackIndex;
      game.selectedTrack = trackOrder[menuFocus.trackIndex];
      titleScreen.refresh(game.selectedCar, game.selectedTrack);
      setupRace(game.selectedTrack, game.selectedCar);
      setHudVisible(hud, false);
    }
    if (e.code === 'Enter') startCountdown();
  } else if (game.state === 'racing' || game.state === 'countdown') {
    if (e.code === 'KeyC') toggleCameraMode(rig);
    if (e.code === 'KeyR') resetCarToTrack(game.player, game.data);
    if (e.code === 'Escape') showTitle();
  } else if (game.state === 'finished') {
    if (e.code === 'Enter') { resultsScreen.hide(); startCountdown(); }
    if (e.code === 'Escape') showTitle();
  }
});
window.addEventListener('keyup', (e) => { keysDown.delete(e.code); refreshInput(); });

let dragging = false;
let lastMouseX = 0;
let lastMouseY = 0;
renderer.domElement.addEventListener('pointerdown', (e) => {
  startAudio(audio);
  dragging = true;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!dragging || game.state !== 'title') return;
  applyOrbitDrag(rig, e.clientX - lastMouseX, e.clientY - lastMouseY);
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
});
window.addEventListener('pointerup', () => { dragging = false; });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.__game = game;
window.__hud = hud;
window.__titleScreen = titleScreen;
window.__resultsScreen = resultsScreen;
window.__startCountdown = startCountdown;
window.__showTitle = showTitle;
window.__setupRace = setupRace;
window.__emitSmoke = emitSmoke;
window.__emitSparks = emitSparks;
window.__placeCarMesh = placeCarMesh;
window.__showPopup = (a, b, c, d) => showPopup(hud, a, b, c, d);
window.__setCountdownLights = (s) => setCountdownLights(hud, s);
window.__updateHud = (state) => updateHud(hud, state);
window.__setHudVisible = (v) => setHudVisible(hud, v);
window.__rankCars = () => rankCars(game.cars);
window.__finishRace = finishRace;
window.__frameShotCamera = frameShotCamera;
window.__camera = camera;
window.__renderer = renderer;
window.__scene = scene;
window.__stepSim = (steps) => { for (let i = 0; i < steps; i++) stepSimulation(FIXED_DT); };
window.__setInput = (partial) => { Object.assign(input, partial); };

if (game.shotMode) {
  stageShot(game.shotMode, {
    game, hud, titleScreen, resultsScreen, camera,
    setupRace, showTitle, setHudVisible, showPopup, setCountdownLights, updateHud,
    emitSmoke, emitSparks, placeCarMesh, rankCars, frameShotCamera,
    CIRCUITS, CAR_TYPES, positionAt, sampleAt,
  });
  document.title = 'Ultimate Racing 3D — shot ' + game.shotMode;
} else {
  showTitle();
}
requestAnimationFrame(mainLoop);
