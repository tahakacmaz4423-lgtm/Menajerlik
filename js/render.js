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
          g.font = `700 ${Math.round(R * 1.05)}px "Barlow Condensed", system-ui, sans-serif`;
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
        g.font = `800 ${Math.round(ch * 0.085)}px "Barlow Condensed", system-ui, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(f.text, cw / 2, ch * 0.475);
        g.fillStyle = '#fff';
        g.font = `600 ${Math.round(ch * 0.035)}px "Barlow Condensed", system-ui, sans-serif`;
        g.fillText(f.sub || '', cw / 2, ch * 0.555);
      }
    }
  }
  KM.Renderer = Renderer;
})();
