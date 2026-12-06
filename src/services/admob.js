import { AdMob, InterstitialAdPluginEvents } from '@capacitor-community/admob';
import { Capacitor, registerPlugin } from '@capacitor/core';

const StartIo = registerPlugin('StartIo');
let startioOn = false;
let dbgBuild = false; // true in the side-by-side .test apps: show why an ad did not appear
function debugToast(msg) {
  try {
    const d = document.createElement('div');
    d.textContent = msg;
    d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:90px;z-index:99999;background:#222;color:#fff;padding:10px 14px;border-radius:10px;font:13px sans-serif;border:1px solid #e50914';
    document.body.appendChild(d); setTimeout(() => d.remove(), 6000);
  } catch (e) { /* ignore */ }
}
let blocked = false; // Kids profiles: no ads at all
export function setAdsBlocked(v) { blocked = !!v; }

// ---- Ad policy: who sees ads, and how often ----------------------------------
// No ads for: Kids mode, accounts under 18, paid plans without ads.
// Frequency: at most one ad every MIN_GAP, at most MAX_PER_DAY, none in the first
// minute of a session, and a failed/late ad never blocks playback.
const MIN_GAP_MS = 8 * 60 * 1000;
const MAX_PER_DAY = 10;
const SESSION_GRACE_MS = 60 * 1000;
const SESSION_START = Date.now();
let adUser = null;
export function setAdUser(u) { adUser = u || null; }
function today() { return new Date().toISOString().slice(0, 10); }
function readState() {
  try { const s = JSON.parse(localStorage.getItem('sm_ad_state') || '{}'); return s.day === today() ? s : { day: today(), n: 0, last: s.last || 0 }; } catch (e) { return { day: today(), n: 0, last: 0 }; }
}
function noteShown() {
  try { const s = readState(); s.n += 1; s.last = Date.now(); localStorage.setItem('sm_ad_state', JSON.stringify(s)); } catch (e) { /* ignore */ }
}
export function adsDenyReason(kind) {
  if (blocked) return 'Kids mode';
  if (adUser && adUser.is_minor) return 'account under 18';
  if (adUser && adUser.sub && adUser.sub.has_ads === false) return 'plan has no ads';
  const s = readState();
  if (s.n >= MAX_PER_DAY) return 'daily limit reached';
  if (s.last && Date.now() - s.last < MIN_GAP_MS) return 'less than 8 min since last ad';
  if (kind === 'preroll' && Date.now() - SESSION_START < SESSION_GRACE_MS) return 'first minute after opening';
  return 'unknown';
}
export function adsAllowed(kind) {
  if (blocked) return false;
  if (adUser) {
    if (adUser.is_minor) return false;
    if (adUser.sub && adUser.sub.has_ads === false) return false;
  }
  if (kind === 'preroll') return true; // pre-roll is mandatory before every movie (no grace period, gap or daily cap)
  const s = readState();
  if (s.n >= MAX_PER_DAY) return false;
  if (s.last && Date.now() - s.last < MIN_GAP_MS) return false;
  return true;
}

// AdMob only works inside a real Capacitor app (Android). The old iPhone shell is a plain web view: never wait on an ad there.
const NATIVE = () => { try { return Capacitor.isNativePlatform(); } catch (e) { return false; } };

const INTERSTITIAL_ID = 'ca-app-pub-1838174422371783/5805348252'; // Production ID

let initialized = false;
let interstitialReady = false;
let retryCount = 0;
const MAX_RETRIES = 3;

export async function initAdMob() {
  if (!NATIVE()) return;
  try { const r = await StartIo.init({ appId: '211528324' }); startioOn = !!(r && r.ok); dbgBuild = !!(r && r.dbg); } catch (e) { startioOn = false; debugToast('Start.io init failed: ' + (e && e.message)); }
  try {
    await AdMob.initialize({
      requestTrackingAuthorization: true,
    });
    initialized = true;
    await prepareInterstitial();
  } catch (e) {
    // Not available in browser — silently skip
  }
}

export async function prepareInterstitial() {
  if (!initialized) return;
  try {
    await AdMob.prepareInterstitial({ adId: INTERSTITIAL_ID });
    interstitialReady = true;
    retryCount = 0;
  } catch (e) {
    interstitialReady = false;
    // Retry with backoff
    if (retryCount < MAX_RETRIES) {
      retryCount++;
      setTimeout(() => prepareInterstitial(), retryCount * 3000);
    }
  }
}

export async function showInterstitial(callback, kind = 'preroll') {
  if (!NATIVE()) { if (callback) callback(); return; }
  if (!adsAllowed(kind)) { if (dbgBuild) debugToast('Ad skipped by rules: ' + adsDenyReason(kind)); if (callback) callback(); return; }
  if (startioOn) {
    try {
      // give Start.io a few seconds to load its ad
      let st = null;
      for (let i = 0; i < 8; i++) { st = await StartIo.isReady(); if (st && st.ready) break; await new Promise(r => setTimeout(r, 500)); }
      if (st && st.dbg && !st.ready) debugToast('Start.io: no ad (' + (st.error || 'still loading / no fill') + ')');
      const r = await StartIo.show();
      if (r && r.shown) { noteShown(); if (callback) callback(); return; }
    } catch (e) { /* fall back to AdMob */ }
  }
  if (!initialized || !interstitialReady) {
    // Try to prepare and wait briefly
    await prepareInterstitial();
    await new Promise(r => setTimeout(r, 2000));
    if (!interstitialReady) {
      if (callback) callback();
      return;
    }
  }
  try {
    const dismissListener = await AdMob.addListener(InterstitialAdPluginEvents.Dismissed, async () => {
      dismissListener.remove();
      interstitialReady = false;
      if (callback) callback();
      await prepareInterstitial();
    });
    const failListener = await AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, async () => {
      failListener.remove();
      interstitialReady = false;
      if (callback) callback();
    });
    noteShown();
    await AdMob.showInterstitial();
  } catch (e) {
    if (callback) callback();
  }
}

export function isAdMobAvailable() {
  return NATIVE() && (initialized || startioOn);
}
// ---- Building blocks for the server-driven ad waterfall (see adNetworks.js) ----
export function markAdShown() { noteShown(); }
export function nativeStartIoAvailable() { return NATIVE() && startioOn; }
export function nativeAdMobAvailable() { return NATIVE() && initialized; }

// Each returns true only if an ad was actually shown (and has been closed).
export async function tryStartIo() {
  if (!NATIVE() || !startioOn) return false;
  try {
    let st = null;
    for (let i = 0; i < 12; i++) { st = await StartIo.isReady(); if (st && st.ready) break; await new Promise(r => setTimeout(r, 500)); }
    if (st && st.dbg && !st.ready) debugToast('Start.io: no ad (' + (st.error || 'still loading / no fill') + ')');
    const r = await StartIo.show();
    try { fetch('https://v2.showmine.ng/api/v2/playerlog.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: 'startio', ready: !!(st && st.ready), inited: st && st.inited, error: st && st.error, shown: !!(r && r.shown), v: '2.0.23' }), keepalive: true }).catch(() => {}); } catch (e2) { /* ignore */ }
    return !!(r && r.shown);
  } catch (e) { return false; }
}

export async function tryAdMob(adUnit) {
  if (!NATIVE() || !initialized) return false;
  try {
    if (!interstitialReady) { await prepareInterstitial(); await new Promise(r => setTimeout(r, 1500)); }
    if (!interstitialReady) return false;
    return await new Promise(async (resolve) => {
      const done = (v) => { try { dismiss && dismiss.remove(); fail && fail.remove(); } catch (e) { /* ignore */ } interstitialReady = false; prepareInterstitial(); resolve(v); };
      let dismiss, fail;
      dismiss = await AdMob.addListener(InterstitialAdPluginEvents.Dismissed, () => done(true));
      fail = await AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, () => done(false));
      try { await AdMob.showInterstitial(); } catch (e) { done(false); }
    });
  } catch (e) { return false; }
}
