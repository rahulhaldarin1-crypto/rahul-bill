import React from 'react';
import { Globe } from 'lucide-react';
import {
  APP_LANGUAGE_OPTIONS,
  AppLanguage,
  isValidAppLanguage,
} from '../i18n/appLanguage';

interface LanguageSwitcherProps {
  value: AppLanguage;
  onChange: (next: AppLanguage) => void;
  compact?: boolean;
  ariaLabel?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  value,
  onChange,
  compact = false,
  ariaLabel = 'Select Language',
}) => {
  return (
    <div
      className={`inline-flex items-center rounded-xl border border-[#E6D9EE] bg-[#FAF5FF]/80 hover:border-[#9333EA] transition-colors shrink-0 ${
        compact ? 'h-8 sm:h-9 px-1.5 sm:px-2.5 gap-1' : 'h-8 sm:h-9 px-2 sm:px-2.5 gap-1.5'
      }`}
    >
      <Globe className="w-3.5 h-3.5 text-[#7E22CE] shrink-0 pointer-events-none" />
      <select
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          if (isValidAppLanguage(next)) {
            onChange(next);
          }
        }}
        aria-label={ariaLabel}
        title={ariaLabel}
        className={`bg-transparent font-bold text-[#4A3B59] focus:outline-none cursor-pointer pr-0.5 ${
          compact ? 'text-[11px] sm:text-xs' : 'text-xs'
        }`}
      >
        {APP_LANGUAGE_OPTIONS.map((opt) => (
          <option key={opt.code} value={opt.code} className="bg-white text-[#1F122B]">
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};
