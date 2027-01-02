/* ════════════════════════════════════════════════════════════════════════
   DaniL.J · 단 12:3 — app.js  (v4.3 · 2027-01-02 — + 🔄 숏컷 기본값(이름 11 · 고정 6 순서) 코드 고정 + 개인 설정 Supabase 동기화(hub_prefs · PC·아이패드·아이폰 · ?v=dj17) · v4.1: 📰 오늘의 신문 2면 결재 Supabase 1탭 자동 저장(hub_news_votes · ✓ 자동 저장됨 · ?v=dj15) · v4.0: 🧠 전략·결정 보드(strategy-board.json 5탭 · 탑바 1버튼 · ?v=dj14) · v3.9: 📖 성경 통독(개역한글 1961 · bible/*.json 지연 로딩 · 책갈피·읽음·3색 형광펜) · v3.8: 상단 말씀 에디토리얼 · v3.7: 좌측 숏컷 드래그 순서 변경(hub.pins.v1) · v3.6: 유튜브 숏컷 2버튼 · v3.5: 📰 오늘의 신문 · v3.4: 집중·휴식 · 찬양 콘티 시트)
   · 비로그인 = 구글 원클릭 로그인 게이트만 (정적 파일에 개인·회사 URL 없음)
   · 로그인(Google OAuth · 본인 이메일만) 후 Supabase bps-incheon-free 의 hub_tasks · hub_done ·
     hub_proposals · hub_public_summary · hub_shortcuts · hub_news_votes · hub_prefs (소유자 auth.uid() RLS) 에서만 실제 데이터를 읽고 씁니다.
   · 브라우저에는 anon 공개 키만 사용 (service_role · ANTHROPIC_API_KEY 없음)
   · 고객 실명·전화번호·계약 금액·개인 잔고는 어디에도 저장하지 않습니다.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CFG = {
    url: 'https://biafggoqmogxfqnveouw.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJpYWZnZ29xbW9neGZxbnZlb3V3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2NTUyNzgsImV4cCI6MjExNDIzMTI3OH0.Ejhmw_b1On9X0d5FggaELLVfithHuv3xs9AqLODQEg8',
    project: 'bps-incheon-free',
    projectRef: 'biafggoqmogxfqnveouw',
    ownerEmail: 'daniel.jeon85@gmail.com',
    shortcuts: './shortcuts.json',
    shortcutsRest: '/rest/v1/hub_shortcuts?select=*&order=sort_order.asc',
    newsVotesRest: '/rest/v1/hub_news_votes',
    prefsRest: '/rest/v1/hub_prefs',
    sqlFile: './001_hub_tables_rls.sql'
  };

  var LS = {
    session: 'hub.session.v1', ai: 'hub.ai.v1', ui: 'hub.ui.v1', dirty: 'hub.dirty.v1', email: 'hub.email.v1',
    cache: 'hub.cache.v1', pins: 'hub.pins.v1', dockGroup: 'hub.dock.group', dockOpen: 'hub.dock.open',
    report: 'hub.report.v1', labels: 'hub.shortcutLabels.v1', newsVotes: 'hub.news.votes.v1', prefsPending: 'hub.prefs.pending.v1',
    bibleBookmark: 'hub.bible.bookmark.v1', bibleRead: 'hub.bible.read.v1', bibleHighlights: 'hub.bible.highlights.v1', bibleFont: 'hub.bible.font.v1'
  };

  var DOMAIN_LABEL = { work: '업무', content: '콘텐츠', project: '프로젝트', life: '생활' };
  var CADENCE_LABEL = { once: '1회', daily: '매일', weekly: '매주', monthly: '매월' };
  var STATUS_LABEL = { pending: '승인 대기', approved: '승인됨', hold: '보류', rejected: '거절' };
  var TAB_LABEL = { today: '오늘', work: '업무', content: '콘텐츠', project: '프로젝트', proposal: '제안' };
  var GROUP_IDS = ['work', 'channel', 'bps', 'tools'];
  var AI_NAMES = { chatgpt: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', claude: 'Claude' };
  var AI_URL = {
    chatgpt: function (q) { return 'https://chatgpt.com/?q=' + encodeURIComponent(q); },
    perplexity: function (q) { return 'https://www.perplexity.ai/search?q=' + encodeURIComponent(q); },
    gemini: function () { return 'https://gemini.google.com/app'; },
    claude: function (q) { return 'https://claude.ai/new?q=' + encodeURIComponent(q); }
  };

  /* 회사 보고 복사 — 엄격 필터: domain==='work' 중에서도 아래 단어가 제목에 있으면 제외 */
  var REPORT_EXCLUDE = /(BPS|비피에스|클립코|clipko|OBJIST|objist|Belongs|belongs|Calm|calm little|유튜브|YouTube|\bYT\b|블로그|인스타|찬양|예배|당직|교회|신앙|성경|부업|크몽|Suno|ElevenLabs|사업|프로젝트|이직|면접|입사|퇴사|연봉|헤드헌|개인)/i;

  /* ── 상태 ─────────────────────────────────────────────────────────── */
  var tasks = [], proposals = [], doneMap = {}, summaryMap = {}, session = null;
  var ui = { tab: 'today', period: 'd', weekOpen: false, doneOpen: false, upMore: false, day: null };
  var ai = { q: '', answers: { chatgpt: '', perplexity: '', gemini: '', claude: '' }, src: 'chatgpt' };
  var dock = { all: [], loaded: false, group: 'channel', acc: null, sheetGroup: 'channel', pinIds: null, privState: '', verseShift: 0, labels: null, renaming: null };
  var report = null;
  var dirty = { done: {}, prop: {} };
  var sync = { state: 'signedout', error: '', lastSync: null, busy: false };
  var syncTimer = null, toastTimer = null, clockTimer = null;
  var sheetMsg = { text: '', cls: '' };
  /* 숏컷 개인 설정(hub_prefs) 동기화 상태 — pending 은 이 기기에 바꿔 두고 아직 서버에 못 올린 키 */
  var prefsState = { fetching: false, mode: 'local' };
  var prefsPending = {};

  /* ── 작은 도구 ─────────────────────────────────────────────────────── */
  function $(id) { return document.getElementById(id); }
  function lsGet(k, d) { try { var s = localStorage.getItem(k); return s ? JSON.parse(s) : (d === undefined ? null : d); } catch (e) { return d === undefined ? null : d; } }
  function lsSet(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    var el = $('toast'); if (!el) return;
    var host = document.querySelector('dialog[open]') || document.body;
    if (el.parentNode !== host) host.appendChild(el);
    el.textContent = msg; el.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2400);
  }

  /* 모달 백드롭 닫기 가드 — 입력칸·모달 안에서 누른 채 바깥(백드롭)으로 끌어 놓아도 닫히지 않게
     pointerdown 이 백드롭에서 시작해 pointerup 도 백드롭에서 끝난 클릭만 "바깥 클릭"으로 인정한다. */
  function backdropGuard(host, backdropSel) {
    var isBd = function (t) { return backdropSel ? !!(t && t.closest && t.closest(backdropSel)) : (t === host); };
    var downOnBackdrop = false;
    host.addEventListener('pointerdown', function (ev) { downOnBackdrop = isBd(ev.target); });
    host.addEventListener('pointerup', function (ev) { if (!downOnBackdrop || !isBd(ev.target)) downOnBackdrop = false; });
    return function (ev) {
      var close = downOnBackdrop && isBd(ev.target);
      downOnBackdrop = false;
      return close;
    };
  }

  /* ── 날짜 (모두 Asia/Seoul 기준 · YYYY-MM-DD 문자열) ────────────────── */
  var _dFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
  var _hFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false });
  function kstDate(d) { return _dFmt.format(d || new Date()); }
  function today() { return kstDate(new Date()); }
  function parseD(s) { var p = String(s).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { return new Date(parseD(s) + n * 86400000).toISOString().slice(0, 10); }
  function diffDays(a, b) { return Math.round((parseD(a) - parseD(b)) / 86400000); }
  function dow(s) { return new Date(parseD(s)).getUTCDay(); }
  function mondayOf(s) { return addDays(s, -((dow(s) + 6) % 7)); }
  function weekEndOf(s) { return addDays(mondayOf(s), 6); }
  function monthEndOf(s) { var p = s.split('-'); var last = new Date(Date.UTC(+p[0], +p[1], 0)).getUTCDate(); return p[0] + '-' + p[1] + '-' + ('0' + last).slice(-2); }
  function fmtMD(s) { var p = String(s).split('-'); return (+p[1]) + '/' + (+p[2]); }
  function fmtWD(s) { return ['일', '월', '화', '수', '목', '금', '토'][dow(s)]; }
  function kstHM(d) { try { return _hFmt.format(d instanceof Date ? d : new Date(d)); } catch (e) { return ''; } }
  function fmtDateTime(iso) { var d = new Date(iso); if (isNaN(d.getTime())) return ''; return fmtMD(kstDate(d)) + ' ' + kstHM(d); }
  function kstHour() { return Number(kstHM(new Date()).slice(0, 2)); }

  /* ── 반복 회차 키 ──────────────────────────────────────────────────── */
  function occKey(tk, t) {
    if (tk.cadence === 'daily') return t;
    if (tk.cadence === 'weekly') return 'W' + mondayOf(t);
    if (tk.cadence === 'monthly') return t.slice(0, 7);
    return 'once';
  }
  function dKey(taskId, occ) { return taskId + '|' + occ; }
  function isDone(tk, t) { return !!doneMap[dKey(tk.id, occKey(tk, t))]; }
  function effDue(tk, t) { return tk.cadence === 'once' ? (tk.due || null) : t; }

  /* ── 서버 행 ↔ 앱 객체 ─────────────────────────────────────────────── */
  function normTask(x) {
    return {
      id: String(x.id), kind: x.kind || 'task', title: String(x.title || ''), domain: x.domain || 'work',
      cadence: x.cadence || 'once', due: x.due || null, time: x.time || null, status: x.status || 'active',
      priority: Number(x.priority || 2), action: x.action || { type: 'none' }, guide: x.guide || '',
      link: x.link || '', evidence: x.evidence || {}, source: x.source || 'pickle',
      sensitivity: x.sensitivity || 'private', sort: Number(x.sort || 100)
    };
  }
  function rowToTask(r) {
    return normTask({
      id: r.id, kind: r.kind, title: r.title, domain: r.domain, cadence: r.cadence,
      due: r.due_date || null, time: r.due_time || null, status: r.status, priority: r.priority,
      action: r.action, guide: r.guide || '', link: r.link || '', evidence: r.evidence || {},
      source: r.source || 'pickle', sensitivity: r.sensitivity || 'private', sort: r.sort_order
    });
  }
  function rowToProp(r) {
    return {
      id: String(r.id), ref: r.ref || '', title: r.title, area: r.area || '', body: r.body || '',
      benefit: r.benefit || '', cost: r.cost || '', status: r.status || 'pending',
      decision_note: r.decision_note || '', decided_at: r.decided_at || null, source: r.source || 'pickle'
    };
  }
  function applyServerTasks(rows) { tasks = rows.map(rowToTask).filter(function (x) { return x.status !== 'archived'; }); }

  /* ── 클립보드 ─────────────────────────────────────────────────────── */
  function legacyCopy(text, html) {
    try {
      var holder = document.createElement('div');
      holder.setAttribute('contenteditable', 'true');
      holder.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;white-space:pre-wrap;';
      if (html) holder.innerHTML = html; else holder.textContent = text;
      document.body.appendChild(holder);
      var range = document.createRange(); range.selectNodeContents(holder);
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      var ok = document.execCommand('copy');
      sel.removeAllRanges(); document.body.removeChild(holder);
      return ok;
    } catch (e) { return false; }
  }
  function legacyCopyPlain(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function copyText(text) {
    text = String(text || '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopyPlain(text); });
    }
    return Promise.resolve(legacyCopyPlain(text));
  }
  function copyRich(text, html) {
    text = String(text || '');
    if (navigator.clipboard && window.ClipboardItem) {
      var items = {};
      items['text/plain'] = new Blob([text], { type: 'text/plain' });
      if (html) { try { items['text/html'] = new Blob([html], { type: 'text/html' }); } catch (e) {} }
      return navigator.clipboard.write([new ClipboardItem(items)])
        .then(function () { return true; })
        .catch(function () { return legacyCopy(text, html); });
    }
    return Promise.resolve(legacyCopy(text, html));
  }

  /* ── 인증 (Google OAuth 원클릭 + 보조 매직링크 · 소유자 이메일만 통과) ── */
  function normEmail(s) { return String(s || '').trim().toLowerCase(); }
  function isOwnerSession(s) { return !!s && normEmail(s.email) === OWNER_EMAIL; }
  function b64jwt(token) {
    try {
      var part = String(token || '').split('.')[1]; if (!part) return null;
      var s = part.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
      var bin = atob(s), bytes = [];
      for (var i = 0; i < bin.length; i++) bytes.push('%' + ('00' + bin.charCodeAt(i).toString(16)).slice(-2));
      return JSON.parse(decodeURIComponent(bytes.join('')));
    } catch (e) { return null; }
  }
  var OWNER_EMAIL = normEmail(CFG.ownerEmail);
  function isLoggedIn() { return !!(session && session.accessToken && session.userId); }
  function saveSession(s) { session = s || null; lsSet(LS.session, session); }
  function logoutToken(token) {
    try { fetch(CFG.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + token } }).catch(function () {}); } catch (e) {}
  }

  function handleAuthRedirect() {
    var h = location.hash || '';
    if (h.indexOf('access_token=') === -1 && h.indexOf('error_description=') === -1 && h.indexOf('error=') === -1) return null;
    var p = {};
    h.replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i < 0) return;
      p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
    });
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (p.error_description || p.error || p.error_code) {
      if (p.error === 'access_denied') return { error: '로그인이 취소됐어요.' };
      return { error: '로그인에 실패했어요. 다시 시도해 주세요.' };
    }
    if (!p.access_token) return null;
    var c = b64jwt(p.access_token) || {};
    var em = normEmail(c.email || '');
    if (em !== OWNER_EMAIL) {
      /* 다른 Google 계정으로 들어오면 즉시 세션 폐기 + "접근 권한 없음" */
      logoutToken(p.access_token);
      saveSession(null);
      return { denied: true, error: '접근 권한 없음 — 이 허브는 ' + OWNER_EMAIL + ' 계정만 사용할 수 있어요.' };
    }
    saveSession({
      accessToken: p.access_token, refreshToken: p.refresh_token || '',
      expiresAt: p.expires_at ? Number(p.expires_at) * 1000 : (Date.now() + 3600 * 1000),
      userId: c.sub || '', email: c.email || '', ts: Date.now()
    });
    if (session.email) lsSet(LS.email, session.email);
    return { ok: true };
  }

  function signInWithGoogle() {
    var redirect = location.origin + location.pathname;
    if (location.search) redirect += location.search;
    location.href = CFG.url + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirect);
  }

  function refreshSession() {
    if (!session || !session.refreshToken) return Promise.resolve(session);
    return fetch(CFG.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { apikey: CFG.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refreshToken })
    }).then(function (res) { if (!res.ok) throw new Error('refresh ' + res.status); return res.json(); })
      .then(function (j) {
        if (!j.access_token) throw new Error('no token');
        var c = b64jwt(j.access_token) || {};
        saveSession({
          accessToken: j.access_token, refreshToken: j.refresh_token || session.refreshToken,
          expiresAt: Date.now() + (Number(j.expires_in || 3600) * 1000),
          userId: c.sub || session.userId, email: c.email || session.email, ts: Date.now()
        });
        return session;
      }).catch(function () { return session; });
  }
  function ensureFresh() {
    if (isLoggedIn() && session.expiresAt && Date.now() > session.expiresAt - 30000 && session.refreshToken) return refreshSession();
    return Promise.resolve(session);
  }
  function api(path, opts) {
    opts = opts || {};
    return ensureFresh().then(function () {
      var h = { apikey: CFG.anonKey, 'Content-Type': 'application/json' };
      h.Authorization = 'Bearer ' + (isLoggedIn() ? session.accessToken : CFG.anonKey);
      if (opts.headers) { Object.keys(opts.headers).forEach(function (k) { h[k] = opts.headers[k]; }); }
      return fetch(CFG.url + path, {
        method: opts.method || 'GET', headers: h,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
    }).then(function (res) {
      return res.text().then(function (txt) {
        var j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!res.ok) {
          var err = new Error((j && (j.message || j.hint || j.error_description || j.error)) || ('HTTP ' + res.status));
          err.status = res.status; err.code = j && j.code; err.body = j; throw err;
        }
        return j;
      });
    });
  }
  function sendMagicLink(email) {
    email = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Promise.resolve({ ok: false, message: '이메일 주소를 확인해 주세요.' });
    var redirect = location.origin + location.pathname;
    return fetch(CFG.url + '/auth/v1/otp?redirect_to=' + encodeURIComponent(redirect), {
      method: 'POST', headers: { apikey: CFG.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, create_user: true })
    }).then(function (res) {
      return res.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (res.ok) return { ok: true };
        var msg = (j && (j.msg || j.message || j.error_description || j.error)) || ('오류 ' + res.status);
        if (res.status === 429) msg = '잠시 후 다시 시도해 주세요 (메일 발송 한도).';
        else if (res.status === 422) msg = '지금은 이 주소로 로그인 링크를 보낼 수 없어요. (' + msg + ')';
        return { ok: false, status: res.status, message: msg };
      });
    }).catch(function () { return { ok: false, message: '네트워크 오류 — 연결을 확인해 주세요.' }; });
  }

  /* ── 캐시 (로그인 상태에서만 읽는다 · 로그아웃/만료 시 삭제) ───────── */
  function cacheSave() {
    if (!isLoggedIn()) return;
    lsSet(LS.cache, { at: Date.now(), tasks: tasks, done: doneMap, proposals: proposals, summary: summaryMap });
  }
  function loadCache() {
    var c = lsGet(LS.cache, null); if (!c || !Array.isArray(c.tasks)) return false;
    tasks = c.tasks.map(normTask);
    doneMap = c.done || {};
    proposals = Array.isArray(c.proposals) ? c.proposals : [];
    summaryMap = c.summary || {};
    return true;
  }
  function clearData() {
    tasks = []; proposals = []; doneMap = {}; summaryMap = {};
    lsSet(LS.cache, null); lsSet(LS.dirty, null);
    dirty = { done: {}, prop: {} };
  }

  /* ── 동기화 ────────────────────────────────────────────────────────── */
  function isMissingTable(err) { return !!(err && (err.code === 'PGRST205' || err.status === 404)); }

  function scheduleSync() {
    if (!isLoggedIn()) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { fullSync(); }, 450);
  }

  async function flushDirty(uid) {
    var dk = Object.keys(dirty.done || {});
    for (var i = 0; i < dk.length; i++) {
      var k = dk[i], sp = k.indexOf('|');
      var taskId = k.slice(0, sp), occ = k.slice(sp + 1), op = dirty.done[k];
      if (op === 'set') {
        var rec = doneMap[k] || {};
        await api('/rest/v1/hub_done?on_conflict=owner_id,task_id,occurrence_key', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: { owner_id: uid, task_id: taskId, occurrence_key: occ, done_at: rec.done_at || new Date().toISOString(), note: rec.note || null }
        });
      } else if (op === 'del') {
        await api('/rest/v1/hub_done?task_id=eq.' + encodeURIComponent(taskId) + '&occurrence_key=eq.' + encodeURIComponent(occ),
          { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      }
      delete dirty.done[k]; lsSet(LS.dirty, dirty);
    }
    var pk = Object.keys(dirty.prop || {});
    for (var j = 0; j < pk.length; j++) {
      var id = pk[j], p = null;
      for (var n = 0; n < proposals.length; n++) { if (proposals[n].id === id) { p = proposals[n]; break; } }
      if (!p) { delete dirty.prop[id]; lsSet(LS.dirty, dirty); continue; }
      await api('/rest/v1/hub_proposals?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH', headers: { Prefer: 'return=minimal' },
        body: { status: p.status, decided_at: p.decided_at || null, decision_note: p.decision_note || null }
      });
      delete dirty.prop[id]; lsSet(LS.dirty, dirty);
    }
  }

  async function fullSync() {
    if (!isLoggedIn()) return false;
    if (sync.busy) return false;
    sync.busy = true; sync.state = 'syncing'; sync.error = ''; paintSync();
    try {
      await ensureFresh();
      var uid = session.userId;
      var srvTasks;
      try {
        srvTasks = await api('/rest/v1/hub_tasks?select=*&order=sort_order.asc');
      } catch (err) {
        sync.busy = false;
        if (isMissingTable(err)) { sync.state = 'needs_sql'; sync.error = 'hub_* 테이블이 아직 없습니다.'; }
        else if (err.status === 401 || err.status === 403) { expireSession(); return false; }
        else { sync.state = 'error'; sync.error = err.message || '동기화 오류'; }
        paintSync(); renderSheet();
        return false;
      }

      /* 로그인 전 · 오프라인에 쌓인 완료 체크 / 제안 결정을 먼저 올립니다 */
      await flushDirty(uid);

      var srvDone = await api('/rest/v1/hub_done?select=*&order=done_at.desc');
      var srvProps = await api('/rest/v1/hub_proposals?select=*&order=id.asc');
      var srvSummary = await api('/rest/v1/hub_public_summary?select=*');

      applyServerTasks(srvTasks);

      var dm = {};
      srvDone.forEach(function (r) { dm[dKey(r.task_id, r.occurrence_key)] = { task_id: r.task_id, occurrence_key: r.occurrence_key, done_at: r.done_at, note: r.note || '' }; });
      doneMap = dm;

      proposals = srvProps.map(rowToProp);
      var sm = {};
      srvSummary.forEach(function (r) { sm[r.key] = { key: r.key, summary: r.summary || {}, source: r.source || '', updated_at: r.updated_at || null }; });
      summaryMap = sm;

      sync.state = 'synced'; sync.error = ''; sync.lastSync = new Date().toISOString();
      sync.busy = false;
      sheetMsg = { text: '', cls: '' };
      cacheSave();
      paintAll(); renderSheet();
      return true;
    } catch (err) {
      sync.busy = false;
      if (err && (err.status === 401 || err.status === 403)) { expireSession(); return false; }
      sync.state = 'error'; sync.error = (err && err.message) || '동기화 오류';
      sheetMsg = { text: '', cls: '' };
      paintSync(); renderSheet();
      return false;
    }
  }

  function clearDock() {
    dock.all = []; dock.loaded = false; dock.privState = '';
    renderDock();
  }

  function expireSession() {
    saveSession(null);
    clearData();
    clearDock();
    sync.busy = false; sync.state = 'signedout'; sync.error = ''; sync.lastSync = null;
    showGate('로그인이 만료됐어요. 다시 로그인해 주세요.', 'err');
  }

  function rejectNonOwner() {
    if (session && session.accessToken) logoutToken(session.accessToken);
    saveSession(null);
    clearData();
    clearDock();
    sync.busy = false; sync.state = 'signedout'; sync.error = ''; sync.lastSync = null;
    showGate('접근 권한 없음 — 이 허브는 ' + OWNER_EMAIL + ' 계정만 사용할 수 있어요.', 'err');
  }

  function signOut() {
    if (isLoggedIn()) logoutToken(session.accessToken);
    saveSession(null);
    clearData();
    clearDock();
    sync.state = 'signedout'; sync.error = ''; sync.lastSync = null;
    closeSheet();
    showGate('로그아웃했어요.', 'ok');
  }

  /* ── 게이트 / 앱 전환 ─────────────────────────────────────────────── */
  function gateMsg(text, cls) {
    var el = $('gateMsg'); if (!el) return;
    el.textContent = text || ''; el.className = 'gate-msg' + (cls ? ' ' + cls : '');
  }
  function showGate(msg, cls) {
    $('app').hidden = true; $('gate').hidden = false;
    document.body.classList.add('gated');
    var em = lsGet(LS.email, '') || '';
    if ($('gateEmail') && !$('gateEmail').value) $('gateEmail').value = em;
    gateMsg(msg || '', cls || '');
  }
  function enterApp(freshLogin) {
    $('gate').hidden = true; $('app').hidden = false;
    document.body.classList.remove('gated');
    if (sync.state === 'signedout') sync.state = 'syncing';
    paintClock();
    paintChrome();
    loadCache();
    paintAll();
    loadShortcuts();
    loadNews();
    prefsFetch();
    fullSync().then(function (ok) {
      if (freshLogin && ok) toast('로그인 완료 — ' + (session.email || '') + ' 동기화됐어요');
      else if (!ok && sync.state === 'synced') paintAll();
    });
  }

  /* ── 우선순위 (날짜 기반 levelOf — 스트립·섹션·탭 숫자가 모두 이 값을 씁니다) ── */
  function isLate(tk, t) { return tk.cadence === 'once' && !!tk.due && tk.due < t; }
  function levelOf(tk, t) {
    if (tk.cadence !== 'once') return 'p1';
    if (!tk.due) return 'p1';
    var d = diffDays(tk.due, t);
    if (d <= 0) return 'p0';
    if (d === 1) return 'p1';
    if (d === 2 && Number(tk.priority || 2) === 1) return 'p1';
    if (d <= 7) return 'p2';
    return 'later';
  }
  function byDuePriority(t, list) {
    return list.slice().sort(function (a, b) {
      var da = effDue(a, t) || '9999', db = effDue(b, t) || '9999';
      return String(da).localeCompare(String(db)) || (a.priority || 2) - (b.priority || 2) || (a.sort || 100) - (b.sort || 100);
    });
  }
  function sortP0(t, list) {
    return list.slice().sort(function (a, b) {
      var la = isLate(a, t) ? 0 : 1, lb = isLate(b, t) ? 0 : 1;
      if (la !== lb) return la - lb;
      return String(a.due || '9999').localeCompare(String(b.due || '9999')) || (a.priority || 2) - (b.priority || 2) || (a.sort || 100) - (b.sort || 100);
    });
  }

  function todayScope(t) {
    var pool = tasks.filter(function (x) { return x.kind === 'task'; });
    var out = { p0: [], p1: [], p2: [], later: [], doneToday: [], total: 0, done: 0 };
    pool.forEach(function (tk) {
      var lv = levelOf(tk, t), dn = isDone(tk, t);
      if (lv === 'p0' || lv === 'p1') { out.total++; if (dn) out.done++; }
      if (dn) { out.doneToday.push(tk); return; }
      if (lv === 'p0') out.p0.push(tk);
      else if (lv === 'p1') out.p1.push(tk);
      else if (lv === 'p2') out.p2.push(tk);
      else out.later.push(tk);
    });
    out.p0 = sortP0(t, out.p0);
    out.p1 = out.p1.slice().sort(function (a, b) {
      var oa = a.cadence === 'once' ? 0 : 1, ob = b.cadence === 'once' ? 0 : 1;
      if (oa !== ob) return oa - ob;
      var da = effDue(a, t) || '9999', db = effDue(b, t) || '9999';
      return String(da).localeCompare(String(db)) || (a.priority || 2) - (b.priority || 2) || (a.sort || 100) - (b.sort || 100);
    });
    out.p2 = byDuePriority(t, out.p2);
    out.later = byDuePriority(t, out.later);
    out.doneToday = byDuePriority(t, out.doneToday);
    return out;
  }

  function navCounts() {
    var t = today(), sc = todayScope(t);
    var pend = tasks.filter(function (x) { return x.kind === 'task' && !isDone(x, t); });
    return {
      today: sc.total - sc.done,
      work: pend.filter(function (x) { return x.domain === 'work'; }).length,
      content: pend.filter(function (x) { return x.domain === 'content'; }).length,
      project: tasks.filter(function (x) { return x.kind === 'project'; }).length,
      proposal: proposals.filter(function (p) { return p.status === 'pending'; }).length
    };
  }

  /* ── 브리핑 스트립 ─────────────────────────────────────────────────── */
  function briefModel(t) {
    var sc = todayScope(t);
    var remain = sc.total - sc.done;
    var late = sc.p0.filter(function (x) { return isLate(x, t); });
    var p0Today = sc.p0.filter(function (x) { return !isLate(x, t); });
    var nextP1 = sc.p1.filter(function (x) { return x.cadence === 'once'; })[0] || sc.p1[0];
    var nextUp = sc.p2[0] || sc.later[0];
    var m = { state: 'today', b1: '', b2: '', done: sc.done, total: sc.total, remain: remain };
    if (late.length) {
      var oldest = late.slice().sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); })[0];
      m.state = 'late';
      m.b1 = '밀린 일 ' + late.length + '건부터 끝내세요';
      m.b2 = '가장 오래됨: ' + oldest.title + ' · D+' + diffDays(t, oldest.due);
    } else if (p0Today.length) {
      m.state = 'today';
      m.b1 = '오늘 꼭 ' + p0Today.length + '건 · 먼저 ' + p0Today[0].title;
      if (nextP1) m.b2 = (nextP1.cadence === 'once' && diffDays(nextP1.due, t) === 1 ? '내일까지: ' : '다음: ') + nextP1.title;
      else m.b2 = '남은 루틴 ' + sc.p1.length + '건';
    } else if (remain > 0 && kstHour() >= 18) {
      m.state = 'routine';
      m.b1 = '자기 전 ' + remain + '건 남았어요';
      m.b2 = '먼저: ' + (sc.p1[0] ? sc.p1[0].title : '');
    } else if (remain > 0) {
      m.state = 'routine';
      m.b1 = '마감 업무 끝. 루틴 ' + remain + '건 남음';
      m.b2 = '다음: ' + (sc.p1[0] ? sc.p1[0].title : '');
    } else if (sc.total > 0) {
      m.state = 'done';
      m.b1 = '오늘 끝 ✦';
      m.b2 = nextUp ? '다음: ' + nextUp.title + ' · ' + fmtMD(effDue(nextUp, t) || t) : '내일 예정된 일도 없어요';
    } else {
      m.state = 'empty';
      m.b1 = '오늘 예정된 할 일이 없어요';
      m.b2 = nextUp ? '다음: ' + nextUp.title + ' · ' + fmtMD(effDue(nextUp, t) || t) : '여유로운 하루';
    }
    return m;
  }

  function briefHtml(t) {
    var m = briefModel(t);
    var pct = m.total ? Math.round(m.done / m.total * 100) : 0;
    var count = m.total ? '<span class="brief-count" aria-label="' + m.total + '건 중 ' + m.done + '건 완료"><b>' + m.done + '</b>/' + m.total + '</span>' : '<span class="brief-count is-none" aria-hidden="true"></span>';
    return '<section class="brief" data-state="' + m.state + '" aria-live="polite">' +
      '<span class="brief-dot" aria-hidden="true"></span>' +
      '<div class="brief-body"><strong class="brief-1">' + esc(m.b1) + '</strong>' +
      (m.b2 ? '<span class="brief-2">' + esc(m.b2) + '</span>' : '') + '</div>' +
      count +
      '<i class="brief-bar" aria-hidden="true" style="--done:' + pct + '%"></i></section>';
  }

  /* ── 카드 ──────────────────────────────────────────────────────────── */
  function metaLine(tk, t) {
    var parts = [DOMAIN_LABEL[tk.domain] || tk.domain];
    var cad = tk.cadence !== 'once' ? (CADENCE_LABEL[tk.cadence] || tk.cadence) : '';
    if (cad) parts.push(cad);
    var b = tk.evidence && tk.evidence.badge;
    if (b && !/^D[-+]\d/.test(String(b)) && String(b) !== cad) parts.push(String(b));
    if (tk.cadence === 'once' && tk.due && diffDays(tk.due, t) === 1) parts.push('내일 마감');
    if (tk.time) parts.push(tk.time);
    return parts.join(' · ');
  }
  function dchipHtml(tk, t, none) {
    if (none || tk.cadence !== 'once' || !tk.due) return '<span class="dchip is-none" data-v="later" aria-hidden="true">·</span>';
    var d = diffDays(tk.due, t);
    if (d < 0) return '<span class="dchip" data-v="late">D+' + (-d) + ' 밀림</span>';
    if (d === 0) return '<span class="dchip" data-v="today">오늘' + (tk.time ? ' ' + esc(tk.time) : '') + '</span>';
    if (d === 1) return '<span class="dchip" data-v="d1">D-1</span>';
    if (d <= 7) return '<span class="dchip" data-v="later">D-' + d + ' · ' + fmtWD(tk.due) + '</span>';
    return '<span class="dchip" data-v="later">D-' + d + '</span>';
  }

  function taskCard(tk, t, opts) {
    opts = opts || {};
    var occ = occKey(tk, t), rec = doneMap[dKey(tk.id, occ)], done = !!rec;
    var lv = levelOf(tk, t), late = isLate(tk, t);
    var id = esc(tk.id);
    var hasLink = !!(tk.link && (tk.action || {}).type !== 'copy');
    var hasCopy = (tk.action || {}).type === 'copy' && !!(tk.evidence && (tk.evidence.copy_text || tk.evidence.copy_html));
    var html = '<article class="task' + (done ? ' done' : '') + '" data-id="' + id + '" data-priority="' + lv + '" data-due="' + (late ? 'late' : (tk.due === t ? 'today' : 'later')) + '">';
    html += '<button class="check" type="button" role="checkbox" aria-checked="' + (done ? 'true' : 'false') + '" aria-label="' + esc(tk.title) + ' ' + (done ? '되돌리기' : '완료') + '" data-act="toggle" data-id="' + id + '"></button>';
    html += '<button class="task-main" type="button" data-act="open" data-id="' + id + '" aria-expanded="false" aria-controls="det-' + id + '">' +
      '<span class="t-title">' + esc(tk.title) + '</span>' +
      '<span class="t-meta">' + esc(metaLine(tk, t)) + '</span></button>';
    html += dchipHtml(tk, t, done);
    if (done) {
      html += '<span class="task-go ghost" aria-hidden="true" style="visibility:hidden"></span>';
    } else if (hasLink) {
      html += '<a class="task-go ' + (opts.primary ? 'primary' : 'ghost') + '" href="' + esc(tk.link) + '" target="_blank" rel="noopener" aria-label="' + esc(tk.action.label || '열기') + ' — 새 탭에서 열림">열기 <span class="arr">↗</span></a>';
    } else {
      html += '<button class="task-go ghost" type="button" data-act="open" data-id="' + id + '" aria-label="' + esc(tk.title) + ' 상세 열기">열기 <span class="arr">↗</span></button>';
    }

    /* 상세 (탭 시 펼침) */
    var det = '';
    if (tk.guide) det += '<p class="guide">' + esc(tk.guide) + '</p>';
    var acts = '';
    if (done) {
      acts += '<div class="done-line"><b>' + esc(fmtDateTime(rec.done_at)) + '</b> 완료 <button class="link-btn" type="button" data-act="undo" data-id="' + id + '">되돌리기</button></div>';
    } else {
      var ev = tk.evidence || {};
      if (hasCopy) {
        acts += '<button class="btn-fill" type="button" data-act="copy" data-id="' + id + '">' + esc((tk.action || {}).label || '복사') + '</button>';
        if (tk.link) acts += '<a class="btn-line" href="' + esc(tk.link) + '" target="_blank" rel="noopener">' + esc(ev.link_label || '링크 열기') + ' <span class="arr">↗</span></a>';
      } else if (tk.link && !hasLink) {
        acts += '<a class="btn-line" href="' + esc(tk.link) + '" target="_blank" rel="noopener">' + esc((tk.action || {}).label || '링크 열기') + ' <span class="arr">↗</span></a>';
      }
    }
    if (det || acts) html += '<div class="task-detail" id="det-' + id + '" hidden>' + det + (acts ? '<div class="acts">' + acts + '</div>' : '') + '</div>';
    html += '</article>';
    return html;
  }

  function cards(list, t, opts, startIdx) {
    startIdx = startIdx || 0;
    return '<div class="sec-list">' + list.map(function (tk, i) {
      var o = {}; if (opts) Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
      if (o.primaryFirst && i === startIdx) o.primary = true;
      return taskCard(tk, t, o);
    }).join('') + '</div>';
  }

  function secHead(code, label, n) {
    return '<h3 class="sec-head" data-sec="' + code + '"><span>' + esc(label) + '</span><b>' + n + '</b></h3>';
  }
  function secHeadToggle(code, label, n, act, open, controls) {
    return '<h3 class="sec-head" data-sec="' + code + '"><button type="button" data-act="' + act + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="' + controls + '"><span>' + esc(label) + '</span><b>' + n + '</b></button></h3>';
  }

  /* ── 주간 캘린더 스트립 A안 (평일/토/일·공휴일 색 · 오늘 네이비 채움 · 선택 2px 테두리 · 할 일 배지 · 날짜 클릭 = 그 날만 보기) ── */
  /* 2027년 관공서 공휴일 — 우주항공청 「2027년 월력요항」 (2026-06-29 발표). 요일 자리 라벨은 3자 이하로 줄임. 매년 월력요항으로 갱신. */
  var HOLIDAYS = {
    '2027-01-01': '신정',
    '2027-02-06': '설날', '2027-02-07': '설날', '2027-02-08': '설날', '2027-02-09': '대체',
    '2027-03-01': '삼일절',
    '2027-05-01': '노동절', '2027-05-03': '대체', '2027-05-05': '어린이', '2027-05-13': '부처님',
    '2027-06-06': '현충일',
    '2027-07-17': '제헌절', '2027-07-19': '대체',
    '2027-08-15': '광복절', '2027-08-16': '대체',
    '2027-09-14': '추석', '2027-09-15': '추석', '2027-09-16': '추석',
    '2027-10-03': '개천절', '2027-10-04': '대체', '2027-10-09': '한글날', '2027-10-11': '대체',
    '2027-12-25': '성탄절', '2027-12-27': '대체'
  };
  function weekDaysOf(t) {
    var mon = mondayOf(t), out = [];
    for (var i = 0; i < 7; i++) out.push(addDays(mon, i));
    return out;
  }
  function dueCountByDate(t) {
    var map = {};
    tasks.forEach(function (tk) {
      if (tk.kind !== 'task' || tk.cadence !== 'once' || !tk.due) return;
      if (isDone(tk, t)) return;
      map[tk.due] = (map[tk.due] || 0) + 1;
    });
    return map;
  }
  function lateBeforeWeek(t) {
    var mon = mondayOf(t), n = 0;
    tasks.forEach(function (tk) {
      if (tk.kind !== 'task' || tk.cadence !== 'once' || !tk.due) return;
      if (tk.due < mon && !isDone(tk, t)) n += 1;
    });
    return n;
  }
  function dayTitle(d) { return (+d.slice(5, 7)) + '월 ' + (+d.slice(8, 10)) + '일 ' + fmtWD(d) + '요일'; }
  function renderStrip() {
    var host = $('wkDays'); if (!host) return;
    var t = today(), dm = dueCountByDate(t);
    host.innerHTML = weekDaysOf(t).map(function (d) {
      var n = dm[d] || 0;
      var wd = dow(d), hname = HOLIDAYS[d] || '';
      var isToday = d === t, isSel = ui.day === d && !isToday;
      var red = !!hname || wd === 0;
      var cls = 'wk-day' + (isToday ? ' is-today' : '') + (isSel ? ' is-sel' : '') + (red ? ' is-red' : (wd === 6 ? ' is-sat' : ''));
      var top = isToday ? '오늘' : (hname || fmtWD(d));
      var numTxt = d.slice(8, 10) === '01' ? ((+d.slice(5, 7)) + '/1') : String(+d.slice(8, 10));
      var late = d < t;
      var badge = n ? (late ? '밀' + (n > 9 ? '9+' : n) : (n > 9 ? '9+' : String(n))) : '';
      var label = dayTitle(d) + (hname ? ', ' + hname : '') + (isToday ? ', 오늘' : '') +
        (n ? (late ? ', 밀린 할 일 ' + n + '건' : ', 할 일 ' + n + '건') : '') + (isSel ? ', 선택됨, 다시 누르면 해제' : '');
      return '<button type="button" class="' + cls + '" data-act="day" data-day="' + d + '"' +
        (isToday ? ' aria-current="date"' : '') + ' aria-pressed="' + (ui.day === d ? 'true' : 'false') + '" aria-label="' + esc(label) + '">' +
        '<span class="wk-w">' + esc(top) + '</span>' +
        '<span class="wk-n en">' + esc(numTxt) + '</span>' +
        '<span class="wk-b' + (n ? (late ? ' late' : ' due') : '') + '" aria-hidden="true">' + esc(badge) + '</span>' +
        '</button>';
    }).join('');
    var lateEl = $('wkLate');
    if (lateEl) {
      var ln = lateBeforeWeek(t);
      lateEl.hidden = !(ln > 0);
      lateEl.innerHTML = ln ? '지난주 이전 밀림 <b class="en">' + ln + '</b>' : '';
    }
  }
  function toggleDay(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return;
    if (ui.day === d) ui.day = null;
    else { ui.day = d; ui.tab = 'today'; }
    paintClock(); paintChrome(); renderView();
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  /* 선택한 날짜만 보기 — 그 날 마감(1회) · 그 날 반복 · 밀린 일 · 완료 */
  function renderDay(day) {
    var t = today();
    var pool = tasks.filter(function (x) { return x.kind === 'task'; });
    var due = [], repeat = [], late = [], done = [];
    pool.forEach(function (tk) {
      var dn = isDone(tk, t);
      if (tk.cadence !== 'once') { if (dn) done.push(tk); else repeat.push(tk); return; }
      if (!tk.due) { if (day === t) { if (dn) done.push(tk); else repeat.push(tk); } return; }
      if (tk.due === day) { if (dn) done.push(tk); else due.push(tk); return; }
      if (tk.due < day && !dn) late.push(tk);
    });
    due = byDuePriority(t, due); repeat = byDuePriority(t, repeat); late = sortP0(t, late); done = byDuePriority(t, done);
    var totalOpen = due.length + repeat.length + late.length;
    var html = '<div class="tab-head day-head"><h2>' + esc(dayTitle(day)) + '</h2><span class="c">' + totalOpen + '</span>' +
      '<button class="day-clear" type="button" data-act="day-clear">오늘로</button></div>';
    if (late.length) html += secHead('late', day > t ? '이전 마감' : '밀린 일', late.length) + cards(late, t, {});
    if (due.length) html += secHead('due', '그 날 마감', due.length) + cards(due, t, { primaryFirst: true });
    if (repeat.length) html += secHead('repeat', '반복', repeat.length) + cards(repeat, t, {});
    if (done.length) html += secHead('done', '완료', done.length) + cards(done, t, {});
    if (!totalOpen && !done.length) {
      html += '<div class="view-empty"><b>' + esc(dayTitle(day)) + '에는 마감이 없어요</b><span>다른 날짜를 누르거나 [오늘로] 돌아가세요.</span></div>';
    }
    return html;
  }

  /* ── 오늘 탭 ───────────────────────────────────────────────────────── */
  function renderToday() {
    if (ui.day) return renderDay(ui.day);
    var t = today(), sc = todayScope(t);
    var html = briefHtml(t);

    if (sc.p0.length) {
      html += secHead('p0', '지금', sc.p0.length) + cards(sc.p0, t, { primaryFirst: true });
    }
    if (sc.p1.length) {
      html += secHead('p1', '오늘 집중', sc.p1.length) + cards(sc.p1, t, {});
    }
    if (sc.p2.length || (ui.period === 'm' && sc.later.length)) {
      var showList = ui.period !== 'd' || ui.weekOpen;
      var wrapClass = ui.period === 'd' ? 'main-week' : 'main-inweek';
      if (sc.p2.length) {
        html += '<div class="' + wrapClass + '">' +
          secHeadToggle('p2', '이번 주', sc.p2.length, 'toggle-week', showList, 'sec-week') +
          '<div id="sec-week" class="sec-list"' + (showList ? '' : ' hidden') + '>' +
          sc.p2.map(function (tk) { return taskCard(tk, t, {}); }).join('') + '</div></div>';
      }
      if (ui.period === 'm' && sc.later.length) {
        html += '<div class="main-inmonth">' + secHead('later', '이번 달', sc.later.length) +
          '<div class="sec-list">' + sc.later.map(function (tk) { return taskCard(tk, t, {}); }).join('') + '</div></div>';
      }
    }
    if (sc.doneToday.length) {
      html += secHeadToggle('done', '완료', sc.doneToday.length, 'toggle-done', ui.doneOpen, 'sec-done') +
        '<div id="sec-done" class="sec-list"' + (ui.doneOpen ? '' : ' hidden') + '>' +
        sc.doneToday.map(function (tk) { return taskCard(tk, t, {}); }).join('') + '</div>';
    }
    if (!sc.p0.length && !sc.p1.length && !sc.p2.length && !sc.doneToday.length) {
      html += '<div class="view-empty"><b>오늘 할 일이 없습니다</b><span>주간 · 월간에서 다가오는 일을 볼 수 있어요.</span></div>';
    }
    return html;
  }

  /* ── 업무 · 콘텐츠 탭 ──────────────────────────────────────────────── */
  function renderDomain(dom) {
    var t = today(), wEnd = weekEndOf(t), mEnd = monthEndOf(t);
    var pool = tasks.filter(function (x) { return x.kind === 'task' && x.domain === dom; });
    var late = [], dueToday = [], thisWeek = [], thisMonth = [], doneNow = [];
    pool.forEach(function (tk) {
      if (isDone(tk, t)) { doneNow.push(tk); return; }
      if (isLate(tk, t)) { late.push(tk); return; }
      if (tk.cadence !== 'once' || !tk.due || tk.due === t) { dueToday.push(tk); return; }
      if (tk.due <= wEnd) { thisWeek.push(tk); return; }
      if (tk.due <= mEnd) thisMonth.push(tk);
    });
    late = sortP0(t, late); dueToday = byDuePriority(t, dueToday); thisWeek = byDuePriority(t, thisWeek); thisMonth = byDuePriority(t, thisMonth);

    var head = '';
    if (dom === 'work') {
      head += '<div class="work-head"><div class="wh-l"><b>업무</b><span class="c">' + (late.length + dueToday.length + thisWeek.length + thisMonth.length) + '</span></div>' +
        '<span class="wh-hint">회사 업무만 자동 집계 · 개인·채널 제외</span>' +
        '<button class="report-chip" type="button" data-act="report">회사 보고 복사</button></div>';
    } else {
      head += '<div class="tab-head"><h2>' + esc(TAB_LABEL[dom]) + '</h2><span class="c">' + (late.length + dueToday.length + thisWeek.length + thisMonth.length) + '</span></div>';
    }

    var html = head;
    var opts = { showDomain: false };
    if (ui.period === 'd') {
      if (late.length) html += secHead('late', '밀린 일', late.length) + cards(late, t, opts);
      if (dueToday.length) html += secHead('p1', '오늘', dueToday.length) + cards(dueToday, t, opts);
    } else if (ui.period === 'w') {
      if (late.length) html += secHead('late', '밀린 일', late.length) + cards(late, t, opts);
      if (dueToday.length) html += secHead('p1', '오늘', dueToday.length) + cards(dueToday, t, opts);
      if (thisWeek.length) html += secHead('p2', '이번 주', thisWeek.length) + cards(thisWeek, t, opts);
    } else {
      if (late.length) html += secHead('late', '밀린 일', late.length) + cards(late, t, opts);
      if (dueToday.length) html += secHead('p1', '오늘', dueToday.length) + cards(dueToday, t, opts);
      if (thisWeek.length) html += secHead('p2', '이번 주', thisWeek.length) + cards(thisWeek, t, opts);
      if (thisMonth.length) html += secHead('later', '이번 달', thisMonth.length) + cards(thisMonth, t, opts);
    }
    if (!late.length && !dueToday.length && !thisWeek.length && !thisMonth.length) {
      if (ui.period === 'd' && !dueToday.length) {
        html += '<div class="view-empty"><b>오늘 마감 업무가 없습니다</b><span>주간 · 월간에서 다가오는 일을 볼 수 있어요.</span></div>';
      } else if (ui.period !== 'd') {
        html += '<div class="view-empty"><b>이 기간에 할 일이 없습니다</b><span>다른 기간을 골라 보세요.</span></div>';
      }
    }
    if (doneNow.length) {
      html += secHeadToggle('done', '완료', doneNow.length, 'toggle-done', ui.doneOpen, 'sec-done') +
        '<div id="sec-done" class="sec-list"' + (ui.doneOpen ? '' : ' hidden') + '>' +
        doneNow.map(function (tk) { return taskCard(tk, t, opts); }).join('') + '</div>';
    }
    return html;
  }

  /* ── 프로젝트 ─────────────────────────────────────────────────────── */
  function renderProjects() {
    var list = tasks.filter(function (x) { return x.kind === 'project'; });
    var html = '<div class="tab-head"><h2>프로젝트</h2><span class="c">' + list.length + '</span></div>';
    html += '<div class="proj-grid">' + list.map(function (p) {
      var ev = p.evidence || {};
      var out = '<article class="proj" data-id="' + esc(p.id) + '">';
      out += '<span class="p-kicker">PROJECT</span><h3>' + esc(p.title) + '</h3>';
      if (ev.stage) out += '<div class="p-line"><span class="p-k">단계</span><span class="p-v">' + esc(ev.stage) + '</span></div>';
      if (ev.next) out += '<div class="p-line p-next"><span class="p-k">다음</span><span class="p-v"><i class="p-dot" aria-hidden="true"></i>' + esc(ev.next) + '</span></div>';
      if (ev.metrics && ev.metrics.length) {
        out += '<div class="p-metrics">' + ev.metrics.map(function (m) { return '<span class="p-metric"><span>' + esc(m.label) + '</span><b>' + esc(m.value) + '</b></span>'; }).join('') + '</div>';
      }
      if (p.guide) out += '<p class="guide">' + esc(p.guide) + '</p>';
      if (ev.links && ev.links.length) {
        out += '<div class="p-links">' + ev.links.map(function (l) { return '<a class="btn-line" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + ' <span class="arr">↗</span></a>'; }).join('') + '</div>';
      }
      return out + '</article>';
    }).join('') + '</div>';
    return html;
  }

  /* ── 제안 ─────────────────────────────────────────────────────────── */
  function renderProposals() {
    var pend = proposals.filter(function (p) { return p.status === 'pending'; });
    var rest = proposals.filter(function (p) { return p.status !== 'pending'; });
    var html = '<div class="tab-head"><h2>제안</h2><span class="c">' + pend.length + '</span></div>';
    html += '<div class="prop-list">' + pend.concat(rest).map(function (p) {
      var decided = p.status !== 'pending';
      var out = '<article class="prop' + (decided ? ' decided' : '') + '" data-id="' + esc(p.id) + '">';
      out += '<div class="prop-top">' + (p.ref ? '<span class="prop-ref">' + esc(p.ref) + '</span>' : '') + (p.area ? '<span class="prop-area">' + esc(p.area) + '</span>' : '');
      out += '<span class="status ' + esc(p.status) + '">' + esc(STATUS_LABEL[p.status] || p.status) + '</span></div>';
      out += '<h3>' + esc(p.title) + '</h3>';
      if (p.body) out += '<p class="prop-body">' + esc(p.body) + '</p>';
      if (p.benefit || p.cost) {
        out += '<dl class="kv">';
        if (p.benefit) out += '<div class="kv-row benefit"><dt>효과</dt><dd>' + esc(p.benefit) + '</dd></div>';
        if (p.cost) out += '<div class="kv-row"><dt>비용</dt><dd>' + esc(p.cost) + '</dd></div>';
        out += '</dl>';
      }
      var id = esc(p.id);
      if (!decided) {
        out += '<div class="acts"><button class="btn-fill" type="button" data-act="decide" data-decision="approved" data-id="' + id + '">승인</button>' +
          '<button class="btn-line" type="button" data-act="decide" data-decision="hold" data-id="' + id + '">보류</button>' +
          '<button class="btn-ghost-b" type="button" data-act="decide" data-decision="rejected" data-id="' + id + '">거절</button></div>';
      } else {
        out += '<div class="acts"><span class="done-line">' + (p.decided_at ? '<b>' + esc(fmtDateTime(p.decided_at)) + '</b> 결정' : '결정됨') +
          ' <button class="link-btn" type="button" data-act="decide" data-decision="pending" data-id="' + id + '">다시 검토</button></span></div>';
      }
      return out + '</article>';
    }).join('') + '</div>';
    if (!proposals.length) html += '<div class="view-empty"><b>제안이 없습니다</b><span>피클이 올린 개선 제안이 여기에 쌓입니다.</span></div>';
    return html;
  }

  /* ── SIDE (다가오는 일 · 결정 대기) ────────────────────────────────── */
  function upcomingList(t) {
    var start = addDays(t, 2), end = addDays(t, 7);
    return tasks.filter(function (x) { return x.kind === 'task' && !isDone(x, t) && x.cadence === 'once' && x.due && x.due >= start && x.due <= end; })
      .sort(function (a, b) { return String(a.due).localeCompare(String(b.due)) || (a.priority || 2) - (b.priority || 2) || (a.sort || 100) - (b.sort || 100); });
  }

  function paintSide() {
    var t = today();
    var cardUp = $('cardUp'), cardDec = $('cardDec'), note = $('localNote');
    if (!cardUp) return;
    var up = upcomingList(t);
    var upHtml = '<h2><span>다가오는 일</span><span class="c">' + up.length + '</span></h2>';
    if (up.length) {
      var shown = ui.upMore ? up : up.slice(0, 4);
      upHtml += '<div class="up">' + shown.map(function (tk) {
        return '<button class="up-row" type="button" data-act="goto-up" aria-label="' + esc(tk.title) + ' — 오늘 탭에서 보기"><span class="dt">D-' + diffDays(tk.due, t) + '</span><span class="tt">' + esc(tk.title) + '</span></button>';
      }).join('') + '</div>';
      if (up.length > 4) upHtml += '<button class="up-more" type="button" data-act="toggle-up">' + (ui.upMore ? '접기' : '더보기 ' + (up.length - 4)) + '</button>';
    } else {
      upHtml += '<p class="view-lead" style="margin:10px 0 2px">7일 안에 예정된 일이 없어요</p>';
    }
    cardUp.innerHTML = upHtml;

    var pend = proposals.filter(function (p) { return p.status === 'pending'; });
    var decHtml = '<h2><span>결정 대기</span><span class="c">' + pend.length + '</span></h2>';
    if (pend.length) {
      decHtml += '<div class="dec">' + pend.slice(0, 4).map(function (p) {
        return '<button class="dec-row" type="button" data-act="goto-proposal"><span class="dec-ref">' + esc(p.ref || p.id) + '</span><p>' + esc(p.title) + '</p></button>';
      }).join('') + '</div><button class="dec-btn" type="button" data-act="goto-proposal">검토하기</button>';
    } else {
      decHtml += '<p class="view-lead" style="margin:10px 0 2px">검토할 제안이 없어요</p>';
    }
    cardDec.innerHTML = decHtml;

    if (note) {
      var st = sync.state;
      var dot = st === 'synced' ? '' : ' off';
      var txt = st === 'synced' ? '서버에 저장됨' + (sync.lastSync ? ' · ' + kstHM(new Date(sync.lastSync)) : '')
        : st === 'syncing' ? '동기화 중…'
        : st === 'needs_sql' ? '서버 준비 전'
        : '오프라인 · 이 기기에 저장 중';
      note.innerHTML = '<span class="d' + dot + '" aria-hidden="true"></span>' + esc(txt) + ' · <button type="button" data-act="open-sheet">연결</button>';
    }
  }

  /* ── 동기화 시트 ──────────────────────────────────────────────────── */
  function openSheet() { sheetMsg = { text: '', cls: '' }; $('sheet').hidden = false; renderSheet(); }
  function closeSheet() { $('sheet').hidden = true; }

  function renderSheet() {
    var body = $('sheetBody'); if (!body || $('sheet').hidden) return;
    var html = '';
    if (isLoggedIn()) {
      var st = sync.state;
      var cls = st === 'synced' ? 'ok' : st === 'error' ? 'err' : 'warn';
      var label = st === 'synced' ? '동기화됨' : st === 'syncing' ? '동기화 중…' : st === 'needs_sql' ? '로그인됨 · 서버 테이블 준비 전' : st === 'error' ? '오프라인 · 동기화 오류' : '로그인됨';
      html += '<div class="sheet-state ' + cls + '"><span class="dot"></span><span>' + esc(label) + '</span></div>';
      if (st === 'needs_sql') {
        html += '<p style="margin-top:10px">로그인은 됐지만 <b>hub_*</b> 테이블이 아직 없습니다. Supabase SQL Editor에서 <b>001_hub_tables_rls.sql</b>을 한 번 실행해 주세요.</p>';
        html += '<div class="sheet-acts"><a class="btn-fill" href="https://supabase.com/dashboard/project/' + CFG.projectRef + '/sql/new" target="_blank" rel="noopener">SQL Editor 열기 ↗</a>' +
          '<a class="btn-line" href="' + CFG.sqlFile + '" target="_blank" rel="noopener">SQL 파일 보기</a>' +
          '<button class="btn-line" type="button" id="syncNow">다시 확인</button></div>';
      } else if (st === 'error') {
        html += '<p style="margin-top:10px">' + esc(sync.error || '동기화에 실패했어요.') + ' — 이 기기에 있는 마지막 내용을 그대로 보여 주고 있습니다.</p>';
        html += '<div class="sheet-acts"><button class="btn-fill" type="button" id="syncNow">다시 시도</button><button class="btn-line" type="button" id="signOut">로그아웃</button></div>';
      }
      if (st !== 'error') {
        html += '<div class="sheet-kv"><div><span>계정</span><b>' + esc(session.email || '로그인됨') + '</b></div>' +
          '<div><span>마지막 동기화</span><b>' + esc(sync.lastSync ? fmtDateTime(sync.lastSync) : '–') + '</b></div>' +
          '<div><span>불러온 항목</span><b>할 일 ' + tasks.filter(function (x) { return x.kind === 'task'; }).length + ' · 완료 ' + Object.keys(doneMap).length + ' · 제안 ' + proposals.length + '</b></div></div>';
      }
      if (st === 'needs_sql') html += '<div class="sheet-acts" style="margin-top:12px"><button class="btn-line" type="button" id="signOut">로그아웃</button></div>';
      else if (st !== 'error') html += '<div class="sheet-acts"><button class="btn-fill" type="button" id="syncNow">지금 동기화</button><button class="btn-line" type="button" id="signOut">로그아웃</button></div>';
      if (dock.privState === 'missing') html += '<p class="sheet-msg warn">회사 숏컷 4개는 아직 불러오지 못했어요 — Supabase SQL Editor에서 <b>hub_shortcuts</b> SQL을 한 번 실행해 주세요.</p>';
      else if (dock.privState === 'error') html += '<p class="sheet-msg err">회사 숏컷을 불러오지 못했어요. 잠시 후 다시 동기화해 주세요.</p>';
      html += '<p class="sheet-msg" id="sheetMsg"></p>';
      body.innerHTML = html;
    } else {
      body.innerHTML = '<div class="sheet-state"><span class="dot"></span><span>로그인이 필요합니다</span></div>';
    }
    var msg = $('sheetMsg');
    if (msg && sheetMsg && sheetMsg.text) { msg.textContent = sheetMsg.text; msg.className = 'sheet-msg ' + (sheetMsg.cls || ''); }
  }
  function setSheetMsg(text, cls) { sheetMsg = { text: text || '', cls: cls || '' }; var el = $('sheetMsg'); if (el) { el.textContent = sheetMsg.text; el.className = 'sheet-msg ' + sheetMsg.cls; } }

  /* ── 숏컷 독 A안 — 18px 브랜드 심볼 + 단색 네이비 글자 + ‘자주 쓰는 6’ 흰 패널 + 아코디언 4개 ── */
  var ACC_GROUPS = [
    { id: 'channel', label: '채널' }, { id: 'bps', label: 'BPS' },
    { id: 'tools', label: '도구·사업' }, { id: 'work', label: '보관' }
  ];
  /* 기본 고정 6 · 순서 (2027-01-02 사용자 확정 · 새 기기·로그아웃에서도 이 순서) — 저장된 hub.pins.v1 · 서버 hub_prefs 값이 있으면 그 값을 우선 사용한다 */
  var DEFAULT_PINS = ['blog-write', 'yt-bmw', 'ig-bmw', 'bps-desk', 'clipko', 'yt-abide'];
  var ICON_UID = 0;
  var ICONS = {
    bydcrm: '<rect width="18" height="18" rx="5" fill="#0A1628"/><circle cx="9" cy="6.6" r="2.35" fill="none" stroke="#fff" stroke-width="1.45"/><path d="M4.7 14.2c0-2.55 1.9-4.05 4.3-4.05s4.3 1.5 4.3 4.05" fill="none" stroke="#fff" stroke-width="1.45" stroke-linecap="round"/>',
    groupware: '<rect width="18" height="18" rx="5" fill="#2563EB"/><rect x="4.9" y="4.3" width="8.2" height="9.7" rx="1.1" fill="none" stroke="#fff" stroke-width="1.35"/><path d="M7.1 6.9h3.8M7.1 9.2h3.8M7.1 11.5h3.8" stroke="#fff" stroke-width="1.15" stroke-linecap="round"/>',
    sheets: '<rect x="2.3" y="0.9" width="13.4" height="16.2" rx="2.4" fill="#0F9D58"/><path d="M5.4 4.7h7.2v8.7H5.4z" fill="none" stroke="#fff" stroke-width="1.25" stroke-linejoin="round"/><path d="M5.4 7.6h7.2M5.4 10.5h7.2M9 4.7v8.7" stroke="#fff" stroke-width="1.15"/>',
    autocrm: '<rect width="18" height="18" rx="5" fill="#B45309"/><path d="M4.1 10.3 5.2 8.2c.3-.6.85-.95 1.55-.95h4.5c.7 0 1.25.35 1.55.95l1.1 2.1" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><rect x="4" y="9.9" width="10" height="2.9" rx="1.2" fill="#fff"/><circle cx="6.4" cy="12.9" r="1.25" fill="#fff"/><circle cx="11.6" cy="12.9" r="1.25" fill="#fff"/>',
    blog: '<rect width="18" height="18" rx="5" fill="#03C75A"/><text x="9" y="13.35" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="800" font-size="13.2" fill="#fff">b</text>',
    yt: '<rect x="0" y="2.5" width="18" height="13" rx="3.5" fill="#FF0000"/><path d="M7.25 5.95 12.1 9l-4.85 3.05z" fill="#fff"/>',
    ig: function (uid) {
      return '<defs><linearGradient id="igg' + uid + '" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#F58529"/><stop offset=".55" stop-color="#DD2A7B"/><stop offset="1" stop-color="#8134AF"/></linearGradient></defs>' +
        '<rect width="18" height="18" rx="5" fill="url(#igg' + uid + ')"/><rect x="4.05" y="4.05" width="9.9" height="9.9" rx="2.9" fill="none" stroke="#fff" stroke-width="1.45"/><circle cx="9" cy="9" r="2.3" fill="none" stroke="#fff" stroke-width="1.45"/><circle cx="12.65" cy="5.4" r=".9" fill="#fff"/>';
    },
    bps: '<rect width="18" height="18" rx="5" fill="#1F4A8A"/><text x="8.35" y="11.45" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="800" font-size="6.05" letter-spacing="-.1" fill="#fff">BPS</text><circle cx="15.05" cy="11.35" r="1" fill="#FF542E"/>',
    ops: '<rect width="18" height="18" rx="5" fill="#0A1628"/><text x="8.35" y="11.45" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="800" font-size="6.05" letter-spacing="-.1" fill="#fff">OPS</text><circle cx="15.05" cy="11.35" r="1" fill="#FF542E"/>',
    'new': '<rect width="18" height="18" rx="5" fill="#124E3B"/><text x="8.35" y="11.45" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="800" font-size="6.05" letter-spacing="-.1" fill="#fff">NEW</text><circle cx="15.05" cy="11.35" r="1" fill="#FF542E"/>',
    sd: '<rect width="18" height="18" rx="5" fill="#3A414A"/><text x="8.45" y="11.75" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="800" font-size="7.1" letter-spacing="-.15" fill="#fff">SD</text><circle cx="13.7" cy="11.65" r="1" fill="#FF542E"/>',
    suno: '<rect width="18" height="18" rx="5" fill="#0B0B0E"/><text x="9" y="10.75" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="800" font-size="5.5" letter-spacing="-.2" fill="#fff">suno</text>',
    eleven: '<rect width="18" height="18" rx="5" fill="#0E0E10"/><rect x="5.1" y="4.3" width="2.7" height="9.4" rx=".8" fill="#fff"/><rect x="10.2" y="4.3" width="2.7" height="9.4" rx=".8" fill="#fff"/>',
    anthropic: '<rect width="18" height="18" rx="5" fill="#D97757"/><text x="9" y="13.05" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="800" font-size="11.6" fill="#fff">A</text>',
    supabase: '<rect width="18" height="18" rx="5" fill="#121212"/><path d="M10.15 2.2 4.45 10.05h4.15l-.8 5.7 6.0-7.9H9.35z" fill="#3ECF8E"/>',
    github: '<rect width="18" height="18" rx="5" fill="#171717"/><path transform="translate(2.4,2.4) scale(.825)" fill="#fff" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>',
    kmong: '<rect width="18" height="18" rx="5" fill="#FF5A00"/><text x="9" y="13.2" text-anchor="middle" font-family="Pretendard, sans-serif" font-weight="800" font-size="12.4" fill="#fff">k</text>',
    objist: '<rect width="18" height="18" rx="5" fill="#0E0F11"/><path d="M9 3.7 14.1 6.4v5.5L9 14.5 3.9 11.9V6.4z" fill="none" stroke="#fff" stroke-width="1.25" stroke-linejoin="round"/><path d="M3.9 6.4 9 9.1l5.1-2.7M9 9.1v5.4" stroke="#fff" stroke-width="1.2" stroke-linejoin="round" fill="none"/><circle cx="13.9" cy="4.1" r="1.2" fill="#FF4D00"/>',
    worship: '<rect width="18" height="18" rx="5" fill="#124E3B"/><circle cx="7.9" cy="11.6" r="2.05" fill="#fff"/><path d="M9.95 11.6V4.3" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/><path d="M9.95 4.3c1.9.3 3 1.5 3 3.3" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round"/>',
    clipko: '<rect width="18" height="18" rx="5" fill="#FF542E"/><circle cx="9" cy="9" r="4.55" fill="none" stroke="#fff" stroke-width="1.5"/><path d="M7.75 6.55 11.6 9l-3.85 2.45z" fill="#fff"/>',
    google: '<g transform="scale(.375)"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></g>'
  };
  var ID_ICON = {
    'blog-write': 'blog', 'bps-desk': 'bps', 'bps-exec': 'ops', 'bps-new': 'new', 'songdo-exec': 'sd',
    'byd-crm': 'bydcrm', 'groupware': 'groupware', 'songdo-shift': 'sheets', 'autocrm': 'autocrm'
  };
  function iconKey(s) {
    if (s && s.ikey && ICONS[s.ikey]) return s.ikey;
    if (s && ID_ICON[s.id]) return ID_ICON[s.id];
    var id = String((s && s.id) || '');
    if (id.indexOf('yt-') === 0) return 'yt';
    if (id.indexOf('ig-') === 0) return 'ig';
    return '';
  }
  function iconSvg(key) {
    var v = ICONS[key]; if (!v) return '';
    ICON_UID += 1;
    var body = typeof v === 'function' ? v(String(ICON_UID)) : v;
    return '<svg class="ic-svg" width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + body + '</svg>';
  }
  function iconHtml(s) {
    var svg = iconSvg(iconKey(s));
    if (svg) return svg;
    return '<span class="ic-fb" aria-hidden="true">' + esc(String((s && (s.icon || s.label)) || '·').slice(0, 1)) + '</span>';
  }
  function rowToShortcut(r) {
    return {
      id: String(r.id), label: String(r.label || ''), group: r.grp || 'work', href: String(r.href || ''),
      studioUrl: String(r.studio_url || ''),
      icon: r.icon || '·', pinned: !!r.pinned, order: Number(r.sort_order || 100), badge: r.badge || null
    };
  }
  function loadShortcuts() {
    var pub = fetch(CFG.shortcuts, { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : { shortcuts: [] }; })
      .then(function (d) { return (d && d.shortcuts) || []; })
      .catch(function () { return []; });
    var priv = (isLoggedIn() && isOwnerSession(session))
      ? api(CFG.shortcutsRest)
          .then(function (rows) { dock.privState = 'ok'; return (rows || []).map(rowToShortcut); })
          .catch(function (err) { dock.privState = isMissingTable(err) ? 'missing' : 'error'; return []; })
      : Promise.resolve([]);
    return Promise.all([pub, priv]).then(function (parts) {
      var seen = {};
      dock.all = parts[0].concat(parts[1]).filter(function (s) {
        if (!s || !s.id || !s.href || s.href.indexOf('__') === 0) return false;
        if (seen[s.id]) return false;
        seen[s.id] = true;
        return true;
      }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      dock.loaded = dock.all.length > 0;
      var savedPins = lsGet(LS.pins, null);
      dock.pinIds = Array.isArray(savedPins) ? savedPins.slice(0, 6) : null;
      var sg = lsGet(LS.dockGroup, null); if (GROUP_IDS.indexOf(sg) >= 0) dock.group = sg;
      var so = lsGet(LS.dockOpen, null); if (typeof so === 'boolean') setDockOpen(so);
      renderDock();
      if ($('sheet') && !$('sheet').hidden) renderSheet();
    });
  }

  function dockPins() {
    if (!dock.all.length) return [];
    if (Array.isArray(dock.pinIds)) {
      return dock.pinIds.map(function (id) { return dock.all.filter(function (s) { return s.id === id; })[0]; }).filter(Boolean).slice(0, 6);
    }
    var now = DEFAULT_PINS.map(function (id) { return dock.all.filter(function (s) { return s.id === id; })[0]; }).filter(Boolean).slice(0, 6);
    if (now.length) return now;
    return dock.all.filter(function (s) { return s.pinned; }).slice(0, 6);
  }

  function blogDue(t) {
    return tasks.some(function (tk) {
      return tk.kind === 'task' && tk.domain === 'content' && !isDone(tk, t) && /블로그/.test(tk.title || '') && (levelOf(tk, t) === 'p0' || levelOf(tk, t) === 'p1');
    });
  }

  /* ── 숏컷 이름 커스텀 (hub.shortcutLabels.v1 · 기기 캐시 + 로그인 시 Supabase hub_prefs 와 동기화 · shortcuts.json 의 기본 이름도 동일) ── */
  var SHORTCUT_LABEL_DEFAULT = {
    'blog-write': 'Naver Blog', 'yt-bmw': 'BMW.MINI', 'ig-bmw': 'BMW.MINI', 'bps-desk': '인천 BPS',
    'clipko': 'Clipko', 'yt-abide': 'abidehour(asmr)', 'yt-softhour': 'softhour', 'yt-lifehour': 'lifehour',
    'yt-danilj': 'Danilj.studio', 'ig-softhour': 'softhourfm', 'ig-lifehour': 'lifehour.mag'
  };
  var ICON_PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>';
  function shortcutLabels() {
    var o = lsGet(LS.labels, null);
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    var out = {};
    Object.keys(o).forEach(function (k) { var v = o[k]; if (typeof v === 'string' && v.trim()) out[k] = v.trim().replace(/\s+/g, ' ').slice(0, 24); });
    return out;
  }
  function shortcutBaseLabel(s) {
    if (s && SHORTCUT_LABEL_DEFAULT[s.id]) return SHORTCUT_LABEL_DEFAULT[s.id];
    return (s && s.label) || '';
  }
  function shortLabel(s) {
    var o = (dock && dock.labels) || {};
    var c = s && s.id ? o[s.id] : '';
    if (typeof c === 'string' && c.trim()) return c.trim();
    return shortcutBaseLabel(s);
  }
  function isCustomLabel(s) { return !!(s && s.id && dock.labels && typeof dock.labels[s.id] === 'string' && dock.labels[s.id].trim()); }
  function setShortcutLabel(id, value) {
    if (!id) return '';
    var all = shortcutLabels();
    var raw = String(value == null ? '' : value).trim().replace(/\s+/g, ' ').slice(0, 24);
    var s = dock.all.filter(function (x) { return x.id === id; })[0];
    var base = s ? shortcutBaseLabel(s) : '';
    if (!raw || raw === base) delete all[id]; else all[id] = raw;
    lsSet(LS.labels, Object.keys(all).length ? all : null);
    dock.labels = all;
    prefsPush('shortcutLabels');
    return (raw && raw !== base) ? raw : '';
  }

  /* ── 숏컷 개인 설정 Supabase 동기화 (v4.3 · dj17 · public.hub_prefs · 소유자 RLS) ──
     · 'pins' ↔ hub.pins.v1 (고정 6 · 순서) / 'shortcutLabels' ↔ hub.shortcutLabels.v1 (바꾼 이름만)
     · 로그인하면 불러와 이 기기 캐시 위에 덮어쓰고(서버 우선), 바꾸는 즉시 로컬 저장 → 서버 upsert.
     · 비로그인·오프라인·실패는 이 기기 저장으로 조용히 폴백하고 pending 을 기억해 두었다가 다음에 올립니다. */
  var PREF_KEYS = ['pins', 'shortcutLabels'];
  function prefCleanPins(v) {
    if (!Array.isArray(v)) return null;
    var out = [], seen = {};
    v.forEach(function (id) {
      id = String(id == null ? '' : id);
      if (id && !seen[id] && out.length < 6) { seen[id] = true; out.push(id); }
    });
    return out.length ? out : null;
  }
  function prefCleanLabels(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    var out = {};
    Object.keys(v).forEach(function (k) {
      var s = v[k];
      if (typeof s === 'string' && s.trim()) out[k] = s.trim().replace(/\s+/g, ' ').slice(0, 24);
    });
    return out;
  }
  function prefLocalValue(key) {
    if (key === 'pins') {
      var p = Array.isArray(dock.pinIds) ? dock.pinIds : lsGet(LS.pins, null);
      return prefCleanPins(p) || DEFAULT_PINS.slice();
    }
    if (key === 'shortcutLabels') {
      var all = shortcutLabels(), out = {};
      Object.keys(all).forEach(function (id) {
        var s = dock.all.filter(function (x) { return x.id === id; })[0];
        if (s && all[id] === shortcutBaseLabel(s)) return; /* 기본 이름과 같으면 저장하지 않음 */
        out[id] = all[id];
      });
      return out;
    }
    return null;
  }
  function prefsApply(key, value) {
    if (key === 'pins') {
      var pins = prefCleanPins(value); if (!pins) return false;
      dock.pinIds = pins;
      lsSet(LS.pins, pins);
      return true;
    }
    if (key === 'shortcutLabels') {
      var labels = prefCleanLabels(value); if (!labels) return false;
      lsSet(LS.labels, Object.keys(labels).length ? labels : null);
      dock.labels = labels;
      return true;
    }
    return false;
  }
  function prefsMarkPending() { lsSet(LS.prefsPending, Object.keys(prefsPending).length ? prefsPending : null); }
  function prefsFetch() {
    if (!isLoggedIn()) { prefsState.mode = 'local'; return Promise.resolve(false); }
    if (prefsState.fetching) return Promise.resolve(false);
    prefsState.fetching = true;
    return api(CFG.prefsRest + '?select=pref_key,value,updated_at')
      .then(function (rows) {
        prefsState.fetching = false;
        prefsState.mode = 'cloud';
        var changed = false;
        (Array.isArray(rows) ? rows : []).forEach(function (r) {
          if (!r || PREF_KEYS.indexOf(r.pref_key) < 0) return;
          if (prefsPending[r.pref_key]) return; /* 이 기기에 아직 안 올라간 변경이 우선 */
          if (prefsApply(r.pref_key, r.value)) changed = true;
        });
        if (changed && dock.all.length) {
          renderDock();
          if ($('dockSheet') && $('dockSheet').open) renderSheetDock();
        }
        prefsFlush();
        return true;
      })
      .catch(function () { prefsState.fetching = false; prefsState.mode = 'local'; return false; });
  }
  function prefsPush(key) {
    if (PREF_KEYS.indexOf(key) < 0) return Promise.resolve(false);
    prefsPending[key] = true; prefsMarkPending();
    if (!isLoggedIn()) { prefsState.mode = 'local'; return Promise.resolve(false); }
    return api(CFG.prefsRest + '?on_conflict=pref_key', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: { pref_key: key, value: prefLocalValue(key) }
    }).then(function () {
      delete prefsPending[key]; prefsMarkPending();
      prefsState.mode = 'cloud';
      return true;
    }).catch(function () { prefsState.mode = 'local'; return false; });
  }
  function prefsFlush() {
    if (!isLoggedIn()) return;
    PREF_KEYS.forEach(function (key) { if (prefsPending[key]) prefsPush(key); });
  }

  function chipHtml(s, withDot) {
    var dot = withDot ? '<b class="chip-dot" aria-hidden="true"></b>' : '';
    var lab = shortLabel(s);
    return '<a class="chip" href="' + esc(s.href) + '" target="_blank" rel="noopener" aria-label="' + esc(lab) + ', 새 탭에서 열림">' +
      '<span class="chip-face"><span class="chip-ic">' + iconHtml(s) + '</span><span class="chip-label">' + esc(lab) + '</span>' + dot + '</span></a>';
  }

  /* 유튜브 숏컷 보조 버튼 — 행(공개 채널)과 별개로 YouTube Studio 1탭 (우측 컴팩트 pill · stopPropagation) */
  function studioChipHtml(s) {
    if (!s || !s.studioUrl) return '';
    var lab = shortLabel(s);
    return '<a class="yt-studio" href="' + esc(s.studioUrl) + '" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" aria-label="' + esc(lab) + ' YouTube Studio 열기" title="YouTube Studio">Studio</a>';
  }

  function rowHtml(s, withDot) {
    var dot = withDot ? '<b class="f-dot" aria-hidden="true"></b>' : '';
    var lab = shortLabel(s);
    var sid = esc((s && s.id) || '');
    var row = '<a class="f-row" data-sid="' + sid + '" draggable="false" href="' + esc(s.href) + '" target="_blank" rel="noopener" aria-label="' + esc(lab) + ', 새 탭에서 열림">' +
      '<span class="f-ic">' + iconHtml(s) + '</span><span class="f-lab">' + esc(lab) + '</span>' + dot + '</a>';
    if (!s || !s.studioUrl) return row;
    return '<div class="f-item has-studio" data-sid="' + sid + '">' + row + studioChipHtml(s) + '</div>';
  }

  function accItems(group) {
    var pins = dockPins().map(function (s) { return s.id; });
    return dock.all.filter(function (s) { return s.group === group && pins.indexOf(s.id) < 0; });
  }

  function renderAccs(t) {
    var host = $('dockAccs'); if (!host) return;
    host.innerHTML = ACC_GROUPS.map(function (a) {
      var items = accItems(a.id);
      var open = dock.acc === a.id;
      var body = '';
      if (open) {
        body = '<div class="acc-body" id="acc-' + a.id + '">' +
          (items.length ? items.map(function (s) { return rowHtml(s, s.badge === 'blog' && blogDue(t)); }).join('') : '<p class="acc-empty">이 그룹의 숏컷은 모두 위에 고정돼 있어요</p>') +
          '</div>';
      }
      return '<div class="acc' + (open ? ' open' : '') + '">' +
        '<button type="button" class="acc-h" data-act="acc" data-acc="' + a.id + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="acc-' + a.id + '">' +
        '<span class="acc-name">' + esc(a.label) + '</span><em class="acc-n">' + items.length + '</em>' +
        '<i class="acc-car" aria-hidden="true">' + (open ? '▾' : '▸') + '</i></button>' + body + '</div>';
    }).join('');
  }

  function renderDock() {
    if (!$('dockNavPins')) return;
    var t = today(), dotOn = blogDue(t);
    var pins = dockPins();
    $('dockNavPins').innerHTML = pins.length ? pins.map(function (s) { return rowHtml(s, s.badge === 'blog' && dotOn); }).join('')
      : '<p class="acc-empty">고정한 숏컷이 없어요 — 편집에서 골라 주세요</p>';
    if ($('dockCount')) $('dockCount').textContent = String(pins.length);
    if ($('dockBarScroll')) $('dockBarScroll').innerHTML = pins.map(function (s) { return chipHtml(s, s.badge === 'blog' && dotOn); }).join('');
    renderAccs(t);
    if ($('dockSheet') && $('dockSheet').open) renderSheetDock();
  }

  function setDockOpen(open) {
    dock.open = !!open;
    var body = $('dockBody'), btn = $('dockToggle');
    if (body) body.hidden = !open;
    if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    lsSet(LS.dockOpen, open);
  }

  function renderSheetDock() {
    var g = dock.sheetGroup || 'channel';
    Array.prototype.forEach.call(document.querySelectorAll('[data-sheet-group]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-sheet-group') === g ? 'true' : 'false');
    });
    var pins = dockPins().map(function (s) { return s.id; });
    var items = dock.all.filter(function (s) { return s.group === g; });
    var t = today();
    var list = items.map(function (s) {
      var isPin = pins.indexOf(s.id) >= 0;
      var lab = shortLabel(s);
      if (dock.renaming === s.id) {
        var base = shortcutBaseLabel(s);
        return '<li class="renaming"><form class="srn-form" data-rename-form="' + esc(s.id) + '" novalidate>' +
          '<div class="srn-cell"><input id="sheetRenameInput" type="text" maxlength="24" autocomplete="off" spellcheck="false" value="' + esc(lab) + '" placeholder="' + esc(base) + '" aria-label="숏컷 이름 — 비우면 기본 이름">' +
          '<span class="srn-def">기본 이름: ' + esc(base) + ' · 비우고 저장하면 복원</span></div>' +
          '<button type="submit" data-rename-save>저장</button>' +
          '<button type="button" data-rename-cancel>취소</button></form></li>';
      }
      return '<li' + (s.studioUrl ? ' class="has-studio"' : '') + '>' + chipHtml(s, s.badge === 'blog' && blogDue(t)) + studioChipHtml(s) +
        '<button type="button" class="' + (isCustomLabel(s) ? 'is-custom' : '') + '" data-rename="' + esc(s.id) + '" aria-label="' + esc(lab) + ' 이름 수정" title="이름 수정">' + ICON_PENCIL + '</button>' +
        '<button type="button" data-pin="' + esc(s.id) + '" aria-pressed="' + (isPin ? 'true' : 'false') + '" aria-label="' + esc(lab) + (isPin ? ' 고정 해제' : ' 고정') + '">' + (isPin ? '고정됨' : '고정') + '</button></li>';
    }).join('');
    if ($('sheetList')) $('sheetList').innerHTML = list || '<li class="empty"><span class="view-lead">이 그룹에 숏컷이 없습니다</span></li>';
    if ($('dsPinCount')) $('dsPinCount').textContent = String(dockPins().length);
    if (dock.renaming) { var rin = $('sheetRenameInput'); if (rin) { try { rin.focus(); rin.select(); } catch (e) {} } }
  }

  function openDockSheet(edit) {
    var d = $('dockSheet'); if (!d) return;
    if (!dock.sheetGroup || GROUP_IDS.indexOf(dock.sheetGroup) < 0) dock.sheetGroup = dock.group;
    renderSheetDock();
    if (!d.open) d.showModal();
  }

  function togglePin(id) {
    var pins = dockPins().map(function (s) { return s.id; });
    var i = pins.indexOf(id);
    if (i >= 0) pins.splice(i, 1);
    else {
      if (pins.length >= 6) { toast('고정은 6개까지 — 하나를 먼저 해제해 주세요'); return; }
      pins.push(id);
    }
    dock.pinIds = pins;
    lsSet(LS.pins, pins);
    prefsPush('pins');
    renderDock();
    if ($('dockSheet') && $('dockSheet').open) renderSheetDock();
  }

  /* ── 좌측 숏컷 고정 순서 — 포인터 드래그 재정렬 (v3.7 · dj11 · hub.pins.v1 그대로 저장 · 이름·핀 유지) ── */
  var pinDrag = { id: '', el: null, pid: null, x0: 0, y0: 0, active: false, slot: -1, from: -1, others: null, rects: null, panelRect: null, line: null, justDragged: false, mouse: false };

  function pinEls() {
    var host = $('dockNavPins'); if (!host) return [];
    return Array.prototype.slice.call(host.children).filter(function (el) { return el.hasAttribute && el.hasAttribute('data-sid'); });
  }
  function pinItemOf(node) {
    var row = node && node.closest ? node.closest('.f-row') : null;
    if (!row) return null;
    var host = $('dockNavPins');
    var el = (row.parentNode && row.parentNode.classList && row.parentNode.classList.contains('f-item')) ? row.parentNode : row;
    return (el && el.parentNode === host) ? { el: el, row: row } : null;
  }
  function movePinId(id, toIndex) {
    var ids = dockPins().map(function (s) { return s.id; });
    var from = ids.indexOf(id);
    if (from < 0) return false;
    ids.splice(from, 1);
    toIndex = Math.max(0, Math.min(ids.length, toIndex));
    ids.splice(toIndex, 0, id);
    dock.pinIds = ids.slice(0, 6);
    lsSet(LS.pins, dock.pinIds);
    prefsPush('pins');
    renderDock();
    return true;
  }

  function initPinReorder() {
    var host = $('dockNavPins'); if (!host) return;

    function clearDrag() {
      if (pinDrag.el) pinDrag.el.classList.remove('is-dragging');
      document.body.classList.remove('pin-reordering');
      host.classList.remove('is-reordering');
      if (pinDrag.line) pinDrag.line.style.display = 'none';
    }
    function resetDrag() {
      clearDrag();
      pinDrag.id = ''; pinDrag.el = null; pinDrag.pid = null; pinDrag.active = false; pinDrag.slot = -1; pinDrag.from = -1; pinDrag.others = null; pinDrag.rects = null; pinDrag.panelRect = null;
    }
    function ensureLine() {
      if (pinDrag.line && pinDrag.line.parentNode === host) return pinDrag.line;
      var l = document.createElement('div');
      l.className = 'f-drop-line'; l.setAttribute('aria-hidden', 'true');
      host.appendChild(l); pinDrag.line = l; return l;
    }

    host.addEventListener('dragstart', function (ev) { ev.preventDefault(); });

    host.addEventListener('pointerdown', function (ev) {
      pinDrag.mouse = true;
      if (ev.pointerType === 'touch' || ev.button !== 0 || pinDrag.id) return;
      if (ev.target.closest && ev.target.closest('.yt-studio')) return; /* Studio 칩에서 시작한 드래그는 무시 */
      var hit = pinItemOf(ev.target); if (!hit) return;
      pinDrag.id = hit.el.getAttribute('data-sid');
      pinDrag.el = hit.el;
      pinDrag.pid = ev.pointerId;
      pinDrag.x0 = ev.clientX; pinDrag.y0 = ev.clientY;
      pinDrag.active = false; pinDrag.slot = -1;
      pinDrag.from = pinEls().indexOf(hit.el);
    });

    document.addEventListener('pointermove', function (ev) {
      if (!pinDrag.id || ev.pointerId !== pinDrag.pid) return;
      var dy = ev.clientY - pinDrag.y0, dx = ev.clientX - pinDrag.x0;
      if (!pinDrag.active) {
        if (Math.abs(dy) < 5 && Math.abs(dx) < 5) return;
        if (Math.abs(dx) > Math.abs(dy)) { resetDrag(); return; }
        pinDrag.active = true;
        pinDrag.el.classList.add('is-dragging');
        host.classList.add('is-reordering');
        document.body.classList.add('pin-reordering');
        pinDrag.others = pinEls().filter(function (e) { return e !== pinDrag.el; });
        pinDrag.rects = pinDrag.others.map(function (e) { return e.getBoundingClientRect(); });
        pinDrag.panelRect = host.getBoundingClientRect();
        ensureLine();
      }
      ev.preventDefault();
      var y = ev.clientY, slot = pinDrag.others.length;
      for (var i = 0; i < pinDrag.others.length; i++) {
        var r = pinDrag.rects[i];
        if (y < r.top + r.height / 2) { slot = i; break; }
      }
      pinDrag.slot = slot;
      if (slot === pinDrag.from) { pinDrag.line.style.display = 'none'; return; }
      var top;
      if (slot < pinDrag.others.length) top = pinDrag.rects[slot].top - pinDrag.panelRect.top - 1;
      else { var last = pinDrag.rects[pinDrag.others.length - 1]; top = last.bottom - pinDrag.panelRect.top - 1; }
      pinDrag.line.style.top = Math.round(top) + 'px';
      pinDrag.line.style.display = 'block';
    }, { passive: false });

    document.addEventListener('pointerup', function (ev) {
      if (!pinDrag.id || ev.pointerId !== pinDrag.pid) return;
      if (pinDrag.active) {
        ev.preventDefault();
        var id = pinDrag.id, slot = pinDrag.slot, from = pinDrag.from;
        pinDrag.justDragged = true;
        setTimeout(function () { pinDrag.justDragged = false; }, 350);
        resetDrag();
        if (slot >= 0 && slot !== from && movePinId(id, slot)) toast('순서를 바꿨어요');
      } else resetDrag();
    });
    document.addEventListener('pointercancel', function (ev) { if (pinDrag.id && ev.pointerId === pinDrag.pid) resetDrag(); });

    /* 드래그 직후의 click 은 링크 열림을 막고, 일반 마우스 클릭 뒤에는 포커스 링이 남지 않게 blur */
    host.addEventListener('click', function (ev) {
      if (pinDrag.justDragged) { pinDrag.justDragged = false; ev.preventDefault(); ev.stopPropagation(); return; }
      var row = ev.target.closest ? ev.target.closest('.f-row') : null;
      if (row && pinDrag.mouse) setTimeout(function () { try { row.blur(); } catch (e) {} }, 0);
    }, true);

    /* 키보드: 행에 포커스한 채 ↑/↓ 로 한 칸씩 이동 */
    host.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
      var hit = pinItemOf(ev.target); if (!hit) return;
      var id = hit.el.getAttribute('data-sid'), ids = dockPins().map(function (s) { return s.id; });
      var i = ids.indexOf(id); if (i < 0) return;
      var j = ev.key === 'ArrowUp' ? i - 1 : i + 1;
      if (j < 0 || j >= ids.length) return;
      ev.preventDefault();
      movePinId(id, j);
      var nxt = pinItemOf(host.querySelector('[data-sid="' + id + '"]'));
      if (nxt && nxt.row) { try { nxt.row.focus(); } catch (e) {} }
      toast('순서를 바꿨어요');
    });
  }

  /* ── 회사 보고 (KPI 8칸 · 문구 복사 + 1080×1350 리포트 이미지 · localStorage 자동 저장) ── */
  var REPORT_KPI = [
    { key: 'delivered', label: '출고', unit: '대', ph: '예: G60 520i 외 2건' },
    { key: 'purchased', label: '매입', unit: '대', ph: '예: 당근·엔카 매입 2대' },
    { key: 'contracted', label: '계약', unit: '대', ph: '예: iX1 신규 2 · 재계약 1' },
    { key: 'cancelled', label: '해약', unit: '대', ph: '예: 썬팅 취소 1건' },
    { key: 'prospects', label: '가망고객', unit: '명', ph: '예: 이번 주 시승 예정 3명' },
    { key: 'consulting', label: '상담중', unit: '명', ph: '예: 520i 금융 조건 조율중' },
    { key: 'ads', label: '광고', unit: '건', ph: '예: 당근·엔카 문의 12건' },
    { key: 'stock', label: '재고', unit: '대', ph: '예: 전시장 8대' }
  ];
  var REPORT_KPI_KEYS = REPORT_KPI.map(function (c) { return c.key; });
  var REPORT_NOTE_MAX = 30, REPORT_MEMO_MAX = 120;

  function reportMonth(t) { return t.slice(0, 7); }
  function newFigures() { var o = {}; REPORT_KPI_KEYS.forEach(function (k) { o[k] = 0; }); return o; }
  function newNotes() { var o = {}; REPORT_KPI_KEYS.forEach(function (k) { o[k] = ''; }); return o; }
  function cleanLine(s, max) { return String(s == null ? '' : s).replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, max || REPORT_NOTE_MAX); }
  function cleanMemo(s) { return String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ {2,}/g, ' ').replace(/\n{2,}/g, '\n').trim().slice(0, REPORT_MEMO_MAX); }
  function newReport(period) {
    return { v: 2, period: period, scope: 'solo', unit: '대', figures: newFigures(), notes: newNotes(), memo: '', asOf: '', members: [], updatedAt: null };
  }
  function reportClampDate(d, period) {
    d = String(d || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d.slice(0, 7) !== period) return '';
    if (d < period + '-01') return period + '-01';
    var t = today();
    return d > t ? t : d;
  }
  function numOr0(v) { var n = Number(v); return isFinite(n) && n > 0 ? Math.floor(n) : 0; }
  function loadReport() {
    var r = lsGet(LS.report, null);
    var cur = reportMonth(today());
    if (!r || typeof r !== 'object' || !r.figures) return newReport(cur);
    /* 단일 객체 구조 정규화 — 팀장 모드 확장: scope:'team' + members[].figures 합산 */
    var out = newReport(r.period || cur);
    out.scope = r.scope === 'team' ? 'team' : 'solo';
    out.unit = r.unit || '대';
    out.members = Array.isArray(r.members) ? r.members : [];
    out.updatedAt = r.updatedAt || null;
    Object.keys(out.figures).forEach(function (k) { out.figures[k] = numOr0(r.figures[k]); });
    Object.keys(out.notes).forEach(function (k) { out.notes[k] = cleanLine(r.notes && r.notes[k], REPORT_NOTE_MAX); });
    out.memo = cleanMemo(r.memo || '');
    if (out.period !== cur) {
      out.period = cur; out.figures = newFigures(); out.notes = newNotes(); out.memo = '';
      out.updatedAt = new Date().toISOString();
    }
    out.asOf = reportClampDate(r.asOf, out.period) || today();
    return out;
  }
  function reportDate() { return (report && report.asOf) ? report.asOf : today(); }
  function reportTotals(r) {
    /* 팀장 모드(scope:'team')면 members 합산, 기본(solo)은 내 figures */
    var base = newFigures();
    if (r.scope === 'team' && Array.isArray(r.members) && r.members.length) {
      r.members.forEach(function (m) { REPORT_KPI_KEYS.forEach(function (k) { base[k] += numOr0(m && m.figures && m.figures[k]); }); });
    } else {
      REPORT_KPI_KEYS.forEach(function (k) { base[k] = numOr0(r.figures[k]); });
    }
    return base;
  }
  function saveReport() { report.updatedAt = new Date().toISOString(); lsSet(LS.report, report); }

  function reportKpiLine() {
    var f = reportTotals(report);
    return '■ ' + REPORT_KPI.map(function (c) { return c.label + ' ' + f[c.key]; }).join(' · ');
  }
  function reportPeriodLabel(t) {
    var p = t.split('-'), m = +p[1], d = +p[2];
    return d === 1 ? m + '/1 기준' : m + '/1 ~ ' + m + '/' + d + ' 기준';
  }
  function reportHeader(t) {
    var p = t.split('-'), m = +p[1], d = +p[2];
    return d === 1 ? '[현재 업무현황 | ' + m + '/1 기준]' : '[현재 업무현황 | ' + m + '/1 ~ ' + m + '/' + d + ' 누적]';
  }

  function workReportItems(t) {
    var mStart = t.slice(0, 8) + '01', mEnd = monthEndOf(t);
    var work = tasks.filter(function (tk) {
      return tk.kind === 'task' && tk.domain === 'work' && !REPORT_EXCLUDE.test(tk.title || '');
    });
    var doneList = [], todoList = [];
    work.forEach(function (tk) {
      var recs = [];
      Object.keys(doneMap).forEach(function (k) {
        var rec = doneMap[k];
        if (rec && rec.task_id === tk.id && rec.done_at) {
          var d = kstDate(new Date(rec.done_at));
          if (d >= mStart && d <= t) recs.push(rec);
        }
      });
      if (recs.length) {
        recs.sort(function (a, b) { return String(b.done_at).localeCompare(String(a.done_at)); });
        doneList.push({ tk: tk, at: recs[0].done_at, n: recs.length });
      }
      var pendingToday = !isDone(tk, t);
      var dueInScope = tk.cadence !== 'once' ? true : (!tk.due || tk.due <= mEnd);
      if (pendingToday && dueInScope) todoList.push(tk);
    });
    doneList.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    todoList = byDuePriority(t, todoList);
    return { done: doneList, todo: todoList };
  }

  function buildReport(t) {
    var r = workReportItems(t);
    var lines = [];
    lines.push(reportHeader(t));
    lines.push(reportKpiLine());
    lines.push('■ 완료 (' + r.done.length + '건)');
    if (r.done.length) r.done.forEach(function (x) { lines.push('- ' + x.tk.title); });
    else lines.push('- 없음');
    lines.push('■ 진행 예정 (' + r.todo.length + '건)');
    if (r.todo.length) {
      r.todo.forEach(function (tk) {
        var suffix = '';
        if (tk.cadence === 'once' && tk.due && tk.due > t) suffix = ' · ' + fmtMD(tk.due) + ' 예정';
        lines.push('- ' + tk.title + suffix);
      });
    } else lines.push('- 없음');
    return lines.join('\n');
  }

  /* ── 모달 UI ──────────────────────────────────────────────────────── */
  function fillReportInputs() {
    REPORT_KPI.forEach(function (c) {
      var el = document.querySelector('#rdKpi [data-kpi="' + c.key + '"]');
      if (el) el.value = report.figures[c.key] ? String(report.figures[c.key]) : '';
      var nb = document.querySelector('#rdKpi [data-note="' + c.key + '"]');
      if (nb) nb.value = report.notes[c.key] || '';
    });
    if ($('rdMemo')) $('rdMemo').value = report.memo || '';
  }
  function openReport() {
    var dlg = $('reportDlg'); if (!dlg) return;
    report = loadReport();
    if (!report.asOf) report.asOf = today();
    fillReportInputs();
    syncReportShare();
    paintReport();
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    scheduleReportImage(0);
  }
  function paintReport() {
    var t = reportDate(), p = t.split('-'), m = +p[1];
    if ($('rdMonth')) $('rdMonth').textContent = p[0] + '년 ' + m + '월 · ' + reportPeriodLabel(t);
    var dt = $('rdDate');
    if (dt) { dt.min = report.period + '-01'; dt.max = today(); dt.value = t; }
    if ($('rdPreview')) $('rdPreview').textContent = buildReport(t);
    scheduleReportImage(160);
  }
  function setReportFigure(key, raw) {
    var v = raw === '' ? 0 : Math.max(0, Math.floor(Number(raw) || 0));
    report.figures[key] = v;
    saveReport();
    paintReport();
  }
  function setReportNote(key, raw) {
    report.notes[key] = cleanLine(raw, REPORT_NOTE_MAX);
    saveReport();
    paintReport();
  }
  function setReportMemo(raw) {
    report.memo = cleanMemo(raw);
    saveReport();
    paintReport();
  }
  function setReportDate(v) {
    v = String(v || '');
    var cur = report.period, t = today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v.slice(0, 7) !== cur) { if ($('rdDate')) $('rdDate').value = reportDate(); return; }
    if (v < cur + '-01') v = cur + '-01';
    if (v > t) v = t;
    report.asOf = v;
    saveReport();
    paintReport();
  }

  /* ── 리포트 카드 이미지 (1080×1350 · 2x 슈퍼샘플링 · 외부 CDN 0) ─────── */
  var REPORT_W = 1080, REPORT_H = 1350, REPORT_SS = 2;
  var RF_KR = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
  var RF_EN = '"Plus Jakarta Sans","Pretendard",sans-serif';
  var RC = { bg: '#F6F8FC', ink: '#14213D', ink2: '#1F242B', sub: '#5F6A78', line: '#E1E8F1', coral: '#FF542E' };
  var reportImg = { blob: null, url: '', seq: 0, timer: null, dirty: true, busy: false };

  function ensureReportFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var want = ['500 21px Pretendard', '600 26px Pretendard', '700 25px Pretendard', '800 78px Pretendard', '500 22px "Plus Jakarta Sans"', '800 76px "Plus Jakarta Sans"'];
    return Promise.all(want.map(function (f) { return document.fonts.load(f, '현재 업무현황 0123').catch(function () {}); }))
      .then(function () { return document.fonts.ready; }).catch(function () {});
  }
  function setLS(ctx, v) { try { if ('letterSpacing' in ctx) ctx.letterSpacing = v; } catch (e) {} }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function fitFont(ctx, text, maxW, weight, size, minSize, family) {
    var s = size;
    ctx.font = weight + ' ' + s + 'px ' + family;
    while (s > minSize && ctx.measureText(text).width > maxW) { s -= 1; ctx.font = weight + ' ' + s + 'px ' + family; }
    var out = text;
    if (ctx.measureText(out).width > maxW) {
      while (out.length > 1 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1);
      out = out.replace(/\s+$/, '') + '…';
    }
    return { text: out, size: s };
  }
  function wrapLines(ctx, text, maxW, maxLines) {
    var paras = String(text || '').split('\n');
    var lines = [], truncated = false;
    for (var pi = 0; pi < paras.length; pi++) {
      if (lines.length >= maxLines) { truncated = true; break; }
      var words = paras[pi].split(' ');
      var cur = '';
      for (var wi = 0; wi < words.length; wi++) {
        var wd = words[wi];
        var test = cur ? cur + ' ' + wd : wd;
        if (ctx.measureText(test).width <= maxW) { cur = test; continue; }
        if (cur) {
          lines.push(cur); cur = '';
          if (lines.length >= maxLines) { truncated = true; break; }
        }
        if (ctx.measureText(wd).width <= maxW) { cur = wd; continue; }
        var chunk = '';
        for (var ci = 0; ci < wd.length; ci++) {
          var t2 = chunk + wd[ci];
          if (ctx.measureText(t2).width > maxW && chunk) {
            lines.push(chunk);
            if (lines.length >= maxLines) { truncated = true; break; }
            chunk = wd[ci];
          } else chunk = t2;
        }
        if (truncated) break;
        cur = chunk;
      }
      if (truncated) break;
      if (cur) { lines.push(cur); if (lines.length >= maxLines) { if (pi < paras.length - 1) truncated = true; break; } }
    }
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); truncated = true; }
    if (truncated && lines.length) {
      var last = lines[lines.length - 1];
      while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines[lines.length - 1] = last.replace(/\s+$/, '') + '…';
    }
    return lines;
  }

  function reportImageModel() {
    var now = new Date(), t = reportDate(), p = t.split('-'), m = +p[1];
    return {
      date: t, ym: p[0] + '년 ' + m + '월', period: reportPeriodLabel(t),
      issued: kstDate(now).replace(/-/g, '.') + ' ' + kstHM(now),
      figures: reportTotals(report), notes: report.notes || {}, memo: report.memo || ''
    };
  }

  function drawKpiCard(ctx, x, y, w, h, c, idx, val, note) {
    ctx.save();
    ctx.shadowColor = 'rgba(20,33,61,0.10)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#FFFFFF'; rr(ctx, x, y, w, h, 24); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(20,33,61,0.07)'; ctx.lineWidth = 1.5;
    rr(ctx, x + 0.75, y + 0.75, w - 1.5, h - 1.5, 23.25); ctx.stroke();

    var PAD = 30;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    /* 항목 이름 */
    setLS(ctx, '0.4px'); ctx.fillStyle = RC.sub; ctx.font = '700 25px ' + RF_KR;
    ctx.fillText(c.label, x + PAD, y + 46);
    /* 순번 (01–08) */
    setLS(ctx, '1px'); ctx.textAlign = 'right'; ctx.fillStyle = '#C5CEDB'; ctx.font = '700 20px ' + RF_EN;
    ctx.fillText(('0' + (idx + 1)).slice(-2), x + w - PAD, y + 44);
    setLS(ctx, '0px');
    /* 큰 숫자 + 단위 */
    ctx.textAlign = 'left';
    var unitFont = '600 26px ' + RF_KR;
    ctx.font = unitFont; var unitW = ctx.measureText(c.unit).width;
    var maxNumW = w - PAD * 2 - unitW - 14;
    var numStr = String(val), size = 76;
    ctx.font = '800 ' + size + 'px ' + RF_EN;
    while (size > 46 && ctx.measureText(numStr).width > maxNumW) { size -= 2; ctx.font = '800 ' + size + 'px ' + RF_EN; }
    var numW = ctx.measureText(numStr).width;
    var baseY = y + 121;
    ctx.fillStyle = val ? RC.ink : '#C0C9D6';
    ctx.fillText(numStr, x + PAD - 1, baseY);
    ctx.fillStyle = RC.sub; ctx.font = unitFont;
    ctx.fillText(c.unit, x + PAD + numW + 7, baseY - 1);
    /* 세부 한 줄 메모 */
    if (note) {
      var fit = fitFont(ctx, note, w - PAD * 2, '500', 21, 16, RF_KR);
      ctx.fillStyle = RC.sub; ctx.font = '500 ' + fit.size + 'px ' + RF_KR;
      ctx.fillText(fit.text, x + PAD, y + 155);
    }
  }

  function drawReportCard(ctx, M) {
    var W = REPORT_W, H = REPORT_H, MX = 64;
    ctx.fillStyle = RC.bg; ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic';

    /* ── 헤더: BMW 카본블랙 (#14213D → #0F1A2E) ── */
    var HEAD_H = 336, HR = 40;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, HEAD_H - HR);
    ctx.quadraticCurveTo(W, HEAD_H, W - HR, HEAD_H);
    ctx.lineTo(HR, HEAD_H);
    ctx.quadraticCurveTo(0, HEAD_H, 0, HEAD_H - HR);
    ctx.closePath();
    var hg = ctx.createLinearGradient(W, 0, 0, HEAD_H);
    hg.addColorStop(0, '#14213D'); hg.addColorStop(1, '#0F1A2E');
    ctx.fillStyle = hg; ctx.fill();
    ctx.clip();
    var glow = ctx.createRadialGradient(980, -40, 0, 980, -40, 660);
    glow.addColorStop(0, 'rgba(86,124,188,0.28)'); glow.addColorStop(1, 'rgba(86,124,188,0)');
    ctx.fillStyle = glow; ctx.fillRect(W - 760, 0, 760, HEAD_H);
    ctx.restore();

    /* 코랄 포인트 점 — 이미지 전체에서 유일한 코랄 */
    ctx.fillStyle = RC.coral;
    ctx.beginPath(); ctx.arc(MX + 7, 67, 5.5, 0, Math.PI * 2); ctx.fill();
    /* 상단 라벨 */
    ctx.textAlign = 'left';
    setLS(ctx, '2.5px'); ctx.fillStyle = '#9DB0CB'; ctx.font = '600 21px ' + RF_KR;
    ctx.fillText('업무현황 리포트', MX + 27, 74);
    /* 발행 시각 */
    setLS(ctx, '0.4px'); ctx.textAlign = 'right'; ctx.fillStyle = '#8399B9'; ctx.font = '500 21px ' + RF_EN;
    ctx.fillText('발행  ' + M.issued.replace(' ', '  '), W - MX, 74);
    /* 제목 */
    setLS(ctx, '-1.6px'); ctx.textAlign = 'left'; ctx.fillStyle = '#FFFFFF'; ctx.font = '800 78px ' + RF_KR;
    ctx.fillText('현재 업무현황', MX - 3, 181);
    /* 기간 칩 */
    setLS(ctx, '0px');
    var chipY = 214, chipH = 56, chipPad = 26, chipGap = 15, sepW, aW, bW;
    var sep = '·';
    ctx.font = '700 27px ' + RF_KR; aW = ctx.measureText(M.ym).width;
    ctx.font = '700 27px ' + RF_KR; sepW = ctx.measureText(sep).width;
    ctx.font = '500 27px ' + RF_KR; bW = ctx.measureText(M.period).width;
    var chipW = chipPad + aW + chipGap + sepW + chipGap + bW + chipPad;
    ctx.fillStyle = 'rgba(255,255,255,0.085)';
    rr(ctx, MX, chipY, chipW, chipH, chipH / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 1.5;
    rr(ctx, MX + 0.75, chipY + 0.75, chipW - 1.5, chipH - 1.5, chipH / 2); ctx.stroke();
    var chipBase = chipY + 37, cx = MX + chipPad;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF'; ctx.font = '700 27px ' + RF_KR; ctx.fillText(M.ym, cx, chipBase);
    cx += aW + chipGap;
    ctx.fillStyle = '#7F93B2'; ctx.font = '700 27px ' + RF_KR; ctx.fillText(sep, cx, chipBase);
    cx += sepW + chipGap;
    ctx.fillStyle = '#C9D6E8'; ctx.font = '500 27px ' + RF_KR; ctx.fillText(M.period, cx, chipBase);

    /* ── 2×4 KPI 카드 ── */
    var CW = 465, CH = 172, GX = 22, GY = 14, TOP = 370;
    for (var i = 0; i < REPORT_KPI.length; i++) {
      var c = REPORT_KPI[i];
      var col = i % 2, row = (i / 2) | 0;
      drawKpiCard(ctx, MX + col * (CW + GX), TOP + row * (CH + GY), CW, CH, c, i,
        numOr0(M.figures[c.key]), cleanLine(M.notes[c.key], REPORT_NOTE_MAX));
    }

    /* ── 특이사항 · 마감 예상 ── */
    var MB_Y = 1124, MB_H = 140, MB_W = W - MX * 2;
    ctx.save();
    ctx.shadowColor = 'rgba(20,33,61,0.07)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#FFFFFF'; rr(ctx, MX, MB_Y, MB_W, MB_H, 24); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(20,33,61,0.07)'; ctx.lineWidth = 1.5;
    rr(ctx, MX + 0.75, MB_Y + 0.75, MB_W - 1.5, MB_H - 1.5, 23.25); ctx.stroke();
    ctx.textAlign = 'left';
    setLS(ctx, '0.5px'); ctx.fillStyle = RC.sub; ctx.font = '700 21px ' + RF_KR;
    ctx.fillText('특이사항 · 마감 예상', MX + 32, MB_Y + 43);
    setLS(ctx, '0px');
    var memo = String(M.memo || '').replace(/\s+$/, '');
    if (memo) {
      ctx.font = '500 26px ' + RF_KR;
      var lines = wrapLines(ctx, memo, MB_W - 64, 2);
      ctx.fillStyle = RC.ink2;
      lines.forEach(function (ln, li) { ctx.fillText(ln, MX + 32, MB_Y + 82 + li * 36); });
    } else {
      ctx.font = '500 26px ' + RF_KR; ctx.fillStyle = '#A9B3C1';
      ctx.fillText('별도 특이사항 없음', MX + 32, MB_Y + 82);
    }

    /* ── 푸터 ── */
    ctx.strokeStyle = '#DCE4EE'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(MX, 1290); ctx.lineTo(W - MX, 1290); ctx.stroke();
    ctx.textAlign = 'left';
    setLS(ctx, '0.2px'); ctx.fillStyle = '#7E8A99'; ctx.font = '600 22px ' + RF_KR;
    ctx.fillText('전영진 · 업무현황 요약', MX, 1326);
    setLS(ctx, '0.4px'); ctx.textAlign = 'right'; ctx.fillStyle = RC.ink; ctx.font = '800 24px ' + RF_EN;
    ctx.fillText('DaniL.J', W - MX, 1327);
    setLS(ctx, '0px'); ctx.textAlign = 'left';
  }

  function reportDrawCanvas(M) {
    return ensureReportFonts().then(function () {
      var big = document.createElement('canvas');
      big.width = REPORT_W * REPORT_SS; big.height = REPORT_H * REPORT_SS;
      var bc = big.getContext('2d'); bc.scale(REPORT_SS, REPORT_SS);
      drawReportCard(bc, M);
      var out = document.createElement('canvas');
      out.width = REPORT_W; out.height = REPORT_H;
      var oc = out.getContext('2d');
      oc.imageSmoothingEnabled = true; oc.imageSmoothingQuality = 'high';
      oc.drawImage(big, 0, 0, REPORT_W, REPORT_H);
      return out;
    });
  }
  function canvasToPngBlob(canvas) {
    return new Promise(function (resolve) {
      if (!canvas || !canvas.toBlob) { resolve(null); return; }
      canvas.toBlob(function (b) { resolve(b); }, 'image/png');
    });
  }
  function scheduleReportImage(delay) {
    reportImg.dirty = true;
    if (reportImg.timer) clearTimeout(reportImg.timer);
    reportImg.timer = setTimeout(function () { reportImg.timer = null; paintReportImage(); }, delay === undefined ? 160 : delay);
  }
  function paintReportImage() {
    if (reportImg.timer) { clearTimeout(reportImg.timer); reportImg.timer = null; }
    reportImg.dirty = false;
    var seq = ++reportImg.seq;
    reportImg.busy = true;
    return reportDrawCanvas(reportImageModel()).then(canvasToPngBlob).then(function (blob) {
      reportImg.busy = false;
      if (!blob || seq !== reportImg.seq) return reportImg.blob;
      try { if (reportImg.url) URL.revokeObjectURL(reportImg.url); } catch (e) {}
      reportImg.blob = blob; reportImg.url = URL.createObjectURL(blob);
      var im = $('rdImg'); if (im) im.src = reportImg.url;
      var fr = $('rdShotFrame'); if (fr) fr.classList.add('ready');
      return blob;
    }).catch(function () { reportImg.busy = false; return reportImg.blob; });
  }
  function currentReportBlob() {
    if (reportImg.timer) { clearTimeout(reportImg.timer); reportImg.timer = null; }
    if (!reportImg.dirty && reportImg.blob) return Promise.resolve(reportImg.blob);
    return paintReportImage();
  }

  /* ── 원탭 동작 4종 (문구 복사 · 이미지 복사 · 이미지 저장 · 전송/공유) ── */
  function reportFileName() { return reportDate() + '-work-report.png'; }
  function saveReportBlob(blob) {
    try {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = reportFileName(); a.rel = 'noopener';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
      return true;
    } catch (e) { return false; }
  }
  function canShareFiles() {
    try {
      if (!navigator.share || !navigator.canShare || typeof File === 'undefined') return false;
      var f = new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' });
      return !!navigator.canShare({ files: [f] });
    } catch (e) { return false; }
  }
  function syncReportShare() {
    var b = $('rdImgShare'); if (!b) return;
    var ok = canShareFiles();
    b.hidden = !ok;
    if ($('rdCopy')) $('rdCopy').classList.toggle('rd-span', !ok);
  }
  function actReportCopyText() {
    copyText(buildReport(reportDate())).then(function (ok) {
      if (ok) toast('회사 보고 문구가 복사되었어요');
      else toast('복사하지 못했어요. 보고 문구 미리보기를 길게 눌러 직접 복사해 주세요');
    });
  }
  function actReportCopyImage() {
    currentReportBlob().then(function (blob) {
      if (!blob) { toast('이미지를 만들지 못했어요'); return; }
      if (!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem)) {
        var saved = saveReportBlob(blob);
        toast(saved ? '이 브라우저는 이미지 복사를 지원하지 않아 PNG로 저장했어요' : '이 브라우저는 이미지 복사를 지원하지 않아요. 이미지 저장을 눌러 주세요');
        return;
      }
      var item = {}; item['image/png'] = blob;
      var p;
      try { p = navigator.clipboard.write([new ClipboardItem(item)]); } catch (e) { p = Promise.reject(e); }
      p.then(function () { toast('리포트 이미지를 복사했어요 — 카톡·메일에 붙여넣기'); })
        .catch(function () {
          var saved2 = saveReportBlob(blob);
          toast(saved2 ? '이 브라우저는 이미지 복사가 막혀 있어 PNG로 저장했어요' : '이미지 복사가 안 돼요. 이미지 저장을 눌러 주세요');
        });
    });
  }
  function actReportSaveImage() {
    currentReportBlob().then(function (blob) {
      if (!blob) { toast('이미지를 만들지 못했어요'); return; }
      if (saveReportBlob(blob)) toast('리포트 이미지를 저장했어요 · ' + reportFileName());
      else toast('저장을 시작하지 못했어요. 이미지를 길게 눌러 사진에 저장해 주세요');
    });
  }
  function actReportShareImage() {
    currentReportBlob().then(function (blob) {
      if (!blob) { toast('이미지를 만들지 못했어요'); return; }
      var file = null;
      try { file = new File([blob], reportFileName(), { type: 'image/png' }); } catch (e) {}
      if (!file || !navigator.share) { toast('이 기기는 공유 시트를 지원하지 않아요. 이미지 복사나 저장을 눌러 주세요'); return; }
      var t = reportDate();
      navigator.share({ files: [file], title: '현재 업무현황 ' + reportPeriodLabel(t) }).then(function () {
        toast('공유 시트를 열었어요');
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        toast('공유하지 못했어요 — 이미지 저장을 이용해 주세요');
      });
    });
  }
  /* ── AI 질문 ──────────────────────────────────────────────────────── */
  function paintAi() {
    var q = $('aiQ'), ans = $('aiAns'); if (!q || !ans) return;
    if (q.value !== ai.q) q.value = ai.q;
    Array.prototype.forEach.call(document.querySelectorAll('.ai-src-b'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-src') === ai.src);
    });
    var val = ai.answers[ai.src] || '';
    if (ans.value !== val) ans.value = val;
    ans.setAttribute('placeholder', AI_NAMES[ai.src] + '의 답변을 여기에 붙여넣으세요. 출처별로 따로 보관됩니다.');
    var filled = Object.keys(AI_NAMES).filter(function (k) { return (ai.answers[k] || '').trim(); });
    $('aiFilled').textContent = filled.length ? '붙여넣음: ' + filled.map(function (k) { return AI_NAMES[k]; }).join(' · ') : '아직 붙여넣은 답변이 없습니다.';
  }
  function saveAi() { lsSet(LS.ai, ai); }

  function openAiDrawer() {
    var dlg = $('aiDrawer'); if (!dlg) return;
    paintAi();
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }

  function openAi(id) {
    var q = (ai.q || '').trim();
    if (!q) { toast('질문을 먼저 적어 주세요'); var el = $('aiQ'); if (el) el.focus(); return; }
    var url = AI_URL[id](q);
    var w = null;
    try { w = window.open(url, '_blank'); } catch (e) {}
    if (w) { try { w.opener = null; } catch (e) {} }
    ai.src = id; saveAi(); paintAi();
    copyRich(q, null).then(function (ok) {
      if (ok) toast(id === 'perplexity' ? '질문을 복사했어요 · Perplexity 검색을 새 탭에서 열었어요' : AI_NAMES[id] + ' 새 탭 + 질문 복사 완료 — 붙여넣기만 하세요');
      else toast('새 탭은 열었어요. 복사는 안 됐으니 질문 칸에서 직접 복사해 주세요');
    });
  }

  function mergedPrompt() {
    var q = (ai.q || '').trim();
    var parts = [];
    Object.keys(AI_NAMES).forEach(function (k) { var v = (ai.answers[k] || '').trim(); if (v) parts.push('[' + AI_NAMES[k] + ']\n' + v); });
    var out = '아래 질문에 대해 여러 AI의 답변을 비교·통합해 줘.\n\n[질문]\n' + (q || '(질문 없음)') + '\n';
    if (parts.length) out += '\n' + parts.join('\n\n') + '\n';
    out += '\n요청: ① 공통점 ② 서로 다른 점(근거 포함) ③ 꼭 확인해야 할 사실 ④ 최종 추천안 1개 — 짧고 분명하게 정리해 줘.';
    return out;
  }

  function picklePrompt() {
    var t = today(), sc = todayScope(t);
    var q = (ai.q || '').trim();
    var lines = [];
    lines.push('DaniL.J 허브 — ' + t + ' (' + fmtWD(t) + ') 현황을 참고해서 도와줘.');
    lines.push('오늘 현황: 완료 ' + sc.done + '/' + sc.total + ' · 남음 ' + (sc.total - sc.done));
    function names(list) { return list.map(function (tk) { return tk.title; }).join(' / '); }
    if (sc.p0.length) lines.push('지금: ' + names(sc.p0));
    if (sc.p1.length) lines.push('오늘 집중: ' + names(sc.p1));
    if (sc.p2.length) lines.push('이번 주: ' + names(sc.p2.slice(0, 6)));
    lines.push('질문: ' + (q || '(질문을 적어 주세요)'));
    return lines.join('\n');
  }

  /* ── 집중·휴식 · 찬양 콘티 시트 (hub/audio-links.js 데이터로 렌더) ───── */
  var AUDIO_ICON = {
    app: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V6l10.5-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17" cy="15.5" r="2.5"/></svg>',
    like: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-9.4A4 4 0 0 1 12 8a4 4 0 0 1 7 2.6C19 15.6 12 20 12 20Z"/></svg>'
  };
  function renderAudio(kind, keepScroll) {
    var pack = (window.HUB_AUDIO || {})[kind]; if (!pack) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-audio-tab]'), function (b) {
      var on = b.getAttribute('data-audio-tab') === kind;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if ($('audioTitle')) $('audioTitle').textContent = pack.title || '';
    var host = $('audioBody'); if (!host) return;
    var h = '<p class="au-lead">' + esc(pack.lead || '') + '</p>';
    if (pack.top && pack.top.length) {
      h += '<div class="au-top">' + pack.top.map(function (it) {
        return '<a class="au-cta' + (it.primary ? ' primary' : '') + '" href="' + esc(it.u) + '" target="_blank" rel="noopener noreferrer">' +
          '<span class="au-cta-ic" aria-hidden="true">' + (AUDIO_ICON[it.ic] || AUDIO_ICON.like) + '</span>' +
          '<span class="au-cta-tx"><b>' + esc(it.n) + '</b>' + (it.s ? '<em>' + esc(it.s) + '</em>' : '') + '</span>' +
          '<span class="au-go" aria-hidden="true">↗</span></a>';
      }).join('') + '</div>';
    }
    (pack.groups || []).forEach(function (g) {
      h += '<section class="au-grp"><h3 class="au-grp-h">' + (g.rank ? '<i class="au-rank">' + esc(g.rank) + '</i>' : '') + esc(g.label || '') + '</h3><ul class="au-list">' +
        (g.items || []).map(function (it) {
          return '<li><a class="au-row" href="' + esc(it.u) + '" target="_blank" rel="noopener noreferrer">' +
            '<span class="au-row-main"><span class="au-name">' + esc(it.n) + '</span>' + (it.s ? '<span class="au-sub">' + esc(it.s) + '</span>' : '') + '</span>' +
            '<span class="au-go" aria-hidden="true">↗</span></a></li>';
        }).join('') + '</ul></section>';
    });
    host.innerHTML = h;
    if (!keepScroll) host.scrollTop = 0;
  }
  function openAudio(kind) {
    var dlg = $('audioDlg'); if (!dlg) return;
    renderAudio(kind);
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
  }

  /* ── 📰 오늘의 신문 (hub/morning-news.json · 1면 업무 브리핑 / 2면 취향 & 결재) ──
     · 데이터: ./morning-news.json 매일 06:02 갱신 (0원 정적 JSON)
     · 결재: Supabase public.hub_news_votes (소유자 RLS · vote up/hold/down) — 1탭 즉시 upsert/delete
     · 캐시·폴백: localStorage hub.news.votes.v1 = { "YYYY-MM-DD": { [pickId]: "good"|"hold"|"bad" } }
     · 모달을 열 때마다 서버 결재를 다시 읽어 로컬 캐시 위에 덮어쓴다 (?v=dj15) */
  var news = { data: null, error: '', loading: false, tab: 'p1', votesMode: 'local', votesFetching: false, pending: {} };
  var NEWS_VOTE_LABEL = { good: '👍 좋음', hold: '🤔 보류', bad: '👎 싫음' };
  var NEWS_VOTE_ORDER = ['good', 'hold', 'bad'];
  var NEWS_VOTE_DB = { good: 'up', hold: 'hold', bad: 'down' };
  var NEWS_VOTE_FROM_DB = { up: 'good', hold: 'hold', down: 'bad' };

  function newsSafeUrl(u) { u = String(u || ''); return /^https:\/\//i.test(u) ? u : ''; }
  function newsSafeAsset(u) { u = String(u || ''); return /^\.\/assets\//.test(u) ? u : ''; }
  function newsVotesAll() { var v = lsGet(LS.newsVotes, null); return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function newsVotesFor(date) { var all = newsVotesAll(); var dd = all[date]; return (dd && typeof dd === 'object' && !Array.isArray(dd)) ? dd : {}; }
  function newsSetVote(date, id, vote) {
    if (!date || !id) return;
    var all = newsVotesAll(); var dd = (all[date] && typeof all[date] === 'object') ? all[date] : {};
    if (vote === 'good' || vote === 'hold' || vote === 'bad') dd[id] = vote; else delete dd[id];
    if (Object.keys(dd).length) all[date] = dd; else delete all[date];
    lsSet(LS.newsVotes, Object.keys(all).length ? all : null);
  }
  function newsPicks() { return (news.data && news.data.page2 && Array.isArray(news.data.page2.items)) ? news.data.page2.items : []; }
  function newsItemById(id) {
    var ps = newsPicks();
    for (var i = 0; i < ps.length; i++) if (ps[i] && ps[i].id === id) return ps[i];
    return null;
  }
  function newsMergeRows(rows, skip) {
    var all = newsVotesAll(); var n = 0;
    (Array.isArray(rows) ? rows : []).forEach(function (r) {
      if (!r || !r.item_id || !r.news_date) return;
      if (skip && skip[r.item_id]) return;
      var k = NEWS_VOTE_FROM_DB[r.vote]; if (!k) return;
      var dd = (all[r.news_date] && typeof all[r.news_date] === 'object') ? all[r.news_date] : {};
      dd[r.item_id] = k; all[r.news_date] = dd; n++;
    });
    if (n) lsSet(LS.newsVotes, all);
    return n;
  }
  function newsSavedTitle() {
    return news.votesMode === 'cloud'
      ? '내 My Desk 계정에 자동 저장됩니다'
      : '아직 계정에 연결되지 않아 이 기기에만 저장됩니다 — 연결되면 자동으로 올라갑니다';
  }
  function newsSavedHtml() {
    return '<span class="nw-saved' + (news.votesMode === 'cloud' ? ' on' : '') + '" id="newsSaved" role="status" aria-live="polite" title="' + newsSavedTitle() + '"><i aria-hidden="true">✓</i> ' + (news.votesMode === 'cloud' ? '자동 저장됨' : '기기에 저장됨') + '</span>';
  }
  function newsSavedPaint() {
    var el = $('newsSaved'); if (!el) return;
    var cloud = news.votesMode === 'cloud';
    el.classList.toggle('on', cloud);
    el.setAttribute('title', newsSavedTitle());
    el.innerHTML = '<i aria-hidden="true">✓</i> ' + (cloud ? '자동 저장됨' : '기기에 저장됨');
  }
  function newsPending() {
    if (!news.data) return 0;
    var v = newsVotesFor(news.data.date);
    return newsPicks().filter(function (it) { return it && it.id && !v[it.id]; }).length;
  }
  function newsFmtDate(date, wd) {
    var p = String(date || '').split('-'); if (p.length !== 3) return String(date || '');
    return p[0] + '. ' + ('0' + (+p[1])).slice(-2) + '. ' + ('0' + (+p[2])).slice(-2) + ' (' + (wd || fmtWD(date)) + ')';
  }
  function newsMD(date) { var p = String(date || '').split('-'); return p.length === 3 ? ((+p[1]) + '/' + (+p[2])) : ''; }
  function newsLinkHtml(links, cls) {
    var out = [];
    (Array.isArray(links) ? links : []).forEach(function (l) {
      var u = newsSafeUrl(l && l.url); if (!u) return;
      out.push('<a class="' + cls + '" href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label || '원문') + ' <span aria-hidden="true">↗</span></a>');
    });
    return out.join('');
  }

  function paintNewsNav() {
    var d = news.data ? news.data.date : '';
    Array.prototype.forEach.call(document.querySelectorAll('[data-news-date]'), function (el) {
      if (d) { el.textContent = newsMD(d); el.hidden = false; } else { el.textContent = ''; el.hidden = true; }
    });
    var pend = newsPending();
    Array.prototype.forEach.call(document.querySelectorAll('[data-news-count]'), function (el) {
      if (pend > 0) { el.textContent = String(pend); el.hidden = false; } else { el.textContent = ''; el.hidden = true; }
    });
    var tc = $('newsTabCount');
    if (tc) { if (pend > 0) { tc.textContent = String(pend); tc.hidden = false; } else { tc.textContent = ''; tc.hidden = true; } }
  }

  function loadNews(force) {
    if (news.loading) return;
    if (news.data && !force) { paintNewsNav(); return; }
    news.loading = true;
    fetch('./morning-news.json?ts=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) {
        if (!j || !j.date || !j.page1) throw new Error('format');
        news.data = j; news.error = ''; news.loading = false;
        paintNewsNav();
        if ($('newsDlg') && $('newsDlg').open) renderNews();
      })
      .catch(function (e) {
        news.error = String((e && e.message) || e || 'load'); news.loading = false;
        paintNewsNav();
        if ($('newsDlg') && $('newsDlg').open) renderNews();
      });
  }

  function newsPage1Html(d) {
    var p = d.page1 || {};
    var img = newsSafeAsset(p.cardImage);
    var h = '<div class="nw-p1">';
    h += '<section class="nw-hero"><p class="nw-kick en">' + esc(p.kicker || 'DaniL.J MORNING BRIEF') + ' · ' + esc(newsFmtDate(d.date, d.weekday)) + '</p>' +
      '<h3 class="nw-h3">' + esc(p.title || '오늘의 핵심 뉴스 3줄') + '</h3>' +
      (p.summary ? '<p class="nw-sum">' + esc(p.summary) + '</p>' : '') + '</section>';
    if (img) {
      h += '<figure class="nw-cardfig"><a class="nw-cardimg" href="' + esc(img) + '" target="_blank" rel="noopener noreferrer" aria-label="오늘의 뉴스 카드 이미지 크게 보기">' +
        '<img src="' + esc(img) + '" alt="' + esc(p.cardImageAlt || '오늘의 뉴스 카드') + '" width="1080" height="1350" loading="lazy" decoding="async"></a>' +
        '<figcaption class="nw-cardcap"><a href="' + esc(img) + '" target="_blank" rel="noopener noreferrer">카드 크게 보기 <span aria-hidden="true">↗</span></a></figcaption></figure>';
    }
    var items = Array.isArray(p.items) ? p.items : [];
    if (items.length) {
      h += '<section class="nw-sec"><h4 class="nw-sec-h"><i class="en">01</i>핵심 3줄</h4><ol class="nw-news3">';
      items.forEach(function (it, i) {
        h += '<li class="nw-n3"><div class="nw-n3-top"><span class="nw-tag">' + esc(it.tag || '') + '</span><span class="nw-n3-n en">' + ('0' + (i + 1)).slice(-2) + '</span></div>' +
          '<h5 class="nw-n3-t">' + esc(it.title || '') + '</h5>' +
          (it.summary ? '<p class="nw-n3-s">' + esc(it.summary) + '</p>' : '') +
          (it.links && it.links.length ? '<div class="nw-links">' + newsLinkHtml(it.links, 'nw-link') + '</div>' : '') + '</li>';
      });
      h += '</ol></section>';
    }
    var sch = Array.isArray(p.schedule) ? p.schedule : [];
    var chk = Array.isArray(p.checkpoints) ? p.checkpoints : [];
    if (sch.length || chk.length) {
      h += '<section class="nw-sec"><h4 class="nw-sec-h"><i class="en">02</i>' + esc(p.todayTitle || '오늘의 일정 · 체크포인트') + '</h4><ul class="nw-today-list">';
      sch.forEach(function (s) {
        h += '<li><b class="nw-today-k">' + esc(s.k || '일정') + '</b><span>' + esc(s.v || '') + '</span></li>';
      });
      chk.forEach(function (c) { h += '<li><b class="nw-today-k">체크</b><span>' + esc(c) + '</span></li>'; });
      h += '</ul></section>';
    }
    var tr = p.treasure;
    if (tr && (tr.title || tr.desc)) {
      h += '<section class="nw-treasure"><span class="nw-tr-ic" aria-hidden="true">💡</span><div>' +
        '<p class="nw-tr-k">' + esc(tr.kicker || '오늘의 보물 아이디어') + '</p>' +
        '<h5 class="nw-tr-t">' + esc(tr.title || '') + '</h5>' +
        (tr.desc ? '<p class="nw-tr-d">' + esc(tr.desc) + '</p>' : '') + '</div></section>';
    }
    if (p.marketLine) h += '<p class="nw-market"><span class="nw-mk-dot" aria-hidden="true"></span>' + esc(p.marketLine) + '</p>';
    h += '</div>';
    return h;
  }

  function newsPage2Html(d) {
    var p = d.page2 || {}; var items = Array.isArray(p.items) ? p.items : [];
    var votes = newsVotesFor(d.date);
    var voted = items.filter(function (it) { return it && it.id && votes[it.id]; }).length;
    var h = '<div class="nw-p2">';
    h += '<div class="nw-p2-top"><div class="nw-p2-intro"><p class="nw-kick en">' + esc(p.kicker || 'PAGE 2 · TASTE & PICKS') + '</p>' +
      '<h3 class="nw-h3">' + esc(p.title || '취향 & 세컨 비즈니스 픽') + '</h3>' +
      (p.lead ? '<p class="nw-lead">' + esc(p.lead) + '</p>' : '') + '</div>' +
      '<div class="nw-p2-acts"><p class="nw-cnt" id="newsVoteStatus">' + voted + ' / ' + items.length + ' 결재</p>' +
      newsSavedHtml() + '</div></div>';
    h += '<ul class="nw-picks">';
    items.forEach(function (it) {
      var v = (it && it.id && votes[it.id]) || '';
      var thumb = newsSafeAsset(it && it.thumb);
      var media = thumb
        ? '<img src="' + esc(thumb) + '" alt="' + esc((it && it.thumbAlt) || (it && it.title) || '') + '" loading="lazy" decoding="async">'
        : '<span class="nw-tile" aria-hidden="true"><b class="en">' + esc((it && it.tile) || 'PAGE 2') + '</b>' + (it && it.tileSub ? '<em class="en">' + esc(it.tileSub) + '</em>' : '') + '</span>';
      h += '<li class="nw-pick" data-pick="' + esc((it && it.id) || '') + '">' +
        '<div class="nw-pick-media">' + media + '</div>' +
        '<div class="nw-pick-main">' +
          '<div class="nw-pick-top"><span class="nw-cat">' + esc((it && it.cat) || '') + '</span>' +
            (it && it.price ? '<span class="nw-price en">' + esc(it.price) + '</span>' : '') + '</div>' +
          '<h4 class="nw-pick-t">' + esc((it && it.title) || '') + '</h4>' +
          (it && it.why ? '<p class="nw-why">' + esc(it.why) + '</p>' : '') +
          (it && (it.priceNote || it.meta) ? '<p class="nw-meta">' + esc([it.priceNote, it.meta].filter(Boolean).join(' · ')) + '</p>' : '') +
          '<div class="nw-pick-foot">' +
            (it && it.links && it.links.length ? '<div class="nw-links">' + newsLinkHtml(it.links, 'nw-link') + '</div>' : '') +
            '<div class="nw-votes" role="group" aria-label="' + esc((it && it.title) || '') + ' 결재">' +
              NEWS_VOTE_ORDER.map(function (k) {
                return '<button class="nw-vote' + (v === k ? ' on' : '') + '" type="button" data-vote-btn="' + k + '" aria-pressed="' + (v === k ? 'true' : 'false') + '">' + NEWS_VOTE_LABEL[k] + '</button>';
              }).join('') +
            '</div>' +
          '</div>' +
        '</div></li>';
    });
    h += '</ul>';
    h += '<p class="nw-note">결재는 누르는 즉시 <b>내 계정에 자동 저장</b>돼요 — 내일 06:02 아침 브리핑이 이 결과를 그대로 읽어요. 연결 전·오프라인일 때는 이 기기에만 저장되고, 연결되면 자동으로 올라가요.</p>';
    h += '</div>';
    return h;
  }

  function renderNews(keepScroll) {
    var dlg = $('newsDlg'); if (!dlg) return;
    var d = news.data;
    var dateEl = $('newsDate'), issueEl = $('newsIssue');
    if (dateEl) dateEl.textContent = d ? newsFmtDate(d.date, d.weekday) : '';
    if (issueEl) { if (d && d.issue) { issueEl.textContent = d.issue + '호'; issueEl.hidden = false; } else { issueEl.textContent = ''; issueEl.hidden = true; } }
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-news-tab]'), function (b) {
      var on = b.getAttribute('data-news-tab') === news.tab;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var host = $('newsBody'); if (!host) return;
    if (!d) {
      host.innerHTML = news.error
        ? '<div class="nw-empty"><p>오늘의 신문을 불러오지 못했어요.<br>' + esc(news.error) + '</p><button class="btn-line" type="button" data-news-reload>다시 불러오기</button></div>'
        : '<div class="nw-empty"><p>오늘의 신문을 불러오는 중…</p></div>';
    } else {
      host.innerHTML = news.tab === 'p2' ? newsPage2Html(d) : newsPage1Html(d);
    }
    if (!keepScroll) host.scrollTop = 0;
    paintNewsNav();
  }

  function paintNewsVotes() {
    if (!news.data) return;
    var votes = newsVotesFor(news.data.date);
    var items = newsPicks(); var n = 0;
    Array.prototype.forEach.call(document.querySelectorAll('#newsBody .nw-pick'), function (li) {
      var id = li.getAttribute('data-pick'); var v = votes[id] || '';
      if (v) n++;
      Array.prototype.forEach.call(li.querySelectorAll('[data-vote-btn]'), function (b) {
        var on = b.getAttribute('data-vote-btn') === v;
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
    var st = $('newsVoteStatus'); if (st) st.textContent = n + ' / ' + items.length + ' 결재';
    newsSavedPaint();
    paintNewsNav();
  }

  /* 결재 → Supabase (hub_news_votes) · 모달 열 때 서버 → 로컬 캐시 병합 · 실패는 조용히 localStorage 폴백 */
  function newsVotesFetch() {
    if (!isLoggedIn()) { news.votesMode = 'local'; newsSavedPaint(); return; }
    if (news.votesFetching) return;
    news.votesFetching = true;
    api(CFG.newsVotesRest + '?select=item_id,news_date,title,vote,updated_at&order=updated_at.desc&limit=500')
      .then(function (rows) {
        news.votesFetching = false;
        news.votesMode = 'cloud';
        newsMergeRows(rows, news.pending);
        if (news.data && $('newsDlg') && $('newsDlg').open) paintNewsVotes(); else paintNewsNav();
        newsFlushPending();
      })
      .catch(function () {
        news.votesFetching = false;
        news.votesMode = 'local';
        newsSavedPaint();
      });
  }
  function newsVotePush(date, id) {
    if (!isLoggedIn()) { news.votesMode = 'local'; newsSavedPaint(); return Promise.resolve(false); }
    var vote = newsVotesFor(date)[id] || '';
    var req;
    if (!vote) {
      req = api(CFG.newsVotesRest + '?item_id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
    } else {
      var it = newsItemById(id);
      req = api(CFG.newsVotesRest + '?on_conflict=item_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: { item_id: id, news_date: date, title: it && it.title ? String(it.title).slice(0, 300) : null, vote: NEWS_VOTE_DB[vote] }
      });
    }
    return req.then(function () {
      delete news.pending[id];
      news.votesMode = 'cloud';
      newsSavedPaint();
      return true;
    }).catch(function () {
      news.pending[id] = { date: date, id: id };
      news.votesMode = 'local';
      newsSavedPaint();
      return false;
    });
  }
  function newsFlushPending() {
    if (!isLoggedIn()) return;
    Object.keys(news.pending).forEach(function (id) {
      var p = news.pending[id]; if (!p) return;
      if (newsVotesFor(p.date)[id] === undefined) { delete news.pending[id]; return; }
      newsVotePush(p.date, id);
    });
  }

  /* ── 📖 성경 통독 (개역한글 1961 · 66권 1,189장 · bible/*.json 지연 로딩 · dj13) ──
     · 책갈피 hub.bible.bookmark.v1 = { book, chapter, verse, scrollY, at }
     · 읽음   hub.bible.read.v1     = { "1:1": true, ... }  (전체 1,189장)
     · 형광펜 hub.bible.highlights.v1 = [{ id, book, bookName, chapter, verse, text, color, savedAt }]
     · 글자 크기 hub.bible.font.v1 = 16 (13~24px) */
  var BB_FS_MIN = 13, BB_FS_MAX = 24, BB_FS_DEF = 16;
  var BB_COLORS = { green: '그린', coral: '코랄', amber: '앰버' };
  var bible = {
    idx: null, idxPromise: null, idxError: '',
    books: {}, loading: {}, loadSeq: 0,
    tab: 'read', book: 1, chapter: 1, chapterData: null,
    activeVerse: 0, filter: 'all', font: BB_FS_DEF,
    err: '', scrollTimer: 0
  };

  function bibleIndex() {
    if (bible.idx) return Promise.resolve(bible.idx);
    if (bible.idxPromise) return bible.idxPromise;
    bible.idxError = '';
    bible.idxPromise = fetch('./bible/index.json')
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { bible.idx = d; bible.idxPromise = null; return d; })
      .catch(function (e) { bible.idxPromise = null; bible.idxError = '성경 목록을 불러오지 못했어요'; throw e; });
    return bible.idxPromise;
  }

  function bibleMeta(id) {
    var idx = bible.idx; if (!idx) return null;
    for (var i = 0; i < idx.books.length; i++) if (idx.books[i].id === id) return idx.books[i];
    return null;
  }

  function bibleBook(id) {
    if (bible.books[id]) return Promise.resolve(bible.books[id]);
    if (bible.loading[id]) return bible.loading[id];
    return bibleIndex().then(function (idx) {
      var meta = null;
      for (var i = 0; i < idx.books.length; i++) if (idx.books[i].id === id) meta = idx.books[i];
      if (!meta) throw new Error('book ' + id);
      if (!bible.loading[id]) {
        bible.loading[id] = fetch('./bible/' + meta.file)
          .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
          .then(function (d) { bible.books[id] = d; delete bible.loading[id]; return d; })
          .catch(function (e) { delete bible.loading[id]; throw e; });
      }
      return bible.loading[id];
    });
  }

  /* 책갈피 */
  function bibleMarkGet() {
    var m = lsGet(LS.bibleBookmark, null);
    if (!m || typeof m.book !== 'number' || typeof m.chapter !== 'number') return null;
    if (!isFinite(m.book) || !isFinite(m.chapter)) return null;
    return {
      book: Math.round(m.book), chapter: Math.round(m.chapter),
      verse: Math.round(Number(m.verse) || 0), scrollY: Math.max(0, Number(m.scrollY) || 0), at: m.at || ''
    };
  }
  function bibleMarkSet(bookId, chapter, verse, scrollY) {
    lsSet(LS.bibleBookmark, {
      book: bookId, chapter: chapter, verse: verse || 0,
      scrollY: Math.max(0, Math.round(scrollY || 0)), at: new Date().toISOString()
    });
  }
  function bibleOnScroll() {
    if (bible.tab !== 'read' || !bible.chapterData) return;
    if (bible.scrollTimer) clearTimeout(bible.scrollTimer);
    bible.scrollTimer = setTimeout(bibleSyncBookmarkFromScroll, 160);
  }
  function bibleSyncBookmarkFromScroll() {
    bible.scrollTimer = 0;
    if (bible.tab !== 'read' || !bible.chapterData) return;
    var body = $('bibleBody'); if (!body) return;
    var top = body.getBoundingClientRect().top + 88; /* 스티키 도구 아래 첫 구절 */
    var vs = body.querySelectorAll('.bb-v');
    var v = 0;
    for (var i = 0; i < vs.length; i++) {
      var r = vs[i].getBoundingClientRect();
      if (r.bottom > top) { v = Number(vs[i].getAttribute('data-v')); break; }
    }
    if (!v && vs.length) v = Number(vs[vs.length - 1].getAttribute('data-v'));
    var last = bibleMarkGet();
    if (last && last.book === bible.book && last.chapter === bible.chapter && last.verse === v && Math.abs(last.scrollY - body.scrollTop) < 2) return;
    bibleMarkSet(bible.book, bible.chapter, v, body.scrollTop);
  }

  /* 읽음 진행률 (1,189장) */
  function bibleReadMap() {
    var m = lsGet(LS.bibleRead, null);
    if (!m || typeof m !== 'object' || Array.isArray(m)) return {};
    return m;
  }
  function bibleReadKey(b, c) { return b + ':' + c; }
  function bibleReadCount(map) {
    var n = 0; for (var k in map) if (Object.prototype.hasOwnProperty.call(map, k) && map[k]) n++;
    return n;
  }

  /* 3색 형광펜 */
  function bibleHlAll() { var a = lsGet(LS.bibleHighlights, null); return Array.isArray(a) ? a : []; }
  function bibleHlById(id) {
    var a = bibleHlAll();
    for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return null;
  }
  function bibleHlMap() {
    var a = bibleHlAll(), m = {};
    for (var i = 0; i < a.length; i++) if (a[i] && a[i].id) m[a[i].id] = a[i];
    return m;
  }
  function bibleHlSave(a) { lsSet(LS.bibleHighlights, a); paintBibleTabCount(); }
  function paintBibleTabCount() {
    var el = $('bbMarkCount'); if (!el) return;
    var n = bibleHlAll().length;
    el.textContent = n ? String(n) : '';
    el.hidden = !n;
  }
  function bibleHlSorted() {
    var a = bibleHlAll();
    return a.slice().sort(function (x, y) {
      var tx = Date.parse(x.savedAt) || 0, ty = Date.parse(y.savedAt) || 0;
      if (ty !== tx) return ty - tx;
      return x.id < y.id ? 1 : x.id > y.id ? -1 : 0;
    });
  }
  function bibleFiltered() {
    var a = bibleHlSorted();
    if (bible.filter === 'all') return a;
    return a.filter(function (h) { return h.color === bible.filter; });
  }
  function bibleSavedLabel(iso) {
    var d = new Date(iso); if (isNaN(d.getTime())) return '';
    var p = kstDate(d).split('-');
    return (+p[0]) + '.' + (+p[1]) + '.' + (+p[2]) + '. ' + kstHM(d);
  }

  /* 본문 열기 · 렌더 */
  function bibleAfterChapter(opts) {
    var body = $('bibleBody'); if (!body) return;
    var rest = opts && opts.restore;
    if (opts && opts.jump) {
      bibleScrollToVerse(opts.jump, true);
      bibleMarkSet(bible.book, bible.chapter, opts.jump, body.scrollTop);
    } else if (rest && rest.book === bible.book && rest.chapter === bible.chapter) {
      body.scrollTop = rest.scrollY || 0;
    } else {
      body.scrollTop = 0;
      bibleMarkSet(bible.book, bible.chapter, 0, 0);
    }
  }
  function bibleScrollToVerse(v, flash) {
    var body = $('bibleBody'); if (!body) return;
    var btn = body.querySelector('.bb-v[data-v="' + v + '"]'); if (!btn) return;
    var b = body.getBoundingClientRect(), r = btn.getBoundingClientRect();
    body.scrollTop += (r.top - b.top - 90);
    if (flash) {
      btn.classList.remove('flash');
      void btn.offsetWidth;
      btn.classList.add('flash');
    }
  }
  function bibleOpenChapter(bookId, chapter, opts) {
    opts = opts || {};
    var seq = ++bible.loadSeq;
    var bid = Number(bookId) || 1;
    var ch = Number(chapter) || 1;
    var idx = bible.idx;
    if (idx) {
      if (!bibleMeta(bid)) bid = idx.books[0].id;
      var m0 = bibleMeta(bid);
      if (m0) ch = Math.max(1, Math.min(ch, m0.chapters));
    }
    bible.book = bid; bible.chapter = ch;
    bible.err = '';
    bible.activeVerse = 0;
    bibleCloseHlBarDom();
    var cached = bible.books[bid];
    if (cached) {
      bible.chapter = Math.max(1, Math.min(ch, cached.chapters.length));
      bible.chapterData = cached.chapters[bible.chapter - 1] || [];
      renderBible();
      bibleAfterChapter(opts);
      return;
    }
    bible.chapterData = null;
    renderBible();
    bibleBook(bid).then(function (bk) {
      if (seq !== bible.loadSeq) return;
      bible.chapter = Math.max(1, Math.min(ch, bk.chapters.length));
      bible.chapterData = bk.chapters[bible.chapter - 1] || [];
      renderBible();
      bibleAfterChapter(opts);
    }).catch(function () {
      if (seq !== bible.loadSeq) return;
      bible.chapterData = null; bible.err = '본문을 불러오지 못했어요';
      renderBible();
      toast('성경 본문을 불러오지 못했어요');
    });
  }
  function bibleGoChapter(d) {
    var idx = bible.idx; if (!idx) return;
    var b = bible.book, c = bible.chapter;
    var meta = bibleMeta(b);
    if (d < 0) {
      if (c > 1) { bibleOpenChapter(b, c - 1, {}); return; }
      if (b > idx.books[0].id) { var pm = bibleMeta(b - 1); if (pm) bibleOpenChapter(b - 1, pm.chapters, {}); }
      return;
    }
    if (meta && c < meta.chapters) { bibleOpenChapter(b, c + 1, {}); return; }
    if (b < idx.books[idx.books.length - 1].id) bibleOpenChapter(b + 1, 1, {});
  }

  function bibleBookOptions(idx, cur) {
    var ot = '', nt = '';
    for (var i = 0; i < idx.books.length; i++) {
      var b = idx.books[i];
      var o = '<option value="' + b.id + '"' + (b.id === cur ? ' selected' : '') + '>' + esc(b.name) + '</option>';
      if (b.testament === 'OT') ot += o; else nt += o;
    }
    return '<optgroup label="구약 · 39권">' + ot + '</optgroup><optgroup label="신약 · 27권">' + nt + '</optgroup>';
  }
  function bibleChOptions(n, cur) {
    var s = '';
    for (var i = 1; i <= n; i++) s += '<option value="' + i + '"' + (i === cur ? ' selected' : '') + '>' + i + '장</option>';
    return s;
  }

  function bibleReadHtml() {
    var idx = bible.idx;
    if (!idx) {
      if (bible.idxError) return '<div class="bb-load"><p>' + esc(bible.idxError) + '</p><button type="button" data-bb-retry>다시 불러오기</button></div>';
      return '<div class="bb-load"><span class="bb-spin" aria-hidden="true"></span><p>성경 목록을 불러오는 중…</p></div>';
    }
    var meta = bibleMeta(bible.book) || idx.books[0];
    var bk = bible.books[bible.book];
    var chCount = bk ? bk.chapters.length : meta.chapters;
    var ch = Math.max(1, Math.min(bible.chapter, chCount));
    var map = bibleReadMap(), readN = bibleReadCount(map);
    var total = idx.totalChapters || 1189;
    var pct = (readN * 100 / total).toFixed(1);
    var fillW = readN ? Math.max(1.5, readN * 100 / total) : 0;

    var html = '<div class="bb-tools">';
    html += '<div class="bb-pick">';
    html += '<label class="bb-sel bb-sel-book"><span class="sr-only">성경 책</span><select id="bbBook" aria-label="성경 책">' + bibleBookOptions(idx, bible.book) + '</select></label>';
    html += '<label class="bb-sel bb-sel-ch"><span class="sr-only">장</span><select id="bbCh" aria-label="장">' + bibleChOptions(chCount, ch) + '</select></label>';
    html += '<div class="bb-fonts" role="group" aria-label="글자 크기">'
      + '<button type="button" data-bb-font="-1" aria-label="글자 작게"' + (bible.font <= BB_FS_MIN ? ' disabled' : '') + '>A−</button>'
      + '<button type="button" data-bb-font="1" aria-label="글자 크게"' + (bible.font >= BB_FS_MAX ? ' disabled' : '') + '>A+</button></div>';
    html += '</div>';
    html += '<div class="bb-prog"><div class="bb-bar" aria-hidden="true"><i id="bbProgFill" style="width:' + fillW + '%"></i></div>'
      + '<span class="bb-prog-txt en" id="bbProgTxt">' + readN.toLocaleString('en-US') + ' / ' + total.toLocaleString('en-US') + '장 · ' + pct + '%</span></div>';
    html += '</div>';

    if (!bible.chapterData) {
      if (bible.err) {
        html += '<div class="bb-load"><p>' + esc(meta.name) + ' ' + ch + '장 — ' + esc(bible.err) + '</p><button type="button" data-bb-retry>다시 불러오기</button></div>';
      } else {
        html += '<div class="bb-load"><span class="bb-spin" aria-hidden="true"></span><p>' + esc(meta.name) + ' ' + ch + '장을 불러오는 중…</p></div>';
      }
      return html;
    }

    var isRead = !!map[bibleReadKey(bible.book, ch)];
    var verses = bible.chapterData;
    var hlMap = bibleHlMap();
    html += '<article class="bb-ch">';
    html += '<div class="bb-ch-k">' + (meta.testament === 'NT' ? '신약' : '구약') + ' · 개역한글</div>';
    html += '<div class="bb-ch-h"><h3>' + esc(meta.name) + '</h3><b>' + ch + '장</b></div>';
    html += '<div class="bb-text" id="bbText" role="group" aria-label="' + esc(meta.name) + ' ' + ch + '장 본문 — 구절을 누르면 형광펜">';
    for (var i = 0; i < verses.length; i++) {
      var vn = i + 1;
      var hl = hlMap[bible.book + ':' + ch + ':' + vn];
      html += '<button type="button" class="bb-v' + (hl && BB_COLORS[hl.color] ? ' hl-' + hl.color : '') + '" data-v="' + vn + '" aria-label="' + vn + '절">'
        + '<span class="bb-vn" aria-hidden="true">' + vn + '</span>'
        + '<span class="bb-vt">' + esc(verses[i]) + '</span></button>';
    }
    html += '</div>';
    html += '<div class="bb-foot">';
    html += '<div class="bb-nav" role="group" aria-label="장 이동">'
      + '<button type="button" data-bb-nav="-1"' + (bible.book <= idx.books[0].id && ch <= 1 ? ' disabled' : '') + '>‹ 이전 장</button>'
      + '<button type="button" data-bb-nav="1"' + (bible.book >= idx.books[idx.books.length - 1].id && ch >= chCount ? ' disabled' : '') + '>다음 장 ›</button></div>';
    html += '<button type="button" class="bb-readbtn' + (isRead ? ' on' : '') + '" id="bbReadBtn" aria-pressed="' + (isRead ? 'true' : 'false') + '">' + (isRead ? '✓ 읽음 완료 · 되돌리기' : '✓ 이 장 읽음 완료') + '</button>';
    html += '<p class="bb-note">개역한글판 1961 · 대한성서공회 · 책갈피·형광펜은 이 기기에만 저장됩니다</p>';
    html += '</div></article>';
    return html;
  }

  function bibleMarksHtml() {
    var all = bibleHlSorted();
    var list = bibleFiltered();
    var counts = { all: all.length, green: 0, coral: 0, amber: 0 };
    for (var i = 0; i < all.length; i++) if (counts[all[i].color] !== undefined) counts[all[i].color]++;
    var filters = [['all', '전체'], ['green', '그린'], ['coral', '코랄'], ['amber', '앰버']];
    var html = '<div class="bb-marks">';
    html += '<div class="bb-filters" role="group" aria-label="형광펜 색 필터">';
    for (var f = 0; f < filters.length; f++) {
      var key = filters[f][0];
      html += '<button type="button" class="bb-f' + (bible.filter === key ? ' on' : '') + '" data-bb-filter="' + key + '" aria-pressed="' + (bible.filter === key ? 'true' : 'false') + '">'
        + (key === 'all' ? '' : '<i class="' + key + '"></i>') + filters[f][1] + ' <b>' + counts[key] + '</b></button>';
    }
    html += '</div>';
    if (!all.length) {
      html += '<div class="bb-empty"><span class="bb-empty-ic" aria-hidden="true">✨</span><p>아직 형광펜 친 말씀이 없어요.<br>읽기 탭에서 마음에 남는 구절을 눌러<br>그린 · 코랄 · 앰버로 표시해 보세요.</p>'
        + '<button type="button" data-bb-go-read>📖 읽으러 가기</button></div></div>';
      return html;
    }
    html += '<p class="bb-m-lead">마음에 남은 말씀을 색으로 모아 두었어요. <b>🎵 찬양 소재 복사</b>로 지금 목록을 복사해 피클·Suno에 붙여넣어 보세요.</p>';
    html += '<button type="button" class="bb-song" id="bbSongCopy"' + (list.length ? '' : ' disabled') + '>🎵 찬양 소재 복사 <span class="en">(' + list.length + ')</span></button>';
    if (!list.length) {
      html += '<div class="bb-empty"><p>이 색의 형광펜은 아직 없어요.<br>다른 색을 골라 보세요.</p></div></div>';
      return html;
    }
    html += '<ul class="bb-cards">';
    for (var j = 0; j < list.length; j++) {
      var h = list[j];
      var cname = BB_COLORS[h.color] || '그린';
      html += '<li class="bb-card" data-id="' + esc(h.id) + '">'
        + '<div class="bb-card-top"><span class="bb-chip ' + esc(h.color) + '"><i></i>' + cname + '</span>'
        + '<span class="bb-card-ref">' + esc(h.bookName || '') + ' ' + h.chapter + ':' + h.verse + '</span>'
        + '<span class="bb-card-date en">' + esc(bibleSavedLabel(h.savedAt)) + '</span></div>'
        + '<p class="bb-card-txt">' + esc(h.text) + '</p>'
        + '<div class="bb-card-acts">'
        + '<button type="button" class="bb-jump" data-bb-jump="' + esc(h.id) + '">본문으로 이동 ↗</button>'
        + '<button type="button" data-bb-copy="' + esc(h.id) + '">복사</button>'
        + '<button type="button" class="bb-del" data-bb-del="' + esc(h.id) + '">삭제</button>'
        + '</div></li>';
    }
    html += '</ul></div>';
    return html;
  }

  function renderBible() {
    var dlg = $('bibleDlg'); if (!dlg) return;
    paintBibleTabCount();
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-bb-tab]'), function (b) {
      var on = b.getAttribute('data-bb-tab') === bible.tab;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var body = $('bibleBody'); if (!body) return;
    body.style.setProperty('--bb-fs', bible.font + 'px');
    if (bible.tab === 'marks') {
      body.setAttribute('aria-labelledby', 'bbTabMarks');
      body.innerHTML = bibleMarksHtml();
    } else {
      body.setAttribute('aria-labelledby', 'bbTabRead');
      body.innerHTML = bibleReadHtml();
    }
  }

  /* 형광펜 바 (구절 바로 아래 인라인) */
  function bibleCloseHlBarDom() {
    var bar = $('bbHlBar'); if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
    Array.prototype.forEach.call(document.querySelectorAll('#bbText .bb-v.sel'), function (b) { b.classList.remove('sel'); });
    bible.activeVerse = 0;
  }
  function bibleSetVerseClass(v) {
    var btn = document.querySelector('#bbText .bb-v[data-v="' + v + '"]'); if (!btn) return;
    btn.classList.remove('hl-green', 'hl-coral', 'hl-amber');
    var h = bibleHlById(bible.book + ':' + bible.chapter + ':' + v);
    if (h && BB_COLORS[h.color]) btn.classList.add('hl-' + h.color);
  }
  function bibleTapVerse(v) {
    if (!v || !bible.chapterData) return;
    if (bible.activeVerse === v) { bibleCloseHlBarDom(); return; }
    bibleCloseHlBarDom();
    var btn = document.querySelector('#bbText .bb-v[data-v="' + v + '"]'); if (!btn) return;
    bible.activeVerse = v;
    btn.classList.add('sel');
    var cur = bibleHlById(bible.book + ':' + bible.chapter + ':' + v);
    var colors = ['green', 'coral', 'amber'];
    var html = '<div class="bb-hlbar" id="bbHlBar" role="group" aria-label="형광펜 색 선택">';
    for (var i = 0; i < colors.length; i++) {
      var c = colors[i], on = !!(cur && cur.color === c);
      html += '<button type="button" class="bb-sw ' + c + (on ? ' on' : '') + '" data-bb-hl="' + c + '" aria-pressed="' + (on ? 'true' : 'false') + '"><i></i>' + BB_COLORS[c] + '</button>';
    }
    html += '<span class="bb-hl-sep"></span>';
    html += '<button type="button" class="bb-hl-t" data-bb-hl="copy">복사</button>';
    html += '<button type="button" class="bb-hl-t danger" data-bb-hl="clear"' + (cur ? '' : ' disabled') + '>해제</button>';
    html += '</div>';
    btn.insertAdjacentHTML('afterend', html);
    var bar = $('bbHlBar');
    if (bar && bar.scrollIntoView) { try { bar.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }
  function bibleHlSet(color) {
    var v = bible.activeVerse; if (!v || !bible.chapterData) return;
    var meta = bibleMeta(bible.book); if (!meta) return;
    var text = bible.chapterData[v - 1] || '';
    var id = bible.book + ':' + bible.chapter + ':' + v;
    var arr = bibleHlAll(), found = null;
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) found = arr[i];
    var now = new Date().toISOString();
    if (found) { found.color = color; found.text = text; found.bookName = meta.name; found.savedAt = now; }
    else arr.push({ id: id, book: bible.book, bookName: meta.name, chapter: bible.chapter, verse: v, text: text, color: color, savedAt: now });
    bibleHlSave(arr);
    bibleSetVerseClass(v);
    bibleCloseHlBarDom();
    toast(BB_COLORS[color] + ' 형광펜 — 저장했어요');
  }
  function bibleHlClear() {
    var v = bible.activeVerse; if (!v) return;
    var id = bible.book + ':' + bible.chapter + ':' + v;
    var arr = bibleHlAll().filter(function (h) { return h.id !== id; });
    bibleHlSave(arr);
    bibleSetVerseClass(v);
    bibleCloseHlBarDom();
    toast('형광펜을 지웠어요');
  }
  function bibleCopyLine(bookName, chapter, verse, text) {
    return (bookName || '') + ' ' + chapter + ':' + verse + ' — ' + (text || '');
  }
  function bibleCopyVerse(bookId, chapter, verse) {
    var meta = bibleMeta(bookId);
    var text = '';
    if (bible.chapterData && bible.book === bookId && bible.chapter === chapter) text = bible.chapterData[verse - 1] || '';
    var h = bibleHlById(bookId + ':' + chapter + ':' + verse);
    if (!text && h) text = h.text || '';
    if (!text) return;
    var name = (meta && meta.name) || (h && h.bookName) || '';
    var line = bibleCopyLine(name, chapter, verse, text);
    copyText(line).then(function (ok) { toast(ok ? '복사했어요 — ' + name + ' ' + chapter + ':' + verse : '복사하지 못했어요'); });
  }
  function bibleCopySong() {
    var list = bibleFiltered();
    if (!list.length) { toast('복사할 형광펜 구절이 없어요'); return; }
    var sorted = list.slice().sort(function (a, b) { return (a.book - b.book) || (a.chapter - b.chapter) || (a.verse - b.verse); });
    var lines = ['🎵 찬양 소재 · 개역한글 성경 구절 (' + sorted.length + '구절)'];
    for (var i = 0; i < sorted.length; i++) {
      var h = sorted[i];
      lines.push('• ' + h.bookName + ' ' + h.chapter + ':' + h.verse + ' — ' + h.text);
    }
    var text = lines.join('\n');
    copyText(text).then(function (ok) {
      toast(ok ? '찬양 소재로 ' + sorted.length + '구절을 복사했어요 — 피클 채팅에 붙여넣기' : '복사하지 못했어요');
    });
  }
  function bibleDelHighlight(id) {
    var arr = bibleHlAll().filter(function (h) { return h.id !== id; });
    bibleHlSave(arr);
    var body = $('bibleBody'); var st = body ? body.scrollTop : 0;
    renderBible();
    if (body) body.scrollTop = st;
    toast('형광펜을 삭제했어요');
  }
  function bibleJump(id) {
    var h = bibleHlById(id); if (!h) return;
    bible.tab = 'read';
    bibleCloseHlBarDom();
    if (bible.book === h.book && bible.chapter === h.chapter && bible.chapterData) {
      renderBible();
      bibleScrollToVerse(h.verse, true);
      bibleMarkSet(bible.book, bible.chapter, h.verse, ($('bibleBody') || {}).scrollTop || 0);
      return;
    }
    bibleOpenChapter(h.book, h.chapter, { jump: h.verse });
  }

  function bibleSetTab(t) {
    if (t !== 'marks' && t !== 'read') return;
    bible.tab = t;
    bibleCloseHlBarDom();
    renderBible();
    var body = $('bibleBody'); if (body) body.scrollTop = 0;
  }
  function bibleSetFont(n) {
    n = Math.max(BB_FS_MIN, Math.min(BB_FS_MAX, Math.round(Number(n) || BB_FS_DEF)));
    if (n === bible.font) return;
    bible.font = n;
    lsSet(LS.bibleFont, n);
    var body = $('bibleBody'); if (body) body.style.setProperty('--bb-fs', n + 'px');
    Array.prototype.forEach.call(document.querySelectorAll('#bibleBody [data-bb-font]'), function (b) {
      var d = Number(b.getAttribute('data-bb-font'));
      b.disabled = (d < 0 && n <= BB_FS_MIN) || (d > 0 && n >= BB_FS_MAX);
    });
  }
  function bibleToggleRead() {
    if (!bible.chapterData) return;
    var map = bibleReadMap(), k = bibleReadKey(bible.book, bible.chapter);
    var was = !!map[k];
    if (was) delete map[k]; else map[k] = true;
    lsSet(LS.bibleRead, map);
    var n = bibleReadCount(map), total = (bible.idx && bible.idx.totalChapters) || 1189;
    var pct = (n * 100 / total).toFixed(1);
    var btn = $('bbReadBtn');
    if (btn) {
      btn.classList.toggle('on', !was);
      btn.setAttribute('aria-pressed', !was ? 'true' : 'false');
      btn.textContent = !was ? '✓ 읽음 완료 · 되돌리기' : '✓ 이 장 읽음 완료';
    }
    var fill = $('bbProgFill'), txt = $('bbProgTxt');
    if (fill) fill.style.width = (n ? Math.max(1.5, n * 100 / total) : 0) + '%';
    if (txt) txt.textContent = n.toLocaleString('en-US') + ' / ' + total.toLocaleString('en-US') + '장 · ' + pct + '%';
    var bname = (bibleMeta(bible.book) || {}).name || '';
    toast(was ? '읽음 표시를 되돌렸어요' : '✓ ' + bname + ' ' + bible.chapter + '장 읽음 완료 — 저장했어요');
  }

  function bibleRetry() {
    if (!bible.idx) {
      bible.idxError = '';
      renderBible();
      bibleIndex().then(function () {
        var m = bibleMarkGet() || { book: 1, chapter: 1, scrollY: 0 };
        bibleOpenChapter(m.book, m.chapter, { restore: m });
      }).catch(function () { renderBible(); });
      return;
    }
    bibleOpenChapter(bible.book, bible.chapter, {});
  }

  function openBible() {
    var dlg = $('bibleDlg'); if (!dlg) return;
    var f = Number(lsGet(LS.bibleFont, BB_FS_DEF));
    bible.font = (isFinite(f) && f >= BB_FS_MIN && f <= BB_FS_MAX) ? Math.round(f) : BB_FS_DEF;
    bible.activeVerse = 0; bible.tab = 'read'; bible.filter = 'all'; bible.err = '';
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    paintBibleTabCount();
    var mark = bibleMarkGet();
    if (!bible.idx) {
      renderBible();
      bibleIndex().then(function () {
        if (!dlg.open) return;
        var m = mark || { book: 1, chapter: 1, verse: 0, scrollY: 0 };
        bibleOpenChapter(m.book, m.chapter, { restore: m });
      }).catch(function () { if (dlg.open) renderBible(); });
      return;
    }
    var m2 = mark || { book: bible.book, chapter: bible.chapter, scrollY: 0 };
    if (bible.chapterData && m2.book === bible.book && m2.chapter === bible.chapter) {
      renderBible();
      bibleAfterChapter({ restore: m2 });
    } else {
      bibleOpenChapter(m2.book, m2.chapter, { restore: m2 });
    }
  }

  function openNews() {
    var dlg = $('newsDlg'); if (!dlg) return;
    if (!news.data) loadNews();
    news.votesMode = isLoggedIn() ? 'cloud' : 'local';
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    renderNews();
    newsVotesFetch();
  }

  /* ── 🧠 전략·결정 보드 (strategy-board.json 5탭 · 상단 바 1버튼 · dj14) ──
     · 데이터는 strategy-board.json 하나만 갱신하면 된다 (카드: tab·kicker·title·lead·blocks)
     · block type: pillars · callout · quote · notes · kv · steps · scores · channels · log */
  var strategy = { data: null, loading: false, error: '', tab: lsGet('hub.strategy.tab.v1', '') || '' };
  function stTone(t) { return (t === 'coral' || t === 'green' || t === 'navy' || t === 'gray' || t === 'amber') ? t : 'gray'; }

  function strategyCard(id) {
    var cs = strategy.data ? strategy.data.cards : [];
    for (var i = 0; i < cs.length; i++) if (cs[i].id === id) return cs[i];
    return null;
  }

  function strategyLoad(force) {
    if (strategy.loading) return;
    if (strategy.data && !force) return;
    strategy.loading = true; strategy.error = '';
    if ($('strategyDlg') && $('strategyDlg').open) renderStrategy();
    fetch('./strategy-board.json?ts=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        if (!d || !d.cards || !d.cards.length) throw new Error('empty');
        strategy.loading = false; strategy.data = d;
        if (!strategyCard(strategy.tab)) strategy.tab = d.cards[0].id;
        if ($('strategyDlg') && $('strategyDlg').open) renderStrategy();
      })
      .catch(function () {
        strategy.loading = false;
        if (!strategy.data) strategy.error = '전략 보드를 불러오지 못했어요';
        if ($('strategyDlg') && $('strategyDlg').open) renderStrategy();
      });
  }

  function stBlock(b) {
    if (!b || !b.type) return '';
    var i, j, s = '', it, items;
    if (b.type === 'pillars') {
      items = b.items || [];
      s = '<div class="st-pillars">';
      for (i = 0; i < items.length; i++) {
        it = items[i];
        var lines = '';
        for (j = 0; j < (it.lines || []).length; j++) lines += '<li>' + esc(it.lines[j]) + '</li>';
        s += '<div class="st-pillar tone-' + stTone(it.tone) + '"><div class="st-pillar-top"><span class="st-badge" aria-hidden="true">' + esc(it.badge || '') + '</span><div class="st-pillar-h"><b>' + esc(it.title || '') + '</b>' + (it.meta ? '<span class="st-meta">' + esc(it.meta) + '</span>' : '') + '</div></div>' + (lines ? '<ul class="st-lines">' + lines + '</ul>' : '') + '</div>';
      }
      return s + '</div>';
    }
    if (b.type === 'callout') {
      return '<div class="st-callout tone-' + stTone(b.tone) + '">' + (b.label ? '<span class="st-callout-k">' + esc(b.label) + '</span>' : '') + '<p>' + esc(b.text || '') + '</p></div>';
    }
    if (b.type === 'quote') {
      return '<blockquote class="st-quote">' + (b.label ? '<span class="st-quote-k">' + esc(b.label) + '</span>' : '') + '<p>' + esc(b.text || '') + '</p></blockquote>';
    }
    if (b.type === 'notes') {
      items = b.items || [];
      for (i = 0; i < items.length; i++) s += '<li>' + esc(items[i]) + '</li>';
      return '<section class="st-block">' + (b.title ? '<h3 class="st-h">' + esc(b.title) + '</h3>' : '') + '<ul class="st-notes">' + s + '</ul></section>';
    }
    if (b.type === 'kv') {
      items = b.items || [];
      for (i = 0; i < items.length; i++) {
        it = items[i];
        s += '<div class="st-kv-row tone-' + stTone(it.tone) + '"><dt>' + esc(it.k || '') + '</dt><dd>' + esc(it.v || '') + '</dd></div>';
      }
      return '<section class="st-block">' + (b.title ? '<h3 class="st-h">' + esc(b.title) + '</h3>' : '') + '<dl class="st-kv">' + s + '</dl></section>';
    }
    if (b.type === 'steps') {
      items = b.items || [];
      for (i = 0; i < items.length; i++) {
        it = items[i];
        s += '<li><span class="st-step-n" aria-hidden="true">' + esc(it.n || (i + 1)) + '</span><div><b>' + esc(it.title || '') + '</b>' + (it.desc ? '<p>' + esc(it.desc) + '</p>' : '') + (it.kpi ? '<span class="st-kpi">' + esc(it.kpi) + '</span>' : '') + '</div></li>';
      }
      return '<section class="st-block">' + (b.title ? '<h3 class="st-h">' + esc(b.title) + '</h3>' : '') + '<ol class="st-steps">' + s + '</ol></section>';
    }
    if (b.type === 'scores') {
      items = b.items || [];
      for (i = 0; i < items.length; i++) {
        it = items[i];
        var sc = Number(it.score) || 0, mx = Number(it.max) || 100, pct = Math.max(0, Math.min(100, Math.round(sc / mx * 100)));
        s += '<li class="st-score tone-' + stTone(it.tone) + '"><div class="st-score-top"><b>' + esc(it.name || '') + '</b>' + (it.tag ? '<span class="st-tag ' + stTone(it.tagTone) + '">' + esc(it.tag) + '</span>' : '') + '<span class="st-score-num en">' + esc(sc) + '</span></div><div class="st-score-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' + (it.note ? '<p class="st-score-note">' + esc(it.note) + '</p>' : '') + '</li>';
      }
      return '<ul class="st-scores">' + s + '</ul>';
    }
    if (b.type === 'channels') {
      items = b.items || [];
      for (i = 0; i < items.length; i++) {
        it = items[i];
        s += '<li class="st-chan tone-' + stTone(it.tone) + '"><div class="st-chan-top"><span class="st-chan-name">' + esc(it.name || '') + '</span>' + (it.rank ? '<span class="st-tag ' + stTone(it.tone) + '">' + esc(it.rank) + '</span>' : '') + (it.rhythm ? '<span class="st-chan-rhythm">' + esc(it.rhythm) + '</span>' : '') + '</div>' + (it.role ? '<p class="st-chan-role">' + esc(it.role) + '</p>' : '') + (it.when ? '<span class="st-chan-when">' + esc(it.when) + '</span>' : '') + (it.note ? '<p class="st-chan-note">' + esc(it.note) + '</p>' : '') + (it.gate ? '<div class="st-chan-gate">' + esc(it.gate) + '</div>' : '') + '</li>';
      }
      return '<ul class="st-chans">' + s + '</ul>';
    }
    if (b.type === 'log') {
      items = b.items || [];
      for (i = 0; i < items.length; i++) {
        it = items[i];
        s += '<li><span class="st-status tone-' + stTone(it.tone) + '">' + esc(it.status || '') + '</span><div><b>' + esc(it.title || '') + '</b>' + (it.desc ? '<p>' + esc(it.desc) + '</p>' : '') + '</div></li>';
      }
      return '<ul class="st-log">' + s + '</ul>';
    }
    return '';
  }

  function renderStrategy() {
    var dlg = $('strategyDlg'); if (!dlg) return;
    var tabs = $('stTabs'), body = $('strategyBody'), em = $('stUpdated');
    if (strategy.error) {
      if (tabs) tabs.innerHTML = '';
      if (body) body.innerHTML = '<div class="st-load"><span>⚠️ ' + esc(strategy.error) + '</span><button type="button" data-st-retry>다시 불러오기</button></div>';
      return;
    }
    if (!strategy.data) {
      if (tabs) tabs.innerHTML = '';
      if (body) body.innerHTML = '<div class="st-load"><span class="st-spin" aria-hidden="true"></span><span>전략 보드를 불러오는 중…</span></div>';
      return;
    }
    var d = strategy.data, cs = d.cards, i, ts = '';
    var cur = strategyCard(strategy.tab) || cs[0];
    strategy.tab = cur.id;
    for (i = 0; i < cs.length; i++) {
      ts += '<button class="st-tab' + (cs[i].id === cur.id ? ' on' : '') + '" type="button" role="tab" data-st-tab="' + esc(cs[i].id) + '" aria-selected="' + (cs[i].id === cur.id ? 'true' : 'false') + '">' + esc(cs[i].tab || cs[i].id) + '</button>';
    }
    if (tabs) tabs.innerHTML = ts;
    if (em) {
      if (d.updated_label || d.updated) { em.textContent = d.updated_label || d.updated; em.hidden = false; }
      else em.hidden = true;
    }
    var h = '<div class="st-card"><header>' + (cur.kicker ? '<p class="st-kick">' + esc(cur.kicker) + '</p>' : '') + '<h3 class="st-title">' + esc(cur.title || '') + '</h3>' + (cur.lead ? '<p class="st-lead">' + esc(cur.lead) + '</p>' : '') + '</header>';
    for (i = 0; i < (cur.blocks || []).length; i++) h += stBlock(cur.blocks[i]);
    h += '</div><p class="st-foot">' + esc(d.source || '') + ' · ' + esc(d.updated || '') + ' 기준 · 회의 뒤 strategy-board.json만 갱신</p>';
    if (body) body.innerHTML = h;
  }

  function openStrategy() {
    var dlg = $('strategyDlg'); if (!dlg) return;
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    renderStrategy();
    if (!strategy.loading) strategyLoad(true);
  }

  function strategySetTab(id) {
    if (!strategyCard(id)) return;
    strategy.tab = id;
    lsSet('hub.strategy.tab.v1', id);
    renderStrategy();
    var b = $('strategyBody'); if (b) b.scrollTop = 0;
  }

  /* ── 이벤트 ────────────────────────────────────────────────────────── */
  function setPeriod(p) {
    ui.period = p; lsSet(LS.ui, ui);
    renderView(); paintChrome();
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function setTab(name) {
    if (!TAB_LABEL[name]) return;
    ui.tab = name;
    ui.day = null;
    if (name === 'today') ui.period = 'd';
    else if (name === 'work' || name === 'content') ui.period = 'm';
    lsSet(LS.ui, ui);
    paintClock(); paintChrome(); renderView();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function toggleDetail(id) {
    var art = null;
    var all = document.querySelectorAll('#view .task');
    for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-id') === id) art = all[i];
    if (!art) return;
    var det = art.querySelector('.task-detail');
    var main = art.querySelector('.task-main');
    var btn = art.querySelector('button.task-go[data-act="open"]');
    if (!det && !btn) return;
    var willOpen = !(main && main.getAttribute('aria-expanded') === 'true');
    if (main) main.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (btn) btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    art.classList.toggle('open', willOpen);
    if (det) det.hidden = !willOpen;
    /* 같은 화면의 다른 행은 접기 (한 번에 하나만) */
    for (var j = 0; j < all.length; j++) {
      if (all[j] === art) continue;
      if (all[j].classList.contains('open')) {
        all[j].classList.remove('open');
        var d2 = all[j].querySelector('.task-detail'); if (d2) d2.hidden = true;
        var m2 = all[j].querySelector('.task-main'); if (m2) m2.setAttribute('aria-expanded', 'false');
      }
    }
  }

  function findTask(id) { for (var i = 0; i < tasks.length; i++) if (tasks[i].id === id) return tasks[i]; return null; }

  function setDone(id, want) {
    var tk = findTask(id); if (!tk) return;
    var t = today(), occ = occKey(tk, t), k = dKey(id, occ);
    if (want) {
      doneMap[k] = { task_id: id, occurrence_key: occ, done_at: new Date().toISOString(), note: '' };
      dirty.done[k] = 'set';
    } else {
      delete doneMap[k];
      dirty.done[k] = 'del';
    }
    lsSet(LS.dirty, dirty);
    paintAll();
    if (isLoggedIn()) scheduleSync();
    toast(want ? '완료 — 저장했어요' + (isLoggedIn() ? ' · 동기화 중' : '') : '되돌렸어요');
  }

  function decideProposal(id, status) {
    var p = null;
    for (var i = 0; i < proposals.length; i++) if (proposals[i].id === id) p = proposals[i];
    if (!p) return;
    p.status = status;
    p.decided_at = status === 'pending' ? null : new Date().toISOString();
    if (isLoggedIn()) { dirty.prop[id] = true; lsSet(LS.dirty, dirty); scheduleSync(); }
    paintAll();
    toast(status === 'pending' ? '다시 검토로 되돌렸어요' : STATUS_LABEL[status] + ' — 저장했어요' + (isLoggedIn() ? ' · 동기화 중' : ''));
  }

  function renderView() {
    var el = $('view'); if (!el) return;
    var tab = ui.tab;
    if ($('viewTitle')) $('viewTitle').textContent = (tab === 'today' && ui.day) ? dayTitle(ui.day) : (TAB_LABEL[tab] || '');
    if (tab === 'project') el.innerHTML = renderProjects();
    else if (tab === 'proposal') el.innerHTML = renderProposals();
    else if (tab === 'today') el.innerHTML = renderToday();
    else el.innerHTML = renderDomain(tab);
  }

  /* ── 말씀 (KST 날짜별 1구절 · 누르면 다른 말씀으로 넘기기 · dj12: 구절 → 장절) ── */
  function renderVerse() {
    var V = window.HUB_VERSES || [];
    var bar = $('verseBar'), txt = $('verseText'), ref = $('verseRef');
    if (!bar) return;
    if (!V.length || !txt || !ref) { bar.hidden = true; return; }
    bar.hidden = false;
    var t = today();
    var dayIdx = Math.floor((parseD(t) - Date.UTC(+t.slice(0, 4), 0, 1)) / 86400000);
    var i = ((dayIdx % V.length) + V.length + (dock.verseShift || 0)) % V.length;
    var v = V[i] || {};
    if (txt.textContent !== v.t) txt.textContent = v.t || '';
    if (ref.textContent !== v.r) ref.textContent = v.r || '';
    bar.setAttribute('aria-label', (v.t || '') + ' — ' + (v.r || '') + '. 다른 말씀 보기');
  }

  function paintClock() {
    var d = new Date(), t = kstDate(d), p = t.split('-');
    if ($('tcDate')) $('tcDate').textContent = p[0] + '.' + p[1] + '.' + p[2] + ' ' + fmtWD(t);
    if ($('tcTime')) $('tcTime').textContent = kstHM(d);
    var md = $('mDate');
    if (md) md.textContent = ui.day ? ((+ui.day.slice(5, 7)) + '월 ' + (+ui.day.slice(8, 10)) + '일 ' + fmtWD(ui.day) + '요일') : ((+p[1]) + '월 ' + (+p[2]) + '일 ' + fmtWD(t) + '요일');
    renderVerse();
  }

  function paintChrome() {
    var c = navCounts();
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
      var name = b.getAttribute('data-tab');
      b.classList.toggle('on', name === ui.tab);
      if (name === ui.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-count]'), function (el) {
      var k = el.getAttribute('data-count'); var v = c[k] || 0;
      el.textContent = (k === 'project' || v > 0) ? String(v) : '';
    });
    Array.prototype.forEach.call(document.querySelectorAll('.seg [data-period]'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-period') === ui.period);
    });
    renderStrip();
  }

  function paintSync() {
    var st = sync.state;
    var text = st === 'synced' ? '동기화됨' : st === 'syncing' ? '동기화 중…' : st === 'needs_sql' ? '서버 준비 전' : st === 'error' ? '오프라인' : '로그인';
    var btn = $('syncBtn'), lbl = $('syncLabel');
    if (btn) btn.setAttribute('data-state', st);
    if (lbl) lbl.textContent = text;
  }

  function paintAll() {
    paintClock(); paintChrome(); paintSync(); renderView(); paintSide(); renderDock();
  }

  function bindStatic() {
    /* 게이트 — 구글 원클릭 */
    $('gateGoogle').addEventListener('click', function () {
      var btn = $('gateGoogle');
      if (btn) { btn.disabled = true; }
      gateMsg('Google 로그인으로 이동 중…', '');
      signInWithGoogle();
    });

    /* 게이트 — 보조 매직링크 */
    $('gateForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var em = ($('gateEmail') && $('gateEmail').value || '').trim();
      var btn = $('gateSend');
      if (btn) { btn.disabled = true; btn.textContent = '보내는 중…'; }
      gateMsg('', '');
      sendMagicLink(em).then(function (r) {
        if (btn) { btn.disabled = false; btn.textContent = '매직링크 보내기'; }
        if (r.ok) { lsSet(LS.email, em.toLowerCase()); gateMsg('메일함을 확인하세요 — 링크를 누르면 이 화면으로 돌아옵니다.', 'ok'); }
        else gateMsg(r.message || '보내지 못했어요', 'err');
      });
    });

    /* 탭 (NAV + 하단 탭바) */
    document.addEventListener('click', function (ev) {
      var tb = ev.target.closest('[data-tab]');
      if (tb && !tb.hasAttribute('data-act')) { setTab(tb.getAttribute('data-tab')); return; }
    });

    /* 본문 클릭 위임 */
    $('view').addEventListener('click', function (ev) {
      var el = ev.target.closest('[data-act]'); if (!el) return;
      var act = el.getAttribute('data-act'), id = el.getAttribute('data-id');
      if (act === 'toggle') {
        var want = !el.getAttribute('aria-checked').includes('true');
        setDone(id, want); return;
      }
      if (act === 'undo') { setDone(id, false); return; }
      if (act === 'open') { toggleDetail(id); return; }
      if (act === 'copy') {
        var tk = findTask(id); if (!tk) return;
        var evd = tk.evidence || {};
        var text = evd.copy_text || '';
        if (!text && evd.copy_html) { var d = document.createElement('div'); d.innerHTML = evd.copy_html; text = d.textContent || ''; }
        copyRich(text, evd.copy_html || '').then(function (ok) { toast(ok ? '복사했어요 — 바로 붙여넣기 하세요' : '복사하지 못했어요. 길게 눌러 직접 복사해 주세요'); });
        return;
      }
      if (act === 'decide') { decideProposal(id, el.getAttribute('data-decision')); return; }
      if (act === 'period') { setPeriod(el.getAttribute('data-period')); return; }
      if (act === 'report') { openReport(); return; }
      if (act === 'toggle-week') { ui.weekOpen = !ui.weekOpen; renderView(); return; }
      if (act === 'day-clear') { ui.day = null; paintClock(); paintChrome(); renderView(); return; }
      if (act === 'toggle-done') { ui.doneOpen = !ui.doneOpen; renderView(); return; }
    });

    /* 기간 seg (main-head · m-date — #view 밖) */
    document.addEventListener('click', function (ev) {
      var p = ev.target.closest('[data-act="period"]'); if (p) { setPeriod(p.getAttribute('data-period')); }
    });

    /* 주간 스트립 — 날짜 클릭 = 그 날만 보기 · 재클릭 = 해제 (캘린더 ↗ 는 <a target=_blank>) */
    if ($('wkStrip')) $('wkStrip').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-act="day"]'); if (!b) return;
      toggleDay(b.getAttribute('data-day'));
    });

    /* SIDE 위임 */
    $('side').addEventListener('click', function (ev) {
      var el = ev.target.closest('[data-act]'); if (!el) return;
      var act = el.getAttribute('data-act');
      if (act === 'toggle-up') { ui.upMore = !ui.upMore; paintSide(); return; }
      if (act === 'goto-proposal') { setTab('proposal'); return; }
      if (act === 'goto-up') { ui.tab = 'today'; ui.period = 'w'; ui.day = null; lsSet(LS.ui, ui); paintChrome(); renderView(); return; }
      if (act === 'open-sheet') { openSheet(); return; }
    });

    /* NAV 숏컷 독 — 아코디언 4개(하나만 열기) */
    $('nav').addEventListener('click', function (ev) {
      var el = ev.target.closest('[data-act="acc"]'); if (!el) return;
      var k = el.getAttribute('data-acc');
      dock.acc = (dock.acc === k) ? null : k;
      renderDock();
    });
    $('dockToggle').addEventListener('click', function () { setDockOpen(!(dock.open !== false)); });
    initPinReorder();

    /* 말씀 — 누르면 다른 말씀 1개씩 */
    if ($('verseBar')) $('verseBar').addEventListener('click', function () {
      var V = window.HUB_VERSES || []; if (!V.length) return;
      dock.verseShift = (dock.verseShift || 0) + 1;
      renderVerse();
    });

    /* 스트립 아래 — 지난주 이전 밀림 줄(누르면 오늘로) */
    if ($('wkLate')) $('wkLate').addEventListener('click', function () {
      ui.day = null; ui.tab = 'today';
      paintClock(); paintChrome(); renderView();
    });

    /* 숏컷 시트 */
    var dockBackdrop = backdropGuard($('dockSheet'));
    $('dockSheet').addEventListener('click', function (ev) {
      if (dockBackdrop(ev)) { $('dockSheet').close(); return; }
      if (ev.target.closest('[data-sheet-close]')) { $('dockSheet').close(); return; }
      var g = ev.target.closest('[data-sheet-group]'); if (g) { dock.renaming = null; dock.sheetGroup = g.getAttribute('data-sheet-group'); renderSheetDock(); return; }
      var rn = ev.target.closest('[data-rename]'); if (rn) { dock.renaming = rn.getAttribute('data-rename'); renderSheetDock(); return; }
      if (ev.target.closest('[data-rename-cancel]')) { dock.renaming = null; renderSheetDock(); return; }
      var p = ev.target.closest('[data-pin]'); if (p) { togglePin(p.getAttribute('data-pin')); return; }
    });
    $('dockSheet').addEventListener('submit', function (ev) {
      var f = ev.target.closest && ev.target.closest('[data-rename-form]'); if (!f) return;
      ev.preventDefault();
      var id = f.getAttribute('data-rename-form');
      var inp = f.querySelector('input');
      var saved = setShortcutLabel(id, inp ? inp.value : '');
      dock.renaming = null;
      renderDock();
      toast(saved ? '이름을 바꿨어요 — ' + saved : '기본 이름으로 되돌렸어요');
    });
    $('dockSheet').addEventListener('close', function () { dock.renaming = null; });
    document.addEventListener('click', function (ev) {
      var e = ev.target.closest('[data-dock-edit]');
      if (e) { ev.preventDefault(); openDockSheet(true); }
    });

    /* 회사 보고 모달 (문구 · 이미지 복사/저장/공유) */
    var rdlg = $('reportDlg');
    var rdBackdrop = backdropGuard(rdlg);
    rdlg.addEventListener('click', function (ev) {
      if (rdBackdrop(ev)) { rdlg.close(); return; }
      if (ev.target.closest('[data-report-close]')) { rdlg.close(); return; }
      if (ev.target.closest('#rdCopy')) { actReportCopyText(); return; }
      if (ev.target.closest('#rdImgCopy')) { actReportCopyImage(); return; }
      if (ev.target.closest('#rdImgSave')) { actReportSaveImage(); return; }
      if (ev.target.closest('#rdImgShare')) { actReportShareImage(); return; }
    });
    rdlg.addEventListener('input', function (ev) {
      var inp = ev.target; if (!inp || !inp.getAttribute) return;
      if (inp.hasAttribute('data-kpi')) { setReportFigure(inp.getAttribute('data-kpi'), inp.value); return; }
      if (inp.hasAttribute('data-note')) { setReportNote(inp.getAttribute('data-note'), inp.value); return; }
      if (inp.id === 'rdMemo') { setReportMemo(inp.value); return; }
      if (inp.id === 'rdDate') { setReportDate(inp.value); return; }
    });
    rdlg.addEventListener('change', function (ev) {
      if (ev.target && ev.target.id === 'rdDate') setReportDate(ev.target.value);
    });
    rdlg.addEventListener('close', function () {
      if (reportImg.timer) { clearTimeout(reportImg.timer); reportImg.timer = null; }
    });
    if ($('rdActions')) $('rdActions').addEventListener('pointerdown', function () {
      /* iOS Safari 는 클립보드 쓰기가 사용자 제스처 안에서 바로 시작돼야 해서 미리 그려 둔다 */
      if (reportImg.dirty || !reportImg.blob) paintReportImage();
    });

    /* AI 드로어 */
    $('aiOpen').addEventListener('click', openAiDrawer);
    $('aiBtnMobile').addEventListener('click', openAiDrawer);
    var aiBackdrop = backdropGuard($('aiDrawer'));
    $('aiDrawer').addEventListener('click', function (ev) {
      if (aiBackdrop(ev)) { $('aiDrawer').close(); return; }
      if (ev.target.closest('[data-ai-close]')) { $('aiDrawer').close(); return; }
    });
    $('aiQ').addEventListener('input', function () { ai.q = this.value; saveAi(); });
    Array.prototype.forEach.call(document.querySelectorAll('.ai-b'), function (b) {
      b.addEventListener('click', function () { openAi(b.getAttribute('data-ai')); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.ai-src-b'), function (b) {
      b.addEventListener('click', function () { ai.src = b.getAttribute('data-src'); saveAi(); paintAi(); });
    });
    $('aiAns').addEventListener('input', function () { ai.answers[ai.src] = this.value; saveAi(); paintAi(); });
    $('aiMerge').addEventListener('click', function () {
      copyRich(mergedPrompt(), null).then(function (ok) { toast(ok ? '통합 프롬프트를 복사했어요 — Claude에 붙여넣으세요' : '복사하지 못했어요'); });
    });
    $('aiClear').addEventListener('click', function () {
      var any = Object.keys(AI_NAMES).some(function (k) { return (ai.answers[k] || '').trim(); });
      if (any && !window.confirm('붙여넣은 답변 4칸을 모두 지울까요?')) return;
      ai.answers = { chatgpt: '', perplexity: '', gemini: '', claude: '' }; saveAi(); paintAi(); toast('답변 칸을 비웠어요');
    });
    $('aiToPickle').addEventListener('click', function () {
      copyText(picklePrompt()).then(function (ok) {
        toast(ok ? '피클에게 보낼 맥락을 복사했어요 — 피클 앱에 붙여넣기' : '복사하지 못했어요');
      });
    });

    /* 집중·휴식 · 찬양 콘티 시트 (좌측 버튼 · 모바일 1줄 · 시트 안 탭 전환) */
    document.addEventListener('click', function (ev) {
      var ab = ev.target.closest && ev.target.closest('[data-audio]');
      if (ab) { openAudio(ab.getAttribute('data-audio')); return; }
      var at = ev.target.closest && ev.target.closest('[data-audio-tab]');
      if (at) { renderAudio(at.getAttribute('data-audio-tab')); return; }
    });
    var adlg = $('audioDlg');
    var audioBackdrop = backdropGuard(adlg);
    if (adlg) adlg.addEventListener('click', function (ev) {
      if (audioBackdrop(ev)) { adlg.close(); return; }
      if (ev.target.closest('[data-audio-close]')) { adlg.close(); return; }
    });

    /* 오늘의 신문 (1면 업무 · 2면 취향 & 결재) */
    document.addEventListener('click', function (ev) {
      var no = ev.target.closest && ev.target.closest('[data-news-open]');
      if (no) { openNews(); return; }
    });
    var ndlg = $('newsDlg');
    var newsBackdrop = backdropGuard(ndlg);
    if (ndlg) ndlg.addEventListener('click', function (ev) {
      if (newsBackdrop(ev)) { ndlg.close(); return; }
      if (ev.target.closest('[data-news-close]')) { ndlg.close(); return; }
      var tab = ev.target.closest('[data-news-tab]');
      if (tab) { news.tab = tab.getAttribute('data-news-tab'); renderNews(); return; }
      if (ev.target.closest('[data-news-reload]')) { loadNews(true); renderNews(); return; }
      var vb = ev.target.closest('[data-vote-btn]');
      if (vb) {
        var li = vb.closest('[data-pick]'); if (!li || !news.data) return;
        var pid = li.getAttribute('data-pick'); var k = vb.getAttribute('data-vote-btn');
        var cur = newsVotesFor(news.data.date)[pid] || '';
        newsSetVote(news.data.date, pid, cur === k ? '' : k);
        paintNewsVotes();
        newsVotePush(news.data.date, pid);
        return;
      }
    });

    /* 🧠 전략·결정 보드 (탑바 🧠 버튼 · strategy-board.json 5탭 · dj14) */
    document.addEventListener('click', function (ev) {
      var so = ev.target.closest && ev.target.closest('[data-strategy-open]');
      if (so) { openStrategy(); return; }
    });
    var sdlg = $('strategyDlg');
    if (sdlg) {
      var strategyBackdrop = backdropGuard(sdlg);
      sdlg.addEventListener('click', function (ev) {
        if (strategyBackdrop(ev)) { sdlg.close(); return; }
        if (ev.target.closest('[data-strategy-close]')) { sdlg.close(); return; }
        var tb = ev.target.closest('[data-st-tab]');
        if (tb) { strategySetTab(tb.getAttribute('data-st-tab')); return; }
        if (ev.target.closest('[data-st-retry]')) { strategyLoad(true); return; }
      });
    }

    /* 성경 통독 (말씀 줄 📖 통독 · 읽기/형광펜 2탭 · bible/*.json 지연 로딩 · dj13) */
    var bdlg = $('bibleDlg');
    if ($('bibleOpen')) $('bibleOpen').addEventListener('click', openBible);
    if (bdlg) {
      var bibleBackdrop = backdropGuard(bdlg);
      bdlg.addEventListener('click', function (ev) {
        if (bibleBackdrop(ev)) { bdlg.close(); return; }
        if (ev.target.closest('[data-bible-close]')) { bdlg.close(); return; }
        var tb = ev.target.closest('[data-bb-tab]');
        if (tb) { bibleSetTab(tb.getAttribute('data-bb-tab')); return; }
        var fb = ev.target.closest('[data-bb-font]');
        if (fb) { bibleSetFont(bible.font + Number(fb.getAttribute('data-bb-font'))); return; }
        var nav = ev.target.closest('[data-bb-nav]');
        if (nav) { bibleGoChapter(Number(nav.getAttribute('data-bb-nav'))); return; }
        if (ev.target.closest('#bbReadBtn')) { bibleToggleRead(); return; }
        if (ev.target.closest('[data-bb-retry]')) { bibleRetry(); return; }
        if (ev.target.closest('[data-bb-go-read]')) { bibleSetTab('read'); return; }
        var hl = ev.target.closest('[data-bb-hl]');
        if (hl) {
          var act = hl.getAttribute('data-bb-hl');
          if (act === 'copy') {
            var cv = bible.activeVerse;
            if (cv) bibleCopyVerse(bible.book, bible.chapter, cv);
            bibleCloseHlBarDom();
            return;
          }
          if (act === 'clear') { bibleHlClear(); return; }
          if (BB_COLORS[act]) { bibleHlSet(act); return; }
          return;
        }
        var vbtn = ev.target.closest('.bb-v');
        if (vbtn) { bibleTapVerse(Number(vbtn.getAttribute('data-v'))); return; }
        var flt = ev.target.closest('[data-bb-filter]');
        if (flt) {
          bible.filter = flt.getAttribute('data-bb-filter') || 'all';
          renderBible();
          var b1 = $('bibleBody'); if (b1) b1.scrollTop = 0;
          return;
        }
        var jmp = ev.target.closest('[data-bb-jump]');
        if (jmp) { bibleJump(jmp.getAttribute('data-bb-jump')); return; }
        var cpy = ev.target.closest('[data-bb-copy]');
        if (cpy) {
          var hc = bibleHlById(cpy.getAttribute('data-bb-copy'));
          if (hc) {
            copyText(bibleCopyLine(hc.bookName, hc.chapter, hc.verse, hc.text)).then(function (ok) {
              toast(ok ? '복사했어요 — ' + hc.bookName + ' ' + hc.chapter + ':' + hc.verse : '복사하지 못했어요');
            });
          }
          return;
        }
        var del = ev.target.closest('[data-bb-del]');
        if (del) { bibleDelHighlight(del.getAttribute('data-bb-del')); return; }
        if (ev.target.closest('#bbSongCopy')) { bibleCopySong(); return; }
        if ($('bbHlBar')) bibleCloseHlBarDom();
      });
      bdlg.addEventListener('change', function (ev) {
        var t = ev.target;
        if (!t || !t.id) return;
        if (t.id === 'bbBook') { bibleOpenChapter(Number(t.value), 1, {}); return; }
        if (t.id === 'bbCh') { bibleOpenChapter(bible.book, Number(t.value), {}); return; }
      });
      bdlg.addEventListener('close', function () {
        bibleCloseHlBarDom();
        if (bible.tab === 'read' && bible.chapterData) bibleSyncBookmarkFromScroll();
      });
    }
    if ($('bibleBody')) $('bibleBody').addEventListener('scroll', bibleOnScroll);

    /* 동기화 시트 */
    $('syncBtn').addEventListener('click', openSheet);
    var sheetBackdrop = backdropGuard($('sheet'), '.sheet-bg');
    $('sheet').addEventListener('click', function (ev) {
      if (ev.target.closest('.sheet-bg')) { if (sheetBackdrop(ev)) closeSheet(); return; }
      if (ev.target.closest('[data-close]')) { closeSheet(); return; }
      var t = ev.target.closest('#syncNow, #signOut'); if (!t) return;
      if (t.id === 'syncNow') { setSheetMsg('동기화 중…', ''); fullSync().then(function () { renderSheet(); }); }
      else if (t.id === 'signOut') signOut();
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

    document.addEventListener('visibilitychange', function () { if (!document.hidden && isLoggedIn()) { fullSync(); prefsFetch(); } });
    window.addEventListener('online', function () { if (isLoggedIn()) { fullSync(); newsFlushPending(); prefsFetch(); } });
  }

  /* ── 시작 ──────────────────────────────────────────────────────────── */
  function boot() {
    session = lsGet(LS.session, null);
    var savedUi = lsGet(LS.ui, null);
    if (savedUi && TAB_LABEL[savedUi.tab]) { ui.tab = savedUi.tab; ui.period = savedUi.period === 'w' || savedUi.period === 'm' ? savedUi.period : 'd'; }
    ui.day = null;
    var savedAi = lsGet(LS.ai, null);
    if (savedAi) {
      ai.q = savedAi.q || '';
      ai.src = AI_NAMES[savedAi.src] ? savedAi.src : 'chatgpt';
      ai.answers = Object.assign({ chatgpt: '', perplexity: '', gemini: '', claude: '' }, savedAi.answers || {});
    }
    var d0 = lsGet(LS.dirty, null); if (d0) dirty = { done: d0.done || {}, prop: d0.prop || {} };
    var pp0 = lsGet(LS.prefsPending, null); if (pp0 && typeof pp0 === 'object' && !Array.isArray(pp0)) prefsPending = pp0;
    report = loadReport();
    dock.labels = shortcutLabels();

    bindStatic();
    paintClock();
    paintAi();
    clockTimer = setInterval(function () { paintClock(); }, 30000);

    var redir = handleAuthRedirect();
    if (redir && redir.denied) { showGate(redir.error, 'err'); return; }
    if (isLoggedIn() && !isOwnerSession(session)) { rejectNonOwner(); return; }
    if (isLoggedIn()) enterApp(!!(redir && redir.ok));
    else showGate(redir && redir.error ? redir.error : '', redir && redir.error ? 'err' : '');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
