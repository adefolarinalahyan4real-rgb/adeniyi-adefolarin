import { CarSpec } from '../types';

export const CAR_PAINT_PALETTE = [
  '#EF4444', // Crimson Red
  '#F59E0B', // Solar Amber
  '#10B981', // Emerald Racing
  '#3B82F6', // Cobalt Blue
  '#8B5CF6', // Electric Violet
  '#EC4899', // Hot Magenta
  '#06B6D4', // Cyan Blitz
  '#F8FAFC', // Pearl White
  '#1E293B', // Matte Stealth
  '#84CC16', // Acid Lime
  '#FF1744', // YT Hyper Red
  '#FFD600', // Owner Gold
  '#00E5FF', // Electric Neon
  '#FF4081', // Rainbow Pink
];

export const CARS: CarSpec[] = [
  {
    id: 'street_viper',
    name: 'Street Viper',
    tagline: 'Balanced rookie coupe built for tight corners.',
    shape: 'coupe',
    defaultColor: '#EF4444',
    accentColor: '#FDE047',
    price: 0,
    unlockWorld: 1,
    stats: { topSpeed: 62, acceleration: 65, handling: 72, braking: 70 },
  },
  {
    id: 'dune_runner',
    name: 'Dune Runner',
    tagline: 'High-clearance desert buggy that shrugs off rough edges.',
    shape: 'buggy',
    defaultColor: '#F59E0B',
    accentColor: '#1E293B',
    price: 350,
    unlockWorld: 1,
    stats: { topSpeed: 65, acceleration: 74, handling: 70, braking: 68 },
  },
  {
    id: 'rally_fox',
    name: 'Rally Fox RS',
    tagline: 'All-wheel drift machine tuned for hairpin turns.',
    shape: 'rally',
    defaultColor: '#3B82F6',
    accentColor: '#FFFFFF',
    price: 600,
    unlockWorld: 1,
    stats: { topSpeed: 69, acceleration: 76, handling: 82, braking: 75 },
  },
  {
    id: 'cobalt_muscle',
    name: 'Cobalt V8',
    tagline: 'Heavy American muscle with thunderous straight-line torque.',
    shape: 'muscle',
    defaultColor: '#1D4ED8',
    accentColor: '#F8FAFC',
    price: 850,
    unlockWorld: 2,
    stats: { topSpeed: 76, acceleration: 72, handling: 64, braking: 66 },
  },
  {
    id: 'drift_samurai',
    name: 'Drift Samurai',
    tagline: 'Featherweight JDM tuner engineered for precision slides.',
    shape: 'drift',
    defaultColor: '#EC4899',
    accentColor: '#0F172A',
    price: 1100,
    unlockWorld: 2,
    stats: { topSpeed: 74, acceleration: 79, handling: 88, braking: 80 },
  },
  {
    id: 'frost_brawler',
    name: 'Frost Brawler',
    tagline: 'Armored stadium truck that bullies rivals off the line.',
    shape: 'truck',
    defaultColor: '#06B6D4',
    accentColor: '#E2E8F0',
    price: 1450,
    unlockWorld: 3,
    stats: { topSpeed: 75, acceleration: 75, handling: 69, braking: 74 },
  },
  {
    id: 'neon_phantom',
    name: 'Neon Phantom',
    tagline: 'Sleek night-circuit interceptor with rapid nitro recovery.',
    shape: 'coupe',
    defaultColor: '#8B5CF6',
    accentColor: '#22D3EE',
    price: 1850,
    unlockWorld: 4,
    stats: { topSpeed: 81, acceleration: 82, handling: 80, braking: 78 },
  },
  {
    id: 'tropic_gt',
    name: 'Tropic GT-R',
    tagline: 'Coastal grand tourer blending blistering pace with poise.',
    shape: 'hyper',
    defaultColor: '#10B981',
    accentColor: '#FEF08A',
    price: 2300,
    unlockWorld: 5,
    stats: { topSpeed: 84, acceleration: 83, handling: 81, braking: 82 },
  },
  {
    id: 'magma_f1',
    name: 'Magma Formula',
    tagline: 'Open-wheel track weapon with razor-sharp aero grip.',
    shape: 'formula',
    defaultColor: '#DC2626',
    accentColor: '#FACC15',
    price: 2800,
    unlockWorld: 6,
    stats: { topSpeed: 87, acceleration: 86, handling: 91, braking: 89 },
  },
  {
    id: 'canyon_hawk',
    name: 'Canyon Hawk',
    tagline: 'Twin-turbo rally raid beast built for red-rock speed.',
    shape: 'rally',
    defaultColor: '#EA580C',
    accentColor: '#18181B',
    price: 3300,
    unlockWorld: 7,
    stats: { topSpeed: 88, acceleration: 88, handling: 84, braking: 84 },
  },
  {
    id: 'iron_titan',
    name: 'Titan Prototype',
    tagline: 'Factory endurance racer with ferocious high-RPM pull.',
    shape: 'prototype',
    defaultColor: '#475569',
    accentColor: '#F97316',
    price: 3900,
    unlockWorld: 8,
    stats: { topSpeed: 91, acceleration: 87, handling: 86, braking: 87 },
  },
  {
    id: 'cyber_blade',
    name: 'Cyber Blade X',
    tagline: 'Angular future wedge slicing through wind resistance.',
    shape: 'cyber',
    defaultColor: '#0EA5E9',
    accentColor: '#F43F5E',
    price: 4500,
    unlockWorld: 8,
    stats: { topSpeed: 93, acceleration: 90, handling: 88, braking: 88 },
  },
  {
    id: 'sky_valkyrie',
    name: 'Sky Valkyrie',
    tagline: 'High-altitude hypercar with blistering terminal velocity.',
    shape: 'hyper',
    defaultColor: '#F8FAFC',
    accentColor: '#38BDF8',
    price: 5200,
    unlockWorld: 9,
    stats: { topSpeed: 96, acceleration: 92, handling: 90, braking: 91 },
  },
  {
    id: 'apex_monarch',
    name: 'Apex Monarch',
    tagline: 'Carbon-shelled championship prototype built to dominate.',
    shape: 'prototype',
    defaultColor: '#FACC15',
    accentColor: '#0F172A',
    price: 6200,
    unlockWorld: 9,
    stats: { topSpeed: 98, acceleration: 95, handling: 94, braking: 93 },
  },
  {
    id: 'omega_zenith',
    name: 'Omega Zenith',
    tagline: 'Ultimate grand prix hyper-formula. Unmatched speed and control.',
    shape: 'formula',
    defaultColor: '#18181B',
    accentColor: '#F59E0B',
    price: 7500,
    unlockWorld: 10,
    stats: { topSpeed: 100, acceleration: 98, handling: 98, braking: 97 },
  },
  {
    id: 'yt_creator_gt',
    name: 'Creator YT-R',
    tagline: 'Exclusive red & white creator hypercar built for verified YouTubers & Owner.',
    shape: 'hyper',
    defaultColor: '#EF4444',
    accentColor: '#FFFFFF',
    price: 0,
    unlockWorld: 1,
    requiredRole: 'yt',
    stats: { topSpeed: 99, acceleration: 97, handling: 96, braking: 95 },
  },
];

export function getCarById(id: string): CarSpec {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}

export function getUpgradeCost(currentLevel: number): number {
  return (currentLevel + 1) * 180;
}
