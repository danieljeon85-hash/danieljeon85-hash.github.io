/* ══════════════════════════════════════════════════════════════════════════
   Clipko v2 · core — 모드 전환 · 화면 라우팅 · 시트 · 토스트 · BGM(웹 오디오 합성) · 계정
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var CK = window.CK = window.CK || {};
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
  };
  CK.openSheet = function (html) {
    var box = $('#sheetBox');
    box.innerHTML = html;
    $('#sheetBack').hidden = false;
    document.body.classList.add('sheet-open');
    var f = box.querySelector('button, [href], input');
    if (f) { try { f.focus({ preventScroll: true }); } catch (e) {} }
  };
  CK.closeSheet = function () { $('#sheetBack').hidden = true; if (!anySheetOpen()) document.body.classList.remove('sheet-open'); };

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

  /* ── BGM: 테마별 소리를 브라우저 안에서 직접 합성(웹 오디오) ── */
  CK.BGM = (function () {
    var ctx = null, bus = null, out = null, timer = null, nextT = 0, idx = 0, playing = false, cur = null, recDest = null;
    var N = { C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, A6: 1760.0 };
    var PRESETS = {
      fun: { bpm: 116, wave: 'triangle', gain: 0.05, decay: 0.24, seq: ['C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'G5', 'C6', 'A4', 'C5', 'E5', 'A5', 'G5', 'E5', 'C5', 'E5'], chords: [['C4', 'E4', 'G4'], ['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['G3', 'B3', 'D4']] },
      cozy: { bpm: 84, wave: 'sine', gain: 0.065, decay: 0.5, seq: ['F4', 'A4', 'C5', 'E5', null, 'C5', 'A4', null, 'C4', 'E4', 'G4', 'B4', null, 'G4', 'E4', null], chords: [['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['A3', 'C4', 'E4']] },
      cute: { bpm: 104, wave: 'sine', gain: 0.055, decay: 0.18, seq: ['E6', 'G6', 'A6', 'G6', 'E6', 'C6', 'D6', 'E6', 'G6', 'A6', 'C6', null, 'E6', 'D6', 'C6', null], chords: [['C4', 'E4', 'G4'], ['F4', 'A4', 'C5'], ['G4', 'B4', 'D5'], ['C4', 'E4', 'G4']] },
      calm: { bpm: 70, wave: 'triangle', gain: 0.055, decay: 0.7, seq: ['C4', 'E4', 'G4', 'B4', null, null, 'G4', 'E4', 'A3', 'C4', 'E4', 'G4', null, null, 'E4', 'C4'], chords: [['C3', 'G3', 'E4'], ['A3', 'E4', 'C4'], ['F3', 'C4', 'A4'], ['G3', 'D4', 'B4']] },
      clean: { bpm: 96, wave: 'sine', gain: 0.06, decay: 0.34, seq: ['C5', 'E5', 'G5', 'E5', 'A4', 'C5', 'E5', 'C5', 'F4', 'A4', 'C5', 'A4', 'G4', 'B4', 'D5', 'B4'], chords: [['C4', 'E4', 'G4'], ['A3', 'C4', 'E4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4']] }
    };
    function ensure() {
      if (ctx) return ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        bus = ctx.createGain(); bus.gain.value = 0.9;
        out = ctx.createBiquadFilter(); out.type = 'lowpass'; out.frequency.value = 2600;
        bus.connect(out); out.connect(ctx.destination);
      } catch (e) { ctx = null; }
      return ctx;
    }
    function tone(freq, t, dur, wave, vol) {
      if (!ctx) return;
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.025); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.06);
    }
    function schedule() {
      if (!ctx || !playing) return;
      var p = PRESETS[cur] || PRESETS.cozy;
      var stepDur = 60 / p.bpm / 2;
      while (nextT < ctx.currentTime + 0.28) {
        var barLen = p.seq.length / p.chords.length;
        var i = idx % p.seq.length;
        if (i % barLen === 0) {
          var ch = p.chords[Math.floor(idx / barLen) % p.chords.length];
          ch.forEach(function (n) { tone(N[n], nextT, stepDur * barLen * 0.95, 'sine', p.gain * 0.55); });
        }
        var nn = p.seq[i];
        if (nn) tone(N[nn], nextT, p.decay + stepDur, p.wave, p.gain);
        nextT += stepDur; idx++;
      }
    }
    return {
      play: function (id) {
        var c = ensure(); if (!c) return false;
        cur = PRESETS[id] ? id : 'cozy';
        if (c.state === 'suspended' && c.resume) { try { c.resume(); } catch (e) {} }
        if (playing) return true;
        playing = true; idx = 0; nextT = c.currentTime + 0.08;
        timer = setInterval(schedule, 55); schedule();
        return true;
      },
      stop: function () { playing = false; if (timer) { clearInterval(timer); timer = null; } },
      isPlaying: function () { return playing; },
      current: function () { return cur; },
      /* 녹화용 오디오 스트림 — 같은 소리를 MediaRecorder에도 흘려보낸다 */
      capture: function () {
        var c = ensure(); if (!c) return null;
        try {
          if (!recDest) { recDest = c.createMediaStreamDestination(); out.connect(recDest); }
          return recDest.stream;
        } catch (e) { return null; }
      }
    };
  })();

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

  /* ── 부팅 ── */
  CK.boot = function () {
    /* 서비스워커 (오프라인 캐시) */
    try {
      if ('serviceWorker' in navigator) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('sw.js?v=' + 'v2a').catch(function () {});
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
