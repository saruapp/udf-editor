## 0.7.15 (2026-12-29)

- Satır yalnız boşluk ve sekmeden bölünür kuralı `.udf-editor-root` sarmalayıcısı olmadan da çalışır.
- `js-udf-tools ^0.12.20` bağımlılığı.
- npm/README bağlantıları saruapp.tech/open-source adresine yönlendirildi.

## 0.7.14 (2026-12-28)

`js-udf-tools`'un §21–§25 değişikliklerini taşıyan `^0.12.19` sürümünü gerektirir.

- Sayfalar UYAP Doküman Editörü ile aynı yerden bölünür: satır yüksekliği, kelime bölme, sayfa sonu ve paragraf boşluğu kuralları UYAP'ta ölçüldü.
- Bir sayfadan uzun liste ve tablo sayfalara bölünür, dosyada tek kalır. Dosyaya yalnız "Yeni sayfa" ile konan kesme yazılır.
- Yeni: sayfa numarası menüsü, yatay sayfa, arka plan resmi (Sayfa yapısı). UYAP'tan indirilen belgenin doğrulama satırı ve karekodu görünür.
- Tab sonraki hücreye geçer, Ctrl+Home/End seçimi kaldırır, sayfa sınırında Backspace ve Delete çalışır.
- Açılan belgede Ctrl+Z belgeyi silmez. Düzenlenen tabloda sütun genişlikleri korunur. Yazı tipi adı tırnaksız görünür.
- npm paketine `README.md` ve `LICENSE` eklendi (`files` alanı); npm sayfasında README görünür.

## 0.7.13 (2026-12-27)

- `js-udf-tools ^0.12.18`: UYAP form alanı (`<field>`) ve `<space>` paragraf içeriği düz yazı olarak okunur (belgedeki alan yazısı kaybolmaz).
- `CLAUDE.md` eklendi (AGENTS.md referansı; Claude/asistan commit ve `Co-Authored-By` yasağı).

## 0.7.12 (2026-12-27)

- Resim boyutlandırma: seçili resmin dört köşesinden çekilir, oranı korunur. Resim satırın, tablo hücresinin ve sayfanın yazı alanını aşamaz. Dar ekranda köşe imlecin altında kalır, dokunmatikte de çalışır, çekerken Esc vazgeçer.
- Seçili resmin altındaki kutuya genişlik ya da yükseklik cm olarak yazılır; "Asıl boyut" resmi kendi boyutuna döndürür.
- Geri alma ve yineleme ekrandaki resmi de belgedeki boyutla birlikte değiştirir; her boyutlandırma ayrı bir adımdır.
- Çok sayfalı belgede üst/alt bilgi bir sayfada değişince aynı olan bütün sayfalarda değişir. Önceden öbür sayfalarda eskisi kalıyor, UDF'ye birden çok üst bilgi yazılıyordu.
- `js-udf-tools ^0.12.17` (çizgisiz tablo).

## 0.7.11 (2026-12-27)

- Resim artık satır içidir: yan yana resimler yan yana, yazının içindeki resim yazının içinde kalır; ortalı ve sağa yaslı resim hizasını korur. Taranmış sayfalar yine ayrı paragraflardır.
- Üst/alt bilgideki resim ve antet tablosu içe aktarılır ve indirilen UDF'de yerinde kalır (`js-udf-tools ^0.12.16`).
- Her sayfaya kopyalanan aynı üst/alt bilgi UDF'ye bir kez yazılır; belge yeniden açıldığında antet üst üste çıkmaz.
- Sayfalama resimli paragrafı resmin önünden böler; sığmayan resimli satır önceki sayfaya çekilmez.

## 0.7.10 (2026-12-27)

- UYAP'ta kaydedilmiş resimli belge düzenlenip indirilince resimler korunur ve belge UYAP Döküman Editörü'nde açılır (`js-udf-tools ^0.12.15`).
- UDF'ye konamayan resim (ör. internet sayfasından yapıştırılan) varsa indirme mesajında bildirilir: "Bir resim belgeye eklenemedi."

## 0.7.9 (2026-12-27)

- Sayfalama transaction'ları kullanıcı işleminin undo olayına bağlanır (`appendedTransaction`): Ctrl+Z/Ctrl+Y sayfalamayı ayrı adım olarak geri almaz; kullanıcı değişikliğiyle birlikte satır bölme/taşıma da geri alınır/yeniden uygulanır. İçe aktarma sayfalaması undo geçmişine girmez.
- Üstbilgi/altbilgi kopyalama döngüsü her sayfada güncel `doc`'u okur; çok sayfalı belgede önceki sayfaya eklenen chrome sonraki sayfaların konumunu kaydırmaz.
- Satır bölme noktası grapheme sınırına indirgenir (`snapTextSplitIndex`): emoji vekil çifti, birleşik işaret, varyasyon seçicisi ve ZWJ zinciri bölünmez.
- `.uyap-fit` yalnız yatayda kırpar (`overflow-x: clip`); yükseklik ölçümü bir kare geciktiğinde dikey taşan yeni satırlar kırpılmaz.

## 0.7.8 (2026-12-27)

- Sayfalama artık **çift yönlü**: üstteki boşluklar silinince sayfa sonunda taşan satırlar/bloklar önceki sayfanın boş alanına geri akar (Word/UYAP davranışı). Boşalan sayfa otomatik kapanır; manuel "Yeni sayfa" sınırları (`manualBreak`) korunur.
- Paragraf devamı önceki sayfanın son paragrafına birleştirilir; fazla satırlar taşma pass'inde yeniden bölünür (satır satır geri akış). Tablo/resim/liste gibi bölünemeyen bloklar yalnız tamamen sığarsa yukarı çekilir.
- Gövdesi kalmayan (yalnız üstbilgi/altbilgi) sayfalar temizlenir.

## 0.7.7 (2026-12-27)

- Sayfalama taşan içeriği mevcut sonraki sayfanın gövde başına (üstbilgi varsa altına) aktarır; yalnız son sayfadan taşan için yeni sayfa açar. Önceden her düzenlemede taşan blok için yeni sayfa açılıyordu; üstten boşluk eklenince metin satır satır ayrı sayfalara bölünüyordu.
- Sayfa sonunda bölünen paragrafın devamı `continuation` işaretiyle taşınır ve hedef sayfadaki aynı paragraf parçasıyla birleştirilir (her satır ayrı paragraf/sayfa olmaz; imleç eşlemesi üstbilgi yüksekliğini hesaba katar).
- `js-udf-tools ^0.12.14` bağımlılığı.

## 0.7.5 (2026-12-27)

- Editörde resim boyutlandırma: `@tiptap/extension-image` `resize` etkin (köşe tutamaçları, oran korunur, min 20px). Değişen `width`/`height` dışa aktarımda px→pt UDF'e yazılır.
- UDF resim boyutları pt→px render edilir (tam sayfa resimler doğru boyutta görünür); `js-udf-tools ^0.12.12`.

## 0.7.4 (2026-12-27)

- Tam sayfa resimli belgeler (her paragrafta tek resim) sayfa bölmeyi düzeltir: taşan ilk gövde bloğu (ör. resim) yerinde kalır, ardındaki bloklar sonraki sayfaya taşınır (`paginationMoveStart`). Resim boyutları (`width`/`height`) korunur; `js-udf-tools ^0.12.11`.

## 0.7.3 (2026-12-27)

- İmzalı belgeye yeniden imza atma (eş-imza): belge değiştirilmediyse orijinal `content.xml` + mevcut `sign.sgn` taban alınır; yeni imza eski imzaların üzerine yazılmaz, eklenir (UYAP gibi tek `sign.sgn` içinde çok imza). İmza eklemek "değişiklik" sayılmaz; sonraki indirmeler yeni imzalı baytları korur. İçerik/kenar boşluğu değiştiyse imza anlamını yitirir (yeniden üretim + uyarı).
- `js-udf-tools ^0.12.10` bağımlılığı.

## 0.7.2 (2026-12-26)

- Çok imzalı `.udf`: `ImportedUdfDocument.signature.signers` tüm imzalayanları (`signerName`, `signingTime`, `serialNumber`, `qualified`) taşır; bilgi çubuğu hepsini listeler (`İmzalayanlar (N): …`). `signerName`/`signerCount` alanları geriye uyumludur (ilk imzalayan).
- İmzalı belgede değişiklik yapmadan UDF indirme orijinal baytları (`sign.sgn` dahil) korur; içerik veya kenar boşluğu değişince imza düşer (UYAP davranışı) ve uyarı gösterilir.
- İçe aktarma sonrası otomatik sayfalama `dirty` işaretlemez; `prepareTabText` mevcut `span.udf-tab` düğümlerini iç içe sarmaz.
- `js-udf-tools ^0.12.7` bağımlılığı (girintili paragrafta `TabSet` konumu).

## 0.7.1 (2026-12-23)

- Sürüm 0.7.1

## 0.7.0 (2026-12-22)

- İmzalı `.udf` içe aktarımında `ImportedUdfDocument.signature` özeti (`signerName`, `signingTime`, `serialNumber`, `qualified`, `signerCount`); imza bloğu düzenlenebilir gövdeye girmez.
- `UdfEditorPort.signDocument` portu ve "İmzala" akışı (UDF dışa aktar → port → `attachUdfSignature` → `<ad>-imzali.udf` indir; port yoksa düğme gizli).
- İmzalı belgede bilgi çubuğu, içerik değişince "Düzenleme imzayı geçersiz kılar" uyarısı; `onImported` geri çağrısı `signature` taşır.
- `js-udf-tools ^0.11.0` bağımlılığı.

## 0.6.3 (2026-12-21)

- Sürüm 0.6.3

## 0.6.2 (2026-12-21)

- Sürüm 0.6.2

## 0.6.1 (2026-12-21)

- Sürüm 0.6.1

## 0.6.0 (2026-12-21)

- Sürüm 0.6.0

## 0.5.1 (2026-12-21)

- Sürüm 0.5.1

## 0.5.0 (2026-12-21)

- Sürüm 0.5.0

## 0.4.1 (2026-12-20)

- Sürüm 0.4.1

## 0.4.0 (2026-12-18)

- Sürüm 0.4.0

## 0.3.2 (2026-12-16)

- Editör alanı (`.uyap-paper`) varsayılan olarak A4 sayfası boyutunda: `max-height` ekran sınırı kaldırıldı, `min-height: calc(29.7cm + 40px)`; A4 sayfa bileşen içinde iç dikey scroll olmadan sığar.

## 0.3.1 (2026-12-15)

- Sürüm 0.3.1

## 0.3.0 (2026-12-15)

- Sürüm 0.3.0

## 0.2.0 (2026-12-15)

- Sürüm 0.2.0

## 0.1.1 (2026-12-15)

- Sürüm 0.1.1

# Changelog

## 0.1.0 (2026-12-13)

- İlk sürüm: A4 UDF editörü, port arayüzü, `.udf` içe aktarma, stil dosyası.
