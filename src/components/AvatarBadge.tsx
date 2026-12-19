import { AVATAR_OPTIONS } from '../shared/multiplayer';

interface AvatarBadgeProps {
  avatarId: string;
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px] rounded-md',
  sm: 'w-8 h-8 text-xs rounded-lg',
  md: 'w-10 h-10 text-sm rounded-xl',
  lg: 'w-14 h-14 text-xl rounded-2xl',
};

export function AvatarBadge({ avatarId, color, size = 'md', className = '' }: AvatarBadgeProps) {
  const option = AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];

  return (
    <div
      className={`relative shrink-0 inline-flex items-center justify-center font-display font-bold select-none border border-white/25 shadow-sm overflow-hidden ${SIZE_CLASSES[size]} ${className}`}
      style={{
        background: `linear-gradient(145deg, ${color} 0%, #090D16 140%)`,
      }}
      title={option.label}
      aria-label={`${option.label} avatar`}
    >
      {/* Subtle racing helmet visor stripe */}
      <svg
        viewBox="0 0 36 36"
        className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
        aria-hidden="true"
      >
        <path d="M0 10 L36 2 L36 12 L0 20 Z" fill="#FFFFFF" />
        <path d="M0 28 L36 20 L36 26 L0 34 Z" fill="#090D16" />
      </svg>
      <span className="relative z-10 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] leading-none">
        {option.symbol}
      </span>
    </div>
  );
}
