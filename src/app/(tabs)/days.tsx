import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { AppIcon } from '../../components/Icon';
import { NotificationSettings } from '../../components/NotificationSettings';
import { SmartImage } from '../../components/SmartImage';
import {
  AppInput,
  DateInput,
  PrimaryButton,
  useSafeTopPadding,
  WebStatusBarSpacer,
} from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { confirmDialog, showAlert } from '../../lib/feedback';
import {
  formatDateTR,
  getAverageRating,
  getDaysUntilSpecialDay,
  getRelationshipDuration,
  normalizeDateInput,
} from '../../lib/format';
import { pickSingleImage } from '../../lib/media';
import { colors, radius, spacing } from '../../theme/tokens';

const DEFAULT_COUPLE_BG = require('../../../assets/couple-bg.jpg');

export default function DaysScreen() {
  const {
    todayKey,
    places,
    movies,
    specialDays,
    meta,
    addSpecialDay,
    deleteSpecialDay,
    updateCouplePhoto,
    uploadPhoto,
  } = useApp();
  const topInset = useSafeTopPadding();

  const [uploadingBg, setUploadingBg] = useState(false);

  // Özel gün modalı
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [dayTitle, setDayTitle] = useState('');
  const [dayDate, setDayDate] = useState('');
  const [dayRecurring, setDayRecurring] = useState(true);
  const [dayNote, setDayNote] = useState('');

  const duration = useMemo(
    () => getRelationshipDuration(meta.relationshipStartDate),
    [meta.relationshipStartDate, todayKey]
  );

  const firstMetDuration = useMemo(
    () => getRelationshipDuration('2024-08-21'),
    [todayKey]
  );

  const sortedDays = useMemo(() => {
    return specialDays
      .map((d) => ({
        day: d,
        remaining: getDaysUntilSpecialDay(d.date, d.recurring),
      }))
      .sort((a, b) => {
        const ra = a.remaining === null ? 99999 : a.remaining < 0 ? 10000 - a.remaining : a.remaining;
        const rb = b.remaining === null ? 99999 : b.remaining < 0 ? 10000 - b.remaining : b.remaining;
        return ra - rb;
      });
  }, [specialDays, todayKey]);

  const highlights = useMemo(() => {
    const visited = places.filter((p) => p.status === 'visited');
    let topPlace: { title: string; score: number } | null = null;
    for (const p of visited) {
      const avg = getAverageRating(p.ratingVildan, p.ratingKerim);
      if (avg !== null && (!topPlace || avg > topPlace.score)) {
        topPlace = { title: p.title, score: avg };
      }
    }

    const watched = movies.filter((m) => m.status === 'watched');
    let topMovie: { title: string; score: number } | null = null;
    for (const m of watched) {
      const avg = getAverageRating(m.ratingVildan, m.ratingKerim);
      if (avg !== null && (!topMovie || avg > topMovie.score)) {
        topMovie = { title: m.title, score: avg };
      }
    }

    return { topPlace, topMovie, visitedCount: visited.length, watchedCount: watched.length };
  }, [places, movies]);

  const handleAddSpecialDay = () => {
    if (!dayTitle.trim()) {
      showAlert('Eksik Bilgi', 'Özel gün başlığını yazın.');
      return;
    }
    const normalized = normalizeDateInput(dayDate);
    if (!normalized) {
      showAlert('Geçersiz Tarih', 'Tarihi GG.AA.YYYY şeklinde girin (ör. 12.08.2026).');
      return;
    }
    addSpecialDay({
      title: dayTitle.trim(),
      date: normalized,
      recurring: dayRecurring,
      note: dayNote.trim() || undefined,
    });
    setDayTitle('');
    setDayDate('');
    setDayRecurring(true);
    setDayNote('');
    setDayModalOpen(false);
  };

  const confirmDeleteDay = (id: string, title: string) => {
    confirmDialog(
      'Özel Günü Sil',
      `"${title}" özel gününü silmek istediğine emin misin?`,
      'Sil',
      () => deleteSpecialDay(id)
    );
  };

  const handleChangeCoupleBg = async () => {
    const picked = await pickSingleImage(1440);
    if (!picked) return;
    setUploadingBg(true);
    try {
      const url = await uploadPhoto(picked);
      updateCouplePhoto(url);
    } catch (err: any) {
      showAlert('Yüklenemedi', err?.message || 'Fotoğraf yüklenirken bir hata oluştu.');
    } finally {
      setUploadingBg(false);
    }
  };

  return (
    <View style={[styles.safe, { paddingTop: topInset }]}>
      <WebStatusBarSpacer />
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topBar}>
          <Text style={styles.pageTitle}>Özel Günler</Text>
          <Pressable onPress={() => setDayModalOpen(true)} style={styles.addBtn}>
            <AppIcon name="plus" size={17} color={colors.accentText} />
            <Text style={styles.addBtnText}>Gün Ekle</Text>
          </Pressable>
        </View>

        {/* Vildan & Kerim İmza Kartı */}
        <View style={styles.coupleCard}>
          <Text style={styles.coupleEyebrow}>VİLDAN & KERİM</Text>

          <View style={styles.coupleMiniStats}>
            <View style={styles.coupleMiniBox}>
              <Text style={styles.coupleMiniNum}>
                {firstMetDuration.totalDays.toLocaleString('tr-TR')}
              </Text>
              <Text style={styles.coupleMiniLabel}>gündür tanışıyoruz</Text>
            </View>
            <View style={styles.coupleMiniBox}>
              <Text style={styles.coupleMiniNum}>
                {duration.totalDays.toLocaleString('tr-TR')}
              </Text>
              <Text style={styles.coupleMiniLabel}>gündür sevgiliyiz</Text>
            </View>
          </View>
        </View>

        {/* Özel Günler Listesi */}
        <Text style={styles.sectionTitle}>Bizim Günlerimiz</Text>
        <View style={{ gap: 10, marginBottom: spacing.lg }}>
          {sortedDays.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>Henüz özel gün eklenmedi.</Text>
            </View>
          ) : (
            sortedDays.map(({ day, remaining }) => (
              <View key={day.id} style={styles.dayCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dayTitle}>{day.title}</Text>
                  <Text style={styles.dayDate}>{formatDateTR(day.date)}</Text>
                  {day.note ? <Text style={styles.dayNote}>{day.note}</Text> : null}
                </View>

                <View style={styles.dayRight}>
                  {remaining !== null ? (
                    <View style={styles.dayPill}>
                      <Text style={styles.dayPillText}>
                        {remaining === 0
                          ? 'Bugün'
                          : remaining > 0
                            ? `${remaining} gün`
                            : `${Math.abs(remaining)}g önce`}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </View>

        {/* İstatistikler (Harcama kaldırıldı) */}
        <Text style={styles.sectionTitle}>Bizim Özetimiz</Text>
        <View style={styles.card}>
          <View style={styles.statRow}>
            <Text style={styles.statRowLabel}>Birlikte gidilen mekan</Text>
            <Text style={styles.statRowVal}>{highlights.visitedCount}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statRow}>
            <Text style={styles.statRowLabel}>En sevilen mekan</Text>
            <Text style={styles.statRowVal} numberOfLines={1}>
              {highlights.topPlace
                ? `${highlights.topPlace.title} (${highlights.topPlace.score})`
                : '—'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statRow}>
            <Text style={styles.statRowLabel}>Birlikte izlenen film / dizi</Text>
            <Text style={styles.statRowVal}>{highlights.watchedCount}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.statRow}>
            <Text style={styles.statRowLabel}>En sevilen film / dizi</Text>
            <Text style={styles.statRowVal} numberOfLines={1}>
              {highlights.topMovie
                ? `${highlights.topMovie.title} (${highlights.topMovie.score})`
                : '—'}
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Özel Gün Ekleme Modalı */}
      <Modal
        visible={dayModalOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setDayModalOpen(false)}
      >
        <View style={[styles.modalSafe, { paddingTop: topInset }]}>
          <WebStatusBarSpacer />
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
          >
            <View style={styles.modalHeader}>
              <Pressable onPress={() => setDayModalOpen(false)}>
                <Text style={styles.modalCancel}>Vazgeç</Text>
              </Pressable>
              <Text style={styles.modalTitle}>Özel Gün Ekle</Text>
              <Pressable onPress={handleAddSpecialDay}>
                <Text style={styles.modalSave}>Kaydet</Text>
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
            >
              <AppInput
                label="Başlık *"
                placeholder="Örn. İlk Tatilimiz, İlk Konserimiz..."
                value={dayTitle}
                onChangeText={setDayTitle}
              />
              <DateInput
                label="Tarih *"
                value={dayDate}
                onChangeText={setDayDate}
                placeholder="12.08.2026"
              />

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Yıllık geri sayım</Text>
                  <Text style={styles.switchSub}>
                    Doğum günü ve yıldönümü gibi günler için açık bırakın.
                  </Text>
                </View>
                <Switch
                  value={dayRecurring}
                  onValueChange={setDayRecurring}
                  trackColor={{ true: colors.textSecondary, false: colors.borderStrong }}
                />
              </View>

              <AppInput
                label="Not (Opsiyonel)"
                placeholder="Küçük bir hatırlatma..."
                value={dayNote}
                onChangeText={setDayNote}
                multiline
              />

              <PrimaryButton title="Özel Günü Kaydet" onPress={handleAddSpecialDay} />

              {sortedDays.length > 0 ? (
                <View style={styles.manageDaysSection}>
                  <Text style={styles.manageDaysTitle}>Mevcut Özel Günler</Text>
                  <View style={{ gap: 8 }}>
                    {sortedDays.map(({ day }) => (
                      <View key={day.id} style={styles.manageDayRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.manageDayName}>{day.title}</Text>
                          <Text style={styles.manageDayDate}>{formatDateTR(day.date)}</Text>
                        </View>
                        <Pressable
                          onPress={() => confirmDeleteDay(day.id, day.title)}
                          style={styles.manageDeleteBtn}
                        >
                          <AppIcon name="trash-2" size={14} color={colors.danger} />
                          <Text style={styles.manageDeleteText}>Sil</Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {/* Ana Sayfa Fotoğrafı Değiştirme */}
              <View style={styles.manageDaysSection}>
                <Text style={styles.manageDaysTitle}>Ana Sayfa Arka Plan Fotoğrafı</Text>
                <View style={styles.bgPreviewRow}>
                  <SmartImage
                    source={meta.couplePhoto || DEFAULT_COUPLE_BG}
                    style={styles.bgThumb}
                  />
                  <View style={{ flex: 1, gap: 8 }}>
                    <PrimaryButton
                      title={uploadingBg ? 'Yükleniyor...' : 'Fotoğrafı Değiştir'}
                      icon="camera"
                      disabled={uploadingBg}
                      onPress={handleChangeCoupleBg}
                    />
                    {meta.couplePhoto ? (
                      <PrimaryButton
                        title="Varsayılana Dön"
                        variant="secondary"
                        onPress={() => updateCouplePhoto(undefined)}
                      />
                    ) : null}
                  </View>
                </View>
              </View>

              {/* Bildirimler */}
              <View style={styles.manageDaysSection}>
                <Text style={styles.manageDaysTitle}>Bildirimler</Text>
                <NotificationSettings />
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    padding: spacing.lg,
    paddingBottom: 132,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.text,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  addBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.accentText,
  },
  coupleCard: {
    backgroundColor: colors.heroBg,
    borderRadius: radius.xl,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  coupleEyebrow: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: colors.heroMuted,
    marginBottom: 14,
  },
  coupleEditLink: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  coupleHeadline: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.heroText,
    lineHeight: 25,
    marginTop: 10,
    marginBottom: 16,
  },
  coupleMiniStats: {
    flexDirection: 'row',
    gap: 10,
  },
  coupleMiniBox: {
    flex: 1,
    backgroundColor: colors.heroSurface,
    borderRadius: radius.md,
    padding: 12,
  },
  coupleMiniNum: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.heroText,
  },
  coupleMiniLabel: {
    fontSize: 12,
    color: colors.heroMuted,
    marginTop: 2,
  },
  inlineEditDark: {
    marginTop: 16,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 14,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  cardRowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 10,
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  dayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 15,
    gap: 10,
  },
  dayTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  dayDate: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 3,
  },
  dayNote: {
    fontSize: 12.5,
    color: colors.textMuted,
    marginTop: 4,
  },
  dayRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dayPill: {
    backgroundColor: colors.goldSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
  },
  dayPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.gold,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  statRowLabel: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  statRowVal: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  profileHint: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 12,
    lineHeight: 19,
  },
  bgPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  bgThumb: {
    width: 72,
    height: 96,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  syncHeaderTitle: {
    fontSize: 15.5,
    fontWeight: '600',
    color: colors.text,
  },
  syncHeaderSub: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  errorText: {
    fontSize: 12.5,
    color: colors.danger,
    marginTop: 8,
  },
  modalSafe: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  modalCancel: {
    fontSize: 15,
    color: colors.textSecondary,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  modalSave: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  modalContent: {
    padding: spacing.lg,
    paddingBottom: 140,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
    marginBottom: spacing.md,
    gap: 12,
  },
  switchTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text,
  },
  switchSub: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 2,
  },
  manageDaysSection: {
    marginTop: 28,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  manageDaysTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 12,
  },
  manageDayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 10,
  },
  manageDayName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text,
  },
  manageDayDate: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 2,
  },
  manageDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.dangerSoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  manageDeleteText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.danger,
  },
});
