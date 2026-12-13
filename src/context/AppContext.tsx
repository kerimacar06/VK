import AsyncStorage from '@react-native-async-storage/async-storage';
import { SupabaseClient } from '@supabase/supabase-js';
import { Image as ExpoImage } from 'expo-image';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform } from 'react-native';
import { generateId, getTodayIso } from '../lib/format';
import { PickedImage } from '../lib/media';
import { applyPatch, mergeRecords, recordsEqual, stampNewRecord, SyncRecord } from '../lib/merge';
import {
  createSupabase,
  deleteStoragePhotos,
  fetchRoomRows,
  RemoteRow,
  subscribeToRoom,
  SyncItemKind,
  registerPushSubscription,
  uploadImageOrFallback,
  upsertRoomRow,
} from '../lib/sync';
import {
  LocalSettings,
  MovieItem,
  PartnerId,
  PlaceItem,
  PushRegistration,
  SharedMeta,
  SpecialDay,
  SyncStatus,
} from '../types/models';

const STORAGE_KEY_DATA = '@vk_app_data_v3';
const STORAGE_KEY_SETTINGS = '@vk_app_settings_v1';
const STORAGE_KEY_DELETED = '@vk_app_deleted_v1';

const ENV_SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const ENV_SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
const ENV_ROOM_CODE = process.env.EXPO_PUBLIC_ROOM_CODE || 'VK-2026';

interface PersistedData {
  places: PlaceItem[];
  movies: MovieItem[];
  specialDays: SpecialDay[];
  meta: SharedMeta;
}

interface PendingDelete {
  id: string;
  kind: SyncItemKind;
  deletedAt: string;
}

const DEFAULT_SETTINGS: LocalSettings = {
  activeUser: 'kerim',
  roomCode: ENV_ROOM_CODE,
  supabaseUrl: ENV_SUPABASE_URL,
  supabaseAnonKey: ENV_SUPABASE_KEY,
};

const SEED_TIMESTAMP = '2024-01-01T00:00:00.000Z';

function createInitialData(): PersistedData {
  return {
    places: [],
    movies: [],
    specialDays: [
      {
        id: 'special_anniversary',
        title: 'Yıldönümümüz',
        date: '2024-10-20',
        recurring: true,
        note: 'Sevgili olduğumuz gün',
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      {
        id: 'special_first_met',
        title: 'Tanışma Günümüz',
        date: '2024-08-21',
        recurring: true,
        note: 'İlk tanıştığımız gün',
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      {
        id: 'special_vildan_bday',
        title: "Vildan'ın Doğum Günü",
        date: '2005-10-09',
        recurring: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
      {
        id: 'special_kerim_bday',
        title: "Kerim'in Doğum Günü",
        date: '2003-04-03',
        recurring: true,
        createdAt: SEED_TIMESTAMP,
        updatedAt: SEED_TIMESTAMP,
      },
    ],
    meta: {
      id: 'shared_meta',
      relationshipStartDate: '2024-10-20',
      updatedAt: SEED_TIMESTAMP,
    },
  };
}

function normalizePlace(raw: PlaceItem): PlaceItem {
  return {
    ...raw,
    memoryPhotos: Array.isArray(raw.memoryPhotos) ? raw.memoryPhotos : [],
  };
}

function normalizeMovie(raw: MovieItem): MovieItem {
  return {
    ...raw,
    memoryPhotos: Array.isArray(raw.memoryPhotos) ? raw.memoryPhotos : [],
  };
}

type PatchInput<T> = Partial<T> | ((current: T) => Partial<T>);

// Uzaktan gelen kaydı yerel listeyle birleştirir. Liste değişmediyse nextList null döner.
function mergeIntoList<T extends SyncRecord>(
  list: T[],
  incoming: T,
  normalize: (raw: T) => T
): { nextList: T[] | null; merged: T } {
  const idx = list.findIndex((item) => item.id === incoming.id);
  if (idx === -1) {
    return { nextList: [incoming, ...list], merged: incoming };
  }
  const merged = normalize(mergeRecords(list[idx], incoming));
  if (recordsEqual(merged, list[idx])) {
    return { nextList: null, merged };
  }
  const nextList = [...list];
  nextList[idx] = merged;
  return { nextList, merged };
}

interface AppContextValue {
  ready: boolean;
  todayKey: string;
  places: PlaceItem[];
  movies: MovieItem[];
  specialDays: SpecialDay[];
  meta: SharedMeta;
  settings: LocalSettings;
  syncStatus: SyncStatus;
  syncError: string | null;

  addPlace: (
    input: Omit<PlaceItem, 'id' | 'createdAt' | 'updatedAt' | 'memoryPhotos'> & {
      memoryPhotos?: string[];
    }
  ) => PlaceItem;
  updatePlace: (id: string, patch: PatchInput<PlaceItem>) => void;
  deletePlace: (id: string) => void;

  addMovie: (input: Omit<MovieItem, 'id' | 'createdAt' | 'updatedAt'>) => MovieItem;
  updateMovie: (id: string, patch: PatchInput<MovieItem>) => void;
  deleteMovie: (id: string) => void;

  addSpecialDay: (input: Omit<SpecialDay, 'id' | 'createdAt' | 'updatedAt'>) => SpecialDay;
  updateSpecialDay: (id: string, patch: Partial<SpecialDay>) => void;
  deleteSpecialDay: (id: string) => void;

  updateRelationshipStartDate: (dateIso: string) => void;
  updateCouplePhoto: (uri?: string) => void;
  updateSettings: (patch: Partial<LocalSettings>) => void;
  setActiveUser: (user: PartnerId) => void;
  uploadPhoto: (picked: PickedImage) => Promise<string>;
  forceSyncNow: () => Promise<void>;
  registerPushDevice: (registration: PushRegistration, owner: PartnerId) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [todayKey, setTodayKey] = useState(getTodayIso());
  const [places, setPlaces] = useState<PlaceItem[]>([]);
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [specialDays, setSpecialDays] = useState<SpecialDay[]>([]);
  const [meta, setMeta] = useState<SharedMeta>({
    id: 'shared_meta',
    relationshipStartDate: '2024-10-20',
    updatedAt: SEED_TIMESTAMP,
  });
  const [settings, setSettings] = useState<LocalSettings>(DEFAULT_SETTINGS);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline');
  const [syncError, setSyncError] = useState<string | null>(null);

  const clientRef = useRef<SupabaseClient | null>(null);
  const syncingRef = useRef(false);
  const settingsRef = useRef<LocalSettings>(settings);
  const dataRef = useRef<PersistedData>({ places, movies, specialDays, meta });

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // dataRef her zaman en güncel veriyi tutar; state onun ekrana yansıması.
  // Böylece art arda gelen güncellemeler (yerel + Realtime) birbirini ezmez.
  const commitData = useCallback((next: Partial<PersistedData>) => {
    dataRef.current = { ...dataRef.current, ...next };
    if (next.places) setPlaces(next.places);
    if (next.movies) setMovies(next.movies);
    if (next.specialDays) setSpecialDays(next.specialDays);
    if (next.meta) setMeta(next.meta);
  }, []);

  const pendingDeletesRef = useRef<Record<string, PendingDelete>>({});
  const prefetchedUrlsRef = useRef<Set<string>>(new Set());

  const persistPendingDeletes = useCallback(() => {
    AsyncStorage.setItem(
      STORAGE_KEY_DELETED,
      JSON.stringify(pendingDeletesRef.current)
    ).catch(() => {});
  }, []);

  // İlk yükleme: AsyncStorage
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [rawData, rawSettings, rawDeleted] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY_DATA),
          AsyncStorage.getItem(STORAGE_KEY_SETTINGS),
          AsyncStorage.getItem(STORAGE_KEY_DELETED),
        ]);

        if (!mounted) return;

        if (rawDeleted) {
          try {
            pendingDeletesRef.current = JSON.parse(rawDeleted) || {};
          } catch {
            pendingDeletesRef.current = {};
          }
        }

        if (rawData) {
          const parsed = JSON.parse(rawData) as PersistedData;
          commitData({
            places: (parsed.places || []).map(normalizePlace),
            movies: (parsed.movies || []).map(normalizeMovie),
            specialDays: parsed.specialDays || [],
            ...(parsed.meta ? { meta: parsed.meta } : {}),
          });
        } else {
          const seed = createInitialData();
          commitData(seed);
          await AsyncStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(seed));
        }

        if (rawSettings) {
          const parsedSettings = JSON.parse(rawSettings) as Partial<LocalSettings>;
          setSettings({
            ...DEFAULT_SETTINGS,
            ...parsedSettings,
            supabaseUrl: parsedSettings.supabaseUrl || ENV_SUPABASE_URL,
            supabaseAnonKey: parsedSettings.supabaseAnonKey || ENV_SUPABASE_KEY,
            roomCode: parsedSettings.roomCode || ENV_ROOM_CODE,
          });
        }
      } catch {
        commitData(createInitialData());
      } finally {
        if (mounted) setReady(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [commitData]);

  // Uygulama açıkken gece yarısı geçerse sayaçlar yeni güne geçsin
  useEffect(() => {
    const timer = setInterval(() => {
      const today = getTodayIso();
      setTodayKey((prev) => (prev === today ? prev : today));
    }, 30 * 1000);
    return () => clearInterval(timer);
  }, []);

  // Yerel veriyi otomatik kaydet
  useEffect(() => {
    if (!ready) return;
    const payload: PersistedData = { places, movies, specialDays, meta };
    AsyncStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(payload)).catch(() => {});
  }, [ready, places, movies, specialDays, meta]);

  // Ayarları otomatik kaydet
  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings)).catch(() => {});
  }, [ready, settings]);

  // Tüm kapak ve afiş fotoğraflarını arka planda önceden önbelleğe al (0ms geçiş için)
  useEffect(() => {
    if (!ready) return;
    const candidates: string[] = [];
    if (meta.couplePhoto) candidates.push(meta.couplePhoto);
    places.forEach((p) => {
      if (p.coverImage) candidates.push(p.coverImage);
    });
    movies.forEach((m) => {
      if (m.posterImage) candidates.push(m.posterImage);
    });

    const freshUrls = candidates.filter(
      (u) => /^https?:\/\//i.test(u) && !prefetchedUrlsRef.current.has(u)
    );
    if (freshUrls.length === 0) return;

    freshUrls.forEach((u) => prefetchedUrlsRef.current.add(u));

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        freshUrls.forEach((u) => {
          const img = new window.Image();
          img.decoding = 'async';
          img.src = u;
        });
      }
    } else {
      ExpoImage.prefetch(freshUrls, 'memory-disk').catch(() => {});
    }
  }, [ready, meta.couplePhoto, places, movies]);

  const syncPushItem = useCallback(
    (kind: SyncItemKind, id: string, payload: any, deleted = false) => {
      const client = clientRef.current;
      const room = settingsRef.current.roomCode.trim();
      if (!client || !room) return;
      upsertRoomRow(client, room, kind, id, payload, deleted)
        .then(() => {
          if (deleted && pendingDeletesRef.current[id]) {
            delete pendingDeletesRef.current[id];
            persistPendingDeletes();
          }
        })
        .catch(() => {
          // Offline durumunda pendingDeletesRef & runInitialSync sonraki açılışta otomatik yeniden dener
        });
    },
    [persistPendingDeletes]
  );

  // Uzaktaki satırı yerelle alan alan birleştirir. Yerelde buluta henüz gitmemiş
  // bir değişiklik varsa (ör. iki kişi aynı anda puan verdiyse) birleşmiş hali geri gönderir.
  const applyRemoteRow = useCallback(
    (row: RemoteRow) => {
      const remoteStamp = row.payload?.updatedAt || row.updated_at || '';

      // Eğer yerelde daha yeni silindiyse, eski uzaktaki satır onu diriltmesin
      const pendingDel = pendingDeletesRef.current[row.id];
      if (pendingDel && !row.deleted && pendingDel.deletedAt > remoteStamp) {
        return;
      }

      const current = dataRef.current;

      if (row.kind === 'meta') {
        if (row.deleted) return;
        const incoming = row.payload as SharedMeta;
        const merged = mergeRecords(current.meta, incoming);
        if (!recordsEqual(merged, current.meta)) commitData({ meta: merged });
        if (!recordsEqual(merged, incoming)) syncPushItem('meta', merged.id, merged, false);
        return;
      }

      if (row.kind === 'place') {
        if (row.deleted) {
          if (current.places.some((p) => p.id === row.id)) {
            commitData({ places: current.places.filter((p) => p.id !== row.id) });
          }
          return;
        }
        const incoming = normalizePlace(row.payload as PlaceItem);
        const { nextList, merged } = mergeIntoList(current.places, incoming, normalizePlace);
        if (nextList) commitData({ places: nextList });
        if (!recordsEqual(merged, incoming)) syncPushItem('place', merged.id, merged, false);
      } else if (row.kind === 'movie') {
        if (row.deleted) {
          if (current.movies.some((m) => m.id === row.id)) {
            commitData({ movies: current.movies.filter((m) => m.id !== row.id) });
          }
          return;
        }
        const incoming = normalizeMovie(row.payload as MovieItem);
        const { nextList, merged } = mergeIntoList(current.movies, incoming, normalizeMovie);
        if (nextList) commitData({ movies: nextList });
        if (!recordsEqual(merged, incoming)) syncPushItem('movie', merged.id, merged, false);
      } else if (row.kind === 'special_day') {
        if (row.deleted) {
          if (current.specialDays.some((d) => d.id === row.id)) {
            commitData({ specialDays: current.specialDays.filter((d) => d.id !== row.id) });
          }
          return;
        }
        const incoming = row.payload as SpecialDay;
        const { nextList, merged } = mergeIntoList(current.specialDays, incoming, (d) => d);
        if (nextList) commitData({ specialDays: nextList });
        if (!recordsEqual(merged, incoming)) syncPushItem('special_day', merged.id, merged, false);
      }
    },
    [commitData, syncPushItem]
  );

  const runInitialSync = useCallback(
    async (client: SupabaseClient, roomCode: string, silent = false) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      if (!silent) {
        setSyncStatus('connecting');
        setSyncError(null);
      }
      try {
        // Önce bekleyen çevrimdışı silmeleri buluta uygula
        const pendingDeletes = Object.values(pendingDeletesRef.current);
        for (const del of pendingDeletes) {
          try {
            await upsertRoomRow(
              client,
              roomCode,
              del.kind,
              del.id,
              { id: del.id, updatedAt: del.deletedAt },
              true
            );
            delete pendingDeletesRef.current[del.id];
          } catch {
            // Sonraki denemede tekrar gönderilir
          }
        }
        persistPendingDeletes();

        const rows = await fetchRoomRows(client, roomCode);
        const remoteIds = new Set(rows.map((r) => r.id));

        // Uzaktaki satırları yerelle birleştir; yerelde daha yeni alan varsa
        // applyRemoteRow birleşmiş hali buluta geri gönderir
        rows.forEach((r) => applyRemoteRow(r));

        // Bulutta hiç olmayan yerel kayıtları yükle
        const current = dataRef.current;
        const pushPromises: Promise<void>[] = [];
        const isMissing = (id: string) => !remoteIds.has(id) && !pendingDeletesRef.current[id];

        current.places.forEach((p) => {
          if (isMissing(p.id)) {
            pushPromises.push(upsertRoomRow(client, roomCode, 'place', p.id, p, false));
          }
        });
        current.movies.forEach((m) => {
          if (isMissing(m.id)) {
            pushPromises.push(upsertRoomRow(client, roomCode, 'movie', m.id, m, false));
          }
        });
        current.specialDays.forEach((d) => {
          if (isMissing(d.id)) {
            pushPromises.push(upsertRoomRow(client, roomCode, 'special_day', d.id, d, false));
          }
        });
        if (isMissing(current.meta.id)) {
          pushPromises.push(
            upsertRoomRow(client, roomCode, 'meta', current.meta.id, current.meta, false)
          );
        }

        if (pushPromises.length > 0) {
          await Promise.allSettled(pushPromises);
        }
        setSyncStatus('connected');
        setSyncError(null);
      } catch (err: any) {
        if (!silent) {
          setSyncStatus('error');
          setSyncError(err?.message || 'Bağlantı kurulamadı.');
        }
      } finally {
        syncingRef.current = false;
      }
    },
    [applyRemoteRow, persistPendingDeletes]
  );

  // Supabase Realtime + arka plandan dönüşte / internet gelince otomatik eşitleme
  useEffect(() => {
    if (!ready) return;
    const url = settings.supabaseUrl.trim();
    const key = settings.supabaseAnonKey.trim();
    const room = settings.roomCode.trim();

    if (!url || !key || !room) {
      clientRef.current = null;
      Promise.resolve().then(() => {
        setSyncStatus('offline');
        setSyncError(null);
      });
      return;
    }

    const client = createSupabase(url, key);
    if (!client) {
      clientRef.current = null;
      Promise.resolve().then(() => {
        setSyncStatus('error');
        setSyncError('Geçersiz Supabase bağlantısı.');
      });
      return;
    }

    clientRef.current = client;
    Promise.resolve().then(() => {
      runInitialSync(client, room, false);
    });

    const channel = subscribeToRoom(
      client,
      room,
      (row) => applyRemoteRow(row),
      (connected) => {
        if (connected) {
          setSyncStatus('connected');
        }
      }
    );

    const onResume = () => {
      setTodayKey(getTodayIso());
      runInitialSync(client, room, true);
    };

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        onResume();
      }
    });

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        onResume();
      }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
      window.addEventListener('online', onResume);
      window.addEventListener('focus', onResume);
    }

    return () => {
      appStateSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener('online', onResume);
        window.removeEventListener('focus', onResume);
      }
      client.removeChannel(channel);
    };
  }, [ready, settings.supabaseUrl, settings.supabaseAnonKey, settings.roomCode, runInitialSync, applyRemoteRow]);

  const forceSyncNow = useCallback(async () => {
    if (!clientRef.current || !settingsRef.current.roomCode.trim()) return;
    await runInitialSync(clientRef.current, settingsRef.current.roomCode.trim(), false);
  }, [runInitialSync]);

  // CRUD: Places (dataRef üzerinden senkron hesaplama — art arda çağrılarda asla kayıp olmaz)
  const addPlace = useCallback(
    (
      input: Omit<PlaceItem, 'id' | 'createdAt' | 'updatedAt' | 'memoryPhotos'> & {
        memoryPhotos?: string[];
      }
    ) => {
      const now = new Date().toISOString();
      const item: PlaceItem = stampNewRecord(
        normalizePlace({
          ...input,
          id: generateId('place'),
          memoryPhotos: input.memoryPhotos || [],
          createdAt: now,
          updatedAt: now,
        })
      );
      commitData({ places: [item, ...dataRef.current.places] });
      syncPushItem('place', item.id, item, false);
      return item;
    },
    [commitData, syncPushItem]
  );

  // patch bir fonksiyon olabilir: o zaman kaydın o anki en güncel halinden hesaplanır
  // (ör. foto yüklenirken diğer telefondan eklenen fotoğraflar kaybolmasın diye)
  const updatePlace = useCallback(
    (id: string, patchInput: PatchInput<PlaceItem>) => {
      const existing = dataRef.current.places.find((p) => p.id === id);
      if (!existing) return;

      const patch = typeof patchInput === 'function' ? patchInput(existing) : patchInput;
      const patched = applyPatch(existing, patch, new Date().toISOString());
      if (!patched) return;
      const updatedItem = normalizePlace(patched);

      // Değiştirilen veya kaldırılan eski Storage fotoğraflarını temizle
      const removedUrls: string[] = [];
      if (existing.coverImage && existing.coverImage !== updatedItem.coverImage) {
        removedUrls.push(existing.coverImage);
      }
      const nextSet = new Set(updatedItem.memoryPhotos);
      existing.memoryPhotos.forEach((u) => {
        if (!nextSet.has(u)) removedUrls.push(u);
      });
      if (removedUrls.length > 0) {
        deleteStoragePhotos(clientRef.current, removedUrls);
      }

      commitData({
        places: dataRef.current.places.map((p) => (p.id === id ? updatedItem : p)),
      });
      syncPushItem('place', id, updatedItem, false);
    },
    [commitData, syncPushItem]
  );

  const deletePlace = useCallback(
    (id: string) => {
      const existing = dataRef.current.places.find((p) => p.id === id);
      if (existing) {
        deleteStoragePhotos(clientRef.current, [
          existing.coverImage,
          ...(existing.memoryPhotos || []),
        ]);
      }

      const deletedAt = new Date().toISOString();
      pendingDeletesRef.current[id] = { id, kind: 'place', deletedAt };
      persistPendingDeletes();

      commitData({ places: dataRef.current.places.filter((p) => p.id !== id) });
      syncPushItem('place', id, { id, updatedAt: deletedAt }, true);
    },
    [commitData, syncPushItem, persistPendingDeletes]
  );

  // CRUD: Movies
  const addMovie = useCallback(
    (input: Omit<MovieItem, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const item: MovieItem = stampNewRecord(
        normalizeMovie({
          ...input,
          id: generateId('movie'),
          memoryPhotos: input.memoryPhotos || [],
          createdAt: now,
          updatedAt: now,
        })
      );
      commitData({ movies: [item, ...dataRef.current.movies] });
      syncPushItem('movie', item.id, item, false);
      return item;
    },
    [commitData, syncPushItem]
  );

  const updateMovie = useCallback(
    (id: string, patchInput: PatchInput<MovieItem>) => {
      const existing = dataRef.current.movies.find((m) => m.id === id);
      if (!existing) return;

      const patch = typeof patchInput === 'function' ? patchInput(existing) : patchInput;
      const patched = applyPatch(existing, patch, new Date().toISOString());
      if (!patched) return;
      const updatedItem = normalizeMovie(patched);

      const removedUrls: string[] = [];
      if (existing.posterImage && existing.posterImage !== updatedItem.posterImage) {
        removedUrls.push(existing.posterImage);
      }
      const nextSet = new Set(updatedItem.memoryPhotos || []);
      (existing.memoryPhotos || []).forEach((u) => {
        if (!nextSet.has(u)) removedUrls.push(u);
      });
      if (removedUrls.length > 0) {
        deleteStoragePhotos(clientRef.current, removedUrls);
      }

      commitData({
        movies: dataRef.current.movies.map((m) => (m.id === id ? updatedItem : m)),
      });
      syncPushItem('movie', id, updatedItem, false);
    },
    [commitData, syncPushItem]
  );

  const deleteMovie = useCallback(
    (id: string) => {
      const existing = dataRef.current.movies.find((m) => m.id === id);
      if (existing) {
        deleteStoragePhotos(clientRef.current, [
          existing.posterImage,
          ...(existing.memoryPhotos || []),
        ]);
      }

      const deletedAt = new Date().toISOString();
      pendingDeletesRef.current[id] = { id, kind: 'movie', deletedAt };
      persistPendingDeletes();

      commitData({ movies: dataRef.current.movies.filter((m) => m.id !== id) });
      syncPushItem('movie', id, { id, updatedAt: deletedAt }, true);
    },
    [commitData, syncPushItem, persistPendingDeletes]
  );

  // CRUD: Special Days
  const addSpecialDay = useCallback(
    (input: Omit<SpecialDay, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const item: SpecialDay = stampNewRecord({
        ...input,
        id: generateId('special'),
        createdAt: now,
        updatedAt: now,
      });
      commitData({ specialDays: [item, ...dataRef.current.specialDays] });
      syncPushItem('special_day', item.id, item, false);
      return item;
    },
    [commitData, syncPushItem]
  );

  const updateSpecialDay = useCallback(
    (id: string, patch: Partial<SpecialDay>) => {
      const existing = dataRef.current.specialDays.find((d) => d.id === id);
      if (!existing) return;

      const updatedItem = applyPatch(existing, patch, new Date().toISOString());
      if (!updatedItem) return;
      commitData({
        specialDays: dataRef.current.specialDays.map((d) => (d.id === id ? updatedItem : d)),
      });
      syncPushItem('special_day', id, updatedItem, false);
    },
    [commitData, syncPushItem]
  );

  const deleteSpecialDay = useCallback(
    (id: string) => {
      const deletedAt = new Date().toISOString();
      pendingDeletesRef.current[id] = { id, kind: 'special_day', deletedAt };
      persistPendingDeletes();

      commitData({ specialDays: dataRef.current.specialDays.filter((d) => d.id !== id) });
      syncPushItem('special_day', id, { id, updatedAt: deletedAt }, true);
    },
    [commitData, syncPushItem, persistPendingDeletes]
  );

  // Meta & Settings
  const updateRelationshipStartDate = useCallback(
    (dateIso: string) => {
      const next = applyPatch(
        dataRef.current.meta,
        { relationshipStartDate: dateIso },
        new Date().toISOString()
      );
      if (!next) return;
      commitData({ meta: next });
      syncPushItem('meta', next.id, next, false);
    },
    [commitData, syncPushItem]
  );

  const updateCouplePhoto = useCallback(
    (uri?: string) => {
      const oldPhoto = dataRef.current.meta.couplePhoto;
      const next = applyPatch(dataRef.current.meta, { couplePhoto: uri }, new Date().toISOString());
      if (!next) return;
      if (oldPhoto && oldPhoto !== uri) {
        deleteStoragePhotos(clientRef.current, [oldPhoto]);
      }
      commitData({ meta: next });
      syncPushItem('meta', next.id, next, false);
    },
    [commitData, syncPushItem]
  );

  const updateSettings = useCallback((patch: Partial<LocalSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const setActiveUser = useCallback((user: PartnerId) => {
    setSettings((prev) => ({ ...prev, activeUser: user }));
  }, []);

  const registerPushDevice = useCallback(
    async (registration: PushRegistration, owner: PartnerId) => {
      const client = clientRef.current;
      const room = settingsRef.current.roomCode.trim();
      if (!client || !room) {
        throw new Error('Buluta bağlı değil. İnternet bağlantını kontrol edip tekrar dene.');
      }
      await registerPushSubscription(client, room, owner, registration);
    },
    []
  );

  const uploadPhoto = useCallback(async (picked: PickedImage) => {
    return uploadImageOrFallback(
      clientRef.current,
      settingsRef.current.roomCode.trim() || 'VK',
      picked
    );
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      todayKey,
      places,
      movies,
      specialDays,
      meta,
      settings,
      syncStatus,
      syncError,
      addPlace,
      updatePlace,
      deletePlace,
      addMovie,
      updateMovie,
      deleteMovie,
      addSpecialDay,
      updateSpecialDay,
      deleteSpecialDay,
      updateRelationshipStartDate,
      updateCouplePhoto,
      updateSettings,
      setActiveUser,
      uploadPhoto,
      forceSyncNow,
      registerPushDevice,
    }),
    [
      ready,
      todayKey,
      places,
      movies,
      specialDays,
      meta,
      settings,
      syncStatus,
      syncError,
      addPlace,
      updatePlace,
      deletePlace,
      addMovie,
      updateMovie,
      deleteMovie,
      addSpecialDay,
      updateSpecialDay,
      deleteSpecialDay,
      updateRelationshipStartDate,
      updateCouplePhoto,
      updateSettings,
      setActiveUser,
      uploadPhoto,
      forceSyncNow,
      registerPushDevice,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
