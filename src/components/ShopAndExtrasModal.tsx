import { Award, Check, Gift, RotateCcw, Shield, Volume2, X, Zap } from 'lucide-react';
import { ACHIEVEMENTS, CAR_SKINS, DAILY_REWARDS } from '../game/data/achievements';
import { CarSkinId, GameSettings, SaveData } from '../game/types';
import { CoinSvg, TrophySvg } from './Icons';

interface ShopModalProps {
  save: SaveData;
  dailyAvailable: boolean;
  isOwner?: boolean;
  onClose: () => void;
  onClaimDaily: () => void;
  onBuySkin: (skinId: CarSkinId) => void;
  onBuyNitroPack: () => void;
  onBuyShieldPack: () => void;
}

export function ShopModal({
  save,
  dailyAvailable,
  isOwner = false,
  onClose,
  onClaimDaily,
  onBuySkin,
  onBuyNitroPack,
  onBuyShieldPack,
}: ShopModalProps) {
  const streakIdx = save.dailyReward.streak % DAILY_REWARDS.length;

  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/90 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#0D1526] border border-sky-500/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-yellow-500/12 via-transparent to-orange-500/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">RACING SHOP & DAILY REWARDS</h2>
            <p className="text-xs text-slate-300">Unlock skins, race-start boosts, and claim daily login coins</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 bg-[#070B14] border border-yellow-400/35 px-3 py-1.5 rounded-lg font-mono-num text-sm font-bold text-yellow-300">
              <CoinSvg className="w-4 h-4" />
              {isOwner ? '∞' : save.coins.toLocaleString()}
            </span>
            <button
              type="button"
              aria-label="Close Shop"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto arcade-scroll flex flex-col gap-6">
          {/* Daily Reward Banner */}
          <div className="bg-slate-950/70 border border-amber-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Gift className="w-8 h-8 text-amber-400 shrink-0" />
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Daily Login Bonus · Day {streakIdx + 1}
                </h3>
                <p className="text-xs text-slate-400">
                  Streak Reward: <span className="text-amber-300 font-bold">+{DAILY_REWARDS[streakIdx]} Coins</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={!dailyAvailable}
              onClick={onClaimDaily}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-sm cursor-pointer disabled:cursor-not-allowed"
            >
              {dailyAvailable ? `CLAIM +${DAILY_REWARDS[streakIdx]}` : 'CLAIMED TODAY'}
            </button>
          </div>

          {/* Starting Boost Packs */}
          <div>
            <h3 className="font-display text-lg font-bold text-white mb-3">Starting Race Boosts</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 rounded-xl bg-slate-800/75 border border-slate-700 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Zap className="w-7 h-7 text-sky-400" />
                  <div>
                    <div className="font-display font-bold text-white">Full Nitro Start Pack</div>
                    <div className="text-xs text-slate-400">
                      Start next race with 100% Nitro · Owned: {save.activeNitroPack}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!isOwner && save.coins < 120}
                  onClick={onBuyNitroPack}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  {isOwner ? 'CLAIM FREE' : 'BUY (120)'}
                </button>
              </div>

              <div className="p-4 rounded-xl bg-slate-800/75 border border-slate-700 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Shield className="w-7 h-7 text-cyan-400" />
                  <div>
                    <div className="font-display font-bold text-white">Starting Shield Pack</div>
                    <div className="text-xs text-slate-400">
                      8s protective shield at race start · Owned: {save.activeShieldPack}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!isOwner && save.coins < 160}
                  onClick={onBuyShieldPack}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  {isOwner ? 'CLAIM FREE' : 'BUY (160)'}
                </button>
              </div>
            </div>
          </div>

          {/* Unlockable Skins */}
          <div>
            <h3 className="font-display text-lg font-bold text-white mb-3">Unlockable Car Skins</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {CAR_SKINS.map((sk) => {
                const owned = isOwner || save.unlockedSkins.includes(sk.id);
                return (
                  <div
                    key={sk.id}
                    className="p-4 rounded-xl bg-slate-800/75 border border-slate-700 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span
                          className="w-4 h-4 rounded border border-white/30"
                          style={{ backgroundColor: sk.swatchColor }}
                        />
                        <span className="font-display font-bold text-white">{sk.name}</span>
                      </div>
                      <p className="text-xs text-slate-400">{sk.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={owned || (!isOwner && save.coins < sk.price)}
                      onClick={() => onBuySkin(sk.id)}
                      className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 disabled:text-slate-300 font-display font-bold text-xs cursor-pointer disabled:cursor-default"
                    >
                      {owned ? 'UNLOCKED' : `UNLOCK (${sk.price} COINS)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AchievementsModal({ save, onClose }: { save: SaveData; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/90 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#0D1526] border border-sky-500/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-sky-500/12 via-transparent to-yellow-500/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">ACHIEVEMENTS & TROPHIES</h2>
            <p className="text-xs text-slate-300">
              Unlocked {save.achievementsClaimed.length}/{ACHIEVEMENTS.length} Achievements · {save.trophies.length} Trophies
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Achievements"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto arcade-scroll flex flex-col gap-5">
          {save.trophies.length > 0 && (
            <div>
              <h3 className="font-display text-base font-bold text-amber-400 mb-2">Trophy Collection</h3>
              <div className="flex flex-wrap gap-2">
                {save.trophies.map((t) => (
                  <div
                    key={t}
                    className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1.5"
                  >
                    <TrophySvg className="w-4 h-4" />
                    {t}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ACHIEVEMENTS.map((ach) => {
              const done = save.achievementsClaimed.includes(ach.id);
              const val = Math.min(ach.target, save.stats[ach.statKey]);
              const pct = Math.round((val / ach.target) * 100);
              return (
                <div
                  key={ach.id}
                  className={`p-4 rounded-xl border flex flex-col gap-2 ${
                    done ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-slate-800/70 border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Award className={`w-5 h-5 ${done ? 'text-emerald-400' : 'text-slate-400'}`} />
                      <span className="font-display font-bold text-white">{ach.title}</span>
                    </div>
                    {done ? (
                      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                        <Check className="w-4 h-4" /> +{ach.rewardCoins}
                      </span>
                    ) : (
                      <span className="text-xs font-mono-num text-amber-300">+{ach.rewardCoins}</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300">{ach.description}</p>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-slate-950 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${done ? 'bg-emerald-400' : 'bg-amber-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-xs text-slate-400">
                      {val}/{ach.target}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  settings: GameSettings;
  playerName?: string;
  onEditName?: () => void;
  onClose: () => void;
  onUpdate: (next: GameSettings) => void;
  onResetSave: () => void;
}

export function SettingsModal({
  settings,
  playerName,
  onEditName,
  onClose,
  onUpdate,
  onResetSave,
}: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-[#04070E]/90 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#0D1526] border border-sky-500/35 rounded-2xl p-6 shadow-2xl flex flex-col gap-5 racing-panel-in">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white tracking-wide">SETTINGS</h2>
          <button
            type="button"
            aria-label="Close Settings"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col gap-4">
          {onEditName && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#070B14] border border-slate-800">
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  Player Name
                </div>
                <div className="font-display font-bold text-white truncate">
                  {playerName ?? 'Racer'}
                </div>
              </div>
              <button
                type="button"
                data-testid="settings-edit-name-button"
                onClick={onEditName}
                className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                EDIT NAME
              </button>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between text-sm font-semibold mb-1.5">
              <span className="flex items-center gap-2 text-white">
                <Volume2 className="w-4 h-4 text-sky-400" /> Sound Effects
              </span>
              <span className="font-mono-num text-yellow-300">{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => onUpdate({ ...settings, sfxVolume: Number(e.target.value) })}
              className="w-full accent-sky-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm font-semibold mb-1.5">
              <span className="flex items-center gap-2 text-white">
                <Volume2 className="w-4 h-4 text-orange-400" /> Music Volume
              </span>
              <span className="font-mono-num text-yellow-300">{Math.round(settings.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) => onUpdate({ ...settings, musicVolume: Number(e.target.value) })}
              className="w-full accent-orange-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between py-2 border-t border-slate-800">
            <span className="text-sm font-semibold text-white">Mute All Audio</span>
            <button
              type="button"
              onClick={() => onUpdate({ ...settings, muted: !settings.muted })}
              className={`px-4 py-1.5 rounded-lg font-bold text-xs cursor-pointer ${
                settings.muted ? 'bg-rose-500 text-white' : 'bg-emerald-500 text-slate-950'
              }`}
            >
              {settings.muted ? 'MUTED' : 'ACTIVE'}
            </button>
          </div>

          <div className="flex items-center justify-between py-2 border-t border-slate-800">
            <span className="text-sm font-semibold text-white">On-Screen Touch Controls</span>
            <div className="flex gap-1">
              {(['auto', 'always', 'off'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onUpdate({ ...settings, touchControls: m })}
                  className={`px-2.5 py-1 rounded text-xs font-bold uppercase cursor-pointer ${
                    settings.touchControls === m ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onResetSave}
            className="px-3.5 py-2 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-700/50 text-rose-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Save Data
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-blue-500 hover:from-sky-400 hover:to-blue-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
}
