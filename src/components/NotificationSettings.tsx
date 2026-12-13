import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { showAlert } from '../lib/feedback';
import { getNotificationPermission, requestPushRegistration } from '../lib/notifications';
import { colors, radius } from '../theme/tokens';
import { NotificationPermissionState, PARTNERS } from '../types/models';
import { AppIcon } from './Icon';
import { PrimaryButton } from './ui';

// Günler → + Gün Ekle penceresindeki "Bildirimler" bölümü.
// Bildirimler, ana sayfadaki kullanıcı seçicide kim seçiliyse onun adına açılır.
export function NotificationSettings() {
  const { settings, updateSettings, registerPushDevice } = useApp();
  const [permission, setPermission] = useState<NotificationPermissionState | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshPermission = useCallback(() => {
    getNotificationPermission()
      .then(setPermission)
      .catch(() => setPermission('unsupported'));
  }, []);

  useEffect(() => {
    refreshPermission();
  }, [refreshPermission]);

  const owner = settings.notificationOwner;
  const activeUser = settings.activeUser;
  const isOn = permission === 'granted' && Boolean(owner);
  const needsOwnerSwitch = isOn && owner !== activeUser;

  const handleEnable = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // iPhone'da izin penceresi sadece dokunuşun hemen ardından açılabilir:
      // requestPushRegistration'dan önce başka bir await olmamalı
      const registration = await requestPushRegistration();
      if (!registration) {
        refreshPermission();
        showAlert(
          'İzin Verilmedi',
          'Bildirim alabilmek için izin vermen gerekiyor. Telefon ayarlarından VK için bildirimlere izin verebilirsin.'
        );
        return;
      }
      await registerPushDevice(registration, activeUser);
      updateSettings({ notificationOwner: activeUser });
      setPermission('granted');
      showAlert('Bildirimler Açık', `Bu telefon artık ${PARTNERS[activeUser].name} için bildirim alacak.`);
    } catch (err: any) {
      showAlert('Bildirimler Açılamadı', err?.message || 'Bir sorun oluştu, biraz sonra tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  if (permission === null) return null;

  if (permission === 'unsupported') {
    return (
      <Text style={styles.hint}>
        Bildirim alabilmek için VK&apos;yı ana ekrandaki simgesinden açman gerekiyor.
      </Text>
    );
  }

  if (permission === 'denied') {
    return (
      <Text style={styles.hint}>
        Bildirim izni kapalı. Telefonun ayarlarından VK için bildirimlere izin verip buraya geri dön.
      </Text>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      {isOn ? (
        <View style={styles.statusRow}>
          <AppIcon name="bell" size={16} color={colors.success} />
          <Text style={styles.statusText}>
            Bu telefon {PARTNERS[owner!].name} için bildirim alıyor.
          </Text>
        </View>
      ) : (
        <Text style={styles.hint}>
          Yeni eklenen mekan ve filmler, &quot;sıra sende&quot; puanları ve özel gün hatırlatmaları
          bu telefona {PARTNERS[activeUser].name} için gelir.
        </Text>
      )}

      {!isOn || needsOwnerSwitch ? (
        <PrimaryButton
          title={
            busy
              ? 'Açılıyor...'
              : needsOwnerSwitch
                ? `${PARTNERS[activeUser].name} Olarak Bildirim Al`
                : 'Bildirimleri Aç'
          }
          icon="bell"
          disabled={busy}
          onPress={handleEnable}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.successSoft,
  },
  statusText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.success,
  },
});
