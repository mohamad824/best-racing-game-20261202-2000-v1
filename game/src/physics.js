import { ROAD_HALF_WIDTH, WALL_OFFSET, sampleAt, curvatureAhead, optimalSpeedForCurvature } from './track.js';

export function createCarState(id, typeId, stats) {
  return {
    id, typeId, stats,
    s: 0, lateral: 0, lateralVel: 0, speed: 0,
    lap: 1, totalProgress: 0, prevS: 0, passedHalf: false,
    finished: false, finishTime: 0,
    drifting: false, driftAngle: 0, driftScore: 0, driftChain: 0,
    boostMeter: 0, boosting: false, slipstream: false,
    scraping: false, offTrack: false, wrongWay: false,
    lapStartTime: 0, bestLap: Infinity, lastLap: 0,
    steerVisual: 0, braking: false, throttle: 0,
    gridIndex: 0,
  };
}

export function placeOnGrid(car, gridIndex, trackLength) {
  const row = Math.floor(gridIndex / 2);
  const col = gridIndex % 2;
  car.s = ((trackLength - 14 - row * 8) % trackLength + trackLength) % trackLength;
  car.prevS = car.s;
  car.lateral = col === 0 ? -3.2 : 3.2;
  car.lateralVel = 0;
  car.speed = 0;
  car.lap = 1;
  car.passedHalf = false;
  car.totalProgress = -14 - row * 8;
  car.finished = false;
  car.gridIndex = gridIndex;
}

function updateLapTracking(car, data, raceTime) {
  const L = data.length;
  if (car.s > L * 0.4 && car.s < L * 0.6) car.passedHalf = true;
  const crossedForward = car.prevS > L * 0.8 && car.s < L * 0.2;
  if (crossedForward && car.passedHalf) {
    const lapTime = raceTime - car.lapStartTime;
    car.lastLap = lapTime;
    if (lapTime > 5 && lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap += 1;
    car.lapStartTime = raceTime;
    car.passedHalf = false;
    if (car.lap > 3 && !car.finished) {
      car.finished = true;
      car.finishTime = raceTime;
    }
    car.justCrossedLine = true;
  } else {
    car.justCrossedLine = false;
  }
  car.prevS = car.s;
  car.totalProgress = (car.lap - 1) * L + car.s;
  if (car.gridIndex >= 0 && car.lap === 1 && car.s > L * 0.8 && raceTime < 2) {
    car.totalProgress = car.s - L;
  }
}

export function stepPlayerPhysics(car, input, data, dt, raceTime, events) {
  const stats = car.stats;
  const sm = sampleAt(data, car.s);
  const speedKmh = car.speed * 3.6;
  car.braking = input.brake;
  car.throttle = input.throttle ? 1 : 0;

  let topSpeed = stats.topSpeed;
  if (car.boosting && car.boostMeter > 0) topSpeed += 14;
  car.offTrack = Math.abs(car.lateral) > ROAD_HALF_WIDTH + 0.6;
  if (car.offTrack) topSpeed = Math.min(topSpeed, 24);

  if (input.throttle) {
    const accel = stats.accel * (1 - Math.max(0, car.speed) / (topSpeed * 1.25));
    car.speed += accel * dt;
  }
  if (input.brake) {
    if (car.speed > 0.5) car.speed -= stats.brake * dt;
    else car.speed = Math.max(car.speed - 9 * dt, -9);
  }
  if (!input.throttle && !input.brake) {
    car.speed -= car.speed * 0.22 * dt + 0.4 * dt;
    if (Math.abs(car.speed) < 0.15) car.speed = 0;
  }
  if (car.offTrack && car.speed > 0) car.speed -= car.speed * 0.9 * dt;
  if (car.drifting) car.speed -= car.speed * 0.12 * dt;
  if (car.boosting && car.boostMeter > 0 && input.boost) {
    car.speed += 16 * dt;
    car.boostMeter = Math.max(0, car.boostMeter - dt * 0.45);
    if (car.boostMeter <= 0) car.boosting = false;
  } else if (car.boosting && !input.boost) {
    car.boosting = false;
  }
  car.speed = Math.min(car.speed, topSpeed + (car.boosting ? 8 : 0));

  const steerInput = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const speedFactor = Math.min(1, Math.abs(car.speed) / 18);
  const steerAuthority = (1.15 - Math.min(0.55, Math.abs(car.speed) / 160)) * speedFactor;
  car.steerVisual += (steerInput - car.steerVisual) * Math.min(1, dt * 10);

  const ahead = curvatureAhead(data, car.s, 34 + Math.abs(car.speed) * 0.7);
  const optimal = optimalSpeedForCurvature(ahead.curvature, stats.grip);
  const excess = car.speed - optimal;
  let outwardPush = 0;
  if (excess > 0 && car.speed > 8) {
    outwardPush = Math.sign(ahead.curvature) * Math.min(9, excess * 0.22);
    if (!car.drifting) car.speed -= excess * 0.12 * dt;
  }

  const wantDrift = input.drift && car.speed > 16 && steerInput !== 0;
  if (wantDrift && !car.drifting) { car.drifting = true; car.driftChain = 0; }
  if (car.drifting) {
    car.driftAngle += (-steerInput * 0.55 * stats.drift - car.driftAngle) * Math.min(1, dt * 6);
    car.driftChain += dt * Math.abs(car.speed) * 0.9;
    car.driftScore += dt * Math.abs(car.speed) * 1.6 * stats.drift;
    if (!input.drift || car.speed < 9) {
      car.drifting = false;
      if (car.driftChain > 30) events.push({ type: 'drift', points: Math.round(car.driftChain) });
      car.driftChain = 0;
    }
  } else {
    car.driftAngle += (0 - car.driftAngle) * Math.min(1, dt * 8);
  }

  const lateralAccel = steerInput * 26 * steerAuthority * (car.drifting ? 1.35 : 1) + outwardPush * 2.2;
  car.lateralVel += lateralAccel * dt;
  car.lateralVel -= car.lateralVel * (car.drifting ? 1.4 : 4.2) * dt;
  car.lateral += car.lateralVel * dt * Math.max(0.25, Math.min(1, Math.abs(car.speed) / 14 + 0.25));

  car.scraping = false;
  if (Math.abs(car.lateral) > WALL_OFFSET - 0.9) {
    car.lateral = Math.sign(car.lateral) * (WALL_OFFSET - 0.9);
    if (Math.abs(car.lateralVel) > 2.2 && car.speed > 10) {
      car.scraping = true;
      car.speed *= (1 - 1.5 * dt);
      events.push({ type: 'scrape' });
    }
    car.lateralVel = 0;
  }

  car.s += car.speed * dt * (car.drifting ? 0.96 : 1);
  car.s = ((car.s % data.length) + data.length) % data.length;
  car.wrongWay = car.speed < -1.5;
  updateLapTracking(car, data, raceTime);
  return { speedKmh, optimalSpeed: optimal, curvature: ahead.curvature };
}

export function updateSlipstream(player, rivals, dt, events) {
  let inSlip = false;
  for (const rival of rivals) {
    let gap = rival.totalProgress - player.totalProgress;
    if (gap > 2 && gap < 16 && Math.abs(rival.lateral - player.lateral) < 2.1 && player.speed > 18) {
      inSlip = true;
      break;
    }
  }
  if (inSlip && !player.slipstream) events.push({ type: 'slipstream' });
  player.slipstream = inSlip;
  if (inSlip) player.boostMeter = Math.min(1, player.boostMeter + dt * 0.28);
  return inSlip;
}

export function resetCarToTrack(car, data) {
  car.lateral = 0;
  car.lateralVel = 0;
  car.speed = Math.min(car.speed, 8);
  car.drifting = false;
  car.driftAngle = 0;
}
