# RAYU · Mascot Studio — design notes

"Studio chrome, brand-marked": dark navy chrome taken from the logo; the fox and the stage carry the
colour; one filled button (brand blue) and one accent (cyan), used sparingly. The single motif is a
45° chamfer (top-left corner cut) on the three big surfaces — stage, deck, action panel.

## Tokens (`:root` in `styles.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--ink-950 / 900 / 800 / 700 / 600` | `#070624` `#08072D` `#0D0C36` `#14134A` `#1B1A5A` | dark stage · page · panels · hover/active · pressed |
| `--line`, `--line-strong` | `rgba(255,255,255,.10)`, `.18` | 1px borders, dividers, scrollbar thumb |
| `--text`, `--text-2`, `--muted`, `--muted-2` | `#F2F2FA` `#C9C8E6` `#9291BE` `#8281B0` | primary · titles · meta/labels · tiny meta |
| `--blue`, `--blue-hover`, `--blue-deep` | `#006EFF` `#2A85FF` `#054CA8` | Record WebM only (rest, hover, pressed) |
| `--cyan` | `#00E6CB` | active clip rule + dot, progress fill, recording dot, focus ring, selected segment underline |
| `--paper`, `--checker-a/b` | `#F2F3F7` `#E8EAEF` `#F8F9FB` | light stage · alpha checkerboard |
| `--r-ctl`, `--r-row`, `--chamfer` | 6px · 4px · 12px | controls · list rows · surface corner cut |

## Type

- Display: `RayuCustom` — only at ≥18px: wordmark "RAYU" (`RayuCustom Color`, 22px), panel title 18px,
  clip index 20px. Its notched C/K glyphs break up below 18px, so never set small copy in it.
- UI: `Kantumruy Pro` (Latin + Khmer woff2, split by `unicode-range`, weight 100–700) — 13px base,
  13.5px row titles, 12.5px controls, 11.5–12px meta, 14px clip title.
- Mono: `ui-monospace`, tabular numbers — cluster/group labels 11px uppercase (.14em), select labels,
  timecodes, durations, sticker refs, row index, kbd.

## Layout

- Header 56px: fox mark 30px + wordmark + 1px rule + "Mascot Studio". Nothing on the right.
- Grid `minmax(0,1fr) 340px`, gap 12px, padding 12px 16px 16px; body does not scroll on desktop.
- Stage surface: 44px clip bar (index, title, meta, timecode, 2px progress line) + canvas area;
  `#stage` fills the area, hint bottom-left (no box), 32px reset-view button bottom-right.
- Control deck: 4 clusters (Playback · Clip · Stage · Export) in a 2×2 grid, 1px rules between;
  one column ≤1260px, horizontal rules.
- Action Library: header + plain mono count; sticky group heads; 44px rows (index · title · meta);
  active row = 2px cyan rule + `--ink-700` + white title + 6px cyan dot; flat `kbd` footer.
- Loading overlay (`.loading`) sits over the stage while the GLB arrives: still image, flat bar
  (track `--ink-600`, `--cyan` fill driven by `--p`), text that stays legible on the light stage.
- ≤980px: one column, page scrolls; ≤560px: deck stacks with horizontal rules; phone stage ≥55vh.

## Icons

One inline SVG set (24 viewBox, `fill="none"`, `stroke="currentColor"`, 1.75, round caps/joins),
the `ICONS` map in `src/main.js`; static icons are `<span data-icon="…">` hydrated at boot.
play (only filled glyph) · pause · restart · prev · next · fit · sun · moon · checker · chevron ·
image · record · loop · turntable. No emoji, no icon fonts, no unicode glyph icons.

## Rules (keep them)

1. No gradient fills; the only gradient in CSS is the `conic-gradient` checkerboard of the alpha stage.
2. No blur, glass, glows or button shadows; flat opaque surfaces with 1px borders.
3. Hover changes colour only — no lifts, no pulsing decoration, no chips/dots/badges, no dev-notes copy.
4. One filled blue element (Record WebM); cyan only where the token table says so.
5. Chamfer only on the three big surfaces (`.surface`), via `clip-path`; controls keep `--r-ctl`.
6. Visible labels for every form control; icon-only buttons get `aria-label` + `title`;
   `:focus-visible` is a 2px cyan outline with 2px offset.
7. Motion: 120–160ms on background/colour/border only; `prefers-reduced-motion` stops pulses + transitions.
