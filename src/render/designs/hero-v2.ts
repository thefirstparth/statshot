import { drawFitText, drawLogo, rgba, seriesRange, setFont, splitRows, type FontSpec } from '../canvas';
import { measureContext } from '../env';
import { SANS } from '../font-faces';
import { accentInk } from '../palette';
import type { CardData, CardDesign, CardOptions, StatItem } from '../types';
import { drawZoneLine } from '../zone-graph';
import { afterPair, baseline, drawSportBadge, leadPair } from './shared';
import { bigWidth, colors, drawBig, drawSec, drawTracked, FONT_LABEL, FONT_SEC_LABEL, FONT_SUB, FONT_TITLE, hasTrace, header, secWidth } from './hero';

type Ctx = CanvasRenderingContext2D;

/**
 * Hero number, version 2: Duration and Calories are the headline, the rest is quiet.
 *  - stack: two equally big numbers, one above the other
 *  - split: the two side by side, split by a hairline
 *  - lead:  duration huge, calories as a big second line in the card's colour
 */
export type HeroMode = 'stack' | 'split' | 'lead';

const INSET = 48;
const BADGE = 104;
const BADGE_GAP = 28;
const TITLE_LH = 1.12;
const SUB = 30;
const SUB_LH = 1.3;
const HEAD_GAP = 10;
const LABEL = 26;
const TRACE_H = 110;
const CAPTION = 21;
const SEC_LABEL = 26;
const SEC_VALUE = 60;
const SEC_GAP = 12;
const SEC_ROW_GAP = 40;
const SEC_COL_GAP = 36;
const LOGO = 24;

const BIG: Record<HeroMode, number> = { stack: 236, split: 200, lead: 280 };
const LEAD_SECOND = 0.5; // calories size on 'lead', × BIG

function layout(mode: HeroMode, data: CardData, opts: CardOptions, w: number) {
  const ctx = measureContext();
  const tw = w - BADGE - BADGE_GAP;
  const head = header(ctx, data, opts, tw);
  const headH = Math.max(BADGE, head.h);
  const pair = leadPair(data, opts);
  if (!pair.length && data.stats.duration) pair.push(data.stats.duration);
  const big = BIG[mode];
  let y = headH + 84;
  const blocks: { item: StatItem; x: number; labelTop: number; base: number; size: number; maxW: number; label: boolean }[] = [];
  if (mode === 'stack') {
    for (const item of pair) {
      blocks.push({ item, x: 0, labelTop: y, base: y + LABEL * 1.2 + 10 + big * 0.74, size: big, maxW: w, label: true });
      y += LABEL * 1.2 + 10 + big * 0.74 + 56;
    }
    y -= 56;
  } else if (mode === 'split') {
    const colW = pair.length > 1 ? (w - 48) / 2 : w;
    // Side by side the label already says "Calories", so the number drops "kcal" and can be bigger.
    const cols = pair.map((item) => (item.key === 'energy' ? { ...item, unit: '' } : item));
    // One size for both, the largest that fits each column.
    let size = big;
    for (const item of cols) size = Math.min(size, (big * (colW - 4)) / Math.max(1, bigWidth(ctx, item, big)));
    cols.forEach((item, i) => blocks.push({ item, x: i * (colW + 48), labelTop: y, base: y + LABEL * 1.2 + 10 + size * 0.74, size, maxW: colW, label: true }));
    y += LABEL * 1.2 + 10 + size * 0.74;
  } else {
    const [first, second] = pair;
    if (first) {
      blocks.push({ item: first, x: 0, labelTop: y, base: y + big * 0.74, size: big, maxW: w, label: false });
      y += big * 0.74;
    }
    if (second) {
      const s2 = big * LEAD_SECOND;
      blocks.push({ item: second, x: 0, labelTop: y, base: y + 36 + s2 * 0.74, size: s2, maxW: w, label: false });
      y += 36 + s2 * 0.74;
    }
  }
  y += 8;
  const trace = hasTrace(data, opts);
  const traceTop = y + 56;
  if (trace) y = traceTop + TRACE_H + 14 + CAPTION * 1.2;
  const rows = splitRows(afterPair(data, opts, ['timeRange']), 3);
  const secTop = y + 72;
  const rowH = SEC_LABEL * 1.2 + SEC_GAP + SEC_VALUE;
  if (rows.length) y = secTop + rows.length * rowH + (rows.length - 1) * SEC_ROW_GAP;
  const logoTop = y + 76;
  if (opts.showLogo) y = logoTop + LOGO * 1.2;
  return { tw, head, headH, blocks, trace, traceTop, rows, secTop, rowH, logoTop, h: y };
}

function makeHero(mode: HeroMode, id: string, name: string): CardDesign {
  return {
    id,
    name,
    blurb: 'Duration and calories, big',
    floating: true,
    supportsAccent: true,
    supportsGraph: true,

    background(opts) {
      return opts.theme === 'dark' ? '#0F1012' : '#F6F7F9';
    },

    measure(w, data, opts) {
      return { h: layout(mode, data, opts, w - INSET * 2).h + INSET * 2 };
    },

    draw(ctx: Ctx, box, data, opts) {
      const c = colors(opts);
      const accent = accentInk(opts);
      box = { x: box.x + INSET, y: box.y + INSET, w: box.w - INSET * 2, h: box.h - INSET * 2 };
      const { x, w } = box;
      const top = box.y;
      const L = layout(mode, data, opts, w);

      // Header: badge, title, date line (as version 1).
      drawSportBadge(ctx, data, x, top + (L.headH - BADGE) / 2, BADGE, opts);
      const tx = x + BADGE + BADGE_GAP;
      let ty = top + (L.headH - L.head.h) / 2;
      const titleFont: FontSpec = { ...FONT_TITLE, size: L.head.titleSize };
      for (const line of L.head.title) {
        drawFitText(ctx, line, tx, baseline(ty, L.head.titleSize), L.tw, titleFont, c.ink, 'left', 0.82);
        ty += L.head.titleSize * TITLE_LH;
      }
      ty += HEAD_GAP;
      for (const line of L.head.meta) {
        drawFitText(ctx, line, tx, baseline(ty, SUB), L.tw, FONT_SUB, c.muted, 'left', 0.8);
        ty += SUB * SUB_LH;
      }

      // The headline numbers.
      L.blocks.forEach((b, i) => {
        if (b.label) drawTracked(ctx, b.item.label.toUpperCase(), x + b.x, baseline(top + b.labelTop, LABEL), b.maxW, FONT_LABEL, c.muted);
        // On 'lead' the second number is the card's colour, so the pair reads as one line of brag.
        const ink = mode === 'lead' && i === 1 ? accent : c.ink;
        const unitInk = mode === 'lead' && i === 1 ? rgba(accent, 0.75) : accent;
        drawBig(ctx, b.item, x + b.x, top + b.base, b.maxW, ink, unitInk, b.size);
      });
      if (mode === 'split' && L.blocks.length > 1) {
        const b = L.blocks[1];
        ctx.fillStyle = rgba(c.ink, 0.14);
        ctx.fillRect(Math.round(x + b.x - 24) - 1, top + b.labelTop, 2, b.base - b.labelTop + 6);
      }

      if (L.trace) {
        const rect = { x, y: top + L.traceTop + 8, w, h: TRACE_H - 16 };
        const scale = seriesRange(data.hrSeries);
        if (data.avgHr !== null) {
          const t = Math.min(1, Math.max(0, (data.avgHr - scale.min) / Math.max(1, scale.max - scale.min)));
          const ay = Math.round(rect.y + rect.h - t * rect.h) + 0.5;
          ctx.save();
          ctx.setLineDash([6, 10]);
          ctx.lineWidth = 2;
          ctx.strokeStyle = c.avgLine;
          ctx.beginPath();
          ctx.moveTo(x, ay);
          ctx.lineTo(x + w, ay);
          ctx.stroke();
          ctx.restore();
        }
        drawZoneLine(ctx, data, rect, opts, { lineWidth: 4.5, scale });
        const caption = data.avgHr !== null ? 'Heart rate · dashed line = average' : 'Heart rate';
        drawFitText(ctx, caption, x, baseline(top + L.traceTop + TRACE_H + 14, CAPTION), w, { family: SANS, weight: 500, size: CAPTION }, c.muted, 'left', 0.7);
      }

      if (L.rows.length) {
        const colW = (w + SEC_COL_GAP) / 3;
        const maxW = colW - SEC_COL_GAP;
        let size = SEC_VALUE;
        for (const item of L.rows.flat()) {
          const iw = secWidth(ctx, item, SEC_VALUE);
          if (iw > maxW) size = Math.min(size, (SEC_VALUE * maxW) / iw);
        }
        L.rows.forEach((row, r) => {
          const ry = top + L.secTop + r * (L.rowH + SEC_ROW_GAP);
          row.forEach((item, i) => {
            const cx = x + i * colW;
            setFont(ctx, FONT_SEC_LABEL);
            const label = ctx.measureText(item.label).width <= maxW ? item.label : item.short;
            drawFitText(ctx, label, cx, baseline(ry, SEC_LABEL), maxW, FONT_SEC_LABEL, c.muted, 'left', 0.75);
            drawSec(ctx, item, cx, ry + SEC_LABEL * 1.2 + SEC_GAP + SEC_VALUE * 0.78, size, c.ink, c.muted);
          });
        });
      }

      if (opts.showLogo) drawLogo(ctx, x, top + L.logoTop + LOGO * 0.6, LOGO, rgba(c.ink, 0.4));
    },
  };
}

export const heroStack = makeHero('stack', 'hero-stack', 'Hero v2 · Stack');
export const heroSplit = makeHero('split', 'hero-split', 'Hero v2 · Side by side');
export const heroLead = makeHero('lead', 'hero-lead', 'Hero v2 · Lead');
