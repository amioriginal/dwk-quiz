/* pass.js — 「내 탑승권」(2026-11-29). 서버 함수만 쓴다(Supabase · anon 키 = 공개용):
   ship_pass(아이디)  = 그 한 사람 줄(좌석·등급·탑승일·짐·벽 여부 + 명단 날짜)
   ship_wall()        = 스스로 벽에 건 사람만
   ship_wall_join(아이디) = 명단에 자리가 있는 아이디만 벽에 건다
   ship_pass_yt(채널 이름·@핸들·주소) · ship_wall_join_yt(채널 id) = 유튜브 공개 구독자판(11-29 대표 「유튜브는?? 구독자는??」)
   ship_stats(id=1)   = 지금 탑승 인원(탑승집계.py --push 가 30분마다 공식 API 값으로 씀)
   서버가 안 되면 숫자·좌석을 지어내지 않고 「못 불러왔어」라고 쓴다(IMM-1).
   2026-12-01 「예정 좌석」(대표 결정): 좌석이 아직 없는 사람에게 ship_pass 가 주는 pred_seat(지금 인스타 팔로워 수 기준 · 서버 계산)를
     「예정 · 아직 확정 전」으로만 보여 준다. 팔로워 명단 반영 때 실제 번호가 새겨지면 「확정」. 저장·공유 단추는 확정 좌석에만. */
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
    set(k, v) { try { localStorage.setItem('dwk_' + k, JSON.stringify(v)); } catch (e) { /* 저장 못 해도 화면은 그대로 */ } },
  };
  const H = { apikey: B.anonKey, Authorization: `Bearer ${B.anonKey}`, 'content-type': 'application/json' };
  const call = async (path, opt = {}, ms = 6000) => {
    const ac = 'AbortController' in window ? new AbortController() : null; const t = setTimeout(() => ac && ac.abort(), ms);
    try { const r = await fetch(`${B.url}${path}`, { ...opt, headers: H, cache: 'no-store', signal: ac && ac.signal }); if (!r.ok) throw new Error(String(r.status)); return await r.json(); }
    finally { clearTimeout(t); }
  };
  const rpc = (fn, body) => call(`/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(body || {}) });
  // 로그인 상태면 auth.uid()가 실린 RPC로 호출해 본인 커스텀 짐·역할을 받는다
  const shipPass = async (id) => {
    try {
      const A = window.DWKAccount;
      if (A && A.isLinked && A.isLinked() && A.client) {
        const c = await A.client();
        const { data, error } = await c.rpc('ship_pass', { p_id: id });
        if (!error && data) return data;
      }
    } catch (e) { /* 폴백 */ }
    return rpc('ship_pass', { p_id: id });
  };
  const ID_RE = /^[a-z0-9._]{1,30}$/;
  const clean = (v) => {
    let s = String(v || '').trim().toLowerCase();
    const m = s.match(/instagram\.com\/([a-z0-9._]{1,30})/); if (m) s = m[1]; // 프로필 주소를 붙여 넣어도
    return s.replace(/^@+/, '').replace(/\s+/g, '');
  };

  const err = $('err');
  const showErr = (msg) => { err.textContent = msg; err.hidden = !msg; };
  if (!B.url || !B.anonKey) { showErr('지금은 명단을 불러올 수 없어.'); $('go').disabled = true; return; }

  // ── 인스타 / 유튜브 고르기 ──
  let mode = ls.get('pass_src', 'ig') === 'yt' ? 'yt' : 'ig';
  const idIn = $('idIn');
  const setMode = (m, keep) => {
    mode = m; ls.set('pass_src', m);
    $('srcIg').setAttribute('aria-selected', String(m === 'ig')); $('srcYt').setAttribute('aria-selected', String(m === 'yt'));
    $('idAt').hidden = m !== 'ig';
    idIn.placeholder = m === 'ig' ? '인스타 아이디' : '유튜브 채널 이름 또는 @핸들'; idIn.setAttribute('aria-label', idIn.placeholder);
    idIn.setAttribute('inputmode', m === 'ig' ? 'email' : 'text');
    $('passSub').textContent = m === 'ig' ? '인스타 아이디만 넣으면 좌석 번호와 챙길 짐을 찾아 줘. 탑승권은 10분마다 자동 갱신돼.'
      : '유튜브 채널 이름이나 @핸들을 넣으면 좌석 번호를 찾아 줘. 탑승권은 10분마다 자동 갱신돼.';
    if (!keep) { idIn.value = ''; ticket.hidden = true; showErr(''); }
  };
  $('srcIg').addEventListener('click', () => mode !== 'ig' && setMode('ig'));
  $('srcYt').addEventListener('click', () => mode !== 'yt' && setMode('yt'));

  // ── 탑승권 ──
  const ticket = $('ticket'), tSeat = $('tSeat'), tClass = $('tClass'), tBag = $('tBag'), tRole = $('tRole'), tNote = $('tNote'), tMeta = $('tMeta'), tShare = $('tShare'), tActs = $('tActs'), wallBtn = $('wallJoin'), saveBtn = $('saveCard'), copyBtn = $('copyLine'), editBoardBtn = $('editBoardBtn'), upgradeBtn = $('upgradeBtn');
  let cur = null; // { src: 'ig'|'yt', key: 아이디|채널 id }
  let cardInfo = null; // { label, seat, cls, bag, role, srcLabel }
  let lastPass = null; // 최근 조회한 인스타 탑승권 원응답
  const setWall = (on) => {
    wallBtn.classList.toggle('done', !!on); wallBtn.disabled = !!on;
    wallBtn.firstChild.textContent = on ? '명판에 새겨져 있어' : '명판에 내 아이디 새기기';
  };
  const resetShareBtns = () => { copyBtn.textContent = '한 줄 복사'; };
  // 한국 시각 「12월 1일 3시」(서버 시각은 UTC)
  const whenKo = (iso) => { const d = new Date(iso); if (!iso || isNaN(d)) return ''; const k = new Date(d.getTime() + 9 * 3600e3); return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 ${k.getUTCHours()}시`; };
  const metaLi = (k, v) => { const e = document.createElement('li'); const b = document.createElement('b'); b.textContent = k; const s = document.createElement('span'); s.textContent = v; e.append(b, s); return e; };
  const clearTicket = () => {
    ticket.hidden = false; showErr(''); resetShareBtns();
    ticket.classList.remove('pending'); tSeat.classList.remove('word'); tBag.hidden = true; tRole.hidden = true; tShare.hidden = true; tActs.hidden = true; tMeta.hidden = true; tMeta.replaceChildren(); if ($('tPendingActs')) $('tPendingActs').hidden = true; if (editBoardBtn) editBoardBtn.hidden = true; if (upgradeBtn) upgradeBtn.hidden = true; cardInfo = null; lastPass = null;
  };
  const render = (r, id) => {
    clearTicket();
    lastPass = r;
    const list = md(r.list_as_of);
    const lastAt = r.list_at ? `${whenKo(r.list_at)}까지 팔로우한 사람` : (list ? `${list} 명단` : '');
    const role = r.role || '탑승객';
    if (r.bag) { tBag.textContent = `챙긴 짐 · ${r.bag}`; tBag.hidden = false; }
    if (r.found && r.seat) {
      $('tLabel').textContent = `@${r.id} · 확정 좌석`;
      const no = seatNo(r.seat);
      const grade = r.seat === 1 ? '우리 배' : (r.first_upgraded ? '퍼스트클래스 · 업그레이드' : (r.first ? '퍼스트클래스' : '이코노미석'));
      const cls = [grade, r.followed_on && `${md(r.followed_on)} 탑승`].filter(Boolean).join(' · ');
      tSeat.textContent = no;
      tClass.textContent = r.seat === 1 ? cls : `확정 · ${cls}`;
      tRole.textContent = `역할 · ${role}`; tRole.hidden = false;
      tNote.textContent = r.seat === 1 ? '돈워너노우호 그 자체야.'
        : (!r.first ? '이코노미석이야. 3초 로그인하면 퍼스트클래스로 무료 업그레이드돼.'
          : `${r.list_at ? whenKo(r.list_at) + '까지' : (list ? list + ' 명단' : '')} 탑승한 순서대로 새긴 번호야. 한 번 새긴 번호는 안 바뀌어.`);
      cardInfo = { label: `@${r.id}`, seat: no, cls, bag: r.bag || '', role, srcLabel: '인스타그램' };
      try { window.DWKAccount && window.DWKAccount.savePass({ ig: r.id, seat: r.seat }); } catch (e) {}
      if (editBoardBtn) editBoardBtn.hidden = false;
      if (upgradeBtn) upgradeBtn.hidden = !(r.seat > 10000 && !r.first);
      tShare.hidden = false;
      if (r.seat > 1) { setWall(r.on_wall); tActs.hidden = false; }
      return;
    }
    // 좌석이 아직 없다 → 예정 좌석(확정처럼 보이지 않게: 「예정」 꼬리표 · 흐린 글자 · 저장 단추 없음)
    $('tLabel').textContent = `@${r.id || id} · 예정 좌석`;
    ticket.classList.add('pending');
    if (r.pred_seat > 1) {
      tSeat.textContent = `${seatNo(r.pred_seat)} 근처`;
      tClass.textContent = '예정 · 아직 확정 전';
      tNote.textContent = `3초 로그인하면 지금 바로 퍼스트클래스 탑승권을 받을 수 있어. 또는 게시물에 챙겨갈 짐을 댓글로 남기면 바로 집계돼!${r.found ? '' : ' (아이디 철자도 한 번 확인해 줘.)'}`;
    } else { // 예정 번호를 못 냈으면 숫자를 지어내지 않는다
      tSeat.textContent = '바로 탑승권 발급 가능'; tSeat.classList.add('word'); tClass.textContent = '';
      tNote.textContent = `3초 로그인하면 지금 바로 퍼스트클래스 탑승권을 받을 수 있어. 또는 게시물에 챙겨갈 짐을 댓글로 남기면 바로 집계돼!${r.found ? '' : ' (아이디 철자도 한 번 확인해 줘.)'}`;
    }
    const rows = [];
    if (lastAt) rows.push(metaLi('최근 반영', lastAt));
    rows.push(metaLi('즉시 발급', '3초 로그인 → 퍼스트클래스 탑승권 바로 확정'));
    rows.push(metaLi('댓글 자동 집계', '돈워너노우호 게시물에 챙겨갈 짐을 남기면 바로 집계돼'));
    tMeta.replaceChildren(...rows); tMeta.hidden = false;
    if ($('tPendingActs')) $('tPendingActs').hidden = false;
  };
  const renderYt = (r, q) => {
    ticket.hidden = false; showErr(''); resetShareBtns();
    const at = (() => { const d = new Date(r.yt_as_of); if (isNaN(d)) return ''; const k = new Date(d.getTime() + 9 * 3600e3); return `${String(k.getUTCMonth() + 1).padStart(2, '0')}-${String(k.getUTCDate()).padStart(2, '0')} ${String(k.getUTCHours()).padStart(2, '0')}시`; })(); // 한국 시각(서버는 UTC)
    ticket.classList.remove('pending'); tMeta.hidden = true;
    tSeat.classList.remove('word'); tBag.hidden = true; tRole.hidden = true; tShare.hidden = true; tActs.hidden = true; if (editBoardBtn) editBoardBtn.hidden = true; cardInfo = null; lastPass = null;
    if (!r.found) {
      $('tLabel').textContent = q;
      tSeat.textContent = r.many ? '같은 이름이 여럿이야' : '명단 반영 대기 중'; tSeat.classList.add('word'); tClass.textContent = '';
      tNote.textContent = r.many ? '같은 이름의 채널이 둘 이상이야. 채널 주소의 @핸들로 찾아 줘.'
        : `유튜브 구독자 ${nf(r.yt_total)}명 중 구독을 공개로 둔 ${nf(r.yt_public)}명만 우리가 볼 수 있어. 유튜브 앱(내 페이지 → 프로필 편집 → 개인정보 보호) 또는 웹 설정에서 「내 구독정보 모두 비공개」를 끄면, 30분마다 자동 갱신돼 구독한 순서대로 좌석이 생겨.`;
      return;
    }
    const label = r.title || '@' + r.handle;
    const no = seatNo(r.seat);
    const cls = [r.first ? '퍼스트클래스' : '이코노미석', '유튜브 구독', r.subscribed_on && `${md(r.subscribed_on)} 탑승`].filter(Boolean).join(' · ');
    $('tLabel').textContent = `${label} · 좌석 번호`;
    tSeat.textContent = no;
    tClass.textContent = cls;
    tNote.textContent = `${at ? at + ' ' : ''}유튜브 공개 구독 명단 기준이야(30분마다 자동 갱신).`;
    cardInfo = { label, seat: no, cls, bag: '', srcLabel: '유튜브' };
    try { window.DWKAccount && window.DWKAccount.savePass({ yt: r.handle || r.title || q, seat: r.seat }); } catch (e) {}
    tShare.hidden = false;
    if (r.wall_ok) { setWall(r.on_wall); tActs.hidden = false; }
  };

  // ── 한 줄 복사 + 탑승권 PNG 이미지 저장(기기 안 캔버스, 외부 요청 0) ──
  copyBtn.addEventListener('click', async () => {
    if (!cardInfo) return;
    const line = [`돈워너노우호 ${cardInfo.seat}`, cardInfo.cls, cardInfo.role && `역할: ${cardInfo.role}`, cardInfo.bag && `챙긴 짐: ${cardInfo.bag}`].filter(Boolean).join(' · ');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(line);
      else { const ta = document.createElement('textarea'); ta.value = line; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
      copyBtn.textContent = '복사했어 ✓';
      setTimeout(() => { copyBtn.textContent = '한 줄 복사'; }, 2400);
    } catch (e) { showErr('복사에 실패했어. 직접 선택해서 복사해 줘.'); }
  });
  saveBtn.addEventListener('click', () => {
    if (!cardInfo) return;
    try {
      const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
      const g = c.getContext('2d');
      // 깊은 우주 배경 + 은은한 시안/레드 발사대 빛
      const bg = g.createLinearGradient(0, 0, 0, 1350);
      bg.addColorStop(0, '#05070d'); bg.addColorStop(0.55, '#0b1020'); bg.addColorStop(1, '#040508');
      g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
      const gl1 = g.createRadialGradient(220, 260, 20, 220, 260, 520);
      gl1.addColorStop(0, 'rgba(90, 220, 255, 0.14)'); gl1.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl1; g.fillRect(0, 0, 1080, 1350);
      const gl2 = g.createRadialGradient(860, 1080, 20, 860, 1080, 520);
      gl2.addColorStop(0, 'rgba(252, 61, 33, 0.14)'); gl2.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl2; g.fillRect(0, 0, 1080, 1350);
      // 별
      for (let i = 0; i < 65; i++) {
        const sx = ((i * 197 + 43) % 1040) + 20, sy = ((i * 313 + 71) % 1310) + 20, sr = (i % 3 === 0 ? 2.2 : 1.3);
        g.fillStyle = `rgba(240,244,255,${0.25 + (i % 5) * 0.14})`;
        g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
      }
      // 탑승권 프레임 (양옆 반원 노치 느낌)
      const x0 = 72, y0 = 180, pw = 936, ph = 980, r = 24;
      g.save();
      g.beginPath();
      g.moveTo(x0 + r, y0); g.lineTo(x0 + pw - r, y0); g.quadraticCurveTo(x0 + pw, y0, x0 + pw, y0 + r);
      g.lineTo(x0 + pw, y0 + 670); g.arc(x0 + pw, y0 + 706, 36, -Math.PI / 2, Math.PI / 2, true);
      g.lineTo(x0 + pw, y0 + ph - r); g.quadraticCurveTo(x0 + pw, y0 + ph, x0 + pw - r, y0 + ph);
      g.lineTo(x0 + r, y0 + ph); g.quadraticCurveTo(x0, y0 + ph, x0, y0 + ph - r);
      g.lineTo(x0, y0 + 742); g.arc(x0, y0 + 706, 36, Math.PI / 2, -Math.PI / 2, true);
      g.lineTo(x0, y0 + r); g.quadraticCurveTo(x0, y0, x0 + r, y0); g.closePath();
      g.fillStyle = 'rgba(12, 16, 28, 0.92)'; g.fill();
      g.lineWidth = 2; g.strokeStyle = 'rgba(240, 240, 250, 0.28)'; g.stroke();
      g.restore();
      // 상단 시안 발광선
      g.fillStyle = '#69e4ff'; g.fillRect(x0 + 56, y0 + 52, pw - 112, 6);
      // 빨강 점 + DON'T WANNA KNOW
      g.fillStyle = '#fc3d21'; g.beginPath(); g.arc(x0 + 68, y0 + 112, 10, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(240,240,250,0.82)'; g.font = '700 28px Pretendard, -apple-system, sans-serif';
      g.fillText("DON'T WANNA KNOW · 탑승권", x0 + 94, y0 + 122);
      // 아이디
      g.fillStyle = 'rgba(240,240,250,0.62)'; g.font = '600 34px Pretendard, -apple-system, sans-serif';
      g.fillText(cardInfo.label, x0 + 56, y0 + 250);
      // 좌석 번호
      g.fillStyle = '#f0f0fa'; g.font = '800 128px Pretendard, -apple-system, sans-serif';
      g.fillText(cardInfo.seat, x0 + 52, y0 + 402);
      // 등급·탑승일
      g.fillStyle = '#69e4ff'; g.font = '700 38px Pretendard, -apple-system, sans-serif';
      g.fillText(cardInfo.cls, x0 + 56, y0 + 486);
      // 챙긴 짐 · 역할
      if (cardInfo.bag) {
        g.fillStyle = 'rgba(240,240,250,0.88)'; g.font = '500 34px Pretendard, -apple-system, sans-serif';
        g.fillText(`챙긴 짐 · ${cardInfo.bag}`, x0 + 56, y0 + 564);
      }
      if (cardInfo.role) {
        g.fillStyle = 'rgba(240,240,250,0.88)'; g.font = '600 34px Pretendard, -apple-system, sans-serif';
        g.fillText(`역할 · ${cardInfo.role}`, x0 + 56, y0 + (cardInfo.bag ? 624 : 564));
      }
      // 절취 점선
      g.strokeStyle = 'rgba(240,240,250,0.22)'; g.lineWidth = 2; g.setLineDash([12, 12]);
      g.beginPath(); g.moveTo(x0 + 56, y0 + 706); g.lineTo(x0 + pw - 56, y0 + 706); g.stroke();
      g.setLineDash([]);
      // 하단 스텁
      g.fillStyle = 'rgba(240,240,250,0.58)'; g.font = '500 26px Pretendard, -apple-system, sans-serif';
      g.fillText('지구 탈출선 돈워너노우호 · 100,000석', x0 + 56, y0 + 812);
      g.fillStyle = '#f0f0fa'; g.font = '700 32px Pretendard, -apple-system, sans-serif';
      g.fillText('dontwannaknow.kr', x0 + 56, y0 + 878);
      // 저장 트리거
      const a = document.createElement('a');
      a.download = `돈워너노우호_${cardInfo.seat.replace(/[^0-9A-Za-z]/g, '')}.png`;
      a.href = c.toDataURL('image/png');
      document.body.appendChild(a); a.click(); a.remove();
      saveBtn.firstChild.textContent = '저장했어 ✓';
      setTimeout(() => { saveBtn.firstChild.textContent = '탑승권 저장'; }, 2400);
    } catch (e) { showErr('이미지 저장에 실패했어. 화면을 캡처해 줘.'); }
  });
  const findYt = async (raw) => {
    let q = String(raw || '').trim();
    if (/%[0-9a-f]{2}/i.test(q)) { try { q = decodeURIComponent(q); } catch (e) { /* 그대로 */ } } // 한글 핸들 주소를 붙여 넣으면 %EC.. 로 온다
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
      const r = await shipPass(id);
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
    } catch (e) { wallBtn.disabled = false; showErr('명판에 못 새겼어. 잠시 뒤에 다시 눌러 줘.'); }
  });

  // ── 지금 탑승 인원(라이브) ──
  const fmtAt = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const k = new Date(d.getTime() + 9 * 3600e3); return `${String(k.getUTCMonth() + 1).padStart(2, '0')}-${String(k.getUTCDate()).padStart(2, '0')} ${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`; };
  call('/rest/v1/ship_stats?id=eq.1&select=boarded,as_of').then(([row]) => {
    if (!row || !(row.boarded > 0)) return;
    const goal = +(D.ship && D.ship.openAt) || 30000, live = $('live');
    const b = document.createElement('b'); b.textContent = `${nf(row.boarded)}명 탑승`;
    live.replaceChildren(b, ` · ${nf(goal)}명이면 문이 열려${row.as_of ? ` · ${fmtAt(row.as_of)} 기준` : ''}`);
    live.hidden = false;
  }).catch(() => { /* 숫자를 못 받으면 줄을 안 보인다 */ });

  // ── 탑승객 명판 + 짐칸 현황 탭(2026-12-04) ──
  const plates = $('plates'), tabWall = $('tabWall'), tabCargo = $('tabCargo'), paneWall = $('paneWall'), paneCargo = $('paneCargo');
  const li = (no, id, empty, extra) => {
    const e = document.createElement('li'); if (empty) e.className = 'empty';
    const b = document.createElement('b'); b.textContent = no;
    const s = document.createElement('span'); s.textContent = id;
    e.append(b, s);
    if (extra) { const em = document.createElement('em'); em.textContent = extra; e.append(em); }
    return e;
  };
  function loadWall() {
    rpc('ship_wall').then((w) => {
      const rows = (w && Array.isArray(w.list) ? w.list : []).filter((x) => x && x.no && x.id).sort((a, b) => a.no - b.no);
      const kids = rows.map((x) => {
        const meta = [x.role && x.role !== '탑승객' ? `역할 · ${x.role}` : '', x.bag ? `짐 · ${x.bag}` : ''].filter(Boolean).join(' / ');
        return li(seatNo(x.no), x.src === 'yt' ? `${x.id} · 유튜브` : '@' + x.id, false, meta);
      });
      if (rows.length <= 1) kids.push(li('', '아직 스스로 새긴 탑승객이 없어.', true));
      plates.replaceChildren(...kids);
    }).catch(() => plates.replaceChildren(li('', '명판을 못 불러왔어.', true)));
  }
  let cargoState = { off: 0, q: '', matched: 0, loading: false };
  function loadCargoSummary() {
    rpc('ship_cargo_summary').then((c) => {
      if (!c || !c.ok) return;
      if (c.total > 0 && $('cargoTotal')) $('cargoTotal').textContent = nf(c.total);
      if (c.total > 0 && $('cargoSub')) $('cargoSub').textContent = `지금까지 짐칸에 ${nf(c.total)}개(${nf(c.unique_cnt)}종류)의 짐이 실렸어. 아이디는 비공개야.`;
    }).catch(() => {});
  }
  function loadCargoPage(reset) {
    if (cargoState.loading) return;
    if (reset) cargoState.off = 0;
    cargoState.loading = true;
    const moreBtn = $('cargoMore');
    if (moreBtn) moreBtn.disabled = true;
    rpc('ship_cargo_page', { p_offset: cargoState.off, p_limit: 50, p_q: cargoState.q }).then((p) => {
      cargoState.loading = false;
      if (!p || !p.ok) return;
      const items = Array.isArray(p.items) ? p.items : [];
      const rows = items.map((x, i) => {
        const rank = cargoState.off + i + 1;
        return li(cargoState.q ? `${rank}` : `${rank}위`, x.bag, false, `${nf(x.cnt)}명`);
      });
      const listEl = $('cargoAll');
      if (reset) listEl.replaceChildren(...(rows.length ? rows : [li('', '찾는 짐이 없어.', true)]));
      else listEl.append(...rows);
      cargoState.off += items.length;
      cargoState.matched = p.matched || 0;
      if ($('cargoAllHead')) $('cargoAllHead').textContent = cargoState.q ? `검색 결과 (${nf(cargoState.matched)}종)` : `전체 짐칸 순위 (${nf(cargoState.matched)}종)`;
      if (moreBtn) {
        moreBtn.hidden = !p.has_more;
        moreBtn.disabled = false;
        moreBtn.textContent = `더 보기 (${nf(cargoState.off)} / ${nf(cargoState.matched)}종)`;
      }
    }).catch(() => {
      cargoState.loading = false;
      if (moreBtn) moreBtn.disabled = false;
    });
  }
  const setWallTab = (which) => {
    const isCargo = which === 'cargo';
    if (tabWall) tabWall.setAttribute('aria-selected', String(!isCargo));
    if (tabCargo) tabCargo.setAttribute('aria-selected', String(isCargo));
    if (paneWall) paneWall.hidden = isCargo;
    if (paneCargo) paneCargo.hidden = !isCargo;
    if (isCargo && cargoState.off === 0) loadCargoPage(true);
  };
  if (tabWall) tabWall.addEventListener('click', () => setWallTab('wall'));
  if (tabCargo) tabCargo.addEventListener('click', () => setWallTab('cargo'));
  if ($('cargoMore')) $('cargoMore').addEventListener('click', () => loadCargoPage(false));
  if ($('cargoSearch')) {
    let st = 0;
    $('cargoSearch').addEventListener('input', (e) => {
      clearTimeout(st);
      st = setTimeout(() => { cargoState.q = e.target.value.trim(); loadCargoPage(true); }, 250);
    });
  }
  loadWall();
  loadCargoSummary();

  // ── 짐 · 역할 바꾸기 시트(3초 로그인 · 새 직업은 data.js shipRoles에 한 줄 추가) ──
  const ROLES = (D.world && Array.isArray(D.world.shipRoles) && D.world.shipRoles.length) ? D.world.shipRoles : ['탑승객', '짐검사원', '승무원', '탐사대원', '밀수꾼'];
  const bModal = $('boardModal'), roleChips = $('roleChips'), editBagIn = $('editBagIn'), bmAuth = $('bmAuth'), bmAll = $('bmAll'), bmAge = $('bmAge'), bmMkt = $('bmMkt'), bmOauth = $('bmOauth'), bmSaveBtn = $('bmSaveBtn'), bmErr = $('bmErr'), bmCloseBtn = $('bmCloseBtn'), appWaitBtn = $('appWaitBtn');
  const syncAppWaitBtn = () => {
    if (!appWaitBtn) return;
    const done = !!ls.get('app_wait_v1', '');
    appWaitBtn.textContent = done ? '앱 출시 알림 예약됨 ✓' : '10만 출발 · 앱 출시 알림';
  };
  syncAppWaitBtn();
  if (appWaitBtn) {
    appWaitBtn.addEventListener('click', () => {
      ls.set('app_wait_v1', String(Date.now()));
      syncAppWaitBtn();
      if (window.dwkT) {
        window.dwkT('app_waitlist_click', {
          src: cur ? cur.src : 'none',
          role: (lastPass && lastPass.role) || '탑승객',
          has_bag: (lastPass && lastPass.bag) ? 1 : 0,
        }, 'pass');
      }
      if (cur && cur.src === 'ig' && bModal) {
        openBoardModal();
        setBmErr('10만 출발 앱 알림을 예약했어. 여기서 원하는 직업과 짐도 미리 골라 둘 수 있어 ✓', true);
      }
    });
  }
  if (bmAll && bmAge && bmMkt) {
    bmAll.addEventListener('change', () => { bmAge.checked = bmAll.checked; bmMkt.checked = bmAll.checked; });
    const syncBmAll = () => { bmAll.checked = bmAge.checked && bmMkt.checked; };
    bmAge.addEventListener('change', syncBmAll);
    bmMkt.addEventListener('change', syncBmAll);
  }
  let selRole = ROLES[0];
  const setBmErr = (msg, ok) => { if (!bmErr) return; bmErr.classList.toggle('ok', !!ok); bmErr.textContent = msg || ''; };
  const closeBoardModal = () => { if (bModal) bModal.hidden = true; };
  const renderRoleChips = (picked) => {
    selRole = ROLES.includes(picked) ? picked : ROLES[0];
    if (!roleChips) return;
    roleChips.replaceChildren(...ROLES.map((r) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'bm-chip' + (r === selRole ? ' on' : '');
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(r === selRole));
      b.textContent = r;
      b.addEventListener('click', () => {
        renderRoleChips(r);
        if (window.dwkT) window.dwkT('role_pick', { role: r, saved: 0 }, r);
      });
      return b;
    }));
  };
  const submitBoarding = async (ig, bag, role) => {
    const A = window.DWKAccount;
    if (!A || !A.isLinked || !A.isLinked() || !A.client) return { ok: false, why: 'auth_required' };
    try {
      const c = await A.client();
      const { data, error } = await c.rpc('save_my_boarding', {
        p_bag: String(bag || '').trim(),
        p_role: String(role || '탑승객').trim(),
        p_ig_handle: ig || null,
      });
      if (error || !data || !data.ok) return { ok: false, why: (data && (data.code || data.why)) || (error && error.message) || 'err', msg: (data && data.msg) || '' };
      return data;
    } catch (e) { return { ok: false, why: 'net', msg: '' }; }
  };
  const errKo = (why, msg) => msg || ({
    cooldown: '방금 바꿨어. 3초 뒤에 다시 눌러 줘.',
    bad_bag: '챙길 짐은 최대 14자까지 적을 수 있어.',
    blocked_bag: '짐에 넣을 수 없는 표현이야. 다시 적어 줘.',
    bad_role: '역할을 다시 골라 줘.',
    blocked_role: '역할을 다시 골라 줘.',
    auth_required: '로그인이 필요해.',
  }[why] || '저장에 실패했어. 잠시 뒤에 다시 눌러 줘.');
  const openBoardModal = () => {
    if (!bModal || !cur || cur.src !== 'ig') return;
    setBmErr('');
    renderRoleChips((lastPass && lastPass.role) || ROLES[0]);
    if (editBagIn) editBagIn.value = (lastPass && lastPass.bag) ? String(lastPass.bag).slice(0, 14) : '';
    const A = window.DWKAccount;
    const linked = !!(A && A.isLinked && A.isLinked());
    if (bmSaveBtn) { bmSaveBtn.hidden = !linked; bmSaveBtn.disabled = false; }
    if (bmAuth) bmAuth.hidden = linked;
    if (!linked && bmOauth && A && Array.isArray(A.providers) && A.labels) {
      const btns = A.providers.map((p) => {
        const L = A.labels[p]; if (!L) return null;
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'bm-ob';
        b.style.cssText = `background:${L.bg};color:${L.fg};border-color:${L.bg}`;
        const ic = document.createElement('i'); ic.style.color = L.markColor; ic.textContent = L.mark;
        b.append(ic, `${L.name}로 3초 로그인하고 바꾸기`);
        b.addEventListener('click', async () => {
          setBmErr('');
          if (!(L.iabBlocked && A.inApp) && bmAge && !bmAge.checked) { setBmErr('필수 항목(만 14세 이상)에 동의해 줘.'); return; }
          if (A.setPendingMarketing) A.setPendingMarketing(!!(bmMkt && bmMkt.checked));
          ls.set('t_board_pending', { ig: cur.key, bag: editBagIn ? editBagIn.value.trim() : '', role: selRole, at: Date.now() });
          b.disabled = true; setBmErr(`${L.name}로 이동 중…`);
          try {
            const res = await A.login(p, bmErr);
            if (res && res.blocked) b.disabled = false;
          } catch (x) { setBmErr('지금은 연결이 안 돼. 잠시 뒤 다시 시도해 줘.'); b.disabled = false; }
        });
        return b;
      }).filter(Boolean);
      if (A.phoneOn && A.phoneBlock) {
        btns.push(A.phoneBlock(bmAge, bmErr, async () => {
          const r = await submitBoarding(cur.key, editBagIn ? editBagIn.value : '', selRole);
          if (r.ok) { closeBoardModal(); find(cur.key); } else setBmErr(errKo(r.why, r.msg));
        }, bmMkt));
      }
      if (A.emailOn && A.emailBlock) {
        btns.push(A.emailBlock(bmAge, bmErr, async () => {
          const r = await submitBoarding(cur.key, editBagIn ? editBagIn.value : '', selRole);
          if (r.ok) { closeBoardModal(); find(cur.key); } else setBmErr(errKo(r.why, r.msg));
        }, bmMkt));
      }
      bmOauth.replaceChildren(...btns);
    }
    bModal.hidden = false;
  };
  if (editBoardBtn) editBoardBtn.addEventListener('click', openBoardModal);
  if (bmCloseBtn) bmCloseBtn.addEventListener('click', closeBoardModal);
  if (bModal) bModal.addEventListener('click', (e) => { if (e.target === bModal) closeBoardModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && bModal && !bModal.hidden) closeBoardModal(); });
  if (bmSaveBtn) bmSaveBtn.addEventListener('click', async () => {
    if (!cur || cur.src !== 'ig') return;
    bmSaveBtn.disabled = true; setBmErr('저장하는 중…');
    const r = await submitBoarding(cur.key, editBagIn ? editBagIn.value : '', selRole);
    bmSaveBtn.disabled = false;
    if (!r.ok) { setBmErr(errKo(r.why, r.msg)); return; }
    setBmErr('탑승권에 바로 반영했어 ✓', true);
    if (window.dwkT) window.dwkT('role_pick', { role: selRole, saved: 1 }, selRole);
    await find(cur.key);
    setTimeout(closeBoardModal, 550);
  });
  const submitUpgrade = async (ig) => {
    const A = window.DWKAccount;
    if (!A || !A.isLinked || !A.isLinked() || !A.client) return { ok: false };
    try {
      const c = await A.client();
      const { data, error } = await c.rpc('upgrade_my_class', { p_ig_handle: ig || null });
      return (!error && data && data.ok) ? data : { ok: false };
    } catch (e) { return { ok: false }; }
  };
  if (upgradeBtn) {
    upgradeBtn.addEventListener('click', async () => {
      if (!cur || cur.src !== 'ig') return;
      const A = window.DWKAccount;
      if (A && A.isLinked && A.isLinked()) {
        upgradeBtn.disabled = true;
        const r = await submitUpgrade(cur.key);
        upgradeBtn.disabled = false;
        if (r.ok) await find(cur.key);
        else showErr('업그레이드에 실패했어. 잠시 뒤에 다시 눌러 줘.');
        return;
      }
      ls.set('t_upgrade_pending', { ig: cur.key, at: Date.now() });
      if (A && A.open) A.open('', '3초 로그인하고 퍼스트클래스 무료 업그레이드');
    });
  }
  const submitIssueSeat = async (ig) => {
    const A = window.DWKAccount;
    if (!A || !A.isLinked || !A.isLinked() || !A.client) return { ok: false };
    try {
      const c = await A.client();
      const { data, error } = await c.rpc('issue_my_seat', { p_ig_handle: ig || null });
      return (!error && data && data.ok) ? data : { ok: false, msg: (data && data.msg) || '' };
    } catch (e) { return { ok: false }; }
  };
  const issueSeatBtn = $('issueSeatBtn');
  if (issueSeatBtn) {
    issueSeatBtn.addEventListener('click', async () => {
      if (!cur || cur.src !== 'ig') return;
      const A = window.DWKAccount;
      if (A && A.isLinked && A.isLinked()) {
        issueSeatBtn.disabled = true;
        const r = await submitIssueSeat(cur.key);
        issueSeatBtn.disabled = false;
        if (r.ok) await find(cur.key);
        else showErr(r.msg || '발급에 실패했어. 잠시 뒤에 다시 눌러 줘.');
        return;
      }
      ls.set('t_issue_pending', { ig: cur.key, at: Date.now() });
      if (A && A.open) A.open('', '3초 로그인하고 바로 퍼스트클래스 탑승권 받기');
    });
  }
  const resumePendingBoard = async () => {
    const A = window.DWKAccount;
    if (!A || !A.isLinked || !A.isLinked()) return;
    const iss = ls.get('t_issue_pending', null);
    if (iss && iss.ig && (Date.now() - (iss.at || 0) <= 30 * 60 * 1000)) {
      const ir = await submitIssueSeat(iss.ig);
      if (ir.ok) {
        try { localStorage.removeItem('dwk_t_issue_pending'); } catch (e) {}
        setMode('ig', true); idIn.value = iss.ig; await find(iss.ig);
      }
    }
    const up = ls.get('t_upgrade_pending', null);
    if (up && up.ig && (Date.now() - (up.at || 0) <= 30 * 60 * 1000)) {
      const ur = await submitUpgrade(up.ig);
      if (ur.ok) {
        try { localStorage.removeItem('dwk_t_upgrade_pending'); } catch (e) {}
        setMode('ig', true); idIn.value = up.ig; await find(up.ig);
      }
    }
    const pend = ls.get('t_board_pending', null);
    if (!pend || !pend.ig || (Date.now() - (pend.at || 0) > 30 * 60 * 1000)) return;
    const r = await submitBoarding(pend.ig, pend.bag, pend.role);
    if (r.ok) {
      try { localStorage.removeItem('dwk_t_board_pending'); } catch (e) {}
      setMode('ig', true); idIn.value = pend.ig; await find(pend.ig);
    }
  };
  window.addEventListener('dwk-login', () => {
    resumePendingBoard().then(() => {
      if (cur && cur.src === 'ig') find(cur.key);
    });
  });

  setMode(mode, true);
  const saved = mode === 'yt' ? ls.get('pass_yt', '') : ls.get('pass_id', '');
  if (saved && (mode === 'yt' || ID_RE.test(saved))) { idIn.value = saved; find(saved); }
  resumePendingBoard();
})();
