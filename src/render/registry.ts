import { controls } from './designs/controls';
import { dial } from './designs/dial';
import { heartline } from './designs/heartline';
import { hero } from './designs/hero';
import { lockscreen } from './designs/lockscreen';
import { pill } from './designs/pill';
import { spotlight } from './designs/spotlight';
import { summary } from './designs/summary';
import { trace } from './designs/trace';
import { widgets } from './designs/widgets';
import { zones } from './designs/zones';
import { DEFAULT_ACCENT } from './palette';
import type { CardDesign } from './types';

export { ACCENTS, DEFAULT_ACCENT } from './palette';

/** Catalogue order: the five strongest first. Starred favourites jump ahead of all of these. */
export const DESIGNS: CardDesign[] = [summary, hero, trace, lockscreen, spotlight, controls, heartline, zones, pill, widgets, dial];

export function designById(id: string): CardDesign {
  return DESIGNS.find((d) => d.id === id) ?? DESIGNS[0];
}

/** Designs that can be shown for this file (HR designs need samples). */
export function availableDesigns(hasHr: boolean): CardDesign[] {
  return DESIGNS.filter((d) => hasHr || !d.needsHr);
}

/** The stored accent, or the design's own default when the user hasn't picked one. */
export function resolveAccent(design: CardDesign, stored: string | null): string {
  return stored ?? design.defaultAccent ?? DEFAULT_ACCENT;
}
