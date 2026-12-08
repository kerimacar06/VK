import Constants from 'expo-constants';
import { Platform } from 'react-native';

type NotificationsModule = typeof import('expo-notifications');

let cachedModule: NotificationsModule | null | undefined = undefined;
let handlerConfigured = false;

function getNotificationsModule(): NotificationsModule | null {
  if (Platform.OS === 'web') return null;
  if (cachedModule !== undefined) return cachedModule;
  try {
    // Lazy require: prevents Android Expo Go top-level ApplicationModule crash
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as NotificationsModule;
    if (!handlerConfigured && mod?.setNotificationHandler) {
      mod.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
      handlerConfigured = true;
    }
    cachedModule = mod;
    return mod;
  } catch {
    cachedModule = null;
    return null;
  }
}

export async function registerForPushNotifications(): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
    } catch {
      // Ignore web notification errors
    }
    return null;
  }

  const Notifications = getNotificationsModule();
  if (!Notifications) return null;

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('vk-default', {
        name: 'VK Bildirimleri',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ||
      Constants?.easConfig?.projectId;

    const tokenRes = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    return tokenRes.data || null;
  } catch {
    return null;
  }
}

export async function showLocalNotification(title: string, body: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(title, { body });
      }
    } catch {
      // Ignore web errors
    }
    return;
  }

  const Notifications = getNotificationsModule();
  if (!Notifications) return;

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
      },
      trigger: null,
    });
  } catch {
    // Ignore local notification errors
  }
}

export async function sendTestNotification(
  partnerName: string
): Promise<{ ok: boolean; message: string }> {
  if (Platform.OS === 'web') {
    try {
      if (typeof Notification === 'undefined') {
        return { ok: false, message: 'Bu tarayıcı bildirimleri desteklemiyor.' };
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        return { ok: false, message: 'Tarayıcı bildirim izni verilmedi.' };
      }
      new Notification('VK · Yeni Date Önerisi', {
        body: `${partnerName} yeni bir yer ekledi: Moda Sahil Kahvecisi`,
      });
      return { ok: true, message: 'Test bildirimi gönderildi.' };
    } catch {
      return { ok: false, message: 'Web bildirimi gönderilemedi.' };
    }
  }

  const Notifications = getNotificationsModule();
  if (!Notifications) {
    return {
      ok: false,
      message:
        'Expo Go bu Android sürümünde bildirim modülünü kısıtlıyor. Gerçek bildirimler APK kurulduğunda otomatik çalışacak.',
    };
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('vk-default', {
        name: 'VK Bildirimleri',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return {
        ok: false,
        message:
          'Bildirim izni kapalı. Telefon ayarlarından Expo Go / VK bildirimlerine izin verin.',
      };
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'VK · Yeni Date Önerisi',
        body: `${partnerName} yeni bir yer ekledi: Moda Sahil Kahvecisi`,
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
      },
    });

    return {
      ok: true,
      message: 'Test bildirimi 2 saniye içinde telefonuna düşecek.',
    };
  } catch (err: any) {
    return {
      ok: false,
      message:
        err?.message ||
        'Expo Go içinde bildirim gönderilemedi; APK sürümünde normal çalışacaktır.',
    };
  }
}

export async function sendExpoPushNotification(
  expoPushToken: string,
  title: string,
  body: string
): Promise<void> {
  if (!expoPushToken) return;
  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: expoPushToken,
        sound: 'default',
        title,
        body,
      }),
    });
  } catch {
    // Silent fail on network error
  }
}
