/**
 * Summary, Material 3 Expressive: the title with a shaped sport badge, the stats as one connected
 * group (Duration and Calories side by side in filled containers, each stat with its own shape), and the heart rate
 * with a wavy indicator for the share of time at moderate effort or harder.
 */
import { drawFitText, drawLogo, roundRectPath, setFont, visibleStats, type FontSpec } from '../canvas';
import { measureContext } from '../env';
import { DISPLAY, SANS } from '../font-faces';
import { drawIconPath } from '../icons';
import { cornersPath, fillM3Shape, m3Colors, wavyLine, type M3Colors, type M3Shape } from '../material';
import type { CardData, CardDesign, CardOptions, Rect, StatItem, StatKey } from '../types';
import { drawZoneLegend, drawZoneLine } from '../zone-graph';
import { connected, drawHeader, LOGO, measureHeader, OUTER, SEAM } from './m3-parts';
import { baseline, leadPair, showsTimeStat, STAT_ICONS } from './shared';
import { drawTimeAxis, hourTicks, legendItems, valueParts } from './trace';

type Ctx = CanvasRenderingContext2D;

/** Each stat gets its own shape, so the icons read as a family rather than a row of circles. */
const STAT_SHAPES: Record<StatKey, M3Shape> = {
  duration: 'cookie4',
  energy: 'sunny',
  avgHr: 'cookie9',
  maxHr: 'burst',
  minHr: 'cookie6',
  zoneMin: 'clover4',
  distance: 'clover8',
  timeRange: 'cookie12',
};

const PAD = 56;
const BADGE = 168;
const LEAD_H = 236;
const TILE_H = 236;
const TILE_IN = 40;
const SHAPE = 76;
const LEAD_VALUE = 104;
const VALUE = 76;
const UNIT = 0.36;
const HR_IN = 40;
const HR_HEAD = 80;
const HR_LINE = 210;
const AXIS = 22;
const LEGEND = 52;
const WAVE = 46;

function layout(data: CardData, opts: CardOptions) {
  const ctx = measureContext();
  const stats = visibleStats(data, opts);
  // Duration and Calories lead, side by side in filled containers; the rest follow two by two.
  const pair = leadPair(data, opts);
  const leads = pair.length ? pair : stats.slice(0, 1);
  const rest = stats.filter((s) => !leads.includes(s));
  // Two by two; Time of day is too long for half a row, so it always gets a row of its own, last.
  const pairs = rest.filter((s) => s.key !== 'timeRange');
  const grid: StatItem[][] = [];
  for (let i = 0; i < pairs.length; i += 2) grid.push(pairs.slice(i, i + 2));
  const time = rest.find((s) => s.key === 'timeRange');
  if (time) grid.push([time]);
  const head = measureHeader(ctx, data, 920 - PAD * 2, BADGE, [`${data.weekday} ${data.shortDate}`, data.sessionsText]);
  const gridTop = PAD + head.h + 48;
  let y = gridTop + (leads.length ? LEAD_H + (grid.length ? SEAM : 0) : 0) + grid.length * TILE_H + Math.max(0, grid.length - 1) * SEAM;
  const graph = opts.showGraph && data.hrSeries.length > 1;
  const legend = graph ? legendItems(data, opts) : [];
  const z = data.zones;
  const share = graph && z && data.durationSec > 0 ? Math.min(1, ((z.moderate + z.vigorous + z.peak) * 60) / data.durationSec) : null;
  // Clock hours under the line only with Time of day on.
  const axis = graph && showsTimeStat(data, opts) && hourTicks(data).length > 0;
  const hrTop = y + (stats.length ? 28 : 0);
  const hrH = HR_IN + HR_HEAD + HR_LINE + (axis ? 16 + AXIS * 1.2 : 0) + (share !== null ? WAVE : 0) + (legend.length ? LEGEND : 0) + HR_IN - 10;
  if (graph) y = hrTop + hrH;
  const logoTop = y + 44;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { head, leads, grid, gridTop, graph, legend, share, axis, hrTop, hrH, logoTop, h: y + PAD };
}

function valueWidth(ctx: Ctx, s: StatItem, size: number): number {
  const { num, unit } = valueParts(s);
  setFont(ctx, { family: DISPLAY, weight: 800, size });
  let w = ctx.measureText(num).width;
  if (unit) {
    setFont(ctx, { family: SANS, weight: 600, size: size * UNIT });
    w += 12 + ctx.measureText(unit).width;
  }
  return w;
}

/** One size for every value in the small tiles, so a long one doesn't make its row look uneven. */
function sharedSize(ctx: Ctx, cells: { s: StatItem; maxW: number }[]): number {
  let size = VALUE;
  for (const { s, maxW } of cells) {
    const w = valueWidth(ctx, s, VALUE);
    if (w > maxW) size = Math.min(size, Math.floor((VALUE * maxW) / w));
  }
  return Math.max(size, Math.round(VALUE * 0.5));
}

function statTile(ctx: Ctx, s: StatItem, x: number, y: number, w: number, h: number, radii: [number, number, number, number], m: M3Colors, lead: boolean, size: number): void {
  cornersPath(ctx, x, y, w, h, radii);
  ctx.fillStyle = lead ? m.primaryContainer : m.surfaceContainerHighest;
  ctx.fill();
  const ink = lead ? m.onPrimaryContainer : m.onSurface;
  const muted = lead ? m.onPrimaryContainer : m.onSurfaceVariant;
  fillM3Shape(ctx, STAT_SHAPES[s.key], x + TILE_IN + SHAPE / 2, y + TILE_IN + SHAPE / 2, SHAPE / 2, lead ? m.surfaceContainerLow : m.secondaryContainer);
  drawIconPath(ctx, STAT_ICONS[s.key], lead ? m.primary : m.onSecondaryContainer, x + TILE_IN + SHAPE * 0.24, y + TILE_IN + SHAPE * 0.24, SHAPE * 0.52);
  drawFitText(ctx, s.label, x + TILE_IN + SHAPE + 20, y + TILE_IN + SHAPE / 2 + 11, w - TILE_IN * 2 - SHAPE - 20, { family: SANS, weight: 600, size: 30 }, muted, 'left', 0.6);
  const { num, unit } = valueParts(s);
  const base = y + h - TILE_IN;
  const maxW = w - TILE_IN * 2;
  const unitF: FontSpec = { family: SANS, weight: 600, size: size * UNIT };
  const uw = unit ? (setFont(ctx, unitF), ctx.measureText(unit).width + 12) : 0;
  const nw = drawFitText(ctx, num, x + TILE_IN, base, Math.max(1, maxW - uw), { family: DISPLAY, weight: 800, size }, ink, 'left', 1);
  if (unit) drawFitText(ctx, unit, x + TILE_IN + nw + 12, base - 4, uw, unitF, muted, 'left', 1);
}

export const summary: CardDesign = {
  id: 'summary',
  name: 'Summary',
  blurb: 'Big title, your stats as one connected group',
  supportsAccent: true,
  supportsGraph: true,

  background(opts) {
    return m3Colors(opts).surface;
  },

  measure(_w, data, opts) {
    return { h: Math.round(layout(data, opts).h) };
  },

  draw(ctx: Ctx, box: Rect, data: CardData, opts: CardOptions) {
    const m = m3Colors(opts);
    const L = layout(data, opts);
    roundRectPath(ctx, box.x, box.y, box.w, L.h, 80);
    ctx.fillStyle = m.surfaceContainerLow;
    ctx.fill();
    const x = box.x + PAD;
    const w = box.w - PAD * 2;
    drawHeader(ctx, data, m, x, box.y + PAD, w, BADGE, L.head);

    // One connected group: the lead stat across the top, the rest two by two (a lone last one spans the row).
    const nr = (L.leads.length ? 1 : 0) + L.grid.length;
    const half = (w - SEAM) / 2;
    const size = sharedSize(ctx, L.grid.flatMap((row) => row.map((s) => ({ s, maxW: (row.length === 1 ? w : half) - TILE_IN * 2 }))));
    let y = box.y + L.gridTop;
    let r = 0;
    if (L.leads.length) {
      const lw = L.leads.length === 1 ? w : half;
      // One size for the pair, as big as both fit.
      let leadSize = LEAD_VALUE;
      for (const s of L.leads) leadSize = Math.min(leadSize, Math.floor((LEAD_VALUE * (lw - TILE_IN * 2)) / valueWidth(ctx, s, LEAD_VALUE)));
      leadSize = Math.max(Math.round(LEAD_VALUE * 0.5), leadSize);
      L.leads.forEach((s, ci) => statTile(ctx, s, x + ci * (lw + SEAM), y, lw, LEAD_H, connected(0, ci, nr, L.leads.length), m, true, leadSize));
      y += LEAD_H + SEAM;
      r = 1;
    }
    L.grid.forEach((row, ri) => {
      const cw = row.length === 1 ? w : half;
      row.forEach((s, ci) => statTile(ctx, s, x + ci * (cw + SEAM), y, cw, TILE_H, connected(r + ri, ci, nr, row.length), m, false, size));
      y += TILE_H + SEAM;
    });

    if (L.graph) {
      const hy = box.y + L.hrTop;
      roundRectPath(ctx, x, hy, w, L.hrH, OUTER);
      ctx.fillStyle = m.surfaceContainerHighest;
      ctx.fill();
      const ix = x + HR_IN;
      const iw = w - HR_IN * 2;
      fillM3Shape(ctx, 'cookie9', ix + 26, hy + HR_IN + 26, 26, m.tertiaryContainer);
      drawIconPath(ctx, 'favorite-fill', m.onTertiaryContainer, ix + 10, hy + HR_IN + 10, 32);
      drawFitText(ctx, 'Heart rate', ix + 70, hy + HR_IN + 37, iw / 2 - 70, { family: SANS, weight: 600, size: 32 }, m.onSurface);
      if (L.share !== null) {
        drawFitText(ctx, `${Math.round(L.share * 100)}% at moderate or harder`, x + w - HR_IN, hy + HR_IN + 37, iw / 2, { family: SANS, weight: 600, size: 26 }, m.onSurfaceVariant, 'right', 0.6);
      }
      // The line, with a little headroom so the peak never touches the title row.
      const series = data.hrSeries;
      let lo = Infinity;
      let hi = -Infinity;
      for (const s of series) {
        lo = Math.min(lo, s.bpm);
        hi = Math.max(hi, s.bpm);
      }
      const span = Math.max(12, hi - lo);
      const rect = { x: ix, y: hy + HR_IN + HR_HEAD, w: iw, h: HR_LINE };
      drawZoneLine(ctx, data, rect, opts, { lineWidth: 6, fill: true, fallback: m.primary, scale: { min: lo - span * 0.08, max: hi + span * 0.1 } });
      let yy = rect.y + rect.h;
      if (L.axis) {
        drawTimeAxis(ctx, data, ix, iw, baseline(yy + 16, AXIS), { family: SANS, weight: 500, size: AXIS }, m.onSurfaceVariant, false);
        yy += 16 + AXIS * 1.2;
      }
      if (L.share !== null) {
        // Wavy indicator: the share of the session at moderate effort or harder, with its stop dot.
        const ly = yy + WAVE / 2 + 4;
        const end = ix + iw * L.share;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineWidth = 10;
        ctx.strokeStyle = m.primary;
        wavyLine(ctx, ix + 5, Math.max(ix + 6, end - 5), ly, 6, 40);
        if (L.share < 0.97) {
          ctx.strokeStyle = m.secondaryContainer;
          ctx.beginPath();
          ctx.moveTo(end + 18, ly);
          ctx.lineTo(ix + iw - 5, ly);
          ctx.stroke();
        }
        ctx.fillStyle = m.primary;
        ctx.beginPath();
        ctx.arc(ix + iw - 5, ly, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        yy += WAVE;
      }
      if (L.legend.length) {
        drawZoneLegend(ctx, L.legend, ix, yy + 36, iw, { size: 24, ink: m.onSurface, muted: m.onSurfaceVariant, family: SANS });
      }
    }

    if (opts.showLogo) drawLogo(ctx, box.x + box.w / 2, box.y + L.logoTop + LOGO * 0.6, LOGO, m.onSurfaceVariant, 'center');
  },
};
