/* Kulüp Menajeri 26 — 2D saha çizimi (kuşbakışı) */
(function () {
  const KM = (globalThis.KM = globalThis.KM || {});

  function hexRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function cdist(a, b) {
    const x = hexRgb(a), y = hexRgb(b);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  }
  function lum(h) {
    const [r, g, b] = hexRgb(h);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }
  KM.lum = lum;

  // Forma renkleri: renkler çakışırsa deplasman takımı ikinci rengini giyer
  KM.kits = function (h, a) {
    const hk = { fill: h.c1, edge: h.c2 };
    let ak = { fill: a.c1, edge: a.c2 };
    if (cdist(h.c1, a.c1) < 120) ak = { fill: a.c2, edge: a.c1 };
    if (cdist(hk.fill, ak.fill) < 120) ak = { fill: lum(hk.fill) > 0.5 ? '#1d2333' : '#f4f4f4', edge: a.c1 };
    for (const k of [hk, ak]) k.text = lum(k.fill) > 0.55 ? '#111' : '#fff';
    hk.gk = '#ff9f1c'; ak.gk = '#8e5cff';
    return [hk, ak];
  };

  class Renderer {
    constructor(canvas, match, opt = {}) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.m = match;
      this.flip = !!opt.flip;
      this.dim = !!opt.dim;
      this.kits = KM.kits(match.sides[0], match.sides[1]);
      this.pitch = null;
      this.resize();
    }
    resize() {
      const dpr = Math.min(2.5, globalThis.devicePixelRatio || 1);
      const r = this.cv.getBoundingClientRect();
      const w = Math.max(100, r.width), h = Math.max(100, r.height);
      this.cv.width = Math.round(w * dpr);
      this.cv.height = Math.round(h * dpr);
      this.dpr = dpr;
      const { W, L } = KM.PITCH;
      this.s = Math.min((w * dpr) / (W + 4), (h * dpr) / (L + 6));
      this.ox = (w * dpr - W * this.s) / 2;
      this.oy = (h * dpr - L * this.s) / 2;
      this.pitch = null;
    }
    X(x, y) { return this.ox + (this.flip ? KM.PITCH.W - x : x) * this.s; }
    Y(x, y) { return this.oy + (this.flip ? KM.PITCH.L - y : y) * this.s; }

    drawPitch() {
      const { W, L, GW, BOX_D, BOX_HW } = KM.PITCH;
      const c = document.createElement('canvas');
      c.width = this.cv.width; c.height = this.cv.height;
      const g = c.getContext('2d'), s = this.s, ox = this.ox, oy = this.oy;
      g.fillStyle = '#1f6b34';
      g.fillRect(0, 0, c.width, c.height);
      const n = 14;
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? '#2a7c3f' : '#24733a';
        g.fillRect(ox - 2 * s, oy + (L / n) * i * s, (W + 4) * s, (L / n) * s + 1);
      }
      g.strokeStyle = 'rgba(255,255,255,.82)';
      g.lineWidth = Math.max(1.2, s * 0.14);
      g.strokeRect(ox, oy, W * s, L * s);
      g.beginPath(); g.moveTo(ox, oy + (L / 2) * s); g.lineTo(ox + W * s, oy + (L / 2) * s); g.stroke();
      g.beginPath(); g.arc(ox + (W / 2) * s, oy + (L / 2) * s, 9.15 * s, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.85)';
      const dot = (x, y) => { g.beginPath(); g.arc(ox + x * s, oy + y * s, Math.max(1.5, 0.3 * s), 0, Math.PI * 2); g.fill(); };
      dot(W / 2, L / 2);
      for (const top of [true, false]) {
        const y0 = top ? 0 : L, sg = top ? 1 : -1;
        g.strokeRect(ox + (W / 2 - BOX_HW) * s, oy + Math.min(y0, y0 + sg * BOX_D) * s, BOX_HW * 2 * s, BOX_D * s);
        g.strokeRect(ox + (W / 2 - 9.16) * s, oy + Math.min(y0, y0 + sg * 5.5) * s, 18.32 * s, 5.5 * s);
        dot(W / 2, y0 + sg * 11);
        g.beginPath();
        const a0 = Math.acos(5.5 / 9.15);
        if (top) g.arc(ox + (W / 2) * s, oy + 11 * s, 9.15 * s, a0, Math.PI - a0);
        else g.arc(ox + (W / 2) * s, oy + (L - 11) * s, 9.15 * s, Math.PI + a0, 2 * Math.PI - a0);
        g.stroke();
        // kale
        g.fillStyle = 'rgba(255,255,255,.18)';
        const gy = top ? oy - 2 * s : oy + L * s;
        g.fillRect(ox + (W / 2 - GW / 2) * s, gy, GW * s, 2 * s);
        g.strokeRect(ox + (W / 2 - GW / 2) * s, gy, GW * s, 2 * s);
        g.fillStyle = 'rgba(255,255,255,.85)';
      }
      this.pitch = c;
    }

    draw(alpha = 1) {
      const g = this.ctx, m = this.m, s = this.s;
      if (!this.pitch) this.drawPitch();
      g.drawImage(this.pitch, 0, 0);
      const lerp = (a, b) => (a == null ? b : a + (b - a) * alpha);
      const R = Math.max(6 * this.dpr, 1.55 * s);
      const b = m.ball;
      const owner = b.owner;
      // oyuncular
      for (const side of m.sides) {
        const kit = this.kits[side.i];
        for (const p of side.pl) {
          const x = this.X(lerp(p.px, p.x)), y = this.Y(0, lerp(p.py, p.y));
          g.fillStyle = 'rgba(0,0,0,.28)';
          g.beginPath(); g.ellipse(x + R * 0.25, y + R * 0.35, R, R * 0.8, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = p.role === 'GK' ? kit.gk : kit.fill;
          g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
          g.lineWidth = Math.max(1.5, R * 0.22);
          g.strokeStyle = p === owner ? '#f5ff7a' : p.role === 'GK' ? '#111' : kit.edge;
          g.stroke();
          g.fillStyle = p.role === 'GK' ? '#111' : kit.text;
          g.font = `700 ${Math.round(R * 1.05)}px Manrope, Inter, system-ui, sans-serif`;
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(String(p.num || ''), x, y + R * 0.06);
        }
      }
      // top
      const bx = this.X(lerp(b.px, b.x)), by = this.Y(0, lerp(b.py, b.y));
      const h = lerp(b.ph, b.h) || 0;
      const br = Math.max(3 * this.dpr, 0.55 * s) * (1 + h * 0.07);
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.beginPath(); g.ellipse(bx + h * s * 0.25, by + h * s * 0.4, br * 0.9, br * 0.7, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(bx, by - h * s * 0.15, br, 0, Math.PI * 2); g.fill();
      g.lineWidth = Math.max(1, br * 0.25); g.strokeStyle = '#222'; g.stroke();

      if (this.dim) { g.fillStyle = 'rgba(8,14,11,.55)'; g.fillRect(0, 0, this.cv.width, this.cv.height); }
      // gol / devre yazısı
      const f = m.flash;
      if (f && m.t < f.until && !this.dim) {
        const cw = this.cv.width, ch = this.cv.height;
        g.fillStyle = 'rgba(0,0,0,.45)';
        g.fillRect(0, ch * 0.4, cw, ch * 0.2);
        g.fillStyle = f.side >= 0 ? this.kits[f.side].fill : '#fff';
        if (f.side >= 0 && lum(g.fillStyle) < 0.25) g.fillStyle = this.kits[f.side].edge;
        g.font = `800 ${Math.round(ch * 0.085)}px Manrope, Inter, system-ui, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(f.text, cw / 2, ch * 0.475);
        g.fillStyle = '#fff';
        g.font = `600 ${Math.round(ch * 0.035)}px Manrope, Inter, system-ui, sans-serif`;
        g.fillText(f.sub || '', cw / 2, ch * 0.555);
      }
    }
  }
  // Maç kaydı: motor ekrandan önde koşar, her adımın görüntüsü burada saklanır
  class Tape {
    constructor(m) { this.m = m; this.fr = []; this.ros = null; this.key = ''; this.i = 0; this.rec(); }
    roster() {
      const m = this.m;
      let k = '';
      for (const s of m.sides) { for (const p of s.pl) k += p.id + ','; k += '|'; }
      if (k !== this.key) {
        this.key = k;
        this.ros = [];
        for (const s of m.sides) for (const p of s.pl) this.ros.push({ si: s.i, num: p.num, gk: p.role === 'GK', name: p.name, p });
      }
      return this.ros;
    }
    rec() {
      const m = this.m, b = m.ball, ros = this.roster();
      const P = new Float32Array(ros.length * 2);
      let own = -1;
      ros.forEach((r, i) => { P[i * 2] = r.p.x; P[i * 2 + 1] = r.p.y; if (r.p === b.owner) own = i; });
      const fl = m.flash && m.t < m.flash.until ? m.flash : null;
      const clk = m.over ? 'MS' : m.half === 2 && m.minute() <= 46 && m.pause > 0 && m.htPause ? 'İY' : m.minute() + "'";
      this.fr.push({ t: m.t, min: m.minute(), clk, g0: m.sides[0].goals, g1: m.sides[1].goals, bx: b.x, by: b.y, bh: b.h || 0, own, P, ros, fl });
    }
    // t anına denk gelen iki kare ve aradaki oran
    at(t) {
      const f = this.fr;
      if (this.i >= f.length) this.i = f.length - 1;
      while (this.i > 0 && f[this.i].t > t) this.i--;
      while (this.i < f.length - 1 && f[this.i + 1].t <= t) this.i++;
      const a = f[this.i], b = f[Math.min(f.length - 1, this.i + 1)];
      const al = b === a || b.ros !== a.ros ? 0 : Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t || 1)));
      if (this.i > 400) { this.fr.splice(0, this.i - 200); this.i = 200; }
      return [a, b, al];
    }
  }
  KM.Tape = Tape;

  // kayıttan çizim: mode '2d' tam görünüm, 'radar' spiker anlatımı sırasında sönük saha
  Renderer.prototype.drawFrame = function (f0, f1, al, mode, banner) {
    const g = this.ctx, s = this.s;
    if (!this.pitch) this.drawPitch();
    g.drawImage(this.pitch, 0, 0);
    const lp = (a, b) => a + (b - a) * al;
    const radar = mode === 'radar';
    const R = Math.max(6 * this.dpr, 1.55 * s) * (radar ? 0.62 : 1);
    if (radar) { g.fillStyle = 'rgba(6,12,22,.62)'; g.fillRect(0, 0, this.cv.width, this.cv.height); }
    const ros = f0.ros;
    for (let i = 0; i < ros.length; i++) {
      const r = ros[i], kit = this.kits[r.si];
      const x = this.X(lp(f0.P[i * 2], f1.P[i * 2])), y = this.Y(0, lp(f0.P[i * 2 + 1], f1.P[i * 2 + 1]));
      g.globalAlpha = radar ? 0.55 : 1;
      if (!radar) { g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x + R * 0.25, y + R * 0.35, R, R * 0.8, 0, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = r.gk ? kit.gk : kit.fill;
      g.beginPath(); g.arc(x, y, R, 0, Math.PI * 2); g.fill();
      g.lineWidth = Math.max(1.2, R * 0.22);
      g.strokeStyle = i === f0.own && !radar ? '#f5ff7a' : r.gk ? '#111' : kit.edge;
      g.stroke();
      if (!radar) {
        g.fillStyle = r.gk ? '#111' : kit.text;
        g.font = `700 ${Math.round(R * 1.05)}px Manrope, Inter, system-ui, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(r.num || ''), x, y + R * 0.06);
      }
    }
    g.globalAlpha = 1;
    const bx = this.X(lp(f0.bx, f1.bx)), by = this.Y(0, lp(f0.by, f1.by)), h = lp(f0.bh, f1.bh);
    const br = Math.max(3 * this.dpr, 0.55 * s) * (1 + h * 0.07) * (radar ? 1.25 : 1);
    if (radar) {
      const gr = g.createRadialGradient(bx, by, 0, bx, by, br * 6);
      gr.addColorStop(0, 'rgba(255,255,210,.55)'); gr.addColorStop(1, 'rgba(255,255,210,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(bx, by, br * 6, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.beginPath(); g.ellipse(bx + h * s * 0.25, by + h * s * 0.4, br * 0.9, br * 0.7, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(bx, by - h * s * 0.15, br, 0, Math.PI * 2); g.fill();
    g.lineWidth = Math.max(1, br * 0.25); g.strokeStyle = '#222'; g.stroke();
    const cw = this.cv.width, ch = this.cv.height;
    if (banner && banner.a > 0) {
      g.globalAlpha = banner.a;
      g.fillStyle = 'rgba(5,9,20,.78)';
      g.fillRect(0, ch * 0.06, cw, ch * 0.075);
      g.fillStyle = '#fff';
      g.font = `800 ${Math.round(ch * 0.04)}px Manrope, Inter, system-ui, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(banner.text, cw / 2, ch * 0.0975);
      g.globalAlpha = 1;
    }
    const f = f0.fl;
    if (f) {
      g.fillStyle = 'rgba(0,0,0,.45)';
      g.fillRect(0, ch * 0.4, cw, ch * 0.2);
      g.fillStyle = f.side >= 0 ? this.kits[f.side].fill : '#fff';
      if (f.side >= 0 && lum(g.fillStyle) < 0.25) g.fillStyle = this.kits[f.side].edge;
      g.font = `800 ${Math.round(ch * 0.085)}px Manrope, Inter, system-ui, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(f.text, cw / 2, ch * 0.475);
      g.fillStyle = '#fff';
      g.font = `600 ${Math.round(ch * 0.035)}px Manrope, Inter, system-ui, sans-serif`;
      g.fillText(f.sub || '', cw / 2, ch * 0.555);
    }
  };
  KM.Renderer = Renderer;
})();
