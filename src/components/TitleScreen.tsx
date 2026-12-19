import {
  Award,
  Car,
  Gift,
  Globe,
  Play,
  Settings,
  ShoppingBag,
  Timer,
  Trophy,
  User,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { getCarById } from '../game/data/cars';
import type { ConnectionStatus } from '../game/multiplayer/socketClient';
import { SaveData } from '../game/types';
import { AvatarBadge } from './AvatarBadge';
import { BrandLogoSvg, CoinSvg, TrophySvg } from './Icons';

export type MenuModalId =
  | 'online'
  | 'profile'
  | 'leaderboard'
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
  connectionStatus: ConnectionStatus;
  onPlayOnline: () => void;
  onPlayNow: () => void;
  onOpenModal: (modal: MenuModalId) => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  save,
  dailyAvailable,
  connectionStatus,
  onPlayOnline,
  onPlayNow,
  onOpenModal,
  onToggleMute,
}: TitleScreenProps) {
  const selectedCar = getCarById(save.selectedCarId);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-7 bg-gradient-to-r from-[#070B14]/94 via-[#070B14]/70 to-[#070B14]/25 overflow-y-auto">
      {/* Top Bar: Profile Chip, Economy, Server Status & Audio */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            data-testid="header-profile-button"
            onClick={() => onOpenModal('profile')}
            className="flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-xl bg-[#0D1526]/95 hover:bg-slate-800 border border-sky-500/35 hover:border-sky-400 text-left cursor-pointer transition-colors"
          >
            <AvatarBadge
              avatarId={save.profile.avatarId}
              color={save.profile.avatarColor}
              size="sm"
            />
            <div className="leading-tight">
              <div className="font-display font-bold text-sm text-white max-w-[130px] truncate">
                {save.profile.displayName}
              </div>
              <div className="text-[10px] font-semibold text-sky-400">EDIT PROFILE</div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 bg-[#0D1526]/90 border border-slate-700/90 px-3 py-2 rounded-xl font-mono-num text-sm font-bold text-yellow-300">
            <CoinSvg className="w-4 h-4" />
            <span>{save.coins.toLocaleString()}</span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#0D1526]/90 border border-slate-700/90 px-3 py-2 rounded-xl font-mono-num text-sm font-bold text-white">
            <TrophySvg className="w-4 h-4" />
            <span>{save.trophies.length}</span>
          </div>

          <span className="hidden lg:inline text-xs font-semibold text-slate-300 ml-1">
            <strong className="text-white">{selectedCar.name}</strong>
            <span className="mx-2 text-slate-600">·</span>
            World {save.unlockedWorld}/10
          </span>
        </div>

        <div className="flex items-center gap-2">
          {connectionStatus !== 'disconnected' && (
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-bold ${
                connectionStatus === 'connected'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-orange-500/10 border-orange-500/35 text-orange-300'
              }`}
            >
              {connectionStatus === 'connected' ? (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  ONLINE
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  {connectionStatus === 'connecting' ? 'CONNECTING' : 'RECONNECTING'}
                </>
              )}
            </span>
          )}

          <button
            type="button"
            onClick={() => onOpenModal('shop')}
            className="px-3 py-2 rounded-xl bg-[#0D1526]/90 hover:bg-slate-800 border border-slate-700 hover:border-yellow-400/60 text-xs sm:text-sm font-semibold text-yellow-300 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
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
            className="w-10 h-10 rounded-xl bg-[#0D1526]/90 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center cursor-pointer transition-colors"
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
            className="w-10 h-10 rounded-xl bg-[#0D1526]/90 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Center Hero Lockup & Primary Navigation */}
      <div className="my-auto max-w-2xl flex flex-col gap-4 py-4">
        <BrandLogoSvg />

        {/* Primary Action Row: PLAY ONLINE (Hero) + QUICK RACE */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-testid="play-online-button"
            onClick={onPlayOnline}
            className="px-8 py-4 rounded-xl bg-gradient-to-r from-sky-500 via-blue-500 to-cyan-400 hover:from-sky-400 hover:via-blue-400 hover:to-cyan-300 text-slate-950 font-display font-bold text-xl tracking-wide flex items-center gap-2.5 shadow-[0_12px_35px_rgba(14,165,233,0.4)] cursor-pointer transition-colors active:scale-95 whitespace-nowrap"
          >
            <Globe className="w-6 h-6" />
            PLAY ONLINE
          </button>

          <button
            type="button"
            data-start="true"
            onClick={() => onOpenModal('quick')}
            className="px-6 py-4 rounded-xl bg-gradient-to-r from-orange-500 to-yellow-400 hover:from-orange-400 hover:to-yellow-300 text-slate-950 font-display font-bold text-lg tracking-wide flex items-center gap-2 shadow-[0_10px_28px_rgba(249,115,22,0.28)] cursor-pointer transition-colors active:scale-95 whitespace-nowrap"
          >
            <Zap className="w-5 h-5 fill-current" />
            QUICK RACE
          </button>

          <button
            type="button"
            onClick={onPlayNow}
            className="px-5 py-4 rounded-xl bg-[#0D1526]/95 hover:bg-slate-800 border border-slate-700 hover:border-yellow-400/60 text-white font-display font-bold text-sm flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            title="Jump straight into your next Career Level"
          >
            <Play className="w-4 h-4 text-yellow-400 fill-current" />
            Continue Career
          </button>
        </div>

        {/* Core Destinations Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onOpenModal('career')}
            className="p-3.5 rounded-xl bg-[#0D1526]/92 hover:bg-slate-800/95 border border-slate-700/90 hover:border-yellow-400/70 text-left flex flex-col gap-1 cursor-pointer transition-colors"
          >
            <Trophy className="w-5 h-5 text-yellow-400" />
            <span className="font-display font-bold text-sm text-white">CAREER MODE</span>
            <span className="text-xs text-slate-400">{save.completedLevels.length}/50 Levels</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('garage')}
            className="p-3.5 rounded-xl bg-[#0D1526]/92 hover:bg-slate-800/95 border border-slate-700/90 hover:border-sky-400/70 text-left flex flex-col gap-1 cursor-pointer transition-colors"
          >
            <Car className="w-5 h-5 text-sky-400" />
            <span className="font-display font-bold text-sm text-white">GARAGE</span>
            <span className="text-xs text-slate-400">{save.purchasedCars.length}/15 Cars Owned</span>
          </button>

          <button
            type="button"
            data-testid="leaderboard-button"
            onClick={() => onOpenModal('leaderboard')}
            className="p-3.5 rounded-xl bg-[#0D1526]/92 hover:bg-slate-800/95 border border-slate-700/90 hover:border-orange-400/70 text-left flex flex-col gap-1 cursor-pointer transition-colors"
          >
            <Award className="w-5 h-5 text-orange-400" />
            <span className="font-display font-bold text-sm text-white">LEADERBOARD</span>
            <span className="text-xs text-slate-400">Online Rankings</span>
          </button>

          <button
            type="button"
            data-testid="profile-button"
            onClick={() => onOpenModal('profile')}
            className="p-3.5 rounded-xl bg-[#0D1526]/92 hover:bg-slate-800/95 border border-slate-700/90 hover:border-cyan-400/70 text-left flex flex-col gap-1 cursor-pointer transition-colors"
          >
            <User className="w-5 h-5 text-cyan-400" />
            <span className="font-display font-bold text-sm text-white">PROFILE</span>
            <span className="text-xs text-slate-400 truncate">{save.profile.displayName}</span>
          </button>
        </div>

        {/* Secondary Modes & Extras Row */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenModal('timetrial')}
            className="px-3.5 py-2 rounded-xl bg-[#0D1526]/90 hover:bg-slate-800 border border-slate-700/90 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Timer className="w-3.5 h-3.5 text-emerald-400" />
            Time Trial
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('championship')}
            className="px-3.5 py-2 rounded-xl bg-[#0D1526]/90 hover:bg-slate-800 border border-slate-700/90 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Trophy className="w-3.5 h-3.5 text-orange-400" />
            Championship
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('shop')}
            className="px-3.5 py-2 rounded-xl bg-[#0D1526]/90 hover:bg-slate-800 border border-slate-700/90 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-yellow-400" />
            Shop & Skins
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('achievements')}
            className="px-3.5 py-2 rounded-xl bg-[#0D1526]/90 hover:bg-slate-800 border border-slate-700/90 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Award className="w-3.5 h-3.5 text-sky-400" />
            Achievements
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('settings')}
            className="px-3.5 py-2 rounded-xl bg-[#0D1526]/90 hover:bg-slate-800 border border-slate-700/90 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 text-slate-300" />
            Settings
          </button>
        </div>
      </div>

      {/* Bottom Controls Hint */}
      <div className="text-xs sm:text-sm font-medium text-slate-300/90">
        Arrow / WASD Drive · Space Nitro Boost · Esc Pause · Mobile Touch Buttons Supported
      </div>
    </div>
  );
}
