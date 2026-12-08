import { Feather } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppInput, DateInput, PrimaryButton, RatingPicker, SegmentedControl } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import {
  formatDateTR,
  formatIsoToInputTR,
  getAverageRating,
  getTodayIso,
  getTodayTR,
  normalizeDateInput,
} from '../../lib/format';
import { pickSingleImage } from '../../lib/media';
import { colors, radius, spacing } from '../../theme/tokens';
import { PARTNERS, PartnerId } from '../../types/models';

export default function MovieDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { movies, settings, updateMovie, deleteMovie, uploadPhoto } = useApp();

  const movie = movies.find((m) => m.id === id);
  const [reviewAuthor, setReviewAuthor] = useState<PartnerId>(settings.activeUser);
  const isVildan = reviewAuthor === 'vildan';
  const selectedName = PARTNERS[reviewAuthor].name;

  const [formOpen, setFormOpen] = useState(false);
  const [watchedDate, setWatchedDate] = useState(getTodayTR());
  const [myRating, setMyRating] = useState<number | undefined>(undefined);
  const [myReview, setMyReview] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!movie) return;
    setWatchedDate(movie.watchedDate ? formatIsoToInputTR(movie.watchedDate) : getTodayTR());
    setMyRating(isVildan ? movie.ratingVildan : movie.ratingKerim);
    setMyReview(isVildan ? movie.reviewVildan || '' : movie.reviewKerim || '');
  }, [movie?.id, movie?.updatedAt, reviewAuthor, isVildan]);

  if (!movie) {
    return (
      <View style={styles.missingWrap}>
        <Text style={styles.missingText}>Film bulunamadı.</Text>
        <PrimaryButton title="Geri Dön" onPress={() => router.back()} />
      </View>
    );
  }

  const avg = getAverageRating(movie.ratingVildan, movie.ratingKerim);

  const handleSaveMyWatched = () => {
    const normalizedWatched = watchedDate.trim() ? normalizeDateInput(watchedDate) : getTodayIso();
    if (watchedDate.trim() && !normalizedWatched) {
      Alert.alert('Geçersiz Tarih', 'Tarihi GG.AA.YYYY şeklinde girin (ör. 15.06.2026).');
      return;
    }

    // Sadece aktif kullanıcının kendi puan ve yorumu güncellenir
    const personalPatch = isVildan
      ? {
          ratingVildan: myRating,
          reviewVildan: myReview.trim() || undefined,
        }
      : {
          ratingKerim: myRating,
          reviewKerim: myReview.trim() || undefined,
        };

    updateMovie(movie.id, {
      status: 'watched',
      watchedDate: normalizedWatched || getTodayIso(),
      ...personalPatch,
    });
    setFormOpen(false);
  };

  const handlePickPoster = async () => {
    const picked = await pickSingleImage();
    if (!picked) return;
    setUploading(true);
    try {
      const url = await uploadPhoto(picked);
      updateMovie(movie.id, { posterImage: url });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = () => {
    if (Platform.OS === 'web') {
      const ok = typeof window !== 'undefined' ? window.confirm(`"${movie.title}" kaydını silmek istediğine emin misin?`) : false;
      if (ok) {
        deleteMovie(movie.id);
        router.back();
      }
      return;
    }
    Alert.alert('Sil', `"${movie.title}" listeden silinsin mi?`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () => {
          deleteMovie(movie.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <>
      <Stack.Screen options={{ title: movie.title }} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <Pressable onPress={handlePickPoster} style={styles.posterWrap}>
            {movie.posterImage ? (
              <Image source={{ uri: movie.posterImage }} style={styles.poster} />
            ) : (
              <View style={[styles.poster, styles.posterPlaceholder]}>
                {uploading ? (
                  <ActivityIndicator size="small" color={colors.accent} />
                ) : (
                  <>
                    <Feather name="film" size={22} color={colors.textMuted} />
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
              onPress={() => setFormOpen(true)}
            />
          </View>
        ) : null}

        {movie.status === 'watched' && !formOpen ? (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardLabel}>PUANLAR & YORUMLAR</Text>
              <Pressable onPress={() => setFormOpen(true)}>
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
                onChange={setReviewAuthor}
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
              />

              <PrimaryButton title={`${selectedName} Olarak Kaydet`} onPress={handleSaveMyWatched} />
            </View>
          </View>
        ) : null}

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
    </>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    padding: spacing.lg,
    paddingBottom: 48,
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
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  partnerName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: colors.text,
  },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  lockText: {
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '500',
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
  lockedPreview: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  lockedPreviewTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  lockedPreviewSub: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 5,
    lineHeight: 18,
  },
  footerActions: {
    gap: 10,
    marginTop: 6,
  },
});
