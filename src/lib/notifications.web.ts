// iPhone (ana ekrana eklenmiş PWA) ve tarayıcı bildirimleri: Service Worker + Web Push.
// iOS 16.4+ sadece ana ekrandan açılan web uygulamalarında bildirime izin verir.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { NotificationPermissionState, PushRegistration } from '../types/models';

const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY || '';

function isSupported(): boolean {
  return (
    Boolean(VAPID_PUBLIC_KEY) &&
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

let registrationPromise: Promise<ServiceWorkerRegistration> | null = null;

function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!registrationPromise) {
    registrationPromise = navigator.serviceWorker.register('/sw.js', { scope: '/' });
  }
  return registrationPromise;
}

function base64UrlToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const left = new Uint8Array(a);
  if (left.length !== b.length) return false;
  return left.every((value, i) => value === b[i]);
}

async function subscribe(): Promise<PushRegistration | null> {
  await registerServiceWorker();
  const registration = await navigator.serviceWorker.ready;
  const serverKey = base64UrlToBytes(VAPID_PUBLIC_KEY);

  let subscription = await registration.pushManager.getSubscription();
  // Sunucu anahtarı değiştiyse eski abonelik çalışmaz; yenisini al
  if (subscription && !sameKey(subscription.options.applicationServerKey, serverKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: serverKey,
    });
  }

  const json = subscription.toJSON();
  if (!json.endpoint) return null;
  return { id: json.endpoint, platform: 'web', subscription: json as Record<string, unknown> };
}

export async function getNotificationPermission(): Promise<NotificationPermissionState> {
  if (!isSupported()) return 'unsupported';
  return Notification.permission;
}

// "Bildirimleri Aç" butonundan çağrılır. iOS izni sadece dokunuşla açılan pencerede verir,
// bu yüzden requestPermission'dan önce hiçbir await olmamalı.
export async function requestPushRegistration(): Promise<PushRegistration | null> {
  if (!isSupported()) return null;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;
  return subscribe();
}

// Açılışta sessizce: izin zaten verilmişse güncel aboneliği döner
export async function getCurrentPushRegistration(): Promise<PushRegistration | null> {
  if (!isSupported() || Notification.permission !== 'granted') return null;
  return subscribe();
}

// Service worker'ı kaydet ve bildirime dokunulunca gelen yönlendirme mesajını dinle
export function useNotificationTapNavigation(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !isSupported()) return;
    registerServiceWorker().catch(() => {});

    const onMessage = (event: MessageEvent) => {
      const url = event.data?.type === 'vk-navigate' ? event.data.url : null;
      if (typeof url === 'string' && url.startsWith('/')) {
        router.push(url as never);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [enabled]);
}
