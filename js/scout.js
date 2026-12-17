/* Kulüp Menajeri 26 — gözlemci ağı
 * Başka kulüplerin oyuncularının gücü kesin bilinmez; tahmini bir aralık görünür.
 * Bilgi düzeyi: 0 = izlenmedi (geniş aralık), 1 = tanınıyor (dar aralık: kendi ligin, ünlü oyuncular, tarama sonuçları),
 * 2 = gözlemci raporu (kesin güç, özellikler, potansiyel aralığı; o sezon için geçerli), 3 = kendi oyuncun.
 * Gözlemciler oyuncu izler (1–2 hafta) ya da lig/mevki taraması yapar (2–3 hafta); sonuçlar gelen kutusuna düşer.
 */
(function () {
  const KM = globalThis.KM;
  const { clamp, rint } = KM;
  const FA = 'FA';
  const absWeek = (S) => S.season * 100 + S.week;
  const bad = (why) => ({ ok: false, why });
  const h = (S, key) => (KM.hash(S.seed + ':sc:' + key) % 1000) / 1000;

  KM.scoutInit = function (S) {
    if (S.sc) return false;
    const u = S.teams[S.user];
    const rep = u.rep || 60;
    const n = rep >= 85 ? 4 : rep >= 72 ? 3 : 2;
    const r = KM.rng(KM.hash(S.seed + ':scouts'));
    const scouts = [];
    for (let i = 0; i < n; i++) scouts.push({ n: KM.genName(r), q: clamp(rint(r, 2, 4) + (rep >= 80 && i === 0 ? 1 : 0), 1, 5), job: null });
    S.sc = { scouts, k: {}, list: [] };
    return true;
  };

  KM.know = function (S, p) {
    if (!S.sc) return 3;
    if (p.tm === S.user || (p.ln && p.ln.o === S.user)) return 3;
    let l = 0;
    const k = S.sc.k[p.id];
    if (k) { const lv = k % 10, s = Math.floor(k / 10); l = s === S.season ? lv : Math.min(lv, 1); }
    if (S.order.includes(p.tm) || p.ovr >= 84) l = Math.max(l, 1);
    return l;
  };
  const setKnow = (S, pid, l) => { if (KM.know(S, S.players[pid]) < l || l === 2) S.sc.k[pid] = S.season * 10 + l; };

  // Tahmini güç: gerçek değer her zaman aralığın içindedir; aralık o sezon için sabittir
  KM.est = function (S, p) {
    const l = KM.know(S, p);
    if (l >= 2) return { l, lo: p.ovr, hi: p.ovr, mid: p.ovr, exact: true };
    const w = l === 1 ? 4 : 8;
    const lo = p.ovr - Math.floor(h(S, p.id + ':' + S.season) * (w + 1));
    return { l, lo, hi: lo + w, mid: lo + w / 2, exact: false };
  };
  KM.estText = (S, p) => { const e = KM.est(S, p); return e.exact ? String(p.ovr) : `${e.lo}–${e.hi}`; };

  // Potansiyel tahmini: yalnızca raporlu gençlerde, gözlemcinin kalitesine göre aralık
  KM.potEst = function (S, p) {
    if (p.age > 24 || KM.know(S, p) !== 2) return null;
    const q = (S.sc.q && S.sc.q[p.id]) || 3;
    const w = 8 - q;
    const base = p.pot - Math.floor(h(S, p.id + ':pot:' + S.season) * (w + 1));
    return { lo: Math.max(p.ovr, base), hi: Math.max(p.ovr, base + w) };
  };

  KM.idleScout = (S) => S.sc.scouts.findIndex((x) => !x.job);
  KM.scoutJobOf = (S, pid) => S.sc.scouts.find((x) => x.job && x.job.k === 'p' && x.job.pid === pid) || null;
  const durFor = (S, p) => (S.order.includes(p.tm) || p.tm === FA ? 1 : 2);
  KM.scoutDur = durFor;

  KM.scoutPlayer = function (S, pid) {
    const p = S.players[pid];
    if (!p || p.tm === S.user) return bad('Kendi oyuncunu izlemene gerek yok.');
    if (KM.know(S, p) >= 2) return bad('Bu sezon için güncel rapor zaten var.');
    if (KM.scoutJobOf(S, pid)) return bad('Bir gözlemcin zaten bu oyuncuyu izliyor.');
    const i = KM.idleScout(S);
    if (i < 0) return bad('Tüm gözlemcilerin görevde. Birinin işi bitince ya da görevini iptal edince yeniden dene.');
    S.sc.scouts[i].job = { k: 'p', pid, done: absWeek(S) + durFor(S, p) };
    return { ok: true, sc: S.sc.scouts[i], wk: durFor(S, p) };
  };

  // f: { lg: 'ALL' | lig | 'FA', pos: 'ALL' | mevki, age: 0 | 21 | 25, bud: 0 | 1 }
  KM.scoutSearch = function (S, f) {
    const i = KM.idleScout(S);
    if (i < 0) return bad('Tüm gözlemcilerin görevde.');
    const wk = f.lg === 'ALL' ? 3 : 2;
    S.sc.scouts[i].job = { k: 's', f: { lg: f.lg, pos: f.pos, age: f.age, bud: f.bud ? 1 : 0 }, done: absWeek(S) + wk };
    return { ok: true, sc: S.sc.scouts[i], wk };
  };
  KM.scoutCancel = function (S, i) { if (S.sc.scouts[i]) S.sc.scouts[i].job = null; return { ok: true }; };

  KM.follow = function (S, pid, on) {
    S.sc.list = S.sc.list.filter((x) => x !== pid);
    if (on) S.sc.list.unshift(pid);
    return { ok: true };
  };

  // ---------- raporlar ----------
  const ATTR_KEYS = (p) => (p.pos === 'GK' ? ['gk', 'pas', 'phy', 'pac'] : ['pac', 'sho', 'pas', 'dri', 'def', 'phy']);
  function fit(S, p) {
    const u = S.teams[S.user];
    const same = KM.squad(S, u).filter((x) => x.pos === p.pos).sort((a, b) => b.ovr - a.ovr);
    const first = same[0] ? same[0].ovr : 0;
    const second = same[1] ? same[1].ovr : 0;
    if (p.ovr >= first + 2) return { g: 'A', t: 'İlk 11’imizi doğrudan güçlendirir.' };
    if (p.ovr >= second || p.ovr >= u.level) return { g: 'B', t: 'İlk 11 için rakip, en azından güçlü bir rotasyon oyuncusu.' };
    if (p.age <= 21 && p.pot - p.ovr >= 10) return { g: 'B', t: 'Bugün hazır değil ama geleceğe yatırım olabilir.' };
    if (p.ovr >= u.level - 5) return { g: 'C', t: 'Kadro derinliği için yeterli, fark yaratmaz.' };
    return { g: 'D', t: 'Takımımızın seviyesinin altında.' };
  }
  function playerReport(S, sc, p) {
    S.sc.q = S.sc.q || {};
    S.sc.q[p.id] = sc.q;
    setKnow(S, p.id, 2);
    const a = KM.attrs(p);
    const keys = ATTR_KEYS(p);
    const sorted = keys.slice().sort((x, y) => a[y] - a[x]);
    const pe = KM.potEst(S, p);
    const f = fit(S, p);
    const ct = KM.ct(S, p);
    const tm = p.tm === FA ? null : S.teams[p.tm];
    const d = {
      k: 'p', pid: p.id, n: p.n, pos: p.pos, age: p.age, tm: p.tm, ovr: p.ovr, pot: pe, attrs: keys.map((k) => [k, a[k]]),
      best: sorted.slice(0, 2), worst: sorted[sorted.length - 1], g: f.g, fit: f.t,
      price: p.tm === FA ? 0 : KM.askingPrice(S, p), wage: KM.demandEst(S, p), end: p.tm === FA ? null : ct.end, rc: ct.rc || 0,
      s: { app: p.s.app, g: p.s.g, rt: p.s.app ? Math.round((p.s.rt / p.s.app) * 10) / 10 : 0 },
    };
    const T = KM.ATTR_TR;
    const pot = pe ? ` Potansiyeli ${pe.lo}–${pe.hi} arasında görünüyor.` : '';
    KM.addNews(S, `Gözlemci raporu: ${p.n}`, `${p.n} (${p.age}, ${KM.POS_LONG[p.pos]}, ${tm ? tm.name : 'serbest'}) için raporum hazır. Güç ${p.ovr}.${pot} En iyi yanları ${T[d.best[0]].toLocaleLowerCase('tr')} ve ${T[d.best[1]].toLocaleLowerCase('tr')}; ${T[d.worst].toLocaleLowerCase('tr')} zayıf. Notum: ${f.g}. ${f.t}`, { from: 'scout', sn: sc.n, type: 'scout', data: d });
  }
  function searchReport(S, sc, f) {
    const u = S.teams[S.user];
    let list = Object.values(S.players).filter((p) => p.tm !== S.user && !p.ln && (S.teams[p.tm] || p.tm === FA));
    if (f.lg === FA) list = list.filter((p) => p.tm === FA);
    else if (f.lg !== 'ALL') { const w = (S.world || []).find((x) => x.id === f.lg); const set = new Set(w ? w.teams : []); list = list.filter((p) => set.has(p.tm)); }
    if (f.pos !== 'ALL') list = list.filter((p) => p.pos === f.pos);
    if (f.age) list = list.filter((p) => p.age <= f.age);
    list = list.filter((p) => KM.canApproach(S, p).ok);
    if (f.bud) list = list.filter((p) => KM.askingPrice(S, p) <= u.budget);
    const noise = 7 - sc.q;
    const score = (p) => p.ovr + (p.age <= 23 ? (p.pot - p.ovr) * 0.5 : 0) - Math.max(0, p.age - 30) * 1.5 + (h(S, p.id + ':srch:' + absWeek(S)) - 0.5) * 2 * noise;
    const top = list.map((p) => [p, score(p)]).sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
    for (const p of top) setKnow(S, p.id, 1);
    const lgName = f.lg === 'ALL' ? 'tüm ligler' : f.lg === FA ? 'serbest oyuncular' : ((S.world || []).find((x) => x.id === f.lg) || {}).name;
    const what = [f.pos === 'ALL' ? 'tüm mevkiler' : KM.POS_LONG[f.pos], f.age ? `${f.age} yaş ve altı` : '', f.bud ? 'bütçemize uygun' : ''].filter(Boolean).join(', ');
    const d = { k: 's', f, list: top.map((p) => p.id) };
    const body = top.length
      ? `Taramayı bitirdim (${lgName}; ${what}). İlk bakışta öne çıkanlar aşağıda. Ayrıntılı rapor için oyuncunun kartından gözlemci gönder.`
      : `Taramayı bitirdim (${lgName}; ${what}) ama bu ölçütlere uyan, kulübünün satmaya açık olduğu bir oyuncu bulamadım.`;
    KM.addNews(S, 'Tarama sonucu', body, { from: 'scout', sn: sc.n, type: 'scout', data: d });
  }

  KM.scoutWeek = function (S) {
    if (!S.sc) return;
    const now = absWeek(S);
    for (const sc of S.sc.scouts) {
      const j = sc.job;
      if (!j || j.done > now) continue;
      sc.job = null;
      if (j.k === 'p') { const p = S.players[j.pid]; if (p && p.tm !== S.user) playerReport(S, sc, p); }
      else searchReport(S, sc, j.f);
    }
    S.sc.list = S.sc.list.filter((id) => S.players[id] && S.players[id].tm !== S.user);
  };
  KM.scoutSeasonEnd = function (S) {
    if (!S.sc) return;
    for (const sc of S.sc.scouts) if (sc.job) sc.job.done = Math.min(sc.job.done, absWeek(S)); // yarım iş sezon sonunda biter
    KM.scoutWeek(S);
    // eski bilgiler: bir önceki sezondan daha eskiyse silinir (kayıt küçük kalsın)
    for (const [id, k] of Object.entries(S.sc.k)) if (!S.players[id] || Math.floor(k / 10) < S.season - 1) delete S.sc.k[id];
    if (S.sc.q) for (const id of Object.keys(S.sc.q)) if (!S.sc.k[id]) delete S.sc.q[id];
  };
})();
