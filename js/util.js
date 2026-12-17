/* Kulüp Menajeri 26 — yardımcı fonksiyonlar */
(function () {
  const KM = (globalThis.KM = globalThis.KM || {});

  // Tohumlu rastgele sayı üreteci (mulberry32)
  KM.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  KM.hash = function (s) {
    let h = 2166136261;
    for (const c of String(s)) {
      h ^= c.codePointAt(0);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  // oyuncu adının soyadı kısmı (anlatım için)
  KM.short = (n) => { const a = String(n).split(' '); return a.length > 1 ? a.slice(1).join(' ') : String(n); };
  // Türkçe ek: ünlü uyumuna göre özel ada kesme işaretiyle ek getirir (e: yönelme, i: belirtme, in: ilgi, de: bulunma)
  KM.ek = function (w, t) {
    let low = String(w).toLocaleLowerCase('tr').replace(/[éèêëä]/g, 'e').replace(/[áàâãå]/g, 'a').replace(/[íìîï]/g, 'i').replace(/[óòôõø]/g, 'o').replace(/[úùû]/g, 'u');
    if (/([^aeıiouöü]|e)y$/.test(low)) low = low.slice(0, -1) + 'i'; // Coulibaly, Rooney: sonda okunan y
    const vs = low.match(/[aeıiouöü]/g);
    const v = vs ? vs[vs.length - 1] : 'e';
    const back = 'aıou'.includes(v);
    const e2 = back ? 'a' : 'e';
    const i4 = v === 'a' || v === 'ı' ? 'ı' : v === 'o' || v === 'u' ? 'u' : v === 'ö' || v === 'ü' ? 'ü' : 'i';
    const last = low.slice(-1), endV = /[aeıiouöü]/.test(last);
    const sfx = t === 'e' ? (endV ? 'y' : '') + e2 : t === 'i' ? (endV ? 'y' : '') + i4 : t === 'in' ? (endV ? 'n' : '') + i4 + 'n' : ('fstkçşhp'.includes(last) ? 't' : 'd') + e2;
    return w + "'" + sfx;
  };
  KM.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  KM.rint = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  KM.pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  KM.shuffle = (r, arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  // Para: milyon € cinsinden sayı -> "€12,5 M" / "€850 bin"
  KM.money = function (m) {
    const neg = m < 0;
    m = Math.abs(m);
    let s;
    if (m >= 1) s = '€' + (m >= 100 ? m.toFixed(0) : m.toFixed(1)).replace('.', ',').replace(/,0$/, '') + ' M';
    else s = '€' + Math.round(m * 1000) + ' bin';
    return (neg ? '-' : '') + s;
  };

  KM.esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
})();
