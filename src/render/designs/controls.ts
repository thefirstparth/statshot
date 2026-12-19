import { drawFitText, drawHeartMark, drawLogo, roundRectPath, visibleStats } from '../canvas';
import { DISPLAY, SANS } from '../font-faces';
import { drawGlass, glassInk, makeBackdrop, type Backdrop } from '../glass';
import { drawIconPath } from '../icons';
import { accentInk, accentTones, zoneColors } from '../palette';
import type { CardData, CardDesign, CardOptions, Rect, StatItem } from '../types';
import { drawZoneLegend, drawZoneLine } from '../zone-graph';
import { metaLine, STAT_ICONS } from './shared';
import { legendItems } from './trace';

type Ctx = CanvasRenderingContext2D;

const PAD = 44;
const GAP = 20;
const COLS = 4;
const R = 44; // module corner radius
const IN = 26; // module padding

type Kind =
  | { k: 'head' }
  | { k: 'wide'; s: StatItem }
  | { k: 'small'; s: StatItem }
  | { k: 'hr' }
  | { k: 'slider'; s: StatItem | null }
  | { k: 'logo' };
type Module = Kind & { w: number; h: number; col: number; row: number };

const cellSize = (width: number) => (width - PAD * 2 - GAP * (COLS - 1)) / COLS;
const hasGraph = (data: CardData, opts: CardOptions) => opts.showGraph && data.hrSeries.length > 1;

/** Share of the session at moderate effort or harder (0–1), or null without zones. */
function effortShare(data: CardData): number | null {
  const z = data.zones;
  if (!z || data.durationSec <= 0) return null;
  return Math.min(1, ((z.moderate + z.vigorous + z.peak) * 60) / data.durationSec);
}

/**
 * Rows of 4 cells. The title spans a row; stats follow (the lead stat and the time range 2 wide,
 * the rest 1 wide), a short last row ending in the logo tile or with its last stat stretched, so
 * no cell is ever empty; then heart rate 3 wide beside the effort slider (or 4 wide alone).
 */
function pack(data: CardData, opts: CardOptions): { mods: Module[]; rows: number } {
  const stats = visibleStats(data, opts);
  const share = effortShare(data);
  const effort = stats.find((s) => s.key === 'zoneMin') ?? null;
  const graph = hasGraph(data, opts);
  const sliderOn = share !== null && (graph || !!effort);
  const rest = stats.filter((s) => !(sliderOn && s === effort));
  const lead = rest.find((s) => s.key === 'duration') ?? rest[0];
  const items: Kind[] = [];
  if (lead) items.push({ k: 'wide', s: lead });
  for (const s of rest) if (s !== lead) items.push(s.key === 'timeRange' ? { k: 'wide', s } : { k: 'small', s });

  const mods: Module[] = [{ k: 'head', w: 4, h: 1, col: 0, row: 0 }];
  let row = 1;
  let col = 0;
  let logo = opts.showLogo;
  const close = () => {
    if (col === 0) return;
    // The row's last stat stretches; the logo tile, if shown, takes the final cell.
    const room = COLS - col - (logo ? 1 : 0);
    mods[mods.length - 1].w += room;
    if (logo) {
      mods.push({ k: 'logo', w: 1, h: 1, col: COLS - 1, row });
      logo = false;
    }
    row += 1;
    col = 0;
  };
  for (const it of items) {
    const w = it.k === 'wide' ? 2 : 1;
    if (col + w > COLS) close();
    mods.push({ ...it, w, h: 1, col, row });
    col += w;
    if (col === COLS) {
      row += 1;
      col = 0;
    }
  }
  close();
  if (graph || sliderOn) {
    if (graph) mods.push({ k: 'hr', w: sliderOn ? 3 : 4, h: 2, col: 0, row });
    if (sliderOn) mods.push({ k: 'slider', s: effort, w: graph ? 1 : 4, h: graph ? 2 : 1, col: graph ? 3 : 0, row });
    row += graph ? 2 : 1;
  }
  return { mods, rows: row };
}

function layout(width: number, data: CardData, opts: CardOptions) {
  const cell = cellSize(width);
  const { mods, rows } = pack(data, opts);
  // A logo that found no hole sits under the grid.
  const footer = opts.showLogo && !mods.some((m) => m.k === 'logo');
  const gridH = rows * cell + (rows - 1) * GAP;
  const h = PAD + gridH + (footer ? 70 : 0) + PAD;
  return { cell, mods, rows, footer, gridH, h };
}

function rectOf(m: Module, box: Rect, cell: number) {
  return {
    x: box.x + PAD + m.col * (cell + GAP),
    y: box.y + PAD + m.row * (cell + GAP),
    w: m.w * cell + (m.w - 1) * GAP,
    h: m.h * cell + (m.h - 1) * GAP,
  };
}

function drawModule(ctx: Ctx, m: Module, r: { x: number; y: number; w: number; h: number }, bd: Backdrop | null, box: Rect, data: CardData, opts: CardOptions): void {
  const t = glassInk(opts);
  const accent = accentInk(opts);
  const round = m.k === 'logo' ? r.w / 2 : R;
  drawGlass(ctx, bd, box.x, box.y, r.x, r.y, r.w, r.h, opts, { radius: round, frost: 0.45 });
  const ix = r.x + IN;
  const iw = r.w - IN * 2;
  switch (m.k) {
    case 'head': {
      // Sport glyph in a filled circle, like a toggle that's on.
      const d = r.h - IN * 2;
      const tones = accentTones(opts);
      ctx.beginPath();
      ctx.arc(ix + d / 2, r.y + r.h / 2, d / 2, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      drawIconPath(ctx, data.sportIcon, opts.theme === 'dark' ? '#0B0C10' : tones.bg, ix + d * 0.2, r.y + IN + d * 0.2, d * 0.6);
      const tx = ix + d + 28;
      const tw = r.x + r.w - IN - tx;
      drawFitText(ctx, data.title, tx, r.y + r.h / 2 + 4, tw, { family: DISPLAY, weight: 800, size: 64 }, t.ink, 'left', 0.55);
      drawFitText(ctx, metaLine(data), tx, r.y + r.h / 2 + 52, tw, { family: SANS, weight: 500, size: 30 }, t.muted, 'left', 0.6);
      break;
    }
    case 'wide': {
      drawIconPath(ctx, STAT_ICONS[m.s.key], accent, ix, r.y + IN, 40);
      drawFitText(ctx, m.s.label, ix + 54, r.y + IN + 30, iw - 54, { family: SANS, weight: 600, size: 28 }, t.muted, 'left', 0.6);
      const num = m.s.key === 'timeRange' ? m.s.value : m.s.number;
      const unit = m.s.key === 'timeRange' ? '' : m.s.unit;
      const nw = drawFitText(ctx, num, ix, r.y + r.h - IN - 6, iw - (unit ? 90 : 0), { family: DISPLAY, weight: 800, size: 84 }, t.ink, 'left', 0.45);
      if (unit) drawFitText(ctx, unit, ix + nw + 10, r.y + r.h - IN - 8, 90, { family: SANS, weight: 600, size: 30 }, t.muted);
      break;
    }
    case 'small': {
      drawIconPath(ctx, STAT_ICONS[m.s.key], accent, ix, r.y + IN, 38);
      if (m.s.unit) drawFitText(ctx, m.s.unit, r.x + r.w - IN, r.y + IN + 28, iw - 50, { family: SANS, weight: 600, size: 24 }, t.muted, 'right');
      drawFitText(ctx, m.s.number, ix, r.y + r.h - IN - 36, iw, { family: DISPLAY, weight: 800, size: 58 }, t.ink, 'left', 0.5);
      drawFitText(ctx, m.s.short, ix, r.y + r.h - IN, iw, { family: SANS, weight: 600, size: 24 }, t.muted, 'left', 0.6);
      break;
    }
    case 'hr': {
      drawIconPath(ctx, 'favorite-fill', zoneColors(opts.theme)[3], ix, r.y + IN - 2, 36);
      drawFitText(ctx, 'Heart rate', ix + 48, r.y + IN + 28, iw - 48, { family: SANS, weight: 600, size: 30 }, t.ink);
      const legend = legendItems(data, opts);
      const legendH = legend.length ? 44 : 0;
      const gy = r.y + IN + 60;
      drawZoneLine(ctx, data, { x: ix, y: gy, w: iw, h: r.y + r.h - IN - legendH - gy }, opts, { lineWidth: 6, fill: true, fallback: accent });
      if (legend.length) drawZoneLegend(ctx, legend, ix, r.y + r.h - IN - 4, iw, { size: 20, ink: t.ink, muted: t.muted, family: SANS });
      break;
    }
    case 'slider': {
      // A vertical slider filled to the share of the session at moderate effort or harder.
      const share = effortShare(data) ?? 0;
      const fillH = Math.max(r.w * 0.5, r.h * share);
      ctx.save();
      roundRectPath(ctx, r.x, r.y, r.w, r.h, R);
      ctx.clip();
      const g = ctx.createLinearGradient(0, r.y + r.h - fillH, 0, r.y + r.h);
      const zc = zoneColors(opts.theme);
      g.addColorStop(0, zc[2]);
      g.addColorStop(1, zc[1]);
      ctx.fillStyle = g;
      ctx.fillRect(r.x, r.y + r.h - fillH, r.w, fillH);
      ctx.restore();
      drawIconPath(ctx, 'monitor_heart-fill', '#FFFFFF', r.x + r.w / 2 - 22, r.y + r.h - IN - 44, 44);
      const pct = `${Math.round(share * 100)}%`;
      drawFitText(ctx, m.s ? m.s.value : pct, r.x + r.w / 2, r.y + IN + 46, iw, { family: DISPLAY, weight: 800, size: 46 }, t.ink, 'center', 0.5);
      drawFitText(ctx, m.s ? 'moderate+' : 'at moderate+', r.x + r.w / 2, r.y + IN + 80, iw, { family: SANS, weight: 600, size: 22 }, t.muted, 'center', 0.6);
      break;
    }
    case 'logo': {
      const s = r.w * 0.26;
      drawHeartMark(ctx, r.x + (r.w - s) / 2, r.y + r.h * 0.26, s, accent);
      drawFitText(ctx, 'Sweatshot', r.x + r.w / 2, r.y + r.h - IN - 4, iw, { family: SANS, weight: 600, size: 22 }, t.muted, 'center', 0.6);
      break;
    }
  }
}

export const controls: CardDesign = {
  id: 'controls',
  name: 'Controls',
  blurb: 'Your stats as a grid of glass controls',
  supportsAccent: true,
  supportsGraph: true,

  background(opts) {
    return opts.theme === 'dark' ? '#07080C' : '#EEF0F6';
  },

  measure(width, data, opts) {
    return { h: Math.round(layout(width, data, opts).h) };
  },

  draw(ctx: Ctx, box: Rect, data: CardData, opts: CardOptions) {
    const L = layout(box.w, data, opts);
    const solid = opts.background === 'solid';
    const bd = solid
      ? makeBackdrop(box.w, L.h, data, opts, (b) => {
          // Big soft rings behind the grid give the glass something to bend.
          b.lineWidth = 60;
          b.strokeStyle = opts.theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.7)';
          for (const [x, y, rr] of [[0.85, 0.2, 0.42], [0.1, 0.75, 0.36]]) {
            b.beginPath();
            b.arc(box.w * x, L.h * y, box.w * rr, 0, Math.PI * 2);
            b.stroke();
          }
        })
      : null;
    if (bd) {
      ctx.save();
      roundRectPath(ctx, box.x, box.y, box.w, L.h, 72);
      ctx.clip();
      ctx.drawImage(bd.canvas, box.x, box.y, box.w, L.h);
      ctx.restore();
    }
    for (const m of L.mods) drawModule(ctx, m, rectOf(m, box, L.cell), bd, box, data, opts);
    if (L.footer) drawLogo(ctx, box.x + box.w / 2, box.y + PAD + L.gridH + 44, 26, glassInk(opts).faint, 'center');
  },
};
