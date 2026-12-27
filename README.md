# PerverGuess (Music Guesser)

Spotify çalma listelerinle çok modlu, koyu temalı ve neon mor vurgulu şarkı tahmin oyunu.

Canlı adres: **https://prensesperver.com/musicguesser/**

## Oyun Modları

### Varsayılan
- **Klasik (Time Attack):** 30 sn veya 60 sn içinde en yüksek puanı topla.

### 1. Süre ve Kesit
- **Kademeli Süre (Heardle):** `1s → 2s → 4s → 7s → 11s → 15s` adımları ve 15 saniyelik dilimlere bölünmüş ilerleme çubuğu.
- **Tersine Sarılmış (Reverse):** Web Audio API (`decodeAudioData` + `Float32Array.reverse()`) ile nakarat/orta kısımdan 5 saniye tersten oynatma.
- **Rastgele Kesit:** Şarkının `%20–%80` arasından rastgele 5 saniyelik kesit.
- **Speedrun (60sn):** Her doğru tahminde süreye `+5` saniye eklenir.

### 2. Ses Manipülasyonu
- **Slowed / Sped Up:** Canlı `Slowed (0.6x)` / `Sped Up (1.5x)` geçişi (`preservesPitch = false` ile doğal pitch değişimi).
- **Enstrümantal / A Capella:** Şarkıda `instrumentalUrl` / `acapellaUrl` varsa gerçek ayrılmış ses çalınır; yoksa Web Audio Mid/Side faz iptali simülasyonu uygulanır ve kullanıcı bilgilendirilir.
- **Bozuk Ses (Lo-fi / 8-Bit):** `BiquadFilterNode` (`lowpass`, `400Hz`) su altı efekti ve `8-Bit / Lo-fi` seçeneği.

### 3. Bilgi ve Söz
- **Sözden Bul (Lyrics):** Ses gizlenir, büyük tipografiyle şarkı sözü gösterilir. Yanlışta veya `İpucu Al` ile harf/sanatçı açılır.
- **Emoji ile Tahmin:** Ses gizlenir, emoji ipucuyla tahmin yapılır.

## Ortak Puanlama ve Kombo
- Taban puan: `100`
- Hız / adım / ipucusuz bonusu
- Kombo çarpanı: `x1` → `x1.5` → `x2` → `x2.5` → `x3`

## Gerçek Enstrümantal / A Capella Ekleme

İleride ayrılmış gerçek ses dosyaları kullanmak istersen şarkıları **UVR5** veya **VocalRemover.org** ile ayırıp `.mp3` dosyalarını projeye ekleyebilir ve `songs.json` içinde ilgili şarkıya tanımlayabilirsin:

```json
{
  "title": "Şarkı Adı",
  "artist": "Sanatçı",
  "instrumentalUrl": "/musicguesser/stems/sarki-inst.mp3",
  "acapellaUrl": "/musicguesser/stems/sarki-vocal.mp3",
  "lyricsHint": "1-2 satırlık söz ipucu",
  "emojiHint": "🌙 🚗 ✨ 💔"
}
```

## Docker ile Çalıştırma

```bash
docker compose up -d --build
```
