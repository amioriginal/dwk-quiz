/* world-rp.js — 돈워너노우호 내부 광장 온라인 RP 모듈 (2026-12-04)
   5개 직업(탐사대원 · 짐검사원 · 밀수꾼 · 승무원 · 탑승객) + 직업별 실시간 3D 액션
   + 규칙 행성 30초 원정 포털(뚱냥이·해바라기·온천) + 짐칸 암시장/검색대 + 3D 메모 깃발 + HUD 없는 3D 인증샷 */

const ROLES = [
  { id: '탐사대원', color: '#5fe8ff', act: '행성 원정', desc: '규칙 행성에 내려가 30초 안에 보물을 챙겨 돌아와 (+40코인)' },
  { id: '의사',     color: '#4dffb8', act: '치료하기',  desc: '다친 나·동료를 즉시 치료해 HP 100 회복 (+20코인)' },
  { id: '짐검사원', color: '#ffd84a', act: '스캔·체포', desc: '밀수품 적발 및 깡패·밀수꾼을 감옥에 수감 (+30코인)' },
  { id: '밀수꾼',   color: '#ff6a4a', act: '밀수품 줍기', desc: '비밀 상자를 암시장에 넘겨 (+35코인 · 걸리면 감옥 수감!)' },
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

  // ② 공항 X-ray 짐검사대 & 암시장
  const marketG = new THREE.Group();
  marketG.position.set(MARKET_AT[0], 0, MARKET_AT[1]);
  faceTo(marketG, 0, -10);
  world.add(marketG);
  for (const px of [-1.7, 1.7]) {
    marketG.add(mesh(new THREE.BoxGeometry(0.38, 3.4, 0.55), mat(0x273040, { metalness: 0.6, roughness: 0.4 }), px, 1.7, 0));
    marketG.add(mesh(new THREE.BoxGeometry(0.44, 0.2, 0.6), mat(0xffd84a), px, 3.45, 0));
  }
  marketG.add(mesh(new THREE.BoxGeometry(3.9, 0.44, 0.65), mat(0x181f2c), 0, 3.65, 0));
  // 컨베이어 벨트 + X-ray 터널 박스
  marketG.add(mesh(new THREE.BoxGeometry(1.1, 0.65, 3.2), mat(0x202836, { metalness: 0.5 }), 2.35, 0.32, 0));
  marketG.add(mesh(new THREE.BoxGeometry(1.25, 1.05, 1.2), mat(0x131a26, { metalness: 0.6 }), 2.35, 1.12, 0));
  const xrayLed = mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshBasicMaterial({ color: 0x4dffb8 }), 0, 3.65, 0.38, false);
  marketG.add(xrayLed);
  const scanBeam = mesh(new THREE.PlaneGeometry(3.0, 2.9), new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }), 0, 1.6, 0, false);
  marketG.add(scanBeam);
  const mSign = sign('X-RAY 짐검사대 · 보안검색', 4.6, 0.58, '#0b121e', '#ffd84a');
  mSign.position.set(0, 4.35, 0);
  marketG.add(mSign);
  const dropZone = mesh(new THREE.RingGeometry(1.1, 1.5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.42, depthWrite: false }), 0, 0.04, 2.1, false);
  marketG.add(dropZone);
  COL.push({ x: MARKET_AT[0] - 1.7, z: MARKET_AT[1], r: 0.45 });
  COL.push({ x: MARKET_AT[0] + 1.7, z: MARKET_AT[1], r: 0.45 });
  addFac({ id: 'rp_market', name: 'X-ray 짐검사대', icon: 'board', act: '짐 X-ray 검사하기', at: [MARKET_AT[0] + 1.4, MARKET_AT[1] + 2.4], open: openXraySheet, tagAt: MARKET_AT, tagY: 4.9 });

  // ③ 우주 병원 (의무실 — 동쪽 [18.5, 4.5])
  const HOSP_AT = [18.5, 4.5];
  const hospG = new THREE.Group();
  hospG.position.set(HOSP_AT[0], 0, HOSP_AT[1]);
  faceTo(hospG, 0, 0);
  world.add(hospG);
  hospG.add(mesh(new THREE.BoxGeometry(5.6, 3.6, 4.4), mat(0xeaf4f8, { roughness: 0.45 }), 0, 1.8, 0));
  hospG.add(mesh(new THREE.BoxGeometry(5.9, 0.35, 4.7), mat(0x28b88a, { roughness: 0.4 }), 0, 3.7, 0));
  // 빛나는 초록 십자가
  const crossMat = new THREE.MeshBasicMaterial({ color: 0x4dffb8 });
  hospG.add(mesh(new THREE.BoxGeometry(1.1, 0.34, 0.14), crossMat, 0, 2.75, 2.25, false));
  hospG.add(mesh(new THREE.BoxGeometry(0.34, 1.1, 0.14), crossMat, 0, 2.75, 2.25, false));
  // 병원 앞 치유 침대 2개 + 초록 치유 존
  for (const bx of [-1.4, 1.4]) {
    hospG.add(mesh(new THREE.BoxGeometry(1.15, 0.45, 2.0), mat(0xffffff), bx, 0.28, 3.2));
    hospG.add(mesh(new THREE.BoxGeometry(0.9, 0.18, 0.45), mat(0x4dffb8), bx, 0.56, 2.55));
  }
  const healZone = mesh(new THREE.RingGeometry(1.4, 1.85, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4dffb8, transparent: true, opacity: 0.48, depthWrite: false }), 0, 0.05, 3.4, false);
  hospG.add(healZone);
  const hSign = sign('우주 병원 · 의무실', 4.2, 0.56, '#072219', '#4dffb8');
  hSign.position.set(0, 4.45, 0.6);
  hospG.add(hSign);
  COL.push({ x: HOSP_AT[0], z: HOSP_AT[1], r: 2.9 });
  addFac({ id: 'rp_hospital', name: '우주 병원', icon: 'heart', act: '치료 받기 · 의사 근무', at: [HOSP_AT[0] - 3.6, HOSP_AT[1] - 0.8], open: openHospitalSheet, tagAt: HOSP_AT, tagY: 5.1 });

  // ④ 우주 감옥 (격리실 — 서쪽 [-18.5, 4.5])
  const JAIL_AT = [-18.5, 4.5];
  const jailG = new THREE.Group();
  jailG.position.set(JAIL_AT[0], 0, JAIL_AT[1]);
  faceTo(jailG, 0, 0);
  world.add(jailG);
  // 바닥 + 뒤/양옆 벽 + 지붕
  jailG.add(mesh(new THREE.BoxGeometry(5.2, 0.2, 4.6), mat(0x1c212c), 0, 0.1, 0));
  jailG.add(mesh(new THREE.BoxGeometry(5.2, 3.6, 0.3), mat(0x283040), 0, 1.9, -2.15));
  jailG.add(mesh(new THREE.BoxGeometry(0.3, 3.6, 4.6), mat(0x283040), -2.45, 1.9, 0));
  jailG.add(mesh(new THREE.BoxGeometry(0.3, 3.6, 4.6), mat(0x283040), 2.45, 1.9, 0));
  jailG.add(mesh(new THREE.BoxGeometry(5.5, 0.35, 4.9), mat(0x161b24), 0, 3.8, 0));
  // 앞면 쇠창살 9개
  const barMat = mat(0x9fb0c4, { metalness: 0.8, roughness: 0.25 });
  for (let i = -4; i <= 4; i++) {
    jailG.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.5, 8), barMat, i * 0.52, 1.85, 2.15));
  }
  const jailBeacon = mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff3b3b }), 0, 4.2, 0, false);
  jailG.add(jailBeacon);
  const jSign = sign('우주 감옥 · 격리실', 4.2, 0.56, '#22080a', '#ff5a5a');
  jSign.position.set(0, 4.7, 0.6);
  jailG.add(jSign);
  COL.push({ x: JAIL_AT[0], z: JAIL_AT[1] - 1.6, r: 1.8 });
  addFac({ id: 'rp_jail', name: '우주 감옥', icon: 'board', act: '감옥 · 탈옥 / 면회', at: [JAIL_AT[0] + 3.6, JAIL_AT[1] - 0.8], open: openJailSheet, tagAt: JAIL_AT, tagY: 5.3 });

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

    if (state.role === '의사') {
      cdUntil = now + 2200;
      playerAnim('emote-yes', true);
      myHp = 100; myKoUntil = 0; syncHpUI();
      send('rp_heal', { x: px, z: pz, by: displayNameSafe() });
      giveCoin(20, '응급 치료 완료! (HP 100 회복)');
      sayMe('치료 완료! 다 나았어!');
      return;
    }

    if (state.role === '짐검사원') {
      cdUntil = now + 2200;
      playerAnim('emote-yes', true);
      scanRing.position.set(px, 0.08, pz);
      scanAnim = 1.0;
      send('rp_scan', { x: px, z: pz });
      // 1) 주변 AI 깡패 체포 → 감옥 수감!
      for (const b of bots) {
        if (now >= b.koUntil && Math.hypot(b.root.position.x - px, b.root.position.z - pz) < 6.5) {
          b.koUntil = now + 12000;
          b.root.position.set(JAIL_AT[0], 0, JAIL_AT[1]);
          b.ch?.anim('sit');
          b.tag.el.querySelector('.nm').textContent = `[수감 중] ${b.name}`;
          EXT.bubble(b.tag, '아 감옥 가기 싫은데!!');
          giveCoin(30, `${b.name} 체포 · 감옥 수감!`);
          sayMe('체포 완료! 감옥으로!');
          return;
        }
      }
      // 2) 주변 밀수 상자 적발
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
        toast('깡패나 빨간 밀수 상자 근처에서 스캔하면 바로 체포·압수해!');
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

  // ── 7-2. 가로 전체화면 토글 (Android/PC: Fullscreen + orientation.lock · iOS Safari: 몰입 모드 + 주소창 숨김 안내) ──
  let softFs = false;
  async function toggleLandscapeFullscreen() {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsEl || softFs) {
      softFs = false;
      document.body.classList.remove('rp-immerse');
      if (fsEl) {
        try { await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen?.()); } catch {}
        try { screen.orientation?.unlock?.(); } catch {}
      }
      syncFsLabel();
      toast('전체화면을 닫았어');
      return;
    }
    const rootEl = document.documentElement;
    const req = rootEl.requestFullscreen || rootEl.webkitRequestFullscreen;
    if (req) {
      try {
        await req.call(rootEl);
        let locked = false;
        if (screen.orientation && screen.orientation.lock) {
          try { await screen.orientation.lock('landscape'); locked = true; } catch {}
        }
        setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
        syncFsLabel();
        toast(locked ? '가로 전체화면으로 바꿨어!' : '전체화면 완료! 폰을 옆으로 돌리면 가로로 꽉 차');
        return;
      } catch {}
    }
    // iOS Safari 등 Fullscreen API가 막힌 브라우저 → 몰입 모드(UI 최소화 + 주소창 숨김 유도)
    softFs = true;
    document.body.classList.add('rp-immerse');
    try { window.scrollTo(0, 1); } catch {}
    syncFsLabel();
    toast('아이폰 사파리는 자동 전체화면이 막혀 있어 · 폰을 옆으로 돌리고 사파리 "도구 막대 가리기" 또는 "홈 화면에 추가"를 써 봐!');
  }

  // 사이드 버튼 추가(직업 · 사진 · 가로 전체화면)
  addButton({ id: 'rpRoleBtn', icon: 'user', label: '직업', onClick: openRoleSheet });
  const photoBtn = addButton({ id: 'rpPhotoBtn', icon: 'board', label: '사진', onClick: takePhoto });
  if (photoBtn && photoBtn.firstElementChild) {
    photoBtn.firstElementChild.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';
  }
  const fsBtn = addButton({ id: 'rpFsBtn', icon: 'board', label: '가로전체', onClick: toggleLandscapeFullscreen });
  if (fsBtn && fsBtn.firstElementChild) {
    fsBtn.firstElementChild.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
  }
  const syncFsLabel = () => {
    const on = !!(document.fullscreenElement || document.webkitFullscreenElement) || softFs;
    const sp = fsBtn && fsBtn.querySelector('span');
    if (sp) sp.textContent = on ? '화면복귀' : '가로전체';
  };
  document.addEventListener('fullscreenchange', syncFsLabel);
  document.addEventListener('webkitfullscreenchange', syncFsLabel);

  // ── 7-3. 깔끔한 기본 UI + 유저 커스텀 「UI 설정」 패널 (저장 유지) ──
  const uiKey = 'dwk_ui_cfg_v1';
  const uiCfg = Object.assign({
    preset: 'clean', // clean(깔끔 기본) | full(전체) | none(완전 숨김)
    chat: true,
    quick: false,
    side: false,
    stat: false,
    tags: true,
    act: true,
    gfx: 'mid', // low(1.0) | mid(1.6 기본) | high(2.0 최고화질)
    size: 'md', // sm | md | lg
  }, DC.store.get(uiKey, {}));

  function applyUiCfg() {
    DC.store.set(uiKey, uiCfg);
    const b = document.body.classList;
    b.toggle('ui-hide-all', uiCfg.preset === 'none');
    b.toggle('ui-hide-chat', !uiCfg.chat);
    b.toggle('ui-hide-quick', !uiCfg.quick);
    b.toggle('ui-hide-side', !uiCfg.side);
    b.toggle('ui-hide-stat', !uiCfg.stat);
    b.toggle('ui-hide-tags', !uiCfg.tags);
    b.toggle('ui-hide-act', !uiCfg.act);
    b.toggle('ui-sz-sm', uiCfg.size === 'sm');
    b.toggle('ui-sz-lg', uiCfg.size === 'lg');
    // 초대받기 원형 버튼은 항상 정리(우측 하단 행성 원정 버튼과 겹침 방지)
    document.querySelectorAll('button').forEach((btn) => {
      const txt = (btn.textContent || '').trim();
      if (txt === '초대받기') btn.style.display = 'none';
    });
    // 화질(저/중/고) 즉시 반영
    if (renderer) {
      const maxDpr = uiCfg.gfx === 'low' ? 1.0 : uiCfg.gfx === 'high' ? 2.25 : 1.65;
      const targetDpr = Math.min(devicePixelRatio || 1, maxDpr);
      if (Math.abs(renderer.getPixelRatio() - targetDpr) > 0.05) {
        renderer.setPixelRatio(targetDpr);
        window.dispatchEvent(new Event('resize'));
      }
      renderer.shadowMap.enabled = uiCfg.gfx === 'high' || (!EXT.LITE && uiCfg.gfx !== 'low');
    }
  }

  function setPreset(p) {
    uiCfg.preset = p;
    if (p === 'clean') { uiCfg.chat = true; uiCfg.quick = false; uiCfg.side = false; uiCfg.stat = false; uiCfg.tags = true; uiCfg.act = true; }
    else if (p === 'full') { uiCfg.chat = true; uiCfg.quick = true; uiCfg.side = true; uiCfg.stat = true; uiCfg.tags = true; uiCfg.act = true; }
    applyUiCfg();
  }

  function openUiSettings() {
    const seg = (items, cur, onPick) => el('div', { class: 'ui-seg' }, items.map(([v, label]) =>
      el('button', { type: 'button', class: cur === v ? 'on' : '', onclick: () => { onPick(v); openUiSettings(); } }, label)
    ));
    const tog = (k, label) => {
      const inp = el('input', { type: 'checkbox' });
      inp.checked = !!uiCfg[k];
      inp.onchange = () => { uiCfg[k] = inp.checked; if (uiCfg.preset === 'none') uiCfg.preset = 'clean'; applyUiCfg(); };
      return el('label', { class: 'ui-tog' }, el('span', {}, label), inp);
    };
    sheet('UI 설정 · 빠른 메뉴',
      el('small', { style: 'color:#9fb4c8' }, '화면 모드'),
      seg([['clean', '깔끔 (기본)'], ['full', '전체 보기'], ['none', '완전 숨김']], uiCfg.preset, setPreset),
      el('small', { style: 'color:#9fb4c8' }, '그래픽 화질 (선명도 ↔ 속도)'),
      seg([['low', '저사양'], ['mid', '선명 (기본)'], ['high', '최고화질']], uiCfg.gfx, (v) => { uiCfg.gfx = v; applyUiCfg(); }),
      el('small', { style: 'color:#9fb4c8' }, 'UI 크기'),
      seg([['sm', '작게'], ['md', '보통'], ['lg', '크게']], uiCfg.size, (v) => { uiCfg.size = v; applyUiCfg(); }),
      el('small', { style: 'color:#9fb4c8' }, '원하는 것만 켜기/끄기'),
      el('div', { class: 'ui-togs' },
        tog('chat', '채팅 입력창 보이기'),
        tog('quick', '빠른 말 칩 보이기'),
        tog('side', '오른쪽 버튼들(미션·도감·펫·친구) 보이기'),
        tog('stat', '상단 레벨·코인·타이틀 보이기'),
        tog('tags', '캐릭터 이름표 보이기'),
        tog('act', '오른쪽 아래 직업 액션 버튼 보이기')
      ),
      el('small', { style: 'color:#9fb4c8' }, '빠른 기능'),
      el('div', { class: 'ui-quick-row' },
        el('button', { type: 'button', class: 'btn k', onclick: () => { closeSheet(); openRoleSheet(); } }, '직업 바꾸기'),
        el('button', { type: 'button', class: 'btn k', onclick: () => { closeSheet(); toggleLandscapeFullscreen(); } }, '가로 전체화면'),
        el('button', { type: 'button', class: 'btn k', onclick: () => { closeSheet(); takePhoto(); } }, '3D 인증샷'),
        el('button', { type: 'button', class: 'btn k', onclick: () => { closeSheet(); window.__world?.openQuests?.(); } }, '오늘 미션')
      )
    );
  }

  const cfgBtn = el('button', { class: 'rp-cfg-btn', id: 'rpUiBtn', type: 'button', onclick: openUiSettings }, '⚙ UI');
  const wardBtn = el('button', { class: 'rp-ward-btn', id: 'rpWardBtn', type: 'button', onclick: openWardrobeSheet }, '👕 옷장');
  document.body.append(cfgBtn, wardBtn);
  applyUiCfg();
  setTimeout(applyUiCfg, 1200);

  // ── 10. 옷장(4체형 × 12색 × 모자10 × 등5 × 무기6) 실시간 갈아입기 ──
  const wKey = 'dwk_wardrobe_v1';
  const ward = Object.assign({ model: 0, tint: 'orig', hat: 'none', back: 'none', weapon: 'none' }, DC.store.get(wKey, {}));
  async function applyWardrobeLive() {
    DC.store.set(wKey, ward);
    const code = EXT.K.encodeChar(EXT.me());
    await EXT.dress(player, code);
    syncRoleUI();
    send('rp_wardrobe', ward);
  }
  function openWardrobeSheet() {
    const K = EXT.K;
    const chipRow = (items, cur, onPick) => el('div', { class: 'rp-chips' }, items.map(([v, label]) =>
      el('button', { type: 'button', class: 'rp-chip' + (cur === v ? ' on' : ''), onclick: async () => { onPick(v); await applyWardrobeLive(); openWardrobeSheet(); } }, label)
    ));
    sheet('옷장 · 스킨 & 무기',
      el('small', { style: 'color:#9fb4c8' }, '기본 복장 (4종)'),
      chipRow((K.KAYKIT_LABELS || ['기사', '로그', '마법사', '파이터']).map((n, i) => [i, n]), ward.model, (v) => { ward.model = v; }),
      el('small', { style: 'color:#9fb4c8' }, '옷 컬러 (12종)'),
      chipRow((K.WARDROBE_TINTS || []).map(t => [t.id, t.name]), ward.tint, (v) => { ward.tint = v; }),
      el('small', { style: 'color:#9fb4c8' }, '손 무기 (맞짱할 때 휘두름)'),
      chipRow((K.WEAPONS || []).map(w => [w.id, w.name]), ward.weapon, (v) => { ward.weapon = v; }),
      el('small', { style: 'color:#9fb4c8' }, '등 장식 (5종)'),
      chipRow((K.BACK_ITEMS || []).map(b => [b.id, b.name]), ward.back, (v) => { ward.back = v; }),
      el('small', { style: 'color:#9fb4c8' }, '모자 · 헬멧 (10종)'),
      chipRow((K.HAT_ORDER || []).map(id => [id, K.HAT_DEF?.[id]?.name || id]), ward.hat, (v) => { ward.hat = v; })
    );
  }

  // ── 11. GTA 맞짱(PvP + AI 깡패 NPC 2명 + 넉백 + 3D 타격 링 + HP 바) + 점프(Space / 버튼) ──
  let myHp = 100, myKoUntil = 0, atkCombo = 0, atkCd = 0;
  let jumpY = 0, jumpVy = 0;
  const hpBar = el('div', { class: 'rp-hp hidden', id: 'rpHp' }, el('span', { id: 'rpHpTxt' }, 'HP 100'), el('i', { id: 'rpHpFill', style: 'width:100%' }));
  const fightBtn = el('button', { class: 'rp-fight-btn', id: 'rpFightBtn', type: 'button', onclick: doBrawlAttack }, el('b', {}, '맞짱'), el('em', {}, 'F'));
  const jumpBtn = el('button', { class: 'rp-jump-btn', id: 'rpJumpBtn', type: 'button', onclick: doJump }, el('b', {}, '점프'), el('em', {}, 'Space'));
  document.body.append(hpBar, fightBtn, jumpBtn);

  function doJump() {
    if (jumpY > 0.02 || performance.now() < myKoUntil) return;
    jumpVy = 9.2;
    playerAnim('jump', true);
    send('rp_jump', {});
  }
  const hitRing = mesh(new THREE.RingGeometry(0.4, 0.78, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4a4a, transparent: true, opacity: 0, depthWrite: false }), 0, 0.14, 0, false);
  world.add(hitRing);
  let hitRingT = 0;

  function syncHpUI() {
    const t = document.getElementById('rpHpTxt'), f = document.getElementById('rpHpFill');
    if (t) t.textContent = myHp <= 0 ? '기절 중…' : `HP ${myHp}`;
    if (f) f.style.width = `${Math.max(0, myHp)}%`;
    hpBar.classList.toggle('hidden', myHp >= 100);
  }

  function takeDamage(dmg, kx = 0, kz = 0, fromName = '상대') {
    const now = performance.now();
    if (now < myKoUntil) return;
    myHp = Math.max(0, myHp - dmg);
    player.root.position.x += kx;
    player.root.position.z += kz;
    syncHpUI();
    if (myHp <= 0) {
      myKoUntil = now + 3200;
      playerAnim('die', true);
      sayMe('으악 기절!!');
      toast(`${fromName}한테 KO 당했어! 3초 뒤 우주 병원에서 깨어나`);
      setTimeout(() => { myHp = 100; myKoUntil = 0; player.root.position.set(HOSP_AT[0] - 3.6, 0, HOSP_AT[1]); playerAnim('idle', false); syncHpUI(); sayMe('병원에서 살아났다!'); }, 3200);
    } else {
      playerAnim('hit', true);
      sayMe(`-${dmg}!`);
    }
  }

  // AI 맞짱 깡패 NPC 2명 (혼자서도 바로 GTA 난투 가능)
  const bots = [];
  async function spawnBrawlBot(name, x, z, modelIdx, weapon) {
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    scene.add(root);
    const ch = await EXT.K.makeCharacter(EXT.K.defaultChar(), { model: modelIdx, tint: 'red', hat: 'none', back: 'none', weapon });
    if (ch) { ch.root.scale.setScalar(EXT.CH_S); root.add(ch.root); ch.anim('idle'); }
    const tag = EXT.makeTag('npc', `[깡패] ${name} · HP 100`);
    tag.obj = root; tag.h = 1.65;
    bots.push({ name, root, ch, tag, home: { x, z }, hp: 100, koUntil: 0, atkAt: 0, aggroUntil: 0 });
  }
  spawnBrawlBot('짐칸 깡패', -5.5, -16.5, 3, 'bat');
  spawnBrawlBot('수상한 밀수꾼', 6.0, -16.5, 1, 'pan');

  function doBrawlAttack() {
    const now = performance.now();
    if (now < atkCd || now < myKoUntil) return;
    atkCd = now + 480;
    atkCombo = (atkCombo + 1) % 2;
    playerAnim(atkCombo ? 'attack1' : 'attack2', true);
    const px = player.root.position.x, pz = player.root.position.z;
    const fx = Math.sin(player.root.rotation.y), fz = Math.cos(player.root.rotation.y);
    const dmg = ward.weapon && ward.weapon !== 'none' ? 25 : 18;
    hitRing.position.set(px + fx * 1.1, 0.16, pz + fz * 1.1);
    hitRingT = 1.0;

    // 1) AI 깡패 타격
    let landed = false;
    for (const b of bots) {
      if (now < b.koUntil) continue;
      const dist = Math.hypot(b.root.position.x - px, b.root.position.z - pz);
      if (dist < 3.4) {
        landed = true;
        b.hp = Math.max(0, b.hp - dmg);
        b.aggroUntil = now + 10000;
        const dx = b.root.position.x - px, dz = b.root.position.z - pz, d = Math.hypot(dx, dz) || 1;
        b.root.position.x += (dx / d) * 0.9;
        b.root.position.z += (dz / d) * 0.9;
        if (b.hp <= 0) {
          b.koUntil = now + 5000;
          b.ch?.anim('die', { once: true });
          b.tag.el.querySelector('.nm').textContent = `[깡패] ${b.name} · KO!`;
          EXT.bubble(b.tag, '아이고 졌다!!');
          giveCoin(30, `${b.name} KO 승리!`);
          sayMe('이겼다 ㅋㅋ');
        } else {
          b.ch?.anim('hit', { once: true });
          b.tag.el.querySelector('.nm').textContent = `[깡패] ${b.name} · HP ${b.hp}`;
          EXT.bubble(b.tag, `-${dmg}! 야 이 자식아!`);
        }
      }
    }
    // 2) 실시간 멀티플레이 다른 유저 타격 전송
    send('rp_hit', { x: px, z: pz, fx, fz, dmg, by: state.role });
    if (!landed) sayMe('헛스윙!');
  }

  onMsg('rp_hit', (m) => {
    if (!m || typeof m.x !== 'number') return;
    const px = player.root.position.x, pz = player.root.position.z;
    if (Math.hypot(m.x - px, m.z - pz) < 3.4) {
      takeDamage(m.dmg || 20, (m.fx || 0) * 1.1, (m.fz || 0) * 1.1, m.by || '유저');
    }
  });

  window.addEventListener('keydown', (e) => {
    if (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === 'f' || e.key === 'F') doBrawlAttack();
    else if (e.code === 'Space') { e.preventDefault(); doJump(); }
  });

  onTick((dt, t) => {
    const now = performance.now();
    // 점프 물리(중력)
    if (jumpY > 0 || jumpVy > 0) {
      jumpY += jumpVy * dt;
      jumpVy -= 26 * dt;
      if (jumpY <= 0) { jumpY = 0; jumpVy = 0; }
      player.root.position.y = jumpY;
    }
    // 병원 치유 존 맥동 + 감옥 경광등 깜빡임 + 수감 시 철창 안 유지
    healZone.scale.setScalar(1 + Math.sin(t * 3.5) * 0.08);
    jailBeacon.material.color.setHex((Math.floor(t * 4) % 2) ? 0xff2a2a : 0x440808);
    if (now < jailUntil) {
      const dx = player.root.position.x - JAIL_AT[0], dz = player.root.position.z - JAIL_AT[1];
      if (Math.hypot(dx, dz) > 1.7) player.root.position.set(JAIL_AT[0], 0, JAIL_AT[1]);
    }
    // 병원 치유 존 위에 서면 자동 회복
    if (myHp > 0 && myHp < 100 && Math.hypot(player.root.position.x - (HOSP_AT[0] - 3.0), player.root.position.z - HOSP_AT[1]) < 3.2) {
      myHp = 100; syncHpUI(); sayMe('병원에서 자동 회복!');
    }
    if (hitRingT > 0) {
      hitRingT = Math.max(0, hitRingT - dt * 3.2);
      hitRing.scale.setScalar(1 + (1 - hitRingT) * 2.2);
      hitRing.material.opacity = hitRingT * 0.85;
    }
    // 자연 회복(비전투 시)
    if (myHp > 0 && myHp < 100 && now > myKoUntil && Math.random() < dt * 0.5) { myHp = Math.min(100, myHp + 2); syncHpUI(); }
    // AI 깡패 NPC 루프
    const px = player.root.position.x, pz = player.root.position.z;
    for (const b of bots) {
      b.ch?.mixer.update(dt);
      if (b.koUntil > 0) {
        if (now >= b.koUntil) {
          b.koUntil = 0; b.hp = 100; b.aggroUntil = 0;
          b.root.position.set(b.home.x, 0, b.home.z);
          b.ch?.anim('idle');
          b.tag.el.querySelector('.nm').textContent = `[깡패] ${b.name} · HP 100`;
        }
        continue;
      }
      if (now < b.aggroUntil && now > myKoUntil) {
        const dx = px - b.root.position.x, dz = pz - b.root.position.z, dist = Math.hypot(dx, dz) || 1;
        b.root.rotation.y = Math.atan2(dx, dz);
        if (dist > 2.2 && dist < 12) {
          b.root.position.x += (dx / dist) * dt * 2.9;
          b.root.position.z += (dz / dist) * dt * 2.9;
          b.ch?.anim('walk');
        } else if (dist <= 2.4 && now > b.atkAt) {
          b.atkAt = now + 1500;
          b.ch?.anim('attack1', { once: true });
          takeDamage(12, (dx / dist) * 0.6, (dz / dist) * 0.6, b.name);
        } else {
          b.ch?.anim('idle');
        }
      }
    }
  });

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
      sendToJail(15, '짐검사원 X-ray 스캔에 밀수품이 걸렸어!');
    }
  });
  onMsg('rp_heal', (m) => {
    if (m && Math.hypot(m.x - player.root.position.x, m.z - player.root.position.z) < 7.5) {
      myHp = 100; myKoUntil = 0; syncHpUI();
      sayMe('의사 덕분에 다 나았다!');
      toast(`${m.by || '의사'}가 치료해 줘서 HP 100 회복!`);
    }
  });

  // ── 병원 · 감옥 · X-ray 짐검사대 인터랙션 시트 & 수감/탈옥 로직 ──
  const displayNameSafe = () => (EXT.displayName ? EXT.displayName() : state.role);
  let jailUntil = 0, breakHits = 0;

  function sendToJail(sec = 15, reason = '규칙 위반으로 감옥에 수감됐어!') {
    jailUntil = performance.now() + sec * 1000;
    breakHits = 0;
    player.root.position.set(JAIL_AT[0], 0, JAIL_AT[1]);
    sayMe('으악 감옥 갇혔다!');
    toast(`${reason} (${sec}초 수감 · 감옥 버튼으로 탈옥 가능)`);
  }

  function openHospitalSheet() {
    sheet('우주 병원 · 의무실',
      el('p', { class: 'lead' }, `현재 체력: HP ${myHp} / 100. 맞짱이나 원정에서 다치면 여기서 바로 치료받을 수 있어.`),
      el('div', { class: 'rp-grid' },
        el('button', {
          class: 'rp-card', type: 'button', style: '--rp-c:#4dffb8',
          onclick: () => { myHp = 100; myKoUntil = 0; syncHpUI(); closeSheet(); sayMe('완치됐다!'); toast('병원 치료 완료 · HP 100 회복!'); },
        }, el('div', {}, el('b', {}, '즉시 치료 받기 (무료)'), el('small', {}, '체력을 100%까지 바로 회복해')), el('span', { class: 'tag-on' }, '치료')),
        el('button', {
          class: 'rp-card', type: 'button', style: '--rp-c:#5fe8ff',
          onclick: () => { setRole('의사'); closeSheet(); toast('[의사]로 출근 완료! 오른쪽 아래 버튼으로 다친 사람을 치료해 줘'); },
        }, el('div', {}, el('b', {}, '의사로 근무하기'), el('small', {}, '주변 다친 유저를 치료할 때마다 +20코인')), el('span', { class: 'tag-on' }, '전직'))
      )
    );
  }

  function openJailSheet() {
    const now = performance.now();
    const inJail = now < jailUntil;
    const left = Math.max(0, Math.ceil((jailUntil - now) / 1000));
    sheet('우주 감옥 · 격리실',
      el('p', { class: 'lead' }, inJail ? `수감 중! 석방까지 ${left}초 남았어. 환기구를 3번 뜯으면 탈옥할 수 있어.` : '밀수꾼이나 광장 깡패가 체포되면 여기 갇혀. 직접 체험해 볼 수도 있어.'),
      el('div', { class: 'rp-grid' },
        inJail
          ? el('button', {
              class: 'rp-card', type: 'button', style: '--rp-c:#ff6a4a',
              onclick: () => {
                breakHits++;
                if (breakHits >= 3) {
                  jailUntil = 0; breakHits = 0;
                  player.root.position.set(JAIL_AT[0] + 4.2, 0, JAIL_AT[1]);
                  closeSheet();
                  sayMe('탈옥 성공 ㅋㅋㅋ!!');
                  giveCoin(25, '감옥 탈옥 성공!');
                } else {
                  toast(`환기구 뜯는 중… (${breakHits}/3)`);
                  openJailSheet();
                }
              },
            }, el('div', {}, el('b', {}, `환기구 뜯고 탈옥하기 (${breakHits}/3)`), el('small', {}, '3번 누르면 철창 밖으로 탈출 +25코인')), el('span', { class: 'tag-on' }, '탈옥'))
          : el('button', {
              class: 'rp-card', type: 'button', style: '--rp-c:#ff5a5a',
              onclick: () => { closeSheet(); sendToJail(15, '감옥 체험 입소!'); },
            }, el('div', {}, el('b', {}, '감옥 직접 들어가 보기 (15초)'), el('small', {}, '철창 안에 갇혀 보고 탈옥도 해 볼 수 있어')), el('span', { class: 'tag-on' }, '입소')),
        el('button', {
          class: 'rp-card', type: 'button', style: '--rp-c:#ffd84a',
          onclick: () => { setRole('짐검사원'); closeSheet(); toast('[짐검사원]으로 근무 시작! 깡패나 밀수꾼을 스캔해 감옥에 넣어 봐'); },
        }, el('div', {}, el('b', {}, '짐검사원(보안관) 되기'), el('small', {}, '근처 깡패·밀수꾼을 스캔해 감옥 수감 +30코인')), el('span', { class: 'tag-on' }, '전직'))
      )
    );
  }

  function openXraySheet() {
    const banned = carryingCrate || (ward.weapon && ward.weapon !== 'none');
    if (xrayLed && xrayLed.material) xrayLed.material.color.setHex(banned ? 0xff3b3b : 0x4dffb8);
    sheet('X-RAY 짐검사대 · 보안검색',
      el('p', { class: 'lead' }, banned ? '🚨 삐빅!! X-ray에 금지 물품(무기 또는 밀수 상자)이 찍혔어!' : '✅ 통과! 금지 물품 없음. 깔끔한 탑승객이야.'),
      el('div', { class: 'rp-grid' },
        banned
          ? el('button', {
              class: 'rp-card', type: 'button', style: '--rp-c:#ff5a5a',
              onclick: () => { carryingCrate = false; carryMesh.visible = false; syncRoleUI(); closeSheet(); sendToJail(15, 'X-ray 검사대에서 금지 물품 적발!'); },
            }, el('div', {}, el('b', {}, '자수하고 감옥 가기'), el('small', {}, '금지 물품 압수 후 15초 격리실 이동')), el('span', { class: 'tag-on' }, '수감'))
          : el('button', {
              class: 'rp-card', type: 'button', style: '--rp-c:#4dffb8',
              onclick: () => { closeSheet(); giveCoin(10, '보안 검색 통과 보너스'); sayMe('검색 통과!'); },
            }, el('div', {}, el('b', {}, '보안 통과 도장 받기'), el('small', {}, '정상 탑승객 확인 +10코인')), el('span', { class: 'tag-on' }, '통과')),
        el('button', {
          class: 'rp-card', type: 'button', style: '--rp-c:#ffd84a',
          onclick: () => { setRole('짐검사원'); closeSheet(); toast('[짐검사원]으로 검색대 근무 시작!'); },
        }, el('div', {}, el('b', {}, '짐검사원으로 근무하기'), el('small', {}, '스캔 버튼으로 밀수품·깡패 적발')), el('span', { class: 'tag-on' }, '전직'))
      )
    );
  }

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
