import { useCallback, useEffect, useRef, useState } from 'react';
import { CareerModal } from './components/CareerModal';
import { GarageModal } from './components/GarageModal';
import { QuickRaceModal, TimeTrialModal, ChampionshipModal } from './components/ModeModals';
import { RaceHUD } from './components/RaceHUD';
import { PauseModal, RaceResultModal } from './components/RaceOverlays';
import { AchievementsModal, SettingsModal, ShopModal } from './components/ShopAndExtrasModal';
import { MenuModalId, TitleScreen } from './components/TitleScreen';
import { soundEngine } from './game/audio/soundEngine';
import { CHAMPIONSHIPS, LEVELS } from './game/data/levels';
import { CarControlInput } from './game/logic/physics';
import {
  applyRaceResultToSave,
  canClaimDailyReward,
  claimDailyReward,
  createInitialSaveData,
  loadSaveData,
  persistSaveData,
  purchaseCar,
  purchaseSkin,
  upgradeCarPart,
} from './game/logic/storage';
import { PhaserCanvas } from './game/phaser/PhaserCanvas';
import {
  CarSkinId,
  CarUpgrades,
  GameSettings,
  GameState,
  HudTelemetry,
  RaceConfig,
  RaceResult,
  SaveData,
} from './game/types';

const INITIAL_HUD: HudTelemetry = {
  countdownText: '3',
  position: 1,
  totalRacers: 5,
  lap: 1,
  totalLaps: 2,
  elapsedMs: 0,
  speedKmh: 0,
  nitro: 65,
  nitroUses: 0,
  health: 100,
  coinsInRace: 0,
  crashesInRace: 0,
  activeShieldMs: 0,
  activeMagnetMs: 0,
  bannerMessage: '',
  minimapPoints: [],
};

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [gameState, setGameState] = useState<GameState>('title');
  const [activeModal, setActiveModal] = useState<MenuModalId>(null);
  const [showPauseSettings, setShowPauseSettings] = useState(false);

  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [activeConfig, setActiveConfig] = useState<RaceConfig | null>(null);
  const [raceResult, setRaceResult] = useState<RaceResult | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 || 'ontouchstart' in window : false
  );

  const sceneApiRef = useRef<{
    startRace: (config: RaceConfig, save: SaveData) => void;
    startAttract: () => void;
    setPaused: (paused: boolean) => void;
    setTouchInput: (input: CarControlInput) => void;
  } | null>(null);

  const latestHudRef = useRef<HudTelemetry>(INITIAL_HUD);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSaveData(next);
      return next;
    });
  }, []);

  // Keep body data-state synchronized for testability & game shell state machine
  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  useEffect(() => {
    soundEngine.updateSettings(save.settings);
  }, [save.settings]);

  useEffect(() => {
    const onResize = () => {
      setIsMobileViewport(window.innerWidth < 768 || 'ontouchstart' in window);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const startRace = useCallback(
    (config: RaceConfig) => {
      soundEngine.playUiClick();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      // Consume starting nitro/shield packs when launching a race
      let raceSaveSnapshot = save;
      if (save.activeNitroPack > 0 || save.activeShieldPack > 0) {
        const nextSave = {
          ...save,
          activeNitroPack: Math.max(0, save.activeNitroPack - 1),
          activeShieldPack: Math.max(0, save.activeShieldPack - 1),
        };
        setSave(nextSave);
        persistSaveData(nextSave);
        raceSaveSnapshot = save; // scene uses pre-consumed flags on spawn
      }

      setActiveModal(null);
      setRaceResult(null);
      setShowPauseSettings(false);
      setActiveConfig(config);
      setHud(INITIAL_HUD);
      setGameState('playing');
      sceneApiRef.current?.startRace(config, raceSaveSnapshot);
    },
    [save]
  );

  const handlePlayNow = useCallback(() => {
    // Launch next uncompleted career level (or Level 1)
    const nextLvl =
      LEVELS.find((l) => l.worldIndex <= save.unlockedWorld && !save.completedLevels.includes(l.id)) ??
      LEVELS[0];
    startRace({
      mode: 'career',
      trackId: nextLvl.trackId,
      laps: nextLvl.laps,
      aiCount: nextLvl.aiCount,
      aiDifficulty: nextLvl.aiDifficulty,
      levelId: nextLvl.id,
      objective: nextLvl.objective,
      rewardCoins: nextLvl.rewardCoins,
    });
  }, [save.completedLevels, save.unlockedWorld, startRace]);

  // Enter/Space start handshake on Title Screen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (gameState === 'title' && !activeModal && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handlePlayNow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, activeModal, handlePlayNow]);

  const handleSceneReady = useCallback(
    (api: {
      startRace: (config: RaceConfig, save: SaveData) => void;
      startAttract: () => void;
      setPaused: (paused: boolean) => void;
      setTouchInput: (input: CarControlInput) => void;
    }) => {
      sceneApiRef.current = api;
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        const lvl = LEVELS[0];
        const cfg: RaceConfig = {
          mode: 'career',
          trackId: lvl.trackId,
          laps: lvl.laps,
          aiCount: lvl.aiCount,
          aiDifficulty: lvl.aiDifficulty,
          levelId: lvl.id,
          objective: lvl.objective,
          rewardCoins: lvl.rewardCoins,
        };
        setActiveConfig(cfg);
        setGameState('playing');
        api.startRace(cfg, save);
      }
    },
    [save]
  );

  const handleHudUpdate = useCallback((nextHud: HudTelemetry) => {
    latestHudRef.current = nextHud;
    setHud(nextHud);
  }, []);

  const handleRaceFinish = useCallback(
    (result: RaceResult) => {
      setRaceResult(result);
      setGameState('gameover');
      updateSave((prev) =>
        applyRaceResultToSave(prev, result, {
          coinsInRace: latestHudRef.current.coinsInRace,
          nitroUses: latestHudRef.current.nitroUses,
          crashesInRace: latestHudRef.current.crashesInRace,
        })
      );
    },
    [updateSave]
  );

  const handlePauseRequested = useCallback(() => {
    if (gameState !== 'playing') return;
    sceneApiRef.current?.setPaused(true);
    setGameState('paused');
  }, [gameState]);

  const handleResume = () => {
    soundEngine.playUiClick();
    setShowPauseSettings(false);
    sceneApiRef.current?.setPaused(false);
    soundEngine.startEngine();
    setGameState('playing');
  };

  const handleRestartRace = () => {
    if (!activeConfig) return;
    startRace(activeConfig);
  };

  const handleReturnMainMenu = () => {
    soundEngine.playUiClick();
    soundEngine.stopEngine();
    soundEngine.stopMusic();
    setShowPauseSettings(false);
    setRaceResult(null);
    setActiveConfig(null);
    setGameState('title');
    sceneApiRef.current?.startAttract();
  };

  const handleStartChampionship = (cupId: string) => {
    const cup = CHAMPIONSHIPS.find((c) => c.id === cupId);
    if (!cup) return;

    let round = 0;
    if (save.championship && save.championship.cupId === cupId && save.championship.active) {
      round = save.championship.currentRound;
    } else {
      updateSave((prev) => ({
        ...prev,
        championship: {
          cupId,
          currentRound: 0,
          pointsByRacer: {},
          active: true,
        },
      }));
    }

    const trackId = cup.trackIds[round] ?? cup.trackIds[0];
    startRace({
      mode: 'championship',
      trackId,
      laps: 2,
      aiCount: 5,
      aiDifficulty: cup.aiDifficulty,
      championshipId: cupId,
      championshipRound: round,
      rewardCoins: 200,
    });
  };

  // Next race calculation for Career or Championship
  const nextRaceInfo = (() => {
    if (!raceResult) return { hasNext: false, label: '', launch: () => {} };
    if (raceResult.config.mode === 'career' && raceResult.won && raceResult.config.levelId) {
      const idx = LEVELS.findIndex((l) => l.id === raceResult.config.levelId);
      const nextLvl = idx >= 0 ? LEVELS[idx + 1] : undefined;
      if (nextLvl) {
        return {
          hasNext: true,
          label: `Next: Level ${nextLvl.globalNumber}`,
          launch: () =>
            startRace({
              mode: 'career',
              trackId: nextLvl.trackId,
              laps: nextLvl.laps,
              aiCount: nextLvl.aiCount,
              aiDifficulty: nextLvl.aiDifficulty,
              levelId: nextLvl.id,
              objective: nextLvl.objective,
              rewardCoins: nextLvl.rewardCoins,
            }),
        };
      }
    }
    if (raceResult.config.mode === 'championship' && save.championship?.active) {
      const cup = CHAMPIONSHIPS.find((c) => c.id === save.championship?.cupId);
      if (cup) {
        const round = save.championship.currentRound;
        return {
          hasNext: true,
          label: `Next Round (${round + 1}/${cup.trackIds.length})`,
          launch: () => handleStartChampionship(cup.id),
        };
      }
    }
    return { hasNext: false, label: '', launch: () => {} };
  })();

  const dailyAvailable = canClaimDailyReward(save, getTodayDateString());
  const showTouchControls =
    save.settings.touchControls === 'always' ||
    (save.settings.touchControls === 'auto' && isMobileViewport);

  return (
    <main className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Isolated Phaser 3 HTML Canvas */}
      <PhaserCanvas
        onHudUpdate={handleHudUpdate}
        onRaceFinish={handleRaceFinish}
        onPauseRequested={handlePauseRequested}
        onSceneReady={handleSceneReady}
      />

      {/* Title Screen */}
      {gameState === 'title' && (
        <TitleScreen
          save={save}
          dailyAvailable={dailyAvailable}
          onPlayNow={handlePlayNow}
          onOpenModal={(m) => {
            soundEngine.playUiClick();
            setActiveModal(m);
          }}
          onToggleMute={() =>
            updateSave((prev) => ({
              ...prev,
              settings: { ...prev.settings, muted: !prev.settings.muted },
            }))
          }
        />
      )}

      {/* Active Playing HUD */}
      {gameState === 'playing' && activeConfig && (
        <RaceHUD
          hud={hud}
          trackId={activeConfig.trackId}
          muted={save.settings.muted}
          showTouchControls={showTouchControls}
          objectiveLabel={activeConfig.objective?.description}
          onToggleMute={() =>
            updateSave((prev) => ({
              ...prev,
              settings: { ...prev.settings, muted: !prev.settings.muted },
            }))
          }
          onPause={handlePauseRequested}
          onTouchChange={(input) => sceneApiRef.current?.setTouchInput(input)}
        />
      )}

      {/* Pause Modal */}
      {gameState === 'paused' && !showPauseSettings && (
        <PauseModal
          onResume={handleResume}
          onRestart={handleRestartRace}
          onSettings={() => setShowPauseSettings(true)}
          onMainMenu={handleReturnMainMenu}
        />
      )}

      {/* Race Complete / Victory / Defeat Modal */}
      {gameState === 'gameover' && raceResult && (
        <RaceResultModal
          result={raceResult}
          hasNextRace={nextRaceInfo.hasNext}
          nextRaceLabel={nextRaceInfo.label}
          onNextRace={nextRaceInfo.launch}
          onRestart={handleRestartRace}
          onMainMenu={handleReturnMainMenu}
        />
      )}

      {/* Menu Sub-Modals */}
      {activeModal === 'career' && (
        <CareerModal
          save={save}
          onClose={() => setActiveModal(null)}
          onStartRace={startRace}
        />
      )}

      {activeModal === 'quick' && (
        <QuickRaceModal
          onClose={() => setActiveModal(null)}
          onStartRace={startRace}
        />
      )}

      {activeModal === 'timetrial' && (
        <TimeTrialModal
          save={save}
          onClose={() => setActiveModal(null)}
          onStartRace={startRace}
        />
      )}

      {activeModal === 'championship' && (
        <ChampionshipModal
          save={save}
          onClose={() => setActiveModal(null)}
          onStartChampionship={handleStartChampionship}
          onResetChampionship={() =>
            updateSave((prev) => ({ ...prev, championship: null }))
          }
        />
      )}

      {activeModal === 'garage' && (
        <GarageModal
          save={save}
          onClose={() => setActiveModal(null)}
          onSelectOrBuyCar={(carId) => {
            soundEngine.playUiClick();
            updateSave((prev) => purchaseCar(prev, carId).save);
          }}
          onPaintCar={(carId, color) => {
            soundEngine.playUiClick();
            updateSave((prev) => ({
              ...prev,
              carColors: { ...prev.carColors, [carId]: color },
            }));
          }}
          onEquipOrBuySkin={(skinId: CarSkinId) => {
            soundEngine.playUiClick();
            updateSave((prev) => purchaseSkin(prev, skinId).save);
          }}
          onUpgradePart={(carId, part: keyof CarUpgrades) => {
            soundEngine.playPowerUp();
            updateSave((prev) => upgradeCarPart(prev, carId, part).save);
          }}
        />
      )}

      {activeModal === 'shop' && (
        <ShopModal
          save={save}
          dailyAvailable={dailyAvailable}
          onClose={() => setActiveModal(null)}
          onClaimDaily={() => {
            soundEngine.playCoin();
            updateSave((prev) => claimDailyReward(prev, getTodayDateString()).save);
          }}
          onBuySkin={(skinId) => {
            soundEngine.playPowerUp();
            updateSave((prev) => purchaseSkin(prev, skinId).save);
          }}
          onBuyNitroPack={() => {
            soundEngine.playPowerUp();
            updateSave((prev) =>
              prev.coins >= 120
                ? { ...prev, coins: prev.coins - 120, activeNitroPack: prev.activeNitroPack + 1 }
                : prev
            );
          }}
          onBuyShieldPack={() => {
            soundEngine.playPowerUp();
            updateSave((prev) =>
              prev.coins >= 160
                ? { ...prev, coins: prev.coins - 160, activeShieldPack: prev.activeShieldPack + 1 }
                : prev
            );
          }}
        />
      )}

      {activeModal === 'achievements' && (
        <AchievementsModal save={save} onClose={() => setActiveModal(null)} />
      )}

      {(activeModal === 'settings' || showPauseSettings) && (
        <SettingsModal
          settings={save.settings}
          onClose={() => {
            setActiveModal(null);
            setShowPauseSettings(false);
          }}
          onUpdate={(next: GameSettings) =>
            updateSave((prev) => ({ ...prev, settings: next }))
          }
          onResetSave={() => {
            const fresh = createInitialSaveData();
            persistSaveData(fresh);
            setSave(fresh);
            setActiveModal(null);
          }}
        />
      )}
    </main>
  );
}
