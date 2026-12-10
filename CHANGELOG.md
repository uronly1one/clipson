# Klipku Studio — Changelog

## v1.2 (10 Des 2026)
- Cek update: ketuk label versi di kanan atas. Saat dibuka dan ada internet, aplikasi juga cek diam-diam (±200 byte); kalau ada versi baru, label berubah kuning "update!".
- Tombol "Update sekarang" menghapus cache lama dan mengunduh ulang semua file langsung dari server, jadi tidak nyangkut di versi lama lagi.
- File baru: version.json (WAJIB diupload; ubah angka versinya tiap rilis).
- Pilihan ekspor: resolusi 1080p / 720p / 480p dan 60 / 45 / 30 fps. Bitrate menyesuaikan otomatis. Nama file hasil memuat resolusi & fps.
- Preview dibuat 720p supaya lebih ringan di HP.

## v1.1 (10 Des 2026)
- Teks CTA utama sekarang maks 160 huruf (dulu 60), teks kecil/tombol maks 100 huruf. Teks panjang otomatis turun baris dan hurufnya mengecil supaya tetap muat.
- Tombol CTA bisa berisi beberapa baris.
- Offline penuh hemat kuota: setelah dibuka pertama kali, aplikasi tidak mengunduh apa pun lagi. Update hanya diunduh saat versi baru.
- FIX: video hasil ekspor cuma beberapa detik (mis. 6 detik) padahal suara jalan sampai habis. Perekaman frame sekarang dipaksa stabil 30 fps dan video sumber tidak lagi "ditidurkan" oleh HP.
- Peringatan otomatis kalau durasi hasil ekspor lebih pendek dari seharusnya.

## v1.0 (10 Des 2026)
- PWA pendamping klipku untuk Android: buka klip hasil potongan, pasang logo + CTA, ekspor, bagikan.
- Logo: 6 posisi (4 pojok + tengah atas/bawah), ukuran, opasitas.
- CTA penutup: teks utama + teks kecil/tombol, 6 template cepat, mode "menimpa akhir video" atau "tambah layar penutup", durasi 1–8 detik, gelapkan latar, warna tombol, logo besar di tengah, animasi tombol berdenyut.
- Profil Brand: simpan setelan logo + CTA per perusahaan klien.
- Ekspor MP4 (Chrome baru) / WebM, tombol Bagikan langsung ke TikTok/WA/IG.
- Offline penuh (service worker), tombol kembali tidak menutup aplikasi, teks tidak bisa diblok.
