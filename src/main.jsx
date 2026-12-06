import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { installFeel } from './utils/feel';
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import './index.css';
import App from './App';

installFeel();
// Diagnostics: report app start + uncaught JS errors (helps find black-screen causes)
try {
  const send = (o) => fetch('https://v2.showmine.ng/api/v2/playerlog.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...o, v: '2.0.19', ua: navigator.userAgent.slice(0, 90) }), keepalive: true }).catch(() => {});
  send({ t: 'app_start', path: location.pathname });
  window.addEventListener('error', (e) => send({ t: 'js_error', msg: String(e.message).slice(0, 300), src: String(e.filename || '').slice(-60), line: e.lineno, col: e.colno, path: location.pathname }));
  window.addEventListener('unhandledrejection', (e) => send({ t: 'js_reject', msg: String((e.reason && (e.reason.stack || e.reason.message)) || e.reason).slice(0, 400), path: location.pathname }));
} catch { /* ignore */ }

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Tell the live-update plugin this bundle started fine. If a downloaded
// update never reaches this line, the app rolls back to the last good bundle.
if (Capacitor.isNativePlatform()) {
  CapacitorUpdater.notifyAppReady().catch(() => {});
}
