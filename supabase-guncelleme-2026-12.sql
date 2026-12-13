-- VK — Güvenlik, değişiklik geçmişi ve bildirim güncellemesi (Aralık 2026)
-- Mevcut veritabanına BİR KEZ uygulanır: Supabase Dashboard > SQL Editor'e yapıştırıp "Run".
-- Tekrar çalıştırmak zararsızdır. Hiçbir mevcut veriyi silmez veya değiştirmez.

-- 1) Değişiklik geçmişi: vk_items'taki her kaydın değişmeden/silinmeden önceki hali saklanır.
--    Bu tabloya uygulamanın anahtarıyla erişilemez (okunamaz, silinemez); sadece
--    Supabase panelinden (Table Editor) görülebilir. Yanlışlıkla silinen bir şey buradan geri getirilir.
create table if not exists public.vk_items_history (
  history_id bigint generated always as identity primary key,
  item_id text not null,
  room_code text not null,
  kind text not null,
  payload jsonb not null,
  deleted boolean not null,
  updated_at timestamptz not null,
  operation text not null,
  archived_at timestamptz not null default now()
);

create index if not exists vk_items_history_item_idx on public.vk_items_history (item_id, archived_at desc);

alter table public.vk_items_history enable row level security;
-- Bilerek hiç policy yok: anon/authenticated roller bu tabloya hiçbir şekilde erişemez
revoke all on public.vk_items_history from anon, authenticated;

-- security definer: tetikleyici, uygulamanın (anon) yetkisiyle değil tablo sahibinin yetkisiyle yazar
create or replace function public.vk_items_archive()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.vk_items_history (item_id, room_code, kind, payload, deleted, updated_at, operation)
  values (old.id, old.room_code, old.kind, old.payload, old.deleted, old.updated_at, tg_op);
  return null;
end;
$$;

revoke execute on function public.vk_items_archive() from public, anon, authenticated;

drop trigger if exists vk_items_archive_update on public.vk_items;
create trigger vk_items_archive_update
  after update on public.vk_items
  for each row
  when (old.payload is distinct from new.payload or old.deleted is distinct from new.deleted)
  execute function public.vk_items_archive();

drop trigger if exists vk_items_archive_delete on public.vk_items;
create trigger vk_items_archive_delete
  after delete on public.vk_items
  for each row
  execute function public.vk_items_archive();

-- 2) Kalıcı satır silmeyi kapat. Uygulama zaten hiç satır silmiyor ("deleted" işaretiyle siliyor),
--    bu yüzden uygulamanın çalışması etkilenmez; sadece dışarıdan toplu silme engellenir.
drop policy if exists "vk_items_all_access" on public.vk_items;

drop policy if exists "vk_items_select" on public.vk_items;
create policy "vk_items_select"
  on public.vk_items for select
  using (true);

drop policy if exists "vk_items_insert" on public.vk_items;
create policy "vk_items_insert"
  on public.vk_items for insert
  with check (true);

drop policy if exists "vk_items_update" on public.vk_items;
create policy "vk_items_update"
  on public.vk_items for update
  using (true)
  with check (true);

-- 3) Eski, kullanılmayan bildirim tablosu (yerine vk_push_subscriptions geliyor)
drop table if exists public.vk_push_tokens;

-- 4) Bildirimler
--    Akış: vk_items'a mekan/film eklenince veya güncellenince tetikleyici "vk-notify" sunucu
--    fonksiyonunu çağırır. Fonksiyon kaydın son halini kendisi okur, ne olduğunu anlar
--    (yeni ekleme / ilk puan) ve sadece diğer kişiye bildirim yollar. Her gün 10:00'da
--    (Türkiye) özel gün ve date hatırlatmaları için de aynı fonksiyon çağrılır.
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Telefonların bildirim adresleri (Android: Expo push token, iPhone: Web Push aboneliği).
-- Uygulama bu tabloyu doğrudan göremez; sadece vk_register_push fonksiyonuyla kayıt ekleyebilir.
create table if not exists public.vk_push_subscriptions (
  id text primary key,
  room_code text not null,
  partner_id text not null check (partner_id in ('vildan', 'kerim')),
  platform text not null check (platform in ('expo', 'web')),
  subscription jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.vk_push_subscriptions enable row level security;
revoke all on public.vk_push_subscriptions from anon, authenticated;

create or replace function public.vk_register_push(
  p_id text,
  p_room_code text,
  p_partner_id text,
  p_platform text,
  p_subscription jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_partner_id not in ('vildan', 'kerim') or p_platform not in ('expo', 'web') then
    raise exception 'Geçersiz bildirim kaydı';
  end if;
  if length(p_id) > 2000 or length(p_room_code) > 100 or length(p_subscription::text) > 4000 then
    raise exception 'Bildirim kaydı çok uzun';
  end if;

  insert into public.vk_push_subscriptions (id, room_code, partner_id, platform, subscription, updated_at)
  values (p_id, p_room_code, p_partner_id, p_platform, p_subscription, now())
  on conflict (id) do update
    set room_code = excluded.room_code,
        partner_id = excluded.partner_id,
        platform = excluded.platform,
        subscription = excluded.subscription,
        updated_at = now();
end;
$$;

revoke execute on function public.vk_register_push(text, text, text, text, jsonb) from public;
grant execute on function public.vk_register_push(text, text, text, text, jsonb) to anon, authenticated;

-- Gönderilen bildirimlerin kaydı: aynı bildirim iki kez gitmesin
create table if not exists public.vk_notification_log (
  key text primary key,
  sent_at timestamptz not null default now()
);

alter table public.vk_notification_log enable row level security;
revoke all on public.vk_notification_log from anon, authenticated;

-- Mekan/film eklenince veya değişince bildirim fonksiyonunu çağır (sadece kayıt kimliğini yollar;
-- fonksiyon gerisini veritabanından kendisi okuduğu için dışarıdan sahte istek bildirim üretemez)
create or replace function public.vk_items_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deleted or new.kind not in ('place', 'movie') then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.payload is not distinct from new.payload then
    return null;
  end if;

  perform net.http_post(
    url := 'https://djaacxhztswinqxmkglz.supabase.co/functions/v1/vk-notify',
    body := jsonb_build_object('type', 'item', 'id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return null;
end;
$$;

revoke execute on function public.vk_items_notify() from public, anon, authenticated;

drop trigger if exists vk_items_notify on public.vk_items;
create trigger vk_items_notify
  after insert or update on public.vk_items
  for each row
  execute function public.vk_items_notify();

-- Her gün 07:00 UTC = 10:00 Türkiye saati: özel gün ve date hatırlatmaları
select cron.schedule(
  'vk-daily-reminders',
  '0 7 * * *',
  $cron$
    select net.http_post(
      url := 'https://djaacxhztswinqxmkglz.supabase.co/functions/v1/vk-notify',
      body := '{"type": "daily"}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  $cron$
);
