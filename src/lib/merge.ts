// Alan bazlı birleştirme: iki telefon aynı kaydı aynı anda düzenlese bile
// her alanın en son değişen hali korunur, anı fotoğrafları kaybolmaz.

export interface SyncRecord {
  id: string;
  createdAt?: string;
  updatedAt: string;
  // Her alanın en son ne zaman değiştiği (eski kayıtlarda yok)
  fieldUpdatedAt?: Record<string, string>;
  memoryPhotos?: string[];
  // Silinen anı fotoğrafları; birleştirmede geri gelmesinler diye tutulur
  deletedPhotos?: string[];
}

const META_KEYS = new Set([
  'id',
  'createdAt',
  'updatedAt',
  'fieldUpdatedAt',
  'memoryPhotos',
  'deletedPhotos',
]);

type AnyRecord = Record<string, unknown>;

function stableStringify(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as AnyRecord;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

function sameValue(a: unknown, b: unknown): boolean {
  return stableStringify(a) === stableStringify(b);
}

export function recordsEqual(a: unknown, b: unknown): boolean {
  return sameValue(a, b);
}

function dataKeys(rec: AnyRecord): string[] {
  return Object.keys(rec).filter((k) => !META_KEYS.has(k) && rec[k] !== undefined);
}

// Eski kayıtlarda alan damgası yoksa kaydın kendi updatedAt'i geçerli sayılır
function fieldStamp(rec: SyncRecord, key: string): string {
  if (rec.fieldUpdatedAt) return rec.fieldUpdatedAt[key] || '';
  return rec.updatedAt || '';
}

function maxStamp(a?: string, b?: string): string {
  return (a || '') > (b || '') ? a || '' : b || '';
}

function minStamp(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return a < b ? a : b;
}

function unique(list: string[]): string[] {
  return Array.from(new Set(list));
}

// Fotoğraf yolu `VK-2026/1733912345678_ab12c.jpg` şeklinde; yüklenme anına göre sırala
function photoSortKey(url: string): number {
  const match = /\/(\d{10,})_[a-z0-9]+\.\w+(?:\?.*)?$/i.exec(url);
  return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
}

function mergePhotos(
  local: SyncRecord,
  remote: SyncRecord
): { memoryPhotos: string[]; deletedPhotos: string[] } {
  const deletedPhotos = unique([...(local.deletedPhotos || []), ...(remote.deletedPhotos || [])]);
  const deleted = new Set(deletedPhotos);
  const localList = (local.memoryPhotos || []).filter((u) => !deleted.has(u));
  const remoteList = (remote.memoryPhotos || []).filter((u) => !deleted.has(u));

  if (sameValue(localList, remoteList)) {
    return { memoryPhotos: localList, deletedPhotos };
  }

  // İki tarafta da aynı sonucu üretmek için sıralama deterministik olmalı
  const memoryPhotos = unique([...localList, ...remoteList]).sort((a, b) => {
    const diff = photoSortKey(a) - photoSortKey(b);
    if (diff !== 0) return diff;
    return a < b ? -1 : a > b ? 1 : 0;
  });
  return { memoryPhotos, deletedPhotos };
}

export function mergeRecords<T extends SyncRecord>(local: T, remote: T): T {
  const l = local as unknown as AnyRecord;
  const r = remote as unknown as AnyRecord;
  const keys = unique([
    ...dataKeys(l),
    ...dataKeys(r),
    ...Object.keys(local.fieldUpdatedAt || {}),
    ...Object.keys(remote.fieldUpdatedAt || {}),
  ]).filter((k) => !META_KEYS.has(k));

  const out: AnyRecord = {};
  const stamps: Record<string, string> = {};

  for (const key of keys) {
    const ls = fieldStamp(local, key);
    const rs = fieldStamp(remote, key);
    const lv = l[key];
    const rv = r[key];

    let useRemote: boolean;
    if (ls !== rs) {
      useRemote = rs > ls;
    } else if (sameValue(lv, rv)) {
      useRemote = false;
    } else if (local.updatedAt !== remote.updatedAt) {
      useRemote = (remote.updatedAt || '') > (local.updatedAt || '');
    } else {
      useRemote = stableStringify(rv) > stableStringify(lv);
    }

    const value = useRemote ? rv : lv;
    if (value !== undefined) out[key] = value;
    const stamp = useRemote ? rs : ls;
    if (stamp) stamps[key] = stamp;
  }

  const merged: AnyRecord = {
    ...out,
    id: local.id,
    updatedAt: maxStamp(local.updatedAt, remote.updatedAt),
  };
  const createdAt = minStamp(local.createdAt, remote.createdAt);
  if (createdAt) merged.createdAt = createdAt;
  if (local.fieldUpdatedAt || remote.fieldUpdatedAt) merged.fieldUpdatedAt = stamps;

  const hasPhotos =
    Array.isArray(local.memoryPhotos) ||
    Array.isArray(remote.memoryPhotos) ||
    (local.deletedPhotos || []).length > 0 ||
    (remote.deletedPhotos || []).length > 0;
  if (hasPhotos) {
    const photos = mergePhotos(local, remote);
    merged.memoryPhotos = photos.memoryPhotos;
    if (photos.deletedPhotos.length > 0) merged.deletedPhotos = photos.deletedPhotos;
  }

  return merged as unknown as T;
}

function ensureStamps<T extends SyncRecord>(rec: T): Record<string, string> {
  if (rec.fieldUpdatedAt) return { ...rec.fieldUpdatedAt };
  const stamps: Record<string, string> = {};
  dataKeys(rec as unknown as AnyRecord).forEach((k) => {
    stamps[k] = rec.updatedAt;
  });
  return stamps;
}

// Yeni oluşturulan kaydın tüm alanlarını aynı anla damgalar
export function stampNewRecord<T extends SyncRecord>(rec: T): T {
  const stamps: Record<string, string> = {};
  dataKeys(rec as unknown as AnyRecord).forEach((k) => {
    stamps[k] = rec.updatedAt;
  });
  return { ...rec, fieldUpdatedAt: stamps };
}

// Sadece gerçekten değişen alanları yeni zaman damgasıyla işaretler.
// Hiçbir şey değişmediyse null döner (gereksiz senkron yapılmaz).
export function applyPatch<T extends SyncRecord>(existing: T, patch: Partial<T>, now: string): T | null {
  const prev = existing as unknown as AnyRecord;
  const next: AnyRecord = { ...prev };
  const stamps = ensureStamps(existing);
  let changed = false;

  Object.keys(patch).forEach((key) => {
    if (key === 'memoryPhotos') {
      const nextPhotos = (patch as AnyRecord).memoryPhotos as string[] | undefined;
      if (!nextPhotos) return;
      const prevPhotos = existing.memoryPhotos || [];
      if (sameValue(prevPhotos, nextPhotos)) return;
      const keep = new Set(nextPhotos);
      const removed = prevPhotos.filter((u) => !keep.has(u));
      if (removed.length > 0) {
        next.deletedPhotos = unique([...(existing.deletedPhotos || []), ...removed]);
      }
      next.memoryPhotos = nextPhotos;
      changed = true;
      return;
    }
    if (META_KEYS.has(key)) return;

    const value = (patch as AnyRecord)[key];
    if (sameValue(prev[key], value)) return;
    if (value === undefined) {
      delete next[key];
    } else {
      next[key] = value;
    }
    stamps[key] = now;
    changed = true;
  });

  if (!changed) return null;
  next.fieldUpdatedAt = stamps;
  next.updatedAt = now;
  return next as unknown as T;
}
