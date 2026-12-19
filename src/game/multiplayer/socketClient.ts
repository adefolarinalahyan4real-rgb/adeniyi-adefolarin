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

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface ClientProfilePayload {
  playerId: string;
  displayName: string;
  avatarId: string;
  avatarColor: string;
  carId: string;
  carColor: string;
  carSkin: CarSkinId;
}

export interface MultiplayerEvents {
  onStatusChange?: (status: ConnectionStatus) => void;
  onErrorChange?: (error: string | null) => void;
  onRoomState?: (room: RoomStateView) => void;
  onPublicRooms?: (rooms: PublicRoomSummary[]) => void;
  onRaceCountdown?: (payload: { room: RoomStateView; serverTime: number }) => void;
  onRaceSnapshot?: (snapshot: RaceSnapshotMessage) => void;
  onRaceResults?: (results: MultiplayerRaceResultView) => void;
  onLeaderboardUpdated?: (entries: LeaderboardEntry[]) => void;
}

class MultiplayerSocketClient {
  private socket: Socket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private lastError: string | null = null;
  private latestProfile: ClientProfilePayload | null = null;
  private listeners = new Set<MultiplayerEvents>();
  private lastKnownRoomCode: string | null = null;

  public getStatus(): ConnectionStatus {
    return this.status;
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
    listener.onStatusChange?.(this.status);
    listener.onErrorChange?.(this.lastError);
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

  public connect(profile: ClientProfilePayload): void {
    this.latestProfile = profile;
    if (this.socket) {
      if (!this.socket.connected) {
        this.setStatus('reconnecting');
        this.socket.connect();
      } else {
        void this.sendHello(profile);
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
      const msg = err?.message ? `Unable to reach server (${err.message}).` : 'Unable to reach multiplayer server.';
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

  public disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.setLastError(null);
    this.setStatus('disconnected');
  }

  public updateProfile(profile: ClientProfilePayload): void {
    this.latestProfile = profile;
    if (this.socket?.connected) {
      void this.sendHello(profile);
    }
  }

  private waitForConnected(timeoutMs = 7000): Promise<boolean> {
    if (this.socket?.connected) return Promise.resolve(true);

    if (!this.socket && this.latestProfile) {
      this.connect(this.latestProfile);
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
    return this.emitWithAck<PublicRoomSummary[]>('rooms:list', undefined, false);
  }

  public async fetchLeaderboard(): Promise<SocketResponse<LeaderboardEntry[]>> {
    return this.emitWithAck<LeaderboardEntry[]>('leaderboard:get', undefined, true);
  }

  public async createRoom(
    profile: ClientProfilePayload,
    settings: Partial<RoomSettings>
  ): Promise<SocketResponse<RoomStateView>> {
    this.latestProfile = profile;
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
    return this.emitWithAck<RoomStateView>('room:ready', { ready }, true);
  }

  public async updateRoomSettings(
    settings: Partial<RoomSettings>
  ): Promise<SocketResponse<RoomStateView>> {
    return this.emitWithAck<RoomStateView>('room:update_settings', settings, true);
  }

  public async startRace(): Promise<SocketResponse<RoomStateView>> {
    return this.emitWithAck<RoomStateView>('room:start', undefined, true);
  }

  public async returnToLobby(): Promise<SocketResponse<RoomStateView>> {
    return this.emitWithAck<RoomStateView>('room:return_to_lobby', undefined, true);
  }

  public async leaveRoom(): Promise<SocketResponse<unknown>> {
    this.lastKnownRoomCode = null;
    return this.emitWithAck('room:leave', undefined, false);
  }

  public emitCarState(payload: ClientCarSyncPayload): void {
    if (!this.socket?.connected) return;
    this.socket.volatile.emit('race:state', payload);
  }
}

export const multiplayerClient = new MultiplayerSocketClient();
