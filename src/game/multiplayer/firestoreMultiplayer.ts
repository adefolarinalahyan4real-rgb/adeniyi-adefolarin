import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../../firebase/firebase';
import { CARS } from '../data/cars';
import { TRACKS } from '../data/tracks';
import {
  buildTrackGeometry,
  projectPointToTrack,
  stepRaceLapProgress,
  type LapTrackingState,
  type TrackGeometry,
} from '../logic/physics';
import type { CarSkinId, TrackThemeId } from '../types';
import { type PlayerRole, sanitizeRole } from '../../shared/roles';
import {
  type ClientCarSyncPayload,
  type LeaderboardEntry,
  MULTIPLAYER_COUNTDOWN_MS,
  MULTIPLAYER_FINISH_GRACE_MS,
  type MultiplayerRaceResultView,
  type MultiplayerStandingRow,
  type PublicRoomSummary,
  type RaceSnapshotMessage,
  type RoomPlayerView,
  type RoomSettings,
  type RoomStateView,
  type RoomStatus,
  sanitizeAvatarId,
  sanitizeHexColor,
  sanitizePlayerId,
  sanitizePlayerName,
  sanitizeRoomCode,
  type ServerRacerSnapshot,
  type SocketResponse,
} from '../../shared/multiplayer';
import type { ClientProfilePayload, ConnectionStatus, MultiplayerEvents } from './socketClient';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const VALID_SKINS = new Set<CarSkinId>([
  'solid',
  'racing_stripes',
  'flames',
  'carbon',
  'neon_grid',
  'gold_chrome',
]);
const CAR_WRITE_THROTTLE_MS = 180;
const POINTS_BY_POS = [25, 18, 15, 12, 10, 8, 6, 4];

interface FirestoreMpRoomDoc {
  code: string;
  hostUid: string;
  hostPlayerId: string;
  hostName: string;
  trackId: string;
  laps: number;
  maxPlayers: number;
  isPublic: boolean;
  status: RoomStatus;
  playerCount: number;
  raceStartAtMs: number | null;
  firstFinishAtMs: number | null;
  raceEndsAtMs: number | null;
  results: MultiplayerRaceResultView | null;
  createdAt?: { toMillis?: () => number } | number;
  updatedAt?: { toMillis?: () => number } | number;
}

interface FirestoreMpPlayerDoc {
  roomCode: string;
  playerId: string;
  ownerUid: string;
  displayName: string;
  avatarId: string;
  avatarColor: string;
  carId: string;
  carName: string;
  carColor: string;
  carSkin: CarSkinId;
  ready: boolean;
  connected: boolean;
  gridIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  isNitroActive: boolean;
  isDrifting: boolean;
  isSpinning: boolean;
  jumpTimer: number;
  shieldTimer: number;
  lap: number;
  checkpointsCleared: number;
  totalProgress: number;
  position: number;
  raceState: 'RACING' | 'FINISHED';
  finishTimeMs: number;
  finishOrder: number;
  lastSeq: number;
  role?: PlayerRole;
  nameTagColor?: string;
  createdAt?: { toMillis?: () => number } | number;
  updatedAt?: { toMillis?: () => number } | number;
}

interface FirestoreLeaderboardDoc {
  playerId: string;
  ownerUid: string;
  isPublic: boolean;
  displayName: string;
  avatarId: string;
  avatarColor: string;
  lastCarName: string;
  wins: number;
  races: number;
  podiums: number;
  bestFinish: number;
  points: number;
  role?: PlayerRole;
  nameTagColor?: string;
  createdAt?: { toMillis?: () => number } | number;
  updatedAt?: { toMillis?: () => number } | number;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function toMillis(val: { toMillis?: () => number } | number | undefined): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && typeof val.toMillis === 'function') return val.toMillis();
  return Date.now();
}

function getValidTrack(trackId: unknown) {
  return TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
}

function getValidCar(carId: unknown) {
  return CARS.find((c) => c.id === carId) ?? CARS[0];
}

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

function sanitizeSkin(raw: unknown): CarSkinId {
  return typeof raw === 'string' && VALID_SKINS.has(raw as CarSkinId) ? (raw as CarSkinId) : 'solid';
}

function sanitizeProfile(profile: ClientProfilePayload): {
  playerId: string;
  displayName: string;
  avatarId: string;
  avatarColor: string;
  carId: string;
  carName: string;
  carColor: string;
  carSkin: CarSkinId;
  role: PlayerRole;
  nameTagColor: string;
} {
  const car = getValidCar(profile.carId);
  const nameRes = sanitizePlayerName(profile.displayName);
  const safeName = nameRes.valid && nameRes.name.length >= 2 ? nameRes.name : 'Racer';
  const safePlayerId = sanitizePlayerId(profile.playerId) ?? `usr_${Date.now().toString(36)}`;
  return {
    playerId: safePlayerId,
    displayName: safeName,
    avatarId: sanitizeAvatarId(profile.avatarId),
    avatarColor: sanitizeHexColor(profile.avatarColor, '#0EA5E9'),
    carId: car.id,
    carName: car.name.slice(0, 64),
    carColor: sanitizeHexColor(profile.carColor, car.defaultColor),
    carSkin: sanitizeSkin(profile.carSkin),
    role: sanitizeRole(profile.role),
    nameTagColor: sanitizeHexColor(profile.nameTagColor, '#F8FAFC'),
  };
}

function sanitizeSettings(raw?: Partial<RoomSettings>): RoomSettings {
  const track = getValidTrack(raw?.trackId);
  const laps = [1, 2, 3, 5].includes(Number(raw?.laps)) ? Number(raw?.laps) : 2;
  const maxPlayers = Math.round(clamp(Number(raw?.maxPlayers ?? 8), 2, 8));
  const isPublic = raw?.isPublic !== false;
  return {
    trackId: track.id,
    laps,
    maxPlayers,
    isPublic,
  };
}

function formatFirestoreError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    return 'Please sign in with a verified Google account to use online multiplayer.';
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return 'Could not reach cloud multiplayer. Check your internet connection and try again.';
  }
  if (lower.includes('failed-precondition') || lower.includes('index')) {
    return 'Cloud multiplayer query is still warming up. Please try again shortly.';
  }
  return raw || 'Cloud multiplayer request failed. Please try again.';
}

export class FirestoreMultiplayerClient {
  private listeners = new Set<MultiplayerEvents>();
  private status: ConnectionStatus = 'disconnected';
  private lastError: string | null = null;
  private latestProfile: ClientProfilePayload | null = null;
  private activeRoomCode: string | null = null;
  private latestRoomDoc: FirestoreMpRoomDoc | null = null;
  private latestPlayersMap = new Map<string, FirestoreMpPlayerDoc>();
  private geometryCache = new Map<TrackThemeId, TrackGeometry>();

  private authUnsub: Unsubscribe | null = null;
  private publicRoomsUnsub: Unsubscribe | null = null;
  private roomUnsub: Unsubscribe | null = null;
  private playersUnsub: Unsubscribe | null = null;

  private countdownTimer: number | null = null;
  private finishTimer: number | null = null;
  private startedRaceKey: string | null = null;
  private reportedResultsKey: string | null = null;
  private recordedLeaderboardKey: string | null = null;
  private takeoverInFlight = false;
  private finalizingInFlight = false;

  private localLapState: LapTrackingState | null = null;
  private localLapRaceKey: string | null = null;
  private lastCarWriteAt = 0;
  private lastSentSeq = -1;
  private lastSentKey = '';
  private active = false;

  private getGeometry(trackId: TrackThemeId): TrackGeometry {
    let geom = this.geometryCache.get(trackId);
    if (!geom) {
      const track = getValidTrack(trackId);
      geom = buildTrackGeometry(track.waypoints, track.roadWidth);
      this.geometryCache.set(trackId, geom);
    }
    return geom;
  }

  private getGridSpawn(trackId: TrackThemeId, gridIndex: number) {
    const geometry = this.getGeometry(trackId);
    const n = geometry.samples.length;
    const row = Math.floor(gridIndex / 2);
    const col = gridIndex % 2 === 0 ? -1 : 1;
    const sampleIdx = (n - 6 - row * 4 + n) % n;
    const s = geometry.samples[sampleIdx];
    const lateral = col * (geometry.roadWidth * 0.18);
    return {
      geometry,
      x: clamp(s.x + s.nx * lateral, 0, 3000),
      y: clamp(s.y + s.ny * lateral, 0, 2500),
      angle: clamp(s.angle, -1000, 1000),
      distFromStart: s.distFromStart,
      totalProgress: clamp(s.distFromStart - geometry.totalLength, -100000, 1000000),
    };
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public getLastRoomCode(): string | null {
    return this.activeRoomCode;
  }

  public subscribe(listener: MultiplayerEvents): () => void {
    this.listeners.add(listener);
    if (this.active) {
      listener.onStatusChange?.(this.status);
      listener.onErrorChange?.(this.lastError);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(next: ConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    for (const l of this.listeners) {
      l.onStatusChange?.(next);
    }
  }

  private setLastError(err: string | null): void {
    if (this.lastError === err) return;
    this.lastError = err;
    for (const l of this.listeners) {
      l.onErrorChange?.(err);
    }
  }

  private getVerifiedUser(): User | null {
    const user = auth.currentUser;
    if (user && user.emailVerified) return user;
    return null;
  }

  private requireVerifiedUser(): { user: User | null; error?: string } {
    const user = this.getVerifiedUser();
    if (!user) {
      return {
        user: null,
        error: 'Please sign in with Google to create or join online rooms.',
      };
    }
    return { user };
  }

  public activate(profile: ClientProfilePayload): void {
    this.active = true;
    this.latestProfile = profile;
    if (!this.authUnsub) {
      this.authUnsub = onAuthStateChanged(auth, (user) => {
        if (!this.active) return;
        if (user && user.emailVerified) {
          this.setStatus('connected');
          this.setLastError(null);
          this.startPublicRoomsListener();
        } else {
          this.stopPublicRoomsListener();
          this.setStatus('disconnected');
          this.setLastError('Sign in with Google to create or join online rooms.');
          for (const l of this.listeners) l.onPublicRooms?.([]);
        }
      });
    }

    const user = this.getVerifiedUser();
    if (user) {
      this.setStatus('connected');
      this.setLastError(null);
      this.startPublicRoomsListener();
    } else {
      this.setStatus('disconnected');
      this.setLastError('Sign in with Google to create or join online rooms.');
    }
  }

  public disconnect(): void {
    this.active = false;
    this.clearTimers();
    this.stopRoomListeners();
    this.stopPublicRoomsListener();
    this.authUnsub?.();
    this.authUnsub = null;
    this.activeRoomCode = null;
    this.latestRoomDoc = null;
    this.latestPlayersMap.clear();
    this.setStatus('disconnected');
    this.setLastError(null);
  }

  private clearTimers(): void {
    if (this.countdownTimer !== null) {
      window.clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
    if (this.finishTimer !== null) {
      window.clearTimeout(this.finishTimer);
      this.finishTimer = null;
    }
  }

  private stopPublicRoomsListener(): void {
    this.publicRoomsUnsub?.();
    this.publicRoomsUnsub = null;
  }

  private stopRoomListeners(): void {
    this.roomUnsub?.();
    this.roomUnsub = null;
    this.playersUnsub?.();
    this.playersUnsub = null;
    this.clearTimers();
  }

  private startPublicRoomsListener(): void {
    if (this.publicRoomsUnsub || !this.getVerifiedUser()) return;
    const q = query(
      collection(db, 'mpRooms'),
      where('isPublic', '==', true),
      where('status', '==', 'waiting'),
      limit(25)
    );
    this.publicRoomsUnsub = onSnapshot(
      q,
      (snap) => {
        const summaries: PublicRoomSummary[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as FirestoreMpRoomDoc;
          summaries.push({
            code: data.code,
            hostName: data.hostName,
            trackId: getValidTrack(data.trackId).id,
            laps: data.laps,
            playerCount: data.playerCount,
            maxPlayers: data.maxPlayers,
            status: data.status,
          });
        });
        for (const l of this.listeners) l.onPublicRooms?.(summaries);
      },
      (err) => {
        this.setLastError(formatFirestoreError(err));
      }
    );
  }

  private buildRoomStateView(
    roomDoc: FirestoreMpRoomDoc,
    playersMap: Map<string, FirestoreMpPlayerDoc>
  ): RoomStateView {
    const players: RoomPlayerView[] = Array.from(playersMap.values())
      .sort((a, b) => a.gridIndex - b.gridIndex)
      .map((p) => ({
        playerId: p.playerId,
        displayName: p.displayName,
        avatarId: p.avatarId,
        avatarColor: p.avatarColor,
        carId: p.carId,
        carName: p.carName,
        carColor: p.carColor,
        carSkin: p.carSkin,
        isHost: p.playerId === roomDoc.hostPlayerId,
        ready: p.ready,
        connected: p.connected,
        gridIndex: p.gridIndex,
        lap: Math.max(0, p.lap),
        position: p.position,
        raceState: p.raceState,
        finishTimeMs: p.finishTimeMs,
        finishOrder: p.finishOrder,
        disconnectedAt: null,
        role: sanitizeRole(p.role),
        nameTagColor: p.nameTagColor,
      }));

    return {
      code: roomDoc.code,
      hostPlayerId: roomDoc.hostPlayerId,
      status: roomDoc.status,
      settings: {
        trackId: getValidTrack(roomDoc.trackId).id,
        laps: roomDoc.laps,
        maxPlayers: roomDoc.maxPlayers,
        isPublic: roomDoc.isPublic,
      },
      players,
      raceStartAt: roomDoc.raceStartAtMs ?? null,
      firstFinishAt: roomDoc.firstFinishAtMs ?? null,
      raceEndsAt: roomDoc.raceEndsAtMs ?? null,
      results: roomDoc.results ?? null,
      createdAt: toMillis(roomDoc.createdAt),
    };
  }

  private buildStandings(
    roomDoc: FirestoreMpRoomDoc,
    players: FirestoreMpPlayerDoc[]
  ): MultiplayerStandingRow[] {
    const sorted = this.sortPlayersByRaceRank(players);
    return sorted.slice(0, 8).map((p, idx) => ({
      playerId: p.playerId,
      displayName: p.displayName,
      avatarId: p.avatarId,
      avatarColor: p.avatarColor,
      carId: p.carId,
      carName: p.carName,
      carColor: p.carColor,
      position: idx + 1,
      finishTimeMs: p.finishTimeMs,
      completedLaps: Math.max(0, Math.min(roomDoc.laps, p.lap)),
      totalLaps: roomDoc.laps,
      finished: p.raceState === 'FINISHED',
      connected: p.connected,
      role: sanitizeRole(p.role),
      nameTagColor: p.nameTagColor,
    }));
  }

  private sortPlayersByRaceRank(players: FirestoreMpPlayerDoc[]): FirestoreMpPlayerDoc[] {
    return [...players].sort((a, b) => {
      if (a.raceState === 'FINISHED' && b.raceState === 'FINISHED') {
        if (a.finishTimeMs !== b.finishTimeMs) return a.finishTimeMs - b.finishTimeMs;
        return a.finishOrder - b.finishOrder;
      }
      if (a.raceState === 'FINISHED') return -1;
      if (b.raceState === 'FINISHED') return 1;
      if (b.totalProgress !== a.totalProgress) return b.totalProgress - a.totalProgress;
      return a.gridIndex - b.gridIndex;
    });
  }

  private emitRoomDerivedState(): void {
    const roomDoc = this.latestRoomDoc;
    if (!roomDoc) return;

    const view = this.buildRoomStateView(roomDoc, this.latestPlayersMap);
    for (const l of this.listeners) l.onRoomState?.(view);

    const players = Array.from(this.latestPlayersMap.values());
    const localPlayerId = this.latestProfile?.playerId;
    const isHost = Boolean(localPlayerId && roomDoc.hostPlayerId === localPlayerId);

    // Handle abandoned host takeover
    if (
      localPlayerId &&
      players.length > 0 &&
      !this.latestPlayersMap.has(roomDoc.hostPlayerId) &&
      !this.takeoverInFlight
    ) {
      const sortedByGrid = [...players].sort((a, b) => a.gridIndex - b.gridIndex);
      if (sortedByGrid[0]?.playerId === localPlayerId) {
        void this.attemptHostTakeover(roomDoc.code, sortedByGrid[0], players.length);
      }
    }

    // Handle countdown launch
    if (roomDoc.status === 'countdown' && roomDoc.raceStartAtMs) {
      const raceKey = `${roomDoc.code}:${roomDoc.raceStartAtMs}`;
      if (this.startedRaceKey !== raceKey) {
        this.startedRaceKey = raceKey;
        this.localLapState = null;
        this.localLapRaceKey = null;
        this.lastSentSeq = -1;
        this.lastSentKey = '';
        this.lastCarWriteAt = 0;
        for (const l of this.listeners) {
          l.onRaceCountdown?.({ room: view, serverTime: Date.now() });
        }
      }

      if (isHost && this.countdownTimer === null) {
        const delay = Math.max(50, roomDoc.raceStartAtMs - Date.now() + 80);
        this.countdownTimer = window.setTimeout(() => {
          this.countdownTimer = null;
          if (this.latestRoomDoc?.code === roomDoc.code && this.latestRoomDoc.status === 'countdown') {
            void updateDoc(doc(db, 'mpRooms', roomDoc.code), {
              status: 'racing',
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }, delay);
      }
    }

    // Handle live snapshot & race finish tracking
    if (roomDoc.status === 'racing' || roomDoc.status === 'countdown') {
      const ranked = this.sortPlayersByRaceRank(players);
      const racers: ServerRacerSnapshot[] = ranked.map((p, idx) => ({
        playerId: p.playerId,
        displayName: p.displayName,
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        angle: p.angle,
        speed: p.speed,
        isNitroActive: p.isNitroActive,
        isDrifting: p.isDrifting,
        isSpinning: p.isSpinning,
        jumpTimer: p.jumpTimer,
        shieldTimer: p.shieldTimer,
        lap: Math.max(0, p.lap),
        checkpointsCleared: Math.round(clamp(p.checkpointsCleared, 0, 3)) as 0 | 1 | 2 | 3,
        totalProgress: p.totalProgress,
        position: idx + 1,
        raceState: p.raceState,
        finishTimeMs: p.finishTimeMs,
        finishOrder: p.finishOrder,
        connected: p.connected,
        role: sanitizeRole(p.role),
        nameTagColor: p.nameTagColor,
      }));

      const snapshot: RaceSnapshotMessage = {
        roomCode: roomDoc.code,
        serverTime: Date.now(),
        elapsedMs: roomDoc.raceStartAtMs ? Math.max(0, Date.now() - roomDoc.raceStartAtMs) : 0,
        racers,
      };
      for (const l of this.listeners) l.onRaceSnapshot?.(snapshot);

      if (roomDoc.status === 'racing' && players.length > 0 && !this.finalizingInFlight) {
        const finishedPlayers = ranked.filter((p) => p.raceState === 'FINISHED');
        const allFinished = finishedPlayers.length >= ranked.length;
        const graceExpired =
          roomDoc.raceEndsAtMs !== null && Date.now() >= roomDoc.raceEndsAtMs;

        if (finishedPlayers.length > 0 && roomDoc.firstFinishAtMs === null) {
          const nowMs = Date.now();
          void this.recordFirstFinishWindow(roomDoc.code, nowMs);
        } else if (allFinished || graceExpired) {
          void this.finalizeRaceResults(roomDoc, ranked);
        } else if (roomDoc.raceEndsAtMs !== null && this.finishTimer === null) {
          const waitMs = Math.max(100, roomDoc.raceEndsAtMs - Date.now() + 100);
          this.finishTimer = window.setTimeout(() => {
            this.finishTimer = null;
            if (this.latestRoomDoc?.code === roomDoc.code && this.latestRoomDoc.status === 'racing') {
              const latestRanked = this.sortPlayersByRaceRank(
                Array.from(this.latestPlayersMap.values())
              );
              void this.finalizeRaceResults(this.latestRoomDoc, latestRanked);
            }
          }, waitMs);
        }
      }
    }

    // Emit finalized results once & update own leaderboard entry
    if (roomDoc.status === 'finished' && roomDoc.results) {
      this.clearTimers();
      const resKey = `${roomDoc.results.roomCode}:${roomDoc.results.finishedAt}`;
      if (this.reportedResultsKey !== resKey) {
        this.reportedResultsKey = resKey;
        for (const l of this.listeners) l.onRaceResults?.(roomDoc.results);
      }
      if (this.recordedLeaderboardKey !== resKey) {
        this.recordedLeaderboardKey = resKey;
        void this.recordOwnLeaderboardEntry(roomDoc.results);
      }
    }
  }

  private async attemptHostTakeover(
    roomCode: string,
    newHost: FirestoreMpPlayerDoc,
    playerCount: number
  ): Promise<void> {
    const user = this.getVerifiedUser();
    if (!user) return;
    this.takeoverInFlight = true;
    try {
      await updateDoc(doc(db, 'mpRooms', roomCode), {
        hostUid: user.uid,
        hostPlayerId: newHost.playerId,
        hostName: newHost.displayName,
        playerCount: Math.max(1, Math.min(8, playerCount)),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Another client may have taken over first
    } finally {
      this.takeoverInFlight = false;
    }
  }

  private async recordFirstFinishWindow(roomCode: string, nowMs: number): Promise<void> {
    this.finalizingInFlight = true;
    try {
      await updateDoc(doc(db, 'mpRooms', roomCode), {
        firstFinishAtMs: nowMs,
        raceEndsAtMs: nowMs + MULTIPLAYER_FINISH_GRACE_MS,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Another client may have recorded it already
    } finally {
      this.finalizingInFlight = false;
    }
  }

  private async finalizeRaceResults(
    roomDoc: FirestoreMpRoomDoc,
    rankedPlayers: FirestoreMpPlayerDoc[]
  ): Promise<void> {
    if (this.finalizingInFlight || roomDoc.status !== 'racing') return;
    this.finalizingInFlight = true;
    try {
      const standings = this.buildStandings(roomDoc, rankedPlayers);
      const winner = standings[0];
      if (!winner) return;
      const nowMs = Date.now();
      const results: MultiplayerRaceResultView = {
        roomCode: roomDoc.code,
        trackId: getValidTrack(roomDoc.trackId).id,
        laps: roomDoc.laps,
        finishedAt: nowMs,
        winnerPlayerId: winner.playerId,
        winnerName: winner.displayName,
        winnerCarName: winner.carName,
        standings,
      };
      await updateDoc(doc(db, 'mpRooms', roomDoc.code), {
        status: 'finished',
        firstFinishAtMs: roomDoc.firstFinishAtMs ?? nowMs,
        raceEndsAtMs: roomDoc.raceEndsAtMs ?? nowMs,
        results,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Another racer may have finalized simultaneously
    } finally {
      this.finalizingInFlight = false;
    }
  }

  private async recordOwnLeaderboardEntry(results: MultiplayerRaceResultView): Promise<void> {
    const user = this.getVerifiedUser();
    const profile = this.latestProfile ? sanitizeProfile(this.latestProfile) : null;
    if (!user || !profile) return;

    const myRow = results.standings.find((s) => s.playerId === profile.playerId);
    if (!myRow) return;

    const ref = doc(db, 'mpLeaderboard', profile.playerId);
    try {
      const existing = await getDoc(ref);
      const won = myRow.finished && results.winnerPlayerId === profile.playerId;
      const podium = myRow.finished && myRow.position <= 3;
      const earnedPts = myRow.finished ? (POINTS_BY_POS[myRow.position - 1] ?? 2) : 0;

      if (!existing.exists()) {
        await setDoc(ref, {
          playerId: profile.playerId,
          ownerUid: user.uid,
          isPublic: true,
          displayName: profile.displayName,
          avatarId: profile.avatarId,
          avatarColor: profile.avatarColor,
          lastCarName: myRow.carName.slice(0, 64),
          wins: won ? 1 : 0,
          races: 1,
          podiums: podium ? 1 : 0,
          bestFinish: Math.round(clamp(myRow.position, 1, 8)),
          points: earnedPts,
          role: profile.role,
          nameTagColor: profile.nameTagColor,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = existing.data() as FirestoreLeaderboardDoc;
        if (data.ownerUid !== user.uid) return;
        await updateDoc(ref, {
          displayName: profile.displayName,
          avatarId: profile.avatarId,
          avatarColor: profile.avatarColor,
          lastCarName: myRow.carName.slice(0, 64),
          wins: Math.min(100000, (data.wins ?? 0) + (won ? 1 : 0)),
          races: Math.min(100000, (data.races ?? 0) + 1),
          podiums: Math.min(100000, (data.podiums ?? 0) + (podium ? 1 : 0)),
          bestFinish: Math.round(clamp(Math.min(data.bestFinish ?? 8, myRow.position), 1, 8)),
          points: Math.min(10000000, (data.points ?? 0) + earnedPts),
          role: profile.role,
          nameTagColor: profile.nameTagColor,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal: leaderboard update failure should not interrupt results screen
    }
  }

  private attachRoomListeners(roomCode: string): void {
    this.stopRoomListeners();
    this.activeRoomCode = roomCode;

    this.roomUnsub = onSnapshot(
      doc(db, 'mpRooms', roomCode),
      (snap) => {
        if (!snap.exists()) {
          this.stopRoomListeners();
          this.activeRoomCode = null;
          this.latestRoomDoc = null;
          this.latestPlayersMap.clear();
          return;
        }
        this.latestRoomDoc = snap.data() as FirestoreMpRoomDoc;
        this.emitRoomDerivedState();
      },
      (err) => {
        this.setLastError(formatFirestoreError(err));
      }
    );

    const playersQuery = query(
      collection(db, 'mpRooms', roomCode, 'players'),
      where('roomCode', '==', roomCode),
      limit(8)
    );
    this.playersUnsub = onSnapshot(
      playersQuery,
      (snap) => {
        const nextMap = new Map<string, FirestoreMpPlayerDoc>();
        snap.forEach((docSnap) => {
          const data = docSnap.data() as FirestoreMpPlayerDoc;
          nextMap.set(data.playerId, data);
        });
        this.latestPlayersMap = nextMap;
        this.emitRoomDerivedState();
      },
      (err) => {
        this.setLastError(formatFirestoreError(err));
      }
    );
  }

  public async updateProfile(profile: ClientProfilePayload): Promise<void> {
    this.latestProfile = profile;
    const user = this.getVerifiedUser();
    if (!user || !this.activeRoomCode) return;

    const clean = sanitizeProfile(profile);
    try {
      await updateDoc(doc(db, 'mpRooms', this.activeRoomCode, 'players', clean.playerId), {
        displayName: clean.displayName,
        avatarId: clean.avatarId,
        avatarColor: clean.avatarColor,
        carId: clean.carId,
        carName: clean.carName,
        carColor: clean.carColor,
        carSkin: clean.carSkin,
        role: clean.role,
        nameTagColor: clean.nameTagColor,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Seat may not exist yet or race may have changed
    }
  }

  public async fetchPublicRooms(): Promise<SocketResponse<PublicRoomSummary[]>> {
    const authCheck = this.requireVerifiedUser();
    if (!authCheck.user) {
      return { ok: false, error: authCheck.error };
    }
    try {
      const q = query(
        collection(db, 'mpRooms'),
        where('isPublic', '==', true),
        where('status', '==', 'waiting'),
        limit(25)
      );
      const snap = await getDocs(q);
      const summaries: PublicRoomSummary[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as FirestoreMpRoomDoc;
        summaries.push({
          code: data.code,
          hostName: data.hostName,
          trackId: getValidTrack(data.trackId).id,
          laps: data.laps,
          playerCount: data.playerCount,
          maxPlayers: data.maxPlayers,
          status: data.status,
        });
      });
      for (const l of this.listeners) l.onPublicRooms?.(summaries);
      return { ok: true, data: summaries };
    } catch (err) {
      return { ok: false, error: formatFirestoreError(err) };
    }
  }

  public async fetchLeaderboard(): Promise<SocketResponse<LeaderboardEntry[]>> {
    const authCheck = this.requireVerifiedUser();
    if (!authCheck.user) {
      return { ok: false, error: authCheck.error };
    }
    try {
      const q = query(
        collection(db, 'mpLeaderboard'),
        where('isPublic', '==', true),
        limit(50)
      );
      const snap = await getDocs(q);
      const entries: LeaderboardEntry[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as FirestoreLeaderboardDoc;
        entries.push({
          playerId: data.playerId,
          displayName: data.displayName,
          avatarId: data.avatarId,
          avatarColor: data.avatarColor,
          lastCarName: data.lastCarName,
          wins: data.wins,
          races: data.races,
          podiums: data.podiums,
          bestFinish: data.bestFinish,
          points: data.points,
          updatedAt: toMillis(data.updatedAt),
          role: sanitizeRole(data.role),
          nameTagColor: data.nameTagColor,
        });
      });
      entries.sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return a.bestFinish - b.bestFinish;
      });
      for (const l of this.listeners) l.onLeaderboardUpdated?.(entries);
      return { ok: true, data: entries };
    } catch (err) {
      return { ok: false, error: formatFirestoreError(err) };
    }
  }

  public async createRoom(
    profile: ClientProfilePayload,
    rawSettings: Partial<RoomSettings>
  ): Promise<SocketResponse<RoomStateView>> {
    this.latestProfile = profile;
    const authCheck = this.requireVerifiedUser();
    if (!authCheck.user) {
      return { ok: false, error: authCheck.error };
    }
    const user = authCheck.user;
    const clean = sanitizeProfile(profile);
    const settings = sanitizeSettings(rawSettings);

    try {
      if (this.activeRoomCode) {
        await this.leaveRoom();
      }

      let roomCode = generateRoomCode();
      for (let attempt = 0; attempt < 6; attempt++) {
        const existing = await getDoc(doc(db, 'mpRooms', roomCode));
        if (!existing.exists()) break;
        roomCode = generateRoomCode();
      }

      const spawn = this.getGridSpawn(settings.trackId, 0);
      const roomPayload = {
        code: roomCode,
        hostUid: user.uid,
        hostPlayerId: clean.playerId,
        hostName: clean.displayName,
        trackId: settings.trackId,
        laps: settings.laps,
        maxPlayers: settings.maxPlayers,
        isPublic: settings.isPublic,
        status: 'waiting' as RoomStatus,
        playerCount: 1,
        raceStartAtMs: null,
        firstFinishAtMs: null,
        raceEndsAtMs: null,
        results: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const playerPayload = {
        roomCode,
        playerId: clean.playerId,
        ownerUid: user.uid,
        displayName: clean.displayName,
        avatarId: clean.avatarId,
        avatarColor: clean.avatarColor,
        carId: clean.carId,
        carName: clean.carName,
        carColor: clean.carColor,
        carSkin: clean.carSkin,
        ready: true,
        connected: true,
        gridIndex: 0,
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        angle: spawn.angle,
        speed: 0,
        isNitroActive: false,
        isDrifting: false,
        isSpinning: false,
        jumpTimer: 0,
        shieldTimer: 0,
        lap: -1,
        checkpointsCleared: 0,
        totalProgress: spawn.totalProgress,
        position: 1,
        raceState: 'RACING' as const,
        finishTimeMs: 0,
        finishOrder: 0,
        lastSeq: -1,
        role: clean.role,
        nameTagColor: clean.nameTagColor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'mpRooms', roomCode), roomPayload);
      await setDoc(doc(db, 'mpRooms', roomCode, 'players', clean.playerId), playerPayload);

      const roomDoc: FirestoreMpRoomDoc = {
        ...roomPayload,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const playerDoc: FirestoreMpPlayerDoc = {
        ...playerPayload,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      this.latestRoomDoc = roomDoc;
      this.latestPlayersMap = new Map([[clean.playerId, playerDoc]]);
      this.attachRoomListeners(roomCode);

      return { ok: true, data: this.buildRoomStateView(roomDoc, this.latestPlayersMap) };
    } catch (err) {
      return { ok: false, error: formatFirestoreError(err) };
    }
  }

  public async joinRoom(
    profile: ClientProfilePayload,
    rawCode: string
  ): Promise<SocketResponse<{ room: RoomStateView; rejoined: boolean }>> {
    this.latestProfile = profile;
    const authCheck = this.requireVerifiedUser();
    if (!authCheck.user) {
      return { ok: false, error: authCheck.error };
    }
    const user = authCheck.user;
    const clean = sanitizeProfile(profile);
    const code = sanitizeRoomCode(rawCode);
    if (code.length !== 6) {
      return { ok: false, error: 'Enter a valid 6-character room code.' };
    }

    try {
      if (this.activeRoomCode && this.activeRoomCode !== code) {
        await this.leaveRoom();
      }

      const roomRef = doc(db, 'mpRooms', code);
      const seatRef = doc(db, 'mpRooms', code, 'players', clean.playerId);

      // Query existing players before transaction to find free grid slot
      const playersSnap = await getDocs(
        query(collection(db, 'mpRooms', code, 'players'), where('roomCode', '==', code), limit(8))
      );
      const usedSlots = new Set<number>();
      let existingPlayerDoc: FirestoreMpPlayerDoc | null = null;
      playersSnap.forEach((d) => {
        const p = d.data() as FirestoreMpPlayerDoc;
        usedSlots.add(p.gridIndex);
        if (p.playerId === clean.playerId) existingPlayerDoc = p;
      });
      let nextGridIndex = 0;
      while (usedSlots.has(nextGridIndex) && nextGridIndex < 7) {
        nextGridIndex++;
      }

      const txResult = await runTransaction(db, async (tx) => {
        const rSnap = await tx.get(roomRef);
        if (!rSnap.exists()) {
          return { ok: false as const, error: `Room "${code}" was not found.` };
        }
        const rData = rSnap.data() as FirestoreMpRoomDoc;
        const pSnap = await tx.get(seatRef);

        if (pSnap.exists()) {
          const pData = pSnap.data() as FirestoreMpPlayerDoc;
          tx.update(seatRef, {
            displayName: clean.displayName,
            avatarId: clean.avatarId,
            avatarColor: clean.avatarColor,
            role: clean.role,
            nameTagColor: clean.nameTagColor,
            connected: true,
            ...(rData.status === 'waiting' || rData.status === 'finished'
              ? {
                  carId: clean.carId,
                  carName: clean.carName,
                  carColor: clean.carColor,
                  carSkin: clean.carSkin,
                }
              : {}),
            updatedAt: serverTimestamp(),
          });
          return { ok: true as const, rejoined: true, roomDoc: rData, playerDoc: pData };
        }

        if (rData.status !== 'waiting') {
          return { ok: false as const, error: 'This race has already started.' };
        }
        if (rData.playerCount >= rData.maxPlayers) {
          return {
            ok: false as const,
            error: `Room "${code}" is full (${rData.playerCount}/${rData.maxPlayers}).`,
          };
        }

        const spawn = this.getGridSpawn(getValidTrack(rData.trackId).id, nextGridIndex);
        const newPlayer = {
          roomCode: code,
          playerId: clean.playerId,
          ownerUid: user.uid,
          displayName: clean.displayName,
          avatarId: clean.avatarId,
          avatarColor: clean.avatarColor,
          carId: clean.carId,
          carName: clean.carName,
          carColor: clean.carColor,
          carSkin: clean.carSkin,
          ready: false,
          connected: true,
          gridIndex: nextGridIndex,
          x: spawn.x,
          y: spawn.y,
          vx: 0,
          vy: 0,
          angle: spawn.angle,
          speed: 0,
          isNitroActive: false,
          isDrifting: false,
          isSpinning: false,
          jumpTimer: 0,
          shieldTimer: 0,
          lap: -1,
          checkpointsCleared: 0,
          totalProgress: spawn.totalProgress,
          position: Math.min(8, rData.playerCount + 1),
          raceState: 'RACING' as const,
          finishTimeMs: 0,
          finishOrder: 0,
          lastSeq: -1,
          role: clean.role,
          nameTagColor: clean.nameTagColor,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        tx.set(seatRef, newPlayer);
        tx.update(roomRef, {
          playerCount: Math.min(rData.maxPlayers, rData.playerCount + 1),
          updatedAt: serverTimestamp(),
        });

        return {
          ok: true as const,
          rejoined: false,
          roomDoc: { ...rData, playerCount: Math.min(rData.maxPlayers, rData.playerCount + 1) },
          playerDoc: { ...newPlayer, createdAt: Date.now(), updatedAt: Date.now() },
        };
      });

      if (!txResult.ok) {
        return { ok: false, error: txResult.error };
      }

      const map = new Map<string, FirestoreMpPlayerDoc>();
      playersSnap.forEach((d) => {
        const p = d.data() as FirestoreMpPlayerDoc;
        map.set(p.playerId, p);
      });
      map.set(clean.playerId, existingPlayerDoc ?? txResult.playerDoc);

      this.latestRoomDoc = txResult.roomDoc;
      this.latestPlayersMap = map;
      this.attachRoomListeners(code);

      return {
        ok: true,
        data: {
          room: this.buildRoomStateView(txResult.roomDoc, map),
          rejoined: txResult.rejoined,
        },
      };
    } catch (err) {
      return { ok: false, error: formatFirestoreError(err) };
    }
  }

  public async quickMatch(
    profile: ClientProfilePayload
  ): Promise<SocketResponse<{ room: RoomStateView; matched: boolean }>> {
    this.latestProfile = profile;
    const authCheck = this.requireVerifiedUser();
    if (!authCheck.user) {
      return { ok: false, error: authCheck.error };
    }

    try {
      const publicRes = await this.fetchPublicRooms();
      if (publicRes.ok && publicRes.data) {
        const openRooms = publicRes.data
          .filter((r) => r.status === 'waiting' && r.playerCount < r.maxPlayers)
          .sort((a, b) => b.playerCount - a.playerCount);

        for (const candidate of openRooms) {
          const joined = await this.joinRoom(profile, candidate.code);
          if (joined.ok && joined.data) {
            return { ok: true, data: { room: joined.data.room, matched: true } };
          }
        }
      }

      const created = await this.createRoom(profile, {
        trackId: 'jungle_valley',
        laps: 2,
        maxPlayers: 8,
        isPublic: true,
      });
      if (created.ok && created.data) {
        return { ok: true, data: { room: created.data, matched: false } };
      }
      return { ok: false, error: created.error };
    } catch (err) {
      return { ok: false, error: formatFirestoreError(err) };
    }
  }

  public async setReady(ready: boolean): Promise<SocketResponse<RoomStateView>> {
    const authCheck = this.requireVerifiedUser();
    if (!authCheck.user) return { ok: false, error: authCheck.error };
    if (!this.activeRoomCode || !this.latestProfile) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const clean = sanitizeProfile(this.latestProfile);
    try {
      await updateDoc(doc(db, 'mpRooms', this.activeRoomCode, 'players', clean.playerId), {
        ready: Boolean(ready),
        updatedAt: serverTimestamp(),
      });
      if (this.latestRoomDoc) {
        return {
          ok: true,
          data: this.buildRoomStateView(this.latestRoomDoc, this.latestPlayersMap),
        };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatFirestoreError(err) };
    }
  }

  public async updateRoomSettings(
    rawSettings: Partial<RoomSettings>
  ): Promise<SocketResponse<RoomStateView>> {
    const authCheck = this.requireVerifiedUser();
    if (!authCheck.user) return { ok: false, error: authCheck.error };
    if (!this.activeRoomCode || !this.latestRoomDoc || !this.latestProfile) {
      return { ok: false, error: 'You are not in a room.' };
    }
    if (this.latestRoomDoc.hostPlayerId !== this.latestProfile.playerId) {
      return { ok: false, error: 'Only the host can change room settings.' };
    }
    if (this.latestRoomDoc.status !== 'waiting') {
      return { ok: false, error: 'Cannot change settings while racing.' };
    }
    const merged = sanitizeSettings({
      trackId: rawSettings.trackId ?? getValidTrack(this.latestRoomDoc.trackId).id,
      laps: rawSettings.laps ?? this.latestRoomDoc.laps,
      maxPlayers: rawSettings.maxPlayers ?? this.latestRoomDoc.maxPlayers,
      isPublic: rawSettings.isPublic ?? this.latestRoomDoc.isPublic,
    });
    const maxPlayers = Math.max(merged.maxPlayers, this.latestPlayersMap.size, 2);

    try {
      await updateDoc(doc(db, 'mpRooms', this.activeRoomCode), {
        trackId: merged.trackId,
        laps: merged.laps,
        maxPlayers,
        isPublic: merged.isPublic,
        updatedAt: serverTimestamp(),
      });
      return {
        ok: true,
        data: this.buildRoomStateView(
          { ...this.latestRoomDoc, ...merged, maxPlayers },
          this.latestPlayersMap
        ),
      };
    } catch (err) {
      return { ok: false, error: formatFirestoreError(err) };
    }
  }

  public async startRace(): Promise<SocketResponse<RoomStateView>> {
    const authCheck = this.requireVerifiedUser();
    if (!authCheck.user) return { ok: false, error: authCheck.error };
    if (!this.activeRoomCode || !this.latestRoomDoc || !this.latestProfile) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const roomCode = this.activeRoomCode;
    const roomDoc = this.latestRoomDoc;
    if (roomDoc.hostPlayerId !== this.latestProfile.playerId) {
      return { ok: false, error: 'Only the host can start the race.' };
    }
    const players = Array.from(this.latestPlayersMap.values()).sort(
      (a, b) => a.gridIndex - b.gridIndex
    );
    if (players.length < 2) {
      return { ok: false, error: 'Wait for at least 1 more player to join.' };
    }
    const notReady = players.filter((p) => p.playerId !== roomDoc.hostPlayerId && !p.ready);
    if (notReady.length > 0) {
      return { ok: false, error: 'Waiting for all players to click Ready.' };
    }

    const trackId = getValidTrack(roomDoc.trackId).id;
    const raceStartAtMs = Date.now() + MULTIPLAYER_COUNTDOWN_MS;

    try {
      await Promise.all(
        players.map((p, idx) => {
          const spawn = this.getGridSpawn(trackId, idx);
          return updateDoc(doc(db, 'mpRooms', roomCode, 'players', p.playerId), {
            gridIndex: idx,
            x: spawn.x,
            y: spawn.y,
            vx: 0,
            vy: 0,
            angle: spawn.angle,
            speed: 0,
            isNitroActive: false,
            isDrifting: false,
            isSpinning: false,
            jumpTimer: 0,
            shieldTimer: 0,
            lap: -1,
            checkpointsCleared: 0,
            totalProgress: spawn.totalProgress,
            position: idx + 1,
            raceState: 'RACING',
            finishTimeMs: 0,
            finishOrder: 0,
            lastSeq: -1,
            updatedAt: serverTimestamp(),
          });
        })
      );

      await updateDoc(doc(db, 'mpRooms', roomCode), {
        status: 'countdown',
        raceStartAtMs,
        firstFinishAtMs: null,
        raceEndsAtMs: null,
        results: null,
        updatedAt: serverTimestamp(),
      });

      return {
        ok: true,
        data: this.buildRoomStateView(
          { ...roomDoc, status: 'countdown', raceStartAtMs, firstFinishAtMs: null, raceEndsAtMs: null, results: null },
          this.latestPlayersMap
        ),
      };
    } catch (err) {
      return { ok: false, error: formatFirestoreError(err) };
    }
  }

  public async returnToLobby(): Promise<SocketResponse<RoomStateView>> {
    const authCheck = this.requireVerifiedUser();
    if (!authCheck.user) return { ok: false, error: authCheck.error };
    if (!this.activeRoomCode || !this.latestRoomDoc || !this.latestProfile) {
      return { ok: false, error: 'You are not in a room.' };
    }
    const roomCode = this.activeRoomCode;
    const roomDoc = this.latestRoomDoc;
    const localPlayerId = this.latestProfile.playerId;

    try {
      this.clearTimers();
      this.startedRaceKey = null;
      this.localLapState = null;
      this.localLapRaceKey = null;

      if (roomDoc.hostPlayerId === localPlayerId) {
        const players = Array.from(this.latestPlayersMap.values()).sort(
          (a, b) => a.gridIndex - b.gridIndex
        );
        const trackId = getValidTrack(roomDoc.trackId).id;
        await Promise.all(
          players.map((p, idx) => {
            const spawn = this.getGridSpawn(trackId, idx);
            return updateDoc(doc(db, 'mpRooms', roomCode, 'players', p.playerId), {
              ready: p.playerId === roomDoc.hostPlayerId,
              gridIndex: idx,
              x: spawn.x,
              y: spawn.y,
              vx: 0,
              vy: 0,
              angle: spawn.angle,
              speed: 0,
              lap: -1,
              checkpointsCleared: 0,
              totalProgress: spawn.totalProgress,
              position: idx + 1,
              raceState: 'RACING',
              finishTimeMs: 0,
              finishOrder: 0,
              lastSeq: -1,
              updatedAt: serverTimestamp(),
            });
          })
        );
        await updateDoc(doc(db, 'mpRooms', roomCode), {
          status: 'waiting',
          playerCount: Math.max(1, players.length),
          raceStartAtMs: null,
          firstFinishAtMs: null,
          raceEndsAtMs: null,
          results: null,
          updatedAt: serverTimestamp(),
        });
      }

      return { ok: true, data: this.buildRoomStateView(roomDoc, this.latestPlayersMap) };
    } catch (err) {
      return { ok: false, error: formatFirestoreError(err) };
    }
  }

  public async leaveRoom(): Promise<SocketResponse<unknown>> {
    const code = this.activeRoomCode;
    const roomDoc = this.latestRoomDoc;
    const playerId = this.latestProfile?.playerId;
    const remainingCount = this.latestPlayersMap.size;

    this.stopRoomListeners();
    this.activeRoomCode = null;
    this.latestRoomDoc = null;
    this.latestPlayersMap.clear();
    this.startedRaceKey = null;
    this.localLapState = null;
    this.localLapRaceKey = null;

    const user = this.getVerifiedUser();
    if (!code || !playerId || !user) {
      return { ok: true };
    }

    try {
      await deleteDoc(doc(db, 'mpRooms', code, 'players', playerId));

      if (remainingCount <= 1 && roomDoc?.hostPlayerId === playerId) {
        await deleteDoc(doc(db, 'mpRooms', code));
      } else if (roomDoc && roomDoc.hostPlayerId !== playerId) {
        await runTransaction(db, async (tx) => {
          const rRef = doc(db, 'mpRooms', code);
          const snap = await tx.get(rRef);
          if (!snap.exists()) return;
          const data = snap.data() as FirestoreMpRoomDoc;
          tx.update(rRef, {
            playerCount: Math.max(0, data.playerCount - 1),
            updatedAt: serverTimestamp(),
          });
        });
      }
      return { ok: true };
    } catch {
      return { ok: true };
    }
  }

  public emitCarState(payload: ClientCarSyncPayload): void {
    const user = this.getVerifiedUser();
    const roomDoc = this.latestRoomDoc;
    const code = this.activeRoomCode;
    const profile = this.latestProfile;
    if (!user || !roomDoc || !code || !profile) return;
    if (roomDoc.status !== 'racing' && roomDoc.status !== 'countdown') return;

    const raceKey = `${code}:${roomDoc.raceStartAtMs ?? 0}`;
    const trackId = getValidTrack(roomDoc.trackId).id;
    const geometry = this.getGeometry(trackId);
    const localPlayer = this.latestPlayersMap.get(profile.playerId);
    if (!localPlayer) return;

    if (this.localLapRaceKey !== raceKey || !this.localLapState) {
      this.localLapRaceKey = raceKey;
      const projInit = projectPointToTrack(localPlayer.x, localPlayer.y, geometry);
      this.localLapState = {
        lap: localPlayer.lap,
        prevTrackDist: projInit.trackDist,
        checkpointsCleared: Math.round(clamp(localPlayer.checkpointsCleared, 0, 3)) as 0 | 1 | 2 | 3,
        totalProgress: localPlayer.totalProgress,
        raceState: localPlayer.raceState,
      };
    }

    if (payload.seq <= this.lastSentSeq && this.localLapState.raceState !== 'FINISHED') {
      return;
    }

    const x = clamp(payload.x, 0, 3000);
    const y = clamp(payload.y, 0, 2500);
    const vx = clamp(payload.vx, -1200, 1200);
    const vy = clamp(payload.vy, -1200, 1200);
    const angle = clamp(payload.angle, -1000, 1000);
    const speed = clamp(payload.speed, 0, 1200);
    const jumpTimer = clamp(payload.jumpTimer, 0, 3);
    const shieldTimer = clamp(payload.shieldTimer, 0, 20);

    let justFinished = false;
    let finishTimeMs = localPlayer.finishTimeMs;
    let finishOrder = localPlayer.finishOrder;

    if (roomDoc.status === 'racing' && this.localLapState.raceState === 'RACING') {
      const proj = projectPointToTrack(x, y, geometry);
      const step = stepRaceLapProgress(
        this.localLapState,
        proj.trackDist,
        geometry.totalLength,
        roomDoc.laps
      );
      this.localLapState = step.nextState;
      if (step.justFinished) {
        justFinished = true;
        finishTimeMs = Math.round(
          clamp(roomDoc.raceStartAtMs ? Date.now() - roomDoc.raceStartAtMs : 1000, 1, 3600000)
        );
        const alreadyFinished = Array.from(this.latestPlayersMap.values()).filter(
          (p) => p.raceState === 'FINISHED' && p.playerId !== profile.playerId
        ).length;
        finishOrder = Math.round(clamp(alreadyFinished + 1, 1, 8));
      }
    }

    const now = Date.now();
    const stateKey = `${Math.round(x)}:${Math.round(y)}:${this.localLapState.lap}:${this.localLapState.raceState}`;
    if (!justFinished) {
      if (now - this.lastCarWriteAt < CAR_WRITE_THROTTLE_MS) return;
      if (stateKey === this.lastSentKey) return;
    }

    this.lastCarWriteAt = now;
    this.lastSentSeq = payload.seq;
    this.lastSentKey = stateKey;

    const totalProgress = clamp(this.localLapState.totalProgress, -100000, 1000000);
    const lap = Math.round(clamp(this.localLapState.lap, -1, 10));
    const checkpointsCleared = Math.round(clamp(this.localLapState.checkpointsCleared, 0, 3));
    const raceState = this.localLapState.raceState;

    void updateDoc(doc(db, 'mpRooms', code, 'players', profile.playerId), {
      x,
      y,
      vx,
      vy,
      angle,
      speed,
      isNitroActive: Boolean(payload.isNitroActive),
      isDrifting: Boolean(payload.isDrifting),
      isSpinning: Boolean(payload.isSpinning),
      jumpTimer,
      shieldTimer,
      lap,
      checkpointsCleared,
      totalProgress,
      raceState,
      finishTimeMs: Math.round(clamp(finishTimeMs, 0, 3600000)),
      finishOrder: Math.round(clamp(finishOrder, 0, 8)),
      lastSeq: Math.round(clamp(payload.seq, -1, 10000000)),
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Transient telemetry write errors are safely skipped on next throttled frame
    });
  }
}

export const firestoreMultiplayer = new FirestoreMultiplayerClient();
