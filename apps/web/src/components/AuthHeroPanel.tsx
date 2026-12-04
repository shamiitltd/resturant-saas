import React from 'react';
import Link from 'next/link';
import { BistroLogo } from './BistroLogo';
import type { LucideIcon } from 'lucide-react';

export interface AuthHeroFeature {
  icon: LucideIcon;
  label: string;
}

interface AuthHeroPanelProps {
  titlePrefix: string;
  titleHighlight: string;
  subtitle: string;
  features: AuthHeroFeature[];
  footerBadge?: string;
  className?: string;
}

export function AuthHeroPanel({
  titlePrefix,
  titleHighlight,
  subtitle,
  features,
  footerBadge,
  className = '',
}: AuthHeroPanelProps) {
  return (
    <aside
      className={`hidden lg:flex flex-col justify-between bg-[#171614] text-[#F7F6F2] p-10 xl:p-14 border-r border-[#2B2925] ${className}`}
    >
      <div>
        <Link href="/" className="inline-block transition-opacity hover:opacity-90">
          <BistroLogo theme="light" size="md" />
        </Link>
      </div>

      <div className="my-auto py-10 space-y-6 max-w-md">
        <div className="inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[#D4CEC3]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#C84B1F]" />
          <span>Multi-Outlet Operations</span>
        </div>

        <h1 className="text-3xl font-semibold tracking-[-0.025em] text-white xl:text-[34px] leading-[1.15]">
          {titlePrefix}{' '}
          <span className="text-[#E87A52]">{titleHighlight}</span>
        </h1>

        <p className="text-sm leading-relaxed text-[#A6A096]">{subtitle}</p>

        <div className="space-y-3 pt-3 border-t border-white/10">
          {features.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <div key={idx} className="flex items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#E87A52]">
                  <Icon className="h-4 w-4" strokeWidth={1.75} />
                </div>
                <span className="text-[13px] font-medium text-[#E5E1D8]">
                  {feat.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {footerBadge && (
        <div className="pt-4 border-t border-white/10">
          <span className="text-xs text-[#7A756D]">{footerBadge}</span>
        </div>
      )}
    </aside>
  );
}
