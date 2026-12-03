/* dwk-account.js v2 — 돈워너노우 로그인·기록 저장(2026-11-29)
   - SpaceX/NASA 순흑 미니멀 모달 + 전 페이지 헤더 버튼([data-dwk-account]) 통합
   - 카카오 1순위(인스타 인앱 브라우저 허용) · 구글 2순위(인앱 브라우저 차단 안내)
   - PKCE 보안 흐름 · 만 14세 필수 체크 · account_vault(32KB) + user_profiles 자동 동기화
   - data.js world.providers 가 비어 있으면 숨김(단, 로컬 검수용 ?dwk_auth_preview=1 에서는 시안 미리보기 허용) */
(function () {
  'use strict';
  const D = window.DWK || {}; const W = D.world || {}; const cfg = W.backend || {};
  const LABEL = {
    kakao: { name: '카카오', bg: '#FEE500', fg: '#191600', mark: 'K', markColor: '#191600' },
    google: { name: 'Google', bg: '#f0f0fa', fg: '#111', mark: 'G', markColor: '#4285f4', iabBlocked: true },
    'custom:naver': { name: '네이버', bg: '#03c75a', fg: '#fff', mark: 'N', markColor: '#fff' },
  };
  const PREVIEW = new URLSearchParams(location.search).get('dwk_auth_preview') === '1';
  const PREVIEW_PROFILE = new URLSearchParams(location.search).get('dwk_profile_preview') === '1';
  const PROV = (PREVIEW || PREVIEW_PROFILE)
    ? ['kakao', 'google']
    : (W.providers || []).filter((p) => LABEL[p]);
  if (!PROV.length || cfg.type !== 'supabase' || !cfg.url || !cfg.anonKey) return;
  // 이메일 6자리 인증 로그인(2026-11-30 대표 A안) — 공개 발송용 SMTP 연결 전에는 data.js world.emailLogin=false 로 숨김
  const EMAIL_ON = PREVIEW || W.emailLogin === true;
  const PHONE_ON = PREVIEW || W.phoneLogin === true;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  const REF = (cfg.url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1] || '';
  const SKEY = 'sb-' + REF + '-auth-token';
  const SB_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
  const SKIP = /^(dwk_t_|dwk_acct_|dwk_staff_key$|dwk_account$)/;
  const MAX_BYTES = 30000;
  const UA = navigator.userAgent || '';
  const IAB = /Instagram|FBAN|FBAV|FB_IAB|KAKAOTALK|NAVER\(inapp|Line\/|DaumApps|everytimeApp|; wv\)/i.test(UA);
  const IS_ANDROID = /Android/i.test(UA);
  const IS_KAKAO_IAB = /KAKAOTALK/i.test(UA);
  const IS_IG_IAB = /Instagram/i.test(UA);
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  };
  const track = (n, p) => { try { window.dwkT && window.dwkT(n, p); } catch (e) {} };

  function saved() {
    try {
      const s = JSON.parse(ls.get(SKEY) || 'null');
      const u = s && (s.user || (s.currentSession && s.currentSession.user));
      return u ? { id: u.id, anon: !!u.is_anonymous, prov: (u.app_metadata && u.app_metadata.providers) || [] } : null;
    } catch (e) { return null; }
  }
  const linkedProv = () => {
    const s = saved();
    if (!s || s.anon) return null;
    const p = s.prov.find((x) => LABEL[x] || LABEL['custom:' + x]);
    return p ? (LABEL[p] || LABEL['custom:' + p]).name : '계정';
  };
  const linkedProvKey = () => {
    const s = saved();
    if (!s || s.anon) return null;
    return (s.prov || [])[0] || 'unknown';
  };

  let sbP = null;
  function sb() {
    sbP = sbP || import(SB_URL).then(({ createClient }) =>
      createClient(cfg.url, cfg.anonKey, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } })
    );
    return sbP;
  }

  function collect() {
    const keys = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('dwk_') && !SKIP.test(k)) keys[k] = ls.get(k);
    }
    const data = { v: 2, at: Date.now(), keys };
    const enc = new TextEncoder();
    while (enc.encode(JSON.stringify(data)).length > MAX_BYTES) {
      const big = Object.keys(data.keys).sort((a, b) => (data.keys[b] || '').length - (data.keys[a] || '').length)[0];
      if (!big) break;
      delete data.keys[big];
      data.dropped = (data.dropped || []).concat(big);
    }
    return data;
  }
  const parse = (s) => { try { return JSON.parse(s); } catch (e) { return undefined; } };
  function mergeIn(server) {
    let n = 0;
    for (const [k, sv] of Object.entries((server && server.keys) || {})) {
      if (!k.startsWith('dwk_') || SKIP.test(k) || typeof sv !== 'string') continue;
      const lv = ls.get(k);
      if (lv == null) { ls.set(k, sv); n++; continue; }
      const a = parse(lv), b = parse(sv);
      let out = null;
      if (typeof a === 'number' && typeof b === 'number' && /best/i.test(k)) out = Math.max(a, b);
      else if (Array.isArray(a) && Array.isArray(b)) {
        const seen = new Set(a.map((x) => JSON.stringify(x)));
        out = a.concat(b.filter((x) => !seen.has(JSON.stringify(x))));
      } else if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
        out = Object.assign({}, b, a);
      }
      if (out !== null) {
        const s = JSON.stringify(out);
        if (s !== lv) { ls.set(k, s); n++; }
      }
    }
    return n;
  }

  function safeDisplayName(user) {
    const m = (user && user.user_metadata) || {};
    const raw = m.preferred_username || m.user_name || m.nickname || m.name || m.full_name || '';
    const cleaned = String(raw).replace(/@.*$/, '').replace(/\s+/g, ' ').trim();
    return cleaned ? cleaned.slice(0, 20) : null;
  }

  function cleanNickname(v) {
    const s = String(v || '').replace(/\s+/g, ' ').trim();
    if (!s) return { ok: true, value: null };
    if (s.length > 16) return { ok: false, msg: '닉네임은 최대 16자까지 적을 수 있어.' };
    if (s.includes('@') || /(https?:\/\/|www\.)/i.test(s)) return { ok: false, msg: '닉네임에는 이메일이나 링크를 넣을 수 없어.' };
    return { ok: true, value: s };
  }

  function cleanIgHandle(v) {
    const s = String(v || '').trim().replace(/^@+/, '').toLowerCase();
    if (!s) return { ok: true, value: null };
    if (!/^[a-z0-9._]{1,30}$/.test(s)) return { ok: false, msg: '인스타 아이디는 영문·숫자·밑줄(_)·마침표(.)만 가능해.' };
    return { ok: true, value: s };
  }

  function cachedProfile() {
    const p = parse(ls.get('dwk_acct_profile') || 'null');
    return (p && typeof p === 'object') ? p : { nickname: '', ig_handle: '', ig_public: false };
  }

  function setCachedProfile(p) {
    const obj = {
      nickname: (p && p.nickname) || '',
      ig_handle: (p && p.ig_handle) || '',
      ig_public: !!(p && p.ig_public),
    };
    ls.set('dwk_acct_profile', JSON.stringify(obj));
    return obj;
  }

  async function getProfile() {
    if (PREVIEW_PROFILE) return cachedProfile();
    try {
      const c = await sb();
      const { data: { session } } = await c.auth.getSession();
      if (!session || session.user.is_anonymous) return cachedProfile();
      const { data } = await c.from('user_profiles')
        .select('nickname,ig_handle,ig_public,display_name')
        .eq('uid', session.user.id)
        .maybeSingle();
      if (data) return setCachedProfile(data);
    } catch (e) {}
    return cachedProfile();
  }

  function kstWeekKey(ts = Date.now()) {
    const kst = new Date(ts + 9 * 3600 * 1000);
    const day = kst.getUTCDay();
    const diff = day === 0 ? -6 : 1 - day;
    kst.setUTCDate(kst.getUTCDate() + diff);
    return kst.toISOString().slice(0, 10);
  }

  function localWeekScores() {
    const wk = kstWeekKey();
    if (ls.get('dwk_week_key') !== wk) {
      ls.set('dwk_week_key', wk);
      ls.set('dwk_week_orbit', '0');
      ls.set('dwk_week_warp', '0');
    }
    return {
      week_key: wk,
      orbit: Math.min(999999, Math.max(0, Number(ls.get('dwk_week_orbit') || 0) || 0)),
      warp: Math.min(999999, Math.max(0, Number(ls.get('dwk_week_warp') || 0) || 0)),
    };
  }

  // 판 번호 — 서버가 판 시작 시각을 잰다(2026-12-01 보안 v2). 브라우저가 신고하던 플레이 시간은 더 이상 믿지 않는다.
  const RUNS = {};
  async function startRun(game) {
    if (game !== 'orbit' && game !== 'warp') return null;
    RUNS[game] = null;
    try {
      const c = await sb();
      const { data } = await c.rpc('start_run', { p_game: game });
      if (data && data.ok && data.id) RUNS[game] = data.id;
    } catch (e) { /* 연결이 안 되면 이번 판은 이 기기에만 기록 */ }
    return RUNS[game];
  }

  async function recordScore(game, score, durationSec = 0) {
    const cap = game === 'warp' ? 40000 : 80000;
    const sc = Math.min(cap, Math.max(0, Math.floor(Number(score) || 0)));
    const keyAll = game === 'warp' ? 'dwk_best_warp' : 'dwk_best_orbit';
    const keyWk = game === 'warp' ? 'dwk_week_warp' : 'dwk_week_orbit';
    const prevAll = Number(ls.get(keyAll) || 0) || 0;
    if (sc > prevAll) ls.set(keyAll, String(sc));
    const lw = localWeekScores();
    const prevWk = game === 'warp' ? lw.warp : lw.orbit;
    if (sc > prevWk) ls.set(keyWk, String(sc));
    const runId = RUNS[game]; RUNS[game] = null; // 한 판에 한 번만 쓴다
    if (!linkedProv() || sc <= 0) {
      // 로그인 전: 이번 주 최고 기록이면 판 번호를 남겨 두었다가 로그인 뒤 한 번 올린다(dwk_ 접두어가 아니라 금고 동기화 대상이 아님)
      if (runId && sc > prevWk) ls.set('dwkrun_' + game, JSON.stringify({ id: runId, score: sc, wk: lw.week_key }));
      return { ok: true, local: true };
    }
    if (!runId) return { ok: false, local: true, code: 'no_run' };
    try {
      const c = await sb();
      const { data, error } = await c.rpc('submit_run_score', { p_run: runId, p_score: sc });
      if (!error && data && data.ok) {
        if (data.best_orbit > 0) ls.set('dwk_best_orbit', String(data.best_orbit));
        if (data.best_warp > 0) ls.set('dwk_best_warp', String(data.best_warp));
        if (data.week_orbit > 0) ls.set('dwk_week_orbit', String(data.week_orbit));
        if (data.week_warp > 0) ls.set('dwk_week_warp', String(data.week_warp));
      }
      await sync('game').catch(() => {});
      return data || { ok: !error };
    } catch (e) {
      return { ok: false };
    }
  }

  async function saveProfile({ nickname, ig_handle, ig_public }) {
    const nk = cleanNickname(nickname);
    if (!nk.ok) return { ok: false, msg: nk.msg };
    const ig = cleanIgHandle(ig_handle);
    if (!ig.ok) return { ok: false, msg: ig.msg };
    const pub = !!(ig_public && ig.value);
    if (PREVIEW_PROFILE) {
      const savedObj = setCachedProfile({ nickname: nk.value, ig_handle: ig.value, ig_public: pub });
      window.dispatchEvent(new CustomEvent('dwk-profile-updated', { detail: savedObj }));
      return { ok: true, profile: savedObj };
    }
    try {
      const c = await sb();
      const { data: { session } } = await c.auth.getSession();
      if (!session || session.user.is_anonymous) return { ok: false, msg: '먼저 로그인해 줘.' };
      const { data, error } = await c.rpc('save_my_profile', {
        p_nickname: nk.value,
        p_ig_handle: ig.value,
        p_ig_public: pub,
      });
      if (error) return { ok: false, msg: '프로필 저장에 실패했어. 잠시 뒤 다시 눌러 줘.' };
      if (!data || !data.ok) return { ok: false, msg: (data && data.msg) || '프로필 저장에 실패했어.' };
      const savedObj = setCachedProfile({ nickname: data.nickname, ig_handle: data.ig_handle, ig_public: data.ig_public });
      track('acct_profile', { has_nick: !!data.nickname, ig_public: !!data.ig_public });
      window.dispatchEvent(new CustomEvent('dwk-profile-updated', { detail: savedObj }));
      return { ok: true, profile: savedObj };
    } catch (e) {
      return { ok: false, msg: '프로필 저장에 실패했어. 잠시 뒤 다시 눌러 줘.' };
    }
  }

  async function syncProfile(c, session, extra) {
    try {
      const savedPass = parse(ls.get('dwk_pass_saved') || 'null');
      const passIg = (extra && extra.ig_handle) || (savedPass && savedPass.ig) || null;
      const passYt = (extra && extra.yt_handle) || (savedPass && savedPass.yt) || null;
      const { data } = await c.rpc('touch_my_profile', {
        p_provider: linkedProvKey() || 'unknown',
        p_display_name: safeDisplayName(session.user) || null,
        p_ig_handle: passIg ? String(passIg).slice(0, 40) : null,
        p_yt_handle: passYt ? String(passYt).slice(0, 80) : null,
      });
      if (!data || !data.ok) return;
      const locOrbit = Math.min(80000, Math.max(0, Number(ls.get('dwk_best_orbit') || 0) || 0));
      const locWarp = Math.min(40000, Math.max(0, Number(ls.get('dwk_best_warp') || 0) || 0));
      if (data.best_orbit > locOrbit) ls.set('dwk_best_orbit', String(data.best_orbit));
      if (data.best_warp > locWarp) ls.set('dwk_best_warp', String(data.best_warp));
      const lw = localWeekScores();
      const sameWeek = data.week_key === lw.week_key;
      const srvWkO = sameWeek ? (Number(data.week_orbit) || 0) : 0;
      const srvWkW = sameWeek ? (Number(data.week_warp) || 0) : 0;
      if (srvWkO > lw.orbit) ls.set('dwk_week_orbit', String(srvWkO));
      if (srvWkW > lw.warp) ls.set('dwk_week_warp', String(srvWkW));
      // 로그인 전 이 기기에서 먼저 낸 기록이 있으면 1회 서버 검증 제출
      // 로그인 전 이 기기에서 낸 기록 → 그 판의 서버 판 번호로 1회 제출(서버가 판 시작 시각으로 검증)
      let sent = 0;
      for (const g of ['orbit', 'warp']) {
        const pend = parse(ls.get('dwkrun_' + g) || 'null');
        if (!pend || !pend.id || !(pend.score > 0)) continue;
        if (sent) await new Promise((r) => setTimeout(r, 3200)); // 서버 3초 간격 규칙
        await c.rpc('submit_run_score', { p_run: pend.id, p_score: pend.score }).catch(() => {});
        try { localStorage.removeItem('dwkrun_' + g); } catch (e) {}
        sent++;
      }
      setCachedProfile(data);
    } catch (e) { /* user_profiles 미적용 환경에서도 vault 동기화는 정상 동작 */ }
  }

  async function sync(why, extra) {
    if (PREVIEW) return { ok: true, got: 0, preview: true };
    const c = await sb();
    const { data: { session } } = await c.auth.getSession();
    if (!session || session.user.is_anonymous) return { ok: false };
    const { data: row, error: e1 } = await c.from('account_vault').select('data').maybeSingle();
    if (e1) { console.info('기록 보관함 읽기 실패', e1.message); return { ok: false }; }
    const got = row ? mergeIn(row.data) : 0;
    const { error: e2 } = await c.from('account_vault').upsert({ uid: session.user.id, data: collect(), updated_at: new Date().toISOString() });
    if (e2) { console.info('기록 보관함 저장 실패', e2.message); return { ok: false }; }
    await syncProfile(c, session, extra);
    ls.set('dwk_acct_sync', String(Date.now()));
    track('acct_sync', { why, got });
    return { ok: true, got };
  }

  async function fetchLeaderboard(limit = 3) {
    try {
      const s = saved();
      if (s && !s.anon && !PREVIEW) {
        const c = await sb();
        const { data, error } = await c.rpc('game_leaderboard', { p_limit: limit });
        if (!error && data) return data;
      }
      const r = await fetch(`${cfg.url}/rest/v1/rpc/game_leaderboard`, {
        method: 'POST',
        headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ p_limit: limit }),
        cache: 'no-store',
      });
      if (!r.ok) return { top: [], me: null };
      return await r.json();
    } catch (e) {
      return { top: [], me: null };
    }
  }

  async function fetchStartStats() {
    try {
      const r = await fetch(`${cfg.url}/rest/v1/rpc/start_live_stats`, {
        method: 'POST',
        headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, 'content-type': 'application/json' },
        body: '{}',
        cache: 'no-store',
      });
      if (!r.ok) return null;
      return await r.json();
    } catch (e) {
      return null;
    }
  }

  const back = (mode) => location.origin + location.pathname + '?dwk_acct=' + mode;
  const oauthOpts = (p, mode) => (p === 'kakao'
    ? { redirectTo: back(mode), queryParams: { scope: 'profile_nickname profile_image' } }
    : { redirectTo: back(mode) });
  async function go(p) {
    if (PREVIEW) { toast(`미리보기 모드 · ${LABEL[p].name} OAuth 열쇠 등록 후 실연동돼`); return; }
    const c = await sb();
    const { data: { session } } = await c.auth.getSession();
    track('acct_go', { p, has: !!session, anon: !!(session && session.user.is_anonymous) });
    const sbP = (LABEL[p] && LABEL[p].sbProv) || p;
    const r = session
      ? await c.auth.linkIdentity({ provider: sbP, options: oauthOpts(p, 'link') })
      : await c.auth.signInWithOAuth({ provider: sbP, options: oauthOpts(p, 'in') });
    if (r.error) throw r.error;
  }
  async function switchTo(p) {
    const c = await sb();
    await c.auth.signOut({ scope: 'local' });
    const sbP = (LABEL[p] && LABEL[p].sbProv) || p;
    const r = await c.auth.signInWithOAuth({ provider: sbP, options: oauthOpts(p, 'in') });
    if (r.error) throw r.error;
  }

  // ── 휴대폰 SMS 6자리 일반 가입 (아이폰 autocomplete="one-time-code" + 갤럭시 WebOTP 자동완성) ──
  const cleanKrPhone = (raw) => {
    const d = String(raw || '').replace(/\D/g, '');
    if (/^01[016789]\d{7,8}$/.test(d)) return '+82' + d.slice(1);
    if (/^821[016789]\d{7,8}$/.test(d)) return '+' + d;
    return '';
  };
  async function phoneStart(rawPhone) {
    const phone = cleanKrPhone(rawPhone);
    if (!phone) return { ok: false, msg: '휴대폰 번호(010-0000-0000)를 정확히 넣어 줘.' };
    if (PREVIEW) return { ok: true, phone, preview: true };
    try {
      const c = await sb();
      const { error } = await c.auth.signInWithOtp({ phone });
      if (error) {
        const m = String(error.message || '');
        if (/rate|seconds|too many/i.test(m)) return { ok: false, msg: '잠시 뒤 다시 시도해 줘. (요청이 너무 잦아)' };
        return { ok: false, msg: '문자를 보내지 못했어. 잠시 뒤 다시 시도해 줘.' };
      }
      track('acct_sms_send', {});
      return { ok: true, phone };
    } catch (x) {
      return { ok: false, msg: '지금은 연결이 안 돼. 잠시 뒤 다시 시도해 줘.' };
    }
  }
  async function phoneVerify(rawPhone, code) {
    const phone = cleanKrPhone(rawPhone);
    const t = String(code || '').replace(/\D/g, '');
    if (!phone) return { ok: false, msg: '휴대폰 번호를 다시 확인해 줘.' };
    if (t.length < 6) return { ok: false, msg: '문자로 받은 숫자 6자리를 넣어 줘.' };
    if (PREVIEW) return { ok: true, preview: true };
    try {
      const c = await sb();
      const { error } = await c.auth.verifyOtp({ phone, token: t, type: 'sms' });
      if (error) return { ok: false, msg: '인증번호가 맞지 않거나 시간이 지났어. 다시 받아 줘.' };
      track('acct_sms_ok', {});
      await afterLogin('sms');
      return { ok: true };
    } catch (x) {
      return { ok: false, msg: '지금은 연결이 안 돼. 잠시 뒤 다시 시도해 줘.' };
    }
  }
  function listenWebOtp(codeIn, onAuto) {
    if (!('OTPCredential' in window) || !navigator.credentials || !navigator.credentials.get) return null;
    const ac = new AbortController();
    navigator.credentials.get({ otp: { transport: ['sms'] }, signal: ac.signal })
      .then((otp) => {
        if (otp && otp.code && document.body.contains(codeIn)) {
          codeIn.value = String(otp.code).replace(/\D/g, '').slice(0, 6);
          if (typeof onAuto === 'function') onAuto(codeIn.value);
        }
      }).catch(() => {});
    return ac;
  }

  // ── 이메일 6자리 인증 (카카오·구글 없는 사람용) ──
  async function emailStart(email) {
    const e = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(e)) return { ok: false, msg: '이메일 주소를 다시 확인해 줘.' };
    if (PREVIEW) return { ok: true, preview: true };
    try {
      const c = await sb();
      const { error } = await c.auth.signInWithOtp({ email: e, options: { shouldCreateUser: true, emailRedirectTo: back('in') } });
      if (error) {
        const m = String(error.message || '');
        if (/rate|seconds|too many/i.test(m)) return { ok: false, msg: '잠시 뒤 다시 시도해 줘. (요청이 너무 잦아)' };
        return { ok: false, msg: '인증번호를 보내지 못했어. 잠시 뒤 다시 시도해 줘.' };
      }
      track('acct_email_send', {});
      return { ok: true };
    } catch (x) {
      return { ok: false, msg: '지금은 연결이 안 돼. 잠시 뒤 다시 시도해 줘.' };
    }
  }

  async function emailVerify(email, code) {
    const e = String(email || '').trim().toLowerCase();
    const t = String(code || '').replace(/\D/g, '');
    if (t.length < 6) return { ok: false, msg: '메일로 받은 숫자 6자리를 넣어 줘.' };
    if (PREVIEW) return { ok: true, preview: true };
    try {
      const c = await sb();
      const { error } = await c.auth.verifyOtp({ email: e, token: t, type: 'email' });
      if (error) return { ok: false, msg: '인증번호가 맞지 않거나 시간이 지났어. 다시 받아 줘.' };
      track('acct_email_ok', {});
      await afterLogin('email');
      return { ok: true };
    } catch (x) {
      return { ok: false, msg: '지금은 연결이 안 돼. 잠시 뒤 다시 시도해 줘.' };
    }
  }

  async function saveConsent(mkt) {
    if (PREVIEW) return { ok: true, marketing_opt_in: !!mkt };
    try {
      const c = await sb();
      const { data: { session } } = await c.auth.getSession();
      if (!session || session.user.is_anonymous) return { ok: false };
      const { data, error } = await c.rpc('save_my_consent', { p_marketing: !!mkt });
      if (error || !data || !data.ok) return { ok: false };
      return data;
    } catch (e) { return { ok: false }; }
  }
  function setPendingMarketing(v) { ls.set('dwk_mkt_pending', v ? '1' : '0'); }

  async function afterLogin(mode) {
    const r = await sync(mode || 'return').catch(() => ({ ok: false }));
    const pm = ls.get('dwk_mkt_pending');
    if (pm === '1' || pm === '0') {
      ls.set('dwk_mkt_pending', '');
      await saveConsent(pm === '1').catch(() => {});
    }
    try {
      const up = JSON.parse(ls.get('dwk_t_upgrade_pending') || 'null');
      if (up && (Date.now() - (up.at || 0) <= 30 * 60 * 1000)) {
        const c = await sb();
        const { data, error } = await c.rpc('upgrade_my_class', { p_ig_handle: up.ig || null });
        if (!error && data && data.ok) localStorage.removeItem('dwk_t_upgrade_pending');
      }
    } catch (e) {}
    refresh();
    toast(r.ok ? (r.got ? `이전 기록 ${r.got}개를 불러왔어` : '로그인 완료 · 이제 기록이 자동 저장돼') : '로그인은 됐지만 저장에 실패했어. 다시 동기화해 줘.');
    window.dispatchEvent(new CustomEvent('dwk-login', { detail: { mode, ok: !!r.ok } }));
    return r;
  }

  // 다른 화면(좌석 선택 등)이 자기 시트 안에서 바로 쓰는 로그인 입구
  async function login(p, errEl) {
    const L = LABEL[p];
    if (!L) throw new Error('unknown provider');
    if (L.iabBlocked && IAB) {
      const fake = { checked: true, focus() {} };
      showIabPopup(fake, errEl || { textContent: '' });
      return { blocked: true };
    }
    await go(p);
    return { ok: true };
  }

  // ── SpaceX/NASA 미니멀 로그인 시트 CSS ──
  const css = `
.dwa-back{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.78);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center;padding:0}
.dwa{width:min(420px,100%);max-height:92svh;overflow:auto;background:#08080a;color:#f0f0fa;border-top:1px solid rgba(240,240,250,.22);border-radius:6px 6px 0 0;padding:24px 20px calc(22px + env(safe-area-inset-bottom));font-family:'Pretendard Variable',Pretendard,-apple-system,'Apple SD Gothic Neo',sans-serif;box-sizing:border-box}
@media(min-width:600px){.dwa-back{align-items:center;padding:20px}.dwa{border:1px solid rgba(240,240,250,.22);border-radius:6px}}
.dwa *{box-sizing:border-box}
.dwa-ey{margin:0 0 6px;font-size:10px;font-weight:600;letter-spacing:.14em;color:rgba(240,240,250,.45)}
.dwa h2{margin:0 0 8px;font-size:18px;font-weight:700;line-height:1.3;letter-spacing:-.02em;color:#f0f0fa}
.dwa p{margin:0 0 14px;font-size:13px;line-height:1.6;color:rgba(240,240,250,.72);word-break:keep-all;text-wrap:pretty}
.dwa .dwa-list{margin:0 0 14px;padding:10px 0;border-top:1px solid rgba(240,240,250,.1);border-bottom:1px solid rgba(240,240,250,.1);list-style:none;display:grid;gap:6px;font-size:12px;color:rgba(240,240,250,.78)}
.dwa .dwa-list li{display:flex;gap:8px;align-items:baseline}
.dwa .dwa-list b{color:#f0f0fa;font-weight:600;min-width:62px;flex:none}
.dwa small{display:block;color:rgba(240,240,250,.45);font-size:11px;line-height:1.55;margin-top:10px;word-break:keep-all}
.dwa small a{color:rgba(240,240,250,.7);text-decoration:underline;text-underline-offset:2px}
.dwa label{display:flex;gap:9px;align-items:center;margin:2px 0 14px;cursor:pointer;font-size:12.5px;color:rgba(240,240,250,.88)}
.dwa input[type=checkbox]{width:17px;height:17px;margin:0;accent-color:#f0f0fa;flex:none}
.dwa .b{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;height:46px;margin:0 0 8px;border:1px solid rgba(240,240,250,.24);border-radius:4px;font-family:inherit;font-size:13.5px;font-weight:700;line-height:1;cursor:pointer;transition:opacity .15s}
.dwa .b:hover:not([disabled]){opacity:.92}
.dwa .b[disabled]{opacity:.36;cursor:not-allowed}
.dwa .b i{font-style:normal;font:900 15px/1 Arial,sans-serif}
.dwa .ghost{background:transparent;color:rgba(240,240,250,.82);font-weight:600;font-size:13px}
.dwa .ghost:hover{border-color:rgba(240,240,250,.55);color:#fff}
.dwa .pri{background:#f0f0fa;color:#000;border-color:#f0f0fa}
.dwa .err{color:#ff8a80;font-size:12px;min-height:1em;margin:2px 0 10px}
.dwa .err.ok{color:#7ef2b6}
.dwa-form{margin:0 0 12px;padding:14px 0 2px;border-top:1px solid rgba(240,240,250,.12);display:grid;gap:12px}
.dwa-fld{display:grid;gap:6px}
.dwa-fld span.lbl{font-size:11.5px;font-weight:600;color:rgba(240,240,250,.78);letter-spacing:.01em;display:flex;justify-content:space-between;align-items:baseline}
.dwa-fld span.lbl em{font-style:normal;font-weight:400;font-size:11px;color:rgba(240,240,250,.45)}
.dwa-inp{width:100%;height:42px;padding:0 12px;border:1px solid rgba(240,240,250,.22);border-radius:4px;background:rgba(240,240,250,.04);color:#f0f0fa;font-family:inherit;font-size:14px;outline:none;transition:border-color .15s}
.dwa-inp:focus{border-color:#f0f0fa;background:rgba(240,240,250,.07)}
.dwa-inp::placeholder{color:rgba(240,240,250,.32)}
.dwa-igbox{display:flex;align-items:center;height:42px;border:1px solid rgba(240,240,250,.22);border-radius:4px;background:rgba(240,240,250,.04);padding:0 12px;gap:6px;transition:border-color .15s}
.dwa-igbox:focus-within{border-color:#f0f0fa;background:rgba(240,240,250,.07)}
.dwa-igbox b{font-weight:700;font-size:14px;color:rgba(240,240,250,.55);flex:none}
.dwa-igbox input{border:0;background:transparent;color:#f0f0fa;font-family:inherit;font-size:14px;width:100%;min-width:0;outline:none;padding:0}
.dwa-igbox input::placeholder{color:rgba(240,240,250,.32)}
.dwa-hint{margin:0;font-size:11px;line-height:1.45;color:rgba(240,240,250,.45);word-break:keep-all}
.dwa .dwa-chk{margin:0;font-size:12px;color:rgba(240,240,250,.82)}
.dwa-row2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
.dwa-row2 .b{margin:0;height:40px;font-size:12.5px}
.dwa-pop-back{position:fixed;inset:0;z-index:9100;background:rgba(0,0,0,.74);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:20px}
.dwa-pop{width:min(340px,100%);background:#0d0d11;color:#f0f0fa;border:1px solid rgba(240,240,250,.28);border-radius:8px;padding:22px 20px 18px;font-family:'Pretendard Variable',Pretendard,-apple-system,'Apple SD Gothic Neo',sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.85);box-sizing:border-box}
.dwa-pop *{box-sizing:border-box}
.dwa-pop h3{margin:0 0 6px;font-size:16px;font-weight:700;line-height:1.35;letter-spacing:-.02em;color:#f0f0fa}
.dwa-pop p{margin:0 0 12px;font-size:12.5px;line-height:1.58;color:rgba(240,240,250,.72);word-break:keep-all}
.dwa-pop .steps{margin:0 0 14px;padding:10px 12px;border:1px solid rgba(240,240,250,.12);border-radius:4px;background:rgba(240,240,250,.03);list-style:none;display:grid;gap:6px;font-size:12px;line-height:1.5;color:rgba(240,240,250,.86)}
.dwa-pop .steps b{color:#f0f0fa;font-weight:700;margin-right:6px}
.dwa-pop .pb{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:42px;margin:0 0 8px;border:1px solid rgba(240,240,250,.26);border-radius:4px;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;text-decoration:none}
.dwa-pop .pb:last-child{margin-bottom:0}
.dwa-pop .pb.ghost{background:transparent;color:rgba(240,240,250,.85);font-weight:600}
.dwa-pop .pb.ghost:hover{border-color:#f0f0fa;color:#fff}
.dwa-pop .copied{margin:0 0 10px;font-size:11.5px;color:#7ef2b6;min-height:0}
[data-dwk-account].nav-acct{display:inline-flex;align-items:center;justify-content:center;height:30px;padding:0 11px;border:1px solid rgba(240,240,250,.28);border-radius:3px;background:rgba(0,0,0,.45);color:#f0f0fa;font-family:inherit;font-size:11.5px;font-weight:600;letter-spacing:.02em;cursor:pointer;white-space:nowrap;flex:none;transition:background .18s,color .18s,border-color .18s}
[data-dwk-account].nav-acct:hover{background:#f0f0fa;color:#000;border-color:#f0f0fa}
[data-dwk-account].nav-acct.is-on{border-color:rgba(240,240,250,.45);color:#f0f0fa}
[data-dwk-account].nav-acct[hidden]{display:none}
.dwa-mail{margin:0 0 8px}
.dwa-link{display:block;width:100%;background:transparent;border:0;padding:8px 0;color:rgba(240,240,250,.62);font-family:inherit;font-size:12.5px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.dwa-link:hover{color:#f0f0fa}
.dwa-mail-form{display:grid;gap:8px;margin-top:6px}
.dwa-mail-form[hidden],.dwa-mail-form .dwa-inp[hidden]{display:none}
.dwa-mail-form .b{margin:0}
.dwa-consent{margin:2px 0 14px;padding:12px 0 4px;border-top:1px solid rgba(240,240,250,.12);border-bottom:1px solid rgba(240,240,250,.1);display:grid;gap:8px}
.dwa .dwa-all{margin:0;padding-bottom:8px;border-bottom:1px solid rgba(240,240,250,.08);font-size:13px;font-weight:700;color:#f0f0fa}
.dwa .dwa-sub{margin:0;padding-left:4px;font-size:12px;color:rgba(240,240,250,.72)}`;

  function ensureCss() {
    if (!document.getElementById('dwa-css')) document.head.append(el('style', { id: 'dwa-css' }, css));
  }
  function el(t, a, ...kids) {
    const n = document.createElement(t);
    for (const [k, v] of Object.entries(a || {})) {
      if (v == null || v === false) continue;
      if (k === 'style') n.style.cssText = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
    return n;
  }
  function sheet(...kids) {
    close(); ensureCss();
    const box = el('div', { class: 'dwa', role: 'dialog', 'aria-modal': 'true', 'aria-label': '로그인 · 내 기록 저장' }, kids);
    const bg = el('div', { class: 'dwa-back', id: 'dwa', onclick: (e) => { if (e.target === bg) close(); } }, box);
    document.body.append(bg);
    const f = box.querySelector('input,button');
    f && f.focus();
  }
  function closePop() { const o = document.getElementById('dwa-pop'); o && o.remove(); }
  function close() { closePop(); const o = document.getElementById('dwa'); o && o.remove(); }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (document.getElementById('dwa-pop')) closePop(); else close(); } });

  function showIabPopup(ageCheckbox, errEl) {
    closePop(); ensureCss();
    const hasKakao = PROV.includes('kakao');
    const step1 = IS_KAKAO_IAB
      ? '오른쪽 아래 ⋮(더보기) 버튼을 눌러.'
      : (IS_IG_IAB ? '오른쪽 위(또는 아래) ⋯ 버튼을 눌러.' : '화면 모서리의 ⋯ / ⋮ 메뉴를 눌러.');
    const step2 = IS_KAKAO_IAB
      ? '「다른 브라우저로 열기」를 선택하면 돼.'
      : '「외부 브라우저에서 열기」를 선택하면 돼.';
    const note = el('p', { class: 'copied', hidden: true });
    const extBtn = IS_ANDROID
      ? el('a', {
          class: 'pb ghost',
          href: 'intent://' + location.href.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end',
        }, '크롬(외부 브라우저)으로 바로 열기 →')
      : el('button', {
          class: 'pb ghost', type: 'button',
          onclick: async (e) => {
            const url = location.href;
            try {
              if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(url);
              else { const ta = el('textarea', { style: 'position:fixed;opacity:0' }, url); document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
              e.target.textContent = '주소 복사 완료 ✓';
              note.textContent = 'Safari나 크롬 주소창에 붙여 넣으면 Google 로그인이 바로 돼.';
              note.hidden = false;
            } catch (err2) {
              note.textContent = '주소를 직접 복사해 Safari·크롬에서 열어 줘.';
              note.hidden = false;
            }
          },
        }, '현재 주소 복사 (Safari·크롬에서 열기)');
    const pop = el('div', { class: 'dwa-pop', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': '외부 브라우저 안내' },
      el('h3', {}, '외부 브라우저에서 열어 줘'),
      el('p', {}, '인스타·카톡 안 브라우저에서는 Google 로그인이 막혀 있어. 아래 방법대로 외부 브라우저에서 열거나 카카오로 바로 이어가.'),
      el('ol', { class: 'steps' },
        el('li', {}, el('b', {}, '01'), step1),
        el('li', {}, el('b', {}, '02'), step2)
      ),
      note,
      hasKakao ? el('button', {
        class: 'pb', type: 'button',
        style: `background:${LABEL.kakao.bg};color:${LABEL.kakao.fg};border-color:${LABEL.kakao.bg}`,
        onclick: async (e) => {
          closePop();
          if (!ageCheckbox.checked) { errEl.textContent = '만 14세 이상 확인에 체크해 줘.'; ageCheckbox.focus(); return; }
          e.target.disabled = true; errEl.textContent = '카카오로 이동 중…';
          try { await go('kakao'); } catch (x) { errEl.textContent = '지금은 연결이 안 돼. 잠시 뒤 다시 시도해 줘.'; }
        },
      }, '카카오로 바로 계속하기') : null,
      extBtn,
      el('button', { class: 'pb ghost', type: 'button', style: 'border-color:rgba(240,240,250,.14);color:rgba(240,240,250,.55)', onclick: closePop }, '닫기')
    );
    const bg = el('div', { class: 'dwa-pop-back', id: 'dwa-pop', onclick: (e) => { if (e.target === bg) closePop(); } }, pop);
    document.body.append(bg);
    const f = pop.querySelector('button,a');
    f && f.focus();
  }

  function phoneBlock(age, err, onDone, mkt) {
    const wrap = el('div', { class: 'dwa-mail' });
    const toggle = el('button', { class: 'dwa-link', type: 'button' }, '휴대폰 번호로 일반 가입');
    const telIn = el('input', { class: 'dwa-inp', type: 'tel', inputmode: 'tel', autocomplete: 'tel', maxlength: '16', placeholder: '휴대폰 번호 (010-1234-5678)' });
    const codeIn = el('input', { class: 'dwa-inp', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '문자로 받은 숫자 6자리', hidden: true });
    const sendBtn = el('button', { class: 'b pri', type: 'button' }, '인증번호 받기');
    const form = el('div', { class: 'dwa-mail-form', hidden: true }, telIn, codeIn, sendBtn);
    let sent = false, otpAc = null;
    toggle.addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) telIn.focus(); });
    const doVerify = async () => {
      err.classList.remove('ok');
      sendBtn.disabled = true; err.textContent = '확인 중…';
      const r = await phoneVerify(telIn.value, codeIn.value);
      sendBtn.disabled = false;
      if (!r.ok) { err.textContent = r.msg; return; }
      if (otpAc) try { otpAc.abort(); } catch (e) {}
      close();
      if (typeof onDone === 'function') onDone();
    };
    sendBtn.addEventListener('click', async () => {
      err.classList.remove('ok');
      if (!age.checked) { err.textContent = '필수 항목(만 14세 이상)에 동의해 줘.'; return; }
      if (mkt) setPendingMarketing(mkt.checked);
      if (!sent) {
        sendBtn.disabled = true; err.textContent = '인증번호 보내는 중…';
        const r = await phoneStart(telIn.value);
        sendBtn.disabled = false;
        if (!r.ok) { err.textContent = r.msg; return; }
        sent = true; codeIn.hidden = false; telIn.readOnly = true; codeIn.focus();
        sendBtn.textContent = '확인하고 가입';
        err.classList.add('ok');
        err.textContent = '문자로 온 숫자 6자리를 눌러 입력해 줘.';
        otpAc = listenWebOtp(codeIn, () => doVerify());
        return;
      }
      await doVerify();
    });
    wrap.append(toggle, form);
    return wrap;
  }

  function emailBlock(age, err, onDone, mkt) {
    const wrap = el('div', { class: 'dwa-mail' });
    const toggle = el('button', { class: 'dwa-link', type: 'button' }, '카카오·구글이 없어? 이메일로 일반 가입');
    const emailIn = el('input', { class: 'dwa-inp', type: 'email', inputmode: 'email', autocomplete: 'email', autocapitalize: 'none', spellcheck: 'false', maxlength: '120', placeholder: '이메일 주소' });
    const codeIn = el('input', { class: 'dwa-inp', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6', placeholder: '메일로 받은 숫자 6자리', hidden: true });
    const sendBtn = el('button', { class: 'b pri', type: 'button' }, '인증번호 받기');
    const form = el('div', { class: 'dwa-mail-form', hidden: true }, emailIn, codeIn, sendBtn);
    let sent = false;
    toggle.addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) emailIn.focus(); });
    sendBtn.addEventListener('click', async () => {
      err.classList.remove('ok');
      if (!age.checked) { err.textContent = '필수 항목(만 14세 이상)에 동의해 줘.'; return; }
      if (mkt) setPendingMarketing(mkt.checked);
      sendBtn.disabled = true;
      if (!sent) {
        err.textContent = '인증번호 보내는 중…';
        const r = await emailStart(emailIn.value);
        sendBtn.disabled = false;
        if (!r.ok) { err.textContent = r.msg; return; }
        sent = true; codeIn.hidden = false; emailIn.readOnly = true; codeIn.focus();
        sendBtn.textContent = '확인하고 로그인';
        err.classList.add('ok');
        err.textContent = '메일함(스팸함 포함)에서 숫자 6자리를 확인해 줘.';
        return;
      }
      err.textContent = '확인 중…';
      const r = await emailVerify(emailIn.value, codeIn.value);
      sendBtn.disabled = false;
      if (!r.ok) { err.textContent = r.msg; return; }
      close();
      if (typeof onDone === 'function') onDone();
    });
    wrap.append(toggle, form);
    return wrap;
  }

  function open(msg, reason, opts) {
    const err = el('p', { class: 'err', role: 'alert' }, msg || '');
    const who = linkedProv() || (PREVIEW_PROFILE ? '카카오' : null);
    const onboarding = !!(opts && opts.onboarding);
    if (who) {
      const last = Number(ls.get('dwk_acct_sync') || 0);
      const prof = cachedProfile();
      const nickIn = el('input', {
        class: 'dwa-inp', type: 'text', maxlength: '16',
        placeholder: '비워두면 자동 가림 (예: 우주비행사)',
        value: prof.nickname || '',
      });
      const igIn = el('input', {
        type: 'text', maxlength: '30', placeholder: '인스타 아이디 (선택)',
        autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
        value: prof.ig_handle || '',
      });
      const igPub = el('input', { type: 'checkbox', checked: !!(prof.ig_public && prof.ig_handle) });
      igIn.addEventListener('input', () => {
        if (!igIn.value.trim()) igPub.checked = false;
        else if (!igPub.dataset.userTouched) igPub.checked = true;
      });
      igPub.addEventListener('change', () => { igPub.dataset.userTouched = '1'; });

      const saveBtn = el('button', {
        class: 'b pri', type: 'button',
        onclick: async () => {
          err.classList.remove('ok');
          saveBtn.disabled = true;
          err.textContent = '저장하는 중…';
          const r = await saveProfile({
            nickname: nickIn.value,
            ig_handle: igIn.value,
            ig_public: igPub.checked,
          });
          saveBtn.disabled = false;
          if (r.ok) {
            err.classList.add('ok');
            err.textContent = '프로필을 저장했어. 랭킹에 바로 반영돼.';
            toast('랭킹 프로필 저장 완료');
            if (onboarding) setTimeout(close, 700);
          } else {
            err.textContent = r.msg || '저장에 실패했어.';
          }
        },
      }, '프로필 저장');

      sheet(
        el('p', { class: 'dwa-ey' }, onboarding ? 'ACCOUNT · WELCOME' : 'ACCOUNT · CONNECTED'),
        el('h2', {}, onboarding ? '랭킹에 보일 닉네임을 정할래?' : `${who} 계정 연결됨`),
        el('p', {}, onboarding
          ? '10초면 돼. 비워 두면 일부 가려서 표시되고, 나중에 언제든 바꿀 수 있어.'
          : '랭킹에 보일 닉네임과 인스타 아이디(선택)를 정할 수 있어. 안 적으면 기존처럼 일부 가려서 표시돼.'),
        el('div', { class: 'dwa-form' },
          el('div', { class: 'dwa-fld' },
            el('span', { class: 'lbl' }, '랭킹 닉네임', el('em', {}, '선택 · 최대 16자')),
            nickIn,
            el('p', { class: 'dwa-hint' }, '직접 적으면 합산 랭킹에 * 없이 그대로 표시돼.')
          ),
          el('div', { class: 'dwa-fld' },
            el('span', { class: 'lbl' }, '인스타그램 연동', el('em', {}, '선택 · 원할 때만')),
            el('div', { class: 'dwa-igbox' }, el('b', {}, '@'), igIn),
            el('label', { class: 'dwa-chk' }, igPub, el('span', {}, '랭킹에 @인스타 아이디 공개하기')),
            el('p', { class: 'dwa-hint' }, '아이디를 지우거나 체크를 풀고 저장하면 바로 비공개로 바뀌어.')
          )
        ),
        err,
        saveBtn,
        onboarding ? null : el('div', { class: 'dwa-row2' },
          el('button', { class: 'b ghost', type: 'button', onclick: async (e) => {
            err.classList.remove('ok');
            e.target.disabled = true; err.textContent = '저장하는 중…';
            const r = await sync('manual').catch(() => ({ ok: false }));
            if (r.ok) err.classList.add('ok');
            err.textContent = r.ok ? '지금 기록까지 저장했어.' : '저장에 실패했어. 잠시 뒤 다시 눌러 줘.';
            e.target.disabled = false;
          } }, '기록 동기화'),
          el('button', { class: 'b ghost', type: 'button', onclick: async () => {
            if (!PREVIEW_PROFILE) { const c = await sb(); await c.auth.signOut({ scope: 'local' }); }
            ls.set('dwk_acct_sync', '0'); ls.set('dwk_acct_profile', ''); close(); toast('이 기기에서 로그아웃했어'); refresh();
          } }, '로그아웃')
        ),
        el('button', { class: 'b ghost', type: 'button', onclick: close }, onboarding ? '나중에 정할게' : '닫기'),
        (!onboarding && last) ? el('small', { style: 'margin-top:4px;text-align:center' }, '마지막 동기화 · ' + new Date(last).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) : null
      );

      // 최신 서버 프로필 비동기 채우기 (입력 전일 때만 반영)
      getProfile().then((fresh) => {
        if (!document.body.contains(nickIn)) return;
        if (!nickIn.value && fresh.nickname) nickIn.value = fresh.nickname;
        if (!igIn.value && fresh.ig_handle && fresh.ig_public) {
          igIn.value = fresh.ig_handle;
          igPub.checked = true;
        }
      }).catch(() => {});
      return;
    }
    const all = el('input', { type: 'checkbox', id: 'dwa-all' });
    const age = el('input', { type: 'checkbox', id: 'dwa-age' });
    const mkt = el('input', { type: 'checkbox', id: 'dwa-mkt' });
    all.addEventListener('change', () => { age.checked = all.checked; mkt.checked = all.checked; });
    const syncAll = () => { all.checked = age.checked && mkt.checked; };
    age.addEventListener('change', syncAll);
    mkt.addEventListener('change', syncAll);
    const consentBox = el('div', { class: 'dwa-consent' },
      el('label', { class: 'dwa-all' }, all, el('span', {}, '전체 동의')),
      el('label', { class: 'dwa-sub' }, age, el('span', {}, '[필수] 만 14세 이상이야')),
      el('label', { class: 'dwa-sub' }, mkt, el('span', {}, '[선택] 신작 게임·굿즈·우주선 소식 받기'))
    );
    const btns = PROV.map((p) => {
      const L = LABEL[p];
      const blocked = L.iabBlocked && IAB;
      return el('button', {
        class: 'b', type: 'button',
        style: `background:${L.bg};color:${L.fg};border-color:${L.bg}`,
        onclick: async (e) => {
          if (blocked) {
            err.textContent = '';
            showIabPopup(age, err);
            return;
          }
          if (!age.checked) { err.textContent = '필수 항목(만 14세 이상)에 동의해 줘.'; return; }
          setPendingMarketing(mkt.checked);
          e.target.disabled = true; err.textContent = `${L.name}로 이동 중…`;
          try { await go(p); } catch (x) {
            console.info('로그인 열기 실패', x && x.message);
            err.textContent = '지금은 연결이 안 돼. 잠시 뒤 다시 시도해 줘.';
            e.target.disabled = false;
          }
        },
      }, el('i', { style: `color:${L.markColor}` }, L.mark), `${L.name}로 계속하기`);
    });
    const phoneBox = PHONE_ON ? phoneBlock(age, err, null, mkt) : null;
    const emailBox = EMAIL_ON ? emailBlock(age, err, null, mkt) : null;
    sheet(
      el('p', { class: 'dwa-ey' }, 'DON\'T WANNA KNOW · 로그인'),
      el('h2', {}, reason || '내 기록 저장하기'),
      el('p', {}, '로그인해 두면 폰을 바꾸거나 브라우저 기록을 지워도 내 우주 기록이 그대로 이어져.'),
      el('ul', { class: 'dwa-list' },
        el('li', {}, el('b', {}, '탑승권'), '짐·역할 수정 · 이코노미 → 퍼스트클래스 무료 업그레이드'),
        el('li', {}, el('b', {}, '행성 신청'), '내가 낸 행성·투표 기록 저장'),
        el('li', {}, el('b', {}, '챌린지'), '궤도 착륙 · 워프 질주 최고 점수 영구 저장')
      ),
      consentBox,
      btns, phoneBox, emailBox, err,
      el('button', { class: 'b ghost', type: 'button', onclick: close }, '나중에 할게'),
      el('small', {}, '계정 고유 식별자로만 기록을 보관하며 이메일·실명은 외부에 공개되지 않아. 자세한 기준은 ', el('a', { href: '/privacy.html' }, '개인정보처리방침'), '에서 확인할 수 있어.')
    );
  }

  function toast(t) {
    ensureCss();
    const n = el('div', {
      role: 'status',
      style: "position:fixed;left:50%;bottom:calc(84px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9001;background:#f0f0fa;color:#000;padding:9px 15px;border-radius:4px;font:600 13px/1.3 'Pretendard Variable',Pretendard,sans-serif;max-width:90vw;text-align:center",
    }, t);
    document.body.append(n);
    setTimeout(() => n.remove(), 2600);
  }

  function refresh() {
    ensureCss();
    const who = linkedProv() || (PREVIEW_PROFILE ? '카카오' : null);
    for (const a of document.querySelectorAll('[data-dwk-account]')) {
      a.hidden = false;
      a.classList.toggle('is-on', !!who);
      const isNav = a.classList.contains('nav-acct');
      a.textContent = who ? (isNav ? '내 기록' : `기록 저장됨 · ${who}`) : '기록 저장';
      if (!a.dataset.dwaOn) {
        a.dataset.dwaOn = '1';
        a.addEventListener('click', (e) => { e.preventDefault(); track('acct_open', { linked: !!linkedProv() }); open(); });
      }
    }
    for (const n of document.querySelectorAll('[data-dwk-login-nudge]')) {
      n.hidden = !!who;
      if (!n.dataset.dwaNudgeOn) {
        n.dataset.dwaNudgeOn = '1';
        n.addEventListener('click', (e) => { e.preventDefault(); open('', n.dataset.dwkLoginNudge || '내 기록 저장하기'); });
      }
    }
    for (const p of document.querySelectorAll('[data-dwk-profile]')) {
      p.hidden = !who;
      if (!p.dataset.dwaProfOn) {
        p.dataset.dwaProfOn = '1';
        p.addEventListener('click', (e) => { e.preventDefault(); open(); });
      }
    }
  }

  async function onReturn() {
    const q = new URLSearchParams(location.search);
    const mode = q.get('dwk_acct');
    const hashErr = new URLSearchParams(location.hash.slice(1));
    const ecode = q.get('error_code') || hashErr.get('error_code') || q.get('error') || hashErr.get('error');
    if (!mode && !q.has('code')) return false;
    const c = await sb();
    await c.auth.getSession();
    history.replaceState(null, '', location.pathname + (/error|access_token/.test(location.hash) ? '' : location.hash));
    if (ecode) {
      track('acct_err', { mode, e: String(ecode).slice(0, 40) });
      if (/identity_already_exists|already linked/i.test(ecode)) {
        refresh();
        sheet(
          el('p', { class: 'dwa-ey' }, 'ACCOUNT · MERGE'),
          el('h2', {}, '이미 저장된 기록이 있는 계정이야'),
          el('p', {}, '그 계정으로 들어가면 기존 기록과 이 기기 기록을 안전하게 합쳐 줘.'),
          PROV.map((pp) => el('button', { class: 'b ghost', type: 'button', onclick: () => switchTo(pp).catch(() => toast('지금은 연결이 안 돼')) }, `${LABEL[pp].name} 계정으로 들어가기`)),
          el('button', { class: 'b ghost', type: 'button', onclick: close }, '그냥 둘게')
        );
        return true;
      }
      open('로그인을 완료하지 못했어. 다시 눌러 줘.');
      return true;
    }
    const r = await afterLogin(mode || 'return');
    if (r.ok) {
      const prof = await getProfile().catch(() => cachedProfile());
      if (!prof.nickname && ls.get('dwk_acct_onboarded') !== '1') {
        ls.set('dwk_acct_onboarded', '1');
        setTimeout(() => open('', '', { onboarding: true }), 450);
        return true;
      }
    }
    if (r.got) setTimeout(() => location.reload(), 900);
    return true;
  }

  function start() {
    refresh();
    onReturn().then((handled) => {
      if (handled) return;
      const s = saved();
      const last = Number(ls.get('dwk_acct_sync') || 0);
      if (s && !s.anon && Date.now() - last > 30 * 60 * 1000) sync('auto').catch(() => {});
    }).catch((e) => console.info('로그인 확인 실패', e && e.message));
  }

  window.DWKAccount = {
    open,
    sync,
    getProfile,
    saveProfile,
    recordScore,
    startRun,
    kstWeekKey,
    fetchLeaderboard,
    fetchStartStats,
    login,
    saveConsent,
    setPendingMarketing,
    phoneStart,
    phoneVerify,
    phoneBlock,
    phoneOn: PHONE_ON,
    emailStart,
    emailVerify,
    emailBlock,
    client: sb,
    providers: PROV.slice(),
    labels: LABEL,
    emailOn: EMAIL_ON,
    inApp: IAB,
    preview: PREVIEW,
    isLinked: () => !!(linkedProv() || PREVIEW_PROFILE),
    user: () => saved(),
    savePass: (info) => {
      if (!info) return;
      ls.set('dwk_pass_saved', JSON.stringify(info));
      if (linkedProv()) {
        const extra = { yt_handle: info.yt || null, seat_no: info.seat || null };
        if (info.ig && !cachedProfile().ig_public) extra.ig_handle = info.ig;
        sync('pass', extra).catch(() => {});
      }
    },
    _t: { collect, mergeIn, cleanNickname, cleanIgHandle, kstWeekKey },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
