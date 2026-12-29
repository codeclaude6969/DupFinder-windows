export const LIGHT_TOKENS = {
  bgCanvas: 'var(--cf-canvas)',
  bgRail: 'var(--cf-rail)',
  bgSurface: 'var(--cf-surface)',
  bgSubtle: 'var(--cf-hover)',
  bgTrack: 'var(--cf-tile)',
  bgHover: 'var(--cf-hover)',
  bgSelected: 'var(--cf-selected)',
  borderHairline: 'var(--cf-hairline)',
  borderStrong: 'var(--cf-border)',
  textPrimary: 'var(--cf-text-strong)',
  textSecondary: 'var(--cf-text)',
  textMuted: 'var(--cf-text-muted)',
  accentPrimary: 'var(--cf-accent)',
  accentHover: 'var(--cf-accent-hover)',
  accentSoft: 'var(--cf-accent-soft)',
  accentBorder: 'var(--cf-accent-border)',
  statusSafe: 'var(--cf-status-safe)',
  statusSafeBg: 'var(--cf-status-safe-bg)',
  statusWarn: 'var(--cf-status-warn)',
  statusWarnBg: 'var(--cf-status-warn-bg)',
  statusDanger: 'var(--cf-danger)',
  statusDangerBg: 'var(--cf-danger-soft)',
  statusDangerBorder: 'var(--cf-danger-border)',
} as const;

export const SURFACE_CARD =
  'bg-[var(--cf-surface)] border border-[var(--cf-hairline)] rounded-[var(--cf-radius-card)]';

export const SUBTLE_PANEL =
  'bg-[var(--cf-rail)] border border-[var(--cf-hairline)] rounded-[var(--cf-radius-btn)]';

export const MODAL_GROUP_SURFACE =
  'rounded-[var(--cf-radius-group)] bg-[var(--cf-rail)]';

export const POPOVER_SURFACE =
  'bg-[var(--cf-modal-ctrl)] rounded-[var(--cf-radius-modal-ctrl)] border-0 shadow-none';

export const MODAL_SCRIM =
  'fixed inset-0 z-50 bg-[var(--cf-modal-scrim)] flex items-center justify-center p-4';

export const DROP_OVERLAY_SCRIM =
  'fixed inset-0 z-50 bg-[var(--cf-drop-scrim)] cf-fade-in pointer-events-none p-3 flex items-center justify-center';

export const MODAL_SURFACE =
  'bg-[var(--cf-modal-bg)] rounded-[var(--cf-radius-modal)] border-0 shadow-none';

export const MODAL_FIELD =
  'min-h-[var(--cf-modal-ctrl-h)] px-4 rounded-[var(--cf-radius-modal-ctrl)] bg-[var(--cf-modal-ctrl)] border-0 shadow-none text-[13px] text-[var(--cf-modal-text)]';

export const MODAL_MEDIA =
  'rounded-[var(--cf-radius-modal-media)] overflow-hidden bg-[var(--cf-modal-ctrl)] border-0 shadow-none';

export const MODAL_DIVIDER = 'h-px bg-[var(--cf-modal-divider)] border-0';

export const TOAST_SURFACE =
  'bg-[var(--cf-toast-bg)] text-[var(--cf-toast-text)] rounded-[var(--cf-radius-toast)] border-0 shadow-none';

export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cf-accent)]';

export const PRESS_TRANSITION =
  'transition-all duration-[var(--cf-dur-std)] ease-[var(--cf-ease-out)] active:scale-[0.97] disabled:active:scale-100';

export const PRESS_TRANSITION_ICON =
  'transition-all duration-[var(--cf-dur-std)] ease-[var(--cf-ease-out)] active:scale-[0.95] disabled:active:scale-100';

export const INPUT_FIELD =
  'h-[var(--cf-btn-h-sm)] rounded-[var(--cf-radius-btn)] border-0 bg-[var(--cf-ctrl-fill)] text-[12px] text-[var(--cf-text-strong)] placeholder:text-[var(--cf-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--cf-accent)]/35 transition-colors';
