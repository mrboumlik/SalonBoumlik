import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Language } from '../types';
import { pickLang } from '../utils/i18n';

interface CollapsibleDetailsProps {
  lang?: Language;
  title?: React.ReactNode;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  isOpen?: boolean;
  onToggle?: () => void;
  stopPropagation?: boolean;
  className?: string;
  buttonClassName?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const CollapsibleDetails: React.FC<CollapsibleDetailsProps> = ({
  lang = 'ar',
  title,
  badge,
  icon,
  defaultOpen = false,
  isOpen: controlledOpen,
  onToggle,
  stopPropagation = false,
  className = '',
  buttonClassName = '',
  bodyClassName = '',
  children,
}) => {
  const [internalOpen, setInternalOpen] = useState<boolean>(defaultOpen);
  const panelId = useId();
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const fallbackTitle = pickLang(lang, {
    ar: 'التفاصيل',
    fr: 'Détails',
    amz: 'ⵉⴼⵔⵓⵔⵉⵜⵏ',
    en: 'Details',
    es: 'Detalles',
    zh: '详情',
    pt: 'Detalhes',
    de: 'Details',
    hi: 'विवरण',
  });

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) {
      e.stopPropagation();
    }
    if (onToggle) {
      onToggle();
    } else {
      setInternalOpen((prev) => !prev);
    }
  };

  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={handleClick}
        className={`w-full flex items-center justify-between gap-2 text-start cursor-pointer transition-colors ${buttonClassName}`.trim()}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="truncate">{title ?? fallbackTitle}</span>
          {badge}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div id={panelId} className={bodyClassName}>
          {children}
        </div>
      )}
    </div>
  );
};
