/* Kulüp Menajeri 26 — transfer pazarı
 * Dört ligin tüm kulüpleri, sözleşmeler (maaş + bitiş sezonu), kulüple bonservis pazarlığı,
 * oyuncuyla kişisel şartlar, sözleşme yenileme, fesih, gelen teklifler ve serbest oyuncular.
 * Maaş ve sözleşme bilgileri OYUN TAHMİNİDİR (kaynakta gerçek sözleşme verisi yok).
 *
 * Para birimleri: bonservis ve bütçe milyon €; maaş yıllık milyon € (ct.w).
 * ct.end: sözleşmenin son sezonunun başlangıç yılı (2028 = 2028/29 sezonu sonunda, Haziran 2029'da biter).
 */
(function () {
  const KM = globalThis.KM;
  const { clamp, rint } = KM;

  const FA = 'FA';
  KM.FA = FA;
  KM.FA_TEAM = { id: FA, name: 'Serbest oyuncu', short: 'SRB', c1: '#5b6478', c2: '#c9d1e0', rep: 0 };

  // ---------- yardımcılar ----------
  const nice = (x) => (x < 1 ? Math.round(x * 20) / 20 : x < 10 ? Math.round(x * 10) / 10 : x < 50 ? Math.round(x * 2) / 2 : Math.round(x));
  const niceW = (x) => (x < 0.5 ? Math.max(0.01, Math.round(x * 100) / 100) : x < 5 ? Math.round(x * 20) / 20 : Math.round(x * 10) / 10);
  KM.niceMoney = nice;
  KM.niceWage = niceW;
  const absWeek = (S) => S.season * 100 + S.week;
  const half = (S) => S.week < Math.floor(S.fixtures.length / 2);
  const team = (S, id) => S.teams[id] || null;
  const bad = (why) => ({ ok: false, why });
  const rnd = (S, key) => (KM.hash(S.seed + ':' + key) % 10000) / 10000; // aynı durum için aynı gizli değer
  const wbFromRep = (rep) => Math.round(3 * Math.pow(1.08, Math.max(0, (rep || 60) - 50)));

  KM.seasonsLeft = (S, p) => KM.ct(S, p).end - S.season; // 0 = bu sezon sonunda bitiyor
  KM.ctText = (S, p) => `Haziran ${KM.ct(S, p).end + 1}`;
  KM.ctShort = (S, p) => `Haz ${KM.ct(S, p).end + 1}`;
  KM.wageText = (w) => KM.money(w) + '/yıl';

  // Kulübün maaş seviyesine göre oyuncunun hak ettiği yıllık maaş
  KM.fairWage = function (S, p, t) {
    const wb = t ? t.wageBudget || wbFromRep(t.rep) : 20;
    const ageF = p.age <= 19 ? 0.55 : p.age <= 21 ? 0.75 : p.age <= 23 ? 0.9 : 1;
    return niceW((KM.ATTR.weeklyWage(p.ovr, t && t.rep, wb) * 52 * ageF) / 1e6);
  };

  // Sözleşme: yoksa tahmini olarak oluşturulur
  KM.ct = function (S, p) {
    if (p.ct) return p.ct;
    const t = team(S, p.tm);
    const r = KM.rng(KM.hash((p.rid || p.id) + ':ct'));
    let end;
    if (p.contract && /^\d{4}-\d{2}/.test(p.contract)) {
      const [y, m] = p.contract.split('-').map(Number);
      end = m <= 7 ? y - 1 : y;
    } else if (p.gen) end = S.season + rint(r, 1, 3);
    else end = S.season + (p.age <= 21 ? rint(r, 1, 4) : p.age <= 28 ? rint(r, 0, 4) : p.age <= 31 ? rint(r, 0, 2) : rint(r, 0, 1));
    let w = p.wageW ? (p.wageW * 52) / 1e6 : KM.fairWage(S, p, t);
    if (p.gen && t) w = Math.min(w, KM.fairWage(S, p, t));
    p.ct = { w: niceW(w), end };
    return p.ct;
  };

  KM.wageBill = (S, t) => Math.round(KM.squad(S, t).reduce((a, p) => a + KM.ct(S, p).w, 0) * 100) / 100;
  KM.wageCap = function (S, t) {
    if (!t.wcap) t.wcap = nice(Math.max(t.wageBudget || wbFromRep(t.rep), KM.wageBill(S, t) * 1.12));
    return t.wcap;
  };

  // ---------- dünya: diğer liglerin kulüpleri ----------
  // Yeni kariyerde ve eski kayıt açıldığında bir kez çalışır. Eski kayıtları bozmaz, yalnızca ekler.
  KM.ensureWorld = function (S) {
    if (S.mkt) return false;
    S.mkt = { v: 1, neg: {}, lock: {}, offers: [], free: [], seq: 1 };
    S.world = [{ id: S.league, name: S.leagueName, teams: S.order.slice() }];
    for (const id of S.order) S.teams[id].lg = S.league;
    const legacy = !S.data; // eski kurgusal Süper Lig kaydı: gerçek Süper Lig kadrolarıyla çakışmasın
    for (const lg of KM.DATA.leagues) {
      if (lg.id === S.league || (legacy && lg.id === 'tr1')) continue;
      if (lg.teams.some((td) => S.teams[td.id])) continue;
      for (const td of lg.teams) KM.makeTeam(S, td, lg.id);
      S.world.push({ id: lg.id, name: lg.name, teams: lg.teams.map((td) => td.id) });
    }
    for (const t of Object.values(S.teams)) for (const id of t.pl) KM.ct(S, S.players[id]);
    KM.wageCap(S, S.teams[S.user]);
    return true;
  };

  KM.leagueOf = (S, id) => (S.world || []).find((w) => w.teams.includes(id)) || null;

  // ---------- kulübün oyuncuya biçtiği değer ----------
  KM.clubValuation = function (S, p) {
    const t = team(S, p.tm);
    const left = KM.seasonsLeft(S, p);
    const cf = left <= 0 ? 0.5 : left === 1 ? 0.78 : left === 2 ? 0.95 : 1.05;
    const sq = KM.squad(S, t).slice().sort((a, b) => b.ovr - a.ovr);
    const rank = sq.indexOf(p);
    const key = rank < 3;
    const imp = key ? 1.35 : t.xi.includes(p.id) ? 1.15 : 1;
    const repF = 1 + (t.rep - 60) / 200;
    const noise = 0.92 + rnd(S, p.id + ':val:' + S.season) * 0.16;
    const min = nice(KM.value(p) * cf * imp * repF * noise);
    return { min: Math.max(0.05, min), key, left };
  };
  const askF = (S, p) => 1.25 + rnd(S, p.id + ':ask:' + S.season) * 0.2; // pazarlık payı
  KM.askingPrice = (S, p) => (p.tm === FA ? 0 : nice(KM.clubValuation(S, p).min * askF(S, p)));

  // ---------- oyuncunun maaş talebi ----------
  function yearsPref(age) {
    return age <= 23 ? { min: 3, max: 5, ideal: 5 } : age <= 28 ? { min: 2, max: 5, ideal: 4 } : age <= 31 ? { min: 1, max: 3, ideal: 2 } : { min: 1, max: 2, ideal: 1 };
  }
  function demand(S, p, mode) {
    const u = S.teams[S.user];
    const from = team(S, p.tm);
    const cur = KM.ct(S, p).w;
    const fair = KM.fairWage(S, p, u);
    const reasons = [];
    let w;
    if (mode === 'renew') w = Math.max(fair, cur * 1.05);
    else if (mode === 'free') w = Math.max(fair * 1.1, cur);
    else w = Math.max(fair, cur * 1.15);
    if (mode !== 'renew' && from) {
      const gap = from.rep - u.rep;
      if (gap > 0) { w *= 1 + gap / 45; if (gap >= 8) reasons.push('Daha küçük bir kulübe geçeceği için yüksek maaş istiyor.'); }
      else if (gap <= -8) { w *= 0.94; reasons.push('Daha büyük bir kulübe gelmek onu heyecanlandırıyor.'); }
    }
    if (mode !== 'renew') {
      const better = KM.squad(S, u).filter((x) => x.pos === p.pos && x.id !== p.id && x.ovr >= p.ovr + 3).length;
      if (better >= 2) { w *= 1.1; reasons.push('Forma şansı konusunda endişeli.'); }
    } else {
      if (!u.xi.includes(p.id) && p.age < 29) { w *= 1.08; reasons.push('Daha fazla süre almak istiyor.'); }
      if (p.ovr - u.level >= 9 && u.rep < 85) { w *= 1.2; reasons.push('Kendini kulübün üzerinde görüyor.'); }
    }
    if (p.age >= 32) w *= 0.9;
    return { w: niceW(w), y: yearsPref(p.age), reasons };
  }
  const wNeedFor = (n, y) => n.wMin * (1 + 0.05 * Math.abs(y - n.y.ideal));
  KM.demandFor = (n, y) => niceW(Math.max(n.wAsk * (1 + 0.05 * Math.abs(y - n.y.ideal)), wNeedFor(n, y)));

  // ---------- görüşme başlatma ----------
  function locked(S, pid) {
    const l = S.mkt.lock[pid];
    return l && l > absWeek(S) ? l : 0;
  }
  const lockText = (S, l) => { const w = l - absWeek(S); return w <= 1 ? 'gelecek hafta' : `${w} hafta sonra`; };

  KM.canApproach = function (S, p) {
    const u = S.teams[S.user];
    if (p.tm === S.user) return bad('Bu oyuncu zaten senin takımında.');
    if (u.pl.length >= 32) return bad('Kadron dolu (en fazla 32 oyuncu).');
    const l = locked(S, p.id);
    if (l) return bad(`Görüşmeler koptu. Yeniden ${lockText(S, l)} denenebilir.`);
    if (p.tm === FA) return { ok: true };
    const from = team(S, p.tm);
    if (from.pl.length <= 18) return bad(`${from.name} kadrosu çok dar, satmıyor.`);
    if (p.pos === 'GK' && KM.squad(S, from).filter((x) => x.pos === 'GK').length <= 2) return bad(`${from.name} kalecisini satmıyor.`);
    if (p.joined === S.season && p.joinedWk != null && S.week - p.joinedWk < 4) return bad(`${from.name} oyuncuyu yeni aldı, şimdilik satmayı düşünmüyor.`);
    return { ok: true };
  };

  function interest(S, p) {
    const u = S.teams[S.user];
    const from = team(S, p.tm);
    if (from && from.rep - u.rep >= 25 && p.ovr >= 78) return bad(`${p.n} kulübünüze gelmeyi düşünmüyor.`);
    return { ok: true };
  }

  function initTerms(S, p, n, mode) {
    const d = demand(S, p, mode);
    n.st = 'terms';
    n.mode = mode;
    n.wAsk = d.w;
    n.wMin = d.w * (0.86 + rnd(S, p.id + ':wmin:' + absWeek(S)) * 0.08);
    n.y = d.y;
    n.reasons = d.reasons;
    n.pPat = 3;
    n.wLast = null;
  }

  // Bonservis görüşmesi (serbest oyuncuda doğrudan maaş görüşmesi)
  KM.startBuy = function (S, pid) {
    const p = S.players[pid];
    const ex = S.mkt.neg[pid];
    if (ex && ex.k === 'buy') return { ok: true, n: ex };
    const c = KM.canApproach(S, p);
    if (!c.ok) return c;
    const n = { k: 'buy', exp: absWeek(S) + 3, log: [] };
    if (p.tm === FA) {
      const i = interest(S, p);
      if (!i.ok) return i;
      n.fee = 0;
      initTerms(S, p, n, 'free');
    } else {
      const i = interest(S, p);
      if (!i.ok) return i;
      const v = KM.clubValuation(S, p);
      n.st = 'club';
      n.from = p.tm;
      n.min = v.min;
      n.ask = nice(v.min * askF(S, p));
      n.pat = 3 + (rnd(S, p.id + ':pat') < 0.5 ? 1 : 0);
      n.key = v.key;
      n.log.push({ s: 'c', t: `${team(S, p.tm).name} oyuncu için ${KM.money(n.ask)} istiyor.` });
    }
    S.mkt.neg[pid] = n;
    return { ok: true, n };
  };

  function breakTalks(S, pid, weeks) {
    delete S.mkt.neg[pid];
    S.mkt.lock[pid] = absWeek(S) + weeks;
  }

  // Kulübe bonservis teklifi
  KM.bid = function (S, pid, fee) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid];
    const u = S.teams[S.user];
    if (!n || n.st !== 'club') return bad('Aktif bir görüşme yok.');
    fee = nice(fee);
    if (!(fee > 0)) return bad('Geçerli bir bedel gir.');
    if (fee > u.budget) return bad(`Bütçen yetmiyor (${KM.money(u.budget)}).`);
    const club = team(S, n.from);
    n.log.push({ s: 'u', t: `Teklifin: ${KM.money(fee)}` });
    if (fee >= n.min || fee >= n.ask) {
      n.fee = Math.min(fee, n.ask);
      n.log.push({ s: 'c', t: `${club.name} ${KM.money(n.fee)} bedeli kabul etti. Sıra oyuncuyla maaş görüşmesinde.` });
      const i = interest(S, p);
      if (!i.ok) { n.log.push({ s: 'p', t: i.why }); breakTalks(S, pid, 6); return { ok: true, res: 'refused', why: i.why }; }
      initTerms(S, p, n, 'buy');
      return { ok: true, res: 'accept' };
    }
    const ratio = fee / n.min;
    if (ratio < 0.6) {
      n.pat -= 2;
      n.log.push({ s: 'c', t: 'Teklif ciddiye alınmadı. Kulüp böyle devam ederse görüşmeyi kesecek.' });
    } else {
      n.pat -= 1;
      const close = clamp((ratio - 0.6) / 0.4, 0, 1);
      n.ask = Math.max(n.min, nice(n.ask - (n.ask - n.min) * (0.3 + 0.45 * close)));
      n.log.push({ s: 'c', t: `Karşı teklif: ${KM.money(n.ask)}` });
    }
    if (n.pat <= 0) {
      n.log.push({ s: 'c', t: `${club.name} görüşmeleri sonlandırdı.` });
      breakTalks(S, pid, 3);
      return { ok: true, res: 'broken' };
    }
    return { ok: true, res: 'counter', ask: n.ask };
  };
  KM.acceptAsk = (S, pid) => { const n = S.mkt.neg[pid]; return n && n.st === 'club' ? KM.bid(S, pid, n.ask) : bad('Aktif bir görüşme yok.'); };

  // Maaş bütçesi kontrolü (yenilemede eski maaş düşülür)
  KM.wageRoom = function (S, pid) {
    const u = S.teams[S.user];
    const p = S.players[pid];
    const cur = p.tm === S.user ? KM.ct(S, p).w : 0;
    return Math.round((KM.wageCap(S, u) - KM.wageBill(S, u) + cur) * 100) / 100;
  };

  // Oyuncuya maaş ve süre teklifi
  KM.offerTerms = function (S, pid, w, y) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid];
    const u = S.teams[S.user];
    if (!n || n.st !== 'terms') return bad('Aktif bir görüşme yok.');
    w = niceW(w);
    y = clamp(Math.round(y), 1, 5);
    if (!(w > 0)) return bad('Geçerli bir maaş gir.');
    const room = KM.wageRoom(S, pid);
    if (w > room) return bad(`Maaş bütçesini aşıyor. Bu oyuncu için en fazla ${KM.wageText(Math.max(0, room))} ayırabilirsin.`);
    if (n.k === 'buy' && n.fee > u.budget) return bad(`Bonservis için bütçen yetmiyor (${KM.money(u.budget)}).`);
    n.log.push({ s: 'u', t: `Teklifin: ${KM.wageText(w)}, ${y} yıl` });
    if (y < n.y.min || y > n.y.max) {
      n.pPat -= 1;
      n.log.push({ s: 'p', t: y < n.y.min ? `En az ${n.y.min} yıllık sözleşme istiyor.` : `${n.y.max} yıldan uzun bağlanmak istemiyor.` });
    } else if (w >= wNeedFor(n, y)) {
      n.log.push({ s: 'p', t: 'Anlaşma sağlandı!' });
      return complete(S, pid, w, y);
    } else if (w < wNeedFor(n, y) * 0.8) {
      n.pPat -= 2;
      n.log.push({ s: 'p', t: 'Teklifi çok düşük buldu.' });
    } else {
      n.pPat -= 1;
      n.wAsk = Math.max(n.wMin, niceW(n.wAsk - (n.wAsk - w / (1 + 0.05 * Math.abs(y - n.y.ideal))) * 0.35));
      n.log.push({ s: 'p', t: `Karşı talep: ${KM.wageText(KM.demandFor(n, y))} (${y} yıl)` });
    }
    if (n.pPat <= 0) {
      n.log.push({ s: 'p', t: 'Oyuncu görüşmeleri bitirdi.' });
      breakTalks(S, pid, n.k === 'renew' ? 4 : 3);
      if (n.k === 'renew') KM.addNews(S, 'Sözleşme', `${p.n} ile sözleşme görüşmeleri sonuçsuz kaldı.`);
      return { ok: true, res: 'broken' };
    }
    return { ok: true, res: 'counter' };
  };
  KM.acceptDemand = (S, pid, y) => { const n = S.mkt.neg[pid]; return n && n.st === 'terms' ? KM.offerTerms(S, pid, KM.demandFor(n, y), y) : bad('Aktif bir görüşme yok.'); };

  function complete(S, pid, w, y) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid];
    const u = S.teams[S.user];
    if (n.k === 'renew') {
      p.ct = { w, end: S.season + y };
      delete S.mkt.neg[pid];
      KM.addNews(S, 'Sözleşme yenilendi', `${p.n} ile ${KM.ctText(S, p)} tarihine kadar yeni sözleşme imzalandı (${KM.wageText(w)}).`);
      return { ok: true, res: 'done' };
    }
    if (u.pl.length >= 32) return bad('Kadron dolu (en fazla 32 oyuncu).');
    const from = p.tm === FA ? null : team(S, p.tm);
    if (from) {
      u.budget = Math.round((u.budget - n.fee) * 100) / 100;
      from.budget = Math.round((from.budget + n.fee) * 100) / 100;
    } else S.mkt.free = S.mkt.free.filter((id) => id !== pid);
    KM.movePlayer(S, p, from, u);
    p.ct = { w, end: S.season + y - (half(S) ? 1 : 0) };
    p.joined = S.season; p.joinedWk = S.week;
    delete p.faSince;
    delete S.mkt.neg[pid];
    S.mkt.offers = S.mkt.offers.filter((o) => o.pid !== pid);
    KM.addNews(S, 'Transfer', from
      ? `${p.n}, ${KM.money(n.fee)} bonservisle ${from.name} takımından kadrona katıldı. Sözleşme: ${KM.ctText(S, p)}, ${KM.wageText(w)}.`
      : `Serbest oyuncu ${p.n} ile ${KM.ctText(S, p)} tarihine kadar anlaşıldı (${KM.wageText(w)}).`);
    return { ok: true, res: 'done' };
  }

  KM.cancelNeg = function (S, pid) { delete S.mkt.neg[pid]; };

  // ---------- sözleşme yenileme ----------
  KM.startRenew = function (S, pid) {
    const p = S.players[pid];
    if (p.tm !== S.user) return bad('Bu oyuncu senin takımında değil.');
    const ex = S.mkt.neg[pid];
    if (ex && ex.k === 'renew') return { ok: true, n: ex };
    const l = locked(S, pid);
    if (l) return bad(`${p.n} şimdilik konuşmak istemiyor. Yeniden ${lockText(S, l)} denenebilir.`);
    const left = KM.seasonsLeft(S, p);
    if (left >= 3) return bad(`${p.n}: “Sözleşmemin bitmesine ${left} yıl var, şimdilik gerek yok.”`);
    const n = { k: 'renew', exp: absWeek(S) + 3, log: [] };
    initTerms(S, p, n, 'renew');
    n.log.push({ s: 'p', t: `Mevcut maaşı ${KM.wageText(KM.ct(S, p).w)}. Sözleşmesi ${KM.ctText(S, p)} tarihinde bitiyor.` });
    S.mkt.neg[pid] = n;
    return { ok: true, n };
  };

  // ---------- fesih ----------
  KM.terminationCost = function (S, p) {
    const ct = KM.ct(S, p);
    const n = S.fixtures.length || 34;
    const rem = Math.max(0, ct.end - S.season + 1 - S.week / n) * ct.w;
    const u = S.teams[S.user];
    const f = u.xi.includes(p.id) ? 0.85 : p.age >= 31 ? 0.55 : 0.65;
    return nice(rem * f);
  };
  KM.canTerminate = function (S, p) {
    const u = S.teams[S.user];
    if (p.tm !== S.user) return bad('Bu oyuncu senin takımında değil.');
    if (u.pl.length <= 16) return bad('Kadronda en az 16 oyuncu kalmalı.');
    if (p.pos === 'GK' && KM.squad(S, u).filter((x) => x.pos === 'GK').length <= 2) return bad('En az 2 kalecin kalmalı.');
    const c = KM.terminationCost(S, p);
    if (c > u.budget) return bad(`Tazminat için bütçen yetmiyor (${KM.money(c)} gerekli).`);
    return { ok: true, cost: c };
  };
  KM.terminate = function (S, pid) {
    const p = S.players[pid];
    const c = KM.canTerminate(S, p);
    if (!c.ok) return c;
    const u = S.teams[S.user];
    u.budget = Math.round((u.budget - c.cost) * 100) / 100;
    release(S, p, u);
    KM.autoLineup(S, u);
    KM.addNews(S, 'Sözleşme feshedildi', `${p.n} ile yollar ayrıldı. Ödenen tazminat: ${KM.money(c.cost)}.`);
    return { ok: true, cost: c.cost };
  };

  function release(S, p, from) {
    KM.movePlayer(S, p, from, null);
    p.tm = FA;
    p.faSince = S.season;
    p.ct = { w: p.ct ? p.ct.w : KM.fairWage(S, p, from), end: S.season };
    delete S.mkt.neg[p.id];
    S.mkt.offers = S.mkt.offers.filter((o) => o.pid !== p.id);
    if (!S.mkt.free.includes(p.id)) S.mkt.free.push(p.id);
  }

  // ---------- gelen teklifler ----------
  KM.makeOffer = function (S, pid, force) {
    const p = S.players[pid];
    const u = S.teams[S.user];
    const v = KM.value(p);
    const left = KM.seasonsLeft(S, p);
    const cf = left <= 0 ? 0.55 : left === 1 ? 0.8 : 1;
    const buyers = Object.values(S.teams).filter((t) => t.id !== S.user && t.budget >= v * cf * 0.8 && t.pl.length < 30
      && t.rep >= u.rep - 15 && p.ovr >= t.level - 4 && p.ovr <= t.level + 12);
    if (!buyers.length || (!force && Math.random() < 0.3)) return null;
    // kulüp gücü oyuncuya yakın olanlar daha istekli
    buyers.sort((a, b) => Math.abs(a.level - p.ovr) - Math.abs(b.level - p.ovr));
    const b = buyers[Math.min(buyers.length - 1, Math.floor(Math.random() * Math.min(6, buyers.length)))];
    let fee = nice(Math.min(b.budget, v * cf * (0.78 + Math.random() * 0.3)));
    const max = nice(Math.min(b.budget, fee * (1.1 + Math.random() * 0.25)));
    if (fee <= 0) return null;
    const o = { id: 'o' + S.mkt.seq++, pid, from: b.id, fee, max: Math.max(max, fee), round: 0, exp: absWeek(S) + 2, wk: S.week + 1, log: [{ s: 'c', t: `${b.name}, ${p.n} için ${KM.money(fee)} teklif etti.` }] };
    S.mkt.offers.unshift(o);
    return o;
  };

  KM.collectOffer = function (S, pid) {
    const p = S.players[pid];
    const ex = S.mkt.offers.find((o) => o.pid === pid);
    if (ex) return { ok: true, o: ex };
    const key = S.season + '-' + S.week;
    if (S.sold[pid] === key) return bad('Bu hafta bu oyuncu için teklif toplandı. Gelecek hafta yeniden dene.');
    S.sold[pid] = key;
    const o = KM.makeOffer(S, pid, Math.random() < 0.85);
    if (!o) return bad(`Şu an ${p.n} ile ilgilenen kulüp yok.`);
    return { ok: true, o };
  };

  KM.acceptOffer = function (S, oid, amount) {
    const o = S.mkt.offers.find((x) => x.id === oid);
    if (!o) return bad('Teklif artık geçerli değil.');
    const r = KM.sell(S, o.pid, o.from, amount != null ? amount : o.fee);
    if (r.ok) {
      S.mkt.offers = S.mkt.offers.filter((x) => x.pid !== o.pid);
      delete S.mkt.neg[o.pid];
      const p = S.players[o.pid];
      p.joined = S.season; p.joinedWk = S.week;
    }
    return r;
  };
  KM.rejectOffer = function (S, oid) {
    const o = S.mkt.offers.find((x) => x.id === oid);
    S.mkt.offers = S.mkt.offers.filter((x) => x.id !== oid);
    if (o) S.sold[o.pid] = S.season + '-' + S.week;
    return { ok: true };
  };
  // Karşı teklif: alıcının gizli üst sınırı içinde kalırsa satış hemen gerçekleşir
  KM.counterOffer = function (S, oid, amount) {
    const o = S.mkt.offers.find((x) => x.id === oid);
    if (!o) return bad('Teklif artık geçerli değil.');
    amount = nice(amount);
    const b = team(S, o.from);
    if (!(amount > o.fee)) return bad('Karşı teklif mevcut tekliften yüksek olmalı.');
    o.log.push({ s: 'u', t: `İstediğin: ${KM.money(amount)}` });
    if (amount <= o.max) {
      o.log.push({ s: 'c', t: `${b.name} kabul etti.` });
      const r = KM.acceptOffer(S, oid, amount);
      return r.ok ? { ok: true, res: 'sold', amount } : r;
    }
    if (amount <= o.max * 1.2 && o.round < 2) {
      o.round++;
      o.fee = nice(o.fee + (o.max - o.fee) * (o.round === 1 ? 0.6 : 1));
      o.log.push({ s: 'c', t: o.fee >= o.max ? `Son teklifimiz: ${KM.money(o.fee)}` : `Yeni teklif: ${KM.money(o.fee)}` });
      return { ok: true, res: 'counter', fee: o.fee };
    }
    o.log.push({ s: 'c', t: `${b.name} teklifini geri çekti.` });
    S.mkt.offers = S.mkt.offers.filter((x) => x.id !== oid);
    S.sold[o.pid] = S.season + '-' + S.week;
    return { ok: true, res: 'withdrawn' };
  };

  // ---------- haftalık işler ----------
  KM.mktWeek = function (S) {
    if (!S.mkt) return;
    const now = absWeek(S);
    for (const [pid, n] of Object.entries(S.mkt.neg)) if (n.exp < now || !S.players[pid]) delete S.mkt.neg[pid];
    for (const [pid, l] of Object.entries(S.mkt.lock)) if (l <= now) delete S.mkt.lock[pid];
    const gone = S.mkt.offers.filter((o) => o.exp < now || !S.players[o.pid] || S.players[o.pid].tm !== S.user);
    S.mkt.offers = S.mkt.offers.filter((o) => !gone.includes(o));
    // kendiliğinden gelen teklifler
    const u = S.teams[S.user];
    if (S.week < S.fixtures.length && S.mkt.offers.length < 4 && Math.random() < 0.3) {
      const cand = KM.squad(S, u).filter((p) => !S.mkt.offers.some((o) => o.pid === p.id) && p.joined !== S.season);
      if (cand.length) {
        let tot = 0;
        const wts = cand.map((p) => (tot += Math.pow(1.12, p.ovr - 60) * (p.age <= 25 ? 1.5 : 1)));
        const x = Math.random() * tot;
        const p = cand[wts.findIndex((w) => w >= x)];
        const o = KM.makeOffer(S, p.id, true);
        if (o) KM.addNews(S, 'Transfer teklifi', `${S.teams[o.from].name}, ${p.n} için ${KM.money(o.fee)} teklif etti. Transfer > Teklifler bölümünden yanıtla.`, { from: 'asst', type: 'offer', offer: o.id });
      }
    }
    // sözleşmesi bitecek oyuncular için uyarı
    const n = S.fixtures.length;
    if (S.week === Math.floor(n / 2) || S.week === n - 6) {
      const exp = KM.squad(S, u).filter((p) => KM.seasonsLeft(S, p) <= 0);
      if (exp.length) KM.addNews(S, 'Sözleşmesi bitenler', `Sezon sonunda sözleşmesi bitecek oyuncular: ${exp.map((p) => p.n).join(', ')}. Yenilemezsen serbest kalacaklar.`, { from: 'asst', type: 'contract' });
    }
  };

  // ---------- sezon sonu ----------
  KM.mktSeasonEnd = function (S) {
    if (!S.mkt) return;
    const r = Math.random;
    // serbest oyuncular: yaşlanır, uzun süre kulüpsüz kalanlar ve yaşlılar listeden çıkar
    for (const id of S.mkt.free.slice()) {
      const p = S.players[id];
      if (!p) { S.mkt.free = S.mkt.free.filter((x) => x !== id); continue; }
      p.age++;
      p.s = { app: 0, g: 0, a: 0, rt: 0 };
      if (p.age >= 30) p.ovr = Math.max(45, p.ovr - rint(r, 0, 2));
      if (p.age >= 35 || S.season - (p.faSince || S.season) >= 1) {
        S.mkt.free = S.mkt.free.filter((x) => x !== id);
        delete S.players[id];
      }
    }
    // biten sözleşmeler
    const leaving = [];
    for (const t of Object.values(S.teams)) {
      for (const p of KM.squad(S, t)) {
        const ct = KM.ct(S, p);
        if (ct.end > S.season) continue;
        if (t.id === S.user) { leaving.push(p.n); release(S, p, t); p.age++; continue; }
        const go = p.age >= 34 || (p.ovr < t.level - 6 && r() < 0.6) || r() < 0.1;
        if (go && t.pl.length > 20) { release(S, p, t); p.age++; }
        else p.ct = { w: Math.max(ct.w, KM.fairWage(S, p, t)), end: S.season + rint(r, 1, 3) };
      }
    }
    if (leaving.length) KM.addNews(S, 'Sözleşmesi biten oyuncular', `Sözleşmeleri sona eren ${leaving.join(', ')} kulüpten ayrıldı.`);
    S.mkt.neg = {};
    S.mkt.offers = [];
    S.mkt.lock = {};
    const u = S.teams[S.user];
    const last = S.history[S.history.length - 1];
    if (last && last.met) u.wcap = nice(KM.wageCap(S, u) * 1.06);
    for (const t of Object.values(S.teams)) if (!S.order.includes(t.id)) t.budget = Math.round((t.budget + 2 + t.rep / 12) * 10) / 10; // diğer lig kulüplerinin sezonluk geliri
  };

  // Diğer kulüpler eksik mevkilerini önce serbest oyunculardan tamamlar
  KM.aiSignFree = function (S, t) {
    if (!S.mkt || !S.mkt.free.length) return;
    for (const pos of KM.POS) {
      let have = t.pl.filter((id) => S.players[id].pos === pos).length;
      while (have < KM.NEED[pos]) {
        const c = S.mkt.free.map((id) => S.players[id]).filter((p) => p && p.pos === pos && p.ovr >= t.level - 10 && p.ovr <= t.level + 6)
          .sort((a, b) => b.ovr - a.ovr)[0];
        if (!c) break;
        S.mkt.free = S.mkt.free.filter((id) => id !== c.id);
        KM.movePlayer(S, c, null, t);
        c.ct = { w: KM.fairWage(S, c, t), end: S.season + 1 + rint(Math.random, 0, 1) };
        delete c.faSince;
        have++;
      }
    }
  };
})();
