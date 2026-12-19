import { useMemo, useRef } from 'react';
import { Volume2, VolumeX, Pause, Shield, Magnet, ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import { getTrackById } from '../game/data/tracks';
import { CarControlInput } from '../game/logic/physics';
import { HudTelemetry, TrackThemeId } from '../game/types';
import { CoinSvg, NitroSvg } from './Icons';

interface RaceHUDProps {
  hud: HudTelemetry;
  trackId: TrackThemeId;
  muted: boolean;
  showTouchControls: boolean;
  objectiveLabel?: string;
  onToggleMute: () => void;
  onPause: () => void;
  onTouchChange: (input: CarControlInput) => void;
}

function formatOrdinal(pos: number): { num: string; suf: string } {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = pos % 100;
  return {
    num: String(pos),
    suf: s[(v - 20) % 10] || s[v] || s[0],
  };
}

export function formatRaceTime(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const centis = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function RaceHUD({
  hud,
  trackId,
  muted,
  showTouchControls,
  objectiveLabel,
  onToggleMute,
  onPause,
  onTouchChange,
}: RaceHUDProps) {
  const touchState = useRef<CarControlInput>({
    accelerate: false,
    brake: false,
    left: false,
    right: false,
    nitro: false,
  });

  const updateTouch = (key: keyof CarControlInput, val: boolean) => {
    touchState.current = { ...touchState.current, [key]: val };
    onTouchChange(touchState.current);
  };

  const trackPath = useMemo(() => {
    const track = getTrackById(trackId);
    const pts = track.waypoints.map((p) => `${(p.x / 2400) * 100},${(p.y / 1800) * 100}`);
    return `M ${pts.join(' L ')} Z`;
  }, [trackId]);

  const ord = formatOrdinal(hud.position);

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Row: Position + Minimap | Timer | Lap + Speed + Coins + Utility Buttons */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left Cluster */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline gap-0.5 font-display arcade-stroke leading-none">
            <span className="text-3xl sm:text-4xl font-bold text-white font-mono-num">{ord.num}</span>
            <span className="text-lg sm:text-xl font-bold text-amber-400">{ord.suf}</span>
            <span className="ml-1.5 text-xs font-semibold text-slate-300">/ {hud.totalRacers}</span>
          </div>

          {/* Vector Minimap matching top-left screenshot */}
          <div className="w-24 h-18 sm:w-28 sm:h-21 rounded-lg bg-slate-950/65 border-2 border-slate-900 p-1.5">
            <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible">
              <path
                d={trackPath}
                fill="none"
                stroke="#090d16"
                strokeWidth="12"
                strokeLinejoin="round"
              />
              <path
                d={trackPath}
                fill="none"
                stroke="#F8FAFC"
                strokeWidth="7"
                strokeLinejoin="round"
              />
              {hud.minimapPoints.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={pt.x * 100}
                  cy={pt.y * 100}
                  r={pt.isPlayer ? 6 : 4.2}
                  fill={pt.isPlayer ? '#FACC15' : pt.color}
                  stroke="#090d16"
                  strokeWidth="1.6"
                />
              ))}
            </svg>
          </div>
        </div>

        {/* Top-Center Race Timer & Objective */}
        <div className="flex flex-col items-center gap-1">
          <div
            data-testid="hud-timer"
            className="font-mono-num text-xl sm:text-3xl font-bold text-white arcade-stroke tracking-wide"
          >
            {formatRaceTime(hud.elapsedMs)}
          </div>
          {objectiveLabel && (
            <div className="hidden sm:block text-xs font-semibold text-amber-300 bg-slate-950/75 px-3 py-0.5 rounded border border-slate-800">
              {objectiveLabel}
            </div>
          )}
        </div>

        {/* Top-Right Cluster: LAP + Speed + Coins + Utility */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-2 sm:gap-3">
            <div
              data-testid="hud-lap"
              className="font-display text-xl sm:text-3xl font-bold text-white arcade-stroke leading-none"
            >
              LAP <span className="font-mono-num text-amber-400">{hud.lap}/{hud.totalLaps}</span>
            </div>

            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="w-9 h-9 rounded-lg bg-slate-900/90 border-2 border-slate-950 text-white hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause race"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                className="w-9 h-9 rounded-lg bg-slate-900/90 border-2 border-slate-950 text-white hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 text-sm sm:text-base font-bold arcade-stroke-sm">
            <span className="flex items-center gap-1 text-amber-300 font-mono-num">
              <CoinSvg className="w-5 h-5" />
              {hud.coinsInRace}
            </span>
            <span className="text-sky-300 font-mono-num">
              {hud.speedKmh} <span className="text-xs text-slate-200">KM/H</span>
            </span>
          </div>
        </div>
      </div>

      {/* Center Countdown / Transient Event Banner */}
      {(hud.countdownText || hud.bannerMessage) && (
        <div className="fixed inset-x-0 top-1/3 flex flex-col items-center justify-center pointer-events-none">
          {hud.countdownText ? (
            <div className="font-display italic font-bold text-6xl sm:text-8xl text-amber-400 arcade-stroke animate-arcade-pulse">
              {hud.countdownText}
            </div>
          ) : (
            <div className="font-display italic font-bold text-2xl sm:text-4xl text-white arcade-stroke">
              {hud.bannerMessage}
            </div>
          )}
        </div>
      )}

      {/* Bottom Row: Nitro Bar + Active Boosts | Mobile Touch Controls */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4">
        {/* Bottom-Left Nitro & Hull Cluster */}
        <div className="flex flex-col gap-1.5">
          {(hud.activeShieldMs > 0 || hud.activeMagnetMs > 0) && (
            <div className="flex items-center gap-2 text-xs font-bold">
              {hud.activeShieldMs > 0 && (
                <span className="flex items-center gap-1 bg-cyan-950/85 text-cyan-300 px-2 py-0.5 rounded border border-cyan-500/50 font-mono-num">
                  <Shield className="w-3.5 h-3.5" />
                  {(hud.activeShieldMs / 1000).toFixed(1)}s
                </span>
              )}
              {hud.activeMagnetMs > 0 && (
                <span className="flex items-center gap-1 bg-rose-950/85 text-rose-300 px-2 py-0.5 rounded border border-rose-500/50 font-mono-num">
                  <Magnet className="w-3.5 h-3.5" />
                  {(hud.activeMagnetMs / 1000).toFixed(1)}s
                </span>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <NitroSvg className="w-6 h-6 sm:w-8 sm:h-8 shrink-0" />
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <span className="font-display font-bold text-xs sm:text-base text-white arcade-stroke-sm">
                  NITRO
                </span>
                <span className="font-mono-num text-xs font-bold text-sky-300 arcade-stroke-sm">
                  {hud.nitro}%
                </span>
              </div>
              <div className="w-32 sm:w-44 h-3.5 sm:h-4 bg-slate-950/90 border-2 border-slate-900 rounded overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{
                    width: `${Math.max(0, Math.min(100, hud.nitro))}%`,
                    backgroundColor: hud.nitro > 35 ? '#EF4444' : '#F59E0B',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Mobile / Touch On-Screen Controls */}
        {showTouchControls && (
          <div className="flex items-end justify-between w-full sm:w-auto gap-3 pointer-events-auto">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Steer Left"
                onPointerDown={() => updateTouch('left', true)}
                onPointerUp={() => updateTouch('left', false)}
                onPointerLeave={() => updateTouch('left', false)}
                onPointerCancel={() => updateTouch('left', false)}
                className="w-13 h-13 sm:w-14 sm:h-14 rounded-xl bg-slate-900/85 border-2 border-slate-700 text-white active:bg-amber-500 active:text-slate-950 flex items-center justify-center"
              >
                <ChevronLeft className="w-7 h-7" />
              </button>
              <button
                type="button"
                aria-label="Steer Right"
                onPointerDown={() => updateTouch('right', true)}
                onPointerUp={() => updateTouch('right', false)}
                onPointerLeave={() => updateTouch('right', false)}
                onPointerCancel={() => updateTouch('right', false)}
                className="w-13 h-13 sm:w-14 sm:h-14 rounded-xl bg-slate-900/85 border-2 border-slate-700 text-white active:bg-amber-500 active:text-slate-950 flex items-center justify-center"
              >
                <ChevronRight className="w-7 h-7" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                aria-label="Nitro Boost"
                onPointerDown={() => updateTouch('nitro', true)}
                onPointerUp={() => updateTouch('nitro', false)}
                onPointerLeave={() => updateTouch('nitro', false)}
                onPointerCancel={() => updateTouch('nitro', false)}
                className="w-12 h-13 sm:w-13 sm:h-13 rounded-xl bg-sky-600/90 border-2 border-sky-300 text-white active:scale-95 flex items-center justify-center"
              >
                <Flame className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>
              <button
                type="button"
                aria-label="Brake"
                onPointerDown={() => updateTouch('brake', true)}
                onPointerUp={() => updateTouch('brake', false)}
                onPointerLeave={() => updateTouch('brake', false)}
                onPointerCancel={() => updateTouch('brake', false)}
                className="px-3 sm:px-4 h-13 sm:h-14 rounded-xl bg-rose-600/90 border-2 border-rose-300 text-white font-display font-bold text-xs sm:text-sm active:scale-95"
              >
                BRAKE
              </button>
              <button
                type="button"
                aria-label="Accelerate"
                onPointerDown={() => updateTouch('accelerate', true)}
                onPointerUp={() => updateTouch('accelerate', false)}
                onPointerLeave={() => updateTouch('accelerate', false)}
                onPointerCancel={() => updateTouch('accelerate', false)}
                className="px-4 sm:px-5 h-13 sm:h-14 rounded-xl bg-emerald-500/95 border-2 border-emerald-200 text-slate-950 font-display font-bold text-xs sm:text-sm active:scale-95"
              >
                GAS
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
