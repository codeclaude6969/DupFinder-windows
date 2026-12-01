# 2026 Precision Light Design Tokens

Authoritative Slint implementation: `clearframe/ui/theme/tokens.slint`.
Simulator mirror: `src/theme/tokens.ts` and `src/index.css`.

- **Canvas (`bg-canvas`)**: `#F4F5F7` (60% calm neutral studio field)
- **Primary Surface (`bg-surface`)**: `#FFFFFF` with `1px solid #E6E8EE` hairline border
- **Subtle Surface (`bg-subtle`)**: `#F8F9FB` (recessed controls, modal footers, studio preview matte)
- **Control Track (`bg-track`)**: `#EEF0F4` (segmented control tracks, scrollbar thumbs)
- **Selected Surface (`bg-selected`)**: `#EFF6FF` (soft cobalt selection tint)
- **Primary Ink (`text-primary`)**: `#0B0F19`
- **Secondary Ink (`text-secondary`)**: `#475467`
- **Muted Ink (`text-muted`)**: `#667085`
- **Primary Accent (`accent-primary`)**: `#2563EB` (`#1D4ED8` hover, `#1E40AF` pressed)
- **Semantic Status** (always paired with explicit text labels):
  - Keep / Verified Safe: `#15803D` on `#F0FDF4`
  - Warning / Guard: `#B45309` on `#FFFBEB`
  - Remove / Danger: `#DC2626` on `#FEF2F2`
