import { describe, expect, it } from 'vitest';
import { computeM3Colors } from '../scripts/m3-scheme';
import { M3_COLORS } from '../src/render/m3-colors';
import { ACCENTS, isMono } from '../src/render/palette';

describe('precomputed Material 3 colours', () => {
  it.each(ACCENTS.map((a) => [a.name, a.key] as const))('%s matches the colour library (run npm run m3-colors if not)', (_name, key) => {
    for (const theme of ['light', 'dark'] as const) {
      expect(M3_COLORS[key]?.[theme]).toEqual(computeM3Colors(key, isMono(key), theme === 'dark'));
    }
  });
});
