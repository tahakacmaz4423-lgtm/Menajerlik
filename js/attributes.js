/* Kulüp Menajeri 26 — ayrıntılı oyuncu özellikleri (1-99)
 * Hem oyunda (KM.ATTR) hem de veri derleyicide (tools/build.js) kullanılır.
 * Genel güç, mevkiye göre ağırlıklandırılmış özelliklerden hesaplanır (overall).
 */
(function () {
  'use strict';
  const GROUPS = {
    tech: [['fin', 'Bitiricilik'], ['pas', 'Pas'], ['crs', 'Orta açma'], ['dri', 'Dripling'], ['tec', 'Teknik'], ['lsh', 'Uzaktan şut'],
      ['fst', 'İlk kontrol'], ['hea', 'Kafa vuruşu'], ['pen', 'Penaltı'], ['fk', 'Serbest vuruş'], ['tck', 'Top kapma'], ['mar', 'Markaj']],
    phys: [['pac', 'Hız'], ['acc', 'Hızlanma'], ['agi', 'Çeviklik'], ['sta', 'Dayanıklılık'], ['str', 'Güç'], ['bal', 'Denge'], ['jmp', 'Zıplama']],
    ment: [['dec', 'Karar verme'], ['vis', 'Vizyon'], ['ldr', 'Liderlik'], ['cmp', 'Soğukkanlılık'], ['pos', 'Pozisyon alma'],
      ['con', 'Konsantrasyon'], ['wrk', 'Çalışkanlık'], ['agg', 'Agresiflik'], ['tmw', 'Takım oyunu']],
    gk: [['ref', 'Refleks'], ['one', 'Bire bir'], ['aer', 'Hava hâkimiyeti'], ['han', 'Top tutma'], ['gpo', 'Pozisyon alma (kaleci)'], ['kic', 'Oyun kurma']],
  };
  const GROUP_TR = { tech: 'Teknik', phys: 'Fiziksel', ment: 'Mental', gk: 'Kalecilik' };
  const KEYS = [].concat(...Object.values(GROUPS).map((g) => g.map((x) => x[0])));
  const LABEL = Object.fromEntries([].concat(...Object.values(GROUPS)));

  // Genel güç ağırlıkları (mevkiye göre)
  const W = {
    GK: { ref: 5, gpo: 5, han: 4, one: 3, aer: 3, kic: 2, dec: 1, cmp: 1, con: 1, agi: 1 },
    CB: { mar: 5, pos: 5, tck: 4, hea: 4, str: 3, jmp: 3, con: 2, dec: 2, pac: 1, pas: 1, cmp: 1, agg: 1 },
    FB: { tck: 3, mar: 3, pac: 3, sta: 3, acc: 2, pos: 2, crs: 2, pas: 2, wrk: 2, dri: 1, dec: 1, con: 1, tmw: 1 },
    DM: { tck: 4, pos: 4, mar: 3, pas: 3, dec: 3, sta: 2, str: 2, con: 2, tmw: 2, vis: 1, fst: 1, wrk: 1 },
    CM: { pas: 5, dec: 3, vis: 3, fst: 3, tec: 2, sta: 2, tmw: 2, tck: 1, dri: 1, lsh: 1, wrk: 1, pos: 1, cmp: 1 },
    AM: { vis: 4, pas: 3, tec: 3, dri: 3, fst: 3, dec: 3, lsh: 2, fin: 2, cmp: 2, agi: 1, acc: 1 },
    W: { dri: 4, pac: 4, acc: 3, crs: 2, tec: 2, fin: 2, fst: 2, agi: 2, pas: 1, dec: 1, vis: 1, cmp: 1 },
    ST: { fin: 6, cmp: 3, pos: 3, hea: 2, fst: 2, pac: 2, acc: 2, str: 2, tec: 1, dri: 1, dec: 1, jmp: 1 },
  };
  const WK = (pos) => ({ LB: 'FB', RB: 'FB', LW: 'W', RW: 'W' }[pos] || pos);

  // Mevki şablonu: genel güce göre ofset (ağırlıklı özellikler ~0, diğerleri daha düşük)
  const T = {
    GK: { fin: -50, pas: -28, crs: -50, dri: -45, tec: -35, lsh: -50, fst: -25, hea: -45, pen: -45, fk: -50, tck: -50, mar: -50,
      pac: -25, acc: -18, agi: -6, sta: -20, str: -12, bal: -10, jmp: -8, dec: -6, vis: -20, ldr: -12, cmp: -4, pos: -30, con: -2, wrk: -18, agg: -25, tmw: -12,
      ref: 2, one: 0, aer: -1, han: 0, gpo: 1, kic: -5 },
    CB: { fin: -38, pas: -9, crs: -28, dri: -22, tec: -18, lsh: -32, fst: -12, hea: 2, pen: -32, fk: -40, tck: 2, mar: 2,
      pac: -8, acc: -10, agi: -14, sta: -6, str: 3, bal: -2, jmp: 2, dec: -2, vis: -18, ldr: -6, cmp: -3, pos: 3, con: 0, wrk: -4, agg: -1, tmw: -4 },
    FB: { fin: -28, pas: -4, crs: 0, dri: -6, tec: -8, lsh: -24, fst: -6, hea: -16, pen: -30, fk: -30, tck: 0, mar: -1,
      pac: 3, acc: 3, agi: -2, sta: 3, str: -8, bal: -4, jmp: -10, dec: -4, vis: -12, ldr: -10, cmp: -6, pos: -1, con: -3, wrk: 1, agg: -8, tmw: -2 },
    DM: { fin: -24, pas: 0, crs: -18, dri: -12, tec: -6, lsh: -12, fst: -2, hea: -8, pen: -24, fk: -24, tck: 2, mar: 0,
      pac: -10, acc: -8, agi: -10, sta: 1, str: 0, bal: -2, jmp: -6, dec: 0, vis: -6, ldr: -4, cmp: -2, pos: 2, con: 0, wrk: 0, agg: -2, tmw: 1 },
    CM: { fin: -14, pas: 2, crs: -10, dri: -4, tec: 0, lsh: -6, fst: 1, hea: -16, pen: -16, fk: -16, tck: -10, mar: -12,
      pac: -8, acc: -6, agi: -5, sta: 0, str: -8, bal: -4, jmp: -14, dec: 1, vis: 0, ldr: -6, cmp: -2, pos: -6, con: -3, wrk: -1, agg: -12, tmw: 1 },
    AM: { fin: -5, pas: 1, crs: -6, dri: 1, tec: 2, lsh: -2, fst: 1, hea: -22, pen: -8, fk: -8, tck: -30, mar: -32,
      pac: -6, acc: -2, agi: 0, sta: -8, str: -16, bal: -4, jmp: -22, dec: 0, vis: 2, ldr: -10, cmp: -1, pos: -10, con: -8, wrk: -8, agg: -20, tmw: -4 },
    W: { fin: -5, pas: -4, crs: -2, dri: 2, tec: -1, lsh: -6, fst: -1, hea: -24, pen: -12, fk: -16, tck: -32, mar: -34,
      pac: 3, acc: 3, agi: 1, sta: -4, str: -16, bal: -2, jmp: -20, dec: -4, vis: -4, ldr: -14, cmp: -4, pos: -12, con: -10, wrk: -4, agg: -18, tmw: -8 },
    ST: { fin: 2, pas: -10, crs: -20, dri: -4, tec: -4, lsh: -4, fst: -1, hea: -2, pen: -4, fk: -16, tck: -38, mar: -40,
      pac: -1, acc: -1, agi: -6, sta: -6, str: 0, bal: -4, jmp: -4, dec: -4, vis: -12, ldr: -10, cmp: 1, pos: 1, con: -8, wrk: -6, agg: -10, tmw: -8 },
  };

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gauss = (r) => (r() + r() + r() - 1.5) * 1.15; // yaklaşık normal, sd ~1

  function overall(at, pos) {
    const w = W[WK(pos)];
    let s = 0, n = 0;
    for (const k in w) { s += at[k] * w[k]; n += w[k]; }
    return Math.round(s / n);
  }

  // o: { pos, alt[], ovr, age, heightCm, captain, seed }
  function generate(o) {
    const r = rng(o.seed);
    const t = T[WK(o.pos)];
    const age = o.age == null ? 22 : o.age;
    const at = {};
    // oyuncuya özgü karakter: bazı oyuncular hızlı, bazıları teknik, bazıları fizikseldir
    const style = { phys: gauss(r) * 4, tech: gauss(r) * 4, ment: gauss(r) * 3 };
    for (const k of KEYS) {
      if (k in (GROUPS.gk.reduce((a, x) => ((a[x[0]] = 1), a), {})) && o.pos !== 'GK') { at[k] = clamp(Math.round(8 + r() * 12), 1, 25); continue; }
      let v = o.ovr + (t[k] ?? -20) + gauss(r) * 4.5;
      const grp = GROUPS.phys.some((x) => x[0] === k) ? 'phys' : GROUPS.ment.some((x) => x[0] === k) ? 'ment' : 'tech';
      v += style[grp];
      // yaş etkisi: hız/hızlanma/çeviklik 29'dan sonra düşer, zihinsel özellikler yaşla gelişir
      if (k === 'pac' || k === 'acc' || k === 'agi') v -= Math.max(0, age - 29) * 1.6 - Math.max(0, 22 - age) * 0.6;
      if (k === 'sta') v -= Math.max(0, age - 31) * 1.2;
      if (k === 'dec' || k === 'cmp' || k === 'pos' || k === 'con' || k === 'vis') v += clamp((age - 25) * 0.5, -4, 3);
      if (k === 'ldr') v += clamp((age - 24) * 0.9, -8, 7) + (o.captain ? 8 : 0);
      // boy etkisi
      if (o.heightCm) {
        const dh = o.heightCm - 182;
        if (k === 'hea' || k === 'jmp' || k === 'aer') v += clamp(dh * 0.45, -7, 7);
        if (k === 'str') v += clamp(dh * 0.35, -6, 6);
        if (k === 'agi' || k === 'bal') v -= clamp(dh * 0.3, -5, 5);
      }
      at[k] = v;
    }
    // ikincil mevkiler ilgili özellikleri biraz yükseltir
    for (const a of o.alt || []) {
      const ta = T[WK(a)];
      if (!ta || a === 'GK') continue;
      for (const k in ta) if (k in at && ta[k] > (t[k] ?? -20)) at[k] += (ta[k] - (t[k] ?? -20)) * 0.35;
    }
    // ölçekleme: mevki ağırlıklı ortalama hedef genel güce eşit olsun
    const w = W[WK(o.pos)];
    for (let it = 0; it < 12; it++) {
      let s = 0, n = 0;
      for (const k in w) { s += clamp(Math.round(at[k]), 1, 99) * w[k]; n += w[k]; }
      const diff = o.ovr - s / n;
      if (Math.abs(diff) < 0.2) break;
      for (const k of KEYS) if (o.pos === 'GK' || !GROUPS.gk.some((x) => x[0] === k)) at[k] += diff;
    }
    for (const k of KEYS) at[k] = clamp(Math.round(at[k]), 1, 99);
    // ince ayar: yuvarlama farkını en ağır özelliğe yansıt
    for (let it = 0; it < 6 && overall(at, o.pos) !== o.ovr; it++) {
      const d = o.ovr - overall(at, o.pos);
      const keys = Object.keys(w).sort((a, b) => w[b] - w[a]);
      for (const k of keys.slice(0, 3)) at[k] = clamp(at[k] + d, 1, 99);
    }
    return at;
  }

  // Gizli potansiyel: gençlerde açık uçlu ama herkes yıldız olmaz (çarpık dağılım)
  function potential(ovr, age, seed) {
    const r = rng(seed ^ 0x9e3779b9);
    if (age == null) age = 19;
    const room = age <= 17 ? 24 : age === 18 ? 21 : age === 19 ? 18 : age === 20 ? 15 : age === 21 ? 12 : age === 22 ? 9 : age === 23 ? 6 : age === 24 ? 4 : age === 25 ? 2 : 0;
    const x = Math.pow(r(), 1.7); // çoğu oyuncu tavanının altında kalır
    return clamp(Math.round(ovr + room * x + (room ? r() * 2 : 0)), ovr, 94);
  }
  function guessAge(seed) { return 18 + Math.floor(rng(seed ^ 0x51ed27)() * 3); } // doğum tarihi bilinmeyen altyapı oyuncusu için oyun yaşı

  // Oyun içi piyasa değeri (milyon €) — gerçek değer değildir
  // (core.js KM.value ile aynı formül; oyun ekonomisiyle tutarlı)
  function marketValue(ovr, age, pot) {
    const a = age == null ? 19 : age;
    const ageF = a <= 20 ? 1.6 : a <= 23 ? 1.35 : a <= 27 ? 1.0 : a <= 29 ? 0.8 : a <= 31 ? 0.55 : a <= 33 ? 0.35 : 0.2;
    const potF = pot > ovr ? 1 + (pot - ovr) * 0.04 : 1;
    const v = 0.1 * Math.pow(1.2, ovr - 55) * ageF * potF;
    return Math.max(0.05, Math.round(v * 20) / 20);
  }
  // Oyun içi haftalık maaş (€) — gerçek maaş değildir
  function weeklyWage(ovr, rep, wageBudget) {
    const base = 900 * Math.pow(1.13, ovr - 55);
    const club = 0.55 + (wageBudget || 10) / 60;
    return Math.round((base * club) / 250) * 250;
  }

  const api = { KEYS, LABEL, GROUPS, GROUP_TR, WEIGHTS: W, overall, generate, potential, guessAge, marketValue, weeklyWage, hash };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  const KM = (globalThis.KM = globalThis.KM || {});
  KM.ATTR = api;
})();
