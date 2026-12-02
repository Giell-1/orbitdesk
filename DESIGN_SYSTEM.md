# OrbitDesk Design System — Tokens (Batch 02)

Single source of truth: `src/app/design-tokens.css`, imported last in `src/app/layout.tsx` so it is authoritative over legacy per-file token definitions.

## Theme architecture

- Dark theme is the default (`:root` / `.app-root`).
- Light theme overrides via `:root[data-theme="light"]` and `[data-theme="light"] .app-root`, matching the existing `ThemeScope` + `ThemeProvider` (no competing theme system).
- Pre-paint script in `layout.tsx` sets `document.documentElement.dataset.theme` before hydration to avoid flash.

## Token categories

1. **Brand primitives** — `--od-brand-{green,yellow,charcoal,white,red,blue}-*` (raw, theme-independent).
2. **Semantic colors (dark/light)** — `--od-bg`, `--od-surface*`, `--od-text*`, `--od-accent*`, `--od-yellow`, `--od-red`, `--od-blue`, `--od-line*`.
3. **Glass panels** — `--od-glass-bg{,-strong,-subtle}`, `--od-glass-border{,-strong}`, `--od-glass-highlight`, `--od-glass-shadow`.
4. **Shadows** — `--od-shadow-{sm,md,lg,xl}`.
5. **Backdrop blur** — `--od-blur-{xs,sm,md,lg,xl}`.
6. **Typography** — `--od-font`, `--od-font-serif`, `--od-mono`, `--od-text-*`, `--od-leading-*`, `--od-weight-*`.
7. **Border radius** — `--od-r-{xs,sm,md,lg,xl,2xl,full}`.
8. **Spacing** — `--od-space-*` (4px base).
9. **Animation** — `--od-dur-*`, `--od-ease-*`.
10. **Focus & hover** — `--od-ring`, `--od-ring-strong`, `--od-hover-overlay`, `--od-active-overlay`, `--od-focus-outline`.
11. **Semantic aliases** — `--background`, `--foreground`, `--panel`, `--card`, `--muted`, `--border`, `--input`, `--primary`, `--secondary`, `--accent`, `--popover`, `--ring`, `--text`, `--green`, `--yellow`, `--red`, `--blue`.
12. **Reusable utilities** — `.od-glass`, `.od-glass-strong`, `.od-glass-subtle`, `.od-focus-ring`.

## Usage rules

- Consume tokens via `var(--od-*)` or semantic aliases; never introduce arbitrary colors.
- Prefer `.od-glass*` utilities for frosted surfaces.
- Respect `prefers-reduced-motion` (durations collapse to 0ms).
- Do not redefine these variables in component CSS; extend via new tokens if needed.

## Branding

- Primary: green (`--od-brand-green-600` = `#0f9b0f`).
- Secondary: yellow (`--od-brand-yellow-500` = `#facc15`).
- Dark surfaces: charcoal (`--od-brand-charcoal-*`).
- Light surfaces: white/off-white (`--od-brand-white`, `--od-brand-off-white`).

## Atmospheric background (Batch 03)

- Fixed backdrop: `.od-atmosphere-bg` (z-index -2) with two crossfading layers
  (`.od-atmosphere-bg__dark` / `__light`) keyed on `.app-root[data-theme]`.
- Dark: charcoal base `#101412`, emerald ambient `#174B32`, yellow accent `#B8D94A`,
  subtle grid, vignette.
- Light: warm white `#F7F8F5`, sage `#DCEBDD`, yellow `#EAF0C9`, subtle grid, soft vignette.
- Theme switch crossfades via opacity transition; reduced motion disables it.
- Ambient network SVG sits above (z-index -1); content above both.
