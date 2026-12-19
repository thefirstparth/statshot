/**
 * Heartline (glass): the Heart trace idea on glass. Duration and Calories lead, big; then the
 * heart-rate line is the picture, glowing and coloured by zone, with a dashed average; the other
 * stats sit in glass tiles under it.
 */
import { drawFitText, rgba, visibleStats } from '../canvas';
import { measureContext } from '../env';
import { SANS } from '../font-faces';
import { drawGlass, glassAccent, glassGround, glassInk, makeLayer, withHalo } from '../glass';
import { drawIconPath } from '../icons';
import type { CardData, CardDesign, CardOptions, Rect, StatItem } from '../types';
import { cardBackdrop, drawFooter, drawHeader, drawPair, drawStatValue, hrScale, LOGO, measureHeader, PAD, PAIR_H, sharedSize } from './glass-parts';
import { baseline, leadPair, showsStat, showsTimeStat, STAT_ICONS } from './shared';
import { drawAverage } from './spotlight';
import { drawTimeAxis, hourTicks } from './trace';
import { drawZoneLine } from '../zone-graph';

type Ctx = CanvasRenderingContext2D;

const LINE = 360;
const AXIS = 22;
const CAPTION = 24;
const TILE_H = 168;
const GAP = 16;

function rowsOf(stats: StatItem[]): StatItem[][] {
  const per = stats.length <= 2 ? Math.max(1, stats.length) : stats.length === 3 ? 3 : stats.length === 4 ? 2 : 3;
  const out: StatItem[][] = [];
  for (let i = 0; i < stats.length; i += per) out.push(stats.slice(i, i + per));
  return out;
}

function layout(data: CardData, opts: CardOptions) {
  const head = measureHeader(measureContext(), data, 920 - PAD * 2);
  // Duration and Calories first, big; then the line; the other stats in tiles.
  const pair = leadPair(data, opts);
  const pairTop = PAD + head.h + 48;
  const lineTop = (pair.length ? pairTop + PAIR_H : PAD + head.h) + 56;
  let y = lineTop + LINE;
  const axis = showsTimeStat(data, opts) && hourTicks(data).length > 0;
  const axisTop = y + 16;
  if (axis) y = axisTop + AXIS * 1.2;
  const capTop = y + 18;
  y = capTop + CAPTION * 1.2;
  const rows = rowsOf(visibleStats(data, opts).filter((s) => !pair.includes(s)));
  const tilesTop = y + 44;
  if (rows.length) y = tilesTop + rows.length * TILE_H + (rows.length - 1) * GAP;
  const logoTop = y + 44;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { head, pair, pairTop, lineTop, axis, axisTop, capTop, rows, tilesTop, logoTop, h: y + PAD };
}

export const heartline: CardDesign = {
  id: 'heartline',
  name: 'Heartline',
  blurb: 'Your heart rate as one big glowing line, coloured by zone',
  needsHr: true,
  supportsAccent: true,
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
    const accent = glassAccent(opts);
    const x = box.x + PAD;
    const w = box.w - PAD * 2;
    const rect = { x, y: box.y + L.lineTop, w, h: LINE };
    const bd = cardBackdrop(box, L.h, opts);
    if (bd) ctx.drawImage(bd.canvas, box.x, box.y, bd.w, bd.h);
    drawHeader(ctx, bd, box, data, opts, box.y + PAD, L.head);
    drawPair(ctx, L.pair, x, box.y + L.pairTop, w, opts);

    // The line, coloured by zone: a soft glow of the same colours under a crisp stroke, with the
    // average dashed behind it.
    drawAverage(ctx, data, rect, rgba(opts.theme === 'dark' ? '#FFFFFF' : '#000000', 0.3));
    const style = { fallback: accent, scale: hrScale(data) };
    const local = { ...rect, x: rect.x - box.x, y: rect.y - box.y };
    const glow = makeLayer(box.w, L.h, (c) => drawZoneLine(c, data, local, opts, { ...style, lineWidth: 16 }));
    ctx.save();
    ctx.globalAlpha = opts.theme === 'dark' ? 0.75 : 0.35;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(glow.blurred, box.x, box.y, box.w, L.h);
    ctx.restore();
    drawZoneLine(ctx, data, rect, opts, { ...style, lineWidth: 7, fill: true });
    if (L.axis) withHalo(ctx, opts, () => drawTimeAxis(ctx, data, x, w, baseline(box.y + L.axisTop, AXIS), { family: SANS, weight: 500, size: AXIS }, t.faint, false));
    // Say what the dashed line is; give the number only when it isn't a stat tile already.
    const avg = data.avgHr !== null ? (showsStat(data, opts, 'avgHr') ? 'Dashed line = average' : `Dashed line = average, ${data.stats.avgHr?.value ?? ''}`) : '';
    withHalo(ctx, opts, () => drawFitText(ctx, ['Heart rate', avg].filter(Boolean).join(' · '), x, baseline(box.y + L.capTop, CAPTION), w, { family: SANS, weight: 500, size: CAPTION }, t.muted, 'left', 0.7));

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
