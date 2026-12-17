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
  statusSafe: '#10B981',
  statusSafeBg: '#ECFDF5',
  statusWarn: '#B45309',
  statusWarnBg: '#FFFBEB',
  statusDanger: 'var(--cf-danger)',
  statusDangerBg: 'var(--cf-danger-soft)',
  statusDangerBorder: 'var(--cf-danger-border)',
} as const;

export const SURFACE_CARD =
  'bg-[var(--cf-surface)] border border-[var(--cf-hairline)] rounded-[var(--cf-radius-card)]';

export const SUBTLE_PANEL =
  'bg-[var(--cf-rail)] border border-[var(--cf-hairline)] rounded-[var(--cf-radius-btn)]';

export const POPOVER_SURFACE =
  'bg-[var(--cf-surface)] border border-[var(--cf-hairline)] rounded-[var(--cf-radius-card)] shadow-[0_8px_24px_rgba(15,23,42,0.12)]';

export const INPUT_FIELD =
  'h-[var(--cf-btn-h-sm)] rounded-[var(--cf-radius-btn)] border border-[var(--cf-hairline)] bg-[var(--cf-rail)] text-[12px] text-[var(--cf-text-strong)] placeholder:text-[var(--cf-text-muted)] focus:outline-none focus:bg-[var(--cf-surface)] focus:border-[var(--cf-accent)] transition-colors';
