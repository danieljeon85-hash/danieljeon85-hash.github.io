/* ════════════════════════════════════════════════════════════════════════
   Clipko Biz Cloud — Supabase Auth + REST (URL + anon key만 넣으면 바로 연결)
   · 설정이 비어 있으면 로컬(오프라인) 로그인 모드로 동작하고 기록은 localStorage·IndexedDB에 저장됩니다.
   · Supabase 프로젝트 준비: supabase.com → New project (무료) → Settings ▸ API에서 Project URL / anon public key 복사
     → 아래 CLOUD_CONFIG 에 붙여넣기 → SQL Editor에서 clipko-supabase-schema.sql 실행.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var CLOUD_CONFIG = {
    url: 'https://bifbwpthwshxiozkxqkm.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJpZmJ3cHRod3NoeGlvemt4cWttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2MTY3NTMsImV4cCI6MjExNDE5Mjc1M30.e4021uEVmgxGYxnGhqIWgktIbYnavjk2tPOareUOGK0',
    googleOAuth: true  /* Google Cloud(Clipko 프로젝트) OAuth + Supabase Providers ▸ Google 활성화 완료 (2026-12-30) */
  };

  var LS_SESSION = 'clipko.cloud.session.v1';
  var LS_OUTBOX = 'clipko.cloud.outbox.v1';
  var TABLE = 'clipko_jobs';
  var APP = 'clipko-biz';

  function safeGet(key) { try { var r = localStorage.getItem(key); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function safeSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
  function configured() { return !!(CLOUD_CONFIG.url && CLOUD_CONFIG.anonKey); }

  var session = safeGet(LS_SESSION);
  if (session && session.expiresAt && Date.now() > session.expiresAt && !session.refreshToken) session = null;

  function saveSession(s) { session = s; if (s) safeSet(LS_SESSION, s); else { try { localStorage.removeItem(LS_SESSION); } catch (e) {} } }

  function decodeJwtSub(token) {
    try {
      var part = String(token || '').split('.')[1];
      if (!part) return null;
      var json = decodeURIComponent(atob(part.replace(/-/g, '+').replace(/_/g, '/')).split('').map(function (c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      }).join(''));
      return JSON.parse(json);
    } catch (e) { return null; }
  }

  /* OAuth 리다이렉트 복귀 처리 (#access_token=...&refresh_token=...) */
  function handleRedirect() {
    if (!configured()) return null;
    var hash = location.hash || '';
    if (hash.indexOf('access_token=') === -1) return null;
    var p = {};
    hash.replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i < 0) return;
      p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1));
    });
    if (!p.access_token) return null;
    var claims = decodeJwtSub(p.access_token) || {};
    var email = (claims.email || '').toString();
    var meta = claims.user_metadata || {};
    var s = {
      mode: 'supabase',
      provider: (claims.app_metadata && claims.app_metadata.provider) || 'google',
      name: meta.preferred_username || (email ? email.split('@')[0] : '로그인됨'),
      email: email,
      accessToken: p.access_token,
      refreshToken: p.refresh_token || '',
      expiresAt: p.expires_at ? Number(p.expires_at) * 1000 : (Date.now() + 3600 * 1000),
      ts: Date.now()
    };
    saveSession(s);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    return s;
  }

  /* 1탭 로그인 — Supabase가 연결돼 있으면 Google OAuth로, 아니면 기기 로컬 체험 로그인 */
  function signInWithProvider(provider) {
    var p = String(provider || 'Google').toLowerCase();
    if (configured() && CLOUD_CONFIG.googleOAuth && p === 'google') {
      var redirect = location.href.split('#')[0];
      location.href = CLOUD_CONFIG.url.replace(/\/$/, '') + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(redirect);
      return Promise.resolve({ redirecting: true });
    }
    var s = { mode: 'local', provider: provider || 'Google', name: '영진', email: '', ts: Date.now() };
    saveSession(s);
    return Promise.resolve(s);
  }

  function signOut() {
    if (session && session.mode === 'supabase') {
      try {
        fetch(CLOUD_CONFIG.url.replace(/\/$/, '') + '/auth/v1/logout', {
          method: 'POST',
          headers: { apikey: CLOUD_CONFIG.anonKey, Authorization: 'Bearer ' + session.accessToken }
        }).catch(function () {});
      } catch (e) {}
    }
    saveSession(null);
  }

  function getUser() { return session || null; }

  function authHeaders(withSession) {
    var h = { 'Content-Type': 'application/json', apikey: CLOUD_CONFIG.anonKey };
    h.Authorization = 'Bearer ' + ((withSession && session && session.accessToken) ? session.accessToken : CLOUD_CONFIG.anonKey);
    return h;
  }

  function loadOutbox() { var o = safeGet(LS_OUTBOX); return Array.isArray(o) ? o : []; }
  function pushOutbox(row) { var o = loadOutbox(); o.unshift(row); safeSet(LS_OUTBOX, o.slice(0, 50)); }
  function removeOutbox(id) { safeSet(LS_OUTBOX, loadOutbox().filter(function (x) { return x && x.id !== id; })); }

  function rowFromJob(job) {
    var meta = {
      vis: job.vis || null, channel: job.channel || null, music: job.music || null,
      priv: job.priv || null, onlyMe: !!job.onlyMe, ratio: job.ratio || null, tone: job.tone || null,
      sharp: !!job.sharp, memo: job.memo || '', mediaName: job.mediaName || null,
      dur: job.dur == null ? null : job.dur, w: job.w || null, h: job.h || null, size: job.size || null,
      kind: job.kind || 'edit', len: job.len || null, ts: job.ts || Date.now()
    };
    return {
      id: String(job.id), app: job.app || APP, title: job.title || '', caption: job.caption || '',
      mood: job.mood || '', channels: job.channels ? [].concat(job.channels) : (job.channel ? [job.channel] : []),
      media_name: job.mediaName || '', thumb: job.thumb || null, meta: meta,
      created_at: new Date(job.ts || Date.now()).toISOString()
    };
  }

  function saveJob(job) {
    if (!job || !job.id) return Promise.resolve({ ok: false });
    var row = rowFromJob(job);
    if (!configured() || !session || session.mode !== 'supabase') { pushOutbox(row); return Promise.resolve({ ok: true, mode: 'local' }); }
    return fetch(CLOUD_CONFIG.url.replace(/\/$/, '') + '/rest/v1/' + TABLE, {
      method: 'POST',
      headers: Object.assign(authHeaders(true), { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(row)
    }).then(function (res) {
      if (!res.ok) throw new Error('http ' + res.status);
      removeOutbox(row.id);
      return { ok: true, mode: 'supabase' };
    }).catch(function () { pushOutbox(row); return { ok: true, mode: 'queued' }; });
  }

  function deleteJob(id) {
    removeOutbox(id);
    if (!configured() || !session || session.mode !== 'supabase') return Promise.resolve({ ok: true });
    return fetch(CLOUD_CONFIG.url.replace(/\/$/, '') + '/rest/v1/' + TABLE + '?id=eq.' + encodeURIComponent(id), {
      method: 'DELETE', headers: authHeaders(true)
    }).then(function () { return { ok: true }; }).catch(function () { return { ok: false }; });
  }

  function fetchJobs() {
    if (!configured() || !session || session.mode !== 'supabase') return Promise.resolve([]);
    return fetch(CLOUD_CONFIG.url.replace(/\/$/, '') + '/rest/v1/' + TABLE + '?select=*&app=eq.' + APP + '&order=created_at.desc&limit=100', {
      headers: authHeaders(true)
    }).then(function (res) { return res.ok ? res.json() : []; }).catch(function () { return []; });
  }

  window.ClipkoCloud = {
    config: CLOUD_CONFIG,
    configured: configured,
    handleRedirect: handleRedirect,
    signInWithProvider: signInWithProvider,
    signOut: signOut,
    getUser: getUser,
    saveJob: saveJob,
    deleteJob: deleteJob,
    fetchJobs: fetchJobs,
    pendingCount: function () { return loadOutbox().length; }
  };
})();
