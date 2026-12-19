import { useMemo, useState } from 'react';
import { Check, Palette, ShieldCheck, User, X } from 'lucide-react';
import {
  AVATAR_OPTIONS,
  MAX_NAME_LENGTH,
  MIN_NAME_LENGTH,
  PROFILE_COLORS,
  sanitizePlayerName,
} from '../shared/multiplayer';
import { getCarById } from '../game/data/cars';
import { renderCarPreviewDataUrl } from '../game/phaser/carTextures';
import { SaveData } from '../game/types';
import { AvatarBadge } from './AvatarBadge';

interface ProfileModalProps {
  save: SaveData;
  isFirstVisit?: boolean;
  onSaveProfile: (updates: {
    displayName: string;
    avatarId: string;
    avatarColor: string;
  }) => void;
  onClose?: () => void;
}

export function ProfileModal({
  save,
  isFirstVisit = false,
  onSaveProfile,
  onClose,
}: ProfileModalProps) {
  const [nameInput, setNameInput] = useState(
    isFirstVisit && !save.profile.hasChosenName ? '' : save.profile.displayName
  );
  const [avatarId, setAvatarId] = useState(save.profile.avatarId);
  const [avatarColor, setAvatarColor] = useState(save.profile.avatarColor);
  const [error, setError] = useState<string | null>(null);

  const selectedCar = getCarById(save.selectedCarId);
  const carColor = save.carColors[selectedCar.id] ?? selectedCar.defaultColor;
  const carSkin = save.carSkins[selectedCar.id] ?? 'solid';

  const previewUrl = useMemo(
    () => renderCarPreviewDataUrl(selectedCar.shape, carColor, selectedCar.accentColor, carSkin),
    [selectedCar.shape, carColor, selectedCar.accentColor, carSkin]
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
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#04070E]/92 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-2xl bg-[#0D1526] border border-sky-500/35 rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] overflow-hidden racing-panel-in">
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
          {/* Live On-Track Car & Nameplate Preview */}
          <div className="relative rounded-xl bg-[#070B14] border border-slate-800 px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 overflow-hidden">
            <div className="flex items-center gap-3.5 z-10">
              <AvatarBadge avatarId={avatarId} color={avatarColor} size="lg" />
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                  Live Racer Tag
                </div>
                <div className="font-display text-xl font-bold text-white leading-tight">
                  {previewLabel}
                </div>
                <div className="text-xs text-slate-400 font-mono-num flex items-center gap-1.5 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Guest ID: {save.profile.playerId.slice(0, 12)}</span>
                </div>
              </div>
            </div>

            <div className="relative flex flex-col items-center justify-center px-6 py-2">
              <span
                className="mb-1.5 px-2.5 py-0.5 rounded bg-slate-950/90 border border-yellow-400/70 text-[11px] font-display font-bold text-yellow-300 shadow"
              >
                {previewLabel}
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
              Profile Colour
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
