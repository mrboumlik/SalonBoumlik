import React from 'react';
import { Search, X } from 'lucide-react';

interface ClearableSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
  inputClassName?: string;
  autoFocus?: boolean;
  clearAriaLabel?: string;
}

export const ClearableSearchInput: React.FC<ClearableSearchInputProps> = ({
  value,
  onChange,
  placeholder,
  className = '',
  inputClassName = '',
  autoFocus = false,
  clearAriaLabel = 'مسح البحث',
}) => {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={
          inputClassName ||
          'w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl ps-9 pe-9 py-2 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-amber-500'
        }
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onChange('');
          }}
          aria-label={clearAriaLabel}
          title={clearAriaLabel}
          className="absolute end-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
