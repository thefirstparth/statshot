/**
 * Material 3 Expressive versions of Summary and Zones (mockups for review): M3 colour roles from
 * the picked colour, connected groups (big outer, small inner corners), the expressive shape
 * family for icons, and the wavy indicator.
 */
import { drawFitText, drawLogo, roundRectPath, setFont, visibleStats, type FontSpec } from '../canvas';
import { measureContext } from '../env';
import { DISPLAY, SANS } from '../font-faces';
import { drawIconPath } from '../icons';
import { cornersPath, fillM3Shape, m3Colors, wavyArc, wavyLine, type M3Colors, type M3Shape } from '../material';
import type { CardData, CardDesign, CardOptions, Rect, StatItem, StatKey } from '../types';
import { drawZoneLegend, drawZoneLine, zoneItems } from '../zone-graph';
import { baseline, metaLine, shortPlace, showsTimeStat, STAT_ICONS } from './shared';
import { legendItems, titleLines } from './trace';
import { centre, rows as zoneRows } from './zones';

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

const OUTER = 56;
const INNER = 14;
const SEAM = 8;

/** Corner radii for cell (r, c) of a connected grid with `nr` rows, `nc` columns in this row. */
function connected(r: number, c: number, nr: number, nc: number): [number, number, number, number] {
  const top = r === 0;
  const bottom = r === nr - 1;
  const left = c === 0;
  const right = c === nc - 1;
  return [top && left ? OUTER : INNER, top && right ? OUTER : INNER, bottom && right ? OUTER : INNER, bottom && left ? OUTER : INNER];
}

function header(ctx: Ctx, data: CardData, m: M3Colors, x: number, y: number, w: number, badge: number, sub: string): number {
  fillM3Shape(ctx, 'cookie9', x + badge / 2, y + badge / 2, badge / 2, m.primaryContainer);
  drawIconPath(ctx, data.sportIcon, m.onPrimaryContainer, x + badge * 0.22, y + badge * 0.22, badge * 0.56);
  const tx = x + badge + 32;
  const tw = w - badge - 32;
  const head = titleLines(ctx, data.title, tw, { family: DISPLAY, weight: 800, size: 76 }, 2);
  const blockH = head.lines.length * head.size * 1.02 + 12 + 34 * 1.2;
  let ty = y + Math.max(0, (badge - blockH) / 2);
  for (const line of head.lines) {
    drawFitText(ctx, line, tx, baseline(ty, head.size), tw, { family: DISPLAY, weight: 800, size: head.size }, m.onSurface);
    ty += head.size * 1.02;
  }
  drawFitText(ctx, sub, tx, baseline(ty + 12, 34), tw, { family: SANS, weight: 500, size: 34 }, m.onSurfaceVariant, 'left', 0.7);
  return Math.max(badge, blockH);
}

// ── Summary ──────────────────────────────────────────────────────────────────

const PAD = 56;
const BADGE = 168;
const LEAD_H = 236;
const TILE_H = 236;
const HR_H = 420;
const LOGO = 26;

function summaryLayout(data: CardData, opts: CardOptions) {
  const ctx = measureContext();
  const stats = visibleStats(data, opts);
  const lead = stats.find((s) => s.key === 'duration') ?? stats[0];
  const rest = stats.filter((s) => s !== lead);
  const grid: StatItem[][] = [];
  for (let i = 0; i < rest.length; i += 2) grid.push(rest.slice(i, i + 2));
  const headH = header(ctx, data, m3Colors(opts), 0, 0, 920 - PAD * 2, BADGE, metaLine(data));
  const gridTop = PAD + headH + 48;
  let y = gridTop + (lead ? LEAD_H : 0) + grid.length * (TILE_H + SEAM);
  const graph = opts.showGraph && data.hrSeries.length > 1;
  const hrTop = y + 28;
  if (graph) y = hrTop + HR_H;
  const logoTop = y + 44;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { lead, grid, gridTop, graph, hrTop, logoTop, h: y + PAD };
}

function statTile(ctx: Ctx, s: StatItem, x: number, y: number, w: number, h: number, radii: [number, number, number, number], m: M3Colors, lead: boolean): void {
  cornersPath(ctx, x, y, w, h, radii);
  ctx.fillStyle = lead ? m.primaryContainer : m.surfaceContainerHighest;
  ctx.fill();
  const ink = lead ? m.onPrimaryContainer : m.onSurface;
  const muted = lead ? m.onPrimaryContainer : m.onSurfaceVariant;
  const IN = 40;
  const S = 76;
  fillM3Shape(ctx, STAT_SHAPES[s.key], x + IN + S / 2, y + IN + S / 2, S / 2, lead ? m.surfaceContainerLow : m.secondaryContainer);
  drawIconPath(ctx, STAT_ICONS[s.key], lead ? m.primary : m.onSecondaryContainer, x + IN + S * 0.24, y + IN + S * 0.24, S * 0.52);
  drawFitText(ctx, s.label, x + IN + S + 20, y + IN + S / 2 + 11, w - IN * 2 - S - 20, { family: SANS, weight: 600, size: 30 }, muted, 'left', 0.6);
  const num = s.key === 'timeRange' ? s.value : s.number;
  const unit = s.key === 'timeRange' ? '' : s.unit;
  const size = lead ? 104 : 76;
  const base = y + h - IN;
  const numF: FontSpec = { family: DISPLAY, weight: 800, size };
  const uw = unit ? (setFont(ctx, { family: SANS, weight: 600, size: size * 0.36 }), ctx.measureText(unit).width + 12) : 0;
  const nw = drawFitText(ctx, num, x + IN, base, w - IN * 2 - uw, numF, ink, 'left', 0.45);
  if (unit) drawFitText(ctx, unit, x + IN + nw + 12, base - 4, uw, { family: SANS, weight: 600, size: size * 0.36 }, muted);
}

export const summaryM3: CardDesign = {
  id: 'summary-m3',
  name: 'Summary (Material)',
  blurb: 'Big title, your stats as a connected group',
  supportsAccent: true,
  supportsGraph: true,

  background(opts) {
    return m3Colors(opts).surface;
  },

  measure(_w, data, opts) {
    return { h: Math.round(summaryLayout(data, opts).h) };
  },

  draw(ctx: Ctx, box: Rect, data: CardData, opts: CardOptions) {
    const m = m3Colors(opts);
    const L = summaryLayout(data, opts);
    roundRectPath(ctx, box.x, box.y, box.w, L.h, 80);
    ctx.fillStyle = m.surfaceContainerLow;
    ctx.fill();
    const x = box.x + PAD;
    const w = box.w - PAD * 2;
    header(ctx, data, m, x, box.y + PAD, w, BADGE, metaLine(data));

    // One connected group: the lead stat across the top, the rest two by two below.
    const nr = (L.lead ? 1 : 0) + L.grid.length;
    let y = box.y + L.gridTop;
    let r = 0;
    if (L.lead) {
      statTile(ctx, L.lead, x, y, w, LEAD_H, connected(0, 0, nr, 1), m, true);
      y += LEAD_H + SEAM;
      r = 1;
    }
    L.grid.forEach((row, ri) => {
      const cw = (w - SEAM * (row.length - 1)) / row.length;
      row.forEach((s, ci) => statTile(ctx, s, x + ci * (cw + SEAM), y, cw, TILE_H, connected(r + ri, ci, nr, row.length), m, false));
      y += TILE_H + SEAM;
    });

    if (L.graph) {
      const hy = box.y + L.hrTop;
      roundRectPath(ctx, x, hy, w, HR_H, OUTER);
      ctx.fillStyle = m.surfaceContainerHighest;
      ctx.fill();
      const IN = 40;
      fillM3Shape(ctx, 'cookie9', x + IN + 26, hy + IN + 26, 26, m.tertiaryContainer);
      drawIconPath(ctx, 'favorite-fill', m.onTertiaryContainer, x + IN + 10, hy + IN + 10, 32);
      drawFitText(ctx, 'Heart rate', x + IN + 70, hy + IN + 37, w / 2, { family: SANS, weight: 600, size: 32 }, m.onSurface);
      // Wavy indicator: the share of the session at moderate effort or harder.
      const z = data.zones;
      const share = z && data.durationSec > 0 ? Math.min(1, ((z.moderate + z.vigorous + z.peak) * 60) / data.durationSec) : null;
      let bottom = hy + HR_H - IN;
      const legend = legendItems(data, opts);
      if (legend.length) {
        drawZoneLegend(ctx, legend, x + IN, bottom - 4, w - IN * 2, { size: 24, ink: m.onSurface, muted: m.onSurfaceVariant, family: SANS });
        bottom -= 52;
      }
      if (share !== null) {
        const iw = w - IN * 2;
        const label = `${Math.round(share * 100)}% at moderate or harder`;
        drawFitText(ctx, label, x + w - IN, hy + IN + 37, w / 2, { family: SANS, weight: 600, size: 26 }, m.onSurfaceVariant, 'right', 0.6);
        const ly = bottom - 10;
        const end = x + IN + iw * share;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineWidth = 10;
        ctx.strokeStyle = m.primary;
        wavyLine(ctx, x + IN + 5, Math.max(x + IN + 6, end - 5), ly, 6, 40);
        if (share < 0.97) {
          ctx.strokeStyle = m.secondaryContainer;
          ctx.beginPath();
          ctx.moveTo(end + 18, ly);
          ctx.lineTo(x + w - IN - 5, ly);
          ctx.stroke();
        }
        // Stop indicator at the end of the track.
        ctx.fillStyle = m.primary;
        ctx.beginPath();
        ctx.arc(x + w - IN - 5, ly, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        bottom -= 46;
      }
      const top = hy + IN + 80;
      drawZoneLine(ctx, data, { x: x + IN, y: top, w: w - IN * 2, h: bottom - top }, opts, { lineWidth: 6, fill: true, fallback: m.primary });
    }

    if (opts.showLogo) drawLogo(ctx, box.x + box.w / 2, box.y + L.logoTop + LOGO * 0.6, LOGO, m.onSurfaceVariant, 'center');
  },
};

// ── Zones ────────────────────────────────────────────────────────────────────

const DONUT = 560;
const RING = 34;
const ROW_H = 112;
const ZONE_SHAPES: M3Shape[] = ['circle', 'cookie6', 'cookie9', 'burst'];

function zonesLayout(data: CardData, opts: CardOptions) {
  const rows = zoneRows(data, opts);
  const headTop = PAD;
  const donutTop = headTop + 120 + 56;
  const rowsTop = donutTop + DONUT + 56;
  let y = rowsTop + rows.length * ROW_H + (rows.length - 1) * 6;
  const logoTop = y + 44;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { rows, donutTop, rowsTop, logoTop, h: y + PAD };
}

export const zonesM3: CardDesign = {
  id: 'zones-m3',
  name: 'Zones (Material)',
  blurb: 'Time in each heart-rate zone, as a wavy ring',
  needsHr: true,
  needsZones: true,
  supportsAccent: true,

  background(opts) {
    return m3Colors(opts).surface;
  },

  measure(_w, data, opts) {
    return { h: Math.round(zonesLayout(data, opts).h) };
  },

  draw(ctx: Ctx, box: Rect, data: CardData, opts: CardOptions) {
    const m = m3Colors(opts);
    const L = zonesLayout(data, opts);
    roundRectPath(ctx, box.x, box.y, box.w, L.h, 80);
    ctx.fillStyle = m.surfaceContainerLow;
    ctx.fill();
    const x = box.x + PAD;
    const w = box.w - PAD * 2;
    const range = showsTimeStat(data, opts) ? (data.stats.timeRange?.value ?? '') : '';
    const sub = [`${data.weekday} ${data.shortDate}`, data.sessionsText, range, shortPlace(data, 20)].filter(Boolean).join(' · ');
    header(ctx, data, m, x, box.y + PAD, w, 120, sub);

    // The ring: one wavy segment per zone, light → peak clockwise from the top, with M3's gaps.
    const cx = box.x + box.w / 2;
    const cy = box.y + L.donutTop + DONUT / 2;
    const r = DONUT / 2 - RING;
    const items = zoneItems(data, opts.theme);
    const total = items.reduce((s, it) => s + it.minutes, 0);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = RING;
    if (!total) {
      ctx.strokeStyle = m.surfaceContainerHighest;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const gap = items.length > 1 ? 0.16 : 0;
      let a = -Math.PI / 2;
      for (const it of items) {
        const sweep = (it.minutes / total) * Math.PI * 2;
        const a0 = a + gap / 2;
        const a1 = Math.max(a0 + 0.001, a + sweep - gap / 2);
        ctx.strokeStyle = it.color;
        // Short segments stay smooth: a wave needs room to read as one.
        if ((a1 - a0) * r > 120) wavyArc(ctx, cx, cy, r, a0, a1, 6, 84);
        else {
          ctx.beginPath();
          ctx.arc(cx, cy, r, a0, a1);
          ctx.stroke();
        }
        a += sweep;
      }
    }
    ctx.restore();
    // Centre: a cookie holding the time at moderate effort or harder.
    const c = centre(data, opts);
    fillM3Shape(ctx, 'cookie12', cx, cy, r - RING - 18, m.primaryContainer);
    if (c) {
      drawFitText(ctx, c.big, cx, cy + 22, r * 1.1, { family: DISPLAY, weight: 800, size: 104 }, m.onPrimaryContainer, 'center', 0.5);
      drawFitText(ctx, c.share ? 'of the time at moderate or harder' : 'moderate or harder', cx, cy + 74, r * 1.2, { family: SANS, weight: 600, size: 30 }, m.onPrimaryContainer, 'center', 0.6);
    } else {
      drawFitText(ctx, 'Set resting heart rate and age', cx, cy + 10, r * 1.2, { family: SANS, weight: 600, size: 30 }, m.onPrimaryContainer, 'center', 0.6);
    }

    // Rows: a connected list, hardest zone first, each with its own shape.
    L.rows.forEach((row, i) => {
      const ry = box.y + L.rowsTop + i * (ROW_H + 6);
      const first = i === 0;
      const last = i === L.rows.length - 1;
      cornersPath(ctx, x, ry, w, ROW_H, [first ? 40 : 12, first ? 40 : 12, last ? 40 : 12, last ? 40 : 12]);
      ctx.fillStyle = m.surfaceContainerHighest;
      ctx.fill();
      const zi = ['Light', 'Moderate', 'Vigorous', 'Peak'].indexOf(row.name);
      fillM3Shape(ctx, zi >= 0 ? ZONE_SHAPES[zi] : 'circle', x + 36 + 24, ry + ROW_H / 2, 24, row.color ?? m.outlineVariant);
      const nameW = drawFitText(ctx, row.name, x + 108, ry + ROW_H / 2 + 12, w * 0.4, { family: SANS, weight: 700, size: 34 }, m.onSurface);
      if (row.range) drawFitText(ctx, row.range, x + 108 + nameW + 16, ry + ROW_H / 2 + 10, w * 0.3, { family: SANS, weight: 500, size: 24 }, m.onSurfaceVariant);
      if (row.pct) drawFitText(ctx, row.pct, x + w - 190, ry + ROW_H / 2 + 10, 90, { family: SANS, weight: 600, size: 26 }, m.onSurfaceVariant, 'right');
      drawFitText(ctx, row.time, x + w - 36, ry + ROW_H / 2 + 13, 150, { family: DISPLAY, weight: 800, size: 40 }, m.onSurface, 'right');
    });

    if (opts.showLogo) drawLogo(ctx, box.x + box.w / 2, box.y + L.logoTop + LOGO * 0.6, LOGO, m.onSurfaceVariant, 'center');
  },
};
