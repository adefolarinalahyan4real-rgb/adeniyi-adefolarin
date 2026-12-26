import { io, type Socket } from 'socket.io-client';
import type {
  ClientCarSyncPayload,
  LeaderboardEntry,
  MultiplayerRaceResultView,
  PublicRoomSummary,
  RaceSnapshotMessage,
  RoomSettings,
  RoomStateView,
  SocketResponse,
} from '../../shared/multiplayer';
import type { CarSkinId } from '../types';
import type { PlayerRole } from '../../shared/roles';
import { firestoreMultiplayer } from './firestoreMultiplayer';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';
export type MultiplayerTransportMode = 'probing' | 'socket' | 'firebase';

export interface ClientProfilePayload {
  playerId: string;
  displayName: string;
  avatarId: string;
  avatarColor: string;
  carId: string;
  carColor: string;
  carSkin: CarSkinId;
  role?: PlayerRole;
  nameTagColor?: string;
}

export interface MultiplayerEvents {
  onStatusChange?: (status: ConnectionStatus) => void;
  onErrorChange?: (error: string | null) => void;
  onTransportChange?: (mode: MultiplayerTransportMode) => void;
  onRoomState?: (room: RoomStateView) => void;
  onPublicRooms?: (rooms: PublicRoomSummary[]) => void;
  onRaceCountdown?: (payload: { room: RoomStateView; serverTime: number }) => void;
  onRaceSnapshot?: (snapshot: RaceSnapshotMessage) => void;
  onRaceResults?: (results: MultiplayerRaceResultView) => void;
  onLeaderboardUpdated?: (entries: LeaderboardEntry[]) => void;
}

class MultiplayerSocketClient {
  private socket: Socket | null = null;
  private mode: MultiplayerTransportMode = 'probing';
  private resolvedMode: 'socket' | 'firebase' | null = null;
  private probePromise: Promise<'socket' | 'firebase'> | null = null;
  private firestoreUnsub: (() => void) | null = null;

  private status: ConnectionStatus = 'disconnected';
  private lastError: string | null = null;
  private latestProfile: ClientProfilePayload | null = null;
  private listeners = new Set<MultiplayerEvents>();
  private lastKnownRoomCode: string | null = null;

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getTransportMode(): MultiplayerTransportMode {
    return this.mode;
  }

  public getLastError(): string | null {
    return this.lastError;
  }

  public getSocketId(): string | undefined {
    return this.socket?.id;
  }

  public getLastRoomCode(): string | null {
    return this.lastKnownRoomCode;
  }

  public subscribe(listener: MultiplayerEvents): () => void {
    this.listeners.add(listener);
    listener.onTransportChange?.(this.mode);
    listener.onStatusChange?.(this.status);
    listener.onErrorChange?.(this.lastError);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setMode(next: MultiplayerTransportMode): void {
    if (this.mode === next) return;
    this.mode = next;
    for (const l of this.listeners) {
      l.onTransportChange?.(next);
    }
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

  /**
   * Probes GET /api/health ONCE before instantiating Socket.IO.
   * - If the Node.js Express + Socket.IO server replies with JSON `{ ok: true }`, uses Socket.IO.
   * - On static hosts (Vercel/Netlify/GitHub Pages) where `/api/health` returns 404 or HTML,
   *   automatically switches to Firebase Cloud Multiplayer so zero `/socket.io` 404 errors occur.
   */
  public async detectTransport(): Promise<'socket' | 'firebase'> {
    if (this.resolvedMode) return this.resolvedMode;
    if (this.probePromise) return this.probePromise;

    this.probePromise = (async (): Promise<'socket' | 'firebase'> => {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('mp') === 'cloud') {
          this.resolvedMode = 'firebase';
          this.setMode('firebase');
          return 'firebase';
        }
      }

      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 2500);
      try {
        const res = await fetch('/api/health', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        const contentType = res.headers.get('content-type') ?? '';
        if (res.ok && contentType.includes('application/json')) {
          const data = (await res.json()) as { ok?: boolean };
          if (data && data.ok === true) {
            this.resolvedMode = 'socket';
            this.setMode('socket');
            return 'socket';
          }
        }
      } catch {
        // Network error / abort / static host 404 -> use Firebase Cloud Multiplayer
      } finally {
        window.clearTimeout(timeout);
      }

      this.resolvedMode = 'firebase';
      this.setMode('firebase');
      return 'firebase';
    })();

    return this.probePromise;
  }

  private ensureFirestoreBridge(): void {
    if (this.firestoreUnsub) return;
    this.firestoreUnsub = firestoreMultiplayer.subscribe({
      onStatusChange: (status) => {
        if (this.resolvedMode === 'firebase') this.setStatus(status);
      },
      onErrorChange: (err) => {
        if (this.resolvedMode === 'firebase') this.setLastError(err);
      },
      onRoomState: (room) => {
        this.lastKnownRoomCode = room.code;
        for (const l of this.listeners) l.onRoomState?.(room);
      },
      onPublicRooms: (rooms) => {
        for (const l of this.listeners) l.onPublicRooms?.(rooms);
      },
      onRaceCountdown: (payload) => {
        this.lastKnownRoomCode = payload.room.code;
        for (const l of this.listeners) l.onRaceCountdown?.(payload);
      },
      onRaceSnapshot: (snapshot) => {
        for (const l of this.listeners) l.onRaceSnapshot?.(snapshot);
      },
      onRaceResults: (results) => {
        for (const l of this.listeners) l.onRaceResults?.(results);
      },
      onLeaderboardUpdated: (entries) => {
        for (const l of this.listeners) l.onLeaderboardUpdated?.(entries);
      },
    });
  }

  private startSocketConnection(): void {
    if (this.socket) {
      if (!this.socket.connected) {
        this.setStatus('reconnecting');
        this.socket.connect();
      } else if (this.latestProfile) {
        void this.sendHello(this.latestProfile);
      }
      return;
    }

    this.setStatus('connecting');
    this.setLastError(null);
    // Start with HTTP polling for maximum compatibility behind HTTPS proxies & iframes,
    // then automatically upgrade to WebSocket.
    const socket = io({
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 4000,
      timeout: 10000,
    });

    socket.on('connect', () => {
      this.setStatus('connected');
      this.setLastError(null);
      if (this.latestProfile) {
        void this.sendHello(this.latestProfile);
      }
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') {
        this.setStatus('disconnected');
      } else {
        this.setStatus('reconnecting');
      }
    });

    socket.on('connect_error', (err) => {
      const msg = err?.message
        ? `Unable to reach server (${err.message}).`
        : 'Unable to reach multiplayer server.';
      this.setLastError(msg);
      this.setStatus(socket.active ? 'reconnecting' : 'disconnected');
    });

    socket.io.on('reconnect_attempt', () => {
      this.setStatus('reconnecting');
    });

    socket.on('room:state', (room: RoomStateView) => {
      this.lastKnownRoomCode = room.code;
      for (const l of this.listeners) l.onRoomState?.(room);
    });

    socket.on('rooms:list', (rooms: PublicRoomSummary[]) => {
      for (const l of this.listeners) l.onPublicRooms?.(rooms);
    });

    socket.on('race:countdown', (payload: { room: RoomStateView; serverTime: number }) => {
      this.lastKnownRoomCode = payload.room.code;
      for (const l of this.listeners) l.onRaceCountdown?.(payload);
    });

    socket.on('race:snapshot', (snapshot: RaceSnapshotMessage) => {
      for (const l of this.listeners) l.onRaceSnapshot?.(snapshot);
    });

    socket.on('race:results', (results: MultiplayerRaceResultView) => {
      for (const l of this.listeners) l.onRaceResults?.(results);
    });

    socket.on('leaderboard:updated', (entries: LeaderboardEntry[]) => {
      for (const l of this.listeners) l.onLeaderboardUpdated?.(entries);
    });

    this.socket = socket;
  }

  public connect(profile: ClientProfilePayload): void {
    this.latestProfile = profile;

    if (this.resolvedMode === 'socket') {
      this.startSocketConnection();
      return;
    }

    if (this.resolvedMode === 'firebase') {
      this.ensureFirestoreBridge();
      firestoreMultiplayer.activate(profile);
      return;
    }

    this.setStatus('connecting');
    this.setLastError(null);
    void this.detectTransport().then((mode) => {
      if (mode === 'socket') {
        this.startSocketConnection();
      } else {
        this.ensureFirestoreBridge();
        if (this.latestProfile) {
          firestoreMultiplayer.activate(this.latestProfile);
        }
      }
    });
  }

  public disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.firestoreUnsub?.();
    this.firestoreUnsub = null;
    firestoreMultiplayer.disconnect();
    this.setLastError(null);
    this.setStatus('disconnected');
  }

  public updateProfile(profile: ClientProfilePayload): void {
    this.latestProfile = profile;
    if (this.resolvedMode === 'firebase') {
      void firestoreMultiplayer.updateProfile(profile);
      return;
    }
    if (this.socket?.connected) {
      void this.sendHello(profile);
    }
  }

  private waitForConnected(timeoutMs = 7000): Promise<boolean> {
    if (this.socket?.connected) return Promise.resolve(true);

    if (!this.socket && this.latestProfile) {
      this.startSocketConnection();
    } else if (this.socket && !this.socket.connected) {
      this.setStatus('reconnecting');
      this.socket.connect();
    }

    const socket = this.socket;
    if (!socket) return Promise.resolve(false);

    return new Promise((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        socket.off('connect', onConnect);
        resolve(ok);
      };
      const onConnect = () => done(true);
      const timer = window.setTimeout(() => done(false), timeoutMs);
      socket.once('connect', onConnect);
    });
  }

  private async emitWithAck<T>(
    event: string,
    payload?: unknown,
    autoWaitForConnect = true
  ): Promise<SocketResponse<T>> {
    if (!this.socket || !this.socket.connected) {
      if (!autoWaitForConnect) {
        return {
          ok: false,
          error: this.lastError ?? 'Not connected to the multiplayer server.',
        };
      }
      const connected = await this.waitForConnected(7000);
      if (!connected || !this.socket || !this.socket.connected) {
        return {
          ok: false,
          error:
            this.lastError ??
            'Could not connect to the multiplayer server. Please check your connection and try again.',
        };
      }
    }

    const socket = this.socket;
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        resolve({ ok: false, error: 'Server request timed out. Please try again.' });
      }, 7000);

      const handleAck = (res: SocketResponse<T>) => {
        window.clearTimeout(timer);
        resolve(res ?? { ok: false, error: 'Unexpected empty response.' });
      };

      if (payload === undefined) {
        socket.emit(event, handleAck);
      } else {
        socket.emit(event, payload, handleAck);
      }
    });
  }

  public async sendHello(profile: ClientProfilePayload): Promise<
    SocketResponse<{
      playerId: string;
      displayName: string;
      room: RoomStateView | null;
      publicRooms: PublicRoomSummary[];
    }>
  > {
    this.latestProfile = profile;
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      this.ensureFirestoreBridge();
      firestoreMultiplayer.activate(profile);
      const roomsRes = await firestoreMultiplayer.fetchPublicRooms();
      return {
        ok: true,
        data: {
          playerId: profile.playerId,
          displayName: profile.displayName,
          room: null,
          publicRooms: roomsRes.data ?? [],
        },
      };
    }

    const res = await this.emitWithAck<{
      playerId: string;
      displayName: string;
      room: RoomStateView | null;
      publicRooms: PublicRoomSummary[];
    }>('player:hello', profile, false);
    if (res.ok && res.data) {
      for (const l of this.listeners) {
        l.onPublicRooms?.(res.data.publicRooms);
        if (res.data.room) {
          this.lastKnownRoomCode = res.data.room.code;
          l.onRoomState?.(res.data.room);
        }
      }
    }
    return res;
  }

  public async fetchPublicRooms(): Promise<SocketResponse<PublicRoomSummary[]>> {
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      this.ensureFirestoreBridge();
      return firestoreMultiplayer.fetchPublicRooms();
    }
    return this.emitWithAck<PublicRoomSummary[]>('rooms:list', undefined, false);
  }

  public async fetchLeaderboard(): Promise<SocketResponse<LeaderboardEntry[]>> {
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      this.ensureFirestoreBridge();
      return firestoreMultiplayer.fetchLeaderboard();
    }
    return this.emitWithAck<LeaderboardEntry[]>('leaderboard:get', undefined, true);
  }

  public async createRoom(
    profile: ClientProfilePayload,
    settings: Partial<RoomSettings>
  ): Promise<SocketResponse<RoomStateView>> {
    this.latestProfile = profile;
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      this.ensureFirestoreBridge();
      firestoreMultiplayer.activate(profile);
      const res = await firestoreMultiplayer.createRoom(profile, settings);
      if (res.ok && res.data) this.lastKnownRoomCode = res.data.code;
      return res;
    }

    const res = await this.emitWithAck<RoomStateView>('room:create', { profile, settings }, true);
    if (res.ok && res.data) {
      this.lastKnownRoomCode = res.data.code;
    }
    return res;
  }

  public async joinRoom(
    profile: ClientProfilePayload,
    code: string
  ): Promise<SocketResponse<{ room: RoomStateView; rejoined: boolean }>> {
    this.latestProfile = profile;
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      this.ensureFirestoreBridge();
      firestoreMultiplayer.activate(profile);
      const res = await firestoreMultiplayer.joinRoom(profile, code);
      if (res.ok && res.data) this.lastKnownRoomCode = res.data.room.code;
      return res;
    }

    const res = await this.emitWithAck<{ room: RoomStateView; rejoined: boolean }>(
      'room:join',
      { profile, code },
      true
    );
    if (res.ok && res.data) {
      this.lastKnownRoomCode = res.data.room.code;
    }
    return res;
  }

  public async quickMatch(
    profile: ClientProfilePayload
  ): Promise<SocketResponse<{ room: RoomStateView; matched: boolean }>> {
    this.latestProfile = profile;
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      this.ensureFirestoreBridge();
      firestoreMultiplayer.activate(profile);
      const res = await firestoreMultiplayer.quickMatch(profile);
      if (res.ok && res.data) this.lastKnownRoomCode = res.data.room.code;
      return res;
    }

    const res = await this.emitWithAck<{ room: RoomStateView; matched: boolean }>(
      'room:quick_match',
      { profile },
      true
    );
    if (res.ok && res.data) {
      this.lastKnownRoomCode = res.data.room.code;
    }
    return res;
  }

  public async setReady(ready: boolean): Promise<SocketResponse<RoomStateView>> {
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      return firestoreMultiplayer.setReady(ready);
    }
    return this.emitWithAck<RoomStateView>('room:ready', { ready }, true);
  }

  public async updateRoomSettings(
    settings: Partial<RoomSettings>
  ): Promise<SocketResponse<RoomStateView>> {
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      return firestoreMultiplayer.updateRoomSettings(settings);
    }
    return this.emitWithAck<RoomStateView>('room:update_settings', settings, true);
  }

  public async startRace(): Promise<SocketResponse<RoomStateView>> {
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      return firestoreMultiplayer.startRace();
    }
    return this.emitWithAck<RoomStateView>('room:start', undefined, true);
  }

  public async returnToLobby(): Promise<SocketResponse<RoomStateView>> {
    const mode = await this.detectTransport();
    if (mode === 'firebase') {
      return firestoreMultiplayer.returnToLobby();
    }
    return this.emitWithAck<RoomStateView>('room:return_to_lobby', undefined, true);
  }

  public async leaveRoom(): Promise<SocketResponse<unknown>> {
    this.lastKnownRoomCode = null;
    if (this.resolvedMode === 'firebase') {
      return firestoreMultiplayer.leaveRoom();
    }
    return this.emitWithAck('room:leave', undefined, false);
  }

  public emitCarState(payload: ClientCarSyncPayload): void {
    if (this.resolvedMode === 'firebase') {
      firestoreMultiplayer.emitCarState(payload);
      return;
    }
    if (!this.socket?.connected) return;
    this.socket.volatile.emit('race:state', payload);
  }
}

export const multiplayerClient = new MultiplayerSocketClient();
