import { ButtonHTMLAttributes, ReactNode } from 'react';
import { FOCUS_RING, PRESS_TRANSITION, PRESS_TRANSITION_ICON } from '../../theme/tokens';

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
    'bg-[var(--cf-accent)] text-white font-semibold border-0 shadow-none hover:bg-[var(--cf-accent-hover)] active:bg-[var(--cf-accent-pressed)] disabled:bg-[var(--cf-ctrl-fill)] disabled:text-[var(--cf-text-disabled)]',
  secondary:
    'bg-[var(--cf-ctrl-fill)] text-[var(--cf-modal-text)] font-medium border-0 shadow-none hover:bg-[var(--cf-ctrl-fill-hover)] active:bg-[var(--cf-ctrl-fill-pressed)] disabled:opacity-45',
  subtle:
    'bg-transparent text-[var(--cf-text-muted)] font-medium border-0 shadow-none hover:text-[var(--cf-modal-text)] hover:bg-[var(--cf-ctrl-fill)] active:bg-[var(--cf-ctrl-fill-pressed)] disabled:opacity-45',
  'soft-danger':
    'bg-[var(--cf-danger-soft)] text-[var(--cf-danger)] font-semibold border-0 shadow-none hover:bg-[var(--cf-danger)] hover:text-white active:bg-[var(--cf-danger-pressed)] disabled:bg-[var(--cf-ctrl-fill)] disabled:text-[var(--cf-text-disabled)]',
  danger:
    'bg-[var(--cf-danger)] text-white font-semibold border-0 shadow-none hover:bg-[var(--cf-danger-hover)] active:bg-[var(--cf-danger-pressed)] disabled:bg-[var(--cf-ctrl-fill)] disabled:text-[var(--cf-text-disabled)]',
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
  const activeCls =
    active && variant === 'secondary'
      ? '!bg-[var(--cf-accent-soft)] !text-[var(--cf-accent)] !font-semibold'
      : '';
  const widthCls = fullWidth ? 'w-full justify-between' : 'justify-center';

  return (
    <button
      type={type}
      className={`inline-flex items-center leading-none whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${PRESS_TRANSITION} ${FOCUS_RING} ${widthCls} ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${activeCls} ${className}`}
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
    ? 'bg-[var(--cf-accent-soft)] text-[var(--cf-accent)] border-0 shadow-none'
    : variant === 'secondary'
      ? 'bg-[var(--cf-ctrl-fill)] text-[var(--cf-text-muted)] border-0 shadow-none hover:text-[var(--cf-modal-text)] hover:bg-[var(--cf-ctrl-fill-hover)] active:bg-[var(--cf-ctrl-fill-pressed)]'
      : 'bg-transparent text-[var(--cf-text-muted)] border-0 shadow-none hover:text-[var(--cf-modal-text)] hover:bg-[var(--cf-ctrl-fill)] active:bg-[var(--cf-ctrl-fill-pressed)]';

  const radius = circular ? 'rounded-full' : 'rounded-[var(--cf-radius-btn)]';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-not-allowed ${PRESS_TRANSITION_ICON} ${FOCUS_RING} ${ICON_SIZE_CLASSES[size]} ${radius} ${style} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
