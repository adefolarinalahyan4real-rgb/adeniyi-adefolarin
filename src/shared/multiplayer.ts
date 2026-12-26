import type { CarSkinId, TrackThemeId } from '../game/types';
import type { PlayerRole } from './roles';

export interface AvatarOption {
  id: string;
  label: string;
  symbol: string;
  defaultColor: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'helmet_apex', label: 'Apex', symbol: 'A', defaultColor: '#0EA5E9' },
  { id: 'helmet_blaze', label: 'Blaze', symbol: 'B', defaultColor: '#F97316' },
  { id: 'helmet_bolt', label: 'Volt', symbol: 'V', defaultColor: '#FACC15' },
  { id: 'helmet_nitro', label: 'Nitro', symbol: 'N', defaultColor: '#EF4444' },
  { id: 'helmet_drift', label: 'Drift', symbol: 'D', defaultColor: '#10B981' },
  { id: 'helmet_turbo', label: 'Turbo', symbol: 'T', defaultColor: '#8B5CF6' },
  { id: 'helmet_nova', label: 'Nova', symbol: 'X', defaultColor: '#EC4899' },
  { id: 'helmet_titan', label: 'Titan', symbol: 'Z', defaultColor: '#06B6D4' },
];

export const PROFILE_COLORS = [
  '#0EA5E9',
  '#F97316',
  '#FACC15',
  '#EF4444',
  '#10B981',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#F8FAFC',
  '#84CC16',
];

export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 16;

export interface PlayerProfile {
  playerId: string;
  displayName: string;
  hasChosenName: boolean;
  avatarId: string;
  avatarColor: string;
}

export function sanitizePlayerName(raw: unknown): {
  valid: boolean;
  name: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return { valid: false, name: '', error: 'Name must be text.' };
  }

  // Strip HTML tags, angle brackets, control chars, and collapse whitespace
  const stripped = raw
    .replace(/<[^>]*>/g, '')
    .replace(/[<>'"`\\\/{}\[\]]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (stripped.length < MIN_NAME_LENGTH) {
    return {
      valid: false,
      name: stripped,
      error: `Name must be at least ${MIN_NAME_LENGTH} characters.`,
    };
  }

  if (stripped.length > MAX_NAME_LENGTH) {
    return {
      valid: false,
      name: stripped.slice(0, MAX_NAME_LENGTH).trim(),
      error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.`,
    };
  }

  // Allow safe alphanumeric characters, spaces, underscores, hyphens, and dots
  const safeOnly = stripped.replace(/[^a-zA-Z0-9 _\-.]/g, '').trim();
  if (safeOnly.length < MIN_NAME_LENGTH) {
    return {
      valid: false,
      name: safeOnly,
      error: 'Use letters, numbers, spaces, - or _.',
    };
  }

  return { valid: true, name: safeOnly };
}

export function sanitizeHexColor(raw: unknown, fallback = '#0EA5E9'): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toUpperCase();
  }
  return fallback;
}

export function sanitizeAvatarId(raw: unknown): string {
  if (typeof raw === 'string' && AVATAR_OPTIONS.some((a) => a.id === raw)) {
    return raw;
  }
  return AVATAR_OPTIONS[0].id;
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .toUpperCase()
    .replace(/\b(ROOM|CODE)\b/g, ' ')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export function generateGuestPlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `usr_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `usr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

const TAB_MP_ID_KEY = 'usr_tab_mp_player_id_v1';

/**
 * Generates a multiplayer seat ID persisted per browser tab via sessionStorage.
 * - Reloading the same tab preserves the ID so reconnection restores the seat.
 * - Opening a second tab (even with the same browser or Google account) gets a
 *   distinct seat ID so both players can create, join, and race each other.
 */
export function getOrCreateTabPlayerId(): string {
  try {
    if (typeof sessionStorage !== 'undefined') {
      const existing = sessionStorage.getItem(TAB_MP_ID_KEY);
      if (existing && sanitizePlayerId(existing)) {
        return existing;
      }
      const fresh = generateGuestPlayerId();
      sessionStorage.setItem(TAB_MP_ID_KEY, fresh);
      return fresh;
    }
  } catch {
    // Fallback if sessionStorage is unavailable in restricted contexts
  }
  return generateGuestPlayerId();
}

export function sanitizePlayerId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (/^[a-zA-Z0-9_-]{6,128}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export interface RoomSettings {
  trackId: TrackThemeId;
  laps: number;
  maxPlayers: number;
  isPublic: boolean;
}

export type RoomStatus = 'waiting' | 'countdown' | 'racing' | 'finished';

export interface RoomPlayerView {
  playerId: string;
  displayName: string;
  avatarId: string;
  avatarColor: string;
  carId: string;
  carName: string;
  carColor: string;
  carSkin: CarSkinId;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
  gridIndex: number;
  lap: number;
  position: number;
  raceState: 'RACING' | 'FINISHED';
  finishTimeMs: number;
  finishOrder: number;
  disconnectedAt: number | null;
  role?: PlayerRole;
  nameTagColor?: string;
}

export interface RoomStateView {
  code: string;
  hostPlayerId: string;
  status: RoomStatus;
  settings: RoomSettings;
  players: RoomPlayerView[];
  raceStartAt: number | null; // Epoch ms when countdown ends & GO! starts
  firstFinishAt: number | null;
  raceEndsAt: number | null;
  results: MultiplayerRaceResultView | null;
  createdAt: number;
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  trackId: TrackThemeId;
  laps: number;
  playerCount: number;
  maxPlayers: number;
  status: RoomStatus;
}

export interface ClientCarSyncPayload {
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
  seq: number;
}

export interface ServerRacerSnapshot {
  playerId: string;
  displayName: string;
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
  checkpointsCleared: 0 | 1 | 2 | 3;
  totalProgress: number;
  position: number;
  raceState: 'RACING' | 'FINISHED';
  finishTimeMs: number;
  finishOrder: number;
  connected: boolean;
  role?: PlayerRole;
  nameTagColor?: string;
}

export interface RaceSnapshotMessage {
  roomCode: string;
  serverTime: number;
  elapsedMs: number;
  racers: ServerRacerSnapshot[];
}

export interface MultiplayerStandingRow {
  playerId: string;
  displayName: string;
  avatarId: string;
  avatarColor: string;
  carId: string;
  carName: string;
  carColor: string;
  position: number;
  finishTimeMs: number;
  completedLaps: number;
  totalLaps: number;
  finished: boolean;
  connected: boolean;
  role?: PlayerRole;
  nameTagColor?: string;
}

export interface MultiplayerRaceResultView {
  roomCode: string;
  trackId: TrackThemeId;
  laps: number;
  finishedAt: number;
  winnerPlayerId: string;
  winnerName: string;
  winnerCarName: string;
  standings: MultiplayerStandingRow[];
}

export interface LeaderboardEntry {
  playerId: string;
  displayName: string;
  avatarId: string;
  avatarColor: string;
  lastCarName: string;
  wins: number;
  races: number;
  podiums: number;
  bestFinish: number;
  points: number;
  updatedAt: number;
  role?: PlayerRole;
  nameTagColor?: string;
}

export interface SocketResponse<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}

export const MULTIPLAYER_DISCONNECT_GRACE_LOBBY_MS = 20_000;
export const MULTIPLAYER_DISCONNECT_GRACE_RACE_MS = 30_000;
export const MULTIPLAYER_FINISH_GRACE_MS = 25_000;
export const MULTIPLAYER_COUNTDOWN_MS = 3_000;
