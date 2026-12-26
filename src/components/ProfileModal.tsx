import { useMemo, useState } from 'react';
import { Check, Cloud, LogOut, Palette, ShieldCheck, User, X, Youtube } from 'lucide-react';
import {
  AVATAR_OPTIONS,
  MAX_NAME_LENGTH,
  MIN_NAME_LENGTH,
  PROFILE_COLORS,
  sanitizePlayerName,
} from '../shared/multiplayer';
import {
  COLORFUL_NAME_TAG_COLORS,
  type PlayerRole,
} from '../shared/roles';
import { getCarById } from '../game/data/cars';
import { renderCarPreviewDataUrl } from '../game/phaser/carTextures';
import { SaveData } from '../game/types';
import { AvatarBadge } from './AvatarBadge';
import { RoleBadge } from './RoleBadge';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

interface ProfileModalProps {
  save: SaveData;
  isFirstVisit?: boolean;
  googleUserEmail?: string | null;
  role?: PlayerRole;
  isOwner?: boolean;
  nameTagColor?: string;
  ytChannelUrl?: string;
  ytChannelName?: string;
  ytVerified?: boolean;
  hasNodeBackend?: boolean;
  authBusy?: boolean;
  authError?: string | null;
  onGoogleSignIn?: () => void;
  onGoogleSignOut?: () => void;
  onCheckAndSubmitYt?: (
    url: string
  ) => Promise<{ ok: boolean; isYouTuber: boolean; needsManualReview?: boolean; message: string }>;
  onSaveProfile: (updates: {
    displayName: string;
    avatarId: string;
    avatarColor: string;
    nameTagColor: string;
  }) => void;
  onClose?: () => void;
}

export function ProfileModal({
  save,
  isFirstVisit = false,
  googleUserEmail = null,
  role = 'player',
  isOwner = false,
  nameTagColor,
  ytChannelUrl = '',
  ytChannelName = '',
  ytVerified = false,
  hasNodeBackend = false,
  authBusy = false,
  authError = null,
  onGoogleSignIn,
  onGoogleSignOut,
  onCheckAndSubmitYt,
  onSaveProfile,
  onClose,
}: ProfileModalProps) {
  const effectiveRole: PlayerRole = isOwner ? 'owner' : role;
  const [nameInput, setNameInput] = useState(
    isFirstVisit && !save.profile.hasChosenName ? '' : save.profile.displayName
  );
  const [avatarId, setAvatarId] = useState(save.profile.avatarId);
  const [avatarColor, setAvatarColor] = useState(save.profile.avatarColor);
  const [selectedTagColor, setSelectedTagColor] = useState(
    nameTagColor || save.profile.nameTagColor || (isOwner ? '#FACC15' : '#F8FAFC')
  );
  const [error, setError] = useState<string | null>(null);

  const [ytInput, setYtInput] = useState(ytChannelUrl);
  const [ytBusy, setYtBusy] = useState(false);
  const [ytStatus, setYtStatus] = useState<{ kind: 'ok' | 'info' | 'err'; text: string } | null>(
    null
  );

  const selectedCar = getCarById(save.selectedCarId);
  const carColor = save.carColors[selectedCar.id] ?? selectedCar.defaultColor;
  const carSkin = save.carSkins[selectedCar.id] ?? 'solid';
  const specialLivery: 'yt' | 'owner' | undefined =
    selectedCar.id === 'yt_creator_gt' ? 'yt' : isOwner ? 'owner' : undefined;

  const previewUrl = useMemo(
    () =>
      renderCarPreviewDataUrl(
        selectedCar.shape,
        carColor,
        selectedCar.accentColor,
        carSkin,
        specialLivery
      ),
    [selectedCar.shape, carColor, selectedCar.accentColor, carSkin, specialLivery]
  );

  const liveNameCheck = useMemo(() => sanitizePlayerName(nameInput), [nameInput]);
  const previewLabel = liveNameCheck.name || save.profile.displayName || 'Racer';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const check = sanitizePlayerName(nameInput);
    if (!check.valid) {
      setError(check.error ?? 'Please enter a valid racer name.');
      return;
    }
    setError(null);
    onSaveProfile({
      displayName: check.name,
      avatarId,
      avatarColor,
      nameTagColor: selectedTagColor,
    });
  };

  const handleSkipDefault = () => {
    const fallback = sanitizePlayerName(save.profile.displayName).valid
      ? save.profile.displayName
      : 'Racer';
    onSaveProfile({
      displayName: fallback,
      avatarId,
      avatarColor,
      nameTagColor: selectedTagColor,
    });
  };

  const handleCheckYt = async () => {
    if (!onCheckAndSubmitYt) return;
    setYtStatus(null);
    setYtBusy(true);
    try {
      const res = await onCheckAndSubmitYt(ytInput);
      setYtStatus({
        kind: res.isYouTuber ? 'ok' : res.ok ? 'info' : 'err',
        text: res.message,
      });
    } catch (err) {
      setYtStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to check YouTube channel.',
      });
    } finally {
      setYtBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#04070E]/92 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[94vh] overflow-y-auto arcade-scroll bg-[#0D1526] border border-sky-500/35 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-sky-500/15 via-transparent to-orange-500/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="profile-modal-title"
                className="font-display text-xl sm:text-2xl font-bold text-white tracking-wide truncate"
              >
                {isFirstVisit ? 'CREATE YOUR RACER PROFILE' : 'PLAYER PROFILE'}
              </h2>
              <p className="text-xs text-slate-300">
                {isFirstVisit
                  ? 'Pick your display name and badge before hitting the track — no account needed.'
                  : 'Update your display name, avatar, and colour anytime.'}
              </p>
            </div>
          </div>

          {!isFirstVisit && onClose && (
            <button
              type="button"
              aria-label="Close Profile"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 flex flex-col gap-5">
          {/* Google Account & Cloud Save Banner */}
          {(onGoogleSignIn || googleUserEmail) && (
            <div className="rounded-xl bg-[#070B14] border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              {googleUserEmail ? (
                <>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Cloud className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-emerald-300">
                        Signed in with Google · Cloud Save Active
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {googleUserEmail}
                      </div>
                    </div>
                  </div>
                  {onGoogleSignOut && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={onGoogleSignOut}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">
                      Sync your cars, coins & progress
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Sign in with Google to save automatically across devices — or keep playing as a guest.
                    </div>
                    {authError && (
                      <div className="text-[11px] font-semibold text-rose-400 mt-1" role="alert">
                        {authError}
                      </div>
                    )}
                  </div>
                  {onGoogleSignIn && (
                    <button
                      type="button"
                      data-testid="profile-google-signin-button"
                      disabled={authBusy}
                      onClick={onGoogleSignIn}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-semibold text-xs flex items-center gap-2 cursor-pointer shadow whitespace-nowrap shrink-0 transition-colors"
                    >
                      <GoogleMark />
                      {authBusy ? 'Signing in...' : 'Sign in with Google'}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Live On-Track Car & Nameplate Preview */}
          <div className="relative rounded-xl bg-[#070B14] border border-slate-800 px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 overflow-hidden">
            <div className="flex items-center gap-3.5 z-10">
              <AvatarBadge avatarId={avatarId} color={avatarColor} size="lg" />
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Live Racer Tag
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div
                    className="font-display text-xl font-bold leading-tight"
                    style={{ color: selectedTagColor }}
                  >
                    {previewLabel}
                  </div>
                  <RoleBadge role={effectiveRole} size="sm" />
                </div>
                <div className="text-xs text-slate-400 font-mono-num flex items-center gap-1.5 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Guest ID: {save.profile.playerId.slice(0, 12)}</span>
                </div>
              </div>
            </div>

            <div className="relative flex flex-col items-center justify-center px-6 py-2">
              <span
                className="mb-1.5 px-2.5 py-0.5 rounded bg-slate-950/90 border border-slate-600/80 text-[11px] font-display font-bold shadow inline-flex items-center gap-1.5"
                style={{ color: selectedTagColor, borderColor: selectedTagColor }}
              >
                <RoleBadge role={effectiveRole} size="xs" />
                <span>{previewLabel}</span>
              </span>
              <img
                src={previewUrl}
                alt={selectedCar.name}
                className="w-20 h-auto object-contain rotate-0 drop-shadow-[0_6px_12px_rgba(14,165,233,0.3)]"
              />
            </div>
          </div>

          {/* Display Name Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="player-display-name"
                className="text-xs font-bold uppercase tracking-wider text-slate-200"
              >
                Display Name
              </label>
              <span className="text-xs font-mono-num text-slate-400">
                {nameInput.length}/{MAX_NAME_LENGTH}
              </span>
            </div>
            <input
              id="player-display-name"
              data-testid="profile-name-input"
              type="text"
              autoFocus
              maxLength={MAX_NAME_LENGTH + 4}
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (error) setError(null);
              }}
              placeholder={`Enter name (${MIN_NAME_LENGTH}-${MAX_NAME_LENGTH} chars, e.g. TurboMax)`}
              className="w-full px-4 py-3 rounded-xl bg-[#070B14] border border-slate-700 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 text-white font-display font-bold text-base placeholder:text-slate-500 transition-colors"
            />
            {error ? (
              <p className="mt-1.5 text-xs font-semibold text-rose-400" role="alert">
                {error}
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-400">
                Shown above your car in all online races. Letters, numbers, spaces, hyphens, and underscores allowed.
              </p>
            )}
          </div>

          {/* Avatar Picker */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-200 mb-2">
              Choose Badge Avatar
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {AVATAR_OPTIONS.map((opt) => {
                const active = avatarId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAvatarId(opt.id)}
                    className={`p-2 rounded-xl border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 ring-1 ring-sky-400/60'
                        : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <AvatarBadge avatarId={opt.id} color={avatarColor} size="sm" />
                    <span className="text-[10px] font-semibold text-slate-300 truncate w-full text-center">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Profile Colour Picker */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-200 mb-2">
              <Palette className="w-3.5 h-3.5 text-orange-400" />
              Avatar Badge Colour
            </div>
            <div className="flex flex-wrap gap-2">
              {PROFILE_COLORS.map((hex) => {
                const active = avatarColor.toUpperCase() === hex.toUpperCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Select profile color ${hex}`}
                    onClick={() => setAvatarColor(hex)}
                    className={`w-8 h-8 rounded-lg border-2 cursor-pointer transition-transform ${
                      active ? 'border-white scale-110 shadow-md' : 'border-slate-800 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>
          </div>

          {/* Colorful Name Tag Colour Picker */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-200 mb-2">
              <Palette className="w-3.5 h-3.5 text-pink-400" />
              Name Tag Colour (Shown Above Car)
            </div>
            <div className="flex flex-wrap gap-2">
              {COLORFUL_NAME_TAG_COLORS.map((item) => {
                const active = selectedTagColor.toUpperCase() === item.hex.toUpperCase();
                return (
                  <button
                    key={item.hex}
                    type="button"
                    title={item.label}
                    aria-label={`Select name tag color ${item.label}`}
                    onClick={() => setSelectedTagColor(item.hex)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer transition-transform flex items-center gap-1.5 ${
                      active
                        ? 'bg-slate-800 border-white scale-105 text-white'
                        : 'bg-[#070B14] border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                      style={{ backgroundColor: item.hex }}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* YouTube Creator Rank Verification */}
          {!isFirstVisit && (
            <div className="rounded-xl bg-[#070B14] border border-rose-500/35 p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 font-display font-bold text-sm text-white">
                  <Youtube className="w-4 h-4 text-red-500" />
                  <span>YouTube Creator Rank (YT)</span>
                  <RoleBadge role="yt" size="xs" />
                </div>
                {ytVerified && (
                  <span className="text-[11px] font-bold text-emerald-400">
                    ✓ Verified Creator{ytChannelName ? `: ${ytChannelName}` : ''}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Enter your YouTube channel URL to check if you&apos;re a YouTuber and unlock the exclusive red &amp; white <strong className="text-rose-300">Creator YT-R</strong> car plus the <strong className="text-white">YT</strong> name tag.
              </p>

              {!googleUserEmail ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs text-amber-300 font-semibold">
                    Sign in with Google to submit your channel URL.
                  </span>
                  {onGoogleSignIn && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={onGoogleSignIn}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <GoogleMark />
                      Sign in with Google
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      data-testid="yt-channel-url-input"
                      value={ytInput}
                      onChange={(e) => setYtInput(e.target.value)}
                      placeholder="https://www.youtube.com/@YourChannel"
                      className="flex-1 px-3 py-2 rounded-lg bg-[#0D1526] border border-slate-700 focus:border-red-500 focus:outline-none text-xs text-white placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      data-testid="yt-channel-check-button"
                      disabled={ytBusy || !ytInput.trim()}
                      onClick={() => void handleCheckYt()}
                      className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-45 text-white font-display font-bold text-xs whitespace-nowrap cursor-pointer"
                    >
                      {ytBusy ? 'CHECKING...' : 'CHECK & SUBMIT'}
                    </button>
                  </div>
                  {ytStatus && (
                    <p
                      className={`text-xs font-semibold ${
                        ytStatus.kind === 'ok'
                          ? 'text-emerald-400'
                          : ytStatus.kind === 'err'
                            ? 'text-rose-400'
                            : 'text-amber-300'
                      }`}
                    >
                      {ytStatus.text}
                    </p>
                  )}
                  {!hasNodeBackend && !ytStatus && (
                    <p className="text-[10px] text-slate-500">
                      Format is checked immediately and sent to the Owner/Admin panel for quick approval.
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            {isFirstVisit ? (
              <button
                type="button"
                onClick={handleSkipDefault}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-sm cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                Use Guest Name
              </button>
            ) : (
              onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              )
            )}
            <button
              type="submit"
              data-testid="profile-save-button"
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-500 hover:from-sky-400 hover:to-blue-400 text-slate-950 font-display font-bold text-base flex items-center gap-2 cursor-pointer shadow-lg shadow-sky-500/20 transition-colors whitespace-nowrap shrink-0"
            >
              <Check className="w-5 h-5" />
              {isFirstVisit ? 'SAVE & START RACING' : 'SAVE PROFILE'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
