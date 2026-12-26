import { CARS } from '../game/data/cars';
import { TRACKS } from '../game/data/tracks';
import {
  buildTrackGeometry,
  projectPointToTrack,
  stepRaceLapProgress,
  type TrackGeometry,
} from '../game/logic/physics';
import type { CarSkinId, TrackThemeId } from '../game/types';
import { type PlayerRole, sanitizeRole } from '../shared/roles';
import {
  type ClientCarSyncPayload,
  type LeaderboardEntry,
  MULTIPLAYER_COUNTDOWN_MS,
  MULTIPLAYER_DISCONNECT_GRACE_LOBBY_MS,
  MULTIPLAYER_DISCONNECT_GRACE_RACE_MS,
  MULTIPLAYER_FINISH_GRACE_MS,
  type MultiplayerRaceResultView,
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
} from '../shared/multiplayer';

export interface PlayerSessionData {
  playerId: string;
  displayName: string;
  avatarId: string;
  avatarColor: string;
  carId: string;
  carName: string;
  carColor: string;
  carSkin: CarSkinId;
  role?: PlayerRole;
  nameTagColor?: string;
}

interface InternalPlayer extends PlayerSessionData {
  socketId: string;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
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
  prevTrackDist: number;
  checkpointsCleared: 0 | 1 | 2 | 3;
  totalProgress: number;
  position: number;
  raceState: 'RACING' | 'FINISHED';
  finishTimeMs: number;
  finishOrder: number;
  lastUpdateAt: number;
  lastSeq: number;
}

interface InternalRoom {
  code: string;
  hostPlayerId: string;
  status: RoomStatus;
  settings: RoomSettings;
  players: Map<string, InternalPlayer>;
  raceStartAt: number | null;
  firstFinishAt: number | null;
  raceEndsAt: number | null;
  finishCount: number;
  geometry: TrackGeometry;
  results: MultiplayerRaceResultView | null;
  createdAt: number;
}

const VALID_SKINS = new Set<CarSkinId>([
  'solid',
  'racing_stripes',
  'flames',
  'carbon',
  'neon_grid',
  'gold_chrome',
]);

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function getValidTrack(trackId: unknown) {
  return TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
}

function getValidCar(carId: unknown) {
  return CARS.find((c) => c.id === carId) ?? CARS[0];
}

export class MultiplayerRoomManager {
  private rooms = new Map<string, InternalRoom>();
  private playerToRoom = new Map<string, string>();
  private socketToPlayer = new Map<string, string>();
  private leaderboard = new Map<string, LeaderboardEntry>();
  private geometryCache = new Map<TrackThemeId, TrackGeometry>();

  private getGeometry(trackId: TrackThemeId): TrackGeometry {
    let geom = this.geometryCache.get(trackId);
    if (!geom) {
      const track = getValidTrack(trackId);
      geom = buildTrackGeometry(track.waypoints, track.roadWidth);
      this.geometryCache.set(trackId, geom);
    }
    return geom;
  }

  public normalizeSessionData(raw: Record<string, unknown>): {
    ok: boolean;
    error?: string;
    data?: PlayerSessionData;
  } {
    const playerId = sanitizePlayerId(raw.playerId);
    if (!playerId) {
      return { ok: false, error: 'Invalid player ID.' };
    }
    const nameCheck = sanitizePlayerName(raw.displayName);
    if (!nameCheck.valid) {
      return { ok: false, error: nameCheck.error ?? 'Invalid display name.' };
    }
    const car = getValidCar(raw.carId);
    const skinRaw = raw.carSkin as CarSkinId;
    const carSkin: CarSkinId = VALID_SKINS.has(skinRaw) ? skinRaw : 'solid';
    return {
      ok: true,
      data: {
        playerId,
        displayName: nameCheck.name,
        avatarId: sanitizeAvatarId(raw.avatarId),
        avatarColor: sanitizeHexColor(raw.avatarColor, '#0EA5E9'),
        carId: car.id,
        carName: car.name,
        carColor: sanitizeHexColor(raw.carColor, car.defaultColor),
        carSkin,
        role: sanitizeRole(raw.role),
        nameTagColor: sanitizeHexColor(raw.nameTagColor, '#F8FAFC'),
      },
    };
  }

  public bindSocket(socketId: string, playerId: string): void {
    this.socketToPlayer.set(socketId, playerId);
  }

  public getPlayerIdBySocket(socketId: string): string | undefined {
    return this.socketToPlayer.get(socketId);
  }

  public getRoomCodeByPlayer(playerId: string): string | undefined {
    return this.playerToRoom.get(playerId);
  }

  public getRoomView(code: string): RoomStateView | null {
    const room = this.rooms.get(code);
    if (!room) return null;
    return this.toRoomStateView(room);
  }

  public updateProfile(session: PlayerSessionData, socketId: string): RoomStateView | null {
    this.bindSocket(socketId, session.playerId);
    const roomCode = this.playerToRoom.get(session.playerId);
    if (!roomCode) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const player = room.players.get(session.playerId);
    if (!player) return null;

    player.socketId = socketId;
    player.connected = true;
    player.disconnectedAt = null;
    player.displayName = session.displayName;
    player.avatarId = session.avatarId;
    player.avatarColor = session.avatarColor;
    if (session.role) player.role = session.role;
    if (session.nameTagColor) player.nameTagColor = session.nameTagColor;
    // Allow car customization while in lobby/waiting or finished
    if (room.status === 'waiting' || room.status === 'finished') {
      player.carId = session.carId;
      player.carName = session.carName;
      player.carColor = session.carColor;
      player.carSkin = session.carSkin;
    }

    return this.toRoomStateView(room);
  }

  public listPublicRooms(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (!room.settings.isPublic) continue;
      if (room.status !== 'waiting') continue;
      const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
      if (connectedPlayers.length === 0) continue;
      const host = room.players.get(room.hostPlayerId);
      list.push({
        code: room.code,
        hostName: host?.displayName ?? connectedPlayers[0].displayName,
        trackId: room.settings.trackId,
        laps: room.settings.laps,
        playerCount: room.players.size,
        maxPlayers: room.settings.maxPlayers,
        status: room.status,
      });
    }
    return list;
  }

  public getLeaderboard(limit = 50): LeaderboardEntry[] {
    return [...this.leaderboard.values()]
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return a.bestFinish - b.bestFinish;
      })
      .slice(0, limit);
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Date.now().toString(36).toUpperCase().slice(-5)}`;
  }

  private sanitizeSettings(raw: Partial<RoomSettings>): RoomSettings {
    const track = getValidTrack(raw.trackId);
    const laps = clamp(Math.round(Number(raw.laps ?? 2) || 2), 1, 5);
    const maxPlayers = clamp(Math.round(Number(raw.maxPlayers ?? 8) || 8), 2, 8);
    const isPublic = raw.isPublic !== false;
    return {
      trackId: track.id,
      laps,
      maxPlayers,
      isPublic,
    };
  }

  private makeInternalPlayer(
    session: PlayerSessionData,
    socketId: string,
    isHost: boolean,
    gridIndex: number,
    geometry: TrackGeometry
  ): InternalPlayer {
    const n = geometry.samples.length;
    const row = Math.floor(gridIndex / 2);
    const col = gridIndex % 2 === 0 ? -1 : 1;
    const sampleIdx = (n - 6 - row * 4 + n) % n;
    const s = geometry.samples[sampleIdx];
    const lateral = col * (geometry.roadWidth * 0.18);

    return {
      ...session,
      socketId,
      isHost,
      ready: isHost,
      connected: true,
      disconnectedAt: null,
      gridIndex,
      x: s.x + s.nx * lateral,
      y: s.y + s.ny * lateral,
      vx: 0,
      vy: 0,
      angle: s.angle,
      speed: 0,
      isNitroActive: false,
      isDrifting: false,
      isSpinning: false,
      jumpTimer: 0,
      shieldTimer: 0,
      lap: -1,
      prevTrackDist: s.distFromStart,
      checkpointsCleared: 0,
      totalProgress: s.distFromStart - geometry.totalLength,
      position: gridIndex + 1,
      raceState: 'RACING',
      finishTimeMs: 0,
      finishOrder: 0,
      lastUpdateAt: Date.now(),
      lastSeq: -1,
    };
  }

  private resetGridPositions(room: InternalRoom): void {
    const geometry = this.getGeometry(room.settings.trackId);
    room.geometry = geometry;
    const n = geometry.samples.length;
    let idx = 0;
    for (const p of room.players.values()) {
      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -1 : 1;
      const sampleIdx = (n - 6 - row * 4 + n) % n;
      const s = geometry.samples[sampleIdx];
      const lateral = col * (geometry.roadWidth * 0.18);
      p.gridIndex = idx;
      p.x = s.x + s.nx * lateral;
      p.y = s.y + s.ny * lateral;
      p.vx = 0;
      p.vy = 0;
      p.angle = s.angle;
      p.speed = 0;
      p.isNitroActive = false;
      p.isDrifting = false;
      p.isSpinning = false;
      p.jumpTimer = 0;
      p.shieldTimer = 0;
      p.lap = -1;
      p.prevTrackDist = s.distFromStart;
      p.checkpointsCleared = 0;
      p.totalProgress = s.distFromStart - geometry.totalLength;
      p.position = idx + 1;
      p.raceState = 'RACING';
      p.finishTimeMs = 0;
      p.finishOrder = 0;
      p.lastSeq = -1;
      p.lastUpdateAt = Date.now();
      idx++;
    }
  }

  public createRoom(
    session: PlayerSessionData,
    socketId: string,
    rawSettings: Partial<RoomSettings>,
    now = Date.now()
  ): {
    ok: true;
    room: RoomStateView;
    previousRoom?: { roomCode: string; room: RoomStateView | null; results?: MultiplayerRaceResultView };
  } {
    // Cleanly remove from any previous room first
    const left = this.leaveRoom(session.playerId, now);
    this.bindSocket(socketId, session.playerId);

    const settings = this.sanitizeSettings(rawSettings);
    const code = this.generateRoomCode();
    const geometry = this.getGeometry(settings.trackId);

    const room: InternalRoom = {
      code,
      hostPlayerId: session.playerId,
      status: 'waiting',
      settings,
      players: new Map(),
      raceStartAt: null,
      firstFinishAt: null,
      raceEndsAt: null,
      finishCount: 0,
      geometry,
      results: null,
      createdAt: now,
    };

    const hostPlayer = this.makeInternalPlayer(session, socketId, true, 0, geometry);
    room.players.set(session.playerId, hostPlayer);
    this.rooms.set(code, room);
    this.playerToRoom.set(session.playerId, code);

    const previousRoom =
      left.roomCode && left.roomCode !== code
        ? { roomCode: left.roomCode, room: left.room, results: left.results }
        : undefined;

    return { ok: true, room: this.toRoomStateView(room), previousRoom };
  }

  public joinRoom(
    session: PlayerSessionData,
    socketId: string,
    rawCode: string,
    now = Date.now()
  ): {
    ok: boolean;
    error?: string;
    room?: RoomStateView;
    rejoined?: boolean;
    previousRoom?: { roomCode: string; room: RoomStateView | null; results?: MultiplayerRaceResultView };
  } {
    const code = sanitizeRoomCode(rawCode);
    if (code.length < 4) {
      return { ok: false, error: 'Enter a valid 6-character room code.' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: `Room "${code}" was not found.` };
    }

    this.bindSocket(socketId, session.playerId);

    // Rejoin path if already a member of this room (e.g., reconnect)
    const existing = room.players.get(session.playerId);
    if (existing) {
      existing.socketId = socketId;
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.displayName = session.displayName;
      existing.avatarId = session.avatarId;
      existing.avatarColor = session.avatarColor;
      if (session.role) existing.role = session.role;
      if (session.nameTagColor) existing.nameTagColor = session.nameTagColor;
      if (room.status === 'waiting' || room.status === 'finished') {
        existing.carId = session.carId;
        existing.carName = session.carName;
        existing.carColor = session.carColor;
        existing.carSkin = session.carSkin;
      }
      this.playerToRoom.set(session.playerId, code);
      return { ok: true, room: this.toRoomStateView(room), rejoined: true };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: 'This race has already started.' };
    }

    if (room.players.size >= room.settings.maxPlayers) {
      return { ok: false, error: `Room "${code}" is full (${room.players.size}/${room.settings.maxPlayers}).` };
    }

    // Leave any previous room before joining new one
    const left = this.leaveRoom(session.playerId, now);
    const previousRoom =
      left.roomCode && left.roomCode !== code
        ? { roomCode: left.roomCode, room: left.room, results: left.results }
        : undefined;

    const player = this.makeInternalPlayer(
      session,
      socketId,
      false,
      room.players.size,
      room.geometry
    );
    room.players.set(session.playerId, player);
    this.playerToRoom.set(session.playerId, code);

    return { ok: true, room: this.toRoomStateView(room), rejoined: false, previousRoom };
  }

  public quickMatch(
    session: PlayerSessionData,
    socketId: string,
    now = Date.now()
  ): {
    ok: true;
    matched: boolean;
    room: RoomStateView;
    previousRoom?: { roomCode: string; room: RoomStateView | null; results?: MultiplayerRaceResultView };
  } {
    this.bindSocket(socketId, session.playerId);

    // Find best available public waiting room with open slot
    let candidate: InternalRoom | null = null;
    for (const room of this.rooms.values()) {
      if (!room.settings.isPublic || room.status !== 'waiting') continue;
      if (room.players.size >= room.settings.maxPlayers) continue;
      if (room.players.has(session.playerId)) {
        const rejoined = this.joinRoom(session, socketId, room.code, now);
        if (rejoined.ok && rejoined.room) {
          return { ok: true, matched: true, room: rejoined.room, previousRoom: rejoined.previousRoom };
        }
      }
      if (!candidate || room.players.size > candidate.players.size) {
        candidate = room;
      }
    }

    if (candidate) {
      const joined = this.joinRoom(session, socketId, candidate.code, now);
      if (joined.ok && joined.room) {
        return { ok: true, matched: true, room: joined.room, previousRoom: joined.previousRoom };
      }
    }

    const created = this.createRoom(
      session,
      socketId,
      { trackId: 'jungle_valley', laps: 2, maxPlayers: 8, isPublic: true },
      now
    );
    return { ok: true, matched: false, room: created.room, previousRoom: created.previousRoom };
  }

  public setReady(
    playerId: string,
    ready: boolean
  ): { ok: boolean; error?: string; room?: RoomStateView } {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { ok: false, error: 'You are not in a room.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    const player = room.players.get(playerId);
    if (!player) return { ok: false, error: 'Player not found in room.' };
    if (room.status !== 'waiting') {
      return { ok: false, error: 'Cannot change ready status during a race.' };
    }
    player.ready = Boolean(ready);
    return { ok: true, room: this.toRoomStateView(room) };
  }

  public updateRoomSettings(
    playerId: string,
    rawSettings: Partial<RoomSettings>
  ): { ok: boolean; error?: string; room?: RoomStateView } {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { ok: false, error: 'You are not in a room.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostPlayerId !== playerId) {
      return { ok: false, error: 'Only the host can change race settings.' };
    }
    if (room.status !== 'waiting') {
      return { ok: false, error: 'Cannot change settings while racing.' };
    }

    const merged = this.sanitizeSettings({
      ...room.settings,
      ...rawSettings,
      maxPlayers: Math.max(room.players.size, Number(rawSettings.maxPlayers ?? room.settings.maxPlayers)),
    });
    room.settings = merged;
    this.resetGridPositions(room);
    return { ok: true, room: this.toRoomStateView(room) };
  }

  public startRace(
    playerId: string,
    now = Date.now()
  ): { ok: boolean; error?: string; room?: RoomStateView } {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { ok: false, error: 'You are not in a room.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostPlayerId !== playerId) {
      return { ok: false, error: 'Only the host can start the race.' };
    }
    if (room.status !== 'waiting') {
      return { ok: false, error: 'Race is already in progress.' };
    }

    const connected = [...room.players.values()].filter((p) => p.connected);
    if (connected.length < 2) {
      return {
        ok: false,
        error: 'At least 2 connected players are required to start an online race.',
      };
    }

    const unready = connected.filter((p) => !p.isHost && !p.ready);
    if (unready.length > 0) {
      return {
        ok: false,
        error: `Waiting for ${unready.map((p) => p.displayName).join(', ')} to be ready.`,
      };
    }

    // Remove disconnected lobby ghosts before starting
    for (const [id, p] of room.players.entries()) {
      if (!p.connected) {
        room.players.delete(id);
        this.playerToRoom.delete(id);
      }
    }

    this.resetGridPositions(room);
    room.status = 'countdown';
    room.raceStartAt = now + MULTIPLAYER_COUNTDOWN_MS;
    room.firstFinishAt = null;
    room.raceEndsAt = null;
    room.finishCount = 0;
    room.results = null;

    return { ok: true, room: this.toRoomStateView(room) };
  }

  public returnToLobby(
    playerId: string
  ): { ok: boolean; error?: string; room?: RoomStateView } {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { ok: false, error: 'You are not in a room.' };
    const room = this.rooms.get(code);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostPlayerId !== playerId && room.status !== 'finished') {
      return { ok: false, error: 'Only the host can return to the lobby.' };
    }

    // Drop offline players when resetting lobby
    for (const [id, p] of room.players.entries()) {
      if (!p.connected) {
        room.players.delete(id);
        this.playerToRoom.delete(id);
      }
    }

    this.ensureHostAssigned(room);
    room.status = 'waiting';
    room.raceStartAt = null;
    room.firstFinishAt = null;
    room.raceEndsAt = null;
    room.finishCount = 0;
    room.results = null;
    for (const p of room.players.values()) {
      p.ready = p.isHost;
    }
    this.resetGridPositions(room);
    return { ok: true, room: this.toRoomStateView(room) };
  }

  public leaveRoom(
    playerId: string,
    now = Date.now()
  ): { roomCode: string | null; room: RoomStateView | null; results?: MultiplayerRaceResultView } {
    const code = this.playerToRoom.get(playerId);
    if (!code) return { roomCode: null, room: null };
    const room = this.rooms.get(code);
    this.playerToRoom.delete(playerId);
    if (!room) return { roomCode: code, room: null };

    room.players.delete(playerId);
    if (room.players.size === 0) {
      this.rooms.delete(code);
      return { roomCode: code, room: null };
    }

    this.ensureHostAssigned(room);

    let results: MultiplayerRaceResultView | undefined;
    if (room.status === 'racing' || room.status === 'countdown') {
      const maybeRes = this.checkRaceCompletion(room, now);
      if (maybeRes) results = maybeRes;
    }

    return { roomCode: code, room: this.toRoomStateView(room), results };
  }

  public handleDisconnect(
    socketId: string,
    now = Date.now()
  ): { playerId?: string; roomCode?: string; room?: RoomStateView | null } {
    const playerId = this.socketToPlayer.get(socketId);
    this.socketToPlayer.delete(socketId);
    if (!playerId) return {};

    const code = this.playerToRoom.get(playerId);
    if (!code) return { playerId };
    const room = this.rooms.get(code);
    if (!room) {
      this.playerToRoom.delete(playerId);
      return { playerId };
    }

    const player = room.players.get(playerId);
    if (!player || player.socketId !== socketId) {
      // Player already reconnected on a newer socket
      return { playerId, roomCode: code, room: this.toRoomStateView(room) };
    }

    player.connected = false;
    player.disconnectedAt = now;

    // Immediately transfer host to another connected player if host dropped
    if (player.isHost) {
      this.ensureHostAssigned(room);
    }

    return { playerId, roomCode: code, room: this.toRoomStateView(room) };
  }

  public sweepExpiredDisconnects(now = Date.now()): Array<{
    roomCode: string;
    room: RoomStateView | null;
    results?: MultiplayerRaceResultView;
  }> {
    const updates: Array<{
      roomCode: string;
      room: RoomStateView | null;
      results?: MultiplayerRaceResultView;
    }> = [];

    for (const room of [...this.rooms.values()]) {
      const grace =
        room.status === 'racing' || room.status === 'countdown'
          ? MULTIPLAYER_DISCONNECT_GRACE_RACE_MS
          : MULTIPLAYER_DISCONNECT_GRACE_LOBBY_MS;

      let changed = false;
      for (const [id, p] of [...room.players.entries()]) {
        if (!p.connected && p.disconnectedAt !== null && now - p.disconnectedAt >= grace) {
          room.players.delete(id);
          this.playerToRoom.delete(id);
          changed = true;
        }
      }

      if (room.players.size === 0) {
        this.rooms.delete(room.code);
        updates.push({ roomCode: room.code, room: null });
        continue;
      }

      if (changed) {
        this.ensureHostAssigned(room);
      }

      let results: MultiplayerRaceResultView | undefined;
      if (room.status === 'racing' || room.status === 'countdown') {
        const maybeRes = this.checkRaceCompletion(room, now);
        if (maybeRes) {
          results = maybeRes;
          changed = true;
        }
      }

      if (changed) {
        updates.push({ roomCode: room.code, room: this.toRoomStateView(room), results });
      }
    }

    return updates;
  }

  public tickRooms(now = Date.now()): Array<{
    roomCode: string;
    statusChanged?: RoomStateView;
    snapshot?: RaceSnapshotMessage;
    results?: MultiplayerRaceResultView;
  }> {
    const events: Array<{
      roomCode: string;
      statusChanged?: RoomStateView;
      snapshot?: RaceSnapshotMessage;
      results?: MultiplayerRaceResultView;
    }> = [];

    for (const room of this.rooms.values()) {
      if (room.status === 'countdown' && room.raceStartAt !== null && now >= room.raceStartAt) {
        room.status = 'racing';
        events.push({
          roomCode: room.code,
          statusChanged: this.toRoomStateView(room),
        });
      }

      if (room.status === 'racing') {
        this.recomputePositions(room);
        const results = this.checkRaceCompletion(room, now);
        events.push({
          roomCode: room.code,
          snapshot: this.buildSnapshot(room, now),
          results: results ?? undefined,
          statusChanged: results ? this.toRoomStateView(room) : undefined,
        });
      }
    }

    return events;
  }

  public applyClientCarUpdate(
    playerId: string,
    payload: ClientCarSyncPayload,
    now = Date.now()
  ): {
    roomCode?: string;
    justFinished?: boolean;
    results?: MultiplayerRaceResultView;
    roomView?: RoomStateView;
  } {
    const code = this.playerToRoom.get(playerId);
    if (!code) return {};
    const room = this.rooms.get(code);
    if (!room || room.status !== 'racing' || room.raceStartAt === null) return {};
    const player = room.players.get(playerId);
    if (!player) return {};

    // Ignore updates for finished racers — server locks their finish state
    if (player.raceState === 'FINISHED') {
      return { roomCode: code };
    }

    // Reject stale out-of-order packets
    const seq = Number(payload.seq);
    if (!Number.isFinite(seq) || seq <= player.lastSeq) {
      return { roomCode: code };
    }

    // Validate finite coordinates within world bounds
    const rawX = Number(payload.x);
    const rawY = Number(payload.y);
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return { roomCode: code };

    const clampedX = clamp(rawX, 40, 2360);
    const clampedY = clamp(rawY, 40, 1760);

    // Server anti-cheat speed/teleport validation
    const dtSec = Math.max(0.02, Math.min(0.6, (now - player.lastUpdateAt) / 1000));
    const movedDist = Math.hypot(clampedX - player.x, clampedY - player.y);
    const maxAllowedMove = 1050 * dtSec + 45; // generous ceiling for nitro + ramps + jitter

    if (movedDist > maxAllowedMove && player.lastSeq >= 0) {
      // Ignore implausible teleport jump
      return { roomCode: code };
    }

    player.x = clampedX;
    player.y = clampedY;
    player.vx = Number.isFinite(payload.vx) ? clamp(payload.vx, -1100, 1100) : 0;
    player.vy = Number.isFinite(payload.vy) ? clamp(payload.vy, -1100, 1100) : 0;
    player.angle = Number.isFinite(payload.angle) ? payload.angle : player.angle;
    player.speed = Number.isFinite(payload.speed) ? clamp(payload.speed, 0, 1100) : 0;
    player.isNitroActive = Boolean(payload.isNitroActive);
    player.isDrifting = Boolean(payload.isDrifting);
    player.isSpinning = Boolean(payload.isSpinning);
    player.jumpTimer = Number.isFinite(payload.jumpTimer) ? clamp(payload.jumpTimer, 0, 2) : 0;
    player.shieldTimer = Number.isFinite(payload.shieldTimer) ? clamp(payload.shieldTimer, 0, 15) : 0;
    player.lastSeq = seq;
    player.lastUpdateAt = now;

    // Server-authoritative checkpoint & lap validation
    const proj = projectPointToTrack(player.x, player.y, room.geometry);
    const lapStep = stepRaceLapProgress(
      {
        lap: player.lap,
        prevTrackDist: player.prevTrackDist,
        checkpointsCleared: player.checkpointsCleared,
        totalProgress: player.totalProgress,
        raceState: player.raceState,
      },
      proj.trackDist,
      room.geometry.totalLength,
      room.settings.laps
    );

    player.lap = lapStep.nextState.lap;
    player.prevTrackDist = lapStep.nextState.prevTrackDist;
    player.checkpointsCleared = lapStep.nextState.checkpointsCleared;
    player.totalProgress = lapStep.nextState.totalProgress;

    let justFinished = false;
    if (lapStep.justFinished) {
      player.raceState = 'FINISHED';
      player.lap = room.settings.laps;
      player.finishOrder = ++room.finishCount;
      player.finishTimeMs = Math.max(1000, now - room.raceStartAt);
      justFinished = true;

      if (room.firstFinishAt === null) {
        room.firstFinishAt = now;
        room.raceEndsAt = now + MULTIPLAYER_FINISH_GRACE_MS;
      }
    }

    this.recomputePositions(room);
    const results = this.checkRaceCompletion(room, now) ?? undefined;
    return {
      roomCode: code,
      justFinished,
      results,
      roomView: justFinished || results ? this.toRoomStateView(room) : undefined,
    };
  }

  private ensureHostAssigned(room: InternalRoom): void {
    const currentHost = room.players.get(room.hostPlayerId);
    if (currentHost && currentHost.connected) {
      for (const p of room.players.values()) {
        p.isHost = p.playerId === currentHost.playerId;
      }
      return;
    }

    const candidates = [...room.players.values()];
    const nextHost = candidates.find((p) => p.connected) ?? candidates[0];
    if (!nextHost) return;
    room.hostPlayerId = nextHost.playerId;
    for (const p of room.players.values()) {
      p.isHost = p.playerId === nextHost.playerId;
      if (p.isHost && room.status === 'waiting') {
        p.ready = true;
      }
    }
  }

  private recomputePositions(room: InternalRoom): void {
    const sorted = [...room.players.values()].sort((a, b) => {
      if (a.raceState === 'FINISHED' && b.raceState === 'FINISHED') {
        if (a.finishTimeMs !== b.finishTimeMs) return a.finishTimeMs - b.finishTimeMs;
        return a.finishOrder - b.finishOrder;
      }
      if (a.raceState === 'FINISHED') return -1;
      if (b.raceState === 'FINISHED') return 1;
      return b.totalProgress - a.totalProgress;
    });
    sorted.forEach((p, idx) => {
      p.position = idx + 1;
    });
  }

  private checkRaceCompletion(room: InternalRoom, now: number): MultiplayerRaceResultView | null {
    if (room.status === 'finished' || room.status === 'waiting') return null;
    if (room.raceStartAt === null) return null;

    const allPlayers = [...room.players.values()];
    const connected = allPlayers.filter((p) => p.connected);
    const allConnectedFinished =
      connected.length > 0 && connected.every((p) => p.raceState === 'FINISHED');
    const graceExpired = room.raceEndsAt !== null && now >= room.raceEndsAt;

    if (!allConnectedFinished && !graceExpired && connected.length > 0) {
      return null;
    }

    // Finalize race results using actual finish order first, then progress
    this.recomputePositions(room);
    room.status = 'finished';

    const elapsedMs = Math.max(0, now - room.raceStartAt);
    const sorted = [...allPlayers].sort((a, b) => a.position - b.position);
    const standings = sorted.map((p, idx) => {
      const completedLaps =
        p.raceState === 'FINISHED' ? room.settings.laps : Math.max(0, Math.min(room.settings.laps, p.lap));
      return {
        playerId: p.playerId,
        displayName: p.displayName,
        avatarId: p.avatarId,
        avatarColor: p.avatarColor,
        carId: p.carId,
        carName: p.carName,
        carColor: p.carColor,
        position: idx + 1,
        finishTimeMs: p.raceState === 'FINISHED' ? p.finishTimeMs : elapsedMs,
        completedLaps,
        totalLaps: room.settings.laps,
        finished: p.raceState === 'FINISHED',
        connected: p.connected,
        role: p.role,
        nameTagColor: p.nameTagColor,
      };
    });

    const winner = standings[0];
    const results: MultiplayerRaceResultView = {
      roomCode: room.code,
      trackId: room.settings.trackId,
      laps: room.settings.laps,
      finishedAt: now,
      winnerPlayerId: winner?.playerId ?? '',
      winnerName: winner?.displayName ?? 'Unknown',
      winnerCarName: winner?.carName ?? '',
      standings,
    };

    room.results = results;
    this.recordLeaderboardResults(results, now);
    return results;
  }

  private recordLeaderboardResults(results: MultiplayerRaceResultView, now: number): void {
    const pointsTable = [25, 18, 15, 12, 10, 8, 6, 4];
    for (const row of results.standings) {
      const prev = this.leaderboard.get(row.playerId);
      const earnedPts = row.finished ? (pointsTable[row.position - 1] ?? 2) : 1;
      const didWin = row.position === 1 && row.finished;
      const didPodium = row.position <= 3 && row.finished;
      if (prev) {
        prev.displayName = row.displayName;
        prev.avatarId = row.avatarId;
        prev.avatarColor = row.avatarColor;
        prev.lastCarName = row.carName;
        prev.races += 1;
        prev.wins += didWin ? 1 : 0;
        prev.podiums += didPodium ? 1 : 0;
        prev.bestFinish = Math.min(prev.bestFinish, row.position);
        prev.points += earnedPts;
        prev.updatedAt = now;
        prev.role = row.role;
        prev.nameTagColor = row.nameTagColor;
      } else {
        this.leaderboard.set(row.playerId, {
          playerId: row.playerId,
          displayName: row.displayName,
          avatarId: row.avatarId,
          avatarColor: row.avatarColor,
          lastCarName: row.carName,
          wins: didWin ? 1 : 0,
          races: 1,
          podiums: didPodium ? 1 : 0,
          bestFinish: row.position,
          points: earnedPts,
          updatedAt: now,
          role: row.role,
          nameTagColor: row.nameTagColor,
        });
      }
    }
  }

  private buildSnapshot(room: InternalRoom, now: number): RaceSnapshotMessage {
    const racers: ServerRacerSnapshot[] = [...room.players.values()].map((p) => ({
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
      checkpointsCleared: p.checkpointsCleared,
      totalProgress: p.totalProgress,
      position: p.position,
      raceState: p.raceState,
      finishTimeMs: p.finishTimeMs,
      finishOrder: p.finishOrder,
      connected: p.connected,
      role: p.role,
      nameTagColor: p.nameTagColor,
    }));

    return {
      roomCode: room.code,
      serverTime: now,
      elapsedMs: room.raceStartAt !== null ? Math.max(0, now - room.raceStartAt) : 0,
      racers,
    };
  }

  private toRoomStateView(room: InternalRoom): RoomStateView {
    const players: RoomPlayerView[] = [...room.players.values()]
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
        isHost: p.isHost,
        ready: p.ready,
        connected: p.connected,
        gridIndex: p.gridIndex,
        lap: Math.max(0, p.lap),
        position: p.position,
        raceState: p.raceState,
        finishTimeMs: p.finishTimeMs,
        finishOrder: p.finishOrder,
        disconnectedAt: p.disconnectedAt,
        role: p.role,
        nameTagColor: p.nameTagColor,
      }));

    return {
      code: room.code,
      hostPlayerId: room.hostPlayerId,
      status: room.status,
      settings: { ...room.settings },
      players,
      raceStartAt: room.raceStartAt,
      firstFinishAt: room.firstFinishAt,
      raceEndsAt: room.raceEndsAt,
      results: room.results,
      createdAt: room.createdAt,
    };
  }
}
