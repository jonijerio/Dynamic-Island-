import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class DynamicIslandPrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({title: 'Arrakis', icon_name: 'weather-clear-symbolic'});
        const group = new Adw.PreferencesGroup({
            title: 'Tampilan Gelembung Kaca & Dune',
            description: 'Pilih tema Liquid Glass ala iPhone atau nuansa planet Dune',
        });
        page.add(group);
        window.add(page);

        const themes = ['gurun', 'glass', 'ibad', 'caladan', 'harkonnen'];
        const labels = [
            'Arrakis Glass (Gurun Spice)',
            'Liquid Glass (iPhone Bening)',
            'Eyes of Ibad Glass (Biru Melange)',
            'Caladan Glass (Atreides)',
            'Giedi Prime Glass (Obsidian Harkonnen)',
        ];
        const current = settings.get_string('theme');
        const normalized = current === 'hitam' ? 'harkonnen' : current;
        const theme = new Adw.ComboRow({title: 'Tema Gelembung Kaca', model: Gtk.StringList.new(labels)});
        theme.selected = Math.max(themes.indexOf(normalized), 0);
        theme.connect('notify::selected', () => settings.set_string('theme', themes[theme.selected]));
        group.add(theme);

        const fxModes = ['biasa', 'heboh', 'maksimal'];
        const fxLabels = [
            'Biasa (gelombang pasir halus)',
            'Heboh (gelombang, cacing, badai & ornithopter)',
            'Maksimal (badai spice & animasi non-stop!)',
        ];
        const fxRow = new Adw.ComboRow({title: 'Intensitas Animasi Dune', model: Gtk.StringList.new(fxLabels)});
        fxRow.selected = Math.max(fxModes.indexOf(settings.get_string('dune-fx')), 1);
        fxRow.connect('notify::selected', () => settings.set_string('dune-fx', fxModes[fxRow.selected]));
        group.add(fxRow);

        for (const [key, title, lower, upper, step] of [
            ['size', 'Ukuran poni (%)', 15, 140, 5],
            ['peek-seconds', 'Animasi idle tiap (detik, 0 = mati)', 0, 120, 1],
            ['water-minutes', 'Pengingat minum air Stillsuit (menit, 0 = mati)', 0, 180, 5],
        ]) {
            const row = new Adw.SpinRow({
                title,
                adjustment: new Gtk.Adjustment({lower, upper, step_increment: step}),
            });
            settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
            group.add(row);
        }

        const animGroup = new Adw.PreferencesGroup({title: 'Efek Heboh, Cuaca & Lore Dune'});
        page.add(animGroup);

        for (const [key, title, subtitle] of [
            ['auto-events', 'Event Dune Otomatis', 'Munculkan badai Coriolis, skuadron Ornithopter, Wormsign & Heighliner berkala'],
            ['particles', 'Partikel & Badai Meluap Keluar Poni', 'Ledakan pasir, Spice Melange, kilat Coriolis & cincin Thumper meluap ke layar atas'],
            ['quotes', 'Kutipan Litani & Dune', 'Tampilkan kutipan ikonik Dune di tab Sietch'],
            ['weather', 'Cuaca Lokal Gaya Arrakis', 'Ambil suhu & kondisi cuaca lokal untuk ditampilkan di Beranda & Sietch'],
            ['sounds', 'Efek Suara Dune', 'Putar suara halus saat Thumper, pengingat air, atau peringatan muncul'],
        ]) {
            const row = new Adw.SwitchRow({title, subtitle});
            settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
            animGroup.add(row);
        }
    }
}
