// Supabase'deki tüm kayıtları ve fotoğrafları bir klasöre yedekler.
// GitHub Actions her gece çalıştırır (.github/workflows/backup.yml); sonuç `backup` dalına kaydedilir.
// Elle çalıştırmak için: SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/backup-supabase.js <klasör>
const fs = require('fs');
const path = require('path');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_KEY = (process.env.SUPABASE_ANON_KEY || '').trim();
const BUCKET = 'vk-photos';
const PAGE_SIZE = 1000;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('SUPABASE_URL ve SUPABASE_ANON_KEY tanımlı olmalı.');
  process.exit(1);
}

const outDir = path.resolve(process.argv[2] || 'backup-data');
const headers = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
};

async function fetchJson(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText} — ${url}\n${await res.text()}`);
  }
  return res.json();
}

async function fetchAllRows() {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await fetchJson(
      `${SUPABASE_URL}/rest/v1/vk_items?select=*&order=id.asc&limit=${PAGE_SIZE}&offset=${offset}`
    );
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

async function listFolder(prefix) {
  const entries = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await fetchJson(`${SUPABASE_URL}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prefix,
        limit: PAGE_SIZE,
        offset,
        sortBy: { column: 'name', order: 'asc' },
      }),
    });
    entries.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return entries;
}

// Klasörleri (id === null) gezerek bucket'taki tüm dosya yollarını toplar
async function listAllPhotoPaths(prefix = '') {
  const paths = [];
  for (const entry of await listFolder(prefix)) {
    const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.id === null) {
      paths.push(...(await listAllPhotoPaths(fullPath)));
    } else if (!entry.name.startsWith('.')) {
      paths.push(fullPath);
    }
  }
  return paths;
}

async function downloadPhoto(storagePath, target) {
  const encoded = storagePath.split('/').map(encodeURIComponent).join('/');
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${encoded}`);
  if (!res.ok) throw new Error(`${res.status} — ${storagePath}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(`${target}.part`, buffer);
  fs.renameSync(`${target}.part`, target);
}

async function main() {
  const rows = await fetchAllRows();
  rows.sort((a, b) => (a.kind === b.kind ? (a.id < b.id ? -1 : 1) : a.kind < b.kind ? -1 : 1));
  const dataDir = path.join(outDir, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'vk_items.json'), JSON.stringify(rows, null, 2) + '\n');
  const active = rows.filter((r) => !r.deleted);
  console.log(`Kayıtlar: ${rows.length} satır (${active.length} aktif)`);

  // Fotoğraflar: sadece daha önce indirilmemiş olanlar indirilir; uygulamadan silinenler yedekte kalır
  const photoPaths = await listAllPhotoPaths();
  const photosDir = path.join(outDir, 'photos');
  let downloaded = 0;
  const failed = [];
  for (const storagePath of photoPaths) {
    const target = path.join(photosDir, ...storagePath.split('/'));
    if (fs.existsSync(target)) continue;
    try {
      await downloadPhoto(storagePath, target);
      downloaded++;
    } catch (err) {
      failed.push(`${storagePath}: ${err.message}`);
    }
  }
  console.log(`Fotoğraflar: bulutta ${photoPaths.length}, yeni indirilen ${downloaded}`);

  if (failed.length > 0) {
    console.error(`İndirilemeyen ${failed.length} fotoğraf:\n${failed.join('\n')}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
