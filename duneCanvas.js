import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const PALETTES = {
    gurun: {
        sun: [1.0, 0.72, 0.20],
        moon2: [0.55, 0.90, 1.0],
        duneBack: [0.36, 0.19, 0.06, 0.50],
        duneMid: [0.62, 0.34, 0.11, 0.62],
        duneFront: [0.85, 0.52, 0.18, 0.68],
        crest: [1.0, 0.87, 0.55, 0.88],
        spice: [1.0, 0.74, 0.10],
        ibad: [0.42, 0.95, 1.0],
        wind: [1.0, 0.84, 0.52],
        storm: [0.95, 0.34, 0.12],
        worm: [0.16, 0.09, 0.04],
        wormRing: [0.55, 0.32, 0.13],
        eclipse: false,
    },
    glass: {
        sun: [0.86, 0.93, 1.0],
        moon2: [0.45, 0.88, 0.98],
        duneBack: [0.45, 0.52, 0.62, 0.34],
        duneMid: [0.68, 0.76, 0.86, 0.38],
        duneFront: [0.88, 0.93, 0.99, 0.42],
        crest: [1.0, 1.0, 1.0, 0.75],
        spice: [1.0, 0.96, 0.85],
        ibad: [0.55, 0.88, 1.0],
        wind: [0.95, 0.98, 1.0],
        storm: [0.95, 0.48, 0.25],
        worm: [0.18, 0.22, 0.28],
        wormRing: [0.60, 0.68, 0.78],
        eclipse: false,
    },
    ibad: {
        sun: [0.22, 0.86, 1.0],
        moon2: [1.0, 0.78, 0.25],
        duneBack: [0.02, 0.20, 0.38, 0.55],
        duneMid: [0.02, 0.38, 0.62, 0.62],
        duneFront: [0.04, 0.62, 0.82, 0.64],
        crest: [0.58, 0.98, 1.0, 0.92],
        spice: [0.35, 0.94, 1.0],
        ibad: [1.0, 0.80, 0.18],
        wind: [0.52, 0.94, 1.0],
        storm: [0.0, 0.75, 1.0],
        worm: [0.02, 0.08, 0.16],
        wormRing: [0.12, 0.48, 0.72],
        eclipse: false,
    },
    caladan: {
        sun: [0.50, 0.95, 0.86],
        moon2: [0.85, 0.95, 1.0],
        duneBack: [0.04, 0.20, 0.20, 0.55],
        duneMid: [0.08, 0.38, 0.36, 0.62],
        duneFront: [0.18, 0.62, 0.56, 0.64],
        crest: [0.70, 1.0, 0.95, 0.86],
        spice: [0.38, 0.95, 0.84],
        ibad: [0.56, 0.90, 1.0],
        wind: [0.72, 0.98, 0.92],
        storm: [0.16, 0.72, 0.72],
        worm: [0.04, 0.12, 0.12],
        wormRing: [0.22, 0.52, 0.48],
        eclipse: false,
    },
    harkonnen: {
        sun: [0.95, 0.95, 0.98],
        moon2: [1.0, 0.30, 0.22],
        duneBack: [0.14, 0.14, 0.16, 0.58],
        duneMid: [0.26, 0.26, 0.29, 0.62],
        duneFront: [0.42, 0.42, 0.46, 0.58],
        crest: [0.96, 0.96, 1.0, 0.82],
        spice: [1.0, 0.32, 0.24],
        ibad: [0.92, 0.92, 0.96],
        wind: [0.86, 0.86, 0.90],
        storm: [1.0, 0.24, 0.18],
        worm: [0.04, 0.04, 0.05],
        wormRing: [0.36, 0.36, 0.40],
        eclipse: true,
    },
};

const FX_INTENSITY = {
    biasa:    {embers: 14, wind: 2, thopters: 1, wormEvery: 22, speed: 0.75, burstMul: 0.7},
    heboh:    {embers: 30, wind: 5, thopters: 2, wormEvery: 11, speed: 1.15, burstMul: 1.15},
    maksimal: {embers: 48, wind: 8, thopters: 3, wormEvery: 6,  speed: 1.65, burstMul: 1.6},
};

function clipRoundedRect(cr, w, h, radius) {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    cr.newPath();
    cr.arc(w - r, r, r, -Math.PI / 2, 0);
    cr.arc(w - r, h - r, r, 0, Math.PI / 2);
    cr.arc(r, h - r, r, Math.PI / 2, Math.PI);
    cr.arc(r, r, r, Math.PI, Math.PI * 1.5);
    cr.closePath();
    cr.clip();
}

export class DuneStage {
    constructor(ext) {
        this._ext = ext;
        this._alive = true;
        this._t = 0;
        this._storm = 0;      // 0..1 storm boost
        this._musicAmp = 0;   // 0..1 audio wave pulse
        this._expanded = false;
        this._tucked = false;
        this._theme = 'gurun';
        this._fxKey = 'heboh';
        this._rings = [];     // expanding Thumper shockwaves
        this._bolts = [];     // forked lightning bolts
        this._lastBolt = 0;
        this._wormForce = 0;  // 0..1 forced worm breach timer

        // Pre-seeded floating Spice & Ibad embers
        this._embers = Array.from({length: 52}, (_, i) => ({
            x: Math.random(),
            y: Math.random(),
            r: 0.8 + Math.random() * 1.9,
            vx: 0.03 + Math.random() * 0.08,
            vy: -0.04 - Math.random() * 0.08,
            phase: Math.random() * Math.PI * 2,
            isIbad: i % 6 === 0,
        }));

        // Pre-seeded ornithopters patrolling the dunes
        this._thopters = Array.from({length: 3}, (_, i) => ({
            x: i * 0.42,
            y: 0.22 + i * 0.14,
            speed: 0.10 + i * 0.035,
            size: 1.0 - i * 0.15,
            dir: i === 1 ? -1 : 1,
        }));

        this.actor = new St.DrawingArea({
            x_expand: true,
            y_expand: true,
            reactive: false,
            style_class: 'di-dune-canvas',
        });
        this.actor.connect('repaint', area => this._draw(area));

        // Desktop-overflow FX overlay (non-blocking: affectsInputRegion: false)
        this._fxWidth = 760;
        this._fxHeight = 200;
        this._fxLayer = new St.Widget({
            reactive: false,
            can_focus: false,
            clip_to_allocation: false,
            width: this._fxWidth,
            height: this._fxHeight,
        });
        Main.layoutManager.addTopChrome(this._fxLayer, {
            affectsInputRegion: false,
            trackFullscreen: true,
        });

        this._tickId = 0;
        this._tickMs = 0;
        this._schedule(90);
    }

    _schedule(ms) {
        if (!this._alive || this._tickMs === ms)
            return;
        if (this._tickId)
            GLib.source_remove(this._tickId);
        this._tickMs = ms;
        this._tickId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            if (!this._alive)
                return GLib.SOURCE_REMOVE;
            this._step(ms / 1000);
            return GLib.SOURCE_CONTINUE;
        });
    }

    sync({theme, fxMode, expanded, tucked, playing, storming, scale}) {
        this._theme = PALETTES[theme] ? theme : 'gurun';
        this._fxKey = FX_INTENSITY[fxMode] ? fxMode : 'heboh';
        this._expanded = !!expanded;
        this._tucked = !!tucked;
        this._targetMusic = playing ? 1 : 0;
        this._targetStorm = storming ? 1 : (this._fxKey === 'maksimal' ? 0.55 : 0);
        this._scale = scale || 1;

        const targetMs = expanded || storming || this._storm > 0.25 ? 48 : (tucked ? 240 : 85);
        this._schedule(targetMs);
    }

    placeFx(centerX, topY, scale) {
        if (!this._fxLayer)
            return;
        const w = Math.round(760 * scale);
        const h = Math.round(220 * scale);
        this._fxLayer.set_size(w, h);
        this._fxLayer.set_position(Math.round(centerX - w / 2), topY);
        this._fxWidth = w;
        this._fxHeight = h;
    }

    triggerWave(kind = 'sandwave') {
        if (!this._alive)
            return;
        const pal = PALETTES[this._theme];
        if (kind === 'storm') {
            this._storm = 1.0;
            this._spawnBolt();
            this._spawnBolt();
        } else if (kind === 'wormsign' || kind === 'ride') {
            this._wormForce = 1.0;
            this._rings.push({r: 0.05, alpha: 1.0, color: pal.spice});
        } else if (kind === 'thumper') {
            this._rings.push({r: 0.04, alpha: 1.0, color: pal.spice});
            this._rings.push({r: 0.01, alpha: 0.85, color: pal.crest.slice(0, 3)});
        } else if (kind === 'shield' || kind === 'warp') {
            this._rings.push({r: 0.05, alpha: 1.0, color: pal.ibad});
            if (kind === 'warp')
                this._spawnBolt();
        }
        this._epicOverflow(kind);
    }

    _spawnBolt() {
        const pts = [];
        const startX = 0.12 + Math.random() * 0.76;
        let x = startX;
        let y = 0.0;
        pts.push([x, y]);
        const segs = 6;
        for (let i = 1; i <= segs; i++) {
            x += (Math.random() - 0.5) * 0.14;
            y = i / segs;
            pts.push([Math.max(0.02, Math.min(0.98, x)), y]);
        }
        this._bolts.push({pts, life: 1.0});
    }

    _step(dt) {
        const cfg = FX_INTENSITY[this._fxKey];
        this._t += dt * cfg.speed * (1 + this._storm * 0.9);
        this._musicAmp += ((this._targetMusic ?? 0) - this._musicAmp) * Math.min(dt * 4, 1);
        this._storm += ((this._targetStorm ?? 0) - this._storm) * Math.min(dt * (this._storm > (this._targetStorm ?? 0) ? 0.6 : 2.5), 1);
        this._wormForce = Math.max(0, this._wormForce - dt * 0.28);

        // Update embers
        const windBoost = 1 + this._storm * 3.4;
        for (const e of this._embers) {
            e.x += e.vx * dt * cfg.speed * windBoost;
            e.y += e.vy * dt * cfg.speed * (this._storm > 0.3 ? 0.35 : 1.0);
            if (e.x > 1.08)
                e.x = -0.06;
            if (e.y < -0.08) {
                e.y = 1.05;
                e.x = Math.random();
            }
        }

        // Update ornithopters
        for (const th of this._thopters) {
            th.x += th.dir * th.speed * dt * cfg.speed;
            if (th.dir > 0 && th.x > 1.15)
                th.x = -0.15;
            else if (th.dir < 0 && th.x < -0.15)
                th.x = 1.15;
        }

        // Update expanding shockwave rings
        for (const ring of this._rings) {
            ring.r += dt * 0.85;
            ring.alpha = Math.max(0, 1 - ring.r * 1.1);
        }
        this._rings = this._rings.filter(r => r.alpha > 0.03);

        // Occasional crackling lightning in storm / maksimal mode
        if ((this._storm > 0.45 || this._fxKey === 'maksimal') && this._t - this._lastBolt > (this._storm > 0.7 ? 0.7 : 2.4)) {
            if (Math.random() < 0.35) {
                this._spawnBolt();
                this._lastBolt = this._t;
            }
        }
        for (const b of this._bolts)
            b.life -= dt * 3.4;
        this._bolts = this._bolts.filter(b => b.life > 0);

        this.actor.queue_repaint();
    }

    _draw(area) {
        if (!this._alive)
            return;
        const [w, h] = area.get_surface_size();
        if (w <= 2 || h <= 2)
            return;

        const cr = area.get_context();
        try {
            const pal = PALETTES[this._theme];
            const cfg = FX_INTENSITY[this._fxKey];
            const scale = this._scale || 1;
            const radius = this._expanded ? 32 * scale : Math.min(w, h) / 2;

            cr.save();
            clipRoundedRect(cr, w, h, radius);

            // Micro-pill fast path (e.g. size = 15%): flowing glowing sand shimmer!
            if (h < 12 * scale) {
                const waveX = (this._t * 0.45) % 1.4 - 0.2;
                cr.setSourceRGBA(...pal.spice, 0.42);
                cr.arc(waveX * w, h * 0.5, Math.max(h * 1.8, 8), 0, Math.PI * 2);
                cr.fill();
                cr.setSourceRGBA(...pal.crest.slice(0, 3), 0.55);
                cr.setLineWidth(1.2);
                cr.moveTo(0, h * 0.65);
                for (let x = 0; x <= w; x += Math.max(2, w / 16)) {
                    const y = h * 0.55 + Math.sin(x * 0.14 - this._t * 4.2) * (h * 0.22);
                    cr.lineTo(x, y);
                }
                cr.stroke();
                cr.restore();
                return;
            }

            // 1. Atmospheric haze / storm wash
            if (this._storm > 0.04) {
                cr.setSourceRGBA(...pal.storm, 0.18 * this._storm);
                cr.rectangle(0, 0, w, h);
                cr.fill();
            }

            // 2. Binary Sun & Twin Moons (expanded or tall pill)
            if (this._expanded || h >= 26 * scale) {
                const sunX = w * (0.76 + Math.sin(this._t * 0.18) * 0.06);
                const sunY = h * (this._expanded ? 0.20 : 0.36);
                const sunR = this._expanded ? 28 * scale : h * 0.42;
                const pulse = 1 + Math.sin(this._t * 1.7) * 0.08;
                // Concentric glowing corona halos
                for (const [mul, a] of [[2.2, 0.06], [1.6, 0.10], [1.15, 0.17], [0.78, 0.28]]) {
                    cr.setSourceRGBA(...pal.sun, a * (0.85 + this._storm * 0.25));
                    cr.arc(sunX, sunY, sunR * mul * pulse, 0, Math.PI * 2);
                    cr.fill();
                }
                if (pal.eclipse) {
                    cr.setSourceRGBA(0.02, 0.02, 0.03, 0.88);
                    cr.arc(sunX, sunY, sunR * 0.62, 0, Math.PI * 2);
                    cr.fill();
                }
                // Smaller orbiting second moon (Muad'Dib moon)
                const m2X = sunX - (this._expanded ? 62 * scale : w * 0.22) + Math.cos(this._t * 0.4) * (6 * scale);
                const m2Y = sunY + (this._expanded ? 12 * scale : -h * 0.08) + Math.sin(this._t * 0.4) * (4 * scale);
                const m2R = this._expanded ? 9 * scale : Math.max(3 * scale, h * 0.14);
                cr.setSourceRGBA(...pal.moon2, 0.16);
                cr.arc(m2X, m2Y, m2R * 2.1, 0, Math.PI * 2);
                cr.fill();
                cr.setSourceRGBA(...pal.moon2, 0.65);
                cr.arc(m2X, m2Y, m2R, 0, Math.PI * 2);
                cr.fill();
            }

            // 3. Sweeping Coriolis wind ribbons
            const windCount = cfg.wind + (this._storm > 0.3 ? 5 : 0);
            for (let i = 0; i < windCount; i++) {
                const wy = h * (0.14 + ((i * 0.17 + 0.05) % 0.72));
                const speed = 0.25 + (i % 3) * 0.12 + this._storm * 0.65;
                const wx = (((this._t * speed + i * 0.31) % 1.5) - 0.25) * w;
                const len = w * (0.18 + (i % 3) * 0.09 + this._storm * 0.18);
                const col = this._storm > 0.35 && i % 2 === 0 ? pal.storm : pal.wind;
                cr.setSourceRGBA(...col, 0.10 + this._storm * 0.20);
                cr.setLineWidth((this._expanded ? 1.5 : 1.0) * scale);
                cr.moveTo(wx, wy);
                cr.curveTo(
                    wx + len * 0.35, wy - 4 * scale * Math.sin(this._t * 3 + i),
                    wx + len * 0.65, wy + 4 * scale * Math.cos(this._t * 2.7 + i),
                    wx + len, wy
                );
                cr.stroke();
            }

            // 4. Rolling parallax sand waves (Gelombang Pasir Arrakis)
            const waveBoost = 1 + this._musicAmp * 0.85 + this._storm * 0.55;
            const layers = this._expanded
                ? [
                    {yFrac: 0.62, amp: 13 * scale, freq: 0.011, speed: 0.65, col: pal.duneBack, crest: false},
                    {yFrac: 0.74, amp: 11 * scale, freq: 0.016, speed: 1.15, col: pal.duneMid, crest: true},
                    {yFrac: 0.85, amp: 9 * scale,  freq: 0.022, speed: 1.75, col: pal.duneFront, crest: true},
                ]
                : [
                    {yFrac: 0.56, amp: h * 0.14, freq: 0.024, speed: 1.1, col: pal.duneBack, crest: false},
                    {yFrac: 0.68, amp: h * 0.16, freq: 0.032, speed: 1.9, col: pal.duneMid, crest: true},
                    {yFrac: 0.80, amp: h * 0.13, freq: 0.042, speed: 2.7, col: pal.duneFront, crest: true},
                ];

            const step = Math.max(4, Math.floor(w / 48));
            for (const L of layers) {
                const baseY = h * L.yFrac;
                const amp = L.amp * waveBoost;
                cr.newPath();
                cr.moveTo(0, h);
                for (let x = 0; x <= w + step; x += step) {
                    const phase = x * L.freq - this._t * L.speed;
                    const y = baseY + Math.sin(phase) * amp + Math.sin(phase * 1.9 + 1.1) * (amp * 0.28);
                    cr.lineTo(x, y);
                }
                cr.lineTo(w, h);
                cr.closePath();
                cr.setSourceRGBA(...L.col);
                cr.fill();

                // Luminous sunlit sand crest ridge
                if (L.crest) {
                    cr.newPath();
                    for (let x = 0; x <= w + step; x += step) {
                        const phase = x * L.freq - this._t * L.speed;
                        const y = baseY + Math.sin(phase) * amp + Math.sin(phase * 1.9 + 1.1) * (amp * 0.28);
                        if (x === 0)
                            cr.moveTo(x, y);
                        else
                            cr.lineTo(x, y);
                    }
                    cr.setSourceRGBA(...pal.crest);
                    cr.setLineWidth((this._expanded ? 1.5 : 1.0) * scale);
                    cr.stroke();
                }
            }

            // 5. Giant Shai-Hulud gliding through the mid-dunes
            const cycle = (this._t % cfg.wormEvery) / cfg.wormEvery;
            const wormActive = this._wormForce > 0.05 || cycle < 0.34;
            if (wormActive && (this._expanded || h >= 22 * scale)) {
                const prog = this._wormForce > 0.05 ? (1 - this._wormForce) : (cycle / 0.34);
                const headX = (-0.18 + prog * 1.36) * w;
                const baseWormY = h * (this._expanded ? 0.72 : 0.68);
                const segCount = this._expanded ? 12 : 7;
                const segGap = (this._expanded ? 10 : 6) * scale;
                const segR = (this._expanded ? 9.5 : Math.max(4.5, h * 0.22)) * scale;
                for (let s = segCount - 1; s >= 0; s--) {
                    const sx = headX - s * segGap;
                    const arch = Math.sin((sx / Math.max(w, 1)) * Math.PI * 3.2 - this._t * 3.5);
                    const sy = baseWormY + arch * (this._expanded ? 14 * scale : h * 0.16);
                    const r = segR * (1 - s / (segCount * 1.55));
                    cr.setSourceRGBA(...pal.worm, 0.85);
                    cr.arc(sx, sy, r, 0, Math.PI * 2);
                    cr.fill();
                    // Segmented armor ring highlight
                    cr.setSourceRGBA(...pal.wormRing, 0.72);
                    cr.setLineWidth(1.2 * scale);
                    cr.arc(sx, sy, r * 0.88, -Math.PI * 0.75, Math.PI * 0.25);
                    cr.stroke();
                }
                // Spray of golden sand arcing around worm head
                for (let k = 0; k < 5; k++) {
                    const px = headX + (Math.sin(this._t * 14 + k * 2.1) * 14 * scale);
                    const py = baseWormY - (6 + ((this._t * 28 + k * 7) % 16)) * scale;
                    cr.setSourceRGBA(...pal.spice, 0.78);
                    cr.arc(px, py, (1.4 + (k % 2)) * scale, 0, Math.PI * 2);
                    cr.fill();
                }
            }

            // 6. Patrolling Ornithopter silhouettes (fluttering dragonfly wings!)
            const thopterCount = this._expanded ? cfg.thopters : Math.min(cfg.thopters, 1);
            if (this._expanded || h >= 24 * scale) {
                for (let i = 0; i < thopterCount; i++) {
                    const th = this._thopters[i];
                    const tx = th.x * w;
                    const ty = th.y * h * (this._expanded ? 0.65 : 0.72);
                    const s = (this._expanded ? 6.5 : 4.2) * th.size * scale;
                    const flap = Math.sin(this._t * 28 + i * 2.3) * s * 0.85;
                    cr.setSourceRGBA(...pal.crest.slice(0, 3), 0.72);
                    cr.setLineWidth(1.2 * scale);
                    // Dragonfly hull + tail
                    cr.moveTo(tx - s * 1.1 * th.dir, ty);
                    cr.lineTo(tx + s * 0.8 * th.dir, ty);
                    cr.stroke();
                    // Articulated flapping wings
                    cr.moveTo(tx, ty);
                    cr.lineTo(tx - s * 0.6, ty - flap);
                    cr.moveTo(tx, ty);
                    cr.lineTo(tx + s * 0.6, ty - flap * 0.85);
                    cr.moveTo(tx, ty);
                    cr.lineTo(tx - s * 0.5, ty + flap * 0.55);
                    cr.moveTo(tx, ty);
                    cr.lineTo(tx + s * 0.5, ty + flap * 0.55);
                    cr.stroke();
                }
            }

            // 7. Ambient floating Spice Melange & glowing Ibad sparks
            const emberCount = this._expanded ? cfg.embers : Math.min(cfg.embers, 14);
            for (let i = 0; i < emberCount; i++) {
                const e = this._embers[i];
                const ex = e.x * w;
                const ey = e.y * h;
                const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(this._t * 2.8 + e.phase));
                const col = e.isIbad ? pal.ibad : pal.spice;
                const rr = e.r * (this._expanded ? 1.05 : 0.72) * scale;
                // Soft glow halo
                cr.setSourceRGBA(...col, 0.22 * twinkle);
                cr.arc(ex, ey, rr * 2.3, 0, Math.PI * 2);
                cr.fill();
                // Bright core
                cr.setSourceRGBA(...col, 0.88 * twinkle);
                cr.arc(ex, ey, rr, 0, Math.PI * 2);
                cr.fill();
            }

            // 8. Expanding Thumper seismic shockwave rings
            for (const ring of this._rings) {
                cr.save();
                cr.translate(w * 0.5, h * 0.62);
                cr.scale(1.0, 0.36);
                cr.setSourceRGBA(...ring.color, ring.alpha * 0.82);
                cr.setLineWidth(2.2 * scale);
                cr.arc(0, 0, ring.r * w * 0.55, 0, Math.PI * 2);
                cr.stroke();
                cr.restore();
            }

            // 9. Forked Coriolis / Ibad static lightning bolts
            for (const bolt of this._bolts) {
                cr.setSourceRGBA(...pal.ibad, bolt.life * 0.55);
                cr.setLineWidth(3.2 * scale);
                bolt.pts.forEach(([px, py], idx) => {
                    if (idx === 0)
                        cr.moveTo(px * w, py * h);
                    else
                        cr.lineTo(px * w, py * h);
                });
                cr.stroke();
                cr.setSourceRGBA(1, 1, 1, bolt.life * 0.92);
                cr.setLineWidth(1.2 * scale);
                bolt.pts.forEach(([px, py], idx) => {
                    if (idx === 0)
                        cr.moveTo(px * w, py * h);
                    else
                        cr.lineTo(px * w, py * h);
                });
                cr.stroke();
            }

            cr.restore();
        } finally {
            cr.$dispose();
        }
    }

    _epicOverflow(kind) {
        if (!this._alive || !this._fxLayer || !this._ext._settings?.get_boolean('particles'))
            return;
        const cfg = FX_INTENSITY[this._fxKey];
        const mul = cfg.burstMul;
        const cx = this._fxWidth / 2;
        const scale = this._scale || 1;

        const spawn = (cls, x0, y0, x1, y1, dur, sx1 = 1, sy1 = 1, mode = Clutter.AnimationMode.EASE_OUT_CUBIC) => {
            const w = new St.Widget({style_class: cls, reactive: false});
            w.set_pivot_point(0.5, 0.5);
            this._fxLayer.add_child(w);
            w.set_position(Math.round(x0), Math.round(y0));
            w.ease({
                translation_x: x1 - x0,
                translation_y: y1 - y0,
                scale_x: sx1,
                scale_y: sy1,
                opacity: 0,
                duration: dur,
                mode,
                onComplete: () => {
                    if (this._alive)
                        w.destroy();
                },
            });
        };

        // Shockwave rings radiating far beyond the poni!
        if (['thumper', 'wormsign', 'shield', 'warp', 'spice'].includes(kind)) {
            const ringCls = (kind === 'shield' || kind === 'warp') ? 'di-fx-ring-ibad' : 'di-fx-ring';
            const count = kind === 'thumper' || kind === 'wormsign' ? 3 : 2;
            for (let i = 0; i < count; i++) {
                const sz = Math.round((70 + i * 28) * scale);
                const ring = new St.Widget({style_class: ringCls, width: sz, height: Math.round(sz * 0.42), reactive: false});
                ring.set_pivot_point(0.5, 0.5);
                this._fxLayer.add_child(ring);
                ring.set_position(Math.round(cx - sz / 2), Math.round(6 * scale));
                ring.set_scale(0.3, 0.3);
                ring.ease({
                    scale_x: 3.4 + i * 0.9,
                    scale_y: 2.2 + i * 0.6,
                    opacity: 0,
                    duration: 850 + i * 240,
                    delay: i * 110,
                    mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
                    onComplete: () => {
                        if (this._alive)
                            ring.destroy();
                    },
                });
            }
        }

        // Coriolis lightning flash strips
        if (kind === 'storm' || kind === 'warp') {
            for (let i = 0; i < 3; i++) {
                const bx = cx + (Math.random() - 0.5) * 420 * scale;
                spawn('di-fx-bolt', bx, 0, bx + (Math.random() - 0.5) * 70 * scale, 120 * scale,
                    260 + Math.random() * 180, 1.4, 1.8, Clutter.AnimationMode.EASE_OUT_QUAD);
            }
        }

        // Flying bursts of sand / spice / wind streaks / Ibad sparks / water drops
        const n = Math.round((kind === 'storm' ? 36 : 26) * mul);
        for (let i = 0; i < n; i++) {
            let cls = 'di-fx-sand';
            if (kind === 'spice' || kind === 'wormsign')
                cls = i % 4 === 0 ? 'di-fx-ibad' : 'di-fx-spice';
            else if (kind === 'storm')
                cls = i % 2 === 0 ? 'di-fx-streak' : 'di-fx-spice';
            else if (kind === 'water')
                cls = 'di-fx-water';
            else if (kind === 'shield' || kind === 'warp')
                cls = i % 3 === 0 ? 'di-fx-spice' : 'di-fx-ibad';
            else
                cls = i % 3 === 0 ? 'di-fx-streak-sand' : (i % 5 === 0 ? 'di-fx-spice' : 'di-fx-sand');

            const spread = kind === 'storm' ? 280 : 190;
            const x0 = cx + (Math.random() - 0.5) * spread * scale;
            const y0 = (4 + Math.random() * 26) * scale;
            const angle = (Math.random() - 0.5) * Math.PI * 1.1;
            const dist = (110 + Math.random() * 240) * scale;
            const x1 = kind === 'storm'
                ? x0 + (180 + Math.random() * 220) * scale
                : x0 + Math.sin(angle) * dist * 1.25;
            const y1 = kind === 'water'
                ? y0 + (80 + Math.random() * 110) * scale
                : y0 + Math.abs(Math.cos(angle)) * dist * 0.62;
            const dur = (kind === 'storm' ? 520 : 720) + Math.random() * 680;
            spawn(cls, x0, y0, x1, y1, dur, 1.3, 1.3);
        }
    }

    destroy() {
        this._alive = false;
        if (this._tickId)
            GLib.source_remove(this._tickId);
        this._tickId = 0;
        if (this._fxLayer) {
            Main.layoutManager.removeChrome(this._fxLayer);
            this._fxLayer.destroy();
        }
        this._fxLayer = null;
    }
}
