import { PushNotifications } from '@capacitor/push-notifications';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

// Push needs a google-services.json that matches the app's package name.
// CI sets VITE_ENABLE_PUSH=true only when one is supplied; otherwise
// calling register() would crash the native app (Firebase not initialised).
const PUSH_ENABLED = import.meta.env.VITE_ENABLE_PUSH === 'true';

// Native builds from CI run 45 onward (versionCode >= 2045) ship Firebase, so
// live-updated JS can turn push on there without crashing older installs.
const PUSH_MIN_BUILD = 2045;
async function pushSupported() {
  if (PUSH_ENABLED) return true;
  if (!Capacitor.isNativePlatform()) return false;
  try { const i = await App.getInfo(); return parseInt(i.build, 10) >= PUSH_MIN_BUILD; } catch { return false; }
}

export async function initPushNotifications(userId) {
  if (!(await pushSupported())) return;
  try {
    const permission = await PushNotifications.requestPermissions();
    if (permission.receive !== 'granted') return;

    await PushNotifications.register();

    // Get FCM token and send to server
    await PushNotifications.addListener('registration', async (token) => {
      console.log('FCM Token:', token.value);
      try {
        await fetch('https://v2.showmine.ng/api/v2/notifications.php?action=register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Auth-Token': localStorage.getItem('showmine_token') || '' },
          credentials: 'include',
          body: JSON.stringify({ token: token.value, user_id: userId }),
        });
      } catch (e) {}
    });

    // Handle foreground notifications
    await PushNotifications.addListener('pushNotificationReceived', (notification) => {
      console.log('Notification received:', notification);
    });

    // Handle notification tap
    await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const data = action.notification.data;
      if (data?.url) {
        window.location.href = data.url;
      }
    });

  } catch (e) {
    console.log('Push notifications not available:', e);
  }
}