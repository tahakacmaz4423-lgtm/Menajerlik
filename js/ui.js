/* Kulüp Menajeri 26 — arayüz */
(function () {
  const KM = globalThis.KM;
  const esc = KM.esc, money = KM.money;
  const app = document.getElementById('app');
  const modalEl = document.getElementById('modal');
  const toastEl = document.getElementById('toast');

  let S = null; // oyun durumu
  let tab = 'home';
  const sub = { league: 'table', transfer: 'buy' };
  let sel = null; // kadroda seçili oyuncu
  let fxWeek = null;
  let live = null; // canlı maç
  let demo = null; // giriş ekranı arka plan maçı
  let tf = { q: '', pos: 'ALL', max: 0 };
  let warned = false;

  const MEN = ['Savunma', 'Dengeli', 'Hücum'];
  const PRESS = ['Düşük', 'Orta', 'Yüksek'];
  const PASS = ['Kısa', 'Karışık', 'Uzun'];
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
    modalEl.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
    modalEl.hidden = false;
    const f = modalEl.querySelector('button, input');
    if (f) f.focus({ preventScroll: true });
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

  const badge = (t, sz = 28) =>
    `<svg class="bdg" width="${sz}" height="${sz}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5 21.5 5v7.2c0 5.6-4.2 9.3-9.5 10.8C6.7 21.5 2.5 17.8 2.5 12.2V5z" fill="${t.c1}" stroke="${t.c2}" stroke-width="1.3"/><path d="M9.6 3.1h4.8v19.1c-.8.3-1.6.6-2.4.8-.8-.2-1.6-.5-2.4-.8z" fill="${t.c2}"/></svg>`;
  const ovrCls = (v) => (v >= 80 ? 'o1' : v >= 73 ? 'o2' : v >= 66 ? 'o3' : '');
  const ovr = (v) => `<span class="ovr ${ovrCls(v)}">${v}</span>`;
  const pos = (p) => `<span class="pos ${KM.POS_GROUP[p]}">${KM.POS_TR[p]}</span>`;
  const condColor = (c) => (c >= 85 ? 'var(--win)' : c >= 70 ? 'var(--draw)' : 'var(--loss)');
  const bar = (v, color) => `<span class="bar"><i style="width:${Math.max(0, Math.min(100, v))}%;background:${color || condColor(v)}"></i></span>`;
  const stars = (r) => {
    const n = Math.max(1, Math.min(5, Math.round((r - 62) / 4)));
    return `<span class="stars" aria-label="${n} yıldız">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;
  };
  const seasonLabel = () => `${S.season}/${String(S.season + 1).slice(2)}`;
  const team = (id) => S.teams[id];
  const userT = () => S.teams[S.user];
  const surname = (n) => { const a = n.split(' '); return a.length > 1 ? a.slice(1).join(' ') : n; };
  const formHtml = (f) => `<span class="form">${f.slice(-5).map((x) => `<b class="${x}">${x}</b>`).join('')}</span>`;

  // ---------- giriş ekranı ----------
  function title() {
    stopLive();
    const has = !!KM.load();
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
  function pickTeam() {
    stopDemo();
    const tmp = KM.newGame('gs', 'x');
    const list = tmp.order.map((id) => tmp.teams[id]).sort((a, b) => KM.teamRating(tmp, b) - KM.teamRating(tmp, a));
    app.innerHTML = `<section class="page nonav pick">
      <button class="btn sm ghost" data-act="title">‹ Geri</button>
      <h2>Takımını seç</h2>
      <p class="mute">${esc(KM.DATA.leagues[0].name)} · ${KM.START_SEASON}/${String(KM.START_SEASON + 1).slice(2)} sezonu</p>
      <div class="field"><label for="mname">Menajer adın</label><input id="mname" maxlength="24" placeholder="Örn. Taha Hoca" autocomplete="off"></div>
      <div class="tlist">${list
        .map((t) => {
          const obj = KM.objectiveText(KM.objective(tmp, t));
          return `<button class="tpick" data-act="choose" data-id="${t.id}">${badge(t, 40)}<span class="grow"><b>${esc(t.name)}</b><span class="meta">${stars(KM.teamRating(tmp, t))} · Bütçe ${money(t.budget)}</span><span class="meta" style="display:block">Hedef: ${esc(obj)}</span></span></button>`;
        })
        .join('')}</div></section>`;
  }

  // ---------- hub ----------
  const ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>',
    squad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M8 3 3 6l2 5 2-1v11h10V10l2 1 2-5-5-3c-.5 1.7-2 3-4 3S8.5 4.7 8 3z"/></svg>',
    league: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 21h8"/></svg>',
    transfer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-4-4M20 16H6l4 4"/></svg>',
    club: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6"/></svg>',
  };
  const TABS = [['home', 'Merkez'], ['squad', 'Kadro'], ['league', 'Lig'], ['transfer', 'Transfer'], ['club', 'Kulüp']];

  function hub() {
    stopLive();
    stopDemo();
    const t = userT();
    const unread = S.news.some((n) => !n.read);
    const body = { home: homeTab, squad: squadTab, league: leagueTab, transfer: transferTab, club: clubTab }[tab]();
    const wk = Math.min(S.week + 1, S.fixtures.length);
    app.innerHTML = `<section class="page">
      <header class="top">${badge(t, 38)}<div class="grow"><h2>${esc(t.name)}</h2><div class="sub">${seasonLabel()} · ${S.week >= S.fixtures.length ? 'Sezon bitti' : wk + '. hafta'} · ${esc(S.manager)}</div></div><div class="money" title="Transfer bütçesi">${money(t.budget)}</div></header>
      ${body}</section>
      <nav class="nav" aria-label="Ana menü"><div class="in">${TABS.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="tab" data-tab="${k}" ${tab === k ? 'aria-current="page"' : ''}><span class="${k === 'home' && unread && tab !== 'home' ? 'dot' : ''}">${ICON[k]}</span>${l}</button>`).join('')}</div></nav>`;
    if (tab === 'home') { S.news.forEach((n) => (n.read = true)); save(); }
  }

  // ----- Merkez -----
  function homeTab() {
    const t = userT();
    const table = KM.table(S);
    const myPos = table.findIndex((r) => r.id === S.user) + 1;
    const me = table[myPos - 1];
    let next = '';
    if (S.week >= S.fixtures.length) {
      next = `<div class="card next"><div class="lbl"><span>${seasonLabel()} sezonu tamamlandı</span></div>
        <div class="vs" style="grid-template-columns:1fr"><div class="t">${badge(team(table[0].id), 54)}<b>Şampiyon: ${esc(team(table[0].id).name)}</b><small>Sen ${myPos}. oldun · Hedef: ${esc(KM.objectiveText(S.objective))}</small></div></div>
        <button class="btn pri wide" data-act="endseason">Yeni Sezona Geç</button></div>`;
    } else {
      const m = KM.userMatch(S);
      const H = team(m.h), A = team(m.a);
      const home = m.h === S.user;
      const opp = home ? A : H;
      const oRow = table.find((r) => r.id === opp.id);
      const oPos = table.indexOf(oRow) + 1;
      next = `<div class="card next"><div class="lbl"><span>${S.week + 1}. hafta · ${home ? 'İç saha' : 'Deplasman'}</span><span>Rakip ${oPos}. sırada</span></div>
        <div class="vs"><div class="t">${badge(H, 54)}<b>${esc(H.name)}</b><small>${stars(KM.teamRating(S, H))}</small></div><div class="x">VS</div><div class="t">${badge(A, 54)}<b>${esc(A.name)}</b><small>${stars(KM.teamRating(S, A))}</small></div></div>
        <div class="btns"><button class="btn pri" data-act="play">Maça Çık</button><button class="btn" data-act="quick" title="Maçı izlemeden sonucu gör">Hızlı Sonuç</button></div>
        ${oRow.p ? `<p class="hint">${esc(opp.name)} son maçlar: ${formHtml(oRow.form)}</p>` : ''}</div>`;
    }
    const tired = t.xi.map((id) => S.players[id]).filter((p) => p && p.cond < 72);
    const out = t.xi.map((id) => S.players[id]).filter((p) => p && (p.ban > 0 || p.inj > 0));
    const warn = S.week < S.fixtures.length && (tired.length || out.length)
      ? `<div class="warn">${out.length ? `Cezalı ilk 11 oyuncusu: ${out.map((p) => esc(p.n)).join(', ')}. ` : ''}${tired.length ? `Yorgun oyuncular: ${tired.map((p) => esc(surname(p.n)) + ' %' + p.cond).join(', ')}.` : ''} <button class="btn sm" data-act="tab" data-tab="squad" style="margin-top:6px">Kadroya git</button></div>`
      : '';
    const i0 = Math.max(0, Math.min(table.length - 5, myPos - 3));
    const mini = table.slice(i0, i0 + 5);
    const news = S.news.slice(0, 6);
    return `${warn}${next}
      <div class="card"><h3>Lig durumu <small>${esc(S.leagueName)}</small></h3>
        <div class="stat3"><div><b>${myPos}.</b><span>Sıra</span></div><div><b>${me.pts}</b><span>Puan</span></div><div><b>${me.gf - me.ga > 0 ? '+' : ''}${me.gf - me.ga}</b><span>Averaj</span></div></div>
        ${me.form.length ? `<p class="hint" style="text-align:center">Form: ${formHtml(me.form)}</p>` : ''}
        <table style="margin-top:8px"><tbody>${mini.map((r) => `<tr class="${r.id === S.user ? 'me' : ''}"><td style="width:28px">${table.indexOf(r) + 1}</td><td class="l"><span class="tn">${badge(team(r.id), 20)}<span>${esc(team(r.id).name)}</span></span></td><td>${r.p}</td><td class="pts">${r.pts}</td></tr>`).join('')}</tbody></table>
        <button class="btn sm wide" style="margin-top:10px" data-act="tab" data-tab="league">Tüm tablo</button></div>
      <div class="card"><h3>Haberler</h3><div class="news">${news.map((n) => `<div class="${n.read ? '' : 'new'}"><b>${esc(n.title)} <span class="mute" style="font-weight:400">· ${n.wk}. hafta</span></b><p>${esc(n.body)}</p></div>`).join('') || '<div class="empty">Henüz haber yok.</div>'}</div></div>`;
  }

  // ----- Kadro -----
  function squadTab() {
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
    const seg = (key, labels) => `<div class="seg" role="group">${labels.map((l, i) => `<button class="${t.tac[key] === i ? 'on' : ''}" data-act="tac" data-k="${key}" data-v="${i}">${l}</button>`).join('')}</div>`;
    const xi = t.xi.map((id, i) => row(S.players[id], { slot: slots[i].p }));
    const bench = t.bench.map((id) => row(S.players[id], {}));
    for (let k = t.bench.length; k < 9; k++) bench.push(`<button class="pl ${sel && sel === 'empty' + k ? 'sel' : ''}" data-act="pick" data-id="empty${k}"><span class="num">–</span><span></span><span class="nm"><b class="mute">Boş yedek yeri</b></span><span></span><span></span></button>`);
    const res = KM.squad(S, t).filter((p) => !t.xi.includes(p.id) && !t.bench.includes(p.id)).sort((a, b) => KM.POS.indexOf(a.pos) - KM.POS.indexOf(b.pos) || b.ovr - a.ovr).map((p) => row(p, {}));
    return `<div class="card"><h3>Diziliş <small>Kadro gücü ${strength.toFixed(1)}</small></h3>
        <div class="chips" style="margin-bottom:10px">${Object.keys(KM.FORMATIONS).map((f) => `<button class="chip ${t.formation === f ? 'on' : ''}" data-act="formation" data-f="${f}">${f}</button>`).join('')}</div>
        <div class="mini"><div class="tokbar"><span>Rakip kale ↑</span></div>${toks}</div>
        <p class="hint">Değiştirmek için bir oyuncuya, sonra yerine geçecek oyuncuya dokun.</p>
        <button class="btn sm wide" style="margin-top:8px" data-act="autolineup">En iyi 11’i otomatik seç</button>
        <div class="tacrow"><label>Oyun anlayışı</label>${seg('men', MEN)}<label>Pres</label>${seg('press', PRESS)}<label>Pas stili</label>${seg('pass', PASS)}</div></div>
      <div class="card" style="padding:8px 10px"><div class="plist">
        <div class="grp"><span>İLK 11</span></div>${xi.join('')}
        <div class="grp"><span>YEDEKLER</span><span>${t.bench.length}/9</span></div>${bench.join('')}
        <div class="grp"><span>KADRO DIŞI</span><span>${res.length}</span></div>${res.join('') || '<div class="empty">Kadro dışı oyuncu yok.</div>'}
      </div></div>`;
  }

  function row(p, o) {
    const slot = o.slot;
    const tags = (p.ban > 0 ? '<span class="tag">Cezalı</span>' : '') + (p.inj > 0 ? '<span class="tag">Sakat</span>' : '');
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
      ${table.map((r, i) => `<tr class="${r.id === S.user ? 'me' : ''}"><td><span class="zone ${zone(i)}">${i + 1}</span></td><td class="l"><span class="tn">${badge(team(r.id), 20)}<span>${esc(team(r.id).name)}</span></span></td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td class="pts">${r.pts}</td></tr>`).join('')}
      </tbody></table><div class="legend"><span><b class="z1">■</b> Şampiyon</span><span><b class="z2">■</b> Şampiyonlar Ligi</span><span><b class="z3">■</b> Avrupa kupaları</span><span><b class="zr">■</b> Küme düşme hattı</span></div></div>`;
  }

  function fixturesView() {
    const n = S.fixtures.length;
    if (fxWeek == null) fxWeek = Math.min(S.week, n - 1);
    const wk = S.fixtures[fxWeek];
    return `<div class="card"><div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="fxw" data-d="-1" ${fxWeek <= 0 ? 'disabled' : ''} aria-label="Önceki hafta">‹</button><h3 class="grow" style="justify-content:center;margin:0">${fxWeek + 1}. hafta</h3><button class="btn sm" data-act="fxw" data-d="1" ${fxWeek >= n - 1 ? 'disabled' : ''} aria-label="Sonraki hafta">›</button></div>
      <div class="wkres">${wk.map((m) => {
        const me = m.h === S.user || m.a === S.user;
        const sc = m.hg == null ? '–' : `${m.hg} - ${m.ag}`;
        const gs = (m.ev || []).filter((e) => e.t === 'goal');
        const sc2 = gs.length ? `<small class="mute" style="grid-column:1/-1;text-align:center;font-size:12px">${gs.map((e) => `${esc(surname(e.n))} ${e.m}'`).join(', ')}</small>` : '';
        return `<div class="${me ? 'me' : ''}"><span>${esc(team(m.h).name)}</span><b>${sc}</b><span>${esc(team(m.a).name)}</span>${sc2}</div>`;
      }).join('')}</div></div>`;
  }

  function scorersView() {
    const ps = Object.values(S.players).filter((p) => p.s.g > 0 || p.s.a > 0).sort((a, b) => b.s.g - a.s.g || b.s.a - a.s.a).slice(0, 20);
    if (!ps.length) return '<div class="card empty">Sezon başladığında gol krallığı burada görünecek.</div>';
    return `<div class="card" style="padding:8px 6px"><table><thead><tr><th>#</th><th class="l">Oyuncu</th><th>Maç</th><th>Gol</th><th>Asist</th></tr></thead><tbody>${ps.map((p, i) => `<tr class="${p.tm === S.user ? 'me' : ''}"><td>${i + 1}</td><td class="l"><span class="tn">${badge(team(p.tm), 18)}<span>${esc(p.n)}</span></span></td><td>${p.s.app}</td><td class="pts">${p.s.g}</td><td>${p.s.a}</td></tr>`).join('')}</tbody></table></div>`;
  }

  // ----- Transfer -----
  function transferTab() {
    const segs = [['buy', 'Oyuncu al'], ['sell', 'Oyuncu sat']];
    const head = `<div class="seg" style="margin-bottom:12px">${segs.map(([k, l]) => `<button class="${sub.transfer === k ? 'on' : ''}" data-act="tsub" data-k="${k}">${l}</button>`).join('')}</div>`;
    const t = userT();
    if (sub.transfer === 'sell') {
      const ps = KM.squad(S, t).sort((a, b) => KM.POS.indexOf(a.pos) - KM.POS.indexOf(b.pos) || b.ovr - a.ovr);
      return head + `<div class="card" style="padding:8px 10px"><p class="hint" style="margin:4px 4px 8px">Bir oyuncuya dokun, kartından “Teklif topla” ile alıcı ara. Kadronda ${t.pl.length} oyuncu var.</p><div class="plist">${ps.map((p) => `<button class="pl" data-act="player" data-id="${p.id}"><span class="num">${p.num}</span>${pos(p.pos)}<span class="nm"><b>${esc(p.n)}</b><small>${p.age} yaş · Değer ${money(KM.value(p))}</small></span>${ovr(p.ovr)}<span class="info" aria-hidden="true">›</span></button>`).join('')}</div></div>`;
    }
    const posOpts = ['ALL', ...KM.POS];
    let list = Object.values(S.players).filter((p) => p.tm !== S.user);
    if (tf.pos !== 'ALL') list = list.filter((p) => p.pos === tf.pos);
    if (tf.q) {
      const q = tf.q.toLocaleLowerCase('tr');
      list = list.filter((p) => p.n.toLocaleLowerCase('tr').includes(q) || team(p.tm).name.toLocaleLowerCase('tr').includes(q));
    }
    if (tf.max) list = list.filter((p) => KM.askingPrice(S, p) <= t.budget);
    list.sort((a, b) => b.ovr - a.ovr || a.age - b.age);
    const total = list.length;
    list = list.slice(0, 60);
    return head + `<div class="card">
        <input class="search" id="tq" type="search" placeholder="Oyuncu veya takım ara" value="${esc(tf.q)}" style="width:100%" autocomplete="off">
        <div class="chips" style="margin-top:10px">${posOpts.map((p) => `<button class="chip ${tf.pos === p ? 'on' : ''}" data-act="tpos" data-p="${p}">${p === 'ALL' ? 'Tümü' : KM.POS_TR[p]}</button>`).join('')}</div>
        <label class="row" style="margin-top:10px;font-size:14px;color:var(--mute)"><input type="checkbox" id="tmax" ${tf.max ? 'checked' : ''} style="width:20px;height:20px"> Sadece bütçeme uyanlar (${money(t.budget)})</label></div>
      <div class="card" style="padding:8px 10px"><div class="plist">${list.map((p) => `<button class="pl" data-act="player" data-id="${p.id}"><span class="num">${badge(team(p.tm), 22)}</span>${pos(p.pos)}<span class="nm"><b>${esc(p.n)}</b><small>${p.age} yaş · ${esc(team(p.tm).short)}</small></span>${ovr(p.ovr)}<span class="price">${money(KM.askingPrice(S, p))}</span></button>`).join('') || '<div class="empty">Aramana uyan oyuncu yok.</div>'}</div>
      ${total > 60 ? `<p class="hint" style="text-align:center">${total} oyuncudan en güçlü 60’ı gösteriliyor. Aramayı daralt.</p>` : ''}</div>`;
  }

  function playerCard(id) {
    const p = S.players[id];
    if (!p) return;
    const a = KM.attrs(p);
    const own = p.tm === S.user;
    const t = team(p.tm);
    const keys = p.pos === 'GK' ? ['gk', 'pas', 'phy', 'pac'] : ['pac', 'sho', 'pas', 'dri', 'def', 'phy'];
    const avg = p.s.app ? (p.s.rt / p.s.app).toFixed(1) : '–';
    let acts = '';
    if (own) acts = `<button class="btn pri" data-act="sellask" data-id="${p.id}">Teklif topla</button><button class="btn" data-act="close">Kapat</button>`;
    else {
      const c = KM.canBuy(S, p);
      acts = `<button class="btn pri" data-act="buy" data-id="${p.id}" ${c.ok ? '' : 'disabled'}>Satın al · ${money(KM.askingPrice(S, p))}</button>${c.ok ? '' : `<p class="hint" style="margin:0;text-align:center">${esc(c.why)}</p>`}<button class="btn" data-act="close">Kapat</button>`;
    }
    const potTxt = own && p.age <= 24 ? (p.pot - p.ovr >= 8 ? 'Yüksek' : p.pot - p.ovr >= 3 ? 'Orta' : 'Sınırlı') : null;
    modal(`<div class="pcard"><div class="big ${ovrCls(p.ovr)}" style="background:${p.ovr >= 80 ? 'var(--acc)' : p.ovr >= 73 ? '#3fb57a' : p.ovr >= 66 ? '#d9a93a' : '#3a463f'}">${p.ovr}</div>
      <div><h2>${esc(p.n)}</h2><div class="row" style="flex-wrap:wrap;gap:6px">${pos(p.pos)}<span class="mute">${KM.POS_LONG[p.pos]} · ${p.age} yaş · #${p.num}</span></div><div class="row" style="margin-top:6px">${badge(t, 20)}<span>${esc(t.name)}</span></div></div></div>
      <div class="attrs">${keys.map((k) => `<div><span>${KM.ATTR_TR[k]}<b>${a[k]}</b></span>${bar(a[k], a[k] >= 80 ? 'var(--acc)' : a[k] >= 70 ? 'var(--win)' : a[k] >= 60 ? 'var(--draw)' : 'var(--loss)')}</div>`).join('')}</div>
      <div class="kv"><div><b>${money(KM.value(p))}</b><span>Değer</span></div><div><b>%${p.cond}</b><span>Kondisyon</span></div><div><b>${p.s.app}</b><span>Maç</span></div><div><b>${p.s.g}</b><span>Gol</span></div><div><b>${p.s.a}</b><span>Asist</span></div><div><b>${avg}</b><span>Ort. puan</span></div></div>
      ${potTxt ? `<p class="hint">Gelişim potansiyeli: <b>${potTxt}</b></p>` : ''}
      ${p.gen ? '<p class="hint">Kurgusal oyuncu (gerçek kadro bilgisi olmayan mevki için üretildi).</p>' : ''}
      <div class="acts">${acts}</div>`);
  }

  // ----- Kulüp -----
  function clubTab() {
    const t = userT();
    const hist = S.history.slice().reverse();
    return `<div class="card"><h3>${esc(t.name)}</h3>
        <div class="kv" style="margin-top:0"><div><b>${money(t.budget)}</b><span>Bütçe</span></div><div><b>${t.pl.length}</b><span>Oyuncu</span></div><div><b>${KM.teamRating(S, t).toFixed(1)}</b><span>Takım gücü</span></div></div>
        <p class="hint">Yönetimin bu sezonki hedefi: <b>${esc(KM.objectiveText(S.objective))}</b></p></div>
      <div class="card"><h3>Antrenman</h3>
        <div class="seg">${Object.entries(TRAIN).map(([k, l]) => `<button class="${S.training === k ? 'on' : ''}" data-act="train" data-k="${k}">${l}</button>`).join('')}</div>
        <p class="hint">Hafif: oyuncular daha hızlı dinlenir. Yoğun: genç oyuncular daha hızlı gelişir ama kondisyon daha yavaş toplanır.</p></div>
      <div class="card"><h3>Maç ayarları</h3>
        <label class="mute" style="font-size:13px">Varsayılan maç hızı</label>
        <div class="seg" style="margin:6px 0 12px">${[1, 2, 4].map((v) => `<button class="${S.settings.speed === v ? 'on' : ''}" data-act="setspeed" data-v="${v}">${v}x</button>`).join('')}</div>
        <label class="row" style="font-size:15px"><input type="checkbox" id="autosub" ${S.settings.autoSub ? 'checked' : ''} style="width:22px;height:22px"> Yorulan oyuncuları otomatik değiştir</label></div>
      <div class="card"><h3>Geçmiş sezonlar</h3>${hist.length ? `<table><thead><tr><th class="l">Sezon</th><th>Sıra</th><th class="l">Şampiyon</th><th>Hedef</th></tr></thead><tbody>${hist.map((h) => `<tr><td class="l">${h.season}/${String(h.season + 1).slice(2)}</td><td>${h.userPos}.</td><td class="l">${esc(team(h.champion).name)}</td><td>${h.met ? '<span style="color:var(--win)">Başarılı</span>' : '<span style="color:var(--loss)">Olmadı</span>'}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">İlk sezonun devam ediyor.</div>'}</div>
      <div class="card"><h3>Oyun hakkında</h3><p class="hint" style="margin-top:0">Takım ve oyuncu bilgileri 2025-26 sezonu kadrolarına dayanır; eksik ya da güncel olmayan isimler olabilir. Kadrosu bilinmeyen mevkiler kurgusal oyuncularla tamamlanmıştır. Güç puanları tahminidir. Kulüp logoları yerine renkli armalar kullanılır.</p>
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
    const m = new KM.Match(KM.matchSide(S, team(fx.h)), KM.matchSide(S, team(fx.a)), { userSide: us, autoSub: S.settings.autoSub });
    live = { m, fx, us, speed: S.settings.speed, paused: false, acc: 0, last: 0, raf: 0, feedN: -1, done: false };
    renderMatch();
  }

  function quickMatch() {
    const { fx, us } = prepareWeek();
    const m = new KM.Match(KM.matchSide(S, team(fx.h)), KM.matchSide(S, team(fx.a)), { userSide: us, autoSub: true });
    m.runToEnd();
    live = { m, fx, us, speed: 1, paused: true, acc: 0, last: 0, raf: 0, feedN: -1, done: true, quick: true };
    fullTime();
  }

  function renderMatch() {
    const L = live, m = L.m;
    const [h, a] = m.sides;
    const H = team(h.id), A = team(a.id);
    app.innerHTML = `<section class="match">
      <div class="sb"><div class="tm">${badge(H, 26)}<span>${esc(H.short)}</span></div><div class="sc"><b id="score">0 - 0</b><span id="clock">1'</span></div><div class="tm r"><span>${esc(A.short)}</span>${badge(A, 26)}</div></div>
      <div class="pitchwrap"><canvas id="pitch"></canvas><div class="carrier" id="carrier"></div></div>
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

  function loop(ts) {
    const L = live;
    if (!L || !L.rd) return;
    const dt = Math.min(0.1, (ts - (L.last || ts)) / 1000);
    L.last = ts;
    if (!L.paused && !L.m.over) {
      L.acc += dt * L.speed;
      let n = 0;
      while (L.acc >= KM.DT && n < 400) { L.m.step(); L.acc -= KM.DT; n++; if (L.m.over) break; }
    }
    L.rd.draw(L.m.over || L.paused ? 1 : Math.min(1, L.acc / KM.DT));
    hud();
    if (L.m.over && !L.done) { L.done = true; setTimeout(fullTime, 1200); }
    L.raf = requestAnimationFrame(loop);
  }

  function hud() {
    const m = live.m;
    const sc = document.getElementById('score');
    if (!sc) return;
    sc.textContent = `${m.sides[0].goals} - ${m.sides[1].goals}`;
    document.getElementById('clock').textContent = m.over ? 'MS' : m.half === 2 && m.minute() <= 46 && m.pause > 0 && m.htPause ? 'İY' : m.minute() + "'";
    const own = m.ball.owner;
    document.getElementById('carrier').textContent = own ? `${own.num} · ${own.name}` : '';
    document.getElementById('carrier').style.visibility = own ? 'visible' : 'hidden';
    const pb = document.getElementById('mpause');
    pb.textContent = live.paused ? '▶' : '❚❚';
    pb.classList.toggle('on', live.paused);
    if (m.feed.length !== live.feedN) {
      live.feedN = m.feed.length;
      const f = m.feed.slice(-20).reverse();
      document.getElementById('feed').innerHTML = f.map((x) => `<div class="${x.kind}"><b>${x.min}'</b>${esc(x.text)}</div>`).join('') || '<div class="mute">Maç başlıyor…</div>';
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
    const L = live, s = L.m.sides[L.us];
    L.paused = true;
    const seg = (key, labels) => `<div class="seg">${labels.map((l, i) => `<button class="${s.tac[key] === i ? 'on' : ''}" data-act="mtacset" data-k="${key}" data-v="${i}">${l}</button>`).join('')}</div>`;
    modal(`<h2>Taktik</h2><p class="mute" style="margin:0 0 10px">${s.short} ${s.goals} - ${L.m.opp(s).goals} ${esc(L.m.opp(s).short)} · ${L.m.minute()}. dakika</p>
      <div class="chips">${Object.keys(KM.FORMATIONS).map((f) => `<button class="chip ${s.formation === f ? 'on' : ''}" data-act="mform" data-f="${f}">${f}</button>`).join('')}</div>
      <div class="tacrow"><label>Oyun anlayışı</label>${seg('men', MEN)}<label>Pres</label>${seg('press', PRESS)}<label>Pas stili</label>${seg('pass', PASS)}</div>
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
        const m = new KM.Match(KM.matchSide(S, team(f.h)), KM.matchSide(S, team(f.a)), {});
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
    KM.addNews(S, `${head}: ${us.short} ${us.goals}-${them.goals} ${them.short}`, `${them.name} karşısında ${us.goals}-${them.goals}.${best ? ` Takımın en iyisi ${best.name} (${best.rating}).` : ''}`);
    const reds = res.players.filter((p) => p.side === L.us && p.red);
    for (const p of reds) KM.addNews(S, 'Ceza', `${p.name} kırmızı kart gördüğü için bir sonraki maçta forma giyemeyecek.`);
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

  // ---------- olaylar ----------
  const H = {
    title,
    new: () => pickTeam(),
    continue: () => { S = KM.load(); if (!S) return title(); tab = 'home'; hub(); },
    choose: (d) => {
      const name = (document.getElementById('mname').value || '').trim() || 'Hoca';
      S = KM.newGame(d.id, name);
      save();
      tab = 'home';
      hub();
    },
    tab: (d) => { tab = d.tab; sel = null; hub(); window.scrollTo(0, 0); },
    play: startMatch,
    quick: quickMatch,
    endseason: seasonEnd,
    pick: (d) => pickPlayer(d.id),
    player: (d, e) => { e.stopPropagation(); playerCard(d.id); },
    formation: (d) => { const t = userT(); t.formation = d.f; KM.autoLineup(S, t); sel = null; save(); hub(); },
    autolineup: () => { KM.autoLineup(S, userT()); sel = null; save(); hub(); toast('En iyi 11 seçildi (kondisyon dikkate alındı).'); },
    tac: (d) => { userT().tac[d.k] = +d.v; save(); hub(); },
    lsub: (d) => { sub.league = d.k; hub(); },
    fxw: (d) => { fxWeek = Math.max(0, Math.min(S.fixtures.length - 1, fxWeek + +d.d)); hub(); },
    tsub: (d) => { sub.transfer = d.k; hub(); },
    tpos: (d) => { tf.pos = d.p; hub(); },
    buy: (d) => {
      const p = S.players[d.id];
      const price = KM.askingPrice(S, p);
      confirmBox('Transferi onayla', `${p.n} için ${money(price)} ödenecek. Kalan bütçe: ${money(userT().budget - price)}.`, 'Satın al', () => {
        const r = KM.buy(S, d.id);
        closeModal();
        if (r.ok) { save(); hub(); toast(`${p.n} artık senin oyuncun!`); } else toast(r.why);
      });
    },
    sellask: (d) => {
      const p = S.players[d.id];
      const o = KM.sellOffer(S, d.id);
      save();
      if (!o.ok) { toast(o.why); return; }
      const b = team(o.buyer);
      modal(`<h2>Teklif geldi</h2><div class="row" style="margin:8px 0 12px">${badge(b, 40)}<div><b>${esc(b.name)}</b><div class="mute">${esc(p.n)} için ${money(o.amount)} teklif ediyor.</div></div></div>
        <p class="hint">Oyuncunun piyasa değeri: ${money(KM.value(p))}</p>
        <div class="acts two"><button class="btn" data-act="close">Reddet</button><button class="btn pri" data-act="sellok" data-id="${p.id}" data-b="${o.buyer}" data-a="${o.amount}">Kabul et</button></div>`);
    },
    sellok: (d) => {
      const r = KM.sell(S, d.id, d.b, +d.a);
      closeModal();
      if (r.ok) { save(); hub(); toast('Satış tamamlandı.'); } else toast(r.why);
    },
    train: (d) => { S.training = d.k; save(); hub(); },
    setspeed: (d) => { S.settings.speed = +d.v; save(); hub(); },
    reset: () => confirmBox('Yeni kariyer', 'Mevcut kariyerin silinecek. Emin misin?', 'Sil ve baştan başla', () => { KM.wipe(); S = null; closeModal(); pickTeam(); }, true),
    close: () => { closeModal(); if (live && !live.m.over && !live.quick) live.paused = false; },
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
    mtacset: (d) => { live.m.sides[live.us].tac[d.k] = +d.v; userT().tac[d.k] = +d.v; save(); tacModal(); },
    mform: (d) => { live.m.setFormation(live.us, d.f); tacModal(); },
    mresume: () => { closeModal(); live.paused = false; },
    finishweek: finishWeek,
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) {
      if (e.target === modalEl && !(live && live.m.over)) H.close();
      return;
    }
    const f = H[el.dataset.act];
    if (f) f(el.dataset, e);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalEl.hidden && !(live && live.m.over)) H.close();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('div[data-act]')) { e.preventDefault(); e.target.click(); }
  });
  document.addEventListener('input', (e) => {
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
  });
  let rt = 0;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (live && live.rd) live.rd.resize();
      if (demo && demo.rd) demo.rd.resize();
    }, 120);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && live && !live.m.over) live.paused = true; });

  // ---------- başlangıç ----------
  const hot = globalThis.claude && globalThis.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => (S ? { save: S, tab } : {}));
  function start(data) {
    if (data && data.save && !KM.load()) { S = data.save; tab = data.tab || 'home'; return hub(); }
    title();
  }
  if (hot && hot.ready) hot.ready(start);
  else start(hot && hot.data);
  KM.ui = { get state() { return S; } };
})();
