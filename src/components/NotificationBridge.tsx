import { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { getCurrentPushRegistration, useNotificationTapNavigation } from '../lib/notifications';

// Ekranda bir şey çizmez:
// - Bildirime dokununca ilgili sayfayı açar
// - Bildirimler daha önce açıldıysa, her açılışta bildirim adresini sessizce yeniler
//   (Android token'ı veya iPhone aboneliği zamanla değişebilir)
export function NotificationBridge() {
  const { ready, syncStatus, settings, registerPushDevice } = useApp();
  const refreshedRef = useRef(false);
  const owner = settings.notificationOwner;

  useNotificationTapNavigation(ready);

  useEffect(() => {
    if (!ready || !owner || syncStatus !== 'connected' || refreshedRef.current) return;
    refreshedRef.current = true;
    getCurrentPushRegistration()
      .then((registration) => (registration ? registerPushDevice(registration, owner) : undefined))
      .catch(() => {
        // Sessiz yenileme; bir sonraki açılışta tekrar denenir
        refreshedRef.current = false;
      });
  }, [ready, owner, syncStatus, registerPushDevice]);

  return null;
}
