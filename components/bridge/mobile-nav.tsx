'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, ExternalLink } from 'lucide-react';
import { MOBILE_NAV_COPY, type NavLink } from '@/config/ui_config';
import { NavBadge } from './nav-badge';

const isExternal = (href: string) => /^(https?:)?\/\//.test(href) || href.startsWith('mailto:');

// Phone-only menu (hidden from `md` up, where the header shows the links inline).
// The wrapper is not positioned, so the panel anchors to the header and spans it
// with 16px gutters, like the wallet account menu.
export function MobileNav({ links }: { links: readonly NavLink[] }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // Close after navigating to another page.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Close on a click/tap outside the button + panel, or on Escape.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent | TouchEvent) => {
      if (anchorRef.current && !anchorRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('touchstart', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('touchstart', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!links.length) return null;

  const rowClass = (active: boolean) =>
    `flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-sm transition-colors ${
      active ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-white/5'
    }`;

  return (
    <div ref={anchorRef} className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? MOBILE_NAV_COPY.closeAria : MOBILE_NAV_COPY.openAria}
        className="ml-2 w-9 h-9 flex items-center justify-center rounded-xl glass-panel text-muted-foreground hover:text-foreground border border-white/10 hover:border-primary/50 transition-colors cursor-pointer"
      >
        {open ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
      </button>

      {open && (
        <nav className="absolute top-full mt-2 left-4 right-4 z-[110] bg-[#0c0e1e] border border-white/15 rounded-2xl p-2 shadow-xl shadow-black/40 animate-in fade-in slide-in-from-top-2 duration-150">
          {links.map((link) =>
            isExternal(link.href) ? (
              <a
                key={link.label}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className={rowClass(false)}
              >
                <span className="flex items-center gap-2">
                  {link.label}
                  {link.badge && <NavBadge text={link.badge} />}
                </span>
                <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
              </a>
            ) : (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={pathname === link.href ? 'page' : undefined}
                className={rowClass(pathname === link.href)}
              >
                <span className="flex items-center gap-2">
                  {link.label}
                  {link.badge && <NavBadge text={link.badge} />}
                </span>
              </Link>
            )
          )}
        </nav>
      )}
    </div>
  );
}
