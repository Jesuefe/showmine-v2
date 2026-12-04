import client from '../api/client';
import { adsAllowed, markAdShown, tryStartIo, tryAdMob, nativeStartIoAvailable, nativeAdMobAvailable } from './admob';

// Server-driven ad waterfall. Admin decides which networks run and in what order
// (admin → Ad Networks); the app just follows the list, so adding a network never needs an app update.
const FALLBACK = [{ id: 0, type: 'house', config: {}, timeout_ms: 3000 }, { id: 0, type: 'startio', config: {}, timeout_ms: 6000 }, { id: 0, type: 'admob', config: {}, timeout_ms: 6000 }];
const cache = {};

async function getNetworks(kind) {
  const c = cache[kind];
  if (c && Date.now() - c.t < 5 * 60 * 1000) return c.list;
  try {
    const r = (await client.get('/ad_waterfall.php', { params: { kind }, timeout: 4000 })).data;
    if (r.ok && Array.isArray(r.networks)) { cache[kind] = { t: Date.now(), list: r.networks }; return r.networks; }
  } catch { /* use fallback */ }
  return c ? c.list : FALLBACK;
}

const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

// kind: 'preroll' | 'midroll'. playVideo(ad) plays one of our own-format video ads and resolves true if it played.
// Resolves true if some network showed an ad, false if none had one (playback then simply continues).
export async function runAdBreak(kind, playVideo) {
  if (!adsAllowed(kind)) return false;
  const nets = await getNetworks(kind);
  for (const n of nets) {
    try {
      let shown = false;
      if (n.type === 'house') {
        const r = await withTimeout(client.get('/ads.php', { params: { action: 'get' }, timeout: n.timeout_ms || 3000 }), (n.timeout_ms || 3000) + 500);
        const ad = r && r.data && r.data.ad;
        if (ad) shown = await playVideo({ ...ad, source: 'house' });
      } else if (n.type === 'vast') {
        const r = await withTimeout(client.get('/vast.php', { params: { network: n.id }, timeout: n.timeout_ms || 5000 }), (n.timeout_ms || 5000) + 500);
        const ad = r && r.data && r.data.ad;
        if (ad) shown = await playVideo({ ...ad, source: 'vast', max_length: 15, skippable: false });
      } else if (n.type === 'startio') {
        if (nativeStartIoAvailable()) shown = await tryStartIo();
      } else if (n.type === 'admob') {
        if (nativeAdMobAvailable()) shown = await tryAdMob(n.config && n.config.ad_unit);
      }
      if (shown) { markAdShown(); return true; }
    } catch { /* try the next network */ }
  }
  return false;
}
