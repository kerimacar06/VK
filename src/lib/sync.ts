import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { PartnerId } from '../types/models';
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
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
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
    .channel(`vk-room-${roomCode}`)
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
  const bytesLength = Math.floor((clean.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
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

  if (client && picked.base64) {
    try {
      const ext = mime.includes('png') ? 'png' : 'jpg';
      const filePath = `${roomCode}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
      const bytes = base64ToUint8Array(picked.base64);
      const { error } = await client.storage
        .from('vk-photos')
        .upload(filePath, bytes, {
          contentType: mime,
          upsert: false,
        });

      if (!error) {
        const { data } = client.storage.from('vk-photos').getPublicUrl(filePath);
        if (data?.publicUrl) {
          return data.publicUrl;
        }
      }
    } catch {
      // Fall back to local/data URI
    }
  }

  if (picked.base64) {
    return `data:${mime};base64,${picked.base64}`;
  }
  return picked.uri;
}

export async function savePushToken(
  client: SupabaseClient,
  roomCode: string,
  partnerId: PartnerId,
  pushToken: string
): Promise<void> {
  const id = `${roomCode}_${partnerId}`;
  await client.from('vk_push_tokens').upsert(
    {
      id,
      room_code: roomCode,
      partner_id: partnerId,
      push_token: pushToken,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
}

export async function getPartnerPushToken(
  client: SupabaseClient,
  roomCode: string,
  partnerId: PartnerId
): Promise<string | null> {
  const { data, error } = await client
    .from('vk_push_tokens')
    .select('push_token')
    .eq('room_code', roomCode)
    .eq('partner_id', partnerId)
    .maybeSingle();

  if (error || !data) return null;
  return (data as { push_token?: string }).push_token || null;
}
