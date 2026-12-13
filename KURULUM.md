# VK (Vildan & Kerim) — Kurulum ve Yayın Rehberi

Uygulama iki telefonda çalışır ve Supabase üzerinden anlık eşitlenir:

- **Kerim — Samsung (Android):** EAS ile derlenmiş `.apk` (`preview` kanalı). Kod değişiklikleri OTA ile kendiliğinden gelir.
- **Vildan — iPhone (iOS):** `https://vk-rouge-kappa.vercel.app` adresinin Safari'de "Ana Ekrana Ekle" ile eklenmiş hali (PWA).

---

## 1. Ortam Değişkenleri

Proje kökündeki `.env` dosyası (git'e eklenmez):

```env
EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
EXPO_PUBLIC_ROOM_CODE=VK-2026
```

Aynı değerler `eas.json` içindeki `preview` ve `production` profillerinde de tanımlıdır.

---

## 2. Supabase

- **Sıfırdan kurulum:** `supabase-schema.sql` içeriğini Supabase Dashboard → SQL Editor'e yapıştırıp **Run**.
- **Mevcut kurulumu güncelleme (bir kez):** `supabase-guncelleme-2026-12.sql` → kalıcı satır silmeyi kapatır, değişiklik geçmişi (`vk_items_history`) ekler, bildirim tablolarını, tetikleyicisini ve günlük hatırlatma zamanlayıcısını kurar.
- Yanlışlıkla silinen/değişen bir kaydın eski hali: Table Editor → `vk_items_history`.

---

## 3. Güncelleme Yayınlama

**Android (JS / tasarım değişiklikleri — yeni APK gerekmez):**

```bash
npx eas-cli@latest update --channel preview --environment preview --platform android --non-interactive --message "Açıklama"
```

**iPhone (web):**

```bash
node scripts/build-web.js
npx vercel dist --prod --yes
```

**Yeni APK (sadece yeni native modül veya native ayar eklendiğinde):**

1. `app.json` içindeki `version` değerini artır (ör. `1.1.0` → `1.2.0`). Bu, OTA güncellemelerin yeni modülü bilmeyen eski APK'ya gitmesini engeller.
2. Derle:
   ```bash
   npx eas-cli@latest build --platform android --profile preview --non-interactive --no-wait
   ```
3. Yeni APK'yı eskisini **silmeden** üzerine kur (veriler korunur).

> `version` değerini sebepsiz değiştirme: değiştiği an mevcut APK'ya OTA güncellemesi gitmez.

---

## 4. Otomatik Yedek

`.github/workflows/backup.yml` her gece 04:00'te Supabase'deki tüm kayıtları (`data/vk_items.json`) ve fotoğrafları (`photos/`) GitHub'daki `backup` dalına kaydeder. Uygulamadan silinen fotoğraflar yedekte kalır.

- Gerekli repo secret'ları: `SUPABASE_URL`, `SUPABASE_ANON_KEY`
- Elle çalıştırma: GitHub → Actions → **Supabase Yedeği** → Run workflow
- Bilgisayarda elle yedek: `SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/backup-supabase.js yedek-klasoru`

---

## 5. Bildirimler

**Bir kerelik kurulum:**

1. **SQL:** `supabase-guncelleme-2026-12.sql` (veya sıfırdan kurulumda `supabase-schema.sql`) çalıştırılmış olmalı.
2. **Sunucu fonksiyonu:**
   ```bash
   npx supabase login
   npx supabase functions deploy vk-notify --project-ref djaacxhztswinqxmkglz --no-verify-jwt
   ```
   Supabase Dashboard → Edge Functions → Secrets: `VAPID_PUBLIC_KEY` ve `VAPID_PRIVATE_KEY` (değerler `.env` içindeki `EXPO_PUBLIC_VAPID_PUBLIC_KEY` ve `VAPID_PRIVATE_KEY`).
3. **Android (Firebase):** Firebase Console'da proje → Android uygulaması ekle (paket adı `com.vk.app`) → `google-services.json`'ı proje köküne koy. Proje ayarları → Service accounts → "Generate new private key" ile indirilen JSON'u expo.dev → Proje → Credentials → Android → FCM V1 service account key alanına yükle (bu JSON'u git'e ekleme).
4. **Telefonlarda:** Günler → + Gün Ekle → Bildirimler → **Bildirimleri Aç**. Ana sayfadaki kullanıcı seçici o telefonun sahibinde olmalı (Kerim / Vildan).
