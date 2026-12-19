import { useState } from 'react';
import { Play, Timer, Trophy, X } from 'lucide-react';
import { CHAMPIONSHIPS } from '../game/data/levels';
import { getTrackById, TRACKS } from '../game/data/tracks';
import { RaceConfig, SaveData, TrackThemeId } from '../game/types';
import { CoinSvg, TrophySvg } from './Icons';
import { formatRaceTime } from './RaceHUD';

interface QuickRaceModalProps {
  onClose: () => void;
  onStartRace: (config: RaceConfig) => void;
}

export function QuickRaceModal({ onClose, onStartRace }: QuickRaceModalProps) {
  const [trackId, setTrackId] = useState<TrackThemeId>(TRACKS[0].id);
  const [laps, setLaps] = useState(2);
  const [aiCount, setAiCount] = useState(5);
  const [difficulty, setDifficulty] = useState(0.85);

  const selectedTrack = getTrackById(trackId);

  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/90 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#0D1526] border border-sky-500/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-orange-500/15 via-transparent to-sky-500/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">QUICK RACE</h2>
            <p className="text-xs text-slate-300">Pick any of the 10 tracks, AI opponents, and lap count</p>
          </div>
          <button
            type="button"
            aria-label="Close Quick Race"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto arcade-scroll flex flex-col gap-5">
          {/* Track Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {TRACKS.map((t) => {
              const active = t.id === trackId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTrackId(t.id)}
                  className={`p-3 rounded-xl border text-left flex flex-col gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-sky-500/20 border-sky-400 text-white'
                      : 'bg-slate-800/75 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-4 h-4 rounded-sm border border-white/40 shrink-0"
                      style={{ backgroundColor: t.palette.ground }}
                    />
                    <span className="font-mono-num text-[11px] text-slate-400">#{t.worldIndex}</span>
                  </div>
                  <span className="font-display font-bold text-sm leading-tight">{t.name}</span>
                </button>
              );
            })}
          </div>

          {/* Race Settings */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">
                Laps: <span className="text-white font-mono-num">{laps}</span>
              </label>
              <div className="flex gap-1.5">
                {[1, 2, 3, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setLaps(n)}
                    className={`flex-1 py-2 rounded-lg font-mono-num text-sm font-bold cursor-pointer ${
                      laps === n ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">
                AI Opponents: <span className="text-white font-mono-num">{aiCount}</span>
              </label>
              <div className="flex gap-1.5">
                {[3, 4, 5, 6, 7].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAiCount(n)}
                    className={`flex-1 py-2 rounded-lg font-mono-num text-sm font-bold cursor-pointer ${
                      aiCount === n ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-2">Difficulty</label>
              <div className="flex gap-1.5">
                {[
                  { label: 'Easy', val: 0.72 },
                  { label: 'Pro', val: 0.88 },
                  { label: 'Ace', val: 1.04 },
                ].map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => setDifficulty(d.val)}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      difficulty === d.val ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div>
              <div className="font-display font-bold text-lg text-white">{selectedTrack.name}</div>
              <div className="text-xs text-slate-400">{selectedTrack.subtitle}</div>
            </div>

            <button
              type="button"
              onClick={() =>
                onStartRace({
                  mode: 'quick',
                  trackId,
                  laps,
                  aiCount,
                  aiDifficulty: difficulty,
                  rewardCoins: 140 + laps * 30,
                })
              }
              className="px-7 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Play className="w-5 h-5 fill-current" />
              START RACE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface TimeTrialModalProps {
  save: SaveData;
  onClose: () => void;
  onStartRace: (config: RaceConfig) => void;
}

export function TimeTrialModal({ save, onClose, onStartRace }: TimeTrialModalProps) {
  const [trackId, setTrackId] = useState<TrackThemeId>(TRACKS[0].id);
  const [laps, setLaps] = useState(2);

  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/90 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#0D1526] border border-sky-500/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-emerald-500/12 via-transparent to-sky-500/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">TIME TRIAL</h2>
            <p className="text-xs text-slate-300">Solo hot-lap challenge — set the fastest track records</p>
          </div>
          <button
            type="button"
            aria-label="Close Time Trial"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto arcade-scroll flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {TRACKS.map((t) => {
              const best = save.bestTimesMs[t.id];
              const active = t.id === trackId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTrackId(t.id)}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : 'bg-slate-800/75 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div>
                    <div className="font-display font-bold text-base">{t.name}</div>
                    <div className="text-xs text-slate-400">{t.subtitle}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-slate-400">Best Time</div>
                    <div className="font-mono-num text-sm font-bold text-emerald-300 flex items-center gap-1">
                      <Timer className="w-3.5 h-3.5" />
                      {best ? formatRaceTime(best) : '--:--.--'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Laps:</span>
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setLaps(n)}
                  className={`px-3.5 py-1.5 rounded-lg font-mono-num text-sm font-bold cursor-pointer ${
                    laps === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                onStartRace({
                  mode: 'timetrial',
                  trackId,
                  laps,
                  aiCount: 0,
                  aiDifficulty: 0.8,
                  rewardCoins: 110 + laps * 25,
                })
              }
              className="px-7 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Play className="w-5 h-5 fill-current" />
              START TIME TRIAL
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ChampionshipModalProps {
  save: SaveData;
  onClose: () => void;
  onStartChampionship: (cupId: string) => void;
  onResetChampionship: () => void;
}

export function ChampionshipModal({
  save,
  onClose,
  onStartChampionship,
  onResetChampionship,
}: ChampionshipModalProps) {
  const activeChamp = save.championship;
  const activeCup = activeChamp ? CHAMPIONSHIPS.find((c) => c.id === activeChamp.cupId) : null;

  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/90 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#0D1526] border border-sky-500/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-orange-500/15 via-transparent to-yellow-500/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">CHAMPIONSHIP MODE</h2>
            <p className="text-xs text-slate-300">Multi-round points cups — win the series trophy & grand prize</p>
          </div>
          <button
            type="button"
            aria-label="Close Championship"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto arcade-scroll flex flex-col gap-4">
          {activeChamp && activeCup && (
            <div className="bg-amber-500/10 border-2 border-amber-400/50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-amber-300">ACTIVE CHAMPIONSHIP IN PROGRESS</div>
                <h3 className="font-display text-xl font-bold text-white">{activeCup.name}</h3>
                <p className="text-xs text-slate-300">
                  Next: Round {activeChamp.currentRound + 1}/{activeCup.trackIds.length} ·{' '}
                  {getTrackById(activeCup.trackIds[activeChamp.currentRound]).name} · Your Points:{' '}
                  <span className="font-mono-num font-bold text-amber-300">
                    {activeChamp.pointsByRacer['player'] ?? 0}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onResetChampionship}
                  className="px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Abandon Cup
                </button>
                <button
                  type="button"
                  onClick={() => onStartChampionship(activeCup.id)}
                  className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Continue Round {activeChamp.currentRound + 1}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {CHAMPIONSHIPS.map((cup) => (
              <div
                key={cup.id}
                className="p-4 rounded-xl bg-slate-800/75 border border-slate-700 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <Trophy className="w-6 h-6 text-amber-400" />
                    <span className="font-mono-num text-xs font-bold text-amber-300 flex items-center gap-1">
                      <CoinSvg className="w-4 h-4" />+{cup.rewardCoins}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">{cup.name}</h3>
                  <p className="text-xs text-slate-300">{cup.description}</p>
                  <div className="text-xs text-slate-400 space-y-1 pt-1">
                    {cup.trackIds.map((tid, idx) => (
                      <div key={tid} className="flex items-center gap-2">
                        <span className="font-mono-num text-amber-400">R{idx + 1}</span>
                        <span>{getTrackById(tid).name}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-700">
                  <span className="flex items-center gap-1 text-xs font-semibold text-yellow-300">
                    <TrophySvg className="w-4 h-4" />
                    {cup.trophyName}
                  </span>
                  <button
                    type="button"
                    onClick={() => onStartChampionship(cup.id)}
                    className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    ENTER CUP
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
