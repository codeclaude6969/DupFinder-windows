import { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'subtle'
  | 'soft-danger'
  | 'danger';

export type ButtonSize = 'xs' | 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  active?: boolean;
  fullWidth?: boolean;
  icon?: ReactNode;
  trailingIcon?: ReactNode;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--cf-accent)] text-white font-semibold border border-transparent hover:bg-[var(--cf-accent-hover)] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF]',
  secondary:
    'bg-[var(--cf-surface)] text-[var(--cf-text)] font-medium border border-[var(--cf-hairline)] hover:bg-[var(--cf-hover)] hover:border-[var(--cf-border)] disabled:bg-[var(--cf-rail)] disabled:text-[#9CA3AF]',
  subtle:
    'bg-transparent text-[var(--cf-text-muted)] font-medium border border-transparent hover:text-[var(--cf-text-strong)] hover:bg-[var(--cf-hover)] disabled:text-[#9CA3AF]',
  'soft-danger':
    'bg-[var(--cf-danger-soft)] text-[var(--cf-danger)] font-semibold border border-[var(--cf-danger-border)] hover:bg-[var(--cf-danger)] hover:border-[var(--cf-danger)] hover:text-white disabled:bg-[var(--cf-rail)] disabled:text-[#9CA3AF] disabled:border-[var(--cf-hairline)]',
  danger:
    'bg-[var(--cf-danger)] text-white font-semibold border border-transparent hover:bg-[var(--cf-danger-hover)] disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'h-[var(--cf-btn-h-xs)] px-2.5 text-[11px] rounded-[var(--cf-radius-xs)] gap-1',
  sm: 'h-[var(--cf-btn-h-sm)] px-3 text-[12px] rounded-[var(--cf-radius-btn)] gap-1.5',
  md: 'h-[var(--cf-btn-h-md)] px-3.5 text-[12.5px] rounded-[var(--cf-radius-btn)] gap-1.5',
};

export function Button({
  variant = 'secondary',
  size = 'sm',
  active = false,
  fullWidth = false,
  icon,
  trailingIcon,
  children,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const activeRing = active && variant === 'secondary' ? '!border-[var(--cf-accent)]' : '';
  const widthCls = fullWidth ? 'w-full justify-between' : 'justify-center';

  return (
    <button
      type={type}
      className={`inline-flex items-center leading-none whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cf-accent)] ${widthCls} ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${activeRing} ${className}`}
      {...props}
    >
      <span className="inline-flex items-center gap-1.5 min-w-0">
        {icon && <span className="inline-flex items-center justify-center shrink-0">{icon}</span>}
        <span className="truncate">{children}</span>
      </span>
      {trailingIcon && (
        <span className="inline-flex items-center justify-center shrink-0 text-[var(--cf-text-muted)]">
          {trailingIcon}
        </span>
      )}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'secondary' | 'subtle';
  size?: ButtonSize;
  active?: boolean;
  circular?: boolean;
  children: ReactNode;
}

const ICON_SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'h-[var(--cf-btn-h-xs)] w-[var(--cf-btn-h-xs)]',
  sm: 'h-[var(--cf-btn-h-sm)] w-[var(--cf-btn-h-sm)]',
  md: 'h-[var(--cf-btn-h-md)] w-[var(--cf-btn-h-md)]',
};

export function IconButton({
  variant = 'secondary',
  size = 'sm',
  active = false,
  circular = false,
  children,
  className = '',
  type = 'button',
  ...props
}: IconButtonProps) {
  const style = active
    ? 'bg-[var(--cf-accent-soft)] text-[var(--cf-accent)] border border-[var(--cf-accent-border)]'
    : variant === 'secondary'
      ? 'bg-[var(--cf-surface)] text-[var(--cf-text-muted)] border border-[var(--cf-hairline)] hover:text-[var(--cf-text-strong)] hover:bg-[var(--cf-hover)] hover:border-[var(--cf-border)]'
      : 'bg-transparent text-[var(--cf-text-muted)] border border-transparent hover:text-[var(--cf-text-strong)] hover:bg-[var(--cf-hover)]';

  const radius = circular ? 'rounded-full' : 'rounded-[var(--cf-radius-btn)]';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-not-allowed transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--cf-accent)] ${ICON_SIZE_CLASSES[size]} ${radius} ${style} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
