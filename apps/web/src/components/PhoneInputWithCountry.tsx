'use client';

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Phone } from 'lucide-react';

export interface CountryCallingCode {
  flag: string;
  name: string;
  code: string;
  iso: string;
}

export const COUNTRY_CODES: CountryCallingCode[] = [
  { flag: '🇮🇳', name: 'India', code: '+91', iso: 'IN' },
  { flag: '🇺🇸', name: 'United States', code: '+1', iso: 'US' },
  { flag: '🇬🇧', name: 'United Kingdom', code: '+44', iso: 'GB' },
  { flag: '🇦🇪', name: 'United Arab Emirates', code: '+971', iso: 'AE' },
  { flag: '🇸🇬', name: 'Singapore', code: '+65', iso: 'SG' },
  { flag: '🇨🇦', name: 'Canada', code: '+1', iso: 'CA' },
  { flag: '🇦🇺', name: 'Australia', code: '+61', iso: 'AU' },
  { flag: '🇸🇦', name: 'Saudi Arabia', code: '+966', iso: 'SA' },
  { flag: '🇩🇪', name: 'Germany', code: '+49', iso: 'DE' },
  { flag: '🇫🇷', name: 'France', code: '+33', iso: 'FR' },
  { flag: '🇶🇦', name: 'Qatar', code: '+974', iso: 'QA' },
];

interface PhoneInputWithCountryProps {
  countryCode: string;
  onCountryCodeChange: (code: string) => void;
  phoneNumber: string;
  onPhoneNumberChange: (val: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function PhoneInputWithCountry({
  countryCode,
  onCountryCodeChange,
  phoneNumber,
  onPhoneNumberChange,
  placeholder = '98765 43210',
  className = '',
  disabled = false,
}: PhoneInputWithCountryProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedCountry =
    COUNTRY_CODES.find((c) => c.code === countryCode) || COUNTRY_CODES[0];

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handlePhoneInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = e.target.value.replace(/[^\d\s]/g, '');
    onPhoneNumberChange(clean);
  };

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div ref={dropdownRef} className="relative shrink-0">
        <button
          type="button"
          disabled={disabled}
          aria-expanded={isOpen}
          aria-label="Select country calling code"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`flex items-center gap-1.5 rounded-lg border bg-white py-2 px-3 text-[13px] font-medium text-[#161513] transition-colors focus:outline-none focus:ring-2 focus:border-[#C84B1F] focus:ring-[#C84B1F]/15 ${
            isOpen ? 'border-[#C84B1F] ring-2 ring-[#C84B1F]/15' : 'border-[#E5E1D8] hover:border-[#CFC9BD]'
          }`}
        >
          <span className="text-sm leading-none">{selectedCountry.flag}</span>
          <span className="font-mono-code text-xs text-[#161513]">{selectedCountry.code}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-[#7A756D] transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[#C84B1F]' : ''
            }`}
          />
        </button>

        {isOpen && (
          <div className="absolute left-0 top-full z-50 mt-1.5 w-60 max-h-60 overflow-y-auto rounded-lg border border-[#E5E1D8] bg-white p-1 shadow-md scrollbar-sleek">
            {COUNTRY_CODES.map((c) => {
              const isSelected = c.code === countryCode;
              return (
                <button
                  key={`${c.iso}-${c.code}`}
                  type="button"
                  onClick={() => {
                    onCountryCodeChange(c.code);
                    setIsOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-xs text-left transition-colors ${
                    isSelected
                      ? 'bg-[#FBF0EB] text-[#C84B1F] font-medium'
                      : 'text-[#524F49] hover:bg-[#EFECE6] hover:text-[#161513]'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="text-sm leading-none">{c.flag}</span>
                    <span className="truncate">{c.name}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[11px] text-[#7A756D] font-mono-code">{c.code}</span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-[#C84B1F]" strokeWidth={2} />}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="relative flex-1">
        <input
          type="tel"
          aria-label="Phone number"
          disabled={disabled}
          value={phoneNumber}
          onChange={handlePhoneInput}
          placeholder={placeholder}
          className="w-full rounded-lg border border-[#E5E1D8] bg-white py-2 pl-3 pr-9 text-[13px] text-[#161513] placeholder:text-[#7A756D] transition-colors hover:border-[#CFC9BD] focus:border-[#C84B1F] focus:outline-none focus:ring-2 focus:ring-[#C84B1F]/15"
        />
        <Phone className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
      </div>
    </div>
  );
}
