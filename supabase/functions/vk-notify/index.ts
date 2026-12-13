// VK bildirim fonksiyonu (Supabase Edge Function, Deno).
// - {"type":"item","id":"..."}  → vk_items tetikleyicisi çağırır (yeni ekleme / ilk puan)
// - {"type":"daily"}            → her gün 10:00'da pg_cron çağırır (özel gün / date hatırlatması)
// İstek gövdesine güvenilmez: kaydın son hali her zaman veritabanından okunur ve her bildirim
// vk_notification_log ile en fazla bir kez gönderilir.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import {
  dailyNotifications,
  ItemRow,
  itemNotifications,
  OutgoingNotification,
  turkeyHour,
  turkeyToday,
} from './logic.ts';

const supabase = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'https://vk-rouge-kappa.vercel.app';
const webPushReady = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
if (webPushReady) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

interface SubscriptionRow {
  id: string;
  partner_id: string;
  platform: 'expo' | 'web';
  subscription: any;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Anahtar daha önce kaydedilmediyse kaydeder ve true döner (aynı bildirim iki kez gitmez)
async function claim(key: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('vk_notification_log')
    .upsert({ key }, { onConflict: 'key', ignoreDuplicates: true })
    .select('key');
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

async function deliver(n: OutgoingNotification): Promise<void> {
  const { data, error } = await supabase
    .from('vk_push_subscriptions')
    .select('id, partner_id, platform, subscription')
    .eq('room_code', n.room)
    .in('partner_id', n.to);
  if (error) throw error;
  const subs = (data ?? []) as SubscriptionRow[];
  const stale: string[] = [];

  const expoSubs = subs.filter((s) => s.platform === 'expo' && s.subscription?.token);
  if (expoSubs.length > 0) {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        expoSubs.map((s) => ({
          to: s.subscription.token,
          title: n.title,
          body: n.body,
          data: { url: n.url },
          sound: 'default',
          channelId: 'default',
          priority: 'high',
        }))
      ),
    });
    const result = await res.json().catch(() => null);
    const tickets: any[] = Array.isArray(result?.data) ? result.data : [];
    tickets.forEach((ticket, i) => {
      if (ticket?.status === 'error') {
        console.error('Expo push hatası', ticket.message, ticket.details);
        if (ticket.details?.error === 'DeviceNotRegistered') stale.push(expoSubs[i].id);
      }
    });
    if (!res.ok) console.error('Expo push isteği başarısız', res.status, result);
  }

  const webSubs = subs.filter((s) => s.platform === 'web');
  if (webSubs.length > 0 && !webPushReady) {
    console.error('VAPID anahtarları tanımlı değil; web bildirimi gönderilemedi');
  }
  if (webPushReady) {
    for (const s of webSubs) {
      try {
        await webpush.sendNotification(
          s.subscription,
          JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.key }),
          { TTL: 60 * 60 * 24, urgency: 'high' }
        );
      } catch (err: any) {
        // 404/410: abonelik artık geçersiz (ör. uygulama ana ekrandan silindi)
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          stale.push(s.id);
        } else {
          console.error('Web push hatası', err?.statusCode, err?.body ?? err?.message);
        }
      }
    }
  }

  if (stale.length > 0) {
    await supabase.from('vk_push_subscriptions').delete().in('id', stale);
  }
}

async function collect(body: any, now: number): Promise<OutgoingNotification[] | null> {
  if (body?.type === 'item' && typeof body.id === 'string') {
    const { data, error } = await supabase
      .from('vk_items')
      .select('id, room_code, kind, deleted, payload')
      .eq('id', body.id)
      .maybeSingle();
    if (error) throw error;
    return data ? itemNotifications(data as ItemRow, now) : [];
  }

  if (body?.type === 'daily') {
    // Hatırlatmalar sadece sabah 09:00'dan sonra gider (yanlış saatte tetiklenirse gece gitmesin)
    if (turkeyHour(now) < 9) return [];
    const { data, error } = await supabase
      .from('vk_items')
      .select('id, room_code, kind, deleted, payload')
      .in('kind', ['special_day', 'place'])
      .eq('deleted', false);
    if (error) throw error;
    return dailyNotifications((data ?? []) as ItemRow[], turkeyToday(now));
  }

  return null;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let body: any = null;
  try {
    body = await req.json();
  } catch {
    body = null;
  }

  try {
    const notifications = await collect(body, Date.now());
    if (notifications === null) return json({ error: 'Bilinmeyen istek' }, 400);

    let sent = 0;
    for (const n of notifications) {
      if (await claim(n.key)) {
        await deliver(n);
        sent++;
      }
    }
    return json({ ok: true, candidates: notifications.length, sent });
  } catch (err) {
    console.error(err);
    return json({ ok: false }, 500);
  }
});
