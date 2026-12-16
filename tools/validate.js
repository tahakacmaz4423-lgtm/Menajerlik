#!/usr/bin/env node
/* Kulüp Menajeri 26 — lig veri doğrulayıcı
 * Kullanım: node tools/validate.js tr1 [--strict]
 * Hata (ERR) varsa çıkış kodu 1 olur. --strict ile uyarılar (WARN) da hata sayılır.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const A = require('../js/attributes.js');
const ROOT = path.join(__dirname, '..');
const lg = process.argv[2];
const strict = process.argv.includes('--strict');
if (!lg) { console.error('Kullanım: node tools/validate.js <lig>'); process.exit(1); }
const dir = path.join(ROOT, 'data', 'leagues', lg);
const db = JSON.parse(fs.readFileSync(path.join(dir, 'players.json'), 'utf8'));
const clubs = JSON.parse(fs.readFileSync(path.join(dir, 'clubs.json'), 'utf8'));
const NAT = JSON.parse(fs.readFileSync(path.join(__dirname, 'nations.json'), 'utf8'));

const errs = [], warns = [];
const E = (m) => errs.push(m), W = (m) => warns.push(m);
const clubIds = new Set(clubs.clubs.map((c) => c.id));
const POS = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];
const LINE = { GK: 'K', CB: 'D', LB: 'D', RB: 'D', DM: 'O', CM: 'O', AM: 'O', LW: 'F', RW: 'F', ST: 'F' };

// ---- kulüpler
if (clubs.clubs.length !== clubs.league.clubs) E(`Kulüp sayısı ${clubs.clubs.length}, beklenen ${clubs.league.clubs}`);
for (const c of clubs.clubs) {
  for (const k of ['id', 'name', 'short', 'fullName', 'founded', 'city', 'stadium', 'capacity', 'colors', 'game']) if (c[k] == null) E(`${c.id}: kulüp alanı eksik: ${k}`);
  for (const r of c.rivals || []) if (!clubIds.has(r)) E(`${c.id}: rakip kulüp bulunamadı: ${r}`);
  for (const k of ['rep', 'transferBudget', 'wageBudget', 'finance', 'academy', 'facilities', 'fans', 'expectation']) if (c.game[k] == null) E(`${c.id}: oyun alanı eksik: ${k}`);
}

// ---- oyuncular
const ids = new Set(), bySrc = new Map(), byNameDob = new Map(), byName = new Map();
const perClub = new Map([...clubIds].map((id) => [id, []]));
for (const p of db.players) {
  const tag = `${p.club}/${p.f.name}`;
  if (ids.has(p.id)) E(`Mükerrer oyuncu ID: ${p.id}`); ids.add(p.id);
  if (!clubIds.has(p.club)) { E(`${tag}: geçersiz kulüp bağlantısı`); continue; }
  perClub.get(p.club).push(p);
  if (p.f.club !== p.club) E(`${tag}: f.club (${p.f.club}) kulüple uyuşmuyor`);
  if (p.f.src && !p.f.src.includes('#squad')) {
    if (bySrc.has(p.f.src)) E(`Aynı oyuncu iki kulüpte: ${p.f.src} (${bySrc.get(p.f.src)} ve ${p.club})`);
    bySrc.set(p.f.src, p.club);
  }
  if (p.f.birthDate) {
    const k = p.f.name + '|' + p.f.birthDate;
    if (byNameDob.has(k)) E(`Aynı ad ve doğum tarihi iki kayıtta: ${k}`);
    byNameDob.set(k, p.club);
    const y = +p.f.birthDate.slice(0, 4);
    if (y < 1980 || y > 2012) E(`${tag}: şüpheli doğum yılı ${y}`);
  }
  const nk = p.f.name.toLowerCase();
  if (byName.has(nk)) W(`Aynı isim farklı kulüplerde (farklı kişi olabilir): ${p.f.name} (${byName.get(nk)}, ${p.club})`);
  byName.set(nk, p.club);
  if (!NAT[p.f.nationality]) W(`${tag}: bilinmeyen uyruk kodu ${p.f.nationality}`);
  if (p.f.shirt != null && (p.f.shirt < 1 || p.f.shirt > 99)) E(`${tag}: forma numarası geçersiz ${p.f.shirt}`);
  if (p.f.heightCm != null && (p.f.heightCm < 155 || p.f.heightCm > 210)) W(`${tag}: şüpheli boy ${p.f.heightCm}`);
  if (p.f.onLoan) {
    if (!p.f.loanFrom) E(`${tag}: kiralık ama sahibi yok`);
    if (p.f.owner === p.club) E(`${tag}: kiralık oyuncunun sahibi kendi kulübü`);
  }
  // oyun alanları
  if (!POS.includes(p.g.pos)) E(`${tag}: geçersiz mevki ${p.g.pos}`);
  for (const a of p.g.alt) if (!POS.includes(a) || a === p.g.pos) E(`${tag}: geçersiz alternatif mevki ${a}`);
  for (const k of A.KEYS) { const v = p.g.attrs[k]; if (!(v >= 1 && v <= 99)) E(`${tag}: özellik ${k}=${v} aralık dışı`); }
  const calc = A.overall(p.g.attrs, p.g.pos);
  if (calc !== p.g.ovr) E(`${tag}: genel güç (${p.g.ovr}) özelliklerden hesaplanan değerle (${calc}) uyuşmuyor`);
  if (p.g.ovr < 40 || p.g.ovr > 99) E(`${tag}: genel güç aralık dışı ${p.g.ovr}`);
  if (p.g.pot < p.g.ovr || p.g.pot > 99) E(`${tag}: potansiyel geçersiz ${p.g.pot}`);
  // bilgi kutusundaki güncel kulüp kadroyla çelişiyor mu?
}

// bilgi kutusu ile kadro listesi çelişkileri (facts.json)
const facts = JSON.parse(fs.readFileSync(path.join(dir, 'facts.json'), 'utf8'));
const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z]/g, '');
for (const [cid, c] of Object.entries(facts.clubs)) {
  const cl = clubs.clubs.find((x) => x.id === cid);
  const keys = [cl.name, cl.short, cl.fullName, c.wiki].map(norm);
  for (const p of c.players) {
    if ((db.excluded || []).some((x) => x.startsWith(`${cid}/${p.name}:`))) continue;
    const cur = p.info && p.info.currentClub;
    if (!cur) continue;
    const head = norm(cur.replace(/\(.*$/, ''));
    if (!keys.some((k) => k && (k.includes(head) || head.includes(k.slice(0, 6))))) W(`${cid}/${p.name}: oyuncu sayfasında güncel kulüp "${cur}" yazıyor (kadro listesiyle çelişki, kontrol edin)`);
  }
}

// ---- diğer liglerle çapraz kontrol: aynı oyuncu iki ligde aktif olamaz
for (const other of fs.readdirSync(path.join(ROOT, 'data', 'leagues'))) {
  if (other === lg) continue;
  const f = path.join(ROOT, 'data', 'leagues', other, 'players.json');
  if (!fs.existsSync(f)) continue;
  for (const q of JSON.parse(fs.readFileSync(f, 'utf8')).players) {
    if (q.f.src && !q.f.src.includes('#squad') && bySrc.has(q.f.src)) E(`Aynı oyuncu iki ligde: ${q.f.name} (${lg}/${bySrc.get(q.f.src)} ve ${other}/${q.club})`);
    if (q.f.birthDate && byNameDob.has(q.f.name + '|' + q.f.birthDate)) E(`Aynı ad ve doğum tarihi iki ligde: ${q.f.name} (${other}/${q.club})`);
  }
}

// ---- kadro yeterliliği
for (const [cid, list] of perClub) {
  const n = list.length;
  const by = (l) => list.filter((p) => LINE[p.g.pos] === l).length;
  if (n < 20) E(`${cid}: kadro eksik (${n} oyuncu, en az 20)`);
  else if (n < 23) W(`${cid}: kadro dar (${n} oyuncu)`);
  else if (n > 40) W(`${cid}: kadro çok kalabalık (${n})`);
  if (by('K') < 2) E(`${cid}: en az 2 kaleci gerekli (${by('K')})`);
  if (by('D') < 6) W(`${cid}: savunma oyuncusu az (${by('D')})`);
  if (by('O') < 5) W(`${cid}: orta saha oyuncusu az (${by('O')})`);
  if (by('F') < 4) W(`${cid}: hücum oyuncusu az (${by('F')})`);
  const nums = new Map();
  for (const p of list) if (p.f.shirt != null) {
    if (nums.has(p.f.shirt)) E(`${cid}: forma numarası ${p.f.shirt} iki oyuncuda (${nums.get(p.f.shirt)}, ${p.f.name})`);
    nums.set(p.f.shirt, p.f.name);
  }
}

// ---- rapor
const all = db.players;
const pct = (x) => ((100 * x) / all.length).toFixed(0) + '%';
const cnt = (f) => all.filter(f).length;
const bands = [[95, 99, 'Tarihî'], [90, 94, 'Dünya yıldızı'], [85, 89, 'Elit'], [80, 84, 'Üst düzey'], [75, 79, 'Kaliteli'], [70, 74, 'Ort. üst lig'], [65, 69, 'Rotasyon'], [60, 64, 'Alt profesyonel'], [0, 59, 'Gelişim']];
console.log(`\n== ${db.league.name} ${db.league.season} — ${clubs.clubs.length} kulüp, ${all.length} oyuncu ==`);
console.log(`Gerçek veri kapsamı: doğum tarihi ${pct(cnt((p) => p.f.birthDate))}, boy ${pct(cnt((p) => p.f.heightCm))}, forma no ${pct(cnt((p) => p.f.shirt != null))}, uyruk ${pct(cnt((p) => p.f.nationality))}, Wikipedia sayfası ${pct(cnt((p) => !p.f.src.includes('#squad')))}`);
console.log(`Kaynakta yok (null): güçlü ayak ${cnt((p) => p.f.foot == null)}, sözleşme ${cnt((p) => p.f.contractEnd == null)}, piyasa değeri ${cnt((p) => p.f.marketValue == null)}`);
console.log(`Kiralık oyuncu: ${cnt((p) => p.f.onLoan)}  |  Güç: ${cnt((p) => p.g.ratingSrc === 'editorial')} editoryal, ${cnt((p) => p.g.ratingSrc === 'formula')} formül`);
console.log('Güç dağılımı: ' + bands.map(([a, b, n]) => `${n} ${cnt((p) => p.g.ovr >= a && p.g.ovr <= b)}`).join(' · '));
console.log('Kulüp ortalamaları (en iyi 14):');
const rows = [...perClub].map(([cid, l]) => [cid, l.length, l.map((p) => p.g.ovr).sort((a, b) => b - a).slice(0, 14).reduce((a, b) => a + b, 0) / 14]).sort((a, b) => b[2] - a[2]);
console.log('  ' + rows.map(([c, n, v]) => `${c} ${v.toFixed(1)} (${n})`).join(', '));
console.log('En yüksek 10: ' + [...all].sort((a, b) => b.g.ovr - a.g.ovr).slice(0, 10).map((p) => `${p.f.name} ${p.g.ovr}`).join(', '));
console.log(`\n${errs.length} hata, ${warns.length} uyarı`);
for (const e of errs) console.log('ERR  ' + e);
for (const w of warns) console.log('WARN ' + w);
process.exit(errs.length || (strict && warns.length) ? 1 : 0);
