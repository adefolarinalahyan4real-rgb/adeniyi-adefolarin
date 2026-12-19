import { useState } from 'react';
import { Lock, Play, Star, X, CheckCircle2 } from 'lucide-react';
import { LEVELS } from '../game/data/levels';
import { TRACKS } from '../game/data/tracks';
import { LevelSpec, RaceConfig, SaveData } from '../game/types';
import { CoinSvg, TrophySvg } from './Icons';

interface CareerModalProps {
  save: SaveData;
  onClose: () => void;
  onStartRace: (config: RaceConfig) => void;
}

export function CareerModal({ save, onClose, onStartRace }: CareerModalProps) {
  const [selectedWorld, setSelectedWorld] = useState<number>(save.unlockedWorld);
  const worldLevels = LEVELS.filter((l) => l.worldIndex === selectedWorld);
  const track = TRACKS[selectedWorld - 1];

  const isLevelUnlocked = (lvl: LevelSpec): boolean => {
    if (lvl.worldIndex > save.unlockedWorld) return false;
    if (lvl.levelIndex === 1) return true;
    const prevId = `w${lvl.worldIndex}-l${lvl.levelIndex - 1}`;
    return save.completedLevels.includes(prevId);
  };

  const launchLevel = (lvl: LevelSpec) => {
    onStartRace({
      mode: 'career',
      trackId: lvl.trackId,
      laps: lvl.laps,
      aiCount: lvl.aiCount,
      aiDifficulty: lvl.aiDifficulty,
      levelId: lvl.id,
      objective: lvl.objective,
      rewardCoins: lvl.rewardCoins,
    });
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/90 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0D1526] border border-sky-500/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-yellow-500/12 via-transparent to-sky-500/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">CAREER MODE</h2>
            <p className="text-xs text-slate-300">
              10 Worlds · 50 Levels · Completed {save.completedLevels.length}/50
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Career Mode"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 10 Worlds Selector */}
        <div className="flex items-center gap-2 px-5 py-3 border-b border-slate-800 overflow-x-auto arcade-scroll">
          {TRACKS.map((t) => {
            const locked = t.worldIndex > save.unlockedWorld;
            const active = selectedWorld === t.worldIndex;
            const completedInWorld = LEVELS.filter(
              (l) => l.worldIndex === t.worldIndex && save.completedLevels.includes(l.id)
            ).length;

            return (
              <button
                key={t.id}
                type="button"
                disabled={locked}
                onClick={() => setSelectedWorld(t.worldIndex)}
                className={`shrink-0 px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-slate-800/80 border-slate-700 text-white hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  {locked && <Lock className="w-3.5 h-3.5" />}
                  <span>W{t.worldIndex}: {t.name}</span>
                </div>
                <div className={`text-[11px] font-mono-num ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                  {completedInWorld}/5 Done
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected World Banner & 5 Levels */}
        <div className="p-5 overflow-y-auto arcade-scroll flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
            <div>
              <h3 className="font-display text-xl font-bold text-amber-400">
                World {track.worldIndex}: {track.name}
              </h3>
              <p className="text-sm text-slate-300">{track.subtitle}</p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span
                className="w-4 h-4 rounded border border-white/30"
                style={{ backgroundColor: track.palette.road }}
              />
              <span>{track.hazards.length} Hazard Types</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {worldLevels.map((lvl) => {
              const unlocked = isLevelUnlocked(lvl);
              const done = save.completedLevels.includes(lvl.id);
              const stars = save.levelBestStars[lvl.id] ?? 0;

              return (
                <div
                  key={lvl.id}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                    unlocked
                      ? 'bg-slate-800/75 border-slate-700'
                      : 'bg-slate-900/50 border-slate-800 opacity-60'
                  }`}
                >
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-xs font-bold text-amber-400">
                        LEVEL {lvl.globalNumber} · {lvl.laps} LAPS · {lvl.aiCount} AI
                      </span>
                      {done && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                    </div>

                    <h4 className="font-display text-lg font-bold text-white">
                      {lvl.name}
                    </h4>

                    <p className="text-xs text-slate-300">{lvl.objective.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-700/70">
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1 text-xs font-mono-num font-bold text-amber-300">
                        <CoinSvg className="w-4 h-4" />
                        +{lvl.rewardCoins}
                      </span>
                      {lvl.trophyName && (
                        <span className="flex items-center gap-1 text-xs font-semibold text-yellow-300">
                          <TrophySvg className="w-4 h-4" />
                          Cup
                        </span>
                      )}
                      {stars > 0 && (
                        <span className="flex items-center gap-0.5 text-amber-400">
                          {[1, 2, 3].map((s) => (
                            <Star
                              key={s}
                              className={`w-3.5 h-3.5 ${s <= stars ? 'fill-current' : 'opacity-25'}`}
                            />
                          ))}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() => launchLevel(lvl)}
                      className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      {unlocked ? (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          RACE
                        </>
                      ) : (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          LOCKED
                        </>
                      )}
                    </button>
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
