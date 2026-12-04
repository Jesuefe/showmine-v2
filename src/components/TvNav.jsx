import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { startTvNav, refocusSoon, goBack, isTvDevice } from '../services/tvNav';

// Mounts D-pad navigation + the Android back button for TV.
export default function TvNav() {
  const loc = useLocation();
  useEffect(() => startTvNav(), []);
  useEffect(() => refocusSoon(), [loc.pathname]);
  useEffect(() => {
    if (!isTvDevice() || !window.Capacitor?.isNativePlatform?.()) return undefined;
    let handle;
    import('@capacitor/app').then(({ App }) => {
      handle = App.addListener('backButton', () => { if (!goBack()) App.exitApp(); });
    }).catch(() => {});
    return () => { Promise.resolve(handle).then(h => h?.remove?.()).catch(() => {}); };
  }, []);
  return null;
}
