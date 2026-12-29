Dynamic Island — Dune Edition (GNOME Shell 46)

Dynamic Island di panel atas GNOME Shell 46 bergaya iPhone Liquid Glass Bubble dengan tema penuh Dune (Arrakis): gelombang pasir real-time, Shai-Hulud, Ornithopter, Badai Coriolis, efek partikel yang meluap keluar poni, serta 16 set animasi pixel-art (120 frame SVG).

Fitur Utama
1. Visual Liquid Glass & Animasi Live Dune
5 Tema Gelembung Kaca (Liquid Glass):
Arrakis Glass (Gurun Spice)
Liquid Glass (iPhone Bening)
Eyes of Ibad Glass (Biru Melange)
Caladan Glass (Atreides)
Giedi Prime Glass (Obsidian Harkonnen)
Live Cairo Dune Cinema (duneCanvas.js):
3 lapis gelombang pasir parallax dengan puncak emas bercahaya (ikut berombak mengikuti musik saat lagu diputar).
Surya Arrakis & Bulan Kembar (Twin Moons), gerhana gelap pada tema Giedi Prime.
Bayangan Shai-Hulud meluncur di bawah bukit pasir, skuadron Ornithopter, pita angin Coriolis, kilat statis, dan partikel Spice Melange.
Efek meluap keluar poni (_fxLayer, non-blocking input): cincin kejut Thumper, semburan Spice, badai Coriolis, dan kilat.
3 Mode Intensitas (dune-fx): Biasa, Heboh (default), dan Maksimal, plus Event Dune Otomatis berkala.
Ukuran Poni Fleksibel: Dapat diperkecil mulai dari 15% hingga 140%.
2. 16 Set Animasi Pixel-Art Dune (120 SVG)

peek (Shai-Hulud), muaddib, ride (Wormrider), hush, trance (Spice Melange), thopter (Ornithopter), thumper, storm (Badai Coriolis), stillsuit, crysknife, moons, harvester (Spice Harvester & Carryall), wormsign, gomjabbar, shield (Holtzman Shield), dan heighliner (Spacing Guild).

3. Kontrol Harian & Produktivitas
Beranda: Jam & tanggal, cuaca lokal gaya Arrakis (wttr.in), pemutar musik MPRIS + seek slider + wave 6-bar, serta timer (+1 mnt, +5 mnt, Stopwatch, Stop).
Scroll Volume di Pil: Scroll atas/bawah di atas poni untuk mengatur volume (±5%).
Notifikasi Lagu Baru: Otomatis menampilkan judul & artis saat trek berganti.
Pesan: Riwayat notifikasi GNOME terbaru (klik untuk membuka).
Mentat: Riwayat clipboard (menghormati x-kde-passwordManagerHint dari pengelola kata sandi).
Sietch: Kartu metrik CPU, RAM, Suhu, status Docker, cuaca lokal, dan kutipan Dune interaktif.
Bottom Bar: Tombol cepat DND (Tanpa Irama), Fokus (Pomodoro 25/5 menit), Animasi (tes seluruh 16 animasi), dan Atur (Pengaturan).
Pemantauan Sistem: Status baterai (charging, discharging, baterai lemah), kecerahan layar, perangkat audio & Bluetooth (org.bluez + % baterai), jaringan (Gio.NetworkMonitor), indikator mikrofon, dan pengingat minum air Stillsuit.
Struktur Proyek
text
dynamic-island-dune/
├── metadata.json          # Metadata ekstensi GNOME Shell 46
├── extension.js           # Logika utama poni, animasi & watcher DBus/GNOME
├── extras.js              # Tab Pesan/Mentat/Sietch, musik slider, cuaca, BT/Net
├── duneCanvas.js          # Mesin animasi Cairo gelombang pasir & efek meluap
├── prefs.js               # Jendela pengaturan (Adwaita / GTK4)
├── stylesheet.css         # Tema Liquid Glass Bubble & efek partikel
├── schemas/
│   ├── org.gnome.shell.extensions.dynamic-island.gschema.xml
│   └── gschemas.compiled
└── *.svg                  # 120 frame pixel-art Dune (16 set animasi)
Instalasi
Cara 1: Dari file .zip
bash
gnome-extensions install --force dynamic-island-dune.zip
gnome-extensions enable dynamic-island@joni
Cara 2: Dari source (clone repo)
bash
glib-compile-schemas schemas/
mkdir -p ~/.local/share/gnome-shell/extensions/dynamic-island@joni
cp -r . ~/.local/share/gnome-shell/extensions/dynamic-island@joni/
gnome-extensions enable dynamic-island@joni
Muat Ulang GNOME Shell
X11: Tekan Alt + F2, ketik r, lalu tekan Enter.
Wayland: Log Out lalu Log In kembali.
Buka Pengaturan
bash
gnome-extensions prefs dynamic-island@joni

Atau klik tombol Atur di bottom bar Dynamic Island.
