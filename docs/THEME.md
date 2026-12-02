# macOS-Inspired Light Studio Glass & Vibrancy Design Tokens

Authoritative Slint implementation: `clearframe/ui/theme/tokens.slint`.

## Pure Light macOS Studio Workspace
- **Workspace Layout**: Collapsible macOS Vibrancy Group Sidebar (`288px`) + Full-Width Light Gallery Comparison Stage (with inline Keep/Compare metadata diff, Prev/Next navigation & horizontal Visual Copies Filmstrip), plus Interactive Large View Zoom Lightbox.
- **Ambient Backdrop (`bg-backdrop`)**: Soft airy gradient `@linear-gradient(145deg, #E6EEF9 0%, #F4F6FB 48%, #E9EFF8 100%)` with subtle radial studio glow accents (`#007AFF18`, `#5856D614`) behind translucent frosted glass panels.
- **Frosted Glass Card (`bg-surface`)**: `#FFFFFFEB` with `1px solid #DCE3EF` specular border (`16px` radius) and layered elevation (`18px` blur).
- **Sidebar Vibrancy (`bg-sidebar`)**: `#F2F5FAEA` with floating rounded inset selection items (`#007AFF18`).
- **Traffic-Light Window Controls**: Top-left macOS dots (`#FF5F57`, `#FEBC2E`, `#28C840`) with hover glyphs inside the unified titlebar.
- **Subtle / Gallery Matte (`bg-subtle`)**: `#F7F9FDCC`
- **Control Track (`bg-track`)**: `#0F172A0E` (macOS segmented control recessed track + `#FFFFFFF7` floating active capsule)
- **Primary Ink (`text-primary`)**: `#0F172A`
- **Secondary Ink (`text-secondary`)**: `#475569`
- **Muted Ink (`text-muted`)**: `#64748B`
- **macOS System Blue Accent (`accent-primary`)**: `#007AFF` (`#0066D6` hover, `#0051A8` pressed)
- **Semantic Status** (paired with explicit text labels):
  - Keep / Verified Safe: `#1D9A45` on `#F0FDF4`
  - Warning / Guard: `#C26D00` on `#FFFBEB`
  - Remove / Danger: `#E03E36` on `#FEF2F2`
