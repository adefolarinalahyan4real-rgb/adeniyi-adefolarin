import { Award, RefreshCw, Trophy, WifiOff, X } from 'lucide-react';
import type { LeaderboardEntry } from '../shared/multiplayer';
import type { ConnectionStatus } from '../game/multiplayer/socketClient';
import { AvatarBadge } from './AvatarBadge';
import { RoleBadge } from './RoleBadge';

interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  localPlayerId: string;
  connectionStatus: ConnectionStatus;
  loading: boolean;
  onRefresh: () => void;
  onClose: () => void;
}

export function LeaderboardModal({
  entries,
  localPlayerId,
  connectionStatus,
  loading,
  onRefresh,
  onClose,
}: LeaderboardModalProps) {
  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/90 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#0D1526] border border-yellow-400/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-yellow-500/15 via-transparent to-sky-500/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-yellow-500/20 border border-yellow-400/40 flex items-center justify-center text-yellow-300">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-wide">
                ONLINE LEADERBOARD
              </h2>
              <p className="text-xs text-slate-300">
                Top drivers ranked by verified online race points & wins
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={connectionStatus !== 'connected' || loading}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              aria-label="Close Leaderboard"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto arcade-scroll">
          {connectionStatus !== 'connected' && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-orange-500/10 border border-orange-500/35 text-orange-300 text-xs font-semibold flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0" />
              Connecting to the multiplayer server to load live rankings...
            </div>
          )}

          {entries.length === 0 ? (
            <div className="rounded-xl bg-[#070B14] border border-slate-800 py-14 px-6 flex flex-col items-center text-center gap-2.5">
              <Award className="w-10 h-10 text-slate-600" />
              <div className="font-display text-lg font-bold text-slate-200">
                No Online Races Recorded Yet
              </div>
              <p className="text-xs text-slate-400 max-w-sm">
                Complete an online multiplayer race to claim your spot on the global leaderboard!
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-[#070B14] border border-slate-800 overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[540px]">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-4 w-16">Rank</th>
                    <th className="py-3 px-4">Racer</th>
                    <th className="py-3 px-4">Car</th>
                    <th className="py-3 px-4 text-right">Wins</th>
                    <th className="py-3 px-4 text-right">Podiums</th>
                    <th className="py-3 px-4 text-right">Races</th>
                    <th className="py-3 px-4 text-right">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {entries.map((entry, idx) => {
                    const rank = idx + 1;
                    const isMe = entry.playerId === localPlayerId;
                    const rankColor =
                      rank === 1
                        ? 'text-yellow-300'
                        : rank === 2
                          ? 'text-slate-200'
                          : rank === 3
                            ? 'text-orange-400'
                            : 'text-slate-400';

                    return (
                      <tr
                        key={entry.playerId}
                        className={`text-sm transition-colors ${
                          isMe ? 'bg-sky-500/12' : 'hover:bg-slate-900/60'
                        }`}
                      >
                        <td className={`py-3 px-4 font-mono-num font-bold ${rankColor}`}>
                          #{rank}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <AvatarBadge
                              avatarId={entry.avatarId}
                              color={entry.avatarColor}
                              size="sm"
                            />
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="font-display font-bold truncate max-w-[160px]"
                                style={{ color: entry.nameTagColor || '#FFFFFF' }}
                              >
                                {entry.displayName}
                              </span>
                              <RoleBadge role={entry.role} size="xs" />
                              {isMe && (
                                <span className="text-[10px] text-yellow-300">(YOU)</span>
                              )}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-300">{entry.lastCarName}</td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-emerald-400">
                          {entry.wins}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-slate-200">
                          {entry.podiums}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num text-slate-400">
                          {entry.races}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-num font-bold text-yellow-300">
                          {entry.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
