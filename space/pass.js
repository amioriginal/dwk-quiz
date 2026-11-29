/* pass.js v6 — 돈워너노우호 실시간 3D 우주선·기내 좌석 줌인(KTX·항공식) + 메탈 보딩패스 + 팔로워 탑승권 조회 (2026-11-29)
   서버 RPC(Supabase anon · 표 직접 접근 차단):
     ship_cabin_map() / ship_cabin_claim(p_code, p_deck, p_label, p_token, p_pass_no) / ship_cabin_release(p_token)
     ship_pass(p_id) / ship_pass_yt(p_q) / ship_wall() / ship_wall_join(p_id) / ship_wall_join_yt(p_cid)
     ship_stats(id=1) */
(function () {
  'use strict';
  const D = window.DWK || {};
  const B = (D.world && D.world.backend) || {};
  const $ = (id) => document.getElementById(id);
  const nf = (x) => Math.round(+x || 0).toLocaleString('ko-KR');
  const seatNo = (n) => 'No.' + String(n).padStart(6, '0');
  const md = (s) => (typeof s === 'string' && s.length >= 10 ? s.slice(5, 10) : '');
  const ls = {
    get(k, d) { try { const v = localStorage.getItem('dwk_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('dwk_' + k, JSON.stringify(v)); } catch (e) { /* 무시 */ } },
  };
  const H = { apikey: B.anonKey, Authorization: `Bearer ${B.anonKey}`, 'content-type': 'application/json' };
  const call = async (path, opt = {}, ms = 7000) => {
    const ac = 'AbortController' in window ? new AbortController() : null;
    const t = setTimeout(() => ac && ac.abort(), ms);
    try {
      const r = await fetch(`${B.url}${path}`, { ...opt, headers: H, cache: 'no-store', signal: ac && ac.signal });
      if (!r.ok) throw new Error(String(r.status));
      return await r.json();
    } finally { clearTimeout(t); }
  };
  const rpc = (fn, body) => call(`/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(body || {}) });

  function getSeatToken() {
    let tok = ls.get('seat_tok', '');
    if (!tok || typeof tok !== 'string' || tok.length < 16) {
      const rand = (window.crypto && crypto.randomUUID)
        ? crypto.randomUUID().replace(/-/g, '')
        : (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2));
      tok = 'dwk_' + rand.slice(0, 32);
      ls.set('seat_tok', tok);
    }
    return tok;
  }

  let actx = null;
  function tick(freq = 640, dur = 0.035) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!actx) actx = new AC();
      if (actx.state === 'suspended') actx.resume();
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq, actx.currentTime);
      g.gain.setValueAtTime(0.055, actx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0008, actx.currentTime + dur);
      o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
    } catch (e) { /* 무음 */ }
  }

  // 좌석 지정 잠금 플래그 (30,000명 달성 시 해제 · 서버 ship_cabin_claim도 동시 잠금됨)
  const CABIN_LOCKED = true;

  // ── 상단 메인 모드 탭 (기본 = 내 탑승권 조회 · 두 번째 탭 = 3D 기내 미리보기) ──
  const paneSeat = $('paneSeat'), paneLookup = $('paneLookup');
  const tabSeat = $('tabSeat'), tabLookup = $('tabLookup');
  function setView(v) {
    const isSeat = v === 'seat';
    tabSeat.setAttribute('aria-selected', String(isSeat));
    tabLookup.setAttribute('aria-selected', String(!isSeat));
    paneSeat.classList.toggle('hidden', !isSeat);
    paneLookup.classList.toggle('hidden', isSeat);
    if (isSeat) {
      // hidden 해제 직후 3D 캔버스 크기 재측정 + 씬 동기화
      requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
        sync3D(selectedSeat ? selectedSeat.code : null);
      });
      syncDock();
    } else {
      $('mobDock').hidden = true;
    }
  }
  tabSeat.addEventListener('click', () => setView('seat'));
  tabLookup.addEventListener('click', () => setView('lookup'));
  const syncHashView = () => setView((location.hash === '#preview' || location.hash === '#seat') ? 'seat' : 'lookup');
  window.addEventListener('hashchange', syncHashView);
  syncHashView();

  const err = $('err');
  const showErr = (msg) => { err.textContent = msg; err.hidden = !msg; };
  if (!B.url || !B.anonKey) {
    showErr('지금은 명단을 불러올 수 없어.');
    $('go').disabled = true;
    $('seatRows').innerHTML = '<p class="seat-load">지금은 좌석 배치도를 불러올 수 없어.</p>';
    return;
  }

  // ── 1080×1350 SpaceX 탑승권 PNG 이미지 생성 ──
  function downloadBoardingCard(info, btnEl, defaultLabel) {
    try {
      const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
      const g = c.getContext('2d');
      const bg = g.createLinearGradient(0, 0, 0, 1350);
      bg.addColorStop(0, '#04060d'); bg.addColorStop(0.55, '#0b1224'); bg.addColorStop(1, '#030408');
      g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
      const gl1 = g.createRadialGradient(220, 250, 20, 220, 250, 520);
      gl1.addColorStop(0, 'rgba(105, 228, 255, 0.16)'); gl1.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl1; g.fillRect(0, 0, 1080, 1350);
      const gl2 = g.createRadialGradient(860, 1080, 20, 860, 1080, 520);
      gl2.addColorStop(0, 'rgba(252, 61, 33, 0.14)'); gl2.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl2; g.fillRect(0, 0, 1080, 1350);
      for (let i = 0; i < 65; i++) {
        const sx = ((i * 197 + 43) % 1040) + 20, sy = ((i * 313 + 71) % 1310) + 20, sr = (i % 3 === 0 ? 2.2 : 1.3);
        g.fillStyle = `rgba(240,244,255,${0.25 + (i % 5) * 0.14})`;
        g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
      }
      const x0 = 72, y0 = 170, pw = 936, ph = 1000, r = 24;
      g.save();
      g.beginPath();
      g.moveTo(x0 + r, y0); g.lineTo(x0 + pw - r, y0); g.quadraticCurveTo(x0 + pw, y0, x0 + pw, y0 + r);
      g.lineTo(x0 + pw, y0 + 686); g.arc(x0 + pw, y0 + 722, 36, -Math.PI / 2, Math.PI / 2, true);
      g.lineTo(x0 + pw, y0 + ph - r); g.quadraticCurveTo(x0 + pw, y0 + ph, x0 + pw - r, y0 + ph);
      g.lineTo(x0 + r, y0 + ph); g.quadraticCurveTo(x0, y0 + ph, x0, y0 + ph - r);
      g.lineTo(x0, y0 + 758); g.arc(x0, y0 + 722, 36, Math.PI / 2, -Math.PI / 2, true);
      g.lineTo(x0, y0 + r); g.quadraticCurveTo(x0, y0, x0 + r, y0); g.closePath();
      g.fillStyle = 'rgba(11, 16, 29, 0.94)'; g.fill();
      g.lineWidth = 2; g.strokeStyle = 'rgba(240, 240, 250, 0.28)'; g.stroke();
      g.restore();

      const foil = g.createLinearGradient(x0 + 56, 0, x0 + pw - 56, 0);
      foil.addColorStop(0, '#69e4ff'); foil.addColorStop(0.5, '#b794ff'); foil.addColorStop(1, '#f6c866');
      g.fillStyle = foil; g.fillRect(x0 + 56, y0 + 52, pw - 112, 6);
      g.fillStyle = '#fc3d21'; g.beginPath(); g.arc(x0 + 68, y0 + 114, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(240,240,250,0.84)'; g.font = '700 28px Pretendard, -apple-system, sans-serif';
      g.fillText("DON'T WANNA KNOW · BOARDING PASS", x0 + 94, y0 + 124);

      g.fillStyle = 'rgba(240,240,250,0.62)'; g.font = '600 34px Pretendard, -apple-system, sans-serif';
      g.fillText(info.label, x0 + 56, y0 + 244);

      g.fillStyle = '#f0f0fa'; g.font = '800 120px Pretendard, -apple-system, sans-serif';
      g.fillText(info.mainBig, x0 + 52, y0 + 392);

      g.fillStyle = '#69e4ff'; g.font = '700 34px Pretendard, -apple-system, sans-serif';
      g.fillText(info.subLine, x0 + 56, y0 + 474);

      if (info.extra1) {
        g.fillStyle = 'rgba(240,240,250,0.9)'; g.font = '600 32px Pretendard, -apple-system, sans-serif';
        g.fillText(info.extra1, x0 + 56, y0 + 554);
      }
      if (info.extra2) {
        g.fillStyle = 'rgba(240,240,250,0.68)'; g.font = '500 28px Pretendard, -apple-system, sans-serif';
        g.fillText(info.extra2, x0 + 56, y0 + 616);
      }

      g.strokeStyle = 'rgba(240,240,250,0.22)'; g.lineWidth = 2; g.setLineDash([12, 12]);
      g.beginPath(); g.moveTo(x0 + 56, y0 + 722); g.lineTo(x0 + pw - 56, y0 + 722); g.stroke();
      g.setLineDash([]);

      g.fillStyle = 'rgba(240,240,250,0.58)'; g.font = '500 26px Pretendard, -apple-system, sans-serif';
      g.fillText('FLIGHT DWK-01 · EARTH → NEW PLANET', x0 + 56, y0 + 826);
      g.fillStyle = '#f0f0fa'; g.font = '700 32px Pretendard, -apple-system, sans-serif';
      g.fillText('dontwannaknow.kr', x0 + 56, y0 + 892);

      const a = document.createElement('a');
      a.download = `돈워너노우호_${info.mainBig.replace(/[^0-9A-Za-z]/g, '')}.png`;
      a.href = c.toDataURL('image/png');
      document.body.appendChild(a); a.click(); a.remove();
      if (btnEl && btnEl.firstChild) {
        btnEl.firstChild.textContent = '저장했어 ✓';
        setTimeout(() => { btnEl.firstChild.textContent = defaultLabel; }, 2400);
      }
    } catch (e) { showErr('이미지 저장에 실패했어. 화면을 캡처해 줘.'); }
  }

  async function copyText(line, btnEl, defaultLabel) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(line);
      else {
        const ta = document.createElement('textarea'); ta.value = line;
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      }
      if (btnEl) {
        btnEl.textContent = '복사했어 ✓';
        setTimeout(() => { btnEl.textContent = defaultLabel; }, 2400);
      }
    } catch (e) { showErr('복사에 실패했어. 직접 선택해서 복사해 줘.'); }
  }

  // ══════════════════════════════════════════════════════════════
  // ① 3D 우주선 + KTX/항공식 실시간 기내 좌석 선택
  // ══════════════════════════════════════════════════════════════
  const DECKS = [
    {
      id: 1, code: 'DECK 01', cls: 'FIRST SUITE', name: '퍼스트 브릿지', short: '1~6열 · 1-2-1',
      desc: '조종석 바로 뒤 1-2-1 프라이빗 스위트 · 전담 우주 현창',
      accent: '#f6c866', rows: [1, 6],
      layout: ['A', '|', 'B', 'C', '|', 'D'],
      gridCols: '22px 1fr 16px 1fr 1fr 16px 1fr',
      windows: ['A', 'D'], aisles: ['B', 'C'],
      divAfter: null
    },
    {
      id: 2, code: 'DECK 02', cls: 'PANORAMA BIZ', name: '파노라마 비즈니스', short: '7~14열 · 2-2',
      desc: '천장 유리 스타라이트 돔 개방 · 2-2 무중력 리클라이너',
      accent: '#69e4ff', rows: [7, 14],
      layout: ['A', 'B', '|', 'C', 'D'],
      gridCols: '22px 1fr 1fr 22px 1fr 1fr',
      windows: ['A', 'D'], aisles: ['B', 'C'],
      divAfter: { row: 10, cls: '', left: '✦ 유리 천창 · STARLIGHT DOME', right: 'OBSERVATORY ✦' }
    },
    {
      id: 3, code: 'DECK 03', cls: 'MAIN ARENA', name: '메인 아레나 홀', short: '15~26열 · 3-3',
      desc: '중앙 광폭 3-3 크루 좌석 · 21열 비상구 광폭 레그룸',
      accent: '#dce8ff', rows: [15, 26],
      layout: ['A', 'B', 'C', '|', 'D', 'E', 'F'],
      gridCols: '22px 1fr 1fr 1fr 18px 1fr 1fr 1fr',
      windows: ['A', 'F'], aisles: ['C', 'D'],
      divAfter: { row: 20, cls: 'exit', left: '◀ 비상구 EXIT (광폭 레그룸)', right: 'EXIT 비상구 ▶' }
    },
    {
      id: 4, code: 'DECK 04', cls: 'STAR LOUNGE', name: '스타 라운지', short: '27~34열 · 2-3-2',
      desc: '후미 델타 날개·이온 엔진 직관 · 2-3-2 소셜 라운지',
      accent: '#ba92ff', rows: [27, 34],
      layout: ['A', 'B', '|', 'C', 'D', 'E', '|', 'F', 'G'],
      gridCols: '22px 1fr 1fr 10px 1fr 1fr 1fr 10px 1fr 1fr',
      windows: ['A', 'G'], aisles: ['B', 'C', 'E', 'F'],
      divAfter: null
    }
  ];

  const deckSeatTotal = (dk) => (dk.rows[1] - dk.rows[0] + 1) * dk.layout.filter((x) => x !== '|').length;
  const deckById = (id) => DECKS.find((d) => d.id === id) || DECKS[0];

  function seatDetail(dk, row, col) {
    const isWin = dk.windows.includes(col);
    const isLeft = col === 'A' || col === 'B' || (dk.id === 3 && col === 'C');
    const isAisle = dk.aisles.includes(col);
    const sideLabel = isWin ? (col === 'A' ? '좌현 창가석' : '우현 창가석') : (isAisle ? '통로석' : '중앙석');
    const winView = col === 'A'
      ? '토성형 링 행성 직관 · 1:1 전담 우주 현창'
      : (isWin ? '자수정 쌍성 & 황금 위성 뷰 · 1:1 전담 우주 현창' : (isAisle ? 'LED 중앙 통로 · 빠른 라운지 이동' : '무중력 중앙 안정 코어'));
    const extras = [];
    if (dk.id === 1 && row === 1) extras.push('조종석 최전열 스위트');
    if (dk.id === 2) extras.push('천장 별빛 유리 돔');
    if (dk.id === 3 && row === 21) extras.push('비상구 광폭 레그룸 140cm');
    if (dk.id === 4) extras.push('후미 추진광 직관');
    return {
      isWin, isLeft, sideLabel,
      short: `${sideLabel} · ${extras[0] || dk.name}`,
      full: [winView, ...extras].join(' · ')
    };
  }

  let activeDeck = 1;
  let occupied = new Map();
  let selectedSeat = null; // { code, deck, row, col }
  let mySeat = ls.get('my_cabin_seat', null);
  let linkedPassNo = null;

  const deckTabsEl = $('deckTabs');
  const colHeadEl = $('colHead');
  const seatRowsEl = $('seatRows');
  const seatInfoEl = $('seatInfo');
  const fuselageEl = $('fuselage');
  const stubCode = $('stubCode'), stubDeck = $('stubDeck'), stubPerk = $('stubPerk'), stubClassTag = $('stubClassTag'), stubStatus = $('stubStatus'), stubLinked = $('stubLinked');
  const holderIn = $('holderIn'), claimErr = $('claimErr'), claimBtn = $('claimBtn');
  const myConfirmed = $('myConfirmed'), mcSeat = $('mcSeat'), mcHolder = $('mcHolder'), mySeatJump = $('mySeatJump');
  const mobDock = $('mobDock'), mdCode = $('mdCode'), mdDeck = $('mdDeck'), mdPerk = $('mdPerk');
  const s3dPovLabel = $('s3dPovLabel'), s3dSpecTitle = $('s3dSpecTitle'), s3dSpecSub = $('s3dSpecSub');
  const modeBtns = [...document.querySelectorAll('.s3d-m')];

  const showClaimErr = (msg) => { claimErr.textContent = msg || ''; claimErr.hidden = !msg; };
  const showSeatInfo = (msg) => { seatInfoEl.textContent = msg || ''; seatInfoEl.hidden = !msg; };

  // 3D 시점 HUD 업데이트 & 연동
  function sync3D(autoFocusCode = null) {
    const api = window.DWK_CABIN_3D;
    if (api) {
      api.sync({
        deckId: activeDeck,
        occupiedMap: occupied,
        selectedCode: selectedSeat ? selectedSeat.code : null,
        myCode: mySeat ? mySeat.code : null
      });
      if (autoFocusCode) api.focusSeat(autoFocusCode, true);
    }
    update3DHud();
  }

  function update3DHud() {
    const mode = window.DWK_CABIN_3D ? window.DWK_CABIN_3D.getViewMode() : 'exterior';
    modeBtns.forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    const dk = deckById(activeDeck);
    const focus = selectedSeat || (mySeat && mySeat.deck === activeDeck ? parseCode(mySeat.code, mySeat.deck) : null);

    if (mode === 'exterior') {
      s3dPovLabel.textContent = `STARSHIP DWK-01 · ${dk.code} 외관`;
      s3dSpecTitle.textContent = focus
        ? `${dk.code} · ${focus.code} 선택됨 — 좌석 내부 시점으로 들어가 보세요`
        : `우주선 구역을 고르고 아래 배치도에서 좌석을 눌러 보세요`;
      s3dSpecSub.textContent = dk.desc;
    } else if (focus) {
      const det = seatDetail(deckById(focus.deck), focus.row, focus.col);
      s3dPovLabel.textContent = mode === 'window'
        ? `${focus.code} 창밖 우주 뷰 · ${det.sideLabel}`
        : `${deckById(focus.deck).code} · ${focus.code} 기내 시점`;
      s3dSpecTitle.textContent = `${focus.code} · ${det.short}`;
      s3dSpecSub.textContent = det.full;
    } else {
      s3dPovLabel.textContent = `${dk.code} · ${dk.name} 기내 시점`;
      s3dSpecTitle.textContent = `${dk.code} ${dk.name} 내부`;
      s3dSpecSub.textContent = dk.desc;
    }
  }

  function parseCode(code, deckId) {
    const m = String(code || '').match(/^(\d+)([A-G])$/);
    if (!m) return null;
    return { code, deck: deckId, row: +m[1], col: m[2] };
  }

  // 3D 카메라 모드 버튼 클릭
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mode;
      tick(620, 0.03);
      if (window.DWK_CABIN_3D) {
        if ((m === 'seat' || m === 'window') && !selectedSeat && !mySeat) {
          // 아직 좌석 미선택이면 현재 구역 첫 번째 빈 창가석에 자동 포커스
          const firstWin = findRecommendedSeat(activeDeck);
          if (firstWin) {
            selectedSeat = firstWin;
            renderCabin(); syncStub(); syncDock();
            window.DWK_CABIN_3D.sync({ deckId: activeDeck, occupiedMap: occupied, selectedCode: firstWin.code, myCode: mySeat ? mySeat.code : null });
          }
        }
        window.DWK_CABIN_3D.setViewMode(m);
      }
      update3DHud();
    });
  });

  window.addEventListener('dwk-3d-ready', () => sync3D());
  window.addEventListener('dwk-3d-mode', () => update3DHud());
  window.addEventListener('dwk-3d-pick', (ev) => {
    const code = ev.detail && ev.detail.code;
    if (!code) return;
    handleSeatClick(code, activeDeck, false);
  });

  // 동적 벡터 바코드 렌더링
  function renderBarcode(seedStr) {
    const wrap = $('bcBars');
    if (!wrap) return;
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 42; i++) {
      h ^= (i * 37 + 13); h = Math.imul(h, 16777619);
      const bar = document.createElement('i');
      const w = (Math.abs(h) % 3 === 0) ? 3 : ((Math.abs(h) % 2 === 0) ? 2 : 1);
      bar.style.width = w + 'px';
      bar.style.opacity = (0.45 + ((Math.abs(h >> 4) % 5) * 0.13)).toFixed(2);
      frag.appendChild(bar);
    }
    wrap.replaceChildren(frag);
    $('bcCode').textContent = seedStr;
  }

  function renderDeckTabs() {
    let totalAll = 0, remAll = 0;
    deckTabsEl.replaceChildren(...DECKS.map((dk) => {
      const total = deckSeatTotal(dk);
      let taken = 0;
      occupied.forEach((s) => { if (s.deck === dk.id) taken++; });
      const rem = Math.max(0, total - taken);
      totalAll += total; remAll += rem;
      const pct = Math.round((taken / total) * 100);
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'deck-btn';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(dk.id === activeDeck));
      b.style.setProperty('--accent', dk.accent);
      b.innerHTML = `<span class="dk-top"><span class="dk-id">${dk.code}</span><span class="dk-rem">${rem}/${total}석</span></span>`
        + `<b>${dk.name}</b><small>${dk.short}</small><span class="dk-bar"><i style="width:${Math.max(4, pct)}%"></i></span>`;
      b.addEventListener('click', () => {
        if (activeDeck !== dk.id) {
          activeDeck = dk.id;
          tick(520, 0.03);
          renderDeckTabs();
          renderCabin();
          sync3D();
        }
      });
      return b;
    }));
    $('smRemain').textContent = `${remAll} / ${totalAll}석 남음`;
  }

  function handleSeatClick(code, deckId, scrollMobile = true) {
    const dk = deckById(deckId);
    const parsed = parseCode(code, deckId);
    if (!parsed) return;
    const occ = occupied.get(code);
    const isMine = mySeat && mySeat.code === code;
    showClaimErr('');
    if (occ && !isMine && !CABIN_LOCKED) {
      tick(260, 0.04);
      const ptxt = occ.pass_no ? ` · ${seatNo(occ.pass_no)}` : '';
      const cap = code === '1A' ? ' (선장석)' : '';
      showSeatInfo(`${code} 좌석은 이미 ${occ.label}${cap}${ptxt} 님이 탑승 중이야. 다른 빈 좌석을 골라 봐!`);
      return;
    }
    tick(740, 0.04);
    selectedSeat = parsed;
    if (occ && CABIN_LOCKED) {
      const cap = code === '1A' ? ' (선장석)' : '';
      showSeatInfo(`${code}${cap} 좌석 3D 시점 미리보기 중 · 실제 좌석 지정은 30,000명 달성 시 열려요.`);
    } else {
      showSeatInfo('');
    }
    renderCabin();
    syncStub();
    syncDock();
    sync3D(code);
    if (scrollMobile && window.innerWidth < 900) {
      $('ship3dStage').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function renderCabin() {
    const dk = deckById(activeDeck);
    fuselageEl.dataset.deck = String(dk.id);
    $('deckTitle').textContent = `${dk.code} · ${dk.name}`;
    $('deckMeta').textContent = dk.desc;

    colHeadEl.style.gridTemplateColumns = dk.gridCols;
    colHeadEl.replaceChildren();
    const blank = document.createElement('span'); blank.textContent = '열'; colHeadEl.appendChild(blank);
    dk.layout.forEach((c) => {
      const sp = document.createElement('span');
      if (c === '|') { sp.className = 'aisle'; sp.textContent = '통로'; }
      else { sp.textContent = c + (dk.windows.includes(c) ? '·창' : ''); }
      colHeadEl.appendChild(sp);
    });

    const frag = document.createDocumentFragment();
    for (let r = dk.rows[0]; r <= dk.rows[1]; r++) {
      const rowEl = document.createElement('div');
      rowEl.className = 'seat-row';
      rowEl.style.gridTemplateColumns = dk.gridCols;

      const rn = document.createElement('span');
      rn.className = 'row-no'; rn.textContent = String(r);
      rowEl.appendChild(rn);

      dk.layout.forEach((c) => {
        if (c === '|') {
          const gap = document.createElement('span'); gap.className = 'aisle-gap';
          rowEl.appendChild(gap);
          return;
        }
        const code = `${r}${c}`;
        const occ = occupied.get(code);
        const isMine = mySeat && mySeat.code === code;
        const isSel = selectedSeat && selectedSeat.code === code;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `seat d${dk.id}`;
        btn.textContent = code;
        if (isMine) btn.classList.add('mine');
        else if (occ) { btn.classList.add('taken'); if (code === '1A') btn.classList.add('captain'); }
        if (isSel) btn.classList.add('selected');

        const statusTxt = isMine ? '내 확정 좌석' : (occ ? `탑승 완료 (${occ.label})` : '선택 가능');
        btn.setAttribute('aria-label', `${dk.code} ${code} 좌석 · ${statusTxt}`);
        btn.addEventListener('click', () => handleSeatClick(code, dk.id, false));
        rowEl.appendChild(btn);
      });

      frag.appendChild(rowEl);
      if (dk.divAfter && dk.divAfter.row === r) {
        const div = document.createElement('div');
        div.className = 'cabin-div' + (dk.divAfter.cls ? ' ' + dk.divAfter.cls : '');
        div.innerHTML = `<span>${dk.divAfter.left}</span><span>${dk.divAfter.right}</span>`;
        frag.appendChild(div);
      }
    }
    seatRowsEl.removeAttribute('aria-busy');
    seatRowsEl.replaceChildren(frag);
  }

  function syncDock() {
    if (!selectedSeat || paneSeat.classList.contains('hidden')) {
      mobDock.hidden = true;
      return;
    }
    const dk = deckById(selectedSeat.deck);
    const det = seatDetail(dk, selectedSeat.row, selectedSeat.col);
    mdCode.textContent = selectedSeat.code;
    mdDeck.textContent = `${dk.code} · ${dk.name}`;
    mdPerk.textContent = det.short;
    mobDock.hidden = false;
  }

  $('mdGo').addEventListener('click', () => {
    if (CABIN_LOCKED) {
      if (window.DWK_CABIN_3D) window.DWK_CABIN_3D.setViewMode('window');
      $('ship3dStage').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    $('seatStub').scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => holderIn.focus(), 320);
  });

  function syncStub() {
    const dk = selectedSeat ? deckById(selectedSeat.deck) : (mySeat ? deckById(mySeat.deck) : null);
    if (selectedSeat) {
      const sameAsMine = mySeat && mySeat.code === selectedSeat.code;
      const det = seatDetail(dk, selectedSeat.row, selectedSeat.col);
      stubCode.textContent = selectedSeat.code;
      stubClassTag.textContent = dk.cls;
      stubClassTag.style.color = dk.accent;
      stubDeck.textContent = `${dk.code} · ${dk.name}`;
      stubPerk.textContent = det.full;
      stubStatus.textContent = CABIN_LOCKED ? '🔒 미리보기 중 · 3만 명 오픈' : (sameAsMine ? '내 확정 좌석' : '선택 중 · 확정 대기');
      stubStatus.className = 'stub-pill ' + (CABIN_LOCKED ? 'on' : (sameAsMine ? 'ok' : 'on'));
      claimBtn.disabled = CABIN_LOCKED;
      claimBtn.firstChild.textContent = CABIN_LOCKED ? '🔒 30,000명 달성 시 좌석 지정 오픈' : (sameAsMine ? `${selectedSeat.code} 탑승자 이름 수정` : (mySeat ? `${selectedSeat.code}로 좌석 변경하기` : `${selectedSeat.code} 좌석 확정하기`));
      renderBarcode(`DWK-01 · ${dk.code.replace(' ', '')}-${selectedSeat.code} · PREVIEW`);
    } else if (mySeat && !CABIN_LOCKED) {
      const m = parseCode(mySeat.code, mySeat.deck);
      const det = m ? seatDetail(dk, m.row, m.col) : null;
      stubCode.textContent = mySeat.code;
      stubClassTag.textContent = dk.cls;
      stubClassTag.style.color = dk.accent;
      stubDeck.textContent = `${dk.code} · ${dk.name}`;
      stubPerk.textContent = det ? det.full : dk.name;
      stubStatus.textContent = '탑승 확정 완료';
      stubStatus.className = 'stub-pill ok';
      claimBtn.disabled = true;
      claimBtn.firstChild.textContent = '다른 빈 좌석을 누르면 변경할 수 있어';
      renderBarcode(`DWK-01 · ${dk.code.replace(' ', '')}-${mySeat.code} · CONFIRMED`);
    } else {
      stubCode.textContent = '--';
      stubClassTag.textContent = CABIN_LOCKED ? '3D PREVIEW' : 'SELECT SEAT';
      stubClassTag.style.color = '';
      stubDeck.textContent = '배치도에서 좌석을 골라 봐';
      stubPerk.textContent = '창가석을 누르면 3D 기내로 줌인해 우주 현창 뷰를 미리 볼 수 있어';
      stubStatus.textContent = CABIN_LOCKED ? '🔒 3만 명 달성 시 오픈' : '좌석 선택 대기';
      stubStatus.className = 'stub-pill';
      claimBtn.disabled = true;
      claimBtn.firstChild.textContent = CABIN_LOCKED ? '🔒 30,000명 달성 시 좌석 지정 오픈' : '좌석을 먼저 선택해 줘';
      renderBarcode('DWK-01 · LOCKED · 30K');
    }

    if (linkedPassNo) {
      stubLinked.textContent = `팔로워 탑승권 ${seatNo(linkedPassNo)} 연동됨 · 탑승권 이미지에 함께 새겨져`;
      stubLinked.hidden = false;
    } else {
      stubLinked.hidden = true;
    }

    if (mySeat) {
      const mdk = deckById(mySeat.deck);
      mcSeat.textContent = `${mdk.code} · ${mySeat.code} (${mdk.name})`;
      mcHolder.textContent = mySeat.label + (mySeat.pass_no ? ` · ${seatNo(mySeat.pass_no)}` : '');
      myConfirmed.hidden = false;
      mySeatJump.hidden = false;
      mySeatJump.textContent = `내 좌석 ${mySeat.code}`;
    } else {
      myConfirmed.hidden = true;
      mySeatJump.hidden = true;
    }
  }

  function renderRecent(list) {
    const totalSeats = DECKS.reduce((a, d) => a + deckSeatTotal(d), 0);
    $('cabinCount').textContent = CABIN_LOCKED ? '3만 명 오픈 예정' : `${list.length} / ${totalSeats}석 탑승`;
    $('cabinBadge').textContent = CABIN_LOCKED ? '3만 명 오픈' : `${totalSeats - list.length}석`;
    const ul = $('recentSeats');
    const items = list.slice(0, 12).map((s) => {
      const li = document.createElement('li');
      const dk = deckById(s.deck);
      const b = document.createElement('b'); b.textContent = s.code;
      const sp = document.createElement('span'); sp.textContent = s.label;
      const sm = document.createElement('small'); sm.textContent = dk.code;
      li.append(b, sp, sm);
      return li;
    });
    ul.replaceChildren(...items);
  }

  function findRecommendedSeat(deckId) {
    const dk = deckById(deckId);
    const cols = dk.layout.filter((x) => x !== '|');
    const order = [...dk.windows, ...dk.aisles, ...cols.filter((c) => !dk.windows.includes(c) && !dk.aisles.includes(c))];
    for (const c of order) {
      for (let r = dk.rows[0]; r <= dk.rows[1]; r++) {
        const code = `${r}${c}`;
        if (!occupied.has(code)) return { code, deck: dk.id, row: r, col: c };
      }
    }
    return null;
  }

  async function loadCabinMap() {
    try {
      const r = await rpc('ship_cabin_map', {});
      if (!r || !r.ok) throw new Error('bad');
      const list = Array.isArray(r.seats) ? r.seats : [];
      occupied = new Map();
      list.forEach((s) => occupied.set(s.code, s));
      if (mySeat && !occupied.has(mySeat.code)) {
        mySeat = null; ls.set('my_cabin_seat', null);
      }
      renderDeckTabs();
      renderCabin();
      renderRecent(list);
      syncStub();
      syncDock();
      sync3D();
    } catch (e) {
      seatRowsEl.removeAttribute('aria-busy');
      seatRowsEl.innerHTML = '<p class="seat-load">실시간 좌석 현황을 못 불러왔어. 새로고침해 줘.</p>';
    }
  }

  $('autoPickBtn').addEventListener('click', () => {
    const found = findRecommendedSeat(activeDeck);
    if (!found) {
      showSeatInfo(`${deckById(activeDeck).name} 구역은 만석이야! 다른 구역을 눌러 빈 좌석을 찾아 봐.`);
      return;
    }
    const dk = deckById(activeDeck);
    const det = seatDetail(dk, found.row, found.col);
    tick(820, 0.05);
    selectedSeat = found;
    showSeatInfo(`최적 창가석 ${found.code} (${det.short}) 선택! 위 3D 화면에서 좌석 시점과 창밖 우주를 확인해 봐.`);
    renderCabin();
    syncStub();
    syncDock();
    sync3D(found.code);
  });

  mySeatJump.addEventListener('click', () => {
    if (!mySeat) return;
    activeDeck = mySeat.deck;
    renderDeckTabs();
    renderCabin();
    sync3D(mySeat.code);
    $('ship3dStage').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  $('claimForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (CABIN_LOCKED) return showClaimErr('좌석 지정은 30,000명 탑승 달성 시 열립니다.');
    if (!selectedSeat) return showClaimErr('먼저 배치도에서 빈 좌석을 눌러 줘.');
    const label = holderIn.value.trim().replace(/\s+/g, ' ');
    if (!label) { holderIn.focus(); return showClaimErr('탑승자 이름이나 @인스타 아이디를 적어 줘.'); }
    if (label.length > 24) return showClaimErr('이름은 24자 이내로 적어 줘.');

    showClaimErr('');
    claimBtn.disabled = true;
    claimBtn.firstChild.textContent = '좌석 확정 중…';
    try {
      const tok = getSeatToken();
      const r = await rpc('ship_cabin_claim', {
        p_code: selectedSeat.code,
        p_deck: selectedSeat.deck,
        p_label: label,
        p_token: tok,
        p_pass_no: linkedPassNo
      });
      if (!r || !r.ok) {
        const why = r && r.why;
        if (why === 'taken') {
          showClaimErr('방금 다른 탑승객이 먼저 선택했어! 배치도를 새로고침했으니 다른 좌석을 골라 줘.');
          selectedSeat = null;
          await loadCabinMap();
        } else if (why === 'bad') {
          showClaimErr('욕설·연락처·외부 링크는 넣을 수 없어.');
        } else if (why === 'busy') {
          showClaimErr('지금 탑승객이 몰려 있어. 잠시 뒤에 다시 눌러 줘.');
        } else {
          showClaimErr('좌석을 확정하지 못했어. 입력을 다시 확인해 줘.');
        }
        return;
      }
      tick(980, 0.08);
      mySeat = { code: r.code, deck: r.deck, label: r.label, pass_no: r.pass_no || linkedPassNo || null };
      ls.set('my_cabin_seat', mySeat);
      ls.set('cabin_holder', r.label);
      selectedSeat = null;
      showSeatInfo(`확정 완료! ${deckById(r.deck).code} · ${r.code} 좌석에 ${r.label} 님 이름이 새겨졌어.`);
      await loadCabinMap();
    } catch (e) {
      showClaimErr('서버 연결이 불안정해. 잠시 뒤에 다시 눌러 줘.');
    } finally {
      syncStub();
      syncDock();
    }
  });

  $('releaseSeat').addEventListener('click', async () => {
    if (!mySeat) return;
    $('releaseSeat').disabled = true;
    try {
      await rpc('ship_cabin_release', { p_token: getSeatToken() });
      mySeat = null;
      selectedSeat = null;
      ls.set('my_cabin_seat', null);
      showSeatInfo('선택했던 좌석을 취소했어. 원하면 새 좌석을 다시 고를 수 있어.');
      await loadCabinMap();
    } catch (e) {
      showClaimErr('취소에 실패했어. 잠시 뒤에 다시 눌러 줘.');
    } finally {
      $('releaseSeat').disabled = false;
    }
  });

  $('saveCabinCard').addEventListener('click', () => {
    if (!mySeat) return;
    const dk = deckById(mySeat.deck);
    const m = parseCode(mySeat.code, mySeat.deck);
    const det = m ? seatDetail(dk, m.row, m.col) : null;
    downloadBoardingCard({
      label: mySeat.label,
      mainBig: `${dk.code} · ${mySeat.code}`,
      subLine: det ? det.short : dk.name,
      extra1: mySeat.pass_no ? `팔로워 탑승 번호 · ${seatNo(mySeat.pass_no)}` : (det ? det.full.slice(0, 34) : '실시간 지정 좌석 탑승권'),
      extra2: '돈워너노우호 출발 대기 중'
    }, $('saveCabinCard'), '탑승권 이미지 저장');
  });
  $('copyCabinLine').addEventListener('click', () => {
    if (!mySeat) return;
    const dk = deckById(mySeat.deck);
    const line = [`돈워너노우호 ${dk.code} ${mySeat.code} (${dk.name})`, mySeat.label, mySeat.pass_no && seatNo(mySeat.pass_no), 'dontwannaknow.kr'].filter(Boolean).join(' · ');
    copyText(line, $('copyCabinLine'), '한 줄 복사');
  });

  const savedHolder = ls.get('cabin_holder', '') || (mySeat && mySeat.label) || '';
  if (savedHolder) holderIn.value = savedHolder;

  // ══════════════════════════════════════════════════════════════
  // ② 팔로워·구독자 순서 탑승권 조회 (기존 기능 100% 유지)
  // ══════════════════════════════════════════════════════════════
  const ID_RE = /^[a-z0-9._]{1,30}$/;
  const clean = (v) => {
    let s = String(v || '').trim().toLowerCase();
    const m = s.match(/instagram\.com\/([a-z0-9._]{1,30})/); if (m) s = m[1];
    return s.replace(/^@+/, '').replace(/\s+/g, '');
  };

  let mode = ls.get('pass_src', 'ig') === 'yt' ? 'yt' : 'ig';
  const idIn = $('idIn');
  const ticket = $('ticket'), tSeat = $('tSeat'), tClass = $('tClass'), tBag = $('tBag'), tNote = $('tNote'), tShare = $('tShare'), tActs = $('tActs'), wallBtn = $('wallJoin'), saveBtn = $('saveCard'), copyBtn = $('copyLine');
  let cur = null;
  let cardInfo = null;

  const setMode = (m, keep) => {
    mode = m; ls.set('pass_src', m);
    $('srcIg').setAttribute('aria-selected', String(m === 'ig')); $('srcYt').setAttribute('aria-selected', String(m === 'yt'));
    $('idAt').hidden = m !== 'ig';
    idIn.placeholder = m === 'ig' ? '인스타 아이디' : '유튜브 채널 이름 또는 @핸들';
    idIn.setAttribute('aria-label', idIn.placeholder);
    idIn.setAttribute('inputmode', m === 'ig' ? 'email' : 'text');
    $('passSub').textContent = m === 'ig'
      ? '로그인·비밀번호 없이 인스타 아이디만 넣으면 좌석 번호를 찾아 줘. 좌석은 팔로우한 순서대로 새겨져.'
      : '유튜브 채널 이름이나 @핸들을 넣으면 좌석 번호를 찾아 줘. 구독 공개 설정 시 10분마다 자동 반영돼.';
    if (!keep) { idIn.value = ''; ticket.hidden = true; showErr(''); }
  };
  $('srcIg').addEventListener('click', () => mode !== 'ig' && setMode('ig'));
  $('srcYt').addEventListener('click', () => mode !== 'yt' && setMode('yt'));

  const setWall = (on) => {
    wallBtn.classList.toggle('done', !!on); wallBtn.disabled = !!on;
    wallBtn.firstChild.textContent = on ? '좌석 벽에 걸려 있어' : '좌석 벽에 내 아이디 걸기';
  };
  const resetShareBtns = () => { copyBtn.textContent = '한 줄 복사'; };

  const render = (r, id) => {
    ticket.hidden = false; showErr(''); resetShareBtns();
    const list = md(r.list_as_of);
    tSeat.classList.remove('word'); tBag.hidden = true; tShare.hidden = true; tActs.hidden = true; cardInfo = null;
    if (r.bag) { tBag.textContent = `챙긴 짐 · ${r.bag}`; tBag.hidden = false; }
    if (!r.found) {
      $('tLabel').textContent = `@${id}`;
      tSeat.textContent = '명단 반영 대기 중'; tSeat.classList.add('word'); tClass.textContent = '';
      tNote.textContent = `${list ? list + ' ' : ''}탑승 명단 기준이야. 그 뒤에 팔로우했다면 다음 명단 반영 때 팔로우한 순서대로 좌석 번호가 새겨져. 아이디 철자도 한 번 확인해 줘.`;
    } else if (r.seat) {
      $('tLabel').textContent = `@${r.id} · 좌석 번호`;
      const no = seatNo(r.seat);
      const cls = [r.seat === 1 ? '우리 배' : (r.first ? '퍼스트클래스' : '일반석'), r.followed_on && `${md(r.followed_on)} 탑승`].filter(Boolean).join(' · ');
      tSeat.textContent = no;
      tClass.textContent = cls;
      tNote.textContent = `${list ? list + ' ' : ''}탑승 명단 기준이야.`;
      cardInfo = { label: `@${r.id}`, seat: no, cls, bag: r.bag || '', srcLabel: '인스타그램' };
      linkedPassNo = r.seat;
      if (!holderIn.value.trim()) holderIn.value = `@${r.id}`;
      syncStub();
      tShare.hidden = false;
      if (r.seat > 1) { setWall(r.on_wall); tActs.hidden = false; }
    } else {
      $('tLabel').textContent = `@${r.id}`;
      tSeat.textContent = '짐은 먼저 실렸어'; tSeat.classList.add('word'); tClass.textContent = '';
      tNote.textContent = `좌석 번호는 다음 팔로워 명단 반영 때 팔로우한 순서대로 새겨져(${list ? list + ' 명단 기준' : '반영 대기 중'}).`;
    }
  };

  const renderYt = (r, q) => {
    ticket.hidden = false; showErr(''); resetShareBtns();
    const at = (() => { const d = new Date(r.yt_as_of); if (isNaN(d)) return ''; const k = new Date(d.getTime() + 9 * 3600e3); return `${String(k.getUTCMonth() + 1).padStart(2, '0')}-${String(k.getUTCDate()).padStart(2, '0')} ${String(k.getUTCHours()).padStart(2, '0')}시`; })();
    tSeat.classList.remove('word'); tBag.hidden = true; tShare.hidden = true; tActs.hidden = true; cardInfo = null;
    if (!r.found) {
      $('tLabel').textContent = q;
      tSeat.textContent = r.many ? '같은 이름이 여럿이야' : '명단 반영 대기 중'; tSeat.classList.add('word'); tClass.textContent = '';
      tNote.textContent = r.many ? '같은 이름의 채널이 둘 이상이야. 채널 주소의 @핸들로 찾아 줘.'
        : `유튜브 구독자 ${nf(r.yt_total)}명 중 구독을 공개로 둔 ${nf(r.yt_public)}명만 우리가 볼 수 있어. 유튜브 앱(내 페이지 → 프로필 편집 → 개인정보 보호) 또는 웹 설정에서 「내 구독정보 모두 비공개」를 끄면, 10분마다 자동 갱신돼 구독한 순서대로 좌석이 생겨.`;
      return;
    }
    const label = r.title || '@' + r.handle;
    const no = seatNo(r.seat);
    const cls = [r.first ? '퍼스트클래스' : '일반석', '유튜브 구독', r.subscribed_on && `${md(r.subscribed_on)} 탑승`].filter(Boolean).join(' · ');
    $('tLabel').textContent = `${label} · 좌석 번호`;
    tSeat.textContent = no;
    tClass.textContent = cls;
    tNote.textContent = `${at ? at + ' ' : ''}유튜브 공개 구독 명단 기준이야(10분마다 자동 갱신).`;
    cardInfo = { label, seat: no, cls, bag: '', srcLabel: '유튜브' };
    linkedPassNo = r.seat;
    if (!holderIn.value.trim()) holderIn.value = label.slice(0, 24);
    syncStub();
    tShare.hidden = false;
    if (r.wall_ok) { setWall(r.on_wall); tActs.hidden = false; }
  };

  copyBtn.addEventListener('click', () => {
    if (!cardInfo) return;
    const cabinPart = mySeat ? `${deckById(mySeat.deck).code} ${mySeat.code}` : '';
    const line = [`돈워너노우호 ${cardInfo.seat}`, cabinPart, cardInfo.cls, cardInfo.bag && `챙긴 짐: ${cardInfo.bag}`].filter(Boolean).join(' · ');
    copyText(line, copyBtn, '한 줄 복사');
  });
  saveBtn.addEventListener('click', () => {
    if (!cardInfo) return;
    downloadBoardingCard({
      label: cardInfo.label,
      mainBig: cardInfo.seat,
      subLine: cardInfo.cls,
      extra1: mySeat ? `지정 좌석 · ${deckById(mySeat.deck).code} ${mySeat.code} (${deckById(mySeat.deck).name})` : (cardInfo.bag ? `챙긴 짐 · ${cardInfo.bag}` : ''),
      extra2: mySeat && cardInfo.bag ? `챙긴 짐 · ${cardInfo.bag}` : ''
    }, saveBtn, '탑승권 저장');
  });
  $('goPickSeat').addEventListener('click', () => { setView('seat'); $('ship3dStage').scrollIntoView({ behavior: 'smooth', block: 'start' }); });

  const findYt = async (raw) => {
    let q = String(raw || '').trim();
    if (/%[0-9a-f]{2}/i.test(q)) { try { q = decodeURIComponent(q); } catch (e) { /* 그대로 */ } }
    if (q.length < 1 || q.length > 120) { ticket.hidden = true; showErr('유튜브 채널 이름이나 @핸들을 넣어 줘.'); return; }
    $('go').disabled = true;
    try {
      const r = await rpc('ship_pass_yt', { p_q: q });
      if (!r || !r.ok) throw new Error('bad');
      cur = r.found ? { src: 'yt', key: r.cid } : null; ls.set('pass_yt', q); renderYt(r, q);
    } catch (e) { ticket.hidden = true; showErr('지금 명단을 못 불러왔어. 잠시 뒤에 다시 찾아 줘.'); }
    finally { $('go').disabled = false; }
  };
  const find = async (raw) => {
    if (mode === 'yt') return findYt(raw);
    const id = clean(raw);
    if (!ID_RE.test(id)) { ticket.hidden = true; showErr('인스타 아이디는 영문 소문자·숫자·마침표·밑줄만 써.'); return; }
    $('idIn').value = id; $('go').disabled = true;
    try {
      const r = await rpc('ship_pass', { p_id: id });
      if (!r || !r.ok) throw new Error('bad');
      cur = r.found ? { src: 'ig', key: r.id } : null; ls.set('pass_id', id); render(r, id);
    } catch (e) { ticket.hidden = true; showErr('지금 명단을 못 불러왔어. 잠시 뒤에 다시 찾아 줘.'); }
    finally { $('go').disabled = false; }
  };
  $('find').addEventListener('submit', (e) => { e.preventDefault(); find($('idIn').value); });
  wallBtn.addEventListener('click', async () => {
    if (!cur) return; wallBtn.disabled = true;
    try {
      const r = cur.src === 'yt' ? await rpc('ship_wall_join_yt', { p_cid: cur.key }) : await rpc('ship_wall_join', { p_id: cur.key });
      if (!r || !r.ok) throw new Error(r && r.why);
      setWall(true); loadWall();
    } catch (e) { wallBtn.disabled = false; showErr('벽에 못 걸었어. 잠시 뒤에 다시 눌러 줘.'); }
  });

  // ── 지금 탑승 인원(라이브) ──
  const fmtAt = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const k = new Date(d.getTime() + 9 * 3600e3); return `${String(k.getUTCMonth() + 1).padStart(2, '0')}-${String(k.getUTCDate()).padStart(2, '0')} ${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`; };
  call('/rest/v1/ship_stats?id=eq.1&select=boarded,as_of').then(([row]) => {
    if (!row || !(row.boarded > 0)) return;
    const goal = +(D.ship && D.ship.openAt) || 30000, live = $('live');
    const b = document.createElement('b'); b.textContent = `${nf(row.boarded)}명 탑승`;
    live.replaceChildren(b, ` · ${nf(goal)}명 대기실 오픈${row.as_of ? ` · ${fmtAt(row.as_of)}` : ''}`);
    live.hidden = false;
  }).catch(() => {});

  // ── 좌석 벽 ──
  const plates = $('plates');
  const li = (no, id, empty) => { const e = document.createElement('li'); if (empty) e.className = 'empty'; const b = document.createElement('b'); b.textContent = no; const s = document.createElement('span'); s.textContent = id; e.append(b, s); return e; };
  function loadWall() {
    rpc('ship_wall').then((w) => {
      const rows = (w && Array.isArray(w.list) ? w.list : []).filter((x) => x && x.no && x.id).sort((a, b) => a.no - b.no);
      const kids = rows.map((x) => li(seatNo(x.no), x.src === 'yt' ? `${x.id} · 유튜브` : '@' + x.id));
      if (rows.length <= 1) kids.push(li('', '아직 스스로 건 탑승객이 없어.', true));
      plates.replaceChildren(...kids);
    }).catch(() => plates.replaceChildren(li('', '벽을 못 불러왔어.', true)));
  }

  loadCabinMap();
  loadWall();
  setMode(mode, true);
  const saved = mode === 'yt' ? ls.get('pass_yt', '') : ls.get('pass_id', '');
  if (saved && (mode === 'yt' || ID_RE.test(saved))) { idIn.value = saved; find(saved); }
})();
