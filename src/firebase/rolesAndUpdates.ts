import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { sanitizeHexColor, sanitizePlayerName } from '../shared/multiplayer';
import {
  isOwnerEmail,
  type PlayerRole,
  sanitizeRole,
  type UpdateCategory,
  VALID_UPDATE_CATEGORIES,
  validateYouTubeChannelUrl,
} from '../shared/roles';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface PlayerRoleRecord {
  userId: string;
  displayName: string;
  role: PlayerRole;
  nameTagColor: string;
  carColorOverride: string;
  ytChannelUrl: string;
  ytChannelName: string;
  ytVerified: boolean;
  grantedBy: string;
  updatedAtMs: number;
}

export interface GameUpdateRecord {
  id: string;
  title: string;
  version: string;
  message: string;
  category: UpdateCategory;
  authorName: string;
  authorRole: 'owner' | 'admin';
  authorUid: string;
  createdAtMs: number;
}

export interface YouTubeCheckResult {
  ok: boolean;
  isYouTuber: boolean;
  needsManualReview?: boolean;
  channelUrl: string;
  channelName: string;
  reason: string;
}

function toMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function normalizeRoleDoc(userId: string, d: Record<string, unknown>): PlayerRoleRecord {
  const safeName = sanitizePlayerName(d.displayName);
  const carColorRaw = typeof d.carColorOverride === 'string' ? d.carColorOverride : '';
  return {
    userId,
    displayName: safeName.valid ? safeName.name : 'Racer',
    role: sanitizeRole(d.role),
    nameTagColor: sanitizeHexColor(d.nameTagColor, '#F8FAFC'),
    carColorOverride: /^#[0-9A-Fa-f]{6}$/.test(carColorRaw) ? carColorRaw.toUpperCase() : '',
    ytChannelUrl: typeof d.ytChannelUrl === 'string' ? d.ytChannelUrl.slice(0, 256) : '',
    ytChannelName: typeof d.ytChannelName === 'string' ? d.ytChannelName.slice(0, 64) : '',
    ytVerified: Boolean(d.ytVerified),
    grantedBy: typeof d.grantedBy === 'string' ? d.grantedBy.slice(0, 128) : '',
    updatedAtMs: toMs(d.updatedAt),
  };
}

function sanitizeUpdateCategory(raw: unknown): UpdateCategory {
  if (typeof raw === 'string' && VALID_UPDATE_CATEGORIES.includes(raw as UpdateCategory)) {
    return raw as UpdateCategory;
  }
  return 'update';
}

export async function ensurePlayerRoleDoc(
  user: User,
  displayName: string,
  preferredNameColor?: string
): Promise<PlayerRoleRecord> {
  const uid = user.uid;
  const isOwner = isOwnerEmail(user.email, user.emailVerified);
  const path = `playerRoles/${uid}`;
  const ref = doc(db, 'playerRoles', uid);
  const nameRes = sanitizePlayerName(displayName);
  const safeName = nameRes.valid ? nameRes.name : 'Racer';

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (snap.exists()) {
    const existing = normalizeRoleDoc(uid, snap.data() as Record<string, unknown>);
    const patch: Record<string, unknown> = {};
    if (existing.displayName !== safeName) {
      patch.displayName = safeName;
    }
    if (isOwner && existing.role !== 'owner') {
      patch.role = 'owner';
      patch.grantedBy = uid;
    }
    if (Object.keys(patch).length > 0) {
      try {
        await updateDoc(ref, {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal profile label sync
      }
      return {
        ...existing,
        displayName: safeName,
        role: isOwner ? 'owner' : existing.role,
      };
    }
    return existing;
  }

  const defaultColor = sanitizeHexColor(
    preferredNameColor,
    isOwner ? '#FACC15' : '#F8FAFC'
  );
  const payload = {
    userId: uid,
    displayName: safeName,
    role: (isOwner ? 'owner' : 'player') as PlayerRole,
    nameTagColor: defaultColor,
    carColorOverride: '',
    ytChannelUrl: '',
    ytChannelName: '',
    ytVerified: false,
    grantedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return {
    userId: uid,
    displayName: safeName,
    role: isOwner ? 'owner' : 'player',
    nameTagColor: defaultColor,
    carColorOverride: '',
    ytChannelUrl: '',
    ytChannelName: '',
    ytVerified: false,
    grantedBy: '',
    updatedAtMs: Date.now(),
  };
}

export function subscribeMyPlayerRole(
  uid: string,
  onChange: (record: PlayerRoleRecord | null) => void
): Unsubscribe {
  const ref = doc(db, 'playerRoles', uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(normalizeRoleDoc(uid, snap.data() as Record<string, unknown>));
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, `playerRoles/${uid}`);
    }
  );
}

export function subscribeAllPlayerRoles(
  onChange: (records: PlayerRoleRecord[]) => void,
  onError?: (msg: string) => void
): Unsubscribe {
  const q = query(collection(db, 'playerRoles'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: PlayerRoleRecord[] = [];
      snap.forEach((docSnap) => {
        list.push(normalizeRoleDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      const rankOrder: Record<PlayerRole, number> = { owner: 0, admin: 1, yt: 2, player: 3 };
      list.sort((a, b) => {
        const diff = rankOrder[a.role] - rankOrder[b.role];
        if (diff !== 0) return diff;
        return b.updatedAtMs - a.updatedAtMs;
      });
      onChange(list);
    },
    (err) => {
      onError?.(err instanceof Error ? err.message : 'Unable to load player directory.');
    }
  );
}

export async function updateOwnRoleStyle(
  uid: string,
  updates: { displayName?: string; nameTagColor?: string; carColorOverride?: string }
): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName) {
    const check = sanitizePlayerName(updates.displayName);
    if (check.valid) patch.displayName = check.name;
  }
  if (updates.nameTagColor) {
    patch.nameTagColor = sanitizeHexColor(updates.nameTagColor, '#F8FAFC');
  }
  if (typeof updates.carColorOverride === 'string') {
    patch.carColorOverride = /^#[0-9A-Fa-f]{6}$/.test(updates.carColorOverride)
      ? updates.carColorOverride.toUpperCase()
      : '';
  }
  try {
    await updateDoc(doc(db, 'playerRoles', uid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `playerRoles/${uid}`);
  }
}

export async function submitYtChannelRequest(
  uid: string,
  channelUrl: string,
  channelName: string
): Promise<void> {
  const check = validateYouTubeChannelUrl(channelUrl);
  if (!check.valid) {
    throw new Error(check.error ?? 'Invalid YouTube channel URL.');
  }
  const safeName = (channelName || check.handleOrId).replace(/[<>"'`\\]/g, '').trim().slice(0, 64);
  try {
    await updateDoc(doc(db, 'playerRoles', uid), {
      ytChannelUrl: check.normalizedUrl.slice(0, 256),
      ytChannelName: safeName,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `playerRoles/${uid}`);
  }
}

export async function managePlayerRole(
  actorUid: string,
  targetUid: string,
  updates: {
    role: 'player' | 'yt' | 'admin';
    ytVerified?: boolean;
    ytChannelUrl?: string;
    ytChannelName?: string;
    nameTagColor?: string;
    carColorOverride?: string;
  }
): Promise<void> {
  const patch: Record<string, unknown> = {
    role: updates.role,
    grantedBy: actorUid,
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.ytVerified === 'boolean') {
    patch.ytVerified = updates.ytVerified;
  }
  if (typeof updates.ytChannelUrl === 'string') {
    patch.ytChannelUrl = updates.ytChannelUrl.slice(0, 256);
  }
  if (typeof updates.ytChannelName === 'string') {
    patch.ytChannelName = updates.ytChannelName.slice(0, 64);
  }
  if (typeof updates.nameTagColor === 'string') {
    patch.nameTagColor = sanitizeHexColor(updates.nameTagColor, '#F8FAFC');
  }
  if (typeof updates.carColorOverride === 'string') {
    patch.carColorOverride = /^#[0-9A-Fa-f]{6}$/.test(updates.carColorOverride)
      ? updates.carColorOverride.toUpperCase()
      : '';
  }

  try {
    await updateDoc(doc(db, 'playerRoles', targetUid), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `playerRoles/${targetUid}`);
  }
}

export function subscribeGameUpdates(
  onChange: (updates: GameUpdateRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'gameUpdates'), orderBy('createdAt', 'desc'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items: GameUpdateRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        items.push({
          id: typeof d.id === 'string' ? d.id : docSnap.id,
          title: typeof d.title === 'string' ? d.title : 'Game Update',
          version: typeof d.version === 'string' ? d.version : 'v1.0',
          message: typeof d.message === 'string' ? d.message : '',
          category: sanitizeUpdateCategory(d.category),
          authorName: typeof d.authorName === 'string' ? d.authorName : 'Owner',
          authorRole: d.authorRole === 'admin' ? 'admin' : 'owner',
          authorUid: typeof d.authorUid === 'string' ? d.authorUid : '',
          createdAtMs: toMs(d.createdAt),
        });
      });
      onChange(items);
    },
    (err) => {
      console.warn('Game updates subscription error:', err);
    }
  );
}

export async function createGameUpdate(
  user: User,
  authorName: string,
  input: {
    title: string;
    version: string;
    message: string;
    category: UpdateCategory;
  }
): Promise<GameUpdateRecord> {
  const cleanTitle = input.title.trim().slice(0, 80);
  const cleanVersion = input.version.trim().slice(0, 20) || 'v1.0';
  const cleanMessage = input.message.trim().slice(0, 1000);
  if (cleanTitle.length < 3) throw new Error('Update title must be at least 3 characters.');
  if (cleanMessage.length < 3) throw new Error('Update message must be at least 3 characters.');

  const safeAuthor = sanitizePlayerName(authorName);
  const id = `upd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const payload = {
    id,
    title: cleanTitle,
    version: cleanVersion,
    message: cleanMessage,
    category: sanitizeUpdateCategory(input.category),
    authorName: safeAuthor.valid ? safeAuthor.name : 'Owner',
    authorRole: 'owner' as const,
    authorUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'gameUpdates', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gameUpdates/${id}`);
  }

  return {
    ...payload,
    createdAtMs: Date.now(),
  };
}

export async function deleteGameUpdate(updateId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'gameUpdates', updateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gameUpdates/${updateId}`);
  }
}

/**
 * Verifies a YouTube channel URL via the server-side /api/verify-youtube check
 * when running on Node.js Express, or validates the format cleanly on static hosts.
 */
export async function verifyYouTubeChannel(
  rawUrl: string,
  hasNodeBackend: boolean
): Promise<YouTubeCheckResult> {
  const validation = validateYouTubeChannelUrl(rawUrl);
  if (!validation.valid) {
    return {
      ok: false,
      isYouTuber: false,
      channelUrl: '',
      channelName: '',
      reason: validation.error ?? 'Enter a valid YouTube channel URL.',
    };
  }

  if (!hasNodeBackend) {
    return {
      ok: true,
      isYouTuber: false,
      needsManualReview: true,
      channelUrl: validation.normalizedUrl,
      channelName: validation.handleOrId,
      reason: 'Channel URL format verified! Submit it for quick Owner/Admin confirmation.',
    };
  }

  try {
    const res = await fetch('/api/verify-youtube', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: validation.normalizedUrl }),
    });
    if (!res.ok) {
      return {
        ok: true,
        isYouTuber: false,
        needsManualReview: true,
        channelUrl: validation.normalizedUrl,
        channelName: validation.handleOrId,
        reason: 'Could not reach YouTube verifier. Saved for Owner/Admin review.',
      };
    }
    const data = (await res.json()) as Partial<YouTubeCheckResult>;
    return {
      ok: Boolean(data.ok),
      isYouTuber: Boolean(data.isYouTuber),
      needsManualReview: Boolean(data.needsManualReview),
      channelUrl: data.channelUrl || validation.normalizedUrl,
      channelName: data.channelName || validation.handleOrId,
      reason: data.reason || 'Checked channel URL.',
    };
  } catch {
    return {
      ok: true,
      isYouTuber: false,
      needsManualReview: true,
      channelUrl: validation.normalizedUrl,
      channelName: validation.handleOrId,
      reason: 'Network error while checking YouTube. Saved for Owner/Admin review.',
    };
  }
}
