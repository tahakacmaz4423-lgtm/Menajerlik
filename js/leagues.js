/* Kulüp Menajeri 26 — lig paketlerini (data/build/*.js) oyunun kullandığı biçime çevirir.
 * Yeni lig eklemek için: data/leagues/<id>/ verisini hazırla, node tools/build.js <id> çalıştır,
 * üretilen data/build/<id>.js dosyasını index.html'e ekle. Sıra LEAGUE_ORDER ile belirlenir.
 */
(function () {
  const KM = (globalThis.KM = globalThis.KM || {});
  const LEAGUE_ORDER = ['tr1', 'en1', 'es1', 'fr1'];

  function ageAt(dob, ref) {
    const [y, m, d] = dob.split('-').map(Number), [ry, rm, rd] = ref.split('-').map(Number);
    return ry - y - (rm < m || (rm === m && rd < d) ? 1 : 0);
  }

  // Paket satırını oyuncu tanımına çevirir (oyun durumuna eklenmeden önceki hali)
  KM.playerDef = function (lg, row) {
    const o = {};
    lg.pFields.forEach((f, i) => (o[f] = row[i]));
    const age = o.dob ? ageAt(o.dob, lg.ageRef) : o.ageEst;
    return {
      rid: o.id, n: o.name, full: o.fullName || null, dob: o.dob || null, ageEst: !o.dob, age,
      nat: o.nat, h: o.h || null, w: o.w || null, foot: o.foot || null, num: o.num || 0,
      pos: o.pos, alt: o.alt ? o.alt.split(' ') : [], loan: !!o.loan, owner: o.owner || null, contract: o.contract || null,
      mv: o.mv == null ? null : o.mv, wageW: o.wage, ovr: o.ovr, pot: o.pot, cap: !!o.cap,
      at: o.attrs.split(',').map(Number),
    };
  };

  const regs = KM.LEAGUE_DATA || {};
  const rank = (id) => (LEAGUE_ORDER.includes(id) ? LEAGUE_ORDER.indexOf(id) : 99);
  const ids = Object.keys(regs).sort((a, b) => rank(a) - rank(b));
  KM.DATA.leagues = ids.map((id) => {
    const lg = regs[id];
    return {
      id: lg.id, name: lg.name, country: lg.country, season: lg.season, dataDate: lg.dataDate, real: true,
      attrKeys: lg.attrKeys,
      teams: lg.teams.map((t) => ({
        id: t.id, name: t.name, short: t.short, full: t.full, founded: t.founded, city: t.city, stadium: t.stadium, capacity: t.capacity,
        c1: t.c1, c2: t.c2, rivals: t.rivals || [], rep: t.rep, budget: t.transferBudget, wageBudget: t.wageBudget,
        finance: t.finance, academy: t.academy, facilities: t.facilities, fans: t.fans, expectation: t.expectation,
        defs: t.players.map((row) => KM.playerDef(lg, row)),
      })),
    };
  });
})();
