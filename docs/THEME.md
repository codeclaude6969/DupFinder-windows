# ClearFrame – theme.md (Rust + Slint)

Single theme: **Studio Minimal Light — crisp pure white workspace surfaces over a calm alabaster-neutral canvas with whisper-thin hairlines and compact native desktop controls.**
All visual properties (colors, typography, button sizes, spacing, radii, borders) are defined once in `Theme` (`clearframe/ui/theme.slint`) and mirrored via CSS variables in `src/index.css` + `src/theme/tokens.ts`.

---

## 1. Principles

- **Zero Hardcoded Magic Numbers:** Every button, icon button, popover, segmented control, and card consumes `Theme.*` variables and shared primitives (`AppButton`, `AppIconButton`, `AppSegmentTab`, `AppMenuRow`, `AppCard`, `AppPopoverSurface`, `AppSegmentedShell`).
- **Compact Native Desktop Proportions:** Sleek button scale (`Xs: 24px`, `Sm: 28px` default, `Md: 32px` primary CTA) — never chunky oversized mobile buttons.
- **60-30-10 Color Discipline:** Clean cool-neutral canvas (`#F5F6F8`), quiet sidebar rail (`#FAFAFB`), and pure white (`#FFFFFF`) stage cards (`1px` `#E8EAEF` hairlines).
- **Restrained Semantic Accents:** Precision Cobalt (`#2563EB`) for primary CTAs and Keep markers; Studio Emerald (`#10B981`) for active scan progress; Muted Crimson (`#DC2626`) as quiet ghost-danger actions (`SoftDanger`) and destructive confirmations.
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
| `accent` | `#2563EB` | Primary CTA, active indicators, Keep markers |
| `accent-soft` | `#EFF4FF` | Soft active tint & highlights |
| `accent-border` | `#DCE7FB` | Active icon/button hairline border |
| `emerald` | `#10B981` | Circular scan progress gauge |
| `danger` | `#DC2626` | Removal markers, ghost-danger actions, confirmations |
| `hairline` | `#E8EAEF` | Whisper-thin 1px borders & dividers |

---

## 3. Compact Sizing & Typography Tokens

- **Fonts:** `Inter` (`10px`–`12.5px` tabular UI/meta) and `Space Grotesk` (`16px`–`21px` 600 stage titles) in Slint; `Plus Jakarta Sans` + `DM Sans` in the web simulator.
- **Buttons (`AppButton` / `AppIconButton`):**
  - `ButtonSize.Xs`: `btn-h-xs: 24px`, `btn-pad-xs: 9px`, `icon-btn-xs: 24px`
  - `ButtonSize.Sm` (default): `btn-h-sm: 28px`, `btn-pad-sm: 11px`, `icon-btn-sm: 28px`
  - `ButtonSize.Md`: `btn-h-md: 32px`, `btn-pad-md: 14px`, `icon-btn-md: 32px`
- **Layout:** `titlebar-h: 40px`, `toolbar-h: 40px`, `batch-strip-h: 48px`, `seg-bar-h: 30px`, `seg-item-h: 24px`, `action-bar-h: 44px`, `radius-card: 10px`, `radius-btn: 7px`, `radius-seg: 5px`.
