// ship-cabin-3d.js — 돈워너노우호 실시간 3D 우주선 외관 + 기내 좌석 줌인 + 창가석 뷰 (Three.js r180 · 2026-11-29)
import * as THREE from 'three';

const DECK_META = {
  1: { name: '퍼스트 브릿지', accent: 0xf6c866, rows: [1, 6], layout: ['A', '|', 'B', 'C', '|', 'D'], windows: ['A', 'D'], aisles: ['B', 'C'], pitch: 1.55, skylight: false, exitRow: null },
  2: { name: '파노라마 비즈니스', accent: 0x69e4ff, rows: [7, 14], layout: ['A', 'B', '|', 'C', 'D'], windows: ['A', 'D'], aisles: ['B', 'C'], pitch: 1.32, skylight: true, exitRow: null },
  3: { name: '메인 아레나 홀', accent: 0xdce8ff, rows: [15, 26], layout: ['A', 'B', 'C', '|', 'D', 'E', 'F'], windows: ['A', 'F'], aisles: ['C', 'D'], pitch: 1.12, skylight: false, exitRow: 21 },
  4: { name: '스타 라운지', accent: 0xba92ff, rows: [27, 34], layout: ['A', 'B', '|', 'C', 'D', 'E', '|', 'F', 'G'], windows: ['A', 'G'], aisles: ['B', 'C', 'E', 'F'], pitch: 1.18, skylight: false, exitRow: null }
};

export function initShipCabin3D(canvas, opts = {}) {
  const onPickSeat = opts.onPickSeat || (() => {});
  const onModeChange = opts.onModeChange || (() => {});

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02040b);
  scene.fog = new THREE.FogExp2(0x020510, 0.011);

  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.08, 220);

  // 조명
  const amb = new THREE.AmbientLight(0x8aa8d8, 0.72);
  scene.add(amb);
  const sun = new THREE.DirectionalLight(0xfff5e8, 2.5);
  sun.position.set(18, 12, 16);
  scene.add(sun);
  const cyanRim = new THREE.DirectionalLight(0x5ae2ff, 1.5);
  cyanRim.position.set(-16, 6, -12);
  scene.add(cyanRim);

  // ── 1. 깊은 우주 배경: 별빛 + 회전하는 토성형 링 행성 + 푸른 행성 지평선 ──
  const spaceGroup = new THREE.Group();
  scene.add(spaceGroup);

  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const r = 38 + Math.random() * 95;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.cos(ph);
    starPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xeaf4ff, size: 0.24, transparent: true, opacity: 0.9 }));
  spaceGroup.add(stars);

  // 좌현 창밖: 거대한 토성형 링 행성 (창가석 A열 현창 정중앙에 완벽히 들어오는 높이!)
  const leftPlanet = new THREE.Group();
  leftPlanet.position.set(-34, 1.8, -6);
  const lpBody = new THREE.Mesh(
    new THREE.SphereGeometry(8.2, 36, 28),
    new THREE.MeshStandardMaterial({ color: 0x3564b8, emissive: 0x122c5c, roughness: 0.45, metalness: 0.15 })
  );
  const lpAtmo = new THREE.Mesh(
    new THREE.SphereGeometry(9.0, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0x69e4ff, transparent: true, opacity: 0.22, side: THREE.BackSide })
  );
  const lpRing1 = new THREE.Mesh(
    new THREE.RingGeometry(10.5, 15.2, 64),
    new THREE.MeshBasicMaterial({ color: 0x8be9ff, side: THREE.DoubleSide, transparent: true, opacity: 0.48 })
  );
  lpRing1.rotation.set(Math.PI / 2.35, 0.22, 0.2);
  const lpRing2 = new THREE.Mesh(
    new THREE.RingGeometry(15.7, 17.0, 64),
    new THREE.MeshBasicMaterial({ color: 0xf6c866, side: THREE.DoubleSide, transparent: true, opacity: 0.34 })
  );
  lpRing2.rotation.copy(lpRing1.rotation);
  leftPlanet.add(lpBody, lpAtmo, lpRing1, lpRing2);
  spaceGroup.add(leftPlanet);

  // 우현 창밖: 황금·자수정 쌍성 행성 + 위성 (창가석 D/F/G열 현창 정중앙 뷰!)
  const rightPlanet = new THREE.Group();
  rightPlanet.position.set(34, 1.8, -6);
  const rpBody = new THREE.Mesh(
    new THREE.SphereGeometry(7.2, 32, 24),
    new THREE.MeshStandardMaterial({ color: 0x6d4298, emissive: 0x261242, roughness: 0.5, metalness: 0.22 })
  );
  const rpAtmo = new THREE.Mesh(
    new THREE.SphereGeometry(7.9, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0xc99cff, transparent: true, opacity: 0.18, side: THREE.BackSide })
  );
  const rpMoon = new THREE.Mesh(
    new THREE.SphereGeometry(1.7, 20, 16),
    new THREE.MeshStandardMaterial({ color: 0xf6c866, emissive: 0x4a2f08, roughness: 0.45 })
  );
  rpMoon.position.set(-10.5, 4.2, 3.5);
  rightPlanet.add(rpBody, rpAtmo, rpMoon);
  spaceGroup.add(rightPlanet);

  // ── 2. 외관 3D 우주선 (STARSHIP DWK-01) ──
  const exteriorGroup = new THREE.Group();
  scene.add(exteriorGroup);

  const mHull = new THREE.MeshStandardMaterial({ color: 0xcbd6ec, metalness: 0.86, roughness: 0.24 });
  const mHullDark = new THREE.MeshStandardMaterial({ color: 0x182238, metalness: 0.72, roughness: 0.32 });
  const mGlass = new THREE.MeshStandardMaterial({ color: 0x69e4ff, emissive: 0x2692bf, emissiveIntensity: 0.85, metalness: 0.9, roughness: 0.1 });
  const mGlowCyan = new THREE.MeshBasicMaterial({ color: 0x69e4ff });
  const mGlowGold = new THREE.MeshBasicMaterial({ color: 0xf6c866 });

  // 메인 원통 선체 + 노즈콘 + 후미 엔진
  const hullBody = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 11.4, 32), mHull);
  hullBody.rotation.x = Math.PI / 2;
  exteriorGroup.add(hullBody);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.55, 3.4, 32), mHull);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -7.4;
  exteriorGroup.add(nose);

  // 조종석 파노라마 유리창
  const cockpitWin = new THREE.Mesh(new THREE.SphereGeometry(1.22, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.45), mGlass);
  cockpitWin.rotation.x = -Math.PI * 0.35;
  cockpitWin.position.set(0, 0.52, -6.2);
  exteriorGroup.add(cockpitWin);

  // 흑요석 하부 열방패 (SpaceX Starship 감성)
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.75, 11.3, 24, 1, false, Math.PI * 0.65, Math.PI * 0.7), mHullDark);
  shield.rotation.x = Math.PI / 2;
  exteriorGroup.add(shield);

  // 델타 날개 + 꼬리 날개 + 항법등
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 3.2), mHullDark);
    wing.position.set(s * 2.5, -0.35, 1.8);
    wing.rotation.y = s * 0.32;
    wing.rotation.z = s * -0.08;
    exteriorGroup.add(wing);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.05, 0.1), mGlowCyan);
    trim.position.set(s * 2.5, -0.32, 3.35);
    trim.rotation.y = s * 0.32;
    exteriorGroup.add(trim);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 1.5), mHull);
    fin.position.set(s * 1.45, 0.75, -5.2);
    fin.rotation.y = s * 0.4;
    fin.rotation.z = s * 0.42;
    exteriorGroup.add(fin);

    // 윙팁 스트로브
    const navLight = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), new THREE.MeshBasicMaterial({ color: s < 0 ? 0xfc3d21 : 0x4ff0b0 }));
    navLight.position.set(s * 4.35, -0.46, 2.45);
    exteriorGroup.add(navLight);
  }

  // 외관 현창 줄 (4개 구역 발광 띠)
  const deckExtBands = {};
  const bandConfigs = [
    { d: 1, z: -4.1, len: 2.0, col: 0xf6c866 },
    { d: 2, z: -1.5, len: 2.3, col: 0x69e4ff },
    { d: 3, z: 1.5, len: 2.8, col: 0xe6f0ff },
    { d: 4, z: 4.3, len: 2.0, col: 0xba92ff }
  ];
  for (const bc of bandConfigs) {
    const mat = new THREE.MeshBasicMaterial({ color: bc.col, transparent: true, opacity: 0.32 });
    const g = new THREE.Group();
    for (const s of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, bc.len), mat);
      strip.position.set(s * 1.62, 0.28, bc.z);
      g.add(strip);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.032, 8, 36), mat);
    ring.position.set(0, 0, bc.z);
    g.add(ring);
    exteriorGroup.add(g);
    deckExtBands[bc.d] = mat;
  }

  // 후미 추진기 3발 + 이온 화염
  const extFlames = [];
  for (const [tx, ty] of [[0, 0.36], [-0.52, -0.34], [0.52, -0.34]]) {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.7, 16), mHullDark);
    noz.rotation.x = Math.PI / 2;
    noz.position.set(tx, ty, 5.95);
    const fl = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 2.8, 16),
      new THREE.MeshBasicMaterial({ color: 0x5be3ff, transparent: true, opacity: 0.78 })
    );
    fl.rotation.x = Math.PI / 2;
    fl.position.set(tx, ty, 7.6);
    const flCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 1.8, 12),
      new THREE.MeshBasicMaterial({ color: 0xff7b38, transparent: true, opacity: 0.92 })
    );
    flCore.rotation.x = Math.PI / 2;
    flCore.position.set(tx, ty, 7.1);
    exteriorGroup.add(noz, fl, flCore);
    extFlames.push(fl, flCore);
  }
  const engineLight = new THREE.PointLight(0x52dcff, 4.5, 18);
  engineLight.position.set(0, 0, 7.8);
  exteriorGroup.add(engineLight);

  // ── 3. 실내 3D 기내 캐빈 그룹 (좌석 클릭 시 카메라가 실제로 들어가는 공간!) ──
  const cabinGroup = new THREE.Group();
  cabinGroup.visible = false;
  scene.add(cabinGroup);

  const cabinLight1 = new THREE.PointLight(0xc4e2ff, 5.4, 24);
  cabinLight1.position.set(0, 2.35, 0);
  cabinGroup.add(cabinLight1);
  const cabinLight2 = new THREE.PointLight(0x69e4ff, 4.2, 24);
  cabinLight2.position.set(0, 2.15, -6.5);
  cabinGroup.add(cabinLight2);
  const cabinLight3 = new THREE.PointLight(0x9ac0ff, 4.2, 24);
  cabinLight3.position.set(0, 2.15, 6.5);
  cabinGroup.add(cabinLight3);

  const seatMeshes = []; // raycast 대상
  const seatPosMap = new Map(); // code -> { x, y, z, col, row, isWindow, side, isExit }
  let currentDeckId = 1;
  let currentOccupied = new Map();
  let currentSelected = null;
  let currentMine = null;

  // 에르고노믹 3D 우주선 시트 제작
  const mSeatBase = new THREE.MeshStandardMaterial({ color: 0x1b243a, metalness: 0.55, roughness: 0.38 });
  const mSeatCushion = new THREE.MeshStandardMaterial({ color: 0x26324f, metalness: 0.25, roughness: 0.55 });
  const mSeatArm = new THREE.MeshStandardMaterial({ color: 0x8d9cb8, metalness: 0.8, roughness: 0.25 });

  function make3DSeat(deckId, status, accentHex) {
    const g = new THREE.Group();
    const isFirst = deckId === 1;
    const w = isFirst ? 0.68 : (deckId === 2 ? 0.58 : (deckId === 4 ? 0.44 : 0.48));

    let trimCol = accentHex;
    let bodyMat = mSeatCushion;
    if (status === 'selected') {
      trimCol = 0x69e4ff;
      bodyMat = new THREE.MeshStandardMaterial({ color: 0x1a688c, emissive: 0x185878, emissiveIntensity: 0.65, roughness: 0.35, metalness: 0.3 });
    } else if (status === 'mine') {
      trimCol = 0x4ff0b0;
      bodyMat = new THREE.MeshStandardMaterial({ color: 0x14694f, emissive: 0x125440, emissiveIntensity: 0.65, roughness: 0.35, metalness: 0.3 });
    } else if (status === 'taken') {
      trimCol = 0x444c60;
      bodyMat = new THREE.MeshStandardMaterial({ color: 0x131724, roughness: 0.75, metalness: 0.2 });
    } else if (status === 'captain') {
      trimCol = 0xf6c866;
      bodyMat = new THREE.MeshStandardMaterial({ color: 0x4f3d1c, emissive: 0x2b1e07, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.35 });
    }

    const trimMat = new THREE.MeshBasicMaterial({ color: trimCol });

    // 좌석 하단 프레임 + 방석
    const pan = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.54), bodyMat);
    pan.position.set(0, 0.36, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.3, 0.34), mSeatBase);
    leg.position.set(0, 0.15, 0);

    // 곡면 느낌 등받이 + 헤드레스트 + 상단 발광 바
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.76, 0.13), bodyMat);
    back.position.set(0, 0.76, 0.22);
    back.rotation.x = 0.14;

    const head = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.2, 0.15), bodyMat);
    head.position.set(0, 1.16, 0.26);
    head.rotation.x = 0.08;

    const headBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, 0.038, 0.165), trimMat);
    headBar.position.set(0, 1.24, 0.26);

    // 등받이 뒤쪽 기내 미니 스크린(항공기 좌석 앞 디스플레이 디테일!)
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.56, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x164a6e })
    );
    screen.position.set(0, 0.88, 0.295);
    const screenLine = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.42, 0.025),
      new THREE.MeshBasicMaterial({ color: 0x69e4ff })
    );
    screenLine.position.set(0, 0.92, 0.298);
    g.add(pan, leg, back, head, headBar, screen, screenLine);

    // 좌우 팔걸이
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.46), mSeatArm);
      arm.position.set(s * (w * 0.5 + 0.015), 0.56, 0.03);
      g.add(arm);
    }

    // 퍼스트 브릿지 프라이빗 파티션 쉘
    if (isFirst) {
      const shell = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.96, 0.05), mSeatBase);
      shell.position.set(0, 0.74, 0.34);
      g.add(shell);
    }

    // 탑승객 실루엣(이미 선점된 좌석에 은은한 홀로그램 크루 헬멧 표시)
    if (status === 'taken' || status === 'captain') {
      const holoMat = new THREE.MeshBasicMaterial({
        color: status === 'captain' ? 0xf6c866 : 0x7a92b8,
        transparent: true, opacity: status === 'captain' ? 0.82 : 0.42
      });
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), holoMat);
      helmet.position.set(0, 1.06, 0.06);
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.24, 6, 12), holoMat);
      torso.position.set(0, 0.72, 0.05);
      g.add(helmet, torso);
    }

    return g;
  }

  function rebuildCabin(deckId) {
    currentDeckId = deckId;
    while (cabinGroup.children.length > 3) {
      cabinGroup.remove(cabinGroup.children[cabinGroup.children.length - 1]);
    }
    seatMeshes.length = 0;
    seatPosMap.clear();

    const dk = DECK_META[deckId] || DECK_META[1];
    const rowCount = dk.rows[1] - dk.rows[0] + 1;
    const cabinLen = rowCount * dk.pitch + 3.4;
    const halfW = deckId === 1 ? 2.55 : (deckId === 2 ? 2.5 : (deckId === 3 ? 2.75 : 2.95));

    // 바닥 + LED 통로 가이드 라인
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 2, cabinLen),
      new THREE.MeshStandardMaterial({ color: 0x0b101d, metalness: 0.45, roughness: 0.55 })
    );
    floor.rotation.x = -Math.PI / 2;
    cabinGroup.add(floor);

    const accentMat = new THREE.MeshBasicMaterial({ color: dk.accent, transparent: true, opacity: 0.72 });
    for (const s of [-0.42, 0.42]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.015, cabinLen - 1.2), accentMat);
      strip.position.set(s, 0.01, 0);
      cabinGroup.add(strip);
    }

    // 좌/우 우주선 곡면 벽체 + 빛나는 타원형 우주 현창(창문 구멍이 진짜 뚫려 창밖 행성이 보임!!)
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x1c2740, metalness: 0.75, roughness: 0.3 });
    const wallPanelMat = new THREE.MeshStandardMaterial({ color: 0x12192b, metalness: 0.65, roughness: 0.4 });
    const winRimMat = new THREE.MeshBasicMaterial({ color: dk.accent, transparent: true, opacity: 0.7 });

    // 하부 사이드 스커트 + 상부 밀폐 벽체(창문 높이 0.88~1.72만 개방해 현창 프레임 안으로만 우주가 보이도록!)
    for (const s of [-1, 1]) {
      const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, cabinLen), wallPanelMat);
      lowerWall.position.set(s * halfW, 0.44, 0);
      const upperWall = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, cabinLen), wallPanelMat);
      upperWall.position.set(s * (halfW - 0.06), 2.22, 0);
      upperWall.rotation.z = s * 0.16;
      // 상·하부 간접 LED 몰딩
      const cove = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, cabinLen - 0.8), accentMat);
      cove.position.set(s * (halfW - 0.19), 1.76, 0);
      const floorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, cabinLen - 0.8), accentMat);
      floorTrim.position.set(s * (halfW - 0.12), 0.86, 0);
      cabinGroup.add(lowerWall, upperWall, cove, floorTrim);
    }

    // 천장 아치 (벽체 상단과 빈틈 없이 밀폐 · DECK 02 파노라마는 유리 천창으로 밤하늘 별 개방!)
    if (!dk.skylight) {
      const ceil = new THREE.Mesh(
        new THREE.PlaneGeometry(halfW * 2.1, cabinLen),
        new THREE.MeshStandardMaterial({ color: 0x0e1526, side: THREE.DoubleSide, metalness: 0.55, roughness: 0.45 })
      );
      ceil.rotation.x = Math.PI / 2;
      ceil.position.y = 2.66;
      const ceilLight = new THREE.Mesh(
        new THREE.PlaneGeometry(0.45, cabinLen - 1.2),
        new THREE.MeshBasicMaterial({ color: dk.accent, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
      );
      ceilLight.rotation.x = Math.PI / 2;
      ceilLight.position.y = 2.64;
      cabinGroup.add(ceil, ceilLight);
    } else {
      const glassCeil = new THREE.Mesh(
        new THREE.PlaneGeometry(halfW * 2.0, cabinLen),
        new THREE.MeshBasicMaterial({ color: 0x69e4ff, transparent: true, opacity: 0.06, side: THREE.DoubleSide })
      );
      glassCeil.rotation.x = Math.PI / 2;
      glassCeil.position.y = 2.66;
      cabinGroup.add(glassCeil);
    }

    // 전방 격벽 + 조종석 방향 발광 게이트
    const frontZ = -cabinLen / 2 + 0.5;
    const bulk = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 2.7, 0.14), wallPanelMat);
    bulk.position.set(0, 1.35, frontZ);
    const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.85, 0.18), new THREE.MeshStandardMaterial({ color: 0x1a2845, emissive: 0x0b2a44, roughness: 0.3 }));
    doorGlow.position.set(0, 0.95, frontZ + 0.02);
    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 0.2), accentMat);
    doorTrim.position.set(0, 1.9, frontZ + 0.02);
    cabinGroup.add(bulk, doorGlow, doorTrim);

    // 열(Row)별 구조 리브 + 우주선 타원 현창 프레임 + 좌석 배치
    const zStart = -((rowCount - 1) * dk.pitch) / 2;
    const xPositions = computeColXs(dk, halfW);

    for (let i = 0; i < rowCount; i++) {
      const rowNum = dk.rows[0] + i;
      const extraGap = (dk.exitRow && rowNum >= dk.exitRow) ? 0.58 : 0;
      const z = zStart + i * dk.pitch + extraGap;

      // 구조 아치 리브 + 좌/우 현창(Window Frame) 기둥
      const ribZ = z - dk.pitch * 0.5;
      for (const s of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.22), ribMat);
        pillar.position.set(s * halfW, 1.35, ribZ);
        cabinGroup.add(pillar);

        // 각 열 중앙에 빛나는 타원형 우주 현창 테두리 (창문 안은 완전히 뚫려 바깥 행성·별이 보임!)
        const frame = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.028, 8, 28), winRimMat);
        frame.rotation.y = Math.PI / 2;
        frame.scale.set(1.15, 0.85, 1);
        frame.position.set(s * (halfW - 0.02), 1.32, z + 0.05);
        cabinGroup.add(frame);
      }

      // 비상구(21열) 발광 EXIT 마커
      if (dk.exitRow && rowNum === dk.exitRow) {
        const exitMat = new THREE.MeshBasicMaterial({ color: 0xfc3d21 });
        for (const s of [-1, 1]) {
          const ex = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.42), exitMat);
          ex.position.set(s * (halfW - 0.08), 1.88, z - 0.36);
          cabinGroup.add(ex);
        }
      }

      // 이 열의 좌석들 생성
      dk.layout.forEach((col, idx) => {
        if (col === '|') return;
        const code = `${rowNum}${col}`;
        const x = xPositions[idx];
        const occ = currentOccupied.get(code);
        let status = 'free';
        if (currentSelected === code) status = 'selected';
        else if (currentMine === code) status = 'mine';
        else if (occ) status = code === '1A' ? 'captain' : 'taken';

        const seatMesh = make3DSeat(deckId, status, dk.accent);
        seatMesh.position.set(x, 0, z);
        seatMesh.userData = { seatCode: code };
        seatMesh.traverse((child) => { if (child.isMesh) child.userData.seatCode = code; });
        cabinGroup.add(seatMesh);
        seatMeshes.push(seatMesh);

        const isWindow = dk.windows.includes(col);
        seatPosMap.set(code, {
          code, deck: deckId, row: rowNum, col,
          x, y: 1.05, z,
          halfW,
          isWindow,
          side: x < 0 ? -1 : 1,
          isExit: !!(dk.exitRow && rowNum === dk.exitRow),
          skylight: dk.skylight
        });
      });
    }
  }

  function computeColXs(dk, halfW) {
    // 레이아웃 문자열의 각 열을 실제 캐빈 폭(-halfW+0.55 ~ +halfW-0.55)에 균등 배치 (통로 폭 반영)
    const weights = dk.layout.map((c) => (c === '|' ? 1.15 : 1.0));
    const sum = weights.reduce((a, b) => a + b, 0);
    const usable = (halfW - 0.46) * 2;
    let cur = -usable / 2;
    return weights.map((w) => {
      const span = (w / sum) * usable;
      const center = cur + span / 2;
      cur += span;
      return center;
    });
  }

  // ── 4. 부드러운 3D 카메라 전환 상태 (외관 / 좌석 시점 / 창밖 뷰) ──
  let viewMode = 'exterior'; // 'exterior' | 'seat' | 'window'
  let activeFocusSeat = null;
  const camPos = new THREE.Vector3(9.5, 4.8, 9.2);
  const camLook = new THREE.Vector3(0, 0.2, -0.5);
  const targetPos = new THREE.Vector3(9.5, 4.8, 9.2);
  const targetLook = new THREE.Vector3(0, 0.2, -0.5);

  let dragYaw = 0, dragPitch = 0, isDragging = false, dragMoved = false, px = 0, py = 0;

  function updateCameraTargets() {
    if (viewMode === 'exterior') {
      exteriorGroup.visible = true;
      cabinGroup.visible = false;
      const deckZ = { 1: -3.2, 2: -1.0, 3: 1.0, 4: 3.0 }[currentDeckId] || 0;
      targetPos.set(11.6, 4.4, deckZ + 9.2);
      targetLook.set(0, 0.1, deckZ - 0.4);
    } else if (viewMode === 'window' && activeFocusSeat) {
      exteriorGroup.visible = false;
      cabinGroup.visible = true;
      const s = activeFocusSeat;
      // 창가석 현창 정면으로 시선을 바짝 기울여 타원형 창틀 너머 링 행성과 별빛 감상!
      const side = s.side;
      targetPos.set(side * (s.halfW - 1.15), 1.32, s.z + 0.28);
      targetLook.set(side * 26, 1.65, s.z - 2.2);
    } else {
      // 'seat' 모드: 선택한 좌석 바로 뒤·안쪽에서 좌석·앞 디스플레이·옆 우주 현창이 한 프레임에 들어오는 1인칭 시점!
      exteriorGroup.visible = false;
      cabinGroup.visible = true;
      const s = activeFocusSeat || seatPosMap.values().next().value;
      if (s) {
        if (s.isWindow) {
          targetPos.set(s.x - s.side * 0.72, 1.38, s.z + 1.15);
          targetLook.set(s.side * (s.halfW + 1.8), 1.24, s.z - 1.6);
        } else if (s.isExit) {
          targetPos.set(s.x, 1.42, s.z + 1.08);
          targetLook.set(s.x * 0.4, 1.12, s.z - 2.6);
        } else if (s.skylight) {
          targetPos.set(s.x, 1.34, s.z + 1.1);
          targetLook.set(0, 1.82, s.z - 3.4);
        } else {
          targetPos.set(s.x * 0.85, 1.42, s.z + 1.12);
          targetLook.set(0, 1.22, s.z - 3.6);
        }
      } else {
        targetPos.set(0, 1.65, 3.2);
        targetLook.set(0, 1.2, -3.5);
      }
    }
  }

  function highlightDeckBand(deckId) {
    Object.entries(deckExtBands).forEach(([d, mat]) => {
      mat.opacity = Number(d) === deckId ? 0.95 : 0.22;
    });
  }

  // 포인터 드래그(시선 둘러보기) + 클릭 레이캐스트(3D 좌석 직접 클릭!)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  canvas.addEventListener('pointerdown', (e) => {
    isDragging = true; dragMoved = false; px = e.clientX; py = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - px, dy = e.clientY - py;
    if (Math.abs(dx) + Math.abs(dy) > 4) dragMoved = true;
    px = e.clientX; py = e.clientY;
    dragYaw = Math.max(-0.65, Math.min(0.65, dragYaw + dx * 0.0055));
    dragPitch = Math.max(-0.35, Math.min(0.38, dragPitch + dy * 0.004));
  });
  canvas.addEventListener('pointerup', (e) => {
    isDragging = false;
    if (!dragMoved && cabinGroup.visible && seatMeshes.length) {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(seatMeshes, true);
      if (hits.length && hits[0].object.userData.seatCode) {
        onPickSeat(hits[0].object.userData.seatCode);
      }
    }
  });

  // 리사이즈 대응
  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(180, Math.round(rect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  resize();
  window.addEventListener('resize', resize);

  // 애니메이션 루프
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();

    // 행성 천천히 자전 + 우주선 미세 부유 + 추진기 숨쉬기
    leftPlanet.rotation.y = t * 0.04;
    rightPlanet.rotation.y = -t * 0.05;
    stars.rotation.y = t * 0.004;

    if (exteriorGroup.visible) {
      exteriorGroup.position.y = Math.sin(t * 1.1) * 0.14;
      exteriorGroup.rotation.z = Math.sin(t * 0.65) * 0.035;
      extFlames.forEach((f, idx) => {
        const sc = 0.88 + Math.sin(t * 22 + idx * 1.7) * 0.14;
        f.scale.set(1, sc, 1);
      });
    }

    // 드래그 오프셋이 서서히 안정되며 부드럽게 시선 보간
    const offsetPos = targetPos.clone();
    const offsetLook = targetLook.clone();
    if (viewMode === 'exterior') {
      const dist = offsetPos.distanceTo(offsetLook);
      const baseAngle = Math.atan2(offsetPos.x - offsetLook.x, offsetPos.z - offsetLook.z) + dragYaw;
      offsetPos.x = offsetLook.x + Math.sin(baseAngle) * dist;
      offsetPos.z = offsetLook.z + Math.cos(baseAngle) * dist;
      offsetPos.y = targetPos.y + dragPitch * 4.0;
    } else {
      offsetLook.x += Math.sin(dragYaw) * 4.5;
      offsetLook.y += dragPitch * 2.6;
    }

    camPos.lerp(offsetPos, 0.085);
    camLook.lerp(offsetLook, 0.095);
    camera.position.copy(camPos);
    camera.lookAt(camLook);

    renderer.render(scene, camera);
  }
  highlightDeckBand(1);
  updateCameraTargets();
  animate();

  // 외부 제어 API
  const api = {
    sync({ deckId, occupiedMap, selectedCode, myCode }) {
      currentOccupied = occupiedMap || currentOccupied;
      currentSelected = selectedCode || null;
      currentMine = myCode || null;
      highlightDeckBand(deckId);
      rebuildCabin(deckId);
      if (selectedCode && seatPosMap.has(selectedCode)) {
        activeFocusSeat = seatPosMap.get(selectedCode);
      } else if (myCode && seatPosMap.has(myCode)) {
        activeFocusSeat = seatPosMap.get(myCode);
      } else {
        activeFocusSeat = seatPosMap.values().next().value || null;
      }
      updateCameraTargets();
    },
    focusSeat(code, autoEnter = true) {
      if (seatPosMap.has(code)) {
        activeFocusSeat = seatPosMap.get(code);
        dragYaw = 0; dragPitch = 0;
        if (autoEnter && viewMode === 'exterior') {
          viewMode = 'seat';
          onModeChange('seat');
        }
        updateCameraTargets();
      }
    },
    setViewMode(m) {
      viewMode = m;
      dragYaw = 0; dragPitch = 0;
      if (viewMode !== 'exterior' && !seatPosMap.size) rebuildCabin(currentDeckId);
      if (!activeFocusSeat && seatPosMap.size) activeFocusSeat = seatPosMap.values().next().value;
      updateCameraTargets();
      onModeChange(viewMode);
    },
    getViewMode() { return viewMode; }
  };

  return api;
}
