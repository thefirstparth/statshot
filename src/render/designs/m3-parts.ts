/** Pieces shared by the Material 3 Expressive cards (Summary, Zones). */
import { drawFitText, setFont, type FontSpec } from '../canvas';
import { DISPLAY, SANS } from '../font-faces';
import { drawIconPath } from '../icons';
import { fillM3Shape, type M3Colors } from '../material';
import type { CardData } from '../types';
import { baseline, shortPlace } from './shared';
import { titleLines } from './trace';

type Ctx = CanvasRenderingContext2D;

/** Connected groups: big outer corners, small inner corners, a thin seam between members. */
export const OUTER = 56;
export const INNER = 14;
export const SEAM = 8;
export const LOGO = 26;

const TITLE: FontSpec = { family: DISPLAY, weight: 800, size: 76 };
const SUB = 34;
const SUB_GAP = 12;

/** Corner radii (tl, tr, br, bl) for cell (r, c) of a connected grid with `nr` rows and `nc` cells in this row. */
export function connected(r: number, c: number, nr: number, nc: number): [number, number, number, number] {
  const top = r === 0;
  const bottom = r === nr - 1;
  const left = c === 0;
  const right = c === nc - 1;
  return [top && left ? OUTER : INNER, top && right ? OUTER : INNER, bottom && right ? OUTER : INNER, bottom && left ? OUTER : INNER];
}

/** The line under the title; the place joins it when it fits at full size, otherwise takes a second line. */
export function subLines(ctx: Ctx, data: CardData, parts: string[], maxW: number): string[] {
  const main = parts.filter(Boolean).join(' · ');
  const place = shortPlace(data);
  if (!place) return [main];
  const joined = `${main} · ${place}`;
  setFont(ctx, { family: SANS, weight: 500, size: SUB });
  return ctx.measureText(joined).width <= maxW ? [joined] : [main, place];
}

type Head = { title: { lines: string[]; size: number }; sub: string[]; blockH: number; h: number };

/** Measures the header: a shaped sport badge, a title of up to two lines and the date line(s). */
export function measureHeader(ctx: Ctx, data: CardData, w: number, badge: number, parts: string[]): Head {
  const tw = w - badge - 32;
  const title = titleLines(ctx, data.title, tw, TITLE, 2);
  const sub = subLines(ctx, data, parts, tw);
  const blockH = title.lines.length * title.size * 1.02 + SUB_GAP + sub.length * SUB * 1.2;
  return { title, sub, blockH, h: Math.max(badge, blockH) };
}

export function drawHeader(ctx: Ctx, data: CardData, m: M3Colors, x: number, y: number, w: number, badge: number, head: Head): void {
  const by = y + (head.h - badge) / 2;
  fillM3Shape(ctx, 'cookie9', x + badge / 2, by + badge / 2, badge / 2, m.primaryContainer);
  drawIconPath(ctx, data.sportIcon, m.onPrimaryContainer, x + badge * 0.22, by + badge * 0.22, badge * 0.56);
  const tx = x + badge + 32;
  const tw = w - badge - 32;
  let ty = y + (head.h - head.blockH) / 2;
  for (const line of head.title.lines) {
    drawFitText(ctx, line, tx, baseline(ty, head.title.size), tw, { ...TITLE, size: head.title.size }, m.onSurface);
    ty += head.title.size * 1.02;
  }
  ty += SUB_GAP;
  for (const line of head.sub) {
    drawFitText(ctx, line, tx, baseline(ty, SUB), tw, { family: SANS, weight: 500, size: SUB }, m.onSurfaceVariant, 'left', 0.7);
    ty += SUB * 1.2;
  }
}
