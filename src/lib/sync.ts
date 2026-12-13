import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { PartnerId, PushRegistration } from '../types/models';
import { PickedImage } from './media';

export type SyncItemKind = 'place' | 'movie' | 'special_day' | 'meta';

export interface RemoteRow {
  id: string;
  room_code: string;
  kind: SyncItemKind;
  payload: any;
  deleted: boolean;
  updated_at: string;
}

const PHOTO_BUCKET = 'vk-photos';
const STORAGE_PUBLIC_MARKER = `/storage/v1/object/public/${PHOTO_BUCKET}/`;

export function createSupabase(url: string, anonKey: string): SupabaseClient | null {
  const cleanUrl = url.trim();
  const cleanKey = anonKey.trim();
  if (!cleanUrl || !cleanKey) return null;
  try {
    return createClient(cleanUrl, cleanKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  } catch {
    return null;
  }
}

export async function fetchRoomRows(
  client: SupabaseClient,
  roomCode: string
): Promise<RemoteRow[]> {
  const { data, error } = await client
    .from('vk_items')
    .select('*')
    .eq('room_code', roomCode);

  if (error) {
    throw error;
  }
  return (data || []) as RemoteRow[];
}

export async function upsertRoomRow(
  client: SupabaseClient,
  roomCode: string,
  kind: SyncItemKind,
  id: string,
  payload: any,
  deleted = false
): Promise<void> {
  const { error } = await client.from('vk_items').upsert(
    {
      id,
      room_code: roomCode,
      kind,
      payload,
      deleted,
      updated_at: payload?.updatedAt || new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) {
    throw error;
  }
}

// Bildirim adresini kaydeder. Tablo uygulamaya kapalı; sadece bu fonksiyonla yazılabilir.
export async function registerPushSubscription(
  client: SupabaseClient,
  roomCode: string,
  partnerId: PartnerId,
  registration: PushRegistration
): Promise<void> {
  const { error } = await client.rpc('vk_register_push', {
    p_id: registration.id,
    p_room_code: roomCode,
    p_partner_id: partnerId,
    p_platform: registration.platform,
    p_subscription: registration.subscription,
  });
  if (error) {
    throw error;
  }
}

export function subscribeToRoom(
  client: SupabaseClient,
  roomCode: string,
  onRowChange: (row: RemoteRow) => void,
  onStatusChange?: (connected: boolean) => void
): RealtimeChannel {
  const channel = client
    .channel(`vk-room-${roomCode}-${Date.now()}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'vk_items',
        filter: `room_code=eq.${roomCode}`,
      },
      (payload) => {
        const nextRow = (payload.new || payload.old) as RemoteRow | undefined;
        if (nextRow && nextRow.id) {
          onRowChange(nextRow);
        }
      }
    )
    .subscribe((status) => {
      if (onStatusChange) {
        onStatusChange(status === 'SUBSCRIBED');
      }
    });

  return channel;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const bytesLength = Math.floor((clean.length * 3) / 4) - padding;
  const bytes = new Uint8Array(Math.max(0, bytesLength));
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const e1 = chars.indexOf(clean[i]);
    const e2 = chars.indexOf(clean[i + 1]);
    const e3 = chars.indexOf(clean[i + 2]);
    const e4 = chars.indexOf(clean[i + 3]);
    const n = (e1 << 18) | (e2 << 12) | ((e3 & 63) << 6) | (e4 & 63);
    if (p < bytes.length) bytes[p++] = (n >> 16) & 255;
    if (p < bytes.length) bytes[p++] = (n >> 8) & 255;
    if (p < bytes.length) bytes[p++] = n & 255;
  }
  return bytes;
}

export async function uploadImageOrFallback(
  client: SupabaseClient | null,
  roomCode: string,
  picked: PickedImage
): Promise<string> {
  const mime = picked.mimeType || 'image/jpeg';

  if (client) {
    try {
      const ext = mime.includes('png') ? 'png' : 'jpg';
      const filePath = `${roomCode}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;

      let uploadBody: Blob | Uint8Array | null = null;
      if (picked.blob) {
        uploadBody = picked.blob;
      } else if (picked.base64) {
        uploadBody = base64ToUint8Array(picked.base64);
      } else if (picked.uri) {
        const resp = await fetch(picked.uri);
        uploadBody = await resp.blob();
      }

      if (uploadBody) {
        const { error } = await client.storage
          .from(PHOTO_BUCKET)
          .upload(filePath, uploadBody, {
            contentType: mime,
            cacheControl: '31536000',
            upsert: false,
          });

        if (!error) {
          const { data } = client.storage.from(PHOTO_BUCKET).getPublicUrl(filePath);
          if (data?.publicUrl) {
            return data.publicUrl;
          }
        }
      }
    } catch {
      // Throw below if cloud client is active so we don't bloat DB with raw base64
      throw new Error('Fotoğraf buluta yüklenemedi. İnternet bağlantını kontrol edip tekrar dene.');
    }

    throw new Error('Fotoğraf buluta yüklenemedi. Lütfen tekrar dene.');
  }

  if (picked.base64) {
    return `data:${mime};base64,${picked.base64}`;
  }
  return picked.uri;
}

export function extractStoragePath(url?: string): string | null {
  if (!url) return null;
  const idx = url.indexOf(STORAGE_PUBLIC_MARKER);
  if (idx === -1) return null;
  const rawPath = url.slice(idx + STORAGE_PUBLIC_MARKER.length);
  const cleanPath = rawPath.split('?')[0];
  return cleanPath ? decodeURIComponent(cleanPath) : null;
}

export async function deleteStoragePhotos(
  client: SupabaseClient | null,
  urls: (string | undefined)[]
): Promise<void> {
  if (!client) return;
  const paths = urls
    .map((u) => extractStoragePath(u))
    .filter((p): p is string => Boolean(p));

  if (paths.length === 0) return;

  try {
    await client.storage.from(PHOTO_BUCKET).remove(paths);
  } catch {
    // Best-effort cleanup
  }
}
