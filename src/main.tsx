import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import './index.css';
import { errorLogger } from './services/errorLogger.ts';

if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    errorLogger.captureError({
      severity: 'error',
      source: 'window-error',
      error: event.error ?? event.message,
      message: 'Erreur d’exécution interceptée côté navigateur.',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    errorLogger.captureError({
      severity: 'error',
      source: 'unhandled-rejection',
      error: event.reason,
      message: 'Requête asynchrone interrompue de manière inattendue.',
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
