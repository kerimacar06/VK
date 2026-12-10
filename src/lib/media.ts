import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking, Platform } from 'react-native';

export interface PickedImage {
  uri: string;
  base64?: string | null;
  mimeType?: string;
}

export async function pickSingleImage(): Promise<PickedImage | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('İzin Gerekli', 'Fotoğraf seçebilmek için galeri iznine ihtiyaç var.');
      return null;
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    quality: 0.55,
    base64: true,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    base64: asset.base64,
    mimeType: asset.mimeType || 'image/jpeg',
  };
}

export async function pickMultipleImages(): Promise<PickedImage[]> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('İzin Gerekli', 'Fotoğraf seçebilmek için galeri iznine ihtiyaç var.');
      return [];
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: 8,
    quality: 0.5,
    base64: true,
  });

  if (result.canceled || !result.assets) {
    return [];
  }

  return result.assets.map((asset) => ({
    uri: asset.uri,
    base64: asset.base64,
    mimeType: asset.mimeType || 'image/jpeg',
  }));
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export async function openExternalLink(url?: string): Promise<void> {
  if (!url || !url.trim()) return;
  const target = normalizeUrl(url);
  try {
    await Linking.openURL(target);
  } catch {
    Alert.alert('Açılamadı', 'Bağlantı açılamadı. Linkin doğru olduğundan emin olun.');
  }
}

export async function openLocation(locationUrl?: string, locationText?: string): Promise<void> {
  if (locationUrl && locationUrl.trim()) {
    await openExternalLink(locationUrl);
    return;
  }
  if (locationText && locationText.trim()) {
    const query = encodeURIComponent(locationText.trim());
    await openExternalLink(`https://www.google.com/maps/search/?api=1&query=${query}`);
  }
}

export interface PosterSearchResult {
  title: string;
  year: string;
  posterUrl: string;
  kind: 'film' | 'dizi';
}

function parseImdbResults(json: any): PosterSearchResult[] {
  const list = Array.isArray(json?.d) ? json.d : [];
  return list
    .filter((item: any) => item?.i?.imageUrl && item?.l)
    .slice(0, 8)
    .map((item: any) => {
      const rawUrl = String(item.i.imageUrl);
      const posterUrl = rawUrl.includes('._V1_.')
        ? rawUrl.replace('._V1_.', '._V1_UX400_.')
        : rawUrl;
      const qid = String(item.qid || item.q || '').toLowerCase();
      const kind: 'film' | 'dizi' =
        qid.includes('tv') || qid.includes('series') ? 'dizi' : 'film';
      return {
        title: String(item.l),
        year: item.y ? String(item.y) : '',
        posterUrl,
        kind,
      };
    });
}

async function searchTvMaze(query: string): Promise<PosterSearchResult[]> {
  try {
    const res = await fetch(
      `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`
    );
    const json = await res.json();
    if (!Array.isArray(json)) return [];
    return json
      .filter((entry: any) => entry?.show?.image?.medium)
      .slice(0, 6)
      .map((entry: any) => ({
        title: String(entry.show.name || query),
        year: entry.show.premiered ? String(entry.show.premiered).slice(0, 4) : '',
        posterUrl: String(entry.show.image.medium),
        kind: 'dizi' as const,
      }));
  } catch {
    return [];
  }
}

export async function searchMoviePosters(query: string): Promise<PosterSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  try {
    const url =
      Platform.OS === 'web'
        ? `/api/poster?q=${encodeURIComponent(trimmed)}`
        : `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(trimmed)}.json`;

    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      const parsed = parseImdbResults(json);
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // Fall back to TVMaze
  }

  return searchTvMaze(trimmed);
}
