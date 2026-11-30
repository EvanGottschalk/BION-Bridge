'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  DOROTHY,
  DOROTHY_SHUFFLE_BUTTON,
  DOROTHY_SHUFFLE_COPY,
  FAUCET_COLORS,
  FAUCET_COPY,
  FAUCET_TYPEWRITER_MS_PER_CHAR,
} from '@/config/faucet_config';
import { DOROTHY_OUTFITS } from '@/config/dorothy_outfits';

interface DorothyDialogueProps {
  line: string;
  reducedMotion: boolean;
}

// Video-game NPC dialogue: Dorothy's portrait beside a box whose text types
// out one character at a time. Tapping the box reveals the full line.
export function DorothyDialogue({ line, reducedMotion }: DorothyDialogueProps) {
  const [shown, setShown] = useState(reducedMotion ? line.length : 0);

  useEffect(() => {
    if (reducedMotion) {
      setShown(line.length);
      return;
    }
    setShown(0);
    const id = window.setInterval(() => {
      setShown((n) => {
        if (n >= line.length) {
          window.clearInterval(id);
          return n;
        }
        return n + 1;
      });
    }, FAUCET_TYPEWRITER_MS_PER_CHAR);
    return () => window.clearInterval(id);
  }, [line, reducedMotion]);

  const speaking = shown < line.length;

  // ── Outfit shuffle ──
  const [outfitSrc, setOutfitSrc] = useState<string>(DOROTHY.image.src);
  const loadToken = useRef(0);
  const shuffleOutfit = () => {
    const options = DOROTHY_OUTFITS.filter((o) => o.src !== outfitSrc);
    if (!options.length) return;
    const next = options[Math.floor(Math.random() * options.length)].src;
    // Swap only once the new image has loaded, so the portrait never flashes empty.
    const token = ++loadToken.current;
    const img = new window.Image();
    img.onload = img.onerror = () => {
      if (token === loadToken.current) setOutfitSrc(next);
    };
    img.src = next;
  };

  // ── Hover: the frame grows downward (same width) to the full height of the
  // portrait column, covering the Shuffle button's slot, so the gap below it
  // matches the gap above. The image scales to show its full height there. ──
  const [expanded, setExpanded] = useState(false);
  const columnRef = useRef<HTMLDivElement>(null);
  const [column, setColumn] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = columnRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setColumn({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const zoom = DOROTHY.portraitZoom;
  const sideCrop = ((zoom - 1) / 2) * 100; // % of frame width cropped off each side (collapsed)
  const transition = reducedMotion ? 'none' : `all ${DOROTHY.portraitExpandMs}ms ease-out`;
  const open = expanded && column !== null;
  // Collapsed: zoomed, centered crop. Expanded: a square as tall as the column,
  // centered horizontally (sides cropped), top edge at the frame's top.
  const frameStyle: CSSProperties = column
    ? { height: open ? column.h : column.w, transition }
    : {};
  const imgStyle: CSSProperties = open
    ? { width: column.h, left: (column.w - column.h) / 2, top: 0, transition }
    : { width: `${zoom * 100}%`, left: `-${sideCrop}%`, top: `-${sideCrop}%`, transition };

  return (
    <div
      className="faucet-dialogue w-full flex items-stretch gap-3 sm:gap-4 rounded-2xl p-3 sm:p-4 glass-card"
      style={{ borderColor: FAUCET_COLORS.panelBorder, background: FAUCET_COLORS.scenePanel }}
    >
      <div ref={columnRef} className="relative shrink-0 w-16 sm:w-24 flex flex-col gap-1.5 sm:gap-2">
        {/* Square slot the collapsed portrait sits in; the frame itself floats so
            it can grow over the button without moving the layout. */}
        <div className="w-full aspect-square" aria-hidden />
        <button
          type="button"
          onClick={shuffleOutfit}
          aria-label={DOROTHY_SHUFFLE_COPY.aria}
          tabIndex={expanded ? -1 : 0}
          className={`w-full border py-[var(--shuffle-py)] sm:py-[var(--shuffle-py-sm)] text-[10px] sm:text-xs font-semibold leading-tight cursor-pointer transition-opacity hover:brightness-125 ${
            expanded ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          style={
            {
              borderColor: FAUCET_COLORS.walletEdge,
              color: FAUCET_COLORS.energy,
              background: FAUCET_COLORS.energySoft,
              paddingLeft: DOROTHY_SHUFFLE_BUTTON.paddingX,
              paddingRight: DOROTHY_SHUFFLE_BUTTON.paddingX,
              borderRadius: DOROTHY_SHUFFLE_BUTTON.borderRadius,
              '--shuffle-py': `${DOROTHY_SHUFFLE_BUTTON.paddingY}px`,
              '--shuffle-py-sm': `${DOROTHY_SHUFFLE_BUTTON.paddingYSm}px`,
            } as CSSProperties
          }
        >
          {DOROTHY_SHUFFLE_COPY.button}
        </button>

        <div
          onMouseEnter={() => setExpanded(true)}
          onMouseLeave={() => setExpanded(false)}
          className={`faucet-portrait absolute top-0 left-0 z-10 w-full aspect-square rounded-xl overflow-hidden ${speaking ? 'is-speaking' : ''}`}
          style={{ ...frameStyle, '--faucet-glow': FAUCET_COLORS.energyGlow } as CSSProperties}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={outfitSrc}
            alt={DOROTHY.name}
            className="absolute max-w-none h-auto aspect-square"
            style={imgStyle}
          />
          {/* Border + inner glow drawn on top, so the border never counts toward
              the frame's measured height. */}
          <div
            className="absolute inset-0 pointer-events-none rounded-xl border"
            style={{
              borderColor: FAUCET_COLORS.walletEdge,
              boxShadow: `inset 0 0 18px ${FAUCET_COLORS.energySoft}`,
            }}
          />
        </div>
      </div>

      {/* Tapping the text reveals the full line. */}
      <button
        type="button"
        onClick={() => setShown(line.length)}
        title={speaking ? FAUCET_COPY.skipHint : undefined}
        className="flex-1 min-w-0 flex flex-col text-left cursor-pointer"
      >
        <span className="flex items-baseline gap-2">
          <span className="text-sm sm:text-base font-semibold" style={{ color: FAUCET_COLORS.energy }}>
            {DOROTHY.name}
          </span>
          <span className="text-[10px] sm:text-xs uppercase tracking-wider text-muted-foreground">
            {DOROTHY.title}
          </span>
        </span>
        {/* The full line reserves height so the box doesn't grow while typing. */}
        <span className="block relative mt-1 text-sm sm:text-base leading-relaxed text-foreground/90">
          <span className="sr-only" aria-live="polite">
            {line}
          </span>
          <span className="invisible" aria-hidden>
            {line}
          </span>
          <span className="absolute inset-0" aria-hidden>
            {line.slice(0, shown)}
            {speaking && (
              <span className="faucet-caret inline-block w-[0.5ch] ml-px" style={{ background: FAUCET_COLORS.energy }}>
                &nbsp;
              </span>
            )}
          </span>
        </span>
      </button>
    </div>
  );
}
