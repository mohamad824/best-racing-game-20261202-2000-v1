import { ROAD_HALF_WIDTH, WALL_OFFSET, sampleAt, curvatureAhead, optimalSpeedForCurvature } from './track.js';

function seededRand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export function createRivalDriver(index, livery, typeId, stats) {
  const rand = seededRand(9000 + index * 137);
  return {
    index,
    name: livery.name,
    typeId,
    skill: 0.9 + rand() * 0.16,
    aggression: 0.4 + rand() * 0.6,
    lineOffset: (rand() - 0.5) * 3.4,
    mistakeTimer: 4 + rand() * 14,
    mistakeSide: 0,
    mistakeTime: 0,
    rand,
  };
}

export function stepRivalPhysics(car, driver, data, dt, raceTime, playerProgress) {
  const stats = car.stats;
  const lookAhead = 30 + Math.abs(car.speed) * 0.85;
  const ahead = curvatureAhead(data, car.s, lookAhead);
  let targetSpeed = optimalSpeedForCurvature(ahead.curvature, stats.grip * driver.skill) * 0.98;
  targetSpeed = Math.min(targetSpeed, stats.topSpeed * driver.skill);

  const gapToPlayer = car.totalProgress - playerProgress;
  let rubber = 1;
  if (gapToPlayer < -60) rubber = 1.09;
  else if (gapToPlayer < -25) rubber = 1.045;
  else if (gapToPlayer > 70) rubber = 0.93;
  else if (gapToPlayer > 30) rubber = 0.965;
  targetSpeed *= rubber;

  driver.mistakeTimer -= dt;
  if (driver.mistakeTimer <= 0) {
    driver.mistakeTimer = 9 + driver.rand() * 16;
    driver.mistakeSide = driver.rand() > 0.5 ? 1 : -1;
    driver.mistakeTime = 0.9 + driver.rand() * 0.9;
    targetSpeed *= 0.82;
  }
  if (driver.mistakeTime > 0) driver.mistakeTime -= dt;

  car.braking = car.speed > targetSpeed + 1.5;
  if (car.speed < targetSpeed) {
    car.speed += stats.accel * 0.92 * (1 - car.speed / (stats.topSpeed * 1.3)) * dt;
  } else {
    car.speed -= stats.brake * 0.85 * dt;
  }
  car.speed = Math.max(0, car.speed);

  const here = sampleAt(data, car.s);
  const racingLine = Math.max(-ROAD_HALF_WIDTH + 1.6, Math.min(ROAD_HALF_WIDTH - 1.6, -here.curvature * 260 * driver.aggression + driver.lineOffset));
  let targetLateral = racingLine;
  if (driver.mistakeTime > 0) targetLateral += driver.mistakeSide * 3.4;
  targetLateral = Math.max(-WALL_OFFSET + 1.4, Math.min(WALL_OFFSET - 1.4, targetLateral));

  const lateralError = targetLateral - car.lateral;
  car.steerVisual = Math.max(-1, Math.min(1, lateralError * 0.35));
  car.lateralVel += lateralError * 6.5 * dt;
  car.lateralVel -= car.lateralVel * 3.4 * dt;
  car.lateral += car.lateralVel * dt;

  car.drifting = Math.abs(ahead.curvature) > 0.02 && car.speed > 24 && driver.aggression > 0.62;
  car.driftAngle += ((car.drifting ? -car.steerVisual * 0.3 : 0) - car.driftAngle) * Math.min(1, dt * 5);
  car.offTrack = Math.abs(car.lateral) > ROAD_HALF_WIDTH + 0.6;
  if (car.offTrack) car.speed -= car.speed * 0.5 * dt;
  car.scraping = false;
  if (Math.abs(car.lateral) > WALL_OFFSET - 0.9) {
    car.lateral = Math.sign(car.lateral) * (WALL_OFFSET - 0.9);
    car.lateralVel = 0;
    car.speed *= (1 - dt * 0.8);
  }

  car.s += car.speed * dt;
  car.s = ((car.s % data.length) + data.length) % data.length;
  const L = data.length;
  if (car.s > L * 0.4 && car.s < L * 0.6) car.passedHalf = true;
  const crossed = car.prevS > L * 0.8 && car.s < L * 0.2;
  if (crossed && car.passedHalf) {
    const lapTime = raceTime - car.lapStartTime;
    if (lapTime > 5 && lapTime < car.bestLap) car.bestLap = lapTime;
    car.lastLap = lapTime;
    car.lap += 1;
    car.lapStartTime = raceTime;
    car.passedHalf = false;
    if (car.lap > 3 && !car.finished) { car.finished = true; car.finishTime = raceTime; }
  }
  car.prevS = car.s;
  car.totalProgress = (car.lap - 1) * L + car.s;
  if (car.lap === 1 && car.s > L * 0.8 && raceTime < 2) car.totalProgress = car.s - L;
}

export function rankCars(cars) {
  const sorted = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  sorted.forEach((car, i) => { car.position = i + 1; });
  return sorted;
}

export function gapToCarAhead(player, ranked) {
  const idx = ranked.indexOf(player);
  if (idx <= 0) return null;
  const ahead = ranked[idx - 1];
  const meters = ahead.totalProgress - player.totalProgress;
  const seconds = player.speed > 4 ? meters / player.speed : meters / 20;
  return { name: ahead.displayName || ahead.id, meters, seconds };
}
