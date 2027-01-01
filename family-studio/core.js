/* ══════════════════════════════════════════════════════════════════════════
   Clipko v2 · core — 모드 전환 · 화면 라우팅 · 시트 · 토스트 · BGM(웹 오디오 합성) · 계정
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var CK = window.CK = window.CK || {};
  CK.BUILD = '20270101-v21h';   /* 빌드 표식 — HTML 의 data-build 와 다르면 옛 서비스워커 캐시가 옛 JS 를 내려준 것 */
  var $ = CK.$ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = CK.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  CK.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; });
  };

  /* ── 저장소 키 — 모드별 prefix 완전 분리 ── */
  CK.LS = {
    lastMode: 'clipko_mode_last_v2',
    famRecords: 'clipko_family_records_v1',
    famSettings: 'clipko_family_settings_v1',
    bizRecords: 'clipko_biz_records_v1',
    bizSettings: 'clipko_biz_settings_v1',
    bizComment: 'clipko_biz_comment_v1'
  };
  CK.store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ── 날짜 ── */
  CK.dateLabel = function (d) { d = d || new Date(); return d.getFullYear() + '. ' + (d.getMonth() + 1) + '. ' + d.getDate() + '.'; };
  CK.todayTitle = function () { var d = new Date(); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일의 기록'; };
  CK.uid = function () { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  /* ── 토스트 ── */
  var toastTimer = null;
  CK.toast = function (msg, ms) {
    var el = $('#toast'); if (!el) return;
    el.textContent = msg; el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, ms || 2600);
  };

  /* ── 로딩 오버레이 ── */
  CK.load = {
    show: function (title, sub) {
      $('#loadTitle').textContent = title || '영상을 만들고 있어요';
      $('#loadSub').textContent = sub || '잠시만 기다려 주세요';
      $('#loadBar').style.width = '0%';
      $('#loadOv').hidden = false;
    },
    progress: function (p) { $('#loadBar').style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%'; },
    hide: function () { $('#loadOv').hidden = true; }
  };

  /* ── 시트 ── */
  function anySheetOpen() {
    return ['modeBack', 'capBack', 'detailBack', 'sheetBack'].some(function (id) { var el = $('#' + id); return el && !el.hidden; });
  }
  CK.closeSheets = function () {
    ['modeBack', 'capBack', 'detailBack', 'sheetBack'].forEach(function (id) { var el = $('#' + id); if (el) el.hidden = true; });
    document.body.classList.remove('sheet-open');
    document.body.classList.remove('tray-open');
    CK.stopAllMedia();
    CK.resumeQuiet();
    if (CK.Family && CK.Family.onTrayClosed) { try { CK.Family.onTrayClosed(); } catch (e) {} }
  };
  CK.openSheet = function (html) {
    CK.stopAllMedia();
    var box = $('#sheetBox');
    box.innerHTML = html;
    $('#sheetBack').hidden = false;
    document.body.classList.add('sheet-open');
    var f = box.querySelector('button, [href], input');
    if (f) { try { f.focus({ preventScroll: true }); } catch (e) {} }
  };
  CK.closeSheet = function () { $('#sheetBack').hidden = true; if (!anySheetOpen()) document.body.classList.remove('sheet-open'); CK.stopAllMedia(); CK.resumeQuiet(); };

  /* 범용 안내 시트: {title, sub, body(html), acts:[{label, primary, act}]} */
  CK.notice = function (o) {
    var acts = (o.acts || [{ label: '확인', primary: true, act: 'close' }]).map(function (a, i) {
      return '<button class="btn ' + (a.primary ? 'primary' : '') + '" type="button" data-act-i="' + i + '">' + CK.esc(a.label) + '</button>';
    }).join('');
    CK.openSheet(
      '<h3 id="sheetTitle">' + CK.esc(o.title || '') + '</h3>' +
      (o.sub ? '<p class="ssub">' + CK.esc(o.sub) + '</p>' : '<div style="height:10px"></div>') +
      (o.body ? '<div class="sh-body">' + o.body + '</div>' : '') +
      '<div class="sh-acts">' + acts + '</div>'
    );
    var list = o.acts || [{ label: '확인', primary: true, act: 'close' }];
    $$('#sheetBox [data-act-i]').forEach(function (b) {
      b.addEventListener('click', function () {
        var a = list[Number(b.getAttribute('data-act-i'))];
        if (!a) return;
        if (a.act === 'close' || !a.act) { CK.closeSheet(); }
        else if (typeof a.act === 'function') { a.act(); }
      });
    });
  };
  CK.confirm = function (o) {
    CK.notice({ title: o.title, sub: o.sub, body: o.body, acts: [
      { label: o.cancelLabel || '취소', act: 'close' },
      { label: o.okLabel || '확인', primary: true, act: function () { CK.closeSheet(); o.onOk && o.onOk(); } }
    ] });
  };

  /* ── BGM: 직접 만든 따뜻한 실제 음원(피아노·기타 루프)을 이 기기 안에서만 재생·녹음한다 ──
     · 예전의 짧은 합성 비프를 없애고, 0원으로 보유한 실제 곡을 등파워 루프로 잘라 넣었다
     · 부드러운 페이드 인 / 페이드 아웃으로 시작·종료(영상 길이에 맞춰 자동 페이드 아웃)
     · 소리는 절대 밖으로 나가지 않는다 — 파일은 앱의 assets/bgm/*.m4a */
  CK.BGM = (function () {
    var ctx = null, master = null, recDest = null, src = null, nodeGain = null;
    var playing = false, cur = '', token = 0;
    var buffers = {}, loading = {};
    var TRACK = { cozy: 'warm', calm: 'warm', clean: 'warm', cute: 'bright', fun: 'bright' };
    var FILE = { warm: 'assets/bgm/warm.m4a', bright: 'assets/bgm/bright.m4a' };
    var TRACK_GAIN = { warm: 1.0, bright: 0.9 };

    function ensure() {
      if (ctx) return ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 1;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; }
      return ctx;
    }
    function load(track) {
      if (buffers[track]) return Promise.resolve(buffers[track]);
      if (loading[track]) return loading[track];
      loading[track] = fetch(FILE[track], { cache: 'force-cache' })
        .then(function (r) { if (!r.ok) throw new Error('bgm ' + r.status); return r.arrayBuffer(); })
        .then(function (ab) {
          return new Promise(function (res, rej) { ctx.decodeAudioData(ab, res, rej); });
        })
        .then(function (buf) { buffers[track] = buf; return buf; })
        .catch(function () { delete loading[track]; return null; });
      return loading[track];
    }
    function fadeOut(fade) {
      var s = src, g = nodeGain;
      src = null; nodeGain = null;
      if (!s) return;
      try {
        var now = ctx.currentTime;
        try { g.gain.cancelScheduledValues(now); } catch (e) {}
        try {
          var v0 = Math.max(0.0001, g.gain.value);
          g.gain.setValueAtTime(v0, now);
          g.gain.linearRampToValueAtTime(0.0001, now + fade);
        } catch (e) {}
        s.onended = null;
        try { s.stop(now + fade + 0.03); } catch (e) {}
      } catch (e) {}
    }

    /* start(id, opts) — opts: { duration(초) 있으면 그 길이에 맞춰 페이드 아웃, fadeIn, gain } */
    function start(id, opts) {
      opts = opts || {};
      var c = ensure(); if (!c) return Promise.resolve(false);
      var key = TRACK[id] ? id : 'cozy';
      var track = TRACK[key];
      if (!opts.duration && playing && cur === key) return Promise.resolve(true);
      cur = key;
      /* 사용자 손짓(클릭) 안에서 곧바로 resume — iOS 사파리의 오디오 잠금 해제 */
      try { if (c.state === 'suspended' && c.resume) c.resume(); } catch (e) {}
      var my = ++token;
      return load(track).then(function (buf) {
        if (!buf || my !== token) return false;
        if (c.state === 'suspended' && c.resume) { try { c.resume(); } catch (e) {} }
        fadeOut(0.05);
        var s = c.createBufferSource();
        s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = buf.duration;
        var g = c.createGain();
        var gv = (opts.gain == null ? 1 : opts.gain) * (TRACK_GAIN[track] || 1);
        var t0 = c.currentTime + 0.06;
        var fi = (opts.fadeIn == null ? 0.55 : opts.fadeIn);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(gv, t0 + Math.max(0.05, fi));
        if (opts.duration && opts.duration > 0.8) {
          var fo = Math.min(1.3, Math.max(0.4, opts.duration * 0.16));
          var endAt = Math.max(fi + 0.15, opts.duration - fo);
          g.gain.setValueAtTime(gv, t0 + endAt);
          g.gain.linearRampToValueAtTime(0.0001, t0 + opts.duration - 0.04);
          s.start(t0, 0); s.stop(t0 + opts.duration + 0.01);
        } else {
          s.start(t0, 0);
        }
        s.connect(g); g.connect(master);
        src = s; nodeGain = g; playing = true;
        s.onended = function () { if (src === s) { playing = false; src = null; nodeGain = null; } };
        return true;
      }).catch(function () { return false; });
    }

    return {
      play: function (id, opts) { return start(id, opts); },
      stop: function (fast) { token++; playing = false; fadeOut(fast ? 0.03 : 0.32); },
      /* 어떤 모드·화면·탭으로 옮겨도 소리가 새지 않도록 즉시 끊는다 (오디오 컨텍스트까지 잠금) */
      hardStop: function () {
        token++; playing = false; fadeOut(0.04);
        try { if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend(); } catch (e) {}
      },
      isPlaying: function () { return playing; },
      current: function () { return cur; },
      state: function () { return ctx ? ctx.state : 'none'; },
      /* 녹화용 오디오 스트림 — 같은 소리를 MediaRecorder에도 흘려보낸다 */
      capture: function () {
        var c = ensure(); if (!c) return null;
        try {
          if (!recDest) { recDest = c.createMediaStreamDestination(); master.connect(recDest); }
          return recDest.stream;
        } catch (e) { return null; }
      }
    };
  })();

  /* ── 숨은 소리 차단 — 모든 <video>·<audio>·AudioContext를 즉시 pause + currentTime 정리 + 음소거 ── */
  CK.stopAllMedia = function () {
    try { CK.BGM.hardStop(); } catch (e) {}
    $$('video, audio').forEach(function (m) {
      try { m.pause(); } catch (e) {}
      try { m.muted = true; } catch (e) {}
      try { if (m.currentTime) m.currentTime = 0; } catch (e) {}
      try { m.autoplay = false; } catch (e) {}
    });
    try { if (CK.Family && CK.Family.onMediaStop) CK.Family.onMediaStop(); } catch (e) {}
    try { if (CK.Biz && CK.Biz.onMediaStop) CK.Biz.onMediaStop(); } catch (e) {}
  };
  /* 화면에 보이는 '무음' 미리보기(홈 예시 쇼릴)만 다시 조용히 재생 — 소리는 절대 켜지 않는다 */
  CK.resumeQuiet = function () {
    try { if (CK.mode === 'family' && CK.Family && CK.Family.resumeQuiet) CK.Family.resumeQuiet(); } catch (e) {}
  };

  /* ── 계정 (Supabase · cloud.js) ── */
  CK.cloud = {
    user: function () { try { return window.ClipkoCloud ? ClipkoCloud.getUser() : null; } catch (e) { return null; } },
    signIn: function () {
      try { if (window.ClipkoCloud) { var r = ClipkoCloud.signInWithProvider('Google'); if (r && r.then) r.catch(function () {}); } } catch (e) {}
    },
    signOut: function () { try { if (window.ClipkoCloud) ClipkoCloud.signOut(); } catch (e) {} CK.renderAccount(); CK.toast('로그아웃했어요'); },
    saveJob: function (job) {
      try { if (window.ClipkoCloud && CK.cloud.user()) ClipkoCloud.saveJob(job); } catch (e) {}
    }
  };
  CK.openAccount = function () {
    var u = CK.cloud.user();
    if (u && u.mode === 'supabase') {
      CK.openSheet(
        '<h3 id="sheetTitle">계정</h3>' +
        '<p class="ssub">' + CK.esc(u.email || u.name || '로그인됨') + ' · Google 로그인</p>' +
        '<div class="sh-body"><p>로그인하면 기록(제목·문구)만 계정에 동기화돼요. 사진·영상은 올라가지 않아요.</p></div>' +
        '<div class="sh-acts"><button class="btn" id="acctOut" type="button">로그아웃</button><button class="btn primary" id="acctClose" type="button">닫기</button></div>'
      );
      $('#acctOut').addEventListener('click', function () { CK.cloud.signOut(); CK.closeSheet(); });
      $('#acctClose').addEventListener('click', CK.closeSheet);
    } else if (u) {
      CK.openSheet(
        '<h3 id="sheetTitle">계정</h3>' +
        '<p class="ssub">' + CK.esc(u.name || '체험') + ' · 이 기기 체험 모드</p>' +
        '<div class="sh-body"><p>지금은 이 기기에만 기록이 저장돼요. Google로 로그인하면 기록(제목·문구)만 계정에 동기화돼요.</p></div>' +
        '<div class="sh-acts"><button class="btn" id="acctOut" type="button">로그아웃</button><button class="btn primary" id="acctClose" type="button">닫기</button></div>'
      );
      $('#acctOut').addEventListener('click', function () { CK.cloud.signOut(); CK.closeSheet(); });
      $('#acctClose').addEventListener('click', CK.closeSheet);
    } else {
      CK.openSheet(
        '<h3 id="sheetTitle">계정</h3>' +
        '<p class="ssub">로그인하면 기록(제목·문구)만 계정에 동기화돼요. 사진·영상은 올라가지 않아요.</p>' +
        '<div class="sh-acts"><button class="btn" id="acctClose" type="button">나중에</button><button class="btn primary" id="acctIn" type="button">Google로 로그인</button></div>'
      );
      $('#acctIn').addEventListener('click', function () { CK.closeSheet(); CK.cloud.signIn(); });
      $('#acctClose').addEventListener('click', CK.closeSheet);
    }
  };
  CK.renderAccount = function () {
    var u = CK.cloud.user();
    $$('.avbtn').forEach(function (b) { b.classList.toggle('logged', !!u); });
    var txt = u && u.mode === 'supabase' ? (u.email || u.name || 'Google 로그인') : null;
    var fam = $('#famAcctTxt'), biz = $('#bizAcctTxt'), fl = $('#famLogin'), bl = $('#bizLogin');
    if (fam) fam.textContent = txt ? txt + ' 님으로 로그인했어요.' : '로그인하면 기록(제목·문구)만 계정에 동기화돼요. 사진·영상은 올라가지 않아요.';
    if (biz) biz.textContent = txt ? txt + ' 님으로 로그인했어요.' : '로그인하면 콘텐츠(제목·문구)만 계정에 동기화돼요.';
    if (fl) fl.textContent = u ? '계정' : '로그인';
    if (bl) bl.textContent = u ? '계정' : '로그인';
  };

  /* ── PWA 설치 ── */
  var deferredInstall = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; CK.renderInstall(); });
  CK.renderInstall = function () {
    var fam = $('#famInstall'); if (!fam) return;
    var standalone = false;
    try { standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; } catch (e) {}
    if (standalone) { fam.hidden = true; $('#famInstallNa').hidden = true; return; }
    if (deferredInstall) { fam.hidden = false; $('#famInstallNa').hidden = true; }
    else { fam.hidden = true; $('#famInstallNa').hidden = false; }
  };
  CK.doInstall = function () {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    deferredInstall.userChoice.finally(function () { deferredInstall = null; CK.renderInstall(); });
  };

  /* ── 화면 라우팅 ── */
  CK.SCREENS = ['scrFamHome', 'scrFamTheme', 'scrFamDone', 'scrFamRecords', 'scrFamSettings', 'scrBizCreate', 'scrBizWizard', 'scrBizContents', 'scrBizComments', 'scrBizMore'];
  var TAB_OF = {
    scrFamHome: ['f', 'create'], scrFamTheme: ['f', 'create'], scrFamDone: ['f', 'create'], scrFamRecords: ['f', 'records'], scrFamSettings: ['f', 'settings'],
    scrBizCreate: ['b', 'create'], scrBizWizard: ['b', 'create'], scrBizContents: ['b', 'contents'], scrBizComments: ['b', 'comments'], scrBizMore: ['b', 'more']
  };
  CK.screen = 'scrFamHome';
  CK.go = function (id, opts) {
    opts = opts || {};
    if (id !== CK.screen) CK.stopAllMedia();   /* 탭·화면 이동: 숨은 소리·영상 즉시 정지 */
    if (id !== 'scrFamTheme') {
      var tb = $('#detailBack');
      if (tb) tb.hidden = true;
      document.body.classList.remove('tray-open');
    }
    CK.screen = id;
    document.body.dataset.screen = id;
    CK.SCREENS.forEach(function (s) { var el = document.getElementById(s); if (el) el.hidden = (s !== id); });
    var isFam = id.indexOf('scrFam') === 0;
    $('#famView').hidden = !isFam;
    $('#bizView').hidden = isFam;
    var t = TAB_OF[id] || ['f', 'create'];
    $$('#famNav [data-ftab], #famTabs [data-ftab]').forEach(function (b) { b.classList.toggle('on', t[0] === 'f' && b.getAttribute('data-ftab') === t[1]); });
    $$('#bizNav [data-btab], #bizTabs [data-btab]').forEach(function (b) { b.classList.toggle('on', t[0] === 'b' && b.getAttribute('data-btab') === t[1]); });
    if (!opts.keepScroll) { try { window.scrollTo(0, 0); } catch (e) {} }
    if (opts.focus) { var f = document.getElementById(opts.focus); if (f) { try { f.focus({ preventScroll: true }); } catch (e) {} } }
    /* 가족 첫 화면에 돌아오면 예시 쇼릴을 '무음'으로만 다시 튼다 */
    if (id === 'scrFamHome' && CK.mode === 'family' && CK.Family && CK.Family.resumeQuiet) { try { CK.Family.resumeQuiet(); } catch (e) {} }
  };

  /* ── 모드 전환 ── */
  CK.mode = 'family';
  CK.initialMode = function () {
    var q = '';
    try { q = new URLSearchParams(location.search).get('mode') || ''; } catch (e) {}
    if (q === 'biz' || q === 'family') return q;
    var entry = document.documentElement.getAttribute('data-entry') || '';
    if (entry === 'biz' || /\/clipko-biz(\/|$)/.test(location.pathname)) return 'biz';
    var last = CK.store.get(CK.LS.lastMode, '');
    return last === 'biz' ? 'biz' : 'family';
  };
  function syncUrl(mode) {
    try {
      var u = new URL(location.href);
      var isBizPath = (document.documentElement.getAttribute('data-entry') === 'biz') || /\/clipko-biz(\/|$)/.test(location.pathname);
      if ((mode === 'biz' && !isBizPath) || (mode === 'family' && isBizPath)) u.searchParams.set('mode', mode);
      else u.searchParams.delete('mode');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) {}
  }
  CK.applyMode = function (mode, opts) {
    opts = opts || {};
    CK.stopAllMedia();   /* 모드 전환: 숨은 숏릴·BGM·결과 영상의 소리를 전부 즉시 끊는다 */
    CK.mode = mode;
    document.body.dataset.mode = mode;
    var lab = $('#chipLabel'); if (lab) lab.textContent = (mode === 'biz') ? 'Biz' : '가족';
    if (CK.Family && CK.Family.onModeShow) CK.Family.onModeShow(mode);
    if (CK.Biz && CK.Biz.onModeShow) CK.Biz.onModeShow(mode);
    CK.go(mode === 'biz' ? 'scrBizCreate' : 'scrFamHome');
    if (opts.remember !== false) CK.store.set(CK.LS.lastMode, mode);
    if (opts.url !== false) syncUrl(mode);
  };
  CK.switchMode = function (mode) {
    if (mode !== 'family' && mode !== 'biz') return;
    if (CK.mode === mode) return;
    CK.closeSheets();
    CK.applyMode(mode);
    CK.toast(mode === 'biz' ? 'Biz 모드로 바꿨어요' : '가족 모드로 바꿨어요');
  };

  /* 모드 선택 시트 */
  var pickedMode = null;
  CK.openModeSheet = function () {
    CK.stopAllMedia();   /* 모드 시트가 열리면 뒤의 영상·음악을 먼저 멈춘다 */
    pickedMode = null;
    $$('#modeBack .mcard').forEach(function (c) {
      var m = c.getAttribute('data-mode-pick');
      c.classList.toggle('current', m === CK.mode);
      c.setAttribute('aria-pressed', 'false');
    });
    var btn = $('#modeConfirm');
    btn.disabled = true; btn.textContent = '모드를 고르세요';
    $('#modeBack').hidden = false;
    document.body.classList.add('sheet-open');
  };
  function onModePick(m) {
    pickedMode = m;
    $$('#modeBack .mcard').forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-mode-pick') === m)); });
    var btn = $('#modeConfirm');
    if (m === CK.mode) { btn.disabled = true; btn.textContent = '지금 사용 중인 모드예요'; }
    else { btn.disabled = false; btn.textContent = (m === 'biz' ? 'Biz' : '가족') + ' 모드로 전환'; }
  }

  /* 결과 영상 blob URL은 세션 동안 유지한다 — 재생 중 해제하면 재생이 끊기고 끊긴 요청이 남는다 */
  CK.revokeLater = function (url) { /* no-op: 페이지를 닫으면 함께 해제된다 */ };

  /* 영상 요소 정리 — blob URL을 해제하기 전에 부른다(끊긴 요청 0) */
  CK.releaseVideo = function (v) {
    if (!v) return;
    try { v.pause(); } catch (e) {}
    try { v.muted = true; } catch (e) {}
    try { v.removeAttribute('src'); v.load(); } catch (e) {}
    v.hidden = true;
  };

  /* ── 파일 고르기 ── */
  CK._pickCb = null;
  CK.pickFiles = function (cb) {
    var inp = $('#filePick');
    CK._pickCb = cb;
    try { inp.value = ''; } catch (e) {}
    inp.click();
  };

  /* ══════════════════════════════════════════════════════════════════════════
     파일 종류 판별 · 사진/영상 읽기 (v2.1.1 — iOS Safari 핫픽스)
     · 아이폰 HEIC·MOV 은 f.type === '' 로 들어오는 경우가 있어 MIME 이 없으면
       파일 확장자로 판별한다 (예전에는 /^image\// 만 봐서 그냥 탈락했다)
     · iOS Safari 는 DOM 에 붙지 않았거나 load() 를 부르지 않은 <video> 에서는
       프레임을 만들지 않는다 → 화면 밖에 붙이고 preload='auto' + load() 로 읽는다
     ══════════════════════════════════════════════════════════════════════════ */
  var RX_IMG_EXT = /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff?)$/i;
  var RX_VID_EXT = /\.(mp4|mov|m4v|webm|3gp|3g2|mkv)$/i;
  var RX_HEIC_EXT = /\.(heic|heif)$/i;
  var READ_IMAGE_MS = 12000;   /* 사진이 onload/onerror 없이 멈춰도 로딩이 영원히 돌지 않게 */
  var READ_VIDEO_MS = 15000;   /* 아이폰 HEVC 4K/대용량 MOV 는 10초 넘게 걸릴 수 있다 */
  var SEEK_FALLBACK_MS = 3000; /* seeked 가 3초 안에 안 오면 현재 프레임을 바로 캡처 */

  CK.isHeicFile = function (f) {
    if (!f) return false;
    return /^image\/hei[cf]/i.test(String(f.type || '')) || RX_HEIC_EXT.test(String(f.name || ''));
  };
  CK.fileKind = function (f) {
    if (!f) return '';
    var t = String(f.type || '').toLowerCase();
    var n = String(f.name || '');
    if (/^image\//.test(t)) return 'image';
    if (/^video\//.test(t)) return 'video';
    if (CK.isHeicFile(f) || RX_IMG_EXT.test(n)) return 'image';
    if (RX_VID_EXT.test(n)) return 'video';
    return '';
  };
  CK.isImageFile = function (f) { return CK.fileKind(f) === 'image'; };
  CK.isVideoFile = function (f) { return CK.fileKind(f) === 'video'; };

  function readImageFile(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file), img = new Image(), done = false, timer = 0;
      function end(ok) {
        if (done) return; done = true;
        clearTimeout(timer);
        if (ok) { resolve({ ok: true, kind: 'image', img: img, name: file.name, file: file }); return; }
        try { img.onload = null; img.onerror = null; } catch (e) {}
        try { img.removeAttribute('src'); } catch (e) {}
        try { URL.revokeObjectURL(url); } catch (e) {}
        resolve({ ok: false, kind: 'image', reason: CK.isHeicFile(file) ? 'heic' : 'image' });
      }
      img.onload = function () { end(img.naturalWidth > 0); };
      img.onerror = function () { end(false); };
      timer = setTimeout(function () { end(false); }, READ_IMAGE_MS);
      img.src = url;
    });
  }

  function grabVideoFrame(v, file) {
    try {
      var w = v.videoWidth || 0, h = v.videoHeight || 0;
      if (!w || !h) return null;
      var s = Math.min(1, 1280 / Math.max(w, h));
      var c = document.createElement('canvas');
      c.width = Math.round(w * s); c.height = Math.round(h * s);
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      return { ok: true, kind: 'video', img: c, name: file.name, file: file };
    } catch (e) { return null; }
  }

  function readVideoAttempt(file, useCors) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file), v = document.createElement('video');
      var done = false, seekTried = false, seekTarget = 0, seekAt = 0, nudged = false;
      var hardTimer = 0, seekTimer = 0, pollTimer = 0;

      v.setAttribute('webkit-playsinline', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('muted', '');
      if (useCors) v.crossOrigin = 'anonymous';
      v.preload = 'auto';
      v.muted = true; v.defaultMuted = true; v.playsInline = true;
      /* iOS Safari 는 DOM 밖의 <video> 를 디코드하지 않는다 — 화면 밖 2px 로 붙여 둔다 */
      v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1;';
      try { document.body.appendChild(v); } catch (e) {}

      function off() {
        clearTimeout(hardTimer); clearTimeout(seekTimer); clearInterval(pollTimer);
        v.removeEventListener('loadedmetadata', onReady);
        v.removeEventListener('loadeddata', onReady);
        v.removeEventListener('canplay', onReady);
        v.removeEventListener('progress', onReady);
        v.removeEventListener('seeked', onSeeked);
        v.removeEventListener('timeupdate', onTime);
        v.removeEventListener('error', onErr);
        try { v.pause(); } catch (e) {}
        try { v.removeAttribute('src'); v.load(); } catch (e) {}
        try { if (v.parentNode) v.parentNode.removeChild(v); } catch (e) {}
        try { URL.revokeObjectURL(url); } catch (e) {}
      }
      function finish(val, reason) {
        if (done) return; done = true;
        off();
        resolve(val || { ok: false, kind: 'video', reason: reason || 'video' });
      }
      function tryGrab() {
        if (done) return true;
        if (v.readyState < 2) return false;
        var g = grabVideoFrame(v, file);
        if (!g) return false;
        finish(g);
        return true;
      }
      function onReady() {
        if (done || seekTried) return;
        if (v.readyState < 2) return;
        seekTried = true;
        var d = 0;
        try { d = isFinite(v.duration) ? v.duration : 0; } catch (e) {}
        seekTarget = Math.min(0.4, (d || 1) * 0.25);
        seekAt = Date.now();
        try { v.currentTime = seekTarget; } catch (e) {}
        /* seeked 가 3초 안에 안 오면 readyState>=2 인 현재 프레임을 그대로 캡처 */
        seekTimer = setTimeout(function () { if (!done && v.readyState >= 2) tryGrab(); }, SEEK_FALLBACK_MS);
        pollTimer = setInterval(function () {
          if (done) return;
          /* iOS 는 재생 중일 때만 프레임을 그리는 경우가 있어 한 번만 살짝 재생을 걸어 본다(무음) */
          if (!nudged && v.readyState >= 2 && Date.now() - seekAt > 1200) {
            nudged = true;
            try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
          }
          if (v.readyState >= 2 && Date.now() - seekAt > SEEK_FALLBACK_MS) tryGrab();
        }, 150);
      }
      function onSeeked() { if (!done) tryGrab(); }
      function onTime() {
        if (done || !seekTried) return;
        /* seeked 가 오지 않는 브라우저용 — 시크 위치에 닿았거나 3초가 지났으면 캡처 */
        if (v.readyState >= 2 && (Math.abs(v.currentTime - seekTarget) <= 0.25 || Date.now() - seekAt > SEEK_FALLBACK_MS)) tryGrab();
      }
      function onErr() { finish(null, useCors ? 'retry' : 'video'); }

      v.addEventListener('loadedmetadata', onReady);
      v.addEventListener('loadeddata', onReady);
      v.addEventListener('canplay', onReady);
      v.addEventListener('progress', onReady);
      v.addEventListener('seeked', onSeeked);
      v.addEventListener('timeupdate', onTime);
      v.addEventListener('error', onErr);
      hardTimer = setTimeout(function () { finish(null, 'timeout'); }, READ_VIDEO_MS);
      try { v.src = url; v.load(); } catch (e) { finish(null, useCors ? 'retry' : 'video'); }
    });
  }

  function readVideoFile(file) {
    return readVideoAttempt(file, true).then(function (r) {
      if (r.ok || r.reason !== 'retry') return r;
      /* crossOrigin 을 건 요청이 거부된 일부 Safari — 한 번 더, 이번엔 없이 */
      return readVideoAttempt(file, false);
    });
  }

  /* 결과: { ok:true, kind:'image'|'video', img, name } · { ok:false, kind, reason:'heic'|'image'|'video'|'timeout' } */
  CK.readMediaFile = function (file) {
    try {
      var kind = CK.fileKind(file);
      if (kind === 'video') return readVideoFile(file);
      if (kind === 'image') return readImageFile(file);
      return Promise.resolve({ ok: false, kind: '', reason: 'type' });
    } catch (e) { return Promise.resolve({ ok: false, kind: CK.fileKind(file), reason: 'video' }); }
  };

  /* 실패한 파일의 실제 사유를 구분해 안내한다 — '사진을 읽지 못했어요' 한 줄로 뭉뚱그리지 않는다 */
  CK.mediaFailMessage = function (results) {
    var v = 0, h = 0, i = 0;
    (results || []).forEach(function (r) {
      if (r && r.ok) return;
      if (r && r.kind === 'video') v++;
      else if (r && r.reason === 'heic') h++;
      else i++;
    });
    if (!v && !h && !i) return '';
    if (v && !h && !i) return '영상을 읽지 못했어요 · 짧은 영상이나 MP4로 다시 시도해 주세요';
    if (h && !v && !i) return 'HEIC 사진이 변환되지 않았어요 · 스크린샷 또는 JPEG로 시도해 주세요';
    if (v && h) return '영상 ' + v + '개와 HEIC 사진 ' + h + '장을 읽지 못했어요 · MP4와 JPEG로 다시 시도해 주세요';
    if (v && i) return '영상 ' + v + '개와 사진 ' + i + '장을 읽지 못했어요 · 다른 사진이나 MP4로 다시 시도해 주세요';
    if (h && i) return '사진 ' + (h + i) + '장을 읽지 못했어요 · HEIC은 스크린샷이나 JPEG로 시도해 주세요';
    return '사진을 읽지 못했어요 · 다른 파일로 다시 시도해 주세요';
  };

  /* ── 부팅 ── */
  CK.boot = function () {
    /* 서비스워커 (오프라인 캐시) */
    try {
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('sw.js?v=' + 'v21f').catch(function () {});
        });
      }
    } catch (e) {}

    /* 스플래시 */
    try {
      if (sessionStorage.getItem('clipko.splash.v1') === '1') document.documentElement.classList.add('no-splash');
      else {
        sessionStorage.setItem('clipko.splash.v1', '1');
        var sp = $('#splash');
        var out = function () { if (sp) { sp.classList.add('out'); setTimeout(function () { if (sp && sp.parentNode) sp.parentNode.removeChild(sp); }, 380); } };
        setTimeout(out, 780);
        if (sp) sp.addEventListener('click', out);
      }
    } catch (e) {}

    /* cloud redirect */
    try { if (window.ClipkoCloud) ClipkoCloud.handleRedirect(); } catch (e) {}

    /* 파일 input */
    var inp = $('#filePick');
    inp.addEventListener('change', function () {
      var files = Array.prototype.slice.call(inp.files || []);
      var cb = CK._pickCb; CK._pickCb = null;
      if (files.length && cb) cb(files);
    });

    /* 모드 칩 */
    ['#modeChip', '#modeChipSide'].forEach(function (sel) { var b = $(sel); if (b) b.addEventListener('click', CK.openModeSheet); });
    $$('#modeBack .mcard').forEach(function (c) { c.addEventListener('click', function () { onModePick(c.getAttribute('data-mode-pick')); }); });
    $('#modeConfirm').addEventListener('click', function () { if (pickedMode && pickedMode !== CK.mode) CK.switchMode(pickedMode); });
    $('#modeCancel').addEventListener('click', CK.closeSheets);

    /* 시트 바깥(어두운 곳) 누르면 닫기 */
    ['modeBack', 'capBack', 'detailBack', 'sheetBack'].forEach(function (id) {
      var el = $('#' + id);
      if (el) el.addEventListener('click', function (ev) { if (ev.target === el) CK.closeSheets(); });
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') CK.closeSheets(); });

    /* 페이지가 가려지거나 닫힐 때 — 탭 뒤에서 소리가 이어지지 않게 전부 정지 */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) CK.stopAllMedia();
      else CK.resumeQuiet();
    });
    window.addEventListener('pagehide', function () { CK.stopAllMedia(); });
    /* 창이 다른 앱으로 가려질 때도 숨은 소리를 멈춘다 */
    window.addEventListener('blur', function () { CK.stopAllMedia(); });

    /* 탭 */
    $$('[data-ftab]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-ftab');
        if (t === 'create') { if (CK.Family && CK.Family.onTabCreate) CK.Family.onTabCreate(); CK.go('scrFamHome'); }
        else if (t === 'records') { CK.Family.renderRecords(); CK.go('scrFamRecords'); }
        else if (t === 'settings') { CK.Family.renderSettings(); CK.go('scrFamSettings'); }
      });
    });
    $$('[data-btab]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-btab');
        if (t === 'create') { CK.Biz.closeWizard(); CK.go('scrBizCreate'); }
        else if (t === 'contents') { CK.Biz.renderContents(); CK.go('scrBizContents'); }
        else if (t === 'comments') { CK.go('scrBizComments'); }
        else if (t === 'more') { CK.Biz.renderMore(); CK.go('scrBizMore'); }
      });
    });

    /* 계정 */
    $('#avBtn').addEventListener('click', CK.openAccount);
    $('#avBtn2').addEventListener('click', CK.openAccount);
    ['#famLogin', '#bizLogin'].forEach(function (s) { var b = $(s); if (b) b.addEventListener('click', CK.openAccount); });
    $('#famInstall').addEventListener('click', CK.doInstall);

    CK.renderAccount();
    CK.renderInstall();

    CK.Family.init();
    CK.Biz.init();

    var m0 = CK.initialMode();
    CK.applyMode(m0, { remember: false, url: false });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', CK.boot);
  else CK.boot();
})();
