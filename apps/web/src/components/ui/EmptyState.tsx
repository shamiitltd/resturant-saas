import React from 'react';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CFC9BD] bg-white px-6 py-12 text-center ${className}`}
    >
      {icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] text-[#524F49]">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-[#161513]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#7A756D]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

interface LoadingStateProps {
  label?: string;
  className?: string;
}

export function LoadingState({
  label = 'Loading...',
  className = '',
}: LoadingStateProps) {
  return (
    <div
      className={`flex h-56 flex-col items-center justify-center gap-2.5 rounded-xl border border-[#E5E1D8] bg-white text-xs text-[#7A756D] ${className}`}
    >
      <Loader2 className="h-5 w-5 animate-spin text-[#C84B1F]" />
      <span>{label}</span>
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ message, onRetry, className = '' }: ErrorStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-6 py-8 text-center ${className}`}
    >
      <AlertCircle className="h-5 w-5 text-[#991B1B]" />
      <p className="max-w-md text-xs font-medium text-[#991B1B]">{message}</p>
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          onClick={onRetry}
          icon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Try again
        </Button>
      )}
    </div>
  );
}
