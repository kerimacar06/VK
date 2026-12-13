// Android/iOS (native) bildirimleri: expo-notifications + Expo Push Service.
// Web karşılığı: notifications.web.ts (Metro platforma göre otomatik seçer).
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { NotificationPermissionState, PushRegistration } from '../types/models';

const CHANNEL_ID = 'default';

// Uygulama açıkken gelen bildirim de üstte görünsün
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Android 13+: kanal oluşturulmadan izin penceresi çıkmaz ve token alınamaz
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Bildirimler',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#1C1917',
  });
}

async function readExpoToken(): Promise<PushRegistration | null> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return { id: data, platform: 'expo', subscription: { token: data } };
}

export async function getNotificationPermission(): Promise<NotificationPermissionState> {
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status === 'granted') return 'granted';
  if (status === 'denied' && !canAskAgain) return 'denied';
  return 'default';
}

// "Bildirimleri Aç" butonundan çağrılır: izin ister, verilirse bildirim adresini döner
export async function requestPushRegistration(): Promise<PushRegistration | null> {
  await ensureChannel();
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    ({ status } = await Notifications.requestPermissionsAsync());
  }
  if (status !== 'granted') return null;
  return readExpoToken();
}

// Açılışta sessizce: izin zaten verilmişse güncel adresi döner (token değişmiş olabilir)
export async function getCurrentPushRegistration(): Promise<PushRegistration | null> {
  await ensureChannel();
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return null;
  return readExpoToken();
}

function openFromResponse(response: Notifications.NotificationResponse | null): void {
  const url = response?.notification.request.content.data?.url;
  if (typeof url === 'string' && url.startsWith('/')) {
    router.push(url as never);
  }
}

// Bildirime dokununca ilgili mekan/film sayfasını aç (uygulama kapalıyken açıldıysa da)
export function useNotificationTapNavigation(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    let active = true;

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!active || !response) return;
        openFromResponse(response);
        Notifications.clearLastNotificationResponseAsync().catch(() => {});
      })
      .catch(() => {});

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      openFromResponse(response);
      Notifications.clearLastNotificationResponseAsync().catch(() => {});
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [enabled]);
}
