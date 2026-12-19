import {
  Play,
  Trophy,
  Zap,
  Timer,
  Award,
  Car,
  ShoppingBag,
  Settings,
  Volume2,
  VolumeX,
  Gift,
} from 'lucide-react';
import { getCarById } from '../game/data/cars';
import { SaveData } from '../game/types';
import { BrandLogoSvg, CoinSvg, TrophySvg } from './Icons';

export type MenuModalId =
  | 'career'
  | 'quick'
  | 'timetrial'
  | 'championship'
  | 'garage'
  | 'shop'
  | 'achievements'
  | 'settings'
  | null;

interface TitleScreenProps {
  save: SaveData;
  dailyAvailable: boolean;
  onPlayNow: () => void;
  onOpenModal: (modal: MenuModalId) => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  save,
  dailyAvailable,
  onPlayNow,
  onOpenModal,
  onToggleMute,
}: TitleScreenProps) {
  const selectedCar = getCarById(save.selectedCarId);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-slate-950/25 overflow-y-auto">
      {/* Top Bar: Economy & Audio Controls */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-sm font-bold">
          <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-700 px-3 py-1.5 rounded-lg font-mono-num text-amber-300">
            <CoinSvg className="w-5 h-5" />
            <span>{save.coins.toLocaleString()}</span>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-700 px-3 py-1.5 rounded-lg font-mono-num text-slate-100">
            <TrophySvg className="w-5 h-5" />
            <span>{save.trophies.length}</span>
          </div>
          <span className="hidden md:inline text-xs font-semibold text-slate-300">
            Active Car: <strong className="text-white">{selectedCar.name}</strong>
            <span className="mx-2 text-slate-500">·</span>
            World {save.unlockedWorld}/10
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenModal('shop')}
            className="relative px-3 py-2 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-sm font-semibold text-amber-300 flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Gift className="w-4 h-4" />
            <span className="hidden sm:inline">Daily Bonus</span>
            {dailyAvailable && (
              <span className="text-[10px] font-bold bg-emerald-500 text-slate-950 px-1.5 py-0.5 rounded">
                READY
              </span>
            )}
          </button>

          <button
            type="button"
            aria-label={save.settings.muted ? 'Unmute audio' : 'Mute audio'}
            onClick={onToggleMute}
            className="w-10 h-10 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            {save.settings.muted ? (
              <VolumeX className="w-5 h-5 text-rose-400" />
            ) : (
              <Volume2 className="w-5 h-5 text-emerald-400" />
            )}
          </button>

          <button
            type="button"
            aria-label="Settings"
            onClick={() => onOpenModal('settings')}
            className="w-10 h-10 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Center Hero Lockup & Mode Selection */}
      <div className="my-auto max-w-2xl flex flex-col gap-5 py-4">
        <BrandLogoSvg />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onPlayNow}
            className="px-8 py-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xl tracking-wide flex items-center gap-2.5 shadow-lg cursor-pointer transition-colors active:scale-95"
          >
            <Play className="w-6 h-6 fill-current" />
            PLAY NOW
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('garage')}
            className="px-5 py-4 rounded-xl bg-slate-900/95 hover:bg-slate-800 border-2 border-slate-700 text-white font-display font-bold text-base flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Car className="w-5 h-5 text-sky-400" />
            Car Garage (15)
          </button>
        </div>

        {/* 4 Game Modes */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onOpenModal('career')}
            className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 hover:border-amber-400 text-left flex flex-col gap-1 cursor-pointer transition-colors"
          >
            <Trophy className="w-5 h-5 text-amber-400" />
            <span className="font-display font-bold text-sm text-white">Career Mode</span>
            <span className="text-xs text-slate-400">{save.completedLevels.length}/50 Levels</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('quick')}
            className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 hover:border-sky-400 text-left flex flex-col gap-1 cursor-pointer transition-colors"
          >
            <Zap className="w-5 h-5 text-sky-400" />
            <span className="font-display font-bold text-sm text-white">Quick Race</span>
            <span className="text-xs text-slate-400">10 Tracks · 3-7 AI</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('timetrial')}
            className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 hover:border-emerald-400 text-left flex flex-col gap-1 cursor-pointer transition-colors"
          >
            <Timer className="w-5 h-5 text-emerald-400" />
            <span className="font-display font-bold text-sm text-white">Time Trial</span>
            <span className="text-xs text-slate-400">Beat Track Records</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('championship')}
            className="p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 hover:border-rose-400 text-left flex flex-col gap-1 cursor-pointer transition-colors"
          >
            <Award className="w-5 h-5 text-rose-400" />
            <span className="font-display font-bold text-sm text-white">Championship</span>
            <span className="text-xs text-slate-400">4-Race Cup Series</span>
          </button>
        </div>

        {/* Secondary Navigation Row: Shop & Achievements */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenModal('shop')}
            className="px-4 py-2.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-sm font-semibold text-white flex items-center gap-2 cursor-pointer transition-colors"
          >
            <ShoppingBag className="w-4 h-4 text-amber-400" />
            Shop & Skins
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('achievements')}
            className="px-4 py-2.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-sm font-semibold text-white flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Award className="w-4 h-4 text-emerald-400" />
            Achievements & Trophies
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('settings')}
            className="px-4 py-2.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-sm font-semibold text-white flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Settings className="w-4 h-4 text-slate-300" />
            Settings
          </button>
        </div>
      </div>

      {/* Bottom Flat Control Hint */}
      <div className="text-xs sm:text-sm font-medium text-slate-300">
        Arrow / WASD Drive · Space Nitro Boost · Esc Pause · Touch Buttons on Mobile
      </div>
    </div>
  );
}
