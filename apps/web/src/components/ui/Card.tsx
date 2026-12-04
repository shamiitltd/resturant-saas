import React from 'react';

interface SurfaceProps {
  children: React.ReactNode;
  className?: string;
}

export function Surface({ children, className = '' }: SurfaceProps) {
  return (
    <div
      className={`rounded-xl border border-[#E5E1D8] bg-white ${className}`}
    >
      {children}
    </div>
  );
}

interface StatTileProps {
  label: string;
  value: string | number;
  sublabel?: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}

export function StatTile({
  label,
  value,
  sublabel,
  badge,
  icon,
  className = '',
}: StatTileProps) {
  return (
    <div className={`rounded-xl border border-[#E5E1D8] bg-white p-4 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#7A756D]">
          {label}
        </span>
        {badge || (icon && <span className="text-[#7A756D]">{icon}</span>)}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-[#161513] tabular-nums">
        {value}
      </div>
      {sublabel && (
        <p className="mt-1 text-xs text-[#7A756D] truncate">{sublabel}</p>
      )}
    </div>
  );
}
