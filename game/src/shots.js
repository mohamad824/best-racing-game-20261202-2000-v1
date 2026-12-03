export function getShotName() {
  const params = new URLSearchParams(window.location.search);
  return params.get('shot');
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function stageShot(name, ctx) {
  const { game, hud, titleScreen, resultsScreen, setupRace, setHudVisible, showPopup, setCountdownLights, updateHud, emitSmoke, emitSparks, placeCarMesh, rankCars, positionAt, CAR_TYPES } = ctx;
  const rand = seededRand(20261203);
  titleScreen.hide();
  resultsScreen.hide();
  game.shotFrozen = true;

  function freezeHud(state) {
    setHudVisible(hud, true);
    updateHud(hud, state);
  }

  function setCar(car, s, lateral, speed, lap, extra) {
    car.s = ((s % game.data.length) + game.data.length) % game.data.length;
    car.prevS = car.s;
    car.lateral = lateral;
    car.lateralVel = 0;
    car.speed = speed;
    car.lap = lap;
    car.passedHalf = true;
    car.totalProgress = (lap - 1) * game.data.length + car.s;
    if (extra) Object.assign(car, extra);
    placeCarMesh(car);
  }

  if (name === 'cover') {
    game.selectedTrack = 'sunspire';
    game.selectedCar = 'rune';
    setupRace('sunspire', 'rune');
    game.state = 'racing';
    const hairpinS = game.trackScene.hairpinS;
    const playerS = hairpinS - 28;
    setCar(game.player, playerS, -2.8, 46.7, 2, { drifting: true, driftAngle: 0.52, steerVisual: -0.9, braking: false, driftScore: 640, boostMeter: 0.42, slipstream: false, bestLap: 31.4 });
    setCar(game.rivals[0], playerS - 7, 4.4, 44, 2, { drifting: true, driftAngle: 0.34, steerVisual: -0.7, bestLap: 31.1 });
    setCar(game.rivals[1], playerS - 11, -4.6, 42, 2, { drifting: false, steerVisual: -0.5, braking: true, bestLap: 32.2 });
    setCar(game.rivals[2], playerS + 22, -1.8, 40, 2, { steerVisual: -0.6, bestLap: 31.6 });
    setCar(game.rivals[3], playerS + 34, 1.6, 41, 2, { steerVisual: -0.4, bestLap: 31.9 });
    setCar(game.rivals[4], playerS - 30, 2.8, 39, 2, { bestLap: 32.8 });
    setCar(game.rivals[5], playerS - 43, -2.0, 38, 2, { bestLap: 33.4 });
    setCar(game.rivals[6], playerS - 56, 1.2, 37, 2, { bestLap: 34.1 });
    game.player.totalProgress = game.data.length + playerS;
    game.rivals[2].totalProgress = game.player.totalProgress + 26;
    game.rivals[3].totalProgress = game.player.totalProgress + 13;
    rankCars(game.cars);
    game.player.position = 3;
    game.raceTime = 44.2;
    const placed = positionAt(game.data, playerS, -2.8);
    game.shotCamera = { pos: placed.pos, tan: placed.tan, opts: { back: 15, height: 7.5, side: 3.2, lookAhead: 18, fov: 64 } };
    freezeHud({ lap: 2, raceTime: 44.2, bestLap: 31.4, position: 3, gap: { seconds: 0.4, name: 'Ilsa Quinn' }, speedKmh: 168, boostMeter: 0.42, drifting: true, driftScore: 640, slipstream: false, wrongWay: false });
    showPopup(hud, 'DRIFT +180', 'Lighthouse hairpin!', 999, 'popup-drift');
    for (let i = 0; i < 16; i++) {
      const back = 1.5 + (i / 16) * 10;
      const p = positionAt(game.data, playerS - back, -2.8 + (back * 0.34));
      const smokePos = p.pos.clone();
      smokePos.y += 0.2;
      emitSmoke(smokePos, 0.65, (i / 16) * 0.85);
    }
    for (let i = 0; i < 8; i++) {
      const back = 1.5 + (i / 8) * 7;
      const p = positionAt(game.data, playerS - 7 - back, 4.4 + back * 0.2);
      const smokePos = p.pos.clone();
      smokePos.y += 0.2;
      emitSmoke(smokePos, 0.55, (i / 8) * 0.8);
    }
    const sparkPos = game.player.worldPos.clone();
    sparkPos.y += 0.3;
    emitSparks(sparkPos, 10);
    game.shotTick = (dt) => {
      const rear = game.player.worldPos.clone().addScaledVector(game.player.worldTan, -1.9);
      emitSmoke(rear, 1);
      emitSmoke(rear, 1);
      emitSmoke(rear, 1);
      if (rand() < 0.6) emitSparks(rear, 4);
      const rear2 = game.rivals[0].worldPos.clone().addScaledVector(game.rivals[0].worldTan, -1.9);
      emitSmoke(rear2, 0.85);
      hud.popupTimer = 999;
      hud.popupMain.textContent = 'DRIFT +180';
      hud.popupSub.textContent = 'Lighthouse hairpin!';
    };
    return;
  }

  if (name === 'start') {
    game.selectedTrack = 'sunspire';
    game.selectedCar = 'koda';
    setupRace('sunspire', 'koda');
    game.state = 'countdown';
    game.raceTime = 0;
    for (const car of game.cars) { car.speed = 0; placeCarMesh(car); }
    rankCars(game.cars);
    const placed = positionAt(game.data, game.data.length - 30, 0);
    game.shotCamera = { pos: placed.pos, tan: placed.tan, opts: { back: 18, height: 7.6, side: 2.6, lookAhead: 38, fov: 60 } };
    freezeHud({ lap: 1, raceTime: 0, bestLap: Infinity, position: 2, gap: { seconds: 0.0, name: 'Mira Vale' }, speedKmh: 0, boostMeter: 0, drifting: false, driftScore: 0, slipstream: false, wrongWay: false });
    setCountdownLights(hud, 2);
    showPopup(hud, '2', 'Get ready…', 999);
    game.shotTick = () => { hud.popupTimer = 999; hud.popupMain.textContent = '2'; hud.popupSub.textContent = 'Get ready…'; setCountdownLights(hud, 2); };
    return;
  }

  if (name === 'night') {
    game.selectedTrack = 'neon';
    game.selectedCar = 'vex';
    setupRace('neon', 'vex');
    game.state = 'racing';
    const s0 = game.data.length * 0.42;
    setCar(game.player, s0, 0.8, 61, 2, { drifting: false, steerVisual: 0.25, boostMeter: 0.78, slipstream: true, bestLap: 29.9, driftScore: 460 });
    setCar(game.rivals[0], s0 + 9, 1.1, 59, 2, { steerVisual: 0.2, bestLap: 29.6 });
    setCar(game.rivals[1], s0 - 13, -2.2, 57, 2, { steerVisual: 0.3, bestLap: 30.8 });
    setCar(game.rivals[2], s0 + 30, -1.4, 58, 2, { bestLap: 30.3 });
    setCar(game.rivals[3], s0 - 26, 2.4, 55, 2, { bestLap: 31.6 });
    setCar(game.rivals[4], s0 - 40, -3.0, 54, 2, { bestLap: 32.2 });
    setCar(game.rivals[5], s0 + 52, 1.6, 56, 2, { bestLap: 31.1 });
    setCar(game.rivals[6], s0 - 58, 0.4, 52, 2, { bestLap: 33.4 });
    rankCars(game.cars);
    game.raceTime = 63.5;
    const placed = positionAt(game.data, s0, 0.8);
    game.shotCamera = { pos: placed.pos, tan: placed.tan, opts: { back: 10.5, height: 3.9, side: -2.2, lookAhead: 18, fov: 72 } };
    freezeHud({ lap: 2, raceTime: 63.5, bestLap: 29.9, position: game.player.position, gap: { seconds: 0.2, name: 'Mira Vale' }, speedKmh: 220, boostMeter: 0.78, drifting: false, driftScore: 460, slipstream: true, wrongWay: false });
    showPopup(hud, '', 'Boost charging — press SHIFT!', 999, 'popup-slip');
    game.shotTick = () => {
      hud.popupTimer = 999;
      hud.popupMain.textContent = '';
      hud.popupSub.textContent = 'Boost charging — press SHIFT!';
      hud.slipTag.textContent = 'SLIPSTREAM!';
    };
    return;
  }

  if (name === 'finish') {
    game.selectedTrack = 'sunspire';
    game.selectedCar = 'koda';
    setupRace('sunspire', 'koda');
    game.state = 'finished';
    const s0 = 3;
    setCar(game.player, s0, 0, 22, 3, { finished: true, finishTime: 98.7, bestLap: 30.8, driftScore: 1180, boostMeter: 0.2 });
    const finishTimes = [99.4, 100.6, 102.3, 103.9, 105.5, 107.7, 110.1];
    game.rivals.forEach((rival, i) => {
      setCar(rival, s0 - 6 - i * 7, i % 2 ? 2.4 : -2.4, 20 - i, 3, { finished: true, finishTime: finishTimes[i], bestLap: 31.3 + i * 0.6 });
    });
    game.player.lap = 4;
    game.raceTime = 98.7;
    rankCars(game.cars);
    const placed = positionAt(game.data, s0, 0);
    game.shotCamera = { pos: placed.pos, tan: placed.tan, opts: { back: 15, height: 5.2, side: 2.2, lookAhead: 22, fov: 62 } };
    freezeHud({ lap: 3, raceTime: 98.7, bestLap: 30.8, position: 1, gap: null, speedKmh: 79, boostMeter: 0.2, drifting: false, driftScore: 1180, slipstream: false, wrongWay: false });
    const ranked = rankCars(game.cars);
    const rows = ranked.map((car, i) => ({
      position: i + 1,
      name: car.displayName,
      carName: CAR_TYPES[car.typeId].name,
      timeText: i === 0 ? '1:38.7' : '+' + (car.finishTime - 98.7).toFixed(1) + 's',
      isPlayer: car === game.player,
    }));
    resultsScreen.show({ grade: 'S', position: 1, totalTime: 98.7, bestLap: 30.8, driftScore: 1180, rows });
    game.shotTick = () => {};
    return;
  }

  game.shotFrozen = false;
}
