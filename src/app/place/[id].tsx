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
  formatCurrencyTRY,
  formatDateTR,
  formatIsoToInputTR,
  getAverageRating,
  getLinkLabel,
  getTodayIso,
  getTodayTR,
  normalizeDateInput,
} from '../../lib/format';
import {
  openExternalLink,
  openLocation,
  pickMultipleImages,
  pickSingleImage,
} from '../../lib/media';
import { colors, radius, spacing } from '../../theme/tokens';
import { PARTNERS, PartnerId, PlaceItem } from '../../types/models';

export default function PlaceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { places, settings, updatePlace, deletePlace, uploadPhoto } = useApp();
  const topInset = useSafeTopPadding();

  const place = places.find((p) => p.id === id);
  const [reviewAuthor, setReviewAuthor] = useState<PartnerId>(settings.activeUser);
  const isVildan = reviewAuthor === 'vildan';
  const selectedName = PARTNERS[reviewAuthor].name;

  // Değerlendirme / Gittik formu (Sadece aktif kullanıcının puan ve notu düzenlenir)
  const [reviewFormOpen, setReviewFormOpen] = useState(false);
  const [visitedDate, setVisitedDate] = useState(getTodayTR());
  const [costText, setCostText] = useState('');
  const [myRating, setMyRating] = useState<number | undefined>(undefined);
  const [myReview, setMyReview] = useState('');

  // Temel bilgi düzenleme modalı
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editPostUrl, setEditPostUrl] = useState('');
  const [editLocationText, setEditLocationText] = useState('');
  const [editLocationUrl, setEditLocationUrl] = useState('');
  const [editPlannedDate, setEditPlannedDate] = useState('');
  const [editNote, setEditNote] = useState('');

  // Fotoğraf yükleme ve tam ekran önizleme
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [lightboxUri, setLightboxUri] = useState<string | null>(null);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const editScrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  // Formlar açıldığındaki değerler: kaydederken sadece gerçekten değiştirilen alanlar gönderilir,
  // böylece form açıkken diğer telefonda yapılan değişiklikler ezilmez
  const reviewInitialRef = useRef<{
    visitedDate: string;
    costText: string;
    rating?: number;
    review: string;
  }>({ visitedDate: '', costText: '', review: '' });
  const editInitialRef = useRef({
    title: '',
    postUrl: '',
    locationText: '',
    locationUrl: '',
    plannedDate: '',
    note: '',
  });

  const goBackSafe = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/places');
    }
  };

  const scrollDetailForInput = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 180);
  };

  const scrollEditForInput = () => {
    setTimeout(() => {
      editScrollRef.current?.scrollToEnd({ animated: true });
    }, 180);
  };

  const syncReviewFields = (author: PartnerId) => {
    if (!place) return;
    const authorIsVildan = author === 'vildan';
    const initial = {
      visitedDate: place.visitedDate ? formatIsoToInputTR(place.visitedDate) : getTodayTR(),
      costText: place.cost !== undefined ? String(place.cost) : '',
      rating: authorIsVildan ? place.ratingVildan : place.ratingKerim,
      review: authorIsVildan ? place.reviewVildan || '' : place.reviewKerim || '',
    };
    reviewInitialRef.current = initial;
    setVisitedDate(initial.visitedDate);
    setCostText(initial.costText);
    setMyRating(initial.rating);
    setMyReview(initial.review);
  };

  const openReviewForm = () => {
    syncReviewFields(reviewAuthor);
    setReviewFormOpen(true);
  };

  const handleChangeReviewAuthor = (nextAuthor: PartnerId) => {
    setReviewAuthor(nextAuthor);
    syncReviewFields(nextAuthor);
  };

  if (!place) {
    return (
      <View style={styles.missingWrap}>
        <Text style={styles.missingText}>Mekan bulunamadı.</Text>
        <PrimaryButton title="Geri Dön" onPress={goBackSafe} />
      </View>
    );
  }

  const avg = getAverageRating(place.ratingVildan, place.ratingKerim);

  const openEditModal = () => {
    const initial = {
      title: place.title,
      postUrl: place.postUrl || '',
      locationText: place.locationText || '',
      locationUrl: place.locationUrl || '',
      plannedDate: place.plannedDate ? formatIsoToInputTR(place.plannedDate) : '',
      note: place.note || '',
    };
    editInitialRef.current = initial;
    setEditTitle(initial.title);
    setEditPostUrl(initial.postUrl);
    setEditLocationText(initial.locationText);
    setEditLocationUrl(initial.locationUrl);
    setEditPlannedDate(initial.plannedDate);
    setEditNote(initial.note);
    setEditModalOpen(true);
  };

  const handleSaveBasicInfo = () => {
    if (!editTitle.trim()) {
      showAlert('Eksik Bilgi', 'Mekan adı boş bırakılamaz.');
      return;
    }
    const normalizedPlanned = editPlannedDate.trim() ? normalizeDateInput(editPlannedDate) : null;
    if (editPlannedDate.trim() && !normalizedPlanned) {
      showAlert('Geçersiz Tarih', 'Tarihi GG.AA.YYYY formatında yazın (ör. 15.06.2026).');
      return;
    }
    const initial = editInitialRef.current;
    const patch: Partial<PlaceItem> = {};
    if (editTitle !== initial.title) patch.title = editTitle.trim();
    if (editPostUrl !== initial.postUrl) patch.postUrl = editPostUrl.trim() || undefined;
    if (editLocationText !== initial.locationText) {
      patch.locationText = editLocationText.trim() || undefined;
    }
    if (editLocationUrl !== initial.locationUrl) {
      patch.locationUrl = editLocationUrl.trim() || undefined;
    }
    if (editPlannedDate !== initial.plannedDate) patch.plannedDate = normalizedPlanned || undefined;
    if (editNote !== initial.note) patch.note = editNote.trim() || undefined;
    updatePlace(place.id, patch);
    setEditModalOpen(false);
  };

  const handleSaveMyReview = () => {
    const normalizedVisited = visitedDate.trim() ? normalizeDateInput(visitedDate) : getTodayIso();
    if (visitedDate.trim() && !normalizedVisited) {
      showAlert('Geçersiz Tarih', 'Gidilen tarihi GG.AA.YYYY şeklinde girin (ör. 15.06.2026).');
      return;
    }
    const cleanCost = costText.replace(/[^0-9.,]/g, '').replace(',', '.');
    const parsedCost = cleanCost ? Number(cleanCost) : undefined;

    // Sadece seçili kişinin kendi puan ve notu ile formda gerçekten değiştirilen ortak alanlar
    // gönderilir; diğer kişinin aynı anda girdiği puan/harcama korunur
    const initial = reviewInitialRef.current;
    const patch: Partial<PlaceItem> = { status: 'visited' };
    if (!place.visitedDate || visitedDate !== initial.visitedDate) {
      patch.visitedDate = normalizedVisited || getTodayIso();
    }
    if (costText !== initial.costText) {
      patch.cost = parsedCost !== undefined && !Number.isNaN(parsedCost) ? parsedCost : undefined;
    }
    if (myRating !== initial.rating) {
      if (isVildan) patch.ratingVildan = myRating;
      else patch.ratingKerim = myRating;
    }
    if (myReview !== initial.review) {
      if (isVildan) patch.reviewVildan = myReview.trim() || undefined;
      else patch.reviewKerim = myReview.trim() || undefined;
    }

    updatePlace(place.id, patch);
    setReviewFormOpen(false);
  };

  const handleRevertToPlanned = () => {
    updatePlace(place.id, { status: 'planned' });
  };

  const handleChangeCover = async () => {
    const picked = await pickSingleImage();
    if (!picked) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadPhoto(picked);
      updatePlace(place.id, { coverImage: url });
    } catch (err: any) {
      showAlert('Yüklenemedi', err?.message || 'Fotoğraf yüklenemedi.');
    } finally {
      setUploadingPhoto(false);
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
        updatePlace(place.id, (current) => ({
          memoryPhotos: [...current.memoryPhotos, ...uploaded],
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
      updatePlace(place.id, (current) => ({
        memoryPhotos: current.memoryPhotos.filter((u) => u !== uriToRemove),
      }));
      if (lightboxUri === uriToRemove) setLightboxUri(null);
    });
  };

  const handleDelete = () => {
    confirmDialog('Mekanı Sil', `"${place.title}" tamamen silinsin mi?`, 'Sil', () => {
      deletePlace(place.id);
      goBackSafe();
    });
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
          {place.title}
        </Text>

        <Pressable onPress={openEditModal} style={styles.editBtn} hitSlop={8}>
          <Text style={styles.headerEdit}>Düzenle</Text>
        </Pressable>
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
        {/* Kapak Fotoğrafı */}
        {place.coverImage ? (
          <View style={styles.coverWrap}>
            <Pressable onPress={() => setLightboxUri(place.coverImage!)}>
              <SmartImage source={place.coverImage} style={styles.coverImg} priority="high" />
            </Pressable>
            <Pressable onPress={handleChangeCover} style={styles.coverEditBtn}>
              <AppIcon name="camera" size={14} color="#FFF" />
              <Text style={styles.coverEditText}>Değiştir</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={handleChangeCover}
            disabled={uploadingPhoto}
            style={styles.emptyCoverBtn}
          >
            {uploadingPhoto ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <>
                <AppIcon name="image" size={16} color={colors.textSecondary} />
                <Text style={styles.emptyCoverText}>Kapak fotoğrafı ekle</Text>
              </>
            )}
          </Pressable>
        )}

        {/* Başlık ve Durum */}
        <View style={styles.headerBlock}>
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.statusBadge,
                place.status === 'visited'
                  ? styles.statusVisited
                  : styles.statusPlanned,
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  place.status === 'visited'
                    ? styles.statusVisitedText
                    : styles.statusPlannedText,
                ]}
              >
                {place.status === 'visited' ? 'Gidildi' : 'Gidilecek'}
              </Text>
            </View>
            <Text style={styles.subMetaInline}>
              {PARTNERS[place.addedBy].name} ekledi
              {place.plannedDate ? ` · Plan: ${formatDateTR(place.plannedDate)}` : ''}
            </Text>
          </View>

          <Text style={styles.title}>{place.title}</Text>
        </View>

        {/* Hızlı Link Butonları (Instagram / Harita) */}
        {(place.postUrl || place.locationUrl || place.locationText) ? (
          <View style={styles.quickLinksRow}>
            {place.postUrl ? (
              <Pressable
                onPress={() => openExternalLink(place.postUrl)}
                style={styles.quickLinkBtn}
              >
                <AppIcon name="external-link" size={15} color={colors.text} />
                <Text style={styles.quickLinkText}>{getLinkLabel(place.postUrl)}</Text>
              </Pressable>
            ) : null}

            {(place.locationUrl || place.locationText) ? (
              <Pressable
                onPress={() => openLocation(place.locationUrl, place.locationText)}
                style={styles.quickLinkBtn}
              >
                <AppIcon name="map-pin" size={15} color={colors.text} />
                <Text style={styles.quickLinkText} numberOfLines={1}>
                  {place.locationText || 'Haritada Aç'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Gitmeden Önceki Not */}
        {place.note ? (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>ÖNERİ NOTU</Text>
            <Text style={styles.bodyText}>{place.note}</Text>
          </View>
        ) : null}

        {/* Gittik / Değerlendirme Alanı */}
        {place.status === 'planned' && !reviewFormOpen ? (
          <View style={styles.ctaCard}>
            <Text style={styles.ctaTitle}>Buraya gittiniz mi?</Text>
            <Text style={styles.ctaDesc}>
              Gittiğinizde kendi puanını ve kendi notunu ekleyebilir, harcamayı ve date fotoğraflarını kaydedebilirsin.
            </Text>
            <PrimaryButton
              title="Gittik! Puan ve Not Ekle"
              icon="check"
              onPress={openReviewForm}
            />
          </View>
        ) : null}

        {place.status === 'visited' && !reviewFormOpen ? (
          <View style={styles.card}>
            <View style={styles.cardRowBetween}>
              <Text style={styles.cardLabel}>DATE DEĞERLENDİRMESİ</Text>
              <Pressable onPress={openReviewForm}>
                <Text style={styles.inlineAction}>Puanla / Düzenle</Text>
              </Pressable>
            </View>

            <View style={styles.reviewMetrics}>
              <View style={styles.metricBox}>
                <Text style={styles.metricVal}>{avg !== null ? `${avg} / 10` : '—'}</Text>
                <Text style={styles.metricSub}>Ortalama</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricVal}>
                  {place.cost !== undefined ? formatCurrencyTRY(place.cost) : '—'}
                </Text>
                <Text style={styles.metricSub}>Harcama</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricVal}>
                  {place.visitedDate
                    ? formatDateTR(place.visitedDate).split(' ').slice(0, 2).join(' ')
                    : '—'}
                </Text>
                <Text style={styles.metricSub}>Tarih</Text>
              </View>
            </View>

            {/* Vildan'ın Puanı ve Notu */}
            <View style={styles.personalBox}>
              <View style={styles.cardRowBetween}>
                <Text style={styles.partnerName}>Vildan</Text>
                <Text style={styles.partnerScore}>
                  {place.ratingVildan ? `${place.ratingVildan} / 10` : 'Puan yok'}
                </Text>
              </View>
              <Text style={styles.personalNote}>
                {place.reviewVildan || 'Henüz not eklemedi.'}
              </Text>
            </View>

            {/* Kerim'in Puanı ve Notu */}
            <View style={[styles.personalBox, { marginTop: 10 }]}>
              <View style={styles.cardRowBetween}>
                <Text style={styles.partnerName}>Kerim</Text>
                <Text style={styles.partnerScore}>
                  {place.ratingKerim ? `${place.ratingKerim} / 10` : 'Puan yok'}
                </Text>
              </View>
              <Text style={styles.personalNote}>
                {place.reviewKerim || 'Henüz not eklemedi.'}
              </Text>
            </View>

            {place.reviewNote && !place.reviewVildan && !place.reviewKerim ? (
              <View style={[styles.personalBox, { marginTop: 10 }]}>
                <Text style={styles.personalNote}>{place.reviewNote}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Kişi Seçmeli Değerlendirme Formu */}
        {reviewFormOpen ? (
          <View style={styles.card}>
            <View style={styles.cardRowBetween}>
              <Text style={styles.cardLabel}>PUAN & NOT EKLE</Text>
              <Pressable onPress={() => setReviewFormOpen(false)}>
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
                label="Gidilen Tarih"
                value={visitedDate}
                onChangeText={setVisitedDate}
              />
              <AppInput
                label="Toplam Harcama (₺)"
                value={costText}
                onChangeText={setCostText}
                placeholder="Örn. 1250"
                keyboardType="numeric"
              />

              <RatingPicker
                label={`${selectedName}'in Puanı`}
                value={myRating}
                onChange={setMyRating}
              />

              <AppInput
                label={`${selectedName}'in Notu`}
                value={myReview}
                onChangeText={setMyReview}
                placeholder="Burayla ilgili düşünceni ve anını yaz..."
                multiline
                onFocus={scrollDetailForInput}
              />

              <PrimaryButton title={`${selectedName} Olarak Kaydet`} onPress={handleSaveMyReview} />
            </View>
          </View>
        ) : null}

        {/* Date Fotoğrafları Galerisi */}
        <View style={styles.card}>
          <View style={styles.cardRowBetween}>
            <Text style={styles.cardLabel}>
              DATE FOTOĞRAFLARI ({place.memoryPhotos.length})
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

          {place.memoryPhotos.length === 0 ? (
            <Text style={styles.galleryEmpty}>
              Bu date’ten çektiğiniz fotoğrafları buraya ekleyebilirsiniz.
            </Text>
          ) : (
            <View style={styles.galleryGrid}>
              {place.memoryPhotos.map((uri, idx) => (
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

        {/* Alt İşlemler */}
        <View style={styles.footerActions}>
          {place.status === 'visited' ? (
            <PrimaryButton
              title="Gidileceklere Geri Al"
              variant="secondary"
              onPress={handleRevertToPlanned}
            />
          ) : null}
          <PrimaryButton
            title="Mekanı Sil"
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
            {lightboxUri && place.memoryPhotos.includes(lightboxUri) ? (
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

      {/* Temel Bilgi Düzenleme Modalı */}
      <Modal
        visible={editModalOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setEditModalOpen(false)}
      >
        <View style={[styles.modalSafe, { paddingTop: topInset }]}>
          <WebStatusBarSpacer />
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
          >
            <View style={styles.modalHeader}>
              <Pressable onPress={() => setEditModalOpen(false)}>
                <Text style={styles.modalCancel}>Vazgeç</Text>
              </Pressable>
              <Text style={styles.modalTitle}>Mekanı Düzenle</Text>
              <Pressable onPress={handleSaveBasicInfo}>
                <Text style={styles.modalSave}>Kaydet</Text>
              </Pressable>
            </View>
            <ScrollView
              ref={editScrollRef}
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
            >
              <AppInput
                label="Mekan / Date Adı"
                value={editTitle}
                onChangeText={setEditTitle}
              />
              <AppInput
                label="Post Linki"
                value={editPostUrl}
                onChangeText={setEditPostUrl}
                autoCapitalize="none"
                keyboardType="url"
              />
              <AppInput
                label="Konum / Semt"
                value={editLocationText}
                onChangeText={setEditLocationText}
              />
              <AppInput
                label="Harita Linki"
                value={editLocationUrl}
                onChangeText={setEditLocationUrl}
                autoCapitalize="none"
                keyboardType="url"
              />
              <DateInput
                label="Planlanan Tarih"
                value={editPlannedDate}
                onChangeText={setEditPlannedDate}
              />
              <AppInput
                label="Not"
                value={editNote}
                onChangeText={setEditNote}
                multiline
                onFocus={scrollEditForInput}
              />
              <PrimaryButton title="Değişiklikleri Kaydet" onPress={handleSaveBasicInfo} />
            </ScrollView>
          </KeyboardAvoidingView>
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
  editBtn: {
    minWidth: 64,
    alignItems: 'flex-end',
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
  headerEdit: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  coverWrap: {
    position: 'relative',
    marginBottom: spacing.md,
  },
  coverImg: {
    width: '100%',
    height: 210,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
  },
  coverEditBtn: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(20, 20, 20, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  coverEditText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFF',
  },
  emptyCoverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingVertical: 14,
    marginBottom: spacing.md,
  },
  emptyCoverText: {
    fontSize: 13.5,
    color: colors.textSecondary,
  },
  headerBlock: {
    marginBottom: spacing.md,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusPlanned: {
    backgroundColor: colors.surfaceMuted,
  },
  statusVisited: {
    backgroundColor: colors.successSoft,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  statusPlannedText: {
    color: colors.textSecondary,
  },
  statusVisitedText: {
    color: colors.success,
  },
  subMetaInline: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.text,
  },
  quickLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: spacing.md,
  },
  quickLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 13,
    paddingVertical: 10,
    maxWidth: '100%',
  },
  quickLinkText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.text,
    flexShrink: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardRowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: colors.textMuted,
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
  bodyText: {
    fontSize: 15,
    color: colors.text,
    lineHeight: 22,
    marginTop: 8,
  },
  ctaCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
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
  reviewMetrics: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    marginBottom: 12,
  },
  metricBox: {
    flex: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  metricVal: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  metricSub: {
    fontSize: 11.5,
    color: colors.textSecondary,
    marginTop: 2,
  },
  personalBox: {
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
  personalNote: {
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
    marginTop: 8,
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
});
