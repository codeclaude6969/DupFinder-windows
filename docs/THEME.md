# ClearFrame – theme.md (Rust + Slint)

Single theme: **Light, crisp white workspace cards over a soft periwinkle-blue wizard shell.**
No theme toggle in the UI; everything lives in `Theme` (`clearframe/ui/theme.slint`).

---

## 1. Principles

- **Guided 4-Stage Flow:** Welcome Landing -> Folder Selection -> Live Progress Scanning -> Results Workspace (Grid View, Details List View, and Split/Overlay Compare Modal).
- **Soft Blue Ambient Shell:** Gentle sky-blue rail (`#D8E5FF` -> `#EDF3FF`) and window wash behind pure white (`#FFFFFF`) stage cards (`border: #E2E8F0`).
- **Clear Semantic Accents:** Blue (`#3B76F6`) for primary CTAs, selections, and Keep; Emerald Green (`#22C55E`) for active scan progress rings; Crimson (`#C2352B`) for destructive warnings and Recycle actions.
- **100% Free & Open Source:** Clean utility chrome with zero upsell/paid buttons.

---

## 2. Colors

| Token | Value | Use |
|---|---|---|
| `window-bg` | `#DCE7FC` -> `#F6F9FF` | Outer soft periwinkle window backdrop |
| `sidebar-rail-bg` | `#D8E5FF` -> `#EDF3FF` | Wizard left mode navigation rail |
| `surface-card` | `#FFFFFF` | Main wizard/results workspace cards |
| `surface-tile` | `#EEF2F7` | Image thumbnail cards (Grid & Scanning preview) |
| `text` | `#1E293B` | Primary text |
| `text-muted` | `#64748B` | Secondary text, hints, metadata labels |
| `accent` | `#3B76F6` | Primary CTA, active tab underline, Keep outline |
| `accent-soft` | `#EBF2FF` | Match badge, soft active chips |
| `accent-tint` | `#F1F6FF` | Card section headers (`Select All`, `Settings` bar) |
| `emerald` | `#22C55E` | Circular scan progress gauge & percentage |
| `emerald-soft` | `#E6F9EE` | Circular gauge inner fill |
| `folder-gold` | `#F5B731` | Windows folder & drive icon tint |
| `danger` | `#C2352B` | Last-copy alerts & permanent-delete warnings |
| `hairline` | `#E2E8F0` | Subtle 1px card borders & dividers |

---

## 3. Typography & Sizes

- Fonts: `Inter` (`11px`–`13px` tabular UI/meta) and `Space Grotesk` (`18px`–`22px` 600 stage titles), bundled in `clearframe/ui/fonts/`.
- `wizard-rail-w`: `208px`, `sidebar-w`: `216px`, `titlebar-h`: `44px`, `radius-card`: `12px`, `radius-btn`: `8px`.
- Rules: Minimum `32px` hit targets, accessible labels on every icon button, 100% tabular alignment for counts/sizes/timers.
