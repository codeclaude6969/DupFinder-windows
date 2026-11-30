import { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'subtle'
  | 'soft-danger'
  | 'danger';

export type ButtonSize = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#0F6CBD] text-white border border-transparent hover:bg-[#0B5AA0] shadow-[0_1px_2px_rgba(15,108,189,0.28),inset_0_1px_0_rgba(255,255,255,0.14)] disabled:bg-[#E2E8F0] disabled:text-[#64748B] disabled:shadow-none',
  secondary:
    'bg-white text-[#0F172A] border border-[#E2E6EC] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.05)] disabled:bg-[#F1F5F9] disabled:text-[#94A3B8] disabled:shadow-none',
  subtle:
    'bg-transparent text-[#475569] border border-transparent hover:text-[#0F172A] hover:bg-[#F1F5F9] disabled:text-[#94A3B8]',
  'soft-danger':
    'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] hover:bg-[#FEE2E2] hover:border-[#FCA5A5] shadow-[0_1px_2px_rgba(220,38,38,0.06)] disabled:bg-[#F8FAFC] disabled:text-[#94A3B8] disabled:border-[#E2E6EC] disabled:shadow-none',
  danger:
    'bg-[#DC2626] text-white border border-transparent hover:bg-[#B91C1C] shadow-[0_1px_2px_rgba(220,38,38,0.25),inset_0_1px_0_rgba(255,255,255,0.12)] disabled:bg-[#E2E8F0] disabled:text-[#64748B] disabled:shadow-none',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-9 px-3.5 text-xs rounded-lg gap-2',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  icon,
  children,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6CBD] ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    >
      {icon}
      <span>{children}</span>
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'secondary' | 'subtle';
  size?: ButtonSize;
  children: ReactNode;
}

export function IconButton({
  variant = 'secondary',
  size = 'md',
  children,
  className = '',
  type = 'button',
  ...props
}: IconButtonProps) {
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-9 w-9';
  const style =
    variant === 'secondary'
      ? 'bg-white text-[#475569] border border-[#E2E6EC] hover:text-[#0F172A] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
      : 'bg-transparent text-[#64748B] border border-transparent hover:text-[#0F172A] hover:bg-[#F1F5F9]';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center shrink-0 rounded-lg cursor-pointer disabled:cursor-not-allowed transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out enabled:active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6CBD] ${dim} ${style} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
