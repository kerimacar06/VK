# VK (Vildan & Kerim) — Kurulum ve Kullanım Rehberi

## 1. Hemen Deneme (Expo Go ile)

Terminalde proje klasöründe şu komutu çalıştırın:

```bash
npx expo start
```

- **Samsung (Android):** Play Store'dan **Expo Go** indirin ve terminaldeki QR kodu okutun.
- **iPhone (iOS):** App Store'dan **Expo Go** indirin ve kamerayla QR kodu okutun.
- **Bilgisayardan Web Önizleme:** Terminalde `w` tuşuna basın.

---

## 2. İki Telefon Arasında Ücretsiz Anlık Senkronizasyon (Supabase)

Uygulama şu an her telefonda yerel olarak hemen çalışır. İki telefonun birbirini anlık görmesi ve fotoğrafların ortak saklanması için ücretsiz Supabase hesabı bağlayabilirsiniz (kredi kartı gerekmez):

1. [supabase.com](https://supabase.com) adresinden ücretsiz hesap açıp yeni bir proje oluşturun.
2. Sol menüden **SQL Editor** sekmesine girin.
3. Bu projedeki `supabase-schema.sql` dosyasının içeriğini kopyalayıp yapıştırın ve **Run** butonuna basın.
4. Sol menüden **Project Settings → API** kısmına girin ve şu iki bilgiyi kopyalayın:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public key**
5. Uygulamada **Özel Günler** sekmesinin en altındaki **İki Telefon Senkronizasyonu** bölümüne bu iki bilgiyi ve ikinizin ortak belirlediği **Oda Kodunu** (ör. `VK-2026`) girip **Kaydet ve Bağlan** deyin.
6. İki telefonda da aynı oda kodunu girdiğinizde tüm mekanlar, filmler, puanlar, harcamalar ve fotoğraflar anlık eşitlenir.

> İsterseniz proje kökünde `.env` dosyası oluşturup şu satırları yazarsanız APK ve Web sürümünde bilgileri tekrar girmenize gerek kalmaz:
> ```env
> EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
> EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOi...
> EXPO_PUBLIC_ROOM_CODE=VK-2026
> ```

---

## 3. Samsung İçin Ücretsiz APK Alma

1. [expo.dev](https://expo.dev) üzerinden ücretsiz hesap açın.
2. Terminalde şu komutları çalıştırın:

```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

3. Derleme bulutta bittiğinde terminalde bir `.apk` indirme linki ve QR kod verecek. Samsung telefonundan indirip doğrudan kurabilirsin.

---

## 4. iPhone İçin Ücretsiz Kurulum (PWA — Ana Ekrana Ekle)

Apple Developer (\$99/yıl) ödemeden iPhone'da uygulama ikonu gibi kullanmak için:

1. Web sürümünü derleyin:
   ```bash
   npx expo export --platform web
   ```
2. Oluşan `dist/` klasörünü [vercel.com](https://vercel.com) veya [netlify.com](https://netlify.com) üzerinden ücretsiz yayınlayın (sürükle-bırak bile yapılabilir).
3. Verilen linki iPhone'da **Safari** ile açın → alttaki **Paylaş** butonuna basın → **"Ana Ekrana Ekle"** deyin.
4. Artık iPhone ana ekranında **VK** ikonuyla tam ekran uygulama gibi açılır ve Samsung'daki APK ile anlık eşitlenir.
