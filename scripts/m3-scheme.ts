/**
 * Material 3 colour roles for a card colour, worked out with Google's
 * @material/material-color-utilities (2025 spec, tonal-spot scheme; Mono uses the monochrome
 * scheme). Only the generator script and a test use this, so the library never ships in the app.
 */
import { Hct, MaterialDynamicColors, SchemeMonochrome, SchemeTonalSpot, argbFromHex, hexFromArgb, type DynamicScheme } from '@material/material-color-utilities';
import type { M3Colors } from '../src/render/material.ts';

export const ROLES: (keyof M3Colors)[] = [
  'surface',
  'surfaceContainerLow',
  'surfaceContainer',
  'surfaceContainerHigh',
  'surfaceContainerHighest',
  'onSurface',
  'onSurfaceVariant',
  'outlineVariant',
  'primary',
  'onPrimary',
  'primaryContainer',
  'onPrimaryContainer',
  'secondaryContainer',
  'onSecondaryContainer',
  'tertiary',
  'tertiaryContainer',
  'onTertiaryContainer',
];

export function computeM3Colors(accent: string, mono: boolean, dark: boolean): M3Colors {
  const seed = Hct.fromInt(argbFromHex(mono ? '#5F6368' : accent));
  const scheme: DynamicScheme = mono ? new SchemeMonochrome(seed, dark, 0, '2025', 'phone') : new SchemeTonalSpot(seed, dark, 0, '2025', 'phone');
  const roles = MaterialDynamicColors as unknown as Record<string, { getArgb(s: DynamicScheme): number }>;
  return Object.fromEntries(ROLES.map((r) => [r, hexFromArgb(roles[r].getArgb(scheme)).toUpperCase()])) as M3Colors;
}
