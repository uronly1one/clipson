# Clip Editor — Changelog

## v1.0.1 — 11 Desember 2026
- Semua file sekarang flat (tanpa folder): ikon dipindah ke folder utama agar mudah diunggah ke GitHub dari HP.
- Ukuran default watermark teks sedikit diperbesar.

## v1.0.0 — 11 Desember 2026
Rilis pertama. PWA "clip editor" ala dashboard KlipAja, tanpa token/langganan, kredit, kunci watermark, dan affiliate.

**Buat Klip**
- Unggah video dari HP/laptop (MP4 paling lancar), atau pakai ulang video yang sudah pernah diunggah.
- Jumlah klip 1/3/6/10, durasi otomatis/±30/45/60/90 detik, rasio 9:16, 1:1, 4:5, 16:9.
- Layout: Otomatis, Fokus Wajah (face tracking), Split (2 orang), Gameplay (facecam + game), Penuh (latar blur).
- Transkripsi Whisper di perangkat dengan timestamp per kata (model diunduh sekali, lalu offline).
- Bisa unggah subtitle .srt/.vtt untuk melewati transkripsi; bisa batasi menit yang dianalisis.
- AI lokal memberi skor tiap momen (hook, emosi, kepadatan bicara, energi suara). Opsional: Gemini API key untuk pilih momen & judul lebih pintar.
- Proses bisa dilanjutkan: transkrip tersimpan per menit, video yang sama tidak perlu ditranskrip ulang.

**Klip Saya**
- Kartu klip dengan skor, durasi, waktu mulai; Edit, Unduh, Bagikan (Web Share), Salin caption (judul + hashtag + sumber).
- Klip disimpan di perangkat sampai dihapus — tanpa masa kedaluwarsa.

**Editor (tanpa batas edit)**
- Judul: teks hook, 8 gaya (Kartu, Sinema, Kutipan Terang, Boom + suara, Stiker, Neon, Berita, Ketik), warna, durasi, sembunyikan subtitle saat judul tampil.
- Subtitle: 14 gaya, warna teks & sorot, ukuran, posisi, huruf; Koreksi kata, Nonaktifkan, Sensor (bisu + bip + bintang).
- Video: Ubah momen, layout & rasio, Atur Layout gameplay, zoom, lacak wajah ulang.
- Watermark sendiri (teks/logo) — bebas dinyalakan/dimatikan, tidak dikunci.
- Musik latar milik sendiri + volume; Kartu ajakan di akhir (teks panjang otomatis mengecil, tidak terpotong).
- Grafik: emoji, label teks, efek zoom, dengan waktu muncul.
- Terapkan gaya ke klip lain dari video yang sama, jadikan gaya default, kembalikan ke versi asli.

**Ekspor**
- 1080p/720p/480p, 30/60 fps, MP4 bila browser mendukung (fallback WebM). Durasi hasil sama dengan durasi klip.

**PWA**
- Bisa di-install, jalan offline setelah dibuka sekali, cek pembaruan via version.json.
