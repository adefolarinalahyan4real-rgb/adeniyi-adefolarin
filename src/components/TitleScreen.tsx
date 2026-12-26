import {
  Award,
  Car,
  Gift,
  Globe,
  Megaphone,
  Play,
  Settings,
  Shield,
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
import { CARS, getCarById } from '../game/data/cars';
import type { ConnectionStatus } from '../game/multiplayer/socketClient';
import { SaveData } from '../game/types';
import type { PlayerRole } from '../shared/roles';
import { AvatarBadge } from './AvatarBadge';
import { BrandLogoSvg, CoinSvg, TrophySvg } from './Icons';
import { RoleBadge } from './RoleBadge';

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
  | 'updates'
  | 'admin'
  | 'settings'
  | null;

interface TitleScreenProps {
  save: SaveData;
  dailyAvailable: boolean;
  connectionStatus: ConnectionStatus;
  googleUserEmail?: string | null;
  role?: PlayerRole;
  isOwner?: boolean;
  nameTagColor?: string;
  updatesCount?: number;
  authBusy?: boolean;
  onGoogleSignIn?: () => void;
  onPlayOnline: () => void;
  onPlayNow: () => void;
  onOpenModal: (modal: MenuModalId) => void;
  onToggleMute: () => void;
}

export function TitleScreen({
  save,
  dailyAvailable,
  connectionStatus,
  googleUserEmail = null,
  role = 'player',
  isOwner = false,
  nameTagColor,
  updatesCount = 0,
  authBusy = false,
  onGoogleSignIn,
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
              <div className="flex items-center gap-1.5">
                <span
                  className="font-display font-bold text-sm max-w-[130px] truncate"
                  style={{ color: nameTagColor || '#FFFFFF' }}
                >
                  {save.profile.displayName}
                </span>
                <RoleBadge role={isOwner ? 'owner' : role} size="xs" />
              </div>
              <div
                className={`text-[10px] font-semibold ${
                  googleUserEmail ? 'text-emerald-400' : 'text-sky-400'
                }`}
              >
                {googleUserEmail ? 'CLOUD SAVED' : 'EDIT PROFILE'}
              </div>
            </div>
          </button>

          {!googleUserEmail && onGoogleSignIn && (
            <button
              type="button"
              data-testid="header-google-signin-button"
              disabled={authBusy}
              onClick={onGoogleSignIn}
              className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-semibold text-xs flex items-center gap-2 cursor-pointer transition-colors shadow whitespace-nowrap shrink-0"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 bg-[#0D1526]/90 border border-slate-700/90 px-3 py-2 rounded-xl font-mono-num text-sm font-bold text-yellow-300">
            <CoinSvg className="w-4 h-4" />
            <span>{isOwner ? '∞' : save.coins.toLocaleString()}</span>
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
            <span className="text-xs text-slate-400">
              {isOwner ? `ALL ${CARS.length} Unlocked` : `${save.purchasedCars.length}/${CARS.length} Cars Owned`}
            </span>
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
            <span className="text-xs text-slate-400 flex items-center gap-1 min-w-0">
              <span className="truncate">{save.profile.displayName}</span>
              <RoleBadge role={isOwner ? 'owner' : role} size="xs" />
            </span>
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
            data-testid="updates-log-button"
            onClick={() => onOpenModal('updates')}
            className="px-3.5 py-2 rounded-xl bg-[#0D1526]/90 hover:bg-slate-800 border border-yellow-500/40 hover:border-yellow-400 text-xs font-semibold text-yellow-200 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Megaphone className="w-3.5 h-3.5 text-yellow-400" />
            Updates Log
            {updatesCount > 0 && (
              <span className="text-[10px] font-mono-num font-bold bg-yellow-400 text-slate-950 px-1.5 py-[1px] rounded">
                {updatesCount}
              </span>
            )}
          </button>
          {(isOwner || role === 'admin') && (
            <button
              type="button"
              data-testid="admin-panel-button"
              onClick={() => onOpenModal('admin')}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-500/25 to-purple-500/25 hover:from-sky-500/35 hover:to-purple-500/35 border border-sky-400/50 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Shield className="w-3.5 h-3.5 text-yellow-300" />
              {isOwner ? 'Owner Panel' : 'Admin Panel'}
            </button>
          )}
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
