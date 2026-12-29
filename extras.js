import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Soup from 'gi://Soup?version=3.0';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Slider} from 'resource:///org/gnome/shell/ui/slider.js';

const WORK = 25 * 60, BREAK = 5 * 60, HOT = 85;
const MIC_IGNORE = ['org.gnome.VolumeControl', 'org.gnome.Settings', 'org.PulseAudio.pavucontrol'];
const PLAYER = 'org.mpris.MediaPlayer2.Player';

const DEMO_SCENES = [
    ['wormsign',   'WORMSIGN! Shai-Hulud menerjang!',     'spice'],
    ['storm',      'Badai Coriolis Arrakis!',             'storm'],
    ['harvester',  'Spice Harvester & Carryall!',         'spice'],
    ['heighliner', 'Heighliner melipat ruang angkasa!',   'water'],
    ['shield',     'Perisai Holtzman aktif!',             'water'],
    ['gomjabbar',  'Ujian Gom Jabbar Bene Gesserit',      'spice'],
    ['ride',       'Wormrider Lisan al-Gaib!',            'spice'],
    ['thumper',    'Thumper memanggil cacing!',           'spice'],
    ['trance',     'Spice Melange mengalir!',             'spice'],
    ['thopter',    'Patroli Ornithopter!',                'sand'],
    ['peek',       'Shai-Hulud mengintip',                'sand'],
    ['muaddib',    'Muad\'Dib di bukit pasir',            'sand'],
    ['hush',       'Berjalan tanpa irama...',             'sand'],
    ['stillsuit',  'Air Stillsuit terjaga',               'water'],
    ['crysknife',  'Kilau Crysknife',                     'spice'],
    ['moons',      'Bulan Kembar Arrakis',                'sand'],
];

const label = (text = '', style_class = '') => new St.Label({text, style_class, y_align: Clutter.ActorAlign.CENTER});
const box = (vertical, style_class) => new St.BoxLayout({vertical, style_class, x_align: Clutter.ActorAlign.CENTER});
const button = (text, onClick, style_class = 'di-button') => {
    const b = new St.Button({style_class, child: label(text), accessible_name: text, can_focus: true});
    b.connect('clicked', onClick);
    return b;
};
const bottomBtn = (iconName, text, onClick, accessible = text) => {
    const content = new St.BoxLayout({style_class: 'di-bottom-btn-row', y_align: Clutter.ActorAlign.CENTER});
    const ic = new St.Icon({icon_name: iconName, icon_size: 14});
    const lbl = label(text);
    content.add_child(ic);
    content.add_child(lbl);
    const b = new St.Button({style_class: 'di-bottom-btn', child: content, accessible_name: accessible, can_focus: true});
    b.connect('clicked', onClick);
    b._icon = ic;
    b._label = lbl;
    return b;
};
const statBubble = title => {
    const card = box(true, 'di-stat-bubble');
    const val = label('—', 'di-stat-val');
    val.x_align = Clutter.ActorAlign.CENTER;
    const cap = label(title, 'di-mini');
    cap.x_align = Clutter.ActorAlign.CENTER;
    card.add_child(val);
    card.add_child(cap);
    return {card, val};
};
const read = path => {
    try {
        return new TextDecoder().decode(GLib.file_get_contents(path)[1]);
    } catch {
        return '';
    }
};
const cpuTemp = () => {
    for (let i = 0; i < 16; i++) {
        const dir = `/sys/class/hwmon/hwmon${i}`;
        if (['coretemp', 'k10temp', 'zenpower'].includes(read(`${dir}/name`).trim()))
            return Number(read(`${dir}/temp1_input`)) / 1000 || 0;
    }
    for (let i = 0; i < 16; i++) {
        const dir = `/sys/class/thermal/thermal_zone${i}`;
        if (read(`${dir}/type`).trim() === 'x86_pkg_temp')
            return Number(read(`${dir}/temp`)) / 1000 || 0;
    }
    return 0;
};
const mmss = us => {
    const s = Math.floor(us / 1e6);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const duneCondition = cond => {
    const c = cond.toLowerCase();
    if (c.includes('thunder') || c.includes('storm'))
        return 'Badai Coriolis';
    if (c.includes('rain') || c.includes('drizzle') || c.includes('shower'))
        return 'Hujan Caladan';
    if (c.includes('cloud') || c.includes('overcast') || c.includes('fog') || c.includes('mist'))
        return 'Kabut Spice';
    if (c.includes('clear') || c.includes('sun'))
        return 'Panas Arrakis';
    return cond;
};

export class Extras {
    constructor(ext) {
        this._ext = ext;
        this._clips = [];
        this._docker = new Map();
        this._dockerText = 'Harvester Docker: tidak terbaca';
        this._cpu = [0, 0];
        this._weatherText = '';
        this._seconds = 0;
        this._waterSec = 0;
        this._position = 0;
        this._lastTab = 0;
        this._demoIndex = 0;
        this._notifSettings = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this._http = new Soup.Session({timeout: 8});
        this._buildPages();
        this._watchClipboard();
        this._watchMic();
        this._watchNetwork();
        this._watchBluetooth();
        this._notifSettings.connectObject('changed::show-banners', () => this._syncDnd(), this);
        this._syncDnd();
        this._tick = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this._onSecond();
            return GLib.SOURCE_CONTINUE;
        });
        this._sample();
        this._checkDocker();
        this._fetchWeather();
    }

    _buildPages() {
        const ext = this._ext;

        // keluarkan anak dari _big untuk ditata ke halaman tab
        for (const child of [ext._date, ext._music, ext._now, ext._timers, ext._quoteBtn, ext._history])
            ext._big.remove_child(child);

        // === Halaman 1: Beranda (poni awal + kartu gelembung kaca iPhone) ===
        const home = box(true, 'di-column');
        this._weatherInline = label('', 'di-mini');
        const headerRow = box(false, 'di-row');
        headerRow.add_child(ext._date);
        headerRow.add_child(this._weatherInline);
        home.add_child(headerRow);
        home.add_child(ext._music);
        home.add_child(ext._now);
        home.add_child(ext._timers);

        // slider posisi lagu di dalam kartu musik gelembung kaca
        this._slider = new Slider(0);
        this._slider.accessible_name = 'Posisi lagu';
        this._slider.add_style_class_name('di-slider');
        this._slider.connect('drag-end', () => this._seek());
        this._time = label('', 'di-mini');
        this._progress = box(false, 'di-row');
        this._progress.add_child(this._slider);
        this._progress.add_child(this._time);
        ext._music.insert_child_at_index(this._progress, 1);

        // === Halaman 2: Pesan (notifikasi) ===
        // ext._history dipakai langsung

        // === Halaman 3: Mentat (clipboard) ===
        this._clipPage = box(true, 'di-history');

        // === Halaman 4: Sietch (metrik gelembung kaca, cuaca, docker, kutipan Dune) ===
        this._sysPage = box(true, 'di-column');
        const cpuStat = statBubble('CPU');
        const ramStat = statBubble('RAM');
        const tempStat = statBubble('SUHU');
        this._cpuVal = cpuStat.val;
        this._ramVal = ramStat.val;
        this._tempVal = tempStat.val;
        const statsRow = box(false, 'di-row');
        statsRow.add_child(cpuStat.card);
        statsRow.add_child(ramStat.card);
        statsRow.add_child(tempStat.card);
        this._weatherCard = label('', 'di-dim');
        this._weatherCard.x_align = Clutter.ActorAlign.CENTER;
        this._dockerLabel = label('', 'di-dim');
        this._dockerLabel.x_align = Clutter.ActorAlign.CENTER;
        this._sysPage.add_child(statsRow);
        this._sysPage.add_child(this._weatherCard);
        this._sysPage.add_child(this._dockerLabel);
        this._sysPage.add_child(ext._quoteBtn);

        this._pages = [home, ext._history, this._clipPage, this._sysPage];

        // === Bar Tab Kapsul Kaca di Atas ===
        const tabsWrap = box(false, 'di-tabs-wrap');
        this._tabButtons = ['Beranda', 'Pesan', 'Mentat', 'Sietch'].map((name, i) => {
            const btn = button(name, () => {
                this._tab = i;
                ext._update();
            }, 'di-tab-btn');
            tabsWrap.add_child(btn);
            return btn;
        });
        this._tab = 0;

        // === Bottom Bar Gelembung Kaca (iPhone-style quick dock) ===
        const bottomBar = box(false, 'di-bottom-bar');
        this._dndBtn = bottomBtn('notifications-disabled-symbolic', 'DND', () => {
            const next = !this._notifSettings.get_boolean('show-banners');
            this._notifSettings.set_boolean('show-banners', next);
            ext._show(
                next ? 'preferences-system-notifications-symbolic' : 'notifications-disabled-symbolic',
                next ? 'Pemancar Sietch terbuka' : 'Berjalan tanpa irama (DND)',
                3,
                undefined,
                false,
                next ? 'crysknife' : 'hush',
                next ? 'spice' : 'sand'
            );
        }, 'Mode Tanpa Irama (DND)');
        const fokusBtn = bottomBtn('alarm-symbolic', 'Fokus', () => {
            ext._startTimer({end: ext._seconds() + WORK, pomo: 'work'});
            ext._playSound('bell');
            ext._show('alarm-symbolic', 'Fokus Sietch 25 menit', 3, undefined, false, 'thumper', 'spice');
        }, 'Mulai Fokus Sietch 25 menit');
        const animBtn = bottomBtn('weather-clear-symbolic', 'Animasi', () => this._runDemo(), 'Tes Animasi Dune');
        const prefsBtn = bottomBtn('emblem-system-symbolic', 'Atur', () => {
            ext._expanded = false;
            ext._update();
            ext.openPreferences();
        }, 'Buka Pengaturan');
        [this._dndBtn, fokusBtn, animBtn, prefsBtn].forEach(b => bottomBar.add_child(b));

        // garis indikator bawah ala iPhone (klik untuk menutup poni)
        const homeBarBtn = new St.Button({
            style_class: 'di-home-bar-btn',
            child: new St.Widget({style_class: 'di-home-bar'}),
            accessible_name: 'Tutup Dynamic Island',
            x_align: Clutter.ActorAlign.CENTER,
            can_focus: true,
        });
        homeBarBtn.connect('clicked', () => {
            ext._expanded = false;
            ext._update();
        });

        ext._big.add_child(tabsWrap);
        this._pages.forEach(p => ext._big.add_child(p));
        ext._big.add_child(bottomBar);
        ext._big.add_child(homeBarBtn);

        this._micDot = new St.Widget({style_class: 'di-mic', visible: false, accessible_name: 'Pemancar Sietch aktif'});
        Main.layoutManager.addTopChrome(this._micDot);
    }

    _runDemo() {
        const [scene, text, burst] = DEMO_SCENES[this._demoIndex];
        this._demoIndex = (this._demoIndex + 1) % DEMO_SCENES.length;
        this._ext._expanded = false;
        this._ext._playSound('bell');
        this._ext._show('weather-clear-symbolic', text, 4, undefined, scene === 'storm', scene, burst);
    }

    _syncDnd() {
        if (!this._dndBtn)
            return;
        const dnd = !this._notifSettings.get_boolean('show-banners');
        this._dndBtn._icon.icon_name = dnd
            ? 'notifications-disabled-symbolic'
            : 'preferences-system-notifications-symbolic';
        this._dndBtn._label.text = dnd ? 'DND On' : 'DND';
        this._dndBtn[dnd ? 'add_style_class_name' : 'remove_style_class_name']('di-tab-active');
    }

    refresh() {
        this._tabButtons.forEach((b, i) =>
            b[i === this._tab ? 'add_style_class_name' : 'remove_style_class_name']('di-tab-active'));
        const switched = this._tab !== this._lastTab;
        this._lastTab = this._tab;
        this._pages.forEach((p, i) => {
            p.visible = i === this._tab;
            if (p.visible && switched) {
                p.opacity = 0;
                p.translation_y = 5;
                p.ease({
                    opacity: 255,
                    translation_y: 0,
                    duration: 200,
                    mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
                });
            }
        });
        const showWeather = this._ext._settings.get_boolean('weather') && !!this._weatherText;
        this._weatherInline.visible = showWeather;
        this._weatherInline.text = showWeather ? `• ${this._weatherText}` : '';
        this._weatherCard.visible = showWeather;
        this._weatherCard.text = showWeather ? `Cuaca: ${this._weatherText}` : '';
        this._dockerLabel.text = this._dockerText;
        this._ext._quoteBtn.visible = this._ext._settings.get_boolean('quotes');
        this._updateProgress();
    }

    place(x, y, _width, scale) {
        this._micDot.set_position(x - 14 * scale, y + 6 * scale);
    }

    timerDone(timer) {
        if (!timer.pomo)
            return false;
        const rest = timer.pomo === 'work';
        this._ext._startTimer({end: this._ext._seconds() + (rest ? BREAK : WORK), pomo: rest ? 'break' : 'work'});
        this._ext._show(
            'alarm-symbolic',
            rest ? 'Istirahat & Air Stillsuit 5 mnt!' : 'Kembali ke gurun! Fokus 25 mnt',
            6,
            undefined,
            false,
            rest ? 'stillsuit' : 'thumper',
            rest ? 'water' : 'spice'
        );
        return true;
    }

    _onSecond() {
        this._seconds++;
        this._waterSec++;
        const waterMins = this._ext._settings.get_int('water-minutes');
        if (waterMins > 0 && this._waterSec >= waterMins * 60) {
            this._waterSec = 0;
            this._ext._playSound('message-new-instant');
            this._ext._show('weather-showers-symbolic', 'Hemat air Sietch — waktunya minum!',
                6, undefined, false, 'stillsuit', 'water');
        }
        if (this._seconds % 5 === 0)
            this._sample();
        if (this._seconds % 10 === 0)
            this._checkDocker();
        if (this._seconds % 1800 === 0)
            this._fetchWeather();
        if (this._ext._expanded && this._tab === 0)
            this._pollPosition();
    }

    _fetchWeather() {
        if (!this._ext._settings.get_boolean('weather'))
            return;
        // % dan | wajib di-percent-encode agar Soup.Message.new di libsoup3 tidak mengembalikan null
        const msg = Soup.Message.new('GET', 'https://wttr.in/?format=%25t%7C%25C');
        if (!msg)
            return;
        try {
            this._http.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, null, (session, result) => {
                try {
                    const bytes = session.send_and_read_finish(result);
                    if (!this._tick || msg.get_status() !== 200 || !bytes)
                        return;
                    const raw = new TextDecoder().decode(bytes.get_data()).trim();
                    if (!raw || raw.length > 80 || raw.includes('<') || raw.toLowerCase().includes('unknown'))
                        return;
                    const [temp, cond] = raw.split('|');
                    if (temp && cond) {
                        this._weatherText = `${temp.replace('+', '').trim()} • ${duneCondition(cond.trim())}`;
                        if (this._ext._expanded)
                            this._ext._update();
                    }
                } catch {
                    // offline atau respons gagal dibaca: diamkan saja
                }
            });
        } catch {
            // cegah error jaringan menghentikan ekstensi
        }
    }

    _watchNetwork() {
        this._netMon = Gio.NetworkMonitor.get_default();
        this._netAvailable = this._netMon.get_network_available();
        this._netMon.connectObject('network-changed', (_m, available) => {
            if (!this._tick || available === this._netAvailable)
                return;
            this._netAvailable = available;
            if (!available)
                this._ext._playSound('dialog-warning');
            this._ext._show(
                available ? 'network-wireless-signal-excellent-symbolic' : 'network-offline-symbolic',
                available ? 'Sinyal Sietch terhubung' : 'Sinyal gurun terputus!',
                4,
                undefined,
                !available,
                available ? 'thopter' : 'storm',
                available ? 'sand' : 'storm'
            );
        }, this);
    }

    _watchBluetooth() {
        this._btSignal = Gio.DBus.system.signal_subscribe(
            'org.bluez',
            'org.freedesktop.DBus.Properties',
            'PropertiesChanged',
            null,
            'org.bluez.Device1',
            Gio.DBusSignalFlags.NONE,
            (_conn, _sender, path, _iface, _signal, params) => {
                if (!this._tick)
                    return;
                const [, changed] = params.deepUnpack();
                if (!('Connected' in changed))
                    return;
                const connected = changed.Connected.deepUnpack();
                if (!connected) {
                    this._ext._show('bluetooth-disabled-symbolic', 'Perangkat Bluetooth terputus',
                        3, undefined, false, 'stillsuit', 'sand');
                    return;
                }
                Gio.DBus.system.call('org.bluez', path, 'org.freedesktop.DBus.Properties', 'GetAll',
                    new GLib.Variant('(s)', ['org.bluez.Device1']), null, Gio.DBusCallFlags.NONE, -1, null,
                    (bus, res) => {
                        let name = 'Perangkat Bluetooth';
                        try {
                            const [props] = bus.call_finish(res).deepUnpack();
                            name = props.Alias?.deepUnpack() || props.Name?.deepUnpack() || name;
                        } catch {
                            // gunakan nama default
                        }
                        Gio.DBus.system.call('org.bluez', path, 'org.freedesktop.DBus.Properties', 'Get',
                            new GLib.Variant('(ss)', ['org.bluez.Battery1', 'Percentage']), null,
                            Gio.DBusCallFlags.NONE, -1, null, (b2, r2) => {
                                let bat = '';
                                try {
                                    const [val] = b2.call_finish(r2).deepUnpack();
                                    bat = ` • ${val.deepUnpack()}%`;
                                } catch {
                                    // perangkat tidak melapor baterai
                                }
                                if (this._tick) {
                                    this._ext._show('bluetooth-active-symbolic', `${name}${bat}`,
                                        4, undefined, false, 'thopter', 'spice');
                                }
                            });
                    });
            }
        );
    }

    _sample() {
        const statLine = read('/proc/stat').split('\n')[0];
        if (!statLine)
            return;
        const cpu = statLine.trim().split(/\s+/).slice(1, 9).map(Number);
        const total = cpu.reduce((a, b) => a + b, 0);
        const idle = (cpu[3] || 0) + (cpu[4] || 0);
        const used = Math.max(0, Math.min(100, 100 * (1 - (idle - this._cpu[1]) / Math.max(total - this._cpu[0], 1))));
        this._cpu = [total, idle];

        const mem = read('/proc/meminfo');
        const kb = key => Number(mem.match(new RegExp(`${key}:\\s+(\\d+)`))?.[1] ?? 0);
        const ram = kb('MemTotal') ? 100 * (1 - kb('MemAvailable') / kb('MemTotal')) : 0;

        const temp = cpuTemp();

        if (this._cpuVal)
            this._cpuVal.text = `${Math.round(used)}%`;
        if (this._ramVal)
            this._ramVal.text = `${Math.round(ram)}%`;
        if (this._tempVal)
            this._tempVal.text = temp ? `${Math.round(temp)}°C` : '—';

        if (temp >= HOT && !this._hot) {
            this._ext._playSound('dialog-warning');
            this._ext._show('dialog-warning-symbolic', `Panas Arrakis ${Math.round(temp)}°C!`, 6, undefined, true, 'storm', 'storm');
        }
        this._hot = temp >= HOT - 5 && (this._hot || temp >= HOT);
    }

    _checkDocker() {
        let proc;
        try {
            proc = Gio.Subprocess.new(['docker', 'ps', '-a', '--format', '{{.Names}}\t{{.State}}'],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
        } catch {
            return;
        }
        proc.communicate_utf8_async(null, null, (p, result) => {
            try {
                const [, out] = p.communicate_utf8_finish(result);
                if (!this._tick || !p.get_successful() || !out)
                    return;
                const now = new Map(out.trim().split('\n').filter(Boolean).map(line => line.split('\t')));
                for (const [name, state] of now) {
                    if (this._docker.get(name) === 'running' && state !== 'running') {
                        this._ext._playSound('dialog-warning');
                        this._ext._show('dialog-warning-symbolic', `Harvester ${name} berhenti!`, 6, undefined, true, 'storm', 'storm');
                    }
                }
                this._docker = now;
                const running = [...now.values()].filter(s => s === 'running').length;
                this._dockerText = `Harvester Docker: ${running} dari ${now.size} aktif`;
            } catch {
                // abaikan bila docker daemon tidak aktif
            }
        });
    }

    _watchClipboard() {
        this._selection = global.display.get_selection();
        this._selectionId = this._selection.connect('owner-changed', (_s, type) => {
            if (!this._tick || type !== Meta.SelectionType.SELECTION_CLIPBOARD)
                return;
            if (this._selection.get_mimetypes(type).includes('x-kde-passwordManagerHint'))
                return;
            St.Clipboard.get_default().get_text(St.ClipboardType.CLIPBOARD, (_c, text) => {
                if (!this._tick || !text?.trim() || text === this._clips[0])
                    return;
                this._clips = [text, ...this._clips.filter(t => t !== text)].slice(0, 5);
                this._fillClips();
                this._ext._show('edit-copy-symbolic', 'Tersimpan di Memori Mentat!', 2, undefined, false, 'crysknife', 'spice');
            });
        });
        this._fillClips();
    }

    _fillClips() {
        this._clipPage.destroy_all_children();
        for (const text of this._clips) {
            const preview = text.replace(/\s+/g, ' ').trim().slice(0, 56);
            this._clipPage.add_child(button(preview,
                () => St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, text), 'di-button di-notif'));
        }
        if (!this._clips.length)
            this._clipPage.add_child(label('Memori Mentat masih kosong', 'di-dim'));
    }

    _watchMic() {
        const mixer = this._ext._mixer;
        const check = () => {
            if (!this._tick)
                return;
            const on = mixer.get_source_outputs().some(s => !MIC_IGNORE.includes(s.application_id));
            if (on && !this._micDot.visible)
                this._ext._show('audio-input-microphone-symbolic', 'Pemancar Sietch aktif', 3, undefined, false, 'thopter', 'water');
            this._micDot.visible = on;
        };
        mixer.connectObject('stream-added', check, 'stream-removed', check, this);
        this._mixer = mixer;
    }

    _playerName() {
        const player = this._ext._player();
        return [...this._ext._players].find(([, p]) => p === player)?.[0];
    }

    _pollPosition() {
        const name = this._playerName();
        if (!name)
            return;
        Gio.DBus.session.call(name, '/org/mpris/MediaPlayer2', 'org.freedesktop.DBus.Properties', 'Get',
            new GLib.Variant('(ss)', [PLAYER, 'Position']), null, Gio.DBusCallFlags.NONE, -1, null, (bus, result) => {
                try {
                    const [value] = bus.call_finish(result).deepUnpack();
                    this._position = Number(value.deepUnpack());
                } catch {
                    return;
                }
                if (this._tick)
                    this._updateProgress();
            });
    }

    _length() {
        return Number(this._ext._player()?.Metadata?.['mpris:length']?.deepUnpack() ?? 0);
    }

    _updateProgress() {
        const length = this._length();
        this._progress.visible = length > 0;
        if (!length || this._slider._dragging)
            return;
        this._slider.value = Math.min(this._position / length, 1);
        this._time.text = `${mmss(this._position)} / ${mmss(length)}`;
    }

    _seek() {
        const player = this._ext._player();
        const track = player?.Metadata?.['mpris:trackid']?.deepUnpack();
        if (!track || !this._length())
            return;
        this._position = Math.round(this._slider.value * this._length());
        player.SetPositionRemote(track, this._position);
    }

    destroy() {
        if (this._tick)
            GLib.source_remove(this._tick);
        this._tick = 0;
        if (this._btSignal)
            Gio.DBus.system.signal_unsubscribe(this._btSignal);
        this._btSignal = 0;
        this._netMon?.disconnectObject(this);
        this._notifSettings?.disconnectObject(this);
        this._http?.abort();
        if (this._selection && this._selectionId)
            this._selection.disconnect(this._selectionId);
        this._selectionId = 0;
        this._mixer?.disconnectObject(this);
        if (this._micDot) {
            Main.layoutManager.removeChrome(this._micDot);
            this._micDot.destroy();
        }
        this._micDot = null;
        this._clips = [];
    }
}
