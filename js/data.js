/* Kulüp Menajeri 26 — veri kayıt noktası
 *
 * Lig, kulüp ve oyuncu verileri artık oyun kodunun dışında tutulur:
 *   data/leagues/<lig>/   kaynak veri (clubs.json, facts.json, ratings.json, players.json)
 *   data/build/<lig>.js   oyunun yüklediği paket (node tools/build.js <lig> ile üretilir)
 * Paketler KM.LEAGUE_DATA altına kaydolur; js/leagues.js onları oyunun kullandığı biçime çevirir.
 *
 * Bu dosyada yalnızca oyun içinde üretilen (altyapıdan gelen gençler, transfer sonrası takviye)
 * kurgusal oyuncuların isim havuzları bulunur. Gerçek kadrolarda kurgusal oyuncu yoktur.
 */
(function () {
  const KM = (globalThis.KM = globalThis.KM || {});

  KM.DATA = {
    leagues: [],

    // Kurgusal oyuncu isimleri
    names: {
      trFirst: ['Ahmet', 'Mehmet', 'Mustafa', 'Emre', 'Burak', 'Can', 'Cem', 'Deniz', 'Efe', 'Emir', 'Enes', 'Eren', 'Furkan', 'Hakan', 'Halil', 'Hasan', 'İbrahim', 'İsmail', 'Kaan', 'Kerem', 'Mert', 'Murat', 'Oğuz', 'Okan', 'Onur', 'Ozan', 'Ömer', 'Serdar', 'Sinan', 'Tolga', 'Tuna', 'Umut', 'Volkan', 'Yasin', 'Yusuf', 'Barış', 'Batuhan', 'Berkay', 'Doğukan', 'Egemen', 'Alper', 'Arda', 'Atakan', 'Baran', 'Ege', 'Göktuğ', 'Kağan', 'Metehan', 'Oğuzhan', 'Yiğit', 'Selim', 'Taha', 'Alp', 'Bora', 'Çağan'],
      trLast: ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın', 'Özdemir', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek', 'Polat', 'Korkmaz', 'Karaca', 'Tekin', 'Güneş', 'Bulut', 'Aktaş', 'Yavuz', 'Türkmen', 'Uçar', 'Akın', 'Bozkurt', 'Ateş', 'Duman', 'Erdem', 'Keskin', 'Sarı', 'Taş', 'Uysal', 'Özer', 'Gündoğdu', 'Akgül', 'Bayram', 'Coşkun', 'Gür', 'Işık', 'Altun', 'Ergin', 'Sezer', 'Tuncer'],
      fFirst: ['Lucas', 'Mateus', 'Bruno', 'João', 'Diego', 'Marko', 'Luka', 'Ivan', 'Moussa', 'Ibrahima', 'Kevin', 'Daniel', 'Jonas', 'Erik', 'Nikola', 'Samuel', 'Paulo', 'Andrés', 'Yannick', 'Cheikh', 'Rafael', 'Adam', 'Filip', 'Oscar', 'Mamadou'],
      fLast: ['Silva', 'Santos', 'Pereira', 'Costa', 'Mendes', 'Petrović', 'Jovanović', 'Kovač', 'Diallo', 'Traoré', 'Mensah', 'Larsen', 'Nielsen', 'Novak', 'Horvat', 'Fernandes', 'Ramos', 'Koné', 'Sow', 'Lindqvist', 'Okafor', 'Barros', 'Marić', 'Sylla', 'Andersen'],
    },
  };
})();
