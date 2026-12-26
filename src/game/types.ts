export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'career' | 'quick' | 'timetrial' | 'championship' | 'online';

export type CarShape =
  | 'coupe'
  | 'muscle'
  | 'rally'
  | 'formula'
  | 'buggy'
  | 'hyper'
  | 'drift'
  | 'truck'
  | 'prototype'
  | 'cyber';

export type CarSkinId =
  | 'solid'
  | 'racing_stripes'
  | 'flames'
  | 'carbon'
  | 'neon_grid'
  | 'gold_chrome';

export interface CarUpgrades {
  engine: number; // 0..5 (top speed)
  turbo: number;  // 0..5 (acceleration & nitro capacity)
  tires: number;  // 0..5 (handling & grip)
  brakes: number; // 0..5 (braking)
}

export interface CarSpec {
  id: string;
  name: string;
  tagline: string;
  shape: CarShape;
  defaultColor: string;
  accentColor: string;
  price: number;
  unlockWorld: number; // 1..10 (1 = available from start or purchasable immediately)
  requiredRole?: 'yt' | 'admin' | 'owner';
  stats: {
    topSpeed: number;     // 1..100 display, mapped to px/s
    acceleration: number; // 1..100
    handling: number;     // 1..100
    braking: number;      // 1..100
  };
}

export type TrackThemeId =
  | 'jungle_valley'
  | 'desert_storm'
  | 'snow_mountain'
  | 'neon_city'
  | 'tropical_beach'
  | 'volcano_island'
  | 'canyon_rush'
  | 'industrial_zone'
  | 'sky_highway'
  | 'grand_championship';

export interface Vec2 {
  x: number;
  y: number;
}

export interface TrackPalette {
  ground: string;
  groundDetail: string;
  road: string;
  roadEdge: string;
  laneMark: string;
  curbA: string;
  curbB: string;
  waterOrVoid?: string;
  bannerColors: string[];
}

export type PropType =
  | 'palm'
  | 'pine'
  | 'cactus'
  | 'rock'
  | 'building'
  | 'grandstand'
  | 'tent'
  | 'crane'
  | 'lava_pool'
  | 'cloud'
  | 'tire_stack';

export type HazardType =
  | 'oil'
  | 'spikes'
  | 'barrier'
  | 'barrel'
  | 'rock_hazard';

export type PowerUpType =
  | 'coin'
  | 'nitro'
  | 'magnet'
  | 'shield'
  | 'repair'
  | 'mystery';

export interface TrackSpec {
  id: TrackThemeId;
  worldIndex: number; // 1..10
  name: string;
  subtitle: string;
  roadWidth: number;
  waypoints: Vec2[]; // Closed loop control points in 2400x1800 world space
  palette: TrackPalette;
  props: PropType[];
  hazards: HazardType[];
  musicTempo: number;
  musicRootHz: number;
  musicScale: number[];
  sponsorNames: string[];
}

export type LevelObjectiveType =
  | 'finish_first'
  | 'top_three'
  | 'collect_coins'
  | 'time_limit'
  | 'no_crash'
  | 'limited_nitro'
  | 'beat_boss';

export interface LevelSpec {
  id: string; // e.g. 'w1-l1'
  worldIndex: number; // 1..10
  levelIndex: number; // 1..5
  globalNumber: number; // 1..50
  name: string;
  trackId: TrackThemeId;
  laps: number;
  aiCount: number; // 3..7
  aiDifficulty: number; // 0.55 .. 1.15
  objective: {
    type: LevelObjectiveType;
    targetValue?: number; // e.g. coins count, max seconds, max nitro uses
    bossName?: string;
    description: string;
  };
  rewardCoins: number;
  trophyName?: string;
}

export interface RaceConfig {
  mode: GameMode;
  trackId: TrackThemeId;
  laps: number;
  aiCount: number; // 0 in time trial, 3..7 otherwise
  aiDifficulty: number;
  levelId?: string;
  championshipId?: string;
  championshipRound?: number;
  objective?: LevelSpec['objective'];
  rewardCoins?: number;
  isAttract?: boolean;
}

export interface AchievementSpec {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  target: number;
  statKey: keyof PlayerStats;
}

export interface PlayerStats {
  racesCompleted: number;
  racesWon: number;
  coinsCollectedTotal: number;
  nitroUsedTotal: number;
  obstaclesHitTotal: number;
  cleanRacesWon: number;
  carsOwned: number;
  upgradesBought: number;
  levelsCompleted: number;
  championshipsWon: number;
}

export interface GameSettings {
  sfxVolume: number;   // 0..1
  musicVolume: number; // 0..1
  muted: boolean;
  touchControls: 'auto' | 'always' | 'off';
}

export interface ChampionshipProgress {
  cupId: string;
  currentRound: number; // 0..3
  pointsByRacer: Record<string, number>; // 'player' | 'ai-0' ...
  active: boolean;
}

export interface SaveData {
  version: number;
  coins: number;
  trophies: string[];
  selectedCarId: string;
  purchasedCars: string[];
  carColors: Record<string, string>;
  carSkins: Record<string, CarSkinId>;
  unlockedSkins: CarSkinId[];
  carUpgrades: Record<string, CarUpgrades>;
  completedLevels: string[]; // levelIds
  levelBestStars: Record<string, number>; // 1..3
  unlockedWorld: number; // 1..10
  bestTimesMs: Record<string, number>; // trackId -> ms
  achievementsClaimed: string[];
  stats: PlayerStats;
  dailyReward: {
    lastClaimDate: string; // YYYY-MM-DD
    streak: number;
  };
  activeNitroPack: number; // extra starting nitro charges
  activeShieldPack: number; // starting shield charges
  settings: GameSettings;
  championship: ChampionshipProgress | null;
  profile: {
    playerId: string;
    displayName: string;
    hasChosenName: boolean;
    avatarId: string;
    avatarColor: string;
    nameTagColor?: string;
  };
}

export interface HudTelemetry {
  countdownText: string; // '3', '2', '1', 'GO!', ''
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  elapsedMs: number;
  speedKmh: number;
  nitro: number; // 0..100
  nitroUses: number;
  health: number; // 0..100
  coinsInRace: number;
  crashesInRace: number;
  activeShieldMs: number;
  activeMagnetMs: number;
  bannerMessage: string;
  localFinished?: boolean;
  racerStatuses?: Array<{
    id: string;
    name: string;
    position: number;
    lap: number;
    finished: boolean;
    isPlayer: boolean;
    connected: boolean;
    color: string;
  }>;
  minimapPoints: Array<{ x: number; y: number; isPlayer: boolean; color: string }>;
}

export type RacerRaceState = 'RACING' | 'FINISHED';

export interface RaceResult {
  config: RaceConfig;
  won: boolean;
  objectiveMet: boolean;
  objectiveReason: string;
  winnerName: string;
  winnerCarName?: string;
  position: number;
  totalRacers: number;
  elapsedMs: number;
  coinsEarned: number;
  firstPlaceBonus: number;
  trophyEarned: string | null;
  newRecord: boolean;
  standings: Array<{
    id: string;
    name: string;
    carName?: string;
    isPlayer: boolean;
    position: number;
    timeMs: number;
    color: string;
  }>;
}
