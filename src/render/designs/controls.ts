/**
 * Controls (glass): the card as a Control Centre. A four-column grid of glass tiles in plain ink;
 * Duration and Calories are the two tiles that are "on" (filled solid), heart rate is a large module and
 * effort is a brightness-style slider. The only colour is the heart-rate line, coloured by zone.
 */
import { drawFitText, roundRectPath, visibleStats } from '../canvas';
import { measureContext } from '../env';
import { SANS } from '../font-faces';
import { drawGlass, glassGround, glassInk, type Backdrop } from '../glass';
import { drawIconPath } from '../icons';
import type { CardData, CardDesign, CardOptions, Rect, StatItem } from '../types';
import { effortMinutes } from '../zone-graph';
import { cardBackdrop, drawFooter, drawHeader, drawHrLine, drawStatValue, LOGO, measureHeader, PAD, sharedSize } from './glass-parts';
import { baseline, leadPair, showsTimeStat, STAT_ICONS } from './shared';
import { hourTicks } from './trace';

type Ctx = CanvasRenderingContext2D;

const COLS = 4;
const GAP = 18;
const CELL = (920 - PAD * 2 - GAP * (COLS - 1)) / COLS;
const RADIUS = 44;
const IN = 28;

/** `half` places a tile in the top or bottom half of a tall row; without it, it fills the row's height. */
type Tile =
  | { kind: 'lead' | 'stat'; s: StatItem; col: number; span: number; half?: 0 | 1 }
  | { kind: 'hr' | 'slider'; col: number; span: number; half?: 0 | 1 };
type Row = { tall: boolean; tiles: Tile[] };

const span = (s: StatItem) => (s.key === 'timeRange' ? 2 : 1);

/** Fills rows of four in order; a row that comes up short stretches its last tile. */
function fill(queue: StatItem[], firsts: StatItem[] = []): Row[] {
  const rows: Row[] = [];
  let cur: Tile[] = [];
  let used = 0;
  const close = () => {
    if (!cur.length) return;
    const last = cur[cur.length - 1];
    last.span += COLS - used;
    rows.push({ tall: false, tiles: cur });
    cur = [];
    used = 0;
  };
  for (const s of firsts) {
    cur.push({ kind: 'lead', s, col: used, span: 2 });
    used += 2;
  }
  const q = [...queue];
  while (q.length) {
    const i = q.findIndex((s) => span(s) <= COLS - used);
    if (i < 0) {
      close();
      continue;
    }
    const [s] = q.splice(i, 1);
    cur.push({ kind: 'stat', s, col: used, span: span(s) });
    used += span(s);
    if (used === COLS) close();
  }
  close();
  return rows;
}

function effortShare(data: CardData): number | null {
  const e = effortMinutes(data);
  return e === null || data.durationSec <= 0 ? null : Math.min(1, (e * 60) / data.durationSec);
}

function layout(data: CardData, opts: CardOptions) {
  const head = measureHeader(measureContext(), data, 920 - PAD * 2);
  const stats = visibleStats(data, opts);
  // Duration and Calories are the two tiles that are "on", side by side across the top.
  const pair = leadPair(data, opts);
  const leads = pair.length ? pair : stats.filter((s) => s.key !== 'timeRange').slice(0, 1);
  const rest = stats.filter((s) => !leads.includes(s));
  const graph = opts.showGraph && data.hrSeries.length > 1;
  const share = graph ? effortShare(data) : null;
  // The first row: the lead tile plus whatever fills it, in order; everything else goes under the heart rate.
  const pick: StatItem[] = [];
  let used = leads.length * 2;
  for (const s of rest) {
    if (used + span(s) > COLS) continue;
    pick.push(s);
    used += span(s);
    if (used === COLS) break;
  }
  const rows: Row[] = fill(pick, leads);
  let left = rest.filter((s) => !pick.includes(s));
  if (graph) {
    // Up to two leftover single tiles stack in a column beside the heart rate, so none sits alone below it.
    const side = left.filter((s) => span(s) === 1).slice(0, 2);
    left = left.filter((s) => !side.includes(s));
    const slider = share !== null ? 1 : 0;
    const hrSpan = COLS - slider - (side.length ? 1 : 0);
    const tiles: Tile[] = [{ kind: 'hr', col: 0, span: hrSpan }];
    side.forEach((s, i) => tiles.push({ kind: 'stat', s, col: hrSpan, span: 1, half: side.length === 2 ? (i as 0 | 1) : undefined }));
    if (slider) tiles.push({ kind: 'slider', col: COLS - 1, span: 1 });
    rows.push({ tall: true, tiles });
  }
  rows.push(...fill(left));
  const gridTop = PAD + head.h + 44;
  let y = gridTop;
  const tops: number[] = [];
  for (const r of rows) {
    tops.push(y);
    y += (r.tall ? CELL * 2 + GAP : CELL) + GAP;
  }
  y -= rows.length ? GAP : 0;
  const axis = graph && showsTimeStat(data, opts) && hourTicks(data).length > 0;
  const logoTop = y + 44;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { head, rows, tops, share, axis, logoTop, h: y + PAD };
}

const onColors = (opts: CardOptions) =>
  opts.theme === 'dark' ? { fill: '#FFFFFF', ink: '#111214', muted: 'rgba(17,18,20,0.6)' } : { fill: '#16171A', ink: '#FFFFFF', muted: 'rgba(255,255,255,0.66)' };

export const controls: CardDesign = {
  id: 'controls',
  name: 'Controls',
  blurb: 'Your stats as a Control Centre of glass tiles',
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
    const on = onColors(opts);
    const bd: Backdrop | null = cardBackdrop(box, L.h, opts);
    if (bd) ctx.drawImage(bd.canvas, box.x, box.y, bd.w, bd.h);
    drawHeader(ctx, bd, box, data, opts, box.y + PAD, L.head);

    const x0 = box.x + PAD;
    const wOf = (n: number) => n * CELL + (n - 1) * GAP;
    // Small tiles share one value size; wide ones another.
    const smalls = L.rows.flatMap((r) => r.tiles).filter((tl): tl is Extract<Tile, { s: StatItem }> => tl.kind === 'stat' && tl.span === 1);
    const smallSize = sharedSize(ctx, smalls.map((tl) => ({ s: tl.s, maxW: CELL - IN * 2 })), 44, 0.6);

    L.rows.forEach((row, ri) => {
      const rowY = box.y + L.tops[ri];
      const rowH = row.tall ? CELL * 2 + GAP : CELL;
      for (const tl of row.tiles) {
        const y = tl.half === undefined ? rowY : rowY + tl.half * (CELL + GAP);
        const h = tl.half === undefined ? rowH : CELL;
        const x = x0 + tl.col * (CELL + GAP);
        const w = wOf(tl.span);
        if (tl.kind === 'lead') {
          drawGlass(ctx, bd, box.x, box.y, x, y, w, h, opts, { radius: RADIUS, solid: on.fill });
          drawIconPath(ctx, STAT_ICONS[tl.s.key], on.ink, x + IN, y + IN, 34);
          drawFitText(ctx, tl.s.label, x + IN + 46, y + IN + 26, w - IN * 2 - 46, { family: SANS, weight: 600, size: 26 }, on.muted, 'left', 0.7);
          drawStatValue(ctx, tl.s, x + IN, y + h - IN - 2, w - IN * 2, 72, on.ink, on.muted);
        } else if (tl.kind === 'stat') {
          drawGlass(ctx, bd, box.x, box.y, x, y, w, h, opts, { radius: RADIUS });
          drawIconPath(ctx, STAT_ICONS[tl.s.key], t.ink, x + IN, y + IN, 34);
          if (tl.span === 1) {
            drawStatValue(ctx, tl.s, x + IN, y + h - IN - 34, w - IN * 2, smallSize, t.ink, t.muted);
            drawFitText(ctx, tl.s.short, x + IN, y + h - IN, w - IN * 2, { family: SANS, weight: 500, size: 22 }, t.muted, 'left', 0.7);
          } else {
            drawFitText(ctx, tl.s.label, x + IN + 46, y + IN + 26, w - IN * 2 - 46, { family: SANS, weight: 600, size: 26 }, t.muted, 'left', 0.7);
            drawStatValue(ctx, tl.s, x + IN, y + h - IN - 2, w - IN * 2, 56, t.ink, t.muted);
          }
        } else if (tl.kind === 'hr') {
          drawGlass(ctx, bd, box.x, box.y, x, y, w, h, opts, { radius: RADIUS });
          drawIconPath(ctx, 'favorite-fill', t.ink, x + IN, y + IN, 32);
          drawFitText(ctx, 'Heart rate', x + IN + 44, y + IN + 25, w / 2, { family: SANS, weight: 600, size: 28 }, t.ink);
          const axisH = L.axis ? 40 : 0;
          const rect = { x: x + IN, y: y + IN + 64, w: w - IN * 2, h: h - IN * 2 - 64 - axisH };
          drawHrLine(ctx, data, rect, opts, 5, L.axis ? baseline(rect.y + rect.h + 12, 22) : null);
        } else if (L.share !== null) {
          // A brightness-style slider: solid from the bottom up to the share at moderate or harder.
          drawGlass(ctx, bd, box.x, box.y, x, y, w, h, opts, { radius: RADIUS });
          const fh = Math.max(RADIUS, h * L.share);
          const fy = y + h - fh;
          ctx.save();
          roundRectPath(ctx, x, y, w, h, RADIUS);
          ctx.clip();
          ctx.fillStyle = on.fill;
          ctx.fillRect(x, fy, w, fh);
          ctx.restore();
          const topInk = fy < y + 110 ? on : { ink: t.ink, muted: t.muted };
          drawFitText(ctx, `${Math.round(L.share * 100)}%`, x + w / 2, y + IN + 38, w - 24, { family: SANS, weight: 700, size: 42 }, topInk.ink, 'center', 0.6);
          drawFitText(ctx, 'moderate+', x + w / 2, y + IN + 70, w - 24, { family: SANS, weight: 500, size: 22 }, topInk.muted, 'center', 0.7);
          const icon = L.share > 0.22 ? on.ink : t.ink;
          drawIconPath(ctx, STAT_ICONS.zoneMin, icon, x + w / 2 - 20, y + h - IN - 40, 40);
        }
      }
    });

    drawFooter(ctx, box, opts, L.logoTop);
  },
};
