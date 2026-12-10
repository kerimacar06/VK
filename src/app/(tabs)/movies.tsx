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
  View,
} from 'react-native';
import { AppIcon } from '../../components/Icon';
import { SmartImage } from '../../components/SmartImage';
import {
  AppInput,
  EmptyState,
  PrimaryButton,
  SegmentedControl,
  useSafeTopPadding,
  WebStatusBarSpacer,
} from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { showAlert } from '../../lib/feedback';
import { formatShortDateTR, getAverageRating } from '../../lib/format';
import {
  pickSingleImage,
  PosterSearchResult,
  searchMoviePosters,
} from '../../lib/media';
import { colors, radius, spacing } from '../../theme/tokens';
import { MovieItem, MovieKind, PARTNERS } from '../../types/models';

const PLATFORMS = ['Sinema', 'Netflix', 'MUBI', 'Disney+', 'Prime Video', 'BluTV', 'Diğer'];

export default function MoviesScreen() {
  const { movies, settings, addMovie, uploadPhoto } = useApp();
  const topInset = useSafeTopPadding();

  const [tab, setTab] = useState<'watchlist' | 'watched'>('watchlist');
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<MovieKind>('film');
  const [platform, setPlatform] = useState('');
  const [note, setNote] = useState('');
  const [posterImage, setPosterImage] = useState<string | undefined>(undefined);
  const [posterResults, setPosterResults] = useState<PosterSearchResult[]>([]);
  const [searchingPoster, setSearchingPoster] = useState(false);
  const [uploading, setUploading] = useState(false);
  const modalScrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  const scrollModalToBottom = () => {
    setTimeout(() => {
      modalScrollRef.current?.scrollToEnd({ animated: true });
    }, 180);
  };

  const watchlistCount = useMemo(
    () => movies.filter((m) => m.status === 'watchlist').length,
    [movies]
  );
  const watchedCount = useMemo(
    () => movies.filter((m) => m.status === 'watched').length,
    [movies]
  );

  const filtered = useMemo(() => {
    return movies
      .filter((m) => m.status === tab)
      .sort((a, b) =>
        tab === 'watched'
          ? (b.watchedDate || b.updatedAt).localeCompare(a.watchedDate || a.updatedAt)
          : b.createdAt.localeCompare(a.createdAt)
      );
  }, [movies, tab]);

  const resetForm = () => {
    setTitle('');
    setKind('film');
    setPlatform('');
    setNote('');
    setPosterImage(undefined);
    setPosterResults([]);
  };

  const handleSearchPoster = async () => {
    if (!title.trim()) {
      showAlert('Film Adı Yazın', 'Afiş aramak için önce film veya dizi adını yazın.');
      return;
    }
    setSearchingPoster(true);
    try {
      const results = await searchMoviePosters(title);
      setPosterResults(results);
      if (results.length === 0) {
        showAlert('Bulunamadı', 'Bu isimle afiş bulunamadı, galeriden ekleyebilirsiniz.');
      }
    } finally {
      setSearchingPoster(false);
    }
  };

  const handlePickPoster = async () => {
    const picked = await pickSingleImage();
    if (!picked) return;
    setUploading(true);
    try {
      const url = await uploadPhoto(picked);
      setPosterImage(url);
    } catch (err: any) {
      showAlert('Yüklenemedi', err?.message || 'Afiş yüklenirken bir hata oluştu.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = () => {
    if (!title.trim()) {
      showAlert('Eksik Bilgi', 'Lütfen film veya dizi adını yazın.');
      return;
    }
    addMovie({
      title: title.trim(),
      kind,
      platform: platform.trim() || undefined,
      status: 'watchlist',
      posterImage,
      note: note.trim() || undefined,
      addedBy: settings.activeUser,
    });
    resetForm();
    setModalOpen(false);
    setTab('watchlist');
  };

  const renderMovie = (item: MovieItem) => {
    const avg = getAverageRating(item.ratingVildan, item.ratingKerim);
    return (
      <Pressable
        key={item.id}
        onPress={() => router.push(`/movie/${item.id}`)}
        style={styles.card}
      >
        {item.posterImage ? (
          <SmartImage source={item.posterImage} style={styles.poster} />
        ) : (
          <View style={[styles.poster, styles.posterPlaceholder]}>
            <AppIcon name="film" size={20} color={colors.textMuted} />
          </View>
        )}

        <View style={styles.cardInfo}>
          <View style={styles.topRow}>
            <Text style={styles.kindTag}>
              {item.kind === 'film' ? 'Film' : 'Dizi'}
              {item.platform ? ` · ${item.platform}` : ''}
            </Text>
            {item.status === 'watched' && avg !== null ? (
              <View style={styles.avgBadge}>
                <Text style={styles.avgBadgeText}>{avg}</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.movieTitle} numberOfLines={2}>
            {item.title}
          </Text>

          {item.status === 'watched' ? (
            <View style={styles.scoresLine}>
              <Text style={styles.scorePart}>
                Vildan: {item.ratingVildan ? `${item.ratingVildan}/10` : '—'}
              </Text>
              <Text style={styles.scorePart}>
                Kerim: {item.ratingKerim ? `${item.ratingKerim}/10` : '—'}
              </Text>
            </View>
          ) : (
            <Text style={styles.addedMeta}>
              {PARTNERS[item.addedBy].name} ekledi
            </Text>
          )}

          {item.status === 'watched' && (item.watchedDate || (item.memoryPhotos && item.memoryPhotos.length > 0)) ? (
            <Text style={styles.watchedDateText}>
              {item.watchedDate ? formatShortDateTR(item.watchedDate) : ''}
              {item.watchedDate && item.memoryPhotos && item.memoryPhotos.length > 0 ? ' · ' : ''}
              {item.memoryPhotos && item.memoryPhotos.length > 0 ? `${item.memoryPhotos.length} fotoğraf` : ''}
            </Text>
          ) : item.note ? (
            <Text style={styles.noteText} numberOfLines={2}>
              {item.note}
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.safe, { paddingTop: topInset }]}>
      <WebStatusBarSpacer />
      <View style={styles.topBar}>
        <Text style={styles.pageTitle}>Filmler & Diziler</Text>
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
            { value: 'watchlist', label: 'İzlenecekler', count: watchlistCount },
            { value: 'watched', label: 'İzlenilenler', count: watchedCount },
          ]}
        />
      </View>

      <ScrollView
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {filtered.length === 0 ? (
          <EmptyState
            icon="film"
            title={tab === 'watchlist' ? 'İzlenecek film yok' : 'Henüz izlenilen film yok'}
            description={
              tab === 'watchlist'
                ? 'Birlikte izlemek istediğiniz filmleri ve dizileri buraya ekleyin.'
                : 'Bir filmi izlediğinizde detayından "İzledik" deyip ayrı ayrı puan verin.'
            }
            actionLabel={tab === 'watchlist' ? 'Film / Dizi Ekle' : undefined}
            onAction={tab === 'watchlist' ? () => setModalOpen(true) : undefined}
          />
        ) : (
          filtered.map(renderMovie)
        )}
      </ScrollView>

      {/* Yeni Film Ekleme Modalı */}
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
              <Text style={styles.modalTitle}>Film / Dizi Ekle</Text>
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
                label="Adı *"
                placeholder="Örn. Past Lives, Interstellar..."
                value={title}
                onChangeText={setTitle}
              />

              <Text style={styles.modalLabel}>Tür</Text>
              <SegmentedControl
                value={kind}
                onChange={setKind}
                style={{ marginBottom: spacing.md }}
                options={[
                  { value: 'film', label: 'Film' },
                  { value: 'dizi', label: 'Dizi' },
                ]}
              />

              <Text style={styles.modalLabel}>Afiş (Opsiyonel)</Text>
              <View style={styles.posterActions}>
                <Pressable
                  onPress={handleSearchPoster}
                  disabled={searchingPoster}
                  style={styles.smallActionBtn}
                >
                  {searchingPoster ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <>
                      <AppIcon name="search" size={14} color={colors.accent} />
                      <Text style={styles.smallActionText}>Afiş Bul</Text>
                    </>
                  )}
                </Pressable>
                <Pressable
                  onPress={handlePickPoster}
                  disabled={uploading}
                  style={styles.smallActionBtn}
                >
                  {uploading ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <>
                      <AppIcon name="image" size={14} color={colors.textSecondary} />
                      <Text style={[styles.smallActionText, { color: colors.text }]}>
                        Galeriden Seç
                      </Text>
                    </>
                  )}
                </Pressable>
              </View>

              {posterResults.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.posterStrip}
                >
                  {posterResults.map((res, idx) => {
                    const selected = posterImage === res.posterUrl;
                    return (
                      <Pressable
                        key={`${res.posterUrl}_${idx}`}
                        onPress={() => {
                          setPosterImage(res.posterUrl);
                          if (!title.trim()) setTitle(res.title);
                        }}
                        style={[
                          styles.posterOption,
                          selected && styles.posterOptionActive,
                        ]}
                      >
                        <SmartImage
                          source={res.posterUrl}
                          style={styles.posterOptionImg}
                        />
                        <Text style={styles.posterOptionTitle} numberOfLines={1}>
                          {res.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              {posterImage ? (
                <View style={styles.selectedPosterRow}>
                  <SmartImage source={posterImage} style={styles.selectedPosterThumb} />
                  <Text style={styles.selectedPosterLabel}>Afiş seçildi</Text>
                  <Pressable onPress={() => setPosterImage(undefined)}>
                    <Text style={styles.removeLink}>Kaldır</Text>
                  </Pressable>
                </View>
              ) : null}

              <Text style={styles.modalLabel}>Platform</Text>
              <View style={styles.platformRow}>
                {PLATFORMS.map((p) => {
                  const active = platform === p;
                  return (
                    <Pressable
                      key={p}
                      onPress={() => setPlatform(active ? '' : p)}
                      style={[styles.platChip, active && styles.platChipActive]}
                    >
                      <Text
                        style={[
                          styles.platChipText,
                          active && styles.platChipTextActive,
                        ]}
                      >
                        {p}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <AppInput
                label="Not"
                placeholder="Neden izlemek istiyoruz?"
                value={note}
                onChangeText={setNote}
                multiline
                onFocus={scrollModalToBottom}
              />

              <PrimaryButton title="Listeye Ekle" onPress={handleSave} />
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
    paddingBottom: 10,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: 6,
    paddingBottom: 132,
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 13,
  },
  poster: {
    width: 68,
    height: 100,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  posterPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  kindTag: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.gold,
  },
  avgBadge: {
    backgroundColor: colors.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  avgBadgeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: colors.gold,
  },
  movieTitle: {
    fontSize: 16.5,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 5,
  },
  scoresLine: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 3,
  },
  scorePart: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  addedMeta: {
    fontSize: 12.5,
    color: colors.textMuted,
    marginBottom: 4,
  },
  watchedDateText: {
    fontSize: 12,
    color: colors.textMuted,
  },
  noteText: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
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
    color: colors.accent,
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
  posterActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  smallActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 11,
  },
  smallActionText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.accent,
  },
  posterStrip: {
    gap: 10,
    marginBottom: 14,
  },
  posterOption: {
    width: 84,
    borderRadius: radius.sm,
    padding: 3,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  posterOptionActive: {
    borderColor: colors.accent,
  },
  posterOptionImg: {
    width: 74,
    height: 106,
    borderRadius: 6,
    backgroundColor: colors.surfaceMuted,
  },
  posterOptionTitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 4,
  },
  selectedPosterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 8,
    marginBottom: spacing.md,
  },
  selectedPosterThumb: {
    width: 36,
    height: 50,
    borderRadius: 4,
  },
  selectedPosterLabel: {
    flex: 1,
    fontSize: 13.5,
    color: colors.text,
    fontWeight: '500',
  },
  removeLink: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.danger,
    paddingHorizontal: 6,
  },
  platformRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: spacing.md,
  },
  platChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  platChipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  platChipText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  platChipTextActive: {
    color: colors.accentText,
    fontWeight: '600',
  },
});
