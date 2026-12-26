import { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Globe,
  Lock,
  LogOut,
  Play,
  Users,
  WifiOff,
} from 'lucide-react';
import type { RoomSettings, RoomStateView } from '../shared/multiplayer';
import { getTrackById, TRACKS } from '../game/data/tracks';
import type { TrackThemeId } from '../game/types';
import { AvatarBadge } from './AvatarBadge';
import { RoleBadge } from './RoleBadge';

interface WaitingRoomModalProps {
  room: RoomStateView;
  localPlayerId: string;
  onToggleReady: (nextReady: boolean) => Promise<{ ok: boolean; error?: string }>;
  onUpdateSettings: (settings: Partial<RoomSettings>) => Promise<{ ok: boolean; error?: string }>;
  onStartRace: () => Promise<{ ok: boolean; error?: string }>;
  onLeaveRoom: () => Promise<void>;
}

export function WaitingRoomModal({
  room,
  localPlayerId,
  onToggleReady,
  onUpdateSettings,
  onStartRace,
  onLeaveRoom,
}: WaitingRoomModalProps) {
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const me = room.players.find((p) => p.playerId === localPlayerId);
  const isHost = room.hostPlayerId === localPlayerId;
  const track = getTrackById(room.settings.trackId);
  const connectedPlayers = room.players.filter((p) => p.connected);
  const allNonHostReady = connectedPlayers
    .filter((p) => p.playerId !== room.hostPlayerId)
    .every((p) => p.ready);
  const canStart = isHost && connectedPlayers.length >= 2 && allNonHostReady;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      return;
    } catch {
      // Fallback for iframes where Clipboard API permissions are restricted
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = room.code;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } else {
        setActionError(`Copy blocked — share this code manually: ${room.code}`);
      }
    } catch {
      setActionError(`Copy blocked — share this code manually: ${room.code}`);
    }
  };

  const handleReadyClick = async () => {
    if (!me) return;
    setActionError(null);
    setBusy(true);
    const res = await onToggleReady(!me.ready);
    setBusy(false);
    if (!res.ok) setActionError(res.error ?? 'Failed to update ready state.');
  };

  const handleStartClick = async () => {
    setActionError(null);
    setBusy(true);
    const res = await onStartRace();
    setBusy(false);
    if (!res.ok) setActionError(res.error ?? 'Cannot start race yet.');
  };

  const handleSetting = async (patch: Partial<RoomSettings>) => {
    setActionError(null);
    const res = await onUpdateSettings(patch);
    if (!res.ok) setActionError(res.error ?? 'Unable to update room settings.');
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/92 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#0D1526] border border-sky-500/40 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.7)] racing-panel-in">
        {/* Top Bar with Room Code & Copy */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-sky-500/15 via-transparent to-yellow-500/10">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-400">
              {room.settings.isPublic ? (
                <>
                  <Globe className="w-3.5 h-3.5" /> Public Waiting Room
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-yellow-400" /> Private Waiting Room
                </>
              )}
              <span className="text-slate-600">·</span>
              <span className="text-slate-300 font-mono-num">
                {room.players.length}/{room.settings.maxPlayers} Racers
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
              {track.name} · {room.settings.laps} {room.settings.laps === 1 ? 'Lap' : 'Laps'}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 rounded-xl bg-[#070B14] border border-yellow-400/40">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Code
              </span>
              <span
                data-testid="waiting-room-code"
                className="font-mono-num text-xl font-bold text-yellow-300 tracking-[0.2em]"
              >
                {room.code}
              </span>
              <button
                type="button"
                data-testid="copy-room-code"
                onClick={() => void handleCopyCode()}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  copied
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'COPIED!' : 'COPY'}
              </button>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto arcade-scroll grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Player Roster */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-200">
              <span className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-400" />
                Racers in Room ({room.players.length}/{room.settings.maxPlayers})
              </span>
              <span className="text-slate-400 font-normal normal-case">
                {connectedPlayers.length < 2
                  ? 'Waiting for at least 1 more player'
                  : allNonHostReady
                    ? 'All racers ready!'
                    : 'Waiting for ready checks'}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {room.players.map((p) => {
                const isMe = p.playerId === localPlayerId;
                return (
                  <div
                    key={p.playerId}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                      !p.connected
                        ? 'bg-slate-900/50 border-orange-500/30 opacity-70'
                        : isMe
                          ? 'bg-sky-500/12 border-sky-400/60'
                          : 'bg-[#070B14] border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarBadge avatarId={p.avatarId} color={p.avatarColor} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="font-display font-bold text-sm sm:text-base truncate"
                            style={{ color: p.nameTagColor || '#FFFFFF' }}
                          >
                            {p.displayName}
                          </span>
                          <RoleBadge role={p.role} size="xs" />
                          {isMe && (
                            <span className="text-[10px] font-bold text-yellow-300">(YOU)</span>
                          )}
                          {p.isHost && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[10px] font-bold text-orange-300"
                              title="Room Host"
                            >
                              <Crown className="w-3 h-3" />
                              HOST
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-sm inline-block border border-white/30 shrink-0"
                            style={{ backgroundColor: p.carColor }}
                          />
                          <span className="truncate">{p.carName}</span>
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 text-xs font-display font-bold whitespace-nowrap">
                      {!p.connected ? (
                        <span className="inline-flex items-center gap-1 text-orange-400">
                          <WifiOff className="w-3.5 h-3.5" />
                          RECONNECTING...
                        </span>
                      ) : p.isHost ? (
                        <span className="text-emerald-400">READY</span>
                      ) : p.ready ? (
                        <span className="text-emerald-400">READY</span>
                      ) : (
                        <span className="text-slate-400">NOT READY</span>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Empty Slot Hint */}
              {room.players.length < room.settings.maxPlayers && (
                <div className="p-3 rounded-xl border border-dashed border-slate-700/80 bg-[#070B14]/40 text-xs text-slate-400 text-center">
                  Share room code <strong className="text-yellow-300 font-mono-num">{room.code}</strong>{' '}
                  so friends can join ({room.settings.maxPlayers - room.players.length} open{' '}
                  {room.settings.maxPlayers - room.players.length === 1 ? 'slot' : 'slots'}).
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Room Settings (Host editable / Guest read-only) */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200">
              {isHost ? 'Host Race Settings' : 'Race Settings'}
            </div>

            <div className="rounded-xl bg-[#070B14] border border-slate-800 p-4 flex flex-col gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Track
                </label>
                {isHost ? (
                  <select
                    value={room.settings.trackId}
                    onChange={(e) =>
                      void handleSetting({ trackId: e.target.value as TrackThemeId })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0D1526] border border-slate-700 text-white text-sm font-semibold cursor-pointer focus:border-sky-400 focus:outline-none"
                  >
                    {TRACKS.map((t) => (
                      <option key={t.id} value={t.id}>
                        #{t.worldIndex} {t.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="font-display font-bold text-white text-sm">{track.name}</div>
                )}
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Laps
                </div>
                {isHost ? (
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => void handleSetting({ laps: n })}
                        className={`flex-1 py-2 rounded-lg font-mono-num text-sm font-bold cursor-pointer ${
                          room.settings.laps === n
                            ? 'bg-orange-500 text-slate-950'
                            : 'bg-[#0D1526] border border-slate-700 text-slate-300'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="font-mono-num font-bold text-white text-sm">
                    {room.settings.laps} Laps
                  </div>
                )}
              </div>

              {isHost && (
                <>
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                      Max Players
                    </div>
                    <div className="flex gap-1.5">
                      {[2, 4, 6, 8].map((n) => (
                        <button
                          key={n}
                          type="button"
                          disabled={n < room.players.length}
                          onClick={() => void handleSetting({ maxPlayers: n })}
                          className={`flex-1 py-2 rounded-lg font-mono-num text-sm font-bold cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                            room.settings.maxPlayers === n
                              ? 'bg-sky-500 text-slate-950'
                              : 'bg-[#0D1526] border border-slate-700 text-slate-300'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                    <span className="text-xs font-semibold text-slate-300">Room Visibility</span>
                    <button
                      type="button"
                      onClick={() => void handleSetting({ isPublic: !room.settings.isPublic })}
                      className="px-3 py-1.5 rounded-lg bg-[#0D1526] border border-slate-700 hover:border-sky-400 text-xs font-bold text-white cursor-pointer"
                    >
                      {room.settings.isPublic ? 'Public' : 'Private'}
                    </button>
                  </div>
                </>
              )}
            </div>

            {actionError && (
              <div
                role="alert"
                className="px-3.5 py-2 rounded-lg bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs font-semibold"
              >
                {actionError}
              </div>
            )}

            <p className="text-[11px] text-slate-400 leading-relaxed">
              The host can start as soon as at least 2 connected players are in the room and everyone is ready — no need to fill all {room.settings.maxPlayers} slots.
            </p>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-slate-800 bg-[#070B14]/70">
          <button
            type="button"
            data-testid="leave-room-button"
            onClick={() => void onLeaveRoom()}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-rose-950 border border-slate-700 hover:border-rose-500/50 text-slate-200 hover:text-rose-200 font-semibold text-sm flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            LEAVE ROOM
          </button>

          <div className="flex items-center gap-2.5">
            {!isHost ? (
              <button
                type="button"
                data-testid="toggle-ready-button"
                disabled={busy}
                onClick={() => void handleReadyClick()}
                className={`px-7 py-3 rounded-xl font-display font-bold text-base flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  me?.ready
                    ? 'bg-slate-700 hover:bg-slate-600 text-white'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                <Check className="w-5 h-5" />
                {me?.ready ? 'NOT READY' : 'READY UP'}
              </button>
            ) : (
              <button
                type="button"
                data-testid="start-online-race-button"
                disabled={!canStart || busy}
                onClick={() => void handleStartClick()}
                className="px-7 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-yellow-400 hover:from-orange-400 hover:to-yellow-300 disabled:from-slate-700 disabled:to-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-base flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-lg shadow-orange-500/20 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-5 h-5 fill-current" />
                START RACE
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
