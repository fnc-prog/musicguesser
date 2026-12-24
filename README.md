# PerverGuess (Music Guesser)

Spotify çalma listelerinle zamana karşı (Time Attack) oynanan, minimalist, koyu temalı ve neon vurgulu şarkı tahmin oyunu.

Canlı adres: **https://prensesperver.com/musicguesser/**

## Özellikler

- **Spotify Playlist Entegrasyonu**: Herkese açık Spotify playlist linkini yapıştırarak şarkıları otomatik çeker (API anahtarı gerekmez).
- **Deezer & iTunes Önizleme Eşleştirme**: Eksik Spotify önizlemeleri için Deezer API ve iTunes Search API üzerinden 30 saniyelik ses önizlemeleri ve albüm kapakları eşleştirilir.
- **Rastgele Başlangıç & Tekrar Yok**: Her şarkı önizlemenin son 5-6 saniyesine denk gelmeyecek rastgele bir saniyesinden başlar; aynı tur içinde tekrar sorulmaz.
- **Time Attack Modları**: 30 Saniye veya 60 Saniye.
- **Akıllı Arama & Otomatik Tamamlama**: Türkçe karakter (`ç, ğ, ı, İ, ö, ş, ü`), büyük/küçük harf ve ufak yazım hatalarına toleranslı autocomplete.
- **Görselleştirici & Ses Efektleri**: Gerçek zamanlı Web Audio FFT dalga görselleştiricisi, doğru/yanlış animasyonları ve seri (streak) efektleri.
- **Klavye Kısayolları**:
  - `Enter`: Tahmin et
  - `Tab` / `Esc` / `→` (kutu boşken): Pas geç
  - `Space` (kutu boşken veya `Ctrl+Space`): Klibi baştan oynat
  - `←` (kutu boşken): 3 saniye geri al
- **Oyun Sonu Özeti**: Skor, isabet oranı, en iyi seri, ortalama tahmin süresi ve bilinen / pas geçilen / süre biten şarkıların albüm kapaklı, önizleme çalınabilir özeti.

## Docker ile Çalıştırma

```bash
docker compose up -d --build
```

Uygulama `prensesperver_default` ağına bağlanır ve `nginx` gateway üzerinden `/musicguesser/` yolundan yayınlanır.
