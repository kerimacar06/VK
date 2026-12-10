export type PartnerId = 'kerim' | 'vildan';

export type PlaceCategory =
  | 'kafe'
  | 'restoran'
  | 'aktivite'
  | 'gezi'
  | 'tatil'
  | 'diger';

export const PARTNERS: Record<PartnerId, { id: PartnerId; name: string; initial: string }> = {
  vildan: { id: 'vildan', name: 'Vildan', initial: 'V' },
  kerim: { id: 'kerim', name: 'Kerim', initial: 'K' },
};

export interface PlaceItem {
  id: string;
  title: string;
  category?: PlaceCategory;
  status: 'planned' | 'visited';
  coverImage?: string;
  postUrl?: string;
  locationText?: string;
  locationUrl?: string;
  plannedDate?: string; // YYYY-MM-DD
  note?: string;
  addedBy: PartnerId;
  createdAt: string;
  updatedAt: string;

  // Gittikten sonra doldurulan alanlar
  visitedDate?: string; // YYYY-MM-DD
  cost?: number;
  reviewNote?: string; // Geriye dönük uyumluluk
  reviewVildan?: string; // Sadece Vildan düzenleyebilir
  reviewKerim?: string; // Sadece Kerim düzenleyebilir
  ratingVildan?: number; // 1 - 10 (Sadece Vildan)
  ratingKerim?: number; // 1 - 10 (Sadece Kerim)
  memoryPhotos: string[];
}

export type MovieKind = 'film' | 'dizi';

export interface MovieItem {
  id: string;
  title: string;
  kind: MovieKind;
  platform?: string;
  status: 'watchlist' | 'watched';
  posterImage?: string;
  note?: string;
  addedBy: PartnerId;
  createdAt: string;
  updatedAt: string;

  // İzledikten sonra doldurulan alanlar
  watchedDate?: string; // YYYY-MM-DD
  ratingVildan?: number; // 1 - 10 (Sadece Vildan)
  ratingKerim?: number; // 1 - 10 (Sadece Kerim)
  reviewVildan?: string; // Sadece Vildan
  reviewKerim?: string; // Sadece Kerim
  memoryPhotos?: string[];
}

export interface SpecialDay {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  recurring: boolean;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SharedMeta {
  id: 'shared_meta';
  relationshipStartDate: string; // YYYY-MM-DD
  couplePhoto?: string;
  updatedAt: string;
}

export interface LocalSettings {
  activeUser: PartnerId;
  roomCode: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export type SyncStatus = 'offline' | 'connecting' | 'connected' | 'error';
