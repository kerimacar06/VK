import { router } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppIcon } from '../../components/Icon';
import { SmartImage } from '../../components/SmartImage';
import {
  AppInput,
  DateInput,
  EmptyState,
  PrimaryButton,
  SegmentedControl,
  useSafeTopPadding,
  WebStatusBarSpacer,
} from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { showAlert } from '../../lib/feedback';
import {
  formatCurrencyTRY,
  formatShortDateTR,
  getAverageRating,
  getLinkLabel,
  normalizeDateInput,
} from '../../lib/format';
import { openExternalLink, openLocation, pickSingleImage } from '../../lib/media';
import { colors, radius, spacing } from '../../theme/tokens';
import { PARTNERS, PlaceItem } from '../../types/models';

export default function PlacesScreen() {
  const { places, settings, addPlace, uploadPhoto } = useApp();
  const topInset = useSafeTopPadding();

  const [tab, setTab] = useState<'planned' | 'visited'>('planned');
  const [search, setSearch] = useState('');

  // Ekleme Modalı state
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [postUrl, setPostUrl] = useState('');
  const [locationText, setLocationText] = useState('');
  const [locationUrl, setLocationUrl] = useState('');
  const [plannedDate, setPlannedDate] = useState('');
  const [note, setNote] = useState('');
  const [coverImage, setCoverImage] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const modalScrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  const scrollModalToBottom = () => {
    setTimeout(() => {
      modalScrollRef.current?.scrollToEnd({ animated: true });
    }, 180);
  };

  const plannedCount = useMemo(
    () => places.filter((p) => p.status === 'planned').length,
    [places]
  );
  const visitedCount = useMemo(
    () => places.filter((p) => p.status === 'visited').length,
    [places]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return places
      .filter((p) => p.status === tab)
      .filter((p) => {
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          (p.locationText || '').toLowerCase().includes(q) ||
          (p.note || '').toLowerCase().includes(q) ||
          (p.reviewVildan || '').toLowerCase().includes(q) ||
          (p.reviewKerim || '').toLowerCase().includes(q) ||
          (p.reviewNote || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (tab === 'planned') {
          if (a.plannedDate && b.plannedDate) return a.plannedDate.localeCompare(b.plannedDate);
          if (a.plannedDate) return -1;
          if (b.plannedDate) return 1;
          return b.createdAt.localeCompare(a.createdAt);
        }
        return (b.visitedDate || b.updatedAt).localeCompare(a.visitedDate || a.updatedAt);
      });
  }, [places, tab, search]);

  const resetForm = () => {
    setTitle('');
    setPostUrl('');
    setLocationText('');
    setLocationUrl('');
    setPlannedDate('');
    setNote('');
    setCoverImage(undefined);
  };

  const handlePickCover = async () => {
    const picked = await pickSingleImage();
    if (!picked) return;
    setUploading(true);
    try {
      const url = await uploadPhoto(picked);
      setCoverImage(url);
    } catch (err: any) {
      showAlert('Yüklenemedi', err?.message || 'Fotoğraf yüklenirken bir hata oluştu.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = () => {
    if (!title.trim()) {
      showAlert('Eksik Bilgi', 'Lütfen mekan veya date adını yazın.');
      return;
    }
    const normalizedDate = plannedDate.trim() ? normalizeDateInput(plannedDate) : null;
    if (plannedDate.trim() && !normalizedDate) {
      showAlert('Geçersiz Tarih', 'Tarihi GG.AA.YYYY formatında yazın (ör. 15.06.2026).');
      return;
    }

    addPlace({
      title: title.trim(),
      status: 'planned',
      coverImage,
      postUrl: postUrl.trim() || undefined,
      locationText: locationText.trim() || undefined,
      locationUrl: locationUrl.trim() || undefined,
      plannedDate: normalizedDate || undefined,
      note: note.trim() || undefined,
      addedBy: settings.activeUser,
    });

    resetForm();
    setModalOpen(false);
    setTab('planned');
  };

  const renderCard = (item: PlaceItem) => {
    const avg = getAverageRating(item.ratingVildan, item.ratingKerim);
    const previewNote =
      item.status === 'visited'
        ? item.reviewVildan || item.reviewKerim || item.reviewNote || item.note
        : item.note;

    return (
      <Pressable
        key={item.id}
        onPress={() => router.push(`/place/${item.id}`)}
        style={styles.card}
      >
        {item.coverImage ? (
          <SmartImage source={item.coverImage} style={styles.cardCover} />
        ) : null}

        <View style={styles.cardBody}>
          <View style={styles.cardTopRow}>
            <Text style={styles.addedByText}>{PARTNERS[item.addedBy].name} ekledi</Text>

            {item.status === 'visited' && avg !== null ? (
              <View style={styles.ratingBadge}>
                <AppIcon name="star" size={12} color={colors.gold} />
                <Text style={styles.ratingBadgeText}>{avg}</Text>
              </View>
            ) : item.plannedDate ? (
              <Text style={styles.dateText}>{formatShortDateTR(item.plannedDate)}</Text>
            ) : null}
          </View>

          <Text style={styles.cardTitle}>{item.title}</Text>

          {item.locationText ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                openLocation(item.locationUrl, item.locationText);
              }}
              style={styles.metaRow}
            >
              <AppIcon name="map-pin" size={13} color={colors.textSecondary} />
              <Text style={styles.metaText} numberOfLines={1}>
                {item.locationText}
              </Text>
            </Pressable>
          ) : null}

          {item.status === 'visited' ? (
            <View style={styles.visitedMetaRow}>
              {item.visitedDate ? (
                <Text style={styles.visitedChip}>{formatShortDateTR(item.visitedDate)}</Text>
              ) : null}
              {item.cost ? (
                <Text style={styles.visitedChip}>{formatCurrencyTRY(item.cost)}</Text>
              ) : null}
              {item.memoryPhotos.length > 0 ? (
                <Text style={styles.visitedChip}>
                  {item.memoryPhotos.length} fotoğraf
                </Text>
              ) : null}
            </View>
          ) : null}

          {previewNote ? (
            <Text style={styles.notePreview} numberOfLines={2}>
              {previewNote}
            </Text>
          ) : null}

          {item.postUrl ? (
            <View style={styles.linkRow}>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  openExternalLink(item.postUrl);
                }}
                style={styles.linkChip}
              >
                <AppIcon name="external-link" size={12} color={colors.text} />
                <Text style={styles.linkChipText}>{getLinkLabel(item.postUrl)}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.safe, { paddingTop: topInset }]}>
      <WebStatusBarSpacer />
      <View style={styles.topBar}>
        <Text style={styles.pageTitle}>Mekanlar & Date</Text>
        <Pressable onPress={() => setModalOpen(true)} style={styles.addBtn}>
          <AppIcon name="plus" size={17} color={colors.accentText} />
          <Text style={styles.addBtnText}>Ekle</Text>
        </Pressable>
      </View>

      <View style={styles.controls}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'planned', label: 'Gidilecekler', count: plannedCount },
            { value: 'visited', label: 'Gidilenler', count: visitedCount },
          ]}
        />

        <View style={styles.searchBox}>
          <AppIcon name="search" size={15} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Mekan, semt veya not ara..."
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')}>
              <AppIcon name="x" size={15} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length === 0 ? (
          <EmptyState
            icon="map-pin"
            title={tab === 'planned' ? 'Gidilecek yer yok' : 'Henüz gidilen yer yok'}
            description={
              tab === 'planned'
                ? 'Instagram, TikTok veya WhatsApp’tan gelen mekan önerilerini buraya kaydet.'
                : 'Bir mekana gittiğinizde detayından "Gittik" olarak işaretleyip kendi puan ve notunuzu ekleyin.'
            }
            actionLabel={tab === 'planned' ? 'Yeni Mekan Ekle' : undefined}
            onAction={tab === 'planned' ? () => setModalOpen(true) : undefined}
          />
        ) : (
          filtered.map(renderCard)
        )}
      </ScrollView>

      {/* Yeni Mekan Ekleme Modalı */}
      <Modal
        visible={modalOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={[styles.modalSafe, { paddingTop: topInset }]}>
          <WebStatusBarSpacer />
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
          >
            <View style={styles.modalHeader}>
              <Pressable onPress={() => setModalOpen(false)}>
                <Text style={styles.modalCancel}>Vazgeç</Text>
              </Pressable>
              <Text style={styles.modalTitle}>Yeni Öneri</Text>
              <Pressable onPress={handleSave}>
                <Text style={styles.modalSave}>Kaydet</Text>
              </Pressable>
            </View>

            <ScrollView
              ref={modalScrollRef}
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
            >
              <AppInput
                label="Mekan veya Date Adı *"
                placeholder="Örn. Moda Sahil Kahvecisi, Seramik Workshop..."
                value={title}
                onChangeText={setTitle}
              />

              <Text style={styles.modalLabel}>Fotoğraf (Opsiyonel)</Text>
              {coverImage ? (
                <View style={styles.previewWrap}>
                  <SmartImage source={coverImage} style={styles.previewImg} />
                  <Pressable
                    onPress={() => setCoverImage(undefined)}
                    style={styles.removePhotoBtn}
                  >
                    <AppIcon name="x" size={14} color="#FFF" />
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={handlePickCover}
                  disabled={uploading}
                  style={styles.photoPickerBtn}
                >
                  {uploading ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <>
                      <AppIcon name="image" size={17} color={colors.textSecondary} />
                      <Text style={styles.photoPickerText}>
                        Galeriden fotoğraf veya ekran görüntüsü ekle
                      </Text>
                    </>
                  )}
                </Pressable>
              )}

              <AppInput
                label="Post Linki (Instagram / TikTok / YouTube)"
                placeholder="https://www.instagram.com/reel/..."
                value={postUrl}
                onChangeText={setPostUrl}
                autoCapitalize="none"
                keyboardType="url"
              />

              <AppInput
                label="Konum / Semt"
                placeholder="Örn. Karaköy, Beyoğlu"
                value={locationText}
                onChangeText={setLocationText}
              />

              <AppInput
                label="Harita Linki (Opsiyonel)"
                placeholder="Google Maps veya Apple Maps bağlantısı"
                value={locationUrl}
                onChangeText={setLocationUrl}
                autoCapitalize="none"
                keyboardType="url"
                helper="Boş bırakırsanız üstteki konum metni Google Maps’te açılır."
              />

              <DateInput
                label="Planlanan Tarih (Opsiyonel)"
                value={plannedDate}
                onChangeText={setPlannedDate}
              />

              <AppInput
                label="Not"
                placeholder="Ne denenecek, hangi saatte gidilmeli?"
                value={note}
                onChangeText={setNote}
                multiline
                onFocus={scrollModalToBottom}
              />

              <PrimaryButton
                title="Listeye Ekle"
                onPress={handleSave}
                style={{ marginTop: 6 }}
              />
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
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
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
  controls: {
    paddingHorizontal: spacing.lg,
    gap: 10,
    paddingBottom: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    color: colors.text,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: 6,
    paddingBottom: 132,
    gap: 12,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cardCover: {
    width: '100%',
    height: 160,
    backgroundColor: colors.surfaceMuted,
  },
  cardBody: {
    padding: spacing.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  addedByText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.gold,
  },
  dateText: {
    fontSize: 12,
    color: colors.text,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
    fontWeight: '600',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  ratingBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.gold,
  },
  cardTitle: {
    fontSize: 17.5,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 6,
  },
  metaText: {
    fontSize: 13.5,
    color: colors.textSecondary,
    flex: 1,
  },
  visitedMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  visitedChip: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  notePreview: {
    fontSize: 13.5,
    color: colors.textSecondary,
    lineHeight: 19,
  },
  linkRow: {
    flexDirection: 'row',
    marginTop: 10,
  },
  linkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    backgroundColor: colors.accentSoft,
  },
  linkChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.text,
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
  modalLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 8,
  },
  photoPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingVertical: 18,
    marginBottom: spacing.md,
  },
  photoPickerText: {
    fontSize: 13.5,
    color: colors.textSecondary,
  },
  previewWrap: {
    position: 'relative',
    marginBottom: spacing.md,
  },
  previewImg: {
    width: '100%',
    height: 170,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
