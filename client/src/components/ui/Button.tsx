import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx';
import { Spinner } from './Spinner';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent-600 text-white shadow-lg shadow-accent-950/40 hover:bg-accent-500 active:bg-accent-700',
  secondary:
    'bg-ink-800 text-ink-100 ring-1 ring-inset ring-ink-600 hover:bg-ink-700 hover:ring-ink-500',
  ghost: 'text-ink-300 hover:bg-ink-800 hover:text-ink-100',
  danger: 'bg-rose-600/90 text-white hover:bg-rose-500 active:bg-rose-700',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-5 text-sm',
};

export const Button = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) => (
  <button
    className={cx(
      'inline-flex select-none items-center justify-center gap-2 rounded-xl font-medium transition-colors',
      'disabled:pointer-events-none disabled:opacity-50',
      VARIANTS[variant],
      SIZES[size],
      className,
    )}
    disabled={disabled || loading}
    {...props}
  >
    {loading ? <Spinner className="size-4" /> : icon}
    {children}
  </button>
);