import { router } from 'expo-router';
import React, { useMemo } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppIcon } from '../../components/Icon';
import { SmartImage } from '../../components/SmartImage';
import { useSafeTopPadding } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import {
  formatDateTR,
  formatShortDateTR,
  getDaysUntilSpecialDay,
  getRelationshipDuration,
} from '../../lib/format';
import { colors, radius, spacing } from '../../theme/tokens';
import { PARTNERS } from '../../types/models';

const DEFAULT_COUPLE_BG = require('../../../assets/couple-bg.jpg');

export default function HomeScreen() {
  const {
    todayKey,
    places,
    movies,
    specialDays,
    meta,
    settings,
    setActiveUser,
  } = useApp();
  const topInset = useSafeTopPadding();

  const duration = useMemo(
    () => getRelationshipDuration(meta.relationshipStartDate),
    [meta.relationshipStartDate, todayKey]
  );

  const stats = useMemo(() => {
    const plannedCount = places.filter((p) => p.status === 'planned').length;
    const watchlistCount = movies.filter((m) => m.status === 'watchlist').length;
    return { plannedCount, watchlistCount };
  }, [places, movies]);

  const upcomingSpecialDay = useMemo(() => {
    const list = specialDays
      .map((d) => ({
        day: d,
        remaining: getDaysUntilSpecialDay(d.date, d.recurring),
      }))
      .filter((x): x is { day: typeof specialDays[number]; remaining: number } =>
        x.remaining !== null && x.remaining >= 0
      )
      .sort((a, b) => a.remaining - b.remaining);
    return list[0] || null;
  }, [specialDays, todayKey]);

  const topSafeStyle =
    Platform.OS === 'web'
      ? ({ paddingTop: 'env(safe-area-inset-top, 0px)' } as any)
      : { paddingTop: topInset };

  return (
    <View style={styles.bgImage}>
      <SmartImage
        source={meta.couplePhoto || DEFAULT_COUPLE_BG}
        style={styles.absoluteBg}
        contentFit="cover"
        objectPosition="center 32%"
        priority="high"
        showLoader={false}
        backgroundColor={colors.heroBg}
      />
      <View style={styles.bgScrim}>
        {Platform.OS === 'web' ? (
          <View
            pointerEvents="none"
            style={
              {
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 'calc(env(safe-area-inset-top, 0px) + 28px)',
                backgroundImage:
                  'linear-gradient(to bottom, rgba(18,16,14,0.52) 0%, rgba(18,16,14,0) 100%)',
                zIndex: 1,
              } as any
            }
          />
        ) : null}
        <View style={[styles.safe, topSafeStyle]}>
          <ScrollView
            contentContainerStyle={[
              styles.container,
              Platform.OS === 'web'
                ? ({ paddingBottom: 'calc(96px + env(safe-area-inset-bottom, 0px))' } as any)
                : null,
            ]}
            showsVerticalScrollIndicator={false}
            bounces
            alwaysBounceVertical
          >
            {/* Üst Çubuk */}
            <View style={styles.header}>
              <View style={styles.brandPill}>
                <Text style={styles.brand}>VK</Text>
              </View>

              <Pressable
                onPress={() =>
                  setActiveUser(settings.activeUser === 'kerim' ? 'vildan' : 'kerim')
                }
                style={styles.userSwitch}
              >
                <View style={styles.userDot}>
                  <Text style={styles.userDotText}>
                    {PARTNERS[settings.activeUser].initial}
                  </Text>
                </View>
                <Text style={styles.userName}>{PARTNERS[settings.activeUser].name}</Text>
              </Pressable>
            </View>

            {/* Fotoğrafın yüzleri net görünsün diye ferah boşluk */}
            <View style={styles.photoSpacer} />

            {/* Alt Yarı Şeffaf İçerik Bloğu */}
            <View style={styles.bottomSheet}>
              {/* İlişki Sayacı */}
              <View style={styles.counterCard}>
                <View style={styles.counterTop}>
                  <Text style={styles.coupleLabel}>Vildan & Kerim</Text>
                  <Text style={styles.dateLabel}>
                    {formatDateTR(meta.relationshipStartDate)}
                  </Text>
                </View>
                <View style={styles.counterRow}>
                  <Text style={styles.counterNumber}>
                    {duration.totalDays.toLocaleString('tr-TR')}
                  </Text>
                  <Text style={styles.counterUnit}>gündür birlikte</Text>
                </View>
              </View>

              {/* İki Ana Kutu: Gidilecek & İzlenecek */}
              <View style={styles.twoBoxes}>
                <Pressable
                  onPress={() => router.push('/(tabs)/places')}
                  style={({ pressed }) => [styles.bigCard, pressed && styles.cardPressed]}
                >
                  <View style={styles.bigCardTop}>
                    <AppIcon name="map-pin" size={17} color={colors.text} />
                    <AppIcon name="chevron-right" size={15} color={colors.textMuted} />
                  </View>
                  <Text style={styles.bigNumber}>{stats.plannedCount}</Text>
                  <Text style={styles.bigLabel}>Gidilecek</Text>
                </Pressable>

                <Pressable
                  onPress={() => router.push('/(tabs)/movies')}
                  style={({ pressed }) => [styles.bigCard, pressed && styles.cardPressed]}
                >
                  <View style={styles.bigCardTop}>
                    <AppIcon name="film" size={17} color={colors.text} />
                    <AppIcon name="chevron-right" size={15} color={colors.textMuted} />
                  </View>
                  <Text style={styles.bigNumber}>{stats.watchlistCount}</Text>
                  <Text style={styles.bigLabel}>İzlenecek</Text>
                </Pressable>
              </View>

              {/* Yaklaşan Özel Gün */}
              {upcomingSpecialDay ? (
                <Pressable
                  onPress={() => router.push('/(tabs)/days')}
                  style={({ pressed }) => [styles.upcomingStrip, pressed && styles.cardPressed]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.upcomingTitle}>{upcomingSpecialDay.day.title}</Text>
                    <Text style={styles.upcomingDate}>
                      {formatShortDateTR(upcomingSpecialDay.day.date)}
                    </Text>
                  </View>
                  <View style={styles.countdownPill}>
                    <Text style={styles.countdownText}>
                      {upcomingSpecialDay.remaining === 0
                        ? 'Bugün'
                        : `${upcomingSpecialDay.remaining} gün`}
                    </Text>
                  </View>
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bgImage: {
    flex: 1,
    backgroundColor: colors.heroBg,
    position: 'relative',
    overflow: 'hidden',
  },
  absoluteBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  bgScrim: {
    flex: 1,
    backgroundColor: 'rgba(18, 16, 14, 0.16)',
  },
  safe: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: 126,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandPill: {
    backgroundColor: 'rgba(20, 18, 16, 0.55)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
  },
  brand: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#FFFFFF',
  },
  userSwitch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 253, 249, 0.9)',
    borderRadius: radius.full,
    paddingVertical: 5,
    paddingLeft: 5,
    paddingRight: 13,
  },
  userDot: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userDotText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  userName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.text,
  },
  photoSpacer: {
    minHeight: 190,
    flex: 1,
  },
  bottomSheet: {
    gap: 8,
  },
  counterCard: {
    backgroundColor: 'rgba(255, 253, 249, 0.9)',
    borderRadius: radius.xl,
    paddingHorizontal: 18,
    paddingVertical: 13,
  },
  counterTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  coupleLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  dateLabel: {
    fontSize: 12.5,
    color: colors.textMuted,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  counterNumber: {
    fontSize: 40,
    fontWeight: '700',
    letterSpacing: -1.5,
    color: colors.text,
  },
  counterUnit: {
    fontSize: 15.5,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  twoBoxes: {
    flexDirection: 'row',
    gap: 10,
  },
  bigCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 253, 249, 0.9)',
    borderRadius: radius.xl,
    padding: 14,
    minHeight: 96,
    justifyContent: 'space-between',
  },
  cardPressed: {
    opacity: 0.85,
  },
  bigCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bigNumber: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.8,
    color: colors.text,
    marginTop: 10,
  },
  bigLabel: {
    fontSize: 13.5,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  upcomingStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 253, 249, 0.9)',
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 12,
  },
  upcomingTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  upcomingDate: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 2,
  },
  countdownPill: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.full,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  countdownText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.text,
  },
});
