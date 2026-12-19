/**
 * Lock screen (glass): the date, the duration set like the lock-screen clock with calories under it, a row of round
 * glass widgets in plain ink, and a wide heart-rate widget. The only colour is the heart-rate line, coloured by zone.
 */
import { drawFitText, setFont, visibleStats, type FontSpec } from '../canvas';
import { SANS } from '../font-faces';
import { drawGlass, glassGround, glassInk, withHalo, type Backdrop } from '../glass';
import { drawIconPath } from '../icons';
import type { CardData, CardDesign, CardOptions, Rect, StatItem } from '../types';
import { cardBackdrop, drawFooter, drawHrLine, drawStatValue, LOGO, PAD } from './glass-parts';
import { baseline, leadPair, showsStat, showsTimeStat, STAT_ICONS } from './shared';
import { hourTicks, valueParts } from './trace';

type Ctx = CanvasRenderingContext2D;

const TOP = 80;
const DATE = 34;
const HERO = 210;
const CAPTION = 30;
const SECOND = 96; // calories, under the big duration
const D = 172;
const W_GAP = 40;
const W_LABEL = 24;
const ROW_GAP = 28;
const WIDE_H = 112;
const HR_PAD = 36;
const HR_HEAD = 30;
const HR_LINE = 200;
const AXIS = 22;

const WEEKDAYS: Record<string, string> = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
const MONTHS: Record<string, string> = {
  Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June',
  Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December',
};

/** "Saturday 19 December · 2 sessions", the line above the big number. */
function dateLine(data: CardData): string {
  const [d, m] = data.shortDate.split(' ');
  return [`${WEEKDAYS[data.weekday] ?? data.weekday} ${d} ${MONTHS[m] ?? m}`, data.sessionsText].filter(Boolean).join(' · ');
}

/** "3h 59m" → [["3","h"],["59","m"]]; "2006"+"kcal" → [["2006","kcal"]]. */
function heroParts(item: StatItem): [string, string][] {
  if (item.unit) return [[item.number, item.unit]];
  const parts = [...item.number.matchAll(/(\d+)\s*([hms])/g)].map((m) => [m[1], m[2]] as [string, string]);
  return parts.length && parts.map((p) => p.join('')).join(' ') === item.number ? parts : [[item.number, '']];
}

/** Rows of round widgets, as even as possible, at most four a row. */
function rowsOf<T>(items: T[]): T[][] {
  if (!items.length) return [];
  const n = Math.ceil(items.length / 4);
  const per = Math.ceil(items.length / n);
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += per) out.push(items.slice(i, i + per));
  return out;
}

function layout(data: CardData, opts: CardOptions) {
  // Duration is the clock; Calories sits right under it. The rest become round widgets.
  const pair = leadPair(data, opts);
  const hero = pair[0] ?? visibleStats(data, opts)[0];
  const second = pair[1];
  const rest = visibleStats(data, opts).filter((s) => s !== hero && s !== second);
  const round = rowsOf(rest.filter((s) => s.key !== 'timeRange'));
  const wide = rest.find((s) => s.key === 'timeRange');
  let y = TOP;
  const dateTop = y;
  y += DATE * 1.2 + 18;
  const heroTop = y;
  if (hero) y += HERO * 0.8;
  const secondTop = y + 26;
  if (second) y = secondTop + SECOND * 0.8;
  const captionTop = y + 30;
  y = captionTop + CAPTION * 1.2;
  const roundTop = y + 64;
  if (round.length) y = roundTop + round.length * (D + 14 + W_LABEL * 1.2) + (round.length - 1) * ROW_GAP;
  const wideTop = y + (round.length ? 40 : 56);
  if (wide) y = wideTop + WIDE_H;
  const graph = opts.showGraph && data.hrSeries.length > 1;
  const axis = graph && showsTimeStat(data, opts) && hourTicks(data).length > 0;
  const hrTop = y + (wide || round.length ? 28 : 56);
  const hrH = HR_PAD + HR_HEAD * 1.2 + 28 + HR_LINE + (axis ? 14 + AXIS * 1.2 : 0) + HR_PAD;
  if (graph) y = hrTop + hrH;
  const logoTop = y + 48;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { hero, second, secondTop, round, wide, dateTop, heroTop, captionTop, roundTop, wideTop, graph, axis, hrTop, hrH, logoTop, h: y + PAD };
}

function drawHero(ctx: Ctx, item: StatItem, cx: number, base: number, maxW: number, ink: string, muted: string, max = HERO): void {
  const parts = heroParts(item);
  const measure = (size: number) => {
    let w = 0;
    parts.forEach(([n, u], i) => {
      setFont(ctx, { family: SANS, weight: 700, size });
      w += ctx.measureText(n).width;
      if (u) {
        setFont(ctx, { family: SANS, weight: 600, size: size * 0.36 });
        w += size * 0.04 + ctx.measureText(u).width;
      }
      if (i < parts.length - 1) w += size * 0.16;
    });
    return w;
  };
  const size = Math.min(max, Math.floor((max * maxW) / measure(max)));
  let x = cx - measure(size) / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  parts.forEach(([n, u], i) => {
    setFont(ctx, { family: SANS, weight: 700, size });
    ctx.fillStyle = ink;
    ctx.fillText(n, x, base);
    x += ctx.measureText(n).width;
    if (u) {
      setFont(ctx, { family: SANS, weight: 600, size: size * 0.36 });
      ctx.fillStyle = muted;
      x += size * 0.04;
      ctx.fillText(u, x, base);
      x += ctx.measureText(u).width;
    }
    if (i < parts.length - 1) x += size * 0.16;
  });
}

function roundWidget(ctx: Ctx, bd: Backdrop | null, box: Rect, s: StatItem, cx: number, top: number, size: number, opts: CardOptions): void {
  const t = glassInk(opts);
  const r = D / 2;
  const cy = top + r;
  drawGlass(ctx, bd, box.x, box.y, cx - r, top, D, D, opts, { radius: r });
  drawIconPath(ctx, STAT_ICONS[s.key], t.ink, cx - 16, cy - 58, 32);
  const { num, unit } = valueParts(s);
  drawFitText(ctx, num, cx, cy + (unit ? 22 : 30), D * 0.76, { family: SANS, weight: 700, size }, t.ink, 'center', 0.6);
  if (unit) drawFitText(ctx, unit, cx, cy + 54, D * 0.6, { family: SANS, weight: 600, size: 22 }, t.muted, 'center');
  withHalo(ctx, opts, () => drawFitText(ctx, s.short, cx, top + D + 14 + W_LABEL * 0.9, D + W_GAP - 8, { family: SANS, weight: 500, size: W_LABEL }, t.muted, 'center', 0.7));
}

export const lockscreen: CardDesign = {
  id: 'lockscreen',
  name: 'Lock screen',
  blurb: 'Duration like the clock, calories under it',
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
    const cx = box.x + box.w / 2;
    const inner = box.w - PAD * 2;

    withHalo(ctx, opts, () => {
      drawFitText(ctx, dateLine(data), cx, baseline(box.y + L.dateTop, DATE), inner, { family: SANS, weight: 600, size: DATE }, t.muted, 'center', 0.7);
      if (L.hero) drawHero(ctx, L.hero, cx, box.y + L.heroTop + HERO * 0.76, inner, t.ink, t.muted);
      if (L.second) drawHero(ctx, L.second, cx, box.y + L.secondTop + SECOND * 0.76, inner, t.ink, t.muted, SECOND);
      // The units say what the two numbers are; the caption names the sport (and the number when it isn't obvious).
      const obvious = L.hero?.key === 'duration' || L.hero?.key === 'energy';
      const caption = [data.title, obvious ? '' : L.hero?.label].filter(Boolean).join(' · ');
      const cf: FontSpec = { family: SANS, weight: 500, size: CAPTION };
      setFont(ctx, cf);
      const cw = Math.min(inner - 48, ctx.measureText(caption).width);
      const left = cx - (cw + 44) / 2;
      drawIconPath(ctx, data.sportIcon, t.muted, left, box.y + L.captionTop - 2, 34);
      drawFitText(ctx, caption, left + 44, baseline(box.y + L.captionTop, CAPTION), inner - 48, cf, t.muted, 'left', 0.7);
    });

    // Round widgets: every value at one size.
    let size = 46;
    for (const s of L.round.flat()) {
      setFont(ctx, { family: SANS, weight: 700, size: 46 });
      const w = ctx.measureText(valueParts(s).num).width;
      if (w > D * 0.76) size = Math.min(size, Math.floor((46 * D * 0.76) / w));
    }
    L.round.forEach((row, ri) => {
      const top = box.y + L.roundTop + ri * (D + 14 + W_LABEL * 1.2 + ROW_GAP);
      const total = row.length * D + (row.length - 1) * W_GAP;
      row.forEach((s, i) => roundWidget(ctx, bd, box, s, cx - total / 2 + D / 2 + i * (D + W_GAP), top, Math.max(28, size), opts));
    });

    if (L.wide) {
      const x = box.x + PAD;
      const y = box.y + L.wideTop;
      drawGlass(ctx, bd, box.x, box.y, x, y, inner, WIDE_H, opts, { radius: WIDE_H / 2 });
      drawIconPath(ctx, STAT_ICONS.timeRange, t.ink, x + 40, y + WIDE_H / 2 - 17, 34);
      const lw = drawFitText(ctx, L.wide.label, x + 90, y + WIDE_H / 2 + 10, inner * 0.4, { family: SANS, weight: 500, size: 28 }, t.muted);
      drawStatValue(ctx, L.wide, x + 90 + lw + 32, y + WIDE_H / 2 + 15, inner - 90 - lw - 32 - 40, 44, t.ink, t.muted);
    }

    if (L.graph) {
      const x = box.x + PAD;
      const y = box.y + L.hrTop;
      drawGlass(ctx, bd, box.x, box.y, x, y, inner, L.hrH, opts, { radius: 48 });
      const ix = x + HR_PAD;
      const iw = inner - HR_PAD * 2;
      drawIconPath(ctx, 'favorite-fill', t.ink, ix, y + HR_PAD + 1, 32);
      drawFitText(ctx, 'Heart rate', ix + 44, baseline(y + HR_PAD, HR_HEAD), iw / 2, { family: SANS, weight: 600, size: HR_HEAD }, t.ink);
      // The one insight the line can't show at a glance, unless it is already a widget.
      const effort = data.zones && !showsStat(data, opts, 'zoneMin') ? data.stats.zoneMin?.value : '';
      if (effort) drawFitText(ctx, `${effort} at moderate or harder`, x + inner - HR_PAD, baseline(y + HR_PAD + 3, 26), iw / 2, { family: SANS, weight: 500, size: 26 }, t.muted, 'right', 0.7);
      const rect = { x: ix, y: y + HR_PAD + HR_HEAD * 1.2 + 28, w: iw, h: HR_LINE };
      drawHrLine(ctx, data, rect, opts, 5, L.axis ? baseline(rect.y + rect.h + 14, AXIS) : null);
    }

    drawFooter(ctx, box, opts, L.logoTop);
  },
};
