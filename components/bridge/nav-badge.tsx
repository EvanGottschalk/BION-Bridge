import type { CSSProperties } from 'react';
import { NAV_BADGE_STYLE } from '@/config/ui_config';

// Small tag (e.g. "NEW") that highlights a nav link and wiggles periodically.
export function NavBadge({ text, className = '' }: { text: string; className?: string }) {
  return (
    <span
      className={`nav-badge inline-block rounded px-1.5 py-px text-[9px] font-bold leading-tight tracking-wider ${className}`}
      style={
        {
          background: NAV_BADGE_STYLE.background,
          color: NAV_BADGE_STYLE.color,
          '--nav-badge-cycle': `${NAV_BADGE_STYLE.wiggleEverySeconds}s`,
        } as CSSProperties
      }
    >
      {text}
    </span>
  );
}
