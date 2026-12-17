/* Kulüp Menajeri 26 — taktik
 * Takım talimatları, oyuncu rolleri, hazır oyun planları, taktik oturması, rol/kadro uyumu,
 * yapay zekâ takımlarının oyun kimliği, maç sonu taktik değerlendirmesi.
 * Motor (engine.js) burada tanımlanan rol parametrelerini ve talimatları kullanır.
 */
(function () {
  const KM = (globalThis.KM = globalThis.KM || {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------- takım talimatları ----------
  KM.TAC = [
    { k: 'men', g: 'att', n: 'Oyun anlayışı', o: ['Kapan', 'Temkinli', 'Dengeli', 'Hücum', 'Yüklen'], h: [
      'Takım kendi kalesine yakın kapanır, hücuma çok az oyuncu çıkar. Skoru korumak için.',
      'Önce savunma güvenliği: bekler ve orta sahalar ileri daha az çıkar.',
      'Hücum ve savunma arasında denge.',
      'Takım öne yerleşir, ceza sahasına daha çok oyuncu koşar, şut isteği artar.',
      'Her şey gol için: bekler bile bindirir, arkada büyük boşluklar kalır.'] },
    { k: 'pass', g: 'att', n: 'Pas yapısı', o: ['Kısa', 'Karışık', 'Direkt'], h: [
      'Yakındaki arkadaşa güvenli pas. Topa sahip olma artar, ilerleme yavaşlar.',
      'Duruma göre kısa ya da uzun pas.',
      'Top hızla ileri, uzun toplarla forvetlere gider. Hedef santrafor ve hızlı forvetle etkili, top kaybı artar.'] },
    { k: 'tempo', g: 'att', n: 'Tempo', o: ['Sabırlı', 'Normal', 'Hızlı'], h: [
      'Oyuncular topu tutar, doğru anı bekler, riskli pastan kaçınır.',
      'Normal oyun temposu.',
      'Kararlar çabuk verilir, top hızlı dolaşır. Rakip yerleşmeden yakalanır ama hata ve yorgunluk artar.'] },
    { k: 'width', g: 'att', n: 'Hücum genişliği', o: ['Dar', 'Normal', 'Geniş'], h: [
      'Oyuncular merkezde birbirine yakın durur, kısa pas bağlantıları kolaylaşır.',
      'Normal genişlik.',
      'Kanatlar çizgiye açılır, rakip savunma yayılır, ortalar için alan açılır.'] },
    { k: 'focus', g: 'att', n: 'Hücum yönü', o: ['Karışık', 'Sol', 'Merkez', 'Sağ'], h: [
      'Atak her bölgeden gelir.',
      'Oyun sol kanatta yoğunlaşır; sol bek ve sol kanat öne çıkar.',
      'Merkezden, ara paslarla ve kombinasyonla gir.',
      'Oyun sağ kanatta yoğunlaşır; sağ bek ve sağ kanat öne çıkar.'] },
    { k: 'final', g: 'att', n: 'Son bölge', o: ['Paslaşarak', 'Dengeli', 'Orta yağdır'], h: [
      'Topu ceza sahasına paslaşarak sok: ara paslar artar, ortalar azalır.',
      'Orta da var, ara pas da.',
      'Kanattan sık ve erken orta. Kafası iyi forvetlerle etkili.'] },
    { k: 'shoot', g: 'att', n: 'Şut tercihi', o: ['Net pozisyon', 'Normal', 'Uzaktan dene'], h: [
      'Uzaktan şut yerine daha iyi pozisyon aranır.',
      'Normal şut tercihi.',
      'Ceza sahası dışından fırsat kollanır. Uzaktan şutu iyi oyuncularla işe yarar.'] },
    { k: 'counter', g: 'tr', n: 'Top kazanınca', o: ['Oyunu kur', 'Hızlı kontra'], h: [
      'Top kazanılınca önce sahiplen, oyunu sakin kur.',
      'Top kazanılır kazanılmaz hücumcular koşuya çıkar, top hızla ileri taşınır.'] },
    { k: 'cpress', g: 'tr', n: 'Top kaybedince', o: ['Yerine dön', 'Karşı pres'], h: [
      'Top kaybında oyuncular savunma pozisyonuna döner.',
      'En yakın oyuncular topa hemen baskı yapar. Top yüksekte geri kazanılır ama takım yorulur.'] },
    { k: 'line', g: 'def', n: 'Savunma hattı', o: ['Derin', 'Orta', 'Yüksek'], h: [
      'Savunma kalesine yakın oynar. Arkaya atılan toplara karşı güvenli, rakibe orta saha kalır.',
      'Normal savunma hattı.',
      'Savunma öne çıkar, takım dar alanda oynar. Rakip ofsayta düşer ama arkada boşluk kalır; stoperlerin hızlı olması gerekir.'] },
    { k: 'press', g: 'def', n: 'Pres', o: ['Bekle', 'Orta', 'Önde bas'], h: [
      'Rakip kendi yarısında rahat bırakılır; takım yerleşik savunma yapar, enerji korunur.',
      'Orta sahada baskı.',
      'Rakip kalesine kadar baskı. Top yüksekte kazanılır, kondisyon hızla düşer.'] },
    { k: 'tackle', g: 'def', n: 'İkili mücadele', o: ['Temkinli', 'Normal', 'Sert'], h: [
      'Ayakta kalınır: az faul ve kart, ama daha az top kapılır.',
      'Normal mücadele.',
      'Her topa sert girilir: daha çok top kazanılır, faul ve kart riski artar.'] },
  ];
  KM.TAC_G = { att: 'Topla oyun', tr: 'Geçiş anları', def: 'Topsuz oyun' };
  KM.TAC_DEF = { v: 2, men: 2, pass: 1, tempo: 1, width: 1, focus: 0, final: 1, shoot: 1, counter: 0, cpress: 0, line: 1, press: 1, tackle: 1 };

  // Eski (3 ayarlı) ya da eksik taktiği tam taktiğe çevirir
  KM.normTac = function (t) {
    const d = KM.TAC_DEF;
    if (!t) return { ...d };
    const o = { ...d };
    if (t.v !== 2) {
      if (t.men != null) o.men = [1, 2, 3][t.men] ?? 2;
      if (t.press != null) o.press = t.press;
      if (t.pass != null) o.pass = t.pass;
      return o;
    }
    for (const x of KM.TAC) o[x.k] = Number.isInteger(t[x.k]) ? clamp(t[x.k], 0, x.o.length - 1) : d[x.k];
    return o;
  };

  // ---------- roller ----------
  // p: motor parametreleri
  //  run: koşu isteği çarpanı, rin: koşuda içe kat etme, ax: topla oynarken yatay kayma (+ merkeze, - çizgiye),
  //  ad/dd: topla/topsuz derinlik, hold: topla oynarken ileri gidebileceği en fazla derinlik, drop: sahte 9 geri gelme,
  //  fw: ileri pas isteği, lp: uzun pas, cr: orta, sh: şut, dr: top sürme, tg: uzun top/orta hedefi, rc: pas isteyen,
  //  th: ara pası, pr: pres isteği, tk: top kapma, rdx: koşu derinliği, fbs: anlayışa göre bindiren bek, sk: libero kaleci
  KM.ROLES = {
    gk: { n: 'Kaleci', pos: ['GK'], d: 'Kalesinde kalır, topu güvenli dağıtır.', k: ['ref', 'gpo', 'han'], p: {} },
    sk: { n: 'Libero kaleci', pos: ['GK'], d: 'Savunmanın arkasını süpürür, oyunu kısa paslarla başlatır. Yüksek savunma hattıyla iyi gider.', k: ['one', 'kic', 'acc'], p: { sk: 1 } },
    cb: { n: 'Stoper', pos: ['CB'], d: 'Önce savunma: topu riske atmadan uzaklaştırır.', k: ['mar', 'tck', 'hea', 'str'], p: {} },
    bpd: { n: 'Pasör stoper', pos: ['CB'], d: 'Oyunu geriden kurar, dikine ve uzun paslar dener.', k: ['pas', 'vis', 'cmp', 'dec'], p: { fw: 0.05, lp: 0.04, ad: 0.02 } },
    fbs: { n: 'Bek', pos: ['LB', 'RB'], d: 'Savunmaya öncelik verir, oyun anlayışına göre hücuma destek olur.', k: ['tck', 'pac', 'sta', 'crs'], p: { fbs: 1, cr: 0.03 } },
    fbd: { n: 'Savunan bek', pos: ['LB', 'RB'], d: 'Hücuma nadiren çıkar, savunma hattını korur.', k: ['tck', 'mar', 'pos', 'str'], p: { run: 0, hold: 0.42, dd: -0.02 } },
    wb: { n: 'Bindiren bek', pos: ['LB', 'RB'], d: 'Kanat boyunca sürekli ileri çıkar, kanat oyuncusunun dışından bindirip orta açar.', k: ['sta', 'pac', 'crs', 'wrk'], p: { run: 0.9, rin: 0, ax: -0.55, ad: 0.09, cr: 0.08 } },
    ifb: { n: 'İçe kat eden bek', pos: ['LB', 'RB'], d: 'Topa sahipken orta sahaya kayar, merkezde fazladan pas seçeneği olur.', k: ['pas', 'dec', 'fst', 'pos'], p: { run: 0.1, ax: 0.5, ad: 0.06, hold: 0.55, rc: 0.03 } },
    anc: { n: 'Ön libero', pos: ['DM'], d: 'Savunmanın önünde kalır, pas yollarını kapatır.', k: ['pos', 'tck', 'mar', 'con'], p: { run: 0, hold: 0.42 } },
    dlp: { n: 'Derin oyun kurucu', pos: ['DM', 'CM'], d: 'Topu savunmanın önünden alır, uzun ve dikine paslarla oyunu yönlendirir.', k: ['pas', 'vis', 'dec', 'fst'], p: { run: 0, hold: 0.42, ad: -0.03, lp: 0.05, th: 0.05, fw: 0.04, rc: 0.05 } },
    bwm: { n: 'Top kesici', pos: ['DM', 'CM'], d: 'Rakibe agresif baskı yapar, topu kapıp hemen pas verir.', k: ['tck', 'agg', 'sta', 'wrk'], p: { run: 0.1, hold: 0.5, pr: 0.7, tk: 0.05 } },
    cm: { n: 'Merkez orta saha', pos: ['CM'], d: 'Hücuma da savunmaya da eşit katkı verir.', k: ['pas', 'dec', 'sta', 'tck'], p: {} },
    b2b: { n: 'Box-to-box', pos: ['CM'], d: 'Ceza sahasından ceza sahasına koşar; hem ikinci dalga hücumda hem preste.', k: ['sta', 'wrk', 'acc', 'fin'], p: { run: 0.95, ad: 0.05, pr: 0.3, sh: 0.03 } },
    pm: { n: 'Oyun kurucu', pos: ['CM', 'AM'], d: 'Topu ister, ara paslarla hücumu yönlendirir.', k: ['pas', 'vis', 'tec', 'dec'], p: { run: 0.2, ad: -0.02, th: 0.08, fw: 0.03, rc: 0.05 } },
    am: { n: 'On numara', pos: ['AM'], d: 'Forvetin arkasında boşluk bulur, ara pas ve şutla katkı verir.', k: ['vis', 'pas', 'tec', 'lsh'], p: { run: 0.5, th: 0.07, rc: 0.04 } },
    ss: { n: 'Gölge forvet', pos: ['AM'], d: 'Forvetin yanına sızar, ceza sahasına geç koşularla gol arar.', k: ['fin', 'acc', 'dec', 'cmp'], p: { run: 1.3, ad: 0.06, sh: 0.05 } },
    w: { n: 'Kanat oyuncusu', pos: ['LW', 'RW'], d: 'Çizgiye yakın oynar, adamını geçip orta açar.', k: ['pac', 'dri', 'crs', 'acc'], p: { run: 0.75, rin: 0.1, ax: -0.45, ad: 0.05, cr: 0.1 } },
    iw: { n: 'Ters kanat', pos: ['LW', 'RW'], d: 'İçe kat eder, ceza sahası çevresinde şut ve kombinasyon arar.', k: ['dri', 'fin', 'lsh', 'tec'], p: { run: 1.0, rin: 0.7, ax: 0.3, cr: -0.08, sh: 0.05, dr: 0.04 } },
    dw: { n: 'Savunan kanat', pos: ['LW', 'RW'], d: 'Bekine yardım eder, geriye çok çalışır; hücuma daha az katkı verir.', k: ['wrk', 'sta', 'tck', 'pac'], p: { run: 0.45, dd: -0.1, pr: 0.2, cr: 0.03 } },
    cf: { n: 'Santrafor', pos: ['ST'], d: 'Ceza sahasında bitirici; hem koşu hem pas seçeneği.', k: ['fin', 'cmp', 'pos', 'hea'], p: {} },
    af: { n: 'Arkaya koşan forvet', pos: ['ST'], d: 'Savunmanın arkasına sürekli koşar. Hız ve direkt oyunla öldürücü.', k: ['pac', 'acc', 'fin', 'cmp'], p: { run: 1.45, rdx: 0.03, sh: 0.02 } },
    tm: { n: 'Hedef santrafor', pos: ['ST'], d: 'Uzun topları göğüsler, kafayla indirir; ortalarda ana hedef.', k: ['str', 'hea', 'jmp', 'bal'], p: { run: 0.3, tg: 0.14, ad: 0.02 } },
    f9: { n: 'Sahte 9', pos: ['ST'], d: 'Orta sahaya geri gelir, stoperleri çekip kanatlara ve koşan orta sahalara alan açar.', k: ['pas', 'vis', 'tec', 'dri'], p: { run: 0.15, drop: 0.6, th: 0.07, rc: 0.05 } },
    pf: { n: 'Presçi forvet', pos: ['ST'], d: 'Rakip savunmayı rahat bırakmaz, topu önde kazanmaya çalışır.', k: ['wrk', 'sta', 'agg', 'acc'], p: { run: 0.8, pr: 0.8 } },
  };
  const DEF_ROLE = { GK: 'gk', CB: 'cb', LB: 'fbs', RB: 'fbs', DM: 'anc', CM: 'cm', AM: 'am', LW: 'w', RW: 'w', ST: 'cf' };
  KM.defRole = (pos) => DEF_ROLE[pos] || 'cm';
  KM.rolesFor = (pos) => Object.keys(KM.ROLES).filter((k) => KM.ROLES[k].pos.includes(pos));
  KM.roleP = (k) => (KM.ROLES[k] || KM.ROLES.cm).p;

  // Takımın rol listesini mevcut dizilişe uydurur (slot sırasıyla)
  KM.fixRoles = function (t) {
    const slots = KM.FORMATIONS[t.formation] || [];
    const old = Array.isArray(t.roles) ? t.roles : [];
    const oldSlots = KM.FORMATIONS[t.rolesF] || [];
    const pool = {};
    if (t.rolesF !== t.formation) old.forEach((r, i) => { const sp = oldSlots[i] && oldSlots[i].p; if (sp) (pool[sp] = pool[sp] || []).push(r); });
    t.roles = slots.map((s, i) => {
      let r = t.rolesF === t.formation ? old[i] : (pool[s.p] || []).shift();
      if (!r || !KM.ROLES[r] || !KM.ROLES[r].pos.includes(s.p)) r = KM.defRole(s.p);
      return r;
    });
    t.rolesF = t.formation;
    return t.roles;
  };

  // ---------- ayrıntılı özellikler ----------
  const KEYS = () => KM.ATTR.KEYS;
  // Oyuncunun güncel ayrıntılı özellikleri (genel güç değiştikçe birlikte kayar)
  KM.detail = function (p) {
    const key = p.ovr + p.pos;
    if (p._d && p._d.k === key) return p._d.v;
    let at;
    if (Array.isArray(p.at) && p.at.length === KEYS().length) {
      at = {};
      KEYS().forEach((k, i) => (at[k] = p.at[i]));
    } else {
      at = KM.ATTR.generate({ pos: p.pos, alt: p.alt, ovr: p.ovr, age: p.age, heightCm: p.h, seed: p.seed >>> 0 });
    }
    const base = KM.ATTR.overall(at, p.pos);
    const sh = p.ovr - base;
    const gkKeys = new Set(KM.ATTR.GROUPS.gk.map((x) => x[0]));
    const v = {};
    for (const k of KEYS()) v[k] = clamp(Math.round(at[k] + (p.pos === 'GK' || !gkKeys.has(k) ? sh : 0)), 1, 99);
    Object.defineProperty(p, '_d', { value: { k: key, v }, enumerable: false, writable: true, configurable: true });
    return v;
  };
  // Motorun kullandığı ek özellikler
  const EX = ['crs', 'hea', 'jmp', 'vis', 'lsh', 'sta', 'agg', 'wrk', 'str', 'acc'];
  KM.exAttrs = function (p) {
    const d = KM.detail(p), o = {};
    for (const k of EX) o[k] = d[k];
    return o;
  };

  // Rol uyumu 0-100: rolün önemli özelliklerinin ağırlıklı ortalaması, mevki dışıysa ceza
  KM.roleFit = function (p, role, slotPos) {
    const r = KM.ROLES[role];
    if (!r) return 0;
    const d = KM.detail(p);
    const w = [4, 3, 2, 2];
    let s = 0, n = 0;
    r.k.forEach((k, i) => { s += (d[k] ?? 50) * w[i]; n += w[i]; });
    const pen = slotPos ? KM.posPenalty(p.pos, slotPos) : 0;
    return Math.round(clamp(s / n - pen, 1, 99));
  };
  KM.fitStars = (v) => (v >= 82 ? 5 : v >= 75 ? 4 : v >= 68 ? 3 : v >= 60 ? 2 : 1);
  KM.bestRole = function (p, slotPos) {
    let best = KM.defRole(slotPos), bv = -1;
    for (const k of KM.rolesFor(slotPos)) { const v = KM.roleFit(p, k, slotPos); if (v > bv + 0.5) { bv = v; best = k; } }
    return best;
  };

  // ---------- hazır oyun planları ----------
  KM.PRESETS = {
    pos: { n: 'Topa sahip ol', d: 'Kısa paslar, sabırlı oyun; rakibi koşturup boşluk ara.', t: { men: 2, pass: 0, tempo: 0, width: 2, focus: 0, final: 0, shoot: 1, counter: 0, cpress: 1, line: 2, press: 1, tackle: 1 }, r: { DM: 'dlp', CM: 'pm', LW: 'iw', RW: 'iw' } },
    gp: { n: 'Yoğun pres', d: 'Önde agresif baskı, top kaybında anında karşı pres, kazanınca hızlı hücum.', t: { men: 2, pass: 1, tempo: 1, width: 1, focus: 0, final: 1, shoot: 1, counter: 1, cpress: 1, line: 2, press: 2, tackle: 1 }, r: { DM: 'bwm', CM: 'b2b', ST: 'pf' } },
    ctr: { n: 'Kontra atak', d: 'Derinde kompakt dur, topu kazanınca boşluklara hızla çık.', t: { men: 1, pass: 2, tempo: 2, width: 1, focus: 0, final: 1, shoot: 1, counter: 1, cpress: 0, line: 0, press: 0, tackle: 1 }, r: { ST: 'af', LW: 'iw', RW: 'iw', DM: 'anc' } },
    wing: { n: 'Kanat oyunu', d: 'Sahanın genişliğini kullan, bekler bindirsin, ceza sahasına orta yağdır.', t: { men: 2, pass: 1, tempo: 1, width: 2, focus: 0, final: 2, shoot: 1, counter: 0, cpress: 0, line: 1, press: 1, tackle: 1 }, r: { LB: 'wb', RB: 'wb', LW: 'w', RW: 'w', ST: 'tm' } },
    dir: { n: 'Direkt oyun', d: 'Topu hızla ileri taşı, uzun toplarla forvetleri bul, ikinci toplara bas.', t: { men: 2, pass: 2, tempo: 2, width: 1, focus: 0, final: 2, shoot: 2, counter: 1, cpress: 0, line: 1, press: 1, tackle: 2 }, r: { ST: 'tm', CB: 'bpd' } },
    blk: { n: 'Kompakt blok', d: 'Derin ve dar dur, orta sahada baskı yap, topu kazanınca hızla çık.', t: { men: 1, pass: 2, tempo: 1, width: 0, focus: 0, final: 1, shoot: 1, counter: 1, cpress: 0, line: 0, press: 1, tackle: 1 }, r: { LB: 'fbd', RB: 'fbd', DM: 'anc', LW: 'dw', RW: 'dw' } },
  };
  KM.applyPreset = function (t, key) {
    const pr = KM.PRESETS[key];
    if (!pr) return;
    t.tac = { v: 2, ...KM.TAC_DEF, ...pr.t };
    KM.fixRoles(t);
    const slots = KM.FORMATIONS[t.formation];
    const once = new Set(['CB', 'DM', 'CM']); // bu mevkilerde yalnızca ilk oyuncu role geçer
    const done = new Set();
    slots.forEach((s, i) => {
      const r = pr.r[s.p];
      if (!r || !KM.ROLES[r].pos.includes(s.p) || (once.has(s.p) && done.has(s.p))) return;
      t.roles[i] = r; done.add(s.p);
    });
  };
  // Mevcut taktik hangi plana uyuyor?
  KM.presetOf = function (tac) {
    for (const k in KM.PRESETS) { const pt = KM.PRESETS[k].t; if (Object.keys(pt).every((x) => pt[x] === tac[x])) return k; }
    return null;
  };

  // Taktiğin kısa tarifi
  KM.tacIdentity = function (tac) {
    const T = KM.normTac(tac);
    const a = [];
    a.push(['Kapanan', 'Temkinli', 'Dengeli', 'Hücumcu', 'Tam hücum'][T.men]);
    a.push(['kısa paslı', '', 'direkt'][T.pass]);
    a.push(['sabırlı', '', 'hızlı'][T.tempo]);
    const atk = [T.focus === 1 ? 'soldan yüklenen' : T.focus === 3 ? 'sağdan yüklenen' : T.focus === 2 ? 'merkezden giren' : '', T.final === 2 ? 'orta yağdıran' : T.final === 0 ? 'paslaşarak giren' : ''].filter(Boolean);
    const def = [T.press === 2 ? 'önde basan' : T.press === 0 ? 'geride bekleyen' : '', T.line === 2 ? 'yüksek hatlı' : T.line === 0 ? 'derin hatlı' : '', T.counter ? 'kontra arayan' : '', T.cpress ? 'karşı pres yapan' : ''].filter(Boolean);
    const s = [a.filter(Boolean).join(', '), atk.join(', '), def.join(', ')].filter(Boolean).join('; ');
    return s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) + ' bir takım.';
  };

  // ---------- saha şekli (taktik ekranı için yaklaşık yerleşim) ----------
  // phase: 'att' topla, 'def' topsuz. Dönen: [{x, d, run:{x,d}|null}] (x: 0 sol 1 sağ, d: 0 kendi kalesi)
  KM.shape = function (formation, tac, roles, phase) {
    const T = KM.normTac(tac), slots = KM.FORMATIONS[formation] || [];
    const m2 = T.men - 2, lineD = [-0.04, 0, 0.055][T.line];
    const ATTP = { ST: 1, LW: 1, RW: 1, AM: 1 };
    return slots.map((sl, i) => {
      const rk = roles && roles[i] && KM.ROLES[roles[i]] ? roles[i] : KM.defRole(sl.p);
      const rp = KM.roleP(rk), grp = KM.POS_GROUP[sl.p];
      if (sl.p === 'GK') return { x: 0.5, d: phase === 'att' && rp.sk ? 0.08 + T.line * 0.02 : 0.03, run: null };
      let d, xn = sl.x, run = null;
      if (phase === 'att') {
        const bd = 0.62;
        d = sl.d * 0.72 + 0.08 + (bd - 0.5) * 0.42 + m2 * 0.035 + 0.07 + (rp.ad || 0) + (grp === 'D' ? lineD * 0.6 : 0);
        xn = 0.5 + (xn - 0.5) * [0.8, 1, 1.18][T.width];
        if (rp.ax > 0) xn += (0.5 - xn) * rp.ax;
        else if (rp.ax < 0) xn += ((xn < 0.5 ? 0.05 : 0.95) - xn) * -rp.ax;
        if (T.focus === 1 || T.focus === 3) xn += (T.focus === 1 ? -0.06 : 0.06) * (grp === 'D' ? 0.4 : 1);
        else if (T.focus === 2 && grp !== 'D') xn = 0.5 + (xn - 0.5) * 0.88;
        if (rp.hold != null) d = Math.min(d, rp.hold + (bd - 0.5) * 0.3 + m2 * 0.02);
        if (rp.drop != null) d = Math.min(d, rp.drop + (bd - 0.5) * 0.25);
        d = Math.min(d, 0.8);
        let runner = rp.run ?? (ATTP[sl.p] ? 1 : sl.p === 'CM' ? 0.55 : 0);
        if (rp.fbs) runner = m2 >= 1 ? 0.5 + 0.15 * m2 : m2 === 0 ? 0.35 : 0.08;
        if ((T.focus === 1 && sl.x < 0.35) || (T.focus === 3 && sl.x > 0.65)) runner *= 1.25;
        if ((0.55 + m2 * 0.08) * runner >= 0.4) {
          const rin = rp.rin ?? (sl.p === 'ST' ? 0.2 : 0.6);
          run = { x: clamp(sl.x + (0.5 - sl.x) * rin, 0.06, 0.94), d: Math.min(0.9, 0.86 + (rp.rdx || 0)) };
        }
      } else {
        const bd = 0.42;
        d = sl.d * 0.72 + 0.08 + (bd - 0.5) * 0.42 + m2 * 0.035 - 0.05;
        d += (grp === 'D' ? 0.05 + lineD : grp === 'O' ? 0.02 + lineD * 0.6 : lineD * 0.3) + (rp.dd || 0) + (T.press === 0 && grp !== 'D' ? -0.03 : T.press === 2 && grp === 'F' ? 0.03 : 0);
        xn = 0.5 + (xn - 0.5) * 0.82;
        if (grp === 'D') d = Math.max(d, [0.11, 0.13, 0.15][T.line] + (rp.dd || 0));
        else if (grp === 'O') d = Math.max(d, [0.17, 0.2, 0.24][T.line] + (rp.dd || 0));
        d = Math.min(d, grp === 'D' ? bd - 0.03 : grp === 'O' ? bd + 0.12 : bd + (T.press === 0 ? 0.18 : 0.3));
      }
      return { x: clamp(xn, 0.04, 0.96), d: clamp(d, 0.05, 0.93), run };
    });
  };

  // ---------- taktik oturması ----------
  const FAM0 = 85, FAM_MIN = 40;
  KM.famOf = function (t, f) {
    f = f || t.formation;
    if (!t.fam) return FAM0;
    return t.fam[f] ?? 45;
  };
  KM.cohesion = (fam) => clamp(fam / 100, 0.3, 1);
  // Maçtan sonra: oynanan diziliş oturur, diğerleri yavaşça unutulur
  KM.famAfterMatch = function (S, t, f) {
    if (!t.fam) t.fam = { [t.formation]: FAM0 };
    const tr = S.training === 'hard' ? 3 : S.training === 'light' ? -2 : 0;
    for (const k of Object.keys(KM.FORMATIONS)) {
      const v = KM.famOf(t, k);
      if (k === f) t.fam[k] = Math.min(100, v + 9 + tr);
      else if (v > FAM_MIN) t.fam[k] = Math.max(FAM_MIN, v - 2);
    }
  };

  // ---------- kadro uyumu ----------
  // Taktiğin istediği özelliklerle ilk 11'in özellikleri ne kadar örtüşüyor?
  KM.tacFit = function (S, t) {
    const T = KM.normTac(t.tac);
    KM.fixRoles(t);
    const slots = KM.FORMATIONS[t.formation];
    const xi = t.xi.map((id, i) => ({ p: S.players[id], s: slots[i] && slots[i].p, r: t.roles[i] })).filter((x) => x.p && x.s);
    if (!xi.length) return { v: 0, notes: [] };
    const avg = (arr, k) => (arr.length ? arr.reduce((s, x) => s + KM.detail(x.p)[k], 0) / arr.length : 60);
    const grp = (g) => xi.filter((x) => KM.POS_GROUP[x.s] === g);
    const out = xi.filter((x) => x.s !== 'GK');
    let rf = 0;
    for (const x of xi) rf += KM.roleFit(x.p, x.r, x.s) - x.p.ovr;
    rf /= xi.length; // rol uyumu: oyuncunun kendi gücüne göre
    const notes = [];
    let pen = 0;
    const need = (cond, val, lim, txt) => { if (cond && val < lim) { pen += (lim - val) * 0.6; notes.push(txt.replace('#', Math.round(val))); } };
    const cbs = xi.filter((x) => x.s === 'CB');
    need(T.line === 2, avg(cbs, 'pac'), 66, 'Yüksek savunma hattı için stoperler yavaş (ortalama hız #).');
    need(T.press === 2 || T.cpress === 1, avg(out, 'sta'), 70, 'Yoğun pres için kondisyon yetersiz (ortalama dayanıklılık #).');
    need(T.press === 2, avg(out, 'wrk'), 68, 'Pres için çalışkanlık düşük (ortalama #).');
    need(T.pass === 0 || T.tempo === 0, avg(out, 'pas'), 68, 'Kısa paslı oyun için pas kalitesi düşük (ortalama #).');
    const box = xi.filter((x) => x.s === 'ST' || x.r === 'tm' || x.r === 'b2b' || x.r === 'ss');
    need(T.final === 2, avg(box, 'hea'), 66, 'Orta yağdırmak için ceza sahasında kafa vuruşu zayıf (ortalama #).');
    const wide = xi.filter((x) => ['LW', 'RW', 'LB', 'RB'].includes(x.s));
    need(T.final === 2 || T.width === 2, avg(wide, 'crs'), 62, 'Kanatlarda orta kalitesi düşük (ortalama #).');
    const fw = grp('F');
    need(T.counter === 1 || T.pass === 2, avg(fw, 'pac'), 70, 'Hızlı hücum için hücumcular yavaş (ortalama hız #).');
    need(T.shoot === 2, avg(out, 'lsh'), 62, 'Uzaktan şut için takımın şut kalitesi düşük (ortalama #).');
    const v = Math.round(clamp(78 + rf * 1.2 - pen, 20, 100));
    const bad = xi.filter((x) => KM.roleFit(x.p, x.r, x.s) < x.p.ovr - 9);
    for (const x of bad.slice(0, 2)) notes.push(`${x.p.n} ${KM.ROLES[x.r].n.toLocaleLowerCase('tr')} rolüne pek uygun değil.`);
    return { v, notes };
  };

  // ---------- yapay zekâ takımları ----------
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
  KM.aiStyle = function (t) {
    if (t.sty && KM.PRESETS[t.sty]) return t.sty;
    const rep = t.rep || 60;
    const tbl = rep >= 85 ? [['pos', 35], ['gp', 30], ['wing', 20], ['dir', 15]]
      : rep >= 70 ? [['wing', 25], ['gp', 20], ['ctr', 20], ['pos', 15], ['dir', 15], ['blk', 5]]
      : [['ctr', 30], ['blk', 22], ['dir', 20], ['wing', 20], ['gp', 8]];
    let x = hash(t.id + ':sty') * 100;
    for (const [k, w] of tbl) { if ((x -= w) < 0) return (t.sty = k); }
    return (t.sty = tbl[0][0]);
  };
  // Maç öncesi: yapay zekâ kendi oyun kimliğini rakibe ve güç farkına göre ayarlar
  KM.aiMatchTac = function (S, t, opp, home) {
    const base = KM.PRESETS[KM.aiStyle(t)].t;
    const tac = { v: 2, ...KM.TAC_DEF, ...base };
    if (opp) {
      const diff = KM.lineupStrength(S, t, false) - KM.lineupStrength(S, opp, false) + (home ? 1 : -1);
      if (diff >= 4) tac.men = Math.min(4, tac.men + 1);
      else if (diff <= -5) tac.men = Math.max(0, tac.men - 1);
    }
    return tac;
  };
  KM.aiRoles = function (S, t) {
    const pr = KM.PRESETS[KM.aiStyle(t)];
    const slots = KM.FORMATIONS[t.formation];
    return t.xi.map((id, i) => {
      const sp = slots[i].p, p = S.players[id];
      const want = pr.r[sp];
      if (want && KM.ROLES[want].pos.includes(sp) && p && KM.roleFit(p, want, sp) >= p.ovr - 8) return want;
      return p ? KM.bestRole(p, sp) : KM.defRole(sp);
    });
  };

  // İki takımın maç bilgisi: kullanıcının taktiği olduğu gibi, yapay zekâ maça göre ayarlı
  KM.matchSides = function (S, f) {
    const H = S.teams[f.h], A = S.teams[f.a];
    const side = (t, o, home) => {
      const d = KM.matchSide(S, t);
      if (t.id !== S.user) { d.tactic = KM.aiMatchTac(S, t, o, home); d.roles = KM.aiRoles(S, t); d.coh = 0.85; }
      return d;
    };
    return [side(H, A, true), side(A, H, false)];
  };

  // ---------- kayıt yükseltme ----------
  KM.tacInit = function (S) {
    let ch = false;
    for (const t of Object.values(S.teams)) {
      if (!t.tac || t.tac.v !== 2) { t.tac = KM.normTac(t.tac); ch = true; }
      if (t.id === S.user) {
        if (!t.roles || t.rolesF !== t.formation) { KM.fixRoles(t); ch = true; }
        if (!t.fam) { t.fam = { [t.formation]: FAM0 }; ch = true; }
      }
    }
    return ch;
  };

  // ---------- maç sonu değerlendirmesi ----------
  const pc = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const f1 = (x) => (Math.round((x || 0) * 10) / 10).toFixed(1).replace('.', ',');
  KM.zones = function (st) {
    const tot = (st.zl || 0) + (st.zc || 0) + (st.zr || 0);
    return { l: pc(st.zl || 0, tot), c: pc(st.zc || 0, tot), r: pc(st.zr || 0, tot), n: tot };
  };
  // us: kullanıcının taraf indeksi; tac: kullanılan taktik; live: maç devam ediyor mu
  KM.tacNotes = function (res, us, tac, o = {}) {
    const T = KM.normTac(tac);
    const a = res.stats[us], b = res.stats[1 - us];
    const out = [];
    const za = KM.zones(a), zb = KM.zones(b);
    const xa = a.xg || 0, xb = b.xg || 0;
    const ga = us ? res.ag : res.hg, gb = us ? res.hg : res.ag;
    if (!o.live) {
      const xs = `gol beklentisi biz ${f1(xa)}, rakip ${f1(xb)}`;
      if (xa > xb + 0.5) out.push(`Pozisyon üstünlüğü bizdeydi (${xs}).${ga <= gb ? ' Skor bunu yansıtmadı; bitiricilikte şanssızdık.' : ''}`);
      else if (xb > xa + 0.5) out.push(`Rakip daha net pozisyonlar buldu (${xs}).${ga >= gb ? ' Sonuç iyi ama oyun alarm veriyor.' : ''}`);
      else out.push(`Pozisyonlar dengeliydi (${xs}).`);
    }
    out.push(`Topa %${a.poss} sahip olduk, pas isabetimiz %${pc(a.passOk, a.passes)}.${T.pass === 0 && a.poss < 48 ? ' Kısa paslı oyuna rağmen topu tutamadık.' : ''}`);
    if (za.n >= 3) {
      let s = `Atak yönümüz: sol %${za.l}, orta %${za.c}, sağ %${za.r}.`;
      const want = T.focus === 1 ? za.l : T.focus === 3 ? za.r : T.focus === 2 ? za.c : null;
      if (want != null) s += want >= 42 ? ' Hücum yönü talimatı sahaya yansıdı.' : ' Hücum yönü talimatı yeterince uygulanamadı.';
      out.push(s);
    }
    if (zb.n >= 4) {
      const side = zb.l >= 45 ? 'sağ' : zb.r >= 45 ? 'sol' : null; // rakibin solu bizim sağımız
      if (side) out.push(`Rakip ataklarının çoğunu ${side} kanadımızdan yaptı (%${Math.max(zb.l, zb.r)}).`);
    }
    if ((a.hiW || 0) >= 3 || T.press === 2 || T.cpress) out.push(`Rakip yarı sahada ${a.hiW || 0} top kazandık${T.press === 2 || T.cpress ? (a.hiW >= 9 ? '; pres işe yaradı.' : '; pres beklenen kadar top kazandırmadı.') : '.'}`);
    if ((a.crs || 0) >= 3) out.push(`${a.crs} orta açtık, ${a.crsOk ? `${a.crsOk} tanesi arkadaşını buldu` : 'hiçbiri arkadaşını bulmadı'}.${T.final === 2 && a.crs >= 8 && (a.crsOk || 0) / a.crs < 0.3 ? ' Kafa toplarında etkisiz kaldık.' : ''}`);
    if ((a.thr || 0) >= 2) out.push(`${a.thr} ara pası denedik, ${a.thrOk ? `${a.thrOk} tanesi hedefini buldu` : 'hiçbiri hedefini bulmadı'}.`);
    if ((a.lng || 0) >= 4) out.push(`Uzun top oranımız %${pc(a.lng, a.passes)}, isabet %${pc(a.lngOk || 0, a.lng)}.`);
    if ((a.cnt || 0) >= 2) out.push(`${a.cnt} hızlı hücum çıkardık.`);
    if ((b.offs || 0) >= 2) out.push(`Rakip ${b.offs} kez ofsayta düştü.`);
    if ((a.offs || 0) >= 3) out.push(`Forvetlerimiz ${a.offs} kez ofsayta yakalandı; koşuların zamanlaması sorunluydu.`);
    if (o.energy != null && o.energy < 62) out.push(`Oyuncularımızın ortalama kondisyonu %${Math.round(o.energy)} seviyesine indi${T.press === 2 || T.cpress || T.tempo === 2 ? '; yoğun tempo ve pres bedelini ödetiyor.' : '.'}`);
    if (o.fam != null && o.fam < 70) out.push(`Takım ${o.formation} dizilişine henüz oturmadı (%${Math.round(o.fam)}); birkaç maç daha gerekiyor.`);
    return out;
  };

  // Canlı maç: yardımcı antrenörün kısa uyarıları
  KM.liveNotes = function (m, us) {
    const s = m.sides[us], o = m.sides[1 - us];
    const res = { stats: m.result().stats };
    const a = res.stats[us], b = res.stats[1 - us];
    const T = s.tac, mn = m.minute(), diff = s.goals - o.goals;
    const out = [];
    if (mn < 8) return ["Oyun yeni başladı; ilk değerlendirmeyi birkaç dakika sonra yaparım."];
    const zb = KM.zones(b), za = KM.zones(a);
    const en = s.pl.filter((p) => p.role !== 'GK').reduce((x, p) => x + p.energy, 0) / Math.max(1, s.pl.length - 1);
    if ((b.xg || 0) > (a.xg || 0) + 0.6) out.push('Rakip bizden net pozisyonlar buluyor. Hattı geri çekmek ya da daha temkinli oynamak gerekebilir.');
    if (zb.n >= 4 && zb.l >= 45) out.push(`Rakip atakları ağırlıkla sağ kanadımızdan geliyor (%${zb.l}).`);
    if (zb.n >= 4 && zb.r >= 45) out.push(`Rakip atakları ağırlıkla sol kanadımızdan geliyor (%${zb.r}).`);
    if (a.poss < 40 && T.pass === 0) out.push('Kısa paslı oyuna rağmen topu tutamıyoruz; rakip presi bizi zorluyor. Direkt pasla presin arkasına oynayabiliriz.');
    else if (a.poss < 38) out.push('Topa sahip olmakta zorlanıyoruz.');
    if (en < 60 && (T.press === 2 || T.cpress)) out.push(`Oyuncular yoruldu (ortalama kondisyon %${Math.round(en)}). Presi azaltmak ya da değişiklik yapmak gerekebilir.`);
    if ((a.offs || 0) >= 3) out.push('Forvetlerimiz sürekli ofsayta düşüyor.');
    if ((a.crs || 0) >= 6 && (a.crsOk || 0) / a.crs < 0.25) out.push('Ortalarımız ceza sahasında karşılık bulmuyor.');
    if (za.n >= 5 && T.focus && za[['', 'l', 'c', 'r'][T.focus]] < 35) out.push('Hücum yönü talimatı tutmuyor; o bölgedeki oyuncuların rolünü gözden geçir.');
    if (mn >= 60 && diff < 0 && T.men <= 2) out.push('Skoru çevirmek için oyun anlayışını hücuma çevirebiliriz.');
    if (mn >= 70 && diff > 0 && T.men >= 3) out.push('Öndeyiz; temkinli oynayıp skoru korumayı düşünebiliriz.');
    if (!out.length) out.push(diff >= 0 ? 'Plan işliyor, böyle devam.' : 'Oyunun kontrolü bizde değil ama sabırlı olalım.');
    return out.slice(0, 3);
  };

  // Maç içi hızlı talimatlar (yalnızca o maç için)
  KM.SHOUTS = [
    ['atk', 'Hücuma kalk', (T) => { T.men = Math.min(4, T.men + 1); T.tempo = 2; }],
    ['hold', 'Skoru koru', (T) => { T.men = Math.min(T.men, 1); T.line = 0; T.tempo = 0; T.press = Math.min(T.press, 1); }],
    ['press', 'Prese çık', (T) => { T.press = 2; T.cpress = 1; T.line = Math.max(T.line, 1); }],
    ['wide', 'Kanatlara yüklen', (T) => { T.width = 2; T.final = 2; }],
    ['keep', 'Topu sakla', (T) => { T.pass = 0; T.tempo = 0; T.men = Math.min(T.men, 2); }],
    ['calm', 'Sakinleş', (T) => { T.tackle = 0; T.tempo = Math.min(T.tempo, 1); }],
  ];

  // Maçtan sonra: taktik oturması ve yardımcı antrenör raporu
  KM.tacAfter = function (S, f, res) {
    const us = f.h === S.user ? 0 : f.a === S.user ? 1 : -1;
    if (us < 0) return;
    const t = S.teams[S.user];
    const used = (res.tac && res.tac[us]) || t.tac;
    const form = (res.form && res.form[us]) || t.formation;
    const fam = KM.famOf(t, form);
    KM.famAfterMatch(S, t, form);
    if (!S.staff || !KM.addNews) return;
    const opp = S.teams[us ? f.h : f.a];
    const ga = us ? res.ag : res.hg, gb = us ? res.hg : res.ag;
    const notes = KM.tacNotes(res, us, used, { energy: res.endE ? res.endE[us] : null, fam, formation: form });
    let k = 0;
    S.news = S.news.filter((n) => n.type !== 'tactic' || ++k <= 2);
    KM.addNews(S, `Taktik raporu: ${opp.name} maçı`, `${opp.name} karşısında ${ga}-${gb}. ${notes[0] || ''}`, {
      from: 'asst', type: 'tactic',
      data: { opp: opp.id, ga, gb, us, st: res.stats, tac: KM.normTac(used), form, fam: Math.round(fam), famNow: Math.round(KM.famOf(t, form)), notes },
    });
  };
})();
