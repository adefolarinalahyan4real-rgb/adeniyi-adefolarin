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
  private latestProfile: ClientProfilePayload | null = null;
  private listeners = new Set<MultiplayerEvents>();
  private lastKnownRoomCode: string | null = null;

  public getStatus(): ConnectionStatus {
    return this.status;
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
    const socket = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });

    socket.on('connect', () => {
      this.setStatus('connected');
      if (this.latestProfile) {
        void this.sendHello(this.latestProfile);
      }
    });

    socket.on('disconnect', () => {
      this.setStatus('reconnecting');
    });

    socket.on('connect_error', () => {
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
    this.setStatus('disconnected');
  }

  public updateProfile(profile: ClientProfilePayload): void {
    this.latestProfile = profile;
    if (this.socket?.connected) {
      void this.sendHello(profile);
    }
  }

  private emitWithAck<T>(event: string, payload?: unknown): Promise<SocketResponse<T>> {
    return new Promise((resolve) => {
      if (!this.socket || !this.socket.connected) {
        resolve({ ok: false, error: 'Not connected to the multiplayer server.' });
        return;
      }
      const timer = window.setTimeout(() => {
        resolve({ ok: false, error: 'Server request timed out. Please try again.' });
      }, 6000);

      const handleAck = (res: SocketResponse<T>) => {
        window.clearTimeout(timer);
        resolve(res ?? { ok: false, error: 'Unexpected empty response.' });
      };

      if (payload === undefined) {
        this.socket.emit(event, handleAck);
      } else {
        this.socket.emit(event, payload, handleAck);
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
    }>('player:hello', profile);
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
    return this.emitWithAck<PublicRoomSummary[]>('rooms:list');
  }

  public async fetchLeaderboard(): Promise<SocketResponse<LeaderboardEntry[]>> {
    return this.emitWithAck<LeaderboardEntry[]>('leaderboard:get');
  }

  public async createRoom(
    profile: ClientProfilePayload,
    settings: Partial<RoomSettings>
  ): Promise<SocketResponse<RoomStateView>> {
    this.latestProfile = profile;
    const res = await this.emitWithAck<RoomStateView>('room:create', { profile, settings });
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
    const res = await this.emitWithAck<{ room: RoomStateView; rejoined: boolean }>('room:join', {
      profile,
      code,
    });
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
      { profile }
    );
    if (res.ok && res.data) {
      this.lastKnownRoomCode = res.data.room.code;
    }
    return res;
  }

  public async setReady(ready: boolean): Promise<SocketResponse<RoomStateView>> {
    return this.emitWithAck<RoomStateView>('room:ready', { ready });
  }

  public async updateRoomSettings(
    settings: Partial<RoomSettings>
  ): Promise<SocketResponse<RoomStateView>> {
    return this.emitWithAck<RoomStateView>('room:update_settings', settings);
  }

  public async startRace(): Promise<SocketResponse<RoomStateView>> {
    return this.emitWithAck<RoomStateView>('room:start');
  }

  public async returnToLobby(): Promise<SocketResponse<RoomStateView>> {
    return this.emitWithAck<RoomStateView>('room:return_to_lobby');
  }

  public async leaveRoom(): Promise<SocketResponse<unknown>> {
    this.lastKnownRoomCode = null;
    return this.emitWithAck('room:leave');
  }

  public emitCarState(payload: ClientCarSyncPayload): void {
    if (!this.socket?.connected) return;
    this.socket.volatile.emit('race:state', payload);
  }
}

export const multiplayerClient = new MultiplayerSocketClient();
