/**
 * Material 3 Expressive building blocks for cards: real M3 colour roles from the picked colour,
 * the expressive shape family (cookie, clover, sunny, burst…) and the wavy line of M3's
 * progress indicators.
 */
import { Hct, MaterialDynamicColors, SchemeMonochrome, SchemeTonalSpot, argbFromHex, hexFromArgb, type DynamicScheme } from '@material/material-color-utilities';
import { isMono } from './palette';
import type { CardOptions } from './types';

type Ctx = CanvasRenderingContext2D;

export type M3Colors = {
  surface: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  onSurface: string;
  onSurfaceVariant: string;
  outlineVariant: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;
};

const cache = new Map<string, M3Colors>();

/** The M3 (2025 spec) tonal-spot scheme seeded by the picked colour; Mono gives the monochrome scheme. */
export function m3Colors(opts: Pick<CardOptions, 'accent' | 'theme'>): M3Colors {
  const key = `${opts.accent}|${opts.theme}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const dark = opts.theme === 'dark';
  const seed = Hct.fromInt(argbFromHex(isMono(opts.accent) ? '#5F6368' : opts.accent));
  const scheme: DynamicScheme = isMono(opts.accent)
    ? new SchemeMonochrome(seed, dark, 0, '2025', 'phone')
    : new SchemeTonalSpot(seed, dark, 0, '2025', 'phone');
  const c = MaterialDynamicColors;
  const hex = (d: { getArgb(s: DynamicScheme): number }) => hexFromArgb(d.getArgb(scheme));
  const out: M3Colors = {
    surface: hex(c.surface),
    surfaceContainerLow: hex(c.surfaceContainerLow),
    surfaceContainer: hex(c.surfaceContainer),
    surfaceContainerHigh: hex(c.surfaceContainerHigh),
    surfaceContainerHighest: hex(c.surfaceContainerHighest),
    onSurface: hex(c.onSurface),
    onSurfaceVariant: hex(c.onSurfaceVariant),
    outlineVariant: hex(c.outlineVariant),
    primary: hex(c.primary),
    onPrimary: hex(c.onPrimary),
    primaryContainer: hex(c.primaryContainer),
    onPrimaryContainer: hex(c.onPrimaryContainer),
    secondaryContainer: hex(c.secondaryContainer),
    onSecondaryContainer: hex(c.onSecondaryContainer),
    tertiary: hex(c.tertiary),
    tertiaryContainer: hex(c.tertiaryContainer),
    onTertiaryContainer: hex(c.onTertiaryContainer),
  };
  cache.set(key, out);
  return out;
}

// ── Shapes ────────────────────────────────────────────────────────────────────

/** A few of the M3 Expressive shapes, as smooth polar outlines (lobes, depth). */
export type M3Shape = 'circle' | 'cookie4' | 'cookie6' | 'cookie9' | 'cookie12' | 'clover4' | 'clover8' | 'sunny' | 'burst';

const SHAPES: Record<M3Shape, { lobes: number; depth: number; turn?: number }> = {
  circle: { lobes: 0, depth: 0 },
  cookie4: { lobes: 4, depth: 0.1, turn: Math.PI / 4 },
  cookie6: { lobes: 6, depth: 0.08 },
  cookie9: { lobes: 9, depth: 0.07 },
  cookie12: { lobes: 12, depth: 0.06 },
  clover4: { lobes: 4, depth: 0.26, turn: Math.PI / 4 },
  clover8: { lobes: 8, depth: 0.14 },
  sunny: { lobes: 8, depth: 0.05 },
  burst: { lobes: 12, depth: 0.12 },
};

/** Starts a new path: the shape centred on cx, cy, fitting radius r. */
export function m3ShapePath(ctx: Ctx, shape: M3Shape, cx: number, cy: number, r: number): void {
  const s = SHAPES[shape];
  ctx.beginPath();
  if (s.lobes === 0) {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    return;
  }
  const steps = 240;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2 - Math.PI / 2;
    // Rounded lobes: a raised cosine keeps the valleys soft rather than pinched.
    const wave = (1 + Math.cos((a + (s.turn ?? 0)) * s.lobes)) / 2;
    const rr = r * (1 - s.depth + s.depth * wave ** 1.4);
    const x = cx + rr * Math.cos(a);
    const y = cy + rr * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function fillM3Shape(ctx: Ctx, shape: M3Shape, cx: number, cy: number, r: number, color: string): void {
  m3ShapePath(ctx, shape, cx, cy, r);
  ctx.fillStyle = color;
  ctx.fill();
}

/**
 * Rounded rect with its own radius per corner (tl, tr, br, bl): M3's connected groups use large
 * outer and small inner corners.
 */
export function cornersPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: [number, number, number, number]): void {
  const k = (v: number) => Math.max(0, Math.min(v, w / 2, h / 2));
  const [tl, tr, br, bl] = r.map(k);
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

// ── Wavy indicator ────────────────────────────────────────────────────────────

/** Strokes a wavy arc (M3 circular wavy indicator): angles in radians, amplitude/wavelength in px. */
export function wavyArc(ctx: Ctx, cx: number, cy: number, r: number, a0: number, a1: number, amp: number, wavelength: number): void {
  const len = Math.abs(a1 - a0) * r;
  const steps = Math.max(24, Math.ceil(len / 3));
  // Whole waves only, so both ends sit on the centre line.
  const waves = Math.max(1, Math.round(len / wavelength));
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = a0 + (a1 - a0) * t;
    const rr = r + amp * Math.sin(t * waves * Math.PI * 2);
    const x = cx + rr * Math.cos(a);
    const y = cy + rr * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/** Strokes a wavy horizontal line from x0 to x1 (M3 linear wavy indicator). */
export function wavyLine(ctx: Ctx, x0: number, x1: number, y: number, amp: number, wavelength: number): void {
  const len = x1 - x0;
  if (len <= 0) return;
  const waves = Math.max(1, Math.round(len / wavelength));
  const steps = Math.max(16, Math.ceil(len / 3));
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + len * t;
    const yy = y + amp * Math.sin(t * waves * Math.PI * 2);
    if (i === 0) ctx.moveTo(x, yy);
    else ctx.lineTo(x, yy);
  }
  ctx.stroke();
}
