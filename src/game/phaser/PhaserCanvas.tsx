import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import type {
  ClientCarSyncPayload,
  RaceSnapshotMessage,
  RoomStateView,
} from '../../shared/multiplayer';
import { CarControlInput } from '../logic/physics';
import type { PlayerRole } from '../../shared/roles';
import { HudTelemetry, RaceConfig, RaceResult, SaveData } from '../types';
import { RaceScene } from './RaceScene';

export interface RaceSceneApi {
  startRace: (config: RaceConfig, save: SaveData, localRole?: PlayerRole) => void;
  startMultiplayerRace: (
    room: RoomStateView,
    localPlayerId: string,
    save: SaveData,
    serverTimeOffsetMs?: number
  ) => void;
  applyMultiplayerSnapshot: (snapshot: RaceSnapshotMessage) => void;
  stopMultiplayerRace: () => void;
  startAttract: () => void;
  setPaused: (paused: boolean) => void;
  setTouchInput: (input: CarControlInput) => void;
}

interface PhaserCanvasProps {
  onHudUpdate: (hud: HudTelemetry) => void;
  onRaceFinish: (result: RaceResult) => void;
  onPauseRequested: () => void;
  onMultiplayerStateEmit: (payload: ClientCarSyncPayload) => void;
  onSceneReady: (api: RaceSceneApi) => void;
}

export function PhaserCanvas({
  onHudUpdate,
  onRaceFinish,
  onPauseRequested,
  onMultiplayerStateEmit,
  onSceneReady,
}: PhaserCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbacksRef = useRef({
    onHudUpdate,
    onRaceFinish,
    onPauseRequested,
    onMultiplayerStateEmit,
    onSceneReady,
  });
  callbacksRef.current = {
    onHudUpdate,
    onRaceFinish,
    onPauseRequested,
    onMultiplayerStateEmit,
    onSceneReady,
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new RaceScene({
      onReady: () => {
        callbacksRef.current.onSceneReady({
          startRace: (config, save, localRole) => scene.startRace(config, save, localRole),
          startMultiplayerRace: (room, localPlayerId, save, serverTimeOffsetMs = 0) =>
            scene.startMultiplayerRace(room, localPlayerId, save, serverTimeOffsetMs),
          applyMultiplayerSnapshot: (snapshot) => scene.applyMultiplayerSnapshot(snapshot),
          stopMultiplayerRace: () => scene.stopMultiplayerRace(),
          startAttract: () => scene.startAttractMode(),
          setPaused: (paused) => scene.setPaused(paused),
          setTouchInput: (input) => scene.setTouchInput(input),
        });
      },
      onHudUpdate: (hud) => callbacksRef.current.onHudUpdate(hud),
      onRaceFinish: (res) => callbacksRef.current.onRaceFinish(res),
      onPauseRequested: () => callbacksRef.current.onPauseRequested(),
      onMultiplayerStateEmit: (payload) => callbacksRef.current.onMultiplayerStateEmit(payload),
    });

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: el,
      width: el.clientWidth || window.innerWidth,
      height: el.clientHeight || window.innerHeight,
      backgroundColor: '#070b14',
      render: {
        antialias: true,
        roundPixels: true,
        powerPreference: 'high-performance',
      },
      fps: {
        target: 60,
        smoothStep: true,
      },
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      scene: [scene],
    });

    return () => {
      game.destroy(true);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="race-canvas-container"
      className="fixed inset-0 w-full h-full overflow-hidden bg-[#070b14]"
    />
  );
}
