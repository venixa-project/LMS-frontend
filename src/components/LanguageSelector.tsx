import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES, normalizeLanguageCode } from '../i18n/config';
import { changeWebAppLanguage } from '../i18n';

interface LanguageSelectorProps {
  syncBackend?: boolean;
  onChanged?: (code: string) => void;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  syncBackend = true,
  onChanged,
}) => {
  const { i18n, t } = useTranslation('common');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentCode = normalizeLanguageCode(i18n.language);
  const currentLang =
    SUPPORTED_LANGUAGES.find((l) => l.code === currentCode) || SUPPORTED_LANGUAGES[0];

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelect = async (code: string) => {
    setOpen(false);
    const updated = await changeWebAppLanguage(code, syncBackend);
    onChanged?.(updated);
  };

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={t('language', { defaultValue: 'Language' })}
        aria-expanded={open}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          height: '36px',
          padding: '0 10px',
          borderRadius: '12px',
          background: 'rgba(129, 140, 248, 0.10)',
          border: '1px solid var(--border-subtle, rgba(148, 163, 184, 0.35))',
          color: 'var(--text-main, #0F172A)',
          fontSize: '0.8125rem',
          fontWeight: 700,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <Globe size={15} />
        <span>{currentLang.nativeName}</span>
        <ChevronDown
          size={14}
          style={{
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 160ms ease',
          }}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('selectLanguage', { defaultValue: 'Select Language' })}
          style={{
            position: 'absolute',
            top: '42px',
            right: 0,
            width: '220px',
            maxHeight: '300px',
            overflowY: 'auto',
            borderRadius: '14px',
            background: 'var(--bg-surface, #FFFFFF)',
            border: '1px solid var(--border-subtle, rgba(148, 163, 184, 0.3))',
            boxShadow: '0 16px 38px rgba(15, 23, 42, 0.18)',
            padding: '6px',
            zIndex: 9999,
          }}
        >
          {SUPPORTED_LANGUAGES.map((item) => {
            const isSelected = item.code === currentCode;
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => handleSelect(item.code)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 11px',
                  borderRadius: '10px',
                  border: 'none',
                  background: isSelected
                    ? 'linear-gradient(135deg, rgba(109, 40, 217, 0.14), rgba(37, 99, 235, 0.10))'
                    : 'transparent',
                  color: isSelected ? '#6D28D9' : 'var(--text-main, #0F172A)',
                  fontSize: '0.875rem',
                  fontWeight: isSelected ? 700 : 500,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span>{item.nativeName}</span>
                {isSelected && <Check size={15} color="#6D28D9" strokeWidth={2.6} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
