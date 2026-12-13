# VK (Vildan & Kerim) — Proje Özeti ve Çalışma Kuralları

Bu proje (`C:\Users\kerim\Desktop\VK`), Kerim ve kız arkadaşı Vildan'ın yıllarca birlikte kullanacağı, tamamen ücretsiz servisler üzerine kurulu iki kişilik özel mobil/web uygulamasıdır.

## 1. İletişim ve Çalışma Kuralları (ÇOK ÖNEMLİ)
- Tüm iletişim ve uygulama arayüzü **Türkçe** olacak. Kısa, net, anlaşılır ve teknik jargona boğmadan konuş.
- **Kullanıcı açıkça istemeden / onay vermeden asla kod yazma, dosya düzenleme veya uygulamayı değiştirme.** Analiz, öneri veya kontrol istendiğinde sadece rapor ver ve onay bekle.
- Komut çalıştırma işlerini (lint, typecheck, Vercel deploy, EAS OTA update vb.) mümkün olduğunca kullanıcıya yazdırmak yerine doğrudan terminalden kendin çalıştır.
- Her kod değişikliğinden sonra `npx tsc --noEmit` ve `npx expo lint` çalıştırıp sıfır hata ile geçtiğini doğrula.
- Proje kökündeki `AGENTS.md` (Expo SDK 58 kuralları) dosyasına uy: Expo/RN paketlerini her zaman `npx expo install <paket>` ile kur; `ios/` ve `android/` klasörlerini elle oluşturma (CNG kullanılıyor).

---

## 2. Kullanıcılar, Cihazlar ve Yayın (Deploy) Düzeni
Uygulama iki farklı telefonda gerçek zamanlı senkronize çalışır:

1. **Kerim — Samsung (Android):**
   - EAS Build ile alınmış native `.apk` kurulu (`@kerimacar06/vk-app`, `preview` kanalı). `runtimeVersion` politikası `appVersion`: yani `app.json` → `version` (şu an `1.1.0`, `expo-image-manipulator` ile gelen APK).
   - İçinde `expo-updates` (EAS Update / OTA) aktif.
   - **Normal JS / tasarım / özellik değişikliklerinde yeni APK derleme!** Sadece şu komutla OTA güncelleme gönder:
     ```bash
     npx eas-cli@latest update --channel preview --environment preview --platform android --non-interactive --message "Güncelleme açıklaması"
     ```
   - Yalnızca yeni bir native modül veya `app.json` native config plugin değişikliği yapılırsa yeni APK derle. **Derlemeden önce `app.json` `version`'ını artır** (ör. `1.1.0` → `1.2.0`); böylece yeni native kodu bekleyen OTA'lar eski APK'ya gitmez. Bunun dışında `version`'a asla dokunma (değişirse mevcut APK OTA alamaz). Yeni APK eskisi silinmeden üzerine kurulur:
     ```bash
     npx eas-cli@latest build --platform android --profile preview --non-interactive --no-wait
     ```
   - EAS tarafında `preview` ve `production` ortam değişkenleri (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_ROOM_CODE`) tanımlıdır.

2. **Vildan — iPhone 13 (iOS):**
   - Safari üzerinden ana ekrana eklenmiş PWA olarak kullanıyor.
   - **Canlı adres:** `https://vk-rouge-kappa.vercel.app` (Vercel projesi: `vk`).
   - **Önemli:** Yeni bir link oluşturma; her zaman mevcut `https://vk-rouge-kappa.vercel.app` adresi üzerine deploy et. Vildan kısayolu silmeden uygulamayı kapatıp açınca güncellenmeli.
   - Web yayın akışı:
     ```bash
     node scripts/build-web.js
     npx vercel dist --prod --yes
     ```
   - Not: `eas update` komutu `dist/` klasörünü sıfırlayabildiği için gerekirse `npx vercel link --cwd dist --yes --project vk` ile Vercel bağlantısı yenilenir.

3. **GitHub Yedeği:**
   - Özel (private) repo bağlı: `https://github.com/kerimacar06/VK` (`master` dalı).
   - **Veri yedeği:** `.github/workflows/backup.yml` her gece Supabase kayıtlarını ve fotoğraflarını `backup` dalına kaydeder (`scripts/backup-supabase.js`, secret'lar: `SUPABASE_URL`, `SUPABASE_ANON_KEY`).
   - **Değişiklik geçmişi:** Supabase'de `vk_items_history` tablosu, her kaydın değişmeden/silinmeden önceki halini tutar (uygulama anahtarıyla erişilemez). `vk_items` için kalıcı silme (DELETE) kapalı; uygulama silmeyi `deleted` işaretiyle yapar.

---

## 3. Sabit Kişisel Bilgiler (Değiştirilmeyecek)
- **İsimler:** Vildan & Kerim
- **Tanışma tarihi:** `21.08.2024` (`2024-08-21`)
- **Sevgililik başlangıcı / Yıldönümü:** `20.10.2024` (`2024-10-20`)
- **Kerim'in doğum günü:** `03.04.2003` (`2003-04-03`)
- **Vildan'ın doğum günü:** `09.10.2005` (`2005-10-09`)
- **Ortak Supabase oda kodu:** `VK-2026`

---

## 4. Uygulama Özellikleri ve Ekranlar
Alt menü (`FloatingTabBar`) koyu yüzen hap tasarımındadır ve 4 sekmeden oluşur: **Ana Sayfa**, **Mekanlar**, **Filmler**, **Günler**.

- **Ana Sayfa (`src/app/(tabs)/index.tsx`):**
  - Tam ekran ortak çift arka plan fotoğrafı (`assets/couple-bg.jpg` varsayılan; Supabase `shared_meta.couplePhoto` ile iki telefonda ortak değişir).
  - Sayfa dikeyde kaydırılabilir olmalı (`ScrollView` + `bounces`) — Vildan arkadaki fotoğrafa bakmak için kaydırmayı seviyor.
  - Üstte sol `VK` rozeti, sağda aktif kullanıcı değiştirici (`Kerim` / `Vildan`).
  - Altta yarı şeffaf kartlar: ilişki gün sayacı (`20 Ekim 2024`), yan yana 2 kutu (**Gidilecek** ve **İzlenecek**), en altta yaklaşan özel gün geri sayım şeridi.
- **Mekanlar & Date (`src/app/(tabs)/places.tsx`, `src/app/place/[id].tsx`):**
  - `Gidilecekler` / `Gidilenler` sekmeleri ve arama kutusu.
  - Mekan ekleme: ad, kapak fotoğrafı, Instagram/TikTok/YouTube post linki, konum/semt, harita linki, planlanan tarih (`GG.AA.YYYY` + "Bugün" butonu), not.
  - Ziyaret sonrası ("Gittik!"): gidilen tarih, harcama (`₺`), **Vildan / Kerim seçici** ile her kişinin kendi 1–10 puanı (otomatik ortalama) ve kendi ayrı notu.
  - Çoklu anı fotoğrafı galerisi + tam ekran lightbox + onaylı silme.
- **Filmler & Diziler (`src/app/(tabs)/movies.tsx`, `src/app/movie/[id].tsx`):**
  - `İzlenecekler` / `İzlenilenler` sekmeleri, Film/Dizi türü, platform seçimi.
  - Ücretsiz **"Afiş Bul"**: Android'de doğrudan IMDb suggestion API, Web'de CORS'a takılmaması için Vercel `/api/poster` proxy'si, yedek olarak TVMaze API. Ayrıca galeriden afiş seçme.
  - İzledikten sonra Vildan/Kerim ayrı puan ve yorum + izlerken çekilen anı fotoğrafları galerisi ve lightbox.
- **Özel Günler (`src/app/(tabs)/days.tsx`):**
  - Üstte koyu `VİLDAN & KERİM` kartı: yalnızca iki sayaç kutusu (`gündür tanışıyoruz` ve `gündür sevgiliyiz`).
  - Özel günler listesi + özet istatistikler (gidilen mekan, en sevilen mekan, izlenen film/dizi, en sevilen film/dizi).
  - `+ Gün Ekle` modalının içinde: yeni özel gün ekleme, mevcut özel günleri onay dialoguyla silme ve **Ana Sayfa Arka Plan Fotoğrafını Değiştirme**.

---

## 5. Kesinlikle İstenmeyen / Geri Getirilmeyecek Özellikler
Bunları kullanıcı istemedikçe kesinlikle ekleme:
- Bildirimlerde **olmayacaklar:** "İkiniz de puanladınız / ortalama" bildirimi, fotoğraf eklendi bildirimi, "gidilenlere taşıdı" bildirimi, gece sessiz saati, özel günün kendisi günündeki bildirim (sadece 1 ay / 1 hafta / 1 gün önce). Bildirimde puan değeri **gösterilmez** (sürpriz kalır).
- Mekanlarda **kategori filtresi YOK** (Kafe/Restoran/Aktivite çipleri istenmiyor; tümü gözükmeli).
- "Rastgele Seç" / random date seçici **YOK**.
- Özel Günler ekranında:
  - "Her yıl" etiketi **YOK**.
  - "Toplam date harcaması" istatistiği **YOK**.
  - Tanışma / sevgililik tarihinde "Tarihi Düzenle" butonu ve uzun açıklama cümlesi **YOK**.
  - "Bu Telefonun Profili" ve "İki Telefon Senkronizasyonu" ayar kartları **YOK**.
  - Özel gün kartlarının üzerinde doğrudan Sil ikonu **YOK** (silme sadece `+ Gün Ekle` modalı içinde ve onay sorarak yapılır).
- Ana Sayfada sağ üstte kamera ikonu **YOK** (arka plan değiştirme sadece `Günler → + Gün Ekle` içinde).
- Ana sekmenin adı "Özet" değil **Ana Sayfa** olacak.
- Tasarım çizgisi: Sıcak fildişi/krem (`#F2EFE9`, `#FFFFFF`, `#23201D`, `#1C1917`). Çok karanlık veya aşırı rengarenk/göz yoran temalar istenmiyor.

---

## 6. Teknik Mimari ve Önemli Çözümler
- **Teknoloji:** Expo SDK 58 (`~58.1.2`), React 19.3, React Native 0.88.2, Expo Router (`src/app/`), TypeScript.
- **Backend & Senkronizasyon:** Supabase (`public.vk_items` tablosu Realtime + RLS ile, `vk-photos` public Storage bucket, şema `supabase-schema.sql`).
  - **Alan bazlı birleştirme (`src/lib/merge.ts`):** Kayıtlar bütün olarak değil alan alan birleştirilir (`fieldUpdatedAt` damgaları); anı fotoğrafları küme olarak birleşir, silinenler `deletedPhotos`'ta tutulur. Böylece ikisi aynı anda puan/foto eklese de hiçbir şey kaybolmaz. Kayıt güncellemeleri her zaman `applyPatch` üzerinden yapılmalı; formlar sadece gerçekten değiştirilen alanları göndermeli; fotoğraf listesi değişiklikleri `updatePlace(id, (current) => ...)` şeklinde en güncel kayıttan hesaplanmalı.
  - `src/context/AppContext.tsx`: `dataRef` tek doğruluk kaynağı (`commitData` ile hem ref hem state güncellenir), `AsyncStorage` + Supabase çift yönlü senkronizasyon, çevrimdışı silme kuyruğu (`@vk_app_deleted_v1`), uygulama ön plana gelince / internet dönünce otomatik eşitleme, gece yarısı `todayKey` yenileme, silinen/değişen fotoğrafların Storage'dan temizlenmesi.
  - **Kritik kural:** Varsayılan seed verileri (`meta` ve başlangıç özel günleri) sabit eski zaman damgası (`SEED_TIMESTAMP = '2024-01-01T00:00:00.000Z'`) kullanır; böylece yeni kurulan bir cihaz asla buluttaki gerçek `couplePhoto` veya özel günleri ezemez.
- **Tam Ekran Ayarları:**
  - Android APK: `app.json` + `src/app/_layout.tsx` içinde `expo-status-bar` (`hidden: true`) ve `expo-navigation-bar` (`hidden: true`, `enforceContrast: false`) ile üst durum çubuğu (saat/bildirim/şarj) ve alt çubuk tamamen gizli; ön kamera deliği için `useSafeTopPadding()` (`Math.max(insets.top, 26)`).
  - iPhone PWA (`scripts/build-web.js`): `apple-mobile-web-app-status-bar-style="black-translucent"`, `viewport-fit=cover`, iki parmak zoom engeli, `@media (display-mode: standalone)` + `#root { position: fixed; inset: 0 }` ile iOS alt boşluk ("chin gap") düzeltmesi. Krem sayfalarda `WebStatusBarSpacer` üst çentiği `#1C1917` ile doldurur.
- **İkonlar (`src/components/Icon.tsx`):** Web'de font yükleme hatasını sıfırlamak için tüm ikonlar inline `<svg>`, native'de `Feather` olarak çizilir. Yeni ikon eklenecekse `Icon.tsx`'e ekle.
- **Fotoğraflar (`src/components/SmartImage.tsx`, `src/lib/media.ts`):** Native'de `expo-image` (`cachePolicy="memory-disk"`), Web'de doğrudan `<img>` + yükleme göstergesi + hata halinde otomatik yeniden deneme. `AppContext` açılışta tüm kapak ve afişleri arka planda önceden önbelleğe alır (`prefetch`). Web yüklemeleri `<canvas>` ile `1280px` / JPEG `0.78` sıkıştırılıp `cacheControl: '31536000'` ile Supabase Storage'a yüklenir.
- **Bildirimler:**
  - Gidenler (sadece diğer kişiye): yeni mekan/film/dizi eklendi; ilk puan verildiğinde diğeri henüz puanlamadıysa "⭐ X puanını verdi · Sıra sende!" (puan gizli). Her gün 10:00 (TR): özel günlere 1 ay / 1 hafta / 1 gün kala (doğum günü sadece diğer kişiye, diğer günler ikisine), planlanan date'ten 1 gün önce ikisine.
  - Sunucu: `supabase/functions/vk-notify` (Deno Edge Function, `--no-verify-jwt`). `logic.ts` saf karar mantığı (Node ile test edilebilir), `index.ts` gönderim. `vk_items` tetikleyicisi (pg_net) sadece kayıt id'sini yollar; fonksiyon kaydı kendisi okur, "son 3 saat" tazelik kontrolü yapar ve `vk_notification_log` ile her bildirimi en fazla bir kez yollar. Günlük hatırlatma `pg_cron` (`vk-daily-reminders`, 07:00 UTC). Fonksiyon secret'ları: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (değerler `.env`'de).
  - Android: `expo-notifications` + Expo Push (`src/lib/notifications.ts`), Firebase `google-services.json` + EAS'ta FCM V1 anahtarı gerekir. Bildirim ikonu `assets/notification-icon.png`.
  - iPhone PWA: `public/sw.js` service worker + Web Push (`src/lib/notifications.web.ts`, `EXPO_PUBLIC_VAPID_PUBLIC_KEY`). İzin isteği dokunuşla başlamalı (öncesinde `await` yok).
  - Telefon kaydı `vk_register_push` RPC'si ile `vk_push_subscriptions` tablosuna yazılır (tablo uygulamaya kapalı). Açma butonu `Günler → + Gün Ekle → Bildirimler` (`src/components/NotificationSettings.tsx`); bildirim, açıldığı andaki ana sayfa kullanıcısı (`settings.notificationOwner`) adına gelir. `NotificationBridge` her açılışta adresi sessizce yeniler ve bildirime dokununca ilgili sayfayı açar.
- **Uyarı / Onaylar (`src/lib/feedback.ts`):** Web'de `Alert.alert` çalışmadığı için her zaman `showAlert` ve `confirmDialog` kullan.
- **Klavye:** Formlarda `KeyboardAvoidingView` + odaklanınca aşağı kaydırma + `app.json` `android.softwareKeyboardLayoutMode: "resize"` korunmalı.
