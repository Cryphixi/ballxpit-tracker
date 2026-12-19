# Ball x Pit Tracker design system

Visual reference: `design-system/design-system.png` (open `design-system/index.html` for the live version).
Exact values: `design-system/tokens.css`. Import it first in every page and use the variables, never raw hex.

## 1. The look in one line

The game's own menus: a near-black page, one dark plum panel with a copper pixel frame, pixel type, and the game's real sprites. Gold means "this one". Nothing looks like a generic web app.

## 2. Color

Each signal color has one job. Do not reuse a signal color for decoration.

| Token | Hex | Use |
|---|---|---|
| `--bg` | #0c0a0b | Page |
| `--bar` | #140f11 | Header, bottom nav, input wells, recipe tree box |
| `--card` | #1f171b | Cards, tiles, secondary buttons |
| `--panel` | #2a1f25 | The framed main panel (one per screen) |
| `--sel-bg` | #2a1d14 | Selected tile, primary button fill |
| `--ok-bg` | #1b2414 | Mod connected, success notices |
| `--danger-bg` | #24161b | Rows that need checking |
| `--copper` | #a8693f | Frames, active borders, chevrons |
| `--copper-dim` | #5e3a25 | Resting borders |
| `--line-off` | #3a2a2f | Disabled controls, used-up path steps |
| `--title` | #f2c2c0 | Titles, ball and hunter names |
| `--text` | #eddcd5 | Body |
| `--muted` | #b9a19d | Supporting text |
| `--faint` | #a89593 | Labels, inactive nav, disabled text |
| `--number` | #ffffff | Power and damage numbers, always bold |
| `--link` | #d39a63 | Links, active nav underline |
| `--gold` | #e9b75f | Selected, best pick, primary action |
| `--moss` | #9cc47a | Owned, success, mod connected |
| `--rose` | #d9707e | Route badge, secondary power bars |
| `--warn-text` / `--warn-line` | #f0a0a0 / #8e4352 | "Check this" text and borders |

Rainbow (animated gradient text) is only for the single highest power number on a screen. It stops under `prefers-reduced-motion` and falls back to gold.

Contrast: body and muted text pass 4.5:1 on `--card` and `--panel`. `--faint` is for labels 11px and up only.

## 3. Type

| Role | Pixel (default) | Standard (setting) |
|---|---|---|
| Display: titles, dropdown headers, big names | Jacquard 12, 400 | Georgia, 600 |
| Body: text, buttons, labels, numbers | Pixelify Sans, 500 | system-ui |

Sizes: h1 28 (header), h2 32 (screen title), h3 22 to 26 (sections, dropdown headers), body 15, support 13, notes 12, badges 11, tile names 10 to 12. Nothing below 9, and 9 only for tiny tree captions.

The font switch is one class, `.std`, on `<html>`. It is stored in `bxp-settings-v1.font` and applies to every screen. Sprites always stay pixel art.

## 4. Spacing and layout

- Phone first, 390 wide: header, one framed panel, bottom nav (Run, Codex, Team, Log).
- Panel: margin 8 12, padding 16 14, gap 12. Cards: padding 10 12. Grids: gap 6 to 8.
- Touch: every control at least 44 tall. Buttons 46, primary and dropdown headers 52, nav items 54.
- Grids: tiles 3 across (effects, path steps) or 4 across (balls, hunters) on phone.
- 820px and up: two columns (current run left, coach and trees right). On wide screens the recipe tree shows next to the selected tile, so the info button is hidden.
- Things that open (effect lists, recipe trees) open directly under the row that opened them and push later rows down.

## 5. Components

**Frame panel** (`.fr`): 2px `--copper` border plus `--frame-shadow`. One per screen.

**Buttons**
- Primary: `--sel-bg` fill, `--gold` border and text, `--glow-box`. One per screen. Only lights up when its action is possible; otherwise it renders as disabled.
- Secondary: `--card`, `--copper` border, `--title` text.
- Quiet (Back): `--copper-dim` border, `--muted` text.
- Disabled: `--copper-dim` border, `--faint` text, `aria-disabled="true"`, and a line nearby saying why.
- Links styled as buttons go between screens; real `<button>` for in-screen actions.

**Dropdown header**: full-width button, display font 26, a count or status on the right, then a 26px chevron box that rotates 180 degrees when open. `aria-expanded` set.

**Segmented control** (tiers, Solo / Two hunters, Pixel / Standard): equal cells, selected cell gold border and text, `aria-pressed`.

**Switch** (DLC owned): `role="switch"`, `aria-checked`, 44x24 track, gold knob on the right when on.

**Tile** (ball, effect, hunter): `--card`, `--copper-dim` border, sprite 36 to 42, name below, power top right in bold white. Selected: 2px gold border, `--sel-bg`, sprite gets `--glow-sprite` (a drop-shadow that hugs the sprite shape, not a box), `aria-pressed="true"`. Owned uses the moss glow. Badges sit top right: Best (gold), route (rose), DLC (copper border, gold text), Soon (faint).

**Info button**: a 28px gold circle on the top-left corner of a selected tile. Opens the recipe tree under that row. Phone only.

**Recipe tree**: `--bar` box with gold border. Ingredients on top (with their own ingredients smaller above them), copper "v" arrows down, result at the bottom with the gold glow and its name in the display font. Alternatives read "or X" under an ingredient.

**Path step card** (Your path): number top left in gold, power top right in white, mini tree (ingredient sprites, arrow, ball), name, power bar, then move-earlier, move-later and remove buttons. Strongest step has gold border and glow. A step that is an ingredient of another pick is dimmed and says "Used up making X", or "Move before X" in warn color if it is out of order. Used-up steps don't count toward total power or slots.

**Power bar**: 6px `--bar` track with `--copper-dim` border. Fill is gold for the highest value, rose for the rest.

**Notice**: full border, never a side stripe. Gold explains a plan, warn asks the player to check something, moss confirms. Every notice ends with what to do.

**Stepper** (run logging): three equal cells. Current is gold, done is moss, upcoming is faint.

**Input**: `--bg` well, copper border, white bold value, 44 tall. Rows that the photo reader was unsure about get a warn border and a "check the number" line.

**Bottom nav**: `--bar`, copper top border, current tab `--title` with a 2px `--link` underline and `aria-current="page"`.

## 6. Imagery

- Only the game's real sprites from `img/balls`, `img/passives`, `img/characters`, rendered with `image-rendering: pixelated`.
- No drawn icons except four UI glyphs drawn as inline stroke SVG: chevron, close X, info, arrows. No emoji anywhere.
- Missing sprite fallback: initials on a square tinted from the name.

## 7. Motion

- Chevron rotation and the rainbow shimmer are the only animations.
- Under reduced motion: no shimmer, chevrons jump.
- The Fusion Reactor screen has a static starfield and grid background (no orb). Nothing moves.

## 8. Accessibility checklist

- Real `<button>`, `<a href>`, `<input>` with `<label>`. Icon-only buttons get `aria-label`.
- Selection never relies on color alone: border width plus glow plus `aria-pressed`.
- Pixel / Standard font setting on the Log tab, saved per device.
- All text at least 4.5:1 except 24px display text (3:1).
