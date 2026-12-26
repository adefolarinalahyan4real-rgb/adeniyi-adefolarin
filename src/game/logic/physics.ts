import { CarSpec, CarUpgrades, RaceConfig, RacerRaceState, Vec2 } from '../types';

export interface SplineSample {
  x: number;
  y: number;
  tx: number; // unit tangent x
  ty: number; // unit tangent y
  nx: number; // unit normal x
  ny: number; // unit normal y
  angle: number;
  distFromStart: number;
}

export interface TrackGeometry {
  samples: SplineSample[];
  totalLength: number;
  roadWidth: number;
}

export interface EffectiveCarStats {
  maxSpeed: number;     // px/s
  accel: number;        // px/s^2
  reverseSpeed: number; // px/s
  brakeDecel: number;   // px/s^2
  turnRate: number;     // rad/s
  grip: number;         // 0..1 lateral damping
  nitroBoost: number;   // multiplier e.g. 1.38
  nitroCapacity: number;
}

export interface CarPhysicsState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  nitro: number; // 0..nitroCapacity
  isNitroActive: boolean;
  isDrifting: boolean;
  isSpinning: boolean;
  spinElapsed: number;
  spinDuration: number;
  spinStartAngle: number;
  spinTargetAngle: number;
  oilImmunityTimer: number;
  slowTimer: number;
  jumpTimer: number;
  shieldTimer: number;
  magnetTimer: number;
  health: number; // 0..100
}

export interface CarControlInput {
  accelerate: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  nitro: boolean;
}

function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function buildTrackGeometry(
  waypoints: Vec2[],
  roadWidth: number,
  stepsPerSegment = 28
): TrackGeometry {
  const n = waypoints.length;
  const rawPoints: Vec2[] = [];

  for (let i = 0; i < n; i++) {
    const p0 = waypoints[(i - 1 + n) % n];
    const p1 = waypoints[i];
    const p2 = waypoints[(i + 1) % n];
    const p3 = waypoints[(i + 2) % n];

    for (let s = 0; s < stepsPerSegment; s++) {
      rawPoints.push(catmullRom(p0, p1, p2, p3, s / stepsPerSegment));
    }
  }

  const samples: SplineSample[] = [];
  let accumDist = 0;
  const m = rawPoints.length;

  for (let i = 0; i < m; i++) {
    const curr = rawPoints[i];
    const prev = rawPoints[(i - 1 + m) % m];
    const next = rawPoints[(i + 1) % m];

    if (i > 0) {
      accumDist += Math.hypot(curr.x - prev.x, curr.y - prev.y);
    }

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;

    samples.push({
      x: curr.x,
      y: curr.y,
      tx,
      ty,
      nx: -ty,
      ny: tx,
      angle: Math.atan2(ty, tx),
      distFromStart: accumDist,
    });
  }

  const closingDist = Math.hypot(
    rawPoints[0].x - rawPoints[m - 1].x,
    rawPoints[0].y - rawPoints[m - 1].y
  );

  return {
    samples,
    totalLength: accumDist + closingDist,
    roadWidth,
  };
}

export function projectPointToTrack(
  x: number,
  y: number,
  geometry: TrackGeometry,
  hintIndex?: number
): {
  sampleIndex: number;
  trackDist: number;
  lateralDist: number;
  signedOffset: number;
  sample: SplineSample;
} {
  const { samples, roadWidth } = geometry;
  const n = samples.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (typeof hintIndex === 'number' && hintIndex >= 0 && hintIndex < n) {
    const window = 22;
    for (let offset = -window; offset <= window; offset++) {
      const idx = (hintIndex + offset + n) % n;
      const dx = x - samples[idx].x;
      const dy = y - samples[idx].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
  }

  const fallbackThresh = roadWidth * 0.9;
  if (bestDistSq > fallbackThresh * fallbackThresh) {
    for (let i = 0; i < n; i++) {
      const dx = x - samples[i].x;
      const dy = y - samples[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  }

  const s = samples[bestIdx];
  const dx = x - s.x;
  const dy = y - s.y;
  const signedOffset = dx * s.nx + dy * s.ny;

  return {
    sampleIndex: bestIdx,
    trackDist: s.distFromStart,
    lateralDist: Math.sqrt(bestDistSq),
    signedOffset,
    sample: s,
  };
}

export function updateLapProgress(
  prevTrackDist: number,
  currTrackDist: number,
  totalLength: number,
  currentLap: number
): { nextLap: number; totalProgress: number; crossedFinishForward: boolean } {
  const half = totalLength * 0.5;
  let nextLap = currentLap;
  let crossedFinishForward = false;

  if (prevTrackDist > totalLength * 0.75 && currTrackDist < totalLength * 0.25) {
    nextLap += 1;
    crossedFinishForward = true;
  } else if (prevTrackDist < totalLength * 0.25 && currTrackDist > totalLength * 0.75 && prevTrackDist - currTrackDist < -half) {
    nextLap = Math.max(0, nextLap - 1);
  }

  return {
    nextLap,
    totalProgress: nextLap * totalLength + currTrackDist,
    crossedFinishForward,
  };
}

export interface LapTrackingState {
  lap: number;
  prevTrackDist: number;
  checkpointsCleared: 0 | 1 | 2 | 3;
  totalProgress: number;
  raceState: RacerRaceState;
}

export function stepRaceLapProgress(
  state: LapTrackingState,
  currTrackDist: number,
  totalLength: number,
  targetLaps: number
): {
  nextState: LapTrackingState;
  crossedFinishForward: boolean;
  justFinished: boolean;
} {
  if (state.raceState === 'FINISHED') {
    return {
      nextState: {
        ...state,
        lap: targetLaps,
        totalProgress: targetLaps * totalLength,
      },
      crossedFinishForward: false,
      justFinished: false,
    };
  }

  let { lap, checkpointsCleared } = state;
  let raceState: RacerRaceState = state.raceState;
  const prev = state.prevTrackDist;
  const crossedForward = prev > totalLength * 0.75 && currTrackDist < totalLength * 0.25;
  const crossedBackward = prev < totalLength * 0.25 && currTrackDist > totalLength * 0.75;

  let crossedFinishForward = false;
  let justFinished = false;

  if (crossedForward) {
    if (lap < 0) {
      // Initial start-line crossing from the starting grid begins Lap 1 (index 0)
      lap = 0;
      checkpointsCleared = 0;
    } else if (checkpointsCleared === 3) {
      lap += 1;
      checkpointsCleared = 0;
      crossedFinishForward = true;
      if (lap >= targetLaps) {
        lap = targetLaps;
        raceState = 'FINISHED';
        justFinished = true;
      }
    }
  } else if (!crossedBackward && lap >= 0) {
    // Advance sequential forward checkpoints along the circuit (25%, 50%, 75%)
    const frac = totalLength > 0 ? currTrackDist / totalLength : 0;
    if (checkpointsCleared === 0 && frac >= 0.2 && frac < 0.52) {
      checkpointsCleared = 1;
    } else if (checkpointsCleared === 1 && frac >= 0.45 && frac < 0.78) {
      checkpointsCleared = 2;
    } else if (checkpointsCleared === 2 && frac >= 0.7) {
      checkpointsCleared = 3;
    }
  }

  let totalProgress: number;
  if (raceState === 'FINISHED') {
    totalProgress = targetLaps * totalLength;
  } else if (lap < 0) {
    totalProgress = currTrackDist - totalLength;
  } else if (checkpointsCleared === 0 && currTrackDist > totalLength * 0.75) {
    // Reversed slightly behind start line on current lap — prevent false leaderboard jump
    totalProgress = lap * totalLength + (currTrackDist - totalLength);
  } else {
    totalProgress = lap * totalLength + currTrackDist;
  }

  return {
    nextState: {
      lap,
      prevTrackDist: currTrackDist,
      checkpointsCleared,
      totalProgress,
      raceState,
    },
    crossedFinishForward,
    justFinished,
  };
}

export function stepFinishedCarPark(
  state: CarPhysicsState,
  bayX: number,
  bayY: number,
  bayAngle: number,
  dt: number
): CarPhysicsState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const next = { ...state };
  next.isNitroActive = false;
  next.isDrifting = false;
  next.isSpinning = false;
  next.spinElapsed = 0;
  next.oilImmunityTimer = 0;
  next.slowTimer = 0;
  next.jumpTimer = 0;

  const dx = bayX - next.x;
  const dy = bayY - next.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 8 && next.speed < 20) {
    next.x = bayX;
    next.y = bayY;
    next.vx = 0;
    next.vy = 0;
    next.speed = 0;
    next.angle = bayAngle;
    return next;
  }

  // Smoothly pull off toward the designated finishing bay and decelerate to zero
  const pullSpeed = Math.min(180, dist * 2.4);
  const targetVx = dist > 1 ? (dx / dist) * pullSpeed : 0;
  const targetVy = dist > 1 ? (dy / dist) * pullSpeed : 0;
  const blend = Math.min(1, clampedDt * 4.5);

  next.vx = next.vx + (targetVx - next.vx) * blend;
  next.vy = next.vy + (targetVy - next.vy) * blend;
  next.vx *= Math.pow(0.28, clampedDt);
  next.vy *= Math.pow(0.28, clampedDt);

  next.x += next.vx * clampedDt;
  next.y += next.vy * clampedDt;
  next.speed = Math.hypot(next.vx, next.vy);

  const angleDiff = normalizeAngle(bayAngle - next.angle);
  next.angle += angleDiff * Math.min(1, clampedDt * 5);

  if (next.speed < 4 && dist < 16) {
    next.vx = 0;
    next.vy = 0;
    next.speed = 0;
  }

  return next;
}

export function computeEffectiveCarStats(
  car: CarSpec,
  upgrades?: CarUpgrades
): EffectiveCarStats {
  const u = upgrades ?? { engine: 0, turbo: 0, tires: 0, brakes: 0 };
  const topSpeedRating = car.stats.topSpeed + u.engine * 3.5;
  const accelRating = car.stats.acceleration + u.turbo * 4;
  const handlingRating = car.stats.handling + u.tires * 3.5;
  const brakingRating = car.stats.braking + u.brakes * 4;

  return {
    maxSpeed: 330 + topSpeedRating * 2.55,
    accel: 320 + accelRating * 4.4,
    reverseSpeed: 155,
    brakeDecel: 440 + brakingRating * 4.6,
    turnRate: 2.3 + (handlingRating / 100) * 1.45,
    grip: Math.min(0.95, 0.72 + (handlingRating / 100) * 0.2),
    nitroBoost: 1.32 + u.turbo * 0.03,
    nitroCapacity: 100 + u.turbo * 12,
  };
}

export function triggerOilSpin(
  state: CarPhysicsState,
  duration = 0.8
): CarPhysicsState {
  if (state.isSpinning || state.oilImmunityTimer > 0) {
    return state;
  }
  return {
    ...state,
    isSpinning: true,
    spinElapsed: 0,
    spinDuration: duration,
    spinStartAngle: state.angle,
    spinTargetAngle: state.angle + Math.PI * 2,
    isNitroActive: false,
  };
}

export function stepCarKinematics(
  state: CarPhysicsState,
  input: CarControlInput,
  stats: EffectiveCarStats,
  isOffRoad: boolean,
  dt: number
): CarPhysicsState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const next = { ...state };

  next.oilImmunityTimer = Math.max(0, next.oilImmunityTimer - clampedDt);
  next.slowTimer = Math.max(0, next.slowTimer - clampedDt);
  next.jumpTimer = Math.max(0, next.jumpTimer - clampedDt);
  next.shieldTimer = Math.max(0, next.shieldTimer - clampedDt);
  next.magnetTimer = Math.max(0, next.magnetTimer - clampedDt);

  const nitroActive = input.nitro && next.nitro > 1 && !next.isSpinning;
  next.isNitroActive = nitroActive;
  if (nitroActive) {
    next.nitro = Math.max(0, next.nitro - 34 * clampedDt);
  } else {
    next.nitro = Math.min(stats.nitroCapacity, next.nitro + 6.5 * clampedDt);
  }

  let speedCap = stats.maxSpeed;
  if (nitroActive) speedCap *= stats.nitroBoost;
  if (isOffRoad && next.jumpTimer <= 0) speedCap *= 0.62;
  if (next.slowTimer > 0) speedCap *= 0.52;
  if (next.jumpTimer > 0) speedCap *= 1.15;

  if (next.isSpinning) {
    // Controlled 360-degree spin animation from spinStartAngle to spinTargetAngle
    next.spinElapsed += clampedDt;
    const duration = Math.max(0.1, next.spinDuration);
    const t = Math.min(1, next.spinElapsed / duration);
    // Smooth ease-out curve for crisp arcade spin feel
    const eased = 1 - Math.pow(1 - t, 1.35);

    next.angle =
      next.spinStartAngle + (next.spinTargetAngle - next.spinStartAngle) * eased;

    // Reduce speed smoothly along current travel vector without rotating velocity
    const drag = Math.pow(0.45, clampedDt);
    next.vx *= drag;
    next.vy *= drag;
    next.isDrifting = Math.hypot(next.vx, next.vy) > 100;

    if (next.spinElapsed >= duration) {
      next.angle = next.spinTargetAngle;
      next.isSpinning = false;
      next.spinElapsed = 0;
      next.oilImmunityTimer = 2.0;
    }

    next.x += next.vx * clampedDt;
    next.y += next.vy * clampedDt;
    next.speed = Math.hypot(next.vx, next.vy);
    return next;
  }

  const cos = Math.cos(next.angle);
  const sin = Math.sin(next.angle);

  let forwardSpeed = next.vx * cos + next.vy * sin;
  let lateralSpeed = -next.vx * sin + next.vy * cos;

  // Steering scales with motion so car doesn't spin in place when parked
  const speedNorm = Math.min(1, Math.abs(forwardSpeed) / 95);
  const steerDir = forwardSpeed >= -10 ? 1 : -1;
  let turnInput = 0;
  if (input.left) turnInput -= 1;
  if (input.right) turnInput += 1;

  next.angle += turnInput * steerDir * stats.turnRate * (0.28 + 0.72 * speedNorm) * clampedDt;

  if (input.accelerate) {
    const accelBoost = nitroActive ? 1.55 : 1.0;
    forwardSpeed += stats.accel * accelBoost * clampedDt;
  } else if (input.brake) {
    if (forwardSpeed > 25) {
      forwardSpeed = Math.max(0, forwardSpeed - stats.brakeDecel * clampedDt);
    } else {
      forwardSpeed = Math.max(-stats.reverseSpeed, forwardSpeed - stats.accel * 0.65 * clampedDt);
    }
  } else {
    // Natural rolling resistance
    forwardSpeed *= Math.pow(0.45, clampedDt);
    if (Math.abs(forwardSpeed) < 3) forwardSpeed = 0;
  }

  if (forwardSpeed > speedCap) {
    forwardSpeed += (speedCap - forwardSpeed) * Math.min(1, 6 * clampedDt);
  }

  // Lateral grip damping (drifting when lateral velocity is high)
  const lateralDamp = isOffRoad ? 3.5 : 4.5 + stats.grip * 7.5;
  lateralSpeed *= Math.exp(-lateralDamp * clampedDt);
  next.isDrifting = Math.abs(lateralSpeed) > 65 && Math.abs(forwardSpeed) > 150 && next.jumpTimer <= 0;

  const nCos = Math.cos(next.angle);
  const nSin = Math.sin(next.angle);
  next.vx = forwardSpeed * nCos - lateralSpeed * nSin;
  next.vy = forwardSpeed * nSin + lateralSpeed * nCos;

  next.x += next.vx * clampedDt;
  next.y += next.vy * clampedDt;
  next.speed = Math.hypot(next.vx, next.vy);

  return next;
}

export function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function computeAIControl(
  aiState: CarPhysicsState,
  geometry: TrackGeometry,
  currentSampleIdx: number,
  laneOffset: number,
  difficulty: number,
  avoidTarget?: { x: number; y: number }
): CarControlInput {
  const { samples } = geometry;
  const n = samples.length;
  const lookAheadSteps = Math.max(6, Math.round(7 + aiState.speed / 75));
  const targetSample = samples[(currentSampleIdx + lookAheadSteps) % n];
  const farSample = samples[(currentSampleIdx + lookAheadSteps * 2) % n];

  let targetX = targetSample.x + targetSample.nx * laneOffset;
  let targetY = targetSample.y + targetSample.ny * laneOffset;

  if (avoidTarget) {
    const dx = targetX - avoidTarget.x;
    const dy = targetY - avoidTarget.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 110 && dist > 1) {
      targetX += (dx / dist) * 65;
      targetY += (dy / dist) * 65;
    }
  }

  const desiredAngle = Math.atan2(targetY - aiState.y, targetX - aiState.x);
  const angleDiff = normalizeAngle(desiredAngle - aiState.angle);
  const curveSharpness = Math.abs(normalizeAngle(farSample.angle - targetSample.angle));

  const left = angleDiff < -0.09;
  const right = angleDiff > 0.09;
  const brake = curveSharpness > 0.95 && aiState.speed > 360 * difficulty;
  const accelerate = !brake;
  const nitro = curveSharpness < 0.14 && Math.abs(angleDiff) < 0.16 && aiState.nitro > 45 && difficulty >= 0.8;

  return { accelerate, brake, left, right, nitro };
}

export interface RaceEvaluationInput {
  config: RaceConfig;
  playerPosition: number;
  totalRacers: number;
  elapsedMs: number;
  coinsInRace: number;
  crashesInRace: number;
  nitroUses: number;
  bossPosition?: number;
}

export function evaluateRaceOutcome(input: RaceEvaluationInput): {
  won: boolean;
  objectiveMet: boolean;
  objectiveReason: string;
  coinsEarned: number;
  firstPlaceBonus: number;
} {
  const {
    config,
    playerPosition,
    elapsedMs,
    coinsInRace,
    crashesInRace,
    nitroUses,
    bossPosition,
  } = input;

  let won = playerPosition === 1;
  let objectiveMet = won;
  let objectiveReason = won ? '1st Place Finish!' : `Finished #${playerPosition}`;

  if (config.mode === 'timetrial') {
    won = true;
    objectiveMet = true;
    objectiveReason = `Time Trial Complete (${(elapsedMs / 1000).toFixed(2)}s)`;
  } else if (config.objective) {
    const obj = config.objective;
    switch (obj.type) {
      case 'finish_first':
        objectiveMet = playerPosition === 1;
        won = objectiveMet;
        objectiveReason = objectiveMet
          ? 'Finished 1st Place!'
          : `Needed 1st place (finished #${playerPosition})`;
        break;
      case 'top_three':
        objectiveMet = playerPosition <= 3;
        won = objectiveMet;
        objectiveReason = objectiveMet
          ? `Qualified in #${playerPosition}!`
          : `Needed Top 3 (finished #${playerPosition})`;
        break;
      case 'collect_coins': {
        const target = obj.targetValue ?? 10;
        objectiveMet = playerPosition <= 3 && coinsInRace >= target;
        won = objectiveMet;
        objectiveReason = objectiveMet
          ? `Collected ${coinsInRace}/${target} coins & finished #${playerPosition}!`
          : coinsInRace < target
            ? `Collected ${coinsInRace}/${target} coins`
            : `Needed Top 3 (finished #${playerPosition})`;
        break;
      }
      case 'time_limit': {
        const maxMs = (obj.targetValue ?? 60) * 1000;
        objectiveMet = elapsedMs <= maxMs;
        won = objectiveMet;
        objectiveReason = objectiveMet
          ? `Beat the ${(maxMs / 1000).toFixed(0)}s clock!`
          : `Over ${(maxMs / 1000).toFixed(0)}s limit`;
        break;
      }
      case 'no_crash':
        objectiveMet = playerPosition <= 3 && crashesInRace === 0;
        won = objectiveMet;
        objectiveReason = objectiveMet
          ? 'Clean Top 3 Drive!'
          : crashesInRace > 0
            ? `Hit ${crashesInRace} hazard(s)`
            : `Needed Top 3 (finished #${playerPosition})`;
        break;
      case 'limited_nitro': {
        const maxNitro = obj.targetValue ?? 3;
        objectiveMet = playerPosition === 1 && nitroUses <= maxNitro;
        won = objectiveMet;
        objectiveReason = objectiveMet
          ? `Won with ${nitroUses}/${maxNitro} nitro boosts!`
          : nitroUses > maxNitro
            ? `Used ${nitroUses}/${maxNitro} nitro boosts`
            : `Needed 1st place (finished #${playerPosition})`;
        break;
      }
      case 'beat_boss': {
        const beatBoss = bossPosition === undefined || playerPosition < bossPosition;
        objectiveMet = playerPosition === 1 && beatBoss;
        won = objectiveMet;
        objectiveReason = objectiveMet
          ? `Defeated ${obj.bossName ?? 'Rival Boss'}!`
          : `Needed 1st place ahead of ${obj.bossName ?? 'Boss'}`;
        break;
      }
    }
  } else if (config.mode === 'championship') {
    objectiveMet = playerPosition <= 3;
    won = playerPosition === 1;
    objectiveReason = `Finished #${playerPosition} in Championship Round`;
  }

  const baseReward = config.rewardCoins ?? (config.mode === 'timetrial' ? 80 : 120);
  const placementMultiplier =
    playerPosition === 1 ? 1.0 : playerPosition === 2 ? 0.65 : playerPosition === 3 ? 0.45 : 0.25;
  const firstPlaceBonus = playerPosition === 1 && config.mode !== 'timetrial' ? 75 : 0;
  const raceCoins = coinsInRace * 10;
  const earned = Math.round(
    (won ? baseReward : baseReward * placementMultiplier) + raceCoins + firstPlaceBonus
  );

  return {
    won,
    objectiveMet,
    objectiveReason,
    coinsEarned: earned,
    firstPlaceBonus,
  };
}

export function rewindCarAlongTrack(
  state: CarPhysicsState,
  geometry: TrackGeometry,
  stepsBack = 5
): {
  nextState: CarPhysicsState;
  sampleIndex: number;
  trackDist: number;
} {
  const { samples, roadWidth } = geometry;
  const n = samples.length;
  const proj = projectPointToTrack(state.x, state.y, geometry);
  const safeSteps = Math.max(1, Math.floor(stepsBack));
  const targetIdx = ((proj.sampleIndex - safeSteps) % n + n) % n;
  const s = samples[targetIdx];
  const maxLateral = roadWidth * 0.32;
  const clampedOffset = Math.max(-maxLateral, Math.min(maxLateral, proj.signedOffset));

  return {
    nextState: {
      ...state,
      x: s.x + s.nx * clampedOffset,
      y: s.y + s.ny * clampedOffset,
      vx: 0,
      vy: 0,
      angle: s.angle,
      speed: 0,
      isNitroActive: false,
      isDrifting: false,
      isSpinning: false,
      spinElapsed: 0,
      spinStartAngle: s.angle,
      spinTargetAngle: s.angle,
    },
    sampleIndex: targetIdx,
    trackDist: s.distFromStart,
  };
}

