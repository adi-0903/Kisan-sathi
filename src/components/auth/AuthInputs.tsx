import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Phone } from 'lucide-react';

const LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिं' },
  { code: 'pa', label: 'ਪੰ' },
];

export function LanguagePill({ className = '' }: { className?: string }) {
  const { i18n } = useTranslation();
  const current = i18n.language?.slice(0, 2) || 'en';

  return (
    <div
      className={`inline-flex items-center rounded-full bg-white/10 border border-white/25 backdrop-blur-md px-1.5 py-1 shadow-sm ${className}`}
      role="group"
      aria-label="Language switcher"
    >
      {LANGUAGES.map((lang, idx) => {
        const isActive = current === lang.code;
        return (
          <React.Fragment key={lang.code}>
            {idx > 0 && <span className="h-3 w-px bg-white/25 mx-0.5" />}
            <button
              type="button"
              lang={lang.code}
              aria-pressed={isActive}
              onClick={() => i18n.changeLanguage(lang.code)}
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition-all ${
                isActive
                  ? 'bg-amber-400 text-[#05291A] shadow-sm'
                  : 'text-emerald-100/90 hover:text-white'
              }`}
            >
              {lang.label}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}

interface PhoneInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
}

export function PhoneInput({
  value,
  onChange,
  placeholder = '98765 43210',
  required = true,
  autoFocus = false,
}: PhoneInputProps) {
  return (
    <div className="flex items-center bg-white border border-emerald-900/15 rounded-2xl overflow-hidden shadow-xs focus-within:ring-2 focus-within:ring-emerald-600/35 focus-within:border-emerald-600 transition-all">
      <div className="flex items-center gap-1.5 pl-3 pr-2.5 py-2.5 bg-emerald-50/80 border-r border-emerald-900/10 text-sm font-bold text-emerald-950 select-none shrink-0">
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shadow-xs shrink-0" aria-hidden="true">
          <rect width="24" height="5.33" fill="#FF9933" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#138808" />
          <circle cx="12" cy="8" r="1.9" fill="none" stroke="#000080" strokeWidth="0.7" />
        </svg>
        <span>+91</span>
      </div>
      <input
        type="tel"
        inputMode="numeric"
        autoComplete="tel"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, '').slice(0, 10);
          onChange(next);
        }}
        placeholder={placeholder}
        required={required}
        className="w-full bg-transparent px-3 py-2.5 text-[15px] font-semibold tracking-wide text-gray-900 placeholder:text-gray-400 focus:outline-none"
      />
      <Phone size={15} className="mr-3 text-emerald-700/45 shrink-0" aria-hidden="true" />
    </div>
  );
}

interface PinBoxInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  maskable?: boolean;
  defaultMasked?: boolean;
  autoFocus?: boolean;
  autoComplete?: string;
}

export function PinBoxInput({
  value,
  onChange,
  length = 4,
  maskable = true,
  defaultMasked = true,
  autoFocus = false,
  autoComplete = 'one-time-code',
}: PinBoxInputProps) {
  const [masked, setMasked] = useState(maskable ? defaultMasked : false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = value.replace(/\D/g, '').slice(0, length);

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = digits.split('');
      next[idx] = '';
      onChange(next.join(''));
      return;
    }

    const focusInput = (targetIdx: number) => {
      const el = inputRefs.current.at(targetIdx);
      el?.focus();
    };

    // Handle pasting full PIN/OTP into a box
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, length);
      onChange(pasted);
      focusInput(Math.min(pasted.length, length - 1));
      return;
    }

    const chars = Array.from({ length }, (_, i) => digits.at(i) || '');
    chars.splice(idx, 1, cleaned[0]);
    onChange(chars.join(''));
    if (idx < length - 1) {
      focusInput(idx + 1);
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    const focusInput = (targetIdx: number) => {
      const el = inputRefs.current.at(targetIdx);
      el?.focus();
    };
    if (e.key === 'Backspace' && !digits.at(idx) && idx > 0) {
      focusInput(idx - 1);
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      focusInput(idx - 1);
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      focusInput(idx + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    onChange(pasted);
    const focusIdx = Math.min(pasted.length, length - 1);
    inputRefs.current.at(focusIdx)?.focus();
  };

  const isCompact = length > 4;

  return (
    <div role="group" aria-label={length === 4 ? '4-digit PIN' : '6-digit verification code'} className="flex items-center justify-center gap-2 sm:gap-2.5">
      {Array.from({ length }, (_, idx) => {
        const digit = digits.at(idx) || '';
        return (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current.splice(idx, 1, el);
            }}
            type={masked ? 'password' : 'text'}
            inputMode="numeric"
            autoComplete={idx === 0 ? autoComplete : 'off'}
            autoFocus={autoFocus && idx === 0}
            maxLength={length}
            value={digit}
            onChange={(e) => { handleDigitChange(idx, e.target.value); }}
            onKeyDown={(e) => { handleKeyDown(idx, e); }}
            onPaste={handlePaste}
            aria-label={`Digit ${idx + 1}`}
            className={`${
              isCompact ? 'w-10 h-11 text-lg' : 'w-12 h-12 text-xl'
            } text-center font-black rounded-2xl bg-white border-2 ${
              digit
                ? 'border-emerald-600 text-emerald-950 shadow-sm'
                : 'border-emerald-900/15 text-gray-900'
            } focus:outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-500/15 transition-all`}
          />
        );
      })}
      {maskable && (
        <button
          type="button"
          onClick={() => { setMasked((m) => !m); }}
          className="ml-1 p-2.5 rounded-xl text-gray-500 hover:text-emerald-800 hover:bg-emerald-50 transition-colors"
          aria-label={masked ? 'Show PIN' : 'Hide PIN'}
          title={masked ? 'Show PIN' : 'Hide PIN'}
        >
          {masked ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      )}
    </div>
  );
}
