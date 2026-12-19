import { LevelObjectiveType, LevelSpec, TrackThemeId } from '../types';
import { TRACKS } from './tracks';

const LEVEL_NAMES: string[][] = [
  ['Canopy Sprint', 'Vineyard Chicane', 'Emerald Coins', 'Monsoon Dash', 'Jungle King'],
  ['Sandstone Warmup', 'Dune Dash', 'Oasis Treasure', 'Mirage Time Trial', 'Sandstorm Boss'],
  ['Alpine Start', 'Glacier Drift', 'Frozen Vault', 'Blizzard Blitz', 'Avalanche King'],
  ['Downtown Lights', 'Neon Drift', 'Cyber Collector', 'Midnight Express', 'Phantom Rival'],
  ['Boardwalk Cruise', 'Lagoon Hairpin', 'Tidepool Gold', 'Sunset Sprint', 'Tropic Champion'],
  ['Basalt Circuit', 'Ash Chicane', 'Ember Hoard', 'Caldera Rush', 'Inferno Boss'],
  ['Red Rock Run', 'Mesa Switchback', 'Gold Rush', 'Canyon Clock', 'Hawk Showdown'],
  ['Foundry Gate', 'Steel Alley', 'Scrap Yard', 'Overtime Run', 'Titan Boss'],
  ['Cloud Deck', 'Jetstream Loop', 'Skyline Vault', 'Mach Dash', 'Valkyrie Duel'],
  ['Qualifier Heat', 'Stadium Sprint', 'Golden Hoard', 'Grand Finale Clock', 'World Champion'],
];

const BOSS_NAMES: string[] = [
  'Rex Jaguar',
  'Mirage Viper',
  'Yeti Drift',
  'Neon Ghost',
  'Coral Blitz',
  'Magma King',
  'Red Hawk',
  'Iron Titan',
  'Sky Baron',
  'Emperor Apex',
];

function buildObjective(
  worldIndex: number,
  levelIndex: number,
  laps: number
): LevelSpec['objective'] {
  // Varied objectives across all 50 levels using all 7 objective types
  if (levelIndex === 5) {
    const boss = BOSS_NAMES[worldIndex - 1];
    return {
      type: 'beat_boss',
      bossName: boss,
      description: `Defeat rival boss ${boss} & finish 1st`,
    };
  }

  const pattern: LevelObjectiveType[] = [
    'top_three',
    'finish_first',
    'collect_coins',
    'time_limit',
  ];

  // Mix in no_crash and limited_nitro in mid/later worlds
  let type = pattern[(levelIndex - 1) % pattern.length];
  if (worldIndex >= 2 && levelIndex === 2 && worldIndex % 2 === 0) {
    type = 'no_crash';
  } else if (worldIndex >= 3 && levelIndex === 4 && worldIndex % 2 === 1) {
    type = 'limited_nitro';
  }

  switch (type) {
    case 'top_three':
      return {
        type: 'top_three',
        description: 'Finish in the Top 3',
      };
    case 'finish_first':
      return {
        type: 'finish_first',
        description: 'Finish 1st Place',
      };
    case 'collect_coins': {
      const target = 6 + worldIndex * 2;
      return {
        type: 'collect_coins',
        targetValue: target,
        description: `Collect ${target} coins & finish Top 3`,
      };
    }
    case 'time_limit': {
      const targetSec = Math.max(42, laps * 26 - worldIndex);
      return {
        type: 'time_limit',
        targetValue: targetSec,
        description: `Finish under ${targetSec}s`,
      };
    }
    case 'no_crash':
      return {
        type: 'no_crash',
        targetValue: 0,
        description: 'Win Top 3 without hitting hazards',
      };
    case 'limited_nitro': {
      const maxBoosts = Math.max(2, 4 - Math.floor(worldIndex / 4));
      return {
        type: 'limited_nitro',
        targetValue: maxBoosts,
        description: `Finish 1st using at most ${maxBoosts} nitro boosts`,
      };
    }
    default:
      return { type: 'finish_first', description: 'Finish 1st Place' };
  }
}

export const LEVELS: LevelSpec[] = (() => {
  const list: LevelSpec[] = [];
  let globalNumber = 1;

  for (let w = 1; w <= 10; w++) {
    const track = TRACKS[w - 1];
    for (let l = 1; l <= 5; l++) {
      const laps = 2;
      const aiCount = Math.min(7, 3 + Math.floor((w + l) / 3));
      const aiDifficulty = Number((0.6 + (w - 1) * 0.05 + (l - 1) * 0.025).toFixed(2));
      const rewardCoins = 120 + (w - 1) * 45 + l * 35;

      list.push({
        id: `w${w}-l${l}`,
        worldIndex: w,
        levelIndex: l,
        globalNumber,
        name: LEVEL_NAMES[w - 1][l - 1],
        trackId: track.id,
        laps,
        aiCount,
        aiDifficulty,
        objective: buildObjective(w, l, laps),
        rewardCoins,
        trophyName: l === 5 ? `${track.name} Cup` : undefined,
      });
      globalNumber++;
    }
  }
  return list;
})();

export interface ChampionshipCup {
  id: string;
  name: string;
  description: string;
  trackIds: TrackThemeId[];
  aiDifficulty: number;
  rewardCoins: number;
  trophyName: string;
}

export const CHAMPIONSHIPS: ChampionshipCup[] = [
  {
    id: 'rookie_series',
    name: 'Rookie Horizon Cup',
    description: '4-race tour across Jungle, Desert, Snow & Beach.',
    trackIds: ['jungle_valley', 'desert_storm', 'snow_mountain', 'tropical_beach'],
    aiDifficulty: 0.78,
    rewardCoins: 800,
    trophyName: 'Horizon Cup Gold',
  },
  {
    id: 'street_masters',
    name: 'Street Masters Series',
    description: '4 high-intensity battles through Neon, Volcano, Canyon & Foundry.',
    trackIds: ['neon_city', 'volcano_island', 'canyon_rush', 'industrial_zone'],
    aiDifficulty: 0.92,
    rewardCoins: 1500,
    trophyName: 'Street Masters Cup',
  },
  {
    id: 'ultimate_world_tour',
    name: 'Ultimate World Championship',
    description: '4 elite rounds culminating at the Grand Championship Stadium.',
    trackIds: ['neon_city', 'volcano_island', 'sky_highway', 'grand_championship'],
    aiDifficulty: 1.06,
    rewardCoins: 2800,
    trophyName: 'Ultimate World Trophy',
  },
];

export function getLevelById(id: string): LevelSpec | undefined {
  return LEVELS.find((lvl) => lvl.id === id);
}
