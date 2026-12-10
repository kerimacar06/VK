const MONTHS_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso?: string): Date | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isValidIsoDate(iso?: string): boolean {
  return parseIsoDate(iso) !== null;
}

export function getTodayTR(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${d}.${m}.${y}`;
}

export function formatIsoToInputTR(iso?: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso || '';
  const d = String(parsed.getDate()).padStart(2, '0');
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const y = parsed.getFullYear();
  return `${d}.${m}.${y}`;
}

export function normalizeDateInput(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();

  // YYYY-MM-DD veya YYYY.MM.DD
  const isoMatch = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const candidate = `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
    return isValidIsoDate(candidate) ? candidate : null;
  }

  // DD.MM.YYYY veya DD/MM/YYYY veya DD-MM-YYYY
  const trMatch = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/.exec(trimmed);
  if (trMatch) {
    const candidate = `${trMatch[3]}-${trMatch[2].padStart(2, '0')}-${trMatch[1].padStart(2, '0')}`;
    return isValidIsoDate(candidate) ? candidate : null;
  }

  return null;
}

export function formatDateTR(iso?: string): string {
  const d = parseIsoDate(iso);
  if (!d) return iso || '';
  return `${d.getDate()} ${MONTHS_TR[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatShortDateTR(iso?: string): string {
  const d = parseIsoDate(iso);
  if (!d) return iso || '';
  return `${d.getDate()} ${MONTHS_TR[d.getMonth()]}`;
}

export function formatCurrencyTRY(amount?: number): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return '';
  return `${Math.round(amount).toLocaleString('tr-TR')} ₺`;
}

export function getAverageRating(a?: number, b?: number): number | null {
  const vals = [a, b].filter((v): v is number => typeof v === 'number' && v > 0);
  if (vals.length === 0) return null;
  const sum = vals.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / vals.length) * 10) / 10;
}

export function getRelationshipDuration(startIso: string): {
  totalDays: number;
  years: number;
  months: number;
  days: number;
} {
  const start = parseIsoDate(startIso);
  if (!start) {
    return { totalDays: 0, years: 0, months: 0, days: 0 };
  }
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const diffDays = Math.floor((todayUtc - startUtc) / (1000 * 60 * 60 * 24));
  const totalDays = Math.max(0, diffDays);

  if (diffDays <= 0) {
    return { totalDays: 0, years: 0, months: 0, days: 0 };
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let years = today.getFullYear() - start.getFullYear();
  let months = today.getMonth() - start.getMonth();
  let days = today.getDate() - start.getDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  return { totalDays, years, months, days };
}

export function getDaysUntilSpecialDay(dateIso: string, recurring: boolean): number | null {
  const parsed = parseIsoDate(dateIso);
  if (!parsed) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

  if (!recurring) {
    const targetUtc = Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    return Math.round((targetUtc - todayUtc) / (1000 * 60 * 60 * 24));
  }

  let nextUtc = Date.UTC(now.getFullYear(), parsed.getMonth(), parsed.getDate());
  if (nextUtc < todayUtc) {
    nextUtc = Date.UTC(now.getFullYear() + 1, parsed.getMonth(), parsed.getDate());
  }
  return Math.round((nextUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function getLinkLabel(url?: string): string {
  if (!url) return 'Bağlantı';
  const lower = url.toLowerCase();
  if (lower.includes('instagram.com') || lower.includes('instagr.am')) return 'Instagram';
  if (lower.includes('tiktok.com')) return 'TikTok';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  if (lower.includes('maps.google') || lower.includes('goo.gl/maps') || lower.includes('maps.app.goo.gl')) {
    return 'Google Maps';
  }
  if (lower.includes('maps.apple.com')) return 'Apple Maps';
  return 'Linki Aç';
}
