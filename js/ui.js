/* Kulüp Menajeri 26 — arayüz */
(function () {
  const KM = globalThis.KM;
  const esc = KM.esc, money = KM.money;
  const app = document.getElementById('app');
  const modalEl = document.getElementById('modal');
  const toastEl = document.getElementById('toast');

  let S = null; // oyun durumu
  let tab = 'home';
  const sub = { league: 'table', transfer: 'buy', squad: 'xi' };
  let tacPhase = 'att'; // taktik ekranı: topla / topsuz
  let sel = null; // kadroda seçili oyuncu
  let fxWeek = null;
  let fxMode = 'week', fxTeam = null; // fikstür görünümü
  let mailOpen = null, mailF = 'all'; // gelen kutusu
  let live = null; // canlı maç
  let demo = null; // giriş ekranı arka plan maçı
  let tf = { q: '', pos: 'ALL', max: 0, lg: 'ALL' };
  let nv = { pid: null, amt: null, y: null, last: null, sh: null, d: null, cl: null, so: 0 }; // pazarlık penceresi durumu
  let sf = { lg: 'ALL', pos: 'ALL', age: 0, bud: 1 }; // gözlemci taraması
  let warned = false;

  const TRAIN = { light: 'Hafif', normal: 'Normal', hard: 'Yoğun' };

  // ---------- yardımcılar ----------
  function save() {
    if (!S) return;
    if (!KM.save(S) && !warned) { warned = true; toast('Bu tarayıcı kayda izin vermiyor; ilerleme sayfa kapanınca kaybolabilir.'); }
  }
  let toastT = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('on'), 2800);
  }
  function modal(html) {
    modalEl.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
    modalEl.hidden = false;
    modalEl.firstChild.focus({ preventScroll: true });
  }
  function closeModal() { modalEl.hidden = true; modalEl.innerHTML = ''; }
  function confirmBox(title, text, okLabel, onOk, danger) {
    modal(`<h2>${esc(title)}</h2><p class="mute">${esc(text)}</p><div class="acts two"><button class="btn" data-act="close">Vazgeç</button><button class="btn ${danger ? 'danger' : 'pri'}" data-act="confirm-ok">${esc(okLabel)}</button></div>`);
    pendingOk = onOk;
  }
  let pendingOk = null;
  function loading(text) {
    let el = document.querySelector('.loading');
    if (!text) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.className = 'loading'; document.body.appendChild(el); }
    el.textContent = text;
  }

  const badge = (t, sz = 28, opt) => KM.crest(t, sz, opt);
  const IP = {
    home: '<path d="M4 4.5h7v7H4zM13 4.5h7v4.5h-7zM13 11h7v8.5h-7zM4 13.5h7v6H4z"/>',
    squad: '<path d="M9 3.5 4 6l1.6 4.2L8 9.3V20h8V9.3l2.4.9L20 6l-5-2.5a3 3 0 0 1-6 0z"/>',
    league: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5.2v1.2A2.8 2.8 0 0 0 8 10M16 6h2.8v1.2A2.8 2.8 0 0 1 16 10M12 13v3.5M8.5 20h7M10 16.5h4V20h-4z"/>',
    transfer: '<path d="M4.5 8.5h13M14.5 5l3.5 3.5-3.5 3.5M19.5 15.5h-13M9.5 12 6 15.5 9.5 19"/>',
    club: '<path d="M3 20.5h18M5 20.5v-8.5l7-5 7 5v8.5M9.5 20.5v-5h5v5M12 7V3.5l3.2 1.3L12 6.1"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14zM10 20.5a2 2 0 0 0 4 0"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    bolt: '<path d="M13 3 5.5 13.5H11L10 21l7.5-10.5H12z"/>',
    alert: '<path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.2v.3"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5.2v1.2A2.8 2.8 0 0 0 8 10M16 6h2.8v1.2A2.8 2.8 0 0 1 16 10M12 13v4M8.5 20h7"/>',
  };
  const ic = (k, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${IP[k]}</svg>`;
  const cap = (x) => x.charAt(0).toLocaleUpperCase('tr') + x.slice(1);
  const pw = (r) => Math.max(6, Math.min(100, ((r - 60) / 25) * 100));
  const form5 = (f) => {
    const a = f.slice(-5);
    while (a.length < 5) a.unshift('E');
    return `<span class="form" aria-label="Son maçlar">${a.map((x) => `<b class="${x}">${x === 'E' ? '' : x}</b>`).join('')}</span>`;
  };
  const ovrCls = (v) => (v >= 80 ? 'o1' : v >= 73 ? 'o2' : v >= 66 ? 'o3' : '');
  const ovr = (v) => `<span class="ovr ${ovrCls(v)}">${v}</span>`;
  // Başka kulübün oyuncusu: gözlemci bilgisine göre kesin güç ya da tahmin
  const estOvr = (p) => { const e = KM.est(S, p); return e.exact ? ovr(p.ovr) : `<span class="ovr est ${ovrCls(Math.round(e.mid))}" title="Tahmini ${e.lo}–${e.hi}">~${Math.round(e.mid)}</span>`; };
  const pos = (p) => `<span class="pos ${KM.POS_GROUP[p]}">${KM.POS_TR[p]}</span>`;
  const condColor = (c) => (c >= 85 ? 'var(--win)' : c >= 70 ? 'var(--draw)' : 'var(--loss)');
  const bar = (v, color) => `<span class="bar"><i style="width:${Math.max(0, Math.min(100, v))}%;background:${color || condColor(v)}"></i></span>`;
  const stars = (r) => {
    const n = Math.max(1, Math.min(5, Math.round((r - 62) / 4)));
    return `<span class="stars" aria-label="${n} yıldız">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;
  };
  const seasonLabel = () => `${S.season}/${String(S.season + 1).slice(2)}`;
  const team = (id) => S.teams[id] || KM.FA_TEAM;
  const userT = () => S.teams[S.user];
  const surname = (n) => { const a = n.split(' '); return a.length > 1 ? a.slice(1).join(' ') : n; };
  const formHtml = (f) => `<span class="form">${f.slice(-5).map((x) => `<b class="${x}">${x}</b>`).join('')}</span>`;

  // ---------- giriş ekranı ----------
  function title() {
    stopLive();
    const has = KM.hasSave();
    app.innerHTML = `<section class="title">
      <canvas id="democv" aria-hidden="true"></canvas><div class="shade"></div>
      <div class="light" style="left:-12vw;top:-10vw"></div><div class="light" style="right:-14vw;top:-8vw"></div>
      <div class="in">
        <h1>Kulüp<br>Menajeri <span>26</span></h1>
        <p>Takımını seç, kadronu kur, taktiğini belirle ve maçlarını sahada canlı izle.</p>
        ${has ? '<button class="btn pri wide" data-act="continue">Kariyere Devam Et</button>' : ''}
        <button class="btn ${has ? '' : 'pri'} wide" data-act="new">Yeni Kariyer</button>
      </div></section>`;
    startDemo();
  }

  function startDemo() {
    const cv = document.getElementById('democv');
    if (!cv) return;
    const st = KM.newGame('gs', 'demo');
    const ids = KM.shuffle(Math.random, st.order.slice()).slice(0, 2);
    const m = new KM.Match(KM.matchSide(st, st.teams[ids[0]]), KM.matchSide(st, st.teams[ids[1]]), {});
    const rd = new KM.Renderer(cv, m, { dim: false });
    demo = { m, rd, acc: 0, last: 0, raf: 0 };
    const loop = (ts) => {
      if (!demo || demo.m !== m) return;
      const dt = Math.min(0.1, (ts - (demo.last || ts)) / 1000);
      demo.last = ts;
      demo.acc += dt;
      while (demo.acc >= KM.DT) { m.step(); demo.acc -= KM.DT; }
      if (m.over) { demo = null; startDemo(); return; }
      m.flash = null;
      rd.draw(demo.acc / KM.DT);
      demo.raf = requestAnimationFrame(loop);
    };
    demo.raf = requestAnimationFrame(loop);
  }
  function stopDemo() { if (demo) { cancelAnimationFrame(demo.raf); demo = null; } }

  // ---------- takım seçimi ----------
  const pick = { tmp: null, rank: null, q: '', sort: 'power', mname: '', lg: null, cache: {} };
  const pickLeague = () => KM.DATA.leagues.find((l) => l.id === pick.lg) || KM.DATA.leagues[0];
  const DIFF = (r) => (r <= 3 ? ['d1', 'Kolay'] : r <= 6 ? ['d2', 'Orta'] : r <= 12 ? ['d3', 'Zor'] : ['d4', 'Çok zor']);
  function pickData() {
    const lg = pickLeague();
    if (!pick.cache[lg.id]) {
      const tmp = KM.newGame(lg.teams[0].id, 'x', lg.id);
      const rt = {};
      tmp.order.forEach((id) => (rt[id] = KM.teamRating(tmp, tmp.teams[id])));
      const ranked = tmp.order.slice().sort((x, y) => rt[y] - rt[x]);
      pick.cache[lg.id] = { tmp, rt, rank: Object.fromEntries(ranked.map((id, i) => [id, i + 1])) };
    }
    Object.assign(pick, pick.cache[lg.id]);
    return pick;
  }

  function pickTeam() {
    stopDemo();
    document.documentElement.style.removeProperty('--club');
    const P = pickData(), tmp = P.tmp, lg = pickLeague();
    const list = tmp.order.map((id) => tmp.teams[id]);
    if (P.sort === 'power') list.sort((x, y) => P.rank[x.id] - P.rank[y.id]);
    else if (P.sort === 'budget') list.sort((x, y) => y.budget - x.budget || P.rank[x.id] - P.rank[y.id]);
    else list.sort((x, y) => x.name.localeCompare(y.name, 'tr'));
    const sortBtn = (k, l) => `<button class="${P.sort === k ? 'on' : ''}" data-act="psort" data-k="${k}">${l}</button>`;
    app.innerHTML = `<section class="page nonav">
      <header class="pickhead">
        <div class="bar1"><button class="iconbtn" data-act="title" aria-label="Geri">${ic('back')}</button><h2 class="grow">Kulübünü seç</h2></div>
        <div class="league"><span class="lg">${ic('trophy')}</span><div><b>${esc(lg.name)}</b><small>${esc(lg.country)} · ${KM.START_SEASON}/${String(KM.START_SEASON + 1).slice(2)} sezonu · ${list.length} kulüp</small></div></div>
        ${KM.DATA.leagues.length > 1 ? `<div class="seg lgseg" role="group" aria-label="Lig">${KM.DATA.leagues.map((l) => `<button class="${l.id === lg.id ? 'on' : ''}" data-act="plg" data-k="${l.id}">${esc(l.name)}</button>`).join('')}</div>` : ''}
        <label class="searchbox">${ic('search')}<input id="tsearch" type="search" placeholder="Kulüp ara" value="${esc(P.q)}" autocomplete="off" aria-label="Kulüp ara"></label>
        <div class="sortrow"><span class="lbl" id="tcount">${list.length} kulüp</span><div class="seg" role="group" aria-label="Sıralama">${sortBtn('power', 'Güç')}${sortBtn('budget', 'Bütçe')}${sortBtn('name', 'A–Z')}</div></div>
      </header>
      <div class="panel tlist">${list.map((t) => {
        const [dc, dl] = DIFF(P.rank[t.id]);
        const r = P.rt[t.id];
        return `<button class="trow" data-act="teaminfo" data-id="${t.id}" data-q="${esc((t.name + ' ' + t.short).toLocaleLowerCase('tr'))}">
          <span class="rk">${P.rank[t.id]}</span>${badge(t, 34, { text: false })}
          <span class="nm"><b>${esc(t.name)}</b><small>${money(t.budget)} · <span class="diff ${dc}">${dl}</span></small></span>
          <span class="pw"><b>${r.toFixed(1)}</b><span class="meter"><i style="width:${pw(r)}%"></i></span></span></button>`;
      }).join('')}<div class="empty" id="tnone" hidden>Aramana uyan kulüp yok.</div></div>
      <p class="note">Güç: kadronun en iyi 14 oyuncusunun ortalaması. Zorluk, ligdeki güç sıralamasına göre belirlenir. Armalar özgün tasarımdır; kulüplerin resmi logoları değildir.</p>
    </section>`;
    filterTeams();
  }
  function filterTeams() {
    const q = pick.q.trim().toLocaleLowerCase('tr');
    let n = 0;
    document.querySelectorAll('.trow').forEach((r) => { const ok = !q || r.dataset.q.includes(q); r.hidden = !ok; if (ok) n++; });
    const c = document.getElementById('tcount'); if (c) c.textContent = n + ' kulüp';
    const e = document.getElementById('tnone'); if (e) e.hidden = n > 0;
  }

  function teamInfo(id) {
    const P = pickData(), tmp = P.tmp, t = tmp.teams[id], lg = pickLeague();
    const rk = P.rank[id], [dc, dl] = DIFF(rk), r = P.rt[id];
    const sq = KM.squad(tmp, t);
    const value = sq.reduce((x, p) => x + KM.value(p), 0);
    const top = sq.slice().sort((x, y) => y.ovr - x.ovr).slice(0, 5);
    const obj = KM.objectiveText(KM.objective(tmp, t));
    modal(`<button class="x" data-act="close" aria-label="Kapat">${ic('close')}</button>
      <div class="club-hero" style="--tc:${KM.clubAccent(t)}">${badge(t, 60)}<div><h2>${esc(t.name)}</h2><small>${esc(lg.name)} · güç sıralaması ${rk}/${tmp.order.length}</small></div></div>
      <div class="kgrid">
        <div><small>Transfer bütçesi</small><b>${money(t.budget)}</b></div>
        <div><small>Takım gücü</small><b>${r.toFixed(1)}</b><span class="meter"><i style="width:${pw(r)}%"></i></span></div>
        <div><small>Yönetim beklentisi</small><b>${esc(cap(obj))}</b></div>
        <div><small>Kadro değeri</small><b>${money(value)}</b></div>
        <div><small>Kariyer zorluğu</small><b><span class="diff ${dc}">${dl}</span></b></div>
        <div><small>Kadro</small><b>${sq.length} oyuncu</b></div>
      </div>
      <div class="sec-h" style="margin-top:16px"><h3>En iyi oyuncular</h3></div>
      <div class="toplist">${top.map((p) => `<div class="pr">${pos(p.pos)}<span>${esc(p.n)}</span><span class="age">${p.gen ? 'kurgusal · ' : ''}${p.age} yaş</span>${ovr(p.ovr)}</div>`).join('')}</div>
      <div class="field"><label for="mname">Menajer adın</label><input id="mname" maxlength="24" placeholder="Örn. Taha Hoca" autocomplete="off" value="${esc(pick.mname)}"></div>
      <div class="acts"><button class="btn pri" data-act="choose" data-id="${id}">Kariyere Başla</button></div>`);
  }

  // ---------- hub ----------
  const TABS = [['home', 'Merkez'], ['squad', 'Kadro'], ['league', 'Lig'], ['transfer', 'Transfer'], ['club', 'Kulüp']];

  function hub() {
    stopLive();
    stopDemo();
    const t = userT();
    document.documentElement.style.setProperty('--club', KM.clubAccent(t));
    const unread = S.news.filter((n) => !n.read).length;
    const body = { home: homeTab, squad: squadTab, league: leagueTab, transfer: transferTab, club: clubTab, mail: mailTab }[tab]();
    const wkTxt = S.week >= S.fixtures.length ? 'Sezon tamamlandı' : `${S.week + 1}. hafta / ${S.fixtures.length}`;
    app.innerHTML = `<section class="page">
      <header class="appbar">
        <div class="club">${badge(t, 30, { text: false })}<div><b>${esc(t.name)}</b><small>${esc(S.manager)} · ${seasonLabel()} · ${wkTxt}</small></div></div>
        <div class="budget"><small>Bütçe</small><b>${money(t.budget)}</b></div>
        <button class="iconbtn ${tab === 'mail' ? 'on' : ''}" data-act="news" aria-label="Gelen kutusu${unread ? `, ${unread} okunmamış` : ''}">${ic('bell')}${unread ? `<span class="cnt">${unread > 9 ? '9+' : unread}</span>` : ''}</button>
      </header>
      ${body}</section>
      <nav class="nav" aria-label="Ana menü"><div class="in">${TABS.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}" ${tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${IP[k]}</svg>${l}</button>`).join('')}</div></nav>`;
  }

  const STADIUM = `<div class="stadium" aria-hidden="true"><svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="stg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1528"/><stop offset=".5" stop-color="#132440"/><stop offset="1" stop-color="#0c1628"/></linearGradient>
      <radialGradient id="stl" cx=".12" cy="0" r=".7"><stop offset="0" stop-color="#d6e4ff" stop-opacity=".32"/><stop offset="1" stop-color="#d6e4ff" stop-opacity="0"/></radialGradient>
      <radialGradient id="str" cx=".88" cy="0" r=".7"><stop offset="0" stop-color="#d6e4ff" stop-opacity=".32"/><stop offset="1" stop-color="#d6e4ff" stop-opacity="0"/></radialGradient>
      <pattern id="stc" width="7" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#93a8cf" opacity=".32"/><circle cx="5.5" cy="4.6" r="1" fill="#93a8cf" opacity=".2"/></pattern>
      <linearGradient id="sts" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1020" stop-opacity=".35"/><stop offset=".55" stop-color="#0b1020" stop-opacity=".55"/><stop offset="1" stop-color="#0b1020" stop-opacity=".92"/></linearGradient>
    </defs>
    <rect width="400" height="260" fill="url(#stg)"/>
    <path d="M0 30Q200 0 400 30V128Q200 104 0 128z" fill="url(#stc)"/>
    <path d="M0 128Q200 104 400 128v7Q200 111 0 135z" fill="#20314f"/>
    <path d="M-60 260 70 136Q200 120 330 136L460 260z" fill="#143524" opacity=".7"/>
    <g fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="1.2"><path d="M200 124V260"/><ellipse cx="200" cy="176" rx="58" ry="16"/><path d="M70 136Q200 120 330 136"/></g>
    <rect width="400" height="260" fill="url(#stl)"/><rect width="400" height="260" fill="url(#str)"/>
    <rect width="400" height="260" fill="url(#sts)"/>
  </svg></div>`;

  // ----- Merkez -----
  function homeTab() {
    const t = userT();
    const table = KM.table(S);
    const posOf = (id) => table.findIndex((r) => r.id === id) + 1;
    const rowOf = (id) => table.find((r) => r.id === id);
    const myPos = posOf(S.user);
    const lgName = esc(S.leagueName);
    let hero;
    if (S.week >= S.fixtures.length) {
      const ch = team(table[0].id);
      hero = `<div class="fixture" style="--hc:${KM.clubAccent(ch)};--ac:${KM.clubAccent(t)}">${STADIUM}<div class="fx-in">
        <div class="fx-meta"><span>${ic('trophy')}${lgName} · ${seasonLabel()}</span><span class="venue">Sezon sonu</span></div>
        <div class="fx-teams" style="grid-template-columns:1fr"><div class="fx-t">${badge(ch, 60)}<b>Şampiyon: ${esc(ch.name)}</b><span class="rk">Sen ${myPos}. oldun · Hedef: ${esc(KM.objectiveText(S.objective))}</span></div></div>
        <div class="fx-act" style="grid-template-columns:1fr"><button class="btn pri play" data-act="endseason">Yeni sezona geç</button></div></div></div>`;
    } else {
      const m = KM.userMatch(S);
      const H = team(m.h), A = team(m.a), home = m.h === S.user;
      const hR = rowOf(H.id), aR = rowOf(A.id);
      const hp = KM.teamRating(S, H), ap = KM.teamRating(S, A);
      const any = hR.form.length || aR.form.length;
      hero = `<div class="fixture" style="--hc:${KM.clubAccent(H)};--ac:${KM.clubAccent(A)}">${STADIUM}<div class="fx-in">
        <div class="fx-meta"><span>${ic('trophy')}${lgName} · ${S.week + 1}. hafta</span><span class="venue">${home ? 'İç saha' : 'Deplasman'}</span></div>
        <div class="fx-teams">
          <div class="fx-t">${badge(H, 56)}<b>${esc(H.name)}</b><span class="rk">${posOf(H.id)}. sıra${hR.p ? ` · ${hR.pts} puan` : ''}</span></div>
          <div class="fx-vs">VS</div>
          <div class="fx-t">${badge(A, 56)}<b>${esc(A.name)}</b><span class="rk">${posOf(A.id)}. sıra${aR.p ? ` · ${aR.pts} puan` : ''}</span></div>
        </div>
        <div class="fx-cmp">${any ? `<div class="l">${form5(hR.form)}</div><div class="c">Son 5 maç</div><div class="r">${form5(aR.form)}</div>` : '<div></div><div class="c">Sezonun ilk maçı</div><div></div>'}</div>
        <div class="pwr"><b>${hp.toFixed(1)}</b><span class="lh"><i style="width:${pw(hp)}%;background:${KM.clubAccent(H)}"></i></span><span class="c">Güç</span><span class="rh"><i style="width:${pw(ap)}%;background:${KM.clubAccent(A)}"></i></span><b>${ap.toFixed(1)}</b></div>
        <div class="fx-act"><button class="btn pri play" data-act="play">${ic('play')}Maça Çık</button><button class="btn quick" data-act="quick">${ic('bolt')}Hızlı sonuç</button></div>
      </div></div>`;
    }

    // uyarılar
    const xi = t.xi.map((id) => S.players[id]).filter(Boolean);
    const tired = xi.filter((p) => p.cond < 72);
    const out = xi.filter((p) => p.ban > 0 || p.inj > 0);
    const alert = S.week < S.fixtures.length && (tired.length || out.length)
      ? `<div class="alert">${ic('alert')}<span>${out.length ? `İlk 11’de cezalı: ${out.map((p) => esc(surname(p.n))).join(', ')}. ` : ''}${tired.length ? `Yorgun: ${tired.map((p) => `${esc(surname(p.n))} %${p.cond}`).join(', ')}.` : ''}</span><button class="btn sm" data-act="tab" data-tab="squad">Kadro</button></div>`
      : '';

    // puan durumu (kullanıcının çevresi)
    const i0 = Math.max(0, Math.min(table.length - 5, myPos - 3));
    const mini = table.slice(i0, i0 + 5);
    const standings = `<div class="sec"><div class="sec-h"><h3>Puan durumu</h3><button class="link" data-act="golig" data-k="table">Tümü ${ic('chev', 'ico')}</button></div>
      <div class="panel"><table><thead><tr><th style="width:30px">#</th><th class="l">Takım</th><th>O</th><th>Av</th><th>Form</th><th>P</th></tr></thead><tbody>${mini.map((r) => {
        const i = table.indexOf(r);
        return `<tr class="${r.id === S.user ? 'me' : ''}"><td>${i + 1}</td><td class="l"><span class="tn">${badge(team(r.id), 18, { text: false })}<span>${esc(team(r.id).name)}</span></span></td><td>${r.p}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td>${r.form.length ? `<span class="form xs">${r.form.slice(-5).map((x) => `<b class="${x}">${x}</b>`).join('')}</span>` : '<span class="mute">–</span>'}</td><td class="pts">${r.pts}</td></tr>`;
      }).join('')}</tbody></table></div></div>`;

    // son sonuçlar
    const past = [];
    for (let w = Math.min(S.week, S.fixtures.length) - 1; w >= 0 && past.length < 5; w--) {
      const f = S.fixtures[w].find((x) => x.h === S.user || x.a === S.user);
      if (f && f.hg != null) past.push({ w, f });
    }
    const results = `<div class="sec"><div class="sec-h"><h3>Son sonuçlar</h3></div><div class="panel mlist">${past.map(({ w, f }) => {
      const home = f.h === S.user, opp = team(home ? f.a : f.h);
      const my = home ? f.hg : f.ag, th = home ? f.ag : f.hg;
      const r = my > th ? 'G' : my < th ? 'M' : 'B';
      return `<div class="mr"><span class="wk">H${w + 1}</span>${badge(opp, 22, { text: false })}<span class="op">${esc(opp.name)}<small>${home ? 'iç saha' : 'deplasman'}</small></span><span class="res">${f.hg}-${f.ag}<i class="${r}">${r}</i></span></div>`;
    }).join('') || '<div class="empty">Henüz oynanmış maç yok.</div>'}</div></div>`;

    // yaklaşan fikstür
    const upc = [];
    for (let w = S.week + 1; w < S.fixtures.length && upc.length < 4; w++) {
      const f = S.fixtures[w].find((x) => x.h === S.user || x.a === S.user);
      if (f) upc.push({ w, f });
    }
    const upcoming = upc.length ? `<div class="sec"><div class="sec-h"><h3>Yaklaşan fikstür</h3><button class="link" data-act="golig" data-k="fix">Fikstür ${ic('chev', 'ico')}</button></div><div class="panel mlist">${upc.map(({ w, f }) => {
      const home = f.h === S.user, opp = team(home ? f.a : f.h);
      return `<div class="mr"><span class="wk">H${w + 1}</span>${badge(opp, 22, { text: false })}<span class="op">${esc(opp.name)}<small>${posOf(opp.id)}. sıra</small></span><span class="side" title="${home ? 'İç saha' : 'Deplasman'}">${home ? 'İ' : 'D'}</span></div>`;
    }).join('')}</div></div>` : '';

    // takım durumu
    const all = KM.squad(S, t);
    const avgCond = Math.round(all.reduce((x, p) => x + p.cond, 0) / all.length);
    const unavailable = all.filter((p) => p.ban > 0 || p.inj > 0).length;
    const status = `<div class="sec"><div class="sec-h"><h3>Takım durumu</h3><button class="link" data-act="tab" data-tab="squad">Kadro ${ic('chev', 'ico')}</button></div><div class="panel stats4">
      <div><b>${myPos}.</b><small>Sıra</small></div>
      <div><b>${KM.lineupStrength(S, t).toFixed(1)}</b><small>İlk 11 gücü</small></div>
      <div><b class="${avgCond >= 85 ? 'pos-c' : avgCond < 72 ? 'neg-c' : ''}">%${avgCond}</b><small>Ort. kondisyon</small></div>
      <div><b class="${unavailable ? 'neg-c' : ''}">${unavailable}</b><small>Cezalı/sakat</small></div></div>
      <p class="note">Yönetim beklentisi: ${esc(KM.objectiveText(S.objective))}</p></div>`;

    // haberler
    const news = `<div class="sec"><div class="sec-h"><h3>Gelen kutusu</h3><button class="link" data-act="news">Tümü ${ic('chev', 'ico')}</button></div><div class="panel mails">${S.news.slice(0, 3).map(mailRow).join('') || '<div class="empty">Henüz mesaj yok.</div>'}</div></div>`;
    const an = S.news.find((n) => n.type === 'analysis' && n.season === S.season && n.data && n.data.wk === S.week + 1);
    const anl = an && S.week < S.fixtures.length ? `<button class="tipbar" data-act="mopen" data-id="${an.id}">${avatar(mailFrom(an))}<span><b>Rakip analizi hazır</b><small>${esc(mailFrom(an).n)} · ${esc(team(an.data.opp).name)} maçı öncesi</small></span>${ic('chev', 'ico')}</button>` : '';

    return alert + hero + anl + standings + results + upcoming + status + news;
  }
  // ----- Gelen kutusu -----
  const BOARD_T = ['Hoş geldin hocam!', 'Yeni sezon'];
  const mailFrom = (n) => {
    const f = n.from || (BOARD_T.includes(n.title) ? 'board' : 'asst');
    if (f === 'board') return { k: 'board', n: 'Yönetim kurulu', r: 'Kulüp yönetimi', ini: 'YK' };
    if (f === 'scout') { const nm = n.sn || 'Gözlemci'; return { k: 'scout', n: nm, r: 'Gözlemci', ini: nm.split(' ').map((x) => x[0]).slice(0, 2).join('') }; }
    const nm = (S.staff && S.staff.asst.n) || 'Yardımcı antrenör';
    return { k: 'asst', n: nm, r: 'Yardımcı antrenör', ini: nm.split(' ').map((x) => x[0]).slice(0, 2).join('') };
  };
  const mailType = (n) => {
    if (n.type) return n.type;
    if (n.offer) return 'offer';
    if (/^(Galibiyet|Mağlubiyet|Beraberlik)/.test(n.title)) return 'result';
    if (/^Sözleşme/.test(n.title)) return 'contract';
    if (/^Transfer/.test(n.title)) return 'transfer';
    return 'info';
  };
  const TYPE_TR = { analysis: 'Rakip analizi', injury: 'Sakatlık', recovery: 'Sağlık', offer: 'Teklif', transfer: 'Transfer', loan: 'Kiralık', scout: 'Gözlemci', youth: 'Altyapı', tactic: 'Taktik raporu', contract: 'Sözleşme', result: 'Maç raporu', training: 'Antrenman', board: 'Yönetim', hello: 'Tanışma', info: 'Bilgi' };
  const MAIL_F = [['all', 'Tümü'], ['unread', 'Okunmamış'], ['analysis', 'Rakip analizi'], ['tactic', 'Taktik'], ['injury', 'Sakatlık'], ['offer', 'Transfer'], ['scout', 'Gözlemci']];
  const avatar = (f) => `<span class="ava ${f.k}" aria-hidden="true">${esc(f.ini)}</span>`;
  const mailRow = (n) => {
    const f = mailFrom(n);
    return `<button class="mrow ${n.read ? '' : 'new'}" data-act="mopen" data-id="${n.id}">${avatar(f)}<span class="mtx"><span class="mtop"><b>${esc(f.n)}</b><small>${n.season && n.season !== S.season ? `${n.season}/${String(n.season + 1).slice(2)} · ` : ''}${n.wk}. hafta</small></span><span class="msub">${esc(n.title)}</span><span class="mpre">${esc(n.body)}</span></span><i class="dot" aria-label="${n.read ? '' : 'okunmamış'}"></i></button>`;
  };

  function mailTab() {
    if (mailOpen) return mailView(S.news.find((n) => n.id === mailOpen));
    let list = S.news;
    if (mailF === 'unread') list = list.filter((n) => !n.read);
    else if (mailF === 'offer') list = list.filter((n) => ['offer', 'transfer', 'loan', 'contract'].includes(mailType(n)));
    else if (mailF === 'injury') list = list.filter((n) => ['injury', 'recovery'].includes(mailType(n)));
    else if (mailF !== 'all') list = list.filter((n) => mailType(n) === mailF);
    const unread = S.news.filter((n) => !n.read).length;
    return `<div class="sec-h"><h3 style="font-size:20px">Gelen kutusu</h3>${unread ? `<button class="link" data-act="mreadall">Tümünü okundu say</button>` : ''}</div>
      <div class="chips" style="margin:0 0 12px">${MAIL_F.map(([k, l]) => `<button class="chip ${mailF === k ? 'on' : ''}" data-act="mfilter" data-k="${k}">${l}${k === 'unread' && unread ? ` (${unread})` : ''}</button>`).join('')}</div>
      <div class="panel mails">${list.map(mailRow).join('') || '<div class="empty">Bu klasörde mesaj yok.</div>'}</div>`;
  }

  function mailView(n) {
    if (!n) { mailOpen = null; return mailTab(); }
    const f = mailFrom(n), ty = mailType(n);
    let extra = '', acts = '';
    if (ty === 'analysis' && n.data) {
      extra = analysisCard(n.data);
      const cur = n.season === S.season && n.data.wk === S.week + 1;
      acts = cur ? `<button class="btn pri" data-act="atip" data-id="${n.id}">Öneriyi uygula</button><button class="btn" data-act="tab" data-tab="squad">Kadro ve taktik</button>` : '<p class="hint">Bu analiz geçmiş bir maça ait.</p>';
    } else if (ty === 'tactic' && n.data) {
      extra = tacticCard(n.data);
      acts = `<button class="btn" data-act="gotac">Taktiğe git</button>`;
    } else if (ty === 'offer') {
      const o = S.mkt && S.mkt.offers.find((x) => x.id === n.offer);
      acts = o ? `<button class="btn pri" data-act="offer" data-id="${o.id}">Teklifi incele · ${o.k === 'loan' ? 'kiralık' : money(o.fee)}</button>` : '<p class="hint">Bu teklif artık geçerli değil.</p>';
    } else if (ty === 'injury' || ty === 'recovery') acts = `<button class="btn" data-act="tab" data-tab="squad">Kadroya git</button>`;
    else if (ty === 'contract' || ty === 'loan') acts = `<button class="btn" data-act="gotr" data-k="sell">Kadroma git</button>`;
    else if (ty === 'scout' && n.data && n.data.k === 'p') { extra = scoutCard(n.data); acts = S.players[n.data.pid] ? `<button class="btn pri" data-act="player" data-id="${n.data.pid}">Oyuncu kartı</button>` : '<p class="hint">Oyuncu artık oyunda yok.</p>'; }
    else if (ty === 'scout' && n.data && n.data.k === 's') { extra = searchCard(n.data); acts = `<button class="btn" data-act="gotr" data-k="scout">Gözlemci ağına git</button>`; }
    else if (ty === 'scout' || ty === 'transfer') acts = `<button class="btn" data-act="gotr" data-k="buy">Oyuncu ara</button>`;
    else if (ty === 'result') acts = `<button class="btn" data-act="golig" data-k="fix">Fikstüre git</button>`;
    return `<button class="link back" data-act="mback">${ic('back', 'ico')} Gelen kutusu</button>
      <article class="card mail">
        <div class="mhead">${avatar(f)}<div><b>${esc(f.n)}</b><small>${esc(f.r)} · ${n.season ? `${n.season}/${String(n.season + 1).slice(2)} · ` : ''}${n.wk}. hafta</small></div><span class="mtag">${esc(TYPE_TR[ty] || 'Bilgi')}</span></div>
        <h2>${esc(n.title)}</h2><p class="mbody">${esc(n.body)}</p>${extra}
        ${acts ? `<div class="acts">${acts}</div>` : ''}
      </article>`;
  }

  const MEN_L = ['Savunma', 'Dengeli', 'Hücum'], PRESS_L = ['Düşük', 'Orta', 'Yüksek'];
  const cmpRow = (lbl, x, y, pct) => {
    const tot = x + y || 1;
    return `<div><b>${x}${pct ? '%' : ''}</b><span class="mid">${lbl}<span class="dual"><i style="width:${(x / tot) * 100}%"></i><i style="width:${(y / tot) * 100}%"></i></span></span><b>${y}${pct ? '%' : ''}</b></div>`;
  };
  function scoutCard(d) {
    const t = d.tm === KM.FA ? KM.FA_TEAM : team(d.tm);
    const keys = d.attrs;
    return `<div class="anl"><div class="row" style="gap:10px;margin-bottom:10px">${badge(t, 30)}<div class="grow"><b>${esc(d.n)}</b><div class="mute" style="font-size:13px">${KM.POS_LONG[d.pos]} · ${d.age} yaş · ${esc(t.name)}</div></div><span class="grade g${d.g}">${d.g}</span></div>
      <div class="attrs">${keys.map(([k, v]) => `<div><span>${KM.ATTR_TR[k]}<b>${v}</b></span>${bar(v, v >= 80 ? 'var(--acc)' : v >= 70 ? 'var(--win)' : v >= 60 ? 'var(--draw)' : 'var(--loss)')}</div>`).join('')}</div>
      <div class="kgrid" style="margin-top:10px"><div><small>Güç</small><b>${d.ovr}</b></div><div><small>Potansiyel</small><b>${d.pot ? `${d.pot.lo}–${d.pot.hi}` : 'Gelişimini tamamlamış'}</b></div>
      <div><small>${d.price ? 'İstenen bonservis' : 'Bonservis'}</small><b>${d.price ? money(d.price) : 'Bedelsiz'}</b></div><div><small>Tahmini maaş talebi</small><b>${money(d.wage)}/yıl</b></div>
      ${d.end != null ? `<div><small>Sözleşme</small><b>Haz ${d.end + 1}</b></div>` : ''}${d.rc ? `<div><small>Serbest kalma bedeli</small><b>${money(d.rc)}</b></div>` : ''}
      <div><small>Bu sezon</small><b>${d.s.app} maç · ${d.s.g} gol</b></div><div><small>Ortalama puan</small><b>${d.s.rt || '–'}</b></div></div></div>`;
  }
  function searchCard(d) {
    const ps = d.list.map((id) => S.players[id]).filter(Boolean);
    if (!ps.length) return '';
    return `<div class="panel" style="margin-top:12px"><div class="plist" style="padding:4px 8px">${ps.map((p) => `<button class="pl" data-act="player" data-id="${p.id}"><span class="num">${badge(team(p.tm), 22)}</span>${pos(p.pos)}<span class="nm"><b>${esc(p.n)}</b><small>${p.age} yaş · ${esc(p.tm === KM.FA ? 'Serbest' : team(p.tm).short)} · ${KM.estText(S, p)}</small></span>${estOvr(p)}<span class="price">${p.tm === KM.FA ? 'Bedelsiz' : money(KM.askingPrice(S, p))}</span></button>`).join('')}</div></div>`;
  }

  const zoneBar = (z) => `<div class="zbar" aria-label="Atak yönü: sol yüzde ${z.l}, orta yüzde ${z.c}, sağ yüzde ${z.r}"><i style="width:${z.l}%"><span>Sol %${z.l}</span></i><i style="width:${z.c}%"><span>Orta %${z.c}</span></i><i style="width:${z.r}%"><span>Sağ %${z.r}</span></i></div>`;
  const r1 = (x) => Math.round((x || 0) * 10) / 10;
  function tacStatRows(a, b) {
    return cmpRow('Topla oynama', a.poss, b.poss, true) + cmpRow('Gol beklentisi', r1(a.xg), r1(b.xg)) + cmpRow('Şut', a.shots, b.shots)
      + cmpRow('Orta (isabetli)', a.crsOk || 0, b.crsOk || 0) + cmpRow('Ara pası (isabetli)', a.thrOk || 0, b.thrOk || 0) + cmpRow('Uzun top', a.lng || 0, b.lng || 0)
      + cmpRow('Rakip yarıda top kazanma', a.hiW || 0, b.hiW || 0) + cmpRow('Hızlı hücum', a.cnt || 0, b.cnt || 0) + cmpRow('Ofsayt', a.offs || 0, b.offs || 0);
  }
  function tacticCard(d) {
    const o = team(d.opp), a = d.st[d.us], b = d.st[1 - d.us];
    return `<div class="anl"><div class="row" style="gap:10px;margin-bottom:10px">${badge(userT(), 30)}<b style="font:700 22px var(--head)">${d.ga} - ${d.gb}</b>${badge(o, 30)}<span class="mute" style="font-size:13px">${esc(d.form)} · ${esc(KM.presetOf(d.tac) ? KM.PRESETS[KM.presetOf(d.tac)].n : 'Özel taktik')}</span></div>
      <div class="cmp">${tacStatRows(a, b)}</div>
      <div class="sec-h" style="margin-top:12px"><h3>Atak yönümüz</h3></div>${zoneBar(KM.zones(a))}
      <ul class="notes">${d.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="hint">${esc(d.form)} dizilişine oturma: %${d.fam} → %${d.famNow}</p></div>`;
  }

  function analysisCard(d) {
    const u = userT(), o = team(d.opp);
    const one = (v) => (Math.round(v * 10) / 10).toFixed(1);
    const lineRow = (lbl, a, b) => { const m = Math.max(a, b) || 1, lo = Math.min(a, b) - 6; return `<div><b>${one(a)}</b><span class="mid">${lbl}<span class="dual"><i style="width:${Math.max(4, ((a - lo) / (m - lo)) * 50)}%"></i><i style="width:${Math.max(4, ((b - lo) / (m - lo)) * 50)}%"></i></span></span><b>${one(b)}</b></div>`; };
    return `<div class="anl">
      <div class="vs"><div class="t">${badge(d.home ? u : o, 44)}<b>${esc((d.home ? u : o).short)}</b><small>${d.home ? d.pos : d.oppPos}. sıra</small></div><div class="x">${d.wk}. hafta<br>${d.home ? 'İç saha' : 'Deplasman'}</div><div class="t">${badge(d.home ? o : u, 44)}<b>${esc((d.home ? o : u).short)}</b><small>${d.home ? d.oppPos : d.pos}. sıra</small></div></div>
      <div class="sec-h" style="margin-top:4px"><h3>Güç karşılaştırması</h3><small class="mute">Biz · ${esc(o.short)}</small></div>
      <div class="cmp">${lineRow('İlk 11 gücü', d.rUs, d.rThem)}${lineRow('Savunma', d.lines.us.d, d.lines.them.d)}${lineRow('Orta saha', d.lines.us.m, d.lines.them.m)}${lineRow('Hücum', d.lines.us.a, d.lines.them.a)}</div>
      <div class="row" style="margin-top:12px;justify-content:space-between"><span class="mute" style="font-size:13px">Rakibin formu · ${esc(d.formation)}</span>${d.form.length ? formHtml(d.form) : '<span class="mute">Henüz maç yok</span>'}</div>
      <div class="sec-h" style="margin-top:14px"><h3>Dikkat edilecek oyuncular</h3></div>
      <div class="toplist">${d.key.map((p) => `<div class="pr">${pos(p.pos)}<span>${esc(p.n)}</span><span class="age">${p.g ? `${p.g} gol` : ''}</span>${ovr(p.ovr)}</div>`).join('')}</div>
      ${d.notes.length ? `<ul class="notes">${d.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${d.style ? `<div class="row" style="margin-top:12px;justify-content:space-between"><span class="mute" style="font-size:13px">Oyun kimliği</span><b>${esc(d.style)}</b></div>` : ''}
      <div class="tipbox"><small>Yardımcı antrenörün önerisi</small><b>${d.tip.v === 2 ? esc(d.tip.txt) : `${MEN_L[d.tip.men]} oyun · ${PRESS_L[d.tip.press]} pres`}</b>${d.tip.v === 2 && d.tip.why ? `<p class="hint" style="margin-top:6px">${esc(d.tip.why)}</p>` : ''}</div>
    </div>`;
  }

  function matchModal(w, i) {
    const f = S.fixtures[w] && S.fixtures[w][i];
    if (!f) return;
    const H = team(f.h), A = team(f.a);
    const table = KM.table(S);
    const posOf = (id) => table.findIndex((r) => r.id === id) + 1;
    let body;
    if (f.hg == null) {
      body = `<p class="hint" style="text-align:center">Bu maç henüz oynanmadı.</p>`;
    } else {
      const ev = (f.ev || []).slice().sort((a, b) => a.m - b.m);
      const gl = (si) => ev.filter((e) => e.s === si).map((e) => `<div class="${si ? 'r' : ''}">${esc(surname(e.n))} ${e.m}'${e.t === 'red' ? ' <span class="tag">Kırmızı</span>' : ''}</div>`).join('');
      const st = f.st;
      body = `<div class="scorers"><div>${gl(0)}</div><div>${gl(1)}</div></div>
        ${st ? `<div class="cmp" style="margin-top:12px">${cmpRow('Topla oynama', st[0].poss, st[1].poss, true)}${st[0].xg != null ? cmpRow('Gol beklentisi', r1(st[0].xg), r1(st[1].xg)) : ''}${cmpRow('Şut', st[0].shots, st[1].shots)}${cmpRow('İsabetli şut', st[0].on, st[1].on)}${cmpRow('Korner', st[0].corners, st[1].corners)}${cmpRow('Faul', st[0].fouls, st[1].fouls)}</div>` : ''}`;
    }
    modal(`<button class="x" data-act="close" aria-label="Kapat">${ic('close')}</button><div class="ft"><p class="mute" style="margin:0">${esc(S.leagueName)} · ${w + 1}. hafta</p>
      <div class="score"><div class="t">${badge(H, 40)}${esc(H.short)}<small class="mute">${posOf(H.id)}. sıra</small></div><b>${f.hg == null ? 'vs' : `${f.hg} - ${f.ag}`}</b><div class="t">${badge(A, 40)}${esc(A.short)}<small class="mute">${posOf(A.id)}. sıra</small></div></div>
      ${body}
      <div class="acts two"><button class="btn" data-act="tfix" data-id="${H.id}">${esc(H.short)} fikstürü</button><button class="btn" data-act="tfix" data-id="${A.id}">${esc(A.short)} fikstürü</button></div></div>`);
  }

  // ----- Kadro -----
  function squadTab() {
    const segs = [['xi', 'İlk 11'], ['tac', 'Taktik']];
    const head = `<div class="seg" style="margin-bottom:12px">${segs.map(([k, l]) => `<button class="${sub.squad === k ? 'on' : ''}" data-act="ssub" data-k="${k}">${l}</button>`).join('')}</div>`;
    return head + (sub.squad === 'tac' ? tacticTab() : lineupTab());
  }

  function lineupTab() {
    const t = userT();
    const slots = KM.FORMATIONS[t.formation];
    const kit = KM.kits(t, { c1: '#ffffff', c2: '#000000' })[0];
    const toks = t.xi.map((id, i) => {
      const p = S.players[id];
      const sl = slots[i];
      const top = (0.95 - sl.d * 1.15) * 100;
      const pen = KM.posPenalty(p.pos, sl.p);
      const gk = sl.p === 'GK';
      return `<button class="tok ${sel === id ? 'sel' : ''}" style="left:${sl.x * 100}%;top:${top}%" data-act="pick" data-id="${id}" aria-label="${esc(p.n)}, ${KM.POS_LONG[sl.p]}"><i style="background:${gk ? '#ff9f1c' : kit.fill};border-color:${gk ? '#111' : kit.edge};color:${gk ? '#111' : kit.text}">${p.num}</i><span>${esc(surname(p.n))}</span><em class="${pen > 4 || p.cond < 72 || p.ban > 0 ? 'bad' : ''}">${KM.POS_TR[sl.p]} · ${p.ban > 0 ? 'CEZALI' : Math.round(KM.effOvr(p, sl.p, false))}</em></button>`;
    }).join('');
    const strength = KM.lineupStrength(S, t);
    const pk = KM.presetOf(KM.normTac(t.tac)), fam = Math.round(KM.famOf(t));
    const xi = t.xi.map((id, i) => row(S.players[id], { slot: slots[i].p }));
    const bench = t.bench.map((id) => row(S.players[id], {}));
    for (let k = t.bench.length; k < 9; k++) bench.push(`<button class="pl ${sel && sel === 'empty' + k ? 'sel' : ''}" data-act="pick" data-id="empty${k}"><span class="num">–</span><span></span><span class="nm"><b class="mute">Boş yedek yeri</b></span><span></span><span></span></button>`);
    const res = KM.squad(S, t).filter((p) => !t.xi.includes(p.id) && !t.bench.includes(p.id)).sort((a, b) => KM.POS.indexOf(a.pos) - KM.POS.indexOf(b.pos) || b.ovr - a.ovr).map((p) => row(p, {}));
    return `<div class="card"><h3>Diziliş <small>Kadro gücü ${strength.toFixed(1)}</small></h3>
        <div class="chips" style="margin-bottom:10px">${Object.keys(KM.FORMATIONS).map((f) => `<button class="chip ${t.formation === f ? 'on' : ''}" data-act="formation" data-f="${f}">${f}</button>`).join('')}</div>
        <div class="mini"><div class="tokbar"><span>Rakip kale ↑</span></div>${toks}</div>
        <p class="hint">Değiştirmek için bir oyuncuya, sonra yerine geçecek oyuncuya dokun.</p>
        <button class="btn sm wide" style="margin-top:8px" data-act="autolineup">En iyi 11’i otomatik seç</button>
        <button class="tacsum" data-act="ssub" data-k="tac"><span><small>Oyun planı</small><b>${pk ? KM.PRESETS[pk].n : 'Özel taktik'}</b></span><span><small>Taktik oturması</small><b class="${fam < 65 ? 'neg-c' : ''}">%${fam}</b></span>${ic('chev')}</button></div>
      <div class="card" style="padding:8px 10px"><div class="plist">
        <div class="grp"><span>İLK 11</span></div>${xi.join('')}
        <div class="grp"><span>YEDEKLER</span><span>${t.bench.length}/9</span></div>${bench.join('')}
        <div class="grp"><span>KADRO DIŞI</span><span>${res.length}</span></div>${res.join('') || '<div class="empty">Kadro dışı oyuncu yok.</div>'}
      </div></div>`;
  }

  // ----- Taktik -----
  const fitCol = (v, o) => (v >= o - 2 ? 'var(--win)' : v >= o - 8 ? 'var(--draw)' : 'var(--loss)');
  function tacticTab() {
    const t = userT();
    KM.fixRoles(t);
    t.tac = KM.normTac(t.tac);
    const T = t.tac, slots = KM.FORMATIONS[t.formation];
    const pk = KM.presetOf(T), fam = Math.round(KM.famOf(t)), fit = KM.tacFit(S, t);
    const kit = KM.kits(t, { c1: '#ffffff', c2: '#000000' })[0];
    const shp = KM.shape(t.formation, T, t.roles, tacPhase);
    const Y = (d) => (0.95 - d * 1.05) * 100;
    let svg = '';
    if (tacPhase === 'att') {
      shp.forEach((o) => { if (o.run) svg += `<line x1="${o.x * 100}" y1="${Y(o.d)}" x2="${o.run.x * 100}" y2="${Y(o.run.d)}" class="runl"/><circle cx="${o.run.x * 100}" cy="${Y(o.run.d)}" r="1.1" class="rund"/>`; });
    } else {
      const ds = shp.filter((o, i) => KM.POS_GROUP[slots[i].p] === 'D');
      const ly = Y(ds.reduce((a, o) => a + o.d, 0) / (ds.length || 1));
      svg += `<line x1="2" y1="${ly}" x2="98" y2="${ly}" class="linel"/>`;
      if (T.press === 2) svg += `<rect x="0" y="0" width="100" height="${Y(0.62)}" class="pressz"/>`;
      else if (T.press === 1) svg += `<rect x="0" y="${Y(0.62)}" width="100" height="${Y(0.42) - Y(0.62)}" class="pressz"/>`;
    }
    const toks = t.xi.map((id, i) => {
      const p = S.players[id], sl = slots[i], o = shp[i];
      if (!p || !sl) return '';
      const r = t.roles[i], f = KM.roleFit(p, r, sl.p);
      const gk = sl.p === 'GK';
      return `<button class="tok" style="left:${o.x * 100}%;top:${Y(o.d)}%" data-act="trole" data-i="${i}" aria-label="${esc(p.n)}: ${esc(KM.ROLES[r].n)}"><i style="background:${gk ? '#ff9f1c' : kit.fill};border-color:${gk ? '#111' : kit.edge};color:${gk ? '#111' : kit.text};box-shadow:0 0 0 2px ${fitCol(f, p.ovr)}">${p.num}</i><span>${esc(surname(p.n))}</span><em>${esc(KM.ROLES[r].n)}</em></button>`;
    }).join('');
    const meter = (v) => `<span class="meter"><i style="width:${v}%;background:${v >= 75 ? 'var(--win)' : v >= 60 ? 'var(--draw)' : 'var(--loss)'}"></i></span>`;
    const grp = (g) => `<div class="card"><h3>${KM.TAC_G[g]}</h3>${KM.TAC.filter((x) => x.g === g).map((x) => `<div class="tins"><div class="tl"><b>${x.n}</b><span>${x.o[T[x.k]]}</span></div>
        <div class="seg ${x.o.length > 3 ? 'sm' : ''}" role="group" aria-label="${x.n}">${x.o.map((l, i) => `<button class="${T[x.k] === i ? 'on' : ''}" data-act="tset" data-k="${x.k}" data-v="${i}">${l}</button>`).join('')}</div>
        <p class="hint">${x.h[T[x.k]]}</p></div>`).join('')}</div>`;
    return `<div class="card"><h3>Oyun planı <small>${pk ? esc(KM.PRESETS[pk].n) : 'Özel taktik'}</small></h3>
        <p class="ident">${esc(KM.tacIdentity(T))}</p>
        <div class="chips">${Object.entries(KM.PRESETS).map(([k, v]) => `<button class="chip ${pk === k ? 'on' : ''}" data-act="preset" data-k="${k}">${v.n}</button>`).join('')}</div>
        <p class="hint">${pk ? esc(KM.PRESETS[pk].d) : 'Hazır planlardan birini seçip istediğin gibi değiştirebilirsin.'}</p>
        <div class="kgrid" style="margin-top:12px"><div><small>Taktik oturması · ${esc(t.formation)}</small><b>%${fam}</b>${meter(fam)}</div><div><small>Kadro uyumu</small><b>%${fit.v}</b>${meter(fit.v)}</div></div>
        ${fit.notes.length ? `<ul class="notes">${fit.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <p class="hint">Takım bir dizilişte oynadıkça oturur; diziliş değiştirmek uyumu bir süre düşürür. Kadro uyumu, talimatların ve rollerin oyuncuların özelliklerine ne kadar uyduğunu gösterir.</p></div>
      <div class="card"><h3>Saha <small>Rol değiştirmek için oyuncuya dokun</small></h3>
        <div class="chips" style="margin-bottom:10px">${Object.keys(KM.FORMATIONS).map((f) => `<button class="chip ${t.formation === f ? 'on' : ''}" data-act="formation" data-f="${f}">${f}</button>`).join('')}</div>
        <div class="seg" style="margin-bottom:10px">${[['att', 'Topla oynarken'], ['def', 'Topsuz oyunda']].map(([k, l]) => `<button class="${tacPhase === k ? 'on' : ''}" data-act="tphase" data-k="${k}">${l}</button>`).join('')}</div>
        <div class="mini tshape"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${svg}</svg><div class="tokbar"><span>Rakip kale ↑</span></div>${toks}</div>
        <p class="hint">${tacPhase === 'att' ? 'Kesikli çizgiler hücumda sık yapılan koşuları gösterir.' : 'Yatay çizgi savunma hattını, gölgeli alan presin başladığı bölgeyi gösterir.'} Oyuncunun çevresindeki halka rol uyumunu gösterir: yeşil iyi, sarı orta, kırmızı zayıf.</p></div>
      ${grp('att')}${grp('tr')}${grp('def')}`;
  }

  function roleModal(i) {
    const t = userT();
    KM.fixRoles(t);
    const sl = KM.FORMATIONS[t.formation][i], p = S.players[t.xi[i]];
    if (!sl || !p) return;
    const cur = t.roles[i], best = KM.bestRole(p, sl.p), d = KM.detail(p);
    const opts = KM.rolesFor(sl.p).map((k) => {
      const r = KM.ROLES[k], f = KM.roleFit(p, k, sl.p);
      return `<button class="rolebtn ${k === cur ? 'on' : ''}" data-act="setrole" data-i="${i}" data-k="${k}">
        <span class="rh"><b>${esc(r.n)}</b>${k === cur ? '<span class="tag y">Seçili</span>' : ''}${k === best ? '<span class="tag g">En uygun</span>' : ''}<span class="rf" style="color:${fitCol(f, p.ovr)}">Uyum ${f}</span></span>
        <span class="rd">${esc(r.d)}</span>
        <span class="rk">${r.k.map((a) => `${esc(KM.ATTR.LABEL[a])} <b>${d[a]}</b>`).join(' · ')}</span></button>`;
    }).join('');
    modal(`<button class="x" data-act="close" aria-label="Kapat">${ic('close')}</button><h2>${esc(p.n)}</h2><p class="mute" style="margin:0 0 12px">${KM.POS_LONG[sl.p]} · Güç ${p.ovr} · Rol seç</p><div class="roles">${opts}</div>`);
  }

  function row(p, o) {
    const slot = o.slot;
    const tags = (p.ban > 0 ? '<span class="tag">Cezalı</span>' : '') + (p.inj > 0 ? '<span class="tag">Sakat</span>' : '') + (p.ln ? '<span class="tag y">Kiralık</span>' : '');
    const pen = slot ? KM.posPenalty(p.pos, slot) : 0;
    return `<div class="pl ${sel === p.id ? 'sel' : ''}" role="button" tabindex="0" data-act="pick" data-id="${p.id}">
      <span class="num">${p.num}</span>${pos(slot || p.pos)}
      <span class="nm"><b>${esc(p.n)}</b><small>${slot && pen ? `<span style="color:#ffb3b3">Asıl: ${KM.POS_TR[p.pos]}</span>` : `${p.age} yaş`}${bar(p.cond)}${tags}</small></span>
      ${ovr(p.ovr)}<button class="info" data-act="player" data-id="${p.id}" aria-label="${esc(p.n)} bilgileri">i</button></div>`;
  }

  function pickPlayer(id) {
    const t = userT();
    if (!sel) { sel = id; return hub(); }
    if (sel === id) { sel = null; return hub(); }
    const a = sel, b = id;
    sel = null;
    const loc = (x) => {
      if (x.startsWith('empty')) return ['empty', -1];
      let i = t.xi.indexOf(x); if (i >= 0) return ['xi', i];
      i = t.bench.indexOf(x); if (i >= 0) return ['bench', i];
      return ['res', -1];
    };
    const [za, ia] = loc(a), [zb, ib] = loc(b);
    if (za === 'empty' || zb === 'empty') {
      const pid = za === 'empty' ? b : a, [zp, ip] = za === 'empty' ? [zb, ib] : [za, ia];
      if (zp === 'xi') { toast('İlk 11’de 11 oyuncu olmalı. Önce yerine birini koy.'); return hub(); }
      if (zp === 'bench') { toast('Oyuncu zaten yedeklerde.'); return hub(); }
      t.bench.push(pid);
    } else if (za === 'res' && zb === 'res') { sel = b; return hub(); }
    else {
      const put = (z, i, v) => { if (z === 'xi') t.xi[i] = v; else if (z === 'bench') t.bench[i] = v; };
      if (za === 'res') put(zb, ib, a);
      else if (zb === 'res') put(za, ia, b);
      else { put(za, ia, b); put(zb, ib, a); }
    }
    save();
    hub();
  }

  // ----- Lig -----
  function leagueTab() {
    const segs = [['table', 'Puan durumu'], ['fix', 'Fikstür'], ['scorers', 'Gol krallığı']];
    const head = `<div class="seg" style="margin-bottom:12px">${segs.map(([k, l]) => `<button class="${sub.league === k ? 'on' : ''}" data-act="lsub" data-k="${k}">${l}</button>`).join('')}</div>`;
    if (sub.league === 'fix') return head + fixturesView();
    if (sub.league === 'scorers') return head + scorersView();
    const table = KM.table(S);
    const zone = (i) => (i === 0 ? 'z1' : i === 1 ? 'z2' : i < 4 ? 'z3' : i >= table.length - 3 ? 'zr' : '');
    return head + `<div class="card" style="padding:8px 6px"><table><thead><tr><th>#</th><th class="l">Takım</th><th>O</th><th>G</th><th>B</th><th>M</th><th>Av</th><th>P</th></tr></thead><tbody>
      ${table.map((r, i) => `<tr class="${r.id === S.user ? 'me' : ''} tap" data-act="tfix" data-id="${r.id}" role="button" tabindex="0" aria-label="${esc(team(r.id).name)} fikstürü"><td><span class="zone ${zone(i)}">${i + 1}</span></td><td class="l"><span class="tn">${badge(team(r.id), 20)}<span>${esc(team(r.id).name)}</span></span></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td class="pts">${r.pts}</td></tr>`).join('')}
      </tbody></table><p class="hint" style="margin:8px 6px 0">Bir takımın tüm maçlarını görmek için satırına dokun.</p><div class="legend"><span><b class="z1">■</b> Şampiyon</span><span><b class="z2">■</b> Şampiyonlar Ligi</span><span><b class="z3">■</b> Avrupa kupaları</span><span><b class="zr">■</b> Küme düşme hattı</span></div></div>`;
  }

  function fixturesView() {
    const mode = `<div class="seg" style="margin-bottom:12px">${[['week', 'Hafta hafta'], ['team', 'Takım fikstürü']].map(([k, l]) => `<button class="${fxMode === k ? 'on' : ''}" data-act="fxmode" data-k="${k}">${l}</button>`).join('')}</div>`;
    return mode + (fxMode === 'team' ? teamFixtures() : weekFixtures());
  }

  function teamFixtures() {
    const tid = fxTeam && S.order.includes(fxTeam) ? fxTeam : S.user;
    const t = team(tid);
    const table = KM.table(S);
    const row = table.find((r) => r.id === tid), rank = table.indexOf(row) + 1;
    const opts = S.order.slice().sort((a, b) => team(a).name.localeCompare(team(b).name, 'tr')).map((id) => `<option value="${id}" ${id === tid ? 'selected' : ''}>${esc(team(id).name)}${id === S.user ? ' (sen)' : ''}</option>`).join('');
    const rows = S.fixtures.map((wk, w) => {
      const i = wk.findIndex((x) => x.h === tid || x.a === tid);
      if (i < 0) return '';
      const f = wk[i], home = f.h === tid, opp = team(home ? f.a : f.h);
      let res = '<span class="res up">–</span>';
      if (f.hg != null) {
        const my = home ? f.hg : f.ag, th = home ? f.ag : f.hg, r = my > th ? 'G' : my < th ? 'M' : 'B';
        res = `<span class="res">${f.hg}-${f.ag}<i class="${r}">${r}</i></span>`;
      }
      const nxt = w === S.week;
      return `<button class="mr ${nxt ? 'next' : ''} ${opp.id === S.user ? 'vsme' : ''}" data-act="match" data-w="${w}" data-i="${i}"><span class="wk">H${w + 1}</span>${badge(opp, 22, { text: false })}<span class="op">${esc(opp.name)}<small>${home ? 'iç saha' : 'deplasman'}${nxt ? ' · <b class="nx">Sıradaki</b>' : ''}</small></span>${res}</button>`;
    }).join('');
    return `<div class="card"><label class="mute" for="fxteam" style="font-size:12px">Takım</label><select id="fxteam" class="search" style="width:100%;margin-top:6px">${opts}</select>
        <div class="row" style="margin-top:12px;gap:12px">${badge(t, 40)}<div class="grow"><b style="font-size:16px">${esc(t.name)}</b><div class="mute" style="font-size:13px">${rank}. sıra · ${row.pts} puan · ${row.w}G ${row.d}B ${row.l}M · averaj ${row.gf - row.ga > 0 ? '+' : ''}${row.gf - row.ga}</div></div>${row.form.length ? formHtml(row.form) : ''}</div></div>
      <div class="panel mlist">${rows}</div>`;
  }

  function weekFixtures() {
    const n = S.fixtures.length;
    if (fxWeek == null) fxWeek = Math.min(S.week, n - 1);
    const wk = S.fixtures[fxWeek];
    return `<div class="card"><div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="fxw" data-d="-1" ${fxWeek <= 0 ? 'disabled' : ''} aria-label="Önceki hafta">‹</button><h3 class="grow" style="justify-content:center;margin:0">${fxWeek + 1}. hafta</h3><button class="btn sm" data-act="fxw" data-d="1" ${fxWeek >= n - 1 ? 'disabled' : ''} aria-label="Sonraki hafta">›</button></div>
      <div class="wkres">${wk.map((m) => {
        const me = m.h === S.user || m.a === S.user;
        const sc = m.hg == null ? '–' : `${m.hg} - ${m.ag}`;
        const gs = (m.ev || []).filter((e) => e.t === 'goal');
        const sc2 = gs.length ? `<small class="mute" style="grid-column:1/-1;text-align:center;font-size:12px">${gs.map((e) => `${esc(surname(e.n))} ${e.m}'`).join(', ')}</small>` : '';
        return `<div class="${me ? 'me' : ''} tap" role="button" tabindex="0" data-act="match" data-w="${fxWeek}" data-i="${wk.indexOf(m)}"><span>${esc(team(m.h).name)}</span><b>${sc}</b><span>${esc(team(m.a).name)}</span>${sc2}</div>`;
      }).join('')}</div><p class="hint" style="margin:10px 0 0;text-align:center">Maç özeti için maça dokun.</p></div>`;
  }

  function scorersView() {
    const ps = Object.values(S.players).filter((p) => p.s.g > 0 || p.s.a > 0).sort((a, b) => b.s.g - a.s.g || b.s.a - a.s.a).slice(0, 20);
    if (!ps.length) return '<div class="card empty">Sezon başladığında gol krallığı burada görünecek.</div>';
    return `<div class="card" style="padding:8px 6px"><table><thead><tr><th>#</th><th class="l">Oyuncu</th><th>Maç</th><th>Gol</th><th>Asist</th></tr></thead><tbody>${ps.map((p, i) => `<tr class="${p.tm === S.user ? 'me' : ''}"><td>${i + 1}</td><td class="l"><span class="tn">${badge(team(p.tm), 18)}<span>${esc(p.n)}</span></span></td><td>${p.s.app}</td><td class="pts">${p.s.g}</td><td>${p.s.a}</td></tr>`).join('')}</tbody></table></div>`;
  }

  // ----- Transfer -----
  const yrs = (n) => `${n} yıl`;
  const negStage = (n) => (n.k === 'loan' ? 'Kiralık görüşmesi' : n.k === 'renew' ? 'Sözleşme yenileme' : n.st === 'club' ? 'Kulüple pazarlık' : 'Maaş görüşmesi');
  const pct = (x) => `%${Math.round(x * 100)}`;
  const listTags = (p) => (p.tl ? ' <span class="tag">Satılık</span>' : '') + (p.ll ? ' <span class="tag">Kiralığa açık</span>' : '') + (p.ln ? ' <span class="tag y">Kiralık</span>' : '');

  function finCard() {
    const t = userT();
    const bill = KM.wageBill(S, t), cap = KM.wageCap(S, t);
    return `<div class="card fin"><div class="kv" style="margin-top:0"><div><b>${money(t.budget)}</b><span>Transfer bütçesi</span></div><div><b>${money(bill)}</b><span>Yıllık maaşlar</span></div><div><b>${money(cap)}</b><span>Maaş limiti</span></div></div>
      <div class="wbar" aria-label="Maaş bütçesi kullanımı">${bar((bill / cap) * 100, bill > cap * 0.95 ? 'var(--loss)' : bill > cap * 0.85 ? 'var(--draw)' : 'var(--acc)')}<small>Maaş limitinde kalan: <b>${money(Math.max(0, cap - bill))}/yıl</b>${S.mkt.mpPaid ? ` · Bu sezon ödenen maç primleri: <b>${money(S.mkt.mpPaid)}</b>` : ''}</small></div></div>`;
  }

  function transferTab() {
    const nOff = S.mkt.offers.length, nNeg = Object.keys(S.mkt.neg).length;
    const busy = S.sc ? S.sc.scouts.filter((x) => x.job).length : 0;
    const segs = [['buy', 'Pazar'], ['offers', `Teklifler${nOff + nNeg ? ` (${nOff + nNeg})` : ''}`], ['scout', 'Gözlemci'], ['sell', 'Kadrom']];
    const head = `<div class="seg" style="margin-bottom:12px">${segs.map(([k, l]) => `<button class="${sub.transfer === k ? 'on' : ''}" data-act="tsub" data-k="${k}">${l}</button>`).join('')}</div>`;
    const t = userT();
    if (sub.transfer === 'sell') {
      const ps = KM.squad(S, t).sort((a, b) => KM.POS.indexOf(a.pos) - KM.POS.indexOf(b.pos) || b.ovr - a.ovr);
      const out = KM.loanedOut(S, S.user).sort((a, b) => b.ovr - a.ovr);
      const outHtml = out.length ? `<div class="card" style="padding:8px 10px"><div class="plist"><div class="grp"><span>KİRALIKTAKİ OYUNCULARIN</span><span>${out.length}</span></div>${out.map((p) => `<button class="pl" data-act="player" data-id="${p.id}"><span class="num">${badge(team(p.tm), 22)}</span>${pos(p.pos)}<span class="nm"><b>${esc(p.n)}</b><small>${esc(team(p.tm).short)} · ${p.s.app} maç · ${p.s.g} gol</small></span>${ovr(p.ovr)}<span class="info" aria-hidden="true">›</span></button>`).join('')}</div></div>` : '';
      return head + finCard() + `<div class="card" style="padding:8px 10px"><p class="hint" style="margin:4px 4px 8px">Oyuncuya dokun: sözleşme yenile, transfer ya da kiralık listesine koy, sözleşmeyi feshet. Listedeki oyunculara teklifler kendiliğinden gelir. Kadronda ${t.pl.length} oyuncu var.</p><div class="plist">${ps.map((p) => `<button class="pl" data-act="player" data-id="${p.id}"><span class="num">${p.num}</span>${pos(p.pos)}<span class="nm"><b>${esc(p.n)}</b><small><span>${p.age} yaş · ${money(KM.ct(S, p).w)}${p.ln ? '' : KM.seasonsLeft(S, p) <= 0 ? ` · <span class="neg-c">${KM.ctShort(S, p)}</span>` : ` · ${KM.ctShort(S, p)}`}</span>${listTags(p)}</small></span>${ovr(p.ovr)}<span class="info" aria-hidden="true">›</span></button>`).join('')}</div></div>${outHtml}`;
    }
    if (sub.transfer === 'scout') return head + scoutTab();
    if (sub.transfer === 'offers') {
      const offs = S.mkt.offers.map((o) => {
        const p = S.players[o.pid], b = team(o.from);
        return `<button class="trow offer" data-act="offer" data-id="${o.id}">${badge(b, 30)}<span class="nm"><b>${esc(p.n)}</b><small>${esc(b.name)} · ${o.k === 'loan' ? 'kiralık · ' : ''}${o.exp - (S.season * 100 + S.week) <= 0 ? 'bu hafta sona eriyor' : 'yanıt bekliyor'}</small></span><span class="price">${o.k === 'loan' ? `Maaş ${pct(o.sh)}` : money(o.fee)}</span></button>`;
      }).join('');
      const negs = Object.entries(S.mkt.neg).map(([pid, n]) => {
        const p = S.players[pid];
        return `<button class="trow offer" data-act="neg" data-id="${pid}">${badge(team(p.tm), 30)}<span class="nm"><b>${esc(p.n)}</b><small>${negStage(n)}</small></span><span class="price">${n.k === 'loan' ? `Maaş ${pct(n.need.sh)}` : n.st === 'club' ? money(n.ask) : money(KM.demandFor(n, n.y.ideal)) + '/yıl'}</span></button>`;
      }).join('');
      return head + `<div class="sec"><div class="sec-h"><h3>Gelen teklifler</h3></div><div class="panel">${offs || '<div class="empty">Şu an oyuncuların için bekleyen teklif yok. Satmak ya da kiralamak istediğin oyuncuyu Kadrom bölümünden listeye koyarsan teklifler daha sık gelir.</div>'}</div></div>
        <div class="sec"><div class="sec-h"><h3>Süren görüşmeler</h3></div><div class="panel">${negs || '<div class="empty">Süren görüşme yok. Pazar bölümünden bir oyuncu seçip teklif yap.</div>'}</div></div>`;
    }
    const posOpts = ['ALL', ...KM.POS];
    const lgs = [['ALL', 'Tümü'], ...S.world.map((w) => [w.id, w.name]), ['FA', 'Serbest']];
    let list = Object.values(S.players).filter((p) => p.tm !== S.user && (S.teams[p.tm] || p.tm === KM.FA));
    if (tf.lg === 'FA') list = list.filter((p) => p.tm === KM.FA);
    else if (tf.lg !== 'ALL') { const w = S.world.find((x) => x.id === tf.lg); const set = new Set(w ? w.teams : []); list = list.filter((p) => set.has(p.tm)); }
    if (tf.pos !== 'ALL') list = list.filter((p) => p.pos === tf.pos);
    if (tf.q) {
      const q = tf.q.toLocaleLowerCase('tr');
      list = list.filter((p) => p.n.toLocaleLowerCase('tr').includes(q) || team(p.tm).name.toLocaleLowerCase('tr').includes(q));
    }
    if (tf.max) list = list.filter((p) => KM.askingPrice(S, p) <= t.budget);
    const mid = new Map(list.map((p) => [p.id, KM.est(S, p).mid]));
    list.sort((a, b) => mid.get(b.id) - mid.get(a.id) || a.age - b.age);
    const total = list.length;
    list = list.slice(0, 60);
    return head + `<div class="card">
        <input class="search" id="tq" type="search" placeholder="Oyuncu veya kulüp ara" value="${esc(tf.q)}" style="width:100%" autocomplete="off">
        <div class="chips" style="margin-top:10px">${lgs.map(([k, l]) => `<button class="chip ${tf.lg === k ? 'on' : ''}" data-act="tlg" data-k="${k}">${esc(l)}</button>`).join('')}</div>
        <div class="chips" style="margin-top:8px">${posOpts.map((p) => `<button class="chip ${tf.pos === p ? 'on' : ''}" data-act="tpos" data-p="${p}">${p === 'ALL' ? 'Tüm mevkiler' : KM.POS_TR[p]}</button>`).join('')}</div>
        <label class="row" style="margin-top:10px;font-size:14px;color:var(--mute)"><input type="checkbox" id="tmax" ${tf.max ? 'checked' : ''} style="width:20px;height:20px"> Sadece bütçeme uyanlar (${money(t.budget)})</label></div>
      <div class="card" style="padding:8px 10px"><div class="plist">${list.map((p) => `<button class="pl" data-act="player" data-id="${p.id}"><span class="num">${badge(team(p.tm), 22)}</span>${pos(p.pos)}<span class="nm"><b>${esc(p.n)}</b><small>${p.age} yaş · ${esc(p.tm === KM.FA ? 'Serbest' : team(p.tm).short)}${S.mkt.neg[p.id] ? ' · <span class="tag y">Görüşmede</span>' : p.ln ? ' <span class="tag">Kiralık</span>' : ''}</small></span>${estOvr(p)}<span class="price">${p.tm === KM.FA ? 'Bedelsiz' : money(KM.askingPrice(S, p))}</span></button>`).join('') || '<div class="empty">Aramana uyan oyuncu yok.</div>'}</div>
      ${total > 60 ? `<p class="hint" style="text-align:center">${total} oyuncudan en güçlü görünen 60’ı gösteriliyor. Aramayı daralt.</p>` : ''}<p class="hint" style="text-align:center">“~” işaretli güçler tahmindir. Kesin bilgi için gözlemci gönder.</p></div>`;
  }

  const CLOSE = '<button class="btn" data-act="close">Kapat</button>';
  const valTxt = (p) => { const e = KM.est(S, p); return e.exact ? money(KM.value(p)) : '~' + money(KM.value({ ...p, ovr: Math.round(e.mid), pot: Math.round(e.mid) })); };
  function scoutTab() {
    const now = S.season * 100 + S.week;
    const scs = S.sc.scouts.map((x, i) => {
      const j = x.job;
      const left = j ? Math.max(1, j.done - now) : 0;
      const what = !j ? 'Boşta' : j.k === 'p' ? `${left} hafta · ${esc(surname((S.players[j.pid] || {}).n || ''))}` : `${left} hafta · tarama, ${esc(j.f.pos === 'ALL' ? 'tüm mevkiler' : KM.POS_TR[j.f.pos])}`;
      return `<div class="scrow"><span class="ava scout" aria-hidden="true">${esc(x.n.split(' ').map((w) => w[0]).slice(0, 2).join(''))}</span><span class="nm"><b>${esc(x.n)}</b><small>${what}</small></span><span class="qual" aria-label="Kalite ${x.q}/5">${dots(x.q, 5)}</span>${j ? `<button class="btn sm" data-act="sccancel" data-i="${i}">İptal</button>` : '<span></span>'}</div>`;
    }).join('');
    const idle = KM.idleScout(S) >= 0;
    const lgs = [['ALL', 'Tümü'], ...S.world.map((w) => [w.id, w.name]), ['FA', 'Serbest']];
    const fl = S.sc.list.map((id) => S.players[id]).filter(Boolean);
    const reps = S.news.filter((n) => n.from === 'scout').slice(0, 4);
    return `<div class="card"><h3>Gözlemciler <small>${S.sc.scouts.length} kişi</small></h3><div class="scouts">${scs}</div>
        <p class="hint">Kalite yüksekse potansiyel tahmini daha dar olur. Oyuncu izleme kendi liginde 1, diğer liglerde 2 hafta sürer.</p></div>
      <div class="card"><h3>Yeni tarama</h3>
        <div class="chips">${lgs.map(([k, l]) => `<button class="chip ${sf.lg === k ? 'on' : ''}" data-act="scf" data-k="lg" data-v="${k}">${esc(l)}</button>`).join('')}</div>
        <div class="chips" style="margin-top:8px">${['ALL', ...KM.POS].map((p) => `<button class="chip ${sf.pos === p ? 'on' : ''}" data-act="scf" data-k="pos" data-v="${p}">${p === 'ALL' ? 'Tüm mevkiler' : KM.POS_TR[p]}</button>`).join('')}</div>
        <div class="seg" style="margin-top:10px">${[[0, 'Tüm yaşlar'], [25, '25 ve altı'], [21, '21 ve altı']].map(([v, l]) => `<button class="${sf.age === v ? 'on' : ''}" data-act="scf" data-k="age" data-v="${v}">${l}</button>`).join('')}</div>
        <label class="row" style="margin-top:10px;font-size:14px;color:var(--mute)"><input type="checkbox" id="scbud" ${sf.bud ? 'checked' : ''} style="width:20px;height:20px"> Sadece bütçeme uyanlar</label>
        <button class="btn pri wide" style="margin-top:12px" data-act="scsearch" ${idle ? '' : 'disabled'}>${idle ? `Taramayı başlat · ${sf.lg === 'ALL' ? 3 : 2} hafta` : 'Boşta gözlemci yok'}</button></div>
      <div class="sec"><div class="sec-h"><h3>Takip listen</h3></div><div class="panel">${fl.length ? `<div class="plist" style="padding:4px 8px">${fl.map((p) => `<button class="pl" data-act="player" data-id="${p.id}"><span class="num">${badge(team(p.tm), 22)}</span>${pos(p.pos)}<span class="nm"><b>${esc(p.n)}</b><small>${p.age} yaş · ${esc(p.tm === KM.FA ? 'Serbest' : team(p.tm).short)}${KM.know(S, p) >= 2 ? ' · raporlu' : ''}</small></span>${estOvr(p)}<span class="price">${p.tm === KM.FA ? 'Bedelsiz' : money(KM.askingPrice(S, p))}</span></button>`).join('')}</div>` : '<div class="empty">Takip ettiğin oyuncu yok. Oyuncu kartındaki “Takip et” ile ekleyebilirsin.</div>'}</div></div>
      <div class="sec"><div class="sec-h"><h3>Son raporlar</h3>${reps.length ? '<button class="link" data-act="mfilterGo">Tümü</button>' : ''}</div><div class="panel mails">${reps.map(mailRow).join('') || '<div class="empty">Henüz rapor yok.</div>'}</div></div>`;
  }

  function playerCard(id) {
    const p = S.players[id];
    if (!p) return;
    const a = KM.attrs(p);
    const own = p.tm === S.user;
    const fa = p.tm === KM.FA;
    const t = team(p.tm);
    const keys = p.pos === 'GK' ? ['gk', 'pas', 'phy', 'pac'] : ['pac', 'sho', 'pas', 'dri', 'def', 'phy'];
    const avg = p.s.app ? (p.s.rt / p.s.app).toFixed(1) : '–';
    const ct = KM.ct(S, p);
    const n = S.mkt.neg[p.id];
    let acts = '';
    let lnInfo = '';
    if (p.ln) {
      const owner = team(p.ln.o);
      const back = `Haziran ${p.ln.end + 1}`;
      lnInfo = own ? `<p class="hint">${esc(owner.name)} takımından kiralık. Dönüş: ${back}. Maaşının ${pct(p.ln.sh)} kısmını sen ödüyorsun.${p.ln.opt ? ` Satın alma opsiyonu: ${money(p.ln.opt)}.` : ' Satın alma opsiyonu yok.'}</p>`
        : p.ln.o === S.user ? `<p class="hint">Senin oyuncun; ${esc(t.name)} takımında kiralık. Dönüş: ${back}. Maaşının ${pct(p.ln.sh)} kısmını ${esc(t.name)} ödüyor.${p.ln.opt ? ` ${esc(t.name)} isterse ${money(p.ln.opt)} opsiyonla satın alabilir.` : ''}</p>`
        : `<p class="hint">${esc(owner.name)} takımından kiralık. Dönüş: ${back}.</p>`;
    }
    if (own && p.ln) {
      const oc = KM.canOption(S, p);
      acts = (p.ln.opt ? `<button class="btn pri" data-act="lopt" data-id="${p.id}" ${oc.ok ? '' : 'disabled'}>Opsiyonu kullan · ${money(p.ln.opt)}</button>${oc.ok ? '' : `<p class="hint" style="margin:0;text-align:center">${esc(oc.why)}</p>`}` : '')
        + `<button class="btn" data-act="lcancel" data-id="${p.id}">Kiralığı erken bitir</button><button class="btn" data-act="close">Kapat</button>`;
    } else if (own) {
      const off = S.mkt.offers.find((o) => o.pid === p.id);
      acts = (n ? `<button class="btn pri" data-act="neg" data-id="${p.id}">Yenileme görüşmesine dön</button>` : `<button class="btn pri" data-act="renew" data-id="${p.id}">Sözleşme yenile</button>`)
        + (off ? `<button class="btn" data-act="offer" data-id="${off.id}">Gelen teklifi gör · ${off.k === 'loan' ? 'kiralık' : money(off.fee)}</button>` : '')
        + `<div class="acts two"><button class="btn ${p.tl ? 'on' : ''}" data-act="tlist" data-id="${p.id}">${p.tl ? 'Satıştan çek' : 'Satışa çıkar'}</button><button class="btn ${p.ll ? 'on' : ''}" data-act="llist" data-id="${p.id}">${p.ll ? 'Kiralıktan çek' : 'Kiralığa çıkar'}</button></div>`
        + `<button class="btn danger" data-act="term" data-id="${p.id}">Sözleşmeyi feshet</button><button class="btn" data-act="close">Kapat</button>`;
    } else if (p.ln && p.ln.o === S.user) acts = '<button class="btn" data-act="close">Kapat</button>';
    else if (n) acts = `<button class="btn pri" data-act="neg" data-id="${p.id}">Görüşmeye devam et · ${negStage(n)}</button><button class="btn" data-act="close">Kapat</button>`;
    else {
      const c = KM.canApproach(S, p);
      const lbl = fa ? 'Sözleşme teklif et' : `Transfer teklifi yap · istenen ${money(KM.askingPrice(S, p))}`;
      const lc = fa ? null : KM.canLoan(S, p);
      acts = `<button class="btn pri" data-act="buy" data-id="${p.id}" ${c.ok ? '' : 'disabled'}>${lbl}</button>${c.ok ? '' : `<p class="hint" style="margin:0;text-align:center">${esc(c.why)}</p>`}`
        + (lc ? `<button class="btn" data-act="loan" data-id="${p.id}" ${lc.ok ? '' : 'disabled'}>Kiralamak için görüş</button>${lc.ok || !c.ok ? '' : `<p class="hint" style="margin:0;text-align:center">${esc(lc.why)}</p>`}` : '')
        + '<button class="btn" data-act="close">Kapat</button>';
    }
    const e = KM.est(S, p);
    const kn = KM.know(S, p);
    const pe = KM.potEst(S, p);
    const potTxt = kn === 3 && p.age <= 24 ? (p.pot - p.ovr >= 8 ? 'Yüksek' : p.pot - p.ovr >= 3 ? 'Orta' : 'Sınırlı') : null;
    const shown = e.exact ? p.ovr : Math.round(e.mid);
    let scoutActs = '';
    if (kn < 3) {
      const job = KM.scoutJobOf(S, p.id);
      const now = S.season * 100 + S.week;
      const sb = kn >= 2 ? '' : job ? `<button class="btn" disabled>İzleniyor · ${Math.max(1, job.job.done - now)} hafta</button>` : `<button class="btn" data-act="scout" data-id="${p.id}" ${KM.idleScout(S) >= 0 ? '' : 'disabled'}>${KM.idleScout(S) >= 0 ? 'Gözlemci gönder' : 'Gözlemci yok'}</button>`;
      const fol = S.sc.list.includes(p.id);
      scoutActs = `<div class="acts two">${sb || `<button class="btn" disabled>Rapor güncel</button>`}<button class="btn ${fol ? 'on' : ''}" data-act="follow" data-id="${p.id}">${fol ? 'Takipten çık' : 'Takip et'}</button></div>`;
    }
    const rcBtn = !own && !fa && ct.rc && !p.ln && !n ? (() => { const c = KM.canPayClause(S, p); return `<button class="btn" data-act="payrc" data-id="${p.id}" ${c.ok ? '' : 'disabled'}>Serbest kalma bedelini öde · ${money(ct.rc)}</button>`; })() : '';
    const cls = [ct.rc ? `serbest kalma bedeli ${money(ct.rc)}` : '', own && ct.mp ? `maç başı ${money(ct.mp)} prim` : '', own && ct.so ? `sonraki satıştan %${Math.round(ct.so.pc * 100)} pay (${esc(team(ct.so.c).name)})` : ''].filter(Boolean);
    modal(`<div class="pcard"><div class="big ${ovrCls(shown)}" style="background:${shown >= 80 ? 'var(--acc)' : shown >= 73 ? '#3fb57a' : shown >= 66 ? '#d9a93a' : '#3a463f'}">${e.exact ? p.ovr : `<span class="rng">${e.lo}–${e.hi}</span>`}</div>
      <div><h2>${esc(p.n)}</h2><div class="row" style="flex-wrap:wrap;gap:6px">${pos(p.pos)}<span class="mute">${KM.POS_LONG[p.pos]} · ${p.age} yaş${p.num ? ` · #${p.num}` : ''}</span></div><div class="row" style="margin-top:6px">${badge(t, 20)}<span>${esc(t.name)}</span></div></div></div>
      ${kn >= 2 ? `<div class="attrs">${keys.map((k) => `<div><span>${KM.ATTR_TR[k]}<b>${a[k]}</b></span>${bar(a[k], a[k] >= 80 ? 'var(--acc)' : a[k] >= 70 ? 'var(--win)' : a[k] >= 60 ? 'var(--draw)' : 'var(--loss)')}</div>`).join('')}</div>`
        : `<div class="scbox"><b>Tahmini güç ${e.lo}–${e.hi}</b><span>${kn === 1 ? 'Oyuncuyu tanıyoruz ama ayrıntılı rapor yok.' : 'Hakkında bilgimiz az.'} Özellikler ve potansiyel için gözlemci raporu gerekiyor.</span></div>`}
      <div class="kv"><div><b>${valTxt(p)}</b><span>Değer</span></div><div><b>${money(ct.w)}</b><span>Yıllık maaş</span></div><div><b>${fa ? '–' : KM.ctText(S, p)}</b><span>${fa ? 'Sözleşme yok' : 'Sözleşme bitişi'}</span></div><div><b>${p.s.app}</b><span>Maç</span></div><div><b>${p.s.g}</b><span>Gol</span></div><div><b>${avg}</b><span>Ort. puan</span></div></div>
      ${potTxt ? `<p class="hint">Gelişim potansiyeli: <b>${potTxt}</b></p>` : ''}
      ${pe ? `<p class="hint">Gözlemci raporuna göre potansiyel: <b>${pe.lo}–${pe.hi}</b></p>` : ''}
      ${cls.length ? `<p class="hint">Sözleşme maddeleri: ${cls.join(' · ')}.</p>` : ''}
      ${lnInfo}
      ${p.rg ? '<p class="hint">Oyun içinde yetişen genç oyuncu (emekli olan bir oyuncunun yerine geldi).</p>' : p.gen ? '<p class="hint">Kurgusal oyuncu (oyun tarafından üretildi; gerçek kadro bilgisi değil).</p>' : ''}
      <p class="hint">Maaş ve sözleşme bilgileri oyun tahminidir.</p>
      <div class="acts">${acts.replace(CLOSE, rcBtn + scoutActs + CLOSE)}</div>`);
  }

  // ----- Pazarlık pencereleri -----
  const fmtAmt = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  const parseAmt = (v) => { const x = parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : 0; };
  const stepFor = (x) => (x < 0.5 ? 0.01 : x < 2 ? 0.05 : x < 5 ? 0.1 : x < 20 ? 0.5 : x < 60 ? 1 : 2.5);
  const dots = (n, max) => `<span class="dots" aria-label="Sabır ${Math.max(0, n)}/${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  const logHtml = (log) => `<div class="neglog">${log.slice(-5).map((l) => `<p class="${l.s}">${esc(l.t)}</p>`).join('')}</div>`;
  const stepper = (val, unit, label) => `<div class="field" style="margin-top:12px"><label for="amt">${label}</label><div class="stepper"><button class="btn" data-act="stp" data-d="-1" aria-label="Azalt">−</button><div class="amt"><input id="amt" inputmode="decimal" autocomplete="off" value="${fmtAmt(val)}"><span>${unit}</span></div><button class="btn" data-act="stp" data-d="1" aria-label="Artır">+</button></div></div>`;
  const pHead = (p, sub2) => `<div class="row" style="gap:12px;margin-bottom:12px">${badge(team(p.tm), 40)}<div class="grow"><h2 style="margin:0">${esc(p.n)}</h2><div class="mute" style="font-size:13px">${KM.POS_LONG[p.pos]} · ${p.age} yaş · güç ${KM.estText(S, p)}${sub2 ? ' · ' + sub2 : ''}</div></div></div>`;

  const logEnd = () => { const l = document.querySelector('.neglog'); if (l) l.scrollTop = l.scrollHeight; };

  function negModal(pid) {
    const p = S.players[pid];
    const n = S.mkt.neg[pid] || (nv.last && nv.pid === pid ? nv.last : null);
    if (!p || !n) return closeModal();
    const live = !!S.mkt.neg[pid];
    if (nv.pid !== pid) nv = { pid, amt: null, y: null, last: null };
    nv.last = n;
    const u = userT();
    let body;
    if (!live) {
      body = `${pHead(p)}${logHtml(n.log)}<div class="acts"><button class="btn pri" data-act="close">Kapat</button></div>`;
    } else if (n.k === 'loan') {
      const club = team(n.from);
      const ds = KM.loanDurations(S, p);
      if (nv.d == null || !ds.includes(nv.d)) nv.d = 1;
      if (nv.sh == null) nv.sh = n.need.sh;
      const req = KM.loanFeeFor(n, nv.d);
      if (nv.amt == null) nv.amt = req ? KM.niceMoney(req * 0.7) : 0;
      const w = KM.ct(S, p).w, room = KM.wageRoom(S, pid);
      body = `${pHead(p, esc(club.name))}
        <div class="kgrid"><div><small>Kulübün şartı</small><b>Maaş ${pct(n.need.sh)}${req ? ` + ${money(req)}` : ''}</b></div><div><small>Yıllık maaşı</small><b>${money(w)}</b></div><div><small>Maaş limitinde yer</small><b class="${room < w * nv.sh ? 'neg-c' : ''}">${money(Math.max(0, room))}/yıl</b></div><div><small>Kulübün sabrı</small><b>${dots(n.pat, 3)}</b></div></div>
        <p class="hint">${n.need.opt ? `Kulüp ${money(n.need.opt)} satın alma opsiyonu veriyor; kiralık sürerken istediğin an kullanabilirsin.` : 'Kulüp satın alma opsiyonu vermiyor.'} Maaştan ödediğin pay yüksekse kulüp kiralama bedelinden vazgeçebilir.</p>
        ${logHtml(n.log)}
        <div class="field" style="margin-top:12px"><label>Süre</label><div class="seg">${ds.map((d) => `<button class="${nv.d === d ? 'on' : ''}" data-act="ld" data-d="${d}">${d === 1 ? 'Bu sezon sonu' : 'Gelecek sezon sonu'}</button>`).join('')}</div></div>
        <div class="field" style="margin-top:12px"><label>Maaşın ödeyeceğin kısmı</label><div class="seg">${[0.25, 0.5, 0.75, 1].map((x) => `<button class="${nv.sh === x ? 'on' : ''}" data-act="lsh" data-v="${x}">${pct(x)}</button>`).join('')}</div><small class="mute" style="display:block;margin-top:6px">Sana maliyeti: ${money(w * nv.sh)}/yıl</small></div>
        ${stepper(nv.amt, 'M €', 'Kiralama bedeli (0 = bedelsiz)')}
        <div class="acts"><button class="btn pri" data-act="lsend">Teklif gönder</button><button class="btn" data-act="laccept">Kulübün şartını kabul et</button><button class="btn" data-act="ncancel">Görüşmeden çekil</button></div>`;
    } else if (n.st === 'club') {
      if (nv.amt == null) nv.amt = KM.niceMoney(Math.min(u.budget, n.ask * 0.7));
      const club = team(n.from);
      body = `${pHead(p, esc(club.name))}
        <div class="kgrid"><div><small>Kulübün istediği</small><b>${money(n.ask)}</b></div><div><small>Bütçen</small><b>${money(u.budget)}</b></div><div><small>Piyasa değeri</small><b>${valTxt(p)}</b></div><div><small>Kulübün sabrı</small><b>${dots(n.pat, 4)}</b></div></div>
        ${n.key ? '<p class="hint">Kulübün en önemli oyuncularından biri; ucuza bırakmazlar.</p>' : ''}
        ${KM.seasonsLeft(S, p) <= 0 ? '<p class="hint">Sözleşmesi bu sezon bitiyor, kulüp pazarlığa daha açık.</p>' : ''}
        ${logHtml(n.log)}${stepper(nv.amt, 'M €', 'Bonservis teklifin')}
        <div class="field" style="margin-top:12px"><label>Sonraki satıştan pay ver</label><div class="seg">${[0, 0.1, 0.2].map((x) => `<button class="${(nv.so || 0) === x ? 'on' : ''}" data-act="nso" data-v="${x}">${x ? pct(x) : 'Yok'}</button>`).join('')}</div>
        <small class="mute" style="display:block;margin-top:6px">Oyuncuyu ileride satarsan bedelin bu kadarı ${esc(club.name)} kulübüne gider. Karşılığında kulüp daha düşük bonservise razı olur${KM.soValue(p) > 0.5 ? '; genç ve gelişime açık oyuncuda bu pay daha değerli' : ''}.</small></div>
        <div class="acts"><button class="btn pri" data-act="nsend">Teklif gönder</button><button class="btn" data-act="naccept">İstenen bedeli kabul et · ${money(n.ask)}</button><button class="btn" data-act="ncancel">Görüşmeden çekil</button></div>`;
    } else {
      if (nv.y == null) nv.y = n.y.ideal;
      if (!nv.cl) nv.cl = { sb: 0, mp: 0, rc: n.rcMax ? 1 : 0 };
      const clv = KM.clauseVals(S, pid, nv.y, nv.cl);
      const dem = KM.demandWith(S, pid, nv.y, clv);
      if (nv.amt == null) nv.amt = KM.niceWage(dem * 0.9);
      const base = KM.demandFor(n, nv.y);
      const opt = (k, vals, fmt) => `<div class="seg sm">${vals.map((v, i) => `<button class="${nv.cl[k] === i ? 'on' : ''}" data-act="ncl" data-k="${k}" data-i="${i}">${i ? fmt(i) : 'Yok'}</button>`).join('')}</div>`;
      const cv = (k, i) => KM.clauseVals(S, pid, nv.y, { [k]: i })[k];
      const clauses = `<details class="clauses" ${nv.cl.sb || nv.cl.mp || nv.cl.rc || n.rcMax ? 'open' : ''}><summary>Sözleşme maddeleri</summary>
          <label>İmza parası <small>(bir kez, transfer bütçesinden)</small></label>${opt('sb', KM.CLAUSE.sb, (i) => money(cv('sb', i)))}
          <label>Maç başı prim <small>(oynadığı her maç için)</small></label>${opt('mp', KM.CLAUSE.mp, (i) => money(cv('mp', i)))}
          <label>Serbest kalma bedeli <small>(bu bedeli ödeyen kulüp oyuncuyu alabilir)</small></label>${opt('rc', KM.CLAUSE.rc, (i) => money(cv('rc', i)))}
          <p class="hint" style="margin:8px 0 0">Maddeler olmadan talebi: ${money(base)}/yıl. İmza parası ve prim taban maaşı düşürür; düşük serbest kalma bedeli oyuncuyu yumuşatır ama rakiplerin onu kolayca almasına yol açar.</p></details>`;
      const room = KM.wageRoom(S, pid);
      const renew = n.k === 'renew';
      body = `${pHead(p, renew ? 'Sözleşme yenileme' : n.fee ? `Bonservis ${money(n.fee)} (anlaşıldı)` : 'Serbest oyuncu')}
        <div class="kgrid"><div><small>Talebi (${nv.y} yıl${clv.sb || clv.mp || clv.rc ? ', maddelerle' : ''})</small><b>${money(dem)}/yıl</b></div><div><small>Şu anki maaşı</small><b>${money(KM.ct(S, p).w)}/yıl</b></div><div><small>Maaş limitinde yer</small><b class="${room < dem ? 'neg-c' : ''}">${money(Math.max(0, room))}/yıl</b></div><div><small>Oyuncunun sabrı</small><b>${dots(n.pPat, 3)}</b></div></div>
        <p class="hint">İstediği süre: ${n.y.min === n.y.max ? yrs(n.y.min) : `${n.y.min}–${n.y.max} yıl`} (tercihi ${yrs(n.y.ideal)}).${n.reasons.length ? ' ' + n.reasons.map(esc).join(' ') : ''}</p>
        ${logHtml(n.log)}
        <div class="field" style="margin-top:12px"><label>Sözleşme süresi</label><div class="seg">${[1, 2, 3, 4, 5].map((y) => `<button class="${nv.y === y ? 'on' : ''}" data-act="ny" data-y="${y}" ${y < n.y.min || y > n.y.max ? 'style="opacity:.55"' : ''}>${y} yıl</button>`).join('')}</div></div>
        ${clauses}
        ${stepper(nv.amt, 'M €/yıl', 'Yıllık maaş teklifin')}
        <div class="acts"><button class="btn pri" data-act="tsend">Teklif gönder</button><button class="btn" data-act="taccept">Talebi kabul et · ${money(dem)}/yıl</button><button class="btn" data-act="ncancel">Görüşmeden çekil</button></div>`;
    }
    modal(`<button class="x" data-act="close" aria-label="Kapat">${ic('close')}</button>${body}`);
    logEnd();
  }

  function offerModal(oid, done) {
    const o = S.mkt.offers.find((x) => x.id === oid) || done;
    if (!o) return closeModal();
    const p = S.players[o.pid], b = team(o.from);
    const live = !!S.mkt.offers.find((x) => x.id === oid);
    if (nv.pid !== oid) nv = { pid: oid, amt: null, y: null, last: null };
    if (o.k === 'loan') {
      const w = KM.ct(S, p).w;
      modal(`<button class="x" data-act="close" aria-label="Kapat">${ic('close')}</button>
        <div class="row" style="gap:12px;margin-bottom:12px">${badge(b, 40)}<div class="grow"><h2 style="margin:0">${esc(b.name)}</h2><div class="mute" style="font-size:13px">${esc(p.n)} için kiralık teklifi · ${esc((KM.leagueOf(S, b.id) || {}).name || '')}</div></div></div>
        <div class="kgrid"><div><small>Maaştan ödeyecekleri</small><b>${pct(o.sh)} · ${money(w * o.sh)}</b></div><div><small>Kiralama bedeli</small><b>${o.fee ? money(o.fee) : 'Yok'}</b></div><div><small>Süre</small><b>Haziran ${S.season + 1}</b></div><div><small>Satın alma opsiyonu</small><b>${o.opt ? money(o.opt) : 'Yok'}</b></div></div>
        <p class="hint">Kiralıkta oyuncu ${esc(b.name)} takımında oynar ve maç süresi kazanır. Sezon sonunda döner${o.opt ? `; iyi oynarsa ${esc(b.name)} opsiyonu kullanıp onu satın alabilir` : ''}.</p>
        ${logHtml(o.log)}
        ${live ? `<div class="acts"><button class="btn pri" data-act="oaccept" data-id="${o.id}">Kiralığı kabul et</button><button class="btn danger" data-act="oreject" data-id="${o.id}">Reddet</button></div>` : '<div class="acts"><button class="btn pri" data-act="close">Kapat</button></div>'}`);
      return logEnd();
    }
    if (nv.amt == null) nv.amt = KM.niceMoney(o.fee * 1.2);
    modal(`<button class="x" data-act="close" aria-label="Kapat">${ic('close')}</button>
      <div class="row" style="gap:12px;margin-bottom:12px">${badge(b, 40)}<div class="grow"><h2 style="margin:0">${esc(b.name)}</h2><div class="mute" style="font-size:13px">${esc(p.n)} için teklif · ${esc((KM.leagueOf(S, b.id) || {}).name || '')}</div></div></div>
      <div class="kgrid"><div><small>Teklif</small><b>${money(o.fee)}</b></div><div><small>Piyasa değeri</small><b>${money(KM.value(p))}</b></div><div><small>Sözleşmesi</small><b>${KM.ctText(S, p)}</b></div><div><small>Güç / yaş</small><b>${p.ovr} · ${p.age}</b></div></div>
      ${logHtml(o.log)}
      ${live ? `${stepper(nv.amt, 'M €', 'Karşı teklifin')}
      <div class="field" style="margin-top:12px"><label>Sonraki satıştan pay iste</label><div class="seg">${[0, 0.1, 0.2].map((x) => `<button class="${(nv.so || 0) === x ? 'on' : ''}" data-act="oso" data-v="${x}" data-id="${o.id}">${x ? pct(x) : 'Yok'}</button>`).join('')}</div>
      <small class="mute" style="display:block;margin-top:6px">${esc(b.name)} oyuncuyu ileride satarsa bedelin bu kadarı sana gelir. Kulüp pay verirse daha az ödemek ister.</small></div>
      <div class="acts"><button class="btn pri" data-act="oaccept" data-id="${o.id}">Kabul et · ${money(o.fee)}${nv.so ? ` + ${pct(nv.so)} pay` : ''}</button><button class="btn" data-act="ocounter" data-id="${o.id}">Karşı teklif gönder</button><button class="btn danger" data-act="oreject" data-id="${o.id}">Reddet</button></div>`
      : '<div class="acts"><button class="btn pri" data-act="close">Kapat</button></div>'}`);
    logEnd();
  }

  // ----- Kulüp -----
  function clubTab() {
    const t = userT();
    const hist = S.history.slice().reverse();
    return `<div class="card"><h3>${esc(t.name)}</h3>
        <div class="kv" style="margin-top:0"><div><b>${money(t.budget)}</b><span>Bütçe</span></div><div><b>${t.pl.length}</b><span>Oyuncu</span></div><div><b>${KM.teamRating(S, t).toFixed(1)}</b><span>Takım gücü</span></div></div>
        <p class="hint">Yönetimin bu sezonki hedefi: <b>${esc(KM.objectiveText(S.objective))}</b></p>
        <p class="hint">Yıllık maaşlar: <b>${money(KM.wageBill(S, t))}</b> / limit <b>${money(KM.wageCap(S, t))}</b>. Hedefi tutturursan yönetim maaş limitini artırır.</p></div>
      <div class="card"><h3>Antrenman</h3>
        <div class="seg">${Object.entries(TRAIN).map(([k, l]) => `<button class="${S.training === k ? 'on' : ''}" data-act="train" data-k="${k}">${l}</button>`).join('')}</div>
        <p class="hint">Hafif: oyuncular daha hızlı dinlenir. Yoğun: genç oyuncular daha hızlı gelişir ama kondisyon daha yavaş toplanır.</p></div>
      <div class="card"><h3>Maç ayarları</h3>
        <label class="mute" style="font-size:13px">Varsayılan maç hızı</label>
        <div class="seg" style="margin:6px 0 12px">${[1, 2, 4].map((v) => `<button class="${S.settings.speed === v ? 'on' : ''}" data-act="setspeed" data-v="${v}">${v}x</button>`).join('')}</div>
        <label class="mute" style="font-size:13px">Maç görünümü</label>
        <div class="seg" style="margin:6px 0 4px">${VIEWS.map(([k, l]) => `<button class="${viewMode() === k ? 'on' : ''}" data-act="setview" data-v="${k}">${l}</button>`).join('')}</div>
        <p class="hint" style="margin:0 0 12px">Önemli anlar: maç spiker anlatımıyla akar; pozisyon, korner, penaltı ve tehlikeli serbest vuruşlarda saha 2D açılır ve hücum baştan izlenir.</p>
        <label class="row" style="font-size:15px"><input type="checkbox" id="autosub" ${S.settings.autoSub ? 'checked' : ''} style="width:22px;height:22px"> Yorulan oyuncuları otomatik değiştir</label></div>
      <div class="card"><h3>Geçmiş sezonlar</h3>${hist.length ? `<table><thead><tr><th class="l">Sezon</th><th>Sıra</th><th class="l">Şampiyon</th><th>Hedef</th></tr></thead><tbody>${hist.map((h) => `<tr><td class="l">${h.season}/${String(h.season + 1).slice(2)}</td><td>${h.userPos}.</td><td class="l">${esc(team(h.champion).name)}</td><td>${h.met ? '<span style="color:var(--win)">Başarılı</span>' : '<span style="color:var(--loss)">Olmadı</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">İlk sezonun devam ediyor.</div>'}</div>
      <div class="card"><h3>Oyun hakkında</h3><p class="hint" style="margin-top:0">${S.data ? `Kadrolar 2026/27 sezonu Wikipedia kadro listelerinden alınmıştır (${esc(S.leagueName)}, veri tarihi: ${esc((KM.DATA.leagues.find((l) => l.id === S.league) || {}).dataDate || '')}). Doğum tarihi, uyruk, boy ve forma numarası kaynaktan gelir; güç, potansiyel, özellikler, değer ve maaş oyun için yapılmış tahminlerdir.` : 'Bu kariyer eski veri sürümüyle başlatıldı (2025-26 kadroları, kurgusal tamamlayıcı oyuncular). Yeni kadroları kullanmak için yeni kariyer başlat.'} Kulüp logoları yerine özgün armalar kullanılır.</p>
        <p class="hint">İlerlemen bu cihazın tarayıcısına otomatik kaydedilir.</p>
        <div class="acts two"><button class="btn" data-act="title">Ana ekran</button><button class="btn danger" data-act="reset">Yeni kariyer</button></div></div>`;
  }

  // ---------- maç ----------
  function prepareWeek() {
    const msg = KM.validateUserLineup(S);
    if (msg) toast(msg);
    for (const id of S.order) if (id !== S.user) KM.autoLineup(S, S.teams[id]);
    const fx = KM.userMatch(S);
    return { fx, us: fx.h === S.user ? 0 : 1 };
  }

  function startMatch() {
    const { fx, us } = prepareWeek();
    const [hs, as] = KM.matchSides(S, fx);
    const m = new KM.Match(hs, as, { userSide: us, autoSub: S.settings.autoSub, narrate: true });
    live = { m, fx, us, speed: S.settings.speed, paused: false, acc: 0, last: 0, raf: 0, feedN: -1, done: false, base: { ...m.sides[us].tac },
      view: viewMode(), tape: new KM.Tape(m), disp: 0, wins: [], mk: 0, win: null, banner: null, castK: '' };
    renderMatch();
  }

  function quickMatch() {
    const { fx, us } = prepareWeek();
    const [hs, as] = KM.matchSides(S, fx);
    const m = new KM.Match(hs, as, { userSide: us, autoSub: true });
    m.runToEnd();
    live = { m, fx, us, speed: 1, paused: true, acc: 0, last: 0, raf: 0, feedN: -1, done: true, quick: true, base: { ...m.sides[us].tac } };
    fullTime();
  }

  function renderMatch() {
    const L = live, m = L.m;
    const [h, a] = m.sides;
    const H = team(h.id), A = team(a.id);
    app.innerHTML = `<section class="match">
      <div class="sb"><div class="tm">${badge(H, 26)}<span>${esc(H.short)}</span></div><div class="sc"><b id="score">0 - 0</b><span id="clock">1'</span></div><div class="tm r"><span>${esc(A.short)}</span>${badge(A, 26)}</div></div>
      <div class="pitchwrap"><canvas id="pitch"></canvas><div class="carrier" id="carrier"></div>
        <div class="vbar"><div class="seg" role="group" aria-label="Görünüm">${VIEWS.map(([k, l]) => `<button class="${L.view === k ? 'on' : ''}" data-act="mview" data-v="${k}">${l}</button>`).join('')}</div><button class="btn" id="mhl" data-act="mhl" hidden>Atla</button></div>
        <div class="cast" id="cast" aria-live="polite"></div></div>
      <div class="ctrl">
        <div class="seg" role="group" aria-label="Maç hızı"><button data-act="mpause" id="mpause" aria-label="Durdur">❚❚</button>${[1, 2, 4, 8].map((v) => `<button class="${L.speed === v ? 'on' : ''}" data-act="mspeed" data-v="${v}">${v}x</button>`).join('')}</div>
        <button class="btn" data-act="msubs">Değişiklik</button><button class="btn" data-act="mtac">Taktik</button><button class="btn" data-act="mskip">Sonuç</button>
      </div>
      <div class="feed" id="feed" aria-live="polite"></div></section>`;
    L.rd = new KM.Renderer(document.getElementById('pitch'), m, { flip: L.us === 1 });
    L.feedN = -1;
    L.last = 0;
    cancelAnimationFrame(L.raf);
    L.raf = requestAnimationFrame(loop);
  }

  // ---------- canlı yayın: motor ekranın ~10 sn önünde koşar, ekran kayıttan oynatılır ----------
  const VIEWS = [['key', 'Önemli anlar'], ['full', 'Tüm maç']];
  const viewMode = () => (S && S.settings.view) || 'key';
  const LA = 10; // motorun ekrandan önde olduğu süre (maç saniyesi)
  const TEXT_RATE = { 1: 3, 2: 4, 4: 6, 8: 10 }; // anlatım sırasında akış hızı
  const HL_TXT = { corner: 'KORNER', pen: 'PENALTI', fk: 'SERBEST VURUŞ' };
  function ingestMarks(L) {
    const ms = L.m.marks;
    while (L.mk < ms.length) {
      const k = ms[L.mk++], w = L.wins[L.wins.length - 1];
      if (w && k.from <= w.to + 1.5) { w.to = Math.max(w.to, k.to); if (k.from < w.from && k.from > L.disp) w.from = k.from; }
      else L.wins.push({ from: Math.max(k.from, L.disp), to: k.to, kind: k.kind });
    }
    while (L.wins.length && L.wins[0].to < L.disp - 1) L.wins.shift();
  }
  function curWin(L, t) { for (const w of L.wins) if (t >= w.from && t < w.to) return w; return null; }
  function nextWin(L, t) { for (const w of L.wins) if (w.from > t) return w; return null; }
  function runAhead(L, until) {
    const m = L.m;
    let n = 0;
    while (!m.over && m.t < until && n < 3000) { m.step(); L.tape.rec(); n++; }
    ingestMarks(L);
  }

  function loop(ts) {
    const L = live;
    if (!L || !L.rd) return;
    const dt = Math.min(0.1, (ts - (L.last || ts)) / 1000);
    L.last = ts;
    const m = L.m;
    if (!L.paused && !L.done) {
      runAhead(L, L.disp + LA);
      const key = L.view === 'key';
      let w = curWin(L, L.disp);
      const rate = !key || w ? L.speed : TEXT_RATE[L.speed] || 4;
      let nd = L.disp + dt * rate;
      runAhead(L, nd + LA);
      if (key && !w) { const nx = nextWin(L, L.disp); if (nx && nd > nx.from) nd = nx.from; }
      L.disp = Math.min(nd, m.t);
      if (m.over && L.disp >= m.t - 1e-6) { L.done = true; setTimeout(fullTime, 1400); }
    }
    const w = L.view === 'key' ? curWin(L, L.disp) : null;
    if (w !== L.win) {
      L.win = w;
      if (w) L.banner = { text: HL_TXT[w.kind] || 'TEHLİKELİ ATAK', t0: ts };
      const hb = document.getElementById('mhl');
      if (hb) hb.hidden = !w;
    }
    const mode = L.view === 'full' || w ? '2d' : 'radar';
    let ban = null;
    if (L.banner && mode === '2d') { const e = (ts - L.banner.t0) / 1000; ban = { text: L.banner.text, a: e < 1.1 ? 1 : Math.max(0, 1 - (e - 1.1) / 0.4) }; if (ban.a <= 0) L.banner = null; }
    const [f0, f1, al] = L.tape.at(L.disp);
    L.rd.drawFrame(f0, f1, al, mode, ban);
    hud(f0, mode);
    L.raf = requestAnimationFrame(loop);
  }

  function hud(f, mode) {
    const L = live, m = L.m;
    const sc = document.getElementById('score');
    if (!sc) return;
    sc.textContent = `${f.g0} - ${f.g1}`;
    document.getElementById('clock').textContent = L.done ? 'MS' : f.clk;
    const own = f.own >= 0 && mode === '2d' ? f.ros[f.own] : null;
    const ce = document.getElementById('carrier');
    ce.textContent = own ? `${own.num} · ${own.name}` : '';
    ce.style.visibility = own ? 'visible' : 'hidden';
    const pb = document.getElementById('mpause');
    pb.textContent = L.paused ? '▶' : '❚❚';
    pb.classList.toggle('on', L.paused);
    const t = L.disp;
    let n = 0;
    while (n < m.feed.length && m.feed[n].t <= t) n++;
    const fk = n + ':' + (n ? m.feed[n - 1].t : 0);
    if (fk !== L.feedK) {
      L.feedK = fk;
      const f2 = m.feed.slice(Math.max(0, n - 20), n).reverse();
      document.getElementById('feed').innerHTML = f2.map((x) => `<div class="${x.kind}"><b>${x.min}'</b>${esc(x.text)}</div>`).join('') || '<div class="mute">Maç başlıyor…</div>';
    }
    // spiker: son iki satır (oyun akışı ve olaylar birlikte)
    const pick = (arr) => { const out = []; for (let i = arr.length - 1; i >= 0 && out.length < 2; i--) if (arr[i].t <= t) out.push(arr[i]); return out; };
    const lines = pick(m.pbp).concat(pick(m.feed)).sort((a, b) => b.t - a.t).slice(0, 2);
    const ck = mode + (lines[0] ? lines[0].t + lines[0].text : '');
    if (ck !== L.castK) {
      L.castK = ck;
      const cast = document.getElementById('cast');
      cast.className = 'cast ' + (mode === 'radar' ? 'big' : 'small');
      cast.innerHTML = lines.map((x, i) => `<div class="${i ? 'old' : 'now'} ${x.kind || ''}"><b>${x.min}'</b>${esc(x.text)}</div>`).join('');
    }
  }

  function stopLive() {
    if (live) { cancelAnimationFrame(live.raf); live = null; }
  }

  function subsModal() {
    const L = live, s = L.m.sides[L.us];
    L.paused = true;
    const on = s.pl.slice().sort((a, b) => a.energy - b.energy);
    const sOut = L.subOut, sIn = L.subIn;
    modal(`<h2>Oyuncu değişikliği</h2><p class="mute" style="margin:0 0 10px">Kalan hak: <b>${s.subsLeft}</b>. Önce çıkacak, sonra girecek oyuncuyu seç.</p>
      <div class="subgrid"><div><div class="grp"><span>SAHADA</span></div>${on.map((p) => `<button class="pl ${sOut === p.id ? 'sel' : ''}" data-act="sout" data-id="${p.id}"><span class="num">${p.num}</span><span class="nm"><b>${esc(surname(p.name))}</b><small>${KM.POS_TR[p.role]} ${bar(p.energy)}${p.yel ? '<span class="tag y">Sarı</span>' : ''}</small></span>${ovr(p.ovr)}</button>`).join('')}</div>
      <div><div class="grp"><span>YEDEKLER</span></div>${s.bench.map((p) => `<button class="pl ${sIn === p.id ? 'sel' : ''}" data-act="sin" data-id="${p.id}"><span class="num">${p.num}</span><span class="nm"><b>${esc(surname(p.name))}</b><small>${KM.POS_TR[p.pos]} ${bar(p.energy)}</small></span>${ovr(p.ovr)}</button>`).join('') || '<div class="empty">Yedek yok.</div>'}</div></div>
      <div class="acts two"><button class="btn" data-act="mresume">Maça dön</button><button class="btn pri" data-act="dosub" ${sOut && sIn && s.subsLeft > 0 ? '' : 'disabled'}>Değiştir</button></div>`);
  }

  function tacModal() {
    const L = live, m = L.m, s = m.sides[L.us], o = m.opp(s);
    L.paused = true;
    const T = s.tac;
    const st = m.result().stats, a = st[L.us], bb = st[1 - L.us];
    const notes = KM.liveNotes(m, L.us);
    const seg = (x) => `<div class="tins"><div class="tl"><b>${x.n}</b><span>${x.o[T[x.k]]}</span></div><div class="seg ${x.o.length > 3 ? 'sm' : ''}">${x.o.map((l, i) => `<button class="${T[x.k] === i ? 'on' : ''}" data-act="mtacset" data-k="${x.k}" data-v="${i}">${l}</button>`).join('')}</div></div>`;
    const changed = KM.TAC.some((x) => T[x.k] !== L.base[x.k]);
    const [fr] = L.tape.at(L.disp), sg = [fr.g0, fr.g1];
    modal(`<h2>Taktik</h2><p class="mute" style="margin:0 0 10px">${esc(s.short)} ${sg[s.i]} - ${sg[o.i]} ${esc(o.short)} · ${fr.min}. dakika</p>
      <div class="cmp">${cmpRow('Topla oynama', a.poss, bb.poss, true)}${cmpRow('Gol beklentisi', r1(a.xg), r1(bb.xg))}${cmpRow('Şut', a.shots, bb.shots)}${cmpRow('Rakip yarıda top kazanma', a.hiW || 0, bb.hiW || 0)}</div>
      ${KM.zones(a).n >= 2 ? `<div class="sec-h" style="margin-top:10px"><h3>Atak yönümüz</h3></div>${zoneBar(KM.zones(a))}` : ''}
      <div class="tipbox"><small>Yardımcı antrenör</small>${notes.map((x) => `<p style="margin:4px 0 0">${esc(x)}</p>`).join('')}</div>
      <div class="sec-h" style="margin-top:14px"><h3>Hızlı talimat</h3></div>
      <div class="chips">${KM.SHOUTS.map(([k, l]) => `<button class="chip" data-act="shout" data-k="${k}">${l}</button>`).join('')}${changed ? '<button class="chip" data-act="mreset">Maç öncesi plana dön</button>' : ''}</div>
      <div class="sec-h" style="margin-top:14px"><h3>Diziliş</h3></div>
      <div class="chips">${Object.keys(KM.FORMATIONS).map((f) => `<button class="chip ${s.formation === f ? 'on' : ''}" data-act="mform" data-f="${f}">${f}</button>`).join('')}</div>
      <details class="clauses" style="margin-top:12px"><summary>Tüm talimatlar</summary>${KM.TAC.map(seg).join('')}</details>
      <p class="hint">Maç içindeki değişiklikler yalnızca bu maç için geçerli; kayıtlı taktiğin değişmez. Talimatların sahaya yansıması bir iki dakika sürer.</p>
      <div class="acts"><button class="btn pri" data-act="mresume">Maça dön</button></div>`);
  }

  function fullTime() {
    const L = live, m = L.m;
    cancelAnimationFrame(L.raf);
    L.res = m.result();
    const [h, a] = m.sides;
    const H = team(h.id), A = team(a.id);
    const st = L.res.stats;
    const goals = m.events.filter((e) => e.type === 'goal' || e.type === 'red');
    const gl = (si) => goals.filter((e) => e.side === si).map((e) => `<div class="${si ? 'r' : ''}">${esc(surname(e.name))} ${e.min}'${e.pen ? ' (P)' : ''}${e.type === 'red' ? ' <span class="tag">Kırmızı</span>' : ''}</div>`).join('');
    const cmp = (lbl, x, y, pct) => {
      const tot = x + y || 1;
      return `<div><b>${x}${pct ? '%' : ''}</b><span class="mid">${lbl}<span class="dual"><i style="width:${(x / tot) * 100}%"></i><i style="width:${(y / tot) * 100}%"></i></span></span><b>${y}${pct ? '%' : ''}</b></div>`;
    };
    const mine = L.res.players.filter((p) => p.side === L.us && p.played).sort((x, y) => y.rating - x.rating);
    const motm = L.res.players.filter((p) => p.played).sort((x, y) => y.rating - x.rating)[0];
    const us = m.sides[L.us], them = m.sides[1 - L.us];
    const verdict = us.goals > them.goals ? 'Galibiyet!' : us.goals < them.goals ? 'Mağlubiyet' : 'Beraberlik';
    modal(`<div class="ft"><h2>${verdict}</h2><p class="mute" style="margin:0">Maç sonucu · ${S.week + 1}. hafta</p>
      <div class="score"><div class="t">${badge(H, 40)}${esc(H.short)}</div><b>${h.goals} - ${a.goals}</b><div class="t">${badge(A, 40)}${esc(A.short)}</div></div>
      <div class="scorers"><div>${gl(0)}</div><div>${gl(1)}</div></div>
      <div class="cmp">${cmp('Topla oynama', st[0].poss, st[1].poss, true)}${cmp('Şut', st[0].shots, st[1].shots)}${cmp('İsabetli şut', st[0].on, st[1].on)}${cmp('Korner', st[0].corners, st[1].corners)}${cmp('Faul', st[0].fouls, st[1].fouls)}${cmp('Pas isabeti', Math.round((st[0].passOk / (st[0].passes || 1)) * 100), Math.round((st[1].passOk / (st[1].passes || 1)) * 100), true)}</div>
      ${motm ? `<p class="hint" style="text-align:center;margin-top:12px">Maçın oyuncusu: <b>${esc(motm.name)}</b> (${motm.rating})</p>` : ''}
      <details class="clauses" open style="margin-top:12px"><summary>Taktik analizi</summary>
        <div class="cmp" style="margin-top:8px">${tacStatRows(st[0], st[1])}</div>
        <div class="sec-h" style="margin-top:10px"><h3>Atak yönümüz</h3></div>${zoneBar(KM.zones(st[L.us]))}
        <ul class="notes">${KM.tacNotes(L.res, L.us, L.res.tac[L.us], { energy: L.res.endE[L.us], fam: KM.famOf(userT(), L.res.form[L.us]), formation: L.res.form[L.us] }).slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>
      <div class="grp"><span>OYUNCU PUANLARI</span></div>
      <table><tbody>${mine.map((p) => `<tr><td class="l">${esc(p.name)}${p.g ? ` <span class="mute">· ${p.g} gol</span>` : ''}${p.a ? ` <span class="mute">· ${p.a} asist</span>` : ''}</td><td style="width:48px"><b style="color:${p.rating >= 7.5 ? 'var(--acc)' : p.rating >= 6.5 ? 'var(--win)' : p.rating >= 5.8 ? 'var(--draw)' : 'var(--loss)'}">${p.rating.toFixed(1)}</b></td></tr>`).join('')}</tbody></table>
      <div class="acts"><button class="btn pri" data-act="finishweek">Devam</button></div></div>`);
  }

  function finishWeek() {
    const L = live;
    if (!L || L.finished) return;
    L.finished = true;
    closeModal();
    KM.applyResult(S, L.fx, L.res);
    const userRes = L.res;
    stopLive();
    const others = S.fixtures[S.week].filter((f) => f !== L.fx);
    let i = 0;
    loading('Diğer maçlar oynanıyor…');
    const next = () => {
      if (i < others.length) {
        const f = others[i++];
        loading(`Diğer maçlar oynanıyor… ${i}/${others.length}`);
        const m = new KM.Match(...KM.matchSides(S, f), {});
        KM.applyResult(S, f, m.runToEnd());
        setTimeout(next, 0);
        return;
      }
      loading(null);
      const wkIdx = S.week;
      weeklyNews(userRes, L);
      KM.endWeek(S);
      save();
      tab = 'home';
      fxWeek = null;
      hub();
      weekModal(wkIdx);
    };
    setTimeout(next, 30);
  }

  function weeklyNews(res, L) {
    const us = L.m.sides[L.us], them = L.m.sides[1 - L.us];
    const best = res.players.filter((p) => p.side === L.us && p.played).sort((a, b) => b.rating - a.rating)[0];
    const head = us.goals > them.goals ? 'Galibiyet' : us.goals < them.goals ? 'Mağlubiyet' : 'Beraberlik';
    const sc = L.m.events.filter((e) => e.type === 'goal' && e.side === L.us).map((e) => `${surname(e.name)} ${e.min}'`);
    KM.addNews(S, `${head}: ${us.short} ${us.goals}-${them.goals} ${them.short}`, `${them.name} karşısında ${us.goals}-${them.goals}.${sc.length ? ` Gollerimiz: ${sc.join(', ')}.` : ''}${best ? ` Takımın en iyisi ${best.name} (${best.rating}).` : ''}`, { from: 'asst', type: 'result' });
    const reds = res.players.filter((p) => p.side === L.us && p.red);
    for (const p of reds) KM.addNews(S, 'Ceza', `${p.name} kırmızı kart gördüğü için bir sonraki maçta forma giyemeyecek.`, { from: 'asst', type: 'injury' });
  }

  function weekModal(wkIdx) {
    const wk = S.fixtures[wkIdx];
    modal(`<h2>${wkIdx + 1}. hafta sonuçları</h2><p class="mute" style="margin:0 0 12px">${esc(S.leagueName)}</p>
      <div class="wkres">${wk.map((m) => `<div class="${m.h === S.user || m.a === S.user ? 'me' : ''}"><span>${esc(team(m.h).name)}</span><b>${m.hg} - ${m.ag}</b><span>${esc(team(m.a).name)}</span></div>`).join('')}</div>
      <div class="acts"><button class="btn pri" data-act="close">Tamam</button></div>`);
  }

  function seasonEnd() {
    const sm = KM.endSeason(S);
    save();
    tab = 'home';
    hub();
    modal(`<h2>${sm.season}/${String(sm.season + 1).slice(2)} sezonu bitti</h2>
      <div class="vs" style="grid-template-columns:1fr"><div class="t">${badge(team(sm.champion), 60)}<b>Şampiyon: ${esc(team(sm.champion).name)}</b></div></div>
      <div class="kv"><div><b>${sm.userPos}.</b><span>Senin sıran</span></div><div><b style="color:${sm.met ? 'var(--win)' : 'var(--loss)'}">${sm.met ? 'Başarılı' : 'Olmadı'}</b><span>Yönetim hedefi</span></div><div><b>${money(sm.prize)}</b><span>Sezon ödülü</span></div></div>
      ${sm.top ? `<p class="hint" style="text-align:center">Gol kralı: <b>${esc(sm.top.n)}</b> (${esc(team(sm.top.tm).name)}) · ${sm.top.g} gol</p>` : ''}
      <p class="hint">Oyuncular bir yaş büyüdü; gençler gelişti, bazı tecrübeli isimler emekli oldu. Altyapıdan yeni oyuncular kadroya katıldı.</p>
      <div class="acts"><button class="btn pri" data-act="close">Yeni sezona başla</button></div>`);
  }

  // Pazarlık adımı: sonuca göre pencereyi yenile
  function negAct(fn) {
    const pid = nv.pid;
    const before = S.mkt.neg[pid];
    const inp = document.getElementById('amt');
    const typed = inp ? parseAmt(inp.value) : null;
    const st0 = before && before.st;
    const r = fn();
    if (!r.ok) { toast(r.why); return; }
    save();
    hub();
    if (r.res === 'done') { closeModal(); toast('Anlaşma tamam!'); return; }
    const after = S.mkt.neg[pid];
    nv.amt = after && after.st === st0 ? typed : null;
    nv.last = before;
    negModal(pid);
  }

  // ---------- olaylar ----------
  const H = {
    title,
    new: () => pickTeam(),
    continue: () => { S = KM.load(); if (!S) return title(); const a = KM.ensureWorld(S), b = KM.ensureStaff(S); if (a || b) save(); tab = 'home'; hub(); },
    psort: (d) => { pick.sort = d.k; pickTeam(); },
    plg: (d) => { pick.lg = d.k; pick.q = ''; pickTeam(); window.scrollTo(0, 0); },
    teaminfo: (d) => teamInfo(d.id),
    golig: (d) => { tab = 'league'; sub.league = d.k; fxWeek = null; hub(); window.scrollTo(0, 0); },
    news: () => { closeModal(); tab = 'mail'; mailOpen = null; hub(); window.scrollTo(0, 0); },
    mopen: (d) => { const n = S.news.find((x) => x.id === d.id); if (n) n.read = true; save(); closeModal(); tab = 'mail'; mailOpen = d.id; hub(); window.scrollTo(0, 0); },
    mback: () => { mailOpen = null; hub(); },
    mfilter: (d) => { mailF = d.k; hub(); },
    mreadall: () => { S.news.forEach((n) => (n.read = true)); save(); hub(); },
    atip: (d) => {
      const n = S.news.find((x) => x.id === d.id);
      if (!n || !n.data) return;
      const t = userT(), tip = n.data.tip;
      t.tac = KM.normTac(t.tac);
      if (tip.v === 2) Object.assign(t.tac, tip.set);
      else { t.tac.men = [1, 2, 3][tip.men] ?? 2; t.tac.press = tip.press; }
      save(); tab = 'squad'; sub.squad = 'tac'; mailOpen = null; hub(); window.scrollTo(0, 0);
      toast('Yardımcı antrenörün önerisi taktiğe işlendi.');
    },
    gotr: (d) => { tab = 'transfer'; sub.transfer = d.k; hub(); window.scrollTo(0, 0); },
    fxmode: (d) => { fxMode = d.k; hub(); },
    tfix: (d) => { closeModal(); tab = 'league'; sub.league = 'fix'; fxMode = 'team'; fxTeam = d.id; hub(); window.scrollTo(0, 0); },
    match: (d) => matchModal(+d.w, +d.i),
    choose: (d) => {
      const name = (document.getElementById('mname').value || '').trim() || 'Hoca';
      closeModal();
      const lgId = pickLeague().id;
      pick.tmp = null; pick.cache = {};
      S = KM.newGame(d.id, name, lgId);
      KM.ensureWorld(S);
      KM.ensureStaff(S);
      save();
      tab = 'home';
      hub();
    },
    tab: (d) => { closeModal(); tab = d.tab; sel = null; mailOpen = null; hub(); window.scrollTo(0, 0); },
    play: startMatch,
    quick: quickMatch,
    endseason: seasonEnd,
    pick: (d) => pickPlayer(d.id),
    player: (d, e) => { e.stopPropagation(); playerCard(d.id); },
    formation: (d) => {
      const t = userT();
      if (t.formation === d.f) return;
      t.formation = d.f; KM.autoLineup(S, t); KM.fixRoles(t); sel = null; save(); hub();
      const fam = Math.round(KM.famOf(t));
      toast(fam < 70 ? `Takım ${d.f} dizilişine henüz alışık değil (%${fam}). Oynadıkça oturacak.` : `${d.f}: takım bu dizilişe alışık (%${fam}).`);
    },
    ssub: (d) => { sub.squad = d.k; sel = null; hub(); window.scrollTo(0, 0); },
    tphase: (d) => { tacPhase = d.k; hub(); },
    tset: (d) => { const t = userT(); t.tac = KM.normTac(t.tac); t.tac[d.k] = +d.v; save(); hub(); },
    preset: (d) => { const t = userT(); KM.applyPreset(t, d.k); save(); hub(); toast(`Oyun planı: ${KM.PRESETS[d.k].n}. Talimatlar ve uygun roller ayarlandı.`); },
    trole: (d) => roleModal(+d.i),
    setrole: (d) => { const t = userT(); KM.fixRoles(t); t.roles[+d.i] = d.k; save(); closeModal(); hub(); },
    gotac: () => { tab = 'squad'; sub.squad = 'tac'; mailOpen = null; hub(); window.scrollTo(0, 0); },
    autolineup: () => { KM.autoLineup(S, userT()); sel = null; save(); hub(); toast('En iyi 11 seçildi (kondisyon dikkate alındı).'); },
    lsub: (d) => { sub.league = d.k; hub(); },
    fxw: (d) => { fxWeek = Math.max(0, Math.min(S.fixtures.length - 1, fxWeek + +d.d)); hub(); },
    tsub: (d) => { sub.transfer = d.k; hub(); },
    tpos: (d) => { tf.pos = d.p; hub(); },
    tlg: (d) => { tf.lg = d.k; hub(); },
    buy: (d) => {
      const r = KM.startBuy(S, d.id);
      if (!r.ok) { toast(r.why); return; }
      save(); nv = { pid: null }; negModal(d.id);
    },
    renew: (d) => {
      const r = KM.startRenew(S, d.id);
      if (!r.ok) { toast(r.why); return; }
      save(); nv = { pid: null }; negModal(d.id);
    },
    neg: (d, e) => { if (e) e.stopPropagation(); nv = { pid: null }; negModal(d.id); },
    stp: (d) => {
      const i = document.getElementById('amt');
      const v = parseAmt(i.value);
      const st = stepFor(Math.max(0.01, +d.d > 0 ? v : v - 0.0001));
      const n = S.mkt.neg[nv.pid];
      nv.amt = Math.max(n && n.k === 'loan' ? 0 : 0.01, Math.round((v + st * +d.d) / st) * st);
      i.value = fmtAmt(nv.amt);
    },
    ny: (d) => { nv.amt = parseAmt(document.getElementById('amt').value) || nv.amt; nv.y = +d.y; negModal(nv.pid); },
    nsend: () => negAct(() => KM.bid(S, nv.pid, parseAmt(document.getElementById('amt').value), nv.so || 0)),
    nso: (d) => { nv.amt = parseAmt(document.getElementById('amt').value); nv.so = +d.v; negModal(nv.pid); },
    ncl: (d) => { nv.amt = parseAmt(document.getElementById('amt').value); nv.cl[d.k] = +d.i; negModal(nv.pid); },
    oso: (d) => { nv.amt = parseAmt(document.getElementById('amt').value); nv.so = +d.v; offerModal(d.id); },
    scout: (d) => {
      const r = KM.scoutPlayer(S, d.id);
      if (!r.ok) { toast(r.why); return; }
      save(); hub(); playerCard(d.id);
      toast(`${r.sc.n} izlemeye başladı. Rapor ${r.wk} hafta içinde gelen kutunda.`);
    },
    follow: (d) => { const on = !S.sc.list.includes(d.id); KM.follow(S, d.id, on); save(); hub(); playerCard(d.id); toast(on ? 'Takip listene eklendi.' : 'Takip listenden çıkarıldı.'); },
    scf: (d) => { sf[d.k] = d.k === 'age' ? +d.v : d.v; hub(); },
    scsearch: () => {
      const r = KM.scoutSearch(S, sf);
      if (!r.ok) { toast(r.why); return; }
      save(); hub(); toast(`${r.sc.n} taramaya başladı. Sonuç ${r.wk} hafta içinde gelen kutunda.`);
    },
    sccancel: (d) => { KM.scoutCancel(S, +d.i); save(); hub(); },
    mfilterGo: () => { tab = 'mail'; mailF = 'scout'; mailOpen = null; hub(); window.scrollTo(0, 0); },
    payrc: (d) => {
      const p = S.players[d.id];
      const c = KM.canPayClause(S, p);
      if (!c.ok) { toast(c.why); return; }
      confirmBox('Serbest kalma bedeli', `${money(c.rc)} serbest kalma bedeli, oyuncuyla anlaşırsan ${team(p.tm).name} kulübüne ödenecek. Şimdi ${p.n} ile maaş görüşmesine geçiyorsun.`, 'Görüşmeye başla', () => {
        const r = KM.payClause(S, d.id);
        if (!r.ok) { closeModal(); toast(r.why); return; }
        save(); nv = { pid: null }; negModal(d.id);
      });
    },
    naccept: () => negAct(() => KM.acceptAsk(S, nv.pid)),
    tsend: () => negAct(() => KM.offerTerms(S, nv.pid, parseAmt(document.getElementById('amt').value), nv.y, KM.clauseVals(S, nv.pid, nv.y, nv.cl || {}))),
    taccept: () => negAct(() => KM.acceptDemand(S, nv.pid, nv.y, KM.clauseVals(S, nv.pid, nv.y, nv.cl || {}))),
    ncancel: () => {
      const p = S.players[nv.pid];
      confirmBox('Görüşmeden çekil', `${p.n} ile görüşme sonlandırılacak.`, 'Görüşmeyi bitir', () => { KM.cancelNeg(S, p.id); save(); closeModal(); hub(); });
    },
    tlist: (d) => {
      const p = S.players[d.id];
      const r = KM.setList(S, d.id, 'sell', !p.tl);
      if (!r.ok) { toast(r.why); return; }
      save(); hub(); playerCard(d.id);
      toast(p.tl ? `${p.n} satış listesinde. Teklifler gelen kutuna düşecek.` : `${p.n} satış listesinden çıkarıldı.`);
    },
    llist: (d) => {
      const p = S.players[d.id];
      const r = KM.setList(S, d.id, 'loan', !p.ll);
      if (!r.ok) { toast(r.why); return; }
      save(); hub(); playerCard(d.id);
      toast(p.ll ? `${p.n} kiralık listesinde. Teklifler gelen kutuna düşecek.` : `${p.n} kiralık listesinden çıkarıldı.`);
    },
    loan: (d) => {
      const r = KM.startLoan(S, d.id);
      if (!r.ok) { toast(r.why); return; }
      save(); nv = { pid: null }; negModal(d.id);
    },
    ld: (d) => { nv.amt = null; nv.d = +d.d; negModal(nv.pid); },
    lsh: (d) => { nv.amt = parseAmt(document.getElementById('amt').value); nv.sh = +d.v; negModal(nv.pid); },
    lsend: () => negAct(() => KM.loanBid(S, nv.pid, nv.sh, parseAmt(document.getElementById('amt').value), nv.d)),
    laccept: () => negAct(() => KM.acceptLoanAsk(S, nv.pid, nv.d)),
    lopt: (d) => {
      const p = S.players[d.id];
      const c = KM.canOption(S, p);
      if (!c.ok) { toast(c.why); return; }
      confirmBox('Opsiyonu kullan', `${p.n}, ${money(c.cost)} karşılığında kalıcı olarak kadrona katılacak. Maaşının tamamını ödemeye başlayacaksın.`, 'Satın al', () => {
        const r = KM.exerciseOption(S, d.id);
        closeModal();
        if (r.ok) { save(); hub(); toast(`${p.n} artık senin oyuncun.`); } else toast(r.why);
      });
    },
    lcancel: (d) => {
      const p = S.players[d.id];
      confirmBox('Kiralığı bitir', `${p.n} kulübüne geri gönderilecek. Ödenen kiralama bedeli geri alınmaz.`, 'Geri gönder', () => {
        const r = KM.cancelLoan(S, d.id);
        closeModal();
        if (r.ok) { save(); hub(); toast(`${p.n} kulübüne döndü.`); } else toast(r.why);
      });
    },
    offer: (d, e) => { if (e) e.stopPropagation(); nv = { pid: null }; offerModal(d.id); },
    oaccept: (d) => {
      const o = S.mkt.offers.find((x) => x.id === d.id);
      if (!o) return closeModal();
      const p = S.players[o.pid];
      const loan = o.k === 'loan';
      const so = loan ? 0 : nv.so || 0;
      if (so && o.fee * (1 + so * 0.5) > o.max) { const r = KM.acceptOffer(S, d.id, o.fee, so); save(); offerModal(d.id); toast(r.why); return; }
      confirmBox(loan ? 'Kiralığı onayla' : 'Satışı onayla', loan ? `${p.n} sezon sonuna kadar ${team(o.from).name} takımına kiralanacak.` : `${p.n}, ${money(o.fee)} karşılığında ${team(o.from).name} takımına satılacak.${so ? ` İleride satılırsa bedelin ${pct(so)} kadarı sana gelecek.` : ''}`, loan ? 'Kirala' : 'Sat', () => {
        const r = KM.acceptOffer(S, d.id, o.fee, so);
        closeModal();
        if (r.ok) { save(); hub(); toast(loan ? `${p.n} kiralandı.` : 'Satış tamamlandı.'); } else toast(r.why);
      });
    },
    oreject: (d) => { KM.rejectOffer(S, d.id); save(); closeModal(); hub(); toast('Teklif reddedildi.'); },
    ocounter: (d) => {
      const o = S.mkt.offers.find((x) => x.id === d.id);
      const amt = parseAmt(document.getElementById('amt').value);
      const r = KM.counterOffer(S, d.id, amt, nv.so || 0);
      if (!r.ok) { toast(r.why); return; }
      save(); hub();
      if (r.res === 'sold') { closeModal(); toast(`Satış tamamlandı: ${money(r.amount)}.`); return; }
      nv.amt = null;
      offerModal(d.id, o);
      if (r.res === 'withdrawn') toast('Kulüp teklifini geri çekti.');
    },
    term: (d) => {
      const p = S.players[d.id];
      const c = KM.canTerminate(S, p);
      if (!c.ok) { toast(c.why); return; }
      confirmBox('Sözleşmeyi feshet', `${p.n} ile sözleşme feshedilecek. Kalan maaşı için ${money(c.cost)} tazminat ödenecek ve oyuncu serbest kalacak. Kalan bütçe: ${money(userT().budget - c.cost)}.`, 'Feshet', () => {
        const r = KM.terminate(S, d.id);
        closeModal();
        if (r.ok) { save(); hub(); toast(`${p.n} serbest bırakıldı.`); } else toast(r.why);
      }, true);
    },
    train: (d) => { S.training = d.k; save(); hub(); },
    setspeed: (d) => { S.settings.speed = +d.v; save(); hub(); },
    setview: (d) => { S.settings.view = d.v; save(); if (live && !live.done) { live.view = d.v; document.querySelectorAll('[data-act=mview]').forEach((b) => b.classList.toggle('on', b.dataset.v === d.v)); } else hub(); },
    mview: (d) => { live.view = d.v; S.settings.view = d.v; save(); document.querySelectorAll('[data-act=mview]').forEach((b) => b.classList.toggle('on', b.dataset.v === d.v)); },
    mhl: () => { const w = curWin(live, live.disp); if (w) { live.disp = Math.min(w.to, live.m.t); live.skipTo = w.to; } },
    reset: () => confirmBox('Yeni kariyer', 'Mevcut kariyerin silinecek. Emin misin?', 'Sil ve baştan başla', () => { KM.wipe(); S = null; closeModal(); pickTeam(); }, true),
    close: () => { closeModal(); if (live && !live.done && !live.quick) live.paused = false; },
    'confirm-ok': () => { const f = pendingOk; pendingOk = null; if (f) f(); },
    // maç
    mpause: () => { live.paused = !live.paused; },
    mspeed: (d) => { live.speed = +d.v; live.paused = false; document.querySelectorAll('[data-act=mspeed]').forEach((b) => b.classList.toggle('on', b.dataset.v === d.v)); },
    mskip: () => {
      confirmBox('Sonuca git', 'Maçın kalanı hemen oynatılacak.', 'Sonucu göster', () => {
        closeModal();
        live.m.sides[live.us].auto = true;
        live.m.runToEnd();
        live.done = true;
        fullTime();
      });
      live.paused = true;
    },
    msubs: () => { live.subOut = null; live.subIn = null; subsModal(); },
    sout: (d) => { live.subOut = d.id; subsModal(); },
    sin: (d) => { live.subIn = d.id; subsModal(); },
    dosub: () => {
      const s = live.m.sides[live.us];
      const out = s.pl.find((p) => p.id === live.subOut), inn = s.bench.find((p) => p.id === live.subIn);
      if (out && inn && live.m.substitute(live.us, out, inn)) toast(`${inn.name} oyuna girdi.`);
      live.subOut = live.subIn = null;
      subsModal();
    },
    mtac: tacModal,
    mtacset: (d) => { live.m.sides[live.us].tac[d.k] = +d.v; tacModal(); },
    shout: (d) => {
      const sh = KM.SHOUTS.find((x) => x[0] === d.k);
      if (!sh) return;
      sh[2](live.m.sides[live.us].tac);
      live.m.say(`${live.m.sides[live.us].short} kulübesinden talimat: ${sh[1].toLocaleLowerCase('tr')}.`, 'info', live.us);
      tacModal(); toast(`Talimat verildi: ${sh[1]}.`);
    },
    mreset: () => { Object.assign(live.m.sides[live.us].tac, live.base); tacModal(); toast('Maç öncesi plana dönüldü.'); },
    mform: (d) => { const t = userT(); live.m.setFormation(live.us, d.f, d.f === t.formation ? t.roles : null); tacModal(); },
    mresume: () => { closeModal(); live.paused = false; },
    finishweek: finishWeek,
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) {
      if (e.target === modalEl && !(live && live.done)) H.close();
      return;
    }
    const f = H[el.dataset.act];
    if (f) f(el.dataset, e);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalEl.hidden && !(live && live.done)) H.close();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('div[data-act], tr[data-act]')) { e.preventDefault(); e.target.click(); }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'tsearch') { pick.q = e.target.value; filterTeams(); return; }
    if (e.target.id === 'mname') { pick.mname = e.target.value; return; }
    if (e.target.id === 'tq') {
      tf.q = e.target.value;
      clearTimeout(H._qt);
      H._qt = setTimeout(() => {
        hub();
        const i = document.getElementById('tq');
        if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
      }, 250);
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'tmax') { tf.max = e.target.checked ? 1 : 0; hub(); }
    if (e.target.id === 'autosub') { S.settings.autoSub = e.target.checked; save(); }
    if (e.target.id === 'fxteam') { fxTeam = e.target.value; hub(); }
  });
  let rt = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (live && live.rd) live.rd.resize();
      if (demo && demo.rd) demo.rd.resize();
    }, 120);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && live && !live.done) live.paused = true; });

  // ---------- başlangıç ----------
  const hot = globalThis.claude && globalThis.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => (S ? { save: S, tab } : {}));
  function start(data) {
    if (data && data.save && !KM.load()) { S = data.save; KM.ensureWorld(S); KM.ensureStaff(S); tab = data.tab || 'home'; return hub(); }
    title();
  }
  if (hot && hot.ready) hot.ready(start);
  else start(hot && hot.data);
  KM.ui = { get state() { return S; } };
})();
