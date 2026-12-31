/* ════════════════════════════════════════════════════════════════════════
   인천 BPS Cloud — Supabase Auth(이메일 매직링크) + REST + 내 고객·견적 동기화
   · 프로젝트: bps-incheon-free (ap-northeast-1 Tokyo · Free)  ref: biafggoqmogxfqnveouw
   · 설정이 없거나 로그인 전이어도 앱은 localStorage 로 100% 그대로 동작합니다.
   · 로그인하면 서버 bps_profiles.role 이 BPS_ROLE_GATE 를 구동합니다.
     (master → 마스터 바로가기 · 내 자동화 · #portal 파트너 포털)
   · 두 앱(bps-tools · bps-exec)에 같은 파일이 들어갑니다. (동기화 store 는 bps-tools 만 attach)
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CLOUD_CONFIG = {
    url: 'https://biafggoqmogxfqnveouw.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJpYWZnZ29xbW9neGZxbnZlb3V3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2NTUyNzgsImV4cCI6MjExNDIzMTI3OH0.Ejhmw_b1On9X0d5FggaELLVfithHuv3xs9AqLODQEg8',
    project: 'bps-incheon-free'
  };

  var LS_SESSION = 'bps.cloud.session.v1';
  var LS_PROFILE = 'bps.cloud.profile.v1';
  var LS_SYNC = 'bps.cloud.sync.v1';
  var LS_PENDING_DEL = 'bps.cloud.pendingDel.v1';   /* 20261231-bpssafe01 · 명시적 사용자 삭제 대기열 — 서버 DELETE 는 이 ID 만 */
  var T_PROFILES = 'bps_profiles';
  var T_CUSTOMERS = 'bps_customers';
  var T_QUOTES = 'bps_quotes';

  function readLS(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function writeLS(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function safeGet(k) { try { var r = readLS(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function safeSet(k, v) { writeLS(k, v ? JSON.stringify(v) : null); }
  function configured() { return !!(CLOUD_CONFIG.url && CLOUD_CONFIG.anonKey); }
  function base() { return CLOUD_CONFIG.url.replace(/\/$/, ''); }

  var session = safeGet(LS_SESSION);
  if (session && (!session.accessToken || !session.userId)) session = null;
  var profile = safeGet(LS_PROFILE);
  if (profile && session && profile.user_id !== session.userId) profile = null;

  var store = null;                 /* bps-tools app.js 가 attach */
  var loadProfilePromise = null;
  var syncTimer = null;
  var syncing = false;
  var syncQueued = false;
  var lastSync = safeGet(LS_SYNC) || { userId: null, customers: {}, quotes: {} };
  var listeners = [];
  var localCorrupt = null;   /* 로컬 상태 파싱 실패·손상 사유 — 있으면 sync 는 '서버 pull 전용' 안전 모드 */

  /* ── 20261231-bpssafe01 · 명시적 삭제 대기열(pendingDeletes) ──
     로컬 slice(견적 30건·고객 200명)로 밀려난 항목이나 파싱 실패로 비어 보이는 로컬 목록은
     서버 DELETE 사유가 아니다. 사용자가 확인창에서 삭제를 누른 ID 만 여기에 쌓아 서버에서 지운다. */
  function normalizePendingDel(p) {
    p = (p && typeof p === 'object') ? p : {};
    function ids(a) {
      var out = [], seen = {};
      (Array.isArray(a) ? a : []).forEach(function (x) {
        var s = String(x || '');
        if (s && !seen[s]) { seen[s] = true; out.push(s); }
      });
      return out;
    }
    return { userId: p.userId ? String(p.userId) : null, customers: ids(p.customers), quotes: ids(p.quotes) };
  }
  var pendingDel = normalizePendingDel(safeGet(LS_PENDING_DEL));
  function savePendingDel() { safeSet(LS_PENDING_DEL, pendingDel); }
  function pendingCount(kind) {
    if (kind === 'customers' || kind === 'quotes') return pendingDel[kind].length;
    return pendingDel.customers.length + pendingDel.quotes.length;
  }
  function queueDelete(kind, id) {
    if (kind !== 'customers' && kind !== 'quotes') return false;
    id = String(id || '');
    if (!id) return false;
    if (session && session.userId) {
      if (pendingDel.userId && pendingDel.userId !== session.userId) pendingDel = normalizePendingDel(null);
      pendingDel.userId = session.userId;
    }
    if (pendingDel[kind].indexOf(id) === -1) pendingDel[kind].push(id);
    savePendingDel();
    return true;
  }
  function markLocalCorrupt(reason) {
    localCorrupt = String(reason || 'local-corrupt');
  }
  function clearLocalCorrupt() { localCorrupt = null; }

  /* ── JWT payload ── */
  function decodeJwt(token) {
    try {
      var part = String(token || '').split('.')[1];
      if (!part) return null;
      var s = part.replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      var bin = atob(s);
      var bytes = [];
      for (var i = 0; i < bin.length; i++) bytes.push('%' + ('00' + bin.charCodeAt(i).toString(16)).slice(-2));
      return JSON.parse(decodeURIComponent(bytes.join('')));
    } catch (e) { return null; }
  }

  function saveSession(s) { session = s || null; safeSet(LS_SESSION, session); }
  function saveProfile(p) { profile = p || null; safeSet(LS_PROFILE, profile); }
  function isSignedIn() { return !!(session && session.accessToken && session.userId); }
  function isExpired() { return !session || !session.expiresAt || Date.now() > (Number(session.expiresAt) - 30000); }

  /* ── 프로필 변경 알림 → BPS_ROLE_GATE + 구독자 ── */
  function currentRole() {
    if (profile && profile.role) return profile.role;
    if (isSignedIn()) return 'staff';   /* 로그인했지만 프로필 로딩 전 → 보수적으로 staff */
    return 'public';
  }
  function emitProfile() {
    var role = currentRole();
    var detail = { role: role, profile: profile || null, session: isSignedIn() ? { userId: session.userId, email: session.email } : null };
    listeners.slice().forEach(function (fn) { try { fn(detail); } catch (e) {} });
    try { window.dispatchEvent(new CustomEvent('bps:profile', { detail: detail })); } catch (e) {}
    var gate = window.BPS_ROLE_GATE;
    if (gate && typeof gate.applyRole === 'function') {
      try { gate.applyRole(role === 'public' ? 'public' : role, isSignedIn() ? (profile || null) : null); } catch (e) {}
    }
  }

  /* ── 매직링크 복귀 (#access_token=... / #error_description=...) ── */
  function handleRedirect() {
    if (!configured()) return null;
    var h = location.hash || '';
    if (h.indexOf('access_token=') === -1 && h.indexOf('error_description=') === -1 && h.indexOf('error=') === -1) return null;
    var p = {};
    h.replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i < 0) return;
      p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' '));
    });
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (p.error_description || p.error || p.error_code) {
      return { error: p.error_description || p.error_code || p.error || '로그인 링크가 만료됐어요' };
    }
    if (!p.access_token) return null;
    var claims = decodeJwt(p.access_token) || {};
    saveSession({
      mode: 'supabase',
      accessToken: p.access_token,
      refreshToken: p.refresh_token || '',
      expiresAt: p.expires_at ? Number(p.expires_at) * 1000 : (Date.now() + 3600 * 1000),
      userId: claims.sub || '',
      email: claims.email || '',
      ts: Date.now()
    });
    if (profile && profile.user_id !== session.userId) saveProfile(null);
    return session;
  }

  /* ── 이메일 매직링크 요청 ── */
  function sendMagicLink(email) {
    email = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Promise.resolve({ ok: false, message: '이메일 주소를 확인해 주세요' });
    if (!configured()) return Promise.resolve({ ok: false, message: '클라우드 설정이 없어요' });
    var redirect = location.href.split('#')[0];
    return fetch(base() + '/auth/v1/otp?redirect_to=' + encodeURIComponent(redirect), {
      method: 'POST',
      headers: { apikey: CLOUD_CONFIG.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, create_user: true })
    }).then(function (res) {
      return res.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (res.ok) return { ok: true };
        var msg = (j && (j.msg || j.message || j.error_description || j.error)) || ('오류 ' + res.status);
        if (res.status === 429) msg = '잠시 후 다시 시도해 주세요 (메일 발송 한도)';
        return { ok: false, status: res.status, message: msg };
      });
    }).catch(function () { return { ok: false, message: '네트워크 오류 — 연결을 확인해 주세요' }; });
  }

  function refreshSession() {
    if (!session || !session.refreshToken) return Promise.resolve(null);
    return fetch(base() + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: CLOUD_CONFIG.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refreshToken })
    }).then(function (res) {
      if (!res.ok) throw new Error('refresh ' + res.status);
      return res.json();
    }).then(function (j) {
      if (!j.access_token) throw new Error('no token');
      var claims = decodeJwt(j.access_token) || {};
      saveSession({
        mode: 'supabase', accessToken: j.access_token, refreshToken: j.refresh_token || session.refreshToken,
        expiresAt: Date.now() + (Number(j.expires_in || 3600) * 1000),
        userId: claims.sub || session.userId, email: claims.email || session.email, ts: Date.now()
      });
      return session;
    }).catch(function () { return session; });
  }

  function ensureFresh() {
    if (isSignedIn() && isExpired() && session.refreshToken) return refreshSession();
    return Promise.resolve(session);
  }

  function headers(withAuth) {
    var h = { apikey: CLOUD_CONFIG.anonKey, 'Content-Type': 'application/json' };
    h.Authorization = 'Bearer ' + ((withAuth && session && session.accessToken) ? session.accessToken : CLOUD_CONFIG.anonKey);
    return h;
  }

  function api(path, opts) {
    opts = opts || {};
    return ensureFresh().then(function () {
      return fetch(base() + path, {
        method: opts.method || 'GET',
        headers: Object.assign(headers(isSignedIn()), opts.headers || {}),
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
    }).then(function (res) {
      return res.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (!res.ok) {
          var err = new Error((j && (j.message || j.msg || j.error_description || j.error)) || ('http ' + res.status));
          err.status = res.status; err.body = j;
          throw err;
        }
        return j;
      });
    });
  }

  /* ── 내 프로필(서버 role) 불러오기 ── */
  function loadProfile() {
    if (!isSignedIn()) { saveProfile(null); emitProfile(); return Promise.resolve(null); }
    if (loadProfilePromise) return loadProfilePromise;
    loadProfilePromise = ensureFresh().then(function () {
      if (!isSignedIn()) return null;
      return api('/rest/v1/' + T_PROFILES + '?select=*&user_id=eq.' + encodeURIComponent(session.userId)).then(function (rows) {
        if (Array.isArray(rows) && rows.length) return rows[0];
        return api('/rest/v1/rpc/bps_ensure_profile', { method: 'POST', body: { p_name: '' } });
      });
    }).then(function (p) {
      if (p && p.user_id) {
        saveProfile(p);
        emitProfile();
        return p;
      }
      if (profile && profile.user_id === session.userId) { emitProfile(); return profile; }
      emitProfile();
      return null;
    }).catch(function () {
      if (profile && session && profile.user_id === session.userId) { emitProfile(); return profile; }
      emitProfile();
      return null;
    }).then(function (r) { loadProfilePromise = null; return r; });
    return loadProfilePromise;
  }

  function signOut() {
    if (isSignedIn()) {
      try {
        fetch(base() + '/auth/v1/logout', { method: 'POST', headers: { apikey: CLOUD_CONFIG.anonKey, Authorization: 'Bearer ' + session.accessToken } }).catch(function () {});
      } catch (e) {}
    }
    saveSession(null);
    saveProfile(null);
    emitProfile();
  }

  /* ══════════════════════════════════════════════════════════════════════
     내 고객(CRM) · 저장 견적 — 서버 동기화 (bps-tools 전용 store)
     · 로그인 첫 순간: 로컬의 '샘플 아닌' 고객·견적을 서버로 가져옵니다(import).
     · 로컬 편집: 마지막 동기화 스냅샷과 달라진 행만 upsert / 삭제만 delete.
     · 다른 기기 편집: 로컬에서 안 바뀐 행이면 서버 값이 이깁니다.
     ══════════════════════════════════════════════════════════════════════ */
  function cxHash(c) {
    return JSON.stringify([c.name || '', c.phone || '', c.model || '', c.chance || '', c.lastContact || '', c.stage || '', c.memo || '']);
  }
  function qHash(q) { return JSON.stringify(q); }

  function customerRow(c, uid) {
    return {
      id: String(c.id), owner_id: uid,
      name: String(c.name || '').slice(0, 60),
      phone: String(c.phone || '').slice(0, 30),
      interest_model: String(c.model || '').slice(0, 120),
      stage: String(c.stage || 'prospect').slice(0, 30),
      probability: String(c.chance || 'mid').slice(0, 10),
      last_contact: /^\d{4}-\d{2}-\d{2}$/.test(c.lastContact || '') ? c.lastContact : null,
      memo: String(c.memo || '').slice(0, 600),
      is_sample: false,
      updated_at: new Date().toISOString()
    };
  }
  function customerLocal(r) {
    return {
      id: String(r.id), name: r.name || '', phone: r.phone || '', model: r.interest_model || '',
      chance: (r.probability === 'high' || r.probability === 'low') ? r.probability : 'mid',
      lastContact: r.last_contact || '', stage: r.stage || 'prospect', memo: r.memo || '', sample: false
    };
  }
  function quoteRow(q, uid) {
    var created = q.savedAt && !isNaN(Date.parse(q.savedAt)) ? new Date(q.savedAt).toISOString() : new Date().toISOString();
    return {
      id: String(q.id), owner_id: uid,
      customer_name: String(q.customerName || '').slice(0, 60),
      vehicle_label: String(q.vehicleLabel || '').slice(0, 120),
      payload: q,
      created_at: created
    };
  }
  function quoteLocal(r) {
    var baseObj = (r && r.payload && typeof r.payload === 'object') ? r.payload : {};
    var q = Object.assign({}, baseObj);
    q.id = String(r.id);
    if (r.customer_name && !q.customerName) q.customerName = r.customer_name;
    if (r.vehicle_label && !q.vehicleLabel) q.vehicleLabel = r.vehicle_label;
    if (!q.savedAt) q.savedAt = r.created_at || new Date().toISOString();
    return q;
  }

  function notifyLocalChange() {
    if (!store || !isSignedIn()) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { syncTimer = null; syncNow(); }, 900);
  }

  function syncNow() {
    if (!store || !isSignedIn() || !configured()) return Promise.resolve();
    if (syncing) { syncQueued = true; return Promise.resolve(); }
    syncing = true;
    var uid = session.userId;
    var corruptMode = !!localCorrupt;   /* 로컬 손상 → 이번 동기화는 '서버 pull 전용' (업로드·삭제 0) */
    if (pendingDel.userId && pendingDel.userId !== uid) pendingDel = normalizePendingDel(null);
    if (!pendingDel.userId) pendingDel.userId = uid;
    var pendC = {}, pendQ = {};
    pendingDel.customers.forEach(function (id) { pendC[id] = true; });
    pendingDel.quotes.forEach(function (id) { pendQ[id] = true; });
    var local = store.getLocal() || {};
    var localC = {}, localQ = {};
    (local.customers || []).forEach(function (c) { if (c && c.id && !c.sample) localC[c.id] = c; });
    (local.quotes || []).forEach(function (q) { if (q && q.id) localQ[q.id] = q; });
    var prev = (lastSync && lastSync.userId === uid) ? lastSync : { userId: uid, customers: {}, quotes: {} };
    var LIMIT = 1000;

    return Promise.all([
      api('/rest/v1/' + T_CUSTOMERS + '?select=*&owner_id=eq.' + encodeURIComponent(uid) + '&order=updated_at.desc&limit=' + LIMIT),
      api('/rest/v1/' + T_QUOTES + '?select=*&owner_id=eq.' + encodeURIComponent(uid) + '&order=created_at.desc&limit=' + LIMIT)
    ]).then(function (r) {
      var rowsC = r[0] || [], rowsQ = r[1] || [];
      var remoteCComplete = rowsC.length < LIMIT;
      var remoteQComplete = rowsQ.length < LIMIT;
      var remoteC = {}, remoteQ = {};
      rowsC.forEach(function (row) { if (row && row.id && !row.is_sample) remoteC[row.id] = row; });
      rowsQ.forEach(function (row) { if (row && row.id) remoteQ[row.id] = row; });

      var mergedC = {}, mergedQ = {};
      var upC = [], upQ = [];
      var delC = [], delQ = [];
      var nextC = {}, nextQ = {};
      if (!corruptMode) {
        /* 서버 DELETE 는 '사용자가 확인창에서 삭제한' pendingDel ID 만 — 로컬 slice·파싱 실패로는 절대 지우지 않는다 */
        delC = Object.keys(pendC);
        delQ = Object.keys(pendQ);
      }

      /* customers — 규칙: 로컬에 없다고 서버에서 지우지 않는다(서버 → 로컬 pull 우선). */
      Object.keys(remoteC).forEach(function (id) {
        if (pendC[id]) return;                                   /* 사용자가 지운 행 → 서버 삭제 예정, 병합 제외 */
        var rem = remoteC[id], loc = localC[id];
        var remLocal = customerLocal(rem);
        if (!loc || corruptMode) { mergedC[id] = remLocal; nextC[id] = cxHash(remLocal); return; }
        var lh = cxHash(loc), ph = prev.customers[id];
        if (ph === undefined) {
          if (lh !== cxHash(remLocal)) { upC.push(loc); mergedC[id] = loc; nextC[id] = ph; }
          else { mergedC[id] = remLocal; nextC[id] = cxHash(remLocal); }
        } else if (lh !== ph) {
          upC.push(loc); mergedC[id] = loc; nextC[id] = ph;
        } else {
          mergedC[id] = remLocal; nextC[id] = cxHash(remLocal);
        }
      });
      Object.keys(localC).forEach(function (id) {
        if (remoteC[id] || pendC[id]) return;
        var loc = localC[id], lh = cxHash(loc);
        if (corruptMode) { mergedC[id] = loc; return; }          /* 복구 중 — 업로드 보류, 다음 동기화에 upsert */
        if (prev.customers[id] !== undefined && lh === prev.customers[id]) {
          if (remoteCComplete) return;                            /* 다른 기기에서 서버 행이 삭제됨 → 로컬에서도 제거(서버 DELETE 아님) */
          mergedC[id] = loc; nextC[id] = prev.customers[id]; return;  /* 서버 목록이 잘렸을 수 있음 → 로컬 유지·업로드 보류 */
        }
        upC.push(loc); mergedC[id] = loc; nextC[id] = prev.customers[id];
      });

      /* quotes — 같은 규칙 */
      Object.keys(remoteQ).forEach(function (id) {
        if (pendQ[id]) return;
        var rem = remoteQ[id], loc = localQ[id];
        var remLocal = quoteLocal(rem);
        if (!loc || corruptMode) { mergedQ[id] = remLocal; nextQ[id] = qHash(remLocal); return; }
        var lh = qHash(loc), ph = prev.quotes[id];
        if (ph === undefined) {
          if (lh !== qHash(remLocal)) { upQ.push(loc); mergedQ[id] = loc; nextQ[id] = ph; }
          else { mergedQ[id] = remLocal; nextQ[id] = qHash(remLocal); }
        } else if (lh !== ph) {
          upQ.push(loc); mergedQ[id] = loc; nextQ[id] = ph;
        } else {
          mergedQ[id] = remLocal; nextQ[id] = qHash(remLocal);
        }
      });
      Object.keys(localQ).forEach(function (id) {
        if (remoteQ[id] || pendQ[id]) return;
        var loc = localQ[id], lh = qHash(loc);
        if (corruptMode) { mergedQ[id] = loc; return; }
        if (prev.quotes[id] !== undefined && lh === prev.quotes[id]) {
          if (remoteQComplete) return;
          mergedQ[id] = loc; nextQ[id] = prev.quotes[id]; return;
        }
        upQ.push(loc); mergedQ[id] = loc; nextQ[id] = prev.quotes[id];
      });

      store.applyRemote({
        customers: Object.keys(mergedC).map(function (k) { return mergedC[k]; }),
        quotes: Object.keys(mergedQ).map(function (k) { return mergedQ[k]; })
      });
      if (corruptMode) { localCorrupt = null; }   /* 서버 pull 로 로컬 복구 완료 → 다음 동기화부터 정상 */

      var tasks = [];
      var upsertC = function (rows) {
        if (!rows.length) return Promise.resolve(true);
        return api('/rest/v1/' + T_CUSTOMERS + '?on_conflict=id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: rows.map(function (c) { return customerRow(c, uid); })
        }).then(function () { return true; }).catch(function () { return false; });
      };
      var upsertQ = function (rows) {
        if (!rows.length) return Promise.resolve(true);
        return api('/rest/v1/' + T_QUOTES + '?on_conflict=id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: rows.map(function (q) { return quoteRow(q, uid); })
        }).then(function () { return true; }).catch(function () { return false; });
      };
      var delRows = function (table, ids) {
        if (!ids.length) return Promise.resolve(true);
        var or = ids.map(function (id) { return 'id.eq.' + encodeURIComponent(id); }).join(',');
        return api('/rest/v1/' + table + '?or=(' + or + ')&owner_id=eq.' + encodeURIComponent(uid), { method: 'DELETE' })
          .then(function () { return true; }).catch(function () { return false; });
      };

      tasks.push(upsertC(upC).then(function (ok) {
        upC.forEach(function (c) { if (ok) nextC[c.id] = cxHash(c); else if (prev.customers[c.id] === undefined) delete nextC[c.id]; else nextC[c.id] = prev.customers[c.id]; });
      }));
      tasks.push(upsertQ(upQ).then(function (ok) {
        upQ.forEach(function (q) { if (ok) nextQ[q.id] = qHash(q); else if (prev.quotes[q.id] === undefined) delete nextQ[q.id]; else nextQ[q.id] = prev.quotes[q.id]; });
      }));
      tasks.push(delRows(T_CUSTOMERS, delC).then(function (ok) {
        if (ok) {
          if (delC.length) {
            pendingDel.customers = pendingDel.customers.filter(function (id) { return delC.indexOf(id) === -1; });
            savePendingDel();
          }
        } else delC.forEach(function (id) { nextC[id] = prev.customers[id]; });
      }));
      tasks.push(delRows(T_QUOTES, delQ).then(function (ok) {
        if (ok) {
          if (delQ.length) {
            pendingDel.quotes = pendingDel.quotes.filter(function (id) { return delQ.indexOf(id) === -1; });
            savePendingDel();
          }
        } else delQ.forEach(function (id) { nextQ[id] = prev.quotes[id]; });
      }));

      return Promise.all(tasks).then(function () {
        lastSync = { userId: uid, customers: nextC, quotes: nextQ, ts: Date.now() };
        safeSet(LS_SYNC, lastSync);
        emitSyncState();
      });
    }).catch(function () {
      /* 네트워크 오류 — 로컬은 그대로, 다음 기회에 재시도 */
      emitSyncState('offline');
    }).then(function () {
      syncing = false;
      if (syncQueued) { syncQueued = false; return syncNow(); }
    });
  }

  var syncState = 'idle';
  function emitSyncState(s) {
    if (s) syncState = s; else syncState = 'synced';
    try { window.dispatchEvent(new CustomEvent('bps:sync', { detail: { state: syncState, ts: Date.now() } })); } catch (e) {}
  }

  function attachStore(s) {
    store = s || null;
    if (store && isSignedIn()) {
      loadProfile().then(function () { syncNow(); });
    }
  }

  function onProfile(fn) { if (typeof fn === 'function') listeners.push(fn); }

  /* ══════════════════════════════════════════════════════════════════════
     로그인 모달 UI (두 앱 공용 ID: #magicForm #magicEmail #magicSend #magicMsg
     #cloudStatus #cloudWho #cloudWhoSub #cloudSignOut)
     ══════════════════════════════════════════════════════════════════════ */
  function $(id) { return document.getElementById(id); }

  function paintAuthUI() {
    var modal = $('authModal');
    if (!modal) return;
    var signed = isSignedIn();
    var status = $('cloudStatus');
    var who = $('cloudWho'), sub = $('cloudWhoSub');
    var authNote = $('authNote');
    var p = profile;
    if (status) status.hidden = !signed;
    if (signed && p) {
      if (who) who.textContent = (p.name || (session && session.email) || '로그인됨') + ' · ' + (p.role || 'staff');
      if (sub) sub.textContent = (p.title ? p.title + ' · ' : '') + (p.branch || '인천') + ' BPS · ' + (session.email || '');
      var an = $('authName'); if (an) an.textContent = p.name || an.textContent;
      var ar = $('authRole'); if (ar) ar.textContent = (p.title || p.role || '') + ' · ' + (p.branch || '인천') + ' BPS';
      var aa = $('authAv'); if (aa) aa.textContent = String(p.name || '전').charAt(0);
      var nm = $('profNm'); if (nm && p.name) nm.textContent = p.name + ' · ' + (p.title || p.role || '');
      var av = $('profAv'); if (av && p.name) av.textContent = String(p.name).charAt(0);
    } else if (signed) {
      if (who) who.textContent = (session && session.email) || '로그인됨';
      if (sub) sub.textContent = '프로필 불러오는 중…';
    }
    if (authNote && signed && p) {
      authNote.classList.remove('err');
      authNote.textContent = '서버 로그인됨 · 권한 ' + p.role + (p.role === 'master' ? ' (마스터 전용 화면 표시)' : '');
    }
  }

  function toggleMagicForm() {
    var mf = $('magicForm');
    if (!mf) return;
    mf.hidden = !mf.hidden;
    if (!mf.hidden) {
      var e = $('magicEmail');
      if (e) {
        if (!e.value) {
          try {
            var saved = safeGet('bps.cloud.lastEmail.v1');
            e.value = saved || (isSignedIn() && session.email) || '';
          } catch (err) {}
        }
        try { e.focus(); } catch (err) {}
      }
      var note = $('authNote');
      if (note && !isSignedIn()) { note.classList.remove('err'); note.textContent = '이메일로 받은 매직링크를 누르면 바로 로그인돼요 (비밀번호 없음)'; }
    }
  }

  function bindUI() {
    var form = $('magicForm');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var input = $('magicEmail');
        var msg = $('magicMsg');
        var btn = $('magicSend');
        var email = input ? input.value : '';
        if (msg) { msg.classList.remove('err', 'ok'); msg.textContent = '매직링크 보내는 중…'; }
        if (btn) btn.disabled = true;
        sendMagicLink(email).then(function (r) {
          if (btn) btn.disabled = false;
          if (r.ok) {
            try { localStorage.setItem('bps.cloud.lastEmail.v1', String(email).trim().toLowerCase()); } catch (e) {}
            if (msg) { msg.classList.add('ok'); msg.textContent = '메일함에서 매직링크를 눌러 주세요 · ' + String(email).trim(); }
          } else {
            if (msg) { msg.classList.add('err'); msg.textContent = r.message || '전송에 실패했어요'; }
          }
        });
      });
    }
    var out = $('cloudSignOut');
    if (out) {
      out.addEventListener('click', function () {
        signOut();
        var note = $('authNote');
        if (note) { note.classList.remove('err'); note.textContent = '로그아웃했어요 · 이 기기의 저장 데이터는 그대로 남아 있어요'; }
        try { window.dispatchEvent(new CustomEvent('bps:toast', { detail: { message: '로그아웃했어요' } })); } catch (e) {}
      });
    }
    /* 프로필 시트를 열 때마다 최신 상태 반영 */
    var profBtn = $('profBtn');
    if (profBtn) profBtn.addEventListener('click', function () { setTimeout(paintAuthUI, 30); if (isSignedIn()) loadProfile().then(paintAuthUI); });
    onProfile(paintAuthUI);
    window.addEventListener('storage', function (e) {
      if (e.key === LS_PROFILE || e.key === LS_SESSION) { profile = safeGet(LS_PROFILE); session = safeGet(LS_SESSION); paintAuthUI(); emitProfile(); }
    });
  }

  /* ══════════════════════════════════════════════════════════════════════
     Boot
     ══════════════════════════════════════════════════════════════════════ */
  var redirectResult = null;
  function boot() {
    if (!configured()) return;
    redirectResult = handleRedirect();
    if (redirectResult && redirectResult.error) {
      try { window.dispatchEvent(new CustomEvent('bps:auth-error', { detail: redirectResult })); } catch (e) {}
      var note = $('authNote');
      if (note) { note.classList.add('err'); note.textContent = '로그인 링크 오류: ' + redirectResult.error; }
    }
    bindUI();
    emitProfile();
    paintAuthUI();
    if (isSignedIn()) {
      loadProfile().then(function () {
        paintAuthUI();
        if (store) syncNow();
      });
    }
  }

  window.BpsCloud = {
    config: CLOUD_CONFIG,
    configured: configured,
    isSignedIn: isSignedIn,
    getUser: function () { return isSignedIn() ? { userId: session.userId, email: session.email } : null; },
    getProfile: function () { return profile || null; },
    getRole: currentRole,
    sendMagicLink: sendMagicLink,
    signOut: signOut,
    loadProfile: loadProfile,
    refreshProfile: function () { loadProfilePromise = null; return loadProfile(); },
    onProfile: onProfile,
    toggleMagicForm: toggleMagicForm,
    onSync: function (fn) { if (typeof fn === 'function') window.addEventListener('bps:sync', function (e) { fn(e.detail); }); },
    attachStore: attachStore,
    notifyLocalChange: notifyLocalChange,
    syncNow: syncNow,
    queueDelete: queueDelete,
    pendingCount: pendingCount,
    markLocalCorrupt: markLocalCorrupt,
    clearLocalCorrupt: clearLocalCorrupt,
    isLocalCorrupt: function () { return !!localCorrupt; },
    getRedirectResult: function () { return redirectResult; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
