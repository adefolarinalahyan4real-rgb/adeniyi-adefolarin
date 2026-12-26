import { ACHIEVEMENTS, CAR_SKINS, DAILY_REWARDS } from '../data/achievements';
import { CARS, getCarById, getUpgradeCost } from '../data/cars';
import { CHAMPIONSHIPS, getLevelById } from '../data/levels';
import {
  AVATAR_OPTIONS,
  generateGuestPlayerId,
  sanitizeAvatarId,
  sanitizeHexColor,
  sanitizePlayerId,
  sanitizePlayerName,
} from '../../shared/multiplayer';
import {
  CarSkinId,
  CarUpgrades,
  ChampionshipProgress,
  RaceResult,
  SaveData,
} from '../types';

const STORAGE_KEY = 'ultimate_speed_racers_save_v1';

export function createInitialSaveData(): SaveData {
  const carColors: Record<string, string> = {};
  const carSkins: Record<string, CarSkinId> = {};
  const carUpgrades: Record<string, CarUpgrades> = {};

  for (const car of CARS) {
    carColors[car.id] = car.defaultColor;
    carSkins[car.id] = 'solid';
    carUpgrades[car.id] = { engine: 0, turbo: 0, tires: 0, brakes: 0 };
  }

  return {
    version: 1,
    coins: 400,
    trophies: [],
    selectedCarId: CARS[0].id,
    purchasedCars: [CARS[0].id],
    carColors,
    carSkins,
    unlockedSkins: ['solid'],
    carUpgrades,
    completedLevels: [],
    levelBestStars: {},
    unlockedWorld: 1,
    bestTimesMs: {},
    achievementsClaimed: [],
    stats: {
      racesCompleted: 0,
      racesWon: 0,
      coinsCollectedTotal: 0,
      nitroUsedTotal: 0,
      obstaclesHitTotal: 0,
      cleanRacesWon: 0,
      carsOwned: 1,
      upgradesBought: 0,
      levelsCompleted: 0,
      championshipsWon: 0,
    },
    dailyReward: {
      lastClaimDate: '',
      streak: 0,
    },
    activeNitroPack: 0,
    activeShieldPack: 0,
    settings: {
      sfxVolume: 0.75,
      musicVolume: 0.55,
      muted: false,
      touchControls: 'auto',
    },
    championship: null,
    profile: {
      playerId: generateGuestPlayerId(),
      displayName: `Racer${Math.floor(100 + Math.random() * 899)}`,
      hasChosenName: false,
      avatarId: AVATAR_OPTIONS[0].id,
      avatarColor: AVATAR_OPTIONS[0].defaultColor,
    },
  };
}

export function loadSaveData(): SaveData {
  const fallback = createInitialSaveData();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Persist immediately so guest playerId stays stable across reloads
      persistSaveData(fallback);
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const rawProfile = parsed.profile;
    const validId = sanitizePlayerId(rawProfile?.playerId) ?? fallback.profile.playerId;
    const nameRes = sanitizePlayerName(rawProfile?.displayName);
    const merged: SaveData = {
      ...fallback,
      ...parsed,
      carColors: { ...fallback.carColors, ...(parsed.carColors ?? {}) },
      carSkins: { ...fallback.carSkins, ...(parsed.carSkins ?? {}) },
      carUpgrades: { ...fallback.carUpgrades, ...(parsed.carUpgrades ?? {}) },
      stats: { ...fallback.stats, ...(parsed.stats ?? {}) },
      dailyReward: { ...fallback.dailyReward, ...(parsed.dailyReward ?? {}) },
      settings: { ...fallback.settings, ...(parsed.settings ?? {}) },
      profile: {
        playerId: validId,
        displayName: nameRes.valid ? nameRes.name : fallback.profile.displayName,
        hasChosenName: Boolean(rawProfile?.hasChosenName && nameRes.valid),
        avatarId: sanitizeAvatarId(rawProfile?.avatarId),
        avatarColor: sanitizeHexColor(rawProfile?.avatarColor, fallback.profile.avatarColor),
      },
    };
    return merged;
  } catch {
    return fallback;
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export interface StorageRoleOptions {
  isOwner?: boolean;
  role?: 'player' | 'yt' | 'admin' | 'owner';
}

export function purchaseCar(
  save: SaveData,
  carId: string,
  opts?: StorageRoleOptions
): { save: SaveData; ok: boolean; error?: string } {
  const isOwner = Boolean(opts?.isOwner || opts?.role === 'owner');
  const car = getCarById(carId);
  const roleAllowed =
    !car.requiredRole ||
    isOwner ||
    (car.requiredRole === 'yt' && (opts?.role === 'yt' || opts?.role === 'admin'));

  if (!roleAllowed) {
    return {
      save,
      ok: false,
      error: car.requiredRole === 'yt' ? 'Requires verified YT rank' : 'Requires Owner rank',
    };
  }

  if (isOwner) {
    const purchasedCars = save.purchasedCars.includes(carId)
      ? save.purchasedCars
      : [...save.purchasedCars, carId];
    return {
      ok: true,
      save: {
        ...save,
        purchasedCars,
        selectedCarId: carId,
        stats: { ...save.stats, carsOwned: purchasedCars.length },
      },
    };
  }

  if (car.requiredRole === 'yt' && (opts?.role === 'yt' || opts?.role === 'admin')) {
    const purchasedCars = save.purchasedCars.includes(carId)
      ? save.purchasedCars
      : [...save.purchasedCars, carId];
    return {
      ok: true,
      save: {
        ...save,
        purchasedCars,
        selectedCarId: carId,
        stats: { ...save.stats, carsOwned: purchasedCars.length },
      },
    };
  }

  if (save.purchasedCars.includes(carId)) {
    return { save: { ...save, selectedCarId: carId }, ok: true };
  }
  if (save.unlockedWorld < car.unlockWorld) {
    return { save, ok: false, error: `Unlock World ${car.unlockWorld} first` };
  }
  if (save.coins < car.price) {
    return { save, ok: false, error: 'Not enough coins' };
  }
  const purchasedCars = [...save.purchasedCars, carId];
  return {
    ok: true,
    save: {
      ...save,
      coins: save.coins - car.price,
      purchasedCars,
      selectedCarId: carId,
      stats: { ...save.stats, carsOwned: purchasedCars.length },
    },
  };
}

export function upgradeCarPart(
  save: SaveData,
  carId: string,
  part: keyof CarUpgrades,
  opts?: StorageRoleOptions
): { save: SaveData; ok: boolean; error?: string } {
  const isOwner = Boolean(opts?.isOwner || opts?.role === 'owner');
  if (!isOwner && !save.purchasedCars.includes(carId)) {
    return { save, ok: false, error: 'Purchase car first' };
  }
  const currentUpgrades = save.carUpgrades[carId] ?? { engine: 0, turbo: 0, tires: 0, brakes: 0 };
  const currentLvl = currentUpgrades[part];
  if (currentLvl >= 5) {
    return { save, ok: false, error: 'Max level reached' };
  }
  const cost = getUpgradeCost(currentLvl);
  if (!isOwner && save.coins < cost) {
    return { save, ok: false, error: 'Not enough coins' };
  }
  return {
    ok: true,
    save: {
      ...save,
      coins: isOwner ? save.coins : save.coins - cost,
      carUpgrades: {
        ...save.carUpgrades,
        [carId]: { ...currentUpgrades, [part]: currentLvl + 1 },
      },
      stats: {
        ...save.stats,
        upgradesBought: save.stats.upgradesBought + 1,
      },
    },
  };
}

export function purchaseSkin(
  save: SaveData,
  skinId: CarSkinId,
  opts?: StorageRoleOptions
): { save: SaveData; ok: boolean; error?: string } {
  const isOwner = Boolean(opts?.isOwner || opts?.role === 'owner');
  if (isOwner) {
    const unlockedSkins = save.unlockedSkins.includes(skinId)
      ? save.unlockedSkins
      : [...save.unlockedSkins, skinId];
    return {
      ok: true,
      save: {
        ...save,
        unlockedSkins,
        carSkins: { ...save.carSkins, [save.selectedCarId]: skinId },
      },
    };
  }
  if (save.unlockedSkins.includes(skinId)) {
    return {
      ok: true,
      save: {
        ...save,
        carSkins: { ...save.carSkins, [save.selectedCarId]: skinId },
      },
    };
  }
  const item = CAR_SKINS.find((s) => s.id === skinId);
  if (!item) return { save, ok: false, error: 'Unknown skin' };
  if (save.coins < item.price) {
    return { save, ok: false, error: 'Not enough coins' };
  }
  return {
    ok: true,
    save: {
      ...save,
      coins: save.coins - item.price,
      unlockedSkins: [...save.unlockedSkins, skinId],
      carSkins: { ...save.carSkins, [save.selectedCarId]: skinId },
    },
  };
}

export function canClaimDailyReward(save: SaveData, todayStr: string): boolean {
  return save.dailyReward.lastClaimDate !== todayStr;
}

export function claimDailyReward(save: SaveData, todayStr: string): { save: SaveData; reward: number } {
  if (!canClaimDailyReward(save, todayStr)) {
    return { save, reward: 0 };
  }
  const streakIdx = save.dailyReward.streak % DAILY_REWARDS.length;
  const reward = DAILY_REWARDS[streakIdx];
  return {
    reward,
    save: {
      ...save,
      coins: save.coins + reward,
      dailyReward: {
        lastClaimDate: todayStr,
        streak: save.dailyReward.streak + 1,
      },
    },
  };
}

export function claimEligibleAchievements(save: SaveData): { save: SaveData; newlyClaimed: string[] } {
  let coins = save.coins;
  const claimed = [...save.achievementsClaimed];
  const newlyClaimed: string[] = [];

  for (const ach of ACHIEVEMENTS) {
    if (!claimed.includes(ach.id) && save.stats[ach.statKey] >= ach.target) {
      claimed.push(ach.id);
      coins += ach.rewardCoins;
      newlyClaimed.push(ach.title);
    }
  }

  return {
    newlyClaimed,
    save: { ...save, coins, achievementsClaimed: claimed },
  };
}

export function applyRaceResultToSave(
  save: SaveData,
  result: RaceResult,
  raceTelemetry: { coinsInRace: number; nitroUses: number; crashesInRace: number }
): SaveData {
  let next: SaveData = {
    ...save,
    coins: save.coins + result.coinsEarned,
    stats: {
      ...save.stats,
      racesCompleted: save.stats.racesCompleted + 1,
      racesWon: save.stats.racesWon + (result.won ? 1 : 0),
      coinsCollectedTotal: save.stats.coinsCollectedTotal + raceTelemetry.coinsInRace,
      nitroUsedTotal: save.stats.nitroUsedTotal + raceTelemetry.nitroUses,
      obstaclesHitTotal: save.stats.obstaclesHitTotal + raceTelemetry.crashesInRace,
      cleanRacesWon:
        save.stats.cleanRacesWon + (result.won && raceTelemetry.crashesInRace === 0 ? 1 : 0),
    },
  };

  // Best time per track
  const prevBest = next.bestTimesMs[result.config.trackId];
  if (!prevBest || result.elapsedMs < prevBest) {
    next.bestTimesMs = {
      ...next.bestTimesMs,
      [result.config.trackId]: result.elapsedMs,
    };
  }

  // Trophy
  if (result.trophyEarned && !next.trophies.includes(result.trophyEarned)) {
    next.trophies = [...next.trophies, result.trophyEarned];
  }

  // Career progression
  if (result.config.mode === 'career' && result.config.levelId && result.objectiveMet) {
    const level = getLevelById(result.config.levelId);
    const completed = next.completedLevels.includes(result.config.levelId)
      ? next.completedLevels
      : [...next.completedLevels, result.config.levelId];

    const stars = result.position === 1 ? 3 : result.position === 2 ? 2 : 1;
    const prevStars = next.levelBestStars[result.config.levelId] ?? 0;

    let unlockedWorld = next.unlockedWorld;
    if (level && level.levelIndex === 5 && level.worldIndex < 10) {
      unlockedWorld = Math.max(unlockedWorld, level.worldIndex + 1);
    }

    next = {
      ...next,
      completedLevels: completed,
      levelBestStars: {
        ...next.levelBestStars,
        [result.config.levelId]: Math.max(prevStars, stars),
      },
      unlockedWorld,
      stats: { ...next.stats, levelsCompleted: completed.length },
    };
  }

  // Championship progression
  if (result.config.mode === 'championship' && next.championship && next.championship.active) {
    const cup = CHAMPIONSHIPS.find((c) => c.id === next.championship?.cupId);
    const pointsTable = [10, 8, 6, 5, 4, 3, 2, 1];
    const updatedPoints = { ...next.championship.pointsByRacer };

    for (const s of result.standings) {
      const key = s.isPlayer ? 'player' : s.id;
      const pts = pointsTable[s.position - 1] ?? 1;
      updatedPoints[key] = (updatedPoints[key] ?? 0) + pts;
    }

    const nextRound = next.championship.currentRound + 1;
    const finishedCup = nextRound >= (cup?.trackIds.length ?? 4);

    let champBonus = 0;
    let champWon = false;
    let champTrophy: string | null = null;
    if (finishedCup && cup) {
      const playerPts = updatedPoints['player'] ?? 0;
      const maxOtherPts = Math.max(
        0,
        ...Object.entries(updatedPoints)
          .filter(([k]) => k !== 'player')
          .map(([, v]) => Number(v))
      );
      if (playerPts >= maxOtherPts) {
        champWon = true;
        champBonus = cup.rewardCoins;
        champTrophy = cup.trophyName;
      }
    }

    const updatedChamp: ChampionshipProgress | null = finishedCup
      ? null
      : {
          ...next.championship,
          currentRound: nextRound,
          pointsByRacer: updatedPoints,
          active: true,
        };

    next = {
      ...next,
      coins: next.coins + champBonus,
      trophies:
        champTrophy && !next.trophies.includes(champTrophy)
          ? [...next.trophies, champTrophy]
          : next.trophies,
      championship: updatedChamp,
      stats: {
        ...next.stats,
        championshipsWon: next.stats.championshipsWon + (champWon ? 1 : 0),
      },
    };
  }

  return claimEligibleAchievements(next).save;
}
