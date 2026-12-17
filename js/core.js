/* Kulüp Menajeri 26 — oyun çekirdeği: oyuncular, kadrolar, fikstür, puan durumu, transfer, sezon */
(function () {
  const KM = (globalThis.KM = globalThis.KM || {});
  const { clamp, rint, pick, shuffle } = KM;

  KM.SAVE_KEY = 'km26_save_v1';
  KM.START_SEASON = 2026;

  KM.POS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];
  KM.POS_TR = { GK: 'KL', CB: 'STP', LB: 'SLB', RB: 'SĞB', DM: 'DOS', CM: 'MO', AM: 'OOS', LW: 'SLK', RW: 'SĞK', ST: 'SF' };
  KM.POS_LONG = { GK: 'Kaleci', CB: 'Stoper', LB: 'Sol bek', RB: 'Sağ bek', DM: 'Defansif orta saha', CM: 'Merkez orta saha', AM: 'Ofansif orta saha', LW: 'Sol kanat', RW: 'Sağ kanat', ST: 'Santrafor' };
  KM.POS_GROUP = { GK: 'K', CB: 'D', LB: 'D', RB: 'D', DM: 'O', CM: 'O', AM: 'O', LW: 'F', RW: 'F', ST: 'F' };

  // Diziliş: x (0 sol, 1 sağ — takımın kendi bakışıyla), d (0 kendi kalesi, 1 rakip kale)
  const F = (p, x, d) => ({ p, x, d });
  const back4 = [F('GK', 0.5, 0.02), F('LB', 0.13, 0.22), F('CB', 0.37, 0.17), F('CB', 0.63, 0.17), F('RB', 0.87, 0.22)];
  KM.FORMATIONS = {
    '4-4-2': [...back4, F('LW', 0.14, 0.47), F('CM', 0.39, 0.42), F('CM', 0.61, 0.42), F('RW', 0.86, 0.47), F('ST', 0.4, 0.68), F('ST', 0.6, 0.68)],
    '4-3-3': [...back4, F('DM', 0.5, 0.34), F('CM', 0.32, 0.45), F('CM', 0.68, 0.45), F('LW', 0.16, 0.66), F('ST', 0.5, 0.72), F('RW', 0.84, 0.66)],
    '4-2-3-1': [...back4, F('DM', 0.38, 0.35), F('DM', 0.62, 0.35), F('LW', 0.16, 0.57), F('AM', 0.5, 0.55), F('RW', 0.84, 0.57), F('ST', 0.5, 0.72)],
    '4-1-4-1': [...back4, F('DM', 0.5, 0.32), F('LW', 0.14, 0.5), F('CM', 0.38, 0.47), F('CM', 0.62, 0.47), F('RW', 0.86, 0.5), F('ST', 0.5, 0.7)],
    '3-5-2': [F('GK', 0.5, 0.02), F('CB', 0.28, 0.18), F('CB', 0.5, 0.15), F('CB', 0.72, 0.18), F('LB', 0.08, 0.42), F('RB', 0.92, 0.42), F('DM', 0.5, 0.35), F('CM', 0.33, 0.46), F('CM', 0.67, 0.46), F('ST', 0.4, 0.68), F('ST', 0.6, 0.68)],
    '5-3-2': [F('GK', 0.5, 0.02), F('LB', 0.08, 0.36), F('CB', 0.29, 0.17), F('CB', 0.5, 0.15), F('CB', 0.71, 0.17), F('RB', 0.92, 0.36), F('CM', 0.28, 0.45), F('DM', 0.5, 0.37), F('CM', 0.72, 0.45), F('ST', 0.38, 0.68), F('ST', 0.62, 0.68)],
  };

  // Mevki dışı oynama cezası (güç puanı)
  const NEAR = {
    'LB-RB': 3, 'DM-CM': 2, 'CM-AM': 3, 'LW-RW': 2, 'AM-LW': 4, 'AM-RW': 4, 'AM-ST': 5, 'LW-ST': 5, 'RW-ST': 5,
    'CB-DM': 6, 'CB-LB': 5, 'CB-RB': 5, 'LB-LW': 6, 'RB-RW': 6, 'CM-LW': 6, 'CM-RW': 6, 'DM-AM': 6, 'DM-LB': 8, 'DM-RB': 8, 'LB-RW': 9, 'RB-LW': 9,
  };
  KM.posPenalty = function (pos, slot) {
    if (pos === slot) return 0;
    if (pos === 'GK' || slot === 'GK') return 45;
    return NEAR[pos + '-' + slot] ?? NEAR[slot + '-' + pos] ?? 14;
  };

  // Özellik profilleri (güce eklenen farklar)
  const PROFILE = {
    GK: { pac: -25, sho: -45, pas: -18, dri: -35, def: -35, phy: -8 },
    CB: { pac: -6, sho: -30, pas: -10, dri: -14, def: 4, phy: 3 },
    LB: { pac: 4, sho: -22, pas: -3, dri: -3, def: -1, phy: -3 },
    RB: { pac: 4, sho: -22, pas: -3, dri: -3, def: -1, phy: -3 },
    DM: { pac: -8, sho: -14, pas: 1, dri: -5, def: 2, phy: 2 },
    CM: { pac: -5, sho: -6, pas: 3, dri: 0, def: -10, phy: -2 },
    AM: { pac: -2, sho: -2, pas: 3, dri: 4, def: -30, phy: -8 },
    LW: { pac: 5, sho: -3, pas: -2, dri: 4, def: -28, phy: -8 },
    RW: { pac: 5, sho: -3, pas: -2, dri: 4, def: -28, phy: -8 },
    ST: { pac: 1, sho: 4, pas: -6, dri: 1, def: -30, phy: 1 },
  };
  KM.ATTR_TR = { pac: 'Hız', sho: 'Şut', pas: 'Pas', dri: 'Top sürme', def: 'Savunma', phy: 'Fizik', gk: 'Kalecilik' };

  KM.attrs = function (p) {
    if (p._a && p._a.k === p.ovr + p.pos) return p._a;
    const r = KM.rng(p.seed);
    const pr = PROFILE[p.pos];
    const a = { k: p.ovr + p.pos };
    for (const key of ['pac', 'sho', 'pas', 'dri', 'def', 'phy']) a[key] = clamp(Math.round(p.ovr + pr[key] + (r() * 8 - 4)), 20, 97);
    a.gk = p.pos === 'GK' ? p.ovr : 20;
    Object.defineProperty(p, '_a', { value: a, enumerable: false, writable: true, configurable: true });
    return a;
  };

  // Piyasa değeri (milyon €)
  KM.value = function (p) {
    const ageF = p.age <= 20 ? 1.6 : p.age <= 23 ? 1.35 : p.age <= 27 ? 1.0 : p.age <= 29 ? 0.8 : p.age <= 31 ? 0.55 : p.age <= 33 ? 0.35 : 0.2;
    const potF = p.pot > p.ovr ? 1 + (p.pot - p.ovr) * 0.04 : 1;
    const v = 0.1 * Math.pow(1.2, p.ovr - 55) * ageF * potF;
    return Math.max(0.05, Math.round(v * 20) / 20);
  };
  KM.wage = (p) => Math.round(KM.value(p) * 1.2 * 10) / 10; // yıllık, milyon € (bilgi amaçlı)

  // ---------- Yeni oyun ----------
  function makePlayer(state, t, name, pos, age, ovr, r, gen) {
    const id = 'p' + state.nextId++;
    const pot = age <= 23 ? clamp(ovr + rint(r, 2, age <= 20 ? 14 : 8), ovr, 90) : ovr;
    const p = { id, n: name, pos, age, ovr, pot, seed: KM.hash(name + id), tm: t.id, cond: 100, num: 0, gen: !!gen, s: { app: 0, g: 0, a: 0, rt: 0 } };
    state.players[id] = p;
    t.pl.push(id);
    return p;
  }

  // Veri tabanındaki gerçek oyuncuyu oyun durumuna ekler (ayrıntılı bilgiler korunur)
  function addRealPlayer(state, t, d) {
    const id = 'p' + state.nextId++;
    const p = {
      id, n: d.n, pos: d.pos, age: d.age, ovr: d.ovr, pot: d.pot, seed: KM.hash(d.rid), tm: t.id, cond: 100, num: d.num || 0, gen: false,
      s: { app: 0, g: 0, a: 0, rt: 0 },
      rid: d.rid, full: d.full, dob: d.dob, ageEst: d.ageEst, nat: d.nat, h: d.h, foot: d.foot, alt: d.alt,
      loan: d.loan, owner: d.owner, contract: d.contract, mv: d.mv, wageW: d.wageW, cap: d.cap, at: d.at,
    };
    state.players[id] = p;
    t.pl.push(id);
    return p;
  }

  function genName(r) {
    const N = KM.DATA.names;
    return r() < 0.62 ? pick(r, N.trFirst) + ' ' + pick(r, N.trLast) : pick(r, N.fFirst) + ' ' + pick(r, N.fLast);
  }
  KM.genName = genName;

  const NEED = { GK: 3, CB: 4, LB: 2, RB: 2, DM: 2, CM: 3, AM: 2, LW: 2, RW: 2, ST: 3 };

  function fillSquad(state, t, level, r) {
    const used = new Set(t.pl.map((id) => state.players[id].n));
    for (const pos of KM.POS) {
      let have = t.pl.filter((id) => state.players[id].pos === pos).length;
      while (have < NEED[pos]) {
        let name;
        do name = genName(r);
        while (used.has(name));
        used.add(name);
        const first = have === 0;
        const ovr = clamp(first ? level + rint(r, -2, 2) : level - 5 + rint(r, -4, 2), 50, 85);
        const age = first ? rint(r, 22, 32) : rint(r, 18, 33);
        makePlayer(state, t, name, pos, age, ovr, r, true);
        have++;
      }
    }
  }

  function assignNumbers(state, t) {
    const taken = new Set(t.pl.map((id) => state.players[id].num).filter(Boolean));
    const order = { GK: 0, CB: 1, LB: 2, RB: 2, DM: 3, CM: 4, AM: 5, LW: 6, RW: 6, ST: 7 };
    const pref = { GK: [1, 12, 23, 31], CB: [4, 5, 3, 15, 24], LB: [3, 13, 22], RB: [2, 22, 27], DM: [6, 16, 18], CM: [8, 14, 20, 21], AM: [10, 19, 26], LW: [11, 17], RW: [7, 17, 77], ST: [9, 99, 19, 29] };
    const list = t.pl.map((id) => state.players[id]).filter((p) => !p.num).sort((a, b) => order[a.pos] - order[b.pos] || b.ovr - a.ovr);
    for (const p of list) {
      let n = (pref[p.pos] || []).find((x) => !taken.has(x));
      if (!n) for (n = 2; taken.has(n); n++);
      p.num = n;
      taken.add(n);
    }
  }
  KM.assignNumbers = assignNumbers;

  // Lig tanımındaki bir kulübü oyun durumuna ekler (lig takımları ve transfer pazarındaki diğer lig kulüpleri için ortak)
  KM.makeTeam = function (state, td, lgId) {
    const fr = KM.rng(KM.hash('km26-squads')); // kurgusal oyuncular her yeni oyunda aynı olsun
    const t = { id: td.id, lg: lgId, name: td.name, short: td.short, c1: td.c1, c2: td.c2, rep: td.rep, budget: td.budget, level: td.level, formation: '4-2-3-1', tac: { men: 1, press: 1, pass: 1 }, xi: [], bench: [], pl: [] };
    state.teams[td.id] = t;
    if (td.defs) {
      // Gerçek kadro (data/build): kurgusal oyuncu eklenmez
      for (const d of td.defs) addRealPlayer(state, t, d);
      const top = KM.squad(state, t).map((p) => p.ovr).sort((a, b) => b - a).slice(0, 16);
      t.level = Math.round(top.reduce((a, b) => a + b, 0) / top.length) - 2; // altyapı/takviye üretimi için
      Object.assign(t, { full: td.full, founded: td.founded, city: td.city, stadium: td.stadium, capacity: td.capacity, rivals: td.rivals, wageBudget: td.wageBudget, finance: td.finance, academy: td.academy, facilities: td.facilities, fans: td.fans, expectation: td.expectation });
    } else {
      for (const line of td.players) {
        const [n, pos, age, ovr] = line.split('|');
        makePlayer(state, t, n, pos, +age, +ovr, fr, false);
      }
      fillSquad(state, t, td.level, fr);
    }
    assignNumbers(state, t);
    t.formation = KM.bestFormation(state, t);
    KM.autoLineup(state, t);
    return t;
  };

  KM.newGame = function (teamId, manager, leagueId) {
    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const r = KM.rng(seed);
    const lg = KM.DATA.leagues.find((l) => l.id === leagueId) || KM.DATA.leagues[0];
    const state = {
      v: 1, data: lg.real ? lg.id + '@' + lg.dataDate : null, seed, manager: manager || 'Menajer', user: teamId, league: lg.id, leagueName: lg.name,
      season: KM.START_SEASON, week: 0, nextId: 1, teams: {}, order: [], players: {}, fixtures: [],
      news: [], history: [], training: 'normal', settings: { speed: 2, autoSub: false }, sold: {},
    };
    for (const td of lg.teams) {
      KM.makeTeam(state, td, lg.id);
      state.order.push(td.id);
    }
    state.fixtures = KM.makeFixtures(state.order, r);
    const ut = state.teams[teamId];
    state.objective = KM.objective(state, ut);
    KM.addNews(state, 'Hoş geldin hocam!', `${ut.name} yönetimi seni yeni teknik direktör olarak açıkladı. Yönetimin hedefi: ${KM.objectiveText(state.objective)}. Transfer bütçen: ${KM.money(ut.budget)}.`, { from: 'board', type: 'board' });
    return state;
  };

  // ---------- Kadro ----------
  KM.squad = (state, t) => t.pl.map((id) => state.players[id]);

  KM.effOvr = function (p, slotPos, useCond = true) {
    let v = p.ovr - KM.posPenalty(p.pos, slotPos);
    if (useCond && p.cond < 100) v -= (100 - p.cond) * 0.22;
    if (p.inj > 0 || p.ban > 0) v -= 100;
    return v;
  };

  KM.autoLineup = function (state, t, useCond = true) {
    const slots = KM.FORMATIONS[t.formation];
    const pool = KM.squad(state, t).filter((p) => !(p.inj > 0) && !(p.ban > 0));
    // mevki dışı oynatma cezası iki kat sayılır: oyuncular kendi mevkilerinde tercih edilir
    const val = (p, i) => KM.effOvr(p, slots[i].p, useCond) - KM.posPenalty(p.pos, slots[i].p);
    const xi = new Array(11).fill(null);
    const used = new Set();
    const pairs = [];
    for (let i = 0; i < slots.length; i++) for (const p of pool) pairs.push([val(p, i), i, p]);
    pairs.sort((a, b) => b[0] - a[0]);
    for (const [, i, p] of pairs) if (!xi[i] && !used.has(p.id)) { xi[i] = p; used.add(p.id); }
    // iyileştirme: iki oyuncunun yerini değiştir ya da yedekten birini al
    for (let pass = 0; pass < 4; pass++) {
      let changed = false;
      for (let i = 0; i < 11; i++) {
        for (let j = i + 1; j < 11; j++) {
          if (!xi[i] || !xi[j]) continue;
          if (val(xi[j], i) + val(xi[i], j) > val(xi[i], i) + val(xi[j], j) + 0.01) { [xi[i], xi[j]] = [xi[j], xi[i]]; changed = true; }
        }
        for (const p of pool) {
          if (used.has(p.id) || !xi[i]) continue;
          if (val(p, i) > val(xi[i], i) + 0.01) { used.delete(xi[i].id); xi[i] = p; used.add(p.id); changed = true; }
        }
      }
      if (!changed) break;
    }
    t.xi = xi.filter(Boolean).map((p) => p.id);
    // yedekler: 1 kaleci + en iyiler
    const rest = pool.filter((p) => !used.has(p.id)).sort((a, b) => b.ovr - a.ovr - (100 - b.cond) * 0.1 + (100 - a.cond) * 0.1);
    const bench = [];
    const gk = rest.find((p) => p.pos === 'GK');
    if (gk) bench.push(gk.id);
    for (const p of rest) if (bench.length < 9 && !bench.includes(p.id) && p.pos !== 'GK') bench.push(p.id);
    t.bench = bench;
  };

  // Yapay zekâ: oyun kimliğine uygun dizilişler önce denenir (eşitlikte onlar seçilir)
  const STY_FORM = { pos: ['4-3-3', '4-2-3-1'], gp: ['4-3-3', '4-2-3-1'], ctr: ['4-2-3-1', '4-4-2'], wing: ['4-4-2', '4-2-3-1'], dir: ['4-4-2', '3-5-2'], blk: ['4-2-3-1', '4-1-4-1'] };
  KM.bestFormation = function (state, t) {
    let best = '4-2-3-1', bv = -1;
    const pref = (t.id !== state.user && KM.aiStyle && STY_FORM[KM.aiStyle(t)]) || ['4-2-3-1'];
    const list = [...pref, ...Object.keys(KM.FORMATIONS).filter((f) => !pref.includes(f))];
    for (const f of list) {
      const tmp = { ...t, formation: f };
      KM.autoLineup(state, tmp, false);
      const v = KM.lineupStrength(state, tmp, false) - (pref.includes(f) ? 0 : 0.8);
      if (v > bv + 0.3) { bv = v; best = f; }
    }
    return best;
  };

  KM.lineupStrength = function (state, t, useCond = true) {
    const slots = KM.FORMATIONS[t.formation];
    if (!t.xi.length) return 0;
    let s = 0;
    t.xi.forEach((id, i) => (s += KM.effOvr(state.players[id], slots[i].p, useCond)));
    return s / 11;
  };

  KM.teamRating = function (state, t) {
    const best = KM.squad(state, t).sort((a, b) => b.ovr - a.ovr).slice(0, 14);
    return best.reduce((s, p) => s + p.ovr, 0) / best.length;
  };

  // Maç motoruna verilecek takım bilgisi
  KM.matchSide = function (state, t) {
    const mk = (id) => {
      const p = state.players[id];
      return { id: p.id, name: p.n, num: p.num, pos: p.pos, ovr: p.ovr, attrs: KM.attrs(p), ex: KM.exAttrs ? KM.exAttrs(p) : null, cond: p.cond };
    };
    return {
      id: t.id, name: t.name, short: t.short, c1: t.c1, c2: t.c2, formation: t.formation, tactic: { ...t.tac },
      roles: t.roles && t.rolesF === t.formation ? t.roles.slice() : null, fam: t.fam ? KM.famOf(t) : null,
      xi: t.xi.map(mk), bench: t.bench.map(mk),
    };
  };

  // ---------- Fikstür ----------
  KM.makeFixtures = function (ids, r) {
    const teams = shuffle(r, ids.slice());
    if (teams.length % 2) teams.push(null);
    const n = teams.length, rounds = [];
    for (let k = 0; k < n - 1; k++) {
      const wk = [];
      for (let i = 0; i < n / 2; i++) {
        const a = teams[i], b = teams[n - 1 - i];
        if (a && b) wk.push(k % 2 === 0 && i === 0 ? { h: b, a } : { h: a, a: b });
      }
      rounds.push(wk);
      teams.splice(1, 0, teams.pop());
    }
    const second = rounds.map((wk) => wk.map((m) => ({ h: m.a, a: m.h })));
    return [...rounds, ...second].map((wk) => wk.map((m) => ({ h: m.h, a: m.a, hg: null, ag: null })));
  };

  KM.table = function (state) {
    const T = {};
    for (const id of state.order) T[id] = { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
    for (const wk of state.fixtures)
      for (const m of wk) {
        if (m.hg == null) continue;
        const h = T[m.h], a = T[m.a];
        h.p++; a.p++; h.gf += m.hg; h.ga += m.ag; a.gf += m.ag; a.ga += m.hg;
        if (m.hg > m.ag) { h.w++; a.l++; h.pts += 3; h.form.push('G'); a.form.push('M'); }
        else if (m.hg < m.ag) { a.w++; h.l++; a.pts += 3; a.form.push('G'); h.form.push('M'); }
        else { h.d++; a.d++; h.pts++; a.pts++; h.form.push('B'); a.form.push('B'); }
      }
    return Object.values(T).sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || state.teams[x.id].name.localeCompare(state.teams[y.id].name, 'tr'));
  };

  KM.userMatch = function (state) {
    const wk = state.fixtures[state.week];
    return wk ? wk.find((m) => m.h === state.user || m.a === state.user) : null;
  };

  // ---------- Hedef ----------
  KM.objective = function (state, t) {
    const ranks = state.order.map((id) => [id, KM.teamRating(state, state.teams[id])]).sort((a, b) => b[1] - a[1]);
    const r = ranks.findIndex((x) => x[0] === t.id) + 1;
    if (r <= 1) return { type: 'champ', pos: 1 };
    if (r <= 3) return { type: 'top', pos: 3 };
    if (r <= 5) return { type: 'euro', pos: 5 };
    if (r <= 10) return { type: 'mid', pos: 10 };
    return { type: 'safe', pos: state.order.length - 3 };
  };
  KM.objectiveText = (o) =>
    ({ champ: 'şampiyonluk', top: 'ilk 3', euro: 'ilk 5 (Avrupa kupaları)', mid: 'ilk 10', safe: `ligde kalmak (${o.pos}. sıra veya üstü)` }[o.type]);

  KM.addNews = function (state, title, body, extra) {
    state.news.unshift({ id: 'n' + Date.now() + Math.random().toString(36).slice(2, 6), wk: state.week + 1, season: state.season, title, body, read: false, ...(extra || {}) });
    if (state.news.length > 60) state.news.length = 60;
  };

  // ---------- Maç sonrası ----------
  KM.applyResult = function (state, m, res) {
    m.hg = res.hg; m.ag = res.ag;
    m.ev = res.events.filter((e) => e.type === 'goal' || e.type === 'red').map((e) => ({ t: e.type, m: e.min, s: e.side, p: e.pid, n: e.name }));
    m.st = res.stats;
    for (const pr of res.players) {
      const p = state.players[pr.id];
      if (!p) continue;
      p.cond = Math.round(clamp(pr.energy, 0, 100));
      if (pr.played) {
        p.s.app++; p.s.g += pr.g; p.s.a += pr.a; p.s.rt += pr.rating;
        if (p.ct && p.ct.mp && p.tm === state.user && KM.payBonus) KM.payBonus(state, p); // maç başı prim
      }
      if (pr.red) { p.ban = 1; p._banNew = true; }
      if (pr.inj) p.inj = pr.inj;
      else if (pr.played && !(p.inj > 0)) injuryRoll(state, p, pr);
    }
    if (KM.tacAfter && (m.h === state.user || m.a === state.user)) KM.tacAfter(state, m, res);
  };

  // Maç sonrası sakatlık (maç motorundan bağımsız): yorgunluk ve antrenman yoğunluğu riski artırır.
  // p.inj = kaçırılacak maç sayısı, p.injT = sakatlık türü
  KM.INJURIES = [
    ['Darbe', 1, 1, 40], ['Kas zorlanması', 1, 2, 25], ['Ayak bileği burkulması', 2, 3, 14], ['Kasık sakatlığı', 2, 4, 7],
    ['Hamstring sakatlığı', 3, 5, 9], ['Diz bağı zedelenmesi', 6, 10, 3.5], ['Kemik kırığı', 8, 14, 1.5],
  ];
  function injuryRoll(state, p, pr) {
    const user = p.tm === state.user;
    const trF = user ? (state.training === 'hard' ? 1.3 : state.training === 'light' ? 0.8 : 1) : 1;
    const chance = (0.014 + Math.max(0, 100 - (pr.energy ?? 80)) * 0.00025) * trF * (p.age >= 32 ? 1.2 : 1);
    if (Math.random() >= chance) return;
    const tot = KM.INJURIES.reduce((a, x) => a + x[3], 0);
    let x = Math.random() * tot, k = 0;
    while (x > KM.INJURIES[k][3]) x -= KM.INJURIES[k++][3];
    const [name, a, b] = KM.INJURIES[k];
    p.inj = rint(Math.random, a, b);
    p.injT = name;
    p._injNew = true;
    if (user) p.injRep = true;
  }

  // Hafta sonu: dinlenme, antrenman, sakatlık/ceza süreleri
  KM.endWeek = function (state) {
    const userT = state.teams[state.user];
    const tr = state.training;
    const rec = tr === 'light' ? 32 : tr === 'hard' ? 18 : 25;
    const growth = tr === 'light' ? 0.03 : tr === 'hard' ? 0.1 : 0.06;
    const grew = [];
    for (const id of state.order) {
      const t = state.teams[id];
      for (const p of KM.squad(state, t)) {
        p.cond = Math.min(100, p.cond + (t === userT ? rec : 26));
        if (p.ban > 0 && !p._banNew) p.ban--;
        delete p._banNew;
        if (p.inj > 0 && !p._injNew) p.inj--;
        delete p._injNew;
        if (t === userT) {
          if (p.age <= 24 && p.ovr < p.pot && Math.random() < growth) {
            p.ovr++;
            grew.push(`${p.n} (${p.ovr})`);
          } else if (p.age >= 31 && Math.random() < 0.025) p.ovr--;
        }
      }
    }
    if (grew.length) KM.addNews(state, 'Antrenman raporu', `Bu hafta antrenmanlarda gelişim gösterenler: ${grew.join(', ')}.`, { from: 'asst', type: 'training' });
    state.week++;
    if (KM.mktWeek) KM.mktWeek(state); // transfer pazarı: teklifler, görüşme süreleri, sözleşme uyarıları
    if (KM.asstWeek) KM.asstWeek(state); // yardımcı antrenör: sakatlık raporu, rakip analizi
  };

  // ---------- Transfer ----------
  KM.askingPrice = function (state, p) {
    const t = state.teams[p.tm];
    let v = KM.value(p);
    if (t.xi.includes(p.id)) v *= 1.3;
    v *= 1 + (t.rep - 60) / 200;
    return Math.round(v * 20) / 20;
  };

  KM.canBuy = function (state, p) {
    const u = state.teams[state.user];
    const from = state.teams[p.tm];
    const price = KM.askingPrice(state, p);
    if (p.tm === state.user) return { ok: false, why: 'Bu oyuncu zaten senin takımında.' };
    if (u.pl.length >= 32) return { ok: false, why: 'Kadron dolu (en fazla 32 oyuncu).' };
    if (u.budget < price) return { ok: false, why: 'Bütçe yetersiz.' };
    if (from.pl.length <= 18) return { ok: false, why: `${from.name} kadrosu çok dar, satmıyor.` };
    if (p.pos === 'GK' && KM.squad(state, from).filter((x) => x.pos === 'GK').length <= 2) return { ok: false, why: `${from.name} kalecisini satmıyor.` };
    return { ok: true, price };
  };

  KM.buy = function (state, pid) {
    const p = state.players[pid];
    const chk = KM.canBuy(state, p);
    if (!chk.ok) return chk;
    const u = state.teams[state.user], from = state.teams[p.tm];
    moveCount(state, p, from, u);
    u.budget = Math.round((u.budget - chk.price) * 100) / 100;
    from.budget = Math.round((from.budget + chk.price) * 100) / 100;
    KM.addNews(state, 'Transfer', `${p.n}, ${KM.money(chk.price)} bedelle ${from.name} takımından kadrona katıldı.`);
    return { ok: true, price: chk.price };
  };

  // from: oyuncunun kulübü (serbest oyuncuysa null), to: yeni kulüp (serbest bırakılıyorsa null)
  function moveCount(state, p, from, to) {
    if (from) {
      from.pl = from.pl.filter((id) => id !== p.id);
      from.xi = from.xi.filter((id) => id !== p.id);
      from.bench = from.bench.filter((id) => id !== p.id);
    }
    p.num = 0;
    if (to) {
      to.pl.push(p.id);
      p.tm = to.id;
      assignNumbers(state, to);
    }
    if (!from) return;
    KM.autoLineup(state, from);
    if (from.id !== state.user) {
      // satan takım kadroyu tamamlar
      if (from.pl.length < 20) {
        const r = Math.random;
        const pos = p.pos;
        const np = makePlayer(state, from, genName(r), pos, rint(r, 18, 21), clamp(from.level - 8 + rint(r, -3, 3), 50, 80), r, true);
        assignNumbers(state, from);
        void np;
      }
    }
  }

  KM.movePlayer = moveCount;
  KM.makePlayer = makePlayer;
  KM.NEED = NEED;

  // Bir oyuncu için gelen teklif
  KM.sellOffer = function (state, pid) {
    const p = state.players[pid];
    const key = state.season + '-' + state.week;
    if (state.sold[pid] === key) return { ok: false, why: 'Bu hafta bu oyuncu için teklif toplandı. Gelecek hafta yeniden dene.' };
    state.sold[pid] = key;
    const v = KM.value(p);
    const buyers = state.order.filter((id) => id !== state.user && state.teams[id].budget >= v * 0.7 && state.teams[id].pl.length < 30);
    if (!buyers.length || Math.random() < 0.15) return { ok: false, why: 'Şu an bu oyuncuya ilgilenen kulüp yok.' };
    // oyuncuyu en çok isteyen: güçlü ama oyuncuya ihtiyacı olan takım
    const buyer = state.teams[pick(Math.random, buyers)];
    const amount = Math.min(buyer.budget, Math.round(v * (0.75 + Math.random() * 0.35) * 20) / 20);
    return { ok: true, buyer: buyer.id, amount };
  };

  KM.sell = function (state, pid, buyerId, amount) {
    const p = state.players[pid];
    const u = state.teams[state.user], b = state.teams[buyerId];
    if (u.pl.length <= 16) return { ok: false, why: 'Kadronda en az 16 oyuncu kalmalı.' };
    if (p.pos === 'GK' && KM.squad(state, u).filter((x) => x.pos === 'GK').length <= 2) return { ok: false, why: 'En az 2 kalecin kalmalı.' };
    moveCount(state, p, u, b);
    KM.autoLineup(state, b);
    u.budget = Math.round((u.budget + amount) * 100) / 100;
    b.budget = Math.round((b.budget - amount) * 100) / 100;
    const soPaid = KM.sellOn ? KM.sellOn(state, p, amount, u, b) : 0;
    if (!u.xi.length || u.xi.length < 11) KM.autoLineup(state, u);
    KM.addNews(state, 'Transfer', `${p.n}, ${KM.money(amount)} karşılığında ${b.name} takımına satıldı.${soPaid ? ` Sözleşmedeki sonraki satıştan pay nedeniyle eski kulübüne ${KM.money(soPaid)} ödendi.` : ''}`);
    return { ok: true };
  };

  // Kullanıcı kadrosunda eksik varsa (sakat/cezalı/satılmış) tamamla
  KM.validateUserLineup = function (state) {
    const t = state.teams[state.user];
    const ok = (id) => { const p = state.players[id]; return p && p.tm === t.id && !(p.inj > 0) && !(p.ban > 0); };
    const bad = t.xi.length !== 11 || t.xi.some((id) => !ok(id));
    if (bad) {
      const keep = t.xi.slice();
      KM.autoLineup(state, t);
      return keep.length ? 'İlk 11’de oynayamayacak oyuncu vardı; kadro otomatik düzenlendi.' : null;
    }
    t.bench = t.bench.filter(ok);
    return null;
  };

  // ---------- Sezon sonu ----------
  KM.endSeason = function (state) {
    const table = KM.table(state);
    const champ = state.teams[table[0].id];
    const userPos = table.findIndex((r) => r.id === state.user) + 1;
    const players = Object.values(state.players);
    const top = players.filter((p) => p.s.g > 0).sort((a, b) => b.s.g - a.s.g)[0];
    const summary = {
      season: state.season, champion: champ.id, userPos, objective: state.objective,
      met: userPos <= state.objective.pos, top: top ? { n: top.n, tm: top.tm, g: top.s.g } : null,
      prize: 0,
    };
    // ödül
    for (let i = 0; i < table.length; i++) {
      const t = state.teams[table[i].id];
      const prize = Math.round((18 - i) * 0.9 * 10) / 10 + 2;
      t.budget = Math.round((t.budget + prize) * 10) / 10;
      if (t.id === state.user) summary.prize = prize;
    }
    state.history.push(summary);

    if (KM.mktSeasonEnd) KM.mktSeasonEnd(state); // biten sözleşmeler, serbest oyuncular

    // yaşlanma, gelişim, emeklilik
    const r = Math.random;
    for (const t of Object.values(state.teams)) {
      for (const p of KM.squad(state, t)) {
        p.age++;
        let d;
        if (p.age <= 21) d = rint(r, 1, 5);
        else if (p.age <= 24) d = rint(r, 0, 3);
        else if (p.age <= 28) d = rint(r, -1, 2);
        else if (p.age <= 31) d = rint(r, -2, 1);
        else if (p.age <= 33) d = rint(r, -3, 0);
        else d = rint(r, -5, -1);
        if (d > 0) d = Math.min(d, Math.max(0, p.pot - p.ovr));
        if (d < 0 && p.ovr > (p.pk || 0)) p.pk = p.ovr; // zirve gücü (yerine gelecek gencin potansiyeli için)
        p.ovr = clamp(p.ovr + d, 45, 92);
        if (p.ovr > p.pot) p.pot = p.ovr;
        p.s = { app: 0, g: 0, a: 0, rt: 0 };
        p.cond = 100; p.inj = 0; p.ban = 0;
        delete p.injT; delete p.injRep;
        const retire = p.age >= 37 || (p.age >= 34 && r() < (p.age - 33) * 0.2);
        if (retire) {
          if (KM.onRetire) KM.onRetire(state, p, t);
          t.pl = t.pl.filter((id) => id !== p.id);
          t.xi = t.xi.filter((id) => id !== p.id);
          t.bench = t.bench.filter((id) => id !== p.id);
          delete state.players[p.id];
          if (t.id === state.user) KM.addNews(state, 'Emeklilik', `${p.n} ${p.age} yaşında futbolu bıraktı.`);
        }
      }
      // altyapıdan gençler (sirkülasyon açıksa diğer kulüplere emekli olanların yerine genç yetenek gelir)
      const n = t.id === state.user ? 2 : KM.circSeasonEnd && state.mkt ? 0 : 1;
      for (let i = 0; i < n; i++) {
        const pos = pick(r, KM.POS.filter((x) => x !== 'GK'));
        const np = makePlayer(state, t, genName(r), pos, rint(r, 17, 19), clamp(t.level - 12 + rint(r, -3, 4), 48, 72), r, true);
        np.pot = clamp(np.ovr + rint(r, 8, 22), np.ovr, 88);
        if (t.id === state.user) KM.addNews(state, 'Altyapı', `Altyapıdan ${np.n} (${KM.POS_LONG[pos]}, ${np.age} yaş) A takıma yükseldi.`, { from: 'asst', type: 'youth' });
      }
    }
    if (KM.circSeasonEnd) KM.circSeasonEnd(state); // genç yetenekler, kulüpler arası transferler, kadro budama
    for (const t of Object.values(state.teams)) {
      if (KM.aiSignFree && t.id !== state.user) KM.aiSignFree(state, t); // eksik mevkiye önce serbest oyuncu
      fillSquad(state, t, t.level, r);
      assignNumbers(state, t);
      if (t.id !== state.user) t.formation = KM.bestFormation(state, t);
      KM.autoLineup(state, t);
    }
    if (KM.circAfter) KM.circAfter(state); // serbest oyuncu havuzunu dengele
    state.season++;
    state.week = 0;
    state.sold = {};
    state.fixtures = KM.makeFixtures(state.order, Math.random);
    state.objective = KM.objective(state, state.teams[state.user]);
    KM.addNews(state, 'Yeni sezon', `${state.season}/${String(state.season + 1).slice(2)} sezonu başlıyor. Yönetimin hedefi: ${KM.objectiveText(state.objective)}.`, { from: 'board', type: 'board' });
    if (KM.sendAnalysis) KM.sendAnalysis(state);
    return summary;
  };

  // ---------- Kayıt ----------
  // Kayıt küçültme: oyuncu kayıtlarından boş/varsayılan alanlar ve veri paketinden geri üretilebilen
  // ayrıntılı özellikler (at) çıkarılır; yüklemede KM.hydrate ile tamamlanır.
  function compact(k, v) {
    if (this && this.seed !== undefined && this.pos !== undefined && this.ovr !== undefined) {
      if (k === 'at' || (k === 'wageW' && this.ct)) return undefined;
      if (v === null || v === false) return undefined;
      if (k === 's' && v && !v.app && !v.g && !v.a) return undefined;
    }
    return v;
  }
  KM.serialize = (state) => JSON.stringify(state, compact);
  let atIndex = null;
  KM.hydrate = function (state) {
    if (!atIndex) {
      atIndex = {};
      for (const lg of KM.DATA.leagues) for (const t of lg.teams) for (const d of t.defs || []) atIndex[d.rid] = d.at;
    }
    for (const p of Object.values(state.players)) {
      if (!p.s) p.s = { app: 0, g: 0, a: 0, rt: 0 };
      if (!p.at && p.rid && atIndex[p.rid]) p.at = atIndex[p.rid];
    }
    return state;
  };
  KM.save = function (state) {
    try {
      localStorage.setItem(KM.SAVE_KEY, KM.serialize(state));
      return true;
    } catch (e) {
      return false;
    }
  };
  KM.hasSave = function () {
    try { return !!localStorage.getItem(KM.SAVE_KEY); } catch (e) { return false; }
  };
  KM.load = function () {
    try {
      const s = localStorage.getItem(KM.SAVE_KEY);
      return s ? KM.hydrate(JSON.parse(s)) : null;
    } catch (e) {
      return null;
    }
  };
  KM.wipe = function () {
    try { localStorage.removeItem(KM.SAVE_KEY); } catch (e) { /* yok */ }
  };
})();
