import { router, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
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
  DateInput,
  PrimaryButton,
  RatingPicker,
  SegmentedControl,
  useSafeTopPadding,
  WebStatusBarSpacer,
} from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { confirmDialog, showAlert } from '../../lib/feedback';
import {
  formatDateTR,
  formatIsoToInputTR,
  getAverageRating,
  getTodayIso,
  getTodayTR,
  normalizeDateInput,
} from '../../lib/format';
import { pickMultipleImages, pickSingleImage } from '../../lib/media';
import { colors, radius, spacing } from '../../theme/tokens';
import { MovieItem, PARTNERS, PartnerId } from '../../types/models';

export default function MovieDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { movies, settings, updateMovie, deleteMovie, uploadPhoto } = useApp();
  const topInset = useSafeTopPadding();

  const movie = movies.find((m) => m.id === id);
  const [reviewAuthor, setReviewAuthor] = useState<PartnerId>(settings.activeUser);
  const isVildan = reviewAuthor === 'vildan';
  const selectedName = PARTNERS[reviewAuthor].name;

  const [formOpen, setFormOpen] = useState(false);
  const [watchedDate, setWatchedDate] = useState(getTodayTR());
  const [myRating, setMyRating] = useState<number | undefined>(undefined);
  const [myReview, setMyReview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [lightboxUri, setLightboxUri] = useState<string | null>(null);

  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  // Form açıldığındaki değerler: kaydederken sadece gerçekten değiştirilen alanlar gönderilir
  const reviewInitialRef = useRef<{ watchedDate: string; rating?: number; review: string }>({
    watchedDate: '',
    review: '',
  });

  const goBackSafe = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/movies');
    }
  };

  const syncReviewFields = (author: PartnerId) => {
    if (!movie) return;
    const authorIsVildan = author === 'vildan';
    const initial = {
      watchedDate: movie.watchedDate ? formatIsoToInputTR(movie.watchedDate) : getTodayTR(),
      rating: authorIsVildan ? movie.ratingVildan : movie.ratingKerim,
      review: authorIsVildan ? movie.reviewVildan || '' : movie.reviewKerim || '',
    };
    reviewInitialRef.current = initial;
    setWatchedDate(initial.watchedDate);
    setMyRating(initial.rating);
    setMyReview(initial.review);
  };

  const openReviewForm = () => {
    syncReviewFields(reviewAuthor);
    setFormOpen(true);
  };

  const handleChangeReviewAuthor = (nextAuthor: PartnerId) => {
    setReviewAuthor(nextAuthor);
    syncReviewFields(nextAuthor);
  };

  if (!movie) {
    return (
      <View style={styles.missingWrap}>
        <Text style={styles.missingText}>Film bulunamadı.</Text>
        <PrimaryButton title="Geri Dön" onPress={goBackSafe} />
      </View>
    );
  }

  const memoryPhotos = movie.memoryPhotos || [];
  const avg = getAverageRating(movie.ratingVildan, movie.ratingKerim);

  const handleSaveMyWatched = () => {
    const normalizedWatched = watchedDate.trim() ? normalizeDateInput(watchedDate) : getTodayIso();
    if (watchedDate.trim() && !normalizedWatched) {
      showAlert('Geçersiz Tarih', 'Tarihi GG.AA.YYYY şeklinde girin (ör. 15.06.2026).');
      return;
    }

    // Sadece seçili kişinin kendi puan/yorumu ve formda değiştirilen ortak alanlar gönderilir
    const initial = reviewInitialRef.current;
    const patch: Partial<MovieItem> = { status: 'watched' };
    if (!movie.watchedDate || watchedDate !== initial.watchedDate) {
      patch.watchedDate = normalizedWatched || getTodayIso();
    }
    if (myRating !== initial.rating) {
      if (isVildan) patch.ratingVildan = myRating;
      else patch.ratingKerim = myRating;
    }
    if (myReview !== initial.review) {
      if (isVildan) patch.reviewVildan = myReview.trim() || undefined;
      else patch.reviewKerim = myReview.trim() || undefined;
    }

    updateMovie(movie.id, patch);
    setFormOpen(false);
  };

  const handlePickPoster = async () => {
    const picked = await pickSingleImage();
    if (!picked) return;
    setUploading(true);
    try {
      const url = await uploadPhoto(picked);
      updateMovie(movie.id, { posterImage: url });
    } catch (err: any) {
      showAlert('Yüklenemedi', err?.message || 'Afiş yüklenemedi.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddMemoryPhotos = async () => {
    const pickedList = await pickMultipleImages();
    if (pickedList.length === 0) return;
    setUploadingPhoto(true);
    try {
      const uploaded: string[] = [];
      for (let i = 0; i < pickedList.length; i++) {
        setUploadProgress(`${i + 1}/${pickedList.length}`);
        const url = await uploadPhoto(pickedList[i]);
        uploaded.push(url);
      }
      if (uploaded.length > 0) {
        // Yükleme sürerken diğer telefondan eklenenler kaybolmasın: en güncel listeye ekle
        updateMovie(movie.id, (current) => ({
          memoryPhotos: [...(current.memoryPhotos || []), ...uploaded],
        }));
      }
    } catch (err: any) {
      showAlert('Yüklenemedi', err?.message || 'Bazı fotoğraflar yüklenemedi.');
    } finally {
      setUploadingPhoto(false);
      setUploadProgress(null);
    }
  };

  const handleRemoveMemoryPhoto = (uriToRemove: string) => {
    confirmDialog('Fotoğrafı Sil', 'Bu fotoğrafı galeriden silmek istediğine emin misin?', 'Sil', () => {
      updateMovie(movie.id, (current) => ({
        memoryPhotos: (current.memoryPhotos || []).filter((u) => u !== uriToRemove),
      }));
      if (lightboxUri === uriToRemove) setLightboxUri(null);
    });
  };

  const handleDelete = () => {
    confirmDialog('Sil', `"${movie.title}" listeden silinsin mi?`, 'Sil', () => {
      deleteMovie(movie.id);
      goBackSafe();
    });
  };

  const scrollForInput = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 180);
  };

  return (
    <View style={[styles.flex, { paddingTop: topInset }]}>
      <WebStatusBarSpacer />
      {/* Tutarlı Özel Üst Çubuk */}
      <View style={styles.customHeader}>
        <Pressable onPress={goBackSafe} style={styles.backBtn} hitSlop={8}>
          <AppIcon name="chevron-left" size={21} color={colors.text} strokeWidth={2.2} />
          <Text style={styles.backText}>Geri</Text>
        </Pressable>

        <Text style={styles.customHeaderTitle} numberOfLines={1}>
          {movie.title}
        </Text>

        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={styles.heroCard}>
            <Pressable onPress={handlePickPoster} style={styles.posterWrap}>
              {movie.posterImage ? (
                <SmartImage source={movie.posterImage} style={styles.poster} priority="high" />
              ) : (
                <View style={[styles.poster, styles.posterPlaceholder]}>
                  {uploading ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <>
                      <AppIcon name="film" size={22} color={colors.textMuted} />
                      <Text style={styles.posterHint}>Afiş Ekle</Text>
                    </>
                  )}
                </View>
              )}
            </Pressable>

            <View style={styles.heroInfo}>
              <Text style={styles.kindLabel}>
                {movie.kind === 'film' ? 'Film' : 'Dizi'}
                {movie.platform ? ` · ${movie.platform}` : ''}
              </Text>
              <Text style={styles.title}>{movie.title}</Text>
              <Text style={styles.addedBy}>
                {PARTNERS[movie.addedBy].name} ekledi
              </Text>

              <View
                style={[
                  styles.statusBadge,
                  movie.status === 'watched' ? styles.statusWatched : styles.statusWatchlist,
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    movie.status === 'watched'
                      ? styles.statusWatchedText
                      : styles.statusWatchlistText,
                  ]}
                >
                  {movie.status === 'watched' ? 'İzlendi' : 'İzlenecek'}
                </Text>
              </View>
            </View>
          </View>

          {movie.note ? (
            <View style={styles.card}>
              <Text style={styles.cardLabel}>NOT</Text>
              <Text style={styles.bodyText}>{movie.note}</Text>
            </View>
          ) : null}

          {movie.status === 'watchlist' && !formOpen ? (
            <View style={styles.card}>
              <Text style={styles.ctaTitle}>Bunu izlediniz mi?</Text>
              <Text style={styles.ctaDesc}>
                İzlediğinizde kendi puanını ve kendi yorumunu ekleyebilirsin.
              </Text>
              <PrimaryButton
                title="İzledik! Puan ve Yorum Ekle"
                icon="check"
                onPress={openReviewForm}
              />
            </View>
          ) : null}

          {movie.status === 'watched' && !formOpen ? (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardLabel}>PUANLAR & YORUMLAR</Text>
                <Pressable onPress={openReviewForm}>
                  <Text style={styles.inlineAction}>Puanla / Düzenle</Text>
                </Pressable>
              </View>

              <View style={styles.avgRow}>
                <View>
                  <Text style={styles.avgLabel}>Ortak Puan</Text>
                  <Text style={styles.watchedDate}>
                    {movie.watchedDate ? formatDateTR(movie.watchedDate) : ''}
                  </Text>
                </View>
                <Text style={styles.avgNumber}>{avg !== null ? `${avg} / 10` : '—'}</Text>
              </View>

              <View style={styles.reviewBox}>
                <View style={styles.rowBetween}>
                  <Text style={styles.partnerName}>Vildan</Text>
                  <Text style={styles.partnerScore}>
                    {movie.ratingVildan ? `${movie.ratingVildan} / 10` : 'Puan yok'}
                  </Text>
                </View>
                <Text style={styles.reviewText}>
                  {movie.reviewVildan || 'Henüz yorum yazmadı.'}
                </Text>
              </View>

              <View style={[styles.reviewBox, { marginTop: 10 }]}>
                <View style={styles.rowBetween}>
                  <Text style={styles.partnerName}>Kerim</Text>
                  <Text style={styles.partnerScore}>
                    {movie.ratingKerim ? `${movie.ratingKerim} / 10` : 'Puan yok'}
                  </Text>
                </View>
                <Text style={styles.reviewText}>
                  {movie.reviewKerim || 'Henüz yorum yazmadı.'}
                </Text>
              </View>
            </View>
          ) : null}

          {formOpen ? (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardLabel}>PUAN & YORUM EKLE</Text>
                <Pressable onPress={() => setFormOpen(false)}>
                  <Text style={styles.inlineCancel}>Kapat</Text>
                </Pressable>
              </View>

              <View style={{ marginTop: 12 }}>
                <SegmentedControl<PartnerId>
                  value={reviewAuthor}
                  onChange={handleChangeReviewAuthor}
                  style={{ marginBottom: spacing.md }}
                  options={[
                    { value: 'vildan', label: 'Vildan' },
                    { value: 'kerim', label: 'Kerim' },
                  ]}
                />

                <DateInput
                  label="İzlenme Tarihi"
                  value={watchedDate}
                  onChangeText={setWatchedDate}
                />
                <RatingPicker
                  label={`${selectedName}'in Puanı`}
                  value={myRating}
                  onChange={setMyRating}
                />
                <AppInput
                  label={`${selectedName}'in Yorumu (Opsiyonel)`}
                  value={myReview}
                  onChangeText={setMyReview}
                  placeholder="Film hakkındaki düşüncen..."
                  multiline
                  onFocus={scrollForInput}
                />

                <PrimaryButton
                  title={`${selectedName} Olarak Kaydet`}
                  onPress={handleSaveMyWatched}
                />
              </View>
            </View>
          ) : null}

          {/* İzleme Anı Fotoğrafları Galerisi */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardLabel}>
                İZLEME FOTOĞRAFLARI ({memoryPhotos.length})
              </Text>
              <Pressable
                onPress={handleAddMemoryPhotos}
                disabled={uploadingPhoto}
                style={styles.addPhotoSmall}
              >
                {uploadingPhoto ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <ActivityIndicator size="small" color={colors.accent} />
                    {uploadProgress ? (
                      <Text style={styles.inlineAction}>{uploadProgress}</Text>
                    ) : null}
                  </View>
                ) : (
                  <>
                    <AppIcon name="plus" size={14} color={colors.text} />
                    <Text style={styles.inlineAction}>Fotoğraf Ekle</Text>
                  </>
                )}
              </Pressable>
            </View>

            {memoryPhotos.length === 0 ? (
              <Text style={styles.galleryEmpty}>
                Bu filmi/diziyi izlerken çektiğiniz fotoğrafları buraya ekleyebilirsiniz.
              </Text>
            ) : (
              <View style={styles.galleryGrid}>
                {memoryPhotos.map((uri, idx) => (
                  <Pressable
                    key={`${uri}_${idx}`}
                    onPress={() => setLightboxUri(uri)}
                    style={styles.galleryItem}
                  >
                    <SmartImage source={uri} style={styles.galleryImg} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <View style={styles.footerActions}>
            {movie.status === 'watched' ? (
              <PrimaryButton
                title="İzleneceklere Geri Al"
                variant="secondary"
                onPress={() => updateMovie(movie.id, { status: 'watchlist' })}
              />
            ) : null}
            <PrimaryButton
              title="Sil"
              variant="danger"
              icon="trash-2"
              onPress={handleDelete}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Tam Ekran Fotoğraf Görüntüleme */}
      <Modal
        visible={lightboxUri !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxUri(null)}
      >
        <View style={styles.lightboxBg}>
          <View
            style={[
              styles.lightboxTop,
              Platform.OS === 'web'
                ? ({ paddingTop: 'calc(14px + env(safe-area-inset-top, 0px))' } as any)
                : { paddingTop: Math.max(topInset, 16) },
            ]}
          >
            <Pressable
              onPress={() => setLightboxUri(null)}
              style={styles.lightboxBtn}
            >
              <AppIcon name="x" size={22} color="#FFF" />
            </Pressable>
            {lightboxUri && memoryPhotos.includes(lightboxUri) ? (
              <Pressable
                onPress={() => handleRemoveMemoryPhoto(lightboxUri)}
                style={styles.lightboxBtn}
              >
                <AppIcon name="trash-2" size={18} color="#FFF" />
              </Pressable>
            ) : null}
          </View>
          {lightboxUri ? (
            <SmartImage
              source={lightboxUri}
              style={styles.lightboxImg}
              contentFit="contain"
              backgroundColor="transparent"
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  customHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.bg,
    gap: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minWidth: 64,
  },
  backText: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
  customHeaderTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  headerSpacer: {
    minWidth: 64,
  },
  scroll: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    padding: spacing.lg,
    paddingBottom: 140,
  },
  missingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
    backgroundColor: colors.bg,
  },
  missingText: {
    fontSize: 16,
    color: colors.textSecondary,
  },
  heroCard: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 16,
    marginBottom: spacing.md,
  },
  posterWrap: {
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  poster: {
    width: 96,
    height: 140,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  posterPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  posterHint: {
    fontSize: 11.5,
    color: colors.textMuted,
  },
  heroInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  kindLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.gold,
    marginBottom: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 4,
  },
  addedBy: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 10,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  statusWatchlist: {
    backgroundColor: colors.surfaceMuted,
  },
  statusWatched: {
    backgroundColor: colors.successSoft,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusWatchlistText: {
    color: colors.textSecondary,
  },
  statusWatchedText: {
    color: colors.success,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: colors.textMuted,
  },
  bodyText: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
    marginTop: 8,
  },
  ctaTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 4,
  },
  ctaDesc: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inlineAction: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.gold,
  },
  inlineCancel: {
    fontSize: 13.5,
    color: colors.textSecondary,
  },
  avgRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 8,
    marginBottom: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  avgLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  watchedDate: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 2,
  },
  avgNumber: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.gold,
  },
  reviewBox: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 13,
  },
  partnerName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text,
  },
  partnerScore: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.gold,
  },
  reviewText: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
    marginTop: 6,
  },
  addPhotoSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  galleryEmpty: {
    fontSize: 13.5,
    color: colors.textSecondary,
    marginTop: 10,
  },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  galleryItem: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  galleryImg: {
    width: '100%',
    height: '100%',
  },
  footerActions: {
    gap: 10,
    marginTop: 6,
  },
  lightboxBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
  },
  lightboxTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  lightboxBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImg: {
    width: '100%',
    height: '80%',
  },
});
