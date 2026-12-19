/**
 * Zones, Material 3 Expressive: Duration and Calories as two connected tiles, then a wavy ring with
 * one segment per zone reached, a scalloped centre
 * holding the time at moderate effort or harder, and a connected list where every zone has its
 * own shape as well as its colour.
 */
import { drawFitText, drawLogo, roundRectPath, setFont } from '../canvas';
import { measureContext } from '../env';
import { DISPLAY, SANS } from '../font-faces';
import { drawIconPath } from '../icons';
import { cornersPath, fillM3Shape, m3Colors, wavyArc, type M3Shape } from '../material';
import { ZONE_NAMES } from '../palette';
import { formatMinutes, hrrZoneStarts } from '../../tcx/stats';
import { effortMinutes, unmeasuredMinutes, zoneItems } from '../zone-graph';
import type { CardData, CardDesign, CardOptions, Rect } from '../types';
import { drawHeader, LOGO, measureHeader } from './m3-parts';
import { leadPair, showsTimeStat, STAT_ICONS } from './shared';
import { valueParts } from './trace';

type Ctx = CanvasRenderingContext2D;

const PAD = 56;
const BADGE = 120;
const DONUT = 560;
const RING = 34;
const ROW_H = 112;
const ROW_GAP = 6;
const TIME_W = 150;
const PCT_W = 90;
const ZONE_SHAPES: M3Shape[] = ['circle', 'cookie6', 'cookie9', 'burst'];
const PAIR_H = 200;
const PAIR_VALUE = 88;

export type Row = { name: string; range: string; pct: string; time: string; color: string | null };

/**
 * The centre number. Normally the real time at moderate or harder; when that is exactly one
 * zone's time (only one zone that hard), it would repeat that row, so the centre shows the share
 * of the session instead (and the rows drop their % column).
 */
export function centre(data: CardData, opts: CardOptions): { big: string; share: boolean } | null {
  const effort = effortMinutes(data);
  if (effort === null) return null;
  const time = data.stats.zoneMin?.value ?? formatMinutes(effort);
  if (!zoneItems(data, opts.theme).some((it) => it.text === time)) return { big: time, share: false };
  return { big: `${Math.round((effort / Math.max(1, data.durationSec / 60)) * 100)}%`, share: true };
}

/** Legend rows, hardest zone first. Zero-minute zones are left out; the top zone shown has no ceiling. */
export function rows(data: CardData, opts: CardOptions): Row[] {
  const z = data.zones;
  if (!z) return [...ZONE_NAMES].reverse().map((name) => ({ name, range: '', pct: '', time: '–', color: null }));
  const items = zoneItems(data, opts.theme);
  // Shares are of the whole playing time, so time without heart rate gets its own row.
  const missing = unmeasuredMinutes(data);
  const total = items.reduce((s, it) => s + it.minutes, 0) + missing || 1;
  const starts = hrrZoneStarts(z.restingHr, z.maxHr);
  const top = items[items.length - 1];
  const share = centre(data, opts)?.share;
  const out: Row[] = items
    .map((it) => ({
      name: it.name,
      range: it === top && it.index > 0 ? `${starts[it.index - 1]}+ bpm` : it.range,
      pct: share ? '' : `${Math.round((it.minutes / total) * 100)}%`,
      time: it.text,
      color: it.color,
    }))
    .reverse();
  if (missing) out.push({ name: 'No heart rate', range: '', pct: share ? '' : `${Math.round((missing / total) * 100)}%`, time: formatMinutes(missing), color: null });
  return out;
}

function layout(data: CardData, opts: CardOptions) {
  const range = showsTimeStat(data, opts) ? (data.stats.timeRange?.value ?? '') : '';
  const head = measureHeader(measureContext(), data, 920 - PAD * 2, BADGE, [`${data.weekday} ${data.shortDate}`, data.sessionsText, range]);
  const list = rows(data, opts);
  // Duration and Calories first, as two connected tiles; then the ring and the zones.
  const pair = leadPair(data, opts);
  const pairTop = PAD + head.h + 48;
  const donutTop = (pair.length ? pairTop + PAIR_H : PAD + head.h) + 56;
  const rowsTop = donutTop + DONUT + 56;
  let y = rowsTop + list.length * ROW_H + (list.length - 1) * ROW_GAP;
  const logoTop = y + 44;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { head, list, pair, pairTop, donutTop, rowsTop, logoTop, h: y + PAD };
}

/** One segment per zone, light → peak clockwise from the top; time without heart rate is the plain track. */
function drawRing(ctx: Ctx, data: CardData, opts: CardOptions, cx: number, cy: number, r: number, track: string): void {
  const items = zoneItems(data, opts.theme);
  const missing = unmeasuredMinutes(data);
  const total = items.reduce((s, it) => s + it.minutes, 0) + missing;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = RING;
  ctx.strokeStyle = track;
  if (!total) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Round caps reach past each end, so the gap covers them (M3's gap between indicator parts).
  const gap = items.length + (missing ? 1 : 0) > 1 ? 0.16 : 0;
  let a = -Math.PI / 2;
  const segment = (minutes: number, color: string, wavy: boolean) => {
    const sweep = (minutes / total) * Math.PI * 2;
    const a0 = a + gap / 2;
    const a1 = Math.max(a0 + 0.001, a + sweep - gap / 2);
    ctx.strokeStyle = color;
    // Short segments stay smooth: a wave needs room to read as one.
    if (wavy && (a1 - a0) * r > 120) wavyArc(ctx, cx, cy, r, a0, a1, 6, 84);
    else {
      ctx.beginPath();
      ctx.arc(cx, cy, r, a0, a1);
      ctx.stroke();
    }
    a += sweep;
  };
  for (const it of items) segment(it.minutes, it.color, true);
  if (missing) segment(missing, track, false);
  ctx.restore();
}

export const zones: CardDesign = {
  id: 'zones',
  name: 'Zones',
  blurb: 'Time in each heart-rate zone, as a wavy ring',
  needsHr: true,
  needsZones: true,
  supportsAccent: true,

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

    if (L.pair.length) {
      const seam = 8;
      const tw = (w - seam * (L.pair.length - 1)) / L.pair.length;
      const py = box.y + L.pairTop;
      let size = PAIR_VALUE;
      for (const s of L.pair) {
        const { num, unit } = valueParts(s);
        setFont(ctx, { family: DISPLAY, weight: 800, size: PAIR_VALUE });
        let vw = ctx.measureText(num).width;
        setFont(ctx, { family: SANS, weight: 600, size: PAIR_VALUE * 0.36 });
        if (unit) vw += 12 + ctx.measureText(unit).width;
        size = Math.min(size, Math.floor((PAIR_VALUE * (tw - 80)) / vw));
      }
      L.pair.forEach((s, i) => {
        const tx = x + i * (tw + seam);
        const first = i === 0;
        const last = i === L.pair.length - 1;
        cornersPath(ctx, tx, py, tw, PAIR_H, [first ? 40 : 12, last ? 40 : 12, last ? 40 : 12, first ? 40 : 12]);
        ctx.fillStyle = m.surfaceContainerHighest;
        ctx.fill();
        drawIconPath(ctx, STAT_ICONS[s.key], m.primary, tx + 40, py + 36, 34);
        drawFitText(ctx, s.label, tx + 86, py + 36 + 26, tw - 126, { family: SANS, weight: 600, size: 28 }, m.onSurfaceVariant, 'left', 0.7);
        const { num, unit } = valueParts(s);
        const base = py + PAIR_H - 40;
        const nw = drawFitText(ctx, num, tx + 40, base, tw - 80, { family: DISPLAY, weight: 800, size }, m.onSurface, 'left', 1);
        if (unit) drawFitText(ctx, unit, tx + 40 + nw + 12, base - 4, tw - 80 - nw - 12, { family: SANS, weight: 600, size: size * 0.36 }, m.onSurfaceVariant, 'left', 1);
      });
    }

    const cx = box.x + box.w / 2;
    const cy = box.y + L.donutTop + DONUT / 2;
    const r = DONUT / 2 - RING;
    drawRing(ctx, data, opts, cx, cy, r, m.surfaceContainerHighest);
    // Centre: a cookie holding the time at moderate effort or harder.
    const c = centre(data, opts);
    const inner = r - RING - 18;
    fillM3Shape(ctx, 'cookie12', cx, cy, inner, m.primaryContainer);
    if (c) {
      drawFitText(ctx, c.big, cx, cy + 22, inner * 1.6, { family: DISPLAY, weight: 800, size: 104 }, m.onPrimaryContainer, 'center', 0.5);
      drawFitText(ctx, c.share ? 'of the time at moderate or harder' : 'moderate or harder', cx, cy + 74, inner * 1.6, { family: SANS, weight: 600, size: 30 }, m.onPrimaryContainer, 'center', 0.6);
    } else {
      const lock = 64;
      drawIconPath(ctx, 'lock-fill', m.onPrimaryContainer, cx - lock / 2, cy - lock - 8, lock);
      drawFitText(ctx, 'Add resting heart rate', cx, cy + 40, inner * 1.6, { family: SANS, weight: 600, size: 30 }, m.onPrimaryContainer, 'center', 0.6);
      drawFitText(ctx, 'and age in Settings', cx, cy + 80, inner * 1.6, { family: SANS, weight: 600, size: 30 }, m.onPrimaryContainer, 'center', 0.6);
    }

    // Rows: a connected list, hardest zone first, each zone with its own shape.
    L.list.forEach((row, i) => {
      const ry = box.y + L.rowsTop + i * (ROW_H + ROW_GAP);
      const mid = ry + ROW_H / 2;
      const first = i === 0;
      const last = i === L.list.length - 1;
      cornersPath(ctx, x, ry, w, ROW_H, [first ? 40 : 12, first ? 40 : 12, last ? 40 : 12, last ? 40 : 12]);
      ctx.fillStyle = m.surfaceContainerHighest;
      ctx.fill();
      const zi = (ZONE_NAMES as readonly string[]).indexOf(row.name);
      fillM3Shape(ctx, zi >= 0 ? ZONE_SHAPES[zi] : 'circle', x + 60, mid, 24, row.color ?? m.outlineVariant);
      const nameX = x + 108;
      const nameMax = w - (nameX - x) - TIME_W - PCT_W - 56;
      const nw = drawFitText(ctx, row.name, nameX, mid + 12, nameMax, { family: SANS, weight: 700, size: 34 }, m.onSurface, 'left', 0.7);
      if (row.range && nameMax - nw - 16 > 40) drawFitText(ctx, row.range, nameX + nw + 16, mid + 10, nameMax - nw - 16, { family: SANS, weight: 500, size: 24 }, m.onSurfaceVariant, 'left', 0.8);
      if (row.pct) drawFitText(ctx, row.pct, x + w - 36 - TIME_W - 16, mid + 10, PCT_W, { family: SANS, weight: 600, size: 26 }, m.onSurfaceVariant, 'right');
      drawFitText(ctx, row.time, x + w - 36, mid + 13, TIME_W, { family: DISPLAY, weight: 800, size: 40 }, m.onSurface, 'right', 0.7);
    });

    if (opts.showLogo) drawLogo(ctx, box.x + box.w / 2, box.y + L.logoTop + LOGO * 0.6, LOGO, m.onSurfaceVariant, 'center');
  },
};
