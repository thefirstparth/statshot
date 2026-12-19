/**
 * Lens (glass): the heart-rate line is the picture, in the picked colour, with a clear glass lens
 * magnifying the peak. The stats sit in one glass panel under it, divided by hairlines.
 */
import { drawFitText, rgba, visibleStats } from '../canvas';
import { measureContext } from '../env';
import { SANS } from '../font-faces';
import { drawGlass, drawLens, glassGround, glassInk, makeLayer, withHalo } from '../glass';
import type { CardData, CardDesign, CardOptions, Rect, StatItem } from '../types';
import { cardBackdrop, drawFooter, drawHeader, drawHrLine, drawStatValue, LOGO, measureHeader, PAD, sharedSize } from './glass-parts';
import { baseline, showsStat, showsTimeStat } from './shared';
import { drawTimeAxis, hourTicks } from './trace';

type Ctx = CanvasRenderingContext2D;

const LENS = 112;
const MAG = 1.7;
const LINE = 300;
const AXIS = 22;
const CELL_H = 150;
const P_IN = 24;
const LABEL = 24;

/** Stat rows for the panel: up to three across; four make two pairs. */
function statRows(stats: StatItem[]): StatItem[][] {
  const per = stats.length === 4 ? 2 : 3;
  const out: StatItem[][] = [];
  for (let i = 0; i < stats.length; i += per) out.push(stats.slice(i, i + per));
  return out;
}

function layout(data: CardData, opts: CardOptions) {
  const head = measureHeader(measureContext(), data, 920 - PAD * 2);
  const graphTop = PAD + head.h + 36;
  // Room above the line for the lens over the peak.
  const lineTop = graphTop + LENS - 24;
  let y = lineTop + LINE;
  const axis = showsTimeStat(data, opts) && hourTicks(data).length > 0;
  const axisTop = y + 16;
  if (axis) y = axisTop + AXIS * 1.2;
  const rows = statRows(visibleStats(data, opts));
  const panelTop = y + 48;
  const panelH = rows.length * CELL_H + P_IN * 2;
  if (rows.length) y = panelTop + panelH;
  const logoTop = y + 44;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { head, graphTop, lineTop, axis, axisTop, rows, panelTop, panelH, logoTop, h: y + PAD };
}

export const lens: CardDesign = {
  id: 'lens',
  name: 'Lens',
  blurb: 'Your heart rate under a glass lens',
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
    const rect = { x: PAD, y: L.lineTop, w: box.w - PAD * 2, h: LINE };
    let pts: [number, number][] = [];
    const line = (c: Ctx) => {
      pts = drawHrLine(c, data, rect, opts, 7, null);
    };
    // The line lives in the backdrop (or a clear layer on see-through cards) so the lens can magnify it.
    const bd = cardBackdrop(box, L.h, opts, line) ?? makeLayer(box.w, L.h, line);
    ctx.drawImage(bd.canvas, box.x, box.y, bd.w, bd.h);
    drawHeader(ctx, opts.background === 'solid' ? bd : null, box, data, opts, box.y + PAD, L.head);
    if (L.axis) withHalo(ctx, opts, () => drawTimeAxis(ctx, data, box.x + rect.x, rect.w, baseline(box.y + L.axisTop, AXIS), { family: SANS, weight: 500, size: AXIS }, t.faint, false));

    // The lens over the highest point, kept clear of the header and the card's edges.
    if (pts.length) {
      const peak = pts.reduce((a, b) => (b[1] < a[1] ? b : a));
      const cx = box.x + Math.max(PAD + LENS, Math.min(box.w - PAD - LENS, peak[0]));
      const cy = box.y + Math.max(L.graphTop + LENS, peak[1]);
      drawLens(ctx, bd, box.x, box.y, cx, cy, LENS, MAG, opts);
      const label = showsStat(data, opts, 'maxHr') ? 'Peak' : `Peak ${data.stats.maxHr?.value ?? ''}`.trim();
      const cw = Math.min(rect.w, label.length * 17 + 64);
      const capY = cy + LENS + 18;
      const panelBd = opts.background === 'solid' ? bd : null;
      drawGlass(ctx, panelBd, box.x, box.y, cx - cw / 2, capY, cw, 56, opts, { radius: 28 });
      drawFitText(ctx, label, cx, capY + 37, cw - 32, { family: SANS, weight: 600, size: 26 }, t.ink, 'center', 0.7);
    }

    if (L.rows.length) {
      const x = box.x + PAD;
      const w = box.w - PAD * 2;
      const y0 = box.y + L.panelTop;
      drawGlass(ctx, opts.background === 'solid' ? bd : null, box.x, box.y, x, y0, w, L.panelH, opts, { radius: 48 });
      const cells = L.rows.flatMap((row) => row.map((s) => ({ s, maxW: w / row.length - 64 })));
      const size = sharedSize(ctx, cells, 56, 0.55);
      const hair = rgba(opts.theme === 'dark' ? '#FFFFFF' : '#000000', opts.theme === 'dark' ? 0.12 : 0.1);
      L.rows.forEach((row, ri) => {
        const ry = y0 + P_IN + ri * CELL_H;
        const cw = w / row.length;
        if (ri > 0) {
          ctx.fillStyle = hair;
          ctx.fillRect(x + 32, ry, w - 64, 2);
        }
        row.forEach((s, ci) => {
          const cx = x + ci * cw;
          if (ci > 0) {
            ctx.fillStyle = hair;
            ctx.fillRect(cx, ry + 28, 2, CELL_H - 56);
          }
          drawStatValue(ctx, s, cx + 32, ry + 30 + size * 0.82, cw - 64, size, t.ink, t.muted);
          drawFitText(ctx, s.label, cx + 32, ry + 30 + size * 0.82 + 20 + LABEL, cw - 64, { family: SANS, weight: 500, size: LABEL }, t.muted, 'left', 0.7);
        });
      });
    }

    drawFooter(ctx, box, opts, L.logoTop);
  },
};
