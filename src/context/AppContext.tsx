import AsyncStorage from '@react-native-async-storage/async-storage';
import { SupabaseClient } from '@supabase/supabase-js';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { generateId, getTodayIso } from '../lib/format';
import { PickedImage } from '../lib/media';
import {
  createSupabase,
  fetchRoomRows,
  RemoteRow,
  subscribeToRoom,
  uploadImageOrFallback,
  upsertRoomRow,
} from '../lib/sync';
import {
  LocalSettings,
  MovieItem,
  PartnerId,
  PlaceItem,
  SharedMeta,
  SpecialDay,
  SyncStatus,
} from '../types/models';

const STORAGE_KEY_DATA = '@vk_app_data_v3';
const STORAGE_KEY_SETTINGS = '@vk_app_settings_v1';

const ENV_SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const ENV_SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';
const ENV_ROOM_CODE = process.env.EXPO_PUBLIC_ROOM_CODE || 'VK-2026';

interface PersistedData {
  places: PlaceItem[];
  movies: MovieItem[];
  specialDays: SpecialDay[];
  meta: SharedMeta;
}

const DEFAULT_SETTINGS: LocalSettings = {
  activeUser: 'kerim',
  roomCode: ENV_ROOM_CODE,
  supabaseUrl: ENV_SUPABASE_URL,
  supabaseAnonKey: ENV_SUPABASE_KEY,
};

function createInitialData(): PersistedData {
  const now = new Date().toISOString();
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
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'special_first_met',
        title: 'Tanışma Günümüz',
        date: '2024-08-21',
        recurring: true,
        note: 'İlk tanıştığımız gün',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'special_vildan_bday',
        title: "Vildan'ın Doğum Günü",
        date: '2005-10-09',
        recurring: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'special_kerim_bday',
        title: "Kerim'in Doğum Günü",
        date: '2003-04-03',
        recurring: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    meta: {
      id: 'shared_meta',
      relationshipStartDate: '2024-10-20',
      updatedAt: now,
    },
  };
}

interface AppContextValue {
  ready: boolean;
  places: PlaceItem[];
  movies: MovieItem[];
  specialDays: SpecialDay[];
  meta: SharedMeta;
  settings: LocalSettings;
  syncStatus: SyncStatus;
  syncError: string | null;

  addPlace: (input: Omit<PlaceItem, 'id' | 'createdAt' | 'updatedAt' | 'memoryPhotos'> & { memoryPhotos?: string[] }) => PlaceItem;
  updatePlace: (id: string, patch: Partial<PlaceItem>) => void;
  deletePlace: (id: string) => void;

  addMovie: (input: Omit<MovieItem, 'id' | 'createdAt' | 'updatedAt'>) => MovieItem;
  updateMovie: (id: string, patch: Partial<MovieItem>) => void;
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
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [places, setPlaces] = useState<PlaceItem[]>([]);
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [specialDays, setSpecialDays] = useState<SpecialDay[]>([]);
  const [meta, setMeta] = useState<SharedMeta>({
    id: 'shared_meta',
    relationshipStartDate: '2024-10-20',
    updatedAt: new Date().toISOString(),
  });
  const [settings, setSettings] = useState<LocalSettings>(DEFAULT_SETTINGS);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('offline');
  const [syncError, setSyncError] = useState<string | null>(null);

  const clientRef = useRef<SupabaseClient | null>(null);
  const settingsRef = useRef<LocalSettings>(settings);
  settingsRef.current = settings;

  const dataRef = useRef<PersistedData>({ places, movies, specialDays, meta });
  dataRef.current = { places, movies, specialDays, meta };

  // İlk yükleme: AsyncStorage
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [rawData, rawSettings] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEY_DATA),
          AsyncStorage.getItem(STORAGE_KEY_SETTINGS),
        ]);

        if (!mounted) return;

        if (rawData) {
          const parsed = JSON.parse(rawData) as PersistedData;
          setPlaces(parsed.places || []);
          setMovies(parsed.movies || []);
          setSpecialDays(parsed.specialDays || []);
          if (parsed.meta) setMeta(parsed.meta);
        } else {
          const seed = createInitialData();
          setPlaces(seed.places);
          setMovies(seed.movies);
          setSpecialDays(seed.specialDays);
          setMeta(seed.meta);
          await AsyncStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(seed));
        }

        if (rawSettings) {
          const parsedSettings = JSON.parse(rawSettings) as Partial<LocalSettings>;
          setSettings({
            ...DEFAULT_SETTINGS,
            ...parsedSettings,
            supabaseUrl: parsedSettings.supabaseUrl || ENV_SUPABASE_URL,
            supabaseAnonKey: parsedSettings.supabaseAnonKey || ENV_SUPABASE_KEY,
          });
        }
      } catch {
        const seed = createInitialData();
        setPlaces(seed.places);
        setMovies(seed.movies);
        setSpecialDays(seed.specialDays);
        setMeta(seed.meta);
      } finally {
        if (mounted) setReady(true);
      }
    })();

    return () => {
      mounted = false;
    };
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

  const applyRemoteRow = useCallback((row: RemoteRow) => {
    if (row.kind === 'place') {
      setPlaces((prev) => {
        if (row.deleted) {
          return prev.filter((p) => p.id !== row.id);
        }
        const incoming = row.payload as PlaceItem;
        const idx = prev.findIndex((p) => p.id === row.id);
        if (idx === -1) return [incoming, ...prev];
        if (prev[idx].updatedAt && incoming.updatedAt && prev[idx].updatedAt > incoming.updatedAt) {
          return prev;
        }
        const next = [...prev];
        next[idx] = incoming;
        return next;
      });
    } else if (row.kind === 'movie') {
      setMovies((prev) => {
        if (row.deleted) {
          return prev.filter((m) => m.id !== row.id);
        }
        const incoming = row.payload as MovieItem;
        const idx = prev.findIndex((m) => m.id === row.id);
        if (idx === -1) return [incoming, ...prev];
        if (prev[idx].updatedAt && incoming.updatedAt && prev[idx].updatedAt > incoming.updatedAt) {
          return prev;
        }
        const next = [...prev];
        next[idx] = incoming;
        return next;
      });
    } else if (row.kind === 'special_day') {
      setSpecialDays((prev) => {
        if (row.deleted) {
          return prev.filter((d) => d.id !== row.id);
        }
        const incoming = row.payload as SpecialDay;
        const idx = prev.findIndex((d) => d.id === row.id);
        if (idx === -1) return [incoming, ...prev];
        if (prev[idx].updatedAt && incoming.updatedAt && prev[idx].updatedAt > incoming.updatedAt) {
          return prev;
        }
        const next = [...prev];
        next[idx] = incoming;
        return next;
      });
    } else if (row.kind === 'meta' && !row.deleted) {
      const incoming = row.payload as SharedMeta;
      setMeta((prev) => {
        if (prev.updatedAt && incoming.updatedAt && prev.updatedAt > incoming.updatedAt) {
          return prev;
        }
        return incoming;
      });
    }
  }, []);

  const syncPushItem = useCallback(
    (kind: 'place' | 'movie' | 'special_day' | 'meta', id: string, payload: any, deleted = false) => {
      const client = clientRef.current;
      const room = settingsRef.current.roomCode.trim();
      if (!client || !room) return;
      upsertRoomRow(client, room, kind, id, payload, deleted).catch(() => {});
    },
    []
  );

  const runInitialSync = useCallback(
    async (client: SupabaseClient, roomCode: string) => {
      setSyncStatus('connecting');
      setSyncError(null);
      try {
        const rows = await fetchRoomRows(client, roomCode);
        const remoteMap = new Map<string, RemoteRow>();
        rows.forEach((r) => remoteMap.set(r.id, r));

        // Uzaktaki kayıtları yerele uygula
        rows.forEach((r) => applyRemoteRow(r));

        // Uzakta olmayan yerel kayıtları buluta yükle
        const current = dataRef.current;
        const pushPromises: Promise<void>[] = [];

        current.places.forEach((p) => {
          if (!remoteMap.has(p.id)) {
            pushPromises.push(upsertRoomRow(client, roomCode, 'place', p.id, p, false));
          }
        });
        current.movies.forEach((m) => {
          if (!remoteMap.has(m.id)) {
            pushPromises.push(upsertRoomRow(client, roomCode, 'movie', m.id, m, false));
          }
        });
        current.specialDays.forEach((d) => {
          if (!remoteMap.has(d.id)) {
            pushPromises.push(upsertRoomRow(client, roomCode, 'special_day', d.id, d, false));
          }
        });
        if (!remoteMap.has(current.meta.id)) {
          pushPromises.push(
            upsertRoomRow(client, roomCode, 'meta', current.meta.id, current.meta, false)
          );
        }

        await Promise.all(pushPromises);
        setSyncStatus('connected');
      } catch (err: any) {
        setSyncStatus('error');
        setSyncError(err?.message || 'Bağlantı kurulamadı. URL, Key ve SQL tablosunu kontrol edin.');
      }
    },
    [applyRemoteRow]
  );

  // Supabase Realtime bağlantısı
  useEffect(() => {
    if (!ready) return;
    const url = settings.supabaseUrl.trim();
    const key = settings.supabaseAnonKey.trim();
    const room = settings.roomCode.trim();

    if (!url || !key || !room) {
      clientRef.current = null;
      setSyncStatus('offline');
      setSyncError(null);
      return;
    }

    const client = createSupabase(url, key);
    if (!client) {
      clientRef.current = null;
      setSyncStatus('error');
      setSyncError('Geçersiz Supabase bağlantısı.');
      return;
    }

    clientRef.current = client;
    runInitialSync(client, room);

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

    return () => {
      client.removeChannel(channel);
    };
  }, [ready, settings.supabaseUrl, settings.supabaseAnonKey, settings.roomCode, runInitialSync, applyRemoteRow]);

  const forceSyncNow = useCallback(async () => {
    if (!clientRef.current || !settingsRef.current.roomCode.trim()) return;
    await runInitialSync(clientRef.current, settingsRef.current.roomCode.trim());
  }, [runInitialSync]);

  // CRUD: Places
  const addPlace = useCallback(
    (input: Omit<PlaceItem, 'id' | 'createdAt' | 'updatedAt' | 'memoryPhotos'> & { memoryPhotos?: string[] }) => {
      const now = new Date().toISOString();
      const item: PlaceItem = {
        ...input,
        id: generateId('place'),
        memoryPhotos: input.memoryPhotos || [],
        createdAt: now,
        updatedAt: now,
      };
      setPlaces((prev) => [item, ...prev]);
      syncPushItem('place', item.id, item, false);
      return item;
    },
    [syncPushItem]
  );

  const updatePlace = useCallback(
    (id: string, patch: Partial<PlaceItem>) => {
      const now = new Date().toISOString();
      let updatedItem: PlaceItem | null = null;
      setPlaces((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          updatedItem = { ...p, ...patch, updatedAt: now };
          return updatedItem;
        })
      );
      if (updatedItem) {
        syncPushItem('place', id, updatedItem, false);
      }
    },
    [syncPushItem]
  );

  const deletePlace = useCallback(
    (id: string) => {
      setPlaces((prev) => prev.filter((p) => p.id !== id));
      syncPushItem('place', id, { id }, true);
    },
    [syncPushItem]
  );

  // CRUD: Movies
  const addMovie = useCallback(
    (input: Omit<MovieItem, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const item: MovieItem = {
        ...input,
        id: generateId('movie'),
        createdAt: now,
        updatedAt: now,
      };
      setMovies((prev) => [item, ...prev]);
      syncPushItem('movie', item.id, item, false);
      return item;
    },
    [syncPushItem]
  );

  const updateMovie = useCallback(
    (id: string, patch: Partial<MovieItem>) => {
      const now = new Date().toISOString();
      let updatedItem: MovieItem | null = null;
      setMovies((prev) =>
        prev.map((m) => {
          if (m.id !== id) return m;
          updatedItem = { ...m, ...patch, updatedAt: now };
          return updatedItem;
        })
      );
      if (updatedItem) {
        syncPushItem('movie', id, updatedItem, false);
      }
    },
    [syncPushItem]
  );

  const deleteMovie = useCallback(
    (id: string) => {
      setMovies((prev) => prev.filter((m) => m.id !== id));
      syncPushItem('movie', id, { id }, true);
    },
    [syncPushItem]
  );

  // CRUD: Special Days
  const addSpecialDay = useCallback(
    (input: Omit<SpecialDay, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const item: SpecialDay = {
        ...input,
        id: generateId('special'),
        createdAt: now,
        updatedAt: now,
      };
      setSpecialDays((prev) => [item, ...prev]);
      syncPushItem('special_day', item.id, item, false);
      return item;
    },
    [syncPushItem]
  );

  const updateSpecialDay = useCallback(
    (id: string, patch: Partial<SpecialDay>) => {
      const now = new Date().toISOString();
      let updatedItem: SpecialDay | null = null;
      setSpecialDays((prev) =>
        prev.map((d) => {
          if (d.id !== id) return d;
          updatedItem = { ...d, ...patch, updatedAt: now };
          return updatedItem;
        })
      );
      if (updatedItem) {
        syncPushItem('special_day', id, updatedItem, false);
      }
    },
    [syncPushItem]
  );

  const deleteSpecialDay = useCallback(
    (id: string) => {
      setSpecialDays((prev) => prev.filter((d) => d.id !== id));
      syncPushItem('special_day', id, { id }, true);
    },
    [syncPushItem]
  );

  // Meta & Settings
  const updateRelationshipStartDate = useCallback(
    (dateIso: string) => {
      setMeta((prev) => {
        const next: SharedMeta = {
          ...prev,
          id: 'shared_meta',
          relationshipStartDate: dateIso,
          updatedAt: new Date().toISOString(),
        };
        syncPushItem('meta', next.id, next, false);
        return next;
      });
    },
    [syncPushItem]
  );

  const updateCouplePhoto = useCallback(
    (uri?: string) => {
      setMeta((prev) => {
        const next: SharedMeta = {
          ...prev,
          id: 'shared_meta',
          couplePhoto: uri,
          updatedAt: new Date().toISOString(),
        };
        syncPushItem('meta', next.id, next, false);
        return next;
      });
    },
    [syncPushItem]
  );

  const updateSettings = useCallback((patch: Partial<LocalSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const setActiveUser = useCallback((user: PartnerId) => {
    setSettings((prev) => ({ ...prev, activeUser: user }));
  }, []);

  const uploadPhoto = useCallback(async (picked: PickedImage) => {
    return uploadImageOrFallback(clientRef.current, settingsRef.current.roomCode.trim() || 'VK', picked);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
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
    }),
    [
      ready,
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
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
