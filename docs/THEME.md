# ClearFrame – theme.md (Rust + Slint)

Single theme: **Light, white-first, light-blue accent, soft glass panels.**
No theme toggle in the UI, so no theme button and no runtime switching. Everything lives in one `Theme` global (`clearframe/ui/theme.slint`).

---

## 1. Principles

- White first: the window is almost white, blue appears only as a faint tint and as the accent.
- Image first: previews get the most space, chrome stays thin.
- One accent (blue) for "keep" and primary actions, one danger color (red) for "remove".
- Glass = translucent white + hairline border + soft shadow. Slint has no backdrop blur.

---

## 2. Colors

| Token | Value | Use |
|---|---|---|
| `bg-top` | `#FFFFFF` | Window gradient start |
| `bg-mid` | `#F8FBFF` | Window gradient middle (55%) |
| `bg-bottom` | `#EEF5FF` | Window gradient end |
| `glow-a` | `#96C8FF52` | Top-right soft blue glow |
| `glow-b` | `#AAD2FF42` | Bottom-left soft blue glow |
| `text` | `#1B2230` | Primary text |
| `text-muted` | `#566174` | Secondary text, hints |
| `accent` | `#1F5FBF` | Primary button, Keep, selection outline |
| `accent-soft` | `#1F5FBF1F` | Chip background (match %) |
| `on-accent` | `#FFFFFF` | Text on accent / danger |
| `danger` | `#C2352B` | Remove label, danger border, Recycle button |
| `glass-header` | `#FFFFFF73` | Title bar fill (45%) |
| `glass-sidebar` | `#FFFFFF66` | Sidebar fill (40%) |
| `glass-bar` | `#FFFFFF8C` | Action bar, segmented control (55%) |
| `glass-input` | `#FFFFFFA6` | Search field (65%) |
| `row-selected` | `#FFFFFFD9` | Selected group row (85%) |
| `row-hover` | `#FFFFFF99` | Row hover (60%) |
| `segment-active` | `#FFFFFF` | Active segmented item |
| `hairline` | `#1F5FBF1F` | Header/sidebar dividers |
| `border` | `#1B22302E` | Outlined buttons |
| `border-soft` | `#1B22301F` | Inputs, action bar |
| `preview-bg` | `#05070A` | Behind images in compare view |
| `win-hover` | `#80808033` | Window button hover |
| `win-close-hover` | `#C42B1C` | Close button hover |
| `shadow-card` | `#1B223038` | Image cards (22%) |
| `shadow-bar` | `#1B22301F` | Action bar (12%) |

---

## 3. Typography & Sizes

- Fonts: `Inter` (`13px` UI, `12px` meta/chips, `11px` 600 tracked labels) and `Space Grotesk` (`18px` 600 app & group titles), bundled in `clearframe/ui/fonts/`.
- `titlebar-h`: `48px`, `window-btn-w`: `46px`, `sidebar-w`: `292px`, `btn-h`: `32px` (title bar) / `36px` (elsewhere).
- Radii: `radius-btn`: `10px`, `radius-card`: `18px`, `radius-thumb`: `8px` (`10px` copies strip), `radius-chip`: `20px`.
- Rules: Never use pure black for text; keep/primary = blue, remove/delete = red; accessible labels on every icon-only button; hit targets `>= 32px`; all values sourced from `Theme`.
