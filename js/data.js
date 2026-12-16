/* Kulüp Menajeri 26 — lig, takım ve oyuncu verisi
 *
 * Oyuncu satırı biçimi:  "Ad Soyad|MEVKİ|yaş|güç"
 * Mevkiler: GK (kaleci), CB (stoper), LB (sol bek), RB (sağ bek), DM (defansif orta saha),
 *           CM (merkez orta saha), AM (ofansif orta saha), LW (sol kanat), RW (sağ kanat), ST (santrafor)
 *
 * Kadrolar 2025-26 sezonu bilgisine göre hazırlanmıştır; eksik/yanlış olabilir.
 * Burada adı geçmeyen mevkiler oyun başında üretilen kurgusal oyuncularla tamamlanır.
 * "level" kurgusal oyuncuların ortalama gücünü belirler. "budget" milyon € cinsinden transfer bütçesidir.
 */
(function () {
  const KM = (globalThis.KM = globalThis.KM || {});

  KM.DATA = {
    leagues: [
      {
        id: 'tr1',
        name: 'Süper Lig',
        country: 'Türkiye',
        teams: [
          {
            id: 'gs', name: 'Galatasaray', short: 'GS', c1: '#a90432', c2: '#fdb912', level: 78, rep: 95, budget: 32,
            players: [
              'Uğurcan Çakır|GK|30|82', 'Günay Güvenç|GK|35|74',
              'Davinson Sánchez|CB|30|81', 'Abdülkerim Bardakcı|CB|32|79', 'Kaan Ayhan|CB|31|77', 'Metehan Baltacı|CB|24|70',
              'Wilfried Singo|RB|25|80', 'Ismail Jakobs|LB|27|77', 'Eren Elmalı|LB|26|76',
              'Lucas Torreira|DM|30|82', 'Mario Lemina|DM|33|78', 'Gabriel Sara|CM|27|81', 'İlkay Gündoğan|CM|36|82', 'Berkan Kutlu|CM|28|73',
              'Yunus Akgün|RW|26|79', 'Leroy Sané|RW|30|84', 'Barış Alper Yılmaz|LW|26|81', 'Roland Sallai|RW|29|79',
              'Victor Osimhen|ST|28|88', 'Mauro Icardi|ST|33|80',
            ],
          },
          {
            id: 'fb', name: 'Fenerbahçe', short: 'FB', c1: '#0b2a6f', c2: '#ffed00', level: 78, rep: 94, budget: 30,
            players: [
              'Ederson|GK|33|85', 'İrfan Can Eğribayat|GK|28|74',
              'Milan Škriniar|CB|31|83', 'Jayden Oosterwolde|CB|25|78', 'Çağlar Söyüncü|CB|30|77', 'Yiğit Efe Demir|CB|22|70',
              'Nelson Semedo|RB|33|78', 'Mert Müldür|RB|27|76', 'Archie Brown|LB|24|76', 'Levent Mercan|LB|26|74',
              'Edson Álvarez|DM|29|81', 'İsmail Yüksek|DM|27|77', 'Fred|CM|33|80', 'Mert Hakan Yandaş|CM|32|73',
              'Marco Asensio|AM|30|83', 'Anderson Talisca|AM|32|80',
              'Kerem Aktürkoğlu|LW|28|81', 'Anthony Musaba|LW|26|73', 'Dorgeles Nene|RW|24|77', 'Oğuz Aydın|RW|26|75',
              'Youssef En-Nesyri|ST|29|81', 'Jhon Durán|ST|23|80',
            ],
          },
          {
            id: 'bjk', name: 'Beşiktaş', short: 'BJK', c1: '#111111', c2: '#ffffff', level: 75, rep: 90, budget: 20,
            players: [
              'Ersin Destanoğlu|GK|25|75', 'Devis Vásquez|GK|28|74',
              'Felix Uduokhai|CB|29|76', 'Tiago Djaló|CB|26|76', 'Emirhan Topçu|CB|25|74', 'Gabriel Paulista|CB|36|74',
              'Amir Murillo|RB|30|76', 'Jonas Svensson|RB|33|72', 'Rıdvan Yılmaz|LB|25|74',
              'Wilfred Ndidi|DM|30|80', 'Kartal Kayra Yılmaz|DM|25|70', 'Orkun Kökçü|CM|26|82', 'Salih Uçan|CM|32|72', 'Demir Ege Tıknaz|CM|22|72',
              'Rafa Silva|AM|33|81', 'Václav Černý|LW|29|77', 'Jota Silva|LW|27|76', 'Milot Rashica|RW|30|76', 'Cengiz Ünder|RW|29|77',
              'Tammy Abraham|ST|29|80', 'El Bilal Touré|ST|25|76',
            ],
          },
          {
            id: 'ts', name: 'Trabzonspor', short: 'TS', c1: '#7a1033', c2: '#6cc0ee', level: 73, rep: 85, budget: 15,
            players: [
              'André Onana|GK|30|82',
              'Stefan Savić|CB|35|77', 'Arseniy Batagov|CB|24|74', 'Chibuike Nwaiwu|CB|23|72',
              'Pedro Malheiro|RB|25|71', 'Wagner Pina|LB|24|73', 'Mustafa Eskihellaç|LB|29|72',
              'Okay Yokuşlu|DM|32|74', 'Tim Jabol-Folcarelli|CM|26|73', 'Benjamin Bouchouari|CM|25|73', 'Ozan Tufan|CM|31|72',
              'Ernest Muçi|AM|25|76', 'Christ Inao Oulaï|AM|20|71',
              'Oleksandr Zubkov|LW|30|75', 'Anthony Nwakaeme|LW|37|72', 'Edin Višća|RW|36|74',
              'Paul Onuachu|ST|32|79', 'Felipe Augusto|ST|23|72',
            ],
          },
          {
            id: 'bsk', name: 'Başakşehir', short: 'İBFK', c1: '#f26a21', c2: '#1c2c5b', level: 71, rep: 75, budget: 9,
            players: [
              'Muhammed Şengezer|GK|29|74',
              'Léo Duarte|CB|30|74', 'Jerome Opoku|CB|28|73',
              'Berat Özdemir|DM|28|73', 'Olivier Kemen|CM|30|72', 'Miguel Crespo|CM|30|72',
              'Amine Harit|AM|29|75', 'Deniz Türüç|AM|34|70',
              'Abbosbek Fayzullaev|LW|23|74', 'Yusuf Sarı|RW|28|72',
              'Krzysztof Piątek|ST|31|75', 'Eldor Shomurodov|ST|31|75', 'Davie Selke|ST|31|73',
            ],
          },
          {
            id: 'sam', name: 'Samsunspor', short: 'SAM', c1: '#d50a1a', c2: '#ffffff', level: 70, rep: 70, budget: 8,
            players: [
              'Okan Kocuk|GK|31|73',
              'Rick van Drongelen|CB|28|73', 'Lubomír Šatka|CB|31|72', 'Zeki Yavru|RB|35|68', 'Logi Tómasson|LB|26|70',
              'Celil Yüksel|DM|28|70', 'Olivier Ntcham|CM|30|74', 'Antoine Makoumbou|CM|28|72',
              'Carlo Holse|AM|27|74', 'Emre Kılınç|LW|32|71', 'Tanguy Coulibaly|LW|25|72',
              'Marius Mouandilmadji|ST|28|74',
            ],
          },
          {
            id: 'goz', name: 'Göztepe', short: 'GÖZ', c1: '#ffcf00', c2: '#d4121e', level: 69, rep: 68, budget: 6,
            players: [
              'Mateusz Lis|GK|29|73',
              'Héliton|CB|30|72', 'Malcom Bokele|CB|26|71', 'Ogün Bayrak|RB|28|69',
              'Novatus Miroshi|DM|24|70', 'Anthony Dennis|CM|22|70',
              'Olaitan|AM|22|72', 'Juan|RW|24|72',
              'Romulo|ST|25|74',
            ],
          },
          {
            id: 'eyp', name: 'Eyüpspor', short: 'EYP', c1: '#5b2a86', c2: '#f5c518', level: 67, rep: 60, budget: 4,
            players: ['Umut Meraş|LB|31|69', 'Emre Akbaba|AM|34|70'],
          },
          {
            id: 'kas', name: 'Kasımpaşa', short: 'KAS', c1: '#0b3d91', c2: '#ffffff', level: 68, rep: 62, budget: 4,
            players: ['Andreas Gianniotis|GK|34|72', 'Mortadha Ben Ouanes|LB|32|70', 'Haris Hajradinović|AM|32|72'],
          },
          {
            id: 'kay', name: 'Kayserispor', short: 'KAY', c1: '#f6c600', c2: '#c8102e', level: 67, rep: 60, budget: 3,
            players: ['Bilal Bayazit|GK|27|72', 'Miguel Cardoso|AM|32|72'],
          },
          {
            id: 'kon', name: 'Konyaspor', short: 'KON', c1: '#0a7a3b', c2: '#ffffff', level: 68, rep: 64, budget: 4,
            players: [
              'Riechedly Bazoer|CB|30|72', 'Marko Jevtović|DM|33|70', 'Melih İbrahimoğlu|CM|26|69',
              'Pedro Henrique|LW|31|71', 'Jackson Muleka|ST|27|73', 'Umut Nayir|ST|33|70',
            ],
          },
          {
            id: 'aln', name: 'Alanyaspor', short: 'ALN', c1: '#f47b20', c2: '#0a7a3b', level: 68, rep: 62, budget: 4,
            players: [
              'Ertuğrul Taşkıran|GK|37|71', 'Fidan Aliti|CB|33|71', 'Nuno Lima|LB|25|70',
              'Maestro|CM|23|72', 'Ianis Hagi|AM|28|74', 'Güven Yalçın|ST|27|71', 'Hwang Ui-jo|ST|34|70',
            ],
          },
          {
            id: 'ant', name: 'Antalyaspor', short: 'ANT', c1: '#e2001a', c2: '#ffffff', level: 67, rep: 62, budget: 3,
            players: ['Bünyamin Balcı|RB|26|70', 'Kenneth Paal|LB|29|69', 'Dario Šarić|CM|29|69', 'Sam Larsson|LW|33|71'],
          },
          {
            id: 'gfk', name: 'Gaziantep FK', short: 'GFK', c1: '#c8102e', c2: '#111111', level: 67, rep: 58, budget: 3,
            players: ['Drissa Camara|CM|24|70', 'Kacper Kozłowski|CM|23|71', 'Alexandru Maxim|AM|36|71', 'Mohamed Bayo|ST|28|71'],
          },
          {
            id: 'gb', name: 'Gençlerbirliği', short: 'GB', c1: '#e30613', c2: '#1a1a1a', level: 66, rep: 58, budget: 3,
            players: ['Ricardo Velho|GK|28|71', 'Franco Tongya|AM|24|70', 'Henry Onyekuru|LW|29|70', "M'Baye Niang|ST|32|72"],
          },
          {
            id: 'koc', name: 'Kocaelispor', short: 'KOC', c1: '#0f8a3c', c2: '#111111', level: 66, rep: 57, budget: 3,
            players: ['Ahmet Oğuz|LB|33|68', 'Bruno Petković|ST|32|73'],
          },
          {
            id: 'fkg', name: 'Fatih Karagümrük', short: 'FKG', c1: '#b71c1c', c2: '#222222', level: 66, rep: 56, budget: 3,
            players: [],
          },
          {
            id: 'riz', name: 'Çaykur Rizespor', short: 'RİZ', c1: '#008c45', c2: '#1565c0', level: 67, rep: 58, budget: 3,
            players: [
              'Casper Højer|LB|32|69', 'Taylan Antalyalı|DM|31|70', 'Ibrahim Olawoyin|CM|28|70',
              'Ali Sowe|ST|32|71', 'Václav Jurečka|ST|32|71',
            ],
          },
        ],
      },
    ],

    // Kurgusal oyuncu isimleri
    names: {
      trFirst: ['Ahmet', 'Mehmet', 'Mustafa', 'Emre', 'Burak', 'Can', 'Cem', 'Deniz', 'Efe', 'Emir', 'Enes', 'Eren', 'Furkan', 'Hakan', 'Halil', 'Hasan', 'İbrahim', 'İsmail', 'Kaan', 'Kerem', 'Mert', 'Murat', 'Oğuz', 'Okan', 'Onur', 'Ozan', 'Ömer', 'Serdar', 'Sinan', 'Tolga', 'Tuna', 'Umut', 'Volkan', 'Yasin', 'Yusuf', 'Barış', 'Batuhan', 'Berkay', 'Doğukan', 'Egemen', 'Alper', 'Arda', 'Atakan', 'Baran', 'Ege', 'Göktuğ', 'Kağan', 'Metehan', 'Oğuzhan', 'Yiğit', 'Selim', 'Taha', 'Alp', 'Bora', 'Çağan'],
      trLast: ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın', 'Özdemir', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek', 'Polat', 'Korkmaz', 'Karaca', 'Tekin', 'Güneş', 'Bulut', 'Aktaş', 'Yavuz', 'Türkmen', 'Uçar', 'Akın', 'Bozkurt', 'Ateş', 'Duman', 'Erdem', 'Keskin', 'Sarı', 'Taş', 'Uysal', 'Özer', 'Gündoğdu', 'Akgül', 'Bayram', 'Coşkun', 'Gür', 'Işık', 'Altun', 'Ergin', 'Sezer', 'Tuncer'],
      fFirst: ['Lucas', 'Mateus', 'Bruno', 'João', 'Diego', 'Marko', 'Luka', 'Ivan', 'Moussa', 'Ibrahima', 'Kevin', 'Daniel', 'Jonas', 'Erik', 'Nikola', 'Samuel', 'Paulo', 'Andrés', 'Yannick', 'Cheikh', 'Rafael', 'Adam', 'Filip', 'Oscar', 'Mamadou'],
      fLast: ['Silva', 'Santos', 'Pereira', 'Costa', 'Mendes', 'Petrović', 'Jovanović', 'Kovač', 'Diallo', 'Traoré', 'Mensah', 'Larsen', 'Nielsen', 'Novak', 'Horvat', 'Fernandes', 'Ramos', 'Koné', 'Sow', 'Lindqvist', 'Okafor', 'Barros', 'Marić', 'Sylla', 'Andersen'],
    },
  };
})();
