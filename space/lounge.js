/* lounge.js v7 — 돈워너노우호 라운지 (우주 배경 + 내 우주인 만들기 5초 커스텀) */
(function () {
  'use strict';
  const D = window.DWK || {};
  const $ = (id) => document.getElementById(id);
  const ROLES = (D.world && Array.isArray(D.world.shipRoles) && D.world.shipRoles.length)
    ? D.world.shipRoles : ['탑승객', '짐검사원', '승무원'];

  const SUITS = [
    { id: 'white', label: '화이트', body: '#f1f5f9', shade: '#cbd5e1', trim: '#2563eb' },
    { id: 'orange', label: '오렌지', body: '#f97316', shade: '#c2410c', trim: '#fde68a' },
    { id: 'cobalt', label: '코발트', body: '#2563eb', shade: '#1d4ed8', trim: '#93c5fd' },
    { id: 'mint', label: '민트', body: '#10b981', shade: '#047857', trim: '#a7f3d0' },
    { id: 'obsidian', label: '옵시디언', body: '#1e293b', shade: '#0f172a', trim: '#38bdf8' },
    { id: 'pink', label: '로즈', body: '#ec4899', shade: '#be185d', trim: '#fbcfe8' },
  ];
  const VISORS = [
    { id: 'smile', label: '^ ^ 웃음' },
    { id: 'cool', label: '-_- 시크' },
    { id: 'wow', label: 'O_O 놀람' },
    { id: 'star', label: '★ 반짝' },
    { id: 'glass', label: '미러' },
  ];
  const ACCS = [
    { id: 'none', label: '없음' },
    { id: 'ant', label: '안테나' },
    { id: 'cat', label: '고양이 귀' },
    { id: 'crown', label: '왕관' },
    { id: 'sprout', label: '새싹' },
  ];

  let myAstro = { suit: 'cobalt', visor: 'smile', acc: 'ant' };
  let poll = { a: 264, b: 148, picked: null };
  let myRoleIdx = 1;

  function astroSVG(cfg) {
    const s = SUITS.find((x) => x.id === cfg.suit) || SUITS[0];
    let accSvg = '';
    if (cfg.acc === 'ant') {
      accSvg = `<line x1="32" y1="14" x2="32" y2="5" stroke="${s.trim}" stroke-width="2.6" stroke-linecap="round"/><circle cx="32" cy="4.5" r="2.8" fill="${s.trim}"/>`;
    } else if (cfg.acc === 'cat') {
      accSvg = `<polygon points="16,18 20,7 26,15" fill="${s.body}" stroke="${s.shade}" stroke-width="1.5"/><polygon points="48,18 44,7 38,15" fill="${s.body}" stroke="${s.shade}" stroke-width="1.5"/>`;
    } else if (cfg.acc === 'crown') {
      accSvg = `<polygon points="21,15 24,7 32,12 40,7 43,15" fill="#fbbf24" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/>`;
    } else if (cfg.acc === 'sprout') {
      accSvg = `<path d="M32 15 Q32 8 26 7 Q28 13 32 13 Q36 13 38 7 Q32 8 32 15Z" fill="#34d399"/>`;
    }
    let faceSvg = '';
    if (cfg.visor === 'smile') {
      faceSvg = `<path d="M22 33 Q25 29 28 33 M36 33 Q39 29 42 33" fill="none" stroke="#93c5fd" stroke-width="2.4" stroke-linecap="round"/>`;
    } else if (cfg.visor === 'cool') {
      faceSvg = `<line x1="21" y1="32" x2="28" y2="32" stroke="#93c5fd" stroke-width="2.6" stroke-linecap="round"/><line x1="36" y1="32" x2="43" y2="32" stroke="#93c5fd" stroke-width="2.6" stroke-linecap="round"/>`;
    } else if (cfg.visor === 'wow') {
      faceSvg = `<circle cx="25" cy="31" r="2.5" fill="#93c5fd"/><circle cx="39" cy="31" r="2.5" fill="#93c5fd"/><circle cx="32" cy="37" r="2" fill="#93c5fd"/>`;
    } else if (cfg.visor === 'star') {
      faceSvg = `<text x="25" y="35" text-anchor="middle" font-size="10" fill="#fde047">★</text><text x="39" y="35" text-anchor="middle" font-size="10" fill="#fde047">★</text>`;
    } else {
      faceSvg = `<path d="M21 26 L28 24 L24 35 Z" fill="rgba(255,255,255,.32)"/>`;
    }
    return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <rect width="64" height="64" fill="#0b1224"/>
      ${accSvg}
      <rect x="14" y="46" width="36" height="20" rx="11" fill="${s.body}"/>
      <rect x="24" y="51" width="16" height="6" rx="3" fill="${s.trim}"/>
      <rect x="12" y="14" width="40" height="35" rx="16" fill="${s.body}" stroke="${s.shade}" stroke-width="2"/>
      <rect x="17" y="21" width="30" height="21" rx="9" fill="#0f172a"/>
      ${faceSvg}
    </svg>`;
  }

  const messages = [
    { id: 1, medal: '선장', mcls: 'is-cap', name: '돈워너노우', avImg: 'img/profile.jpg', role: '', text: '방금 다음 편 렌더 끝났어. 오늘 저녁 7시 인스타에 올라가.', ups: 24, liked: false, time: '오전 3:08', isCap: true },
    { id: 2, medal: '선장', mcls: 'is-cap', name: '돈워너노우', avImg: 'img/profile.jpg', role: '', text: '그 전에 짐칸 심사 하나만: 브라키오사우루스 태워줄까 말까? 제일 웃긴 이유 다음 편에 넣을게.', ups: 41, liked: false, time: '오전 3:09', isCap: true },
    { id: 3, medal: '릴스 출연×2', mcls: 'is-reels', name: '우주감자', astro: { suit: 'orange', visor: 'wow', acc: 'ant' }, role: '짐검사원', text: '목이 12m라 천장 돔 깨짐ㅋㅋ', ups: 19, liked: false, time: '오전 3:11' },
    { id: 4, medal: '릴스 출연×2', mcls: 'is-reels', name: '우주감자', astro: { suit: 'orange', visor: 'wow', acc: 'ant' }, role: '짐검사원', text: '단, 기내식 샐러드 담당으로 채용하면 조건부 통과', ups: 38, liked: false, time: '오전 3:11' },
    { id: 5, medal: '행성 채택', mcls: 'is-planet', name: '달토끼', astro: { suit: 'pink', visor: 'smile', acc: 'cat' }, role: '승무원', text: '이미 엑스맥스 300 오토바이도 통과시켰는데 공룡만 막으면 형평성 논란남', ups: 14, liked: false, time: '오전 3:14' },
    { id: 6, medal: '주간 1위', mcls: 'is-top', name: '진족', astro: { suit: 'obsidian', visor: 'star', acc: 'crown' }, role: '탑승객', text: '궤도 착륙 8만점 찍었는데 공룡 무게 때문에 착륙 실패하면 책임져라', ups: 9, liked: false, time: '오전 3:17' },
    { id: 7, medal: '퍼스트', mcls: 'is-first', name: '감자튀김', astro: { suit: 'mint', visor: 'cool', acc: 'sprout' }, role: '짐검사원', text: '꼬리만 짐칸에 묶고 머리는 창밖으로 내놓고 가면 해결됨', ups: 12, liked: false, time: '오전 3:21' },
    { id: 8, medal: '퍼스트', mcls: 'is-first', name: '나', role: '짐검사원', text: '그럼 우주복 헬멧은 뭘로 씌움ㅋㅋ', ups: 3, liked: false, time: '오전 3:23', isMe: true },
  ];

  let toastT = null;
  function toast(t) {
    const el = $('toast'); clearTimeout(toastT);
    el.textContent = t; el.hidden = false;
    toastT = setTimeout(() => { el.hidden = true; }, 1900);
  }

  function nowLabel() {
    const d = new Date();
    const h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${m}`;
  }

  /* 스타일 전환 */
  document.querySelectorAll('.style-sw button').forEach((b) => {
    b.addEventListener('click', () => {
      document.documentElement.dataset.style = b.dataset.s;
      document.querySelectorAll('.style-sw button').forEach((x) => x.classList.toggle('on', x === b));
    });
  });

  /* AI 요약 바 */
  const sumToggle = $('sumToggle');
  const sumPanel = $('sumPanel');
  sumToggle.addEventListener('click', () => {
    const open = sumToggle.getAttribute('aria-expanded') === 'true';
    sumToggle.setAttribute('aria-expanded', String(!open));
    sumPanel.hidden = open;
  });

  /* 투표 */
  function renderPoll() {
    const tot = poll.a + poll.b;
    const pa = tot ? Math.round((poll.a / tot) * 100) : 50;
    const pb = 100 - pa;
    $('agTotal').textContent = `${tot.toLocaleString('ko-KR')}명`;
    $('barA').style.width = `${pa}%`;
    $('barB').style.width = `${pb}%`;
    document.querySelector('[data-opt="a"] em').textContent = `${pa}%`;
    document.querySelector('[data-opt="b"] em').textContent = `${pb}%`;
    document.querySelector('[data-opt="a"]').classList.toggle('on', poll.picked === 'a');
    document.querySelector('[data-opt="b"]').classList.toggle('on', poll.picked === 'b');
    $('sumLine').textContent = `브라키오사우루스 “목만 빼고 태우자” 우세 · 통과 ${pa}%`;
  }
  document.querySelectorAll('.poll-btn').forEach((b) => {
    b.addEventListener('click', () => {
      const k = b.dataset.opt;
      if (poll.picked === k) return;
      if (poll.picked) poll[poll.picked] = Math.max(0, poll[poll.picked] - 1);
      poll[k] += 1;
      poll.picked = k;
      renderPoll();
      toast(k === 'a' ? '「통과」에 투표했어' : '「탈락」에 투표했어');
    });
  });

  function scrollToBottom() {
    const st = $('stream');
    st.scrollTop = st.scrollHeight;
  }

  function renderMyAvatarBtn() {
    $('astroOpenBtn').innerHTML = astroSVG(myAstro);
    if ($('astroStage')) $('astroStage').innerHTML = astroSVG(myAstro);
    if ($('acRole')) $('acRole').textContent = ROLES[myRoleIdx];
  }

  /* 내 우주인 만들기 시트 */
  function buildPickers() {
    const sp = $('suitPicker');
    sp.replaceChildren(...SUITS.map((s) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sw' + (myAstro.suit === s.id ? ' on' : '');
      b.style.background = s.body;
      b.title = s.label;
      b.addEventListener('click', () => { myAstro.suit = s.id; buildPickers(); renderMyAvatarBtn(); });
      return b;
    }));
    const vp = $('visorPicker');
    vp.replaceChildren(...VISORS.map((v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt-btn' + (myAstro.visor === v.id ? ' on' : '');
      b.textContent = v.label;
      b.addEventListener('click', () => { myAstro.visor = v.id; buildPickers(); renderMyAvatarBtn(); });
      return b;
    }));
    const ap = $('accPicker');
    ap.replaceChildren(...ACCS.map((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt-btn' + (myAstro.acc === a.id ? ' on' : '');
      b.textContent = a.label;
      b.addEventListener('click', () => { myAstro.acc = a.id; buildPickers(); renderMyAvatarBtn(); });
      return b;
    }));
  }

  const sheet = $('astroSheet');
  $('astroOpenBtn').addEventListener('click', () => { buildPickers(); renderMyAvatarBtn(); sheet.hidden = false; });
  $('astroClose').addEventListener('click', () => { sheet.hidden = true; });
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.hidden = true; });
  $('astroSave').addEventListener('click', () => {
    sheet.hidden = true;
    renderMyAvatarBtn();
    toast('내 우주인이 저장됐어!');
  });

  function renderChat(keepScroll) {
    const list = $('chatList');
    let prevKey = '';
    list.replaceChildren(...messages.map((m) => {
      const key = `${m.isMe ? 'ME' : m.name}|${m.role}`;
      const isCont = key === prevKey;
      prevKey = key;

      const li = document.createElement('li');
      li.className = 'row'
        + (m.isMe ? ' is-me' : '')
        + (m.isCap ? ' is-cap' : '')
        + (isCont ? ' is-cont' : '');

      if (!m.isMe) {
        const av = document.createElement('div');
        av.className = 'avatar';
        if (m.avImg) {
          const img = document.createElement('img');
          img.src = m.avImg; img.alt = '';
          av.append(img);
        } else if (m.astro) {
          av.innerHTML = astroSVG(m.astro);
        } else {
          av.textContent = m.name.slice(0, 1);
        }
        li.append(av);
      }

      const col = document.createElement('div');
      col.className = 'col';

      if (!isCont) {
        const sender = document.createElement('div');
        sender.className = 'sender';
        if (m.medal) {
          const md = document.createElement('span');
          md.className = 'medal ' + (m.mcls || '');
          md.textContent = m.medal;
          sender.append(md);
        }
        const nm = document.createElement('span');
        nm.className = 's-name';
        nm.textContent = m.name;
        sender.append(nm);
        if (m.role) {
          const rl = document.createElement('span');
          rl.className = 's-role';
          rl.textContent = m.role;
          sender.append(rl);
        }
        col.append(sender);
      }

      const bwrap = document.createElement('div');
      bwrap.className = 'bwrap';

      const bub = document.createElement('div');
      bub.className = 'bubble';
      bub.textContent = m.text;
      bub.title = '눌러서 공감';
      bub.addEventListener('click', () => {
        m.liked = !m.liked;
        m.ups += m.liked ? 1 : -1;
        renderChat(true);
      });

      const meta = document.createElement('div');
      meta.className = 'meta-col';
      if (m.ups > 0) {
        const lk = document.createElement('button');
        lk.type = 'button';
        lk.className = 'like-chip' + (m.liked ? ' on' : '');
        lk.textContent = `↑ ${m.ups}`;
        lk.addEventListener('click', () => {
          m.liked = !m.liked;
          m.ups += m.liked ? 1 : -1;
          renderChat(true);
        });
        meta.append(lk);
      }
      const tm = document.createElement('span');
      tm.className = 'btime';
      tm.textContent = m.time;
      meta.append(tm);

      bwrap.append(bub, meta);
      col.append(bwrap);
      li.append(col);
      return li;
    }));
    if (!keepScroll) scrollToBottom();
  }

  $('roleBtn').addEventListener('click', () => {
    myRoleIdx = (myRoleIdx + 1) % ROLES.length;
    $('roleBtn').textContent = ROLES[myRoleIdx];
    if ($('acRole')) $('acRole').textContent = ROLES[myRoleIdx];
    toast(`내 역할 · ${ROLES[myRoleIdx]}`);
  });

  $('sendForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const txt = $('msgIn').value.trim();
    if (!txt) return;
    messages.push({
      id: Date.now(),
      medal: '퍼스트',
      mcls: 'is-first',
      name: '나',
      role: ROLES[myRoleIdx],
      text: txt,
      ups: 0,
      liked: false,
      time: nowLabel(),
      isMe: true,
    });
    $('msgIn').value = '';
    renderChat(false);
  });

  /* 은하수 별빛 캔버스 */
  (function initStars() {
    const cv = $('starCanvas');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const stars = Array.from({ length: 140 }, () => ({
      x: Math.random(), y: Math.random(),
      r: Math.random() < 0.14 ? 1.45 : (Math.random() < 0.45 ? 0.95 : 0.55),
      a: 0.25 + Math.random() * 0.7,
      tw: 0.6 + Math.random() * 1.8, ph: Math.random() * Math.PI * 2,
      vy: 0.000018 + Math.random() * 0.00003,
    }));
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, dpr = 1;
    function resize() {
      const rect = cv.parentElement.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, Math.round(rect.width));
      h = Math.max(1, Math.round(rect.height));
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);
    function frame(t) {
      ctx.clearRect(0, 0, w, h);
      const sec = t * 0.001;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (!reduce) { s.y -= s.vy; if (s.y < -0.02) { s.y = 1.02; s.x = Math.random(); } }
        const alpha = reduce ? s.a : s.a * (0.62 + 0.38 * Math.sin(sec * s.tw + s.ph));
        ctx.fillStyle = `rgba(232,242,255,${alpha.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill();
      }
      if (!reduce) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  })();

  buildPickers();
  renderMyAvatarBtn();
  renderPoll();
  renderChat(false);
})();
