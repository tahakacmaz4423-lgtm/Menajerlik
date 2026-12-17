#!/usr/bin/env python3
"""Kulüp Menajeri 26 — Wikipedia kadro içe aktarıcı (yalnızca standart kütüphane).

Kullanım:
  python3 tools/import_wikipedia.py tr1            # data/leagues/tr1/sources.json'u okur
  python3 tools/import_wikipedia.py tr1 --offline  # yalnızca önbellekten (data/.cache) çalışır

Ne yapar:
  1. sources.json'daki her kulübün İngilizce Wikipedia sayfasından "Current squad" listesini okur
     (forma no, uyruk kodu, ana mevki grubu, ad, kiralık notu).
  2. Oyuncuların kendi Wikipedia sayfalarındaki bilgi kutusundan doğum tarihi, boy, mevki, tam ad,
     kulüp geçmişi ve milli maç sayısını okur.
  3. Sonucu data/leagues/<lig>/facts.json dosyasına yazar. Bu dosyada yalnızca kaynaktan okunan
     gerçek bilgiler bulunur; oyun değerleri (güç, özellikler, maaş...) build.js tarafından üretilir.
"""
import json, os, re, sys, time, urllib.parse, urllib.request, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = {'User-Agent': 'KM26-data-import/1.0 (hobby football manager game)'}
API = 'https://en.wikipedia.org/w/api.php'


def api(params, offline, cache_key, cache):
    if cache_key in cache:
        return cache[cache_key]
    if offline:
        raise KeyError(cache_key)
    for attempt in range(12):
        try:
            url = API + '?' + urllib.parse.urlencode(params)
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                d = json.load(r)
            cache[cache_key] = d
            time.sleep(2.5)
            return d
        except Exception as e:  # 429 vb.
            print('  tekrar deneniyor:', e, file=sys.stderr)
            time.sleep(min(60, 8 * (attempt + 1)))
    raise SystemExit('Wikipedia isteği başarısız: ' + cache_key)


# ---------- wikitext yardımcıları ----------
def section(t, names):
    for n in names:
        m = re.search(r'^(=+)\s*' + n + r'\s*=+\s*$', t, re.M | re.I)
        if m:
            lvl = len(m.group(1))  # bölüm, aynı ya da daha üst düzey bir başlığa kadar sürer (alt başlıklar dahil)
            nxt = re.search(r'^={1,%d}[^=\n]+=+\s*$' % lvl, t[m.end():], re.M)
            body = t[m.end(): m.end() + (nxt.start() if nxt else len(t) - m.end())]
            if re.search(r'\{\{\s*(?:fs|football squad)[ _]player', body, re.I):
                return body
    return None


def templates(s, name):
    out, i = [], 0
    while True:
        m = re.search(r'\{\{\s*' + name + r'\s*\|', s[i:], re.I)
        if not m:
            return out
        st = i + m.start(); d = 0; j = st
        while j < len(s):
            if s.startswith('{{', j): d += 1; j += 2; continue
            if s.startswith('}}', j):
                d -= 1; j += 2
                if d == 0: break
                continue
            j += 1
        out.append(s[st + 2: j - 2]); i = j


def fields(tpl):
    out, depth, cur, parts = {}, 0, '', []
    for ch in tpl:
        if ch in '{[': depth += 1
        if ch in '}]': depth -= 1
        if ch == '|' and depth == 0: parts.append(cur); cur = ''
        else: cur += ch
    parts.append(cur)
    for p in parts[1:]:
        if '=' in p:
            k, v = p.split('=', 1)
            out[k.strip().lower()] = v.strip()
    return out


def clean(v):
    v = re.sub(r'<ref[^>]*/>|<ref.*?</ref>', '', v or '', flags=re.S)
    v = re.sub(r'\{\{(?:flagicon|flag icon)\|[^}]*\}\}', '', v, flags=re.I)
    v = re.sub(r'\{\{efn[^}]*\}\}', '', v, flags=re.I)
    v = re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]', r'\1', v)
    v = re.sub(r'\{\{[^{}]*\}\}', '', v)
    v = re.sub(r'<[^>]+>', '', v); v = re.sub(r"'''?", '', v)
    return re.sub(r'\s+', ' ', v).strip()


def link_target(v):
    m = re.search(r'\[\[([^|\]]+)', v or '')
    return m.group(1).strip() if m else None


def parse_squad(t):
    s = section(t, ['Current squad', r'First[- ]team squad', 'Squad', r'First[- ]team', 'Players'])
    if s is None:
        return None, []
    end = re.search(r'\{\{\s*(?:fs|football squad) end', s, re.I)
    if end:
        s = s[:end.start()]  # yalnızca ilk kadro tablosu (altyapı / kiralık tabloları hariç)
    upd = re.search(r'\{\{updated\|([^}|]*)', s, re.I)
    ps = []
    for tp in templates(s, r'(?:fs|football squad)[ _]player'):
        f = fields(tp)
        nm = f.get('name', '')
        ps.append({
            'no': f.get('no', '').strip(), 'nat': f.get('nat', '').strip().upper(), 'grp': f.get('pos', '').strip().upper(),
            'name': clean(nm), 'wiki': link_target(nm), 'note': clean(f.get('other', '')),
        })
    if upd:
        date = re.sub(r'<ref.*$', '', upd.group(1), flags=re.S).strip().rstrip('.')
    else:  # bazı sayfalar {{updated}} yerine "As of <tarih>" yazar
        m = re.search(r"As of (\d{1,2} \w+ \d{4})", s)
        date = m.group(1) if m else None
    return date, ps


def parse_date(v):
    m = re.search(r'\{\{\s*birth date(?: and age)?\s*\|([^}]*)\}\}', v or '', re.I)
    if m:
        nums = [x.strip() for x in m.group(1).split('|') if re.fullmatch(r'\s*\d+\s*', x)]
        if len(nums) >= 3:
            y, mo, d = map(int, nums[:3])
            return f'{y:04d}-{mo:02d}-{d:02d}'
    return None


def parse_height(v):
    v = v or ''
    m = re.search(r'\{\{\s*height\s*\|\s*m\s*=\s*([\d.]+)', v, re.I) or re.search(r'\{\{\s*convert\s*\|\s*([\d.]+)\s*\|\s*m\b', v, re.I) \
        or re.search(r'(\d\.\d{1,2})\s*(?:&nbsp;)?\s*m\b', v)
    if m:
        x = float(m.group(1));  return round(x * 100) if x < 3 else round(x)
    m = re.search(r'\{\{\s*(?:height|convert)\s*\|\s*(?:cm\s*=\s*)?(\d{3})\s*(?:\||\}\})', v, re.I) or re.search(r'(\d{3})\s*cm', v)
    return int(m.group(1)) if m else None


def parse_infobox(t):
    ib = templates(t, 'Infobox football biography')
    if not ib:
        return None
    f = fields(ib[0])
    car = []
    for i in range(1, 40):
        c = f.get(f'clubs{i}')
        if c is None: continue
        car.append({'years': clean(f.get(f'years{i}', '')), 'club': clean(c).replace('→', '').replace('(loan)', '').strip(),
                    'loan': '(loan)' in c, 'apps': _int(f.get(f'caps{i}')), 'goals': _int(f.get(f'goals{i}'))})
    nat = []
    for i in range(1, 15):
        n = f.get(f'nationalteam{i}') or f.get(f'national_team{i}')
        if n is None: continue
        nat.append({'team': clean(n), 'years': clean(f.get(f'nationalyears{i}') or f.get(f'national_years{i}') or ''),
                    'caps': _int(f.get(f'nationalcaps{i}') or f.get(f'national_caps{i}')),
                    'goals': _int(f.get(f'nationalgoals{i}') or f.get(f'national_goals{i}'))})
    return {
        'fullName': clean(f.get('full_name') or f.get('fullname') or '') or None,
        'birthDate': parse_date(f.get('birth_date', '')),
        'heightCm': parse_height(f.get('height', '')),
        'positionText': clean(f.get('position', '')) or None,
        'currentClub': clean(f.get('current_club') or f.get('currentclub') or '') or None,
        'clubNumber': _int(f.get('club_number') or f.get('clubnumber')),
        'career': car, 'national': nat,
        'clubUpdate': clean(f.get('club_update') or f.get('pcupdate') or '') or None,
    }


def parse_club_infobox(t):
    ib = templates(t, r'(?:Infobox football club|Football club infobox)')
    if not ib:
        return None
    f = fields(ib[0])
    fy = re.search(r'(1[89]\d\d|20[0-2]\d)', f.get('founded', ''))
    return {'fullName': clean(f.get('fullname') or f.get('full_name') or '') or None,
            'founded': int(fy.group(1)) if fy else None,
            'ground': clean(f.get('ground') or f.get('stadium') or '') or None}


def _int(v):
    m = re.match(r'\s*\(?\s*(\d+)', clean(v or ''))
    return int(m.group(1)) if m else None


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    lg = sys.argv[1]; offline = '--offline' in sys.argv
    ldir = os.path.join(ROOT, 'data', 'leagues', lg)
    src = json.load(open(os.path.join(ldir, 'sources.json'), encoding='utf-8'))
    cdir = os.path.join(ROOT, 'data', '.cache'); os.makedirs(cdir, exist_ok=True)
    cpath = os.path.join(cdir, f'wikipedia-{lg}.json')
    cache = json.load(open(cpath, encoding='utf-8')) if os.path.exists(cpath) else {}
    try:
        clubs = {}
        for cid, title in src['clubs'].items():
            d = api({'action': 'parse', 'page': title, 'prop': 'wikitext|revid', 'redirects': 1, 'format': 'json', 'formatversion': 2},
                    offline, 'club:' + title, cache)
            upd, ps = parse_squad(d['parse']['wikitext'])
            clubs[cid] = {'wiki': d['parse']['title'], 'revid': d['parse'].get('revid'), 'squadUpdated': upd,
                          'clubInfo': parse_club_infobox(d['parse']['wikitext']), 'players': ps}
            print(f'{cid:4} {len(ps):3} oyuncu  (güncelleme: {upd})')
        titles = sorted({p['wiki'] for c in clubs.values() for p in c['players'] if p['wiki']})
        todo = [t for t in titles if 'page:' + t not in cache]
        for i in range(0, len(todo), 25):
            b = todo[i:i + 25]
            d = api({'action': 'query', 'titles': '|'.join(b), 'prop': 'revisions', 'rvprop': 'content|ids', 'rvslots': 'main',
                     'redirects': 1, 'format': 'json', 'formatversion': 2}, offline, 'batch:' + '|'.join(b), {})
            norm = {x['from']: x['to'] for x in d['query'].get('normalized', [])}
            red = {x['from']: x['to'] for x in d['query'].get('redirects', [])}
            pages = {p['title']: p for p in d['query']['pages']}
            for t in b:
                tt = red.get(norm.get(t, t), norm.get(t, t)); p = pages.get(tt, {})
                rev = (p.get('revisions') or [{}])[0]
                cache['page:' + t] = {'title': tt, 'revid': rev.get('revid'), 'text': rev.get('slots', {}).get('main', {}).get('content')}
            print(f'  oyuncu sayfaları: {min(i + 25, len(todo))}/{len(todo)}')
    finally:
        json.dump(cache, open(cpath, 'w', encoding='utf-8'), ensure_ascii=False)

    out = {'league': lg, 'source': 'en.wikipedia.org', 'retrieved': datetime.date.today().isoformat(), 'clubs': {}}
    for cid, c in clubs.items():
        rows = []
        for p in c['players']:
            pg = cache.get('page:' + p['wiki']) if p['wiki'] else None
            info = parse_infobox(pg['text']) if pg and pg.get('text') else None
            rows.append({**p, 'wikiTitle': pg['title'] if pg and pg.get('text') else None, 'wikiRev': pg['revid'] if pg else None, 'info': info})
        out['clubs'][cid] = {k: v for k, v in c.items() if k != 'players'} | {'players': rows}
    path = os.path.join(ldir, 'facts.json')
    json.dump(out, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    n = sum(len(c['players']) for c in out['clubs'].values())
    print(f'{path}: {len(out["clubs"])} kulüp, {n} oyuncu')


if __name__ == '__main__':
    main()
