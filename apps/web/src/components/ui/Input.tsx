import React from 'react';

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
  className = '',
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-[#161513]"
      >
        {label}
        {required && <span className="ml-0.5 text-[#C84B1F]">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] font-medium text-[#991B1B]">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-[#7A756D]">{hint}</p>
      ) : null}
    </div>
  );
}

interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  accent?: 'brand' | 'admin';
}

export function TextInput({
  hasError,
  accent = 'brand',
  className = '',
  ...props
}: TextInputProps) {
  const focusRing =
    accent === 'admin'
      ? 'focus:border-[#1D4ED8] focus:ring-[#1D4ED8]/15'
      : 'focus:border-[#C84B1F] focus:ring-[#C84B1F]/15';

  return (
    <input
      className={`w-full rounded-lg border bg-white px-3 py-2 text-[13px] text-[#161513] placeholder:text-[#7A756D] transition-colors duration-150 focus:outline-none focus:ring-2 disabled:bg-[#EFECE6] disabled:text-[#7A756D] disabled:cursor-not-allowed ${
        hasError
          ? 'border-[#991B1B] focus:border-[#991B1B] focus:ring-[#991B1B]/15'
          : `border-[#E5E1D8] hover:border-[#CFC9BD] ${focusRing}`
      } ${className}`}
      {...props}
    />
  );
}

interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
  accent?: 'brand' | 'admin';
}

export function TextArea({
  hasError,
  accent = 'brand',
  className = '',
  ...props
}: TextAreaProps) {
  const focusRing =
    accent === 'admin'
      ? 'focus:border-[#1D4ED8] focus:ring-[#1D4ED8]/15'
      : 'focus:border-[#C84B1F] focus:ring-[#C84B1F]/15';

  return (
    <textarea
      className={`w-full rounded-lg border bg-white px-3 py-2 text-[13px] text-[#161513] placeholder:text-[#7A756D] transition-colors duration-150 focus:outline-none focus:ring-2 disabled:bg-[#EFECE6] disabled:text-[#7A756D] disabled:cursor-not-allowed ${
        hasError
          ? 'border-[#991B1B] focus:border-[#991B1B] focus:ring-[#991B1B]/15'
          : `border-[#E5E1D8] hover:border-[#CFC9BD] ${focusRing}`
      } ${className}`}
      {...props}
    />
  );
}
