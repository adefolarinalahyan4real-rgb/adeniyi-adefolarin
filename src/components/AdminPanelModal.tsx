import { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  ExternalLink,
  Search,
  Shield,
  Users,
  X,
  Youtube,
} from 'lucide-react';
import type { PlayerRoleRecord, YouTubeCheckResult } from '../firebase/rolesAndUpdates';
import {
  canManageTargetRole,
  COLORFUL_NAME_TAG_COLORS,
  type PlayerRole,
  validateYouTubeChannelUrl,
} from '../shared/roles';
import { RoleBadge } from './RoleBadge';

interface AdminPanelModalProps {
  records: PlayerRoleRecord[];
  actorUid: string;
  actorRole: PlayerRole;
  isOwner: boolean;
  hasNodeBackend: boolean;
  onClose: () => void;
  onManageRole: (
    targetUid: string,
    updates: {
      role: 'player' | 'yt' | 'admin';
      ytVerified?: boolean;
      nameTagColor?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onCheckYouTube: (url: string) => Promise<YouTubeCheckResult>;
}

export function AdminPanelModal({
  records,
  actorUid,
  actorRole,
  isOwner,
  hasNodeBackend,
  onClose,
  onManageRole,
  onCheckYouTube,
}: AdminPanelModalProps) {
  const [search, setSearch] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [checkingUid, setCheckingUid] = useState<string | null>(null);
  const [checkNotes, setCheckNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const pendingYtRequests = useMemo(
    () => records.filter((r) => r.ytChannelUrl && r.role === 'player'),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (r) =>
        r.displayName.toLowerCase().includes(q) ||
        r.userId.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q) ||
        r.ytChannelName.toLowerCase().includes(q)
    );
  }, [records, search]);

  const handleSetRole = async (
    target: PlayerRoleRecord,
    nextRole: 'player' | 'yt' | 'admin',
    extra?: { ytVerified?: boolean; nameTagColor?: string }
  ) => {
    const perm = canManageTargetRole(actorRole, isOwner, target.role, nextRole);
    if (!perm.allowed) {
      setError(perm.reason ?? 'Not permitted.');
      return;
    }
    setError(null);
    setNotice(null);
    setBusyUid(target.userId);
    const res = await onManageRole(target.userId, {
      role: nextRole,
      ytVerified: extra?.ytVerified ?? (nextRole === 'yt' ? true : target.ytVerified),
      nameTagColor: extra?.nameTagColor,
    });
    setBusyUid(null);
    if (!res.ok) {
      setError(res.error ?? 'Unable to update player rank.');
      return;
    }
    setNotice(`Updated ${target.displayName} to ${nextRole.toUpperCase()}.`);
    window.setTimeout(() => setNotice(null), 2600);
  };

  const handleVerifyYtRow = async (target: PlayerRoleRecord) => {
    if (!target.ytChannelUrl) return;
    setError(null);
    setCheckingUid(target.userId);
    const result = await onCheckYouTube(target.ytChannelUrl);
    setCheckingUid(null);
    setCheckNotes((prev) => ({
      ...prev,
      [target.userId]: result.isYouTuber
        ? `Verified channel: ${result.channelName}`
        : result.reason,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[#04070E]/92 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0D1526] border border-sky-400/40 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.75)] racing-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-yellow-500/15 via-sky-500/10 to-rose-500/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/45 flex items-center justify-center text-sky-300 shrink-0">
              {isOwner ? <Crown className="w-5 h-5 text-yellow-300" /> : <Shield className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="admin-panel-title"
                  className="font-display text-xl sm:text-2xl font-bold text-white tracking-wide"
                >
                  {isOwner ? 'OWNER & ADMIN PANEL' : 'ADMIN PANEL'}
                </h2>
                <RoleBadge role={isOwner ? 'owner' : actorRole} size="sm" />
              </div>
              <p className="text-xs text-slate-300">
                {isOwner
                  ? 'All 16 Cars Unlocked · Unlimited Coins · Updates Log · Grant Admin & YT Ranks'
                  : 'Promote players to Admin, verify YouTubers, and grant YT Creator rank'}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close Admin Panel"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto arcade-scroll flex flex-col gap-5">
          {(error || notice) && (
            <div
              className={`px-4 py-2.5 rounded-xl border text-xs font-semibold ${
                error
                  ? 'bg-rose-950/75 border-rose-500/50 text-rose-200'
                  : 'bg-emerald-950/75 border-emerald-500/45 text-emerald-200'
              }`}
            >
              {error ?? notice}
            </div>
          )}

          {/* Pending YouTube Requests */}
          {pendingYtRequests.length > 0 && (
            <div className="rounded-xl bg-[#070B14] border border-rose-500/40 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
                  <Youtube className="w-4 h-4 text-rose-400" />
                  <span>YouTube Channel Verification Requests ({pendingYtRequests.length})</span>
                </div>
                {!hasNodeBackend && (
                  <span className="text-[10px] text-amber-300">Manual review mode</span>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {pendingYtRequests.map((req) => {
                  const linkCheck = validateYouTubeChannelUrl(req.ytChannelUrl);
                  return (
                    <div
                      key={`yt-req-${req.userId}`}
                      className="p-3 rounded-lg bg-[#0D1526] border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-display font-bold text-white text-sm">
                            {req.displayName}
                          </span>
                          {req.ytChannelName && (
                            <span className="text-xs text-rose-300">{req.ytChannelName}</span>
                          )}
                        </div>
                        {linkCheck.valid ? (
                          <a
                            href={linkCheck.normalizedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 underline truncate max-w-full"
                          >
                            {linkCheck.normalizedUrl}
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">Invalid URL saved</span>
                        )}
                        {checkNotes[req.userId] && (
                          <div className="text-[11px] text-amber-300 mt-1">
                            {checkNotes[req.userId]}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={checkingUid === req.userId || !linkCheck.valid}
                          onClick={() => void handleVerifyYtRow(req)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs font-semibold cursor-pointer disabled:opacity-40"
                        >
                          {checkingUid === req.userId ? 'Checking...' : 'Check Channel'}
                        </button>
                        <button
                          type="button"
                          disabled={busyUid === req.userId}
                          onClick={() =>
                            void handleSetRole(req, 'yt', {
                              ytVerified: true,
                              nameTagColor: '#EF4444',
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-display font-bold text-xs flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Approve YT
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Users className="w-4 h-4 text-sky-400" />
              Registered Players ({filteredRecords.length})
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, rank, or ID..."
                className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#070B14] border border-slate-700 focus:border-sky-400 focus:outline-none text-xs text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Player Directory */}
          {filteredRecords.length === 0 ? (
            <div className="rounded-xl bg-[#070B14] border border-slate-800 py-12 px-6 text-center text-xs text-slate-400">
              No matching players found. Players appear here after signing in with Google.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredRecords.map((rec) => {
                const isTargetOwner = rec.role === 'owner';
                const isSelf = rec.userId === actorUid;
                const linkCheck = rec.ytChannelUrl
                  ? validateYouTubeChannelUrl(rec.ytChannelUrl)
                  : null;
                const canTouch = !isTargetOwner && (isOwner || actorRole === 'admin');
                const isBusy = busyUid === rec.userId;

                return (
                  <div
                    key={rec.userId}
                    className={`p-3.5 rounded-xl border flex flex-col gap-3 ${
                      isTargetOwner
                        ? 'bg-yellow-500/10 border-yellow-400/45'
                        : rec.role === 'admin'
                          ? 'bg-sky-500/10 border-sky-400/40'
                          : rec.role === 'yt'
                            ? 'bg-rose-500/10 border-rose-400/40'
                            : 'bg-[#070B14] border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="font-display font-bold text-base truncate"
                            style={{ color: rec.nameTagColor || '#F8FAFC' }}
                          >
                            {rec.displayName}
                          </span>
                          <RoleBadge role={rec.role} size="sm" />
                          {isSelf && (
                            <span className="text-[10px] font-bold text-emerald-400">(YOU)</span>
                          )}
                          {rec.ytVerified && (
                            <span className="text-[10px] font-bold text-rose-300">
                              ✓ YT Verified
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-400 flex items-center gap-2 flex-wrap mt-0.5">
                          <span>ID: {rec.userId.slice(0, 14)}</span>
                          {linkCheck?.valid && (
                            <a
                              href={linkCheck.normalizedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 underline"
                            >
                              {rec.ytChannelName || linkCheck.handleOrId}
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isTargetOwner ? (
                          <span className="text-xs font-bold text-yellow-300 px-3 py-1 rounded-lg bg-yellow-500/15 border border-yellow-400/35">
                            Protected Owner
                          </span>
                        ) : canTouch ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleSetRole(
                                  rec,
                                  rec.role === 'admin' ? 'player' : 'admin',
                                  {
                                    nameTagColor:
                                      rec.role === 'admin' ? '#F8FAFC' : '#38BDF8',
                                  }
                                )
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
                                rec.role === 'admin'
                                  ? 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                                  : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                              }`}
                            >
                              <Shield className="w-3.5 h-3.5" />
                              {rec.role === 'admin' ? 'Revoke Admin' : 'Make Admin'}
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleSetRole(
                                  rec,
                                  rec.role === 'yt' ? 'player' : 'yt',
                                  {
                                    ytVerified: rec.role !== 'yt',
                                    nameTagColor: rec.role === 'yt' ? '#F8FAFC' : '#EF4444',
                                  }
                                )
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
                                rec.role === 'yt'
                                  ? 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                                  : 'bg-red-600 hover:bg-red-500 text-white'
                              }`}
                            >
                              <Youtube className="w-3.5 h-3.5" />
                              {rec.role === 'yt' ? 'Revoke YT' : 'Grant YT'}
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>

                    {/* Quick Colorful Name Tag Swatches for editable non-Owner rows */}
                    {canTouch && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                          Tag Colour:
                        </span>
                        {COLORFUL_NAME_TAG_COLORS.slice(0, 7).map((c) => {
                          const active = rec.nameTagColor.toUpperCase() === c.hex.toUpperCase();
                          return (
                            <button
                              key={c.hex}
                              type="button"
                              disabled={isBusy}
                              title={c.label}
                              aria-label={`Set ${rec.displayName} tag colour to ${c.label}`}
                              onClick={() =>
                                void handleSetRole(
                                  rec,
                                  rec.role === 'owner' ? 'admin' : rec.role,
                                  { nameTagColor: c.hex }
                                )
                              }
                              className={`w-5 h-5 rounded border cursor-pointer disabled:opacity-40 transition-transform ${
                                active ? 'border-white scale-115' : 'border-slate-700 hover:scale-110'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
