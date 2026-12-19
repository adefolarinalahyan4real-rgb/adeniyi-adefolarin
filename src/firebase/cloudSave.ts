import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type { CarSkinId, CarUpgrades, SaveData } from '../game/types';
import {
  sanitizeAvatarId,
  sanitizeHexColor,
  sanitizePlayerName,
} from '../shared/multiplayer';
import { db, handleFirestoreError, OperationType } from './firebase';

const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
const VALID_SKINS = new Set<CarSkinId>([
  'solid',
  'racing_stripes',
  'flames',
  'carbon',
  'neon_grid',
  'gold_chrome',
]);

function clampInt(n: unknown, min: number, max: number, fallback = min): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function clampFloat(n: unknown, min: number, max: number, fallback = min): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeIdString(raw: unknown, maxLen: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, maxLen);
  return cleaned.length >= 1 && ID_PATTERN.test(cleaned) ? cleaned : fallback;
}

function sanitizeBoundedStringList(arr: unknown, maxLen: number, maxItemLen = 64): string[] {
  if (!Array.isArray(arr)) return [];
  const out: string[] = [];
  for (const item of arr) {
    if (out.length >= maxLen) break;
    if (typeof item === 'string' && item.trim().length > 0) {
      out.push(item.trim().slice(0, maxItemLen));
    }
  }
  return out;
}

function sanitizeCarColors(raw: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw || {}).slice(0, 20)) {
    const key = sanitizeIdString(k, 64, '');
    if (key) out[key] = sanitizeHexColor(v, '#0EA5E9');
  }
  return out;
}

function sanitizeCarSkins(raw: Record<string, CarSkinId>): Record<string, CarSkinId> {
  const out: Record<string, CarSkinId> = {};
  for (const [k, v] of Object.entries(raw || {}).slice(0, 20)) {
    const key = sanitizeIdString(k, 64, '');
    if (key && VALID_SKINS.has(v)) out[key] = v;
  }
  return out;
}

function sanitizeCarUpgrades(raw: Record<string, CarUpgrades>): Record<string, CarUpgrades> {
  const out: Record<string, CarUpgrades> = {};
  for (const [k, v] of Object.entries(raw || {}).slice(0, 20)) {
    const key = sanitizeIdString(k, 64, '');
    if (key && v && typeof v === 'object') {
      out[key] = {
        engine: clampInt(v.engine, 0, 5, 0),
        turbo: clampInt(v.turbo, 0, 5, 0),
        tires: clampInt(v.tires, 0, 5, 0),
        brakes: clampInt(v.brakes, 0, 5, 0),
      };
    }
  }
  return out;
}

function sanitizeNumberMap(
  raw: Record<string, number>,
  maxKeys: number,
  minVal: number,
  maxVal: number
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw || {}).slice(0, maxKeys)) {
    const key = sanitizeIdString(k, 64, '');
    if (key) out[key] = clampInt(v, minVal, maxVal, minVal);
  }
  return out;
}

function buildSanitizedProgressPayload(userId: string, save: SaveData) {
  return {
    userId,
    version: clampInt(save.version, 1, 10, 1),
    coins: clampInt(save.coins, 0, 10_000_000, 0),
    selectedCarId: sanitizeIdString(save.selectedCarId, 64, 'street_viper'),
    unlockedWorld: clampInt(save.unlockedWorld, 1, 10, 1),
    activeNitroPack: clampInt(save.activeNitroPack, 0, 999, 0),
    activeShieldPack: clampInt(save.activeShieldPack, 0, 999, 0),
    purchasedCars: sanitizeBoundedStringList(save.purchasedCars, 20, 64),
    unlockedSkins: sanitizeBoundedStringList(save.unlockedSkins, 10, 32),
    trophies: sanitizeBoundedStringList(save.trophies, 60, 64),
    completedLevels: sanitizeBoundedStringList(save.completedLevels, 60, 64),
    achievementsClaimed: sanitizeBoundedStringList(save.achievementsClaimed, 40, 64),
    carColors: sanitizeCarColors(save.carColors),
    carSkins: sanitizeCarSkins(save.carSkins),
    carUpgrades: sanitizeCarUpgrades(save.carUpgrades),
    levelBestStars: sanitizeNumberMap(save.levelBestStars, 60, 0, 3),
    bestTimesMs: sanitizeNumberMap(save.bestTimesMs, 20, 0, 3_600_000),
    stats: {
      racesCompleted: clampInt(save.stats?.racesCompleted, 0, 1_000_000, 0),
      racesWon: clampInt(save.stats?.racesWon, 0, 1_000_000, 0),
      coinsCollectedTotal: clampInt(save.stats?.coinsCollectedTotal, 0, 100_000_000, 0),
      nitroUsedTotal: clampInt(save.stats?.nitroUsedTotal, 0, 10_000_000, 0),
      obstaclesHitTotal: clampInt(save.stats?.obstaclesHitTotal, 0, 10_000_000, 0),
      cleanRacesWon: clampInt(save.stats?.cleanRacesWon, 0, 1_000_000, 0),
      carsOwned: clampInt(save.stats?.carsOwned, 0, 50, 1),
      upgradesBought: clampInt(save.stats?.upgradesBought, 0, 500, 0),
      levelsCompleted: clampInt(save.stats?.levelsCompleted, 0, 200, 0),
      championshipsWon: clampInt(save.stats?.championshipsWon, 0, 10_000, 0),
    },
    dailyReward: {
      lastClaimDate:
        typeof save.dailyReward?.lastClaimDate === 'string'
          ? save.dailyReward.lastClaimDate.slice(0, 16)
          : '',
      streak: clampInt(save.dailyReward?.streak, 0, 9999, 0),
    },
    settings: {
      sfxVolume: clampFloat(save.settings?.sfxVolume, 0, 1, 0.75),
      musicVolume: clampFloat(save.settings?.musicVolume, 0, 1, 0.4),
      muted: Boolean(save.settings?.muted),
      touchControls:
        save.settings?.touchControls === 'always' || save.settings?.touchControls === 'off'
          ? save.settings.touchControls
          : 'auto',
    },
  };
}

export interface CloudUserProfileDoc {
  userId: string;
  email: string;
  displayName: string;
  avatarId: string;
  avatarColor: string;
}

export function deriveSafeNameFromGoogleUser(user: User, fallback: string): string {
  const candidates = [
    user.displayName ?? '',
    user.email ? user.email.split('@')[0] : '',
    fallback,
    'Racer',
  ];
  for (const raw of candidates) {
    const trimmed = raw.slice(0, 16);
    const check = sanitizePlayerName(trimmed);
    if (check.valid) return check.name;
  }
  return 'Racer';
}

export async function ensureUserProfileInCloud(
  user: User,
  localSave: SaveData
): Promise<{ profile: CloudUserProfileDoc; existed: boolean }> {
  const userId = user.uid;
  const email = (user.email ?? '').slice(0, 254);
  const path = `users/${userId}`;
  const ref = doc(db, 'users', userId);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    const data = existingSnap.data() as Partial<CloudUserProfileDoc>;
    const safeNameCheck = sanitizePlayerName(data.displayName);
    const profile: CloudUserProfileDoc = {
      userId,
      email,
      displayName: safeNameCheck.valid
        ? safeNameCheck.name
        : deriveSafeNameFromGoogleUser(user, localSave.profile.displayName),
      avatarId: sanitizeAvatarId(data.avatarId),
      avatarColor: sanitizeHexColor(data.avatarColor, '#0EA5E9'),
    };
    return { profile, existed: true };
  }

  const chosenLocalName = localSave.profile.hasChosenName
    ? sanitizePlayerName(localSave.profile.displayName)
    : { valid: false, name: '' };

  const displayName = chosenLocalName.valid
    ? chosenLocalName.name
    : deriveSafeNameFromGoogleUser(user, localSave.profile.displayName);

  const profile: CloudUserProfileDoc = {
    userId,
    email,
    displayName,
    avatarId: sanitizeAvatarId(localSave.profile.avatarId),
    avatarColor: sanitizeHexColor(localSave.profile.avatarColor, '#0EA5E9'),
  };

  try {
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return { profile, existed: false };
}

export async function updateCloudProfile(
  user: User,
  updates: { displayName: string; avatarId: string; avatarColor: string }
): Promise<void> {
  const userId = user.uid;
  const path = `users/${userId}`;
  const ref = doc(db, 'users', userId);
  const nameCheck = sanitizePlayerName(updates.displayName);
  if (!nameCheck.valid) return;

  try {
    await updateDoc(ref, {
      displayName: nameCheck.name,
      avatarId: sanitizeAvatarId(updates.avatarId),
      avatarColor: sanitizeHexColor(updates.avatarColor, '#0EA5E9'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadCloudProgress(userId: string): Promise<Partial<SaveData> | null> {
  const path = `users/${userId}/progress/main`;
  const ref = doc(db, 'users', userId, 'progress', 'main');

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!snap.exists()) return null;
  const d = snap.data() as Record<string, unknown>;
  return {
    version: typeof d.version === 'number' ? d.version : 1,
    coins: typeof d.coins === 'number' ? d.coins : 0,
    selectedCarId: typeof d.selectedCarId === 'string' ? d.selectedCarId : 'street_viper',
    unlockedWorld: typeof d.unlockedWorld === 'number' ? d.unlockedWorld : 1,
    activeNitroPack: typeof d.activeNitroPack === 'number' ? d.activeNitroPack : 0,
    activeShieldPack: typeof d.activeShieldPack === 'number' ? d.activeShieldPack : 0,
    purchasedCars: Array.isArray(d.purchasedCars) ? (d.purchasedCars as string[]) : ['street_viper'],
    unlockedSkins: Array.isArray(d.unlockedSkins) ? (d.unlockedSkins as CarSkinId[]) : ['solid'],
    trophies: Array.isArray(d.trophies) ? (d.trophies as string[]) : [],
    completedLevels: Array.isArray(d.completedLevels) ? (d.completedLevels as string[]) : [],
    achievementsClaimed: Array.isArray(d.achievementsClaimed)
      ? (d.achievementsClaimed as string[])
      : [],
    carColors: (d.carColors as Record<string, string>) ?? {},
    carSkins: (d.carSkins as Record<string, CarSkinId>) ?? {},
    carUpgrades: (d.carUpgrades as Record<string, CarUpgrades>) ?? {},
    levelBestStars: (d.levelBestStars as Record<string, number>) ?? {},
    bestTimesMs: (d.bestTimesMs as Record<string, number>) ?? {},
    stats: d.stats as SaveData['stats'],
    dailyReward: d.dailyReward as SaveData['dailyReward'],
    settings: d.settings as SaveData['settings'],
  };
}

export async function saveCloudProgress(
  userId: string,
  save: SaveData,
  existsAlready: boolean
): Promise<void> {
  const path = `users/${userId}/progress/main`;
  const ref = doc(db, 'users', userId, 'progress', 'main');
  const payload = buildSanitizedProgressPayload(userId, save);

  if (existsAlready) {
    const { userId: _omitUid, ...updateFields } = payload;
    try {
      await updateDoc(ref, {
        ...updateFields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  try {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function getProgressFingerprint(save: SaveData): string {
  return JSON.stringify(buildSanitizedProgressPayload('fp', save));
}
