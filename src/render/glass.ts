/**
 * Glass for static cards. A PNG has nothing behind it to blur, so each glass card paints its own
 * backdrop: a neutral graphite (dark) or silver (light) ground with one soft glow of the picked
 * colour. Every glass panel shows that backdrop blurred, frosted and rimmed with light. The glows
 * fade out inside the card, so on a Story the card melts into the frame with no visible edge. On a
 * see-through card there is no backdrop: panels fall back to a frosted tint that reads on any photo.
 */
import { mix, rgba, roundRectPath } from './canvas';
import { renderEnv } from './env';
import { accentByKey, isMono } from './palette';
import type { CardOptions } from './types';

type Ctx = CanvasRenderingContext2D;

export type Backdrop = { canvas: HTMLCanvasElement; blurred: HTMLCanvasElement; w: number; h: number };

/** The ground every glass card sits on (also the Story frame). */
export function glassGround(opts: Pick<CardOptions, 'theme'>): string {
  return opts.theme === 'dark' ? '#0C0D10' : '#ECEEF1';
}

/** The one colour a glass card uses: the picked colour, or ink for Mono. */
export function glassAccent(opts: Pick<CardOptions, 'accent' | 'theme'>): string {
  const dark = opts.theme === 'dark';
  if (isMono(opts.accent)) return dark ? '#FFFFFF' : '#111214';
  const a = accentByKey(opts.accent);
  return a ? (dark ? a.dark : a.light) : opts.accent;
}

/** A radial glow that is fully faded `margin` px inside the card's edges. */
function glow(ctx: Ctx, w: number, h: number, fx: number, fy: number, color: string, alpha: number): void {
  const margin = 24;
  const r = Math.max(1, Math.min(w * 0.5 - margin, h * 0.5 - margin, w * 0.46));
  const cx = Math.max(margin + r, Math.min(w - margin - r, fx * w));
  const cy = Math.max(margin + r, Math.min(h - margin - r, fy * h));
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.45, rgba(color, alpha * 0.55));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Paints the backdrop at card size: the ground, a glow of the picked colour near the top and a
 * cool neutral one lower down, then `crisp` draws sharp content (a heart-rate line) on top.
 */
export function makeBackdrop(w: number, h: number, opts: CardOptions, crisp?: (ctx: Ctx) => void): Backdrop {
  const canvas = renderEnv().createCanvas(Math.ceil(w), Math.ceil(h));
  const ctx = canvas.getContext('2d') as Ctx;
  const dark = opts.theme === 'dark';
  ctx.fillStyle = glassGround(opts);
  ctx.fillRect(0, 0, w, h);
  const accent = isMono(opts.accent) ? (dark ? '#6E7380' : '#AEB4BF') : glassAccent({ accent: opts.accent, theme: 'dark' });
  if (dark) {
    glow(ctx, w, h, 0.5, 0.16, accent, 0.26);
    glow(ctx, w, h, 0.5, 0.82, '#4A5366', 0.3);
  } else {
    glow(ctx, w, h, 0.5, 0.16, mix(accent, '#FFFFFF', 0.35), 0.42);
    glow(ctx, w, h, 0.5, 0.82, '#C3CAD6', 0.55);
  }
  crisp?.(ctx);
  return { canvas, blurred: blur(canvas, w, h), w, h };
}

/** A transparent layer holding only what `paint` draws (for a lens on a see-through card). */
export function makeLayer(w: number, h: number, paint: (ctx: Ctx) => void): Backdrop {
  const canvas = renderEnv().createCanvas(Math.ceil(w), Math.ceil(h));
  paint(canvas.getContext('2d') as Ctx);
  return { canvas, blurred: blur(canvas, w, h), w, h };
}

/** A cheap, portable blur: scale down in steps, then back up with smoothing. */
function blur(src: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  const env = renderEnv();
  let cur = src;
  let cw = w;
  let ch = h;
  for (const k of [3, 3, 2]) {
    const next = env.createCanvas(Math.max(1, Math.round(cw / k)), Math.max(1, Math.round(ch / k)));
    const nctx = next.getContext('2d') as Ctx;
    nctx.imageSmoothingEnabled = true;
    nctx.drawImage(cur, 0, 0, next.width, next.height);
    cur = next;
    cw = next.width;
    ch = next.height;
  }
  return cur;
}

export type GlassStyle = {
  radius: number;
  /** Fill the panel solid with this colour instead (an "on" control). */
  solid?: string;
};

/**
 * One glass panel at (x, y, w, h) in card coordinates. `bd` is the card's backdrop drawn at
 * (ox, oy); without one (see-through cards) the panel is a frosted tint.
 */
export function drawGlass(ctx: Ctx, bd: Backdrop | null, ox: number, oy: number, x: number, y: number, w: number, h: number, opts: CardOptions, s: GlassStyle): void {
  const dark = opts.theme === 'dark';
  const r = s.radius;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.shadowColor = dark ? 'rgba(0,0,0,0.38)' : 'rgba(30,36,52,0.10)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = s.solid ?? (bd ? glassGround(opts) : dark ? 'rgba(22,22,26,0.62)' : 'rgba(255,255,255,0.74)');
  ctx.fill();
  ctx.restore();
  if (s.solid) return;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  if (bd) {
    // The blurred backdrop, magnified a touch about the panel's centre, the way thick glass bends it.
    const k = 1.06;
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(k, k);
    ctx.translate(-cx, -cy);
    ctx.drawImage(bd.blurred, ox, oy, bd.w, bd.h);
    ctx.restore();
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.055)' : 'rgba(255,255,255,0.52)';
    ctx.fillRect(x, y, w, h);
  }
  // Light falls from the top: a faint sheen over the upper part of the glass.
  const sheen = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 160));
  sheen.addColorStop(0, `rgba(255,255,255,${dark ? 0.06 : 0.22})`);
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  rim(ctx, x, y, w, h, r, dark);
}

/** The edge: a thin highlight, brightest at the top, and a hairline outside it. */
function rim(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, dark: boolean): void {
  ctx.save();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `rgba(255,255,255,${dark ? 0.3 : 0.95})`);
  g.addColorStop(0.5, `rgba(255,255,255,${dark ? 0.07 : 0.45})`);
  g.addColorStop(1, `rgba(255,255,255,${dark ? 0.12 : 0.75})`);
  roundRectPath(ctx, x + 1, y + 1, w - 2, h - 2, Math.max(0, r - 1));
  ctx.strokeStyle = g;
  ctx.lineWidth = 2;
  ctx.stroke();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = dark ? 'rgba(0,0,0,0.4)' : 'rgba(30,36,52,0.07)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** A clear lens: the crisp backdrop magnified `k`× inside a circle, with a glass rim. */
export function drawLens(ctx: Ctx, bd: Backdrop | null, ox: number, oy: number, cx: number, cy: number, r: number, k: number, opts: CardOptions): void {
  const dark = opts.theme === 'dark';
  const clear = opts.background === 'transparent';
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.shadowColor = dark ? 'rgba(0,0,0,0.45)' : 'rgba(30,36,52,0.16)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 14;
  // On a see-through card the lens stays clear: only a faint tint, so the photo shows through.
  ctx.fillStyle = clear ? (dark ? 'rgba(20,20,24,0.25)' : 'rgba(255,255,255,0.3)') : glassGround(opts);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (bd) {
    ctx.translate(cx, cy);
    ctx.scale(k, k);
    ctx.translate(-cx, -cy);
    ctx.drawImage(bd.canvas, ox, oy, bd.w, bd.h);
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  // A little edge brightening and a soft highlight give it thickness without a cartoon shine.
  const edge = ctx.createRadialGradient(cx, cy, r * 0.75, cx, cy, r);
  edge.addColorStop(0, 'rgba(255,255,255,0)');
  edge.addColorStop(1, dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.45)');
  ctx.fillStyle = edge;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  g.addColorStop(0, `rgba(255,255,255,${dark ? 0.55 : 0.95})`);
  g.addColorStop(0.5, `rgba(255,255,255,${dark ? 0.1 : 0.4})`);
  g.addColorStop(1, `rgba(255,255,255,${dark ? 0.25 : 0.8})`);
  ctx.strokeStyle = g;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

/** Ink for text on glass: white on dark glass, near-black on light glass. */
export function glassInk(opts: CardOptions): { ink: string; muted: string; faint: string } {
  return opts.theme === 'dark'
    ? { ink: '#FFFFFF', muted: 'rgba(255,255,255,0.66)', faint: 'rgba(255,255,255,0.4)' }
    : { ink: '#111214', muted: 'rgba(17,18,20,0.6)', faint: 'rgba(17,18,20,0.38)' };
}

/** Runs `draw` with a soft halo under text that sits straight on a see-through card. */
export function withHalo(ctx: Ctx, opts: CardOptions, draw: () => void): void {
  ctx.save();
  if (opts.background === 'transparent') {
    ctx.shadowColor = opts.theme === 'dark' ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.9)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 2;
  }
  draw();
  ctx.restore();
}
