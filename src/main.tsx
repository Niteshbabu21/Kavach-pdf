import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

/**
 * PWA: register the service worker in production builds so Kavach is
 * installable and works offline after the first load. When a new version
 * is waiting, show a small prompt instead of swapping code silently.
 */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    navigator.serviceWorker
      .register(swUrl)
      .then((registration) => {
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              showUpdatePrompt(registration);
            }
          });
        });
      })
      .catch(() => {
        /* Offline support is an enhancement; the app works without it. */
      });
  });
}

function showUpdatePrompt(registration: ServiceWorkerRegistration) {
  if (document.getElementById('kavach-update-prompt')) return;
  const bar = document.createElement('div');
  bar.id = 'kavach-update-prompt';
  bar.setAttribute('role', 'status');
  bar.style.cssText =
    'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:90;' +
    'display:flex;align-items:center;gap:14px;padding:12px 18px;border-radius:999px;' +
    'background:rgba(8,12,22,.94);border:1px solid rgba(52,211,153,.45);color:#f4f6fb;' +
    'font:600 14px system-ui,sans-serif;box-shadow:0 24px 64px rgba(0,0,0,.5)';
  const text = document.createElement('span');
  text.textContent = 'A new version of Kavach is ready.';
  const refresh = document.createElement('button');
  refresh.textContent = 'Refresh';
  refresh.style.cssText =
    'border:0;border-radius:999px;padding:7px 16px;background:#10b981;color:#04150e;' +
    'font:800 14px system-ui,sans-serif;cursor:pointer';
  refresh.onclick = () => {
    registration.waiting?.postMessage('SKIP_WAITING');
    window.location.reload();
  };
  const dismiss = document.createElement('button');
  dismiss.textContent = 'Later';
  dismiss.style.cssText =
    'border:0;background:transparent;color:#9aa4b2;font:700 14px system-ui,sans-serif;cursor:pointer';
  dismiss.onclick = () => bar.remove();
  bar.append(text, refresh, dismiss);
  document.body.appendChild(bar);
}
