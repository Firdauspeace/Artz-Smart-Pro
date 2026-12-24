# Artz Smart Pro

Editor album foto untuk PC Windows. Balas pemilik repo dalam Bahasa Melayu.

## Fail

- `Artz-Smart-Pro.html`: kod penuh app. Semua perubahan dibuat di sini.
- `Artz-Smart-Pro.exe`: bekas Windows (WebView2) yang menyimpan salinan HTML di atas di dalamnya.
- `Artz-Smart.html`: versi asal yang ringkas. EXE tidak menggunakannya.
- `tools/bina-exe.sh`: masukkan HTML terkini ke dalam EXE.

`Artz-Smart-Pro.html` ada baris base64 berjuta aksara (model AI). Cari dengan grep dan baca bahagian kecil sahaja, jangan buka keseluruhan fail.

## Setiap kali pemilik minta update

Pemilik mahu setiap update yang diminta terus di-push tanpa perlu ditanya lagi:

1. Ubah `Artz-Smart-Pro.html` dan uji dalam Chromium.
2. Jalankan `tools/bina-exe.sh`. Tanpa langkah ini, EXE masih memaparkan versi lama.
3. Commit HTML dan EXE bersama, kemudian push terus ke `main`. Tidak perlu pull request.
4. Beritahu pemilik apa yang berubah, dan minta buka EXE baharu sekali di Windows kerana EXE tidak boleh dijalankan di Linux.

Kalau ujian gagal, jangan push. Beritahu pemilik apa yang gagal.

Repo ini public: jangan commit kata laluan, API key atau maklumat peribadi.
