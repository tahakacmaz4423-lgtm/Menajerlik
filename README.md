# Kulüp Menajeri 26

Telefonda tarayıcıdan oynanan futbol menajerlik oyunu (HTML + JavaScript, kurulum gerektirmez).

- Süper Lig takımlarından birini seç, kadro / diziliş / taktik / transfer yönet.
- Maçları kuşbakışı 2D sahada canlı izle (1x–8x hız, oyuncu değişikliği, maç içi taktik).
- 34 haftalık lig, puan durumu, fikstür, gol krallığı, sezon geçişi (yaşlanma, gelişim, emeklilik, altyapı).
- İlerleme tarayıcıya otomatik kaydedilir. "Ana ekrana ekle" ile uygulama gibi açılır.

## Dosyalar
- `index.html` — giriş noktası
- `js/data.js` — lig, takım ve oyuncu verisi (düzenlemesi kolay: `"Ad|MEVKİ|yaş|güç"`)
- `js/core.js` — kadro, fikstür, puan durumu, transfer, sezon
- `js/engine.js` — 2D maç motoru (ekrandan bağımsız)
- `js/render.js` — saha çizimi
- `js/ui.js` — ekranlar

## Yerelde çalıştırma
```
python3 -m http.server 8000
```
ardından `http://localhost:8000` adresini aç.

Not: Kadrolar 2025-26 sezonu bilgisine dayanır, eksik/eski olabilir; bilinmeyen mevkiler kurgusal oyuncularla doldurulur.
