# Light Theme Design Tokens

Authoritative Slint implementation: `clearframe/ui/theme/tokens.slint`.
Simulator mirror: `src/theme/tokens.ts`.

- **Canvas (`bg-canvas`)**: `#F6F7F9` (60% dominant neutral light field)
- **Primary Surface (`bg-surface`)**: `#FFFFFF` with `1px solid #E2E6EC` hairline border
- **Subtle Surface (`bg-subtle`)**: `#F0F2F5`
- **Selected Surface (`bg-selected`)**: `#EAF3FC`
- **Primary Ink (`text-primary`)**: `#111827`
- **Secondary Ink (`text-secondary`)**: `#4B5563`
- **Muted Ink (`text-muted`)**: `#6B7280`
- **Primary Accent (`accent-primary`)**: `#0F6CBD`
- **Semantic Status** (always paired with explicit text labels):
  - Keep / Verified Safe: `#16A34A` on `#ECFDF5`
  - Warning / Guard: `#D97706` on `#FFFBEB`
  - Remove / Danger: `#DC2626` on `#FEF2F2`
