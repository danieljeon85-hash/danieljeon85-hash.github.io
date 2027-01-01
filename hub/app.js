/* ════════════════════════════════════════════════════════════════════════
   DaniL.J · 단 12:3 — app.js  (2027-01-01 · MVP 1단계)
   · 공개 정적 시드(tasks.json) + localStorage = 로그인 없이 바로 동작
   · 로그인(이메일 매직링크 → Supabase bps-incheon-free)하면 hub_* 4테이블과 동기화
     (hub_tasks · hub_done · hub_proposals · hub_public_summary — 소유자 RLS)
   · 브라우저에는 anon 공개 키만 사용 (service_role · ANTHROPIC_API_KEY 없음)
   · 고객 실명·전화번호·계약 금액·개인 잔고는 어디에도 저장하지 않습니다.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── Supabase 연결 정보 (work/bps-supabase/README.md · bps-tools/cloud.js 와 동일) ── */
  var CFG = {
    url: 'https://biafggoqmogxfqnveouw.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJpYWZnZ29xbW9neGZxbnZlb3V3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2NTUyNzgsImV4cCI6MjExNDIzMTI3OH0.Ejhmw_b1On9X0d5FggaELLVfithHuv3xs9AqLODQEg8',
    project: 'bps-incheon-free',
    projectRef: 'biafggoqmogxfqnveouw',
    seed: './tasks.json',
    sqlFile: './001_hub_tables_rls.sql'
  };

  var LS = {
    tasksCache: 'hub.tasks.v1', done: 'hub.done.v1', proposals: 'hub.proposals.v1', summary: 'hub.summary.v1',
    session: 'hub.session.v1', ai: 'hub.ai.v1', ui: 'hub.ui.v1', dirty: 'hub.dirty.v1', seedAt: 'hub.seedAt.v1', email: 'hub.email.v1'
  };

  var DOMAIN_LABEL = { work: '업무', content: '콘텐츠', project: '프로젝트', life: '생활' };
  var CADENCE_LABEL = { once: '1회', daily: '매일', weekly: '매주', monthly: '매월' };
  var STATUS_LABEL = { pending: '승인 대기', approved: '승인됨', hold: '보류', rejected: '거절' };
  var AI_NAMES = { chatgpt: 'ChatGPT', perplexity: 'Perplexity', gemini: 'Gemini', claude: 'Claude' };
  var AI_URL = {
    chatgpt: function (q) { return 'https://chatgpt.com/?q=' + encodeURIComponent(q); },
    perplexity: function (q) { return 'https://www.perplexity.ai/search?q=' + encodeURIComponent(q); },
    gemini: function () { return 'https://gemini.google.com/app'; },
    claude: function (q) { return 'https://claude.ai/new?q=' + encodeURIComponent(q); }
  };
  var LEADS = {
    today: '밀린 일 → 오늘 → 이번 주 순서. 체크하면 바로 저장됩니다.',
    work: '회사 업무 · 일정 — 기한이 지나면 자동으로 밀린 일로 올라옵니다.',
    content: '채널 · 블로그 — 원고, 예약 공개, 계정 설정.',
    project: '빌드업 프로젝트의 단계와 다음 마일스톤.',
    proposal: '피클 · Claude 개선 제안 — 효과와 비용을 보고 승인 · 보류 · 거절.'
  };

  /* ── 상태 ── */
  var seedTasks = [], seedProposals = [], seedUpdatedAt = '', seedLoaded = false;
  var serverTasks = [];
  var tasks = [];
  var doneMap = {};        /* 'taskId|occ' → {task_id, occurrence_key, done_at, note} */
  var proposals = [];
  var summaryMap = {};     /* key → {key, summary, source, updated_at} */
  var session = null;
  var ui = { tab: 'today', period: 'd' };
  var ai = { q: '', answers: { chatgpt: '', perplexity: '', gemini: '', claude: '' }, src: 'chatgpt' };
  var dirty = { done: {}, prop: {} };
  var sync = { state: 'local', error: '', lastSync: null, busy: false };
  var syncTimer = null, toastTimer = null;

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
  function isDesktop() { try { return window.matchMedia('(min-width: 1080px)').matches; } catch (e) { return false; } }
  function toast(msg) {
    var el = $('toast'); if (!el) return;
    el.textContent = msg; el.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2300);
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
  function kstHM(iso) { try { return _hFmt.format(new Date(iso)); } catch (e) { return ''; } }
  function fmtDateTime(iso) { var d = new Date(iso); if (isNaN(d.getTime())) return ''; return fmtMD(kstDate(d)) + ' ' + kstHM(iso); }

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

  /* ── 시드 · 병합 ───────────────────────────────────────────────────── */
  function normTask(x) {
    return {
      id: String(x.id), kind: x.kind || 'task', title: String(x.title || ''), domain: x.domain || 'work',
      cadence: x.cadence || 'once', due: x.due || null, time: x.time || null, status: x.status || 'active',
      priority: Number(x.priority || 2), action: x.action || { type: 'none' }, guide: x.guide || '',
      link: x.link || '', evidence: x.evidence || {}, source: x.source || 'seed',
      sensitivity: x.sensitivity || 'public', sort: Number(x.sort || 100)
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
  function taskToRow(tk, uid) {
    return {
      owner_id: uid, id: tk.id, kind: tk.kind || 'task', title: tk.title, domain: tk.domain || 'work',
      cadence: tk.cadence || 'once', due_date: tk.due || null, due_time: tk.time || null,
      status: tk.status || 'active', priority: tk.priority || 2, action: tk.action || { type: 'none' },
      guide: tk.guide || null, link: tk.link || null, evidence: tk.evidence || {},
      source: tk.source || 'seed', sensitivity: tk.sensitivity || 'public', sort_order: tk.sort || 100
    };
  }
  function rowToProp(r) {
    return {
      id: String(r.id), ref: r.ref || '', title: r.title, area: r.area || '', body: r.body || '',
      benefit: r.benefit || '', cost: r.cost || '', status: r.status || 'pending',
      decision_note: r.decision_note || '', decided_at: r.decided_at || null, source: r.source || 'pickle'
    };
  }

  function mergeTasks() {
    var out = seedTasks.map(clone);
    var idx = {};
    out.forEach(function (x) { idx[x.id] = x; });
    serverTasks.forEach(function (st) {
      if (idx[st.id]) {                       /* 공개 시드가 정본 · 서버의 보관(status)만 반영 */
        if (st.status && st.status !== 'active') idx[st.id].status = st.status;
        return;
      }
      out.push(st);                           /* 비공개 · 추가 항목은 서버에만 존재 */
    });
    tasks = out.filter(function (x) { return x.status !== 'archived'; });
  }

  /* ── 복사 (서식 텍스트/HTML + 평문 폴백) ───────────────────────────── */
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

  /* ── 인증 (이메일 매직링크 · bps-tools cloud.js 와 같은 방식) ──────── */
  function b64jwt(token) {
    try {
      var part = String(token || '').split('.')[1]; if (!part) return null;
      var s = part.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
      var bin = atob(s), bytes = [];
      for (var i = 0; i < bin.length; i++) bytes.push('%' + ('00' + bin.charCodeAt(i).toString(16)).slice(-2));
      return JSON.parse(decodeURIComponent(bytes.join('')));
    } catch (e) { return null; }
  }
  function isLoggedIn() { return !!(session && session.accessToken && session.userId); }
  function saveSession(s) { session = s || null; lsSet(LS.session, session); }

  function handleAuthRedirect() {
    var h = location.hash || '';
    if (h.indexOf('access_token=') === -1 && h.indexOf('error_description=') === -1 && h.indexOf('error=') === -1) return null;
    var p = {};
    h.replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i < 0) return;
      p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
    });
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (p.error_description || p.error || p.error_code) return { error: p.error_description || p.error_code || p.error || '로그인 링크가 만료됐어요' };
    if (!p.access_token) return null;
    var c = b64jwt(p.access_token) || {};
    saveSession({
      accessToken: p.access_token, refreshToken: p.refresh_token || '',
      expiresAt: p.expires_at ? Number(p.expires_at) * 1000 : (Date.now() + 3600 * 1000),
      userId: c.sub || '', email: c.email || '', ts: Date.now()
    });
    if (session.email) lsSet(LS.email, session.email);
    return { ok: true };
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
        if (res.status === 422) msg = '지금은 이 주소로 로그인 링크를 보낼 수 없어요. (' + msg + ')';
        return { ok: false, status: res.status, message: msg };
      });
    }).catch(function () { return { ok: false, message: '네트워크 오류 — 연결을 확인해 주세요.' }; });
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
    if (!isLoggedIn()) { sync.state = 'local'; paintSync(); return false; }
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
        else if (err.status === 401 || err.status === 403) { sync.state = 'error'; sync.error = '로그인이 만료됐어요. 다시 로그인해 주세요.'; }
        else { sync.state = 'error'; sync.error = err.message || '동기화 오류'; }
        paintSync(); renderSheet();
        return false;
      }

      /* 첫 로그인: 서버가 비어 있으면 공개 시드(할 일 · 제안)를 hub_* 로 올립니다 */
      if (!srvTasks.length && seedTasks.length) {
        await api('/rest/v1/hub_tasks?on_conflict=owner_id,id', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: seedTasks.map(function (t) { return taskToRow(t, uid); })
        });
        srvTasks = await api('/rest/v1/hub_tasks?select=*&order=sort_order.asc');
      }
      var srvProps = await api('/rest/v1/hub_proposals?select=*&order=id.asc');
      if (!srvProps.length && seedProposals.length) {
        await api('/rest/v1/hub_proposals?on_conflict=owner_id,id', {
          method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: seedProposals.map(function (p) {
            return { owner_id: uid, id: p.id, ref: p.ref || null, title: p.title, area: p.area || null, body: p.body || null,
              benefit: p.benefit || null, cost: p.cost || null, status: p.status || 'pending', source: p.source || 'seed' };
          })
        });
        srvProps = await api('/rest/v1/hub_proposals?select=*&order=id.asc');
      }

      /* 로그인 전 · 오프라인에 쌓인 완료 체크 / 제안 결정을 먼저 올립니다 */
      await flushDirty(uid);

      var srvDone = await api('/rest/v1/hub_done?select=*&order=done_at.desc');
      srvProps = await api('/rest/v1/hub_proposals?select=*&order=id.asc');
      var srvSummary = await api('/rest/v1/hub_public_summary?select=*');

      serverTasks = srvTasks.map(rowToTask); mergeTasks();

      var dm = {};
      srvDone.forEach(function (r) { dm[dKey(r.task_id, r.occurrence_key)] = { task_id: r.task_id, occurrence_key: r.occurrence_key, done_at: r.done_at, note: r.note || '' }; });
      doneMap = dm; lsSet(LS.done, doneMap);

      proposals = srvProps.map(rowToProp); lsSet(LS.proposals, proposals);

      var sm = {};
      srvSummary.forEach(function (r) { sm[r.key] = { key: r.key, summary: r.summary || {}, source: r.source || '', updated_at: r.updated_at || null }; });
      summaryMap = sm; lsSet(LS.summary, summaryMap);

      sync.state = 'synced'; sync.error = ''; sync.lastSync = new Date().toISOString();
      sync.busy = false;
      sheetMsg = { text: '', cls: '' };
      paintAll(); renderSheet();
      return true;
    } catch (err) {
      sync.busy = false; sync.state = 'error'; sync.error = (err && err.message) || '동기화 오류';
      sheetMsg = { text: '', cls: '' };
      paintSync(); renderSheet();
      return false;
    }
  }

  function signOut() {
    if (isLoggedIn()) {
      try { fetch(CFG.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + session.accessToken } }).catch(function () {}); } catch (e) {}
    }
    saveSession(null);
    dirty = { done: {}, prop: {} }; lsSet(LS.dirty, dirty);
    serverTasks = []; summaryMap = {}; lsSet(LS.summary, null);
    mergeTasks();
    sync.state = 'local'; sync.error = ''; sync.lastSync = null;
    paintAll(); renderSheet();
    toast('로그아웃했어요. 이 기기 로컬 모드로 계속 동작합니다.');
  }

  /* ── 완료 체크 · 되돌리기 ──────────────────────────────────────────── */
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
    lsSet(LS.done, doneMap); lsSet(LS.dirty, dirty);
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
    lsSet(LS.proposals, proposals);
    if (isLoggedIn()) { dirty.prop[id] = true; lsSet(LS.dirty, dirty); scheduleSync(); }
    paintAll();
    toast(status === 'pending' ? '다시 검토로 되돌렸어요' : STATUS_LABEL[status] + ' — 저장했어요' + (isLoggedIn() ? ' · 동기화 중' : ''));
  }

  /* ── 요약 4칸 ──────────────────────────────────────────────────────── */
  function counts() {
    var t = today();
    var pool = tasks.filter(function (x) { return x.kind === 'task'; });
    var pending = pool.filter(function (x) { return !isDone(x, t); });
    var overdue = pending.filter(function (x) { return x.cadence === 'once' && x.due && x.due < t; });
    var todayL = pending.filter(function (x) { return effDue(x, t) === t && !(x.cadence === 'once' && x.due && x.due < t); });
    return { pool: pool, pending: pending, overdue: overdue, today: todayL };
  }

  function paintSummary() {
    var c = counts(), t = today();
    var domCount = {};
    c.today.forEach(function (x) { domCount[x.domain] = (domCount[x.domain] || 0) + 1; });
    var domStr = Object.keys(domCount).map(function (d) { return (DOMAIN_LABEL[d] || d) + ' ' + domCount[d]; }).join(' · ');

    $('numToday').textContent = String(c.today.length);
    $('subToday').textContent = c.today.length ? domStr : '오늘 몫은 다 했어요';
    $('statToday').setAttribute('data-tone', c.today.length ? 'active' : 'calm');

    $('numOverdue').textContent = String(c.overdue.length);
    if (c.overdue.length) {
      var oldest = c.overdue.slice().sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); })[0];
      $('subOverdue').textContent = diffDays(t, oldest.due) + '일 밀림 · ' + oldest.title;
      $('statOverdue').setAttribute('data-tone', 'alert');
    } else {
      $('subOverdue').textContent = '밀린 일 없음';
      $('statOverdue').setAttribute('data-tone', 'calm');
    }

    var pend = proposals.filter(function (p) { return p.status === 'pending'; }).length;
    $('numPending').textContent = String(pend);
    $('subPending').textContent = pend ? '제안 ' + pend + '건 검토' : '검토할 제안 없음';
    $('statPending').setAttribute('data-tone', pend ? 'active' : 'calm');

    var crm = summaryMap && summaryMap.crm;
    var num = $('numCustomers'), sub = $('subCustomers'), tone = 'calm';
    if (crm && crm.updated_at) {
      var s = crm.summary || {};
      if (s.status === 'failed') { num.textContent = '!'; sub.textContent = 'CRM 점검 실패 · 확인 필요'; tone = 'alert'; }
      else {
        var w = Number(typeof s.waiting === 'number' ? s.waiting : ((s.followups || 0) + (s.new || 0)));
        num.textContent = String(w);
        sub.textContent = '마지막 갱신 ' + fmtDateTime(crm.updated_at);
        tone = w > 0 ? 'active' : 'calm';
      }
    } else { num.textContent = '–'; sub.textContent = 'CRM 적재 전 (2단계)'; }
    num.classList.toggle('is-empty', num.textContent === '–');
    $('statCustomers').setAttribute('data-tone', tone);
  }

  function paintTabs() {
    var c = counts();
    var tabBtn = document.querySelectorAll('#tabs .tab');
    var cur = ui.tab === 'ai' && isDesktop() ? '' : ui.tab;
    for (var i = 0; i < tabBtn.length; i++) tabBtn[i].classList.toggle('on', tabBtn[i].getAttribute('data-tab') === cur);
    var counts_ = {
      today: c.overdue.length + c.today.length,
      work: c.pending.filter(function (x) { return x.domain === 'work'; }).length,
      content: c.pending.filter(function (x) { return x.domain === 'content'; }).length,
      project: tasks.filter(function (x) { return x.kind === 'project'; }).length,
      proposal: proposals.filter(function (p) { return p.status === 'pending'; }).length
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-count]'), function (el) {
      var k = el.getAttribute('data-count'); var v = counts_[k] || 0;
      el.textContent = (k === 'project' || v > 0) ? String(v) : '';
    });
  }

  function paintSync() {
    var st = sync.state;
    var text = st === 'synced' ? '동기화됨' : st === 'syncing' ? '동기화 중…' : st === 'needs_sql' ? '서버 준비 전' : st === 'error' ? '동기화 오류' : '로컬 모드';
    var btn = $('syncBtn'), lbl = $('syncLabel'), foot = $('footSync');
    if (btn) btn.setAttribute('data-state', st);
    if (lbl) lbl.textContent = text;
    if (foot) foot.textContent = text;
    var crm = summaryMap && summaryMap.crm, fc = $('footCrm');
    if (fc) fc.textContent = (crm && crm.updated_at) ? fmtDateTime(crm.updated_at) + (crm.summary && crm.summary.status === 'failed' ? ' · 실패' : '') : '아직 없음';
    var fs = $('footSeed'); if (fs) fs.textContent = seedUpdatedAt ? fmtDateTime(seedUpdatedAt) : '–';
  }

  /* ── 카드 조각 ─────────────────────────────────────────────────────── */
  function byPriority(a, b) {
    return (a.priority || 2) - (b.priority || 2) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || (a.sort || 100) - (b.sort || 100);
  }
  function byDue(a, b) {
    return String(a.due || '9999').localeCompare(String(b.due || '9999')) || byPriority(a, b);
  }

  function dueBadge(tk, t) {
    if (tk.cadence !== 'once') return '<span class="due today">' + esc(CADENCE_LABEL[tk.cadence] || '반복') + '</span>';
    if (!tk.due) return '';
    if (tk.due < t) return '<span class="due overdue">' + diffDays(t, tk.due) + '일 밀림</span>';
    if (tk.due === t) return '<span class="due today">오늘' + (tk.time ? ' ' + esc(tk.time) : '') + '</span>';
    return '<span class="due">' + esc(fmtMD(tk.due)) + (tk.time ? ' ' + esc(tk.time) : '') + '</span>';
  }

  function taskCard(tk, t, opts) {
    opts = opts || {};
    var occ = occKey(tk, t), rec = doneMap[dKey(tk.id, occ)], done = !!rec;
    var over = !done && tk.cadence === 'once' && tk.due && tk.due < t;
    var id = esc(tk.id);
    var html = '<article class="task' + (done ? ' done' : '') + (over ? ' overdue' : '') + '" data-id="' + id + '">';
    html += '<button class="check" type="button" role="checkbox" aria-checked="' + (done ? 'true' : 'false') + '" aria-label="' + esc(tk.title) + ' ' + (done ? '되돌리기' : '완료') + '" data-act="toggle" data-id="' + id + '"></button>';
    html += '<div class="task-body">';
    html += '<div class="t-row"><h3 class="t-title">' + esc(tk.title) + '</h3>' + (done ? '' : dueBadge(tk, t)) + '</div>';

    var chips = '';
    if (opts.showDomain) chips += '<span class="chip domain">' + esc(DOMAIN_LABEL[tk.domain] || tk.domain) + '</span>';
    if (tk.cadence !== 'once') chips += '<span class="chip recur">' + esc(CADENCE_LABEL[tk.cadence]) + '</span>';
    if (tk.source && tk.source !== 'seed') chips += '<span class="chip">' + esc(tk.source) + '</span>';
    if (chips) html += '<div class="meta">' + chips + '</div>';

    if (tk.guide) html += '<p class="guide">' + esc(tk.guide) + '</p>';

    var acts = '';
    if (done) {
      acts += '<div class="done-line"><b>' + esc(fmtDateTime(rec.done_at)) + '</b> 완료 <button class="link-btn" type="button" data-act="undo" data-id="' + id + '">되돌리기</button></div>';
    } else {
      var a = tk.action || {};
      var ev = tk.evidence || {};
      if (a.type === 'copy' && (ev.copy_text || ev.copy_html)) {
        acts += '<button class="btn btn-primary" type="button" data-act="copy" data-id="' + id + '">' + esc(a.label || '복사') + '</button>';
        if (tk.link) acts += '<a class="btn btn-outline" href="' + esc(tk.link) + '" target="_blank" rel="noopener">' + esc(ev.link_label || '링크 열기') + '<span class="btn-arrow">↗</span></a>';
      } else if (a.type === 'link' && tk.link) {
        acts += '<a class="btn btn-primary" href="' + esc(tk.link) + '" target="_blank" rel="noopener">' + esc(a.label || '열기') + '<span class="btn-arrow">↗</span></a>';
      }
    }
    if (acts) html += '<div class="acts">' + acts + '</div>';
    html += '</div></article>';
    return html;
  }

  function secHtml(label, list, cls, inner) {
    return '<section class="sec ' + cls + '"><div class="sec-h"><span class="sec-dot" aria-hidden="true"></span><span class="sec-t">' + esc(label) + '</span><span class="sec-n">' + list.length + '</span></div>' + inner + '</section>';
  }
  function cards(list, t, opts) {
    return '<div class="sec-list">' + list.map(function (tk) { return taskCard(tk, t, opts); }).join('') + '</div>';
  }

  /* ── 본문 렌더 ─────────────────────────────────────────────────────── */
  function renderTaskView(tab) {
    var t = today();
    var dom = tab === 'today' ? null : tab;
    var period = ui.period;
    var pool = tasks.filter(function (x) { return x.kind === 'task' && (!dom || x.domain === dom); });
    var pending = [], doneItems = [];
    pool.forEach(function (x) { if (isDone(x, t)) doneItems.push(x); else pending.push(x); });

    var overdue = pending.filter(function (x) { return x.cadence === 'once' && x.due && x.due < t; }).sort(byPriority);
    var todayL = pending.filter(function (x) { return effDue(x, t) === t && !(x.cadence === 'once' && x.due && x.due < t); }).sort(byPriority);
    var future = pending.filter(function (x) { var d = effDue(x, t); return d && d > t; }).sort(byDue);
    var wEnd = weekEndOf(t), mEnd = monthEndOf(t), wStart = mondayOf(t);

    var html = '<div class="content-head"><div><h1>' + esc({ today: '오늘', work: '업무', content: '콘텐츠' }[tab]) + '</h1>';
    if (tab === 'today') {
      var wk = future.filter(function (x) { return x.due <= wEnd; }).length;
      html += '<p class="content-lead"><b>오늘 ' + todayL.length + '건</b> · 밀림 ' + overdue.length + '건 · 이번 주 ' + wk + '건</p>';
    } else {
      html += '<p class="content-lead">' + esc(LEADS[tab]) + ' · 이번 달 남은 일 ' + (overdue.length + todayL.length + future.filter(function (x) { return x.due <= mEnd; }).length) + '건</p>';
    }
    html += '</div><div class="seg" role="tablist" aria-label="기간 필터">' +
      '<button type="button" class="seg-b' + (period === 'd' ? ' on' : '') + '" data-act="period" data-period="d">일간</button>' +
      '<button type="button" class="seg-b' + (period === 'w' ? ' on' : '') + '" data-act="period" data-period="w">주간</button>' +
      '<button type="button" class="seg-b' + (period === 'm' ? ' on' : '') + '" data-act="period" data-period="m">월간</button>' +
      '</div></div>';

    var opts = { showDomain: !dom };
    var body = '';

    if (overdue.length) body += secHtml('밀린 일', overdue, 'is-overdue', cards(overdue, t, opts));

    if (period === 'd') {
      if (todayL.length) body += secHtml('오늘', todayL, 'is-today', cards(todayL, t, opts));
      var doneD = doneItems.filter(function (x) { var r = doneMap[dKey(x.id, occKey(x, t))]; return r && kstDate(new Date(r.done_at)) === t; }).sort(byPriority);
      if (doneD.length) body += secHtml('오늘 완료', doneD, 'is-done', cards(doneD, t, opts));
      var up = future.filter(function (x) { return x.due <= addDays(t, 7); });
      if (up.length) {
        var rows = up.slice(0, 4).map(function (x) {
          return '<button class="up-row" type="button" data-act="period" data-period="w"><span class="up-date">' + esc(fmtMD(x.due)) + ' ' + fmtWD(x.due) + '</span><span class="up-title">' + esc(x.title) + '</span><span class="up-dom">' + esc(DOMAIN_LABEL[x.domain] || '') + '</span></button>';
        }).join('');
        if (up.length > 4) rows += '<button class="link-btn up-more" type="button" data-act="period" data-period="w">이번 주 전체 ' + up.length + '건 보기 →</button>';
        body += '<section class="sec"><div class="sec-h"><span class="sec-dot" aria-hidden="true"></span><span class="sec-t">이번 주 예고</span><span class="sec-n">' + up.length + '</span></div><div class="up-list">' + rows + '</div></section>';
      }
    } else if (period === 'w') {
      if (todayL.length) body += secHtml('오늘', todayL, 'is-today', cards(todayL, t, opts));
      var thisWeek = future.filter(function (x) { return x.due <= wEnd; });
      if (thisWeek.length) body += secHtml('이번 주 (' + fmtMD(wStart) + '–' + fmtMD(wEnd) + ')', thisWeek, '', cards(thisWeek, t, opts));
      var doneW = doneItems.filter(function (x) { var r = doneMap[dKey(x.id, occKey(x, t))]; return r && kstDate(new Date(r.done_at)) >= wStart; }).sort(byPriority);
      if (doneW.length) body += secHtml('이번 주 완료', doneW, 'is-done', cards(doneW, t, opts));
    } else {
      if (todayL.length) body += secHtml('오늘', todayL, 'is-today', cards(todayL, t, opts));
      var thisWeek2 = future.filter(function (x) { return x.due <= wEnd; });
      if (thisWeek2.length) body += secHtml('이번 주', thisWeek2, '', cards(thisWeek2, t, opts));
      var restMonth = future.filter(function (x) { return x.due > wEnd && x.due <= mEnd; });
      if (restMonth.length) body += secHtml('이번 달', restMonth, '', cards(restMonth, t, opts));
      var later = future.filter(function (x) { return x.due > mEnd; });
      if (later.length) body += secHtml('다음 달 이후', later, '', cards(later, t, opts));
      var doneM = doneItems.filter(function (x) { var r = doneMap[dKey(x.id, occKey(x, t))]; return r && kstDate(new Date(r.done_at)).slice(0, 7) === t.slice(0, 7); }).sort(byPriority);
      if (doneM.length) body += secHtml('이번 달 완료', doneM, 'is-done', cards(doneM, t, opts));
    }

    if (!body) body = '<div class="empty"><b>이 기간에 할 일이 없습니다</b><span>다른 기간을 골라 보거나, 새 할 일이 생기면 알려 주세요.</span></div>';
    return html + body;
  }

  function renderProjects() {
    var list = tasks.filter(function (x) { return x.kind === 'project'; });
    var html = '<div class="content-head"><div><h1>프로젝트</h1><p class="content-lead"><b>' + list.length + '개</b> · ' + esc(LEADS.project) + '</p></div></div>';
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
        out += '<div class="p-links">' + ev.links.map(function (l) { return '<a class="btn btn-outline" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + '<span class="btn-arrow">↗</span></a>'; }).join('') + '</div>';
      }
      return out + '</article>';
    }).join('') + '</div>';
    return html;
  }

  function renderProposals() {
    var pend = proposals.filter(function (p) { return p.status === 'pending'; });
    var rest = proposals.filter(function (p) { return p.status !== 'pending'; });
    var html = '<div class="content-head"><div><h1>제안</h1><p class="content-lead"><b>승인 대기 ' + pend.length + '건</b> · ' + esc(LEADS.proposal) + '</p></div></div>';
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
        out += '<div class="acts"><button class="btn btn-primary" type="button" data-act="decide" data-decision="approved" data-id="' + id + '">승인</button>' +
          '<button class="btn btn-outline" type="button" data-act="decide" data-decision="hold" data-id="' + id + '">보류</button>' +
          '<button class="btn btn-ghost" type="button" data-act="decide" data-decision="rejected" data-id="' + id + '">거절</button></div>';
      } else {
        out += '<div class="acts"><span class="done-line">' + (p.decided_at ? '<b>' + esc(fmtDateTime(p.decided_at)) + '</b> 결정' : '결정됨') +
          ' <button class="link-btn" type="button" data-act="decide" data-decision="pending" data-id="' + id + '">다시 검토</button></span></div>';
      }
      return out + '</article>';
    }).join('') + '</div>';
    return html;
  }

  function renderContent() {
    var el = $('content'); if (!el) return;
    var tab = ui.tab;
    if (tab === 'ai') { if (isDesktop()) tab = 'today'; else return; }
    if (tab === 'project') el.innerHTML = renderProjects();
    else if (tab === 'proposal') el.innerHTML = renderProposals();
    else el.innerHTML = renderTaskView(tab);
  }

  function applyLayout() {
    var lay = $('layout');
    lay.classList.toggle('show-ai', ui.tab === 'ai' && !isDesktop());
  }

  function paintAll() {
    paintSummary(); paintTabs(); paintSync(); renderContent(); applyLayout();
  }

  /* ── AI 질문 패널 ──────────────────────────────────────────────────── */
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

  /* ── 연결 · 동기화 시트 ───────────────────────────────────────────── */
  function openSheet() { sheetMsg = { text: '', cls: '' }; $('sheet').hidden = false; renderSheet(); }
  function closeSheet() { $('sheet').hidden = true; }

  function renderSheet() {
    var body = $('sheetBody'); if (!body || $('sheet').hidden) return;
    var html = '';
    if (isLoggedIn()) {
      var st = sync.state;
      var cls = st === 'synced' ? 'ok' : st === 'error' ? 'err' : 'warn';
      var label = st === 'synced' ? '동기화됨' : st === 'syncing' ? '동기화 중…' : st === 'needs_sql' ? '로그인됨 · 서버 테이블 준비 전' : st === 'error' ? '동기화 오류' : '로그인됨';
      html += '<div class="sheet-state ' + cls + '"><span class="dot"></span><span>' + esc(label) + '</span></div>';
      if (st === 'needs_sql') {
        html += '<p style="margin-top:10px">로그인은 됐지만 <b>hub_*</b> 테이블이 아직 없습니다. Supabase SQL Editor에서 <b>001_hub_tables_rls.sql</b>을 한 번 실행하면 동기화가 켜집니다. 그때까지는 이 기기 로컬 모드로 계속 동작합니다.</p>';
        html += '<div class="sheet-acts"><a class="btn btn-primary btn-sm" href="https://supabase.com/dashboard/project/' + CFG.projectRef + '/sql/new" target="_blank" rel="noopener">SQL Editor 열기 ↗</a>' +
          '<a class="btn btn-outline btn-sm" href="' + CFG.sqlFile + '" target="_blank" rel="noopener">SQL 파일 보기</a>' +
          '<button class="btn btn-ghost btn-sm" type="button" id="syncNow">다시 확인</button></div>';
      } else if (st === 'error') {
        html += '<p style="margin-top:10px">' + esc(sync.error || '동기화에 실패했어요.') + ' — 이 기기 로컬에는 그대로 저장돼 있습니다.</p>';
        html += '<div class="sheet-acts"><button class="btn btn-primary btn-sm" type="button" id="syncNow">다시 시도</button><button class="btn btn-outline btn-sm" type="button" id="signOut">로그아웃</button></div>';
      }
      if (st !== 'error') {
        html += '<div class="sheet-kv"><div><span>계정</span><b>' + esc(session.email || '로그인됨') + '</b></div>' +
          '<div><span>마지막 동기화</span><b>' + esc(sync.lastSync ? fmtDateTime(sync.lastSync) : '–') + '</b></div>' +
          '<div><span>서버 행</span><b>할 일 ' + serverTasks.length + ' · 완료 ' + Object.keys(doneMap).length + ' · 제안 ' + proposals.length + '</b></div></div>';
      }
      if (st === 'needs_sql') html += '<div class="sheet-acts" style="margin-top:12px"><button class="btn btn-ghost btn-sm" type="button" id="signOut">로그아웃</button></div>';
      else if (st !== 'error') html += '<div class="sheet-acts"><button class="btn btn-primary btn-sm" type="button" id="syncNow">지금 동기화</button><button class="btn btn-outline btn-sm" type="button" id="signOut">로그아웃</button></div>';
      html += '<p class="sheet-msg" id="sheetMsg"></p>';
      body.innerHTML = html;
    } else {
      var lastEmail = lsGet(LS.email, '') || '';
      html += '<div class="sheet-state"><span class="dot"></span><span>로컬 모드 — 이 기기에만 저장</span></div>';
      html += '<p style="margin-top:10px">지금은 이 브라우저에만 저장됩니다. 이메일로 로그인하면 PC·폰이 <b>같은 완료 상태</b>를 봅니다. <span class="muted">(Supabase · ' + esc(CFG.project) + ' · 소유자 RLS)</span></p>';
      html += '<div class="sheet-form"><label class="sr-only" for="loginEmail">이메일</label>' +
        '<input class="fld" id="loginEmail" type="email" inputmode="email" autocomplete="email" placeholder="이메일 주소" value="' + esc(lastEmail) + '">' +
        '<button class="btn btn-primary" type="button" id="sendLink" style="height:46px">매직링크 보내기</button></div>';
      html += '<p class="sheet-msg" id="sheetMsg"></p>';
      html += '<p class="muted">메일함에 온 링크를 누르면 이 페이지로 돌아옵니다. 아이폰 홈 화면 앱에서는 Safari 탭으로 열어 로그인하세요.</p>';
      html += '<a class="sheet-link" href="' + CFG.sqlFile + '" target="_blank" rel="noopener">처음 한 번: Supabase에 hub_* 테이블 만들기 (SQL 파일)</a>';
      body.innerHTML = html;
    }
    var msg = $('sheetMsg');
    if (msg && sheetMsg && sheetMsg.text) { msg.textContent = sheetMsg.text; msg.className = 'sheet-msg ' + (sheetMsg.cls || ''); }
  }
  var sheetMsg = { text: '', cls: '' };
  function setSheetMsg(text, cls) { sheetMsg = { text: text || '', cls: cls || '' }; var el = $('sheetMsg'); if (el) { el.textContent = sheetMsg.text; el.className = 'sheet-msg ' + sheetMsg.cls; } }

  /* ── 정적 이벤트 바인딩 ────────────────────────────────────────────── */
  function bindStatic() {
    $('tabs').addEventListener('click', function (ev) {
      var b = ev.target.closest('.tab'); if (!b) return;
      var name = b.getAttribute('data-tab');

      if (name === 'ai') {
        if (isDesktop()) {
          var q = $('aiQ');
          if (q) { try { q.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} q.focus(); }
          toast('AI 질문은 오른쪽 패널에 있어요');
          return;
        }
        ui.tab = 'ai'; lsSet(LS.ui, ui); applyLayout(); paintTabs(); paintAi();
        window.scrollTo(0, 0);
        return;
      }
      ui.tab = name;
      if (name === 'today') ui.period = 'd';
      else if (name === 'work' || name === 'content') ui.period = 'm';
      lsSet(LS.ui, ui);
      applyLayout(); paintTabs(); renderContent();
      try { window.scrollTo(0, 0); } catch (e) {}
    });

    $('content').addEventListener('click', function (ev) {
      var el = ev.target.closest('[data-act]'); if (!el) return;
      var act = el.getAttribute('data-act'), id = el.getAttribute('data-id');
      if (act === 'toggle') { setDone(id, !el.getAttribute('aria-checked').includes('true')); return; }
      if (act === 'undo') { setDone(id, false); return; }
      if (act === 'copy') {
        var tk = findTask(id); if (!tk) return;
        var evd = tk.evidence || {};
        var text = evd.copy_text || '';
        if (!text && evd.copy_html) { var d = document.createElement('div'); d.innerHTML = evd.copy_html; text = d.textContent || ''; }
        copyRich(text, evd.copy_html || '').then(function (ok) { toast(ok ? '복사했어요 — 바로 붙여넣기 하세요' : '복사하지 못했어요. 길게 눌러 직접 복사해 주세요'); });
        return;
      }
      if (act === 'decide') { decideProposal(id, el.getAttribute('data-decision')); return; }
      if (act === 'period') {
        ui.period = el.getAttribute('data-period'); lsSet(LS.ui, ui); renderContent();
        try { window.scrollTo(0, 0); } catch (e) {}
      }
    });

    $('syncBtn').addEventListener('click', openSheet);
    $('sheet').addEventListener('click', function (ev) {
      if (ev.target.closest('[data-close]')) { closeSheet(); return; }
      var t = ev.target.closest('#sendLink, #syncNow, #signOut'); if (!t) return;
      var id = t.id;
      if (id === 'sendLink') {
        var em = ($('loginEmail') && $('loginEmail').value) || '';
        setSheetMsg('보내는 중…', '');
        sendMagicLink(em).then(function (r) {
          if (r.ok) { lsSet(LS.email, String(em).trim().toLowerCase()); setSheetMsg('메일함을 확인하세요 — 링크를 누르면 이 페이지로 돌아옵니다.', 'ok'); }
          else setSheetMsg(r.message || '보내지 못했어요', 'err');
        });
      } else if (id === 'syncNow') {
        setSheetMsg('동기화 중…', '');
        fullSync().then(function () { renderSheet(); });
      } else if (id === 'signOut') {
        signOut();
      }
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

    /* AI 패널 */
    $('aiQ').addEventListener('input', function () { ai.q = this.value; saveAi(); });
    Array.prototype.forEach.call(document.querySelectorAll('.ai-btn'), function (b) {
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

    /* 화면 크기 전환 · 복귀 · 온라인 */
    var wasDesk = isDesktop();
    window.addEventListener('resize', function () {
      var d = isDesktop();
      if (d !== wasDesk) {
        wasDesk = d;
        if (d && ui.tab === 'ai') { ui.tab = 'today'; ui.period = 'd'; lsSet(LS.ui, ui); }
        paintAll();
      }
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && isLoggedIn()) fullSync(); });
    window.addEventListener('online', function () { if (isLoggedIn()) fullSync(); });
  }

  /* ── 시작 ──────────────────────────────────────────────────────────── */
  function boot() {
    session = lsGet(LS.session, null);
    var savedUi = lsGet(LS.ui, null);
    if (savedUi && savedUi.tab) { ui.tab = savedUi.tab; ui.period = savedUi.period || 'd'; }
    var savedAi = lsGet(LS.ai, null);
    if (savedAi) {
      ai.q = savedAi.q || '';
      ai.src = AI_NAMES[savedAi.src] ? savedAi.src : 'chatgpt';
      ai.answers = Object.assign({ chatgpt: '', perplexity: '', gemini: '', claude: '' }, savedAi.answers || {});
    }
    doneMap = lsGet(LS.done, {}) || {};
    var d0 = lsGet(LS.dirty, null); if (d0) dirty = { done: d0.done || {}, prop: d0.prop || {} };
    summaryMap = lsGet(LS.summary, {}) || {};
    var cachedProps = lsGet(LS.proposals, null);
    if (Array.isArray(cachedProps)) proposals = cachedProps;

    var t = today(), p = t.split('-');
    $('todayChip').textContent = p[0] + '.' + p[1] + '.' + p[2] + ' ' + fmtWD(t) + '요일';

    bindStatic();
    paintAi();

    var redir = handleAuthRedirect();

    fetch(CFG.seed, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('seed ' + r.status);
      return r.json();
    }).then(function (j) {
      seedTasks = (j.tasks || []).map(normTask);
      seedProposals = (j.proposals || []).map(function (x) { return rowToProp(x); });
      seedUpdatedAt = j.updated_at || '';
      lsSet(LS.tasksCache, j); lsSet(LS.seedAt, seedUpdatedAt);
      seedLoaded = true;
    }).catch(function () {
      var c = lsGet(LS.tasksCache, null);
      if (c) { seedTasks = (c.tasks || []).map(normTask); seedProposals = (c.proposals || []).map(function (x) { return rowToProp(x); }); seedUpdatedAt = c.updated_at || ''; seedLoaded = true; }
    }).then(function () {
      /* 시드 제안 중 로컬에 없는 새 항목은 더합니다 */
      seedProposals.forEach(function (sp) {
        if (!proposals.some(function (x) { return x.id === sp.id; })) proposals.push(clone(sp));
      });
      lsSet(LS.proposals, proposals);
      mergeTasks();
      paintAll();

      if (redir && redir.error) { sync.state = 'error'; sync.error = redir.error; paintSync(); openSheet(); }
      else if (redir && redir.ok) {
        sync.state = 'syncing'; paintSync();
        fullSync().then(function (ok) { if (ok) toast('로그인 완료 — ' + (session.email || '') + ' 동기화됐어요'); });
      } else if (isLoggedIn()) {
        fullSync();
      }
      if (!seedLoaded) toast('할 일 목록을 불러오지 못했어요 — 연결을 확인해 주세요');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
