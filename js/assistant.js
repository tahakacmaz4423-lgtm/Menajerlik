/* Kulüp Menajeri 26 — yardımcı antrenör
 * Gelen kutusuna mesaj bırakır: sakatlık raporu, iyileşenler, her maç öncesi rakip analizi ve taktik önerisi.
 * Yardımcı antrenörün adı her kariyerde rastgele üretilir (kurgusal kişi).
 */
(function () {
  const KM = globalThis.KM;

  // Eski kayıtlarda ve yeni kariyerde bir kez çalışır
  KM.ensureStaff = function (S) {
    if (S.staff) return false;
    const n = KM.genName(Math.random);
    S.staff = { asst: { n }, lastAn: null };
    KM.addNews(S, 'Merhaba hocam', `Ben ${n}, yardımcı antrenörünüzüm. Sakatlıkları, oyuncularımıza gelen teklifleri ve her maçtan önce rakip analizini buradan size ileteceğim.`, { from: 'asst', type: 'hello' });
    KM.sendAnalysis(S);
    return true;
  };

  // İlk 11'in hat güçleri (savunma / orta saha / hücum / kaleci)
  KM.lines = function (S, t) {
    const slots = KM.FORMATIONS[t.formation] || [];
    const g = { K: [], D: [], O: [], F: [] };
    t.xi.forEach((id, i) => {
      const p = S.players[id];
      if (!p || !slots[i]) return;
      g[KM.POS_GROUP[slots[i].p]].push(KM.effOvr(p, slots[i].p, false));
    });
    const avg = (a) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 : 0);
    return { k: avg(g.K), d: avg(g.D), m: avg(g.O), a: avg(g.F) };
  };

  // Rakibin oyun kimliğine karşı öneri: [gözlem, gerekçe, talimatlar]
  const ADV = {
    pos: ['Topu bize bırakmak istemiyorlar; kısa paslarla sabırla oynuyorlar.', 'Derinde kompakt durup topu kazanınca hızlı kontraya çıkalım.', { line: 0, press: 0, counter: 1, pass: 2 }],
    gp: ['Önde çok agresif baskı yapıyorlar, savunma hatları yüksek.', 'Presi direkt paslarla atlatıp savunmalarının arkasına koşalım; forvette hız önemli.', { pass: 2, tempo: 2, counter: 1 }],
    ctr: ['Geride bekleyip hızlı kontra arıyorlar.', 'Sabırlı oynayalım, top kaybında karşı presle kontrayı doğmadan keselim.', { tempo: 0, cpress: 1, line: 1 }],
    wing: ['Kanatlardan bindirip ceza sahasına orta yağdırıyorlar.', 'Savunmayı ceza sahası çevresinde derin tutalım, ikili mücadelede sert olalım.', { line: 0, tackle: 2 }],
    dir: ['Uzun toplarla forvetlerini arıyor, ikinci toplara basıyorlar.', 'Savunma hattını derin tutup ikinci toplarda sert olalım; topu yerde tutalım.', { line: 0, tackle: 2, pass: 0 }],
    blk: ['Derin blokla kapanıyorlar, alan vermiyorlar.', 'Topa sahip olup geniş oynayalım; ortalar ve uzaktan şutlarla kilidi açmaya çalışalım.', { width: 2, final: 2, shoot: 2, pass: 0 }],
  };

  KM.sendAnalysis = function (S) {
    if (!S.staff) return null;
    const m = KM.userMatch(S);
    if (!m) return null;
    const key = S.season * 100 + S.week;
    if (S.staff.lastAn === key) return null;
    S.staff.lastAn = key;
    const u = S.teams[S.user];
    const home = m.h === S.user;
    const o = S.teams[home ? m.a : m.h];
    KM.autoLineup(S, o); // rakibin muhtemel 11'i
    const table = KM.table(S);
    const posOf = (id) => table.findIndex((r) => r.id === id) + 1;
    const oRow = table.find((r) => r.id === o.id);
    const form = oRow.form.slice(-5);
    const rUs = Math.round(KM.lineupStrength(S, u) * 10) / 10;
    const rThem = Math.round(KM.lineupStrength(S, o) * 10) / 10;
    const lu = KM.lines(S, u), lt = KM.lines(S, o);
    const xi = o.xi.map((id) => S.players[id]).filter(Boolean);
    const keyP = xi.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 3);
    const scorer = KM.squad(S, o).filter((p) => p.s.g > 0).sort((a, b) => b.s.g - a.s.g)[0];
    if (scorer && !keyP.includes(scorer)) keyP.push(scorer);
    const out = KM.squad(S, o).sort((a, b) => b.ovr - a.ovr).slice(0, 18).filter((p) => p.inj > 0 || p.ban > 0)
      .map((p) => ({ n: p.n, r: p.ban > 0 ? 'cezalı' : (p.injT || 'sakat').toLocaleLowerCase('tr') }));
    let last = null;
    for (let w = 0; w < S.week; w++) {
      const f = S.fixtures[w].find((x) => (x.h === S.user && x.a === o.id) || (x.a === S.user && x.h === o.id));
      if (f && f.hg != null) last = { h: f.h, hg: f.hg, ag: f.ag, wk: w + 1 };
    }

    // öneri: rakibin oyun kimliğine ve güç farkına göre
    const diff = rUs - rThem;
    const notes = [];
    const sty = KM.aiStyle ? KM.aiStyle(o) : null;
    const set = sty ? { ...(ADV[sty][2]) } : {};
    set.men = diff >= 3 ? 3 : diff <= -3 ? 1 : 2;
    if (sty) notes.push(ADV[sty][0]);
    if (lt.m < lu.m - 2 && set.press == null && set.line !== 0) { set.press = 2; notes.push('Orta sahaları bizden zayıf; önde baskı yaparsak top kaptırırlar.'); }
    else if (lt.a > lu.d + 2 && set.line == null) { set.line = 0; notes.push('Hücum hatları savunmamızdan güçlü; hattı geri çekip arkamızda alan bırakmayalım.'); }
    if (lu.a - lt.d >= 3) notes.push('Savunmaları zayıf halka; hücumda gol şansımız yüksek.');
    if (lt.m - lu.m >= 3) notes.push('Orta sahada üstünler; topa sahip olmakta zorlanabiliriz.');
    const wins = form.filter((x) => x === 'G').length, losses = form.filter((x) => x === 'M').length;
    if (form.length >= 3 && wins >= 4) notes.push(`Rakip formda: son ${form.length} maçta ${wins} galibiyet.`);
    else if (form.length >= 3 && losses >= 3) notes.push(`Rakip kötü gidiyor: son ${form.length} maçta ${losses} mağlubiyet.`);
    if (out.length) notes.push(`Eksikleri var: ${out.map((x) => `${x.n} (${x.r})`).join(', ')}.`);
    const ourOut = KM.squad(S, u).filter((p) => p.inj > 0 || p.ban > 0);
    if (ourOut.length) notes.push(`Bizde forma giyemeyecekler: ${ourOut.map((p) => p.n).join(', ')}.`);
    if (last) {
      const usG = last.h === S.user ? last.hg : last.ag, thG = last.h === S.user ? last.ag : last.hg;
      notes.push(`İlk yarıdaki maçta ${usG > thG ? 'kazandık' : usG < thG ? 'kaybettik' : 'berabere kaldık'} (${usG}-${thG}).`);
    }
    const verdict = diff >= 3 ? 'Kağıt üzerinde bizden zayıflar.' : diff <= -3 ? 'Kağıt üzerinde bizden güçlüler.' : 'İki takım birbirine yakın.';
    const txt = KM.TAC.filter((x) => set[x.k] != null).map((x) => `${x.n}: ${x.o[set[x.k]]}`).join(' · ');
    const tipText = `Önerim: ${txt}.`;
    const data = {
      opp: o.id, home, wk: S.week + 1, pos: posOf(S.user), oppPos: posOf(o.id), form, formation: o.formation,
      rUs, rThem, lines: { us: lu, them: lt },
      key: keyP.map((p) => ({ n: p.n, pos: p.pos, ovr: p.ovr, g: p.s.g })), out, notes,
      style: sty ? KM.PRESETS[sty].n : null, tip: { v: 2, set, txt, why: sty ? ADV[sty][1] : '' },
    };
    // eski analizlerden yalnızca son ikisi kalsın (gelen kutusu dolmasın)
    let k = 0;
    S.news = S.news.filter((n) => n.type !== 'analysis' || ++k <= 2);
    return KM.addNews(S, `Rakip analizi: ${o.name}`, `${S.week + 1}. hafta ${home ? 'evimizde' : 'deplasmanda'} ${o.name} ile oynuyoruz (${posOf(o.id)}. sıra, ${o.formation}). ${verdict} ${tipText}`, { from: 'asst', type: 'analysis', data });
  };

  // Hafta sonu: sakatlık raporları, iyileşenler, sıradaki rakip
  KM.asstWeek = function (S) {
    if (!S.staff) return;
    const u = S.teams[S.user];
    const back = [];
    for (const p of KM.squad(S, u)) {
      if (p.injRep) {
        delete p.injRep;
        const long = p.inj >= 6;
        KM.addNews(S, `Sakatlık: ${p.n}`, `${p.n} son maçta ${p.injT.toLocaleLowerCase('tr')} yaşadı. Sağlık ekibine göre yaklaşık ${p.inj} maç forma giyemeyecek.${long ? ' Uzun süre yokuz; bu mevkiye takviye düşünebiliriz.' : ''}`, { from: 'asst', type: 'injury', pid: p.id });
      } else if (p.injT && !(p.inj > 0)) {
        back.push(p.n);
        delete p.injT;
      }
    }
    if (back.length) KM.addNews(S, 'Sakatlıktan dönenler', `${back.join(', ')} sakatlığını atlattı ve takımla çalışmalara başladı.`, { from: 'asst', type: 'recovery' });
    if (S.week < S.fixtures.length) KM.sendAnalysis(S);
  };
})();
