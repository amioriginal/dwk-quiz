/* world-rp.js — 돈워너노우호 내부 광장 온라인 RP 모듈 (2026-12-04)
   5개 직업(탐사대원 · 짐검사원 · 밀수꾼 · 승무원 · 탑승객) + 직업별 실시간 3D 액션
   + 규칙 행성 30초 원정 포털(뚱냥이·해바라기·온천) + 짐칸 암시장/검색대 + 3D 메모 깃발 + HUD 없는 3D 인증샷 */

const ROLES = [
  { id: '탐사대원', color: '#5fe8ff', act: '행성 원정', desc: '규칙 행성에 내려가 30초 안에 보물을 챙겨 돌아와 (+40코인)' },
  { id: '짐검사원', color: '#ffd84a', act: 'X-ray 스캔', desc: '주변 밀수품·의심자를 스캔해 적발하고 포상금을 받아 (+25코인)' },
  { id: '밀수꾼',   color: '#ff6a4a', act: '밀수품 줍기', desc: '광장 비밀 상자를 주워 짐칸 암시장에 몰래 넘겨 (+35코인)' },
  { id: '승무원',   color: '#6fe0a8', act: '긴급 수리', desc: '우주선 산소 누출·경보 지점을 수리해 안전을 지켜 (+20코인)' },
  { id: '탑승객',   color: '#dbe7f2', act: '메모 깃발', desc: '내 짐 1개와 한 줄 경고를 광장 바닥에 3D 깃발로 남겨' },
];

const EXPEDITIONS = [
  {
    id: 'cat', name: '뚱냥이 행성', color: 0xffcf3a,
    rule: '고양이가 눈 뜨면 절대 움직이지 마!',
    safeText: '고양이가 졸고 있어 — 지금 빛나는 보물을 주워!',
    dangerText: '거대 뚱냥이가 눈을 떴다! 움직이지 마!',
    type: 'freeze',
  },
  {
    id: 'sun', name: '해바라기 행성', color: 0xff8a3a,
    rule: '어둠 경보가 울리면 불 끄고 멈춰!',
    safeText: '안전 구간 — 보물 3개를 빨리 모아!',
    dangerText: '어둠 경보! 절대 움직이지 마!',
    type: 'freeze',
  },
  {
    id: 'spa', name: '온천 행성', color: 0x5fe8ff,
    rule: '물이 빠지면 3초 안에 안전 고리로 뛰어!',
    safeText: '온천이 잔잔해 — 보물을 챙겨!',
    dangerText: '물이 빠진다! 파란 안전 고리 안으로 들어와!',
    type: 'ring',
  },
];

const POPULAR_BAGS = ['핸드폰', '고양이', '강아지', '라면', '컴퓨터', '애착인형', '닌텐도', '충전기', '우사기', '총'];

export function install(EXT) {
  const { THREE, DC, DP, scene, world, camera, renderer, player, peers, COL, mesh, mat, sign, el, ic, sheet, closeSheet, bubble, log, toast, onTick, onMsg, send, addFac, addButton, playerAnim, faceTo, V3 } = EXT;

  const storeKey = 'dwk_rp_v1';
  const state = Object.assign({ role: '탐사대원', bag: '고양이', flags: [] }, DC.store.get(storeKey, {}));
  const saveState = () => DC.store.set(storeKey, { role: state.role, bag: state.bag, flags: state.flags.slice(-8) });
  const roleOf = (id) => ROLES.find(r => r.id === id) || ROLES[0];
  const sayMe = (txt) => { if (player.tag && player.tag.el) bubble(player.tag, txt); };
  const setTagRole = (tag, roleId) => {
    const nm = tag && tag.el && tag.el.querySelector('.nm');
    if (!nm) return;
    const r = roleOf(roleId);
    let pill = nm.querySelector('.rp-role-pill');
    if (!pill) { pill = document.createElement('span'); pill.className = 'rp-role-pill'; nm.prepend(pill); }
    pill.style.background = r.color;
    pill.textContent = r.id;
  };
  const giveCoin = (n, why) => {
    if (DP && DP.give) DP.give(n);
    const cEl = document.getElementById('coins');
    if (cEl && DP && DP.state) cEl.textContent = String(DP.state().coins);
    toast(`${why} (+${n} 코인)`);
  };

  // ── 1. 3D 랜드마크 2곳: ① 규칙 행성 원정 포털(북동) ② 짐칸 암시장 & 보안 검색대(북서) ──
  const PORTAL_AT = [16.5, -18.5];
  const MARKET_AT = [-16.5, -18.5];

  // ① 규칙 행성 원정 포털
  const portalG = new THREE.Group();
  portalG.position.set(PORTAL_AT[0], 0, PORTAL_AT[1]);
  faceTo(portalG, 0, -10);
  world.add(portalG);
  portalG.add(mesh(new THREE.CylinderGeometry(2.3, 2.55, 0.22, 32), mat(0x1b2434, { roughness: 0.5, metalness: 0.5 }), 0, 0.11, 0));
  const portalDisk = mesh(new THREE.CircleGeometry(1.9, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, opacity: 0.28, depthWrite: false }), 0, 0.24, 0, false);
  portalG.add(portalDisk);
  const ringA = mesh(new THREE.TorusGeometry(1.85, 0.11, 12, 40), new THREE.MeshStandardMaterial({ color: 0x5fe8ff, emissive: 0x26b8d4, emissiveIntensity: 0.9, roughness: 0.3 }), 0, 2.25, 0, false);
  const ringB = mesh(new THREE.TorusGeometry(1.38, 0.08, 10, 32), new THREE.MeshStandardMaterial({ color: 0xffd84a, emissive: 0xd9a112, emissiveIntensity: 0.8, roughness: 0.3 }), 0, 2.25, 0, false);
  portalG.add(ringA, ringB);
  const pSign = sign('규칙 행성 원정 · PORTAL', 4.4, 0.56, '#08101c', '#5fe8ff');
  pSign.position.set(0, 4.55, 0);
  portalG.add(pSign);
  COL.push({ x: PORTAL_AT[0], z: PORTAL_AT[1], r: 1.5 });
  addFac({ id: 'rp_portal', name: '규칙 행성 원정', icon: 'arrow', act: '행성 원정 출발', at: [PORTAL_AT[0] - 1.6, PORTAL_AT[1] + 2.2], open: openExpeditionSheet, tagAt: PORTAL_AT, tagY: 5.1 });

  // ② 짐칸 암시장 & 보안 검색대
  const marketG = new THREE.Group();
  marketG.position.set(MARKET_AT[0], 0, MARKET_AT[1]);
  faceTo(marketG, 0, -10);
  world.add(marketG);
  for (const px of [-1.7, 1.7]) {
    marketG.add(mesh(new THREE.BoxGeometry(0.36, 3.3, 0.45), mat(0x273040, { metalness: 0.6, roughness: 0.4 }), px, 1.65, 0));
    marketG.add(mesh(new THREE.BoxGeometry(0.42, 0.18, 0.5), mat(0xff6a4a), px, 3.35, 0));
  }
  marketG.add(mesh(new THREE.BoxGeometry(3.85, 0.42, 0.55), mat(0x181f2c), 0, 3.55, 0));
  const scanBeam = mesh(new THREE.PlaneGeometry(3.0, 2.9), new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }), 0, 1.6, 0, false);
  marketG.add(scanBeam);
  const mSign = sign('짐칸 암시장 · 보안검색대', 4.4, 0.56, '#140b0e', '#ff6a4a');
  mSign.position.set(0, 4.2, 0);
  marketG.add(mSign);
  const dropZone = mesh(new THREE.RingGeometry(1.1, 1.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.42, depthWrite: false }), 0, 0.04, 1.8, false);
  marketG.add(dropZone);
  COL.push({ x: MARKET_AT[0] - 1.7, z: MARKET_AT[1], r: 0.45 });
  COL.push({ x: MARKET_AT[0] + 1.7, z: MARKET_AT[1], r: 0.45 });
  addFac({ id: 'rp_market', name: '암시장 · 검색대', icon: 'board', act: '직업·암시장 열기', at: [MARKET_AT[0] + 1.4, MARKET_AT[1] + 2.2], open: openRoleSheet, tagAt: MARKET_AT, tagY: 4.8 });

  // ── 2. 실시간 RP 오브젝트 (밀수 상자 3개 · 산소 누출 비콘 1개 · X-ray 링 · 머리 위 보따리) ──
  const crateSpots = [[7.5, 6.2], [-8.8, 5.4], [5.8, -6.5], [-6.2, -5.8], [10.4, -2.2]];
  const crates = [];
  for (let i = 0; i < 3; i++) {
    const [cx, cz] = crateSpots[i];
    const g = new THREE.Group();
    g.position.set(cx, 0.45, cz);
    const box = mesh(new THREE.BoxGeometry(0.68, 0.68, 0.68), new THREE.MeshStandardMaterial({ color: 0xff5470, emissive: 0x801028, emissiveIntensity: 0.65, roughness: 0.35 }), 0, 0, 0);
    const halo = mesh(new THREE.RingGeometry(0.55, 0.72, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.5, depthWrite: false }), 0, -0.4, 0, false);
    g.add(box, halo);
    world.add(g);
    crates.push({ g, box, active: true, respawnAt: 0 });
  }
  let carryingCrate = false;
  const carryMesh = mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), new THREE.MeshStandardMaterial({ color: 0xff6a4a, emissive: 0x992020, emissiveIntensity: 0.8 }), 0, 2.15, 0, false);
  carryMesh.visible = false;
  player.root.add(carryMesh);

  // 승무원용 산소 누출 비콘
  const leakSpots = [[0, -14.8], [6.2, -16.2], [-5.8, -16.5], [4.5, 8.2], [-5.5, 7.6]];
  const leakG = new THREE.Group();
  leakG.position.set(leakSpots[0][0], 0, leakSpots[0][1]);
  const leakCore = mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.85, 14), new THREE.MeshStandardMaterial({ color: 0xff3b2f, emissive: 0xff2211, emissiveIntensity: 1.0 }), 0, 0.42, 0);
  const leakRing = mesh(new THREE.RingGeometry(0.7, 1.05, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.6, depthWrite: false }), 0, 0.05, 0, false);
  leakG.add(leakCore, leakRing);
  world.add(leakG);
  let leakActive = true;
  let leakRespawnAt = 0;

  // X-ray 스캔 파동 링
  const scanRing = mesh(new THREE.RingGeometry(0.6, 0.95, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, opacity: 0, depthWrite: false }), 0, 0.08, 0, false);
  world.add(scanRing);
  let scanAnim = 0;

  // ── 3. 비동기 3D 메모 깃발 (Tiny Orbits 참고 — 바닥에 꽂힘) ──
  const flagMeshes = [];
  function spawnFlag3D(f) {
    const g = new THREE.Group();
    g.position.set(f.x, 0, f.z);
    g.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.55, 8), mat(0xdbe7f2, { metalness: 0.7 }), 0, 0.77, 0));
    g.add(mesh(new THREE.BoxGeometry(0.85, 0.45, 0.05), new THREE.MeshStandardMaterial({ color: 0xffd84a, emissive: 0x6b5200, emissiveIntensity: 0.5 }), 0.43, 1.28, 0));
    const t = EXT.makeTag('sample', `[짐:${f.bag}] ${f.note}`);
    t.pos.set(f.x, 2.05, f.z);
    world.add(g);
    flagMeshes.push({ g, t, f });
  }
  for (const f of state.flags) spawnFlag3D(f);

  // ── 4. 3D 규칙 행성 30초 원정 미니게임 ──
  let exp = null; // { def, startAt, phase, nextSwitch, orbs:[], got:0, ringMesh, safeAt }
  const banner = el('div', { class: 'rp-banner hidden', role: 'status' },
    el('b', { id: 'rpBanTitle' }, ''),
    el('small', { id: 'rpBanSub' }, ''),
    el('div', { class: 'rp-prog' }, el('i', { id: 'rpBanBar' }))
  );
  document.body.append(banner);

  function stopExpedition(ok, msg) {
    if (!exp) return;
    for (const o of exp.orbs) world.remove(o.m);
    if (exp.ringMesh) world.remove(exp.ringMesh);
    exp = null;
    banner.classList.add('hidden');
    if (ok) {
      giveCoin(40, msg || '행성 원정 성공!');
      sayMe('살아 돌아왔다!');
      if (window.dwkT) window.dwkT('rp_expedition_win', { role: state.role }, 'world');
    } else {
      toast(msg || '규칙을 어겨서 우주선으로 튕겨 나왔어!');
      sayMe('으악 걸렸다!');
      if (window.dwkT) window.dwkT('rp_expedition_fail', { role: state.role }, 'world');
    }
  }

  function startExpedition(def) {
    closeSheet();
    if (exp) stopExpedition(false, '이전 원정을 종료했어');
    const px = player.root.position.x, pz = player.root.position.z;
    const orbs = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const ox = Math.max(-13, Math.min(13, px + Math.cos(a) * 5.2));
      const oz = Math.max(-22, Math.min(11, pz + Math.sin(a) * 5.2));
      const m = mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 0.75, roughness: 0.2 }), ox, 0.9, oz, false);
      world.add(m);
      orbs.push({ m, x: ox, z: oz, got: false });
    }
    let ringMesh = null, safeAt = null;
    if (def.type === 'ring') {
      safeAt = { x: px, z: pz };
      ringMesh = mesh(new THREE.RingGeometry(1.6, 2.05, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, opacity: 0.75, depthWrite: false }), px, 0.08, pz, false);
      world.add(ringMesh);
    }
    const now = performance.now();
    exp = { def, startAt: now, dur: 28000, phase: 'safe', nextSwitch: now + 3800, orbs, got: 0, ringMesh, safeAt, lastPos: { x: px, z: pz }, dangerGrace: 0 };
    banner.classList.remove('hidden', 'danger');
    banner.classList.add('safe');
    toast(`${def.name} 원정 시작! ${def.rule}`);
    if (window.dwkT) window.dwkT('rp_expedition_start', { planet: def.id }, def.id);
  }

  function openExpeditionSheet() {
    sheet('규칙 행성 원정 · 30초 생존',
      el('p', { class: 'lead' }, '광장 바닥에서 바로 시작하는 30초 규칙 생존 원정이야. 보물 3개를 모으거나 끝까지 버티면 +40코인!'),
      el('div', { class: 'rp-grid' }, EXPEDITIONS.map(d =>
        el('button', {
          class: 'rp-card', type: 'button',
          style: `--rp-c:#${d.color.toString(16).padStart(6, '0')}`,
          onclick: () => startExpedition(d),
        },
          el('div', {}, el('b', {}, d.name), el('small', {}, `규칙: ${d.rule}`)),
          el('span', { class: 'tag-on' }, '출발 ▸')
        )
      ))
    );
  }

  // ── 5. HUD: 좌측 직업 배지 + 우측 하단 직업 전용 액션 버튼 + 사이드 버튼(직업 · 인증샷) ──
  const badgeBtn = el('button', { class: 'rp-badge', id: 'rpBadge', type: 'button', onclick: openRoleSheet },
    el('i'), el('b', { id: 'rpBadgeName' }, state.role), el('small', {}, '직업 바꾸기 ▾')
  );
  const actBtn = el('button', { class: 'rp-act', id: 'rpActBtn', type: 'button', onclick: triggerRoleAction },
    el('b', { id: 'rpActLabel' }, ''), el('em', { id: 'rpActSub' }, 'R')
  );
  document.body.append(badgeBtn, actBtn);

  function syncRoleUI() {
    const r = roleOf(state.role);
    badgeBtn.style.setProperty('--rp-c', r.color);
    actBtn.style.setProperty('--rp-c', r.color);
    const bn = document.getElementById('rpBadgeName');
    if (bn) bn.textContent = r.id;
    const al = document.getElementById('rpActLabel');
    if (al) al.textContent = (r.id === '밀수꾼' && carryingCrate) ? '암시장에 넘기기' : r.act;
    // 내 머리 위 이름표에 직업 배지 붙이기
    setTagRole(player.tag, r.id);
  }

  function setRole(id) {
    state.role = roleOf(id).id;
    if (state.role !== '밀수꾼') { carryingCrate = false; carryMesh.visible = false; }
    saveState();
    syncRoleUI();
    send('rp_role', { role: state.role });
    sayMe(`지금부터 [${state.role}]!`);
    if (window.dwkT) window.dwkT('rp_role_switch', { role: state.role }, state.role);
  }

  function openRoleSheet() {
    sheet('돈워너노우호 직업 · RP',
      el('p', { class: 'lead' }, '직업마다 광장에서 할 수 있는 행동이 달라. 언제든 1초 만에 바꿀 수 있어.'),
      el('div', { class: 'rp-grid' }, ROLES.map(r =>
        el('button', {
          class: 'rp-card' + (r.id === state.role ? ' on' : ''),
          type: 'button',
          style: `--rp-c:${r.color}`,
          onclick: () => { setRole(r.id); closeSheet(); toast(`[${r.id}] 선택 완료 — 왼쪽 아래 버튼으로 바로 써 봐!`); },
        },
          el('div', {}, el('b', {}, r.id), el('small', {}, r.desc)),
          el('span', { class: 'tag-on' }, r.id === state.role ? '장착 중' : '고르기')
        )
      ))
    );
  }

  function openFlagSheet() {
    let pickedBag = state.bag || '고양이';
    const noteIn = el('input', { type: 'text', maxlength: 24, placeholder: '예: 뚱냥이 행성 절대 움직이지 마!', style: 'width:100%;padding:10px 12px;border-radius:8px;border:1px solid rgba(95,232,255,.4);background:rgba(8,13,20,.9);color:#fff;margin:8px 0 12px;font:inherit' });
    const chipsWrap = el('div', { class: 'rp-chips' });
    const renderChips = () => {
      chipsWrap.replaceChildren(...POPULAR_BAGS.map(b =>
        el('button', { type: 'button', class: 'rp-chip' + (b === pickedBag ? ' on' : ''), onclick: () => { pickedBag = b; renderChips(); } }, b)
      ));
    };
    renderChips();
    sheet('내 짐 1개 · 메모 깃발 꽂기',
      el('p', { class: 'lead' }, '지금 서 있는 자리에 3D 경고 깃발을 꽂아 둬. 다른 탑승객도 볼 수 있어.'),
      el('small', { style: 'color:#9fb4c8' }, '인기 짐 1개 고르기 (실제 탑승객 데이터 TOP 10)'),
      chipsWrap,
      noteIn,
      el('button', {
        type: 'button', class: 'btn k sun', style: 'width:100%',
        onclick: () => {
          const note = (noteIn.value || '').trim() || `${pickedBag} 챙겨 왔어!`;
          state.bag = pickedBag;
          const f = { x: +player.root.position.x.toFixed(2), z: +player.root.position.z.toFixed(2), bag: pickedBag, note };
          state.flags.push(f);
          saveState();
          spawnFlag3D(f);
          send('rp_flag', f);
          closeSheet();
          sayMe(`[${pickedBag}] 깃발 꽂았다!`);
          giveCoin(10, '메모 깃발 설치');
        },
      }, '이 자리에 깃발 꽂기')
    );
  }

  // ── 6. 직업별 액션 실행 ──
  let cdUntil = 0;
  function triggerRoleAction() {
    const now = performance.now();
    if (now < cdUntil) return;
    const px = player.root.position.x, pz = player.root.position.z;

    if (state.role === '탐사대원') {
      openExpeditionSheet();
      return;
    }

    if (state.role === '탑승객') {
      openFlagSheet();
      return;
    }

    if (state.role === '짐검사원') {
      cdUntil = now + 2200;
      playerAnim('emote-yes', true);
      scanRing.position.set(px, 0.08, pz);
      scanAnim = 1.0;
      send('rp_scan', { x: px, z: pz });
      // 주변 밀수 상자 또는 밀수꾼 유저 적발
      let hit = false;
      for (const c of crates) {
        if (c.active && Math.hypot(c.g.position.x - px, c.g.position.z - pz) < 6.5) {
          c.active = false; c.g.visible = false; c.respawnAt = now + 12000;
          hit = true;
          giveCoin(25, '금지 밀수품 X-ray 적발!');
          sayMe('밀수품 적발! 압수!');
          break;
        }
      }
      if (!hit) {
        sayMe('X-ray 스캔 중… 이상 없음');
        toast('근처에 빨간 밀수 상자나 밀수꾼이 있을 때 스캔해 봐!');
      }
      return;
    }

    if (state.role === '밀수꾼') {
      if (!carryingCrate) {
        for (const c of crates) {
          if (c.active && Math.hypot(c.g.position.x - px, c.g.position.z - pz) < 3.5) {
            c.active = false; c.g.visible = false; c.respawnAt = now + 15000;
            carryingCrate = true; carryMesh.visible = true;
            syncRoleUI();
            sayMe('몰래 챙겼다! 암시장으로!');
            toast('북서쪽 [짐칸 암시장] 빨간 고리에 가서 넘겨!');
            return;
          }
        }
        toast('광장에 떠 있는 빨간 밀수 상자에 가까이 가서 눌러!');
      } else {
        const dMarket = Math.hypot(MARKET_AT[0] - px, (MARKET_AT[1] + 1.8) - pz);
        if (dMarket < 4.5) {
          carryingCrate = false; carryMesh.visible = false;
          syncRoleUI();
          giveCoin(35, '암시장 밀수 성공!');
          sayMe('거래 완료 ㅋㅋ');
        } else {
          toast(`짐칸 암시장까지 ${Math.round(dMarket)}m 남았어!`);
        }
      }
      return;
    }

    if (state.role === '승무원') {
      if (!leakActive) { toast('우주선 이상 없음! 다음 경보를 기다려.'); return; }
      const d = Math.hypot(leakG.position.x - px, leakG.position.z - pz);
      if (d < 4.2) {
        leakActive = false; leakG.visible = false; leakRespawnAt = now + 14000;
        playerAnim('emote-yes', true);
        giveCoin(20, '산소 누출 긴급 수리 완료!');
        sayMe('산소 밸브 수리 끝!');
      } else {
        toast(`빨간 산소 경보 지점까지 ${Math.round(d)}m — 가까이 가서 수리해!`);
      }
    }
  }

  // ── 7. HUD 없는 3D 인증샷 원탭 저장 (노크 나인 참고) ──
  function takePhoto() {
    document.body.classList.add('rp-snap');
    requestAnimationFrame(() => {
      try {
        renderer.render(scene, camera);
        const src = renderer.domElement;
        const c = document.createElement('canvas');
        c.width = src.width; c.height = src.height;
        const x = c.getContext('2d');
        x.drawImage(src, 0, 0);
        // 하단 깔끔한 워터마크
        const pad = Math.round(c.width * 0.03);
        const fs = Math.max(18, Math.round(c.width * 0.026));
        x.fillStyle = 'rgba(6,10,18,0.68)';
        x.fillRect(0, c.height - fs * 2.8, c.width, fs * 2.8);
        x.fillStyle = '#ffd84a';
        x.font = `800 ${fs}px 'Galmuri11', Pretendard, sans-serif`;
        x.fillText(`돈워너노우호 · [${state.role}]`, pad, c.height - fs * 1.45);
        x.fillStyle = '#dbe7f2';
        x.font = `600 ${Math.round(fs * 0.72)}px Pretendard, sans-serif`;
        x.fillText('dontwannaknow.kr · 10만 석 출발 대기 중', pad, c.height - fs * 0.55);
        const a = document.createElement('a');
        a.download = `dwk-plaza-${Date.now()}.png`;
        a.href = c.toDataURL('image/png');
        a.click();
        toast('3D 인증샷을 저장했어! (UI 숨김 촬영)');
        if (window.dwkT) window.dwkT('rp_photo_snap', { role: state.role }, 'world');
      } catch (e) {
        toast('사진 저장을 못 했어. 다시 눌러 줘.');
      } finally {
        document.body.classList.remove('rp-snap');
      }
    });
  }

  // 사이드 버튼 2개 추가(직업 · 사진)
  addButton({ id: 'rpRoleBtn', icon: 'user', label: '직업', onClick: openRoleSheet });
  const photoBtn = addButton({ id: 'rpPhotoBtn', icon: 'board', label: '사진', onClick: takePhoto });
  if (photoBtn && photoBtn.firstElementChild) {
    photoBtn.firstElementChild.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';
  }

  // R 키 단축키
  window.addEventListener('keydown', (e) => {
    if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === 'r' || e.key === 'R') triggerRoleAction();
  });

  // ── 8. 멀티플레이 메시지 수신 ──
  onMsg('rp_role', (m) => {
    const peer = peers && peers.get ? peers.get(m.from) : null;
    if (peer && peer.tag && m.role) setTagRole(peer.tag, m.role);
  });
  onMsg('rp_flag', (m) => {
    if (m && typeof m.x === 'number' && typeof m.z === 'number' && m.note) spawnFlag3D(m);
  });
  onMsg('rp_scan', (m) => {
    if (state.role === '밀수꾼' && carryingCrate && m && Math.hypot(m.x - player.root.position.x, m.z - player.root.position.z) < 6.5) {
      carryingCrate = false; carryMesh.visible = false;
      syncRoleUI();
      toast('짐검사원 X-ray 스캔에 걸려서 밀수품을 압수당했어!');
      sayMe('아 걸렸다!!');
    }
  });

  // ── 9. 매 프레임 애니메이션 + 원정 루프 ──
  onTick((dt, t) => {
    const now = performance.now();
    // 포털 회전 + 검색대 빛
    ringA.rotation.z = t * 0.7;
    ringB.rotation.x = t * 1.1;
    ringB.rotation.y = t * 0.6;
    portalDisk.material.opacity = 0.22 + Math.sin(t * 2.5) * 0.1;
    scanBeam.material.opacity = 0.12 + Math.sin(t * 4) * 0.08;

    // 밀수 상자 회전·리스폰
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (!c.active && now > c.respawnAt) {
        const sp = crateSpots[(i + Math.floor(now / 1000)) % crateSpots.length];
        c.g.position.set(sp[0], 0.45, sp[1]);
        c.active = true; c.g.visible = true;
      }
      if (c.active) {
        c.box.rotation.y = t * 1.6 + i;
        c.g.position.y = 0.45 + Math.sin(t * 3 + i) * 0.12;
      }
    }

    // 산소 누출 비콘 깜빡임·리스폰
    if (!leakActive && now > leakRespawnAt) {
      const sp = leakSpots[Math.floor(Math.random() * leakSpots.length)];
      leakG.position.set(sp[0], 0, sp[1]);
      leakActive = true; leakG.visible = true;
    }
    if (leakActive) {
      leakRing.scale.setScalar(1 + Math.sin(t * 6) * 0.2);
      leakCore.material.emissiveIntensity = 0.5 + Math.abs(Math.sin(t * 6)) * 0.9;
    }

    // X-ray 스캔 파동
    if (scanAnim > 0) {
      scanAnim = Math.max(0, scanAnim - dt * 1.8);
      const s = 1 + (1 - scanAnim) * 7.5;
      scanRing.scale.setScalar(s);
      scanRing.material.opacity = scanAnim * 0.75;
    }

    // 쿨타임 표시
    actBtn.classList.toggle('cd', now < cdUntil);

    // 규칙 행성 30초 원정 진행
    if (exp) {
      const elapsed = now - exp.startAt;
      const left = Math.max(0, Math.ceil((exp.dur - elapsed) / 1000));
      const px = player.root.position.x, pz = player.root.position.z;

      if (now >= exp.nextSwitch) {
        exp.phase = exp.phase === 'safe' ? 'danger' : 'safe';
        exp.nextSwitch = now + (exp.phase === 'danger' ? 3200 : 4200);
        exp.dangerGrace = now + 650; // 반응 여유 0.65초
        exp.lastPos = { x: px, z: pz };
      }

      const isDanger = exp.phase === 'danger';
      banner.classList.toggle('danger', isDanger);
      banner.classList.toggle('safe', !isDanger);
      const bt = document.getElementById('rpBanTitle');
      const bs = document.getElementById('rpBanSub');
      const bb = document.getElementById('rpBanBar');
      if (bt) bt.textContent = `${exp.def.name} · ${left}초 · 보물 ${exp.got}/3`;
      if (bs) bs.textContent = isDanger ? exp.def.dangerText : exp.def.safeText;
      if (bb) bb.style.width = `${Math.max(0, 100 - (elapsed / exp.dur) * 100)}%`;

      // 보물 줍기
      for (const o of exp.orbs) {
        if (o.got) continue;
        o.m.rotation.y = t * 2.4;
        o.m.position.y = 0.85 + Math.sin(t * 3.5) * 0.18;
        if (Math.hypot(o.x - px, o.z - pz) < 1.35) {
          o.got = true; o.m.visible = false; exp.got++;
          toast(`행성 보물 확보! (${exp.got}/3)`);
          if (exp.got >= 3) { stopExpedition(true, `${exp.def.name} 보물 3개 완주!`); return; }
        }
      }

      // 규칙 위반 판정
      if (isDanger && now > exp.dangerGrace) {
        if (exp.def.type === 'freeze') {
          const moved = Math.hypot(px - exp.lastPos.x, pz - exp.lastPos.z);
          if (moved > 0.35) { stopExpedition(false, `${exp.def.name} 규칙 위반! 움직여서 튕겨 나왔어!`); return; }
        } else if (exp.def.type === 'ring' && exp.safeAt) {
          if (now > exp.dangerGrace + 1800 && Math.hypot(px - exp.safeAt.x, pz - exp.safeAt.z) > 2.2) {
            stopExpedition(false, '물이 빠졌는데 안전 고리 밖에 있어서 실패했어!'); return;
          }
        }
      } else {
        exp.lastPos = { x: px, z: pz };
      }

      if (elapsed >= exp.dur) {
        stopExpedition(true, `${exp.def.name} 30초 생존 완료!`);
      }
    }
  });

  syncRoleUI();
  window.__rp = { state, setRole, openRoleSheet, openExpeditionSheet, triggerRoleAction, takePhoto };
}
