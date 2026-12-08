-- VK (Vildan & Kerim) Supabase Kurulum SQL'i
-- Supabase Dashboard > SQL Editor kısmına yapıştırıp "Run" tuşuna basın.

create table if not exists public.vk_items (
  id text primary key,
  room_code text not null,
  kind text not null check (kind in ('place', 'movie', 'special_day', 'meta')),
  payload jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists vk_items_room_code_idx on public.vk_items (room_code);

-- Realtime senkronizasyonu aç
do $$
begin
  alter publication supabase_realtime add table public.vk_items;
exception
  when duplicate_object then null;
end $$;

alter table public.vk_items enable row level security;

drop policy if exists "vk_items_all_access" on public.vk_items;
create policy "vk_items_all_access"
  on public.vk_items
  for all
  using (true)
  with check (true);

-- Bildirim token'ları (Vildan & Kerim arası bildirim için)
create table if not exists public.vk_push_tokens (
  id text primary key,
  room_code text not null,
  partner_id text not null check (partner_id in ('vildan', 'kerim')),
  push_token text not null,
  updated_at timestamptz not null default now()
);

alter table public.vk_push_tokens enable row level security;

drop policy if exists "vk_push_tokens_all_access" on public.vk_push_tokens;
create policy "vk_push_tokens_all_access"
  on public.vk_push_tokens
  for all
  using (true)
  with check (true);

-- Fotoğraflar için depolama alanı (Storage Bucket)
insert into storage.buckets (id, name, public)
values ('vk-photos', 'vk-photos', true)
on conflict (id) do nothing;

drop policy if exists "vk_photos_public_read" on storage.objects;
create policy "vk_photos_public_read"
  on storage.objects for select
  using (bucket_id = 'vk-photos');

drop policy if exists "vk_photos_public_insert" on storage.objects;
create policy "vk_photos_public_insert"
  on storage.objects for insert
  with check (bucket_id = 'vk-photos');

drop policy if exists "vk_photos_public_delete" on storage.objects;
create policy "vk_photos_public_delete"
  on storage.objects for delete
  using (bucket_id = 'vk-photos');
