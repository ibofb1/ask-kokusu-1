// Artist | title. Keep the first 90 Turkish entries followed by 10 international entries.
export const songs = `Tarkan|Beni Çok Sev
Yalın|Her Şey Sensin
İrem Derici|Kalbimin Tek Sahibine
Özdemir Erdoğan|Bana Ellerini Ver
Kayahan|Seninle Her Şeye Varım Ben
Kenan Doğulu|Şans Meleğim
Duman|Senden Daha Güzel
Pinhani|Ne Güzel Güldün
Erol Evgin|İşte Öyle Bir Şey
Füsun Önal|Senden Başka
Mustafa Ceceli|Gül Rengi
Yalın|Ki Sen
İlhan Şeşen|Ellerimde Çiçekler
İrem Derici|Aşk Eşittir Biz
Tarkan|Gül Döktüm Yollarına
Rafet El Roman|Seni Seviyorum
Bora Duran|Gül Senin Tenin
Yalın|Sen En Güzelsin
Zülfü Livaneli|Gözlerin
Gökhan Türkmen|Aşk
Zerrin Özer|Kıyamam
Sertab Erener|Rengârenk
Sezen Aksu|İkili Delilik
Sıla|Yan Benimle
Göksel|Baksana Talihe
Yıldız Tilbe|Hastayım Sana
Yıldız Tilbe|Seni Seve Seve
Sezen Aksu|Hoş Geldin
Ajda Pekkan|Sana Neler Edeceğim
Sezen Aksu|Haydi Gel Benimle Ol
Erol Evgin|Sevdan Olmasa
Erol Evgin|Hep Böyle Kal
Coşkun Sabah|Aşığım Sana
Barış Manço|Can Bedenden Çıkmayınca
Erkin Koray|Seni Her Gördüğümde
MFÖ|Aşık Oldum
Mazhar Alanson|Ah Bu Ben
Yeni Türkü|Aşk Yeniden
Fikret Kızılok|Yeter Ki
Bülent Ortaçgil|Sensiz Olmaz
Can Ozan|Toprak Yağmura
Pinhani|Dünyadan Uzak
Zülfü Livaneli|Sevda Değil
Duman|Seni Kendime Sakladım
Duman|Bal
Özdemir Erdoğan|Aç Kapıyı Gir İçeri
KÖFN|Bi’ Tek Ben Anlarım
Mabel Matiz|A Canım
Mabel Matiz|Gel
Sıla|Sevişmeden Uyumayalım
Gökhan Türkmen|Sen İstanbul’sun
Kutsi|İlan-ı Aşk
Yıldız Tilbe|Çabuk Olalım Aşkım
İlyas Yalçıntaş|Gel Be Gökyüzüm
Mustafa Ceceli|İyi ki Hayatımdasın
Yalın|Meleklerin Sözü Var
Yalın|Küçücüğüm
Tarkan|İnci Tanem
Tarkan|Sen Başkasın
Tarkan|Sevdalılar Beni Anlar
Kenan Doğulu|Aşka Türlü Şeyler
Kenan Doğulu|Aşk Oyunu
Edis|Çok Çok
Sezen Aksu|Kutlama
Mustafa Sandal|Aya Benzer
Mustafa Sandal|Jest Oldu
Serdar Ortaç|Karabiberim
Nükhet Duru|Ben Sana Vurgunum
Levent Yüksel|Med Cezir
Yaşar|Kumralım
Hakan Altun|Aşk Bahçemsin
İbrahim Tatlıses|Bebeğim
İbrahim Tatlıses|Mavi Mavi
İbrahim Tatlıses|Gülüm Benim
Kıraç|Endamın Yeter
Ayna|Ölünce Sevemezsem Seni
Çelik|Nazına Ölüyorum
Çelik|Ateşteyim
Kargo|Yıldızların Altında
Sezen Aksu|İkinci Bahar
Zeki Müren|Gözleri Aşka Gülen
Zeki Müren|Gözlerin Doğuyor Gecelerime
Zeki Müren|Ömrüm Seni Sevmekle Nihayet Bulacaktır
Müzeyyen Senar|Benzemez Kimse Sana
Müzeyyen Senar|Fikrimin İnce Gülü
Zeki Müren|Manolyam
Semiha Yankı|Seninle Bir Dakika
Müzeyyen Senar|Bir Kızıl Goncaya Benzer Dudağın
Neşet Ertaş|Gönül Dağı
Aşık Veysel|Güzelliğin On Para Etmez
Ed Sheeran|Perfect
Ed Sheeran|Thinking Out Loud
John Legend|All of Me
Elvis Presley|Can't Help Falling in Love
Christina Perri|A Thousand Years
Bruno Mars|Just the Way You Are
The Beatles|Something
Etta James|At Last
Jack Johnson|Better Together
Taylor Swift|Lover`.split('\n').map(line => {
  const [artist, title] = line.split('|')
  return {artist, title, url: 'https://open.spotify.com/search/' + encodeURIComponent(artist + ' ' + title)}
})

const calendar = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Istanbul', year: 'numeric', month: 'numeric', day: 'numeric'
})
export function istanbulDay(now) {
  const date = Object.fromEntries(calendar.formatToParts(now).map(p => [p.type, Number(p.value)]))
  return Date.UTC(date.year, date.month - 1, date.day) / 86400000
}

// Seed each shuffle with the same cycle number on both partners' devices.
function shuffled(cycle) {
  const order = songs.slice()
  let seed = (cycle ^ 0x73a9ca15) >>> 0
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = Math.floor(seed / 4294967296 * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return order
}

export function songForDay(day) {
  const cycle = Math.floor(day / songs.length)
  const order = shuffled(cycle)
  if (order[0] === shuffled(cycle - 1)[songs.length - 1]) {
    ;[order[0], order[1]] = [order[1], order[0]]
  }
  return order[day - cycle * songs.length]
}
