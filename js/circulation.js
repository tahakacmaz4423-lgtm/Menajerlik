/* Kulüp Menajeri 26 — oyuncu sirkülasyonu
 * - Emekli olan oyuncunun yerine bir genç yetenek gelir (zirve gücüne göre potansiyel).
 * - Serbest oyuncu havuzu mevkilere göre dengeli tutulur; boşalınca yavaşça dolar.
 * - Yapay zekâ kulüpleri yazın ve devre arasında kendi aralarında transfer yapar, gençlerini kiralar.
 * - Şişen kadrolar budanır; ayrılan oyuncular serbest oyuncu havuzuna düşer.
 * Bu oyuncular oyun içinde üretilir (gen: true, rg: 1); veri tabanındaki gerçek oyuncu kayıtlarına dokunulmaz.
 */
(function () {
  const KM = globalThis.KM;
  const { clamp, rint } = KM;
  const FA = 'FA';
  const r = Math.random;
  const pick = (a) => a[Math.floor(r() * a.length)];
  const nice = (x) => KM.niceMoney(x);

  const START = { GK: 1, CB: 2, LB: 1, RB: 1, DM: 1, CM: 2, AM: 1, LW: 1, RW: 1, ST: 1 };
  const NEAR = { GK: ['GK'], CB: ['CB', 'DM'], LB: ['LB', 'RB'], RB: ['RB', 'LB'], DM: ['DM', 'CM', 'CB'], CM: ['CM', 'DM', 'AM'], AM: ['AM', 'CM'], LW: ['LW', 'RW', 'AM'], RW: ['RW', 'LW', 'AM'], ST: ['ST', 'AM'] };
  const FA_TARGET = { GK: 6, CB: 9, LB: 5, RB: 5, DM: 5, CM: 8, AM: 5, LW: 5, RW: 5, ST: 7 }; // toplam 60
  const MAX_SQUAD = 30;

  const aiTeams = (S) => Object.values(S.teams).filter((t) => t.id !== S.user);
  const holder = () => ({ id: FA, pl: [] });

  // ---------- serbest oyuncu havuzu ----------
  function spawnFree(S, pos) {
    const ref = pick(Object.values(S.teams));
    const age = Math.min(rint(r, 21, 33), rint(r, 21, 34));
    const ovr = clamp(ref.level - rint(r, 4, 12), 52, 76);
    const p = KM.makePlayer(S, holder(), KM.genName(r), pos, age, ovr, r, true);
    if (age <= 23) p.pot = clamp(ovr + rint(r, 2, 8), ovr, 85);
    p.tm = FA;
    p.faSince = S.season;
    p.ct = { w: KM.niceWage(KM.fairWage(S, p, ref) * 0.85), end: S.season };
    S.mkt.free.push(p.id);
    return p;
  }
  function freeCount(S) {
    const c = {};
    for (const pos of KM.POS) c[pos] = 0;
    for (const id of S.mkt.free) { const p = S.players[id]; if (p) c[p.pos]++; }
    return c;
  }
  // havuzdaki en eksik mevki
  function neediestFree(S) {
    const c = freeCount(S);
    let best = null, bv = 1;
    for (const pos of KM.POS) { const v = c[pos] / FA_TARGET[pos]; if (v < bv) { bv = v; best = pos; } }
    return { pos: best, ratio: bv };
  }

  // ---------- emeklilik ve genç yetenekler ----------
  let retired = []; // bu sezon sonu emekli olanlar (kaydedilmez, aynı sezon sonunda işlenir)
  KM.onRetire = function (S, p, t) {
    retired.push({ pos: p.pos, peak: Math.max(p.ovr, p.pk || 0), nat: p.nat, lg: t ? t.lg || (KM.leagueOf(S, t.id) || {}).id : null, fa: !t });
  };

  function makeRegen(S, src) {
    const pot = clamp(Math.round(src.peak + rint(r, -7, 3)), 58, 92);
    const age = rint(r, 16, 18);
    const ovr = clamp(pot - rint(r, 13, 22) + (age - 16) * 2, 45, 72);
    const pos = r() < 0.7 ? src.pos : pick(NEAR[src.pos]);
    const toFree = r() < 0.15;
    let t = null;
    if (!toFree) {
      const w = (S.world || []).find((x) => x.id === src.lg) || pick(S.world || [{ teams: S.order }]);
      const cand = w.teams.map((id) => S.teams[id]).filter((x) => x && x.pl.length < MAX_SQUAD + 2);
      if (cand.length) {
        let tot = 0;
        const wts = cand.map((x) => (tot += 1 + Math.pow((x.rep || 60) / 100, 2) * 2));
        const v = r() * tot;
        t = cand[wts.findIndex((x) => x >= v)];
      }
    }
    const p = KM.makePlayer(S, t || holder(), KM.genName(r), pos, age, ovr, r, true);
    p.pot = Math.max(pot, ovr);
    p.rg = 1;
    if (src.nat) p.nat = src.nat;
    if (t) {
      p.ct = KM.mkCt(S, t, p, { w: KM.niceWage(KM.fairWage(S, p, t) * 0.8), end: S.season + rint(r, 2, 3) });
      if (t.id === S.user) KM.addNews(S, 'Altyapı', `Altyapıdan ${p.n} (${KM.POS_LONG[pos]}, ${age} yaş) A takıma yükseldi.`, { from: 'asst', type: 'youth' });
    } else {
      p.tm = FA;
      p.faSince = S.season;
      p.ct = { w: KM.niceWage(KM.fairWage(S, p, null) * 0.5), end: S.season };
      S.mkt.free.push(p.id);
    }
    return p;
  }

  // ---------- yapay zekâ transferleri ----------
  function needOf(S, t) {
    const sq = KM.squad(S, t);
    let best = null;
    for (const pos of KM.POS) {
      const ps = sq.filter((p) => p.pos === pos).sort((a, b) => b.ovr - a.ovr);
      const q = ps[START[pos] - 1] ? ps[START[pos] - 1].ovr : 40;
      const gap = t.level - q + (ps.length < KM.NEED[pos] ? 3 : 0);
      if (!best || gap > best.gap) best = { pos, gap, q };
    }
    return best;
  }

  function index(S) {
    const by = {};
    for (const pos of KM.POS) by[pos] = [];
    for (const t of aiTeams(S)) {
      if (t.pl.length <= 20) continue;
      for (const p of KM.squad(S, t)) if (!p.ln && !(p.joined > S.season) && !(p.joined === S.season && p.joinedWk >= S.week - 4)) by[p.pos].push(p);
    }
    return by;
  }

  function aiBuy(S, b, by, log, summer) {
    if (b.pl.length >= MAX_SQUAD) return;
    const need = needOf(S, b);
    if (!need || need.gap < 1) return;
    const spend = b.budget * 0.6;
    const c = by[need.pos].filter((p) => {
      const s = S.teams[p.tm];
      return s && s.id !== b.id && p.ovr >= need.q + 2 && p.ovr <= b.level + 6 && p.age <= 31
        && (s.rep <= b.rep + 8 || !s.xi.includes(p.id)) && KM.value(p) * 1.1 <= spend;
    });
    if (!c.length) return;
    c.sort((x, y) => (y.ovr - y.age * 0.3) - (x.ovr - x.age * 0.3));
    const p = c[Math.floor(r() * Math.min(4, c.length))];
    const s = S.teams[p.tm];
    const v = KM.clubValuation(S, p);
    if (v.key && b.rep < s.rep + 5) return;
    const fee = nice(v.min * (1.05 + r() * 0.2));
    if (fee > spend) return;
    KM.movePlayer(S, p, s, b);
    s.budget = Math.round((s.budget + fee) * 100) / 100;
    b.budget = Math.round((b.budget - fee) * 100) / 100;
    const ct = KM.ct(S, p);
    KM.sellOn(S, p, fee, s, b);
    p.ct = KM.mkCt(S, b, p, { w: KM.niceWage(Math.max(ct.w, KM.fairWage(S, p, b))), end: S.season + rint(r, 2, 4) - (summer ? 0 : 1) });
    p.joined = summer ? S.season + 1 : S.season;
    p.joinedWk = summer ? 0 : S.week;
    by[p.pos] = by[p.pos].filter((x) => x !== p);
    log.push({ k: 'buy', n: p.n, ovr: p.ovr, from: s.id, to: b.id, fee });
  }

  // Büyük kulüpler forma bulamayan gençlerini daha küçük kulüplere kiralar (yalnızca yaz)
  function aiLoans(S, log) {
    const teams = aiTeams(S);
    for (const o of teams) {
      if ((o.rep || 0) < 68 || o.pl.length <= 24) continue;
      const yg = KM.squad(S, o).filter((p) => !p.ln && p.age <= 21 && p.ovr < o.level - 6 && KM.ct(S, p).end >= S.season + 1);
      for (const p of yg) {
        if (r() > 0.35 || o.pl.length <= 24) continue;
        const to = teams.filter((t) => t.id !== o.id && t.rep < o.rep && t.pl.length < 28 && p.ovr >= t.level - 4 && p.ovr <= t.level + 4);
        if (!to.length) continue;
        const b = pick(to);
        KM.doLoan(S, p, o, b, clamp(Math.round((0.5 + r() * 0.5) * 4) / 4, 0.5, 1), S.season + 1, 0, 0);
        log.push({ k: 'loan', n: p.n, ovr: p.ovr, from: o.id, to: b.id });
      }
    }
  }

  // Kadro budama: en zayıf/yaşlı oyuncular serbest kalır
  function trim(S, t) {
    while (t.pl.length > MAX_SQUAD) {
      const sq = KM.squad(S, t);
      const cnt = {};
      for (const p of sq) cnt[p.pos] = (cnt[p.pos] || 0) + 1;
      const c = sq.filter((p) => !p.ln && cnt[p.pos] > KM.NEED[p.pos] && !(p.rg && p.age <= 19))
        .sort((a, b) => (a.ovr - Math.max(0, a.age - 30) * 2) - (b.ovr - Math.max(0, b.age - 30) * 2))[0];
      if (!c) break;
      KM.releasePlayer(S, c, t);
    }
  }

  function digest(S, log, title) {
    if (!log.length) return;
    const lg = new Set(S.order);
    const nm = (id) => (S.teams[id] || {}).name || '';
    const rows = log.slice().sort((a, b) => (lg.has(b.to) || lg.has(b.from)) - (lg.has(a.to) || lg.has(a.from)) || b.ovr - a.ovr).slice(0, 10)
      .map((x) => x.k === 'loan' ? `${x.n}: ${nm(x.from)} → ${nm(x.to)} (kiralık)` : `${x.n}: ${nm(x.from)} → ${nm(x.to)} (${KM.money(x.fee)})`);
    const buys = log.filter((x) => x.k === 'buy').length, loans = log.length - buys;
    KM.addNews(S, title, `${buys} transfer${loans ? ` ve ${loans} kiralık` : ''} gerçekleşti. Öne çıkanlar:\n${rows.join('\n')}`, { from: 'asst', type: 'transfer' });
  }

  function aiWindow(S, summer) {
    const by = index(S);
    const log = [];
    const order = aiTeams(S).sort(() => r() - 0.5);
    for (const t of order) {
      if (r() < (summer ? 0.6 : 0.2)) aiBuy(S, t, by, log, summer);
      if (summer && r() < 0.25) aiBuy(S, t, by, log, summer);
    }
    if (summer) aiLoans(S, log);
    clauseRaids(S, log);
    return log;
  }

  // Serbest kalma bedeli olan oyuncularımız için kulüpler bedeli ödeyip oyuncuyu alabilir (yalnızca transfer dönemlerinde)
  function clauseRaids(S, log) {
    const u = S.teams[S.user];
    for (const p of KM.squad(S, u)) {
      const rc = p.ct && p.ct.rc;
      if (!rc || p.ln || u.pl.length <= 16) continue;
      const ratio = rc / Math.max(0.1, KM.value(p));
      const ch = ratio <= 2 ? 0.5 : ratio <= 3.5 ? 0.2 : ratio <= 6 ? 0.05 : 0;
      if (r() >= ch) continue;
      const b = pick(aiTeams(S).filter((t) => t.budget >= rc * 1.05 && t.pl.length < MAX_SQUAD && p.ovr >= t.level - 2 && t.rep >= u.rep - 10));
      if (!b) continue;
      KM.movePlayer(S, p, u, b);
      u.budget = Math.round((u.budget + rc) * 100) / 100;
      b.budget = Math.round((b.budget - rc) * 100) / 100;
      const so = KM.sellOn(S, p, rc, u, b);
      p.ct = KM.mkCt(S, b, p, { w: KM.niceWage(Math.max(p.ct.w, KM.fairWage(S, p, b))), end: S.season + rint(r, 3, 5) });
      p.joined = S.season + (S.week >= S.fixtures.length ? 1 : 0); p.joinedWk = S.week >= S.fixtures.length ? 0 : S.week;
      delete p.tl; delete p.ll;
      S.mkt.offers = S.mkt.offers.filter((o) => o.pid !== p.id);
      KM.autoLineup(S, u);
      log.push({ k: 'buy', n: p.n, ovr: p.ovr, from: u.id, to: b.id, fee: rc });
      KM.addNews(S, 'Serbest kalma bedeli ödendi', `${b.name}, ${p.n} için sözleşmesindeki ${KM.money(rc)} serbest kalma bedelini ödedi. Oyuncu kulüpten ayrıldı.${so ? ` Eski kulübüne sonraki satıştan pay olarak ${KM.money(so)} ödendi.` : ''}`, { from: 'asst', type: 'transfer' });
    }
  }

  // ---------- kancalar ----------
  // Yeni kariyer veya eski kayıt yükseltmesi: kadroları buda, havuzu doldur
  KM.circStart = function (S) {
    for (const t of aiTeams(S)) trim(S, t);
    for (let i = 0; i < 80; i++) {
      const n = neediestFree(S);
      if (!n.pos) break;
      spawnFree(S, n.pos);
    }
  };

  KM.circWeek = function (S) {
    if (!S.mkt) return;
    const n = S.fixtures.length;
    // devre arası transfer dönemi
    if (S.week === Math.floor(n / 2)) digest(S, aiWindow(S, false), 'Devre arası transfer özeti');
    // kulüpler haftalık olarak serbest oyuncu imzalar
    if (r() < 0.3 + Math.max(0, S.mkt.free.length - 60) / 100 && S.mkt.free.length) {
      const fa = S.mkt.free.map((id) => S.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr).slice(0, 12);
      const p = pick(fa);
      const t = p && pick(aiTeams(S).filter((x) => x.pl.length < 28 && p.ovr >= x.level - 3 && p.ovr <= x.level + 8));
      if (t) {
        S.mkt.free = S.mkt.free.filter((id) => id !== p.id);
        KM.movePlayer(S, p, null, t);
        p.ct = KM.mkCt(S, t, p, { w: KM.fairWage(S, p, t), end: S.season + rint(r, 0, 1) });
        delete p.faSince;
        p.joined = S.season; p.joinedWk = S.week;
      }
    }
    // havuz azaldıysa yeni serbest oyuncu
    const nd = neediestFree(S);
    if (nd.pos && nd.ratio < 0.8 && r() < 0.7) spawnFree(S, nd.pos);
  };

  // Sezon sonu (yaşlanma ve emeklilikten sonra, kadro tamamlamadan önce)
  KM.circSeasonEnd = function (S) {
    if (!S.mkt) { retired = []; return; }
    const born = [];
    for (const src of retired) if (r() < (src.fa ? 0.5 : 0.9)) born.push(makeRegen(S, src));
    retired = [];
    const log = aiWindow(S, true);
    for (const t of aiTeams(S)) trim(S, t);
    digest(S, log, 'Yaz transfer dönemi özeti');
    const top = born.filter((p) => p.pot >= 76 && p.tm !== S.user).sort((a, b) => b.pot - a.pot).slice(0, 5);
    if (top.length) {
      KM.addNews(S, 'Genç yetenek raporu', `Gözlemcilerimiz yüksek potansiyelli yeni gençler buldu:\n${top.map((p) => `${p.n}, ${p.age} yaş, ${KM.POS_LONG[p.pos]}: ${p.tm === FA ? 'serbest' : S.teams[p.tm].name}`).join('\n')}`, { from: 'asst', type: 'scout' });
    }
  };

  // Kadrolar tamamlandıktan sonra: havuzu dengele
  KM.circAfter = function (S) {
    if (!S.mkt) return;
    for (let i = 0; i < 40; i++) {
      const nd = neediestFree(S);
      if (!nd.pos || nd.ratio >= 0.85) break;
      spawnFree(S, nd.pos);
    }
    cullFree(S);
  };

  // Havuz çok büyürse en zayıf ve en yaşlı serbest oyuncular futbolu bırakır (gençler ve iyi oyuncular kalır)
  function cullFree(S) {
    const max = 90;
    if (S.mkt.free.length <= max) return;
    const c = freeCount(S);
    const list = S.mkt.free.map((id) => S.players[id]).filter(Boolean)
      .sort((a, b) => (a.ovr - Math.max(0, a.age - 29) * 3 + (a.age <= 21 ? 8 : 0)) - (b.ovr - Math.max(0, b.age - 29) * 3 + (b.age <= 21 ? 8 : 0)));
    let extra = S.mkt.free.length - max;
    const gone = new Set();
    for (const p of list) {
      if (extra <= 0) break;
      if (c[p.pos] <= FA_TARGET[p.pos]) continue;
      c[p.pos]--; extra--;
      gone.add(p.id);
      delete S.players[p.id];
    }
    S.mkt.free = S.mkt.free.filter((id) => !gone.has(id));
  }
})();
