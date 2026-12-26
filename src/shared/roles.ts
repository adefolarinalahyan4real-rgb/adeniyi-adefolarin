export const OWNER_EMAIL = 'adefolarinalahyan4real@gmail.com';

export type PlayerRole = 'player' | 'yt' | 'admin' | 'owner';

export type UpdateCategory = 'update' | 'cars' | 'multiplayer' | 'fix' | 'event';

export const VALID_PLAYER_ROLES: readonly PlayerRole[] = ['player', 'yt', 'admin', 'owner'] as const;

export const VALID_UPDATE_CATEGORIES: readonly UpdateCategory[] = [
  'update',
  'cars',
  'multiplayer',
  'fix',
  'event',
] as const;

export const COLORFUL_NAME_TAG_COLORS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#FACC15', label: 'Owner Gold' },
  { hex: '#EF4444', label: 'YT Red' },
  { hex: '#38BDF8', label: 'Admin Cyan' },
  { hex: '#EC4899', label: 'Hot Pink' },
  { hex: '#A855F7', label: 'Neon Purple' },
  { hex: '#22C55E', label: 'Turbo Green' },
  { hex: '#F97316', label: 'Solar Orange' },
  { hex: '#F8FAFC', label: 'Crisp White' },
  { hex: '#14B8A6', label: 'Aqua Pulse' },
  { hex: '#F43F5E', label: 'Crimson Glow' },
];

export const COLORFUL_CAR_PRESETS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#FF1744', label: 'YT Hyper Red' },
  { hex: '#FFFFFF', label: 'Creator White' },
  { hex: '#FFD600', label: 'Royal Gold' },
  { hex: '#00E5FF', label: 'Electric Cyan' },
  { hex: '#FF4081', label: 'Neon Magenta' },
  { hex: '#7C4DFF', label: 'Ultra Violet' },
  { hex: '#00E676', label: 'Hyper Lime' },
  { hex: '#FF6D00', label: 'Blaze Orange' },
];

export interface RoleBadgeMeta {
  role: PlayerRole;
  label: string;
  shortTag: string;
  textColor: string;
  bgColor: string;
  borderColor: string;
  defaultNameColor: string;
}

export function sanitizeRole(raw: unknown): PlayerRole {
  if (raw === 'owner' || raw === 'admin' || raw === 'yt' || raw === 'player') {
    return raw;
  }
  return 'player';
}

export function isOwnerEmail(email: string | null | undefined, emailVerified = true): boolean {
  if (!emailVerified || typeof email !== 'string') return false;
  return email.trim().toLowerCase() === OWNER_EMAIL;
}

export function isStaffRole(role: PlayerRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

export function isYtOrHigher(role: PlayerRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin' || role === 'yt';
}

export function canAccessSpecialCar(
  requiredRole: 'yt' | 'admin' | 'owner' | undefined,
  role: PlayerRole | null | undefined,
  isOwner: boolean
): boolean {
  if (isOwner || role === 'owner') return true;
  if (!requiredRole) return true;
  if (requiredRole === 'owner') return false;
  if (requiredRole === 'admin') return role === 'admin';
  if (requiredRole === 'yt') return role === 'yt' || role === 'admin';
  return false;
}

export function canManageTargetRole(
  actorRole: PlayerRole | null | undefined,
  actorIsOwner: boolean,
  targetCurrentRole: PlayerRole,
  nextRole: PlayerRole
): { allowed: boolean; reason?: string } {
  const effectiveActor: PlayerRole = actorIsOwner ? 'owner' : sanitizeRole(actorRole);
  if (effectiveActor !== 'owner' && effectiveActor !== 'admin') {
    return { allowed: false, reason: 'Only Owner or Admins can manage player ranks.' };
  }
  if (targetCurrentRole === 'owner' && effectiveActor !== 'owner') {
    return { allowed: false, reason: 'Nobody can modify the Owner account.' };
  }
  if (nextRole === 'owner') {
    return { allowed: false, reason: 'Owner rank is strictly reserved for the verified Owner email.' };
  }
  return { allowed: true };
}

export function getRoleBadgeMeta(role: PlayerRole | null | undefined): RoleBadgeMeta | null {
  switch (role) {
    case 'owner':
      return {
        role: 'owner',
        label: 'OWNER',
        shortTag: '[OWNER]',
        textColor: '#FEF08A',
        bgColor: 'linear-gradient(90deg, #DC2626 0%, #F59E0B 50%, #7C3AED 100%)',
        borderColor: '#FDE047',
        defaultNameColor: '#FACC15',
      };
    case 'admin':
      return {
        role: 'admin',
        label: 'ADMIN',
        shortTag: '[ADMIN]',
        textColor: '#E0F2FE',
        bgColor: 'linear-gradient(90deg, #0284C7 0%, #4F46E5 100%)',
        borderColor: '#38BDF8',
        defaultNameColor: '#38BDF8',
      };
    case 'yt':
      return {
        role: 'yt',
        label: 'YT',
        shortTag: '[YT]',
        textColor: '#FFFFFF',
        bgColor: 'linear-gradient(90deg, #DC2626 0%, #EF4444 100%)',
        borderColor: '#FFFFFF',
        defaultNameColor: '#FF4D4D',
      };
    default:
      return null;
  }
}

export function formatTaggedName(name: string, role?: PlayerRole | null): string {
  const meta = getRoleBadgeMeta(role);
  if (!meta) return name;
  return `${meta.shortTag} ${name}`;
}

export interface YouTubeUrlValidation {
  valid: boolean;
  normalizedUrl: string;
  handleOrId: string;
  error?: string;
}

const ALLOWED_YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);

/**
 * Strictly validates YouTube channel URLs (HTTPS only, allowlisted YouTube hosts,
 * valid channel path format: /@handle, /channel/UC..., /c/name, or /user/name).
 */
export function validateYouTubeChannelUrl(raw: unknown): YouTubeUrlValidation {
  if (typeof raw !== 'string') {
    return { valid: false, normalizedUrl: '', handleOrId: '', error: 'Enter a YouTube channel URL.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', handleOrId: '', error: 'Enter a YouTube channel URL.' };
  }
  if (trimmed.length > 256) {
    return { valid: false, normalizedUrl: '', handleOrId: '', error: 'URL is too long (max 256 characters).' };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (candidate.startsWith('@')) {
      candidate = `https://www.youtube.com/${candidate}`;
    } else if (/^(www\.|m\.)?youtube\.com\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return {
        valid: false,
        normalizedUrl: '',
        handleOrId: '',
        error: 'Use a valid YouTube channel link like https://www.youtube.com/@YourChannel',
      };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      handleOrId: '',
      error: 'Invalid URL format. Example: https://www.youtube.com/@YourChannel',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, normalizedUrl: '', handleOrId: '', error: 'Only HTTPS YouTube links are allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return {
      valid: false,
      normalizedUrl: '',
      handleOrId: '',
      error: 'Link must be on youtube.com (e.g. https://www.youtube.com/@YourChannel).',
    };
  }

  const path = parsed.pathname.replace(/\/+$/, '');
  const handleMatch = path.match(/^\/@([A-Za-z0-9_.\-]{2,64})$/);
  const channelIdMatch = path.match(/^\/channel\/(UC[A-Za-z0-9_\-]{10,48})$/);
  const customMatch = path.match(/^\/c\/([A-Za-z0-9_.\-]{2,64})$/);
  const userMatch = path.match(/^\/user\/([A-Za-z0-9_.\-]{2,64})$/);

  const matched = handleMatch ?? channelIdMatch ?? customMatch ?? userMatch;
  if (!matched) {
    return {
      valid: false,
      normalizedUrl: '',
      handleOrId: '',
      error: 'Use a channel URL ending in /@handle, /channel/UC..., /c/name, or /user/name.',
    };
  }

  const canonicalPath = handleMatch
    ? `/@${handleMatch[1]}`
    : channelIdMatch
      ? `/channel/${channelIdMatch[1]}`
      : customMatch
        ? `/c/${customMatch[1]}`
        : `/user/${userMatch![1]}`;

  return {
    valid: true,
    normalizedUrl: `https://www.youtube.com${canonicalPath}`,
    handleOrId: handleMatch ? `@${handleMatch[1]}` : matched[1],
  };
}
