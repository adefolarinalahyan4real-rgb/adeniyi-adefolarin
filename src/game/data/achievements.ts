import { AchievementSpec, CarSkinId } from '../types';

export const ACHIEVEMENTS: AchievementSpec[] = [
  {
    id: 'first_victory',
    title: 'Checkered Flag',
    description: 'Win your very first race.',
    rewardCoins: 150,
    target: 1,
    statKey: 'racesWon',
  },
  {
    id: 'veteran_racer',
    title: 'Track Regular',
    description: 'Complete 10 races in any mode.',
    rewardCoins: 300,
    target: 10,
    statKey: 'racesCompleted',
  },
  {
    id: 'coin_hunter',
    title: 'Gold Rush',
    description: 'Collect 100 coins on track.',
    rewardCoins: 350,
    target: 100,
    statKey: 'coinsCollectedTotal',
  },
  {
    id: 'nitro_addict',
    title: 'Blue Flame',
    description: 'Trigger Nitro Boost 25 times.',
    rewardCoins: 250,
    target: 25,
    statKey: 'nitroUsedTotal',
  },
  {
    id: 'clean_driver',
    title: 'Apex Precision',
    description: 'Win 3 races without hitting a hazard.',
    rewardCoins: 450,
    target: 3,
    statKey: 'cleanRacesWon',
  },
  {
    id: 'collector_5',
    title: 'Garage Enthusiast',
    description: 'Own 5 different racing cars.',
    rewardCoins: 600,
    target: 5,
    statKey: 'carsOwned',
  },
  {
    id: 'mechanic_pro',
    title: 'Master Mechanic',
    description: 'Install 12 performance upgrades.',
    rewardCoins: 500,
    target: 12,
    statKey: 'upgradesBought',
  },
  {
    id: 'world_champ',
    title: 'Cup Legend',
    description: 'Win a full Championship Series.',
    rewardCoins: 1000,
    target: 1,
    statKey: 'championshipsWon',
  },
];

export interface SkinShopItem {
  id: CarSkinId;
  name: string;
  description: string;
  price: number;
  swatchColor: string;
}

export const CAR_SKINS: SkinShopItem[] = [
  {
    id: 'solid',
    name: 'Factory Gloss',
    description: 'Clean high-gloss racing finish.',
    price: 0,
    swatchColor: '#E2E8F0',
  },
  {
    id: 'racing_stripes',
    name: 'Twin Rally Stripes',
    description: 'Classic dual center stripes down the hood and roof.',
    price: 300,
    swatchColor: '#FACC15',
  },
  {
    id: 'flames',
    name: 'Inferno Flames',
    description: 'Aggressive hot-rod flame decals across the hood.',
    price: 550,
    swatchColor: '#F97316',
  },
  {
    id: 'carbon',
    name: 'Forged Carbon',
    description: 'Stealth motorsport carbon-weave roof and aero trim.',
    price: 750,
    swatchColor: '#334155',
  },
  {
    id: 'neon_grid',
    name: 'Neon Circuit',
    description: 'Glowing electric pinstripe trim built for night tracks.',
    price: 950,
    swatchColor: '#22D3EE',
  },
  {
    id: 'gold_chrome',
    name: '24K Gold Trim',
    description: 'Championship gold accents and metallic highlights.',
    price: 1400,
    swatchColor: '#F59E0B',
  },
];

export const DAILY_REWARDS = [150, 225, 300, 400, 550, 750, 1200];
