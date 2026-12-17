# Kulüp Menajeri 26 — veri tabanı

Lig, kulüp ve oyuncu verileri oyun kodundan ayrıdır. Her lig kendi klasöründe durur. Yeni lig eklemek için oyun kodunu değiştirmek gerekmez.

```
data/
  leagues/<lig>/
    sources.json   kulüp kimliği -> Wikipedia sayfa başlığı (içe aktarma ayarı)
    facts.json     içe aktarıcının kaynaktan okuduğu GERÇEK bilgiler (otomatik)
    clubs.json     kulüp bilgileri: gerçek alanlar + "game" altında oyun tahminleri (elle)
    ratings.json   editoryal oyun puanları: genel güç ve mevki (elle)
    players.json   derlenmiş tam oyuncu veri tabanı (otomatik, okunabilir)
  build/<lig>.js   oyunun yüklediği sıkıştırılmış paket (otomatik)
  .cache/          indirilen Wikipedia sayfaları (git'e eklenmez)
tools/
  import_wikipedia.py   kadroları ve oyuncu bilgilerini Wikipedia'dan içe aktarır
  build.js              özellikleri üretir, players.json ve build/<lig>.js dosyalarını yazar
  validate.js           doğrulama testleri ve kapsam raporu
  nations.json          FIFA ülke kodu -> Türkçe ülke adı
```

## Güncelleme akışı

```sh
python3 tools/import_wikipedia.py tr1   # kadroları yeniden çek (önbellek: data/.cache)
node tools/build.js tr1                 # oyuncu veri tabanını ve oyun paketini üret
node tools/validate.js tr1              # doğrula (hata varsa çıkış kodu 1)
```

Önbelleği silip içe aktarıcıyı yeniden çalıştırmak en güncel kadroları getirir. Önbellek: `data/.cache/wikipedia-<lig>.json`.

## Gerçek veri ve oyun tahmini ayrımı

`players.json` içindeki her oyuncuda iki bölüm bulunur:

| Bölüm | İçerik | Kaynak |
|---|---|---|
| `f` (fact) | ad, tam ad, doğum tarihi, uyruk, boy, forma no, kulüp, kiralık durumu ve sahibi, A milli maç sayısı, kaynak sayfa | Wikipedia (kulüp kadro listesi ve oyuncu bilgi kutusu) |
| `g` (game) | ana ve alternatif mevkiler, genel güç, gizli potansiyel, 34 özellik, oyun içi değer, haftalık maaş | **Oyun tahmini.** Gerçek veri değildir. |

Kaynakta bulunmayan gerçek bilgiler uydurulmaz, `null` bırakılır. Şu an Wikipedia'da olmadığı için bütün oyuncularda boş olanlar: güçlü ayak, sözleşme bitişi, piyasa değeri. Kilo tutulmaz. Boy yalnızca özellik üretiminde (kafa, zıplama, güç) kullanılır. Doğum tarihi bilinmeyen oyuncularda (çoğu altyapı oyuncusu) oyun, yalnızca hesaplama için tahmini bir yaş kullanır (`ageEst`).

Kulüplerde ad, tam ad, kuruluş yılı, şehir, stadyum ve kapasite Wikipedia'dan gelir. Renkler ve rakipler genel bilgidir. `game` altındaki itibar, bütçeler, finans, altyapı, tesis, taraftar ve beklenti oyun tahminidir.

## Oyuncu gücü

- **Genel güç**, mevkiye göre ağırlıklandırılmış özelliklerden hesaplanır (`js/attributes.js`, `overall`). Doğrulayıcı her oyuncu için bu eşitliği kontrol eder.
- **Hedef güç** `ratings.json` dosyasından gelir. Bu editoryal tahmin yaşı, son sezonlardaki seviyeyi, kariyeri ve fiziksel durumu hesaba katar. Listede olmayan oyuncular için `build.js` bir formül kullanır: kulüp seviyesi, yaş, Wikipedia sayfası olup olmaması ve A milli maç sayısı.
- **Özellikler** mevki şablonundan, oyuncuya özgü stil sapmalarından, yaş etkisinden (hız 29 yaşından sonra düşer, zihinsel özellikler gelişir), boy etkisinden ve kaptanlıktan üretilir. Ardından genel güç hedefe eşitlenir. Üretim oyuncu kimliğine göre tohumlanır, bu yüzden her derlemede aynı sonuç çıkar.
- **Potansiyel** çarpık dağılımlıdır. Gençlerin hepsi yıldız olmaz.

Ölçek: 95–99 tarihî düzey · 90–94 dünya yıldızı · 85–89 elit · 80–84 üst düzey · 75–79 kaliteli · 70–74 üst lig ortalaması · 65–69 rotasyon · 60–64 alt seviye profesyonel · 60 altı gelişim.

## Doğrulama (`tools/validate.js`)

- Kulüp sayısı, zorunlu kulüp alanları, rakip bağlantıları.
- Benzersiz oyuncu kimliği.
- Aynı oyuncunun iki kulüpte görünmemesi: aynı kaynak sayfası, ya da aynı ad ve doğum tarihi.
- Geçersiz kulüp bağlantısı ve kiralık sahibi tutarlılığı.
- Kulüp içinde mükerrer forma numarası.
- Kadro yeterliliği: en az 22 oyuncu, en az 2 kaleci, savunma, orta saha ve hücum dengesi.
- Özelliklerin 1–99 aralığında olması, güç ile özellik tutarlılığı, potansiyelin güçten küçük olmaması.
- Kaynak çelişkisi: oyuncu sayfasındaki güncel kulüp ile kadro listesinin uyuşmaması (uyarı olarak).

Oyuncu sayfası "X (on loan from <bu kulüp>)" diyorsa oyuncu kiralıkla ayrılmış demektir. `build.js` bu oyuncuyu kadrodan çıkarır ve `players.json` içindeki `excluded` listesine yazar.

## Kayıt uyumluluğu

Kariyer kayıtları kendi kadrolarını içinde taşır. Eski kayıtlar eski kadrolarla oynanmaya devam eder. Yeni veri yalnızca **yeni kariyerlerde** kullanılır. Yeni kayıtlarda `state.data` alanı veri sürümünü (`tr1@2026-10-04`) tutar.

## Yeni lig ekleme

1. `data/leagues/<id>/sources.json`, `clubs.json` ve `ratings.json` dosyalarını hazırla.
2. Sırasıyla `import_wikipedia.py <id>`, `build.js <id>` ve `validate.js <id>` çalıştır.
3. `index.html` içine `<script src="data/build/<id>.js"></script>` ekle (`js/leagues.js` dosyasından önce). Lig, kulüp seçme ekranındaki lig seçicide otomatik görünür.

Kiralık sahibi başka ligdeki bir kulüpse `owner` alanı `<lig>:<kulüp>` biçiminde yazılır (ör. `en1:mun`). Doğrulayıcı aynı oyuncunun iki ligde aktif olmasını da engeller.

## Sözleşmeler ve maaşlar (oyun tahmini)

Kaynakta gerçek sözleşme ve maaş bilgisi olmadığı için `contract` ve gerçek maaş alanları boş kalır. Oyun, kariyer başlarken her oyuncuya `js/market.js` içinde tahmini bir sözleşme verir (`ct.w`: yıllık maaş, milyon €; `ct.end`: son sezonun başlangıç yılı). Maaş, `wage` (haftalık oyun tahmini) alanından türetilir; sözleşme süresi yaşa göre dağıtılır. Kaynakta sözleşme bitişi bulunursa (`contract`, `YYYY-MM-DD`) o tarih kullanılır.

La Liga kulüplerinin sözleşmelerine oyun, İspanya'daki zorunlu serbest kalma bedeli uygulamasına benzer şekilde tahmini bir serbest kalma bedeli ekler (`ct.rc`, piyasa değerinin 4–8 katı). Bu da gerçek veri değil, oyun tahminidir. Diğer liglerde serbest kalma bedeli yalnızca oyuncunun oyunda imzaladığı sözleşmelerde bulunur.

Kiralıklar: kaynaktaki `loan` / `owner` bilgisi oyun başladığında kiralık kaydına (`ln`) dönüşür; sahibi oyundaki dört ligden biriyse oyuncu sezon sonunda kulübüne döner. Kiralık şartları kaynakta olmadığı için maaşın tamamını kiralayan kulüp öder (oyun tahmini).

## Sürüm

| Lig | Sezon | Veri tarihi | Kaynak |
|---|---|---|---|
| tr1 Süper Lig | 2026/27 | Kadro listeleri 27 Ağustos – 4 Ekim 2026 arasında güncellenmiş; içe aktarma 16 Aralık 2026 | en.wikipedia.org (CC BY-SA 4.0) |
| en1 Premier League | 2026/27 | Kadro listeleri 28 Ağustos – 12 Aralık 2026 arasında güncellenmiş; içe aktarma 16 Aralık 2026 | en.wikipedia.org (CC BY-SA 4.0) |
| es1 La Liga | 2026/27 | Kadro listeleri 1 Eylül – 21 Kasım 2026 arasında güncellenmiş; içe aktarma 16 Aralık 2026 | en.wikipedia.org (CC BY-SA 4.0) |
| fr1 Ligue 1 | 2026/27 | Kadro listeleri 12 Ağustos – 19 Eylül 2026 arasında güncellenmiş; içe aktarma 16 Aralık 2026 | en.wikipedia.org (CC BY-SA 4.0) |
