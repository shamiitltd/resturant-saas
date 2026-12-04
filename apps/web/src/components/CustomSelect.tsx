'use client';

import React, { useState, useRef, useEffect, useMemo, useId } from 'react';
import { ChevronDown, Check, Search } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: (string | SelectOption)[];
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  dropdownClassName?: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  variant?: 'blue' | 'ember';
  size?: 'sm' | 'md';
  ariaLabel?: string;
}

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = 'Select option',
  className = '',
  buttonClassName = '',
  dropdownClassName = '',
  disabled = false,
  searchable = false,
  searchPlaceholder = 'Filter options',
  variant = 'blue',
  size = 'md',
  ariaLabel,
}: CustomSelectProps) {
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const normalizedOptions: SelectOption[] = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string' ? { value: opt, label: opt } : opt
      ),
    [options]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((opt) =>
      opt.label.toLowerCase().includes(q)
    );
  }, [normalizedOptions, query]);

  const selectedOption = normalizedOptions.find((opt) => opt.value === value);

  const accentFocus =
    variant === 'ember'
      ? 'focus:border-[#C84B1F] focus:ring-[#C84B1F]/15'
      : 'focus:border-[#1D4ED8] focus:ring-[#1D4ED8]/15';
  const accentOpen =
    variant === 'ember'
      ? 'border-[#C84B1F] ring-2 ring-[#C84B1F]/15'
      : 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15';
  const accentSelected =
    variant === 'ember'
      ? 'bg-[#FBF0EB] text-[#C84B1F] font-medium'
      : 'bg-[#EFF6FF] text-[#1D4ED8] font-medium';
  const accentIcon = variant === 'ember' ? 'text-[#C84B1F]' : 'text-[#1D4ED8]';
  const baseBorder =
    variant === 'ember'
      ? 'border-[#E5E1D8] hover:border-[#CFC9BD]'
      : 'border-slate-200 hover:border-slate-300';
  const sizeClasses =
    size === 'sm'
      ? 'rounded-lg h-8 px-2.5 text-xs'
      : 'rounded-lg h-9 px-3 text-[13px]';
  const listboxScrollClass =
    variant === 'ember' ? 'scrollbar-sleek' : 'scrollbar-sleek-admin';

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      const currentIdx = normalizedOptions.findIndex((o) => o.value === value);
      setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
      if (searchable) {
        setTimeout(() => searchInputRef.current?.focus(), 10);
      }
    } else {
      setQuery('');
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, searchable]);

  const selectAndClose = (val: string) => {
    onChange(val);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(filteredOptions.length > 0 ? 0 : -1);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filteredOptions.length > 0 ? filteredOptions.length - 1 : -1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredOptions.length === 0 ? -1 : (prev + 1) % filteredOptions.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredOptions.length === 0
          ? -1
          : (prev - 1 + filteredOptions.length) % filteredOptions.length
      );
    } else if (e.key === 'Enter' && activeIndex >= 0 && filteredOptions[activeIndex]) {
      e.preventDefault();
      selectAndClose(filteredOptions[activeIndex].value);
    }
  };

  const activeOptionId =
    isOpen && activeIndex >= 0 && filteredOptions[activeIndex]
      ? `${listboxId}-opt-${activeIndex}`
      : undefined;

  return (
    <div
      ref={containerRef}
      onKeyDown={handleKeyDown}
      className={`relative w-full ${className}`}
    >
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel || placeholder}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 border bg-white text-left transition-colors focus:outline-none focus:ring-2 ${sizeClasses} ${accentFocus} disabled:opacity-50 disabled:cursor-not-allowed ${
          isOpen ? accentOpen : baseBorder
        } ${buttonClassName}`}
      >
        <span className="flex items-center gap-2 truncate">
          {selectedOption ? (
            <>
              {selectedOption.icon}
              <span className="text-slate-900 font-medium">{selectedOption.label}</span>
            </>
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
            isOpen ? `rotate-180 ${accentIcon}` : ''
          }`}
          strokeWidth={1.5}
        />
      </button>

      {isOpen && (
        <div
          className={`absolute left-0 top-full z-50 mt-1.5 min-w-full w-max max-w-[280px] overflow-hidden rounded-xl border ${
            variant === 'ember' ? 'border-[#E5DFD7]' : 'border-slate-200'
          } bg-white shadow-md ${dropdownClassName}`}
        >
          {searchable && (
            <div className="border-b border-slate-100 p-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-300 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          )}

          <div id={listboxId} role="listbox" className={`max-h-56 overflow-y-auto p-1 ${listboxScrollClass}`}>
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2.5 text-center text-xs text-slate-400">
                No matching options
              </div>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={opt.value}
                    id={`${listboxId}-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectAndClose(opt.value)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs sm:text-sm transition-colors ${
                      isSelected
                        ? accentSelected
                        : isActive
                        ? 'bg-slate-50 text-slate-900'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {opt.icon}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {isSelected && <Check className="h-4 w-4 shrink-0" strokeWidth={2} />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
