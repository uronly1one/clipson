// Klipku Studio — offline penuh. Semua file disimpan di HP saat pertama dibuka;
// setelah itu aplikasi TIDAK mengunduh apa pun lagi (hemat kuota).
// Saat ada versi baru (CACHE diganti), browser cukup mengunduh ulang sekali.
const CACHE = 'klipku-studio';
const VERSION = '1.2'; // ganti tiap rilis supaya HP mendeteksi versi baru
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { // cache: 'reload' = ambil langsung dari server, bukan dari cache browser yang mungkin basi
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  if (e.request.url.includes('version.json')) return; // selalu cek ke server
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
