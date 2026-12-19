# Decisions

Choices made where the build spec was silent or needed interpreting. Grouped by area.

## Stack and tooling

- **Versions:** Vite 8, TypeScript 6.0 (strict, plus `noUnusedLocals`/`noUnusedParameters`), Preact 10, Vitest 5, vite-plugin-pwa 2, @napi-rs/canvas 1. TypeScript 7 (the native port) was available but skipped as too new for the toolchain.
- **Fonts:** every package named in the spec exists (`@fontsource/inter`, `instrument-serif`, `jetbrains-mono`, `space-grotesk`), so there are no substitutions. Only the faces the designs use are bundled (Inter 400/500/600/700, Instrument Serif 400 normal + italic, JetBrains Mono 400/700, Space Grotesk 500/700), in the latin and latin-ext subsets. Other scripts (Devanagari, CJK…) in a custom title fall back to system fonts through the canvas font list.
- **Icons:** a small Vite plugin (`build/icons-plugin.ts`) exposes `virtual:icons`, a map of icon name → SVG path data from Material Symbols Rounded for exactly the icons the app uses (plus `-fill` variants and a custom table tennis glyph). Missing names fall back to `exercise` with a build warning. Cards draw icons straight from the path data with `Path2D`.
- **Service worker:** `injectManifest` strategy (`src/sw.ts`) because the Android share target needs a custom POST handler. Workbox precaches the shell (JS, CSS, HTML, woff2 fonts, icons); navigations fall back to the precached `index.html` so the app opens offline.
- **Content Security Policy:** production builds add a CSP `<meta>` that allows only same-origin scripts, fonts and connections (plus `data:`/`blob:` images). This enforces the no-external-requests rule in the browser. Dev builds skip it because Vite's HMR needs inline scripts.
- **No `vercel.json`:** Vercel's Vite preset builds and serves `dist/` as is.
- **Node:** `engines.node >= 20.19` (Vite 8's minimum).
- **Footer link:** `src/config.ts` points at `https://github.com/thefirstparth/statshot` (the actual repo) rather than a dummy URL. Forks should change it.
- **Test environment:** tests run under jsdom (for `DOMParser`); rendering uses @napi-rs/canvas through a small injectable render environment (`src/render/env.ts`), with the same bundled woff2 files registered. Vitest 5 hides `console.log` from passing tests, so the private-fixture stats are written to stdout directly.

## Parsing and stats

- **Average HR:** trapezoid time-weighting over sample intervals. Intervals longer than 30 s are skipped, the same rule as zones. Falls back to the plain mean if no usable interval exists.
- **HR without samples:** if a file has lap summaries (`AverageHeartRateBpm`/`MaximumHeartRateBpm`) but no per-sample HR, those summaries still give the Avg/Max HR stats. Pulse, Zones, graphs and active minutes need at least 2 samples.
- **Calories of 0** are treated as missing (no "0 kcal" stat). **Distance** is the sum of lap `DistanceMeters`, or the largest trackpoint `DistanceMeters` if the laps say 0.
- **Duration** falls back to the trackpoint time span when `TotalTimeSeconds` is missing.
- **Times:** wall-clock fields are taken straight from the string and epoch values are computed arithmetically from them, so the device timezone never matters. Timestamps ending in `Z` (Garmin) are shown as written, i.e. in UTC. A missing offset is treated as `+00:00`.
- **Start time** is `<Id>`, else the first lap's `StartTime`, else the first trackpoint's time. Activities without any parseable time are skipped. If none remain, the error is "No workouts found in this file."
- **Duration format:** a whole number of hours shows as `1h` (not `1h 0m`). Under 59.5 s shows seconds. Zone and active-minute values use whole minutes (`0m`, `38m`, `1h 15m`).
- **Dates on cards** are English (`Tue, 20 Oct 2026`), whatever the device locale, to match the spec's examples. The date line on most cards is `Tue, 20 Oct 2026 · 02:02`.
- **12h/24h default** uses `new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12`. Without the `hour` option some engines return `undefined`.
- **Zones:** `[50,60)` → Z1 … `≥90 %` → Z5, so readings above max HR count as Z5 and readings below 50 % count toward no zone. Max HR accepts an override between 80 and 250 and an age between 5 and 110.
- **File size limit:** files over 50 MB are rejected before reading, with "This file is too large to be a workout export."

## Rendering

- **`CardDesign` extensions:** optional `supportsGraph`, `supportsTheme` (Receipt sets it to `false`), `defaultAccent`, plus `background(opts)` (solid canvas colour) and `icons(data, opts)`. `icons` lists the icon images to decode before drawing, so a draw call never waits on an image.
- **Icon rasterisation:** each recoloured SVG is given the exact pixel size it will be drawn at before decoding, and cached per (icon, colour, size). Upscaled 24 px SVGs can look soft in Safari otherwise.
- **Placement:** in Story size the card sits 3.5 % of the canvas height above centre. A card taller than the canvas minus 64 px margins (e.g. Zones in Square) is scaled down to fit instead of overflowing.
- **Stat rows:** 1–3 stats → one row; 4 → 2 + 2; 5 → 3 + 2; 6 → 3 + 3 (Glass, Editorial, Pulse, Zones). Midnight and Block use 2 columns, and an odd last stat stays in the left column. Receipt lists one line per stat.
- **Accent:** stored as `null` until the user picks a swatch. `null` means each design's own default: Messages blue `#0A84FF`, otherwise `#FF6B35`. Once picked, the accent applies to every design that supports one.
- **Accent use per design:** Glass (icon colour and a tint of its solid background), Midnight, Block, Pulse, Zones (header icon and graph) and Messages (bubbles) use it. Receipt and Editorial don't, so the swatches are hidden for them.
- **Solid backgrounds:** Glass uses a dark or light tint of the accent. Midnight, Pulse and Zones use `#0A0B0D` / `#E4E6EB`, Block `#1A1A1A` / `#E8E8E8`, Receipt `#2A2C31` (theme-independent), Editorial warm `#14120F` / `#F3EDE2`, and Messages black or white.
- **Glass:** a thin divider separates the stats from the logo footer.
- **Block:** the footer strip shows the logo on the left and the workout time on the right; the time stays when the logo is off. The icon inside the accent circle is black or white, whichever reads better on the accent.
- **Receipt:** the header shows "Workout" when the logo is off. A seeded barcode follows the optional `HR` sparkline line, and the paper has a soft drop shadow. The torn edges, speckle and barcode all come from the workout start time, so preview and export are identical. The test's (0,0) exemption for Receipt in Sticker size isn't needed: the shadow stays inside the 48 px padding.
- **Editorial:** stat labels are Instrument Serif regular.
- **Messages:** bubble text switches to black on light accents (`#FFD60A`, `#FFFFFF`). The sentence starts with "<duration> of <sport>" when Duration is on, otherwise "<Sport>: …". The other stats follow as short phrases ("avg 112 bpm", "38m active", "cardio load 87").
- **Pulse:** the y-axis leaves headroom for the max label. The max dot sits on the smoothed curve's peak but is labelled with the true max HR. Pulse and Zones also show the sport icon top-right, and both use Midnight's card colours.
- **Zones** without a known max HR still renders, with a grey bar and "–" rows, under the UI overlay.

## App behaviour

- **Defaults:** design Glass, background Solid, theme Dark, size Story, stats Duration + Energy + Avg HR, logo on, HR graph on. Solid is the default because a transparent Story PNG turns black in most chat apps. Sticker + Transparent is one tap away for IG stickers.
- **Unavailable stats:** their toggles are hidden, as the spec says. Active minutes appear once max HR is known. The Cardio load toggle appears once a value is entered in the Workout sheet and switches itself on the first time. Selections for unavailable stats are kept, so Distance comes back for the next file that has it.
- **Sport sheet:** if it's dismissed without a choice, the sport is "Workout". The search field's Enter key picks the first match, or uses the query as a custom name when nothing matches. Custom names are capped at 40 characters and use the `activity` icon. Recent shows the last 4 picks, custom names included.
- **Multi-activity files:** the "Pick a workout" sheet lists date, time, duration and, for Running/Biking files, the sport. If a workout is already open it stays open until you pick, and closing the sheet cancels the import. The Workout sheet offers "Pick another workout from this file".
- **Import errors** show in the empty state. If a workout is already open, they show as a toast and the open workout stays.
- **Customize:** the sheet's backdrop is lighter, and the preview shrinks into the space above the sheet, with the header and dots hidden while it's open, so changes are visible live.
- **Carousel:** pages are sized to the preview so neighbours peek in. Tapping a peeking neighbour or a dot jumps to it, and arrow keys work when the carousel has focus. The design name for Zones reads "Zones (est.)".
- **Share:** if the cached blob is stale at click time, the click handler renders synchronously and encodes with `toDataURL` (also synchronous), so nothing is awaited before `navigator.share`. If `share()` rejects with anything other than the user cancelling, the PNG downloads instead.
- **Copy:** an uncached blob is rendered inside the promise passed to `ClipboardItem`. A failed copy shows "Couldn't copy the image. Try Share instead."
- **Settings:** "Reset all preferences" needs a second tap ("Tap again to reset everything"). The max HR field shows the computed estimate as its placeholder and note.
- **Device name:** `<Creator><Name>` is parsed but not shown anywhere, so device trademarks don't appear in the UI or on cards.
- **Fonts:** a skeleton shows until `ensureFontsLoaded()` resolves, with a 5 s safety timeout so a failed font can't block the app.
- **Shared files (Android):** the service worker stores the file in a dedicated Cache API entry, which the app deletes as soon as it reads it.

## Fixtures

- `synthetic-basic.tcx` has 3325 samples (t = 0…6648 s, every 2 s) so that the sum is exactly 112 × N, with one 82 (the first sample) and one 135. The lap still says 6651 s.
- `synthetic-multilap.tcx` uses a −04:00 offset and includes Position, Altitude, DistanceMeters and a `TPX` extension to prove they're ignored.
- `synthetic-multi-activity.tcx` has a Biking and an Other activity on consecutive days.

## Sweatshot redesign (round 2)

- **Name and look:** renamed to Sweatshot. The UI is the "sticker book" direction: cream paper (night version in dark mode), ink outlines with offset shadows, mango call to action, Bricolage Grotesque. Appearance follows the system with an Auto/Light/Dark override.
- **Zones:** switched from % of max HR (5 zones) to Google Health's heart-rate-reserve method (Light/Moderate/Vigorous/Peak at 40/60/85 %), which needs resting HR and age (or max HR). Zone minutes = moderate + 2 × (vigorous + peak), each zone rounded first.
- **Fields:** sport, optional title, optional location. Cardio load was dropped (not in the export, and most people won't type it).
- **Favourites:** up to five starred designs come first in the carousel; the others stay under "Designs". Five defaults: Summary, Heart trace, Sticker pill, Messages, Hero number.
- **Stats order:** the order you tap stats in is the order on the card (no drag-to-reorder; tapping is more reliable on iOS Safari).
- **Sample workout:** a generated, clearly labelled pickleball session lets people try the app without a file.
- **Settings migration:** preferences saved under the old `statshot:prefs:v1` key are read once; retired designs fall back to Summary.

## Cards v2

- **Sizes:** only Card only and Story. Saved Post or Square choices fall back to Card only.
- **Colour:** one picker for every card: Green, Blue, Purple, Mono. It replaces the sport-category colours on cards (the sport sticker in the app keeps them). Each colour has a deeper shade for light cards. Zone colours (grey, amber, orange, red) are fixed data colours and don't follow the picker.
- **Heart-rate line:** every graph is the same zone-coloured line. Without resting HR and age it is one line in the picked colour. The line is smoothed, so no card puts a peak dot or label on it.
- **Effort:** the zone stat is "Moderate or harder", in real time (moderate + vigorous + peak). Google-style zone minutes aren't shown, because next to the duration they read as a second, larger time.
- **No repeats:** a card never prints the same value twice (start or end time, date, any stat number). If the time range is a stat, headers show only the date, and graph labels are dropped when the value is already on the card. `tests/dedup.test.ts` checks every design.
- **Time of day is opt-in:** a card shows when you played (start, end, clock hours under a graph) only when the Time of day stat is on. Headers show just the date (and "N sessions"). The Day dial keeps its clock face, since the dial is the design, but drops the printed times. `tests/dedup.test.ts` checks that no other design prints a time.
- **Big number:** Hero, Lock screen and Spotlight print the stat chosen under "Big number" (Time, Energy, Avg HR, Peak HR, Distance), with a label above it.

## Several sessions on one card

- **Input:** several files at once (picker, drop, Android share), a file with several workouts, or "Add another session" later. A "Your sessions" sheet switches each one on or off. Everything is on by default; if that can't be combined, or the sports differ, only the first (or only the newly added) sessions start on.
- **Rules:** start = earliest start, end = latest end. Duration, energy and distance add up (playing time, not the span). Heart rate is averaged over playing time (time-weighted), and zones use every sample with the breaks ignored.
- **Refused:** sessions that overlap by more than a minute (two devices would double the energy), more than 24 h from first start to last end, more than 6 sessions. An identical file (same start and length) is listed once.
- **Cards:** "N sessions" beside the date, once per card. Graphs run on playing time and split at each break with a dashed divider. Day dial and the Widgets clock draw one arc per session at its real time.

## Material 3 Expressive (Summary, Zones)

- **Colour:** the card's colours are real Material 3 roles (2025 spec, tonal-spot scheme) worked out from the picked colour by `@material/material-color-utilities`; Mono uses the monochrome scheme. Zone colours stay fixed data colours.
- **Precomputed colours:** with four colours and two themes there are only eight schemes, so `npm run m3-colors` writes them to `src/render/m3-colors.ts` and the library is a dev dependency (it would add about 21 KB gzipped to the app). `tests/material.test.ts` fails if the table drifts from the library, for example after `ACCENTS` changes.
- **Shapes:** each stat has its own Material shape behind its icon (cookie, clover, sunny, burst), and each zone row has its own shape too, so zones never rely on colour alone.
- **Connected groups:** stat tiles and zone rows sit 8 px apart with large outer and small inner corners. Summary's lead stat (Duration when shown, else the first stat) gets the filled primary container; the rest share one value size.
- **Wavy indicators:** Summary's heart-rate panel has a wavy line for the share of playing time at moderate or harder; Zones uses a wavy ring, with short segments drawn smooth. Time without heart rate is the plain track on the ring.
- **Same ids:** the redesigns keep the `summary` and `zones` ids, so saved favourites and last-used settings carry over.
- **Tests:** the library's 0.4.0 build has an extensionless import that Node can't resolve, so `vitest.config.ts` inlines it.

## Glass designs (Lock screen, Controls, Spotlight, Heartline)

- **Retired:** Poster, Editorial, Receipt and Messages are gone. A saved design or favourite that names one falls back to Summary or is dropped.
- **Look:** neutral glass on graphite (dark) or silver (light), Inter throughout, thin rims and soft shadows. The only colour is the heart-rate line, coloured by zone like every other card (the picked colour when zones aren't set up). The picked colour also tints one soft glow behind the content and Spotlight's units.
- **Backdrop:** a PNG has nothing behind it to blur, so each glass card paints its own: the ground colour plus two soft glows that fade out inside the card. The Story frame is the same ground colour, so on a Story the card has no visible edge (`ownBackdrop` also skips the sport glyph there). Glass panels show that backdrop blurred and slightly magnified. See-through cards have no backdrop; panels become a frosted tint and free-standing text gets a soft halo.
- **Lock screen:** the big number set like the lock-screen clock, round widgets for up to four stats a row, Time of day as a wide capsule, and a heart-rate widget that adds the time at moderate or harder unless that is already a widget.
- **Controls:** a four-column grid. The lead stat (Duration if shown) is the one solid "on" tile. Up to two spare stats stack beside the heart-rate module so none sits alone; a brightness-style slider shows the share at moderate or harder.
- **Spotlight:** the Hero number on a glass slab, units in the picked colour, with a small heart-rate line and dashed average.
- **Heartline:** the heart-rate line as the picture, with a glow made from a blurred copy of the line (so it follows the zone colours) and a dashed average.
