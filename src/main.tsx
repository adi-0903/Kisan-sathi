import { Sentry } from './lib/sentry';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

function SentryFallback() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F4F6F0] text-[#1C2B1E] p-6 text-center">
      <h1 className="text-xl font-bold mb-2">Something went wrong</h1>
      <p className="text-sm text-gray-600 mb-6 max-w-xs">
        An unexpected error occurred. Our team has been notified automatically.
      </p>
      <button
        type="button"
        onClick={() => { window.location.reload(); }}
        className="px-6 py-3 rounded-full bg-[#2D7A3A] text-white font-semibold shadow-md active:scale-95 transition-transform"
      >
        Reload App
      </button>
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <Sentry.ErrorBoundary fallback={<SentryFallback />}>
        <App />
      </Sentry.ErrorBoundary>
    </StrictMode>,
  );
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      console.log('SW registered: ', registration);
    }).catch((registrationError: unknown) => {
      console.log('SW registration failed: ', registrationError);
    });
  });
}

interface BeforeInstallWindow extends Window {
  deferredPrompt?: Event | null;
}

window.addEventListener('beforeinstallprompt', (e) => {
  // Prevent Chrome 67 and earlier from automatically showing the prompt
  e.preventDefault();
  // Stash the event so it can be triggered later.
  (window as BeforeInstallWindow).deferredPrompt = e;
  // Dispatch custom event to notify any components listening
  window.dispatchEvent(new CustomEvent('pwa-installable'));
});
