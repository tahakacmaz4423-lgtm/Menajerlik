/* Kulüp Menajeri 26 — 2D maç motoru
 * Ekrandan bağımsızdır: hem canlı izlenen maçta hem de arka planda hızlı simülasyonda kullanılır.
 * Saha: x 0..68 (en), y 0..105 (boy), metre. Ev sahibi y=0 yönüne, deplasman y=105 yönüne hücum eder.
 */
(function () {
  const KM = (globalThis.KM = globalThis.KM || {});
  const W = 68, L = 105, HW = W / 2, GW = 7.32, DT = 0.05;
  const BOX_D = 16.5, BOX_HW = 20.16;
  const hyp = (x, y) => Math.sqrt(x * x + y * y);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ATT = { ST: 1, LW: 1, RW: 1, AM: 1 };
  // ceza sahasına dolma eğilimi (rol)
  const CRASH = { cf: 1, tm: 1, af: 1, pf: 0.9, f9: 0.4, ss: 1, am: 0.5, iw: 0.8, w: 0.5, dw: 0.2, b2b: 0.65, cm: 0.35, pm: 0.2, wb: 0.2 };

  class Match {
    constructor(home, away, o = {}) {
      this.r = o.rng || Math.random;
      this.PS = o.length || 420;
      this.spread = o.spread || 0.55; // güç farklarının etkisi // fiziksel süre (sn) — 90 dakikaya karşılık gelir
      this.t = 0;
      this.half = 1;
      this.over = false;
      this.events = [];
      this.feed = [];
      this.narrate = !!o.narrate; this.pbp = []; this.marks = []; this.narT = -9; this.nk = 0;
      this.pause = 0;
      this.celebrate = false;
      this.forced = null;
      this.setPiece = null;
      this.flash = null;
      this.userSide = o.userSide ?? -1;
      this.ball = { x: HW, y: L / 2, vx: 0, vy: 0, k: 0.9, owner: null, air: 0, airT: 0, airDur: 0, h: 0, last: null, lastSide: 0, pass: null, shot: null, cross: false };
      this.sides = [this.mkSide(home, 0), this.mkSide(away, 1)];
      this.sides.forEach((s) => (s.auto = s.i !== this.userSide || !!o.autoSub));
      this.subChecks = [62, 72, 81];
      this.adaptAt = 55;
      this.kickoff(0, 1.5);
    }

    // ---------- kurulum ----------
    mkSide(d, i) {
      const s = {
        i, dir: i === 0 ? -1 : 1, id: d.id, name: d.name, short: d.short, c1: d.c1, c2: d.c2,
        formation: d.formation, tac: KM.normTac(d.tactic), coh: clamp(d.coh ?? (d.fam != null ? d.fam / 100 : 0.85), 0.3, 1),
        goals: 0, subsLeft: 5, pl: [], bench: [], off: [], wonT: -99, lostT: -99, inF: false, cntT: -99,
        st: { shots: 0, on: 0, poss: 0, corners: 0, fouls: 0, yel: 0, red: 0, passes: 0, passOk: 0, xg: 0, crs: 0, crsOk: 0, thr: 0, thrOk: 0, lng: 0, lngOk: 0, zl: 0, zc: 0, zr: 0, hiW: 0, offs: 0, cnt: 0, tkW: 0 },
      };
      s.base = { ...s.tac };
      const slots = KM.FORMATIONS[d.formation];
      d.xi.forEach((p, k) => {
        const pl = this.mkPl(p, s);
        this.setSlot(pl, slots[k], d.roles && d.roles[k]);
        pl.played = true;
        s.pl.push(pl);
      });
      s.bench = d.bench.map((p) => this.mkPl(p, s));
      return s;
    }
    mkPl(p, s) {
      const e = p.cond ?? 100;
      const a = Object.assign({}, p.attrs), ex = p.ex || {};
      const fb = { crs: a.pas, hea: a.phy, jmp: a.phy, vis: a.pas, lsh: a.sho, sta: a.phy, agg: a.def, wrk: a.phy, str: a.phy, acc: a.pac };
      for (const k in fb) a[k] = ex[k] ?? fb[k];
      return {
        id: p.id, name: p.name, num: p.num, pos: p.pos, ovr: p.ovr, a, side: s.i, s, rk: null, rp: {},
        x: HW, y: L / 2, vx: 0, vy: 0, tx: HW, ty: L / 2, urg: 0.8, energy: e, startE: e,
        pen: 0, role: p.pos, sx: 0.5, sd: 0.5, cool: 0, prot: 0, runT: 2 + this.r() * 4, run: 0, rd: 0, rxn: 0.5,
        assistFrom: null, played: false, yel: 0, red: false, decT: 0, act: null, spX: null, spY: null,
        g: 0, as: 0, sh: 0, on: 0, pa: 0, paOk: 0, tk: 0, tkOk: 0, lost: 0, sv: 0, inMin: 0, outMin: null,
      };
    }
    setSlot(pl, slot, rk) {
      pl.role = slot.p; pl.sx = slot.x; pl.sd = slot.d;
      pl.pen = KM.posPenalty(pl.pos, slot.p);
      pl.rk = rk && KM.ROLES[rk] && KM.ROLES[rk].pos.includes(slot.p) ? rk : KM.defRole(slot.p);
      pl.rp = KM.roleP(pl.rk);
    }
    // ofsayt çizgisi: s takımının hücum yönünde, rakibin son oyuncusu (kaleci hariç), top ve orta saha
    offLine(s) {
      let ld = 0;
      for (const e of this.opp(s).pl) { if (e.role === 'GK') continue; const dd = this.dep(s, e.y); if (dd > ld) ld = dd; }
      return Math.max(ld, this.dep(s, this.ball.y), 0.5);
    }

    // ---------- yardımcılar ----------
    q(p, k) {
      let v = p.a[k];
      v -= p.pen * 0.8;
      v *= 0.8 + 0.2 * p.energy / 100;
      if (p.side === 0) v += 1.5; // iç saha avantajı
      return clamp(0.6 + ((v - 35) / 60 - 0.6) * this.spread, 0, 1.15);
    }
    maxSpd(p) { return (5.0 + 3.4 * this.q(p, 'pac')) * (0.85 + 0.15 * p.energy / 100) * (p.slowT > this.t ? 0.72 : 1); }
    wx(s, xn) { return s.dir < 0 ? xn * W : (1 - xn) * W; }
    wy(s, d) { return s.dir < 0 ? L * (1 - d) : L * d; }
    dep(s, y) { return s.dir < 0 ? 1 - y / L : y / L; }
    goalY(s) { return s.dir < 0 ? 0 : L; }
    ownY(s) { return s.dir < 0 ? L : 0; }
    opp(s) { return this.sides[1 - s.i]; }
    minute() { return Math.min(90, Math.floor((this.t / this.PS) * 90) + 1); }
    gauss() { return (this.r() + this.r() + this.r() - 1.5) / 0.5; }
    gk(s) { return s.pl.find((p) => p.role === 'GK'); }
    inOwnBox(s, x, y) {
      const oy = this.ownY(s);
      return Math.abs(x - HW) < BOX_HW && Math.abs(y - oy) < BOX_D;
    }
    segT(ax, ay, bx, by, px, py) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
      return { t, d: hyp(px - (ax + dx * t), py - (ay + dy * t)) };
    }
    goalAngle(x, y, gy) {
      const ax = HW - GW / 2 - x, bx = HW + GW / 2 - x, dy = gy - y;
      const c = (ax * bx + dy * dy) / (hyp(ax, dy) * hyp(bx, dy) || 1);
      return Math.acos(clamp(c, -1, 1));
    }
    pressure(p) {
      let m = 99;
      for (const e of this.opp(p.s).pl) { const d = hyp(e.x - p.x, e.y - p.y); if (d < m) m = d; }
      return clamp(1 - (m - 1) / 5, 0, 1);
    }
    threat(s, x, y) {
      const dp = this.dep(s, y);
      const dG = hyp(HW - x, this.goalY(s) - y);
      let t = dp * dp * 0.8 + Math.max(0, (22 - dG) / 22) * 0.45;
      const c = 1 - Math.abs(x - HW) / HW;
      return t * (dp < 0.82 ? 0.92 + 0.08 * c : 0.75 + 0.25 * c);
    }
    xg(d, ang, press, sq) {
      const af = clamp(ang / 0.55, 0.15, 1.1);
      return clamp((0.9 * Math.exp(-d / 8) + 0.02) * af * (0.7 + 0.6 * sq) * (1 - 0.25 * press), 0.004, 0.7);
    }
    // şutçu ile kale arasındaki savunmacılar pozisyonun kalitesini düşürür
    crowd(p) {
      const s = p.s, gy = this.goalY(s);
      const gx = HW - p.x, gyy = gy - p.y, gl = hyp(gx, gyy) || 1;
      const half = Math.atan2(GW / 2, gl) + 0.12;
      let n = 0, box = 0;
      for (const e of this.opp(s).pl) {
        if (e.role === 'GK') continue;
        if (Math.abs(e.x - HW) < 20 && Math.abs(gy - e.y) < 19) box++; // ceza sahası önündeki kalabalık
        const ex = e.x - p.x, ey = e.y - p.y, el = hyp(ex, ey);
        if (el > gl || el < 0.5) continue;
        const c = (ex * gx + ey * gyy) / (el * gl);
        if (Math.acos(clamp(c, -1, 1)) < half) n++;
      }
      return clamp(1 - 0.1 * n, 0.55, 1) * clamp(1.12 - 0.04 * box, 0.78, 1.08);
    }
    say(text, kind, side) {
      this.feed.push({ min: this.minute(), t: this.t, text, kind: kind || 'info', side: side ?? -1 });
      if (this.feed.length > 80) this.feed.shift();
    }

    // ---------- canlı anlatım (yalnızca izlenen maçta; rastgele sayı tüketmez) ----------
    nar(text, pri, side) {
      if (!this.narrate) return;
      if (this.t - this.narT < (pri ? 0.9 : 3)) return;
      this.narT = this.t;
      this.pbp.push({ t: this.t, min: this.minute(), text, side: side ?? -1 });
      if (this.pbp.length > 80) this.pbp.shift();
    }
    pick(a) { this.nk = (this.nk + 1) % 9973; return a[this.nk % a.length]; }
    // önemli an: arayüz bu aralığı 2D olarak oynatır
    mark(kind, from, to) {
      if (!this.narrate) return;
      this.marks.push({ kind, from: Math.max(0, from), to, t: this.t });
    }
    buildFrom(s) { return Math.min(this.t - 3.5, Math.max(s.wonT - 0.6, this.t - 8)); }
    narPass(p, tgt, kind, d) {
      const s = p.s, a = KM.short(p.name), b = tgt ? KM.short(tgt.name) : '';
      const dp = this.dep(s, p.y), dt = tgt ? this.dep(s, tgt.y) : dp;
      if (kind === 'thru') {
        this.nar(this.pick([`${a} savunmanın arkasına ara pası attı, ${b} koşuda!`, `${a} boşluğu gördü, ${b} için derin pas.`, `${a} çizgiyi delen pası ${KM.ek(b, 'e')} gönderdi.`]), 1, s.i);
        if (tgt && dt > 0.8) this.mark('danger', this.buildFrom(s), this.t + 3.2);
      } else if (kind === 'cross') {
        this.nar(this.pick([`${a} ceza sahasına ortaladı...`, `${a} içeri yolladı, ceza sahasında kalabalık var.`, `${a} ortasını yapıyor...`]), 1, s.i);
      } else if (!tgt) {
        this.nar(this.pick([`${a} topu uzaklaştırdı.`, `${a} riske girmeden topu uzağa gönderdi.`]), 0, s.i);
      } else if (Math.abs(tgt.x - p.x) > 30) {
        this.nar(this.pick([`${a} oyunu ${KM.ek(b, 'in')} kanadına çevirdi.`, `${a} uzun diyagonalle ${KM.ek(b, 'i')} buldu.`]), 0, s.i);
      } else if (d > 28) {
        this.nar(this.pick([`${a} uzun topla ${KM.ek(b, 'i')} aradı.`, `${a} direkt oynadı, hedef ${b}.`]), 0, s.i);
      } else if (dt < dp - 0.06) {
        this.nar(this.pick([`${a} topu geriye, ${KM.ek(b, 'e')} verdi; ${s.name} yeniden kuruyor.`, `${a} geri pasla oyunu rahatlattı.`]), 0, s.i);
      } else if (dp < 0.38) {
        this.nar(this.pick([`${s.name} oyunu geriden kuruyor, top ${KM.ek(b, 'de')}.`, `${a} kısa pasla ${KM.ek(b, 'i')} buldu.`, `${s.name} sabırla paslaşıyor.`]), 0, s.i);
      } else if (dp < 0.62) {
        this.nar(this.pick([`${a} orta sahada ${b} ile paslaştı.`, `Top ${KM.ek(b, 'de')}, ${s.name} ileriye bakıyor.`, `${a} pasını ${KM.ek(b, 'e')} aktardı.`]), 0, s.i);
      } else {
        this.nar(this.pick([`${a} ceza sahası önünde ${KM.ek(b, 'i')} buldu.`, `${s.name} rakip yarı sahaya yerleşti, top ${KM.ek(b, 'de')}.`, `${b} topla buluştu, savunma sıkışıyor.`]), 0, s.i);
      }
    }

    // ---------- duran toplar ----------
    kickoff(si, pt) {
      const b = this.ball;
      Object.assign(b, { x: HW, y: L / 2, vx: 0, vy: 0, owner: null, air: 0, h: 0, pass: null, shot: null, cross: false });
      for (const s of this.sides)
        for (const p of s.pl) {
          const d = p.role === 'GK' ? 0.03 : Math.min(0.45, p.sd * 0.62);
          p.x = this.wx(s, p.sx); p.y = this.wy(s, d); p.vx = p.vy = 0; p.run = 0; p.assistFrom = null; p.cool = 0; p.act = null;
        }
      const s = this.sides[si];
      const fw = s.pl.filter((p) => p.role !== 'GK').sort((a, b) => b.sd - a.sd);
      const k = fw[0], k2 = fw[1];
      k.x = HW; k.y = L / 2 - s.dir * 0.6;
      if (k2) { k2.x = HW + 4; k2.y = L / 2 - s.dir * 2; }
      this.setPiece = null;
      this.setOwner(k, true);
      this.forced = 'pass';
      this.rsType = 'kick';
      this.pause = pt;
    }

    setRestart(type, si, x, y, taker) {
      const s = this.sides[si], o = this.opp(s), b = this.ball;
      const out = s.pl.filter((p) => p.role !== 'GK');
      this.rsType = type;
      if (type === 'fk' && !taker) taker = out.reduce((m, p) => (hyp(p.x - x, p.y - y) < hyp(m.x - x, m.y - y) ? p : m), out[0]);
      if (type === 'goalkick') {
        taker = this.gk(s) || out[0];
        x = HW + (this.r() * 2 - 1) * 5; y = this.ownY(s) + s.dir * 5.5;
      } else if (type === 'corner') {
        s.st.corners++;
        x = x < HW ? 0.4 : W - 0.4; y = this.goalY(s) - s.dir * 0.4;
        taker = out.filter((p) => p.role !== 'CB' && p.role !== 'ST').sort((a, b) => b.a.pas - a.a.pas)[0] || out[0];
        this.say(`${s.name} korner kullanacak.`, 'corner', si);
      } else if (type === 'throw') {
        taker = out.reduce((m, p) => (hyp(p.x - x, p.y - y) < hyp(m.x - x, m.y - y) ? p : m), out[0]);
      } else if (type === 'pen') {
        taker = out.slice().sort((a, b) => b.a.sho - a.a.sho)[0];
        x = HW; y = this.goalY(s) - s.dir * 11;
        this.say(`Penaltı! ${s.name} lehine.`, 'pen', si);
      }
      Object.assign(b, { x, y, vx: 0, vy: 0, air: 0, h: 0, shot: null, pass: null, cross: false });
      taker.x = x; taker.y = y; taker.vx = taker.vy = 0;
      this.setOwner(taker, true);
      taker.prot = type === 'fk' ? 1.2 : 0.6;
      this.forced = type === 'pen' ? 'pen' : type === 'corner' ? 'cross' : type === 'fk' ? 'fk' : 'pass';
      this.pause = type === 'pen' ? 2.2 : type === 'corner' ? 2.0 : type === 'goalkick' ? 1.5 : 1.0;
      this.setPiece = null;
      // rakipleri uzaklaştır
      const minD = type === 'throw' ? 4 : 9.15;
      if (type !== 'pen')
        for (const e of o.pl) {
          const d = hyp(e.x - x, e.y - y);
          if (d < minD && e.role !== 'GK') {
            const ux = d > 0.1 ? (e.x - x) / d : 0, uy = d > 0.1 ? (e.y - y) / d : 1;
            e.x = clamp(x + ux * minD, 0.5, W - 0.5); e.y = clamp(y + uy * minD, 0.5, L - 0.5);
          }
        }
      if (type === 'corner') this.planCorner(s, taker);
      if (type === 'pen') this.planPen(s, taker);
      if (this.narrate) {
        const a = KM.short(taker.name);
        if (type === 'corner') this.mark('corner', this.t, this.t + 6);
        else if (type === 'pen') this.mark('pen', this.t, this.t + 4.6);
        else if (type === 'fk') {
          const dG = hyp(HW - x, this.goalY(s) - y);
          if (dG < 30 && Math.abs(x - HW) < 20) { this.mark('fk', this.t, this.t + 4.5); this.nar(`Tehlikeli bölgede serbest vuruş, topun başında ${a}.`, 1, si); }
          else this.nar(`${s.name} serbest vuruş kullanacak.`, 0, si);
        } else if (type === 'throw') this.nar(this.pick([`Taç atışı ${s.name} lehine.`, `${a} taç atışını kullanacak.`]), 0, si);
        else if (type === 'goalkick') this.nar(`Kale vuruşu, ${a} oyunu başlatacak.`, 0, si);
      }
    }

    planCorner(s, taker) {
      const o = this.opp(s), gy = this.goalY(s), back = -s.dir; // back: sahaya doğru yön
      const aer = (p) => (p.a.hea || p.a.phy) + (p.role === 'CB' ? 10 : p.role === 'ST' ? 3 : 0); // kornerde stoperler de ceza sahasına gelir
      const att = s.pl.filter((p) => p !== taker && p.role !== 'GK').sort((a, b) => aer(b) - aer(a));
      const spots = [[HW - 4, 6], [HW + 3, 7], [HW, 11], [HW - 6, 10], [HW + 7, 12], [HW - 1, 17], [HW + 10, 20]];
      att.forEach((p, i) => {
        if (i < spots.length) { p.spX = spots[i][0] + (this.r() - 0.5) * 2; p.spY = gy + back * spots[i][1]; }
        else { p.spX = this.wx(s, p.sx); p.spY = this.wy(s, 0.55); }
      });
      const def = o.pl.filter((p) => p.role !== 'GK');
      def.forEach((p, i) => {
        if (i < 6 && att[i]) { const a = att[i]; p.spX = a.spX + (this.r() - 0.5); p.spY = a.spY - back * 1.0; }
        else if (i < 9) { p.spX = HW + (i - 7) * 5; p.spY = gy + back * 5.5; }
        else { p.spX = this.wx(o, 0.5); p.spY = this.wy(o, 0.45); }
      });
      const k = this.gk(o);
      if (k) { k.spX = HW; k.spY = gy + back * 0.8; }
      this.setPiece = { type: 'corner', side: s.i, until: this.t + 6 };
    }
    planPen(s, taker) {
      const o = this.opp(s), gy = this.goalY(s), back = -s.dir;
      let i = 0;
      for (const side of this.sides)
        for (const p of side.pl) {
          if (p === taker) continue;
          if (p.role === 'GK' && side === o) { p.spX = HW; p.spY = gy + back * 0.3; continue; }
          if (p.role === 'GK') { p.spX = HW; p.spY = this.ownY(side) + side.dir * 2; continue; }
          p.spX = HW + ((i % 9) - 4) * 3.2; p.spY = gy + back * (19 + (i % 2) * 2); i++;
        }
      this.setPiece = { type: 'pen', side: s.i, until: this.t + 4 };
    }

    // ---------- top sahipliği ----------
    setOwner(p, quiet) {
      const b = this.ball;
      if (b.pass && !quiet && b.pass.off && b.pass.to === p) return this.offside(p);
      let alone = false; // ara pasıyla savunmanın arkasına sarktı
      if (b.pass) {
        const ps = b.pass;
        if (ps.side === p.side && ps.from !== p) {
          ps.from.paOk++; ps.from.s.st.passOk++; p.assistFrom = ps.from;
          const st = ps.from.s.st;
          if (ps.kind === 'thru') { st.thrOk++; if (this.dep(p.s, p.y) > this.offLine(p.s) - 0.01) alone = true; }
          else if (ps.kind === 'cross') st.crsOk++;
          else if (ps.d > 28) st.lngOk++;
        }
        else {
          if (ps.side !== p.side) ps.from.lost++;
          p.assistFrom = null;
          // savunmacı ceza sahası çevresinde araya girer: top çoğu zaman kornere sekiyor
          if (!quiet && ps.side !== p.side && p.role !== 'GK' && this.dep(p.s, p.y) < 0.2) {
            const cc = ps.kind === 'cross' ? 0.5 : b.air ? 0.38 : 0.2;
            if (this.r() < cc) { b.pass = null; this.say(`${p.name} topu kornere gönderdi.`, 'info', p.side); this.setRestart('corner', ps.side, b.x, b.y); return; }
          }
        }
      } else p.assistFrom = null;
      if (!quiet && b.lastSide !== p.side) {
        for (const m of this.sides[b.lastSide].pl) m.assistFrom = null;
        const s = p.s;
        s.wonT = this.t; s.wonDp = this.dep(s, p.y); this.opp(s).lostT = this.t;
        if (this.narrate) { const a = KM.short(p.name); this.nar(s.wonDp > 0.55 ? this.pick([`${a} topu rakip yarı sahada kaptı!`, `Baskı işe yaradı, ${a} topu kazandı.`]) : p.role === 'GK' ? `${a} topu kontrol etti.` : this.pick([`${a} araya girdi, top ${KM.ek(s.name, 'de')}.`, `${a} topu kazandı.`, `Top el değiştirdi, ${a} kaptı.`]), s.wonDp > 0.55, s.i); }
        if (s.wonDp >= 0.5) s.st.hiW++;
      }
      b.owner = p; b.pass = null; b.air = 0; b.h = 0; b.vx = b.vy = 0; b.shot = null; b.cross = false;
      b.last = p; b.lastSide = p.side;
      const T = p.s.tac;
      p.decT = (0.2 + this.r() * 0.3) * [1.08, 1, 0.85][T.tempo] * (T.counter && this.t - p.s.wonT < 5 ? 0.7 : 1) + (0.85 - p.s.coh) * 0.15;
      if (p.decT < 0.08) p.decT = 0.08;
      p.act = null; p.prot = 0.35;
      if (alone) { p.prot = 1.2; p.decT = 0.12; }
      if (!quiet) this.setPiece = null;
    }

    offside(p) {
      const s = p.s;
      s.st.offs++;
      this.say(`${p.name} ofsaytta.`, 'info', s.i);
      this.setRestart('fk', 1 - s.i, clamp(p.x, 1, W - 1), clamp(p.y, 1, L - 1));
    }

    // ---------- pas / şut ----------
    doPass(p, tgt, ptx, pty, air, cross, kind) {
      const b = this.ball, s = p.s;
      const d = hyp(ptx - p.x, pty - p.y);
      const pq = kind === 'cross' ? this.q(p, 'crs') : kind === 'thru' ? (this.q(p, 'pas') + this.q(p, 'vis')) / 2 : this.q(p, 'pas');
      const press = this.pressure(p);
      const off = !!tgt && !this.noOff && this.dep(s, tgt.y) > this.offLine(s) + 0.008;
      const err = d * (0.11 - 0.08 * pq) * (1 + press * 0.6) * (air ? 1.2 : 1) * (1 + (0.85 - s.coh) * 0.5) * (kind ? 1 : [0.85, 1, 1][s.tac.pass]) * [0.95, 1, 1.15][s.tac.tempo];
      const ang = this.r() * Math.PI * 2, e = Math.abs(this.gauss()) * err * 0.8;
      const ex = clamp(ptx + Math.cos(ang) * e, -2, W + 2), ey = clamp(pty + Math.sin(ang) * e, -2, L + 2);
      const dd = Math.max(1, hyp(ex - p.x, ey - p.y));
      const ux = (ex - p.x) / dd, uy = (ey - p.y) / dd;
      let v0, k;
      if (air) { k = 0.5; v0 = dd * k + 6; b.air = 1; b.airT = 0; b.airDur = Math.log(v0 / 6) / k; }
      else { k = 1.0; v0 = dd * k + 6; b.air = 0; }
      b.owner = null; b.k = k; b.vx = ux * v0; b.vy = uy * v0; b.x = p.x + ux * 0.6; b.y = p.y + uy * 0.6;
      b.pass = { from: p, to: tgt, side: p.side, tx: ex, ty: ey, fx: p.x, fy: p.y, kind, off, d };
      b.cross = !!cross; b.last = p; b.lastSide = p.side; b.shot = null;
      p.pa++; s.st.passes++;
      if (kind === 'thru') {
        s.st.thr++;
        // savunma arkasına atılan top: savunmacılar dönmek zorunda (yüksek hatta daha uzun)
        const o = this.opp(s);
        for (const e of o.pl) if (KM.POS_GROUP[e.role] === 'D' && this.dep(s, e.y) > this.dep(s, tgt.y) - 0.04) e.slowT = this.t + 0.35 + 0.4 * o.tac.line;
      }
      else if (kind === 'cross') s.st.crs++;
      else if (d > 28 && tgt) s.st.lng++;
      if (this.narrate && !off) this.narPass(p, tgt, kind || (cross ? 'cross' : ''), d);
      if (off) { p.cool = 0.45; p.act = null; p.decT = 0; this.offside(tgt); return; } // yan hakem bayrağı kaldırır
      p.cool = 0.45; p.act = null; p.decT = 0;
    }

    doShot(p, kind) {
      const s = p.s, o = this.opp(s), b = this.ball;
      const gy = this.goalY(s), gk = this.gk(o);
      const d = hyp(HW - p.x, gy - p.y);
      const ang = this.goalAngle(p.x, p.y, gy);
      const sq = kind === 'header' ? this.q(p, 'hea') : kind === 'open' && d > 17 ? (this.q(p, 'sho') + this.q(p, 'lsh')) / 2 : this.q(p, 'sho');
      const gq = gk ? this.q(gk, 'gk') : 0.2, press = this.pressure(p);
      let pGoal, pOn, xg = 0.76;
      if (kind === 'pen') { pOn = 0.88; pGoal = clamp(0.75 + 0.18 * (sq - gq), 0.55, 0.86); }
      else {
        xg = this.xg(d, ang, press, sq) * (kind === 'open' ? this.crowd(p) : 1);
        if (kind === 'header') xg *= 0.6;
        if (kind === 'fk') xg *= 0.7;
        pOn = clamp(0.4 + 0.35 * sq - d * 0.006 - press * 0.08 - (kind === 'header' ? 0.06 : 0), 0.18, 0.88);
        pGoal = Math.min(xg * (2.8 - 0.95 * gq), pOn * 0.85);
      }
      let blocker = null;
      if (kind === 'open') {
        for (const m of o.pl) {
          if (m.role === 'GK') continue;
          const st = this.segT(p.x, p.y, HW, gy, m.x, m.y);
          if (st.t > 0.02 && st.t < 0.6 && st.d < 1.1 && hyp(m.x - p.x, m.y - p.y) < 9 && this.r() < 0.25) { blocker = m; break; }
        }
      }
      if (this.narrate) {
        if (kind !== 'pen') this.mark('shot', this.buildFrom(s), this.t + 2.3);
        const a = KM.short(p.name);
        this.nar(kind === 'pen' ? `${a} topun başında... vurdu!` : kind === 'header' ? `${a} kafayı vurdu!` : d > 22 ? `${a} uzaktan şansını deniyor!` : this.pick([`${a} vurdu!`, `${a} şutunu çekiyor!`, `${a} kaleyi yokluyor!`]), 1, s.i);
      }
      p.sh++; s.st.shots++; s.st.xg += kind === 'pen' ? 0.76 : Math.min(0.85, xg * 1.75);
      const rr = this.r();
      const out = blocker ? 'block' : rr < pGoal ? 'goal' : rr < pOn ? 'save' : 'miss';
      if (out === 'goal' || out === 'save') { p.on++; s.st.on++; }
      let tx = HW, high = false;
      if (out === 'goal') tx = HW + (this.r() * 2 - 1) * (GW / 2 - 0.35);
      else if (out === 'save') tx = gk ? clamp(gk.x + (this.r() * 2 - 1) * 1.6, HW - GW / 2 + 0.3, HW + GW / 2 - 0.3) : HW;
      else if (out === 'miss') {
        if (this.r() < 0.45) { tx = HW + (this.r() * 2 - 1) * (GW / 2 - 0.5); high = true; }
        else tx = HW + (this.r() < 0.5 ? -1 : 1) * (GW / 2 + 0.4 + this.r() * 4);
      }
      const ty = gy + (gy === 0 ? -1.2 : 1.2);
      const dd = hyp(tx - p.x, ty - p.y) || 1;
      const spd = kind === 'header' ? 15 : kind === 'pen' ? 24 : 21 + 9 * sq;
      Object.assign(b, { owner: null, pass: null, air: 0, k: 0, cross: false, x: p.x, y: p.y, vx: ((tx - p.x) / dd) * spd, vy: ((ty - p.y) / dd) * spd, last: p, lastSide: s.i });
      b.shot = { by: p, side: s.i, out, high, blocker, blockAt: blocker ? hyp(blocker.x - p.x, blocker.y - p.y) : 0, fx: p.x, fy: p.y, gk, kind, d, tx };
      p.cool = 0.6; p.act = null;
    }

    resolveShot() {
      const b = this.ball, sh = b.shot;
      const s = this.sides[sh.side], o = this.opp(s), gy = this.goalY(s);
      const p = sh.by;
      if (sh.out === 'block') {
        const tr = hyp(b.x - sh.fx, b.y - sh.fy);
        if (tr < sh.blockAt) return;
        const m = sh.blocker;
        b.shot = null;
        if (this.r() < 0.55) { this.say(`${p.name} vurdu, top savunmadan sekip kornere çıktı.`, 'shot', s.i); this.setRestart('corner', s.i, b.x, b.y); return; }
        const a = this.r() * Math.PI * 2;
        Object.assign(b, { vx: Math.cos(a) * 8, vy: Math.sin(a) * 8, k: 1.0, last: m, lastSide: m.side });
        if (this.r() < 0.4) this.say(`${p.name} vurdu, savunma bloke etti.`, 'shot', s.i);
        return;
      }
      if (sh.out === 'save') {
        if (Math.abs(b.y - gy) > 1.6) return;
        const gk = sh.gk && sh.gk.s === o && o.pl.includes(sh.gk) ? sh.gk : this.gk(o);
        b.shot = null;
        if (!gk) { this.scoreGoal(s, p); return; }
        gk.sv++;
        gk.x = clamp(b.x, HW - GW / 2, HW + GW / 2); gk.y = gy - s.dir * 0.8;
        const txt = sh.kind === 'pen' ? `${gk.name} penaltıyı kurtardı!` : sh.d < 12 ? `Büyük pozisyon! ${p.name} vurdu, ${gk.name} müthiş kurtardı!` : `${p.name} vurdu, ${gk.name} kurtardı.`;
        this.say(txt, 'save', s.i);
        const r = this.r();
        if (r < 0.5) { this.setOwner(gk); gk.decT = 1.0; gk.prot = 2; }
        else if (r < 0.85) this.setRestart('corner', s.i, b.x, b.y);
        else {
          const a = (this.r() - 0.5) * 2.2;
          const out = -s.dir; // sahaya doğru
          Object.assign(b, { x: gk.x, y: gy + out * 1.5, vx: Math.sin(a) * 7, vy: out * Math.cos(a) * 7, k: 1.1, last: gk, lastSide: gk.side });
          gk.cool = 0.8;
        }
        return;
      }
      // kale çizgisini geçti mi?
      if (!(b.y < 0 || b.y > L)) return;
      b.shot = null;
      if (sh.out === 'goal') { this.scoreGoal(s, p, sh.kind); return; }
      const txt = sh.kind === 'pen' ? `${p.name} penaltıyı kaçırdı!` : sh.high ? `${p.name} vurdu, top üstten auta gitti.` : `${p.name} vurdu, top az farkla dışarıda.`;
      this.say(txt, 'miss', s.i);
      this.setRestart('goalkick', o.i);
    }

    scoreGoal(s, p, kind) {
      s.goals++;
      p.g++;
      const ast = p.assistFrom && p.assistFrom !== p && p.assistFrom.side === p.side ? p.assistFrom : null;
      if (ast) ast.as++;
      const min = this.minute();
      this.events.push({ type: 'goal', min, side: s.i, pid: p.id, name: p.name, assist: ast ? ast.name : null, pen: kind === 'pen' });
      const extra = kind === 'pen' ? ' (penaltı)' : ast ? ` — Asist: ${ast.name}` : '';
      this.say(`GOL! ${p.name} (${s.short}) ağları sarstı${extra}. ${this.sides[0].goals}-${this.sides[1].goals}`, 'goal', s.i);
      this.flash = { text: 'GOL!', sub: p.name, side: s.i, until: this.t + 2.6 };
      this.mark('goal', this.t - 1, this.t + 3.4);
      Object.assign(this.ball, { vx: 0, vy: 0, owner: null, pass: null, shot: null });
      this.celebrate = true;
      this.celebSide = 1 - s.i;
      this.pause = 3;
      this.setPiece = null;
      this.forced = null;
    }

    // ---------- karar ----------
    xnOf(s, x) { return s.dir < 0 ? x / W : 1 - x / W; }

    decide(p, opt) {
      const s = p.s, r = this.r, T = s.tac, rp = p.rp;
      const gy = this.goalY(s);
      const dG = hyp(HW - p.x, gy - p.y);
      const press = this.pressure(p);
      const m2 = T.men - 2;
      const isGK = p.role === 'GK';
      const passOnly = opt && opt.passOnly;
      const maxD = (opt && opt.maxD) || 60;
      const nz = 0.12 * (1.3 - this.q(p, 'pas')) * (1 + (0.85 - s.coh) * 1.6);
      const noise = () => (r() - 0.5) * nz;
      const win = this.t - s.wonT < 5; // top yeni kazanıldı
      const ctr = win && T.counter === 1;
      const opp = this.opp(s);
      let best = { v: -9, type: 'hold' };

      if (!isGK && !passOnly && dG < 30) {
        const ang = this.goalAngle(p.x, p.y, gy);
        const far = dG > 17;
        const sq = far ? (this.q(p, 'sho') + this.q(p, 'lsh')) / 2 : this.q(p, 'sho');
        const xg = this.xg(dG, ang, press, sq) * this.crowd(p);
        let v = 4.2 * xg + 0.75 * Math.sqrt(xg) + m2 * 0.035 + (rp.sh || 0) + (p.role === 'ST' ? -0.1 : 0.22) + noise();
        if (far) v += [-0.08, 0, 0.07][T.shoot];
        if (dG > 13 && !ctr) { // destek yokken zor şut yerine arkadaşlarını bekler
          let sup = 0;
          for (const m of s.pl) if (m !== p && m.role !== 'GK' && hyp(HW - m.x, gy - m.y) < 24) sup++;
          if (!sup) v -= 0.12;
        }
        if (v > best.v) best = { v, type: 'shot' };
      }
      const dp0 = this.dep(s, p.y);
      const loss = (0.12 + 0.3 * (1 - dp0)) * [1.06, 1, 0.9][T.tempo] * [1.04, 1, 0.98][T.pass] * (win && !ctr ? 1.2 : 1); // topu kaybetmenin bedeli
      const fw = 0.75 + 0.045 * m2 + [-0.02, 0, 0.05][T.tempo] + (rp.fw || 0) + (ctr ? 0.2 : win ? -0.08 : 0); // ileri oynama isteği
      const offL = this.noOff ? 9 : this.offLine(s);
      const careless = r() < 0.12 * (1.3 - this.q(p, 'pas'));
      const lpB = [-0.07, 0, 0.045][T.pass] + (rp.lp || 0) + (ctr ? 0.04 : 0);
      const spB = [0.03, 0, -0.015][T.pass];
      for (const m of s.pl) {
        if (m === p) continue;
        const lx = clamp(m.x + m.vx * 0.55, 1, W - 1), ly = clamp(m.y + m.vy * 0.55, 1, L - 1);
        const d = hyp(lx - p.x, ly - p.y);
        if (d < 5 || d > maxD) continue;
        if (!careless && this.dep(s, m.y) > offL + 0.008 + 0.045 * (1.25 - this.q(p, 'vis'))) continue; // ofsayttaki oyuncuya pas verilmez (zamanlama hatası olabilir)
        const thr = this.threat(s, lx, ly);
        const rg = this.passRisk(p, lx, ly, m, false, d);
        const ra = d > 20 ? this.passRisk(p, lx, ly, m, true, d) : 1;
        const air = ra + 0.05 < rg;
        const risk = air ? ra : rg;
        let rx = 0; // alıcının şut şansı (boştaki arkadaşa çıkarma)
        if (!passOnly && m.role !== 'GK') {
          const gd = hyp(HW - lx, gy - ly);
          if (gd < 24) {
            let nd = 9; for (const e of opp.pl) { const dd = hyp(e.x - lx, e.y - ly); if (dd < nd) nd = dd; }
            rx = this.xg(gd, this.goalAngle(lx, ly, gy), clamp(1 - nd / 6, 0, 1), this.q(m, 'sho')) * 2.2;
          }
        }
        let v = (1 - risk) * (thr + rx + fw * (this.dep(s, ly) - dp0)) - risk * loss;
        if (m.role === 'GK') v -= 0.2;
        else if (m.role === 'ST') v -= 0.22; // her top santrafora gitmesin
        if (d > 28) v += lpB + (air && m.rp.tg ? m.rp.tg : 0);
        else if (d < 16) v += spB + (m.rp.rc || 0);
        if (T.width === 2 && Math.abs(lx - HW) > 14 && this.dep(s, ly) > 0.55) v += 0.03;
        if (T.focus && this.dep(s, ly) > 0.4) {
          const xn = this.xnOf(s, lx);
          if ((T.focus === 1 && xn < 0.38) || (T.focus === 3 && xn > 0.62)) v += 0.05;
          else if (T.focus === 2 && xn > 0.3 && xn < 0.7) v += 0.03;
        }
        v += noise();
        if (v > best.v) best = { v, type: 'pass', m, lx, ly, air };
      }
      // ara pası: koşu yapan arkadaşın önündeki boşluğa
      if (!isGK && !passOnly && !this.noOff && dp0 > 0.3) {
        const thB = (rp.th || 0) + [0.04, 0, -0.03][T.final] + [0, 0, 0.02][T.tempo] + (T.pass === 2 ? 0.02 : 0) + (ctr ? 0.05 : 0) - 0.04;
        for (const m of s.pl) {
          if (m === p || m.role === 'GK') continue;
          const mdp = this.dep(s, m.y);
          if (mdp > offL + 0.008 || mdp < dp0 - 0.03 || mdp < 0.45 || !(m.run > 0)) continue;
          const fwd = s.dir * m.vy;
          if (fwd < 2) continue;
          const lead = 1.0 + 0.3 * r();
          const room = (0.88 - mdp) * L; // arkadaki boşluk (metre)
          const fd = clamp(Math.max(fwd * lead, room * 0.55), 4, 16);
          const lx = clamp(m.x + m.vx * lead * 0.5 + (HW - m.x) * (Math.abs(m.x - HW) > 9 ? 0.3 : 0.12), 2, W - 2);
          const ly = clamp(m.y + s.dir * fd, 2, L - 2);
          if (this.dep(s, ly) > 0.96 || this.dep(s, ly) < offL - 0.06) continue; // savunmanın arkasındaki boşluğa
          const d = hyp(lx - p.x, ly - p.y);
          if (d < 8 || d > 45) continue;
          const rg = this.passRisk(p, lx, ly, m, false, d);
          const ra = d > 18 ? this.passRisk(p, lx, ly, m, true, d) + [0.08, 0.03, 0][T.pass] : 1; // savunmanın üstünden
          const air = ra < rg;
          let risk = air ? ra : rg;
          const tm = hyp(lx - m.x, ly - m.y) / this.maxSpd(m);
          let td = 99;
          for (const e of opp.pl) { const t2 = hyp(lx - e.x, ly - e.y) / this.maxSpd(e) + (e.role === 'GK' ? 0.15 : 0.25); if (t2 < td) td = t2; }
          if (td < tm) risk = 1 - (1 - risk) * (1 - clamp((tm - td) * 0.8 + 0.25, 0, 0.9));
          const v = (1 - risk) * (this.threat(s, lx, ly) + fw * (this.dep(s, ly) - dp0)) - risk * loss + thB - (m.role === 'ST' && this.dep(s, ly) > 0.84 ? 0.25 : 0) + noise();
          if (v > best.v) best = { v, type: 'thru', m, lx, ly, air };
        }
      }
      // orta: kanattan ceza sahasındaki arkadaşa
      if (!isGK && !passOnly && Math.abs(p.x - HW) > 12 && dp0 > 0.68) {
        let tg = null, ts = -9, nb = 0;
        for (const m of s.pl) {
          if (m === p || m.role === 'GK') continue;
          const md = this.dep(s, m.y), mf = this.dep(s, m.y + m.vy * 0.8);
          if (Math.max(md, mf) < 0.79 || Math.abs(m.x - HW) > 14 || md > offL + 0.008) continue;
          nb++;
          let near = 0;
          for (const e of opp.pl) if (hyp(e.x - m.x, e.y - m.y) < 3) near++;
          const sc = 0.5 * this.q(m, 'hea') + 0.3 * this.q(m, 'jmp') + 0.2 * this.q(m, 'str') - 0.3 * near + (m.rp.tg || 0) + (r() - 0.5) * 0.25;
          if (sc > ts) { ts = sc; tg = m; }
        }
        if (tg) {
          const v = 0.2 + 0.07 * Math.min(3, nb) + 0.3 * (ts - 0.55) + 0.12 * (this.q(p, 'crs') - 0.6) + [-0.1, 0, 0.1][T.final] + (rp.cr || 0) + [-0.03, 0, 0.03][T.width] + noise();
          const cd = Math.max(this.dep(s, tg.y) + 0.02, 0.86 + this.r() * 0.06);
          if (v > best.v) best = { v, type: 'cross', m: tg, lx: clamp(tg.x + (HW - tg.x) * 0.3, HW - 10, HW + 10), ly: this.wy(s, Math.min(cd, 0.95)) };
        }
      }
      if (!isGK && !passOnly) {
        const dr = this.dribbleDir(p, gy);
        const ax = clamp(p.x + dr.x * 7, 1.5, W - 1.5), ay = clamp(p.y + dr.y * 7, 1.5, L - 1.5);
        const dq = this.q(p, 'dri');
        const sp = clamp(dr.space / 8, 0, 1);
        const lp = clamp(0.05 + press * 0.5 * (1.25 - dq) + (1 - sp) * 0.15, 0.03, 0.75);
        const v = (1 - lp) * (this.threat(s, ax, ay) * (0.9 + 0.1 * sp) + fw * (this.dep(s, ay) - dp0)) - lp * loss + (rp.dr || 0) + (ctr ? 0.03 : 0) + [-0.03, 0, 0.02][T.tempo] + (T.pass === 0 ? -0.02 : 0) + noise();
        if (v > best.v) best = { v, type: 'dribble', ax, ay };
      }
      if (!passOnly && dp0 < 0.3 && press > 0.6) {
        const v = 0.05 + noise();
        if (v > best.v) best = { v, type: 'clear' };
      }

      if (best.type === 'shot') this.doShot(p, 'open');
      else if (best.type === 'pass') this.doPass(p, best.m, best.lx, best.ly, best.air);
      else if (best.type === 'thru') this.doPass(p, best.m, best.lx, best.ly, best.air, false, 'thru');
      else if (best.type === 'cross') this.doPass(p, best.m, best.lx, best.ly, true, true, 'cross');
      else if (best.type === 'dribble') {
        p.act = { type: 'dribble' }; p.tx = best.ax; p.ty = best.ay; p.decT = 0.35 + r() * 0.4;
        if (this.narrate) { const a = KM.short(p.name); this.nar(dp0 > 0.62 ? this.pick([`${a} çalımla içeri giriyor!`, `${a} rakibini geçmeye çalışıyor...`, `${a} topu sürüyor, önünde savunma var.`]) : this.pick([`${a} topla ilerliyor.`, `${a} boş alanı değerlendirip topu sürüyor.`]), dp0 > 0.62, s.i); }
      }
      else if (best.type === 'clear') {
        if (dp0 < 0.22 && r() < 0.35) { this.say(`${p.name} topu uzaklaştırdı, korner.`, 'info', s.i); this.setRestart('corner', 1 - s.i, p.x, p.y); return; }
        const tx = clamp(p.x + (r() - 0.5) * 30, 4, W - 4), ty = clamp(p.y + s.dir * (30 + r() * 15), 3, L - 3);
        this.doPass(p, null, tx, ty, true);
      } else { p.act = null; p.decT = 0.3; }
    }

    decideForced(p) {
      this.noOff = this.rsType === 'throw' || this.rsType === 'goalkick' || this.rsType === 'corner';
      this.forcedAct(p);
      this.noOff = false;
    }
    forcedAct(p) {
      const f = this.forced;
      this.forced = null;
      const s = p.s, gy = this.goalY(s);
      if (f === 'pen') return this.doShot(p, 'pen');
      if (f === 'cross') {
        const tx = HW + (this.r() * 2 - 1) * 7, ty = gy - s.dir * (5 + this.r() * 8);
        let to = null, md = 99;
        for (const m of s.pl) { const d = hyp(m.x - tx, m.y - ty); if (m !== p && d < md) { md = d; to = m; } }
        return this.doPass(p, to, tx, ty, true, true);
      }
      if (f === 'fk') {
        const dG = hyp(HW - p.x, gy - p.y);
        if (dG < 28 && Math.abs(p.x - HW) < 16 && this.r() < 0.55) {
          this.say(`${p.name} serbest vuruşu doğrudan kaleye gönderiyor...`, 'fk', s.i);
          return this.doShot(p, 'fk');
        }
        return this.decide(p);
      }
      return this.decide(p, { passOnly: true, maxD: p.role === 'GK' ? 60 : 30 });
    }

    passRisk(p, lx, ly, m, air, d) {
      let risk = d * 0.003 * (1.6 - this.q(p, 'pas'));
      const o = this.opp(p.s);
      let near = 99;
      for (const e of o.pl) {
        const de = hyp(e.x - lx, e.y - ly);
        if (de < near) near = de;
        let re = 0;
        if (!air) {
          const st = this.segT(p.x, p.y, lx, ly, e.x, e.y);
          if (st.t < 0.04 || st.t > 0.92) continue;
          const ballTime = (st.t * d) / 15 + 0.1;
          const reach = Math.max(0, st.d - 1.1) / 6.5 + 0.25;
          if (reach < ballTime) re = clamp(0.2 + (ballTime - reach) * 0.6, 0, 0.85);
        } else if (de < 4) re = 0.45 * (1 - de / 4) + (e.role === 'GK' && this.inOwnBox(o, lx, ly) ? 0.4 : 0);
        risk = 1 - (1 - risk) * (1 - re);
      }
      if (air) risk += 0.15 + d * 0.003;
      if (near < 3) risk += ((3 - near) / 3) * 0.35;
      return clamp(risk, 0, 0.95);
    }

    dribbleDir(p, gy) {
      const o = this.opp(p.s);
      let gx = HW - p.x, gyv = gy - p.y;
      const gl = hyp(gx, gyv) || 1;
      gx /= gl; gyv /= gl;
      if (gl > 30) { gx *= 0.35; const n = hyp(gx, gyv); gx /= n; gyv /= n; }
      if (p.rp.ax < 0 && Math.abs(p.x - HW) > 12 && this.dep(p.s, p.y) < 0.86) { gx = 0; gyv = p.s.dir; } // kanat oyuncusu çizgiden gider
      const base = Math.atan2(gyv, gx);
      let best = { x: gx, y: gyv, space: 0, sc: -1 };
      for (const off of [0, 0.5, -0.5, 1.0, -1.0]) {
        const a = base + off, dx = Math.cos(a), dy = Math.sin(a);
        const qx = p.x + dx * 5, qy = p.y + dy * 5;
        if (qx < 1 || qx > W - 1 || qy < 1 || qy > L - 1) continue;
        let sp = 99;
        for (const e of o.pl) { const d = hyp(e.x - qx, e.y - qy); if (d < sp) sp = d; }
        const sc = Math.min(sp, 10) * (0.7 + 0.3 * Math.cos(off));
        if (sc > best.sc) best = { x: dx, y: dy, space: sp, sc };
      }
      return best;
    }

    intercept(p) {
      const b = this.ball, vm = this.maxSpd(p);
      const t0 = b.air ? Math.max(0.1, b.airDur - b.airT - 0.3) : 0.1;
      for (let t = t0; t <= 3.2; t += 0.1) {
        const f = b.k > 0 ? (1 - Math.exp(-b.k * t)) / b.k : t;
        const x = b.x + b.vx * f, y = b.y + b.vy * f;
        if (hyp(x - p.x, y - p.y) <= vm * t + 0.6) return { x: clamp(x, 0, W), y: clamp(y, 0, L), t };
      }
      const f = b.k > 0 ? 1 / b.k : 3;
      const x = clamp(b.x + b.vx * f, 0, W), y = clamp(b.y + b.vy * f, 0, L);
      return { x, y, t: 3.2 + hyp(x - p.x, y - p.y) / vm };
    }

    // ---------- güncelleme ----------
    snap() {
      const b = this.ball;
      b.px = b.x; b.py = b.y; b.ph = b.h;
      for (const s of this.sides) for (const p of s.pl) { p.px = p.x; p.py = p.y; }
    }

    step() {
      if (this.over) return;
      const dt = DT;
      this.snap();
      this.t += dt;
      if (this.half === 1 && this.t >= this.PS / 2 && !this.ball.shot && !this.celebrate) {
        this.half = 2;
        this.say(`İlk yarı sona erdi. ${this.sides[0].short} ${this.sides[0].goals}-${this.sides[1].goals} ${this.sides[1].short}`, 'half');
        this.flash = { text: 'DEVRE ARASI', sub: `${this.sides[0].goals} - ${this.sides[1].goals}`, side: -1, until: this.t + 2.5 };
        this.htPause = true;
        for (const s of this.sides) for (const p of s.pl) p.energy = Math.min(100, p.energy + 4);
        this.kickoff(1, 3);
        return;
      }
      if (this.t >= this.PS && !this.ball.shot && !this.celebrate) { this.finish(); return; }
      const mn = this.minute();
      if (this.subChecks.length && mn >= this.subChecks[0]) {
        this.subChecks.shift();
        for (const s of this.sides) if (s.auto) this.aiSubs(s);
      }
      if (mn >= this.adaptAt) {
        this.adaptAt += 5;
        for (const s of this.sides) if (s.i !== this.userSide) this.aiAdapt(s, mn);
      }
      if (this.pause > 0) {
        this.pause -= dt;
        if (!this.celebrate) { this.updateTargets(); this.movePlayers(dt); this.stickBall(); }
        if (this.pause <= 0 && this.celebrate) { this.celebrate = false; this.kickoff(this.celebSide, 1.2); }
        return;
      }
      this.updateBall(dt);
      if (this.pause > 0) return;
      this.updateOwner(dt);
      this.updateTargets();
      this.movePlayers(dt);
      this.stickBall();
      this.checkTackles(dt);
      this.checkControl();
      const ps = this.ball.owner ? this.ball.owner.side : this.ball.lastSide;
      this.sides[ps].st.poss += dt;
      this.trackZones();
      if (this.setPiece && this.t > this.setPiece.until) this.setPiece = null;
    }

    // son üçüncü bölgeye girişler (sol / orta / sağ) ve hızlı hücumlar
    trackZones() {
      const own = this.ball.owner;
      if (!own) return;
      const s = own.s, dp = this.dep(s, own.y);
      this.opp(s).inF = false;
      if (dp > 0.6) {
        const xn = this.xnOf(s, own.x);
        if (xn < 0.36) s.st.zl += DT; else if (xn > 0.64) s.st.zr += DT; else s.st.zc += DT;
      }
      if (!s.inF && dp > 0.67) {
        s.inF = true;
        if (this.narrate) this.nar(this.pick([`${s.name} son bölgeye girdi, top ${KM.ek(KM.short(own.name), 'de')}.`, `${s.name} rakip ceza sahasına yaklaşıyor.`, `${KM.short(own.name)} ile ${s.name} hücumda, savunma geriliyor.`]), 0, s.i);
        if (this.t - s.wonT < 6 && s.wonDp < 0.5 && s.cntT !== s.wonT) { s.st.cnt++; s.cntT = s.wonT; }
      } else if (s.inF && dp < 0.55) s.inF = false;
    }

    // yapay zekâ: skora göre maç içinde taktik değiştirir
    aiAdapt(s, mn) {
      const diff = s.goals - this.opp(s).goals, b = s.base, T = s.tac;
      const prev = T.men;
      Object.assign(T, b);
      if (diff < 0 && mn >= 60) { T.men = Math.min(4, b.men + (mn >= 75 || diff <= -2 ? 2 : 1)); T.tempo = 2; if (mn >= 75) T.final = 2; }
      else if (diff > 0 && mn >= 70) { T.men = Math.max(0, b.men - 1); T.tempo = 0; if (mn >= 80) T.line = Math.min(b.line, 1); }
      if (T.men > prev && T.men >= 3) this.say(`${s.name} oyunun ağırlığını hücuma veriyor.`, 'info', s.i);
      else if (T.men < prev && T.men <= 1) this.say(`${s.name} geri çekilip skoru korumaya çalışıyor.`, 'info', s.i);
    }

    updateBall(dt) {
      const b = this.ball;
      if (b.owner) return;
      if (b.shot) {
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.h = b.shot.high ? Math.min(2.6, hyp(b.x - b.shot.fx, b.y - b.shot.fy) * 0.12) : 0.3;
        this.resolveShot();
        return;
      }
      if (b.air) {
        b.airT += dt;
        const u = b.airT / b.airDur;
        b.h = Math.max(0, 4 * Math.min(8, b.airDur * 3.2) * u * (1 - u));
        if (b.airT >= b.airDur) { b.air = 0; b.h = 0; b.k = 0.9; }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      const f = Math.exp(-b.k * dt);
      b.vx *= f; b.vy *= f;
      if (b.x < 0 || b.x > W) {
        this.setRestart('throw', 1 - b.lastSide, clamp(b.x, 0.3, W - 0.3), clamp(b.y, 1, L - 1));
      } else if (b.y < 0 || b.y > L) {
        const end = b.y < 0 ? 0 : L;
        const def = this.sides.find((s) => this.ownY(s) === end);
        if (b.lastSide === def.i) this.setRestart('corner', 1 - def.i, b.x, b.y);
        else this.setRestart('goalkick', def.i);
      }
    }

    updateOwner(dt) {
      const p = this.ball.owner;
      if (!p) return;
      p.decT -= dt; p.prot -= dt;
      if (this.forced) { if (p.decT <= 0) this.decideForced(p); return; }
      if (p.decT <= 0) this.decide(p);
      else if (p.act && p.act.type === 'dribble') {
        if (hyp(p.tx - p.x, p.ty - p.y) < 1) p.decT = 0;
        else if (this.pressure(p) > 0.8 && this.r() < 0.08) p.decT = 0;
      }
    }

    stickBall() {
      const b = this.ball, p = b.owner;
      if (!p) return;
      let fx = p.vx, fy = p.vy;
      const sp = hyp(fx, fy);
      if (sp < 0.6) { fx = 0; fy = p.s.dir; } else { fx /= sp; fy /= sp; }
      b.x = p.x + fx * 0.55; b.y = p.y + fy * 0.55;
    }

    setPieceTarget(p) {
      if (!this.setPiece || p.spX == null) return false;
      p.tx = p.spX; p.ty = p.spY; p.urg = 1;
      return true;
    }

    updateTargets() {
      const b = this.ball, own = b.owner;
      const possSide = own ? own.side : b.pass ? b.pass.side : b.shot ? b.shot.side : -1;
      const chase = [null, null];
      if (!own && !b.shot && this.pause <= 0) {
        for (const s of this.sides) {
          let best = null, bt = 1e9, bp = null;
          const boxBall = this.inOwnBox(s, b.x, b.y);
          const near = s.pl.filter((p) => !(p.role === 'GK' && !boxBall) && p.cool <= 0.5)
            .sort((a, c) => hyp(a.x - b.x, a.y - b.y) - hyp(c.x - b.x, c.y - b.y)).slice(0, 4);
          for (const p of near) {
            const r = this.intercept(p);
            if (r.t < bt) { bt = r.t; best = p; bp = r; }
          }
          const to = b.pass && b.pass.side === s.i ? b.pass.to : null;
          if (to && s.pl.includes(to)) {
            const r = this.intercept(to);
            if (r.t < bt + 0.7) { best = to; bp = r; bt = r.t; }
          }
          if (best) chase[s.i] = { p: best, pt: bp };
        }
      }
      const press = [[], []];
      if (own && this.pause <= 0) {
        const ds = this.opp(own.s);
        const bdd = this.dep(ds, b.y);
        const cand = ds.pl.filter((p) => p.role !== 'GK').map((p) => ({ p, d: hyp(p.x - own.x, p.y - own.y) })).sort((x, y) => x.d - (x.p.rp.pr || 0) * 4 - (y.d - (y.p.rp.pr || 0) * 4));
        const lvl = ds.tac.press;
        const cp = ds.tac.cpress && this.t - ds.lostT < 3.5;
        let n = 0;
        if (cand[0] && (cand[0].d < 14 || lvl === 2 || bdd < 0.5)) n = 1;
        if (lvl === 0 && bdd > 0.55) n = cand[0] && cand[0].d < 8 ? 1 : 0;
        if (lvl === 2 && cand[1] && cand[1].d < 16) n = 2;
        if (lvl === 1 && bdd < 0.35 && cand[1] && cand[1].d < 10) n = 2;
        if (cp) { let k = 0; while (k < 3 && cand[k] && cand[k].d < 17) k++; n = Math.max(n, k); }
        if (own.role === 'GK' && this.inOwnBox(own.s, own.x, own.y)) n = 0;
        for (let i = 0; i < n; i++) press[ds.i].push(cand[i].p);
      }
      const sp = this.setPiece && this.pause > 0;
      for (const s of this.sides) {
        const o = this.opp(s);
        const att = possSide === s.i;
        const bd = this.dep(s, b.y);
        const bxn = s.dir < 0 ? b.x / W : 1 - b.x / W;
        let lastDef = 0;
        for (const e of o.pl) { if (e.role === 'GK') continue; const dd = this.dep(s, e.y); if (dd > lastDef) lastDef = dd; }
        const offLine = Math.max(lastDef, bd, 0.5);
        const wideBall = att && own && Math.abs(b.x - HW) > 11 && bd > 0.62;
        for (const p of s.pl) {
          if (own === p) continue;
          if ((sp || (this.setPiece && b.air)) && this.setPieceTarget(p)) continue;
          if (b.shot && p.role === 'GK' && s.i !== b.shot.side) {
            p.tx = clamp(b.shot.tx, HW - GW / 2, HW + GW / 2); p.ty = this.ownY(s) + s.dir * 0.6; p.urg = 1; continue;
          }
          const ch = chase[s.i];
          if (ch && ch.p === p) { p.tx = ch.pt.x; p.ty = ch.pt.y; p.urg = 1; continue; }
          if (press[s.i].includes(p)) {
            const dx = HW - own.x, dy = this.ownY(s) - own.y, dl = hyp(dx, dy) || 1;
            p.tx = own.x + (dx / dl) * 0.8 + own.vx * 0.25; p.ty = own.y + (dy / dl) * 0.8 + own.vy * 0.25; p.urg = 1;
            continue;
          }
          if (p.role === 'GK') {
            p.tx = HW + (b.x - HW) * 0.18;
            p.ty = this.ownY(s) + s.dir * (1.5 + Math.max(0, bd - 0.35) * (p.rp.sk ? 13 + s.tac.line * 3 : 9));
            p.urg = 0.7;
            continue;
          }
          const grp = KM.POS_GROUP[p.role], rp = p.rp, T = s.tac, m2 = T.men - 2;
          const lineD = [-0.04, 0, 0.045][T.line];
          let d;
          if (att) {
            // topa sahipken takım blok halinde topla birlikte ilerler: arka çizgi topun ~25 m gerisinde
            const H = clamp(bd - 0.25 + m2 * 0.025, 0.12, [0.44, 0.5, 0.56][T.line]);
            d = H + ((p.sd - 0.17) / 0.55) * (0.42 + m2 * 0.02);
          } else d = p.sd * 0.72 + 0.08 + (bd - 0.5) * 0.42 + m2 * 0.015 - 0.05;
          let xn = p.sx + (bxn - 0.5) * (att ? 0.25 : 0.4);
          let urg = att ? 0.75 : 0.82;
          if (!att) {
            d += (grp === 'D' ? 0.05 + lineD : grp === 'O' ? 0.02 + lineD * 0.6 : lineD * 0.3 + (T.men <= 1 ? 0.05 : 0)) + (rp.dd || 0) + (T.press === 0 && grp !== 'D' ? -0.03 : T.press === 2 && grp === 'F' ? 0.03 : 0);
            xn = 0.5 + (xn - 0.5) * [0.72, 0.8, 0.84][T.line];
            const lim = grp === 'D' ? bd - 0.03 : grp === 'O' ? bd + 0.12 : bd + (T.press === 0 ? 0.18 : 0.3);
            if (grp === 'D') d = Math.max(d, [0.13, 0.14, 0.15][T.line] + (rp.dd || 0)); // savunma hattı kale çizgisine yapışmaz
            else if (grp === 'O') d = Math.max(d, [0.2, 0.22, 0.24][T.line] + (rp.dd || 0));
            d = Math.min(d, lim);
          } else {
            d += (rp.ad || 0);
            xn = 0.5 + (xn - 0.5) * [0.8, 1, 1.18][T.width];
            if (rp.ax > 0) xn += (0.5 - xn) * rp.ax;
            else if (rp.ax < 0) xn += ((xn < 0.5 ? 0.05 : 0.95) - xn) * -rp.ax;
            if (T.focus === 1 || T.focus === 3) xn += (T.focus === 1 ? -0.06 : 0.06) * (grp === 'D' ? 0.4 : 1);
            else if (T.focus === 2 && grp !== 'D') xn = 0.5 + (xn - 0.5) * 0.88;
            if (p.role === 'CM' && !(rp.ax > 0)) {
              // merkez orta sahalar yarı alanlara açılır, top tarafındaki biraz daha yaklaşır
              const sg = p.sx < 0.5 ? -1 : 1, same = (p.sx < 0.5) === (bxn < 0.5);
              const hw = [0.17, 0.2, 0.23][T.width] + (same ? 0.03 : -0.03);
              if (Math.abs(xn - 0.5) < hw) xn = 0.5 + sg * hw;
            }
            if (rp.hold != null) d = Math.min(d, rp.hold + (bd - 0.5) * 0.3 + m2 * 0.02);
            if (rp.drop != null) d = Math.min(d, rp.drop + (bd - 0.5) * 0.25);
            let runner = rp.run ?? (ATT[p.role] ? 1 : p.role === 'CM' ? 0.55 : 0);
            if (rp.fbs) runner = m2 >= 1 ? 0.5 + 0.15 * m2 : m2 === 0 ? 0.35 : 0.08;
            if ((p.role === 'LB' || p.role === 'RB') && s.pl.filter((x) => x.role === 'CB').length >= 3 && rp.hold == null) { runner = Math.max(runner, 0.75); d += 0.1; } // üçlü savunmada kanat bekleri topla birlikte ileri
            if ((T.focus === 1 && p.sx < 0.35) || (T.focus === 3 && p.sx > 0.65)) runner *= 1.25;
            if ((p.role === 'LB' || p.role === 'RB') && bd > 0.4) {
              // bek bindirmesi: top kendi kanadındayken çizgiden ileri çıkar, diğer kanattayken içeride dengeyi korur
              const fbA = rp.fbs ? [0.1, 0.35, 0.6, 0.8, 0.95][T.men] : rp.hold != null ? 0 : Math.min(1, rp.run ?? 0.5);
              const same = (p.sx < 0.5) === (bxn < 0.5);
              if (fbA > 0 && !(rp.ax > 0)) {
                const tg = same ? Math.min(bd + 0.05, offLine - 0.03) : bd - 0.16;
                if (tg > d) d += (tg - d) * fbA;
                if (same) xn += ((p.sx < 0.5 ? 0.04 : 0.96) - xn) * fbA;
              }
            }
            const ctr = T.counter === 1 && this.t - s.wonT < 4;
            if (runner) {
              if (ctr && p.run <= 0 && this.t - s.wonT < 0.06) p.runT = 0; // kontra: top kazanılır kazanılmaz koşu
              if (p.run <= 0 && p.runT <= 0) {
                p.runT = (3 + this.r() * 4) * [1.1, 1, 0.85][T.tempo];
                if (this.r() < clamp((0.55 + m2 * 0.08) * runner * (ctr ? 1.6 : 1), 0, 0.95)) {
                  p.run = 2.4; p.rd = Math.min(offLine + 0.07 + (rp.rdx || 0), 0.94);
                  // yüksek hatta koşu: en yakın savunmacı geç tepki verir (hız farkı önemli)
                  if (o.tac.line > 0 && this.dep(s, p.y) > 0.5) {
                    let e = null, ed = 14;
                    for (const x of o.pl) { if (KM.POS_GROUP[x.role] !== 'D') continue; const dd = hyp(x.x - p.x, x.y - p.y); if (dd < ed) { ed = dd; e = x; } }
                    if (e) e.slowT = Math.max(e.slowT || 0, this.t + o.tac.line * (0.2 + clamp(this.q(p, 'acc') - this.q(e, 'pac') + 0.15, 0, 0.45)));
                  }
                  const rin = rp.rin ?? (p.role === 'ST' ? 0.2 : 0.6);
                  p.rxn = clamp(p.sx + (0.5 - p.sx) * rin + (this.r() - 0.5) * 0.3, 0.08, 0.92);
                }
              }
              if (p.run > 0) { d = Math.max(d, p.rd); xn = p.rxn; urg = 1; }
            }
            // top kanatta ve ileride: ceza sahasına dolanlar
            if (wideBall && !(p.run > 0)) {
              const cw = (CRASH[p.rk] || 0) * [0.6, 1, 1.35][T.final] + m2 * 0.08;
              if (cw >= 0.6) {
                const left = this.xnOf(s, b.x) < 0.5;
                d = Math.max(d, Math.min(offLine - 0.005, 0.9));
                xn = p.role === 'ST' ? (left ? 0.44 : 0.56) : (left ? 0.6 : 0.4) + (this.r() - 0.5) * 0.02;
                urg = 0.95;
              }
            }
            // son üçte birde hücumcular ceza sahasına, orta sahalar ceza sahası yayına yaklaşır
            // son bölgeye yüklenme: sabırlı ve temkinli takımlar daha geç ve daha az oyuncuyla
            const fth = ctr ? 0.4 : [0.54, 0.46, 0.42][T.tempo] + (T.men === 0 ? 0.05 : 0), pf = ctr ? 1 : [0.4, 1, 1, 1, 1][T.men] * [0.85, 1, 1][T.tempo]; // kontrada herkes hızla ileri
            if (pf && bd > fth && !(p.run > 0) && p.role !== 'ST') {
              const k = clamp((bd - fth) / (0.8 - fth), 0, 1) * pf;
              if (grp !== 'D' && T.men >= 1) urg = Math.max(urg, [0.9, 1, 1][T.tempo]);
              if (grp === 'F' || p.role === 'AM') {
                const far = (p.sx < 0.5) !== (bxn < 0.5); // top diğer kanatta
                if (rp.ax < 0 && !far) d = Math.max(d, offLine - 0.08 - (1 - k) * 0.05); // klasik kanat: çizgide kalır
                else {
                  d = Math.max(d, offLine - 0.005 - (1 - k) * 0.05);
                  const tx = p.role === 'AM' ? 0.5 + (bxn < 0.5 ? 0.06 : -0.06) : p.sx < 0.5 ? (far ? 0.48 : 0.4) : (far ? 1 - 0.48 : 1 - 0.4);
                  xn += (tx - xn) * k;
                }
              } else if (grp === 'O' && runner >= 0.5 && rp.hold == null && rp.drop == null) d = Math.max(d, offLine - 0.13 - (1 - k) * 0.05);
            }
            if (!(p.run > 0)) d = Math.min(d, offLine + 0.004);
          }
          d = clamp(d, grp === 'D' ? 0.05 : 0.1, 0.93);
          let tx = this.wx(s, clamp(xn, 0.04, 0.96)), ty = this.wy(s, d);
          if (!att && grp !== 'F') {
            let mk = null, md = 12;
            for (const e of o.pl) { if (e.role === 'GK') continue; const dd = hyp(e.x - tx, e.y - ty); if (dd < md) { md = dd; mk = e; } }
            if (mk) {
              const dx = HW - mk.x, dy = this.ownY(s) - mk.y, dl = hyp(dx, dy) || 1;
              let w = 0.45 * (1 - md / 12);
              if (mk.role === 'ST' && grp === 'D' && bd < 0.4) w = Math.max(w, 0.9); // santrafor yakın markajda
              tx = tx * (1 - w) + (mk.x + (dx / dl) * 2.6) * w;
              ty = ty * (1 - w) + (mk.y + (dy / dl) * 2.6) * w;
            }
          }
          p.tx = tx; p.ty = ty; p.urg = urg;
        }
        if (att && own && own.s === s && this.pause <= 0) this.support(s, own, offLine);
      }
    }

    // Top sahibine yakın iki oyuncu pas açısı yaratır: biri yanda/geride (geri çevirme), biri çaprazda ileride
    support(s, own, offLine) {
      const tw = s.tac.width;
      const cs = own.x < HW ? 1 : -1; // merkeze doğru
      const odp = this.dep(s, own.y);
      const spots = [
        { x: own.x + cs * (10 + tw * 1.5), y: own.y - s.dir * 6 }, // yanda ve biraz geride
        { x: own.x + cs * 7, y: own.y + s.dir * (10 + s.tac.tempo * 2) }, // çaprazda ileride
      ];
      if (odp > 0.55 && Math.abs(own.x - HW) < 16) spots.push({ x: own.x - cs * 14, y: own.y + s.dir * 4 }); // kanada açılan seçenek
      const used = new Set([own]);
      for (const sp of spots) {
        sp.x = clamp(sp.x, 3, W - 3);
        if (this.dep(s, sp.y) > offLine) sp.y = this.wy(s, offLine - 0.01);
        let best = null, bd = 22;
        for (const p of s.pl) {
          if (used.has(p) || p.role === 'GK' || p.run > 0 || p.role === 'CB') continue;
          const dd = hyp(p.tx - sp.x, p.ty - sp.y);
          if (dd < bd) { bd = dd; best = p; }
        }
        if (!best) continue;
        used.add(best);
        const w = 0.7;
        best.tx = best.tx * (1 - w) + sp.x * w; best.ty = best.ty * (1 - w) + sp.y * w; best.urg = Math.max(best.urg, 0.9);
      }
    }

    movePlayers(dt) {
      const own = this.ball.owner;
      const drainK = 300 / this.PS;
      for (const s of this.sides)
        for (const p of s.pl) {
          p.cool -= dt; p.runT -= dt; if (p.run > 0) p.run -= dt;
          let tx = p.tx, ty = p.ty;
          if (own === p && (this.pause > 0 || !p.act)) { tx = p.x; ty = p.y; }
          const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
          const vm = this.maxSpd(p) * (own === p ? 0.84 : 1);
          let spd = own === p ? vm : d > 4 ? vm * p.urg : (vm * p.urg * d) / 4;
          if (d < 0.25) spd = 0;
          const dvx = d > 0 ? (dx / d) * spd : 0, dvy = d > 0 ? (dy / d) * spd : 0;
          const a = Math.min(1, dt * 5);
          p.vx += (dvx - p.vx) * a; p.vy += (dvy - p.vy) * a;
          p.x = clamp(p.x + p.vx * dt, -1.5, W + 1.5); p.y = clamp(p.y + p.vy * dt, -2, L + 2);
          const inten = Math.min(1, hyp(p.vx, p.vy) / vm);
          const T = s.tac, iF = 1 + (T.press === 2 ? 0.14 : T.press === 0 ? -0.04 : 0) + (T.tempo === 2 ? 0.05 : T.tempo === 0 ? -0.02 : 0) + (T.cpress ? 0.07 : 0) + (T.men - 2) * 0.02;
          p.energy = Math.max(0, p.energy - dt * drainK * (0.045 + 0.11 * inten * inten) * (1.25 - 0.5 * this.q(p, 'sta')) * iF);
        }
      // aynı takımdan oyuncular üst üste binmesin
      for (const s of this.sides) {
        const a = s.pl;
        for (let i = 0; i < a.length; i++)
          for (let j = i + 1; j < a.length; j++) {
            const p = a[i], q = a[j], dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy);
            if (d < 1.4 && d > 0.01) {
              const push = (1.4 - d) * 0.25, ux = dx / d, uy = dy / d;
              if (p !== own) { p.x -= ux * push; p.y -= uy * push; }
              if (q !== own) { q.x += ux * push; q.y += uy * push; }
            }
          }
      }
    }

    checkTackles(dt) {
      const b = this.ball, p = b.owner;
      if (!p || p.prot > 0) return;
      if (p.role === 'GK' && this.inOwnBox(p.s, p.x, p.y)) return;
      const o = this.opp(p.s);
      for (const d of o.pl) {
        if (d.cool > 0 || d.role === 'GK') continue;
        if (hyp(d.x - p.x, d.y - p.y) > 1.5) continue;
        if (this.r() > 1.9 * dt) continue;
        d.tk++;
        const dq = this.q(d, 'def');
        const foulP = (0.055 + o.tac.press * 0.015 + (1 - dq) * 0.04 + (this.q(d, 'agg') - 0.6) * 0.03 + (this.inOwnBox(o, p.x, p.y) ? 0.14 : 0)) * [0.6, 1, 1.45][o.tac.tackle];
        if (this.r() < foulP) { this.foul(d, p); return; }
        const sp = clamp(0.27 + 0.5 * (dq - this.q(p, 'dri') * 0.85) + (p.act && p.act.type === 'dribble' ? 0 : 0.08) + [-0.04, 0, 0.05][o.tac.tackle] + (d.rp.tk || 0) + [-0.04, 0, 0.02][p.s.tac.tempo], 0.08, 0.75);
        if (this.r() < sp) {
          d.tkOk++; p.lost++; o.st.tkW++;
          if (this.r() < 0.6) { this.setOwner(d); d.prot = 0.5; }
          else if (this.dep(o, d.y) < 0.18 && this.r() < 0.45) { this.say(`${d.name} topu kornere attı.`, 'info', o.i); this.setRestart('corner', p.side, p.x, p.y); }
          else {
            const a = this.r() * Math.PI * 2;
            Object.assign(b, { owner: null, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6, k: 1.2, last: d, lastSide: d.side, pass: null });
            p.cool = 0.5; d.cool = 0.3;
          }
          return;
        }
        d.cool = 1.1; p.prot = 0.4;
      }
    }

    foul(d, p) {
      const s = d.s;
      s.st.fouls++;
      const min = this.minute();
      let card = null;
      const r = this.r();
      if (r < 0.012) card = 'red';
      else if (r < 0.2 * [0.8, 1, 1.3][s.tac.tackle]) { d.yel++; card = d.yel >= 2 ? 'red' : 'yellow'; }
      if (card === 'yellow') {
        s.st.yel++;
        this.events.push({ type: 'yellow', min, side: s.i, pid: d.id, name: d.name });
        this.say(`Sarı kart: ${d.name} (${s.short}), ${p.name} oyuncusuna yaptığı faul nedeniyle.`, 'yellow', s.i);
      } else if (card === 'red') {
        s.st.red++;
        d.red = true;
        this.events.push({ type: 'red', min, side: s.i, pid: d.id, name: d.name });
        this.say(`Kırmızı kart! ${d.name} (${s.short}) oyundan atıldı.`, 'red', s.i);
        this.sendOff(d);
      }
      if (this.inOwnBox(s, p.x, p.y) && this.r() < 0.8) this.setRestart('pen', p.side);
      else this.setRestart('fk', p.side, clamp(p.x, 1, W - 1), clamp(p.y, 1, L - 1), p);
    }

    sendOff(d) {
      const s = d.s;
      const i = s.pl.indexOf(d);
      if (i < 0) return;
      s.pl.splice(i, 1);
      d.outMin = this.minute();
      s.off.push(d);
      if (d.role === 'GK') {
        const bgk = s.bench.find((x) => x.pos === 'GK');
        const out = s.pl.filter((x) => x.role !== 'GK').sort((a, b) => a.sd - b.sd).pop();
        if (bgk && s.subsLeft > 0 && out) this.substitute(s.i, out, bgk, d);
        else if (s.pl.length) this.setSlot(s.pl.slice().sort((a, b) => a.sd - b.sd)[0], { p: 'GK', x: 0.5, d: 0.02 });
      }
    }

    checkControl() {
      const b = this.ball;
      if (b.owner || b.shot) return;
      if (b.air && b.airDur - b.airT > 0.35) return;
      const sp = hyp(b.vx, b.vy);
      const cands = [];
      for (const s of this.sides)
        for (const p of s.pl) {
          if (p.cool > 0) continue;
          const gkBox = p.role === 'GK' && this.inOwnBox(s, b.x, b.y);
          const R = b.air ? (gkBox ? 2.6 : 1.9) : gkBox ? 1.8 : 1.1;
          const d = hyp(p.x - b.x, p.y - b.y);
          if (d < R) cands.push({ p, d, gkBox });
        }
      if (!cands.length) return;
      if (b.air) {
        let tot = 0;
        for (const c of cands) { c.w = c.gkBox ? 3 : (0.4 + (this.q(c.p, 'hea') + this.q(c.p, 'jmp') + this.q(c.p, 'phy')) / 3) * (c.p.side !== b.lastSide ? 1.15 : 1); tot += c.w; }
        let r = this.r() * tot, win = cands[0];
        for (const c of cands) { r -= c.w; if (r <= 0) { win = c; break; } }
        const w = win.p, ws = w.s;
        const pass = b.pass;
        if (win.gkBox && w.side !== b.lastSide) { this.setOwner(w); w.decT = 1.0; w.prot = 2; return; }
        if (pass && pass.off && pass.to === w) { this.offside(w); return; }
        if (w.side === b.lastSide && b.cross && hyp(HW - w.x, this.goalY(ws) - w.y) < 16) {
          w.assistFrom = pass && pass.from !== w ? pass.from : null;
          if (pass) { pass.from.paOk++; ws.st.passOk++; if (pass.kind === 'cross') ws.st.crsOk++; }
          b.pass = null;
          this.doShot(w, 'header');
          return;
        }
        if (w.side !== b.lastSide && this.dep(ws, w.y) < 0.32) {
          const a = (this.r() - 0.5) * 1.6;
          Object.assign(b, { vx: Math.sin(a) * 15, vy: ws.dir * Math.cos(a) * 15, k: 0.6, air: 1, airT: 0, airDur: 0.9, last: w, lastSide: w.side, cross: false });
          if (pass) pass.from.lost++;
          b.pass = null;
          w.cool = 0.5;
          return;
        }
        this.setOwner(w);
        return;
      }
      const to = b.pass ? b.pass.to : null;
      cands.sort((a, c) => (a.p === to ? -1 : 0) - (c.p === to ? -1 : 0) || a.d - c.d);
      const recvNear = to && hyp(to.x - b.x, to.y - b.y) < 3;
      for (const c of cands) {
        const p = c.p;
        let pr;
        if (p === to) pr = 0.85 + 0.12 * this.q(p, 'dri') - (sp > 16 ? 0.15 : 0);
        else if (c.gkBox) pr = 0.85;
        else if (p.side !== b.lastSide && b.pass && hyp(b.x - b.pass.fx, b.y - b.pass.fy) < 2.2) pr = 0.06; // pas yeni çıktı: sadece blok
        else if (p.side !== b.lastSide) pr = (0.25 + 0.3 * this.q(p, 'def')) * (sp > 14 ? 0.55 : 1) * (recvNear ? 0.5 : 1);
        else pr = 0.6;
        if (this.r() < pr) { this.setOwner(p); if (c.gkBox) { p.decT = 0.8; p.prot = 2; } return; }
        if (p === to) { b.vx *= 0.4; b.vy *= 0.4; p.cool = 0.3; }
      }
    }

    // ---------- değişiklik & taktik ----------
    aiSubs(s) {
      if (s.subsLeft <= 0) return;
      const tired = s.pl.filter((p) => p.role !== 'GK').sort((a, b) => a.energy - b.energy);
      let made = 0;
      for (const p of tired) {
        if (made >= 2 || s.subsLeft <= 0) break;
        if (p.energy > 66 && !(p.yel && this.r() < 0.4)) break;
        const c = s.bench.filter((x) => x.pos !== 'GK').map((x) => ({ x, v: x.ovr - KM.posPenalty(x.pos, p.role) })).sort((a, b) => b.v - a.v)[0];
        if (c && c.v >= p.ovr - p.pen - 7) { this.substitute(s.i, p, c.x); made++; }
      }
    }

    substitute(si, out, inn, replacing) {
      const s = this.sides[si];
      const idx = s.pl.indexOf(out), bi = s.bench.indexOf(inn);
      if (bi < 0 || s.subsLeft <= 0) return false;
      if (idx < 0 && !replacing) return false;
      const slotOf = replacing || out;
      if (replacing && replacing.role === 'GK') {
        // kaleci atıldı: bir oyuncu çıkıp yedek kaleci girer
        const oi = s.pl.indexOf(out);
        this.setSlot(inn, { p: 'GK', x: 0.5, d: 0.02 });
        inn.x = out.x; inn.y = out.y;
        s.pl[oi] = inn;
      } else {
        this.setSlot(inn, { p: slotOf.role, x: slotOf.sx, d: slotOf.sd }, slotOf.rk);
        inn.x = out.x; inn.y = out.y;
        s.pl[idx] = inn;
      }
      inn.played = true; inn.inMin = this.minute(); out.outMin = this.minute();
      const b = this.ball;
      if (b.owner === out) { b.owner = null; b.vx = b.vy = 0; b.k = 0.9; }
      if (b.pass && b.pass.to === out) b.pass.to = inn;
      s.bench.splice(bi, 1);
      s.off.push(out);
      s.subsLeft--;
      this.events.push({ type: 'sub', min: this.minute(), side: si, pid: inn.id, name: inn.name, out: out.name });
      this.say(`Oyuncu değişikliği (${s.short}): ${inn.name} girdi, ${out.name} çıktı.`, 'sub', si);
      return true;
    }

    setFormation(si, f, roles) {
      const s = this.sides[si];
      const slots = KM.FORMATIONS[f];
      if (!slots) return;
      s.formation = f;
      const pool = s.pl.slice();
      const used = new Set();
      const order = slots.map((x, i) => i).sort((a, b) => (slots[a].p === 'GK' ? -1 : 0) - (slots[b].p === 'GK' ? -1 : 0));
      const n = Math.min(pool.length, slots.length);
      let filled = 0;
      for (const i of order) {
        if (filled >= n) break;
        let best = null, bv = -1e9;
        for (const p of pool) {
          if (used.has(p)) continue;
          const v = p.ovr - KM.posPenalty(p.pos, slots[i].p) + (p.role === 'GK' && slots[i].p === 'GK' ? 50 : 0);
          if (v > bv) { bv = v; best = p; }
        }
        if (best) { used.add(best); this.setSlot(best, slots[i], roles && roles[i]); filled++; }
      }
    }

    // ---------- bitiş ----------
    finish() {
      this.over = true;
      const [h, a] = this.sides;
      this.say(`Maç sona erdi. ${h.name} ${h.goals}-${a.goals} ${a.name}`, 'end');
      this.flash = { text: 'MAÇ SONU', sub: `${h.goals} - ${a.goals}`, side: -1, until: this.t + 999 };
    }

    runToEnd() {
      let guard = 0;
      while (!this.over && guard++ < 200000) this.step();
      return this.result();
    }

    rating(p, s) {
      const o = this.opp(s);
      const won = s.goals > o.goals, lost = s.goals < o.goals;
      let r = 6.0 + p.g * 1.1 + p.as * 0.7 + p.on * 0.15 - (p.sh - p.on) * 0.05 + p.paOk * 0.025 - (p.pa - p.paOk) * 0.05 + p.tkOk * 0.15 + p.sv * 0.35 - p.lost * 0.04;
      r += won ? 0.35 : lost ? -0.3 : 0;
      const grp = KM.POS_GROUP[p.role];
      if (grp === 'K' || grp === 'D') r += o.goals === 0 ? 0.6 : -0.2 * o.goals;
      if (p.red) r -= 1.5;
      return Math.round(clamp(r, 3, 10) * 10) / 10;
    }

    result() {
      const [h, a] = this.sides;
      const tot = h.st.poss + a.st.poss || 1;
      const players = [];
      for (const s of this.sides)
        for (const p of [...s.pl, ...s.off, ...s.bench])
          players.push({ id: p.id, side: s.i, name: p.name, pos: p.role, played: p.played, energy: p.played ? p.energy : Math.min(100, p.startE + 10), g: p.g, a: p.as, rating: p.played ? this.rating(p, s) : 0, red: p.red });
      const stats = this.sides.map((s) => ({ ...s.st, xg: Math.round(s.st.xg * 100) / 100, zl: Math.round(s.st.zl), zc: Math.round(s.st.zc), zr: Math.round(s.st.zr), poss: Math.round((s.st.poss / tot) * 100) }));
      const endE = this.sides.map((s) => { const o = s.pl.filter((p) => p.role !== 'GK'); return Math.round(o.reduce((x, p) => x + p.energy, 0) / (o.length || 1)); });
      return { hg: h.goals, ag: a.goals, events: this.events, stats, players, tac: this.sides.map((s) => ({ ...s.tac })), form: this.sides.map((s) => s.formation), endE };
    }
  }

  KM.Match = Match;
  KM.DT = DT;
  KM.PITCH = { W, L, GW, BOX_D, BOX_HW };
})();
