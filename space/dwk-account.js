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
  const PROV = PREVIEW
    ? ['kakao', 'google']
    : (W.providers || []).filter((p) => LABEL[p]);
  if (!PROV.length || cfg.type !== 'supabase' || !cfg.url || !cfg.anonKey) return;

  const REF = (cfg.url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1] || '';
  const SKEY = 'sb-' + REF + '-auth-token';
  const SB_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
  const SKIP = /^(dwk_t_|dwk_acct_|dwk_staff_key$|dwk_account$)/;
  const MAX_BYTES = 30000;
  const IAB = /Instagram|FBAN|FBAV|FB_IAB|KAKAOTALK|NAVER\(inapp|Line\/|DaumApps|everytimeApp|; wv\)/i.test(navigator.userAgent || '');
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

  async function syncProfile(c, uid, extra) {
    try {
      const payload = {
        uid,
        provider: linkedProvKey() || 'unknown',
        best_orbit: Number(ls.get('dwk_best_orbit') || 0) || 0,
        best_warp: Number(ls.get('dwk_best_warp') || 0) || 0,
        age_14_ok: true,
        last_seen_at: new Date().toISOString(),
      };
      const savedPass = parse(ls.get('dwk_pass_saved') || 'null');
      if (savedPass && typeof savedPass === 'object') {
        if (savedPass.ig) payload.ig_handle = String(savedPass.ig).slice(0, 40);
        if (savedPass.yt) payload.yt_handle = String(savedPass.yt).slice(0, 80);
        if (savedPass.seat) payload.seat_no = Number(savedPass.seat) || null;
      }
      if (extra && typeof extra === 'object') Object.assign(payload, extra);
      await c.from('user_profiles').upsert(payload);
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
    await syncProfile(c, session.user.id, extra);
    ls.set('dwk_acct_sync', String(Date.now()));
    track('acct_sync', { why, got });
    return { ok: true, got };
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
    const r = session
      ? await c.auth.linkIdentity({ provider: p, options: oauthOpts(p, 'link') })
      : await c.auth.signInWithOAuth({ provider: p, options: oauthOpts(p, 'in') });
    if (r.error) throw r.error;
  }
  async function switchTo(p) {
    const c = await sb();
    await c.auth.signOut({ scope: 'local' });
    const r = await c.auth.signInWithOAuth({ provider: p, options: oauthOpts(p, 'in') });
    if (r.error) throw r.error;
  }

  // ── SpaceX/NASA 미니멀 로그인 시트 CSS ──
  const css = `
.dwa-back{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.78);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center;padding:0}
.dwa{width:min(420px,100%);max-height:92svh;overflow:auto;background:#08080a;color:#f0f0fa;border-top:1px solid rgba(240,240,250,.22);border-radius:6px 6px 0 0;padding:24px 20px calc(22px + env(safe-area-inset-bottom));font-family:'Pretendard Variable',Pretendard,-apple-system,'Apple SD Gothic Neo',sans-serif;box-sizing:border-box}
@media(min-width:600px){.dwa-back{align-items:center;padding:20px}.dwa{border:1px solid rgba(240,240,250,.22);border-radius:6px}}
.dwa *{box-sizing:border-box}
.dwa-ey{margin:0 0 6px;font-size:10px;font-weight:600;letter-spacing:.14em;color:rgba(240,240,250,.45)}
.dwa h2{margin:0 0 8px;font-size:18px;font-weight:700;line-height:1.3;letter-spacing:-.02em;color:#f0f0fa}
.dwa p{margin:0 0 14px;font-size:13px;line-height:1.6;color:rgba(240,240,250,.72);word-break:keep-all}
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
.dwa .err{color:#ff8a80;font-size:12px;min-height:1em;margin:2px 0 10px}
.dwa .warn{border-left:2px solid #FEE500;padding:4px 0 4px 10px;font-size:12px;color:rgba(240,240,250,.8);margin:0 0 12px}
[data-dwk-account].nav-acct{display:inline-flex;align-items:center;justify-content:center;height:30px;padding:0 11px;border:1px solid rgba(240,240,250,.28);border-radius:3px;background:rgba(0,0,0,.45);color:#f0f0fa;font-family:inherit;font-size:11.5px;font-weight:600;letter-spacing:.02em;cursor:pointer;white-space:nowrap;flex:none;transition:background .18s,color .18s,border-color .18s}
[data-dwk-account].nav-acct:hover{background:#f0f0fa;color:#000;border-color:#f0f0fa}
[data-dwk-account].nav-acct.is-on{border-color:rgba(240,240,250,.45);color:#f0f0fa}
[data-dwk-account].nav-acct[hidden]{display:none}`;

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
  function close() { const o = document.getElementById('dwa'); o && o.remove(); }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  function open(msg, reason) {
    const err = el('p', { class: 'err', role: 'alert' }, msg || '');
    const who = linkedProv();
    if (who) {
      const last = Number(ls.get('dwk_acct_sync') || 0);
      sheet(
        el('p', { class: 'dwa-ey' }, 'ACCOUNT · CONNECTED'),
        el('h2', {}, `${who} 계정 연결됨`),
        el('p', {}, '내 탑승권, 행성 신청·투표, 3D 챌린지 최고 기록이 이 계정에 안전하게 저장되고 있어.'),
        last ? el('small', { style: 'margin:0 0 12px' }, '마지막 동기화 · ' + new Date(last).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })) : null,
        err,
        el('button', { class: 'b ghost', type: 'button', onclick: async (e) => {
          e.target.disabled = true; err.textContent = '저장하는 중…';
          const r = await sync('manual').catch(() => ({ ok: false }));
          err.textContent = r.ok ? '지금 기록까지 저장했어.' : '저장에 실패했어. 잠시 뒤 다시 눌러 줘.';
          e.target.disabled = false;
        } }, '지금 기록 동기화'),
        el('button', { class: 'b ghost', type: 'button', onclick: async () => {
          const c = await sb(); await c.auth.signOut({ scope: 'local' });
          ls.set('dwk_acct_sync', '0'); close(); toast('이 기기에서 로그아웃했어'); refresh();
        } }, '이 기기에서 로그아웃'),
        el('button', { class: 'b ghost', type: 'button', onclick: close }, '닫기')
      );
      return;
    }
    const age = el('input', { type: 'checkbox', id: 'dwa-age' });
    const btns = PROV.map((p) => {
      const L = LABEL[p];
      const blocked = L.iabBlocked && IAB;
      return el('button', {
        class: 'b', type: 'button', disabled: blocked,
        style: `background:${L.bg};color:${L.fg};border-color:${L.bg}`,
        onclick: async (e) => {
          if (!age.checked) { err.textContent = '만 14세 이상 확인에 체크해 줘.'; return; }
          e.target.disabled = true; err.textContent = `${L.name}로 이동 중…`;
          try { await go(p); } catch (x) {
            console.info('로그인 열기 실패', x && x.message);
            err.textContent = '지금은 연결이 안 돼. 잠시 뒤 다시 시도해 줘.';
            e.target.disabled = false;
          }
        },
      }, el('i', { style: `color:${L.markColor}` }, L.mark), `${L.name}로 계속하기`);
    });
    const anyBlocked = IAB && PROV.some((p) => LABEL[p].iabBlocked);
    sheet(
      el('p', { class: 'dwa-ey' }, 'DON\'T WANNA KNOW · SIGN IN'),
      el('h2', {}, reason || '내 기록 저장하기'),
      el('p', {}, '로그인해 두면 폰을 바꾸거나 브라우저 기록을 지워도 내 우주 기록이 그대로 이어져.'),
      el('ul', { class: 'dwa-list' },
        el('li', {}, el('b', {}, '탑승권'), '조회한 내 좌석 번호 자동 보관 · 향후 좌석 선택'),
        el('li', {}, el('b', {}, '행성 신청'), '내가 낸 행성·투표 내역 다른 기기에서도 확인'),
        el('li', {}, el('b', {}, '챌린지'), '궤도 착륙 · 워프 질주 최고 점수 영구 저장')
      ),
      anyBlocked ? el('p', { class: 'warn' }, '인스타·카톡 안 브라우저에서는 Google 로그인이 제한돼. 카카오로 바로 로그인하거나 오른쪽 위 ⋯ → 외부 브라우저로 열어 줘.') : null,
      el('label', {}, age, el('span', {}, '만 14세 이상이야 (필수)')),
      btns, err,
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
    const who = linkedProv();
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
    const r = await sync(mode || 'return').catch(() => ({ ok: false }));
    refresh();
    toast(r.ok ? (r.got ? `이전 기록 ${r.got}개를 불러왔어` : '로그인 완료 · 이제 기록이 자동 저장돼') : '로그인은 됐지만 저장에 실패했어. 다시 동기화해 줘.');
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
    isLinked: () => !!linkedProv(),
    user: () => saved(),
    savePass: (info) => {
      if (!info) return;
      ls.set('dwk_pass_saved', JSON.stringify(info));
      if (linkedProv()) sync('pass', { ig_handle: info.ig || null, yt_handle: info.yt || null, seat_no: info.seat || null }).catch(() => {});
    },
    _t: { collect, mergeIn },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
