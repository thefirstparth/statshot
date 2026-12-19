import { drawFitText, drawLogo, roundRectPath, seriesRange, visibleStats } from '../canvas';
import { DISPLAY, SANS } from '../font-faces';
import { drawGlass, drawLens, glassInk, makeBackdrop, makeLayer } from '../glass';
import { drawIconPath } from '../icons';
import { accentInk, accentTones } from '../palette';
import type { CardData, CardDesign, CardOptions, Rect, StatItem } from '../types';
import { drawZoneLegend, drawZoneLine } from '../zone-graph';
import { metaLine, showsStat, STAT_ICONS } from './shared';
import { legendItems } from './trace';

type Ctx = CanvasRenderingContext2D;

const PAD = 56;
const HEAD = 150;
const GRAPH_GAP = 40;
const GRAPH = 560;
const LENS = 150;
const CHIP = 124;
const CHIP_GAP = 20;
const LEGEND = 24;
const LOGO = 26;

function rows(stats: StatItem[]): StatItem[][] {
  const out: StatItem[][] = [];
  for (let i = 0; i < stats.length; i += 2) out.push(stats.slice(i, i + 2));
  return out;
}

function layout(data: CardData, opts: CardOptions) {
  const graphTop = PAD + HEAD + GRAPH_GAP;
  const legend = legendItems(data, opts);
  const legendTop = graphTop + GRAPH + 28;
  let y = graphTop + GRAPH + (legend.length ? 28 + LEGEND * 1.2 : 0);
  const r = rows(visibleStats(data, opts));
  const chipsTop = y + 44;
  if (r.length) y = chipsTop + r.length * CHIP + (r.length - 1) * CHIP_GAP;
  const logoTop = y + 44;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { graphTop, legend, legendTop, rows: r, chipsTop, logoTop, h: y + PAD };
}

export const lens: CardDesign = {
  id: 'lens',
  name: 'Lens',
  blurb: 'Your heart rate under glass, your peak magnified',
  needsHr: true,
  supportsAccent: true,

  background(opts) {
    return opts.theme === 'dark' ? '#07080C' : '#EEF0F6';
  },

  measure(_width, data, opts) {
    return { h: Math.round(layout(data, opts).h) };
  },

  draw(ctx: Ctx, box: Rect, data: CardData, opts: CardOptions) {
    const L = layout(data, opts);
    const t = glassInk(opts);
    const solid = opts.background === 'solid';
    const W = box.w;
    const graph = { x: -8, y: L.graphTop, w: W + 16, h: GRAPH };
    let peak: [number, number] = [W / 2, L.graphTop + GRAPH / 2];
    const paintLine = (c: Ctx, ox: number, oy: number) => {
      // Headroom above the peak, so the lens has room over it.
      const range = seriesRange(data.hrSeries);
      const scale = { min: range.min - (range.max - range.min) * 0.05, max: range.max + (range.max - range.min) * 0.45 };
      const pts = drawZoneLine(c, data, { ...graph, x: graph.x + ox, y: graph.y + oy }, opts, { lineWidth: 16, fill: true, fallback: accentInk(opts), scale });
      const top = pts.reduce((a, p) => (p[1] < a[1] ? p : a), pts[0] ?? peak);
      peak = [top[0] - ox, top[1] - oy];
    };
    // The heart-rate line is part of the backdrop, so the lens can magnify it.
    const bd = solid ? makeBackdrop(W, L.h, data, opts, (b) => paintLine(b, 0, 0)) : null;
    if (bd) {
      ctx.save();
      roundRectPath(ctx, box.x, box.y, W, L.h, 72);
      ctx.clip();
      ctx.drawImage(bd.canvas, box.x, box.y, W, L.h);
      ctx.restore();
    } else {
      paintLine(ctx, box.x, box.y);
    }
    // See-through: the lens magnifies a copy of the line alone.
    const lensSrc = bd ?? makeLayer(W, L.h, (b) => paintLine(b, 0, 0));

    // The lens over the peak, kept inside the card.
    const lx = Math.min(W - PAD - LENS, Math.max(PAD + LENS, peak[0]));
    const ly = Math.max(L.graphTop + LENS + 8, peak[1]);
    drawLens(ctx, lensSrc, box.x, box.y, box.x + lx, box.y + ly, LENS, 1.8, opts);
    // Its label: the peak value, unless a stat already prints it.
    const label = data.maxHr !== null && !showsStat(data, opts, 'maxHr') ? `peak ${data.maxHr} bpm` : 'peak';
    const lw = 40 + label.length * 15;
    const ty = box.y + ly + LENS + 22;
    drawGlass(ctx, bd, box.x, box.y, box.x + lx - lw / 2, ty, lw, 56, opts, { radius: 28, frost: 0.6 });
    drawFitText(ctx, label, box.x + lx, ty + 38, lw - 24, { family: SANS, weight: 700, size: 26 }, t.ink, 'center');

    if (L.legend.length) drawZoneLegend(ctx, L.legend, box.x + PAD, box.y + L.legendTop + LEGEND * 0.9, W - PAD * 2, { size: LEGEND, ink: t.ink, muted: t.muted, family: SANS, align: 'center' });

    // Header capsule.
    const hx = box.x + PAD;
    const hw = W - PAD * 2;
    const hy = box.y + PAD;
    drawGlass(ctx, bd, box.x, box.y, hx, hy, hw, HEAD, opts, { radius: HEAD / 2, frost: 0.5 });
    const d = HEAD - 36;
    const tones = accentTones(opts);
    ctx.beginPath();
    ctx.arc(hx + 18 + d / 2, hy + HEAD / 2, d / 2, 0, Math.PI * 2);
    ctx.fillStyle = tones.bg;
    ctx.fill();
    drawIconPath(ctx, data.sportIcon, tones.fg, hx + 18 + d * 0.2, hy + 18 + d * 0.2, d * 0.6);
    const tx = hx + 18 + d + 26;
    drawFitText(ctx, data.title, tx, hy + HEAD / 2 + 6, hw - (tx - hx) - 40, { family: DISPLAY, weight: 800, size: 58 }, t.ink, 'left', 0.55);
    drawFitText(ctx, metaLine(data), tx, hy + HEAD / 2 + 46, hw - (tx - hx) - 40, { family: SANS, weight: 500, size: 28 }, t.muted, 'left', 0.6);

    // Stat capsules, two per row.
    const accent = accentInk(opts);
    L.rows.forEach((row, ri) => {
      const cy = box.y + L.chipsTop + ri * (CHIP + CHIP_GAP);
      const cw = row.length === 1 ? hw : (hw - CHIP_GAP) / 2;
      row.forEach((s, i) => {
        const cx = hx + i * (cw + CHIP_GAP);
        drawGlass(ctx, bd, box.x, box.y, cx, cy, cw, CHIP, opts, { radius: CHIP / 2, frost: 0.5 });
        drawIconPath(ctx, STAT_ICONS[s.key], accent, cx + 34, cy + CHIP / 2 - 22, 44);
        const vx = cx + 96;
        const vw = cw - 96 - 34;
        const num = s.key === 'timeRange' ? s.value : s.number;
        const nw = drawFitText(ctx, num, vx, cy + CHIP / 2 + 6, vw - (s.unit && s.key !== 'timeRange' ? 70 : 0), { family: DISPLAY, weight: 800, size: 50 }, t.ink, 'left', 0.5);
        if (s.unit && s.key !== 'timeRange') drawFitText(ctx, s.unit, vx + nw + 8, cy + CHIP / 2 + 4, 70, { family: SANS, weight: 600, size: 24 }, t.muted);
        drawFitText(ctx, s.label, vx, cy + CHIP / 2 + 40, vw, { family: SANS, weight: 500, size: 24 }, t.muted, 'left', 0.6);
      });
    });

    if (opts.showLogo) drawLogo(ctx, box.x + W / 2, box.y + L.logoTop + LOGO * 0.6, LOGO, t.faint, 'center');
  },
};
