#!/usr/bin/env node
/* Kulüp Menajeri 26 — lig veri derleyici
 *
 * Kullanım:  node tools/build.js tr1
 *
 * Girdi (data/leagues/<lig>/):
 *   clubs.json    kulüp bilgileri (gerçek bilgiler + "game" altında oyun tahminleri)
 *   facts.json    import_wikipedia.py çıktısı: kaynaktan okunan gerçek oyuncu bilgileri
 *   ratings.json  editoryal oyun puanları (genel güç ve mevki düzeltmeleri)
 * Çıktı:
 *   data/leagues/<lig>/players.json  okunabilir tam oyuncu veri tabanı (gerçek + tahmin alanları ayrı)
 *   data/build/<lig>.js              oyunun yüklediği sıkıştırılmış paket (KM.registerLeague)
 *
 * Gerçek veriler "f" (fact) altında, oyun tahminleri "g" (game) altında tutulur.
 * Doğrulanamayan gerçek bilgiler (kilo, güçlü ayak, sözleşme bitişi, piyasa değeri) uydurulmaz: null bırakılır.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const A = require('../js/attributes.js');

const lg = process.argv[2];
if (!lg) { console.error('Kullanım: node tools/build.js <lig>'); process.exit(1); }
const dir = path.join(ROOT, 'data', 'leagues', lg);
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const clubsDb = read('clubs.json');
const facts = read('facts.json');
const ratings = read('ratings.json');
const REF = clubsDb.league.ageRefDate || '2026-07-01'; // oyun içi yaşın hesaplandığı tarih (sezon başı)

const NAT = require('./nations.json');
const NAT_FIX = { SER: 'SRB', NGR: 'NGA', SPA: 'ESP', SWI: 'SUI', ROM: 'ROU' };

// ---------- yardımcılar ----------
const TR_ASCII = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
function slug(s) {
  return s.toLowerCase().replace(/[çğıöşüâîû]/g, (c) => TR_ASCII[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
const cleanName = (n) => n.replace(/\s*\(\*\)\s*$/, '').replace(/\s*\*\s*$/, '').trim();
function ageAt(dob, ref) {
  if (!dob) return null;
  const [y, m, d] = dob.split('-').map(Number), [ry, rm, rd] = ref.split('-').map(Number);
  return ry - y - (rm < m || (rm === m && rd < d) ? 1 : 0);
}

// Wikipedia mevki yazısı -> oyun mevkileri
const POS_WORDS = [
  [/goalkeeper/i, 'GK'], [/left[- ]?back|left wing-back/i, 'LB'], [/right[- ]?back|right wing-back/i, 'RB'],
  [/centre[- ]?back|center[- ]?back|central defender/i, 'CB'], [/full[- ]?back|wing-back/i, 'FB'],
  [/defensive midfielder/i, 'DM'], [/central midfielder|\bCM\b/i, 'CM'], [/attacking midfielder|second striker/i, 'AM'],
  [/left winger|left wing\b|left midfielder/i, 'LW'], [/right winger|right wing\b|right midfielder/i, 'RW'],
  [/winger|wide midfielder/i, 'W'], [/striker|centre[- ]?forward|forward/i, 'ST'], [/midfielder/i, 'CM'], [/defender/i, 'CB'],
];
function positionsFromText(text, grp) {
  const out = [];
  if (text) {
    for (const part of text.split(/,|\/|\band\b|(?<=[a-z])(?=[A-Z])/)) {
      const hit = POS_WORDS.find(([re]) => re.test(part));
      if (hit && !out.includes(hit[1])) out.push(hit[1]);
    }
  }
  if (!out.length) out.push({ GK: 'GK', DF: 'CB', MF: 'CM', FW: 'ST' }[grp] || 'CM');
  // belirsiz kanat / bek: iki tarafı da ekle
  const res = [];
  for (const p of out) {
    if (p === 'W') res.push('RW', 'LW');
    else if (p === 'FB') res.push('RB', 'LB');
    else res.push(p);
  }
  // mevki grubuyla çelişirse (ör. DF listelenip 'Striker' yazıyorsa) Wikipedia kadro grubunu esas alma: yazı daha ayrıntılı
  return [...new Set(res)];
}

// ---------- puanlar ----------
function parseRating(s) {
  if (s == null) return null;
  const parts = String(s).trim().split(/\s+/);
  const r = { ovr: +parts[0] };
  const pos = [];
  for (const x of parts.slice(1)) {
    if (/^pot=\d+$/.test(x)) r.pot = +x.slice(4);
    else pos.push(x);
  }
  if (pos.length) r.pos = pos;
  return r;
}

function seniorCaps(info) {
  let c = 0;
  for (const n of (info && info.national) || []) if (!/U-?\d|under|olympic|\bB\b/i.test(n.team)) c = Math.max(c, n.caps || 0);
  return c;
}

function estimateOvr(clubLevel, age, hasArticle, caps, pos) {
  let v = clubLevel - 4;
  if (age != null) v += age <= 17 ? -12 : age === 18 ? -10 : age === 19 ? -8 : age === 20 ? -6 : age === 21 ? -4 : age === 22 ? -2 : age <= 30 ? 0 : age <= 33 ? -1 : -3;
  else v -= 6; // doğum tarihi bilinmeyen (çoğunlukla altyapı) oyuncular
  if (!hasArticle) v -= 4;
  if (caps >= 20) v += 2; else if (caps >= 5) v += 1;
  if (pos === 'GK') v -= 2; // 3./4. kaleciler genelde daha zayıf
  return Math.max(48, Math.min(80, Math.round(v)));
}

// ---------- derleme ----------
// clubs.json içinde boş bırakılan gerçek kulüp alanlarını Wikipedia bilgi kutusundan doldur (kalıcı)
let clubsChanged = false;
for (const c of clubsDb.clubs) {
  const ci = facts.clubs[c.id] && facts.clubs[c.id].clubInfo;
  if (!ci) continue;
  if (c.fullName == null && ci.fullName) { c.fullName = ci.fullName; clubsChanged = true; }
  if (c.founded == null && ci.founded) { c.founded = ci.founded; clubsChanged = true; }
}
if (clubsDb.league.dataDate == null) {
  const M = { January: 1, February: 2, March: 3, April: 4, May: 5, June: 6, July: 7, August: 8, September: 9, October: 10, November: 11, December: 12 };
  const ds = Object.values(facts.clubs).map((c) => /^(\d{1,2}) (\w+) (\d{4})$/.exec(c.squadUpdated || '')).filter(Boolean)
    .map((m) => `${m[3]}-${String(M[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`).sort();
  if (ds.length) { clubsDb.league.dataDate = ds[ds.length - 1]; clubsChanged = true; }
}
if (clubsChanged) fs.writeFileSync(path.join(dir, 'clubs.json'), JSON.stringify(clubsDb, null, 2) + '\n');

// Kulüp adı -> kimlik (tüm liglerin clubs.json dosyalarından; kiralık sahibini başka ligde de bulabilmek için)
const normClub = (n) => { let k = slug(n).replace(/^(afc|fc|sk|ac)-/, ''); for (let i = 0; i < 3; i++) k = k.replace(/-(f-c|a-f-c|s-k|f-k|j-k|s-f-k|football|afc|fc|sk|cf)$/, ''); return k; };
const clubAlias = new Map();
for (const other of fs.readdirSync(path.join(ROOT, 'data', 'leagues'))) {
  const f = path.join(ROOT, 'data', 'leagues', other, 'clubs.json');
  if (!fs.existsSync(f)) continue;
  const odb = other === lg ? clubsDb : JSON.parse(fs.readFileSync(f, 'utf8'));
  const sp = path.join(ROOT, 'data', 'leagues', other, 'sources.json');
  const wiki = fs.existsSync(sp) ? JSON.parse(fs.readFileSync(sp, 'utf8')).clubs : {};
  for (const c of odb.clubs) {
    const ref = other === lg ? c.id : other + ':' + c.id;
    for (const n of [c.name, c.fullName, c.short, wiki[c.id], ...(c.aliases || [])]) if (n) {
      const k = normClub(n);
      if (other === lg || !clubAlias.has(k)) clubAlias.set(k, ref);
    }
  }
}
const clubIdOf = (name) => (name ? clubAlias.get(normClub(name)) || null : null);
const ID_PREFIX = clubsDb.league.idPrefix || lg.replace(/\d+$/, '');

const players = [];
const usedIds = new Set();
const stats = { rated: 0, estimated: 0 };
const excluded = []; // kadro listesinde olup oyuncu sayfasına göre başka kulübe kiralanmış oyuncular
for (const c of clubsDb.clubs) {
  const fc = facts.clubs[c.id];
  if (!fc) throw new Error('facts.json içinde kulüp yok: ' + c.id);
  const rmap = ratings.players[c.id] || {};
  const level = ratings.clubLevel[c.id];
  const squadNums = new Set(fc.players.map((x) => +x.no).filter(Boolean));
  for (const p of fc.players) {
    const name = cleanName(p.name);
    const info = p.info || {};
    const dob = info.birthDate || null;
    // Kaynak çelişkisi: oyuncu sayfası "Başka Kulüp (on loan from <bu kulüp>)" diyorsa oyuncu kiralıkla ayrılmıştır
    const out = /^(.+?)\s*\(on loan from ([^)]+)\)/i.exec(info.currentClub || '');
    if (out && clubIdOf(out[2]) === c.id && clubIdOf(out[1]) !== c.id) {
      excluded.push(`${c.id}/${name}: oyuncu sayfasına göre ${out[1].trim()} takımına kiralık (kadrodan çıkarıldı)`);
      continue;
    }
    const age = ageAt(dob, REF);
    const nat = NAT_FIX[p.nat] || p.nat;
    // kiralık durumu: kadro notu veya bilgi kutusundaki "(on loan from X)"
    let loanFrom = null;
    const m1 = /on loan from (.+?)(?:\s+until\b|$)/i.exec(p.note || '');
    const m2 = /\(on loan from ([^)]+)\)/i.exec(info.currentClub || '');
    if (m1) loanFrom = m1[1].trim(); else if (m2) loanFrom = m2[1].trim();
    const r = parseRating(rmap[name]);
    const posList = r && r.pos ? r.pos : positionsFromText(info.positionText, p.grp);
    const pos = posList[0];
    const caps = seniorCaps(info);
    const ovr = r ? r.ovr : estimateOvr(level, age, !!p.wikiTitle, caps, pos);
    if (r) stats.rated++; else stats.estimated++;
    let id = ID_PREFIX + '-' + slug(name) + (dob ? '-' + dob.slice(0, 4) : '-' + c.id);
    while (usedIds.has(id)) id += 'x';
    usedIds.add(id);
    const seed = A.hash(id);
    const isCaptain = /\bcaptain\b/i.test(p.note || '') && !/vice|3rd|4th/i.test(p.note || '');
    const pot = r && r.pot ? r.pot : A.potential(ovr, age, seed);
    const at = A.generate({ pos, alt: posList.slice(1), ovr, age, heightCm: info.heightCm || null, captain: isCaptain, seed });
    const val = A.marketValue(ovr, age, pot);
    players.push({
      id, club: c.id,
      f: { // GERÇEK BİLGİLER (kaynak: Wikipedia). Bilinmeyen alanlar null.
        name, fullName: info.fullName && info.fullName !== name ? info.fullName : null,
        birthDate: dob, nationality: nat, nationalityName: NAT[nat] || null,
        heightCm: info.heightCm || null, foot: null,
        shirt: p.no ? +p.no : (info.clubNumber && !squadNums.has(info.clubNumber) ? info.clubNumber : null),
        posText: info.positionText || null, squadGroup: p.grp,
        club: c.id, owner: loanFrom ? (clubIdOf(loanFrom) || loanFrom) : c.id, onLoan: !!loanFrom, loanFrom,
        contractEnd: null, marketValue: null, seniorCaps: caps || 0,
        captain: isCaptain || null,
        src: p.wikiTitle ? 'enwiki:' + p.wikiTitle : 'enwiki:' + facts.clubs[c.id].wiki + '#squad',
      },
      g: { // OYUN TAHMİNLERİ
        pos, alt: posList.slice(1), ovr: A.overall(at, pos), pot: Math.max(pot, A.overall(at, pos)),
        value: val, wageWeekly: A.weeklyWage(ovr, c.game.rep, c.game.wageBudget),
        ageEst: age == null ? A.guessAge(seed) : null,
        attrs: at, ratingSrc: r ? 'editorial' : 'formula',
      },
    });
  }
}

// ---------- yazım ----------
const out = {
  league: clubsDb.league, generated: new Date().toISOString().slice(0, 10), factsRetrieved: facts.retrieved,
  attrKeys: A.KEYS, notes: {
    f: 'Gerçek bilgiler (Wikipedia). null = kaynakta bulunamadı / doğrulanamadı.',
    g: 'Oyun tahminleri: mevki, güç, potansiyel, özellikler, değer, maaş. Gerçek veri değildir.',
  },
  excluded,
  players,
};
fs.writeFileSync(path.join(dir, 'players.json'), JSON.stringify(out, null, 1) + '\n');

// Oyunun yüklediği paket: oyuncu satırı dizi olarak (boyut için)
const P_FIELDS = ['id', 'name', 'fullName', 'dob', 'nat', 'h', 'foot', 'num', 'pos', 'alt', 'loan', 'owner', 'contract', 'mv', 'value', 'wage', 'ovr', 'pot', 'ageEst', 'cap', 'attrs'];
const bundle = {
  id: clubsDb.league.id, name: clubsDb.league.name, country: clubsDb.league.country, season: clubsDb.league.season,
  dataDate: clubsDb.league.dataDate, ageRef: REF, attrKeys: A.KEYS, pFields: P_FIELDS,
  teams: clubsDb.clubs.map((c) => ({
    id: c.id, name: c.name, short: c.short, full: c.fullName, founded: c.founded, city: c.city, stadium: c.stadium, capacity: c.capacity,
    c1: c.colors[0], c2: c.colors[1], rivals: c.rivals, ...c.game,
    players: players.filter((p) => p.club === c.id).map((p) => [
      p.id, p.f.name, p.f.fullName, p.f.birthDate, p.f.nationality, p.f.heightCm, p.f.foot, p.f.shirt,
      p.g.pos, p.g.alt.join(' '), p.f.onLoan ? 1 : 0, p.f.owner === c.id ? null : p.f.owner, p.f.contractEnd, p.f.marketValue,
      p.g.value, p.g.wageWeekly, p.g.ovr, p.g.pot, p.g.ageEst, p.f.captain ? 1 : 0, A.KEYS.map((k) => p.g.attrs[k]).join(','),
    ]),
  })),
};
const bdir = path.join(ROOT, 'data', 'build');
fs.mkdirSync(bdir, { recursive: true });
const js = `/* OTOMATİK ÜRETİLDİ — elle düzenlemeyin. Kaynak: data/leagues/${lg}/ (node tools/build.js ${lg}) */\n` +
  `(function(){const KM=globalThis.KM=globalThis.KM||{};(KM.LEAGUE_DATA=KM.LEAGUE_DATA||{})[${JSON.stringify(lg)}]=${JSON.stringify(bundle)};})();\n`;
fs.writeFileSync(path.join(bdir, lg + '.js'), js);
for (const x of excluded) console.log('  çıkarıldı: ' + x);
console.log(`${lg}: ${players.length} oyuncu (${stats.rated} editoryal puan, ${stats.estimated} formülle tahmin) -> players.json, data/build/${lg}.js (${(js.length / 1024).toFixed(0)} KB)`);
