import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRaceResultToSave,
  claimDailyReward,
  createInitialSaveData,
  purchaseCar,
  purchaseSkin,
  upgradeCarPart,
} from './storage';
import { CARS } from '../data/cars';

test('car purchase, upgrade, and skin purchase deduct coins and persist state', () => {
  let save = createInitialSaveData();
  save.coins = 2000;

  const carRes = purchaseCar(save, CARS[1].id);
  assert.equal(carRes.ok, true);
  save = carRes.save;
  assert.ok(save.purchasedCars.includes(CARS[1].id));
  assert.equal(save.selectedCarId, CARS[1].id);
  assert.equal(save.coins, 2000 - CARS[1].price);

  const upgRes = upgradeCarPart(save, CARS[1].id, 'engine');
  assert.equal(upgRes.ok, true);
  save = upgRes.save;
  assert.equal(save.carUpgrades[CARS[1].id].engine, 1);

  const skinRes = purchaseSkin(save, 'racing_stripes');
  assert.equal(skinRes.ok, true);
  save = skinRes.save;
  assert.ok(save.unlockedSkins.includes('racing_stripes'));
  assert.equal(save.carSkins[CARS[1].id], 'racing_stripes');
});

test('daily reward can only be claimed once per calendar date', () => {
  let save = createInitialSaveData();
  const initialCoins = save.coins;

  const first = claimDailyReward(save, '2026-12-12');
  assert.ok(first.reward > 0);
  save = first.save;
  assert.equal(save.coins, initialCoins + first.reward);

  const duplicate = claimDailyReward(save, '2026-12-12');
  assert.equal(duplicate.reward, 0);
  assert.equal(duplicate.save.coins, save.coins);
});

test('career boss level completion unlocks next world and awards trophy', () => {
  let save = createInitialSaveData();
  save = applyRaceResultToSave(
    save,
    {
      config: {
        mode: 'career',
        trackId: 'jungle_valley',
        laps: 3,
        aiCount: 4,
        aiDifficulty: 0.7,
        levelId: 'w1-l5',
      },
      won: true,
      objectiveMet: true,
      objectiveReason: 'Defeated Boss!',
      winnerName: 'You',
      position: 1,
      totalRacers: 5,
      elapsedMs: 62000,
      coinsEarned: 350,
      firstPlaceBonus: 75,
      trophyEarned: 'Jungle Valley Cup',
      newRecord: true,
      standings: [],
    },
    { coinsInRace: 8, nitroUses: 3, crashesInRace: 0 }
  );

  assert.equal(save.unlockedWorld, 2);
  assert.ok(save.completedLevels.includes('w1-l5'));
  assert.ok(save.trophies.includes('Jungle Valley Cup'));
  assert.ok(save.achievementsClaimed.includes('first_victory'));
});
