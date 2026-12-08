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

export async function searchMoviePosters(query: string): Promise<PosterSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  try {
    const encoded = encodeURIComponent(trimmed);
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encoded}&media=movie&entity=movie&limit=6&country=tr`
    );
    const json = await res.json();
    const movies: PosterSearchResult[] = (json.results || [])
      .filter((item: any) => item.artworkUrl100)
      .map((item: any) => ({
        title: item.trackName || item.collectionName || trimmed,
        year: item.releaseDate ? String(item.releaseDate).slice(0, 4) : '',
        posterUrl: String(item.artworkUrl100).replace('100x100bb', '600x600bb'),
        kind: 'film' as const,
      }));
    return movies;
  } catch {
    return [];
  }
}
