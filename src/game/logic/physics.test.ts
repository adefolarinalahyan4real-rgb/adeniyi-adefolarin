import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrackGeometry,
  CarPhysicsState,
  computeAIControl,
  computeEffectiveCarStats,
  evaluateRaceOutcome,
  LapTrackingState,
  projectPointToTrack,
  rewindCarAlongTrack,
  stepCarKinematics,
  stepFinishedCarPark,
  stepRaceLapProgress,
  triggerOilSpin,
  updateLapProgress,
} from './physics';
import { CARS } from '../data/cars';
import { TRACKS } from '../data/tracks';

function makeCarState(overrides?: Partial<CarPhysicsState>): CarPhysicsState {
  return {
    x: 500,
    y: 400,
    vx: 0,
    vy: 0,
    angle: 0,
    speed: 0,
    nitro: 100,
    isNitroActive: false,
    isDrifting: false,
    isSpinning: false,
    spinElapsed: 0,
    spinDuration: 0.8,
    spinStartAngle: 0,
    spinTargetAngle: 0,
    oilImmunityTimer: 0,
    slowTimer: 0,
    jumpTimer: 0,
    shieldTimer: 0,
    magnetTimer: 0,
    health: 100,
    ...overrides,
  };
}

test('spline geometry builds closed loop with positive totalLength', () => {
  const track = TRACKS[0];
  const geom = buildTrackGeometry(track.waypoints, track.roadWidth);
  assert.ok(geom.samples.length > 100);
  assert.ok(geom.totalLength > 2500);
  const proj = projectPointToTrack(track.waypoints[0].x, track.waypoints[0].y, geom);
  assert.ok(proj.lateralDist < 15);
});

test('lap progress increments cleanly across start/finish wrap', () => {
  const total = 4000;
  const forward = updateLapProgress(3850, 120, total, 0);
  assert.equal(forward.nextLap, 1);
  assert.equal(forward.crossedFinishForward, true);

  const mid = updateLapProgress(1100, 1300, total, 1);
  assert.equal(mid.nextLap, 1);
  assert.equal(mid.crossedFinishForward, false);
});

test('car kinematics accelerates, steers, and drains nitro', () => {
  const stats = computeEffectiveCarStats(CARS[0], { engine: 2, turbo: 1, tires: 1, brakes: 0 });
  let state = makeCarState();

  for (let i = 0; i < 20; i++) {
    state = stepCarKinematics(
      state,
      { accelerate: true, brake: false, left: false, right: true, nitro: true },
      stats,
      false,
      0.03
    );
  }

  assert.ok(state.speed > 120);
  assert.ok(state.angle > 0);
  assert.ok(state.nitro < 100);
});

test('oil spill triggers exactly one 360-degree spin (~0.8s), disables steering during spin, reduces speed, and restores controls with 2s cooldown', () => {
  const stats = computeEffectiveCarStats(CARS[0]);
  const initialAngle = 0.4;

  // High speed test
  let state = makeCarState({
    angle: initialAngle,
    vx: Math.cos(initialAngle) * 420,
    vy: Math.sin(initialAngle) * 420,
    speed: 420,
  });

  state = triggerOilSpin(state, 0.8);
  assert.equal(state.isSpinning, true);
  assert.equal(state.spinStartAngle, initialAngle);
  assert.ok(Math.abs(state.spinTargetAngle - (initialAngle + Math.PI * 2)) < 1e-6);

  // Attempting to trigger another spin mid-spin must be ignored
  const retriggered = triggerOilSpin(state, 0.8);
  assert.equal(retriggered.spinStartAngle, initialAngle);

  // Step 0.4s (halfway): still spinning, steering input ignored, speed reduced
  for (let i = 0; i < 20; i++) {
    state = stepCarKinematics(
      state,
      { accelerate: true, brake: false, left: true, right: false, nitro: true },
      stats,
      false,
      0.02
    );
    // Repeated oil collision during spin must not restart spin
    state = triggerOilSpin(state, 0.8);
  }
  assert.equal(state.isSpinning, true);
  assert.ok(state.angle > initialAngle && state.angle < initialAngle + Math.PI * 2);
  assert.ok(state.speed < 420);

  // Finish the remaining 0.4s (total 0.8s)
  for (let i = 0; i < 20; i++) {
    state = stepCarKinematics(
      state,
      { accelerate: true, brake: false, left: true, right: false, nitro: false },
      stats,
      false,
      0.02
    );
  }

  assert.equal(state.isSpinning, false);
  assert.ok(Math.abs(state.angle - (initialAngle + Math.PI * 2)) < 1e-6);
  assert.ok(state.oilImmunityTimer > 1.9);

  // Immediate oil collision right after spin finishes must be blocked by 2s cooldown
  const duringCooldown = triggerOilSpin(state, 0.8);
  assert.equal(duringCooldown.isSpinning, false);

  // Controls work normally right after spin: accelerate + steer right
  const angleAfterSpin = state.angle;
  const speedAfterSpin = state.speed;
  for (let i = 0; i < 15; i++) {
    state = stepCarKinematics(
      state,
      { accelerate: true, brake: false, left: false, right: true, nitro: false },
      stats,
      false,
      0.03
    );
  }
  assert.ok(state.speed > speedAfterSpin);
  assert.ok(state.angle > angleAfterSpin);

  // Brake & reverse also work normally after spin
  for (let i = 0; i < 60; i++) {
    state = stepCarKinematics(
      state,
      { accelerate: false, brake: true, left: false, right: false, nitro: false },
      stats,
      false,
      0.03
    );
  }
  const cos = Math.cos(state.angle);
  const sin = Math.sin(state.angle);
  const forwardVel = state.vx * cos + state.vy * sin;
  assert.ok(forwardVel < 0); // Reversing!

  // After 2s immunity elapses, hitting another oil spill triggers a fresh single 360 spin
  state.oilImmunityTimer = 0;
  const secondSpin = triggerOilSpin(state, 0.8);
  assert.equal(secondSpin.isSpinning, true);
});

test('low speed oil spill collision completes one 360-degree spin and recovers', () => {
  const stats = computeEffectiveCarStats(CARS[0]);
  let state = makeCarState({ angle: 0, vx: 60, vy: 0, speed: 60 });
  state = triggerOilSpin(state, 0.8);

  for (let i = 0; i < 45; i++) {
    state = stepCarKinematics(
      state,
      { accelerate: true, brake: false, left: false, right: false, nitro: false },
      stats,
      false,
      0.02
    );
  }

  assert.equal(state.isSpinning, false);
  assert.ok(Math.abs(state.angle - Math.PI * 2) < 1e-6);
});

test('evaluateRaceOutcome validates career objectives and calculates rewards', () => {
  const coinWin = evaluateRaceOutcome({
    config: {
      mode: 'career',
      trackId: 'jungle_valley',
      laps: 3,
      aiCount: 4,
      aiDifficulty: 0.7,
      rewardCoins: 200,
      objective: { type: 'collect_coins', targetValue: 8, description: 'Collect 8 coins' },
    },
    playerPosition: 2,
    totalRacers: 5,
    elapsedMs: 55000,
    coinsInRace: 9,
    crashesInRace: 0,
    nitroUses: 2,
  });
  assert.equal(coinWin.won, true);
  assert.equal(coinWin.objectiveMet, true);
  assert.ok(coinWin.coinsEarned >= 290);

  const noCrashFail = evaluateRaceOutcome({
    config: {
      mode: 'career',
      trackId: 'desert_storm',
      laps: 3,
      aiCount: 4,
      aiDifficulty: 0.75,
      rewardCoins: 250,
      objective: { type: 'no_crash', targetValue: 0, description: 'No crashes' },
    },
    playerPosition: 1,
    totalRacers: 5,
    elapsedMs: 52000,
    coinsInRace: 4,
    crashesInRace: 2,
    nitroUses: 1,
  });
  assert.equal(noCrashFail.won, false);
  assert.equal(noCrashFail.objectiveMet, false);
});

test('stepRaceLapProgress enforces forward checkpoints, blocks cheating/backwards crossings, and locks at lap 2 FINISHED', () => {
  const total = 4000;
  let lapState: LapTrackingState = {
    lap: -1,
    prevTrackDist: 3900,
    checkpointsCleared: 0,
    totalProgress: -100,
    raceState: 'RACING',
  };

  // Initial grid crossing enters Lap 1 (index 0)
  let step = stepRaceLapProgress(lapState, 50, total, 2);
  lapState = step.nextState;
  assert.equal(lapState.lap, 0);
  assert.equal(lapState.raceState, 'RACING');
  assert.equal(step.justFinished, false);

  // Backwards then forwards across finish line must NOT increment lap
  step = stepRaceLapProgress(lapState, 3920, total, 2);
  lapState = step.nextState;
  assert.equal(lapState.lap, 0);
  assert.ok(lapState.totalProgress < 0); // Must not jump ahead on leaderboard

  step = stepRaceLapProgress(lapState, 80, total, 2);
  lapState = step.nextState;
  assert.equal(lapState.lap, 0);
  assert.equal(step.crossedFinishForward, false);

  // Full forward circuit 1 -> crosses finish to Lap 2 (index 1)
  for (const dist of [1000, 2100, 3200, 3950]) {
    step = stepRaceLapProgress(lapState, dist, total, 2);
    lapState = step.nextState;
  }
  assert.equal(lapState.checkpointsCleared, 3);
  step = stepRaceLapProgress(lapState, 60, total, 2);
  lapState = step.nextState;
  assert.equal(lapState.lap, 1);
  assert.equal(step.crossedFinishForward, true);
  assert.equal(step.justFinished, false);

  // Full forward circuit 2 -> crosses finish and marks FINISHED at lap 2
  for (const dist of [950, 2000, 3100, 3980]) {
    step = stepRaceLapProgress(lapState, dist, total, 2);
    lapState = step.nextState;
  }
  step = stepRaceLapProgress(lapState, 40, total, 2);
  lapState = step.nextState;
  assert.equal(lapState.lap, 2);
  assert.equal(lapState.raceState, 'FINISHED');
  assert.equal(step.justFinished, true);

  // Attempting to continue driving must NEVER start lap 3
  for (const dist of [1000, 2000, 3100, 3950, 50]) {
    step = stepRaceLapProgress(lapState, dist, total, 2);
    lapState = step.nextState;
    assert.equal(lapState.lap, 2);
    assert.equal(lapState.raceState, 'FINISHED');
    assert.equal(step.justFinished, false);
  }
});

test('all AI opponents complete 2 laps, stop AI control at FINISHED, park cleanly, and never start lap 3', () => {
  const track = TRACKS[0];
  const geom = buildTrackGeometry(track.waypoints, track.roadWidth);
  const { samples, totalLength, roadWidth } = geom;
  const n = samples.length;
  const targetLaps = 2;

  const aiRacers = [0, 1, 2].map((i) => {
    const sampleIdx = (n - 6 - i * 3 + n) % n;
    const s = samples[sampleIdx];
    const lateral = (i % 2 === 0 ? -1 : 1) * (roadWidth * 0.16);
    const stats = computeEffectiveCarStats(CARS[(i + 1) % CARS.length]);
    const diff = 0.8 + i * 0.08; // Distinct speeds so order & winner are deterministic
    const sx = s.x + s.nx * lateral;
    const sy = s.y + s.ny * lateral;
    return {
      id: `ai-${i}`,
      stats: { ...stats, maxSpeed: stats.maxSpeed * diff, accel: stats.accel * diff },
      physics: makeCarState({ x: sx, y: sy, angle: s.angle }),
      lapState: {
        lap: -1,
        prevTrackDist: s.distFromStart,
        checkpointsCleared: 0 as 0 | 1 | 2 | 3,
        totalProgress: s.distFromStart - totalLength,
        raceState: 'RACING' as LapTrackingState['raceState'],
      },
      sampleIdx,
      laneOffset: lateral,
      finishTimeMs: 0,
      bayX: sx,
      bayY: sy,
      bayAngle: s.angle,
      aiCallsAfterFinish: 0,
    };
  });

  const dt = 0.04;
  let elapsedMs = 0;

  // Simulate up to 140s so all 3 AI racers finish 2 laps and park
  for (let step = 0; step < 3500; step++) {
    elapsedMs += dt * 1000;
    for (let idx = 0; idx < aiRacers.length; idx++) {
      const r = aiRacers[idx];
      if (r.lapState.raceState === 'FINISHED') {
        r.physics = stepFinishedCarPark(r.physics, r.bayX, r.bayY, r.bayAngle, dt);
        continue;
      }

      const input = computeAIControl(r.physics, geom, r.sampleIdx, r.laneOffset, 0.9);
      const projBefore = projectPointToTrack(r.physics.x, r.physics.y, geom);
      r.sampleIdx = projBefore.sampleIndex;
      r.physics = stepCarKinematics(
        r.physics,
        input,
        r.stats,
        projBefore.lateralDist > roadWidth * 0.5,
        dt
      );

      const projAfter = projectPointToTrack(r.physics.x, r.physics.y, geom);
      const lapRes = stepRaceLapProgress(r.lapState, projAfter.trackDist, totalLength, targetLaps);
      r.lapState = lapRes.nextState;

      if (lapRes.justFinished) {
        r.finishTimeMs = elapsedMs;
        const baySample = samples[(8 + idx * 2) % n];
        r.bayX = baySample.x + baySample.nx * (roadWidth * 0.4);
        r.bayY = baySample.y + baySample.ny * (roadWidth * 0.4);
        r.bayAngle = baySample.angle;
      }
    }
  }

  for (const r of aiRacers) {
    assert.equal(r.lapState.raceState, 'FINISHED');
    assert.equal(r.lapState.lap, 2); // Never starts lap 3
    assert.ok(r.finishTimeMs > 5000);
    assert.equal(r.physics.speed, 0); // Safely parked at rest
  }

  const sorted = [...aiRacers].sort((a, b) => a.finishTimeMs - b.finishTimeMs);
  assert.equal(sorted[0].id, 'ai-2'); // Highest difficulty AI finished first
});

test('rewindCarAlongTrack moves car back 5 spline steps, wraps cleanly, zeroes velocity, and clears spin', () => {
  const track = TRACKS[0];
  const geom = buildTrackGeometry(track.waypoints, track.roadWidth);
  const n = geom.samples.length;

  // Normal mid-track rewind by 5 steps
  const midIdx = 42;
  const sMid = geom.samples[midIdx];
  const midCar = makeCarState({
    x: sMid.x,
    y: sMid.y,
    vx: 280,
    vy: 140,
    speed: 313,
    isSpinning: true,
    isNitroActive: true,
  });
  const resMid = rewindCarAlongTrack(midCar, geom, 5);
  assert.equal(resMid.sampleIndex, midIdx - 5);
  assert.equal(resMid.nextState.speed, 0);
  assert.equal(resMid.nextState.vx, 0);
  assert.equal(resMid.nextState.vy, 0);
  assert.equal(resMid.nextState.isSpinning, false);
  assert.equal(resMid.nextState.isNitroActive, false);
  assert.equal(resMid.trackDist, geom.samples[midIdx - 5].distFromStart);

  // Wrap-around right after start line (index 2 -> n - 3)
  const nearStart = geom.samples[2];
  const wrapCar = makeCarState({ x: nearStart.x, y: nearStart.y, speed: 200 });
  const resWrap = rewindCarAlongTrack(wrapCar, geom, 5);
  assert.equal(resWrap.sampleIndex, n - 3);
  assert.ok(resWrap.nextState.speed === 0);
});

