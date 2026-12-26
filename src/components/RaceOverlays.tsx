import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  Crown,
  Home,
  LogOut,
  Play,
  RotateCcw,
  Settings,
  Trophy,
  Users,
} from 'lucide-react';
import type { MultiplayerRaceResultView } from '../shared/multiplayer';
import { RaceResult } from '../game/types';
import { AvatarBadge } from './AvatarBadge';
import { CoinSvg, TrophySvg } from './Icons';
import { formatRaceTime } from './RaceHUD';
import { RoleBadge } from './RoleBadge';

function ConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#FACC15', '#F97316', '#0EA5E9', '#38BDF8', '#10B981', '#FFFFFF'];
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
  isOnline?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onMainMenu: () => void;
}

export function PauseModal({
  isOnline = false,
  onResume,
  onRestart,
  onSettings,
  onMainMenu,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/82 backdrop-blur-none flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#0D1526] border border-sky-500/35 rounded-2xl p-6 shadow-2xl flex flex-col gap-4 racing-panel-in">
        <div className="text-center">
          <h2 className="font-display text-3xl font-bold text-white tracking-wide">
            {isOnline ? 'RACE MENU' : 'RACE PAUSED'}
          </h2>
          {isOnline && (
            <p className="text-xs text-orange-300 mt-1">
              The live online race keeps running for other players.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-blue-500 hover:from-sky-400 hover:to-blue-400 text-slate-950 font-display font-bold text-lg flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Play className="w-5 h-5 fill-current" />
            {isOnline ? 'Back to Track' : 'Resume Race'}
          </button>
          {!isOnline && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Race
            </button>
          )}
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
            className="w-full py-2.5 px-4 rounded-xl bg-slate-800/75 hover:bg-rose-950 border border-slate-700 hover:border-rose-500/40 text-slate-200 hover:text-rose-200 font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {isOnline ? <LogOut className="w-4 h-4" /> : <Home className="w-4 h-4" />}
            {isOnline ? 'Leave Online Race' : 'Main Menu'}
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
    <div className="fixed inset-0 z-40 bg-[#04070E]/85 backdrop-blur-none flex items-center justify-center p-4 overflow-y-auto">
      {result.won && <ConfettiCanvas />}
      <div className="relative z-40 w-full max-w-lg bg-[#0D1526] border border-sky-500/35 rounded-2xl p-6 shadow-2xl flex flex-col gap-5 racing-panel-in">
        <div className="text-center">
          <div
            className={`font-display text-4xl font-bold tracking-wide ${
              result.won ? 'text-yellow-400' : 'text-orange-400'
            }`}
          >
            {result.won ? 'VICTORY!' : 'RACE COMPLETE'}
          </div>
          <p className="mt-1 text-sm font-medium text-slate-300">{result.objectiveReason}</p>
        </div>

        {/* Primary Telemetry Tiles */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-[#070B14] rounded-xl p-3 text-center border border-slate-800">
            <div className="text-xs text-slate-400">Position</div>
            <div className="font-display text-2xl font-bold text-white font-mono-num">
              #{result.position}
              <span className="text-sm text-slate-400">/{result.totalRacers}</span>
            </div>
          </div>
          <div className="bg-[#070B14] rounded-xl p-3 text-center border border-slate-800">
            <div className="text-xs text-slate-400">Race Time</div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-sky-300 mt-1">
              {formatRaceTime(result.elapsedMs)}
            </div>
          </div>
          <div className="bg-[#070B14] rounded-xl p-3 text-center border border-slate-800">
            <div className="text-xs text-slate-400">Coins Earned</div>
            <div className="font-mono-num text-xl font-bold text-yellow-400 flex items-center justify-center gap-1 mt-0.5">
              <CoinSvg className="w-5 h-5" />+{result.coinsEarned}
            </div>
          </div>
        </div>

        {(result.trophyEarned || result.firstPlaceBonus > 0 || result.newRecord) && (
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-semibold text-yellow-300">
            {result.trophyEarned && (
              <span className="flex items-center gap-1.5 bg-yellow-500/15 border border-yellow-400/40 px-3 py-1 rounded-lg">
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
        <div className="bg-[#070B14] border border-slate-800 rounded-xl p-3 max-h-48 overflow-y-auto arcade-scroll">
          <div className="flex items-center justify-between gap-2 text-xs pb-2 border-b border-slate-800">
            <span className="text-yellow-300 font-bold">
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
                  row.isPlayer ? 'text-yellow-300 font-bold' : 'text-slate-300'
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
              className="flex-1 min-w-[160px] py-3 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-yellow-400 hover:from-orange-400 hover:to-yellow-300 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors"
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
                ? 'bg-gradient-to-r from-sky-500 to-blue-500 hover:from-sky-400 hover:to-blue-400 text-slate-950'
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

interface MultiplayerResultModalProps {
  results: MultiplayerRaceResultView;
  localPlayerId: string;
  onPlayAgain: () => void;
  onReturnToLobby: () => void;
  onMainMenu: () => void;
}

export function MultiplayerResultModal({
  results,
  localPlayerId,
  onPlayAgain,
  onReturnToLobby,
  onMainMenu,
}: MultiplayerResultModalProps) {
  const localRow = results.standings.find((s) => s.playerId === localPlayerId);
  const localWon = results.winnerPlayerId === localPlayerId;
  const first = results.standings[0];
  const second = results.standings[1];
  const third = results.standings[2];

  const podiumCards = [
    second && { place: 2, row: second, height: 'sm:pt-4', accent: 'border-slate-400/60 bg-slate-800/50', labelColor: 'text-slate-200' },
    first && { place: 1, row: first, height: 'sm:pb-3', accent: 'border-yellow-400/80 bg-yellow-500/12 shadow-[0_0_30px_rgba(250,204,21,0.18)]', labelColor: 'text-yellow-300' },
    third && { place: 3, row: third, height: 'sm:pt-6', accent: 'border-orange-500/60 bg-orange-500/10', labelColor: 'text-orange-300' },
  ].filter(Boolean) as Array<{
    place: number;
    row: MultiplayerRaceResultView['standings'][number];
    height: string;
    accent: string;
    labelColor: string;
  }>;

  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/88 backdrop-blur-none flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      {localWon && <ConfettiCanvas />}
      <div className="relative z-40 w-full max-w-2xl bg-[#0D1526] border border-sky-500/40 rounded-2xl p-5 sm:p-6 shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col gap-5 racing-panel-in">
        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-400 mb-1">
            <Crown className="w-4 h-4 text-yellow-400" />
            Online Race Complete · Room {results.roomCode}
          </div>
          <h2
            className={`font-display text-3xl sm:text-4xl font-bold tracking-wide ${
              localWon ? 'text-yellow-400' : 'text-white'
            }`}
          >
            {localWon
              ? '1ST PLACE VICTORY!'
              : localRow
                ? `YOU FINISHED #${localRow.position}`
                : 'RACE RESULTS'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Winner: <strong className="text-yellow-300">{results.winnerName}</strong> ·{' '}
            {results.winnerCarName}
          </p>
        </div>

        {/* 1st / 2nd / 3rd Podium */}
        {podiumCards.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            {podiumCards.map(({ place, row, height, accent, labelColor }) => (
              <div
                key={row.playerId}
                className={`rounded-xl border p-3 flex flex-col items-center text-center gap-1.5 ${accent} ${height}`}
              >
                <div className={`font-display font-bold text-sm flex items-center gap-1 ${labelColor}`}>
                  {place === 1 && <Crown className="w-4 h-4" />}
                  #{place}
                </div>
                <AvatarBadge
                  avatarId={row.avatarId}
                  color={row.avatarColor}
                  size={place === 1 ? 'md' : 'sm'}
                />
                <div className="flex items-center justify-center gap-1.5 flex-wrap max-w-full">
                  <span
                    className="font-display font-bold text-sm truncate max-w-full"
                    style={{ color: row.nameTagColor || '#FFFFFF' }}
                  >
                    {row.displayName}
                  </span>
                  <RoleBadge role={row.role} size="xs" />
                </div>
                <div className="font-mono-num text-[11px] text-sky-300">
                  {row.finished ? formatRaceTime(row.finishTimeMs) : `${row.completedLaps}/${row.totalLaps} Laps`}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Full Standings Table */}
        <div className="rounded-xl bg-[#070B14] border border-slate-800 overflow-x-auto max-h-52 overflow-y-auto arcade-scroll">
          <table className="w-full text-left border-collapse min-w-[420px]">
            <thead>
              <tr className="border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-2.5 px-3">Pos</th>
                <th className="py-2.5 px-3">Player</th>
                <th className="py-2.5 px-3">Car</th>
                <th className="py-2.5 px-3 text-right">Laps</th>
                <th className="py-2.5 px-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {results.standings.map((row) => {
                const isMe = row.playerId === localPlayerId;
                return (
                  <tr
                    key={row.playerId}
                    className={`text-xs sm:text-sm ${
                      isMe ? 'bg-sky-500/12 text-yellow-300 font-bold' : 'text-slate-200'
                    }`}
                  >
                    <td className="py-2 px-3 font-mono-num font-bold">#{row.position}</td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <AvatarBadge avatarId={row.avatarId} color={row.avatarColor} size="xs" />
                        <span
                          className="truncate max-w-[140px]"
                          style={{ color: row.nameTagColor || undefined }}
                        >
                          {row.displayName}
                        </span>
                        <RoleBadge role={row.role} size="xs" />
                        {isMe && <span className="text-[10px] text-sky-300">(YOU)</span>}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-400">{row.carName}</td>
                    <td className="py-2 px-3 text-right font-mono-num text-xs">
                      {row.completedLaps}/{row.totalLaps}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-num text-xs whitespace-nowrap">
                      {row.finished ? (
                        <span className="text-emerald-300">{formatRaceTime(row.finishTimeMs)}</span>
                      ) : (
                        <span className="text-orange-400">DNF</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="mp-play-again-button"
            onClick={onPlayAgain}
            className="flex-1 min-w-[140px] py-3 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-yellow-400 hover:from-orange-400 hover:to-yellow-300 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            PLAY AGAIN
          </button>
          <button
            type="button"
            data-testid="mp-return-lobby-button"
            onClick={onReturnToLobby}
            className="flex-1 min-w-[150px] py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            RETURN TO LOBBY
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Home className="w-4 h-4" />
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
}
