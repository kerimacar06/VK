import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Linking, Platform } from 'react-native';
import { showAlert } from './feedback';

export interface PickedImage {
  uri: string;
  base64?: string | null;
  mimeType?: string;
  blob?: Blob;
}

async function compressWebImage(
  uri: string,
  maxDimension = 1280,
  quality = 0.78
): Promise<{ blob?: Blob; base64?: string; mimeType: string } | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = uri;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return null;

    let targetW = srcW;
    let targetH = srcH;
    if (srcW > maxDimension || srcH > maxDimension) {
      if (srcW >= srcH) {
        targetW = maxDimension;
        targetH = Math.round((srcH * maxDimension) / srcW);
      } else {
        targetH = maxDimension;
        targetW = Math.round((srcW * maxDimension) / srcH);
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    );

    if (blob) {
      return { blob, mimeType: 'image/jpeg' };
    }

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    return {
      base64: commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : undefined,
      mimeType: 'image/jpeg',
    };
  } catch {
    return null;
  }
}

// Android/iOS: uzun kenarı maxDimension'a indirip JPEG olarak sıkıştırır (web'deki canvas ile aynı ayar).
// Büyük fotoğraf belleğe tam boyut yüklenmeden, okunurken küçültülür.
async function compressNativeImage(
  uri: string,
  maxDimension: number,
  quality: number
): Promise<{ base64: string; mimeType: string } | null> {
  const context = ImageManipulator.manipulate(uri, {
    maxWidth: maxDimension,
    maxHeight: maxDimension,
  });
  try {
    const rendered = await context.renderAsync();
    try {
      const result = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: quality,
        base64: true,
      });
      return result.base64 ? { base64: result.base64, mimeType: 'image/jpeg' } : null;
    } finally {
      rendered.release();
    }
  } finally {
    context.release();
  }
}

async function preparePickedAsset(
  asset: ImagePicker.ImagePickerAsset,
  maxDimension: number,
  quality: number
): Promise<PickedImage> {
  if (Platform.OS === 'web') {
    const compressed = await compressWebImage(asset.uri, maxDimension, quality);
    if (compressed) {
      return {
        uri: asset.uri,
        blob: compressed.blob,
        base64: compressed.base64,
        mimeType: compressed.mimeType,
      };
    }
  } else {
    try {
      const compressed = await compressNativeImage(asset.uri, maxDimension, quality);
      if (compressed) {
        return { uri: asset.uri, ...compressed };
      }
    } catch {
      // Sıkıştırılamazsa orijinal dosya yüklenir
    }
  }

  return {
    uri: asset.uri,
    base64: asset.base64,
    mimeType: asset.mimeType || 'image/jpeg',
  };
}

export async function pickSingleImage(maxDimension = 1280): Promise<PickedImage | null> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert('İzin Gerekli', 'Fotoğraf seçebilmek için galeri iznine ihtiyaç var.');
      return null;
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: Platform.OS !== 'web',
    // Telefonda sıkıştırmayı compressNativeImage yapar; seçici orijinali vermeli
    quality: Platform.OS === 'web' ? 0.65 : 1,
    base64: false,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  return preparePickedAsset(result.assets[0], maxDimension, 0.78);
}

export async function pickMultipleImages(): Promise<PickedImage[]> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert('İzin Gerekli', 'Fotoğraf seçebilmek için galeri iznine ihtiyaç var.');
      return [];
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: 8,
    quality: Platform.OS === 'web' ? 0.6 : 1,
    base64: false,
  });

  if (result.canceled || !result.assets) {
    return [];
  }

  const prepared: PickedImage[] = [];
  for (const asset of result.assets) {
    prepared.push(await preparePickedAsset(asset, 1280, 0.75));
  }
  return prepared;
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
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    await Linking.openURL(target);
  } catch {
    showAlert('Açılamadı', 'Bağlantı açılamadı. Linkin doğru olduğundan emin olun.');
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
