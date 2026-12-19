/** Pieces shared by the glass cards (Lock screen, Controls, Spotlight, Heartline). */
import { drawFitText, drawLogo, setFont, type FontSpec } from '../canvas';
import { SANS } from '../font-faces';
import { drawGlass, glassAccent, glassInk, makeBackdrop, withHalo, type Backdrop } from '../glass';
import { drawIconPath } from '../icons';
import type { CardData, CardOptions, Rect, StatItem } from '../types';
import { drawZoneLine } from '../zone-graph';
import { baseline, shortPlace } from './shared';
import { drawTimeAxis, titleLines, valueParts } from './trace';

type Ctx = CanvasRenderingContext2D;

export const PAD = 56;
export const LOGO = 26;

const TITLE: FontSpec = { family: SANS, weight: 700, size: 56 };
const SUB = 30;
const ICON_DISC = 96;

/** The card's backdrop, or null on a see-through card. */
export function cardBackdrop(box: Rect, h: number, opts: CardOptions, crisp?: (ctx: Ctx) => void): Backdrop | null {
  return opts.background === 'solid' ? makeBackdrop(box.w, h, opts, crisp) : null;
}

type Head = { title: { lines: string[]; size: number }; sub: string[]; blockH: number; h: number };

/** "Sat 19 Dec · 2 sessions", with the place joining it when it fits, otherwise on a line of its own. */
function subLines(ctx: Ctx, data: CardData, maxW: number): string[] {
  const main = [`${data.weekday} ${data.shortDate}`, data.sessionsText].filter(Boolean).join(' · ');
  const place = shortPlace(data);
  if (!place) return [main];
  setFont(ctx, { family: SANS, weight: 500, size: SUB });
  return ctx.measureText(`${main} · ${place}`).width <= maxW ? [`${main} · ${place}`] : [main, place];
}

export function measureHeader(ctx: Ctx, data: CardData, w: number): Head {
  const tw = w - ICON_DISC - 28;
  const title = titleLines(ctx, data.title, tw, TITLE, 2);
  const sub = subLines(ctx, data, tw);
  const blockH = title.lines.length * title.size * 1.08 + 8 + sub.length * SUB * 1.25;
  return { title, sub, blockH, h: Math.max(ICON_DISC, blockH) };
}

/** A glass disc with the sport, then the title and date line. */
export function drawHeader(ctx: Ctx, bd: Backdrop | null, box: Rect, data: CardData, opts: CardOptions, y: number, head: Head): void {
  const t = glassInk(opts);
  const x = box.x + PAD;
  const dy = y + (head.h - ICON_DISC) / 2;
  drawGlass(ctx, bd, box.x, box.y, x, dy, ICON_DISC, ICON_DISC, opts, { radius: ICON_DISC / 2 });
  drawIconPath(ctx, data.sportIcon, t.ink, x + ICON_DISC * 0.24, dy + ICON_DISC * 0.24, ICON_DISC * 0.52);
  const tx = x + ICON_DISC + 28;
  const tw = box.w - PAD * 2 - ICON_DISC - 28;
  withHalo(ctx, opts, () => {
    let ty = y + (head.h - head.blockH) / 2;
    for (const line of head.title.lines) {
      drawFitText(ctx, line, tx, baseline(ty, head.title.size), tw, { ...TITLE, size: head.title.size }, t.ink);
      ty += head.title.size * 1.08;
    }
    ty += 8;
    for (const line of head.sub) {
      drawFitText(ctx, line, tx, baseline(ty, SUB), tw, { family: SANS, weight: 500, size: SUB }, t.muted, 'left', 0.7);
      ty += SUB * 1.25;
    }
  });
}

/** Headroom above and below so the line never touches its panel's edges. */
export function hrScale(data: CardData): { min: number; max: number } {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of data.hrSeries) {
    lo = Math.min(lo, s.bpm);
    hi = Math.max(hi, s.bpm);
  }
  const span = Math.max(12, hi - lo);
  return { min: lo - span * 0.06, max: hi + span * 0.08 };
}

/**
 * The heart-rate line coloured by zone, like every other card (one line in the picked colour when
 * zones aren't set up), with an optional hour axis under it.
 */
export function drawHrLine(ctx: Ctx, data: CardData, rect: Rect, opts: CardOptions, width: number, axis: number | null): [number, number][] {
  const pts = drawZoneLine(ctx, data, rect, opts, { lineWidth: width, fill: true, fallback: glassAccent(opts), scale: hrScale(data) });
  if (axis !== null) drawTimeAxis(ctx, data, rect.x, rect.w, axis, { family: SANS, weight: 500, size: 22 }, glassInk(opts).faint, false);
  return pts;
}

/** Value with its unit small beside it, fitted to maxW. Returns the width drawn. */
export function drawStatValue(ctx: Ctx, s: StatItem, x: number, base: number, maxW: number, size: number, ink: string, muted: string, align: 'left' | 'center' = 'left'): number {
  const { num, unit } = valueParts(s);
  const numF: FontSpec = { family: SANS, weight: 700, size };
  const unitF: FontSpec = { family: SANS, weight: 600, size: Math.round(size * 0.42) };
  setFont(ctx, numF);
  const nw0 = ctx.measureText(num).width;
  setFont(ctx, unitF);
  const uw0 = unit ? ctx.measureText(unit).width + size * 0.14 : 0;
  const k = Math.max(0.5, Math.min(1, maxW / Math.max(1, nw0 + uw0)));
  const sz = Math.floor(size * k);
  const total = (nw0 + uw0) * k;
  const left = align === 'center' ? x - total / 2 : x;
  const nw = drawFitText(ctx, num, left, base, maxW, { ...numF, size: sz }, ink, 'left', 1);
  if (unit) drawFitText(ctx, unit, left + nw + sz * 0.14, base, maxW, { ...unitF, size: Math.round(sz * 0.42) }, muted, 'left', 1);
  return total;
}

/** The size every value in a group can share, so one long value doesn't make its row uneven. */
export function sharedSize(ctx: Ctx, cells: { s: StatItem; maxW: number }[], size: number, floor = 0.5): number {
  let out = size;
  for (const { s, maxW } of cells) {
    const { num, unit } = valueParts(s);
    setFont(ctx, { family: SANS, weight: 700, size });
    let w = ctx.measureText(num).width;
    if (unit) {
      setFont(ctx, { family: SANS, weight: 600, size: Math.round(size * 0.42) });
      w += ctx.measureText(unit).width + size * 0.14;
    }
    if (w > maxW) out = Math.min(out, Math.floor((size * maxW) / w));
  }
  return Math.max(out, Math.round(size * floor));
}

export function drawFooter(ctx: Ctx, box: Rect, opts: CardOptions, top: number): void {
  if (!opts.showLogo) return;
  withHalo(ctx, opts, () => drawLogo(ctx, box.x + box.w / 2, box.y + top + LOGO * 0.6, LOGO, glassInk(opts).faint, 'center'));
}

export const PAIR_LABEL = 26;
export const PAIR_VALUE = 112;
/** Height of the Duration · Calories row drawn by drawPair. */
export const PAIR_H = PAIR_LABEL * 1.2 + 10 + PAIR_VALUE * 0.76;

/** Duration and Calories side by side: a small label over each big number, straight on the glass. */
export function drawPair(ctx: Ctx, pair: StatItem[], x: number, y: number, w: number, opts: CardOptions): void {
  if (!pair.length) return;
  const t = glassInk(opts);
  const gap = 48;
  const colW = (w - gap * (pair.length - 1)) / pair.length;
  const size = sharedSize(ctx, pair.map((s) => ({ s, maxW: colW })), PAIR_VALUE, 0.5);
  withHalo(ctx, opts, () =>
    pair.forEach((s, i) => {
      const cx = x + i * (colW + gap);
      drawFitText(ctx, s.label, cx, y + PAIR_LABEL * 0.93, colW, { family: SANS, weight: 600, size: PAIR_LABEL }, t.muted, 'left', 0.7);
      drawStatValue(ctx, s, cx - size * 0.03, y + PAIR_H, colW, size, t.ink, t.muted);
    }),
  );
}
