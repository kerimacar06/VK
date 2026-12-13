// Hangi olayda kime hangi bildirimin gideceğine karar veren saf mantık.
// Veritabanına / ağa dokunmaz; index.ts bu sonuçları gönderir.

export type PartnerId = 'kerim' | 'vildan';

export const PARTNER_NAMES: Record<PartnerId, string> = {
  kerim: 'Kerim',
  vildan: 'Vildan',
};

export interface ItemRow {
  id: string;
  room_code: string;
  kind: string;
  deleted: boolean;
  payload: Record<string, any> | null;
}

export interface OutgoingNotification {
  key: string; // Aynı bildirimin ikinci kez gitmesini engelleyen benzersiz anahtar
  room: string;
  to: PartnerId[];
  title: string;
  body: string;
  url: string;
}

// Sadece son 3 saatte olan değişiklikler bildirim üretir; böylece eski kayıtlar
// (ör. bildirim sistemi kurulmadan önce verilmiş puanlar) yanlışlıkla bildirim göndermez.
const FRESH_MS = 3 * 60 * 60 * 1000;
const FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
const TR_OFFSET_MS = 3 * 60 * 60 * 1000; // Türkiye: UTC+3, yaz saati yok

export function otherPartner(p: PartnerId): PartnerId {
  return p === 'kerim' ? 'vildan' : 'kerim';
}

function isPartner(value: unknown): value is PartnerId {
  return value === 'kerim' || value === 'vildan';
}

function isFresh(iso: unknown, now: number): boolean {
  if (typeof iso !== 'string') return false;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return false;
  return now - t <= FRESH_MS && t - now <= FUTURE_TOLERANCE_MS;
}

function hasRating(value: unknown): boolean {
  return typeof value === 'number' && value > 0;
}

export function itemNotifications(row: ItemRow, now: number): OutgoingNotification[] {
  if (row.deleted || (row.kind !== 'place' && row.kind !== 'movie')) return [];
  const p = row.payload || {};
  const isPlace = row.kind === 'place';
  const itemTitle = String(p.title || '').trim() || (isPlace ? 'Yeni mekan' : 'Yeni film');
  const url = isPlace ? `/place/${row.id}` : `/movie/${row.id}`;
  const result: OutgoingNotification[] = [];

  // 1) Yeni ekleme → diğer kişiye
  if (isPartner(p.addedBy) && isFresh(p.createdAt, now)) {
    const name = PARTNER_NAMES[p.addedBy];
    const title = isPlace
      ? `📍 ${name} yeni bir mekan ekledi`
      : `🎬 ${name} yeni bir ${p.kind === 'dizi' ? 'dizi' : 'film'} ekledi`;
    result.push({
      key: `add:${row.id}`,
      room: row.room_code,
      to: [otherPartner(p.addedBy)],
      title,
      body: itemTitle,
      url,
    });
  }

  // 2) İlk puan → diğer kişi henüz puanlamadıysa "sıra sende" (puan gizli kalır).
  //    Sadece yeni uygulamanın alan damgası olan puanlar sayılır.
  const raters: PartnerId[] = ['kerim', 'vildan'];
  for (const rater of raters) {
    const field = rater === 'kerim' ? 'ratingKerim' : 'ratingVildan';
    const otherField = rater === 'kerim' ? 'ratingVildan' : 'ratingKerim';
    const stamp = p.fieldUpdatedAt ? p.fieldUpdatedAt[field] : undefined;
    if (hasRating(p[field]) && !hasRating(p[otherField]) && isFresh(stamp, now)) {
      result.push({
        key: `rate:${row.id}:${rater}`,
        room: row.room_code,
        to: [otherPartner(rater)],
        title: `⭐ ${PARTNER_NAMES[rater]} puanını verdi`,
        body: `${itemTitle} · Seninkini bekliyor 👀 Sıra sende!`,
        url,
      });
    }
  }

  return result;
}

// ---- Tarih yardımcıları (YYYY-MM-DD, takvim günü olarak) ----

function parseIso(iso: unknown): { y: number; m: number; d: number } | null {
  if (typeof iso !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function toIso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDays(iso: string, days: number): string {
  const p = parseIso(iso)!;
  return new Date(Date.UTC(p.y, p.m - 1, p.d + days)).toISOString().slice(0, 10);
}

// Bir ay önce; ayın son günlerinde taşmayı önlemek için ay sonuna sabitlenir (31 Mart → 28/29 Şubat)
export function minusOneMonth(iso: string): string {
  const p = parseIso(iso)!;
  const y = p.m === 1 ? p.y - 1 : p.y;
  const m = p.m === 1 ? 12 : p.m - 1;
  return toIso(y, m, Math.min(p.d, daysInMonth(y, m)));
}

export function turkeyToday(now: number): string {
  return new Date(now + TR_OFFSET_MS).toISOString().slice(0, 10);
}

export function turkeyHour(now: number): number {
  return new Date(now + TR_OFFSET_MS).getUTCHours();
}

// Yıllık tekrar eden gün için bugünden itibaren ilk tarih
function nextOccurrence(dateIso: string, recurring: boolean, today: string): string | null {
  const p = parseIso(dateIso);
  if (!p) return null;
  if (!recurring) return dateIso >= today ? dateIso : null;
  const t = parseIso(today)!;
  for (const y of [t.y, t.y + 1]) {
    const candidate = toIso(y, p.m, Math.min(p.d, daysInMonth(y, p.m)));
    if (candidate >= today) return candidate;
  }
  return null;
}

const SPECIAL_DAY_OFFSETS = [
  { code: '1m', body: '1 ay kaldı', reminderDate: (occ: string) => minusOneMonth(occ) },
  { code: '1w', body: '1 hafta kaldı', reminderDate: (occ: string) => addDays(occ, -7) },
  { code: '1d', body: 'Yarın! 🎉', reminderDate: (occ: string) => addDays(occ, -1) },
];

// Doğum günü hatırlatması sadece diğer kişiye; diğer özel günler ikisine de
function specialDayRecipients(id: string): PartnerId[] {
  if (id === 'special_kerim_bday') return ['vildan'];
  if (id === 'special_vildan_bday') return ['kerim'];
  return ['kerim', 'vildan'];
}

export function dailyNotifications(rows: ItemRow[], today: string): OutgoingNotification[] {
  const result: OutgoingNotification[] = [];
  const tomorrow = addDays(today, 1);

  for (const row of rows) {
    if (row.deleted || !row.payload) continue;
    const p = row.payload;

    if (row.kind === 'special_day') {
      const occ = nextOccurrence(p.date, p.recurring !== false, today);
      if (!occ) continue;
      const isBirthday = row.id === 'special_kerim_bday' || row.id === 'special_vildan_bday';
      for (const offset of SPECIAL_DAY_OFFSETS) {
        if (offset.reminderDate(occ) !== today) continue;
        result.push({
          key: `day:${row.id}:${occ}:${offset.code}`,
          room: row.room_code,
          to: specialDayRecipients(row.id),
          title: `${isBirthday ? '🎂' : '❤️'} ${String(p.title || 'Özel gün')}`,
          body: offset.body,
          url: '/days',
        });
      }
    } else if (row.kind === 'place') {
      if (p.status !== 'planned' || p.plannedDate !== tomorrow) continue;
      result.push({
        key: `date:${row.id}:${p.plannedDate}`,
        room: row.room_code,
        to: ['kerim', 'vildan'],
        title: '📅 Yarın date var!',
        body: String(p.title || 'Planlanan mekan'),
        url: `/place/${row.id}`,
      });
    }
  }

  return result;
}
