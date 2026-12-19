import { useEffect, useRef } from 'react';
import { RotateCcw, Play, Home, ArrowRight, Settings, Trophy } from 'lucide-react';
import { RaceResult } from '../game/types';
import { CoinSvg, TrophySvg } from './Icons';
import { formatRaceTime } from './RaceHUD';

function ConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#FACC15', '#EF4444', '#38BDF8', '#10B981', '#EC4899', '#FFFFFF'];
    const particles = Array.from({ length: 110 }, (_, i) => ({
      x: (i % 3 === 0 ? 0.25 : i % 3 === 1 ? 0.5 : 0.75) * canvas.width + (Math.random() - 0.5) * 160,
      y: canvas.height * 0.45 + (Math.random() - 0.5) * 100,
      vx: (Math.random() - 0.5) * 9,
      vy: -Math.random() * 11 - 2,
      size: 5 + Math.random() * 6,
      color: colors[i % colors.length],
      rot: Math.random() * Math.PI,
      vRot: (Math.random() - 0.5) * 0.2,
    }));

    let raf = 0;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.vy += 0.22;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;
        if (p.y > canvas.height + 20) {
          p.y = -15;
          p.vy = Math.random() * 4 + 1;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-30" />;
}

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onMainMenu: () => void;
}

export function PauseModal({ onResume, onRestart, onSettings, onMainMenu }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 bg-slate-950/80 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-slate-900 border-2 border-slate-700 rounded-2xl p-6 shadow-2xl flex flex-col gap-4">
        <h2 className="font-display text-3xl font-bold text-center text-white tracking-wide">
          RACE PAUSED
        </h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-lg flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Play className="w-5 h-5 fill-current" />
            Resume Race
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Restart Race
          </button>
          <button
            type="button"
            onClick={onSettings}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Settings className="w-4 h-4" />
            Audio & Controls
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800/70 hover:bg-rose-950 text-slate-200 hover:text-rose-200 font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface RaceResultModalProps {
  result: RaceResult;
  hasNextRace: boolean;
  nextRaceLabel: string;
  onNextRace: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
}

export function RaceResultModal({
  result,
  hasNextRace,
  nextRaceLabel,
  onNextRace,
  onRestart,
  onMainMenu,
}: RaceResultModalProps) {
  return (
    <div className="fixed inset-0 z-40 bg-slate-950/80 flex items-center justify-center p-4 overflow-y-auto">
      {result.won && <ConfettiCanvas />}
      <div className="relative z-40 w-full max-w-lg bg-slate-900 border-2 border-slate-700 rounded-2xl p-6 shadow-2xl flex flex-col gap-5">
        <div className="text-center">
          <div
            className={`font-display text-4xl font-bold tracking-wide ${
              result.won ? 'text-amber-400' : 'text-rose-400'
            }`}
          >
            {result.won ? 'VICTORY!' : 'RACE COMPLETE'}
          </div>
          <p className="mt-1 text-sm font-medium text-slate-300">{result.objectiveReason}</p>
        </div>

        {/* Primary Telemetry Tiles */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-slate-800/80 rounded-xl p-3 text-center border border-slate-700">
            <div className="text-xs text-slate-400">Position</div>
            <div className="font-display text-2xl font-bold text-white font-mono-num">
              #{result.position}
              <span className="text-sm text-slate-400">/{result.totalRacers}</span>
            </div>
          </div>
          <div className="bg-slate-800/80 rounded-xl p-3 text-center border border-slate-700">
            <div className="text-xs text-slate-400">Race Time</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-sky-300 mt-1">
              {formatRaceTime(result.elapsedMs)}
            </div>
          </div>
          <div className="bg-slate-800/80 rounded-xl p-3 text-center border border-slate-700">
            <div className="text-xs text-slate-400">Coins Earned</div>
            <div className="font-mono-num text-xl font-bold text-amber-400 flex items-center justify-center gap-1 mt-0.5">
              <CoinSvg className="w-5 h-5" />+{result.coinsEarned}
            </div>
          </div>
        </div>

        {(result.trophyEarned || result.firstPlaceBonus > 0 || result.newRecord) && (
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-amber-300">
            {result.trophyEarned && (
              <span className="flex items-center gap-1.5 bg-amber-500/15 border border-amber-400/40 px-3 py-1 rounded-lg">
                <TrophySvg className="w-4 h-4" />
                Trophy Unlocked: {result.trophyEarned}
              </span>
            )}
            {result.firstPlaceBonus > 0 && (
              <span className="flex items-center gap-1 bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 px-3 py-1 rounded-lg">
                <Trophy className="w-3.5 h-3.5" />
                1st Place Bonus +{result.firstPlaceBonus}
              </span>
            )}
            {result.newRecord && (
              <span className="bg-sky-500/15 border border-sky-400/40 text-sky-300 px-3 py-1 rounded-lg">
                New Track Record!
              </span>
            )}
          </div>
        )}

        {/* Winner Announcement & Standings Table */}
        <div className="bg-slate-950/65 border border-slate-800 rounded-xl p-3 max-h-48 overflow-y-auto arcade-scroll">
          <div className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-slate-800">
            <span className="text-amber-300 font-bold">
              Winner: {result.winnerName}
              {result.winnerCarName ? ` · ${result.winnerCarName}` : ''}
            </span>
            <span className="text-slate-400">Standings</span>
          </div>
          <div className="divide-y divide-slate-800/70">
            {result.standings.map((row) => (
              <div
                key={row.id}
                className={`flex items-center justify-between gap-2 py-1.5 text-sm ${
                  row.isPlayer ? 'text-amber-300 font-bold' : 'text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 font-mono-num text-xs text-slate-400 shrink-0">
                    #{row.position}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: row.color }}
                  />
                  <span className="truncate">{row.name}</span>
                  {row.carName && (
                    <span className="text-[11px] text-slate-400 font-normal truncate hidden sm:inline">
                      ({row.carName})
                    </span>
                  )}
                </div>
                <span className="font-mono-num text-xs shrink-0">{formatRaceTime(row.timeMs)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          {hasNextRace && (
            <button
              type="button"
              data-start="true"
              onClick={onNextRace}
              className="flex-1 min-w-[160px] py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {nextRaceLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            data-start={!hasNextRace ? 'true' : undefined}
            onClick={onRestart}
            className={`flex-1 min-w-[120px] py-3 px-4 rounded-xl font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              !hasNextRace
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : 'bg-slate-800 hover:bg-slate-700 text-white'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            Replay
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
