/* Kulüp Menajeri 26 — özgün kulüp armaları (SVG)
 * Gerçek logolar kullanılmaz; her kulübe renklerine uygun, özgün bir arma çizilir.
 * Biçim (shape) ve desen (pattern) kulüp kimliğine göre aşağıda tanımlıdır; tanımsız kulüpler için
 * kulüp kimliğinden türetilir.
 */
(function () {
  const KM = (globalThis.KM = globalThis.KM || {});

  const SHAPES = {
    heater: 'M5 4h30v17.5C35 32 28.2 38.6 20 42 11.8 38.6 5 32 5 21.5z',
    pointed: 'M20 2.5 35.5 8v13.2C35.5 31.4 28.6 38.4 20 42 11.4 38.4 4.5 31.4 4.5 21.2V8z',
    round: 'M20 3.5a18.5 18.5 0 1 1 0 37 18.5 18.5 0 0 1 0-37z',
    badge: 'M11 3h18l7 7v18.5L20 42 4 28.5V10z',
    french: 'M4.5 4h31v23c0 7.5-6.6 12.6-15.5 15C11.1 39.6 4.5 34.5 4.5 27z',
  };

  const STYLE = {
    gs: ['pointed', 'halves'], fb: ['heater', 'stripes'], bjk: ['badge', 'halves'], ts: ['french', 'sash'],
    bsk: ['round', 'diag'], sam: ['pointed', 'band'], goz: ['heater', 'quarters'], eyp: ['badge', 'chevron'],
    kas: ['round', 'hoops'], kay: ['pointed', 'stripes'], kon: ['french', 'band'], aln: ['badge', 'diag'],
    ant: ['round', 'chevron'], gfk: ['heater', 'quarters'], gb: ['pointed', 'sash'], koc: ['badge', 'stripes'],
    fkg: ['french', 'chevron'], riz: ['round', 'halves'],
    erz: ['heater', 'band'], amd: ['badge', 'halves'], cor: ['pointed', 'diag'],
    ars: ['heater', 'band'], avl: ['pointed', 'sash'], bou: ['round', 'stripes'], bre: ['badge', 'stripes'], bha: ['heater', 'stripes'],
    che: ['round', 'band'], cov: ['pointed', 'chevron'], cry: ['french', 'halves'], eve: ['badge', 'band'], ful: ['heater', 'band'],
    hul: ['round', 'stripes'], ips: ['pointed', 'band'], lee: ['french', 'chevron'], liv: ['heater', 'chevron'], mci: ['round', 'sash'],
    mun: ['badge', 'diag'], new: ['pointed', 'stripes'], nfo: ['round', 'chevron'], sun: ['heater', 'stripes'], tot: ['french', 'band'],
    rma: ['round', 'band'], fcb: ['french', 'stripes'], atm: ['pointed', 'stripes'], ath: ['heater', 'stripes'], rso: ['round', 'stripes'],
    bet: ['badge', 'stripes'], vil: ['round', 'diag'], val: ['heater', 'band'], sev: ['badge', 'sash'], cel: ['pointed', 'band'],
    osa: ['french', 'band'], ray: ['round', 'sash'], get: ['heater', 'halves'], esp: ['badge', 'stripes'], ala: ['pointed', 'stripes'],
    elc: ['round', 'band'], lev: ['french', 'stripes'], rac: ['heater', 'chevron'], dep: ['badge', 'quarters'], mal: ['round', 'stripes'],
    psg: ['round', 'band'], mar: ['heater', 'band'], mon: ['badge', 'diag'], lil: ['french', 'chevron'], lyo: ['round', 'sash'],
    len: ['pointed', 'halves'], nic: ['heater', 'stripes'], ren: ['badge', 'halves'], str: ['round', 'chevron'], tou: ['french', 'quarters'],
    brs: ['pointed', 'band'], aux: ['heater', 'sash'], ang: ['badge', 'stripes'], hac: ['round', 'halves'], lor: ['french', 'stripes'],
    pfc: ['pointed', 'chevron'], tro: ['heater', 'quarters'], lem: ['round', 'hoops'],
  };
  const PATTERNS = ['halves', 'stripes', 'band', 'diag', 'sash', 'quarters', 'chevron', 'hoops'];

  function pattern(kind, a, b) {
    switch (kind) {
      case 'halves': return `<rect width="40" height="46" fill="${a}"/><rect x="20" width="20" height="46" fill="${b}"/>`;
      case 'stripes': return `<rect width="40" height="46" fill="${a}"/>${[8, 18.5, 29].map((x) => `<rect x="${x}" width="5" height="46" fill="${b}"/>`).join('')}`;
      case 'band': return `<rect width="40" height="46" fill="${a}"/><rect x="15" width="10" height="46" fill="${b}"/>`;
      case 'diag': return `<rect width="40" height="46" fill="${a}"/><path d="M40 0v46H0z" fill="${b}"/>`;
      case 'sash': return `<rect width="40" height="46" fill="${a}"/><path d="M-4 30 30-4h10L2 40z" fill="${b}"/>`;
      case 'quarters': return `<rect width="40" height="46" fill="${a}"/><rect x="20" width="20" height="23" fill="${b}"/><rect y="23" width="20" height="23" fill="${b}"/>`;
      case 'chevron': return `<rect width="40" height="46" fill="${a}"/><path d="M0 14 20 28 40 14v9L20 37 0 23z" fill="${b}"/>`;
      case 'hoops': return `<rect width="40" height="46" fill="${a}"/>${[9, 21, 33].map((y) => `<rect y="${y}" width="40" height="5" fill="${b}"/>`).join('')}`;
      default: return `<rect width="40" height="46" fill="${a}"/>`;
    }
  }

  let uid = 0;
  KM.crest = function (t, size = 28, opt = {}) {
    const st = STYLE[t.id] || (() => { const h = KM.hash(t.id); return [Object.keys(SHAPES)[h % 5], PATTERNS[(h >> 3) % PATTERNS.length]]; })();
    const shape = SHAPES[st[0]];
    const id = 'cr' + ++uid;
    const showText = opt.text ?? size >= 40;
    const lumA = KM.lum ? KM.lum(t.c1) : 0.3;
    const plate = lumA > 0.6 ? '#0b1020' : '#ffffff';
    const plateInk = lumA > 0.6 ? '#ffffff' : '#0b1020';
    const txt = (t.short || '').slice(0, 4);
    const fs = txt.length > 3 ? 6.4 : 7.6;
    const label = showText
      ? `<rect x="${20 - (txt.length > 3 ? 11 : 9.5)}" y="17.5" width="${txt.length > 3 ? 22 : 19}" height="10" rx="2" fill="${plate}" opacity=".94"/><text x="20" y="25.1" text-anchor="middle" font-family="Manrope, Inter, system-ui, sans-serif" font-weight="800" font-size="${fs}" fill="${plateInk}" letter-spacing=".3">${KM.esc(txt)}</text>`
      : '';
    return `<svg class="crest" width="${size}" height="${Math.round(size * 1.12)}" viewBox="0 0 40 45" aria-hidden="true"><defs><clipPath id="${id}"><path d="${shape}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs><g clip-path="url(#${id})">${pattern(st[1], t.c1, t.c2)}<rect width="40" height="46" fill="url(#${id}g)"/></g>${label}<path d="${shape}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.1"/><path d="${shape}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="2.6" transform="translate(20 22.5) scale(1.06) translate(-20 -22.5)" opacity=".5"/></svg>`;
  };

  // Kulüp rengini arayüzde okunur bir vurgu rengine çevir
  KM.clubAccent = function (t) {
    const l1 = KM.lum(t.c1), l2 = KM.lum(t.c2);
    const ok = (l) => l > 0.18 && l < 0.85;
    if (ok(l1)) return t.c1;
    if (ok(l2)) return t.c2;
    return l1 > l2 ? t.c1 : t.c2;
  };
})();
