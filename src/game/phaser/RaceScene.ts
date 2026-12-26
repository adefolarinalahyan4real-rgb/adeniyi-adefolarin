import Phaser from 'phaser';
import { soundEngine } from '../audio/soundEngine';
import { CARS, getCarById } from '../data/cars';
import { getTrackById } from '../data/tracks';
import {
  buildTrackGeometry,
  CarControlInput,
  CarPhysicsState,
  computeAIControl,
  computeEffectiveCarStats,
  EffectiveCarStats,
  evaluateRaceOutcome,
  projectPointToTrack,
  rewindCarAlongTrack,
  stepCarKinematics,
  stepFinishedCarPark,
  stepRaceLapProgress,
  TrackGeometry,
  triggerOilSpin,
} from '../logic/physics';
import {
  ClientCarSyncPayload,
  RaceSnapshotMessage,
  RoomStateView,
} from '../../shared/multiplayer';
import {
  formatTaggedName,
  getRoleBadgeMeta,
  type PlayerRole,
} from '../../shared/roles';
import {
  HazardType,
  HudTelemetry,
  PowerUpType,
  RaceConfig,
  RacerRaceState,
  RaceResult,
  SaveData,
  TrackSpec,
} from '../types';
import { registerCarTexture, registerGameItemTextures } from './carTextures';

interface RacerEntity {
  id: string;
  name: string;
  carName: string;
  isPlayer: boolean;
  isRemote: boolean;
  isBoss: boolean;
  connected: boolean;
  color: string;
  sprite: Phaser.GameObjects.Image;
  shieldRing?: Phaser.GameObjects.Arc;
  nameLabel?: Phaser.GameObjects.Text;
  role?: PlayerRole;
  nameTagColor?: string;
  physics: CarPhysicsState;
  stats: EffectiveCarStats;
  lap: number;
  prevTrackDist: number;
  checkpointsCleared: 0 | 1 | 2 | 3;
  totalProgress: number;
  position: number;
  raceState: RacerRaceState;
  finished: boolean;
  finishTimeMs: number;
  finishOrder: number;
  bayX: number;
  bayY: number;
  bayAngle: number;
  laneOffset: number;
  sampleIdx: number;
  remoteTargetX?: number;
  remoteTargetY?: number;
  remoteTargetAngle?: number;
  remoteTargetVx?: number;
  remoteTargetVy?: number;
  remoteTargetTimeMs?: number;
  lastSkidX?: number;
  lastSkidY?: number;
  lastLabelText?: string;
  lastLabelColor?: string;
}

interface TrackItemEntity {
  kind: 'powerup' | 'hazard' | 'ramp';
  type: PowerUpType | HazardType | 'ramp';
  sprite: Phaser.GameObjects.Image;
  baseX: number;
  baseY: number;
  normalX: number;
  normalY: number;
  phase: number;
  active: boolean;
  respawnTimer: number;
}

export interface RaceCallbacks {
  onReady?: () => void;
  onHudUpdate: (hud: HudTelemetry) => void;
  onRaceFinish: (result: RaceResult) => void;
  onPauseRequested: () => void;
  onMultiplayerStateEmit?: (payload: ClientCarSyncPayload) => void;
}

const WORLD_W = 2400;
const WORLD_H = 1800;

const AI_NAMES = [
  'Blaze',
  'Vortex',
  'Nova',
  'Apex',
  'Drift',
  'Turbo',
  'Shadow',
];

const AI_COLORS = [
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#F43F5E',
];

export class RaceScene extends Phaser.Scene {
  private callbacks!: RaceCallbacks;
  private track!: TrackSpec;
  private geometry!: TrackGeometry;
  private config!: RaceConfig;
  private saveData!: SaveData;

  private racers: RacerEntity[] = [];
  private items: TrackItemEntity[] = [];
  private skidPool: Phaser.GameObjects.Image[] = [];
  private skidCursor = 0;

  private smokeEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private nitroEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  private keysHeld = new Set<string>();
  private touchInput: CarControlInput = {
    accelerate: false,
    brake: false,
    left: false,
    right: false,
    nitro: false,
  };

  private isCreated = false;
  private pendingStart: { config: RaceConfig; save: SaveData } | null = null;

  private isPaused = false;
  private isAttract = true;
  private raceStarted = false;
  private raceFinished = false;
  private countdownTimer = 0;
  private lastCountdownStep = -1;
  private elapsedMs = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private wasCameraShaking = false;

  private coinsInRace = 0;
  private crashesInRace = 0;
  private nitroUses = 0;
  private wasNitroActive = false;
  private bannerMessage = '';
  private bannerTimer = 0;
  private hudThrottleTimer = 0;
  private particleEmitTimer = 0;
  private screechCooldown = 0;
  private finishCount = 0;

  // Online multiplayer mode state
  private isOnline = false;
  private onlineRoom: RoomStateView | null = null;
  private localPlayerId = '';
  private onlineRaceStartAt = 0;
  private serverTimeOffsetMs = 0;
  private netEmitTimer = 0;
  private netSeq = 0;
  private onlineServerElapsedMs = 0;
  private pendingMultiplayerStart: {
    room: RoomStateView;
    localPlayerId: string;
    save: SaveData;
    serverTimeOffsetMs: number;
  } | null = null;
  private localRole: PlayerRole = 'player';

  constructor(callbacks: RaceCallbacks) {
    super({ key: 'RaceScene' });
    this.callbacks = callbacks;
  }

  public create(): void {
    this.isCreated = true;
    registerGameItemTextures(this);
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);

    // Global keyboard listeners (cleared on blur)
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.isCreated = false;
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleBlur);
      document.removeEventListener('visibilitychange', this.handleVisibility);
      soundEngine.stopEngine();
      soundEngine.stopMusic();
    });

    if (this.pendingMultiplayerStart) {
      const mp = this.pendingMultiplayerStart;
      this.pendingMultiplayerStart = null;
      this.startMultiplayerRace(mp.room, mp.localPlayerId, mp.save, mp.serverTimeOffsetMs);
    } else if (this.pendingStart) {
      const { config, save } = this.pendingStart;
      this.pendingStart = null;
      this.startRace(config, save);
    } else {
      this.startAttractMode();
    }
    this.callbacks.onReady?.();
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!this.isAttract && !this.raceFinished && !e.repeat) {
        this.callbacks.onPauseRequested();
      }
      return;
    }
    this.keysHeld.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
  };

  private handleBlur = () => {
    this.keysHeld.clear();
    this.touchInput = { accelerate: false, brake: false, left: false, right: false, nitro: false };
  };

  private handleVisibility = () => {
    if (document.hidden) {
      this.handleBlur();
    }
  };

  public setTouchInput(input: CarControlInput): void {
    this.touchInput = input;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (paused) {
      this.keysHeld.clear();
      soundEngine.stopEngine();
    }
  }

  public startAttractMode(): void {
    if (!this.isCreated) return;
    this.isOnline = false;
    this.onlineRoom = null;
    this.setupWorld({
      mode: 'quick',
      trackId: 'jungle_valley',
      laps: 99,
      aiCount: 5,
      aiDifficulty: 0.85,
      isAttract: true,
    });
  }

  public startRace(config: RaceConfig, save: SaveData, localRole: PlayerRole = 'player'): void {
    this.localRole = localRole;
    if (!this.isCreated) {
      this.pendingStart = { config, save };
      return;
    }
    this.isOnline = false;
    this.onlineRoom = null;
    this.saveData = save;
    this.setupWorld(config);
    soundEngine.startEngine();
    soundEngine.startTrackMusic(
      this.track.musicTempo,
      this.track.musicRootHz,
      this.track.musicScale
    );
  }

  public startMultiplayerRace(
    room: RoomStateView,
    localPlayerId: string,
    save: SaveData,
    serverTimeOffsetMs = 0
  ): void {
    if (!this.isCreated) {
      this.pendingMultiplayerStart = { room, localPlayerId, save, serverTimeOffsetMs };
      return;
    }
    this.isOnline = true;
    this.onlineRoom = room;
    this.localPlayerId = localPlayerId;
    this.saveData = save;
    this.serverTimeOffsetMs = serverTimeOffsetMs;
    this.onlineRaceStartAt = room.raceStartAt ?? Date.now() + 3000;
    this.netEmitTimer = 0;
    this.netSeq = 0;
    this.onlineServerElapsedMs = 0;

    this.setupWorld({
      mode: 'online',
      trackId: room.settings.trackId,
      laps: room.settings.laps,
      aiCount: 0,
      aiDifficulty: 0,
      rewardCoins: 180,
    });

    soundEngine.startEngine();
    soundEngine.startTrackMusic(
      this.track.musicTempo,
      this.track.musicRootHz,
      this.track.musicScale
    );
  }

  public applyMultiplayerSnapshot(snapshot: RaceSnapshotMessage): void {
    if (!this.isOnline || !this.onlineRoom || snapshot.roomCode !== this.onlineRoom.code) return;
    this.onlineServerElapsedMs = snapshot.elapsedMs;

    const { samples, roadWidth } = this.geometry;
    for (const sr of snapshot.racers) {
      const entity = this.racers.find((r) => r.id === sr.playerId);
      if (!entity) continue;

      entity.connected = sr.connected;
      entity.position = sr.position;
      entity.lap = sr.lap;
      entity.totalProgress = sr.totalProgress;

      if (sr.raceState === 'FINISHED' && entity.raceState !== 'FINISHED') {
        entity.raceState = 'FINISHED';
        entity.finished = true;
        entity.finishTimeMs = sr.finishTimeMs;
        entity.finishOrder = sr.finishOrder;
        entity.lap = this.config.laps;

        const baySampleIdx = (6 + Math.max(1, sr.finishOrder) * 2) % samples.length;
        const baySample = samples[baySampleIdx];
        const bayLateral = (sr.finishOrder % 2 === 0 ? 1 : -1) * (roadWidth * 0.42);
        entity.bayX = baySample.x + baySample.nx * bayLateral;
        entity.bayY = baySample.y + baySample.ny * bayLateral;
        entity.bayAngle = baySample.angle;

        if (entity.isPlayer) {
          this.keysHeld.clear();
          this.touchInput = {
            accelerate: false,
            brake: false,
            left: false,
            right: false,
            nitro: false,
          };
          this.bannerMessage = `FINISHED #${sr.finishOrder}!`;
          this.bannerTimer = 2.6;
          soundEngine.playVictory();
        }
      }

      if (entity.isRemote) {
        entity.remoteTargetX = sr.x;
        entity.remoteTargetY = sr.y;
        entity.remoteTargetAngle = sr.angle;
        entity.remoteTargetVx = sr.vx;
        entity.remoteTargetVy = sr.vy;
        entity.remoteTargetTimeMs = performance.now();
        entity.physics.speed = sr.speed;
        entity.physics.isNitroActive = sr.isNitroActive;
        entity.physics.isDrifting = sr.isDrifting;
        entity.physics.isSpinning = sr.isSpinning;
        entity.physics.jumpTimer = sr.jumpTimer;
        entity.physics.shieldTimer = sr.shieldTimer;
      }

      if (entity.nameLabel) {
        const displayRole = sr.role ?? entity.role;
        const roleMeta = getRoleBadgeMeta(displayRole);
        const tagged = formatTaggedName(entity.name, displayRole);
        const suffix = !sr.connected
          ? ' (OFFLINE)'
          : entity.raceState === 'FINISHED'
            ? ' · FINISHED'
            : '';
        const nextText = `${tagged}${suffix}`;
        const nextColor =
          entity.raceState === 'FINISHED'
            ? '#4ADE80'
            : !sr.connected
              ? '#94A3B8'
              : sr.nameTagColor ||
                entity.nameTagColor ||
                roleMeta?.defaultNameColor ||
                (entity.isPlayer ? '#FACC15' : '#F8FAFC');
        if (entity.lastLabelText !== nextText) {
          entity.nameLabel.setText(nextText);
          entity.lastLabelText = nextText;
        }
        if (entity.lastLabelColor !== nextColor) {
          entity.nameLabel.setColor(nextColor);
          entity.lastLabelColor = nextColor;
        }
      }
    }
  }

  public stopMultiplayerRace(): void {
    this.raceFinished = true;
    soundEngine.stopEngine();
    soundEngine.stopMusic();
  }

  private setupWorld(config: RaceConfig): void {
    this.config = config;
    this.isAttract = Boolean(config.isAttract);
    this.isPaused = false;
    this.raceStarted = this.isAttract;
    this.raceFinished = false;
    this.countdownTimer = this.isAttract ? 0 : this.isOnline ? 3.0 : 2.1;
    this.lastCountdownStep = -1;
    this.elapsedMs = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.wasCameraShaking = false;
    this.coinsInRace = 0;
    this.crashesInRace = 0;
    this.nitroUses = 0;
    this.wasNitroActive = false;
    this.bannerMessage = '';
    this.bannerTimer = 0;
    this.particleEmitTimer = 0;
    this.finishCount = 0;
    this.keysHeld.clear();

    // Clear previous scene objects cleanly
    this.children.removeAll(true);
    this.racers = [];
    this.items = [];
    this.skidPool = [];
    this.skidCursor = 0;

    this.track = getTrackById(config.trackId);
    this.geometry = buildTrackGeometry(this.track.waypoints, this.track.roadWidth);

    this.buildTrackCanvasTexture();
    const bg = this.add.image(WORLD_W / 2, WORLD_H / 2, 'active_track_surface');
    bg.setDepth(0);

    // Fixed O(1) ring buffer of skidmark dots — zero unbounded Graphics growth
    const SKID_POOL_SIZE = 120;
    for (let i = 0; i < SKID_POOL_SIZE; i++) {
      const dot = this.add.image(-999, -999, 'skid_dot').setDepth(1).setVisible(false);
      this.skidPool.push(dot);
    }

    this.spawnTrackItems();
    this.spawnRacers();

    // Particle emitters with bounded max particles
    this.smokeEmitter = this.add.particles(0, 0, 'particle_dot', {
      lifespan: 340,
      maxAliveParticles: 40,
      speed: { min: 10, max: 35 },
      scale: { start: 0.72, end: 1.4 },
      alpha: { start: 0.42, end: 0 },
      tint: [0xe2e8f0, 0x94a3b8],
      emitting: false,
    });
    this.smokeEmitter.setDepth(3);

    this.nitroEmitter = this.add.particles(0, 0, 'particle_dot', {
      lifespan: 220,
      maxAliveParticles: 52,
      speed: { min: 25, max: 80 },
      scale: { start: 0.85, end: 0.1 },
      alpha: { start: 0.88, end: 0 },
      tint: [0x38bdf8, 0x2563eb, 0xfef08a],
      emitting: false,
    });
    this.nitroEmitter.setDepth(3);

    this.sparkEmitter = this.add.particles(0, 0, 'particle_dot', {
      lifespan: 360,
      maxAliveParticles: 48,
      speed: { min: 80, max: 210 },
      scale: { start: 0.8, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0xfacc15, 0xf97316, 0xef4444],
      emitting: false,
    });
    this.sparkEmitter.setDepth(6);

    // Always lock camera to the local player's own car (racers[0] is only for attract mode)
    const followTarget =
      this.racers.find((r) => r.isPlayer)?.sprite ??
      (this.isAttract ? this.racers[0]?.sprite : undefined);
    if (followTarget) {
      this.cameras.main.startFollow(followTarget, true, 0.14, 0.14);
      this.cameras.main.centerOn(followTarget.x, followTarget.y);
      this.cameras.main.setZoom(this.isAttract ? 0.92 : 1.04);
    }

    if (!this.isAttract) {
      this.emitHudSnapshot();
    }
  }

  private buildTrackCanvasTexture(): void {
    const key = 'active_track_surface';
    if (this.textures.exists(key)) {
      this.textures.remove(key);
    }
    const tex = this.textures.createCanvas(key, WORLD_W, WORLD_H);
    if (!tex) return;
    const ctx = tex.getContext();
    const { palette, roadWidth } = this.track;
    const { samples } = this.geometry;

    // Ground fill + subtle textured patches matching screenshot
    ctx.fillStyle = palette.ground;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Decorative ground patches / foliage clearings
    ctx.fillStyle = palette.groundDetail;
    for (let i = 0; i < 42; i++) {
      const gx = ((i * 577) % (WORLD_W - 200)) + 100;
      const gy = ((i * 419) % (WORLD_H - 200)) + 100;
      ctx.beginPath();
      ctx.ellipse(gx, gy, 95 + (i % 4) * 35, 65 + (i % 3) * 28, i * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    const traceRoad = () => {
      ctx.beginPath();
      ctx.moveTo(samples[0].x, samples[0].y);
      for (let i = 1; i < samples.length; i++) {
        ctx.lineTo(samples[i].x, samples[i].y);
      }
      ctx.closePath();
    };

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Outer black outline for arcade pop
    ctx.strokeStyle = palette.roadEdge;
    ctx.lineWidth = roadWidth + 32;
    traceRoad();
    ctx.stroke();

    // 2. Red & white alternating curbs (drawn along spline segments)
    const curbWidth = roadWidth + 20;
    const curbStep = 3;
    for (let i = 0; i < samples.length; i += curbStep) {
      const s1 = samples[i];
      const s2 = samples[(i + curbStep) % samples.length];
      ctx.strokeStyle = Math.floor(i / curbStep) % 2 === 0 ? palette.curbA : palette.curbB;
      ctx.lineWidth = curbWidth;
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.stroke();
    }

    // 3. Inner crisp road border
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = roadWidth + 4;
    traceRoad();
    ctx.stroke();

    // 4. Main drivable road surface
    ctx.strokeStyle = palette.road;
    ctx.lineWidth = roadWidth - 2;
    traceRoad();
    ctx.stroke();

    // 5. Dual dashed racing lane lines
    ctx.strokeStyle = palette.laneMark;
    ctx.lineWidth = 4;
    ctx.setLineDash([24, 24]);
    for (const offset of [-roadWidth * 0.17, roadWidth * 0.17]) {
      ctx.beginPath();
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const px = s.x + s.nx * offset;
        const py = s.y + s.ny * offset;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 6. Start / Finish checkered line at sample 0 (high-contrast 3-row checker + gantry posts)
    const s0 = samples[0];
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(s0.angle);
    const halfW = roadWidth / 2 - 2;
    const cell = 13;
    const rows = Math.floor((halfW * 2) / cell);
    const startY = -(rows * cell) / 2;
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(-cell * 1.5 - 4, startY - 2, cell * 3 + 8, rows * cell + 4);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#FFFFFF' : '#090d16';
        ctx.fillRect(-cell * 1.5 + c * cell, startY + r * cell, cell, cell);
      }
    }
    // Left & right checkered finish posts on the curbs
    for (const side of [-1, 1]) {
      const py = side * (halfW + 14);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-14, py - 10, 28, 20);
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-11, py - 7, 22, 14);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-6, py - 7, 6, 7);
      ctx.fillRect(0, py, 6, 7);
    }
    ctx.restore();

    // 7. Colorful sponsor banners along track perimeter (matching screenshot)
    const bannerStep = Math.floor(samples.length / 8);
    for (let b = 1; b < 8; b++) {
      const idx = b * bannerStep;
      const s = samples[idx];
      const side = b % 2 === 0 ? 1 : -1;
      const dist = roadWidth * 0.85;
      const bx = s.x + s.nx * dist * side;
      const by = s.y + s.ny * dist * side;
      const color = palette.bannerColors[b % palette.bannerColors.length];
      const label = this.track.sponsorNames[b % this.track.sponsorNames.length];

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(s.angle);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-52, -18, 104, 36);
      ctx.fillStyle = color;
      ctx.fillRect(-49, -15, 98, 30);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 16px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
      ctx.restore();
    }

    // 8. Bake static scenery props once onto the track surface canvas (0 per-frame Graphics cost!)
    this.drawTrackSceneryOnCanvas(ctx);

    tex.refresh();
  }

  private drawTrackSceneryOnCanvas(ctx: CanvasRenderingContext2D): void {
    const { samples, roadWidth } = this.geometry;

    const fillCircle = (x: number, y: number, r: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    const fillEllipse = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    const step = 11;
    for (let i = 0; i < samples.length; i += step) {
      const s = samples[i];
      const side = i % 2 === 0 ? 1 : -1;
      const offset = roadWidth * 0.92 + ((i * 37) % 95);
      const px = s.x + s.nx * offset * side;
      const py = s.y + s.ny * offset * side;

      const proj = projectPointToTrack(px, py, this.geometry, i);
      if (proj.lateralDist < roadWidth * 0.72) continue;

      const propType = this.track.props[i % this.track.props.length];

      if (propType === 'palm') {
        fillCircle(px + 6, py + 6, 26, 'rgba(0, 0, 0, 0.28)');
        for (let a = 0; a < 6; a++) {
          const ang = (a / 6) * Math.PI * 2 + i;
          fillEllipse(px + Math.cos(ang) * 14, py + Math.sin(ang) * 14, 28, 10, '#15803d');
        }
        fillCircle(px, py, 8, '#4ade80');
      } else if (propType === 'pine') {
        fillCircle(px + 5, py + 5, 22, 'rgba(0, 0, 0, 0.25)');
        fillCircle(px, py, 22, '#14532d');
        fillCircle(px - 3, py - 3, 10, '#f8fafc');
      } else if (propType === 'cactus') {
        fillCircle(px, py, 13, '#15803d');
        fillCircle(px + 10, py, 7, '#15803d');
        fillCircle(px - 10, py, 7, '#15803d');
      } else if (propType === 'building' || propType === 'grandstand') {
        const bw = propType === 'grandstand' ? 88 : 66;
        const bh = 46;
        ctx.fillStyle = '#090d16';
        ctx.fillRect(px - bw / 2 - 2, py - bh / 2 - 2, bw + 4, bh + 4);
        ctx.fillStyle = propType === 'grandstand' ? '#334155' : '#1e293b';
        ctx.fillRect(px - bw / 2, py - bh / 2, bw, bh);
        const bannerHex = this.track.palette.bannerColors[i % this.track.palette.bannerColors.length];
        ctx.fillStyle = bannerHex;
        ctx.fillRect(px - bw / 2 + 5, py - bh / 2 + 5, bw - 10, 8);
      } else if (propType === 'tire_stack') {
        for (let t = 0; t < 3; t++) {
          const tx = px + (t - 1) * 14;
          fillCircle(tx, py, 9, '#090d16');
          fillCircle(tx, py, 4, '#475569');
        }
      } else if (propType === 'lava_pool') {
        fillEllipse(px, py, 54, 34, '#ea580c');
        fillEllipse(px - 4, py - 2, 24, 14, '#facc15');
      } else if (propType === 'cloud') {
        fillCircle(px, py, 26, 'rgba(255, 255, 255, 0.72)');
        fillCircle(px + 18, py + 4, 20, 'rgba(255, 255, 255, 0.72)');
        fillCircle(px - 18, py + 6, 18, 'rgba(255, 255, 255, 0.72)');
      } else {
        fillCircle(px, py, 17, '#57534e');
        fillCircle(px - 4, py - 4, 9, '#78716c');
      }
    }
  }

  private stampSkidmark(racer: RacerEntity): void {
    if (this.skidPool.length === 0) return;
    const x = racer.physics.x;
    const y = racer.physics.y;
    if (racer.lastSkidX !== undefined && racer.lastSkidY !== undefined) {
      const dx = x - racer.lastSkidX;
      const dy = y - racer.lastSkidY;
      if (dx * dx + dy * dy < 100) return;
    }
    racer.lastSkidX = x;
    racer.lastSkidY = y;
    const dot = this.skidPool[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.skidPool.length;
    dot.setPosition(x, y).setVisible(true);
  }

  private spawnTrackItems(): void {
    if (this.isAttract) return;
    const { samples, roadWidth } = this.geometry;
    const n = samples.length;

    // 1. Gold Coins scattered in inviting racing-line clusters
    const coinSpots = 22;
    for (let i = 0; i < coinSpots; i++) {
      const idx = Math.floor(((i + 0.5) / coinSpots) * n) % n;
      if (idx < 12) continue; // Keep starting grid clear
      const s = samples[idx];
      const offset = ((i % 3) - 1) * (roadWidth * 0.25);
      const x = s.x + s.nx * offset;
      const y = s.y + s.ny * offset;
      const sprite = this.add.image(x, y, 'item_coin').setDepth(3);
      this.items.push({
        kind: 'powerup',
        type: 'coin',
        sprite,
        baseX: x,
        baseY: y,
        normalX: s.nx,
        normalY: s.ny,
        phase: i,
        active: true,
        respawnTimer: 0,
      });
    }

    // 2. Power-ups (Nitro, Magnet, Shield, Repair, Mystery)
    const powerTypes: PowerUpType[] = ['nitro', 'magnet', 'shield', 'repair', 'mystery', 'nitro'];
    for (let i = 0; i < powerTypes.length; i++) {
      const idx = Math.floor(((i + 0.7) / powerTypes.length) * n) % n;
      if (idx < 16) continue;
      const s = samples[idx];
      const offset = (i % 2 === 0 ? 1 : -1) * roadWidth * 0.2;
      const x = s.x + s.nx * offset;
      const y = s.y + s.ny * offset;
      const pType = powerTypes[i];
      const sprite = this.add.image(x, y, `item_${pType}`).setDepth(3);
      this.items.push({
        kind: 'powerup',
        type: pType,
        sprite,
        baseX: x,
        baseY: y,
        normalX: s.nx,
        normalY: s.ny,
        phase: i * 1.1,
        active: true,
        respawnTimer: 0,
      });
    }

    // 3. Jump Ramps (2 per track)
    for (let r = 0; r < 2; r++) {
      const idx = Math.floor(((r + 0.35) / 2) * n) % n;
      const s = samples[idx];
      const sprite = this.add.image(s.x, s.y, 'item_ramp').setDepth(2).setRotation(s.angle);
      this.items.push({
        kind: 'ramp',
        type: 'ramp',
        sprite,
        baseX: s.x,
        baseY: s.y,
        normalX: s.nx,
        normalY: s.ny,
        phase: 0,
        active: true,
        respawnTimer: 0,
      });
    }

    // 4. Hazards (skip in Time Trial? Keep light hazards, full in Career/Quick/Champ)
    const isNearItem = (x: number, y: number, minDist = 56) =>
      this.items.some((it) => Math.hypot(it.sprite.x - x, it.sprite.y - y) < minDist);

    const hazardCount = this.config.mode === 'timetrial' ? 4 : 9 + Math.floor(this.track.worldIndex * 0.6);
    for (let h = 0; h < hazardCount; h++) {
      const idx = Math.floor(((h + 0.45) / hazardCount) * n) % n;
      if (idx < 20 || idx > n - 12) continue;
      const s = samples[idx];
      const hType = this.track.hazards[h % this.track.hazards.length];
      let offset = ((h % 3) - 1) * roadWidth * 0.26;
      let x = s.x + s.nx * offset;
      let y = s.y + s.ny * offset;
      if (isNearItem(x, y, 56)) {
        offset = -offset || roadWidth * 0.24;
        x = s.x + s.nx * offset;
        y = s.y + s.ny * offset;
        if (isNearItem(x, y, 52)) continue;
      }

      const texKey = hType === 'rock_hazard' ? 'hazard_rock' : `hazard_${hType}`;
      const sprite = this.add.image(x, y, texKey).setDepth(3);
      if (hType === 'spikes' || hType === 'barrier') {
        sprite.setRotation(s.angle + Math.PI / 2);
      }

      this.items.push({
        kind: 'hazard',
        type: hType,
        sprite,
        baseX: x,
        baseY: y,
        normalX: s.nx,
        normalY: s.ny,
        phase: h * 0.9,
        active: true,
        respawnTimer: 0,
      });
    }
  }

  private createNameLabel(
    x: number,
    y: number,
    label: string,
    isPlayer: boolean,
    role?: PlayerRole,
    customColor?: string
  ): Phaser.GameObjects.Text {
    const meta = getRoleBadgeMeta(role);
    const tagged = formatTaggedName(label, role);
    const color =
      customColor && /^#[0-9A-Fa-f]{6}$/.test(customColor)
        ? customColor
        : meta?.defaultNameColor ?? (isPlayer ? '#FACC15' : '#F8FAFC');
    const bg =
      role === 'owner'
        ? 'rgba(124, 45, 18, 0.90)'
        : role === 'yt'
          ? 'rgba(153, 27, 27, 0.90)'
          : role === 'admin'
            ? 'rgba(12, 74, 110, 0.90)'
            : 'rgba(7, 11, 20, 0.78)';
    return this.add
      .text(x, y - 34, tagged, {
        fontFamily: '"Chakra Petch", sans-serif',
        fontSize: meta ? '13.5px' : '13px',
        fontStyle: 'bold',
        color,
        backgroundColor: bg,
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(8);
  }

  private spawnRacers(): void {
    const { samples, roadWidth } = this.geometry;
    const n = samples.length;

    // Real online multiplayer spawn — zero fake AI racers!
    if (this.isOnline && this.onlineRoom) {
      const players = [...this.onlineRoom.players].sort((a, b) => a.gridIndex - b.gridIndex);
      players.forEach((p, idx) => {
        const isLocal = p.playerId === this.localPlayerId;
        const row = Math.floor(p.gridIndex / 2);
        const col = p.gridIndex % 2 === 0 ? -1 : 1;
        const sampleIdx = (n - 6 - row * 4 + n) % n;
        const s = samples[sampleIdx];
        const lateral = col * (roadWidth * 0.18);
        const sx = s.x + s.nx * lateral;
        const sy = s.y + s.ny * lateral;

        const carSpec = getCarById(p.carId);
        const texKey = `car_tex_mp_${idx}`;
        const specialLivery: 'yt' | 'owner' | undefined =
          carSpec.id === 'yt_creator_gt'
            ? 'yt'
            : p.role === 'owner'
              ? 'owner'
              : undefined;
        registerCarTexture(
          this,
          texKey,
          carSpec.shape,
          p.carColor,
          carSpec.accentColor,
          p.carSkin,
          specialLivery
        );

        const sprite = this.add.image(sx, sy, texKey).setDepth(5).setRotation(s.angle);
        const shieldRing = this.add.circle(sx, sy, 28, 0x06b6d4, 0.22).setDepth(5).setVisible(false);
        shieldRing.setStrokeStyle(2.5, 0x22d3ee, 0.9);
        const nameLabel = this.createNameLabel(sx, sy, p.displayName, isLocal, p.role, p.nameTagColor);

        const upgrades = isLocal ? this.saveData?.carUpgrades[carSpec.id] : undefined;
        const stats = computeEffectiveCarStats(carSpec, upgrades);

        this.racers.push({
          id: p.playerId,
          name: p.displayName,
          carName: carSpec.name,
          isPlayer: isLocal,
          isRemote: !isLocal,
          isBoss: false,
          connected: p.connected,
          color: p.carColor,
          sprite,
          shieldRing,
          nameLabel,
          role: p.role,
          nameTagColor: p.nameTagColor,
          physics: {
            x: sx,
            y: sy,
            vx: 0,
            vy: 0,
            angle: s.angle,
            speed: 0,
            nitro: 70,
            isNitroActive: false,
            isDrifting: false,
            isSpinning: false,
            spinElapsed: 0,
            spinDuration: 0.8,
            spinStartAngle: s.angle,
            spinTargetAngle: s.angle,
            oilImmunityTimer: 0,
            slowTimer: 0,
            jumpTimer: 0,
            shieldTimer: 0,
            magnetTimer: 0,
            health: 100,
          },
          stats,
          lap: -1,
          prevTrackDist: s.distFromStart,
          checkpointsCleared: 0,
          totalProgress: s.distFromStart - this.geometry.totalLength,
          position: idx + 1,
          raceState: 'RACING',
          finished: false,
          finishTimeMs: 0,
          finishOrder: 0,
          bayX: sx,
          bayY: sy,
          bayAngle: s.angle,
          laneOffset: lateral,
          sampleIdx,
          remoteTargetX: sx,
          remoteTargetY: sy,
          remoteTargetAngle: s.angle,
          remoteTargetVx: 0,
          remoteTargetVy: 0,
        });
      });

      return;
    }

    const totalRacers = this.isAttract ? 5 : 1 + this.config.aiCount;
    const playerCar = this.saveData ? getCarById(this.saveData.selectedCarId) : CARS[0];
    const playerColor = this.saveData
      ? this.saveData.carColors[playerCar.id] ?? playerCar.defaultColor
      : playerCar.defaultColor;
    const playerSkin = this.saveData ? this.saveData.carSkins[playerCar.id] ?? 'solid' : 'solid';
    const playerUpgrades = this.saveData?.carUpgrades[playerCar.id];

    const startNitroBonus = !this.isAttract && this.saveData && this.saveData.activeNitroPack > 0 ? 100 : 65;
    const startShield = !this.isAttract && this.saveData && this.saveData.activeShieldPack > 0 ? 8 : 0;

    for (let i = 0; i < totalRacers; i++) {
      const isPlayer = !this.isAttract && i === 0;
      const isBoss =
        !isPlayer &&
        this.config.objective?.type === 'beat_boss' &&
        i === totalRacers - 1;

      const row = Math.floor(i / 2);
      const col = i % 2 === 0 ? -1 : 1;
      const sampleIdx = (n - 6 - row * 4 + n) % n;
      const s = samples[sampleIdx];
      const lateral = col * (roadWidth * 0.18);
      const sx = s.x + s.nx * lateral;
      const sy = s.y + s.ny * lateral;

      const carSpec = isPlayer
        ? playerCar
        : CARS[(i * 2 + this.track.worldIndex) % CARS.length];
      const color = isPlayer
        ? playerColor
        : isBoss
          ? '#FACC15'
          : AI_COLORS[i % AI_COLORS.length];
      const skin = isPlayer ? playerSkin : isBoss ? 'flames' : 'racing_stripes';

      const texKey = `car_tex_${i}`;
      const soloSpecialLivery: 'yt' | 'owner' | undefined =
        carSpec.id === 'yt_creator_gt'
          ? 'yt'
          : isPlayer && this.localRole === 'owner'
            ? 'owner'
            : undefined;
      registerCarTexture(
        this,
        texKey,
        carSpec.shape,
        color,
        carSpec.accentColor,
        skin,
        soloSpecialLivery
      );

      const sprite = this.add.image(sx, sy, texKey).setDepth(5).setRotation(s.angle);
      const shieldRing = this.add.circle(sx, sy, 28, 0x06b6d4, 0.22).setDepth(5).setVisible(false);
      shieldRing.setStrokeStyle(2.5, 0x22d3ee, 0.9);

      let stats = computeEffectiveCarStats(carSpec, isPlayer ? playerUpgrades : undefined);
      if (!isPlayer) {
        const diff = this.config.aiDifficulty + (isBoss ? 0.08 : (i % 3 - 1) * 0.03);
        stats = {
          ...stats,
          maxSpeed: stats.maxSpeed * Math.min(1.06, Math.max(0.62, diff)),
          accel: stats.accel * Math.min(1.08, Math.max(0.68, diff)),
        };
      }

      const name = isPlayer
        ? this.saveData?.profile?.displayName || 'You'
        : isBoss
          ? this.config.objective?.bossName ?? 'Rival Boss'
          : AI_NAMES[i % AI_NAMES.length];

      const nameLabel = !this.isAttract
        ? this.createNameLabel(
            sx,
            sy,
            name,
            isPlayer,
            isPlayer ? this.localRole : undefined,
            isPlayer ? this.saveData?.profile?.nameTagColor : undefined
          )
        : undefined;

      this.racers.push({
        id: isPlayer ? 'player' : `ai-${i}`,
        name,
        carName: carSpec.name,
        isPlayer,
        isRemote: false,
        isBoss,
        connected: true,
        color,
        sprite,
        shieldRing,
        nameLabel,
        role: isPlayer ? this.localRole : undefined,
        nameTagColor: isPlayer ? this.saveData?.profile?.nameTagColor : undefined,
        physics: {
          x: sx,
          y: sy,
          vx: 0,
          vy: 0,
          angle: s.angle,
          speed: 0,
          nitro: isPlayer ? startNitroBonus : 75,
          isNitroActive: false,
          isDrifting: false,
          isSpinning: false,
          spinElapsed: 0,
          spinDuration: 0.8,
          spinStartAngle: s.angle,
          spinTargetAngle: s.angle,
          oilImmunityTimer: 0,
          slowTimer: 0,
          jumpTimer: 0,
          shieldTimer: isPlayer ? startShield : 0,
          magnetTimer: 0,
          health: 100,
        },
        stats,
        lap: -1,
        prevTrackDist: s.distFromStart,
        checkpointsCleared: 0,
        totalProgress: s.distFromStart - this.geometry.totalLength,
        position: i + 1,
        raceState: 'RACING',
        finished: false,
        finishTimeMs: 0,
        finishOrder: 0,
        bayX: sx,
        bayY: sy,
        bayAngle: s.angle,
        laneOffset: lateral,
        sampleIdx,
      });
    }
  }

  public update(_time: number, rawDeltaMs: number): void {
    if (this.isPaused || this.raceFinished) return;

    const dt = Math.min(rawDeltaMs / 1000, 0.05);

    // Hitstop freeze on heavy collisions while camera shake still settles
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCameraShake(dt);
      return;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerMessage = '';
    }

    // Countdown gate before GO! (server-synced in online multiplayer)
    if (!this.raceStarted) {
      if (this.isOnline) {
        const remainingMs = this.onlineRaceStartAt - (Date.now() + this.serverTimeOffsetMs);
        this.countdownTimer = Math.max(0, remainingMs / 1000);
        const step =
          remainingMs > 2000 ? 3 : remainingMs > 1000 ? 2 : remainingMs > 0 ? 1 : 0;
        if (step !== this.lastCountdownStep) {
          this.lastCountdownStep = step;
          soundEngine.playCountdown(step === 0);
        }
        if (remainingMs <= 0) {
          this.raceStarted = true;
          this.bannerMessage = 'GO!';
          this.bannerTimer = 0.8;
        }
      } else {
        this.countdownTimer -= dt;
        const step =
          this.countdownTimer > 1.4 ? 3 : this.countdownTimer > 0.7 ? 2 : this.countdownTimer > 0 ? 1 : 0;
        if (step !== this.lastCountdownStep) {
          this.lastCountdownStep = step;
          soundEngine.playCountdown(step === 0);
        }
        if (this.countdownTimer <= 0) {
          this.raceStarted = true;
          this.bannerMessage = 'GO!';
          this.bannerTimer = 0.8;
        }
      }
      this.hudThrottleTimer += dt;
      if (this.hudThrottleTimer >= 0.06) {
        this.hudThrottleTimer = 0;
        this.emitHudSnapshot();
      }
      return;
    }

    this.elapsedMs = this.isOnline
      ? Math.max(this.elapsedMs + dt * 1000, this.onlineServerElapsedMs)
      : this.elapsedMs + dt * 1000;
    this.screechCooldown = Math.max(0, this.screechCooldown - dt);
    this.particleEmitTimer += dt;
    const emitParticlesNow = this.particleEmitTimer >= 0.032;
    if (emitParticlesNow) {
      this.particleEmitTimer = 0;
    }

    const player = this.racers.find((r) => r.isPlayer);
    this.updateItems(dt, player);
    this.updateRacers(dt, player, emitParticlesNow);
    this.resolveCarCollisions();
    this.checkItemInteractions();
    this.updateCameraShake(dt);

    if (this.isOnline && player && player.raceState === 'RACING') {
      this.netEmitTimer += dt;
      if (this.netEmitTimer >= 0.05) {
        this.netEmitTimer = 0;
        this.callbacks.onMultiplayerStateEmit?.({
          x: player.physics.x,
          y: player.physics.y,
          vx: player.physics.vx,
          vy: player.physics.vy,
          angle: player.physics.angle,
          speed: player.physics.speed,
          isNitroActive: player.physics.isNitroActive,
          isDrifting: player.physics.isDrifting,
          isSpinning: player.physics.isSpinning,
          jumpTimer: player.physics.jumpTimer,
          shieldTimer: player.physics.shieldTimer,
          seq: ++this.netSeq,
        });
      }
    }

    if (!this.isAttract) {
      if (player) {
        soundEngine.updateEngine(
          player.physics.speed / player.stats.maxSpeed,
          player.physics.isNitroActive,
          player.raceState === 'RACING'
        );
      }
      this.hudThrottleTimer += dt;
      if (this.hudThrottleTimer >= 0.08) {
        this.hudThrottleTimer = 0;
        this.emitHudSnapshot();
      }
    }
  }

  private updateItems(dt: number, player?: RacerEntity): void {
    const t = this.elapsedMs / 1000;
    for (const item of this.items) {
      if (!item.active) {
        item.respawnTimer -= dt;
        if (item.respawnTimer <= 0) {
          item.active = true;
          item.sprite.setVisible(true);
        }
        continue;
      }

      if (item.kind === 'powerup') {
        const pulse = 1 + Math.sin(t * 5 + item.phase) * 0.1;
        item.sprite.setScale(pulse);
      } else if (item.type === 'barrier') {
        const slide = Math.sin(t * 2.1 + item.phase) * (this.track.roadWidth * 0.34);
        item.sprite.setPosition(
          item.baseX + item.normalX * slide,
          item.baseY + item.normalY * slide
        );
      }
    }

    // Coin magnet attraction toward player (squared distance check)
    if (player && player.physics.magnetTimer > 0) {
      const px = player.physics.x;
      const py = player.physics.y;
      const rangeSq = 220 * 220;
      for (const item of this.items) {
        if (!item.active || item.type !== 'coin') continue;
        const dx = px - item.sprite.x;
        const dy = py - item.sprite.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < rangeSq && distSq > 1) {
          const dist = Math.sqrt(distSq);
          item.sprite.x += (dx / dist) * 420 * dt;
          item.sprite.y += (dy / dist) * 420 * dt;
        }
      }
    }
  }

  private updateRacers(dt: number, player: RacerEntity | undefined, emitParticlesNow: boolean): void {
    const { roadWidth, totalLength, samples } = this.geometry;
    const nowPerf = this.isOnline ? performance.now() : 0;

    for (const racer of this.racers) {
      // Finished racers stop all racing/AI controls and park safely in the finish bay
      if (racer.raceState === 'FINISHED') {
        racer.physics = stepFinishedCarPark(
          racer.physics,
          racer.bayX,
          racer.bayY,
          racer.bayAngle,
          dt
        );
        racer.sprite
          .setPosition(racer.physics.x, racer.physics.y)
          .setRotation(racer.physics.angle)
          .setScale(1);
        if (racer.shieldRing) {
          racer.shieldRing.setVisible(false);
        }
        if (racer.nameLabel) {
          racer.nameLabel.setPosition(racer.physics.x, racer.physics.y - 34);
          if (!racer.nameLabel.text.includes('FINISHED')) {
            racer.nameLabel.setText(`${formatTaggedName(racer.name, racer.role)} · FINISHED`);
            racer.nameLabel.setColor('#4ADE80');
          }
        }
        continue;
      }

      // Remote online players smoothly interpolate with short dead-reckoning extrapolation
      if (racer.isRemote) {
        const extrapSec = racer.remoteTargetTimeMs
          ? Math.min(0.22, Math.max(0, (nowPerf - racer.remoteTargetTimeMs) / 1000))
          : 0;
        const tx = (racer.remoteTargetX ?? racer.physics.x) + (racer.remoteTargetVx ?? 0) * extrapSec;
        const ty = (racer.remoteTargetY ?? racer.physics.y) + (racer.remoteTargetVy ?? 0) * extrapSec;
        const ta = racer.remoteTargetAngle ?? racer.physics.angle;
        const dx = tx - racer.physics.x;
        const dy = ty - racer.physics.y;
        const distSq = dx * dx + dy * dy;

        if (distSq > 280 * 280) {
          racer.physics.x = tx;
          racer.physics.y = ty;
        } else {
          const alpha = Math.min(1, dt * 15);
          racer.physics.x += dx * alpha;
          racer.physics.y += dy * alpha;
        }

        let diff = ta - racer.physics.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        racer.physics.angle += diff * Math.min(1, dt * 15);

        const jumpScale =
          racer.physics.jumpTimer > 0
            ? 1 + Math.sin((racer.physics.jumpTimer / 0.65) * Math.PI) * 0.35
            : 1;
        racer.sprite
          .setPosition(racer.physics.x, racer.physics.y)
          .setRotation(racer.physics.angle)
          .setScale(jumpScale)
          .setAlpha(racer.connected ? 1 : 0.45);
        if (racer.shieldRing) {
          racer.shieldRing
            .setPosition(racer.physics.x, racer.physics.y)
            .setVisible(racer.physics.shieldTimer > 0);
        }
        if (racer.nameLabel) {
          racer.nameLabel.setPosition(racer.physics.x, racer.physics.y - 34);
        }
        if (racer.physics.isDrifting) {
          this.stampSkidmark(racer);
        }
        if (emitParticlesNow && racer.physics.isNitroActive) {
          const bx = racer.physics.x - Math.cos(racer.physics.angle) * 24;
          const by = racer.physics.y - Math.sin(racer.physics.angle) * 24;
          this.nitroEmitter.emitParticleAt(bx, by, 1);
        }
        continue;
      }

      let input: CarControlInput;
      if (racer.isPlayer) {
        const accel =
          this.keysHeld.has('ArrowUp') ||
          this.keysHeld.has('KeyW') ||
          this.touchInput.accelerate;
        const brake =
          this.keysHeld.has('ArrowDown') ||
          this.keysHeld.has('KeyS') ||
          this.touchInput.brake;
        const left =
          this.keysHeld.has('ArrowLeft') ||
          this.keysHeld.has('KeyA') ||
          this.touchInput.left;
        const right =
          this.keysHeld.has('ArrowRight') ||
          this.keysHeld.has('KeyD') ||
          this.touchInput.right;
        const nitro =
          this.keysHeld.has('Space') ||
          this.keysHeld.has('ShiftLeft') ||
          this.touchInput.nitro;
        input = { accelerate: accel, brake, left, right, nitro };
      } else {
        input = computeAIControl(
          racer.physics,
          this.geometry,
          racer.sampleIdx,
          racer.laneOffset,
          this.config.aiDifficulty,
          player && !racer.isPlayer && player.raceState === 'RACING'
            ? { x: player.physics.x, y: player.physics.y }
            : undefined
        );
      }

      const projBefore = projectPointToTrack(racer.physics.x, racer.physics.y, this.geometry, racer.sampleIdx);
      racer.sampleIdx = projBefore.sampleIndex;
      const isOffRoad = projBefore.lateralDist > roadWidth * 0.5;

      racer.physics = stepCarKinematics(
        racer.physics,
        input,
        racer.stats,
        isOffRoad,
        dt
      );

      // Keep car inside outer barrier wall
      const projAfter = projectPointToTrack(racer.physics.x, racer.physics.y, this.geometry, racer.sampleIdx);
      const maxOffset = roadWidth * 0.78;
      if (projAfter.lateralDist > maxOffset) {
        const sign = projAfter.signedOffset >= 0 ? 1 : -1;
        racer.physics.x = projAfter.sample.x + projAfter.sample.nx * maxOffset * sign;
        racer.physics.y = projAfter.sample.y + projAfter.sample.ny * maxOffset * sign;
        racer.physics.vx *= 0.72;
        racer.physics.vy *= 0.72;
      }

      // Track nitro burst edge count for player objectives
      if (racer.isPlayer) {
        if (racer.physics.isNitroActive && !this.wasNitroActive) {
          this.nitroUses += 1;
          soundEngine.playNitro();
        }
        this.wasNitroActive = racer.physics.isNitroActive;
      }

      // Visual sprite sync + jump air scale
      const jumpScale =
        racer.physics.jumpTimer > 0
          ? 1 + Math.sin((racer.physics.jumpTimer / 0.65) * Math.PI) * 0.35
          : 1;
      racer.sprite
        .setPosition(racer.physics.x, racer.physics.y)
        .setRotation(racer.physics.angle)
        .setScale(jumpScale);

      if (racer.shieldRing) {
        racer.shieldRing
          .setPosition(racer.physics.x, racer.physics.y)
          .setVisible(racer.physics.shieldTimer > 0);
      }

      if (racer.nameLabel) {
        racer.nameLabel.setPosition(racer.physics.x, racer.physics.y - 34);
      }

      // Particles & pooled skidmarks
      if (racer.physics.isDrifting) {
        this.stampSkidmark(racer);
        if (emitParticlesNow) {
          this.smokeEmitter.emitParticleAt(racer.physics.x, racer.physics.y, 1);
        }
        if (racer.isPlayer && this.screechCooldown <= 0) {
          soundEngine.playScreech();
          this.screechCooldown = 0.16;
        }
      }
      if (emitParticlesNow && racer.physics.isNitroActive) {
        const bx = racer.physics.x - Math.cos(racer.physics.angle) * 24;
        const by = racer.physics.y - Math.sin(racer.physics.angle) * 24;
        this.nitroEmitter.emitParticleAt(bx, by, 1);
      }

      // Checkpoint-validated lap & progress update
      const lapStep = stepRaceLapProgress(
        {
          lap: racer.lap,
          prevTrackDist: racer.prevTrackDist,
          checkpointsCleared: racer.checkpointsCleared,
          totalProgress: racer.totalProgress,
          raceState: racer.raceState,
        },
        projAfter.trackDist,
        totalLength,
        this.config.laps
      );

      racer.lap = lapStep.nextState.lap;
      racer.prevTrackDist = lapStep.nextState.prevTrackDist;
      racer.checkpointsCleared = lapStep.nextState.checkpointsCleared;
      racer.totalProgress = lapStep.nextState.totalProgress;

      if (
        racer.isPlayer &&
        lapStep.crossedFinishForward &&
        !lapStep.justFinished &&
        racer.lap > 0 &&
        racer.lap < this.config.laps
      ) {
        this.bannerMessage = `LAP ${racer.lap + 1}/${this.config.laps}`;
        this.bannerTimer = 1.2;
      }

      if (!this.isAttract && lapStep.justFinished) {
        racer.raceState = 'FINISHED';
        racer.finished = true;
        racer.finishTimeMs = this.elapsedMs;
        racer.finishOrder = ++this.finishCount;
        racer.lap = this.config.laps;

        // Park neatly in a staggered finishing bay just past the start/finish line
        const baySampleIdx = (6 + racer.finishOrder * 2) % samples.length;
        const baySample = samples[baySampleIdx];
        const bayLateral = (racer.finishOrder % 2 === 0 ? 1 : -1) * (roadWidth * 0.42);
        racer.bayX = baySample.x + baySample.nx * bayLateral;
        racer.bayY = baySample.y + baySample.ny * bayLateral;
        racer.bayAngle = baySample.angle;

        if (racer.isPlayer) {
          this.keysHeld.clear();
          this.touchInput = { accelerate: false, brake: false, left: false, right: false, nitro: false };
          if (this.isOnline) {
            // Immediately send final finish coordinate to server for authoritative validation
            this.callbacks.onMultiplayerStateEmit?.({
              x: racer.physics.x,
              y: racer.physics.y,
              vx: racer.physics.vx,
              vy: racer.physics.vy,
              angle: racer.physics.angle,
              speed: racer.physics.speed,
              isNitroActive: false,
              isDrifting: false,
              isSpinning: false,
              jumpTimer: 0,
              shieldTimer: 0,
              seq: ++this.netSeq,
            });
            this.bannerMessage = 'FINISHED! Waiting for racers...';
            this.bannerTimer = 4.0;
            soundEngine.playVictory();
          } else {
            this.completeRace();
            return;
          }
        }
      }
    }
  }

  private resolveCarCollisions(): void {
    const minDist = 34;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < this.racers.length; i++) {
      const a = this.racers[i];
      if (a.raceState === 'FINISHED' || a.physics.jumpTimer > 0) continue;
      for (let j = i + 1; j < this.racers.length; j++) {
        const b = this.racers[j];
        if (b.raceState === 'FINISHED' || b.physics.jumpTimer > 0) continue;

        const dx = b.physics.x - a.physics.x;
        const dy = b.physics.y - a.physics.y;
        const distSq = dx * dx + dy * dy;
        if (distSq > 0 && distSq < minDistSq) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;
          a.physics.x -= nx * overlap;
          a.physics.y -= ny * overlap;
          b.physics.x += nx * overlap;
          b.physics.y += ny * overlap;

          const relVx = a.physics.vx - b.physics.vx;
          const relVy = a.physics.vy - b.physics.vy;
          const impact = relVx * nx + relVy * ny;
          if (impact > 0) {
            const impulse = impact * 0.7;
            a.physics.vx -= nx * impulse;
            a.physics.vy -= ny * impulse;
            b.physics.vx += nx * impulse;
            b.physics.vy += ny * impulse;

            if ((a.isPlayer || b.isPlayer) && !this.isAttract && impact > 90) {
              soundEngine.playCollision(impact > 210);
              this.sparkEmitter.emitParticleAt((a.physics.x + b.physics.x) / 2, (a.physics.y + b.physics.y) / 2, 10);
              this.trauma = Math.min(1, this.trauma + 0.3);
            }
          }
        }
      }
    }
  }

  private checkItemInteractions(): void {
    if (this.isAttract) return;
    const hitRangeSq = 30 * 30;

    for (const racer of this.racers) {
      if (racer.raceState === 'FINISHED' || racer.isRemote) continue;
      const rx = racer.physics.x;
      const ry = racer.physics.y;
      for (const item of this.items) {
        if (!item.active) continue;
        const dx = rx - item.sprite.x;
        const dy = ry - item.sprite.y;
        if (dx * dx + dy * dy > hitRangeSq) continue;

        if (item.kind === 'ramp') {
          if (racer.physics.jumpTimer <= 0) {
            racer.physics.jumpTimer = 0.65;
            racer.physics.vx *= 1.18;
            racer.physics.vy *= 1.18;
            if (racer.isPlayer) {
              soundEngine.playJump();
              this.bannerMessage = 'AIR BOOST!';
              this.bannerTimer = 0.8;
            }
          }
          continue;
        }

        if (item.kind === 'powerup') {
          if (!racer.isPlayer && item.type !== 'nitro') continue;
          item.active = false;
          item.sprite.setVisible(false);
          item.respawnTimer = item.type === 'coin' ? 999 : 10;

          if (item.type === 'coin') {
            this.coinsInRace += 1;
            soundEngine.playCoin();
            this.sparkEmitter.emitParticleAt(item.sprite.x, item.sprite.y, 6);
          } else if (item.type === 'nitro') {
            racer.physics.nitro = Math.min(racer.stats.nitroCapacity, racer.physics.nitro + 48);
            if (racer.isPlayer) {
              soundEngine.playPowerUp();
              this.bannerMessage = '+NITRO TANK!';
              this.bannerTimer = 0.9;
            }
          } else if (item.type === 'magnet') {
            racer.physics.magnetTimer = 8;
            soundEngine.playPowerUp();
            this.bannerMessage = 'COIN MAGNET!';
            this.bannerTimer = 1.0;
          } else if (item.type === 'shield') {
            racer.physics.shieldTimer = 9;
            soundEngine.playPowerUp();
            this.bannerMessage = 'SHIELD ACTIVE!';
            this.bannerTimer = 1.0;
          } else if (item.type === 'repair') {
            racer.physics.health = Math.min(100, racer.physics.health + 40);
            racer.physics.slowTimer = 0;
            if (racer.physics.isSpinning) {
              racer.physics.angle = racer.physics.spinTargetAngle;
              racer.physics.isSpinning = false;
              racer.physics.spinElapsed = 0;
              racer.physics.oilImmunityTimer = 2.0;
            }
            soundEngine.playPowerUp();
            this.bannerMessage = 'REPAIRED!';
            this.bannerTimer = 0.9;
          } else if (item.type === 'mystery') {
            const roll = Math.floor(Math.random() * 3);
            if (roll === 0) {
              racer.physics.nitro = racer.stats.nitroCapacity;
              this.bannerMessage = 'MYSTERY: FULL NITRO!';
            } else if (roll === 1) {
              racer.physics.shieldTimer = 9;
              this.bannerMessage = 'MYSTERY: SHIELD!';
            } else {
              this.coinsInRace += 3;
              this.bannerMessage = 'MYSTERY: +3 COINS!';
            }
            this.bannerTimer = 1.1;
            soundEngine.playPowerUp();
          }
          continue;
        }

        // Hazards (airborne cars fly cleanly over ground hazards!)
        if (item.kind === 'hazard' && racer.physics.jumpTimer <= 0) {
          if (racer.physics.shieldTimer > 0) {
            racer.physics.shieldTimer = 0;
            if (item.type === 'barrel' || item.type === 'rock_hazard') {
              item.active = false;
              item.sprite.setVisible(false);
              item.respawnTimer = item.type === 'rock_hazard' ? 6 : 8;
            }
            if (racer.isPlayer) {
              soundEngine.playCollision(false);
              this.bannerMessage = 'SHIELD BLOCKED HAZARD!';
              this.bannerTimer = 1.0;
            }
            continue;
          }

          if (item.type === 'oil') {
            if (!racer.physics.isSpinning && racer.physics.oilImmunityTimer <= 0) {
              racer.physics = triggerOilSpin(racer.physics, 0.8);
              if (racer.isPlayer) {
                this.crashesInRace += 1;
                soundEngine.playScreech();
                this.bannerMessage = 'OIL SPINOUT!';
                this.bannerTimer = 0.9;
              }
            }
          } else if (item.type === 'spikes') {
            if (racer.physics.slowTimer <= 0) {
              racer.physics.slowTimer = 1.4;
              racer.physics.health = Math.max(15, racer.physics.health - 15);
              if (racer.isPlayer) {
                this.crashesInRace += 1;
                soundEngine.playCollision(false);
                this.trauma = Math.min(1, this.trauma + 0.35);
                this.bannerMessage = 'SPIKE STRIP!';
                this.bannerTimer = 0.9;
              }
            }
          } else if (item.type === 'rock_hazard') {
            // Stone disappears and respawns after 6s, pushing any racer back 5 steps
            item.active = false;
            item.sprite.setVisible(false);
            item.respawnTimer = 6;
            this.sparkEmitter.emitParticleAt(item.sprite.x, item.sprite.y, 20);
            this.smokeEmitter.emitParticleAt(item.sprite.x, item.sprite.y, 8);

            const rewound = rewindCarAlongTrack(racer.physics, this.geometry, 5);
            racer.physics = rewound.nextState;
            racer.physics.health = Math.max(15, racer.physics.health - 18);
            racer.sampleIdx = rewound.sampleIndex;
            racer.prevTrackDist = rewound.trackDist;
            if (racer.lap < 0) {
              racer.totalProgress = rewound.trackDist - this.geometry.totalLength;
            } else if (racer.checkpointsCleared === 0 && rewound.trackDist > this.geometry.totalLength * 0.75) {
              racer.totalProgress = racer.lap * this.geometry.totalLength + (rewound.trackDist - this.geometry.totalLength);
            } else {
              racer.totalProgress = racer.lap * this.geometry.totalLength + rewound.trackDist;
            }

            racer.sprite
              .setPosition(racer.physics.x, racer.physics.y)
              .setRotation(racer.physics.angle)
              .setScale(1);
            if (racer.shieldRing) {
              racer.shieldRing.setPosition(racer.physics.x, racer.physics.y).setVisible(false);
            }
            if (racer.nameLabel) {
              racer.nameLabel.setPosition(racer.physics.x, racer.physics.y - 34);
            }

            if (racer.isPlayer) {
              this.crashesInRace += 1;
              this.hitstopTimer = 0.045;
              this.trauma = Math.min(1, this.trauma + 0.65);
              soundEngine.playCollision(true);
              this.bannerMessage = 'STONE HIT! -5 STEPS';
              this.bannerTimer = 1.1;
              if (this.isOnline) {
                this.callbacks.onMultiplayerStateEmit?.({
                  x: racer.physics.x,
                  y: racer.physics.y,
                  vx: 0,
                  vy: 0,
                  angle: racer.physics.angle,
                  speed: 0,
                  isNitroActive: false,
                  isDrifting: false,
                  isSpinning: false,
                  jumpTimer: racer.physics.jumpTimer,
                  shieldTimer: 0,
                  seq: ++this.netSeq,
                });
              }
            }
          } else {
            // Barrel & barrier
            if (item.type === 'barrel') {
              item.active = false;
              item.sprite.setVisible(false);
              item.respawnTimer = 8;
            }
            racer.physics.vx *= -0.35;
            racer.physics.vy *= -0.35;
            racer.physics.health = Math.max(15, racer.physics.health - 22);
            this.sparkEmitter.emitParticleAt(item.sprite.x, item.sprite.y, 18);
            if (racer.isPlayer) {
              this.crashesInRace += 1;
              this.hitstopTimer = 0.045;
              this.trauma = Math.min(1, this.trauma + 0.65);
              soundEngine.playCollision(true);
              this.bannerMessage = item.type === 'barrel' ? 'BOOM!' : 'CRASH!';
              this.bannerTimer = 0.9;
            }
          }
        }
      }
    }
  }

  private updateCameraShake(dt: number): void {
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
      if (this.trauma > 0) {
        const shake = this.trauma * this.trauma * 12;
        this.cameras.main.setFollowOffset(
          (Math.random() * 2 - 1) * shake,
          (Math.random() * 2 - 1) * shake
        );
        this.wasCameraShaking = true;
      } else if (this.wasCameraShaking) {
        this.cameras.main.setFollowOffset(0, 0);
        this.wasCameraShaking = false;
      }
    } else if (this.wasCameraShaking) {
      this.cameras.main.setFollowOffset(0, 0);
      this.wasCameraShaking = false;
    }
  }

  private getSortedStandings(): RacerEntity[] {
    return [...this.racers].sort((a, b) => {
      if (a.raceState === 'FINISHED' && b.raceState === 'FINISHED') {
        if (a.finishTimeMs !== b.finishTimeMs) return a.finishTimeMs - b.finishTimeMs;
        return a.finishOrder - b.finishOrder;
      }
      if (a.raceState === 'FINISHED') return -1;
      if (b.raceState === 'FINISHED') return 1;
      return b.totalProgress - a.totalProgress;
    });
  }

  private emitHudSnapshot(): void {
    const player = this.racers.find((r) => r.isPlayer);
    if (!player) return;

    const sorted = this.getSortedStandings();
    const pos = this.isOnline && player.position > 0 ? player.position : sorted.findIndex((r) => r.isPlayer) + 1;

    let countdownText = '';
    if (!this.raceStarted) {
      if (this.isOnline) {
        countdownText =
          this.countdownTimer > 2.0 ? '3' : this.countdownTimer > 1.0 ? '2' : '1';
      } else {
        countdownText =
          this.countdownTimer > 1.4 ? '3' : this.countdownTimer > 0.7 ? '2' : '1';
      }
    } else if (this.bannerTimer > 0 && this.bannerMessage === 'GO!') {
      countdownText = 'GO!';
    }

    this.callbacks.onHudUpdate({
      countdownText,
      position: pos,
      totalRacers: this.racers.length,
      lap: Math.max(1, Math.min(this.config.laps, this.isOnline ? player.lap + 1 : player.lap + 1)),
      totalLaps: this.config.laps,
      elapsedMs: this.elapsedMs,
      speedKmh: Math.round(player.physics.speed * 0.44),
      nitro: Math.round((player.physics.nitro / player.stats.nitroCapacity) * 100),
      nitroUses: this.nitroUses,
      health: Math.round(player.physics.health),
      coinsInRace: this.coinsInRace,
      crashesInRace: this.crashesInRace,
      activeShieldMs: Math.round(player.physics.shieldTimer * 1000),
      activeMagnetMs: Math.round(player.physics.magnetTimer * 1000),
      bannerMessage: this.bannerMessage,
      localFinished: player.raceState === 'FINISHED',
      racerStatuses: sorted.map((r, i) => ({
        id: r.id,
        name: r.name,
        position: i + 1,
        lap: Math.max(1, Math.min(this.config.laps, r.raceState === 'FINISHED' ? this.config.laps : r.lap + 1)),
        finished: r.raceState === 'FINISHED',
        isPlayer: r.isPlayer,
        connected: r.connected,
        color: r.color,
      })),
      minimapPoints: this.racers.map((r) => ({
        x: r.physics.x / WORLD_W,
        y: r.physics.y / WORLD_H,
        isPlayer: r.isPlayer,
        color: r.color,
      })),
    });
  }

  private settleRemainingAiRacers(): void {
    const { roadWidth, totalLength, samples } = this.geometry;
    const stepDt = 0.04;
    let simElapsedMs = this.elapsedMs;

    for (let step = 0; step < 2500; step++) {
      const activeAi = this.racers.filter((r) => !r.isPlayer && r.raceState === 'RACING');
      if (activeAi.length === 0) break;

      simElapsedMs += stepDt * 1000;
      for (const racer of activeAi) {
        const input = computeAIControl(
          racer.physics,
          this.geometry,
          racer.sampleIdx,
          racer.laneOffset,
          this.config.aiDifficulty
        );

        const projBefore = projectPointToTrack(racer.physics.x, racer.physics.y, this.geometry, racer.sampleIdx);
        racer.sampleIdx = projBefore.sampleIndex;
        const isOffRoad = projBefore.lateralDist > roadWidth * 0.5;
        racer.physics = stepCarKinematics(racer.physics, input, racer.stats, isOffRoad, stepDt);

        const projAfter = projectPointToTrack(racer.physics.x, racer.physics.y, this.geometry, racer.sampleIdx);
        const maxOffset = roadWidth * 0.78;
        if (projAfter.lateralDist > maxOffset) {
          const sign = projAfter.signedOffset >= 0 ? 1 : -1;
          racer.physics.x = projAfter.sample.x + projAfter.sample.nx * maxOffset * sign;
          racer.physics.y = projAfter.sample.y + projAfter.sample.ny * maxOffset * sign;
          racer.physics.vx *= 0.72;
          racer.physics.vy *= 0.72;
        }

        const lapStep = stepRaceLapProgress(
          {
            lap: racer.lap,
            prevTrackDist: racer.prevTrackDist,
            checkpointsCleared: racer.checkpointsCleared,
            totalProgress: racer.totalProgress,
            raceState: racer.raceState,
          },
          projAfter.trackDist,
          totalLength,
          this.config.laps
        );
        racer.lap = lapStep.nextState.lap;
        racer.prevTrackDist = lapStep.nextState.prevTrackDist;
        racer.checkpointsCleared = lapStep.nextState.checkpointsCleared;
        racer.totalProgress = lapStep.nextState.totalProgress;

        if (lapStep.justFinished) {
          racer.raceState = 'FINISHED';
          racer.finished = true;
          racer.finishTimeMs = simElapsedMs;
          racer.finishOrder = ++this.finishCount;
          racer.lap = this.config.laps;

          const baySampleIdx = (6 + racer.finishOrder * 2) % samples.length;
          const baySample = samples[baySampleIdx];
          const bayLateral = (racer.finishOrder % 2 === 0 ? 1 : -1) * (roadWidth * 0.42);
          racer.bayX = baySample.x + baySample.nx * bayLateral;
          racer.bayY = baySample.y + baySample.ny * bayLateral;
          racer.bayAngle = baySample.angle;
          racer.sprite.setPosition(racer.bayX, racer.bayY).setRotation(racer.bayAngle);
        }
      }
    }

    // Safety guarantee: ensure every racer is marked FINISHED at target lap count
    const totalTrackLen = totalLength * this.config.laps;
    for (const racer of this.racers) {
      if (racer.raceState !== 'FINISHED') {
        const remaining = Math.max(150, totalTrackLen - racer.totalProgress);
        racer.finishTimeMs =
          simElapsedMs + (remaining / Math.max(220, racer.stats.maxSpeed * 0.85)) * 1000;
        racer.raceState = 'FINISHED';
        racer.finished = true;
        racer.finishOrder = ++this.finishCount;
        racer.lap = this.config.laps;
      }
    }
  }

  private completeRace(): void {
    this.raceFinished = true;
    soundEngine.stopEngine();
    soundEngine.stopMusic();

    this.settleRemainingAiRacers();

    const sorted = this.getSortedStandings();
    const playerPos = sorted.findIndex((r) => r.isPlayer) + 1;
    const bossIdx = sorted.findIndex((r) => r.isBoss);
    const bossPos = bossIdx >= 0 ? bossIdx + 1 : undefined;

    const evalRes = evaluateRaceOutcome({
      config: this.config,
      playerPosition: playerPos,
      totalRacers: sorted.length,
      elapsedMs: this.elapsedMs,
      coinsInRace: this.coinsInRace,
      crashesInRace: this.crashesInRace,
      nitroUses: this.nitroUses,
      bossPosition: bossPos,
    });

    if (evalRes.won) {
      soundEngine.playVictory();
    } else {
      soundEngine.playDefeat();
    }

    const standings = sorted.map((r, idx) => ({
      id: r.id,
      name: r.name,
      carName: r.carName,
      isPlayer: r.isPlayer,
      position: idx + 1,
      timeMs: r.finishTimeMs,
      color: r.color,
    }));

    const prevBest = this.saveData?.bestTimesMs[this.config.trackId];
    const newRecord = !prevBest || this.elapsedMs < prevBest;

    this.callbacks.onRaceFinish({
      config: this.config,
      won: evalRes.won,
      objectiveMet: evalRes.objectiveMet,
      objectiveReason: evalRes.objectiveReason,
      winnerName: standings[0]?.name ?? 'You',
      winnerCarName: standings[0]?.carName,
      position: playerPos,
      totalRacers: sorted.length,
      elapsedMs: this.elapsedMs,
      coinsEarned: evalRes.coinsEarned,
      firstPlaceBonus: evalRes.firstPlaceBonus,
      trophyEarned:
        evalRes.won && this.config.objective?.type === 'beat_boss'
          ? `${this.track.name} Cup`
          : null,
      newRecord,
      standings,
    });
  }
}
