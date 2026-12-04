import { useEffect, useRef, useState, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import client from '../api/client';
import { useAuth } from '../context/AuthContext';

const KEY = 'sm_google_poll';
const API = 'https://v2.showmine.ng/api/v2/google.php';
const rand = () => { const a = new Uint8Array(32); crypto.getRandomValues(a); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); };

// Google sign-in / sign-up. The browser does the Google part; this page polls
// the server with a secret id until the sign-in finishes, so it works the same
// inside the app and on the web. onNew(profile, poll) fires for first-time Google users.
export default function useGoogle({ onSignedIn, onNew }) {
  const { completeLogin } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const timer = useRef(null);
  const cb = useRef({ onSignedIn, onNew });
  cb.current = { onSignedIn, onNew };

  useEffect(() => { client.get('/google.php?action=config').then(r => setEnabled(!!r.data?.enabled)).catch(() => {}); }, []);

  const stop = useCallback(() => { clearTimeout(timer.current); timer.current = null; }, []);

  const poll = useCallback((id, until) => {
    stop();
    const tick = async () => {
      if (Date.now() > until) { setBusy(false); localStorage.removeItem(KEY); return; }
      try {
        const r = (await client.get('/google.php', { params: { action: 'poll', poll: id } })).data;
        if (r.ok && r.status === 'ok') { localStorage.removeItem(KEY); setBusy(false); completeLogin(r.token, r.user); cb.current.onSignedIn?.(r.user); return; }
        if (r.ok && r.status === 'new') { localStorage.removeItem(KEY); setBusy(false); localStorage.setItem('sm_google_new', JSON.stringify({ id, profile: { email: r.email, name: r.name }, until: Date.now() + 20 * 60 * 1000 })); cb.current.onNew?.({ email: r.email, name: r.name }, id); return; }
        if (!r.ok) { localStorage.removeItem(KEY); setBusy(false); return; }
      } catch { /* keep trying */ }
      timer.current = setTimeout(tick, 2000);
    };
    tick();
  }, [completeLogin, stop]);

  // Resume if the page reloaded (or the app came back) mid-flow
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && Date.now() < s.until) { setBusy(true); poll(s.id, s.until); }
    } catch { /* ignore */ }
    const onVis = () => { if (document.visibilityState === 'visible' && localStorage.getItem(KEY)) { try { const s = JSON.parse(localStorage.getItem(KEY)); setBusy(true); poll(s.id, s.until); } catch { /* ignore */ } } };
    document.addEventListener('visibilitychange', onVis);
    // Android freezes the page while the browser is in front; wake the poll the moment the app is active again
    const wake = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && Date.now() < s.until) { setBusy(true); poll(s.id, s.until); } } catch { /* ignore */ } };
    const subs = [];
    if (Capacitor.isNativePlatform()) {
      App.addListener('appStateChange', ({ isActive }) => { if (isActive) wake(); }).then(h => subs.push(h)).catch(() => {});
      App.addListener('resume', wake).then(h => subs.push(h)).catch(() => {});
      App.addListener('appUrlOpen', wake).then(h => subs.push(h)).catch(() => {});
    }
    window.addEventListener('focus', wake);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', wake); subs.forEach(h => h.remove && h.remove()); };
  }, [poll, stop]);

  const start = async () => {
    setError('');
    const id = rand();
    const until = Date.now() + 5 * 60 * 1000;
    localStorage.setItem(KEY, JSON.stringify({ id, until }));
    setBusy(true);
    let pkg = '';
    if (Capacitor.isNativePlatform()) { try { pkg = (await App.getInfo()).id || ''; } catch { /* ignore */ } }
    const url = `${API}?action=start&poll=${id}` + (pkg ? `&pkg=${encodeURIComponent(pkg)}` : '');
    if (Capacitor.isNativePlatform()) { window.location.href = url; } // the app hands it to the phone's browser
    else { const w = window.open(url, '_blank'); if (!w) window.location.href = url; }
    poll(id, until);
  };

  const cancel = () => { stop(); localStorage.removeItem(KEY); setBusy(false); };
  return { enabled, busy, error, start, cancel };
}
