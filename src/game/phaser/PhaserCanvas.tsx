import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { CarControlInput } from '../logic/physics';
import { HudTelemetry, RaceConfig, RaceResult, SaveData } from '../types';
import { RaceScene } from './RaceScene';

interface PhaserCanvasProps {
  onHudUpdate: (hud: HudTelemetry) => void;
  onRaceFinish: (result: RaceResult) => void;
  onPauseRequested: () => void;
  onSceneReady: (api: {
    startRace: (config: RaceConfig, save: SaveData) => void;
    startAttract: () => void;
    setPaused: (paused: boolean) => void;
    setTouchInput: (input: CarControlInput) => void;
  }) => void;
}

export function PhaserCanvas({
  onHudUpdate,
  onRaceFinish,
  onPauseRequested,
  onSceneReady,
}: PhaserCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const callbacksRef = useRef({ onHudUpdate, onRaceFinish, onPauseRequested, onSceneReady });
  callbacksRef.current = { onHudUpdate, onRaceFinish, onPauseRequested, onSceneReady };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new RaceScene({
      onReady: () => {
        callbacksRef.current.onSceneReady({
          startRace: (config, save) => scene.startRace(config, save),
          startAttract: () => scene.startAttractMode(),
          setPaused: (paused) => scene.setPaused(paused),
          setTouchInput: (input) => scene.setTouchInput(input),
        });
      },
      onHudUpdate: (hud) => callbacksRef.current.onHudUpdate(hud),
      onRaceFinish: (res) => callbacksRef.current.onRaceFinish(res),
      onPauseRequested: () => callbacksRef.current.onPauseRequested(),
    });

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: el,
      width: el.clientWidth || window.innerWidth,
      height: el.clientHeight || window.innerHeight,
      backgroundColor: '#090d16',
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
      className="fixed inset-0 w-full h-full overflow-hidden bg-slate-950"
    />
  );
}
