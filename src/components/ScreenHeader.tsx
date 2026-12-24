import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  sticky?: boolean;
  className?: string;
}

/**
 * Shared Stitch Design System sticky header for Kisan Saathi screens.
 * Uses Alata display headings, #F7FAF3/#101410 surfaces, crisp 1px #BFC9BD/#404940 borders,
 * and 44x44 accessible back button touch targets.
 */
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  rightSlot,
  sticky = true,
  className = '',
}: ScreenHeaderProps) {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      navigate(-1);
    }
  };

  return (
    <header
      className={`${
        sticky ? 'sticky top-0 z-30' : ''
      } bg-[#F7FAF3]/95 dark:bg-[#101410]/95 backdrop-blur-md border-b border-[#BFC9BD]/70 dark:border-[#404940] px-4 py-3 pt-safe flex items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="w-11 h-11 rounded-full bg-[#F1F5ED] dark:bg-[#1C211C] border border-[#BFC9BD]/80 dark:border-[#404940] text-[#181D18] dark:text-[#E0E4DC] flex items-center justify-center shrink-0 hover:bg-[#ECEFE7] dark:hover:bg-[#272B26] active:scale-95 transition-all"
        >
          <ChevronLeft size={20} strokeWidth={2.2} />
        </button>
        <div className="min-w-0">
          <h1 className="font-display text-lg leading-tight text-[#181D18] dark:text-[#E0E4DC] truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs text-[#404940] dark:text-[#BFC9BD] truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
    </header>
  );
}
