import React from 'react';

interface BistroLogoProps {
  theme?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
  className?: string;
}

export function BistroLogo({
  theme = 'light',
  size = 'md',
  showSubtitle = true,
  className = '',
}: BistroLogoProps) {
  const isLight = theme === 'light';

  const iconSizeClasses = {
    sm: 'h-8 w-8',
    md: 'h-9 w-9',
    lg: 'h-11 w-11',
  }[size];

  const titleSizeClasses = {
    sm: 'text-[15px]',
    md: 'text-base',
    lg: 'text-lg',
  }[size];

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div
        className={`flex ${iconSizeClasses} shrink-0 items-center justify-center rounded-lg border ${
          isLight
            ? 'border-white/15 bg-[#C84B1F]'
            : 'border-[#161513]/10 bg-[#171614]'
        }`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <rect x="4" y="4.5" width="16" height="2.8" rx="1.2" fill={isLight ? '#FFFFFF' : '#C84B1F'} />
          <path
            d="M7 9.5H17C17 14 14.8 17.5 12 17.5C9.2 17.5 7 14 7 9.5Z"
            fill="#F7F6F2"
          />
          <rect x="10.8" y="17.5" width="2.4" height="2" rx="0.8" fill={isLight ? '#FFFFFF' : '#C84B1F'} />
        </svg>
      </div>

      <div className="leading-tight">
        <span
          className={`block font-semibold tracking-tight ${titleSizeClasses} ${
            isLight ? 'text-white' : 'text-[#161513]'
          }`}
        >
          Bistro OS
        </span>
        {showSubtitle && (
          <span
            className={`block text-[11px] font-normal ${
              isLight ? 'text-[#A6A096]' : 'text-[#7A756D]'
            }`}
          >
            Hospitality Platform
          </span>
        )}
      </div>
    </div>
  );
}
