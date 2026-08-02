import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { apiFetch } from '@/api/client';

/**
 * Roadmap V2 A12/1.2 — device push-token registration (Expo Push
 * service, per the founder's Phase 0 vendor decision). Mounted from the
 * same "whole authed+onboarded session" scope app/(tabs)/_layout.tsx
 * already established for the notifications fetch and realtime socket
 * connect (Roadmap V2 A4/B12) — registers once per session start, silent
 * no-op on failure (a user declining the permission prompt, or running in
 * a simulator with no push capability, must never block anything else in
 * the app from working).
 */
export async function registerForPushNotificationsAsync(): Promise<void> {
  // Expo's own documented guidance: push tokens are unreliable/unavailable
  // on simulators/emulators — skip rather than surface a confusing error.
  if (!Device.isDevice) return;

  try {
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      status = requested.status;
    }
    if (status !== 'granted') return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    // Set once the founder runs `eas init` (or configures an existing
    // EAS project's id) — see extra.eas.projectId. Without it, Expo's own
    // getExpoPushTokenAsync call throws; caught below as a silent no-op,
    // same convention as every other unconfigured-vendor path this
    // roadmap added (Sentry, Twilio, SendGrid, object storage).
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as
      | string
      | undefined;
    if (!projectId) return;

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await apiFetch<void>('/me/push-token', { method: 'POST', body: { token } });
  } catch {
    // Silent no-op — see header comment. A failed registration is never
    // worth interrupting the user's session over; the notification
    // pipeline's other channels (in-app, Telegram) still work regardless.
  }
}
