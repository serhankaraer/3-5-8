'use strict';
// Bot arketipleri — kaynak: 3-5-8 Oyunu Bot Karakter Özellikleri ve Arketip Sistemi dokümanı.
// Bozgunculuk özelliği oyundan çıkarıldı: arketipin hedef toplam bandı, çıkarılan özelliğin aralık ortası kadar kaydırıldı (7 özellik).
// r: özellik başına [min, max]; total: arketipin hedef toplam puan bandı.
const ARCHETYPES = [
 {
  "id": 1,
  "name": "Acemi Hevesli",
  "desc": "Kuralları yeni öğrenmiş gibi oynar.",
  "total": [
   101,
   137
  ],
  "r": {
   "memory": [
    5,
    15
   ],
   "trump": [
    8,
    18
   ],
   "foresight": [
    5,
    14
   ],
   "score": [
    10,
    20
   ],
   "aggression": [
    42,
    58
   ],
   "risk": [
    5,
    15
   ],
   "consistency": [
    10,
    20
   ]
  }
 },
 {
  "id": 2,
  "name": "Ürkek Kaplumbağa",
  "desc": "Tek derdi eksi puan yememektir.",
  "total": [
   209,
   257
  ],
  "r": {
   "memory": [
    21,
    32
   ],
   "trump": [
    22,
    34
   ],
   "foresight": [
    10,
    20
   ],
   "score": [
    41,
    52
   ],
   "aggression": [
    6,
    16
   ],
   "risk": [
    65,
    78
   ],
   "consistency": [
    30,
    40
   ]
  }
 },
 {
  "id": 3,
  "name": "Kaos Sever",
  "desc": "Kendi hedefini tutturmaktan ziyade masayı karıştırmayı sever.",
  "total": [
   197,
   249
  ],
  "r": {
   "memory": [
    22,
    35
   ],
   "trump": [
    12,
    20
   ],
   "foresight": [
    21,
    32
   ],
   "score": [
    25,
    38
   ],
   "aggression": [
    68,
    80
   ],
   "risk": [
    5,
    15
   ],
   "consistency": [
    10,
    20
   ]
  }
 },
 {
  "id": 4,
  "name": "Kitap Kurdu",
  "desc": "Standart başlangıç kurallarını ezbere uygular; koz seçimi ve yerden kart gömme konusunda çok disiplinli ve tutarlıdır.",
  "total": [
   353,
   409
  ],
  "r": {
   "memory": [
    45,
    56
   ],
   "trump": [
    68,
    79
   ],
   "foresight": [
    24,
    36
   ],
   "score": [
    48,
    60
   ],
   "aggression": [
    28,
    40
   ],
   "risk": [
    50,
    60
   ],
   "consistency": [
    82,
    92
   ]
  }
 },
 {
  "id": 5,
  "name": "Köşe Bekçisi",
  "desc": "Masadaki skor tablosunu ve kimin kaç el aldığını çok iyi izler, kendini cezadan korumakta ustadır.",
  "total": [
   332,
   388
  ],
  "r": {
   "memory": [
    22,
    35
   ],
   "trump": [
    44,
    56
   ],
   "foresight": [
    30,
    40
   ],
   "score": [
    70,
    80
   ],
   "aggression": [
    22,
    34
   ],
   "risk": [
    81,
    90
   ],
   "consistency": [
    50,
    60
   ]
  }
 },
 {
  "id": 6,
  "name": "Dürtüsel Taarruzcu",
  "desc": "Elinde güçlü kartlar gördüğünde durdurulamaz bir baskı kurar; koz çekerek rakipleri boğar.",
  "total": [
   338,
   394
  ],
  "r": {
   "memory": [
    42,
    54
   ],
   "trump": [
    66,
    78
   ],
   "foresight": [
    28,
    39
   ],
   "score": [
    45,
    58
   ],
   "aggression": [
    85,
    96
   ],
   "risk": [
    12,
    20
   ],
   "consistency": [
    25,
    38
   ]
  }
 },
 {
  "id": 7,
  "name": "Dalgın Hesapçı",
  "desc": "İleri hesap ve oyun okuma becerisi oldukça iyidir; rakiplerin ne planladığını sezer.",
  "total": [
   342,
   402
  ],
  "r": {
   "memory": [
    14,
    20
   ],
   "trump": [
    50,
    60
   ],
   "foresight": [
    72,
    80
   ],
   "score": [
    48,
    60
   ],
   "aggression": [
    45,
    56
   ],
   "risk": [
    44,
    55
   ],
   "consistency": [
    24,
    36
   ]
  }
 },
 {
  "id": 8,
  "name": "Kart Muhasebecisi",
  "desc": "Masaya düşen her kartı kusursuz biçimde hafızasına kazır; kimin elinde ne kaldığını matematiksel kesinlikle bilir.",
  "total": [
   472,
   528
  ],
  "r": {
   "memory": [
    88,
    98
   ],
   "trump": [
    65,
    76
   ],
   "foresight": [
    66,
    78
   ],
   "score": [
    50,
    60
   ],
   "aggression": [
    24,
    36
   ],
   "risk": [
    68,
    79
   ],
   "consistency": [
    84,
    94
   ]
  }
 },
 {
  "id": 9,
  "name": "Koz Mimarı",
  "desc": "Özellikle hedef `8` olduğunda durdurulamaz bir canavara dönüşür.",
  "total": [
   484,
   544
  ],
  "r": {
   "memory": [
    68,
    79
   ],
   "trump": [
    90,
    99
   ],
   "foresight": [
    70,
    80
   ],
   "score": [
    30,
    40
   ],
   "aggression": [
    72,
    80
   ],
   "risk": [
    48,
    60
   ],
   "consistency": [
    70,
    80
   ]
  }
 },
 {
  "id": 10,
  "name": "Gölge Sabotajcı",
  "desc": "Kendi hedefine sessizce ulaşmaya odaklanır, gösterişe girmez.",
  "total": [
   435,
   495
  ],
  "r": {
   "memory": [
    65,
    76
   ],
   "trump": [
    50,
    60
   ],
   "foresight": [
    82,
    92
   ],
   "score": [
    72,
    80
   ],
   "aggression": [
    66,
    78
   ],
   "risk": [
    26,
    38
   ],
   "consistency": [
    48,
    60
   ]
  }
 },
 {
  "id": 11,
  "name": "Buzdağı",
  "desc": "Duygusuz, kaya gibi sağlam ve hata yapmayan bir savunma ustasıdır.",
  "total": [
   505,
   561
  ],
  "r": {
   "memory": [
    70,
    80
   ],
   "trump": [
    68,
    78
   ],
   "foresight": [
    65,
    76
   ],
   "score": [
    81,
    90
   ],
   "aggression": [
    14,
    20
   ],
   "risk": [
    90,
    99
   ],
   "consistency": [
    86,
    96
   ]
  }
 },
 {
  "id": 12,
  "name": "Tempo Kontrolcüsü",
  "desc": "Oyunun hızını ve akışını yönetir; ne zaman koz çekip masayı susturacağını, ne zaman yan renk açıp rakipleri sıkıştıracağını çok iyi bilir.",
  "total": [
   477,
   537
  ],
  "r": {
   "memory": [
    30,
    40
   ],
   "trump": [
    70,
    80
   ],
   "foresight": [
    72,
    80
   ],
   "score": [
    82,
    92
   ],
   "aggression": [
    84,
    94
   ],
   "risk": [
    52,
    60
   ],
   "consistency": [
    68,
    78
   ]
  }
 },
 {
  "id": 13,
  "name": "Demir Yumruk",
  "desc": "Masaya oturduğu andan itibaren psikolojik ve taktiksel baskı kurar.",
  "total": [
   562,
   610
  ],
  "r": {
   "memory": [
    86,
    95
   ],
   "trump": [
    88,
    96
   ],
   "foresight": [
    74,
    80
   ],
   "score": [
    82,
    90
   ],
   "aggression": [
    90,
    99
   ],
   "risk": [
    32,
    40
   ],
   "consistency": [
    82,
    90
   ]
  }
 },
 {
  "id": 14,
  "name": "Satranç Ustası",
  "desc": "Oyunu ilk kart atıldığı andan 16.",
  "total": [
   585,
   633
  ],
  "r": {
   "memory": [
    92,
    100
   ],
   "trump": [
    85,
    94
   ],
   "foresight": [
    94,
    100
   ],
   "score": [
    86,
    95
   ],
   "aggression": [
    30,
    40
   ],
   "risk": [
    88,
    96
   ],
   "consistency": [
    90,
    98
   ]
  }
 },
 {
  "id": 15,
  "name": "Bukalemun",
  "desc": "Masadaki duruma göre şekil değiştiren en esnek usta profildir.",
  "total": [
   574,
   622
  ],
  "r": {
   "memory": [
    84,
    92
   ],
   "trump": [
    52,
    60
   ],
   "foresight": [
    88,
    96
   ],
   "score": [
    92,
    100
   ],
   "aggression": [
    74,
    80
   ],
   "risk": [
    84,
    92
   ],
   "consistency": [
    86,
    94
   ]
  }
 },
 {
  "id": 16,
  "name": "Aegis",
  "desc": "Sistemin en zorlu rakibidir.",
  "total": [
   612,
   660
  ],
  "r": {
   "memory": [
    94,
    100
   ],
   "trump": [
    92,
    100
   ],
   "foresight": [
    92,
    99
   ],
   "score": [
    90,
    98
   ],
   "aggression": [
    85,
    93
   ],
   "risk": [
    50,
    60
   ],
   "consistency": [
    94,
    100
   ]
  }
 }
];

module.exports = { ARCHETYPES };
