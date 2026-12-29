window.IK = window.IK || {};

// Kategoriler: her soru { c: kategori, q: soru }
IK.QUESTION_CATEGORIES = {
  ani: { label: 'Anılar', emoji: '📸' },
  derin: { label: 'Derin', emoji: '🌊' },
  eglence: { label: 'Eğlenceli', emoji: '🎈' },
  biz: { label: 'Biz', emoji: '💞' },
  gelecek: { label: 'Gelecek', emoji: '🌱' },
  hayal: { label: 'Hayaller', emoji: '✨' },
};

IK.QUESTIONS = [
  { c: 'ani', q: 'Beni ilk gördüğünde aklından geçen ilk düşünce neydi?' },
  { c: 'ani', q: 'Birlikte geçirdiğimiz en komik an hangisiydi?' },
  { c: 'ani', q: 'Bana âşık olduğunu ilk ne zaman fark ettin?' },
  { c: 'ani', q: 'İlk mesajlaşmamızdan aklında kalan bir cümle var mı?' },
  { c: 'ani', q: 'Birlikte yediğimiz en unutulmaz yemek hangisiydi?' },
  { c: 'ani', q: 'Benimle ilgili en sevdiğin fotoğraf hangisi ve neden?' },
  { c: 'ani', q: 'Sana kendini en güvende hissettirdiğim anı anlatır mısın?' },
  { c: 'ani', q: 'Beraber dinlediğimiz ve sana beni hatırlatan şarkı hangisi?' },
  { c: 'ani', q: 'İlk kavgamızı hatırlıyor musun? Şimdi düşününce ne hissediyorsun?' },
  { c: 'ani', q: 'Birlikte yaptığımız en spontane şey neydi?' },
  { c: 'ani', q: 'Bana verdiğin ilk hediyeyi seçerken neler düşündün?' },
  { c: 'ani', q: 'Benimle tanışmadan önceki hayatından en çok neyi anlatmak isterdin?' },
  { c: 'ani', q: 'Birlikte geçirdiğimiz en huzurlu akşamı tarif et.' },
  { c: 'ani', q: 'İlk kez “seni seviyorum” dediğimiz anı nasıl hatırlıyorsun?' },
  { c: 'ani', q: 'Çocukluğundan bana hiç anlatmadığın bir anı var mı?' },

  { c: 'derin', q: 'Seni en çok ne zaman anlaşılmış hissediyorsun?' },
  { c: 'derin', q: 'Kötü bir günde benden en çok neye ihtiyaç duyuyorsun?' },
  { c: 'derin', q: 'Bu ilişkide kendinle ilgili öğrendiğin en önemli şey ne?' },
  { c: 'derin', q: 'Sevgini en kolay hangi yolla ifade ediyorsun?' },
  { c: 'derin', q: 'Sana sevildiğini en çok hissettiren küçük şey nedir?' },
  { c: 'derin', q: 'Hayatında değiştirmek istediğin bir alışkanlık var mı?' },
  { c: 'derin', q: 'Seni en çok gururlandıran başarın hangisi?' },
  { c: 'derin', q: 'Son zamanlarda seni en çok ne düşündürüyor?' },
  { c: 'derin', q: 'Korkularından birini benimle paylaşır mısın?' },
  { c: 'derin', q: 'Ailenden aldığın ve bizim ilişkimize de taşımak istediğin bir değer nedir?' },
  { c: 'derin', q: 'Tartıştığımızda sana en iyi gelen yaklaşım hangisi?' },
  { c: 'derin', q: 'Kendinde en çok sevdiğin özellik ne?' },
  { c: 'derin', q: 'Bir gün tamamen kendine ait olsa nasıl geçirirdin?' },
  { c: 'derin', q: 'Bana söylemekte zorlandığın ama söylemek istediğin bir şey var mı?' },
  { c: 'derin', q: 'Mutluluğu tek bir cümleyle nasıl tanımlarsın?' },
  { c: 'derin', q: 'Hayatında “iyi ki” dediğin üç şey nedir?' },

  { c: 'eglence', q: 'Bir gün boyunca benim yerime geçsen ilk ne yapardın?' },
  { c: 'eglence', q: 'Bizim ilişkimiz bir film olsa adı ne olurdu?' },
  { c: 'eglence', q: 'Bir süper gücün olsaydı hangisini seçerdin ve onu bizim için nasıl kullanırdın?' },
  { c: 'eglence', q: 'Bir hayvan olsaydım hangi hayvan olurdum sence?' },
  { c: 'eglence', q: 'Hayatımızı anlatan bir dizi çekilse beni kim oynamalı?' },
  { c: 'eglence', q: 'En garip yemek kombinasyonun ne?' },
  { c: 'eglence', q: 'Issız bir adaya giderken yanına alacağın üç şey ne olurdu? (Ben hariç!)' },
  { c: 'eglence', q: 'Benim en komik huyum hangisi?' },
  { c: 'eglence', q: 'Karaoke gecesinde hangi şarkıyı söylerdin?' },
  { c: 'eglence', q: 'Bana bir lakap takman gerekse ne olurdu?' },
  { c: 'eglence', q: 'Zamanda yolculuk yapabilsen hangi yıla giderdin?' },
  { c: 'eglence', q: 'Hangi ünlüyle bir gün geçirmek isterdin?' },
  { c: 'eglence', q: 'Birlikte bir yarışma programına katılsak hangisinde kazanırdık?' },
  { c: 'eglence', q: 'Bugünü üç emoji ile anlat.' },
  { c: 'eglence', q: 'En sevdiğin atıştırmalığı bana hiç vermezsin, doğru mu? 😄' },
  { c: 'eglence', q: 'Bir kafe açsak adını ne koyardık?' },

  { c: 'biz', q: 'Bizi diğer çiftlerden farklı kılan şey sence ne?' },
  { c: 'biz', q: 'Bende en çok sevdiğin üç özellik hangisi?' },
  { c: 'biz', q: 'Birlikte daha çok yapmak istediğin bir aktivite var mı?' },
  { c: 'biz', q: 'Benimle ilgili hâlâ merak ettiğin bir şey var mı?' },
  { c: 'biz', q: 'İlişkimizde en çok gurur duyduğun şey ne?' },
  { c: 'biz', q: 'Sana göre mükemmel bir buluşma nasıl olur?' },
  { c: 'biz', q: 'Birbirimizden öğrendiğimiz en güzel şey ne?' },
  { c: 'biz', q: 'Bana bir mektup yazsan ilk cümlesi ne olurdu?' },
  { c: 'biz', q: 'Hangi anlarda beni çok özlüyorsun?' },
  { c: 'biz', q: 'Bizim küçük ritüellerimizden hangisi en sevdiğin?' },
  { c: 'biz', q: 'Sence birbirimizi en iyi tamamladığımız konu ne?' },
  { c: 'biz', q: 'Bu hafta sana nasıl daha iyi destek olabilirim?' },
  { c: 'biz', q: 'Aramızdaki en sevdiğin iç şaka hangisi?' },
  { c: 'biz', q: 'Beni üç kelimeyle anlatır mısın?' },
  { c: 'biz', q: 'Bana teşekkür etmek istediğin bir şey var mı?' },
  { c: 'biz', q: 'Uzakta olduğumuz günlerde seni en çok ne mutlu ediyor?' },

  { c: 'gelecek', q: 'Beş yıl sonra bizi nerede hayal ediyorsun?' },
  { c: 'gelecek', q: 'Hayalindeki evin olmazsa olmazı ne?' },
  { c: 'gelecek', q: 'Birlikte öğrenmek istediğin bir hobi var mı?' },
  { c: 'gelecek', q: 'Önümüzdeki yıl birlikte başarmak istediğin bir hedef söyle.' },
  { c: 'gelecek', q: 'Yaşlandığımızda nasıl bir çift olacağız sence?' },
  { c: 'gelecek', q: 'Birlikte gitmek istediğin ilk üç ülke hangisi?' },
  { c: 'gelecek', q: 'Bir evcil hayvanımız olsa ne olurdu, adı ne olurdu?' },
  { c: 'gelecek', q: 'Bir sonraki yıl dönümümüzü nasıl kutlamak istersin?' },
  { c: 'gelecek', q: 'İleride birlikte kurmak istediğin bir gelenek var mı?' },
  { c: 'gelecek', q: 'Kariyerinde gelecekte nerede olmak istiyorsun?' },
  { c: 'gelecek', q: 'Bu ay birlikte yapacağımız küçük bir plan önerir misin?' },
  { c: 'gelecek', q: 'Birlikte yaşasak bir pazar sabahımız nasıl geçerdi?' },

  { c: 'hayal', q: 'Sınırsız bütçeyle bir gün planlasan neler yapardık?' },
  { c: 'hayal', q: 'Bir gün dünyanın neresinde yaşamak isterdin?' },
  { c: 'hayal', q: 'Hiç denemediğin ama mutlaka denemek istediğin bir şey ne?' },
  { c: 'hayal', q: 'Kendi kitabını yazsan konusu ne olurdu?' },
  { c: 'hayal', q: 'Bir yıl boyunca çalışmak zorunda olmasan ne yapardın?' },
  { c: 'hayal', q: 'Çocukken büyüyünce ne olmak isterdin?' },
  { c: 'hayal', q: 'Hayatının film müziği olsa hangi şarkı açılış şarkısı olurdu?' },
  { c: 'hayal', q: 'Tek bir dileğin gerçekleşecek olsa ne dilerdin?' },
  { c: 'hayal', q: 'Birlikte bir yol haritası çizsek ilk durak neresi olurdu?' },
  { c: 'hayal', q: 'Hayalindeki tatili baştan sona anlat.' },
  { c: 'hayal', q: 'Bir yeteneği anında öğrenebilsen hangisi olurdu?' },
  { c: 'hayal', q: 'Uzayda bir gece geçirme şansın olsa kabul eder miydin?' },
];

// Tarihten deterministik günlük soru indeksi (her iki partnere aynı soru)
IK.dailyQuestionIndex = function (dateKey, roomCode = '') {
  const s = `${dateKey}|${roomCode}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % IK.QUESTIONS.length;
};
