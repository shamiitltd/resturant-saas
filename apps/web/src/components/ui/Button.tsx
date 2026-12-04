import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'admin';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#C84B1F] text-white border border-transparent hover:bg-[#AC3D16] focus-visible:ring-[#C84B1F]/30',
  admin:
    'bg-[#1D4ED8] text-white border border-transparent hover:bg-[#1E40AF] focus-visible:ring-[#1D4ED8]/30',
  secondary:
    'bg-white text-[#161513] border border-[#E5E1D8] hover:bg-[#EFECE6] hover:border-[#CFC9BD] focus-visible:ring-[#161513]/15',
  ghost:
    'bg-transparent text-[#524F49] border border-transparent hover:bg-[#EFECE6] hover:text-[#161513] focus-visible:ring-[#161513]/15',
  danger:
    'bg-[#991B1B] text-white border border-transparent hover:bg-[#7F1D1D] focus-visible:ring-[#991B1B]/30',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-9 px-3.5 text-[13px] rounded-lg gap-2',
  lg: 'h-11 px-5 text-sm rounded-lg gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  icon,
  children,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" /> : icon}
      {children}
    </button>
  );
}
