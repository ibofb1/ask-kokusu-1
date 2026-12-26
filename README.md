# ask kokusu — başlangıç projesi

Bu depo, PC ve Android tarayıcılarında çalışabilecek, kurulabilir PWA arayüzünün ilk iskeletidir.

## Çalıştırma
1. Node.js LTS kurun.
2. Bu klasörde `npm install` çalıştırın.
3. `npm run dev` ile geliştirme sunucusunu başlatın.

## Önemli durum
Bu sürüm **arayüz prototipidir**. Gerçek kullanıcı hesapları, iki kişi arasında senkronizasyon, push bildirimleri, fotoğraf depolama, otomatik İstanbul etkinlik taraması ve kalıcı Tosi verisi henüz bağlı değildir. Bunlar için Supabase projesi, veritabanı tabloları, erişim kuralları, sunucu fonksiyonları ve bildirim/etkinlik kaynakları kurulmalıdır.

`.env.example` dosyasını `.env` olarak kopyalayıp Supabase bilgileri girilmeden bulut bağlantısı aktif olmaz. Gerçek kullanıcı şifreleri veya gizli anahtarlar kaynak koda yazılmamalıdır.

## Koruma yaklaşımı
Uygulama sürümü ile kullanıcı verileri ayrı tutulmalıdır. Dağıtım sırasında veritabanı sıfırlanmamalı; şema değişiklikleri geriye uyumlu migration'larla yapılmalı ve düzenli yedek alınmalıdır.
