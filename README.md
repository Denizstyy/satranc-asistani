# ♞ Satranç Asistanı — Linux

Ekranın üzerinde **yüzen**, her zaman üstte duran küçük bir satranç paneli. Hamleleri tahtada yapıp
**Tamam ✔**'a basınca Stockfish 19 pozisyonu analiz eder ve oklarla gösterir:

- 🟢 **yeşil** — en iyi hamle
- 🟠 **turuncu** — orta hamle
- 🔴 **kırmızı** — en kötü hamle
- 💎 **açık mavi** — brilliant (!!) hamle: en iyiye çok yakın (≤ 0,5 piyon), kaybettirmeyen ve en az
  bir hafif taş değerinde feda içeren hamle. Pozisyonda böyle bir hamle varsa gösterilir.

Motor tamamen bilgisayarınızda çalışır, internet gerekmez.

![ekran görüntüsü](docs/screenshot.png)

## Kurulum (tek komut)

```bash
curl -fsSL https://raw.githubusercontent.com/Denizstyy/satranc-asistani/main/install.sh | bash
```

Sonra `satranc-asistani` komutuyla ya da uygulama menüsündeki **Satranç Asistanı** ile başlatın.
Kurulum kullanıcı klasörüne yapılır (`~/.local/share/satranc-asistani`), `sudo` gerekmez.
x86_64 ve arm64 desteklenir.

Kaldırmak için:

```bash
curl -fsSL https://raw.githubusercontent.com/Denizstyy/satranc-asistani/main/install.sh | bash -s -- --uninstall
```

## Kullanım

| | |
|---|---|
| Başlıktan tutup sürükle | Pencereyi taşı |
| ⚙ | Çevir / Yeni oyun / Otomatik analiz |
| ☰ | Ayrıntılar: FEN yükle-kopyala, derinlik, süre, saydamlık, her zaman üstte |
| ↶ / ▶ | Geri al / En iyi hamleyi oyna |
| `Ctrl+Alt+S` | Paneli göster / gizle (her yerden) |
| `←` `Enter` `F` | Geri al, analiz et, tahtayı çevir |

Sistem tepsisindeki simgeden saydamlık, "her zaman üstte" ve konumu sıfırlama da ayarlanabilir.

> **Wayland notu:** "Her zaman üstte" için uygulama XWayland (X11) ile başlatılır; GNOME, KDE, XFCE vb.
> masaüstlerinde çalışır.

## Geliştirme

```bash
npm install
npm start            # geliştirme modunda çalıştır
npm test             # kural motoru perft testi
npm run package      # dist/satranc-asistani-linux-{x64,arm64}.tar.gz
```

`main` dalına gönderimde (veya `v*` etiketiyle) GitHub Actions paketleri oluşturup `package.json` sürümüyle release olarak yayınlar.

## Lisans

GPL-3.0-or-later. Motor: [Stockfish](https://stockfishchess.org) (GPLv3), WebAssembly sürümü
[stockfish.js](https://github.com/nmrugg/stockfish.js). Kaynak kodu: [official-stockfish/Stockfish](https://github.com/official-stockfish/Stockfish).
