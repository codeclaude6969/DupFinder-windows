# Prism – theme.md (Rust + Slint)

Single theme: **Studio Minimal Light — crisp pure white workspace surfaces over a calm alabaster-neutral canvas with whisper-thin hairlines and compact native desktop controls.**
All visual properties (colors, typography, button sizes, spacing, radii, borders) are defined once in `Theme` (`prism/ui/theme.slint`) and mirrored via CSS variables in `src/index.css` + `src/theme/tokens.ts`.

---

## 1. Principles

- **Zero Hardcoded Magic Numbers:** Every button, icon button, popover, segmented control, and card consumes `Theme.*` variables and shared primitives (`AppButton`, `AppIconButton`, `AppSegmentTab`, `AppMenuRow`, `AppCard`, `AppPopoverSurface`, `AppSegmentedShell`).
- **Compact Native Desktop Proportions:** Sleek button scale (`Xs: 24px`, `Sm: 28px` default, `Md: 32px` primary CTA) — never chunky oversized mobile buttons.
- **60-30-10 Color Discipline:** Clean cool-neutral canvas (`#F5F6F8`), quiet sidebar rail (`#FAFAFB`), and pure white (`#FFFFFF`) stage cards (`1px` `#E8EAEF` hairlines).
- **Restrained Semantic Accents:** macOS System Blue (`#007AFF`) for primary CTAs and Keep markers; Studio Emerald (`#34C759`) for active scan progress and toast success; System Red (`#FF3B30`) for destructive confirmations and removal markers.
- **100% Free & Open Source:** Clean utility chrome with zero upsell/paid buttons.

---

## 2. Colors

| Token | Value | Use |
|---|---|---|
| `window-bg` | `#F5F6F8` | Outer calm alabaster canvas |
| `sidebar-rail-bg` | `#FAFAFB` | Wizard left navigation rail |
| `surface-card` | `#FFFFFF` | Main wizard/results workspace cards |
| `surface-tile` | `#F3F4F6` | Neutral photo thumbnail wells |
| `preview-bg` | `#111317` | Studio dark graphite photo comparison stage |
| `text-strong` | `#0B0F19` | Headings and primary filenames |
| `text` | `#1F2937` | Primary UI text |
| `text-muted` | `#6B7280` | Secondary labels, paths, metadata |
| `accent` | `#007AFF` | Primary CTA, active indicators, Keep markers |
| `accent-soft` | `#EBF4FF` | Soft active tint & highlights |
| `accent-border` | `#C7E0FF` | Active icon/button hairline border |
| `emerald` | `#34C759` | Circular scan progress gauge & success badge |
| `danger` | `#FF3B30` | Removal markers, ghost-danger actions, confirmations |
| `hairline` | `#E8EAEF` | Whisper-thin 1px borders & dividers |

---

## 3. Compact Sizing & Typography Tokens

- **Fonts:** `Plus Jakarta Sans` (bundled 4-weight static TTFs: `Regular` 400, `Medium` 500, `SemiBold` 600, `Bold` 700 embedded directly inside `prism.exe` via `EmbedFiles` — zero dependency on system fonts or the web simulator). Mirrored in the web simulator with `Plus Jakarta Sans` + `DM Sans`.
- **Buttons (`AppButton` / `AppIconButton`):**
  - `ButtonSize.Xs`: `btn-h-xs: 24px`, `btn-pad-xs: 9px`, `icon-btn-xs: 24px`
  - `ButtonSize.Sm` (default): `btn-h-sm: 28px`, `btn-pad-sm: 11px`, `icon-btn-sm: 28px`
  - `ButtonSize.Md`: `btn-h-md: 32px`, `btn-pad-md: 14px`, `icon-btn-md: 32px`
- **Layout:** `titlebar-h: 40px`, `toolbar-h: 40px`, `batch-strip-h: 48px`, `seg-bar-h: 30px`, `seg-item-h: 24px`, `action-bar-h: 44px`, `radius-card: 10px`, `radius-btn: 7px`, `radius-seg: 5px`.

---

## 4. Flat Modal & Popup System (0 Border, 0 Shadow)

- All dialogs, modals, toasts, and popovers use centralized `Theme.modal-*` / `--cf-modal-*` tokens and reusable shells (`modal_ui.slint` & `ModalUI.tsx`).
- **Surface:** Solid `#FFFFFF` (`modal-bg`), `border-width: 0px`, `drop-shadow-blur: 0px`, `radius-modal: 24px`, flat dark scrim (`#0000006B`).
- **Header:** Centered bold title (`modal-fs-title: 22px`), no header bar, no top close clutter, no header divider.
- **Body:** Horizontal aligned rows (`modal-label-w: 148px` left label | right control stack), soft neutral filled controls (`modal-ctrl-bg: #E9E9E7`, `radius-modal-ctrl: 12px`, `0 border`, `0 shadow`), single whisper hairline divider (`modal-divider: #E5E5E2`), rounded pill toggles, and optional right-side rounded media preview (`radius-modal-media: 16px`).
- **Footer:** Direct on white modal surface (no footer background bar or top border), left subtle secondary pill and right `Cancel` (flat `#E9E9E7`) + primary CTA (`Theme.accent` or `Theme.danger`, `modal-btn-h: 38px`, `radius-modal-ctrl: 12px`).
- **Popovers:** Flat tonal surface (`modal-ctrl-bg: #E9E9E7`, `0 border`, `0 shadow`, `radius-modal-ctrl: 12px`).
- **HUD Toasts:** Flat dark capsule (`toast-bg: #1C1C1E`, `0 border`, `0 shadow`, `radius-toast: 14px`) with smooth slide + fade enter/exit transitions.
