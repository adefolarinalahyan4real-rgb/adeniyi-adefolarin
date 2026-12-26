import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPanelModal } from './components/AdminPanelModal';
import { CareerModal } from './components/CareerModal';
import { GarageModal } from './components/GarageModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { ChampionshipModal, QuickRaceModal, TimeTrialModal } from './components/ModeModals';
import { OnlineLobbyModal } from './components/OnlineLobbyModal';
import { ProfileModal } from './components/ProfileModal';
import { RaceHUD } from './components/RaceHUD';
import { MultiplayerResultModal, PauseModal, RaceResultModal } from './components/RaceOverlays';
import { AchievementsModal, SettingsModal, ShopModal } from './components/ShopAndExtrasModal';
import { MenuModalId, TitleScreen } from './components/TitleScreen';
import { UpdatesLogModal } from './components/UpdatesLogModal';
import { WaitingRoomModal } from './components/WaitingRoomModal';
import { soundEngine } from './game/audio/soundEngine';
import { getCarById } from './game/data/cars';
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
import {
  type ClientProfilePayload,
  type ConnectionStatus,
  multiplayerClient,
  type MultiplayerTransportMode,
} from './game/multiplayer/socketClient';
import { PhaserCanvas, type RaceSceneApi } from './game/phaser/PhaserCanvas';
import {
  ensureUserProfileInCloud,
  getProgressFingerprint,
  loadCloudProgress,
  saveCloudProgress,
  updateCloudProfile,
} from './firebase/cloudSave';
import { useFirebaseAuth } from './firebase/FirebaseProvider';
import {
  createGameUpdate,
  deleteGameUpdate,
  ensurePlayerRoleDoc,
  type GameUpdateRecord,
  managePlayerRole,
  type PlayerRoleRecord,
  submitYtChannelRequest,
  subscribeAllPlayerRoles,
  subscribeGameUpdates,
  subscribeMyPlayerRole,
  updateOwnRoleStyle,
  verifyYouTubeChannel,
} from './firebase/rolesAndUpdates';
import {
  isOwnerEmail,
  isStaffRole,
  type PlayerRole,
} from './shared/roles';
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
import {
  type ClientCarSyncPayload,
  getOrCreateTabPlayerId,
  type LeaderboardEntry,
  type MultiplayerRaceResultView,
  type PublicRoomSummary,
  type RoomSettings,
  type RoomStateView,
} from './shared/multiplayer';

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

function buildClientProfile(
  save: SaveData,
  mpPlayerId: string,
  role: PlayerRole,
  nameTagColor?: string
): ClientProfilePayload {
  const car = getCarById(save.selectedCarId);
  return {
    playerId: mpPlayerId,
    displayName: save.profile.displayName,
    avatarId: save.profile.avatarId,
    avatarColor: save.profile.avatarColor,
    carId: car.id,
    carColor: save.carColors[car.id] ?? car.defaultColor,
    carSkin: save.carSkins[car.id] ?? 'solid',
    role,
    nameTagColor: nameTagColor || save.profile.nameTagColor,
  };
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [gameState, setGameState] = useState<GameState>('title');
  const [activeModal, setActiveModal] = useState<MenuModalId>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return null;
    }
    const loaded = loadSaveData();
    return loaded.profile.hasChosenName ? null : 'profile';
  });
  const [showPauseSettings, setShowPauseSettings] = useState(false);

  const [hud, setHud] = useState<HudTelemetry>(INITIAL_HUD);
  const [activeConfig, setActiveConfig] = useState<RaceConfig | null>(null);
  const [raceResult, setRaceResult] = useState<RaceResult | null>(null);

  // Real Online Multiplayer State (per-tab seat ID avoids collisions across tabs/shared accounts)
  const [mpPlayerId] = useState<string>(() => getOrCreateTabPlayerId());
  const [mpTransportMode, setMpTransportMode] = useState<MultiplayerTransportMode>('probing');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomStateView | null>(null);
  const [mpResults, setMpResults] = useState<MultiplayerRaceResultView | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  // Roles, Updates Log & Admin Panel State
  const [myRoleDoc, setMyRoleDoc] = useState<PlayerRoleRecord | null>(null);
  const [allRoleDocs, setAllRoleDocs] = useState<PlayerRoleRecord[]>([]);
  const [gameUpdates, setGameUpdates] = useState<GameUpdateRecord[]>([]);

  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 || 'ontouchstart' in window : false
  );

  const {
    user: googleUser,
    authReady,
    authBusy,
    authError,
    signInGoogle,
    signOutGoogle,
  } = useFirebaseAuth();

  const isOwner = Boolean(googleUser && isOwnerEmail(googleUser.email, googleUser.emailVerified));
  const effectiveRole: PlayerRole = isOwner ? 'owner' : (myRoleDoc?.role ?? 'player');
  const isStaff = isOwner || isStaffRole(effectiveRole);
  const effectiveNameTagColor =
    save.profile.nameTagColor ||
    myRoleDoc?.nameTagColor ||
    (isOwner ? '#FACC15' : undefined);

  const sceneApiRef = useRef<RaceSceneApi | null>(null);
  const latestHudRef = useRef<HudTelemetry>(INITIAL_HUD);
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;
  const effectiveRoleRef = useRef<PlayerRole>(effectiveRole);
  effectiveRoleRef.current = effectiveRole;
  const effectiveNameTagColorRef = useRef<string | undefined>(effectiveNameTagColor);
  effectiveNameTagColorRef.current = effectiveNameTagColor;
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const activeConfigRef = useRef<RaceConfig | null>(activeConfig);
  activeConfigRef.current = activeConfig;
  const activeRoomRef = useRef<RoomStateView | null>(activeRoom);
  activeRoomRef.current = activeRoom;
  const lastRewardedRoomRaceRef = useRef<string | null>(null);
  const cloudHydratedUidRef = useRef<string | null>(null);
  const cloudProgressExistsRef = useRef<boolean>(false);
  const lastSavedFingerprintRef = useRef<string>('');

  const clientProfile = useMemo(
    () => buildClientProfile(save, mpPlayerId, effectiveRole, effectiveNameTagColor),
    [save, mpPlayerId, effectiveRole, effectiveNameTagColor]
  );

  // Publicly readable Updates Log feed (zero PII)
  useEffect(() => {
    const unsub = subscribeGameUpdates(setGameUpdates);
    return () => unsub();
  }, []);

  // Ensure and subscribe to signed-in player's role record
  useEffect(() => {
    if (!authReady || !googleUser) {
      setMyRoleDoc(null);
      setAllRoleDocs([]);
      return;
    }

    let cancelled = false;
    void ensurePlayerRoleDoc(
      googleUser,
      saveRef.current.profile.displayName,
      saveRef.current.profile.nameTagColor
    )
      .then((rec) => {
        if (!cancelled) setMyRoleDoc(rec);
      })
      .catch((err) => {
        console.warn('Unable to sync player role document:', err);
      });

    const unsubMyRole = subscribeMyPlayerRole(googleUser.uid, (rec) => {
      if (!cancelled) setMyRoleDoc(rec);
    });

    return () => {
      cancelled = true;
      unsubMyRole();
    };
  }, [authReady, googleUser]);

  // Subscribe to all player role records for Owner/Admins
  useEffect(() => {
    if (!authReady || !googleUser || !isStaff) {
      setAllRoleDocs([]);
      return;
    }
    const unsub = subscribeAllPlayerRoles(setAllRoleDocs);
    return () => unsub();
  }, [authReady, googleUser, isStaff]);

  // Automatic Google session restore + cloud profile/progress hydration
  useEffect(() => {
    if (!authReady) return;
    if (!googleUser) {
      cloudHydratedUidRef.current = null;
      cloudProgressExistsRef.current = false;
      return;
    }
    if (cloudHydratedUidRef.current === googleUser.uid) return;
    cloudHydratedUidRef.current = googleUser.uid;

    let cancelled = false;
    void (async () => {
      try {
        const localSnapshot = saveRef.current;
        const { profile } = await ensureUserProfileInCloud(googleUser, localSnapshot);
        const remoteProgress = await loadCloudProgress(googleUser.uid);
        if (cancelled) return;

        cloudProgressExistsRef.current = remoteProgress !== null;

        setSave((prev) => {
          const merged: SaveData = {
            ...prev,
            ...(remoteProgress ?? {}),
            stats: remoteProgress?.stats ? { ...prev.stats, ...remoteProgress.stats } : prev.stats,
            dailyReward: remoteProgress?.dailyReward ?? prev.dailyReward,
            settings: remoteProgress?.settings ? { ...prev.settings, ...remoteProgress.settings } : prev.settings,
            profile: {
              playerId: googleUser.uid,
              displayName: profile.displayName,
              hasChosenName: true,
              avatarId: profile.avatarId,
              avatarColor: profile.avatarColor,
              nameTagColor: prev.profile.nameTagColor,
            },
          };
          lastSavedFingerprintRef.current = getProgressFingerprint(merged);
          persistSaveData(merged);
          return merged;
        });

        setActiveModal((prev) => (prev === 'profile' && !localSnapshot.profile.hasChosenName ? null : prev));

        if (!remoteProgress) {
          const initialToSave = {
            ...localSnapshot,
            profile: {
              playerId: googleUser.uid,
              displayName: profile.displayName,
              hasChosenName: true,
              avatarId: profile.avatarId,
              avatarColor: profile.avatarColor,
            },
          };
          await saveCloudProgress(googleUser.uid, initialToSave, false);
          cloudProgressExistsRef.current = true;
          lastSavedFingerprintRef.current = getProgressFingerprint(initialToSave);
        }
      } catch (err) {
        console.error('Cloud profile sync failed:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, googleUser]);

  // Debounced cloud progress save when signed in (skips no-op writes)
  useEffect(() => {
    if (!authReady || !googleUser || cloudHydratedUidRef.current !== googleUser.uid) return;
    const fp = getProgressFingerprint(save);
    if (fp === lastSavedFingerprintRef.current) return;

    const timer = window.setTimeout(() => {
      void saveCloudProgress(googleUser.uid, saveRef.current, cloudProgressExistsRef.current)
        .then(() => {
          cloudProgressExistsRef.current = true;
          lastSavedFingerprintRef.current = fp;
        })
        .catch((err) => {
          console.error('Cloud progress save failed:', err);
        });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [authReady, googleUser, save]);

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

  // Sync profile changes to multiplayer server when connected
  useEffect(() => {
    if (connectionStatus === 'connected') {
      multiplayerClient.updateProfile(clientProfile);
    }
  }, [clientProfile, connectionStatus]);

  useEffect(() => {
    const onResize = () => {
      setIsMobileViewport(window.innerWidth < 768 || 'ontouchstart' in window);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Subscribe to Socket.IO multiplayer events
  useEffect(() => {
    const unsubscribe = multiplayerClient.subscribe({
      onTransportChange: (mode) => {
        setMpTransportMode(mode);
      },
      onStatusChange: (status) => {
        setConnectionStatus(status);
      },
      onErrorChange: (err) => {
        setConnectionError(err);
      },
      onPublicRooms: (rooms) => {
        setPublicRooms(rooms);
      },
      onRoomState: (room) => {
        setActiveRoom(room);
        // If room returned to waiting lobby while we were viewing multiplayer results or racing
        if (room.status === 'waiting') {
          if (activeConfigRef.current?.mode === 'online' && gameStateRef.current !== 'title') {
            sceneApiRef.current?.stopMultiplayerRace();
            soundEngine.stopEngine();
            soundEngine.stopMusic();
            setMpResults(null);
            setActiveConfig(null);
            setGameState('title');
            sceneApiRef.current?.startAttract();
          }
          setActiveModal((prev) => (prev === 'profile' || prev === 'settings' ? prev : 'online'));
        }
      },
      onRaceCountdown: ({ room, serverTime }) => {
        const currentSave = saveRef.current;
        const offsetMs = serverTime - Date.now();
        const cfg: RaceConfig = {
          mode: 'online',
          trackId: room.settings.trackId,
          laps: room.settings.laps,
          aiCount: 0,
          aiDifficulty: 1,
          rewardCoins: 180 + room.settings.laps * 40,
        };
        setActiveRoom(room);
        setMpResults(null);
        setRaceResult(null);
        setActiveModal(null);
        setShowPauseSettings(false);
        setActiveConfig(cfg);
        setHud(INITIAL_HUD);
        setGameState('playing');
        sceneApiRef.current?.startMultiplayerRace(room, mpPlayerId, currentSave, offsetMs);
      },
      onRaceSnapshot: (snapshot) => {
        if (gameStateRef.current === 'playing' || gameStateRef.current === 'paused') {
          sceneApiRef.current?.applyMultiplayerSnapshot(snapshot);
        }
      },
      onRaceResults: (results) => {
        sceneApiRef.current?.stopMultiplayerRace();
        soundEngine.stopEngine();
        soundEngine.stopMusic();
        setShowPauseSettings(false);
        setMpResults(results);
        setGameState('gameover');

        // Award real local coins/stats strictly once per finished online race
        const rewardKey = `${results.roomCode}:${results.finishedAt}`;
        if (lastRewardedRoomRaceRef.current !== rewardKey) {
          lastRewardedRoomRaceRef.current = rewardKey;
          const myId = mpPlayerId;
          const myRow = results.standings.find((s) => s.playerId === myId);
          if (myRow && myRow.finished) {
            const won = results.winnerPlayerId === myId;
            const bonus = won ? 150 : myRow.position === 2 ? 90 : myRow.position === 3 ? 60 : 35;
            updateSave((prev) => ({
              ...prev,
              coins: prev.coins + bonus + latestHudRef.current.coinsInRace,
              stats: {
                ...prev.stats,
                racesCompleted: prev.stats.racesCompleted + 1,
                racesWon: prev.stats.racesWon + (won ? 1 : 0),
                coinsCollectedTotal:
                  prev.stats.coinsCollectedTotal + latestHudRef.current.coinsInRace,
                nitroUsedTotal: prev.stats.nitroUsedTotal + latestHudRef.current.nitroUses,
              },
            }));
          }
        }
      },
      onLeaderboardUpdated: (entries) => {
        setLeaderboard(entries);
      },
    });

    return () => {
      unsubscribe();
    };
  }, [mpPlayerId, updateSave]);

  const ensureSocketConnected = useCallback(() => {
    multiplayerClient.connect(
      buildClientProfile(
        saveRef.current,
        mpPlayerId,
        effectiveRoleRef.current,
        effectiveNameTagColorRef.current
      )
    );
  }, [mpPlayerId]);

  const refreshLeaderboard = useCallback(async () => {
    ensureSocketConnected();
    setLeaderboardLoading(true);
    const mode = await multiplayerClient.detectTransport();
    const res = await multiplayerClient.fetchLeaderboard();
    setLeaderboardLoading(false);
    if (res.ok && res.data) {
      setLeaderboard(res.data);
    } else if (mode === 'socket') {
      // Fallback HTTP fetch only when a Node.js backend is present
      try {
        const httpRes = await fetch('/api/multiplayer/leaderboard');
        if (httpRes.ok) {
          const payload = (await httpRes.json()) as { entries?: LeaderboardEntry[] } | LeaderboardEntry[];
          const rows = Array.isArray(payload) ? payload : (payload.entries ?? []);
          setLeaderboard(rows);
        }
      } catch {
        // Ignore transient network errors
      }
    }
  }, [ensureSocketConnected]);

  const refreshPublicRooms = useCallback(async () => {
    const mode = await multiplayerClient.detectTransport();
    const res = await multiplayerClient.fetchPublicRooms();
    if (res.ok && res.data) {
      setPublicRooms(res.data);
      return;
    }
    if (mode !== 'socket') return;
    try {
      const httpRes = await fetch('/api/multiplayer/rooms');
      if (httpRes.ok) {
        const payload = (await httpRes.json()) as { rooms?: PublicRoomSummary[] } | PublicRoomSummary[];
        const rooms = Array.isArray(payload) ? payload : (payload.rooms ?? []);
        setPublicRooms(rooms);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const handleOpenOnline = useCallback(() => {
    soundEngine.playUiClick();
    if (activeRoomRef.current && activeRoomRef.current.status === 'finished') {
      setActiveRoom(null);
    }
    ensureSocketConnected();
    setActiveModal('online');
    void refreshPublicRooms();
  }, [ensureSocketConnected, refreshPublicRooms]);

  const startRace = useCallback(
    (config: RaceConfig) => {
      soundEngine.playUiClick();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      // Consume starting nitro/shield packs when launching a solo race
      let raceSaveSnapshot = save;
      if (save.activeNitroPack > 0 || save.activeShieldPack > 0) {
        const nextSave = {
          ...save,
          activeNitroPack: Math.max(0, save.activeNitroPack - 1),
          activeShieldPack: Math.max(0, save.activeShieldPack - 1),
        };
        setSave(nextSave);
        persistSaveData(nextSave);
        raceSaveSnapshot = save;
      }

      setActiveModal(null);
      setRaceResult(null);
      setMpResults(null);
      setShowPauseSettings(false);
      setActiveConfig(config);
      setHud(INITIAL_HUD);
      setGameState('playing');
      sceneApiRef.current?.startRace(config, raceSaveSnapshot, effectiveRoleRef.current);
    },
    [save]
  );

  const handlePlayNow = useCallback(() => {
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

  // Enter/Space start handshake on Title Screen when no modal is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (gameState === 'title' && !activeModal && !activeRoom && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handlePlayNow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, activeModal, activeRoom, handlePlayNow]);

  // Pause background attract race while browsing menus/modals to save CPU/GPU
  useEffect(() => {
    if (gameState !== 'title') return;
    sceneApiRef.current?.setPaused(activeModal !== null);
  }, [gameState, activeModal]);

  const handleSceneReady = useCallback(
    (api: RaceSceneApi) => {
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
        setActiveModal(null);
        setActiveConfig(cfg);
        setGameState('playing');
        api.startRace(cfg, saveRef.current, effectiveRoleRef.current);
      }
    },
    []
  );

  const handleHudUpdate = useCallback((nextHud: HudTelemetry) => {
    latestHudRef.current = nextHud;
    setHud(nextHud);
  }, []);

  const handleMultiplayerStateEmit = useCallback((payload: ClientCarSyncPayload) => {
    multiplayerClient.emitCarState(payload);
  }, []);

  const handleRaceFinish = useCallback(
    (result: RaceResult) => {
      if (activeConfigRef.current?.mode === 'online') return;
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
    const isOnline = activeConfigRef.current?.mode === 'online';
    if (!isOnline) {
      sceneApiRef.current?.setPaused(true);
    }
    setGameState('paused');
  }, [gameState]);

  const handleResume = () => {
    soundEngine.playUiClick();
    setShowPauseSettings(false);
    if (activeConfigRef.current?.mode !== 'online') {
      sceneApiRef.current?.setPaused(false);
      soundEngine.startEngine();
    }
    setGameState('playing');
  };

  const handleRestartRace = () => {
    if (!activeConfig || activeConfig.mode === 'online') return;
    startRace(activeConfig);
  };

  const handleReturnMainMenu = useCallback(async () => {
    soundEngine.playUiClick();
    const wasOnline = activeConfigRef.current?.mode === 'online' || activeRoomRef.current !== null;
    if (wasOnline && activeRoomRef.current) {
      await multiplayerClient.leaveRoom();
      setActiveRoom(null);
    }
    sceneApiRef.current?.stopMultiplayerRace();
    soundEngine.stopEngine();
    soundEngine.stopMusic();
    setShowPauseSettings(false);
    setRaceResult(null);
    setMpResults(null);
    setActiveConfig(null);
    setActiveModal(null);
    setGameState('title');
    sceneApiRef.current?.startAttract();
  }, []);

  const handleReturnToLobby = useCallback(async () => {
    soundEngine.playUiClick();
    sceneApiRef.current?.stopMultiplayerRace();
    soundEngine.stopEngine();
    soundEngine.stopMusic();
    setMpResults(null);
    setActiveConfig(null);
    setGameState('title');
    sceneApiRef.current?.startAttract();
    const res = await multiplayerClient.returnToLobby();
    if (res.ok && res.data) {
      setActiveRoom(res.data);
      setActiveModal('online');
    } else {
      setActiveRoom(null);
      setActiveModal('online');
    }
  }, []);

  const handlePlayAgainOnline = useCallback(async () => {
    soundEngine.playUiClick();
    await handleReturnToLobby();
    const room = activeRoomRef.current;
    if (room && room.hostPlayerId !== mpPlayerId) {
      void multiplayerClient.setReady(true);
    }
  }, [handleReturnToLobby, mpPlayerId]);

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
  const isOnlineRace = activeConfig?.mode === 'online';

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#070b14]">
      {/* Isolated Phaser 3 HTML Canvas */}
      <PhaserCanvas
        onHudUpdate={handleHudUpdate}
        onRaceFinish={handleRaceFinish}
        onPauseRequested={handlePauseRequested}
        onMultiplayerStateEmit={handleMultiplayerStateEmit}
        onSceneReady={handleSceneReady}
      />

      {/* Title Screen */}
      {gameState === 'title' && (
        <TitleScreen
          save={save}
          dailyAvailable={dailyAvailable}
          connectionStatus={connectionStatus}
          googleUserEmail={googleUser?.email ?? null}
          role={effectiveRole}
          isOwner={isOwner}
          nameTagColor={effectiveNameTagColor}
          updatesCount={gameUpdates.length}
          authBusy={authBusy}
          onGoogleSignIn={() => {
            soundEngine.playUiClick();
            void signInGoogle();
          }}
          onPlayOnline={handleOpenOnline}
          onPlayNow={handlePlayNow}
          onOpenModal={(m) => {
            soundEngine.playUiClick();
            if (m === 'leaderboard') {
              void refreshLeaderboard();
            }
            if (m === 'online') {
              handleOpenOnline();
              return;
            }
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
          isOnline={isOnlineRace}
          connectionStatus={connectionStatus}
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

      {/* Pause / Online Race Menu Modal */}
      {gameState === 'paused' && !showPauseSettings && (
        <PauseModal
          isOnline={isOnlineRace}
          onResume={handleResume}
          onRestart={handleRestartRace}
          onSettings={() => setShowPauseSettings(true)}
          onMainMenu={() => void handleReturnMainMenu()}
        />
      )}

      {/* Solo Race Complete Modal */}
      {gameState === 'gameover' && raceResult && !mpResults && (
        <RaceResultModal
          result={raceResult}
          hasNextRace={nextRaceInfo.hasNext}
          nextRaceLabel={nextRaceInfo.label}
          onNextRace={nextRaceInfo.launch}
          onRestart={handleRestartRace}
          onMainMenu={() => void handleReturnMainMenu()}
        />
      )}

      {/* Online Multiplayer Race Results Modal */}
      {gameState === 'gameover' && mpResults && (
        <MultiplayerResultModal
          results={mpResults}
          localPlayerId={mpPlayerId}
          onPlayAgain={() => void handlePlayAgainOnline()}
          onReturnToLobby={() => void handleReturnToLobby()}
          onMainMenu={() => void handleReturnMainMenu()}
        />
      )}

      {/* Waiting Room Modal (when joined to an online room in waiting status) */}
      {gameState === 'title' && activeRoom && activeRoom.status === 'waiting' && activeModal === 'online' && (
        <WaitingRoomModal
          room={activeRoom}
          localPlayerId={mpPlayerId}
          onToggleReady={(ready) => multiplayerClient.setReady(ready)}
          onUpdateSettings={(settings) => multiplayerClient.updateRoomSettings(settings)}
          onStartRace={() => multiplayerClient.startRace()}
          onLeaveRoom={async () => {
            soundEngine.playUiClick();
            await multiplayerClient.leaveRoom();
            setActiveRoom(null);
            void refreshPublicRooms();
          }}
        />
      )}

      {/* Online Lobby Modal (Create / Join / Quick Match / Public Rooms) */}
      {gameState === 'title' && activeModal === 'online' && (!activeRoom || activeRoom.status !== 'waiting') && (
        <OnlineLobbyModal
          save={save}
          transportMode={mpTransportMode}
          connectionStatus={connectionStatus}
          connectionError={connectionError}
          publicRooms={publicRooms}
          googleUserEmail={googleUser?.email ?? null}
          authBusy={authBusy}
          authError={authError}
          onGoogleSignIn={() => {
            soundEngine.playUiClick();
            void signInGoogle();
          }}
          onClose={() => setActiveModal(null)}
          onEditProfile={() => setActiveModal('profile')}
          onRetryConnect={ensureSocketConnected}
          onRefreshRooms={() => {
            void refreshPublicRooms();
          }}
          onCreateRoom={async (settings: Partial<RoomSettings>) => {
            const res = await multiplayerClient.createRoom(
              buildClientProfile(
                saveRef.current,
                mpPlayerId,
                effectiveRoleRef.current,
                effectiveNameTagColorRef.current
              ),
              settings
            );
            if (res.ok && res.data) {
              setActiveRoom(res.data);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onJoinRoom={async (code: string) => {
            const res = await multiplayerClient.joinRoom(
              buildClientProfile(
                saveRef.current,
                mpPlayerId,
                effectiveRoleRef.current,
                effectiveNameTagColorRef.current
              ),
              code
            );
            if (res.ok && res.data) {
              setActiveRoom(res.data.room);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onQuickMatch={async () => {
            const res = await multiplayerClient.quickMatch(
              buildClientProfile(
                saveRef.current,
                mpPlayerId,
                effectiveRoleRef.current,
                effectiveNameTagColorRef.current
              )
            );
            if (res.ok && res.data) {
              setActiveRoom(res.data.room);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
        />
      )}

      {/* Player Profile / First-Visit Name Selection Modal */}
      {activeModal === 'profile' && (
        <ProfileModal
          save={save}
          isFirstVisit={!save.profile.hasChosenName}
          googleUserEmail={googleUser?.email ?? null}
          role={effectiveRole}
          isOwner={isOwner}
          nameTagColor={effectiveNameTagColor}
          ytChannelUrl={myRoleDoc?.ytChannelUrl ?? ''}
          ytChannelName={myRoleDoc?.ytChannelName ?? ''}
          ytVerified={myRoleDoc?.ytVerified ?? false}
          hasNodeBackend={mpTransportMode === 'socket'}
          authBusy={authBusy}
          authError={authError}
          onGoogleSignIn={() => {
            soundEngine.playUiClick();
            void signInGoogle();
          }}
          onGoogleSignOut={() => {
            soundEngine.playUiClick();
            void signOutGoogle();
          }}
          onCheckAndSubmitYt={async (url) => {
            if (!googleUser) {
              return {
                ok: false,
                isYouTuber: false,
                message: 'Please sign in with Google first.',
              };
            }
            const res = await verifyYouTubeChannel(url, mpTransportMode === 'socket');
            if (!res.ok) {
              return {
                ok: false,
                isYouTuber: false,
                message: res.reason,
              };
            }
            await submitYtChannelRequest(
              googleUser.uid,
              res.channelUrl,
              res.channelName
            );
            return {
              ok: true,
              isYouTuber: res.isYouTuber,
              needsManualReview: res.needsManualReview,
              message: res.isYouTuber
                ? `Channel verified (${res.channelName})! Sent to Owner/Admins for final YT rank activation.`
                : res.reason,
            };
          }}
          onClose={() => setActiveModal(null)}
          onSaveProfile={({ displayName, avatarId, avatarColor, nameTagColor }) => {
            soundEngine.playUiClick();
            updateSave((prev) => ({
              ...prev,
              profile: {
                ...prev.profile,
                displayName,
                avatarId,
                avatarColor,
                nameTagColor,
                hasChosenName: true,
              },
            }));
            if (googleUser) {
              void updateCloudProfile(googleUser, { displayName, avatarId, avatarColor }).catch(
                (err) => console.error('Cloud profile update failed:', err)
              );
              void updateOwnRoleStyle(googleUser.uid, { displayName, nameTagColor }).catch(
                (err) => console.warn('Role style sync failed:', err)
              );
            }
            setActiveModal(null);
          }}
        />
      )}

      {/* Online Leaderboard Modal */}
      {activeModal === 'leaderboard' && (
        <LeaderboardModal
          entries={leaderboard}
          localPlayerId={mpPlayerId}
          connectionStatus={connectionStatus}
          loading={leaderboardLoading}
          onRefresh={() => void refreshLeaderboard()}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* Solo Mode Modals */}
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
          isOwner={isOwner}
          role={effectiveRole}
          onClose={() => setActiveModal(null)}
          onSelectOrBuyCar={(carId) => {
            soundEngine.playUiClick();
            updateSave((prev) =>
              purchaseCar(prev, carId, { isOwner, role: effectiveRole }).save
            );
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
            updateSave((prev) =>
              purchaseSkin(prev, skinId, { isOwner, role: effectiveRole }).save
            );
          }}
          onUpgradePart={(carId, part: keyof CarUpgrades) => {
            soundEngine.playPowerUp();
            updateSave((prev) =>
              upgradeCarPart(prev, carId, part, { isOwner, role: effectiveRole }).save
            );
          }}
        />
      )}

      {activeModal === 'shop' && (
        <ShopModal
          save={save}
          dailyAvailable={dailyAvailable}
          isOwner={isOwner}
          onClose={() => setActiveModal(null)}
          onClaimDaily={() => {
            soundEngine.playCoin();
            updateSave((prev) => claimDailyReward(prev, getTodayDateString()).save);
          }}
          onBuySkin={(skinId) => {
            soundEngine.playPowerUp();
            updateSave((prev) =>
              purchaseSkin(prev, skinId, { isOwner, role: effectiveRole }).save
            );
          }}
          onBuyNitroPack={() => {
            soundEngine.playPowerUp();
            updateSave((prev) =>
              isOwner
                ? { ...prev, activeNitroPack: prev.activeNitroPack + 1 }
                : prev.coins >= 120
                  ? { ...prev, coins: prev.coins - 120, activeNitroPack: prev.activeNitroPack + 1 }
                  : prev
            );
          }}
          onBuyShieldPack={() => {
            soundEngine.playPowerUp();
            updateSave((prev) =>
              isOwner
                ? { ...prev, activeShieldPack: prev.activeShieldPack + 1 }
                : prev.coins >= 160
                  ? { ...prev, coins: prev.coins - 160, activeShieldPack: prev.activeShieldPack + 1 }
                  : prev
            );
          }}
        />
      )}

      {activeModal === 'achievements' && (
        <AchievementsModal save={save} onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'updates' && (
        <UpdatesLogModal
          updates={gameUpdates}
          isOwner={isOwner}
          onClose={() => setActiveModal(null)}
          onCreateUpdate={async (input) => {
            if (!googleUser || !isOwner) {
              return { ok: false, error: 'Only the verified Owner account can publish updates.' };
            }
            try {
              await createGameUpdate(googleUser, saveRef.current.profile.displayName, input);
              return { ok: true };
            } catch (err) {
              return {
                ok: false,
                error: err instanceof Error ? err.message : 'Unable to publish update.',
              };
            }
          }}
          onDeleteUpdate={async (updateId) => {
            if (!googleUser || !isOwner) {
              return { ok: false, error: 'Only the verified Owner account can delete updates.' };
            }
            try {
              await deleteGameUpdate(updateId);
              return { ok: true };
            } catch (err) {
              return {
                ok: false,
                error: err instanceof Error ? err.message : 'Unable to delete update.',
              };
            }
          }}
        />
      )}

      {activeModal === 'admin' && isStaff && googleUser && (
        <AdminPanelModal
          records={allRoleDocs}
          actorUid={googleUser.uid}
          actorRole={effectiveRole}
          isOwner={isOwner}
          hasNodeBackend={mpTransportMode === 'socket'}
          onClose={() => setActiveModal(null)}
          onManageRole={async (targetUid, updates) => {
            try {
              await managePlayerRole(googleUser.uid, targetUid, updates);
              return { ok: true };
            } catch (err) {
              return {
                ok: false,
                error: err instanceof Error ? err.message : 'Unable to update player rank.',
              };
            }
          }}
          onCheckYouTube={(url) => verifyYouTubeChannel(url, mpTransportMode === 'socket')}
        />
      )}

      {(activeModal === 'settings' || showPauseSettings) && (
        <SettingsModal
          settings={save.settings}
          playerName={save.profile.displayName}
          onEditName={
            gameState === 'title'
              ? () => {
                  setShowPauseSettings(false);
                  setActiveModal('profile');
                }
              : undefined
          }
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
            setActiveModal('profile');
          }}
        />
      )}
    </main>
  );
}
