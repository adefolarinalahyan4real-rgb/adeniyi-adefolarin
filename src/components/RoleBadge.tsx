import { Crown, Shield, Youtube } from 'lucide-react';
import { getRoleBadgeMeta, type PlayerRole } from '../shared/roles';

interface RoleBadgeProps {
  role?: PlayerRole | null;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export function RoleBadge({ role, size = 'xs', className = '' }: RoleBadgeProps) {
  const meta = getRoleBadgeMeta(role);
  if (!meta) return null;

  const sizeClasses =
    size === 'md'
      ? 'px-2.5 py-0.5 text-xs gap-1'
      : size === 'sm'
        ? 'px-2 py-0.5 text-[10px] gap-1'
        : 'px-1.5 py-[1px] text-[9px] gap-0.5';

  const iconClass = size === 'md' ? 'w-3.5 h-3.5' : size === 'sm' ? 'w-3 h-3' : 'w-2.5 h-2.5';

  return (
    <span
      data-testid={`role-badge-${meta.role}`}
      className={`inline-flex items-center font-display font-black uppercase tracking-wider rounded border leading-none whitespace-nowrap shrink-0 shadow-sm ${sizeClasses} ${className}`}
      style={{
        background: meta.bgColor,
        borderColor: meta.borderColor,
        color: meta.textColor,
      }}
    >
      {meta.role === 'owner' && <Crown className={iconClass} />}
      {meta.role === 'admin' && <Shield className={iconClass} />}
      {meta.role === 'yt' && <Youtube className={iconClass} />}
      <span>{meta.label}</span>
    </span>
  );
}
