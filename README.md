# Town Hall Q4 2026 Photo Booth

Photo booth online untuk Town Hall Q4 2026. Situs statis, tanpa proses build dan tanpa server.

- 16 frame, ukuran Story dan Strip, 1 sampai 5 foto
- Kamera dengan flash, ganti kamera, dan timer 8 atau 10 detik, atau upload foto
- Filter (WebGL), teks lagu yang bisa diubah, simpan sebagai foto, GIF, atau video 15 detik
- Riwayat disimpan di browser pengguna (IndexedDB), tidak dikirim ke mana pun

## Menjalankan

Buka lewat server lokal, misalnya `python3 -m http.server`, lalu buka `http://localhost:8000`.
Untuk online, unggah isi folder ini ke hosting statis mana pun. Kamera hanya jalan di `https://` atau `localhost`.

## Isi

- `js/data.js`: frame, ukuran, layout, filter, teks lagu awal
- `js/render.js`: menggambar frame dan foto
- `js/fx.js`: efek filter
- `js/camera.js`, `js/export.js`, `js/store.js`: kamera, simpan hasil, riwayat
- `lib/`: gifenc dan mp4-muxer
