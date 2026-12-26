import { useState } from 'react';
import {
  Globe,
  Hash,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Users,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import type { PublicRoomSummary, RoomSettings } from '../shared/multiplayer';
import { sanitizeRoomCode } from '../shared/multiplayer';
import type { ConnectionStatus, MultiplayerTransportMode } from '../game/multiplayer/socketClient';
import { getTrackById, TRACKS } from '../game/data/tracks';
import { SaveData, TrackThemeId } from '../game/types';
import { AvatarBadge } from './AvatarBadge';

interface OnlineLobbyModalProps {
  save: SaveData;
  transportMode?: MultiplayerTransportMode;
  connectionStatus: ConnectionStatus;
  connectionError?: string | null;
  publicRooms: PublicRoomSummary[];
  googleUserEmail?: string | null;
  authBusy?: boolean;
  authError?: string | null;
  onGoogleSignIn?: () => void;
  onClose: () => void;
  onEditProfile: () => void;
  onRetryConnect: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (settings: Partial<RoomSettings>) => Promise<{ ok: boolean; error?: string }>;
  onJoinRoom: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onQuickMatch: () => Promise<{ ok: boolean; error?: string }>;
}

export function OnlineLobbyModal({
  save,
  transportMode = 'socket',
  connectionStatus,
  connectionError = null,
  publicRooms,
  googleUserEmail = null,
  authBusy = false,
  authError = null,
  onGoogleSignIn,
  onClose,
  onEditProfile,
  onRetryConnect,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onQuickMatch,
}: OnlineLobbyModalProps) {
  const [activeTab, setActiveTab] = useState<'join' | 'create'>('join');
  const [joinCode, setJoinCode] = useState('');
  const [trackId, setTrackId] = useState<TrackThemeId>(TRACKS[0].id);
  const [laps, setLaps] = useState(2);
  const [maxPlayers, setMaxPlayers] = useState(8);
  const [isPublic, setIsPublic] = useState(true);
  const [busyAction, setBusyAction] = useState<'create' | 'join' | 'quick' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isCloudMode = transportMode === 'firebase';
  const needsGoogleSignIn = isCloudMode && !googleUserEmail;
  const isConnected = connectionStatus === 'connected';

  const handleQuickMatch = async () => {
    setErrorMsg(null);
    setBusyAction('quick');
    const res = await onQuickMatch();
    setBusyAction(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Could not find a match right now.');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusyAction('create');
    const res = await onCreateRoom({ trackId, laps, maxPlayers, isPublic });
    setBusyAction(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Could not create room.');
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeRoomCode(joinCode);
    if (cleaned.length < 4) {
      setErrorMsg('Please enter a valid room code (e.g. A7K9P2).');
      return;
    }
    setErrorMsg(null);
    setBusyAction('join');
    const res = await onJoinRoom(cleaned);
    setBusyAction(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Unable to join that room.');
  };

  const handleJoinPublic = async (code: string) => {
    setErrorMsg(null);
    setBusyAction('join');
    const res = await onJoinRoom(code);
    setBusyAction(null);
    if (!res.ok) setErrorMsg(res.error ?? 'Unable to join that room.');
  };

  const statusMeta = needsGoogleSignIn
    ? {
        icon: <Lock className="w-3.5 h-3.5 text-yellow-400" />,
        label: 'Cloud · Sign In Required',
        cls: 'text-yellow-300 bg-yellow-500/10 border-yellow-500/35',
      }
    : connectionStatus === 'connected'
      ? {
          icon: <Wifi className="w-3.5 h-3.5 text-emerald-400" />,
          label: isCloudMode ? 'Cloud Live' : 'Connected',
          cls: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
        }
      : connectionStatus === 'connecting' || transportMode === 'probing'
        ? {
            icon: <RefreshCw className="w-3.5 h-3.5 text-sky-400 animate-spin" />,
            label: 'Connecting...',
            cls: 'text-sky-300 bg-sky-500/10 border-sky-500/30',
          }
        : {
            icon: <WifiOff className="w-3.5 h-3.5 text-orange-400" />,
            label: 'Connection Lost — Reconnecting...',
            cls: 'text-orange-300 bg-orange-500/10 border-orange-500/35',
          };

  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/90 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0D1526] border border-sky-500/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-sky-500/15 via-transparent to-orange-500/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-wide">
                ONLINE MULTIPLAYER LOBBY
              </h2>
              <p className="text-xs text-slate-300">
                Real-time rooms with live racers around the world
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap ${statusMeta.cls}`}
            >
              {statusMeta.icon}
              {statusMeta.label}
            </span>

            {!isConnected && !needsGoogleSignIn && (
              <button
                type="button"
                onClick={onRetryConnect}
                className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                Retry
              </button>
            )}

            <button
              type="button"
              onClick={onEditProfile}
              className="hidden sm:inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              <AvatarBadge
                avatarId={save.profile.avatarId}
                color={save.profile.avatarColor}
                size="xs"
              />
              <span className="max-w-[96px] truncate">{save.profile.displayName}</span>
            </button>

            <button
              type="button"
              aria-label="Close Online Lobby"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto arcade-scroll flex flex-col gap-5">
          {/* Quick Match Hero Banner */}
          <div className="rounded-xl bg-gradient-to-r from-[#0B2340] via-[#101C36] to-[#261812] border border-sky-500/35 p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-yellow-400" />
                Instant Quick Match
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Automatically joins an open public race or starts a new public room for others to join.
              </p>
            </div>
            <button
              type="button"
              data-testid="quick-match-button"
              disabled={busyAction !== null}
              onClick={() => void handleQuickMatch()}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-orange-500 to-yellow-400 hover:from-orange-400 hover:to-yellow-300 disabled:from-slate-700 disabled:to-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-base flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-lg shadow-orange-500/20 whitespace-nowrap shrink-0 transition-colors"
            >
              {busyAction === 'quick' ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  SEARCHING FOR PLAYERS...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  QUICK MATCH
                </>
              )}
            </button>
          </div>

          {needsGoogleSignIn && (
            <div
              data-testid="cloud-signin-banner"
              className="rounded-xl bg-gradient-to-r from-amber-500/15 via-[#131C32] to-sky-500/15 border border-yellow-400/40 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="font-display text-sm sm:text-base font-bold text-yellow-300 flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  Sign in with Google to Play Online
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  This hosted site uses Cloud Multiplayer. Sign in with Google to create rooms, join friends, and race live.
                </p>
                {authError && (
                  <p className="text-xs text-rose-300 font-semibold mt-1">{authError}</p>
                )}
              </div>
              {onGoogleSignIn && (
                <button
                  type="button"
                  data-testid="cloud-google-signin-button"
                  disabled={authBusy}
                  onClick={onGoogleSignIn}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 disabled:bg-slate-600 text-slate-900 font-display font-bold text-sm cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors"
                >
                  {authBusy ? 'SIGNING IN...' : 'SIGN IN WITH GOOGLE'}
                </button>
              )}
            </div>
          )}

          {(errorMsg || (!isConnected && !needsGoogleSignIn && connectionError)) && (
            <div
              role="alert"
              className="px-4 py-2.5 rounded-xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs font-semibold flex items-center justify-between gap-3"
            >
              <span>{errorMsg ?? connectionError}</span>
              {errorMsg && (
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  className="text-rose-300 hover:text-white cursor-pointer"
                  aria-label="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* Action Tabs + Live Public Rooms */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Panel: Join Room / Create Room */}
            <div className="lg:col-span-6 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070B14] border border-slate-800">
                <button
                  type="button"
                  data-testid="tab-join-room"
                  onClick={() => {
                    setActiveTab('join');
                    setErrorMsg(null);
                  }}
                  className={`py-2.5 rounded-lg font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === 'join'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <Hash className="w-4 h-4" />
                  JOIN ROOM
                </button>
                <button
                  type="button"
                  data-testid="tab-create-room"
                  onClick={() => {
                    setActiveTab('create');
                    setErrorMsg(null);
                  }}
                  className={`py-2.5 rounded-lg font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === 'create'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  CREATE ROOM
                </button>
              </div>

              {activeTab === 'join' ? (
                <form
                  onSubmit={(e) => void handleJoinSubmit(e)}
                  className="rounded-xl bg-[#070B14] border border-slate-800 p-5 flex flex-col gap-4"
                >
                  <div>
                    <label
                      htmlFor="join-room-code"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2"
                    >
                      Room Code
                    </label>
                    <input
                      id="join-room-code"
                      data-testid="join-room-code-input"
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(sanitizeRoomCode(e.target.value))}
                      placeholder="e.g. A7K9P2"
                      maxLength={24}
                      autoComplete="off"
                      className="w-full px-4 py-3.5 rounded-xl bg-[#0D1526] border border-slate-700 focus:border-sky-400 focus:outline-none text-white font-mono-num text-xl font-bold tracking-[0.28em] text-center uppercase placeholder:tracking-normal placeholder:text-slate-500"
                    />
                  </div>
                  <button
                    type="submit"
                    data-testid="join-room-submit"
                    disabled={busyAction !== null}
                    className="w-full py-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-base cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    {busyAction === 'join' ? 'JOINING...' : 'JOIN BY CODE'}
                  </button>
                  <p className="text-[11px] text-slate-400 text-center">
                    Ask a friend for their 6-character code from the waiting room.
                  </p>
                </form>
              ) : (
                <form
                  onSubmit={(e) => void handleCreate(e)}
                  className="rounded-xl bg-[#070B14] border border-slate-800 p-4 flex flex-col gap-4"
                >
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Track
                    </label>
                    <select
                      value={trackId}
                      onChange={(e) => setTrackId(e.target.value as TrackThemeId)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#0D1526] border border-slate-700 focus:border-sky-400 focus:outline-none text-white font-semibold text-sm cursor-pointer"
                    >
                      {TRACKS.map((t) => (
                        <option key={t.id} value={t.id}>
                          #{t.worldIndex} {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Laps
                      </div>
                      <div className="flex gap-1">
                        {[1, 2, 3, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setLaps(n)}
                            className={`flex-1 py-2 rounded-lg font-mono-num text-sm font-bold cursor-pointer ${
                              laps === n
                                ? 'bg-orange-500 text-slate-950'
                                : 'bg-[#0D1526] border border-slate-700 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                        Max Players
                      </div>
                      <div className="flex gap-1">
                        {[2, 4, 6, 8].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setMaxPlayers(n)}
                            className={`flex-1 py-2 rounded-lg font-mono-num text-sm font-bold cursor-pointer ${
                              maxPlayers === n
                                ? 'bg-sky-500 text-slate-950'
                                : 'bg-[#0D1526] border border-slate-700 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPublic(true)}
                      className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        isPublic
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-[#0D1526] border-slate-700 text-slate-400'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      Public Room
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPublic(false)}
                      className={`py-2 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        !isPublic
                          ? 'bg-yellow-500/20 border-yellow-400 text-yellow-300'
                          : 'bg-[#0D1526] border-slate-700 text-slate-400'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      Private (Code)
                    </button>
                  </div>

                  <button
                    type="submit"
                    data-testid="create-room-submit"
                    disabled={busyAction !== null}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-500 hover:from-sky-400 hover:to-blue-400 disabled:from-slate-700 disabled:to-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-base cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    {busyAction === 'create' ? 'CREATING...' : 'CREATE ROOM'}
                  </button>
                </form>
              )}
            </div>

            {/* Right Panel: Live Public Rooms */}
            <div className="lg:col-span-6 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-200">
                  <Users className="w-4 h-4 text-sky-400" />
                  Public Rooms ({publicRooms.length})
                </div>
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Refresh
                </button>
              </div>

              <div className="rounded-xl bg-[#070B14] border border-slate-800 p-2.5 min-h-[240px] max-h-[320px] overflow-y-auto arcade-scroll flex flex-col gap-2">
                {publicRooms.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-slate-400 gap-2">
                    <Globe className="w-8 h-8 text-slate-600" />
                    <div className="font-display font-bold text-sm text-slate-300">
                      No open public rooms right now
                    </div>
                    <p className="text-xs max-w-xs">
                      Create a public room or hit Quick Match so other racers can join you!
                    </p>
                  </div>
                ) : (
                  publicRooms.map((rm) => {
                    const trk = getTrackById(rm.trackId);
                    const full = rm.playerCount >= rm.maxPlayers;
                    const joinable = rm.status === 'waiting' && !full;
                    return (
                      <div
                        key={rm.code}
                        className="p-3 rounded-xl bg-[#0D1526] border border-slate-800 hover:border-sky-500/40 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-yellow-300">
                              {rm.code}
                            </span>
                            <span className="text-slate-600">·</span>
                            <span className="font-display font-bold text-sm text-white truncate">
                              {trk.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                            Host: {rm.hostName} · {rm.laps} Laps ·{' '}
                            <span className="font-mono-num text-sky-300">
                              {rm.playerCount}/{rm.maxPlayers}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!joinable || busyAction !== null}
                          onClick={() => void handleJoinPublic(rm.code)}
                          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 text-slate-950 disabled:text-slate-500 font-display font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors"
                        >
                          {rm.status !== 'waiting' ? 'RACING' : full ? 'FULL' : 'JOIN'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
