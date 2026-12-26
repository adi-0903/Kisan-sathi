import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CornerLeaves, GoldenWaveDivider, HillsTractorFooter, KisanEmblem } from './AuthIllustrations';
import { LanguagePill } from './AuthInputs';

interface AuthLayoutProps {
  children: React.ReactNode;
  onBack?: () => void;
  compactHeader?: boolean;
  showTagline?: boolean;
  backgroundImage?: string;
}

export function AuthLayout({
  children,
  onBack,
  compactHeader = false,
  showTagline = true,
  backgroundImage,
}: AuthLayoutProps) {
  const { t } = useTranslation();

  if (backgroundImage) {
    return (
      <div className="h-[100dvh] w-full flex flex-col bg-[#F9F6EC] text-gray-900 relative overflow-hidden">
        {/* Full-bleed illustrated auth background */}
        <img
          src={backgroundImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
        />

        {/* Top Emerald Header Region (centered vertically inside wave band) */}
        <header className="relative z-10 shrink-0 px-5 pt-2 pb-1 min-h-[112px] h-[16%] max-h-[150px] flex flex-col justify-center">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="p-1.5 -ml-1 rounded-full bg-black/20 hover:bg-black/35 border border-white/20 text-white transition-colors shrink-0 backdrop-blur-xs"
                  aria-label="Go back"
                >
                  <ChevronLeft size={18} />
                </button>
              )}
              <KisanEmblem size={58} />
              <div className="leading-none">
                <div className="text-[26px] font-extrabold tracking-tight text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.4)]">
                  Kisan
                </div>
                <div className="text-[26px] font-extrabold tracking-tight text-amber-400 -mt-0.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.4)]">
                  Saathi
                </div>
              </div>
            </div>

            <LanguagePill className="shrink-0" />
          </div>

          {showTagline && (
            <p className="mt-2 text-center text-xs font-medium tracking-wide text-emerald-50/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
              {t('auth_tagline', 'Har Kisan Ka Smart Saathi')}
            </p>
          )}
        </header>

        {/* Warm Cream Center Form Region (fits cleanly above the bottom hills & tractor without clipping) */}
        <main className="relative z-10 flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 py-2 flex flex-col">
          {children}
        </main>

        {/* Reserved Bottom Landscape Spacer so the hills & tractor stay visible */}
        <div
          className={`relative z-0 shrink-0 pointer-events-none ${
            compactHeader ? 'h-[7%] min-h-[48px]' : 'h-[11%] min-h-[72px]'
          }`}
        />
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#FCFDF8] dark:bg-[#0B1712] text-gray-900 dark:text-gray-100 relative overflow-hidden">
      {/* Deep Emerald Curved Hero Header */}
      <header
        className={`relative shrink-0 bg-gradient-to-br from-[#0D5738] via-[#063A24] to-[#031F13] text-white ${
          compactHeader ? 'pt-3.5 pb-2.5' : 'pt-4 pb-3'
        } overflow-hidden`}
      >
        {/* Subtle dot grid texture */}
        <div
          className="absolute inset-0 opacity-[0.08] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        />
        {/* Warm sunrise radial glow */}
        <div className="absolute -top-12 -right-8 w-40 h-40 rounded-full bg-amber-300/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-10 left-8 w-32 h-32 rounded-full bg-emerald-400/20 blur-2xl pointer-events-none" />

        {/* Corner leaf artwork */}
        <CornerLeaves side="right" className="absolute bottom-0 right-0 w-16 h-12 opacity-90" />
        {compactHeader && (
          <CornerLeaves side="left" className="absolute bottom-0 left-0 w-14 h-11 opacity-80" />
        )}

        <div className="relative z-10 px-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="p-1.5 -ml-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors shrink-0"
                  aria-label="Go back"
                >
                  <ChevronLeft size={18} />
                </button>
              )}
              <KisanEmblem size={compactHeader ? 42 : 50} />
              <div className="leading-none">
                <div className={`${compactHeader ? 'text-lg' : 'text-xl'} font-extrabold tracking-tight text-white`}>
                  Kisan
                </div>
                <div className={`${compactHeader ? 'text-lg' : 'text-xl'} font-extrabold tracking-tight text-amber-400 -mt-0.5`}>
                  Saathi
                </div>
              </div>
            </div>

            <LanguagePill className="shrink-0" />
          </div>

          {showTagline && (
            <p className="mt-1.5 text-center text-[11px] font-medium tracking-wide text-emerald-100/85">
              {t('auth_tagline', 'Har Kisan Ka Smart Saathi')}
            </p>
          )}
        </div>
      </header>

      {/* Signature Gold + Cream Wave Divider */}
      <div className="bg-[#031F13] shrink-0">
        <GoldenWaveDivider />
      </div>

      {/* Main Content — fits inside viewport; scrolls only if a step expands on tiny screens */}
      <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar relative z-10 px-4 pt-1 pb-2 flex flex-col">
        {children}
      </main>

      {/* Scenic Rolling Hills + Tractor Footer */}
      <HillsTractorFooter compact={compactHeader} className="shrink-0" />
    </div>
  );
}
