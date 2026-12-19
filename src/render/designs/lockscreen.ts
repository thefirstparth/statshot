import { drawFitText, drawLogo, roundRectPath, setFont, visibleStats, type FontSpec } from '../canvas';
import { measureContext } from '../env';
import { DISPLAY, SANS } from '../font-faces';
import { drawGlass, glassInk, makeBackdrop, type Backdrop } from '../glass';
import { drawIconPath } from '../icons';
import { accentInk, zoneColors } from '../palette';
import { hrrZone } from '../../tcx/stats';
import type { CardData, CardDesign, CardOptions, Rect, StatItem } from '../types';
import { drawZoneLegend, drawZoneLine } from '../zone-graph';
import { baseline, shortPlace, STAT_ICONS } from './shared';
import { legendItems } from './trace';

type Ctx = CanvasRenderingContext2D;

const PAD = 64;
const TOP = 92;
const DATE = 40;
const CLOCK = 232;
const LABEL = 34;
const DISC = 200;
const CAPTION = 28;
const PANEL_PAD = 40;
const P_HEAD = 32;
const P_GRAPH = 210;
const LEGEND = 24;
const EXTRA = 32;
const LOGO = 26;
const RADIUS = 72;

const WEEKDAYS: Record<string, string> = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
const MONTHS: Record<string, string> = {
  Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June',
  Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December',
};

/** "Saturday 19 December · 2 sessions", the line above the clock. */
function dateLine(data: CardData): string {
  const [d, m] = data.shortDate.split(' ');
  return [`${WEEKDAYS[data.weekday] ?? data.weekday} ${d} ${MONTHS[m] ?? m}`, data.sessionsText].filter(Boolean).join(' · ');
}

function bigItem(data: CardData, opts: CardOptions): StatItem | undefined {
  return data.stats[opts.bigStat] ?? data.stats.duration;
}

/** "3h 58m" → [["3","h"],["58","m"]]; "2006"+"kcal" → [["2006","kcal"]]. */
function bigParts(item: StatItem): [string, string][] {
  if (item.unit) return [[item.number, item.unit]];
  const parts = [...item.number.matchAll(/(\d+)\s*([hms])/g)].map((m) => [m[1], m[2]] as [string, string]);
  return parts.length && parts.map((p) => p.join('')).join(' ') === item.number ? parts : [[item.number, '']];
}

/** Up to three round gauges; the time range (too long for a circle) and the rest go in the widget. */
function split(data: CardData, opts: CardOptions) {
  const big = bigItem(data, opts);
  const rest = visibleStats(data, opts).filter((s) => s.key !== big?.key);
  const discs = rest.filter((s) => s.key !== 'timeRange').slice(0, 3);
  const extra = rest.filter((s) => !discs.includes(s));
  return { big, discs, extra };
}

const hasGraph = (data: CardData, opts: CardOptions) => opts.showGraph && data.hrSeries.length > 1;

function layout(data: CardData, opts: CardOptions) {
  const { big, discs, extra } = split(data, opts);
  let y = TOP;
  const dateTop = y;
  y += DATE * 1.2 + 4;
  const clockTop = y;
  y += big ? CLOCK * 0.98 : 0;
  const labelTop = y + 10;
  y = labelTop + LABEL * 1.2;
  const discTop = y + 64;
  if (discs.length) y = discTop + DISC + 16 + CAPTION * 1.2;
  const graph = hasGraph(data, opts);
  const legend = graph ? legendItems(data, opts) : [];
  const panel = graph || extra.length > 0;
  const panelTop = y + 56;
  let ph = 0;
  if (panel) {
    ph = PANEL_PAD;
    if (graph) ph += P_HEAD * 1.2 + 24 + P_GRAPH + (legend.length ? 24 + LEGEND * 1.2 : 0);
    if (extra.length) ph += (graph ? 28 : 0) + extra.length * EXTRA * 1.35;
    ph += PANEL_PAD - 8;
    y = panelTop + ph;
  }
  const logoTop = y + 52;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { big, discs, extra, dateTop, clockTop, labelTop, discTop, graph, legend, panel, panelTop, ph, logoTop, h: y + PAD };
}

/** Share of the heart-rate reserve a bpm reaches (0–1), for the HR gauges; null without zones. */
function hrShare(data: CardData, bpm: number): number | null {
  const z = data.zones;
  if (!z) return null;
  return Math.max(0, Math.min(1, (bpm - z.restingHr) / Math.max(1, z.maxHr - z.restingHr)));
}

/** What a gauge's ring shows, if anything honest: HR against your reserve, effort against the session. */
function gauge(data: CardData, s: StatItem, opts: CardOptions): { frac: number; color: string } | null {
  const z = data.zones;
  const bpm = s.key === 'avgHr' ? data.avgHr : s.key === 'maxHr' ? data.maxHr : s.key === 'minHr' ? data.minHr : null;
  if (bpm !== null && z) {
    const frac = hrShare(data, bpm);
    return frac === null ? null : { frac, color: zoneColors(opts.theme)[hrrZone(bpm, z.restingHr, z.maxHr)] };
  }
  if (s.key === 'zoneMin' && z && data.durationSec > 0) {
    return { frac: Math.min(1, ((z.moderate + z.vigorous + z.peak) * 60) / data.durationSec), color: accentInk(opts) };
  }
  return null;
}

function drawDisc(ctx: Ctx, bd: Backdrop | null, ox: number, oy: number, cx: number, top: number, s: StatItem, data: CardData, opts: CardOptions): void {
  const t = glassInk(opts);
  const r = DISC / 2;
  const cy = top + r;
  drawGlass(ctx, bd, ox, oy, cx - r, top, DISC, DISC, opts, { radius: r, frost: 0.4 });
  const g = gauge(data, s, opts);
  const ringR = r - 22;
  if (g) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 12;
    const a0 = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, a0, a0 + sweep);
    ctx.strokeStyle = opts.theme === 'dark' ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.1)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, a0, a0 + sweep * Math.max(0.02, g.frac));
    ctx.strokeStyle = g.color;
    ctx.stroke();
    ctx.restore();
  } else {
    drawIconPath(ctx, STAT_ICONS[s.key], accentInk(opts), cx - 20, top + 34, 40);
  }
  const num: FontSpec = { family: DISPLAY, weight: 800, size: 64 };
  drawFitText(ctx, s.number, cx, cy + (g ? 18 : 30), DISC * 0.68, num, t.ink, 'center', 0.5);
  if (s.unit) drawFitText(ctx, s.unit, cx, cy + (g ? 56 : 66), DISC * 0.6, { family: SANS, weight: 600, size: 24 }, t.muted, 'center');
  drawFitText(ctx, s.short, cx, top + DISC + 16 + CAPTION * 0.9, DISC + 40, { family: SANS, weight: 600, size: CAPTION }, t.muted, 'center');
}

export const lockscreen: CardDesign = {
  id: 'lockscreen',
  name: 'Lock screen',
  blurb: 'Your big number as the clock, stats as glass gauges',
  supportsAccent: true,
  supportsGraph: true,
  supportsBigStat: true,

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
    const cx = box.x + W / 2;

    // The wallpaper: the colour field with the sport glyph huge behind the clock.
    const bd = solid
      ? makeBackdrop(W, L.h, data, opts, (b) => {
          const s = W * 1.05;
          drawIconPath(b, data.sportIcon, opts.theme === 'dark' ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.75)', W - s * 0.62, L.discTop - s * 0.55, s);
        })
      : null;
    if (bd) {
      ctx.save();
      roundRectPath(ctx, box.x, box.y, W, L.h, RADIUS);
      ctx.clip();
      ctx.drawImage(bd.canvas, box.x, box.y, W, L.h);
      ctx.restore();
    }

    // Soft halo so the clock stays readable on any photo when see-through.
    if (!solid) {
      ctx.shadowColor = opts.theme === 'dark' ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.8)';
      ctx.shadowBlur = 24;
    }
    drawFitText(ctx, dateLine(data), cx, box.y + baseline(L.dateTop, DATE), W - PAD * 2, { family: SANS, weight: 600, size: DATE }, t.ink, 'center', 0.6);

    if (L.big) {
      // The clock: numbers huge, units small, centred as one line.
      const parts = bigParts(L.big);
      const ctx2 = measureContext();
      let size = CLOCK;
      const widthAt = (k: number) => {
        let w = 0;
        parts.forEach(([n, u], i) => {
          setFont(ctx2, { family: DISPLAY, weight: 800, size: k });
          w += ctx2.measureText(n).width;
          if (u) {
            setFont(ctx2, { family: DISPLAY, weight: 700, size: k * 0.4 });
            w += k * 0.04 + ctx2.measureText(u).width;
          }
          if (i < parts.length - 1) w += k * 0.18;
        });
        return w;
      };
      const maxW = W - PAD * 2;
      if (widthAt(size) > maxW) size = Math.floor((size * maxW) / widthAt(size));
      let x = cx - widthAt(size) / 2;
      const base = box.y + L.clockTop + size * 0.8 + (CLOCK - size) * 0.5;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = opts.theme === 'dark' ? 'rgba(255,255,255,0.94)' : 'rgba(16,17,20,0.9)';
      parts.forEach(([n, u], i) => {
        setFont(ctx, { family: DISPLAY, weight: 800, size });
        ctx.fillText(n, x, base);
        x += ctx.measureText(n).width;
        if (u) {
          setFont(ctx, { family: DISPLAY, weight: 700, size: size * 0.4 });
          x += size * 0.04;
          ctx.fillText(u, x, base);
          x += ctx.measureText(u).width;
        }
        if (i < parts.length - 1) x += size * 0.18;
      });
      const place = shortPlace(data, 24);
      const label = [data.title, L.big.label.toLowerCase(), place].filter(Boolean).join(' · ');
      drawFitText(ctx, label, cx, box.y + baseline(L.labelTop, LABEL), W - PAD * 2, { family: SANS, weight: 500, size: LABEL }, t.muted, 'center', 0.6);
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    // Gauges, spaced evenly across the card.
    const n = L.discs.length;
    if (n) {
      const gap = n === 1 ? 0 : Math.min(64, (W - PAD * 2 - n * DISC) / (n - 1));
      const rowW = n * DISC + (n - 1) * gap;
      L.discs.forEach((s, i) => drawDisc(ctx, bd, box.x, box.y, box.x + (W - rowW) / 2 + DISC / 2 + i * (DISC + gap), box.y + L.discTop, s, data, opts));
    }

    // The widget: heart rate, plus any stats that didn't get a gauge.
    if (L.panel) {
      const px = box.x + PAD - 16;
      const pw = W - (PAD - 16) * 2;
      const py = box.y + L.panelTop;
      drawGlass(ctx, bd, box.x, box.y, px, py, pw, L.ph, opts, { radius: 52, frost: 0.5 });
      const ix = px + PANEL_PAD;
      const iw = pw - PANEL_PAD * 2;
      let y = py + PANEL_PAD;
      if (L.graph) {
        drawIconPath(ctx, 'favorite-fill', zoneColors(opts.theme)[3], ix, y - 2, P_HEAD + 4);
        drawFitText(ctx, 'Heart rate', ix + P_HEAD + 16, baseline(y, P_HEAD), iw, { family: SANS, weight: 600, size: P_HEAD }, t.ink);
        y += P_HEAD * 1.2 + 24;
        drawZoneLine(ctx, data, { x: ix, y, w: iw, h: P_GRAPH }, opts, { lineWidth: 6, fill: true, fallback: accentInk(opts) });
        y += P_GRAPH;
        if (L.legend.length) {
          y += 24;
          drawZoneLegend(ctx, L.legend, ix, baseline(y, LEGEND), iw, { size: LEGEND, ink: t.ink, muted: t.muted, family: SANS });
          y += LEGEND * 1.2;
        }
        if (L.extra.length) y += 28;
      }
      for (const s of L.extra) {
        drawFitText(ctx, s.label, ix, baseline(y, EXTRA), iw * 0.5, { family: SANS, weight: 500, size: EXTRA }, t.muted);
        drawFitText(ctx, s.value, ix + iw, baseline(y, EXTRA), iw * 0.55, { family: SANS, weight: 700, size: EXTRA }, t.ink, 'right', 0.6);
        y += EXTRA * 1.35;
      }
    }

    if (opts.showLogo) drawLogo(ctx, cx, box.y + L.logoTop + LOGO * 0.6, LOGO, t.faint, 'center');
  },
};
