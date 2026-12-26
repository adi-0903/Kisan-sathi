import { AlertTriangle, Compass, Home, RefreshCw, ArrowLeft } from 'lucide-react';

interface ErrorPageProps {
  mode?: '404' | 'error';
  referenceId?: string;
  onReset?: () => void;
}

export function ErrorPage({ mode = '404', referenceId, onReset }: ErrorPageProps) {
  const isNotFound = mode === '404';

  const handleGoHome = () => {
    if (onReset) onReset();
    window.location.assign('/');
  };

  const handleGoBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      handleGoHome();
    }
  };

  const handleReload = () => {
    if (onReset) onReset();
    window.location.reload();
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7FAF3] dark:bg-[#101410] text-[#181D18] dark:text-[#E0E4DC] p-6 text-center">
      <div className="w-full max-w-sm bg-white dark:bg-[#1C211C] border border-[#BFC9BD]/70 dark:border-[#404940] rounded-3xl p-7 shadow-sm space-y-5">
        <div
          className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center ${
            isNotFound
              ? 'bg-[#236B38]/12 dark:bg-[#8ED799]/15 text-[#005223] dark:text-[#8ED799]'
              : 'bg-[#FEB64D]/20 dark:bg-[#FEB64D]/15 text-[#835400] dark:text-[#FEB64D]'
          }`}
        >
          {isNotFound ? <Compass size={32} aria-hidden="true" /> : <AlertTriangle size={32} aria-hidden="true" />}
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#005223] dark:text-[#8ED799]">
            {isNotFound ? 'Page Not Found' : 'Unexpected Error'}
          </p>
          <h1 className="font-display text-2xl tracking-tight">
            {isNotFound ? 'We couldn’t find that page' : 'Something went wrong'}
          </h1>
          <p className="text-sm text-[#404940] dark:text-[#BFC9BD] leading-relaxed">
            {isNotFound
              ? 'The link may be outdated or mistyped. Let’s take you back to Kisan Saathi.'
              : 'Please try reloading the app. Our team has been notified so we can fix it.'}
          </p>
        </div>

        {referenceId && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F1F5ED] dark:bg-[#272B26] border border-[#BFC9BD]/60 dark:border-[#404940] text-xs font-mono text-[#404940] dark:text-[#BFC9BD]">
            <span>Reference:</span>
            <strong className="text-[#181D18] dark:text-[#E0E4DC]">{referenceId}</strong>
          </div>
        )}

        <div className="flex flex-col gap-2.5 pt-1">
          {isNotFound ? (
            <button
              type="button"
              onClick={handleGoHome}
              className="w-full min-h-[46px] rounded-full bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
            >
              <Home size={18} aria-hidden="true" />
              <span>Go to Home</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleReload}
              className="w-full min-h-[46px] rounded-full bg-[#005223] hover:bg-[#003916] dark:bg-[#8ED799] dark:text-[#003916] text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
            >
              <RefreshCw size={18} aria-hidden="true" />
              <span>Reload App</span>
            </button>
          )}

          <button
            type="button"
            onClick={isNotFound ? handleGoBack : handleGoHome}
            className="w-full min-h-[44px] rounded-full bg-[#F1F5ED] hover:bg-[#E4ECE0] dark:bg-[#272B26] dark:hover:bg-[#313630] text-[#181D18] dark:text-[#E0E4DC] text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
          >
            {isNotFound ? <ArrowLeft size={16} aria-hidden="true" /> : <Home size={16} aria-hidden="true" />}
            <span>{isNotFound ? 'Go Back' : 'Go to Home'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
