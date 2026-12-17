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
    p.ct = KM.mkCt(S, t, p, { w: niceW(w), end });
    return p.ct;
  };

  // ---------- sözleşme maddeleri ----------
  // ct.rc: serbest kalma bedeli, ct.mp: maç başı prim, ct.so: { c: kulüp, pc: oran } sonraki satıştan pay
  // İspanya'da her sözleşmede serbest kalma bedeli zorunludur; La Liga kulüplerinin sözleşmelerine oyun tahmini bir bedel eklenir.
  KM.mkCt = function (S, t, p, ct) {
    if (t && t.id !== S.user && t.lg === 'es1' && !ct.rc) ct.rc = nice(Math.max(5, KM.value(p) * (4 + rnd(S, p.id + ':rc:' + ct.end) * 4)));
    return ct;
  };
  // Oyuncu el değiştirirken eski kulübün sonraki satıştan payı ödenir
  KM.sellOn = function (S, p, fee, seller, buyer) {
    const so = p.ct && p.ct.so;
    if (!so) return 0;
    delete p.ct.so;
    const c = team(S, so.c);
    if (!c || !seller || c.id === seller.id || (buyer && c.id === buyer.id) || !(fee > 0)) return 0;
    const amt = nice(fee * so.pc);
    seller.budget = Math.round((seller.budget - amt) * 100) / 100;
    c.budget = Math.round((c.budget + amt) * 100) / 100;
    if (c.id === S.user) KM.addNews(S, 'Sonraki satıştan pay', `${p.n}, ${seller.name} takımından ${buyer ? buyer.name : 'başka bir kulübe'} ${KM.money(fee)} bedelle transfer oldu. Sözleşmedeki %${Math.round(so.pc * 100)} pay sayesinde kasamıza ${KM.money(amt)} girdi.`, { from: 'asst', type: 'transfer' });
    return amt;
  };
  KM.payBonus = function (S, p) {
    const u = S.teams[S.user];
    u.budget = Math.round((u.budget - p.ct.mp) * 1000) / 1000;
    S.mkt.mpPaid = Math.round(((S.mkt.mpPaid || 0) + p.ct.mp) * 1000) / 1000;
  };

  // Kiralıkta maaşın paylaşılan kısmı: kiralayan sh oranını, sahibi kalanını öder
  KM.wageOf = (S, p, t) => { const w = KM.ct(S, p).w; return !p.ln ? w : p.ln.o === t.id ? w * (1 - p.ln.sh) : w * p.ln.sh; };
  KM.loanedOut = (S, tid) => Object.values(S.players).filter((p) => p.ln && p.ln.o === tid && p.tm !== tid);
  KM.wageBill = (S, t) => Math.round((KM.squad(S, t).reduce((a, p) => a + KM.wageOf(S, p, t), 0)
    + KM.loanedOut(S, t.id).reduce((a, p) => a + KM.wageOf(S, p, t), 0)) * 100) / 100;
  KM.wageCap = function (S, t) {
    if (!t.wcap) t.wcap = nice(Math.max(t.wageBudget || wbFromRep(t.rep), KM.wageBill(S, t) * 1.12));
    return t.wcap;
  };

  // ---------- dünya: diğer liglerin kulüpleri ----------
  // Yeni kariyerde ve eski kayıt açıldığında bir kez çalışır. Eski kayıtları bozmaz, yalnızca ekler.
  KM.ensureWorld = function (S) {
    if (S.mkt) { const a = upgrade(S), b = KM.tacInit ? KM.tacInit(S) : false; return a || b; }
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
    upgrade(S);
    if (KM.tacInit) KM.tacInit(S);
    return true;
  };

  // Pazar sürüm 2: gerçek kiralıklar oyunun kiralık sistemine geçer, serbest oyuncu havuzu doldurulur
  function upgrade(S) {
    if (S.mkt.v >= 3) return false;
    if (S.mkt.v < 2) upgrade2(S);
    // sürüm 3: gözlemci ağı ve La Liga serbest kalma bedelleri
    S.mkt.v = 3;
    for (const t of Object.values(S.teams)) if (t.lg === 'es1' && t.id !== S.user) for (const id of t.pl) { const p = S.players[id]; if (!p.ln) KM.mkCt(S, t, p, KM.ct(S, p)); }
    if (KM.scoutInit) KM.scoutInit(S);
    return true;
  }
  function upgrade2(S) {
    S.mkt.v = 2;
    for (const p of Object.values(S.players)) {
      if (!p.loan || !p.owner || p.ln || p.joined || !S.teams[p.tm]) continue;
      const o = p.owner.includes(':') ? p.owner.split(':')[1] : p.owner;
      if (!S.teams[o] || o === p.tm) continue;
      const end = S.season;
      if (KM.ct(S, p).end < end) continue;
      p.ln = { o, sh: 1, end, opt: 0 }; // kaynakta kiralık şartları yok: maaşın tamamını kiralayan öder (oyun tahmini)
    }
    if (KM.circStart) KM.circStart(S);
  }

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
  KM.demandEst = (S, p) => demand(S, p, p.tm === FA ? 'free' : 'buy').w;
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
    if (p.ln) return bad(`${from.name} takımında kiralık oynuyor; ${team(S, p.ln.o).name} oyuncusu. Kiralık bitince yeniden dene.`);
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
    // Kendini kulübün üzerinde gören oyuncu ya da parlak genç, çıkış kapısı olarak serbest kalma bedeli ister
    const u = S.teams[S.user];
    n.rcMax = 0;
    if (p.ovr - u.level >= 5 || (p.age <= 22 && p.pot - p.ovr >= 10 && p.ovr >= u.level - 3)) {
      n.rcMax = nice(KM.value(p) * (2.5 + rnd(S, p.id + ':rcmax:' + S.season) * 1.5));
      n.reasons = n.reasons.concat(`Sözleşmesine en fazla ${KM.money(n.rcMax)} serbest kalma bedeli konmasını istiyor.`);
    }
  }

  // Maddelerin maaş talebine etkisi: imza parası ve maç primi taban maaşı düşürür, düşük serbest kalma bedeli oyuncuyu yumuşatır
  KM.CLAUSE = { sb: [0, 0.25, 0.5, 1], mp: [0, 0.3, 0.6], rc: [0, 2, 4, 8] };
  KM.expApps = (S, p) => { const u = S.teams[S.user]; return p.ovr >= u.level ? 28 : p.ovr >= u.level - 4 ? 18 : 8; };
  KM.clauseVals = function (S, pid, y, idx) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid];
    const base = KM.demandFor(n, y);
    return {
      sb: idx.sb ? nice(base * KM.CLAUSE.sb[idx.sb]) : 0,
      mp: idx.mp ? niceW((base / 38) * KM.CLAUSE.mp[idx.mp]) : 0,
      rc: idx.rc ? nice(Math.max(1, KM.value(p) * KM.CLAUSE.rc[idx.rc])) : 0,
    };
  };
  function adjust(S, p, w, y, cl) {
    if (!cl) return w;
    let x = w;
    if (cl.rc) { const ratio = cl.rc / Math.max(0.1, KM.value(p)); x *= 1 - (ratio <= 2.5 ? 0.1 : ratio <= 4.5 ? 0.05 : 0.02); }
    if (cl.mp) x -= cl.mp * KM.expApps(S, p) * 0.85;
    if (cl.sb) x -= cl.sb / y;
    return Math.max(w * 0.6, x);
  }
  KM.demandWith = (S, pid, y, cl) => { const n = S.mkt.neg[pid]; return niceW(adjust(S, S.players[pid], KM.demandFor(n, y), y, cl)); };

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
  KM.bid = function (S, pid, fee, so) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid];
    const u = S.teams[S.user];
    if (!n || n.st !== 'club') return bad('Aktif bir görüşme yok.');
    fee = nice(fee);
    if (!(fee > 0)) return bad('Geçerli bir bedel gir.');
    if (fee > u.budget) return bad(`Bütçen yetmiyor (${KM.money(u.budget)}).`);
    const club = team(S, n.from);
    so = so > 0 ? Math.min(0.3, so) : 0;
    const soF = p.age <= 23 && p.pot - p.ovr >= 5 ? 0.8 : 0.4; // genç ve gelişime açık oyuncuda pay daha değerli
    const eff = fee * (1 + so * soF); // kulübün gözünde teklifin değeri
    n.log.push({ s: 'u', t: `Teklifin: ${KM.money(fee)}${so ? ` + sonraki satıştan %${Math.round(so * 100)} pay` : ''}` });
    if (eff >= n.min || fee >= n.ask) {
      n.fee = fee >= n.ask ? n.ask : fee;
      n.so = fee >= n.ask ? 0 : so;
      n.log.push({ s: 'c', t: `${club.name} ${KM.money(n.fee)} bedeli kabul etti. Sıra oyuncuyla maaş görüşmesinde.` });
      const i = interest(S, p);
      if (!i.ok) { n.log.push({ s: 'p', t: i.why }); breakTalks(S, pid, 6); return { ok: true, res: 'refused', why: i.why }; }
      initTerms(S, p, n, 'buy');
      return { ok: true, res: 'accept' };
    }
    const ratio = eff / n.min;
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
  KM.acceptAsk = (S, pid) => { const n = S.mkt.neg[pid]; return n && n.st === 'club' ? KM.bid(S, pid, n.ask, 0) : bad('Aktif bir görüşme yok.'); };
  KM.soValue = (p) => (p.age <= 23 && p.pot - p.ovr >= 5 ? 0.8 : 0.4);

  // Serbest kalma bedelini öde: kulüp engelleyemez, doğrudan oyuncuyla görüşülür
  KM.canPayClause = function (S, p) {
    const u = S.teams[S.user];
    const rc = p.ct && p.ct.rc;
    if (!rc || p.tm === FA || p.tm === S.user) return bad('Serbest kalma bedeli yok.');
    if (p.ln) return bad('Kiralık oynuyor.');
    if (u.pl.length >= 32) return bad('Kadron dolu (en fazla 32 oyuncu).');
    if (rc > u.budget) return bad(`Bütçen yetmiyor (${KM.money(rc)} gerekli).`);
    const l = locked(S, p.id);
    if (l) return bad(`Görüşmeler koptu. Yeniden ${lockText(S, l)} denenebilir.`);
    const i = interest(S, p);
    if (!i.ok) return i;
    return { ok: true, rc };
  };
  KM.payClause = function (S, pid) {
    const p = S.players[pid];
    const c = KM.canPayClause(S, p);
    if (!c.ok) return c;
    const n = { k: 'buy', exp: absWeek(S) + 3, log: [], from: p.tm, fee: c.rc, so: 0, viaRc: 1 };
    n.log.push({ s: 'c', t: `${team(S, p.tm).name}: serbest kalma bedeli (${KM.money(c.rc)}) ödenirse oyuncuyla görüşmenize engel olamayız.` });
    initTerms(S, p, n, 'buy');
    S.mkt.neg[pid] = n;
    return { ok: true, n };
  };

  // Maaş bütçesi kontrolü (yenilemede eski maaş düşülür)
  KM.wageRoom = function (S, pid) {
    const u = S.teams[S.user];
    const p = S.players[pid];
    const cur = p.tm === S.user ? KM.ct(S, p).w : 0;
    return Math.round((KM.wageCap(S, u) - KM.wageBill(S, u) + cur) * 100) / 100;
  };

  // Oyuncuya maaş ve süre teklifi
  KM.offerTerms = function (S, pid, w, y, cl) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid];
    const u = S.teams[S.user];
    if (!n || n.st !== 'terms') return bad('Aktif bir görüşme yok.');
    w = niceW(w);
    y = clamp(Math.round(y), 1, 5);
    if (!(w > 0)) return bad('Geçerli bir maaş gir.');
    const room = KM.wageRoom(S, pid);
    if (w > room) return bad(`Maaş bütçesini aşıyor. Bu oyuncu için en fazla ${KM.wageText(Math.max(0, room))} ayırabilirsin.`);
    cl = cl || {};
    const cash = (n.k === 'buy' ? n.fee : 0) + (cl.sb || 0);
    if (cash > u.budget) return bad(`Bütçen yetmiyor: ${n.k === 'buy' && n.fee ? 'bonservis ve ' : ''}imza parası için ${KM.money(cash)} gerekli (${KM.money(u.budget)} var).`);
    const extras = [cl.sb ? `${KM.money(cl.sb)} imza parası` : '', cl.mp ? `maç başı ${KM.money(cl.mp)} prim` : '', cl.rc ? `${KM.money(cl.rc)} serbest kalma bedeli` : ''].filter(Boolean);
    n.log.push({ s: 'u', t: `Teklifin: ${KM.wageText(w)}, ${y} yıl${extras.length ? ' + ' + extras.join(', ') : ''}` });
    const need = adjust(S, p, wNeedFor(n, y), y, cl);
    if (n.rcMax && (!cl.rc || cl.rc > n.rcMax)) {
      n.pPat -= 1;
      n.log.push({ s: 'p', t: cl.rc ? `Bu kadar yüksek serbest kalma bedelini kabul etmiyor; en fazla ${KM.money(n.rcMax)}.` : `Serbest kalma bedeli olmadan imzalamak istemiyor (en fazla ${KM.money(n.rcMax)}).` });
    } else if (y < n.y.min || y > n.y.max) {
      n.pPat -= 1;
      n.log.push({ s: 'p', t: y < n.y.min ? `En az ${n.y.min} yıllık sözleşme istiyor.` : `${n.y.max} yıldan uzun bağlanmak istemiyor.` });
    } else if (w >= need) {
      n.log.push({ s: 'p', t: 'Anlaşma sağlandı!' });
      return complete(S, pid, w, y, cl);
    } else if (w < need * 0.8) {
      n.pPat -= 2;
      n.log.push({ s: 'p', t: 'Teklifi çok düşük buldu.' });
    } else {
      n.pPat -= 1;
      n.wAsk = Math.max(n.wMin, niceW(n.wAsk - (n.wAsk - w / (1 + 0.05 * Math.abs(y - n.y.ideal))) * 0.35));
      n.log.push({ s: 'p', t: `Karşı talep: ${KM.wageText(KM.demandWith(S, pid, y, cl))} (${y} yıl${extras.length ? ', bu maddelerle' : ''})` });
    }
    if (n.pPat <= 0) {
      n.log.push({ s: 'p', t: 'Oyuncu görüşmeleri bitirdi.' });
      breakTalks(S, pid, n.k === 'renew' ? 4 : 3);
      if (n.k === 'renew') KM.addNews(S, 'Sözleşme', `${p.n} ile sözleşme görüşmeleri sonuçsuz kaldı.`);
      return { ok: true, res: 'broken' };
    }
    return { ok: true, res: 'counter' };
  };
  KM.acceptDemand = (S, pid, y, cl) => { const n = S.mkt.neg[pid]; return n && n.st === 'terms' ? KM.offerTerms(S, pid, KM.demandWith(S, pid, y, cl), y, cl) : bad('Aktif bir görüşme yok.'); };

  function complete(S, pid, w, y, cl) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid];
    const u = S.teams[S.user];
    cl = cl || {};
    const terms = (ct) => { if (cl.rc) ct.rc = cl.rc; if (cl.mp) ct.mp = cl.mp; return ct; };
    if (cl.sb) u.budget = Math.round((u.budget - cl.sb) * 100) / 100;
    if (n.k === 'renew') {
      p.ct = terms({ w, end: S.season + y, so: p.ct && p.ct.so });
      delete S.mkt.neg[pid];
      KM.addNews(S, 'Sözleşme yenilendi', `${p.n} ile ${KM.ctText(S, p)} tarihine kadar yeni sözleşme imzalandı (${KM.wageText(w)}).`);
      return { ok: true, res: 'done' };
    }
    if (u.pl.length >= 32) return bad('Kadron dolu (en fazla 32 oyuncu).');
    const from = p.tm === FA ? null : team(S, p.tm);
    if (from) {
      u.budget = Math.round((u.budget - n.fee) * 100) / 100;
      from.budget = Math.round((from.budget + n.fee) * 100) / 100;
      KM.sellOn(S, p, n.fee, from, u);
    } else S.mkt.free = S.mkt.free.filter((id) => id !== pid);
    KM.movePlayer(S, p, from, u);
    p.ct = terms({ w, end: S.season + y - (half(S) ? 1 : 0) });
    if (from && n.so) p.ct.so = { c: from.id, pc: n.so };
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
    if (p.ln) return bad('Kiralık oyuncunun sözleşmesi kulübüyle; yenileyemezsin.');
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
    if (p.ln) return bad('Kiralık oyuncunun sözleşmesini feshedemezsin; kiralığı erken bitirebilirsin.');
    const k = keepCheck(S, p);
    if (!k.ok) return k;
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

  function keepCheck(S, p) {
    const u = S.teams[S.user];
    if (u.pl.length <= 16) return bad('Kadronda en az 16 oyuncu kalmalı.');
    if (p.pos === 'GK' && KM.squad(S, u).filter((x) => x.pos === 'GK').length <= 2) return bad('En az 2 kalecin kalmalı.');
    return { ok: true };
  }

  function release(S, p, from) {
    KM.movePlayer(S, p, from, null);
    delete p.ln; delete p.tl; delete p.ll;
    p.tm = FA;
    p.faSince = S.season;
    p.ct = { w: p.ct ? p.ct.w : KM.fairWage(S, p, from), end: S.season };
    delete S.mkt.neg[p.id];
    S.mkt.offers = S.mkt.offers.filter((o) => o.pid !== p.id);
    if (!S.mkt.free.includes(p.id)) S.mkt.free.push(p.id);
  }
  KM.releasePlayer = release;

  // ---------- transfer ve kiralık listesi ----------
  // Listedeki oyunculara teklifler kendiliğinden gelir (her hafta yüksek olasılıkla)
  KM.setList = function (S, pid, kind, on) {
    const p = S.players[pid];
    if (!p || p.tm !== S.user) return bad('Bu oyuncu senin takımında değil.');
    if (p.ln) return bad('Kiralık oyuncuyu listeye koyamazsın.');
    const f = kind === 'loan' ? 'll' : 'tl';
    if (on) p[f] = 1; else delete p[f];
    return { ok: true };
  };

  // ---------- gelen teklifler ----------
  const nOffers = (S) => S.mkt.offers.length;
  const recentlyRejected = (S, pid) => S.sold[pid] && absWeek(S) - S.sold[pid] < 3;

  KM.makeOffer = function (S, pid, force, listed) {
    const p = S.players[pid];
    const u = S.teams[S.user];
    const v = KM.value(p);
    const left = KM.seasonsLeft(S, p);
    const cf = left <= 0 ? 0.55 : left === 1 ? 0.8 : 1;
    const buyers = Object.values(S.teams).filter((t) => t.id !== S.user && t.budget >= v * cf * 0.8 && t.pl.length < 30
      && (listed ? p.ovr >= t.level - 8 : t.rep >= u.rep - 15 && p.ovr >= t.level - 4) && p.ovr <= t.level + 12);
    if (!buyers.length || (!force && Math.random() < 0.3)) return null;
    // kulüp gücü oyuncuya yakın olanlar daha istekli
    buyers.sort((a, b) => Math.abs(a.level - p.ovr) - Math.abs(b.level - p.ovr));
    const b = buyers[Math.min(buyers.length - 1, Math.floor(Math.random() * Math.min(6, buyers.length)))];
    const lf = listed ? 0.88 : 1; // satılık listesindeki oyuncu için alıcılar daha az öder
    let fee = nice(Math.min(b.budget, v * cf * lf * (0.78 + Math.random() * 0.3)));
    const max = nice(Math.min(b.budget, fee * (1.1 + Math.random() * 0.25)));
    if (fee <= 0) return null;
    const o = { id: 'o' + S.mkt.seq++, k: 'buy', pid, from: b.id, fee, max: Math.max(max, fee), round: 0, exp: absWeek(S) + 2, wk: S.week + 1, log: [{ s: 'c', t: `${b.name}, ${p.n} için ${KM.money(fee)} teklif etti.` }] };
    S.mkt.offers.unshift(o);
    return o;
  };

  // Kiralık teklifi: kiralayan kulüp maaşın sh oranını öder, isterse satın alma opsiyonu koyar
  KM.makeLoanOffer = function (S, pid) {
    const p = S.players[pid];
    const u = S.teams[S.user];
    const w = KM.ct(S, p).w;
    if (KM.ct(S, p).end < S.season) return null;
    const cl = Object.values(S.teams).filter((t) => t.id !== S.user && t.pl.length < 30 && t.rep <= u.rep + 5
      && p.ovr >= t.level - 5 && p.ovr <= t.level + 10 && t.budget >= w * 0.5);
    if (!cl.length) return null;
    cl.sort((a, b) => Math.abs(a.level + 2 - p.ovr) - Math.abs(b.level + 2 - p.ovr));
    const b = cl[Math.floor(Math.random() * Math.min(5, cl.length))];
    const fit = p.ovr - b.level;
    const sh = clamp(Math.round((0.5 + fit / 20 + (Math.random() - 0.3) * 0.4) * 4) / 4, 0.25, 1);
    const fee = fit >= 0 && Math.random() < 0.5 ? nice(KM.value(p) * (0.04 + Math.random() * 0.05)) : 0;
    const opt = p.age >= 20 && Math.random() < 0.35 ? nice(KM.value(p) * (1 + Math.random() * 0.2)) : 0;
    const o = { id: 'o' + S.mkt.seq++, k: 'loan', pid, from: b.id, sh, fee: fee >= 0.05 ? fee : 0, opt, exp: absWeek(S) + 2, wk: S.week + 1, log: [] };
    o.log.push({ s: 'c', t: `${b.name}, ${p.n} oyuncusunu sezon sonuna kadar kiralamak istiyor. Maaşının %${Math.round(sh * 100)} kısmını ödeyecek${o.fee ? `, ${KM.money(o.fee)} kiralama bedeli verecek` : ''}.${opt ? ` Sözleşmeye ${KM.money(opt)} satın alma opsiyonu konmasını istiyor.` : ''}` });
    S.mkt.offers.unshift(o);
    return o;
  };

  KM.acceptOffer = function (S, oid, amount, so) {
    const o = S.mkt.offers.find((x) => x.id === oid);
    if (!o) return bad('Teklif artık geçerli değil.');
    if (!S.players[o.pid] || S.players[o.pid].tm !== S.user) { S.mkt.offers = S.mkt.offers.filter((x) => x.id !== oid); return bad('Oyuncu artık senin takımında değil.'); }
    if (o.k === 'loan') return loanOut(S, o);
    const fee = amount != null ? amount : o.fee;
    so = so > 0 ? Math.min(0.3, so) : 0;
    if (so && fee * (1 + so * 0.5) > o.max) {
      o.log.push({ s: 'u', t: `Sonraki satıştan %${Math.round(so * 100)} pay istedin.` });
      o.log.push({ s: 'c', t: `${team(S, o.from).name}: bu bedelle sonraki satıştan pay vermeyiz.` });
      return bad(`${team(S, o.from).name} bu bedelle sonraki satıştan pay vermiyor. Payı kaldır ya da bedeli düşür.`);
    }
    const r = KM.sell(S, o.pid, o.from, fee);
    if (r.ok && so) S.players[o.pid].ct.so = { c: S.user, pc: so };
    if (r.ok) {
      S.mkt.offers = S.mkt.offers.filter((x) => x.pid !== o.pid);
      delete S.mkt.neg[o.pid];
      const p = S.players[o.pid];
      p.joined = S.season; p.joinedWk = S.week;
      delete p.tl; delete p.ll;
    }
    return r;
  };
  KM.rejectOffer = function (S, oid) {
    const o = S.mkt.offers.find((x) => x.id === oid);
    S.mkt.offers = S.mkt.offers.filter((x) => x.id !== oid);
    if (o) S.sold[o.pid] = absWeek(S);
    return { ok: true };
  };
  // Karşı teklif: alıcının gizli üst sınırı içinde kalırsa satış hemen gerçekleşir
  KM.counterOffer = function (S, oid, amount, so) {
    const o = S.mkt.offers.find((x) => x.id === oid);
    if (!o) return bad('Teklif artık geçerli değil.');
    if (o.k === 'loan') return bad('Kiralık tekliflerine karşı teklif verilemez.');
    amount = nice(amount);
    const b = team(S, o.from);
    if (!(amount > o.fee)) return bad('Karşı teklif mevcut tekliften yüksek olmalı.');
    so = so > 0 ? Math.min(0.3, so) : 0;
    o.log.push({ s: 'u', t: `İstediğin: ${KM.money(amount)}${so ? ` + sonraki satıştan %${Math.round(so * 100)} pay` : ''}` });
    const eff = amount * (1 + so * 0.5);
    if (eff <= o.max) {
      o.log.push({ s: 'c', t: `${b.name} kabul etti.` });
      const r = KM.acceptOffer(S, oid, amount, so);
      return r.ok ? { ok: true, res: 'sold', amount } : r;
    }
    if (eff <= o.max * 1.2 && o.round < 2) {
      o.round++;
      o.fee = nice(o.fee + (o.max - o.fee) * (o.round === 1 ? 0.6 : 1));
      o.log.push({ s: 'c', t: o.fee >= o.max ? `Son teklifimiz: ${KM.money(o.fee)}` : `Yeni teklif: ${KM.money(o.fee)}` });
      return { ok: true, res: 'counter', fee: o.fee };
    }
    o.log.push({ s: 'c', t: `${b.name} teklifini geri çekti.` });
    S.mkt.offers = S.mkt.offers.filter((x) => x.id !== oid);
    S.sold[o.pid] = absWeek(S);
    return { ok: true, res: 'withdrawn' };
  };

  // ---------- kiralık: ortak ----------
  // ln: { o: sahibi kulüp, sh: kiralayanın ödediği maaş oranı, end: kiralığın bittiği sezon, opt: satın alma opsiyonu (0 = yok) }
  KM.doLoan = function (S, p, from, to, sh, end, opt, fee) {
    KM.movePlayer(S, p, from, to);
    p.ln = { o: from.id, sh, end, opt: opt || 0 };
    if (fee) { to.budget = Math.round((to.budget - fee) * 100) / 100; from.budget = Math.round((from.budget + fee) * 100) / 100; }
    p.lnWk = absWeek(S);
    delete p.tl; delete p.ll;
    S.mkt.offers = S.mkt.offers.filter((o) => o.pid !== p.id);
    delete S.mkt.neg[p.id];
  };
  // Kiralık biter: oyuncu kulübüne döner
  KM.endLoan = function (S, p) {
    const from = team(S, p.tm), owner = team(S, p.ln.o);
    delete p.ln; delete p.lnWk;
    KM.movePlayer(S, p, from, owner);
    if (from) KM.autoLineup(S, from);
  };

  function loanOut(S, o) {
    const p = S.players[o.pid];
    const u = S.teams[S.user], b = team(S, o.from);
    const k = keepCheck(S, p);
    if (!k.ok) return k;
    KM.doLoan(S, p, u, b, o.sh, S.season, o.opt, o.fee);
    KM.autoLineup(S, u); KM.autoLineup(S, b);
    KM.addNews(S, 'Kiralık', `${p.n} sezon sonuna kadar ${b.name} takımına kiralandı. Maaşının %${Math.round(o.sh * 100)} kısmını ${b.name} ödeyecek${o.fee ? `; kiralama bedeli ${KM.money(o.fee)}` : ''}.${o.opt ? ` ${KM.money(o.opt)} satın alma opsiyonu var.` : ''}`, { from: 'asst', type: 'loan' });
    return { ok: true, res: 'loaned' };
  }

  // ---------- kiralık alma ----------
  KM.canLoan = function (S, p) {
    const u = S.teams[S.user];
    if (p.tm === FA) return bad('Serbest oyuncu kiralanamaz; sözleşme teklif edebilirsin.');
    if (p.tm === S.user) return bad('Bu oyuncu zaten senin takımında.');
    if (u.pl.length >= 32) return bad('Kadron dolu (en fazla 32 oyuncu).');
    const l = locked(S, p.id);
    if (l) return bad(`Görüşmeler koptu. Yeniden ${lockText(S, l)} denenebilir.`);
    const from = team(S, p.tm);
    if (p.ln) return bad(`Zaten ${from.name} takımında kiralık oynuyor.`);
    if (S.week >= S.fixtures.length - 4) return bad('Sezonun bitmesine çok az kaldı; kiralık için yeni sezonu bekle.');
    if (from.pl.length <= 18) return bad(`${from.name} kadrosu çok dar, oyuncu kiralamıyor.`);
    if (p.pos === 'GK' && KM.squad(S, from).filter((x) => x.pos === 'GK').length <= 2) return bad(`${from.name} kalecisini kiralamıyor.`);
    const v = KM.clubValuation(S, p);
    if (v.key) return bad(`${from.name} kilit oyuncusunu kiralamıyor.`);
    const rank = KM.squad(S, from).filter((x) => x.ovr > p.ovr).length; // kadrodaki sırası
    if ((from.xi.includes(p.id) || rank < 14) && p.age > 21) return bad(`${p.n}, ${from.name} için as kadro oyuncusu; kiralık vermiyorlar.`);
    if (from.xi.includes(p.id)) return bad(`${p.n} ${from.name} takımında ilk 11 oynuyor; kiralık vermiyorlar.`);
    if (KM.seasonsLeft(S, p) < 0) return bad('Sözleşmesi bitiyor.');
    if (p.joined === S.season && p.joinedWk != null && S.week - p.joinedWk < 4) return bad(`${from.name} oyuncuyu yeni aldı.`);
    if ((from.rep - u.rep >= 30 && p.ovr >= 75) || (p.age > 23 && from.rep - u.rep >= 20)) return bad(`${p.n} kulübünüze kiralık gelmeyi düşünmüyor.`);
    return { ok: true };
  };

  // Kulübün kiralık şartları (gizli değil, açıkça söylenir)
  function loanNeeds(S, p) {
    const t = team(S, p.tm);
    const fit = p.ovr - t.level;
    let sh = 0.5 + fit / 30 + (rnd(S, p.id + ':lsh:' + S.season) - 0.5) * 0.3 + (p.age >= 29 ? 0.15 : 0);
    sh = clamp(Math.ceil(sh * 4) / 4, 0.25, 1);
    const fee = KM.value(p) * (fit >= -4 ? 0.1 : fit >= -8 ? 0.05 : 0) * (p.age <= 21 ? 0.7 : 1);
    const opt = p.age >= 19 && p.pot - p.ovr < 12 ? nice(KM.clubValuation(S, p).min * 1.15) : 0; // çok parlak gençlere opsiyon koymazlar
    return { sh, fee: fee < 0.1 ? 0 : nice(fee), opt };
  }
  const loanRem = (S, d) => d - S.week / (S.fixtures.length || 34); // kalan sezon payı
  KM.loanDurations = (S, p) => (KM.ct(S, p).end >= S.season + 1 ? [1, 2] : [1]);
  KM.loanFeeFor = (n, d) => (n.need.fee ? nice(n.need.fee * (d === 2 ? 1.7 : 1)) : 0);

  KM.startLoan = function (S, pid) {
    const p = S.players[pid];
    const ex = S.mkt.neg[pid];
    if (ex && ex.k === 'loan') return { ok: true, n: ex };
    if (ex) return bad('Bu oyuncu için transfer görüşmesi sürüyor.');
    const c = KM.canLoan(S, p);
    if (!c.ok) return c;
    const need = loanNeeds(S, p);
    const n = { k: 'loan', st: 'loan', from: p.tm, need, pat: 3, exp: absWeek(S) + 3, log: [] };
    n.log.push({ s: 'c', t: `${team(S, p.tm).name}: maaşının %${Math.round(need.sh * 100)} kısmını ödemen${need.fee ? ` ve ${KM.money(need.fee)} kiralama bedeli` : ''} şartıyla kiralarız.${need.opt ? ` Satın alma opsiyonu: ${KM.money(need.opt)}.` : ' Satın alma opsiyonu vermiyoruz.'}` });
    S.mkt.neg[pid] = n;
    return { ok: true, n };
  };

  KM.loanBid = function (S, pid, sh, fee, d) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid];
    const u = S.teams[S.user];
    if (!n || n.k !== 'loan') return bad('Aktif bir kiralık görüşmesi yok.');
    sh = clamp(Math.round(sh * 4) / 4, 0.25, 1);
    fee = fee > 0 ? nice(fee) : 0;
    d = KM.loanDurations(S, p).includes(d) ? d : 1;
    const w = KM.ct(S, p).w;
    if (fee > u.budget) return bad(`Bütçen yetmiyor (${KM.money(u.budget)}).`);
    const room = KM.wageRoom(S, pid);
    if (w * sh > room) return bad(`Maaş payı limiti aşıyor. Bu oyuncu için en fazla ${KM.wageText(Math.max(0, room))} ayırabilirsin.`);
    const club = team(S, n.from);
    const reqFee = KM.loanFeeFor(n, d);
    const rem = loanRem(S, d);
    n.log.push({ s: 'u', t: `Teklifin: maaşın %${Math.round(sh * 100)}, ${fee ? KM.money(fee) + ' bedel' : 'bedelsiz'}, ${d === 2 ? 'gelecek sezon sonuna kadar' : 'sezon sonuna kadar'}` });
    const val = fee - reqFee + (sh - n.need.sh) * w * rem; // kulübün gözünde fark (milyon €)
    if (sh >= n.need.sh - 0.25 && val >= -0.02) return completeLoan(S, pid, sh, fee, d);
    const far = val < -(reqFee * 0.5 + 0.25 * w * rem) || sh < n.need.sh - 0.25;
    n.pat -= far ? 2 : 1;
    if (n.pat <= 0) {
      n.log.push({ s: 'c', t: `${club.name} görüşmeleri sonlandırdı.` });
      breakTalks(S, pid, 3);
      return { ok: true, res: 'broken' };
    }
    if (n.need.fee) n.need.fee = nice(Math.max(n.need.fee * 0.85, 0.05));
    n.log.push({ s: 'c', t: far ? 'Teklif çok uzak. Şartlarımız belli.' : `Maaşın %${Math.round(n.need.sh * 100)} kısmı${KM.loanFeeFor(n, d) ? ` ve ${KM.money(KM.loanFeeFor(n, d))} bedel` : ''} olursa anlaşırız.` });
    return { ok: true, res: 'counter' };
  };
  KM.acceptLoanAsk = (S, pid, d) => { const n = S.mkt.neg[pid]; return n && n.k === 'loan' ? KM.loanBid(S, pid, n.need.sh, KM.loanFeeFor(n, d), d) : bad('Aktif bir kiralık görüşmesi yok.'); };

  function completeLoan(S, pid, sh, fee, d) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid];
    const u = S.teams[S.user], from = team(S, n.from);
    // genç oyuncu forma şansı arar
    const better = KM.squad(S, u).filter((x) => x.pos === p.pos && x.ovr >= p.ovr + 3).length;
    if (p.age <= 23 && better >= 2) {
      n.log.push({ s: 'c', t: `${from.name} kabul etti.` });
      n.log.push({ s: 'p', t: `${p.n}: “Orada forma şansı bulamam.” Oyuncu kiralığa yanaşmadı.` });
      breakTalks(S, pid, 6);
      return { ok: true, res: 'refused' };
    }
    KM.doLoan(S, p, from, u, sh, S.season + d - 1, n.need.opt, fee);
    p.joined = S.season; p.joinedWk = S.week;
    KM.autoLineup(S, from);
    KM.addNews(S, 'Kiralık', `${p.n}, ${from.name} takımından ${d === 2 ? 'gelecek sezon sonuna' : 'sezon sonuna'} kadar kiralandı. Maaşının %${Math.round(sh * 100)} kısmını ödüyoruz${fee ? `; kiralama bedeli ${KM.money(fee)}` : ''}.${p.ln.opt ? ` Satın alma opsiyonu: ${KM.money(p.ln.opt)}.` : ''}`, { from: 'asst', type: 'loan' });
    return { ok: true, res: 'done' };
  }

  // Opsiyonu kullan: oyuncu kalıcı olarak kadroya geçer
  KM.canOption = function (S, p) {
    const u = S.teams[S.user];
    if (!p.ln || p.tm !== S.user || !p.ln.opt) return bad('Bu oyuncu için satın alma opsiyonu yok.');
    if (p.ln.opt > u.budget) return bad(`Opsiyon için bütçen yetmiyor (${KM.money(p.ln.opt)} gerekli).`);
    const extra = KM.ct(S, p).w * (1 - p.ln.sh);
    const room = Math.round((KM.wageCap(S, u) - KM.wageBill(S, u)) * 100) / 100;
    if (extra > room + 0.001) return bad(`Maaşın tamamını ödemek limiti aşıyor (${KM.wageText(extra)} ek yük, yer ${KM.wageText(Math.max(0, room))}).`);
    return { ok: true, cost: p.ln.opt };
  };
  KM.exerciseOption = function (S, pid) {
    const p = S.players[pid];
    const c = KM.canOption(S, p);
    if (!c.ok) return c;
    const u = S.teams[S.user], owner = team(S, p.ln.o);
    u.budget = Math.round((u.budget - c.cost) * 100) / 100;
    owner.budget = Math.round((owner.budget + c.cost) * 100) / 100;
    KM.sellOn(S, p, c.cost, owner, u);
    delete p.ln; delete p.lnWk;
    const ct = KM.ct(S, p);
    if (ct.end < S.season + 1) ct.end = S.season + 2;
    p.joined = S.season; p.joinedWk = S.week;
    KM.addNews(S, 'Transfer', `${p.n} için satın alma opsiyonu kullanıldı. ${KM.money(c.cost)} karşılığında ${owner.name} takımından kalıcı olarak alındı. Sözleşme: ${KM.ctText(S, p)}.`, { from: 'asst', type: 'transfer' });
    return { ok: true, cost: c.cost };
  };
  // Kiralığı erken bitir (bedel geri alınmaz)
  KM.cancelLoan = function (S, pid) {
    const p = S.players[pid];
    if (!p.ln || p.tm !== S.user) return bad('Bu oyuncu sende kiralık değil.');
    const k = keepCheck(S, p);
    if (!k.ok) return k;
    const owner = team(S, p.ln.o);
    KM.endLoan(S, p);
    KM.autoLineup(S, S.teams[S.user]);
    KM.addNews(S, 'Kiralık', `${p.n} kiralık süresi dolmadan ${owner.name} takımına geri gönderildi.`, { from: 'asst', type: 'loan' });
    return { ok: true };
  };

  // ---------- haftalık işler ----------
  KM.mktWeek = function (S) {
    if (!S.mkt) return;
    const now = absWeek(S);
    for (const [pid, n] of Object.entries(S.mkt.neg)) if (n.exp < now || !S.players[pid]) delete S.mkt.neg[pid];
    for (const [pid, l] of Object.entries(S.mkt.lock)) if (l <= now) delete S.mkt.lock[pid];
    const gone = S.mkt.offers.filter((o) => o.exp < now || !S.players[o.pid] || S.players[o.pid].tm !== S.user || S.players[o.pid].ln);
    S.mkt.offers = S.mkt.offers.filter((o) => !gone.includes(o));
    const u = S.teams[S.user];
    const n = S.fixtures.length;
    const open = S.week < n - 2;
    const has = (pid) => S.mkt.offers.some((o) => o.pid === pid);
    const squad = KM.squad(S, u).filter((p) => !p.ln);
    const tell = (o) => {
      const p = S.players[o.pid], b = S.teams[o.from];
      if (o.k === 'loan') KM.addNews(S, 'Kiralık teklifi', `${b.name}, ${p.n} oyuncusunu kiralamak istiyor (maaşın %${Math.round(o.sh * 100)} kısmını ödeyecek${o.fee ? `, ${KM.money(o.fee)} bedel` : ''}). Transfer > Teklifler bölümünden yanıtla.`, { from: 'asst', type: 'offer', offer: o.id });
      else KM.addNews(S, 'Transfer teklifi', `${b.name}, ${p.n} için ${KM.money(o.fee)} teklif etti. Transfer > Teklifler bölümünden yanıtla.`, { from: 'asst', type: 'offer', offer: o.id });
    };
    if (open) {
      // listedeki oyuncular
      for (const p of squad) {
        if (nOffers(S) >= 8 || has(p.id) || recentlyRejected(S, p.id)) continue;
        if (p.tl && Math.random() < 0.45) { const o = KM.makeOffer(S, p.id, true, true); if (o) { tell(o); continue; } }
        if (p.ll && Math.random() < 0.4) { const o = KM.makeLoanOffer(S, p.id); if (o) tell(o); }
      }
      // kendiliğinden gelen teklifler
      if (nOffers(S) < 5 && Math.random() < 0.3) {
        const cand = squad.filter((p) => !has(p.id) && p.joined !== S.season && !recentlyRejected(S, p.id));
        if (cand.length) {
          let tot = 0;
          const wts = cand.map((p) => (tot += Math.pow(1.12, p.ovr - 60) * (p.age <= 25 ? 1.5 : 1)));
          const x = Math.random() * tot;
          const p = cand[wts.findIndex((w) => w >= x)];
          const o = KM.makeOffer(S, p.id, true);
          if (o) tell(o);
        }
      }
      // forma bulamayan gençler için kiralık talebi
      if (nOffers(S) < 6 && Math.random() < 0.08) {
        const yg = squad.filter((p) => p.age <= 21 && !u.xi.includes(p.id) && !u.bench.includes(p.id) && !has(p.id) && !recentlyRejected(S, p.id));
        if (yg.length) { const o = KM.makeLoanOffer(S, yg[Math.floor(Math.random() * yg.length)].id); if (o) tell(o); }
      }
    }
    // sözleşmesi bitecek oyuncular için uyarı
    if (S.week === Math.floor(n / 2) || S.week === n - 6) {
      const exp = squad.filter((p) => KM.seasonsLeft(S, p) <= 0);
      if (exp.length) KM.addNews(S, 'Sözleşmesi bitenler', `Sezon sonunda sözleşmesi bitecek oyuncular: ${exp.map((p) => p.n).join(', ')}. Yenilemezsen serbest kalacaklar.`, { from: 'asst', type: 'contract' });
    }
    // kiralık oyuncular: dönüş uyarısı ve gelişim raporu
    if (S.week === n - 4) {
      const back = KM.squad(S, u).filter((p) => p.ln && p.ln.end <= S.season);
      if (back.length) KM.addNews(S, 'Kiralık oyuncular dönüyor', `Sezon sonunda kulüplerine dönecekler: ${back.map((p) => p.n + (p.ln.opt ? ` (opsiyon ${KM.money(p.ln.opt)})` : '')).join(', ')}.${back.some((p) => p.ln.opt) ? ' Kalıcı almak istersen sezon bitmeden opsiyonu kullan.' : ''}`, { from: 'asst', type: 'loan' });
    }
    if (S.week > 0 && S.week % 8 === 0) {
      const out = KM.loanedOut(S, S.user);
      if (out.length) KM.addNews(S, 'Kiralıktaki oyuncularımız', out.map((p) => `${p.n} (${team(S, p.tm).name}): ${p.s.app} maç, ${p.s.g} gol${p.s.app ? `, ortalama ${(p.s.rt / p.s.app).toFixed(1)}` : ''}`).join('. ') + '.', { from: 'asst', type: 'loan' });
    }
    if (KM.circWeek) KM.circWeek(S);
    if (KM.scoutWeek) KM.scoutWeek(S);
  };

  // ---------- sezon sonu ----------
  KM.mktSeasonEnd = function (S) {
    if (!S.mkt) return;
    if (KM.scoutSeasonEnd) KM.scoutSeasonEnd(S);
    const r = Math.random;
    const notes = [];
    // biten kiralıklar: yapay zekâ kulübü opsiyonu kullanabilir, yoksa oyuncu döner
    for (const p of Object.values(S.players)) {
      if (!p.ln || p.ln.end > S.season) continue;
      const b = team(S, p.tm), owner = team(S, p.ln.o);
      if (!b || !owner) { delete p.ln; continue; }
      const avg = p.s.app ? p.s.rt / p.s.app : 0;
      if (b.id !== S.user && p.ln.opt && b.budget >= p.ln.opt && (avg >= 6.7 || p.ovr >= b.level) && p.s.app >= 8 && r() < 0.7) {
        b.budget = Math.round((b.budget - p.ln.opt) * 100) / 100;
        owner.budget = Math.round((owner.budget + p.ln.opt) * 100) / 100;
        if (owner.id === S.user) notes.push(`${b.name}, ${p.n} için ${KM.money(p.ln.opt)} satın alma opsiyonunu kullandı.`);
        const ct = KM.ct(S, p);
        KM.sellOn(S, p, p.ln.opt, owner, b);
        if (ct.end <= S.season) p.ct = KM.mkCt(S, b, p, { w: Math.max(ct.w, KM.fairWage(S, p, b)), end: S.season + rint(r, 2, 3) });
        delete p.ln; delete p.lnWk;
        continue;
      }
      if (owner.id === S.user) notes.push(`${p.n} kiralık döndü (${b.name}: ${p.s.app} maç, ${p.s.g} gol).`);
      if (b.id === S.user) notes.push(`${p.n} kulübü ${owner.name} takımına döndü.`);
      KM.endLoan(S, p);
    }
    if (notes.length) KM.addNews(S, 'Kiralıklar sona erdi', notes.join(' '), { from: 'asst', type: 'loan' });
    // serbest oyuncular: yaşlanır; yaşlılar ve uzun süre kulüpsüz kalanlar futbolu bırakır
    for (const id of S.mkt.free.slice()) {
      const p = S.players[id];
      if (!p) { S.mkt.free = S.mkt.free.filter((x) => x !== id); continue; }
      p.age++;
      p.s = { app: 0, g: 0, a: 0, rt: 0 };
      if (p.age >= 30) p.ovr = Math.max(45, p.ovr - rint(r, 0, 2));
      if (p.age >= 35 || S.season - (p.faSince || S.season) >= 2 || (p.gen && S.season - (p.faSince || S.season) >= 1 && r() < 0.5)) {
        S.mkt.free = S.mkt.free.filter((x) => x !== id);
        if (KM.onRetire) KM.onRetire(S, p, null);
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
        else p.ct = KM.mkCt(S, t, p, { w: Math.max(ct.w, KM.fairWage(S, p, t)), end: S.season + rint(r, 1, 3), so: ct.so });
      }
    }
    if (leaving.length) KM.addNews(S, 'Sözleşmesi biten oyuncular', `Sözleşmeleri sona eren ${leaving.join(', ')} kulüpten ayrıldı.`);
    for (const p of Object.values(S.players)) delete p.ll;
    S.mkt.mpLast = S.mkt.mpPaid || 0;
    S.mkt.mpPaid = 0;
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
        c.ct = KM.mkCt(S, t, c, { w: KM.fairWage(S, c, t), end: S.season + 1 + rint(Math.random, 0, 1) });
        delete c.faSince;
        have++;
      }
    }
  };
})();
