/**
 * "Liquid glass" for static cards. A PNG has nothing behind it to blur, so each glass card paints
 * its own backdrop (a soft colour field plus crisp shapes) and every glass panel shows that
 * backdrop blurred, frosted and rimmed with light. On a see-through card there is no backdrop:
 * panels fall back to a frosted tint that reads on any photo.
 */
import { mix, rgba, roundRectPath, seededRandom } from './canvas';
import { renderEnv } from './env';
import { accentInk, isMono, zoneColors } from './palette';
import type { CardData, CardOptions } from './types';

type Ctx = CanvasRenderingContext2D;

export type Backdrop = { canvas: HTMLCanvasElement; blurred: HTMLCanvasElement; w: number; h: number };

/** Colours of the backdrop's light field, from the picked colour and the session's zones. */
function fieldColors(data: CardData, opts: CardOptions): { base: [string, string]; blobs: string[] } {
  const dark = opts.theme === 'dark';
  const mono = isMono(opts.accent);
  const accent = mono ? (dark ? '#8E9099' : '#B9BCC4') : accentInk({ accent: opts.accent, theme: 'dark' });
  const zc = zoneColors('dark');
  // The hardest zones reached tint the field: a peak-heavy session glows warmer.
  const z = data.zones;
  const warm = z && z.vigorous + z.peak > z.light + z.moderate ? zc[3] : zc[2];
  if (dark) {
    return {
      base: [mix(accent, '#05060A', 0.78), mix(accent, '#05060A', 0.9)],
      blobs: [mix(accent, '#000000', 0.15), mono ? '#5A5D66' : warm, mix(accent, '#2A2F45', 0.5)],
    };
  }
  return {
    base: [mix(accent, '#FFFFFF', 0.72), mix(accent, '#FFFFFF', 0.86)],
    blobs: [mix(accent, '#FFFFFF', 0.2), mono ? '#9EA2AB' : mix(warm, '#FFFFFF', 0.25), mix(accent, '#E8ECFF', 0.45)],
  };
}

/**
 * Paints the backdrop at card size: the colour field, then `crisp` draws sharp content on top
 * (a giant glyph, a heart-rate line) so the glass has something to bend.
 */
export function makeBackdrop(w: number, h: number, data: CardData, opts: CardOptions, crisp?: (ctx: Ctx) => void): Backdrop {
  const env = renderEnv();
  const canvas = env.createCanvas(Math.ceil(w), Math.ceil(h));
  const ctx = canvas.getContext('2d') as Ctx;
  const f = fieldColors(data, opts);
  const g = ctx.createLinearGradient(0, 0, w * 0.4, h);
  g.addColorStop(0, f.base[0]);
  g.addColorStop(1, f.base[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const rand = seededRandom(data.seed);
  const spots = [
    [0.15 + rand() * 0.2, 0.1 + rand() * 0.15, 0.75],
    [0.7 + rand() * 0.2, 0.45 + rand() * 0.2, 0.7],
    [0.2 + rand() * 0.3, 0.85 + rand() * 0.1, 0.65],
  ];
  spots.forEach(([sx, sy, sr], i) => {
    const r = Math.max(w, h) * sr * 0.6;
    const rg = ctx.createRadialGradient(sx * w, sy * h, 0, sx * w, sy * h, r);
    rg.addColorStop(0, rgba(f.blobs[i], opts.theme === 'dark' ? 0.85 : 0.9));
    rg.addColorStop(1, rgba(f.blobs[i], 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
  });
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
  /** Extra frost (0–1) for panels that hold small text. */
  frost?: number;
  /** Draw the soft shadow under the panel. */
  shadow?: boolean;
};

/**
 * One glass panel at (x, y, w, h) in card coordinates. `bd` is the card's backdrop drawn at
 * (ox, oy); without one (see-through cards) the panel is a frosted tint.
 */
export function drawGlass(ctx: Ctx, bd: Backdrop | null, ox: number, oy: number, x: number, y: number, w: number, h: number, opts: CardOptions, s: GlassStyle): void {
  const dark = opts.theme === 'dark';
  const r = s.radius;
  if (s.shadow !== false) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.shadowColor = dark ? 'rgba(0,0,0,0.45)' : 'rgba(40,30,80,0.18)';
    ctx.shadowBlur = 48;
    ctx.shadowOffsetY = 16;
    ctx.fillStyle = dark ? 'rgba(20,20,24,0.9)' : 'rgba(255,255,255,0.9)';
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.shadowColor = 'transparent';
  if (bd) {
    // The blurred backdrop, magnified a touch about the panel's centre: content behind the glass
    // shifts outward near the edges, the way a thick lens bends it.
    const k = 1.06;
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.translate(cx, cy);
    ctx.scale(k, k);
    ctx.translate(-cx, -cy);
    ctx.drawImage(bd.blurred, ox, oy, bd.w, bd.h);
  }
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  const frost = s.frost ?? 0;
  if (bd) {
    ctx.fillStyle = dark ? `rgba(255,255,255,${0.07 + frost * 0.08})` : `rgba(255,255,255,${0.34 + frost * 0.3})`;
  } else {
    ctx.fillStyle = dark ? `rgba(28,28,32,${0.55 + frost * 0.2})` : `rgba(255,255,255,${0.62 + frost * 0.2})`;
  }
  ctx.fillRect(x, y, w, h);
  // Light falls from the top: a soft sheen over the upper part of the glass.
  const sheen = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 220));
  sheen.addColorStop(0, `rgba(255,255,255,${dark ? 0.1 : 0.28})`);
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  rim(ctx, x, y, w, h, r, dark);
}

/** The specular edge: bright where the light hits (top left), fading round the rest. */
function rim(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, dark: boolean): void {
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x + w * 0.6, y + h);
  g.addColorStop(0, `rgba(255,255,255,${dark ? 0.55 : 0.95})`);
  g.addColorStop(0.45, `rgba(255,255,255,${dark ? 0.12 : 0.35})`);
  g.addColorStop(1, `rgba(255,255,255,${dark ? 0.28 : 0.7})`);
  roundRectPath(ctx, x + 1.5, y + 1.5, w - 3, h - 3, Math.max(0, r - 1.5));
  ctx.strokeStyle = g;
  ctx.lineWidth = 3;
  ctx.stroke();
  // A hairline outside the rim separates glass from a light backdrop.
  roundRectPath(ctx, x, y, w, h, r);
  ctx.strokeStyle = dark ? 'rgba(0,0,0,0.35)' : 'rgba(30,30,60,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** A clear lens: the crisp backdrop magnified `k`× inside a circle, with a glass rim. */
export function drawLens(ctx: Ctx, bd: Backdrop | null, ox: number, oy: number, cx: number, cy: number, r: number, k: number, opts: CardOptions): void {
  const dark = opts.theme === 'dark';
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.shadowColor = dark ? 'rgba(0,0,0,0.5)' : 'rgba(40,30,80,0.22)';
  ctx.shadowBlur = 56;
  ctx.shadowOffsetY = 20;
  // On a see-through card the lens stays clear: only a faint tint, so the photo shows through.
  const clear = opts.background === 'transparent';
  ctx.fillStyle = dark ? `rgba(20,20,24,${clear ? 0.25 : 0.9})` : `rgba(255,255,255,${clear ? 0.3 : 0.9})`;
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
  // Edge darkening and a curved highlight sell the thickness.
  const edge = ctx.createRadialGradient(cx, cy, r * 0.7, cx, cy, r);
  edge.addColorStop(0, 'rgba(255,255,255,0)');
  edge.addColorStop(1, dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.55)');
  ctx.fillStyle = edge;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const hl = ctx.createLinearGradient(cx, cy - r, cx, cy);
  hl.addColorStop(0, 'rgba(255,255,255,0.35)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath();
  ctx.ellipse(cx, cy - r * 0.55, r * 0.62, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fillStyle = hl;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0.7)');
  ctx.strokeStyle = g;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();
}

/** Ink for text on glass: white on dark glass, near-black on light glass. */
export function glassInk(opts: CardOptions): { ink: string; muted: string; faint: string } {
  return opts.theme === 'dark'
    ? { ink: '#FFFFFF', muted: 'rgba(255,255,255,0.74)', faint: 'rgba(255,255,255,0.5)' }
    : { ink: '#101114', muted: 'rgba(16,17,20,0.66)', faint: 'rgba(16,17,20,0.45)' };
}
