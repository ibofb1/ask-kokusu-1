# ask kokusu 💜

React + Vite, Supabase Auth, Postgres, Realtime, Storage ve Web Push kullanan özel çift uygulaması. Sohbet sistemi yoktur.

## Kurulum
- `npm ci`, ardından `npm run dev`.
- Vercel'de `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değişkenleri mevcut projeyi göstermelidir. Yalnızca publishable/anon key kullanın.
- Supabase ortamında `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (ve isteğe bağlı `VAPID_SUBJECT`) eşleşen anahtar çifti olarak tanımlanmalıdır. Gizli anahtarlar tarayıcıya/depoya yazılmaz. İstemci açık VAPID anahtarını oturum doğrulamalı status işlevinden alır.
- `supabase/migrations/` altında canlı projeye uygulanmış ek migration'lar saklanır; mevcut eşleşme tablolarının üzerine çalışırlar. Boş proje kurulumu için ayrıca ilk çekirdek şema gerekir.
- `supabase/functions/swift-handler/index.ts` yayınlanan API kaynağıdır. CORS, kullanıcı doğrulaması, atomik saatlik sınır, özel bildirim kaydı, etkinlik ilgisi, katalog önbelleği ve web push içerir.

## Kullanım
Her partner hesabında bildirim iznini **Bildirimleri Aç** düğmesinden vermelidir. Uygulama içi bildirim özel olarak saklanır; işletim sistemi bildirimi izin, geçerli VAPID çifti ve tarayıcı desteği gerektirir.
Özel Date fotoğrafları private Storage bucket'ında, süreli imzalı bağlantılarla gösterilir. Diğer ortak özellikler Realtime ve 15 saniyelik yeniden kontrol ile senkronize edilir.
Android veya masaüstü Chrome/Edge üzerinden tarayıcının uygulamayı yükleme menüsünden kurulabilir. İnternet gerekir. 
Etkinlik kataloğu Aktiviteler açıldığında/yenilendiğinde Biletinial kaynaklarını kontrol eder; üç saatlik sunucu önbelleği kullanır. Kaynak erişilemiyorsa gösterilen bağlantılardan güncel veriyi kontrol edin veya kendi planınızı ekleyin. Listeleme tüm İstanbul etkinliklerini garanti etmez.
Güncellemeler mevcut ortak hesabı ve buluşma tarihini silmez.


## Filmler
Ortak izleme listesi ve izledikleriniz Supabase'de saklanır. Film araması Türkçe/İngilizce Wikidata açık kataloğundan yapılır; bulunamayan filmler elle girilebilir. Her üye izlenen film için kendi 1–10 puanını ve yorumunu kaydedebilir. Çiftte ilk eşleşen üye İbo, ikinci üye Su olarak gösterilir. İki kullanıcının değerlendirmeleri ayrı satırlardır ve RLS diğerinin değerlendirmesini düzenlemeyi engeller.

Film afişleri Wikidata'daki IMDb kimliğinden MetaHub'ın herkese açık poster bağlantısıyla eşleştirilir; Commons posterleri yedek kaynaktır. Eski kayıtlar açıldığında eksik afişleri otomatik çözümler, film/puan/yorum verilerini değiştirmez.

## Canlı konum ve iPhone
Konum sekmesinde paylaşım yalnızca kullanıcı kendi düğmesine bastığında başlar. Yaklaşık 15 saniyede güncellenir; eşleşen partner 5 saniyede bir son konumu kontrol eder. Uygulama arka plana geçtiğinde paylaşım durur ve son konum silinmeye çalışılır. Sunucu, bağlantı kesildiğinde satırı 90 saniye sonra gizler; dakikalık cron işi zaman aşımına uğrayan satırları temizler. Konum geçmişi yoktur. Konumu üçüncü taraf OpenStreetMap haritasında göstermek isteğe bağlıdır.
iPhone/iPad iOS/iPadOS 16.4+ için Safari üzerinden Paylaş → Ana Ekrana Ekle → Web Uygulaması Olarak Aç. Tosi simgesinden açıp Bildirimleri Aç'a dokunun; geçerli web push aboneliği varsa uygulama kapalıyken de sistem bildirimi alınabilir. Bu ücretsiz web uygulaması kurulumudur, App Store dağıtımı değildir.

## Android anlık bildirim (1.3.0)
Firebase Cloud Messaging (FCM) SDK desteği ve sunucu tarafında özel bildirim belirteci kaydı eklenmiştir. FCM sadece bir uyandırma sinyali gönderir; bildirim içeriği Supabase'den alınır. Gönderici hesabı gizli anahtarı ve Android yapılandırma anahtarı henüz tanımlı değilse 15 saniyelik ön plan kontrolü ve işletim sistemi yönetimli arka plan kontrolü çalışmaya devam eder. Kurulum için android-app/README.md dosyasına bakın.

## Android 1.4.0
Özel Date albümü daha küçük kartlar ve uygulama içi fotoğraf büyütme ekranı kullanır. Fotoğraflı anı eklendiğinde veritabanında diğer üye için tek bildirim oluşturulur ve kaydetme isteğindeki sunucu tarafı web/Android push gönderimini dener. Web bildirim abonelikleri daha önce izin verildiyse uygulama açıldığında onarılır, Apple ve diğer web push istekleri yüksek öncelikle gönderilir; kullanılamaz abonelikler silinir. Bildirimler bölümünden deneme web bildirimi gönderilebilir. Android gerçek anlık teslimat FCM gönderici ayarlarının tamamlanmasına bağlıdır.

Android 1.4.0'da kullanıcı açıkça başlattığı konum paylaşımını, ekran kilitli veya uygulama arka plandayken, görünür kalıcı Android konum bildirimi ile sürdürebilir. Bildirimden veya Konum ekranından kapatılabilir; en fazla 24 saat sürer, geçmiş tutulmaz, son konum 90 saniye sonra gizlenir. Zorla durdurma veya işletim sisteminin süreci sonlandırması paylaşımı keser ve kendiliğinden yeniden başlatılmaz. iPhone PWA yalnızca ön planda GPS paylaşabilir; arka plan GPS için imzalı native iOS uygulaması gerekir.
