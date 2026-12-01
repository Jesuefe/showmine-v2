export const isNativeApp = () => !!(typeof window !== 'undefined' && (window.Capacitor?.isNativePlatform?.() || window.Android || /w2n/i.test(navigator.userAgent || '')));
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.showminetventertainment.showminetv';

// Old App Store shell (WebToNative) that loads app.showmine.ng: UA contains "w2n/iOS". It is locked to portrait.
export const isIOSShell = () => typeof navigator !== 'undefined' && /w2n\/iOS/i.test(navigator.userAgent || '');
