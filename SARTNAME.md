# 3-5-8 Oyunu: şartname ve mimari

## Çalıştırma

```
npm install                          # tek bağımlılık: ws
node packages/server/index.js        # http://localhost:3358  (PORT ile değiştirilir)
npm test                             # simülasyon + uçtan uca test
```

Aynı ağdaki başka cihazlar `http://<bilgisayar-ip>:3358` adresinden bağlanır. Node 22+ gerekir.

## Kurallar

- 3 oyuncu, 52 kart (A en yüksek), saat yönü. Her oyuncuya 16 kart, 4 kart kitty. Her el 16 el (hamle turu).
- Hedefler: dağıtıcı **8**, solundaki **5**, sağındaki **3**. Her elden sonra dağıtıcı ve hedefler sola kayar (3→5→8→3). İlk dağıtıcı rastgele.
- Her el şu sırayla işler:
  1. Kart değişimi (1., 5. ve 9. elde af: kimse kart alıp vermez): 8'li elin hakkı varsa önce o ister; işlem en yüksek hedeflide başlar, en düşük hedeflide biter.
  2. 8'li el (dağıtıcı) kozu belirler (herkese açık).
  3. Gömülecek 4 kartını seçer.
  4. Masadan 4 kapalı kartı (kitty) alır.
  5. Oyun başlar, 5'li el ilk kartı açar.
  Tüm kart alma-verme işlemleri koz belirlenmeden önce biter.
- El oynama: açılan renkte kartın varsa o renkten atmak zorundasın ve masadaki en yüksek kartı geçebiliyorsan geçmek (büyütmek) zorundasın; geçemiyorsan o renkten istediğini atarsın. Rengin yoksa koz atmak zorundasın (masada koz varsa ve ondan büyük kozun varsa büyütmek zorundasın; büyüğün yoksa herhangi bir koz). Hem rengin hem kozun yoksa her kart serbest. Rengin varken masada koz olsa bile renk atarsın (kozu geçemezsin, büyütme zorunluluğu yok). **Koz kırılmadan koz açılamaz:** bu elde masaya henüz koz atılmadıysa, koz ile el açılamaz (kozun ası, papazı, kızı da olsa fark etmez; yalnızca yan renk kartlarıyla açılır); elinde koz dışında kart kalmamışsa her koz serbesttir. Masaya bir koz atılınca koz kırılmış olur (üst çubukta "kırılmadı" uyarısı biter) ve istediğin kartla açabilirsin. En yüksek koz, kozsuzsa açılan renkteki en yüksek kart eli alır; eli alan sonraki eli açar.
- Puan: el puanı = alınan el − hedef (toplamı her zaman 0). 12 el oynanır, her oyuncu her hedefi 4'er kez oynar. En yüksek toplam kazanır. Eşitlikte son elin puanı yüksek olan, yine eşitse ortak galibiyet.

### Kart değişimi

- **Af:** 1., 5. ve 9. elde kart değişimi yoktur (4 elde bir af).
- Önceki elde hedefini aşan oyuncu, altında kalandan aştığı kadar kart ister. Örnek: +3 ile bitiren, eksi olanlardan toplam 3 kart ister.
- Sıra yeni elin hedeflerine göre en yüksekten en düşüğe: önce 8 olan, sonra 5 olan, sonra 3 olan ister. Bir isteyenin iki vereni varsa onlar da yüksek hedeften düşüğe sıralanır.
- **Tek seferde, körlemesine:** isteyen, istediği kartların hepsini tek hamlede iletir (iki vereni varsa ilk gruptaki kartlar ilk vereene, kalanlar ikinciye gider). Bir vereni dinleyip sonra diğerine göre kart seçmek yoktur; önce hepsi iletilir, sonra tüm verenler karşılığını verir.
- Veren, iletilen her kart için o renkteki en yüksek kartını geri verir (iletilen kart da elinde sayılır). Aynı renkten birden çok kart iletildiyse sıradaki en yüksek kartlar gelir. O renkte kartı yoksa ya da daha yükseği yoksa iletilen kart iade edilir.
- **Yerden gelen kart (kanıt, devir değil):** 8'li el yerdeki 4 kapalı kartı alınca, içinde kendisinden istenen bir seride diğer oyunculara verdiği kartlardan büyük kart varsa onu masada herkese açık gösterir ("Yerden geldi · ad"; hile yapmadığının kanıtı) ve günlüğe yazılır. Kart kimseye verilmez, 8'linin elinde kalır; kart değişimi yer kartlarına dokunmaz. Gösterim ilk el boyunca masada durur. İstenen renk dışındaki ya da verdiğinden küçük yer kartları gösterilmez.
- Kartlar üçüncü oyuncuya gösterilmez.

- Kart değişimi animasyonu: her isteyen adımında kartlar masada oyuncular arasında uçar (önce isteyenin kartları verene, sonra verenlerin iadeleri isteyene) ve üstte kim kimden kaç kart istedi / ne verdi yazar. İlgili iki oyuncu kartların yüzünü görür, üçüncü oyuncu yalnızca kapalı kart ve adet görür. Değişimden sonra masanın ortasında özet satırları durur (kim kime ne verdi, ne aldı). Elinde yeni gelen kartlar (değişimde alınanlar, 8'linin yerden aldıkları) ilk kart oynanana kadar yeşil noktayla işaretlenir.

## Altyapı kararları

- Düz JavaScript, TypeScript/React yok. İstemcide build adımı yok.
- Node.js sunucu, WebSocket için hazır `ws` paketi (`WebSocketServer`). Ölü bağlantıları yakalamak için 25 sn'de bir ping atılır.
- Koltuk: 3 koltuk, en fazla 3 insan, en fazla 2 bot. Giriş: oda kodu + takma ad (hesap yok). Arayüz Türkçe.
- Bağlantısı kopan insan için 30 sn beklenir, sonra bot devralır. İnsan geri dönünce koltuğunu bir sonraki elin başında geri alır.
- Hiç bağlı insan kalmazsa bekleme süresinden sonra botlar oyunu bekletmeden bitirir. Bağlı insan kalmayan oda 5 dk sonra silinir.
- Bot hesapları ana süreçte çalışır (worker havuzu yok).

## Botlar

- Her bot 16 arketipten (düzgün dağılım) birinden üretilir; kaynak: "Bot Karakter Özellikleri ve Arketip Sistemi" dokümanı (`packages/ai/archetypes.js`).
  Arketip adı, seviye (yalnızca 4 beceri özelliğinin ortalaması: Çok Zayıf <21, Zayıf <41, Orta <61, Güçlü <81, Çok Güçlü) ve 7 özellik çubuğu yalnızca lobide görünür; oyun başlayınca gizlenir. Ayar yok.
- Üretim: her özellik arketipin [min, max] aralığında (ortaya toplanan) çekilir; toplam arketipin hedef bandının altında/üstündeyse aralık içinde kalan marja göre yukarı/aşağı çekilir (`fitTotal`). Aralıkların ulaşamadığı band uçları aralık toplamına kırpılır. Seviye dağılımı havuzda %6,25 / %12,5 / %25 / %31,25 / %25.
- 7 özellik (1-100) ve bot kararındaki karşılıkları (bozgunculuk özelliği kaldırıldı, aşağıya bakın):
  - `memory` (hafıza ve kart sayma): oynanan kartların ve renk bitirmelerin kaçının hatırlandığı
  - `trump` (koz ve ıskarta mühendisliği): koz seçimi simülasyon derinliği, 4 kart gömmede yan rengi boşaltma planı, kart değişiminde iletilecek kartların seçimi (düşükse gürültülü)
  - `foresight` (ileri hesap): el oynarken örneklenen olası kart dağılımı sayısı (<10 ise sadece basit politika)
  - `score` (hedef ve skor farkındalığı): düşükse kendi hedefini (3/5/8) bazen karıştırır; yüksekse puan tablosunda öndeki rakibin el almasını engeller
  - `aggression` (saldırganlık): koz çekme ve yüksek kartla eli alma (inisiyatif) için küçük fayda/ceza
  - `risk` (risk yönetimi, yüksek = temkinli): hedefin altında kalmanın ek cezası; belirsiz (yüksek sapmalı) hamlelerden kaçınma; koz seçiminde uzun renk tercihi
  - `consistency` (karar tutarlılığı): alt-optimal (2. %70 / 3. %30 en iyi) hamle seçme olasılığı P = ((100-C)/100)² × 0,45; hamleler her zaman yasal adaylar arasından seçilir
- **Etki sınırı:** her özelliğin 0 ile 100 değeri arasındaki fark, oyun sonu toplam puanda en fazla 4 puan yaratır (`EFFECT_CAP_PTS`; önce 2 denendi, çok etkisiz bulundu). Bot karar verirken etkin değeri `50 + ölçek × (değer − 50)` kullanır (`TRAIT_SCALE`, `effectiveTraits`); lobide görünen değer değişmez. Ölçekler `test/impact.js` ile ayarlandı (eşleştirilmiş oyunlar: aynı dağıtım, odak bot 0 ve 100, diğer her şey 50): hafıza 0,8; tutarlılık 0,6; diğerleri 1. Hafıza ve koz/ıskarta mekanizmaları da güçlendirildi. Ölçülen puan etkileri (100 − 0, standart hata ~0,5): tutarlılık +3,3, hafıza +3,0, koz/ıskarta +2,1, ileri hesap +2,0, risk +2,8, skor farkındalığı +0,5, saldırganlık −1,9.
- **Güç ve üslup ayrımı (onaylandı):** oyun gücünü 4 beceri özelliği belirler (hafıza, ileri hesap, koz/ıskarta, tutarlılık); saldırganlık, risk ve skor farkındalığı üslup (davranış) özelliğidir, çizgisel puan yüzünden toplam puana neredeyse yansımaz ama masada gözle görülür davranışı değiştirir (200 eşleştirilmiş oyun, özellik 0 ve 100): saldırganlık: koz açma oranı %10 → %66; risk: garanti eli hemen tahsil etme %34 → %49, hedefin altında kalma miktarı 1,00 → 0,89; skor farkındalığı: öndeki rakibin el farkı 0,39 → 0,18. Lobideki seviye etiketi ("Güçlü · beceri 68") yalnızca beceri ortalamasından hesaplanır. Üslup özelliklerine kart değişimi değeri de eklendi (3., 6. ve son elden sonra değişim yok).
- **Bozgunculuk özelliği kaldırıldı (onaylandı):** hedef aşımına ağırlık (4'e kadar) ve hedefi belli olunca elleri geride kalan rakibe bırakan "kral yapıcı" davranışı denendi; rakipler arası el dağılımı değişmedi (%49 → %50), puan −1,6, kazanma −7 yüzde puan. Kural gereği (renge uymak, büyütmek, koz atmak zorunlu) bot elleri rakipler arasında yönlendirebilecek serbest hamleye sahip değil. Arketiplerin hedef toplam bandı, çıkarılan özelliğin aralık ortası kadar kaydırıldı. "Gölge Sabotajcı" arketipinin açıklaması bozgunculuktan arındırıldı ("Kendi hedefine sessizce ulaşmaya odaklanır, gösterişe girmez.").
- Karar çekirdeği değişmedi (Rıfkı'daki gibi): sezgisel politika + Monte Carlo (belirleme/determinization) örneklemesi; özellikler bu çekirdeğin parametrelerini ve fayda terimlerini ayarlar.
- Düşünme süresi özellik değildir: her hamlede 1-3 sn rastgele.
- İsimler: 100 kadın/erkek ismi, rastgele, lakapsız.
- Botlar yalnızca insan oyuncunun görebildiği bilgiyi (`Game.view`) kullanır.

## Dizin yapısı

```
packages/engine   kurallar ve durum makinesi (saf JS, test edilebilir)
packages/ai       arketipler (archetypes.js), bot kişilikleri, isimler, bot kararları, el simülatörü
packages/server   HTTP + WebSocket, odalar, bot/insan yönetimi
packages/client   index.html, style.css, app.js
test/             personality.js (arketip örnekleme), rules.js, exchange.js, simulate.js (bot oyunları, kural bütünlüğü), e2e.js (sunucu), tournament.js (arketip gücü) ve impact.js (özellik etkisi ölçümü), ikisi yavaş, npm test dışı
```

## Protokol (WebSocket, JSON)

İstemci → sunucu: `create{name}`, `join{room,name,token?}`, `addBot`, `removeBot{seat}`, `start`, `newGame`, `leave`,
`act{action}` (action: `discard{cards[4]}` | `trump{suit}` | `pass{card}` | `play{card}`).

Sunucu → istemci: `joined{room,seat,token}`, `update{you,room,game,log}` (her değişiklikte, oyuncuya özel süzülmüş), `error{msg,fatal?}`, `left`.

## 3D görünüm (three.js)

- Sahne Rıfkı'dan uyarlandı (`packages/client/table3d.js`, `cardart.js`, `scene-plan.js`, `vendor/three.module.min.js`). Yerleşimi HTML belirler; kartlar canvas'ta çizilir, kart öğeleri tıklanabilir kalır ama görünmez. Üst çubukta 3D/2D düğmesi; WebGL yoksa, cihaz yavaşsa ya da yükleme hata verirse 2D'ye dönülür.
- Oyuncular masada 120° aralıkla: ben altta, botlar sol üstte ve sağ üstte; koyu oyuncu bölgesi yok, sıra için renklendirme yok (sıra yalnızca üst çubuktaki metinde).
- El yelpaze (renk gruplu), botların eli kapalı kart yelpazesi, masadaki kart boyutu Rıfkı'nın son boyutunda. Alınan eller oyuncunun yanında yatay kart yığını (kalınlık = el sayısı) + sayı.
- "Son el" kutusu: masadan bağımsız, son biten elin kartları; atan oyuncunun baş harfi kartın sağ üstünde, eli alan altın çerçeveli.
- Sesler Web Audio ile (kart atma, el toplama, dağıtma, sıra sende) ve ses açma/kapama düğmesi. Dokunmada uzun basma menüsü kapalı.
- Kart değişimi animasyonu ve masa ortasındaki yer/iletme paneli şimdilik 2D katmanda.

### Masa düzeni (Rıfkı ızgarası, 2B ve 3B ortak)
- Izgara Rıfkı'daki gibi: üstte yer (kapalı 4 kart; yer her zaman ayrılı, "Yer" yazısı yok), solda/sağda botlar, altta ben + elim. Çuha el dahil tüm tahtayı kaplar (3B'de çuha tahta dikdörtgenine çizilir).
- Sol ve sağ botların yelpazeleri birbirine bakar (`rotate(90deg)` / `rotate(-90deg)`).
- Çuha ve vinyet Rıfkı ile aynı: `radial-gradient(#1a5b3d → #0f3a27 70%)` + `inset 0 0 40px rgba(0,0,0,.45)`; 3B'de aynı koyulaşma tepe noktası renkleriyle ve `.board::after` vinyetiyle. Oyuncular için koyu zemin ve sıra rengi yok.
- Kart boyutları Rıfkı değişkenleriyle: `--cw` (el), `--tw` (masa), `--bw` (bot eli ve alınan eller), `--side-w`.
- İlerleme çubuğu yok; hedef (3/5/8) oyuncu adının yanında sayı olarak gösterilir.
- Alınan eller (kapalı yatay kart + sağında sayı rozeti): her koltukta ve her ekranda Rıfkı `tricks-row` gibi; dikeyde elin altında/önünde, yatayda yanında. 3B'de el şeridi canvas'ın üstünde olduğu için güneydeki sayı da görünür.
- 2B'de de elim yelpaze (3B ile aynı `--rot`/`--fan-r` kuralları).
- "Son el" kutusu: dikeyde kuzeyde (yer kartlarının durduğu yer; oyun sırasında yer boş), yatayda sağ altta benim yığınımın üstünde (yığınla çakışmaz).

### Hedef çizelgesi ve ilk atış
- 1. elde karo 7 kimdeyse o 8 hedefli olur (karo 7 yerdeyse yeniden dağıtılır); saat yönünde sonraki 5, ondan sonraki 3. Sonraki ellerde 8 olan 3, 5 olan 8, 3 olan 5 olur.
- İlk kartı masaya 8 hedefli oyuncu atar.
- Oyun 12 el; 4 elde bir af (1., 5., 9. eller: kimse kimseden kart istemez).
- 8 hedefli oyuncu (dağıtıcı) her elde saat yönünde bir ilerler: 8 olan 3, 5 olan 8, 3 olan 5 olur. Böylece af elleri (1-5-9) ve izleyen ellerin her grubunda (2-6-10, 3-7-11, 4-8-12) herkes birer kez 8, 5 ve 3 hedefli olur; toplamda herkes her hedefi 4'er kez oynar (`test/schedule.js`).

### Kart değişimi menüsü ve noktalar
- Kendi değişimlerim (istediğimde de, verdiğimde de) masa ortasında kart yüzleriyle menüde görünür: kime verdiğim kartlar ve kimden hangi kartların geldiği.
- Yeni gelen kartlarda küçük nokta: kart değişiminden gelenler mor, yerden gelenler koyu yeşil. Noktalar ilk tur (el) tamamlanana kadar elindeki kartlarda kalır; 3B'de de görünür.

## Son düzeltmeler (yığın alanı, yelpaze derinliği, diyalog)
- Yatay ekranda bot koltuklarında `.taken` için yer baştan ayrılır (`min-width` + `justify-content:flex-start`); kart alınca el kenara kaymaz.
- 3D'de kart katmanı `LAYER = 2.4` (kart kalınlığından büyük); `z` düzeltmesi `RAISE_Z = tan(PITCH)` ile yapılır, poz alanlarına `lay` eklendi ve gölge buna göre telafi edilir. Amaç: yelpazede komşu kartın arkasında kalıp görünmeyen kart sorununu derinlik sıralamasıyla gidermek.
- Kart verme paneli (`.giverpanel`) ve değişim menüsü (`.xmenu`) opak bej (`#f1ead3`, koyu yazı), kartlar küçültüldü; menüde verdiğin/gelen kartlar yan yana (`.xrow` satır, `⇄`).
- Yatayda bot koltuğu: `.sp-cards` sütun genişliğine sığar (`gap:10px`, iç kenardan 14px boşluk); el ve yığın kutuları sabit, yığın yeri `min-width: bh + 36px` ile baştan ayrılır. Böylece yelpaze masa dışına taşmaz ve kart alınca kaymaz.
