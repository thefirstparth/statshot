/**
 * Spotlight (glass): the Hero number idea on glass. One big glass slab holds a huge left-aligned
 * duration with calories under it (units in the picked colour), and a small heart-rate line with a
 * dashed average. The other stats sit in glass tiles under it, up to three a row.
 */
import { drawFitText, rgba, setFont, visibleStats } from '../canvas';
import { measureContext } from '../env';
import { SANS } from '../font-faces';
import { drawGlass, glassAccent, glassGround, glassInk } from '../glass';
import { drawIconPath } from '../icons';
import type { CardData, CardDesign, CardOptions, Rect, StatItem } from '../types';
import { cardBackdrop, drawFooter, drawHeader, drawHrLine, drawStatValue, hrScale, LOGO, measureHeader, PAD, sharedSize } from './glass-parts';
import { baseline, leadPair, STAT_ICONS } from './shared';

type Ctx = CanvasRenderingContext2D;

const IN = 44;
const LABEL = 30;
const BIG = 260;
const SECOND = 130; // calories, under the big duration
const TRACE = 130;
const CAPTION = 22;
const TILE_H = 168;
const GAP = 16;

function heroParts(item: StatItem): [string, string][] {
  if (item.unit) return [[item.number, item.unit]];
  const parts = [...item.number.matchAll(/(\d+)\s*([hms])/g)].map((m) => [m[1], m[2]] as [string, string]);
  return parts.length && parts.map((p) => p.join('')).join(' ') === item.number ? parts : [[item.number, '']];
}

function rowsOf(stats: StatItem[]): StatItem[][] {
  const per = stats.length === 4 ? 2 : 3;
  const out: StatItem[][] = [];
  for (let i = 0; i < stats.length; i += per) out.push(stats.slice(i, i + per));
  return out;
}

function layout(data: CardData, opts: CardOptions) {
  const head = measureHeader(measureContext(), data, 920 - PAD * 2);
  // Duration is the big number and Calories the line under it; the rest go in tiles.
  const pair = leadPair(data, opts);
  const big = pair[0] ?? visibleStats(data, opts)[0];
  const second = pair[1];
  const rows = rowsOf(visibleStats(data, opts).filter((s) => s !== big && s !== second));
  const trace = opts.showGraph && data.hrSeries.length > 1;
  const slabTop = PAD + head.h + 40;
  // A label only when the number isn't plainly a duration or calories.
  const label = big && big.key !== 'duration' && big.key !== 'energy';
  let sh = IN + (label ? LABEL * 1.2 + 8 : 6) + BIG * 0.78 + (second ? 20 + SECOND * 0.78 : 0) + (trace ? 40 + TRACE + 14 + CAPTION * 1.2 : 0) + IN;
  if (!big) sh = trace ? IN + TRACE + 14 + CAPTION * 1.2 + IN : 0;
  let y = slabTop + sh;
  const tilesTop = y + (sh ? GAP + 4 : 0);
  if (rows.length) y = tilesTop + rows.length * TILE_H + (rows.length - 1) * GAP;
  const logoTop = y + 44;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { head, big, second, label, rows, trace, slabTop, sh, tilesTop, logoTop, h: y + PAD };
}

/** The big number, digits in ink and units in the picked colour, fitted to maxW. */
function drawBig(ctx: Ctx, item: StatItem, x: number, base: number, maxW: number, ink: string, accent: string, max = BIG): void {
  const parts = heroParts(item);
  const unitK = item.unit ? 0.3 : 0.42;
  const measure = (size: number) => {
    let w = 0;
    parts.forEach(([n, u], i) => {
      setFont(ctx, { family: SANS, weight: 700, size });
      w += ctx.measureText(n).width;
      if (u) {
        setFont(ctx, { family: SANS, weight: 700, size: size * unitK });
        w += size * 0.04 + ctx.measureText(u).width;
      }
      if (i < parts.length - 1) w += size * 0.14;
    });
    return w;
  };
  const size = Math.min(max, Math.floor((max * maxW) / measure(max)));
  let cx = x;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  parts.forEach(([n, u], i) => {
    setFont(ctx, { family: SANS, weight: 700, size });
    ctx.fillStyle = ink;
    ctx.fillText(n, cx, base);
    cx += ctx.measureText(n).width;
    if (u) {
      setFont(ctx, { family: SANS, weight: 700, size: size * unitK });
      ctx.fillStyle = accent;
      cx += size * 0.04;
      ctx.fillText(u, cx, base);
      cx += ctx.measureText(u).width;
    }
    if (i < parts.length - 1) cx += size * 0.14;
  });
}

/** Dashed line at the average heart rate across `rect`, on the same scale as the line. */
export function drawAverage(ctx: Ctx, data: CardData, rect: Rect, color: string): void {
  if (data.avgHr === null) return;
  const s = hrScale(data);
  const t = Math.min(1, Math.max(0, (data.avgHr - s.min) / Math.max(1, s.max - s.min)));
  const y = Math.round(rect.y + rect.h - t * rect.h) + 0.5;
  ctx.save();
  ctx.setLineDash([6, 10]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(rect.x, y);
  ctx.lineTo(rect.x + rect.w, y);
  ctx.stroke();
  ctx.restore();
}

export const spotlight: CardDesign = {
  id: 'spotlight',
  name: 'Spotlight',
  blurb: 'Duration and calories, big, on glass',
  supportsAccent: true,
  supportsGraph: true,
  ownBackdrop: true,

  background(opts) {
    return glassGround(opts);
  },

  measure(_w, data, opts) {
    return { h: Math.round(layout(data, opts).h) };
  },

  draw(ctx: Ctx, box: Rect, data: CardData, opts: CardOptions) {
    const L = layout(data, opts);
    const t = glassInk(opts);
    const bd = cardBackdrop(box, L.h, opts);
    if (bd) ctx.drawImage(bd.canvas, box.x, box.y, bd.w, bd.h);
    drawHeader(ctx, bd, box, data, opts, box.y + PAD, L.head);
    const x = box.x + PAD;
    const w = box.w - PAD * 2;

    if (L.sh) {
      const y = box.y + L.slabTop;
      drawGlass(ctx, bd, box.x, box.y, x, y, w, L.sh, opts, { radius: 56 });
      let yy = y + IN;
      if (L.big) {
        if (L.label) {
          drawFitText(ctx, L.big.label, x + IN, baseline(yy, LABEL), w - IN * 2, { family: SANS, weight: 600, size: LABEL }, t.muted);
          yy += LABEL * 1.2 + 8;
        } else yy += 6;
        drawBig(ctx, L.big, x + IN - 6, yy + BIG * 0.74, w - IN * 2, t.ink, glassAccent(opts));
        yy += BIG * 0.78;
        if (L.second) {
          drawBig(ctx, L.second, x + IN - 3, yy + 20 + SECOND * 0.74, w - IN * 2, t.ink, glassAccent(opts), SECOND);
          yy += 20 + SECOND * 0.78;
        }
        yy += 40;
      }
      if (L.trace) {
        const rect = { x: x + IN, y: yy, w: w - IN * 2, h: TRACE };
        drawAverage(ctx, data, rect, rgba(opts.theme === 'dark' ? '#FFFFFF' : '#000000', 0.28));
        drawHrLine(ctx, data, rect, opts, 4.5, null);
        const cap = data.avgHr !== null ? 'Heart rate · dashed line = average' : 'Heart rate';
        drawFitText(ctx, cap, x + IN, baseline(yy + TRACE + 14, CAPTION), w - IN * 2, { family: SANS, weight: 500, size: CAPTION }, t.muted, 'left', 0.7);
      }
    }

    // Stat tiles: icon and label on top, the value under it; every value at one size.
    const cells = L.rows.flatMap((row) => row.map((s) => ({ s, maxW: (w - GAP * (row.length - 1)) / row.length - 56 })));
    const size = sharedSize(ctx, cells, 56, 0.55);
    L.rows.forEach((row, ri) => {
      const ty = box.y + L.tilesTop + ri * (TILE_H + GAP);
      const tw = (w - GAP * (row.length - 1)) / row.length;
      row.forEach((s, ci) => {
        const tx = x + ci * (tw + GAP);
        drawGlass(ctx, bd, box.x, box.y, tx, ty, tw, TILE_H, opts, { radius: 40 });
        drawIconPath(ctx, STAT_ICONS[s.key], t.ink, tx + 28, ty + 28, 30);
        drawFitText(ctx, s.label, tx + 70, ty + 28 + 23, tw - 98, { family: SANS, weight: 500, size: 24 }, t.muted, 'left', 0.7);
        drawStatValue(ctx, s, tx + 28, ty + TILE_H - 32, tw - 56, size, t.ink, t.muted);
      });
    });

    drawFooter(ctx, box, opts, L.logoTop);
  },
};
