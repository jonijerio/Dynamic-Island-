import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {getMixerControl} from 'resource:///org/gnome/shell/ui/status/volume.js';
import {Extras} from './extras.js';
import {DuneStage} from './duneCanvas.js';

const PlayerProxy = Gio.DBusProxy.makeProxyWrapper(`<node><interface name="org.mpris.MediaPlayer2.Player">
<method name="SetPosition"><arg type="o" direction="in"/><arg type="x" direction="in"/></method>
<method name="PlayPause"/><method name="Next"/><method name="Previous"/>
<property name="PlaybackStatus" type="s" access="read"/><property name="Metadata" type="a{sv}" access="read"/>
</interface></node>`);
const BatteryProxy = Gio.DBusProxy.makeProxyWrapper(`<node><interface name="org.freedesktop.UPower.Device">
<property name="Percentage" type="d" access="read"/><property name="State" type="u" access="read"/>
</interface></node>`);
const ScreenProxy = Gio.DBusProxy.makeProxyWrapper(`<node><interface name="org.gnome.SettingsDaemon.Power.Screen">
<property name="Brightness" type="i" access="readwrite"/></interface></node>`);

const MPRIS = 'org.mpris.MediaPlayer2.';
const CHARGING = 1, DISCHARGING = 2, LOW = 20;

const SCENES = {
    peek:       [10, 400, true],
    muaddib:    [10, 360, true],
    ride:       [6,  140, true],
    hush:       [6,  300, true],
    trance:     [12, 200, false],
    thopter:    [6,  100, true],
    thumper:    [8,  130, true],
    storm:      [8,  110, true],
    stillsuit:  [6,  220, true],
    crysknife:  [6,  160, true],
    moons:      [6,  260, true],
    harvester:  [8,  150, true],
    wormsign:   [8,  150, false],
    gomjabbar:  [6,  210, true],
    shield:     [6,  170, true],
    heighliner: [8,  160, true],
};

const DUNE_QUOTES = [
    '"Ketakutan adalah pembunuh pikiran." — Litani',
    '"Spice harus terus mengalir." — Arrakis',
    '"Berjalanlah tanpa irama agar tak memanggil cacing."',
    '"Berkatilah Sang Pencipta dan air-Nya." — Shai-Hulud',
    '"Gurun guruku. Arrakis-ku. Dune-ku."',
    '"Biarkan pisau Crysknife-mu tak pernah patah."',
    '"Lisan al-Gaib — Suara dari Dunia Luar."',
    '"Yang menguasai Spice menguasai alam semesta."',
    '"Air adalah nyawa di padang pasir Sietch."',
    '"Muad\'Dib bijaksana dalam cara-cara gurun."',
];

const THEME_CLASSES = ['glass', 'ibad', 'caladan', 'harkonnen'];

const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const label = (props = {}) => new St.Label({y_align: Clutter.ActorAlign.CENTER, ...props});
const icon = (name, size = 16) => new St.Icon({icon_name: name, icon_size: size});
const row = (children, style_class = 'di-row') => {
    const box = new St.BoxLayout({style_class, x_align: Clutter.ActorAlign.CENTER});
    children.forEach(c => box.add_child(c));
    return box;
};
const button = (child, name, onClick, style_class = 'di-button') => {
    const b = new St.Button({style_class, child, accessible_name: name, can_focus: true});
    b.connect('clicked', onClick);
    return b;
};

export default class DynamicIslandExtension extends Extension {
    enable() {
        this._alive = true;
        this._moveClock();
        this._settings = this.getSettings();
        this._expanded = false;
        this._wasExpanded = false;
        this._alert = null;
        this._timer = null; // {start} stopwatch, {end} hitung mundur
        this._players = new Map();
        this._ids = {};
        this._quoteIndex = 0;
        this._lastTrackKey = undefined;
        this._build();
        this._watchMusic();
        this._watchBattery();
        this._watchBrightness();
        this._watchVolume();
        this._watchNotifications();
        this._extras = new Extras(this);
        this._settings.connectObject('changed', (_s, key) => {
            if (key === 'theme' || key === 'dune-fx') {
                this._duneStage?.triggerWave(key === 'dune-fx' && this._settings.get_string('dune-fx') === 'maksimal'
                    ? 'storm' : 'spice');
            }
            this._update();
        }, this);
        // event Dune otomatis supaya poni selalu hidup & heboh!
        const autoEvents = [
            ['wormsign',   'WORMSIGN! Shai-Hulud mendekat!',   'wormsign'],
            ['harvester',  'Spice Harvester beroperasi!',        'spice'],
            ['heighliner', 'Heighliner membuka lipatan ruang', 'warp'],
            ['thopter',    'Skuadron Ornithopter melintas',    'sandwave'],
            ['storm',      'Peringatan Badai Coriolis!',       'storm'],
            ['shield',     'Perisai Holtzman aktif!',          'shield'],
            ['gomjabbar',  'Ujian Gom Jabbar — tetap tenang!', 'spice'],
            ['moons',      'Bulan Kembar Arrakis bersinar',    'sandwave'],
        ];
        let autoIdx = 0;
        let autoSec = 0;
        this._ids.autoEvent = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            if (!this._alive)
                return GLib.SOURCE_REMOVE;
            if (!this._settings.get_boolean('auto-events') || this._expanded || this._alert)
                return GLib.SOURCE_CONTINUE;
            const fx = this._settings.get_string('dune-fx');
            const interval = fx === 'maksimal' ? 14 : (fx === 'heboh' ? 28 : 55);
            autoSec++;
            if (autoSec >= interval) {
                autoSec = 0;
                const [scene, text, wave] = autoEvents[autoIdx];
                autoIdx = (autoIdx + 1) % autoEvents.length;
                this._show('weather-clear-symbolic', text, 4, undefined, scene === 'storm', scene,
                    wave === 'storm' ? 'storm' : (wave === 'warp' || wave === 'shield' ? 'water' : 'spice'));
            }
            return GLib.SOURCE_CONTINUE;
        });
        // cek ulang tiap jendela aktif ganti, dimaksimalkan, atau selesai digeser
        global.display.connectObject('notify::focus-window', () => this._update(),
            'grab-op-end', () => this._update(), this);
        global.window_manager.connectObject('size-changed', () => this._update(), this);
        // tiap ~9 detik: Shai-Hulud, Muad'Dib, dan Ornithopter bergantian muncul
        let tick = 10;
        this._peeking = false;
        this._peekKind = 0;
        this._ids.peek = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 420, () => {
            if (!this._alive)
                return GLib.SOURCE_REMOVE;
            const every = this._settings.get_int('peek-seconds');
            const period = every ? Math.max(Math.round(every / 0.42), 12) : 0;
            tick = period ? (tick + 1) % period : 10;
            const peeking = tick < 10;
            if (peeking) {
                const sets = [this._peekWormIcons, this._peekMouseIcons, this._peekThopterIcons];
                const set = sets[this._peekKind];
                this._pet.gicon = set[tick % set.length];
            }
            if (peeking !== this._peeking) {
                this._peeking = peeking;
                if (peeking)
                    this._animatePetPeek();
                else
                    this._peekKind = (this._peekKind + 1) % 3;
                this._update();
            }
            return GLib.SOURCE_CONTINUE;
        });
        this._update(0);

        this._pill.set_pivot_point(0.5, 0.5);
        this._pill.set_scale(0, 0);
        this._pill.ease({scale_x: 1, scale_y: 1, duration: 560, mode: Clutter.AnimationMode.EASE_OUT_BACK});
        this._spiceBurst('spice', 22);
        this._duneStage?.triggerWave('wormsign');
    }

    _moveClock() {
        const right = Main.panel._rightBox;
        this._clock = Main.panel.statusArea.dateMenu.container;
        this._clockParent = this._clock.get_parent();
        if (!this._clockParent)
            return;
        this._clockIndex = this._clockParent.get_children().indexOf(this._clock);
        this._clockParent.remove_child(this._clock);
        right.insert_child_at_index(this._clock, Math.max(right.get_n_children() - 1, 0));
    }

    _build() {
        this._svg = name => new Gio.FileIcon({file: this.dir.get_child(`${name}.svg`)});

        // lapisan pantulan kaca gelembung (di belakang isi, tidak menangkap klik)
        this._glassRim = new St.Widget({style_class: 'di-glass-rim', x_expand: true, y_expand: true, reactive: false});
        this._glassSheen = new St.Widget({
            style_class: 'di-glass-sheen',
            x_expand: true,
            y_align: Clutter.ActorAlign.START,
            reactive: false,
        });
        this._glassCaustic = new St.Widget({
            style_class: 'di-glass-caustic',
            x_expand: true,
            y_align: Clutter.ActorAlign.END,
            reactive: false,
        });

        // aksen poni iPhone saat idle (lensa kaca + titik status tema)
        this._lens = new St.Widget({style_class: 'di-lens', y_align: Clutter.ActorAlign.CENTER});
        this._statusDot = new St.Widget({style_class: 'di-status-dot', y_align: Clutter.ActorAlign.CENTER});
        this._idleDots = row([this._lens, this._statusDot], 'di-idle-dots');

        // tampilan kecil: adegan pixel art Dune, pet idle, ikon, teks, track, gelombang 6 bar
        this._icon = icon('audio-x-generic-symbolic', 16);
        this._text = label();
        this._bars = Array.from({length: 6}, (_, i) => new St.Widget({
            style_class: i === 2 || i === 3 ? 'di-bar di-bar-ibad' : 'di-bar',
            y_align: Clutter.ActorAlign.CENTER,
        }));
        this._wave = row(this._bars);
        this._track = new St.Widget({style_class: 'di-track', y_align: Clutter.ActorAlign.CENTER});
        this._fill = new St.Widget({style_class: 'di-fill'});
        this._track.add_child(this._fill);

        this._pet = icon('', 30);
        this._peekWormIcons = Array.from({length: 10}, (_, i) => this._svg(`peek-${i}`));
        this._peekMouseIcons = Array.from({length: 10}, (_, i) => this._svg(`muaddib-${i}`));
        this._peekThopterIcons = Array.from({length: 6}, (_, i) => this._svg(`thopter-${i}`));
        this._pet.gicon = this._peekWormIcons[0];

        // adegan pixel art Dune (24x24 crisp pixel art dirender di 58px)
        this._art = icon('', 58);
        this._scene = new St.Widget({layout_manager: new Clutter.BinLayout(), style_class: 'di-scene'});
        this._scene.add_child(this._art);
        this._sceneName = null;
        this._compact = row([this._idleDots, this._scene, this._pet, this._icon, this._text, this._track, this._wave]);

        // tampilan besar: wadah poni awal bergaya gelembung kaca iPhone + tombol asli
        this._cover = icon('audio-x-generic-symbolic', 44);
        const coverFrame = new St.Bin({style_class: 'di-cover-frame', child: this._cover, y_align: Clutter.ActorAlign.CENTER});
        this._title = label({style_class: 'di-title'});
        this._artist = label({style_class: 'di-dim'});
        const names = new St.BoxLayout({vertical: true, y_align: Clutter.ActorAlign.CENTER, x_expand: true});
        names.add_child(this._title);
        names.add_child(this._artist);
        this._playIcon = icon('media-playback-start-symbolic', 20);
        this._music = new St.BoxLayout({vertical: true, style_class: 'di-glass-card'});
        this._music.add_child(row([coverFrame, names]));
        this._music.add_child(row([
            button(icon('media-skip-backward-symbolic', 18), 'Sebelumnya',
                () => this._player()?.PreviousAsync(), 'di-bubble-icon-btn'),
            button(this._playIcon, 'Putar atau jeda',
                () => this._player()?.PlayPauseAsync(), 'di-bubble-play'),
            button(icon('media-skip-forward-symbolic', 18), 'Berikutnya',
                () => this._player()?.NextAsync(), 'di-bubble-icon-btn'),
        ]));
        this._now = label({style_class: 'di-timer-big', x_align: Clutter.ActorAlign.CENTER});
        this._timers = row([
            button(label({text: '+1 mnt'}), 'Timer 1 menit', () => {
                this._addTime(60);
                this._show('alarm-symbolic', 'Thumper +1 mnt', 2, undefined, false, 'thumper', 'sand');
            }),
            button(label({text: '+5 mnt'}), 'Timer 5 menit', () => {
                this._addTime(300);
                this._show('alarm-symbolic', 'Thumper +5 mnt', 2, undefined, false, 'thumper', 'sand');
            }),
            button(label({text: 'Stopwatch'}), 'Mulai stopwatch', () => this._startTimer({start: this._seconds()})),
            button(label({text: 'Stop'}), 'Hentikan timer', () => this._startTimer(null)),
        ]);

        // kutipan Dune (dipasang rapi di tab Sietch oleh extras.js)
        this._quoteLabel = label({text: DUNE_QUOTES[0]});
        this._quoteBtn = button(this._quoteLabel, 'Ganti kutipan Dune', () => {
            this._quoteIndex = (this._quoteIndex + 1) % DUNE_QUOTES.length;
            this._quoteLabel.text = DUNE_QUOTES[this._quoteIndex];
            this._spiceBurst('spice', 12);
        }, 'di-quote');

        this._big = new St.BoxLayout({
            vertical: true,
            style_class: 'di-big-pad',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.START,
        });
        this._date = label({style_class: 'di-mini', x_align: Clutter.ActorAlign.CENTER});
        this._history = new St.BoxLayout({vertical: true, style_class: 'di-history'});
        [this._date, this._music, this._now, this._timers, this._quoteBtn, this._history].forEach(c => this._big.add_child(c));

        const stack = this._stack = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            x_expand: true,
            y_expand: true,
        });
        this._duneStage = new DuneStage(this);
        stack.add_child(this._duneStage.actor);
        stack.add_child(this._glassRim);
        stack.add_child(this._glassSheen);
        stack.add_child(this._glassCaustic);
        stack.add_child(this._compact);
        stack.add_child(this._big);
        this._compact.y_align = Clutter.ActorAlign.CENTER;

        this._pill = new St.Button({
            style_class: 'dynamic-island',
            accessible_name: 'Dynamic Island',
            child: stack,
            clip_to_allocation: true,
            track_hover: true,
            can_focus: true,
        });
        this._pill.connect('notify::hover', () => {
            this._clear('leave');
            if (this._pill.hover) {
                this._update();
                return;
            }
            this._ids.leave = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 350, () => {
                this._ids.leave = 0;
                if (!this._alive)
                    return GLib.SOURCE_REMOVE;
                this._expanded = false;
                this._update();
                return GLib.SOURCE_REMOVE;
            });
        });
        this._pill.connect('clicked', () => {
            if (!this._expanded && this._alert?.notification) {
                this._open(this._alert.notification);
                return;
            }
            this._expanded = !this._expanded;
            if (this._expanded) {
                this._fillHistory();
                this._spiceBurst('spice', 16);
                this._duneStage?.triggerWave('sandwave');
            } else {
                this._duneStage?.triggerWave('thumper');
            }
            this._update();
        });
        this._pill.connect('scroll-event', (_actor, event) => {
            if (this._expanded || !this._sink || !this._mixer)
                return Clutter.EVENT_PROPAGATE;
            const dir = event.get_scroll_direction();
            let delta = 0;
            if (dir === Clutter.ScrollDirection.UP)
                delta = 1;
            else if (dir === Clutter.ScrollDirection.DOWN)
                delta = -1;
            else if (dir === Clutter.ScrollDirection.SMOOTH)
                delta = -Math.sign(event.get_scroll_delta()[1]);
            if (!delta)
                return Clutter.EVENT_PROPAGATE;
            const max = this._mixer.get_vol_max_norm();
            const step = Math.round(max * 0.05);
            this._sink.volume = Math.max(0, Math.min(max, this._sink.volume + delta * step));
            this._sink.push_volume();
            return Clutter.EVENT_STOP;
        });
        // gelembung kaca kedua: muncul kalau musik dan timer jalan bersamaan
        this._bubble = new St.Label({style_class: 'dynamic-island di-bubble', visible: false});

        Main.layoutManager.addTopChrome(this._pill, {trackFullscreen: true});
        Main.layoutManager.addTopChrome(this._bubble, {trackFullscreen: true});
        Main.layoutManager.connectObject('monitors-changed', () => this._update(0), this);
    }

    _animatePetPeek() {
        this._pet.remove_all_transitions();
        if (this._peekKind === 2) {
            this._pet.translation_y = 0;
            this._pet.translation_x = -14;
            this._pet.opacity = 0;
            this._pet.ease({
                translation_x: 14,
                opacity: 255,
                duration: 3800,
                mode: Clutter.AnimationMode.EASE_IN_OUT_SINE,
            });
        } else {
            this._pet.translation_x = 0;
            this._pet.translation_y = 10;
            this._pet.opacity = 0;
            this._pet.ease({
                translation_y: 0,
                opacity: 255,
                duration: 360,
                mode: Clutter.AnimationMode.EASE_OUT_BACK,
            });
        }
        this._spiceBurst('sand', 5);
    }

    _playSound(name) {
        if (this._settings?.get_boolean('sounds'))
            global.display.get_sound_player().play_from_theme(name, 'Dynamic Island Dune', null);
    }

    _player() {
        const all = [...this._players.values()];
        return all.find(p => p.PlaybackStatus === 'Playing') ?? all.at(-1);
    }

    _applyTheme() {
        const raw = this._settings.get_string('theme');
        const active = raw === 'hitam' ? 'harkonnen' : raw;
        for (const actor of [this._pill, this._bubble]) {
            for (const cls of THEME_CLASSES)
                actor[cls === active ? 'add_style_class_name' : 'remove_style_class_name'](cls);
        }
    }

    _update(duration = 560) {
        if (!this._alive || !this._pill)
            return;
        const player = this._player();
        const playing = player?.PlaybackStatus === 'Playing';
        const time = this._timer && clock(this._timer.end
            ? Math.max(this._timer.end - this._seconds(), 0)
            : this._seconds() - this._timer.start);

        if (player) {
            const meta = player.Metadata ?? {};
            const get = key => meta[key]?.deepUnpack();
            const title = get('xesam:title') || 'Tanpa judul';
            const artist = [get('xesam:artist') ?? []].flat().join(', ');
            this._title.text = title;
            this._artist.text = artist;
            const art = get('mpris:artUrl');
            const gicon = art ? new Gio.FileIcon({file: Gio.File.new_for_uri(art)})
                : new Gio.ThemedIcon({name: 'audio-x-generic-symbolic'});
            this._cover.gicon = gicon;
            this._playIcon.icon_name = playing ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';

            const trackKey = `${title}|${artist}`;
            if (this._lastTrackKey === undefined) {
                this._lastTrackKey = trackKey;
            } else if (playing && title !== 'Tanpa judul' && trackKey !== this._lastTrackKey) {
                this._lastTrackKey = trackKey;
                this._show('audio-x-generic-symbolic', artist ? `${title} — ${artist}` : title,
                    3, undefined, false, 'ride', 'spice');
            } else {
                this._lastTrackKey = trackKey;
            }
        }

        let size;
        if (this._expanded) {
            this._music.visible = !!player;
            this._date.text = GLib.DateTime.new_now_local().format('%a, %d %b • %H:%M');
            this._now.visible = !!time;
            this._now.text = time ?? '';
            const px = St.ThemeContext.get_for_stage(global.stage).scale_factor;
            this._big.visible = true;
            this._extras?.refresh();
            size = [420, Math.ceil(this._big.get_preferred_height(-1)[1] / px) + 6];
        } else if (this._alert) {
            const hasLevel = this._alert.level !== undefined;
            size = [hasLevel ? 316 : 356, this._alert.art ? 72 : 36];
            this._icon.icon_name = this._alert.icon;
            this._text.text = this._alert.text;
        } else if (playing) {
            size = [215, 30];
            this._icon.icon_name = 'audio-x-generic-symbolic';
            this._text.text = '';
        } else if (time) {
            size = [140, 30];
            this._icon.icon_name = 'alarm-symbolic';
            this._text.text = time;
        } else {
            size = this._peeking ? [290, 38] : [132, 28];
        }
        if (!this._expanded && this._pill.hover)
            size = [size[0] + 24, size[1] + 4];

        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const monitor = Main.layoutManager.primaryMonitor;
        const win = global.display.focus_window;
        const tucked = !this._expanded && !this._alert && !this._pill.hover &&
            win?.get_monitor() === Main.layoutManager.primaryIndex &&
            win.get_frame_rect().y < monitor.y + 30 * scale;
        const showPet = this._peeking && !this._alert && !playing && !time;
        const isIdle = !this._expanded && !tucked && !showPet && !this._alert && !playing && !time;
        if (tucked)
            size = showPet ? [124, 22] : [92, 5];

        if (this._expanded && !this._wasExpanded) {
            this._big.opacity = 0;
            this._big.translation_y = -6;
            this._big.ease({
                opacity: 255,
                translation_y: 0,
                duration: 240,
                mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
            });
        }
        this._wasExpanded = this._expanded;

        const prefZoom = this._settings.get_int('size') / 100;
        const zoom = this._expanded || tucked ? 1 : (this._alert?.art ? Math.max(prefZoom, 1) : prefZoom);
        const [width, height] = size.map(v => Math.max(Math.round(v * zoom * scale), 4 * scale));
        const showGlassLayers = !(tucked && !showPet) && height >= 12 * scale;
        for (const layer of [this._glassRim, this._glassSheen, this._glassCaustic]) {
            layer.visible = showGlassLayers;
            layer[this._expanded ? 'add_style_class_name' : 'remove_style_class_name']('expanded');
        }

        const compactFits = height >= 16 * scale;
        this._big.visible = this._expanded;
        this._compact.visible = !this._expanded && (!tucked || showPet) && compactFits;
        this._idleDots.visible = isIdle && prefZoom >= 0.65;
        this._pet.visible = showPet && compactFits;
        this._pet.icon_size = tucked ? 18 : (prefZoom < 0.9 ? Math.max(Math.round(30 * prefZoom), 12) : 30);
        this._icon.visible = !isIdle && !showPet && !this._alert?.art && compactFits;
        this._text.visible = !isIdle && !showPet && !!this._text.text && compactFits;
        this._track.visible = this._alert?.level !== undefined && compactFits;
        if (this._track.visible) {
            this._fill.ease({
                width: Math.min(this._alert.level, 100) * 0.9 * scale,
                height: 6 * scale,
                duration: 280,
                mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
            });
        }
        this._pill[this._alert?.low ? 'add_style_class_name' : 'remove_style_class_name']('low');
        const spiceGlow = ['trance', 'crysknife', 'wormsign', 'harvester', 'heighliner', 'gomjabbar', 'shield']
            .includes(this._alert?.art);
        this._pill[spiceGlow ? 'add_style_class_name' : 'remove_style_class_name']('spice-glow');
        this._sway(playing && this._expanded);
        this._play(tucked || this._expanded || !compactFits ? null : this._alert?.art ?? null);
        this._wave.visible = !this._alert && playing && compactFits;
        this._pill[this._expanded ? 'add_style_class_name' : 'remove_style_class_name']('expanded');
        this._bubble[this._expanded ? 'add_style_class_name' : 'remove_style_class_name']('expanded');
        this._setWave(playing && compactFits);
        this._setThumperPulse(!!time && !this._expanded && !this._alert && !tucked);

        this._applyTheme();
        const x = Math.round(monitor.x + (monitor.width - width) / 2);
        const y = monitor.y;
        this._pill.ease({
            x, y, width, height, duration,
            mode: this._pill.hover ? Clutter.AnimationMode.EASE_OUT_CUBIC : Clutter.AnimationMode.EASE_OUT_BACK,
        });

        this._bubble.visible = !tucked && !this._expanded && !this._alert && playing && !!time;
        this._bubble.text = time ?? '';
        this._bubble.set_position(x + width + 6 * scale, y);
        this._extras?.place(x, y, width, scale);
        this._duneStage?.sync({
            theme: this._settings.get_string('theme') === 'hitam' ? 'harkonnen' : this._settings.get_string('theme'),
            fxMode: this._settings.get_string('dune-fx'),
            expanded: this._expanded,
            tucked,
            playing,
            storming: !!this._alert?.low || this._alert?.art === 'storm',
            scale,
        });
        this._duneStage?.placeFx(x + width / 2, y, scale);
    }

    _setWave(on) {
        if (on && !this._ids.wave) {
            this._ids.wave = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 150, () => {
                if (!this._alive)
                    return GLib.SOURCE_REMOVE;
                this._bars.forEach((b, i) => {
                    const base = i === 2 || i === 3 ? 0.45 : 0.25;
                    b.ease({scale_y: base + Math.random() * 0.75, duration: 140});
                });
                return GLib.SOURCE_CONTINUE;
            });
            this._bars.forEach(b => b.set_pivot_point(0.5, 0.5));
        } else if (!on) {
            this._clear('wave');
        }
    }

    _setThumperPulse(on) {
        if (on && !this._ids.pulse) {
            this._pill.set_pivot_point(0.5, 0.5);
            this._ids.pulse = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1800, () => {
                if (!this._alive || !this._pill)
                    return GLib.SOURCE_REMOVE;
                this._pill.ease({
                    scale_x: 1.03,
                    scale_y: 1.05,
                    duration: 160,
                    mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
                    onComplete: () => {
                        if (this._alive && this._pill && this._ids.pulse) {
                            this._pill.ease({
                                scale_x: 1,
                                scale_y: 1,
                                duration: 240,
                                mode: Clutter.AnimationMode.EASE_IN_OUT_SINE,
                            });
                        }
                    },
                });
                return GLib.SOURCE_CONTINUE;
            });
        } else if (!on) {
            this._clear('pulse');
            this._pill?.set_scale(1, 1);
        }
    }

    _clear(name) {
        if (this._ids[name])
            GLib.source_remove(this._ids[name]);
        this._ids[name] = 0;
    }

    _sway(on) {
        if (on === this._swaying)
            return;
        this._swaying = on;
        this._cover.remove_all_transitions();
        this._cover.set_pivot_point(0.5, 0.5);
        this._cover.rotation_angle_z = on ? -6 : 0;
        if (on) {
            this._cover.ease({
                rotation_angle_z: 6,
                duration: 1400,
                repeatCount: -1,
                autoReverse: true,
                mode: Clutter.AnimationMode.EASE_IN_OUT_SINE,
            });
        }
    }

    _fillHistory() {
        this._history.destroy_all_children();
        const items = Main.messageTray.getSources().flatMap(s => s.notifications)
            .sort((a, b) => (b.datetime?.to_unix() ?? 0) - (a.datetime?.to_unix() ?? 0))
            .slice(0, 4);
        for (const n of items) {
            const text = `${n.datetime?.format('%H:%M') ?? ''}  ${n.title}: ${n.body ?? ''}`.replace(/\s+/g, ' ').trim();
            const item = button(label({text}), text, () => this._open(n));
            item.add_style_class_name('di-notif');
            this._history.add_child(item);
        }
        if (!items.length)
            this._history.add_child(label({text: 'Belum ada pesan Sietch', style_class: 'di-dim'}));
    }

    _open(notification) {
        this._expanded = false;
        this._alert = null;
        this._clear('alert');
        if (Main.messageTray.getSources().some(s => s.notifications.includes(notification)))
            notification.activate();
        this._update();
    }

    // animasi pixel Dune: ganti frame + transisi masuk halus
    _play(name) {
        this._scene.visible = !!name;
        if (name === this._sceneName)
            return;
        this._sceneName = name;
        this._clear('frame');
        if (!name || !SCENES[name])
            return;
        const [count, ms, loop] = SCENES[name];
        const frames = Array.from({length: count}, (_, i) => this._svg(`${name}-${i}`));
        let i = 0;
        this._art.gicon = frames[0];
        this._scene.set_pivot_point(0.5, 0.5);
        this._scene.set_scale(0.7, 0.7);
        this._scene.opacity = 0;
        this._scene.ease({
            scale_x: 1,
            scale_y: 1,
            opacity: 255,
            duration: 360,
            mode: Clutter.AnimationMode.EASE_OUT_BACK,
        });
        this._ids.frame = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            if (!this._alive)
                return GLib.SOURCE_REMOVE;
            i = loop ? (i + 1) % count : Math.min(i + 1, count - 1);
            this._art.gicon = frames[i];
            return GLib.SOURCE_CONTINUE;
        });
    }

    _spiceBurst(kind = 'sand', count = 16) {
        if (!this._alive || !this._settings?.get_boolean('particles'))
            return;
        for (let i = 0; i < count; i++) {
            let cls = 'di-grain';
            if (kind === 'spice')
                cls = i % 5 === 0 ? 'di-ibad-spark' : 'di-spice';
            else if (kind === 'storm')
                cls = i % 3 === 0 ? 'di-storm-streak' : 'di-spice';
            else if (kind === 'water')
                cls = 'di-water-drop';

            const grain = new St.Widget({
                style_class: cls,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                reactive: false,
            });
            this._stack.add_child(grain);
            const spreadX = kind === 'storm' ? 320 : 280;
            const startX = (Math.random() - 0.5) * spreadX;
            const startY = kind === 'spice' ? 18 : -20;
            const endX = startX + (kind === 'storm' ? 85 : (Math.random() - 0.25) * 45);
            const endY = kind === 'spice' ? -24 : 24;
            grain.translation_x = startX;
            grain.translation_y = startY;
            grain.ease({
                translation_x: endX,
                translation_y: endY,
                opacity: 0,
                duration: (kind === 'storm' ? 450 : 700) + Math.random() * 650,
                mode: Clutter.AnimationMode.EASE_IN_QUAD,
                onComplete: () => {
                    if (this._alive)
                        grain.destroy();
                },
            });
        }
    }

    _show(iconName, text, seconds = 3, level = undefined, low = false, art = undefined, burst = 'sand') {
        if (!this._alive)
            return;
        const fresh = this._alert?.icon !== iconName || this._alert?.art !== art;
        this._clear('alert');
        this._alert = {icon: iconName, text, level, low, art};
        if (fresh) {
            this._spiceBurst(low ? 'storm' : burst, low ? 26 : 18);
            if (this._duneStage) {
                const waveMap = {
                    storm: 'storm',
                    wormsign: 'wormsign',
                    peek: 'wormsign',
                    ride: 'wormsign',
                    thumper: 'thumper',
                    shield: 'shield',
                    heighliner: 'warp',
                    trance: 'spice',
                    harvester: 'spice',
                    gomjabbar: 'spice',
                    crysknife: 'spice',
                    stillsuit: 'water',
                    thopter: 'sandwave',
                    moons: 'sandwave',
                };
                this._duneStage.triggerWave(low ? 'storm' : (waveMap[art] ?? 'sandwave'));
            }
            this._icon.set_pivot_point(0.5, 0.5);
            this._icon.set_scale(1.8, 1.8);
            this._icon.ease({scale_x: 1, scale_y: 1, duration: 550, mode: Clutter.AnimationMode.EASE_OUT_BOUNCE});
            this._text.translation_x = 32;
            this._text.opacity = 0;
            this._text.ease({
                translation_x: 0,
                opacity: 255,
                duration: 420,
                mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
            });
        }
        this._ids.alert = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            this._ids.alert = 0;
            if (!this._alive)
                return GLib.SOURCE_REMOVE;
            this._alert = null;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
        this._update();
    }

    _seconds() {
        return Math.floor(GLib.get_real_time() / 1e6);
    }

    _addTime(seconds) {
        const end = Math.max(this._timer?.end ?? 0, this._seconds()) + seconds;
        this._startTimer({end});
    }

    _startTimer(timer) {
        this._clear('timer');
        this._timer = timer;
        if (timer) {
            this._ids.timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
                if (!this._alive)
                    return GLib.SOURCE_REMOVE;
                if (this._timer.end && this._seconds() >= this._timer.end) {
                    this._ids.timer = 0;
                    const done = this._timer;
                    this._timer = null;
                    this._playSound('complete');
                    if (!this._extras?.timerDone(done))
                        this._show('alarm-symbolic', 'Shai-Hulud telah tiba!', 6, undefined, false, 'thumper', 'spice');
                    return GLib.SOURCE_REMOVE;
                }
                this._update();
                return GLib.SOURCE_CONTINUE;
            });
        }
        this._update();
    }

    _watchMusic() {
        const players = this._players;
        const add = name => new PlayerProxy(Gio.DBus.session, name, '/org/mpris/MediaPlayer2', (proxy, error) => {
            if (error || !this._alive || this._players !== players)
                return;
            players.set(name, proxy);
            proxy.connectObject('g-properties-changed', () => this._update(), this);
            this._update();
        });
        this._nameSignal = Gio.DBus.session.signal_subscribe('org.freedesktop.DBus', 'org.freedesktop.DBus',
            'NameOwnerChanged', '/org/freedesktop/DBus', MPRIS.slice(0, -1), Gio.DBusSignalFlags.MATCH_ARG0_NAMESPACE,
            (...args) => {
                if (!this._alive)
                    return;
                const [name, , owner] = args[5].deepUnpack();
                players.get(name)?.disconnectObject(this);
                players.delete(name);
                if (owner)
                    add(name);
                this._update();
            });
        Gio.DBus.session.call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames',
            null, null, Gio.DBusCallFlags.NONE, -1, null, (bus, result) => {
                try {
                    const [names] = bus.call_finish(result).deepUnpack();
                    if (this._alive && this._players === players)
                        names.filter(n => n.startsWith(MPRIS)).forEach(add);
                } catch {
                    // abaikan bila DBus belum siap
                }
            });
    }

    _watchBattery() {
        let state, level;
        this._battery = new BatteryProxy(Gio.DBus.system, 'org.freedesktop.UPower',
            '/org/freedesktop/UPower/devices/DisplayDevice', (proxy, error) => {
                if (error || !this._alive || !this._pill)
                    return;
                [state, level] = [proxy.State, proxy.Percentage];
                proxy.connectObject('g-properties-changed', () => {
                    const [s, p] = [proxy.State, Math.round(proxy.Percentage)];
                    if (s === CHARGING && state !== CHARGING)
                        this._show('battery-good-charging-symbolic', `Spice mengalir • ${p}%`, 5, p, false, 'trance', 'spice');
                    else if (s === DISCHARGING && state !== DISCHARGING)
                        this._show('battery-good-symbolic', `Mode Stillsuit • ${p}%`, 4, p, p <= LOW, 'stillsuit', 'water');
                    else if (s === DISCHARGING && p <= LOW && level > LOW)
                        this._show('battery-caution-symbolic', `Badai Coriolis • ${p}%`, 6, p, true, 'storm', 'storm');
                    [state, level] = [s, p];
                }, this);
            });
    }

    _watchBrightness() {
        this._screen = new ScreenProxy(Gio.DBus.session, 'org.gnome.SettingsDaemon.Power',
            '/org/gnome/SettingsDaemon/Power', (proxy, error) => {
                if (error || !this._alive || !this._pill)
                    return;
                proxy.connectObject('g-properties-changed', () => {
                    if (proxy.Brightness >= 0)
                        this._show('display-brightness-symbolic', `Surya Arrakis • ${proxy.Brightness}%`,
                            2, proxy.Brightness, false, 'moons', 'sand');
                }, this);
            });
    }

    _watchVolume() {
        this._mixer = getMixerControl();
        const watch = () => {
            this._sink?.disconnectObject(this);
            this._sink = this._mixer.get_default_sink();
            const show = () => {
                const percent = Math.round(100 * this._sink.volume / this._mixer.get_vol_max_norm());
                const muted = this._sink.is_muted;
                this._show(
                    muted ? 'audio-volume-muted-symbolic' : 'audio-volume-high-symbolic',
                    muted ? 'Berjalan tanpa irama...' : `${percent}%`,
                    muted ? 3 : 2,
                    muted ? 0 : percent,
                    false,
                    muted ? 'hush' : 'ride',
                    muted ? 'sand' : 'spice'
                );
            };
            this._sink?.connectObject('notify::volume', show, 'notify::is-muted', show, this);
        };
        this._mixer.connectObject('default-sink-changed', () => {
            watch();
            if (this._sink)
                this._show('audio-headphones-symbolic', this._sink.description, 3, undefined, false, 'thopter', 'sand');
        }, this);
        watch();
    }

    _watchNotifications() {
        const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        const watch = source => source.connectObject('notification-added', (_s, n) => {
            if (!this._alive)
                return;
            if (this._expanded)
                this._fillHistory();
            if (settings.get_boolean('show-banners')) {
                this._show('preferences-system-notifications-symbolic',
                    `${n.title}: ${n.body ?? ''}`.replace(/\s+/g, ' '), 5, undefined, false, 'crysknife', 'spice');
                if (this._alert)
                    this._alert.notification = n;
            }
            this._update();
        }, this);
        Main.messageTray.getSources().forEach(watch);
        Main.messageTray.connectObject('source-added', (_t, source) => watch(source), this);
    }

    disable() {
        this._alive = false;
        this._duneStage?.destroy();
        this._duneStage = null;
        this._extras?.destroy();
        this._extras = null;
        this._settings?.disconnectObject(this);
        this._settings = null;
        ['wave', 'alert', 'timer', 'leave', 'peek', 'frame', 'pulse', 'autoEvent'].forEach(n => this._clear(n));
        if (this._nameSignal)
            Gio.DBus.session.signal_unsubscribe(this._nameSignal);
        this._nameSignal = 0;
        [...this._players.values(), this._battery, this._screen, this._sink, this._mixer,
            ...Main.messageTray.getSources(), Main.messageTray, Main.layoutManager,
            global.display, global.window_manager]
            .forEach(o => o?.disconnectObject(this));
        this._players = this._battery = this._screen = this._sink = this._mixer = null;

        for (const actor of [this._pill, this._bubble]) {
            if (actor) {
                Main.layoutManager.removeChrome(actor);
                actor.destroy();
            }
        }
        this._pill = this._bubble = null;

        if (this._clock && this._clockParent) {
            this._clock.get_parent()?.remove_child(this._clock);
            this._clockParent.insert_child_at_index(this._clock, this._clockIndex);
        }
        this._clock = this._clockParent = null;
    }
}
