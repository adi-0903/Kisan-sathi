import { Sentry } from './lib/sentry';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorPage } from './screens/ErrorPage';
import './index.css';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <Sentry.ErrorBoundary
        fallback={({ eventId, resetError }) => (
          <ErrorPage mode="error" referenceId={eventId || undefined} onReset={resetError} />
        )}
      >
        <App />
      </Sentry.ErrorBoundary>
    </StrictMode>,
  );
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      if (import.meta.env.DEV) {
        console.log('SW registered: ', registration);
      }
    }).catch((registrationError: unknown) => {
      if (import.meta.env.DEV) {
        console.warn('SW registration failed: ', registrationError);
      }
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
