# Artz Smart Pro

Editor album foto untuk PC Windows. Balas pemilik repo dalam Bahasa Melayu.

## Fail

- `Artz-Smart-Pro.html`: kod penuh app. Semua perubahan dibuat di sini.
- `Artz-Smart-Pro.exe`: bekas Windows (WebView2) yang menyimpan salinan HTML di atas di dalamnya.
- `Artz-Smart.html`: versi asal yang ringkas. EXE tidak menggunakannya.
- `version.json`: versi terkini dan SHA-256 HTML. Ditulis oleh skrip bina, jangan ubah sendiri.
- `tools/bina-exe.sh`: masukkan HTML terkini ke dalam EXE dan tulis `version.json`.
- `tools/uji.js`: uji halaman di dalam EXE, termasuk kemas kini automatik.

## Kemas kini automatik

App di PC membaca `version.json` dari branch `main` setiap kali dibuka. Jika versinya lebih baharu, app memuat turun `Artz-Smart-Pro.html` dan menggunakannya apabila dibuka semula. Kodnya ialah `<script id="updater">` di bahagian atas HTML.

- **Push ke `main` terus sampai ke semua PC pengguna.** Jangan push sebelum semua ujian lulus.
- Repo mesti kekal public. Jika private, app tidak dapat membaca kemas kini.
- Jangan tukar nama atau lokasi `version.json` dan `Artz-Smart-Pro.html`. App yang sudah dipasang mencarinya di situ.
- `artzUpdate.start()` mesti kekal di hujung skrip app. Tanpanya, app menganggap kemas kini itu rosak dan kembali ke versi lama.
- Hanya HTML dikemas kini. Jika bekas Windows (kod C# dalam EXE) berubah, pengguna perlu muat turun EXE baharu.

`Artz-Smart-Pro.html` ada baris base64 berjuta aksara (model AI). Cari dengan grep dan baca bahagian kecil sahaja, jangan buka keseluruhan fail.

## Setiap kali pemilik minta update

Pemilik mahu setiap update yang diminta terus di-push tanpa perlu ditanya lagi:

1. Ubah `Artz-Smart-Pro.html` dan naikkan nombor `artz-version` di baris pertama (contoh `2.4.0` ke `2.4.1`).
2. Jalankan `tools/bina-exe.sh`, kemudian `node tools/uji.js`. Uji juga perubahan itu sendiri dalam Chromium.
3. Commit HTML, EXE dan `version.json` bersama, kemudian push terus ke `main`. Tidak perlu pull request.
4. Beritahu pemilik apa yang berubah dan nombor versinya. EXE tidak boleh dijalankan di Linux, jadi minta pemilik semak sekali di Windows.

Kalau ujian gagal, jangan push. Beritahu pemilik apa yang gagal.

Repo ini public: jangan commit kata laluan, API key atau maklumat peribadi.
