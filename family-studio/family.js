/* ══════════════════════════════════════════════════════════════════════════
   Clipko v2 · 가족 모드 — 1) 사진·영상 고르기 → 2) 테마 1탭 → 3) 완성·저장
   · 사진 → 테마 영상(자막·전환·확대·배경음악)을 이 기기 안에서 실제로 만든다
   · 저장 키는 전부 clipko_family_* — Biz 목록과 섞이지 않는다
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var CK = window.CK, $ = CK.$, $$ = CK.$$;
  var MAX_PHOTOS = 12;
  var THEME_ORDER = ['fun', 'cozy', 'cute', 'calm'];
  var F = {
    files: [], photos: [], hasVideo: false,
    theme: 'cozy', ratio: '4:5', quality: 'hd', font: 'auto', frame: 'none', zoom16: false, music: true,
    face: false, facePos: { x: 0.5, y: 0.34, r: 0.2 },
    title: '', sub: '', titleTouched: false, subTouched: false,
    vis: 'family', publicWarned: false,
    composer: null, raf: 0, t0: 0, soundOn: false, reelSound: false,
    blob: null, blobUrl: '', recExt: '', recId: '',
    settings: { ai: false }, records: []
  };
  CK.Family = { state: F };

  function RD() { return window.ClipkoRender; }
  function themeMeta(id) { var t = RD().THEMES[id] || RD().THEMES.cozy; return t; }

  /* ── 사진·영상 불러오기 (v2.1.1 — 읽기·판별은 core.js 의 CK.readMediaFile 이 맡는다) ── */
  function onFiles(fileList) {
    var list = fileList.filter(function (f) { return CK.isImageFile(f) || CK.isVideoFile(f); });
    if (!list.length) { CK.toast('사진이나 영상 파일을 골라 주세요'); return; }
    list = list.slice(0, MAX_PHOTOS);
    var hasVid = list.some(function (f) { return CK.isVideoFile(f); });
    if (hasVid) CK.load.show('영상을 읽고 있어요', '대용량이면 몇 초 걸려요');
    else CK.load.show('사진을 불러오고 있어요', '이 기기 안에서만 읽어요');
    var jobs = list.map(function (f) { return CK.readMediaFile(f); });
    Promise.all(jobs).then(function (res) {
      CK.load.hide();
      var ok = res.filter(function (r) { return r && r.ok; });
      if (!ok.length) { CK.toast(CK.mediaFailMessage(res) || '사진을 읽지 못했어요 · 다른 파일로 다시 시도해 주세요', 4200); return; }
      stopPreview(); stopVideo(); closeDetail();   /* 사진을 새로 고르면 세부 디자인 트레이는 닫는다 */
      F.files = list; F.photos = ok.map(function (r) { return r.img; });
      F.hasVideo = ok.some(function (r) { return r.kind === 'video'; });
      F.blob = null; F.recId = '';
      if (F.blobUrl) { CK.releaseVideo($('#famResultVideo')); CK.revokeLater(F.blobUrl); F.blobUrl = ''; }
      F.theme = 'cozy';
      if (!F.titleTouched || !F.title) { F.title = CK.todayTitle(); }
      if (!F.subTouched) F.sub = themeMeta('cozy').subDefault;
      F.face = false; F.soundOn = false;
      ensureComposer();
      syncThemeUi(); syncDetailUi(); updateCapText();
      CK.go('scrFamTheme');
      layoutFamStage();
      startPreview();
      /* 일부만 읽혔을 때도 어떤 파일이 왜 빠졌는지 알린다 */
      if (ok.length < list.length) { var msg = CK.mediaFailMessage(res); if (msg) CK.toast(msg, 4200); }
    }).catch(function () {
      CK.load.hide();
      CK.toast('사진을 읽지 못했어요 · 다른 파일로 다시 시도해 주세요', 4200);
    });
  }

  /* ── 미리보기 합성기 ── */
  /* 합성기 자신의 캔버스를 화면의 무대(#famStage / #famDoneStage)에 직접 붙인다 */
  function mountFamCanvas(targetSel) {
    var c = F.composer; if (!c) return null;
    var cv = c.canvas;
    cv.id = 'famCanvas';
    cv.setAttribute('aria-label', '내 영상 미리보기');
    var target = $(targetSel || '#famStage');
    $$('canvas', target).forEach(function (x) { if (x !== cv) x.remove(); });
    if (cv.parentNode !== target) target.insertBefore(cv, target.firstChild);
    cv.hidden = false;
    return cv;
  }
  function ensureComposer() {
    var c = RD().create({
      photos: F.photos, theme: F.theme, ratio: F.ratio, quality: 'std', font: F.font, frame: F.frame,
      zoomTo: F.zoom16 ? 1.6 : 0, title: F.title, sub: F.sub, badge: '',
      face: F.face ? F.facePos : null
    });
    F.composer = c;
    mountFamCanvas('#famStage');
    return c;
  }
  function applyToComposer() {
    var c = F.composer; if (!c) return;
    c.set('theme', F.theme); c.set('font', F.font); c.set('frame', F.frame); c.set('ratio', F.ratio);
    c.set('zoomTo', F.zoom16 ? 1.6 : 0); c.set('title', F.title); c.set('sub', F.sub);
    c.set('face', F.face ? F.facePos : null);
  }
  function startPreview() {
    stopPreview();
    var c = F.composer; if (!c) return;
    if (CK.screen === 'scrFamTheme') mountFamCanvas('#famStage');
    F.t0 = performance.now();
    var step = function () {
      if (CK.screen !== 'scrFamTheme') { F.raf = 0; return; }
      var t = ((performance.now() - F.t0) / 1000) % c.duration;
      c.drawFrame(t);
      F.raf = requestAnimationFrame(step);
    };
    F.raf = requestAnimationFrame(step);
  }
  function stopPreview() { if (F.raf) { cancelAnimationFrame(F.raf); F.raf = 0; } }

  /* ── 테마 ── */
  function syncThemeUi() {
    $$('#famThemes .theme').forEach(function (b) {
      var on = b.getAttribute('data-theme') === F.theme;
      b.setAttribute('aria-checked', String(on));
    });
  }
  function setTheme(id) {
    if (!RD().THEMES[id]) return;
    F.theme = id;
    if (!F.subTouched) F.sub = themeMeta(id).subDefault || '';
    if (F.composer) { F.composer.set('theme', id); F.composer.set('sub', F.sub); }
    syncThemeUi(); updateCapText();
    if (F.soundOn) CK.BGM.play(id);
  }
  function updateCapText() {
    var el = $('#famCapText');
    if (el) el.textContent = F.title || CK.todayTitle();
    var note = $('#famVideoNote');
    if (note) note.hidden = !F.hasVideo;
  }

  /* ── 자막 시트 ── */
  function openCapSheet() {
    CK.stopAllMedia();
    $('#capTitle').value = F.title || '';
    $('#capSub').value = F.sub || '';
    $('#capBack').hidden = false;
    document.body.classList.add('sheet-open');
  }
  function applyCap() {
    var t = $('#capTitle').value.trim(), s = $('#capSub').value.trim();
    F.title = t || CK.todayTitle(); F.sub = s;
    F.titleTouched = true; F.subTouched = true;
    if (F.composer) { F.composer.set('title', F.title); F.composer.set('sub', F.sub); }
    updateCapText(); CK.closeSheets();
  }
  function resetCap() {
    F.title = CK.todayTitle(); F.sub = themeMeta(F.theme).subDefault || '';
    F.titleTouched = false; F.subTouched = false;
    $('#capTitle').value = F.title; $('#capSub').value = F.sub;
    if (F.composer) { F.composer.set('title', F.title); F.composer.set('sub', F.sub); }
    updateCapText();
  }

  /* ── 세부 디자인 — 컴팩트 하단 트레이 (v2.1.2) ── */
  var AR = { '4:5': 0.8, '1:1': 1, '9:16': 0.5625, '16:9': 16 / 9 };
  var detailTab = 'font';

  function setStageRatio(st) { if (st) st.style.setProperty('--ar', String(AR[F.ratio] || AR['4:5'])); }
  /* 미리보기 상자 아래에 이어지는 요소들의 높이 합 (여백 포함) */
  function belowHeight(stage) {
    var h = 0, n = stage.nextElementSibling;
    while (n) {
      var cs = getComputedStyle(n);
      if (cs.display !== 'none') h += n.getBoundingClientRect().height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
      n = n.nextElementSibling;
    }
    return h;
  }
  /* 지금 화면에서 미리보기 상자가 쓸 수 있는 세로 높이를 실측해 --avail-h 에 넣는다.
     상자 폭 = min(100%, --avail-h × 비율) → 화면을 넘치지도, 세로로 잘리지도 않는다.
     트레이가 열려 있으면 트레이 위까지만 쓴다 — 미리보기 100% + 트레이 100%가 한 화면에 같이 보인다 */
  function layoutFamStage() {
    var st = CK.screen === 'scrFamTheme' ? $('#famStage') : (CK.screen === 'scrFamDone' ? $('#famDoneStage') : null);
    if (!st || st.offsetParent === null) return;
    setStageRatio(st);
    var r = st.getBoundingClientRect();
    var docTop = r.top + (window.pageYOffset || 0);
    var avail = 0;
    if (CK.screen === 'scrFamTheme' && document.body.classList.contains('tray-open')) {
      var tray = $('#detailBack');
      if (tray && !tray.hidden) avail = tray.getBoundingClientRect().top - docTop - 8;
    }
    if (!avail) avail = window.innerHeight - docTop - belowHeight(st) - 8;
    avail = Math.max(180, Math.min(Math.round(avail), 820));
    st.style.setProperty('--avail-h', avail + 'px');
  }

  function syncDetailUi() {
    var setSeg = function (id, v) { $$('#' + id + ' button').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-v') === v)); }); };
    setSeg('segFont', F.font); setSeg('segFrame', F.frame); setSeg('segRatio', F.ratio); setSeg('segQuality', F.quality);
    $('#swZoom').setAttribute('aria-checked', String(!!F.zoom16));
    $('#swMusic').setAttribute('aria-checked', String(!!F.music));
    $('#swFace').setAttribute('aria-checked', String(!!F.face));
    layoutFamStage();
  }
  function selectDetailTab(name) {
    if (!name) name = 'font';
    detailTab = name;
    $$('#detailTabs .tt').forEach(function (b) { var on = b.getAttribute('data-dtab') === name; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    $$('#detailBack .tray-pane').forEach(function (p) { p.hidden = p.getAttribute('data-dpane') !== name; });
    layoutFamStage();
  }
  function openDetail() {
    CK.stopAllMedia();   /* 소리(BGM·미리듣기)는 멈추지만 — 아래 미리보기 그림은 계속 돌아야 한다 (트레이 위에서 바로바로 바뀌는 게 보이게) */
    syncDetailUi();
    selectDetailTab(detailTab);
    $('#detailBack').hidden = false;
    document.body.classList.add('tray-open');
    try { window.scrollTo(0, 0); } catch (e) {}
    layoutFamStage();
    if (CK.screen === 'scrFamTheme' && !F.raf) startPreview();
  }
  function closeDetail() {
    var t = $('#detailBack'); if (!t || t.hidden) return;
    t.hidden = true;
    document.body.classList.remove('tray-open');
    layoutFamStage();
    if (CK.screen === 'scrFamTheme' && !F.raf) startPreview();
  }
  function bindSeg(id, cb) {
    var seg = $('#' + id);
    seg.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b || !seg.contains(b)) return;
      cb(b.getAttribute('data-v'));
    });
  }

  /* ── 얼굴 가리기 위치: 캔버스 위 누르기/끌기 ── */
  function pointerToNorm(ev) {
    var cv = $('#famCanvas');
    var r = cv.getBoundingClientRect();
    var c = F.composer; if (!c) return null;
    var aspect = c.W / c.H;
    var dw = Math.min(r.width, r.height * aspect), dh = dw / aspect;
    var ox = r.left + (r.width - dw) / 2, oy = r.top + (r.height - dh) / 2;
    return { x: Math.max(0, Math.min(1, (ev.clientX - ox) / dw)), y: Math.max(0, Math.min(1, (ev.clientY - oy) / dh)) };
  }
  var dragging = false;
  function initFacePointer() {
    var cv = $('#famStage');
    function set(ev) {
      if (!F.face) return;
      var p = pointerToNorm(ev); if (!p) return;
      F.facePos = { x: p.x, y: p.y, r: F.facePos.r };
      if (F.composer) F.composer.set('face', F.facePos);
    }
    cv.addEventListener('pointerdown', function (ev) { if (!F.face) return; dragging = true; try { cv.setPointerCapture(ev.pointerId); } catch (e) {} set(ev); });
    cv.addEventListener('pointermove', function (ev) { if (dragging) set(ev); });
    cv.addEventListener('pointerup', function () { dragging = false; });
    cv.addEventListener('pointercancel', function () { dragging = false; });
  }

  /* ── 영상 만들기 ── */
  function makeVideo() {
    if (!F.photos.length) { CK.toast('사진을 먼저 골라 주세요'); return; }
    stopPreview();
    CK.load.show('영상을 만들고 있어요', '테마에 맞춰 자막과 장면을 얹는 중');
    var comp;
    try {
      comp = RD().create({
        photos: F.photos, theme: F.theme, ratio: F.ratio, quality: F.quality, font: F.font, frame: F.frame,
        zoomTo: F.zoom16 ? 1.6 : 0, title: F.title, sub: F.sub, badge: '',
        face: F.face ? F.facePos : null
      });
    } catch (e) { CK.load.hide(); startPreview(); CK.toast('영상을 만들지 못했어요'); return; }
    var audioStream = null, audioReady = Promise.resolve(false);
    if (F.music) {
      try {
        audioStream = CK.BGM.capture();
        audioReady = CK.BGM.play(F.theme, { duration: comp.duration, fadeIn: 0.5, gain: 1.3 });
      } catch (e) { audioStream = null; }
    }
    audioReady.catch(function () {}).then(function () {
      return RD().record(comp, function (p) { CK.load.progress(p); }, audioStream);
    }).then(function (res) {
      try { CK.BGM.stop(); } catch (e) {}
      CK.load.hide();
      F.blob = res.blob; F.recExt = res.ext; F.recMime = res.mime;
      if (F.blobUrl) { try { URL.revokeObjectURL(F.blobUrl); } catch (e) {} }
      F.blobUrl = URL.createObjectURL(res.blob);
      showDone();
    }).catch(function () {
      try { CK.BGM.stop(); } catch (e) {}
      CK.load.hide();
      F.blob = null; F.recExt = ''; F.recMime = '';
      showDone(true);
    });
  }

  function thumbDataUrl(composer, t) {
    try {
      var src = composer.snapshot(t);
      var w = 216, h = Math.round(w * src.height / src.width);
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(src, 0, 0, w, h);
      return c.toDataURL('image/jpeg', 0.72);
    } catch (e) { return ''; }
  }

  function showDone(noVideo) {
    var v = $('#famResultVideo'), cv = $('#famDoneCanvas');
    F.vis = 'family'; $('#famVis').value = 'family'; updateVisNote();
    CK.go('scrFamDone');
    layoutFamStage();
    if (F.blobUrl && !noVideo) {
      v.src = F.blobUrl; v.hidden = false; cv.hidden = true;
      v.loop = true; v.muted = true;
      try { v.currentTime = 0; v.play().catch(function () {}); } catch (e) {}
    } else {
      v.hidden = true; cv.hidden = true;
      if (F.composer) { F.composer.drawFrame(0.8); mountFamCanvas('#famDoneStage'); }
      CK.toast('이 브라우저는 영상 저장을 지원하지 않아 사진과 문구로 저장할게요');
    }
    saveRecord(noVideo);
  }

  function updateVisNote() {
    var map = {
      family: '가족만 보기 — 가족에게만 보여요.',
      except: '가족 빼고 — 가족에게는 보이지 않고 지인·이웃에게만 보여요.',
      public: '모두 공개 — 누구나 볼 수 있어요. 언제든 가족만 보기로 되돌릴 수 있어요.'
    };
    $('#famDoneNote').textContent = map[F.vis] || map.family;
  }

  function captionText() {
    var tags = ['#우리집기록', '#가족영상'];
    return (F.title || CK.todayTitle()) + (F.sub ? '\n' + F.sub : '') + '\n\n' + tags.join(' ');
  }
  function copyCap() {
    var txt = captionText();
    (function copy(t) {
      if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(t).then(function () { CK.toast('문구를 복사했어요'); }, fallback); }
      else fallback();
      function fallback() {
        try {
          var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', '');
          ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
          var ok = document.execCommand('copy'); document.body.removeChild(ta);
          CK.toast(ok ? '문구를 복사했어요' : '복사가 안 됐어요. 길게 눌러 직접 복사해 주세요');
        } catch (e) { CK.toast('복사가 안 됐어요. 길게 눌러 직접 복사해 주세요'); }
      }
    })(txt);
  }

  function fileName() {
    var d = new Date();
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var base = (F.title || 'clipko').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 24).replace(/-+$/, '') || 'clipko';
    return 'clipko-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + base + '.' + (F.recExt || 'mp4');
  }
  function downloadBlob(blobOrFile, name) {
    try {
      var url = URL.createObjectURL(blobOrFile);
      var a = document.createElement('a'); a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
      return true;
    } catch (e) { return false; }
  }
  function doSave() {
    var name = fileName();
    var text = captionText();
    if (F.blob) {
      var file = null;
      try { file = new File([F.blob], name, { type: F.blob.type || 'video/mp4' }); } catch (e) {}
      if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: F.title || 'Clipko 영상', text: text }).then(function () {
          CK.toast('공유 창을 열었어요');
        }).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          downloadBlob(F.blob, name); CK.toast('영상 파일을 저장했어요');
        });
        return;
      }
      var ok = downloadBlob(F.blob, name);
      if (ok) { CK.toast('영상 파일을 저장했어요 (' + (F.recExt || 'mp4') + ')'); }
      else { CK.toast('저장이 안 됐어요. 길게 눌러 저장해 주세요'); }
      return;
    }
    /* 영상 저장을 지원하지 않는 브라우저: 원본 사진·영상 저장 */
    if (F.files && F.files.length) {
      F.files.forEach(function (f) { try { var u = URL.createObjectURL(f); var a = document.createElement('a'); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); } catch (e) {} });
      CK.toast('원본 사진·영상을 저장했어요');
    } else CK.toast('저장할 파일이 없어요');
  }

  /* ── 기록 ── */
  function loadRecords() { F.records = CK.store.get(CK.LS.famRecords, []); if (!Array.isArray(F.records)) F.records = []; }
  function persistRecords() { CK.store.set(CK.LS.famRecords, F.records.slice(0, 30)); }
  function saveRecord(noVideo) {
    if (!F.recId) F.recId = CK.uid();
    var rec = {
      id: F.recId, ts: Date.now(), title: F.title || CK.todayTitle(), sub: F.sub || '',
      theme: F.theme, themeName: themeMeta(F.theme).name, ratio: F.ratio, vis: F.vis,
      dur: F.composer ? Math.round(F.composer.duration * 10) / 10 : 0,
      thumb: F.composer ? thumbDataUrl(F.composer, 0.8) : '',
      kind: (noVideo || !F.blob) ? 'still' : 'video', format: F.recExt || ''
    };
    F.records = F.records.filter(function (r) { return r.id !== rec.id; });
    F.records.unshift(rec);
    persistRecords(); renderRecords();
    CK.cloud.saveJob({ id: rec.id, app: 'clipko', title: rec.title, caption: captionText(), mood: rec.themeName, vis: rec.vis, mediaName: rec.format, thumb: null, ts: rec.ts });
  }
  function visLabel(v) { return ({ family: '가족만 보기', except: '가족 빼고', public: '모두 공개' })[v] || '가족만 보기'; }
  function fmtWhen(ts) { var d = new Date(ts); return CK.dateLabel(d); }
  function renderRecords() {
    loadRecords();
    var list = $('#famRecList'), empty = $('#famRecEmpty');
    var cnt = $('#famRecCount'); if (cnt) cnt.textContent = String(F.records.length);
    var sub = $('#famRecSub'); if (sub) sub.textContent = F.records.length ? '만든 영상 ' + F.records.length + '편 · 이 기기에만 저장돼요.' : '만든 영상이 이 기기에 모여요.';
    if (!F.records.length) { list.innerHTML = ''; empty.hidden = false; return; }
    empty.hidden = true;
    list.innerHTML = F.records.map(function (r) {
      return '<button class="rec" type="button" data-rec="' + CK.esc(r.id) + '">' +
        (r.thumb ? '<img class="rec-th" src="' + r.thumb + '" alt="">' : '<span class="rec-th"></span>') +
        '<span class="rec-tx"><strong>' + CK.esc(r.title) + '</strong><span>' + CK.esc(r.themeName || '') + ' · ' + CK.esc(fmtWhen(r.ts)) + ' · ' + CK.esc(visLabel(r.vis)) + '</span></span>' +
        '<svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path d="M3.4 1.6 6.8 5 3.4 8.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</button>';
    }).join('');
  }
  function openRecord(id) {
    loadRecords();
    var r = F.records.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    var body = '<span class="sh-k">' + CK.esc(r.themeName) + ' · ' + CK.esc(r.ratio) + ' · ' + CK.esc(visLabel(r.vis)) + '</span>' +
      '<div class="sh-draft">' + CK.esc((r.title || '') + (r.sub ? '\n' + r.sub : '')) + '</div>' +
      '<span class="sh-k">' + (r.kind === 'video' ? '영상 파일' : '영상 저장 미지원 · 사진 기록') + (r.format ? ' · ' + CK.esc(r.format.toUpperCase()) : '') + ' · ' + CK.esc(fmtWhen(r.ts)) + '</span>';
    CK.openSheet('<h3 id="sheetTitle">' + CK.esc(r.title) + '</h3>' +
      '<div class="sh-body">' + body + '</div>' +
      '<div class="sh-acts"><button class="btn" id="recDel" type="button">삭제</button><button class="btn primary" id="recCopy" type="button">문구 복사</button></div>');
    $('#recCopy').addEventListener('click', function () {
      var t = (r.title || '') + (r.sub ? '\n' + r.sub : '') + '\n\n#우리집기록 #가족영상';
      try { navigator.clipboard.writeText(t).then(function () { CK.toast('문구를 복사했어요'); }, function () { CK.toast('복사가 안 됐어요'); }); } catch (e) { CK.toast('복사가 안 됐어요'); }
    });
    $('#recDel').addEventListener('click', function () {
      F.records = F.records.filter(function (x) { return x.id !== id; });
      persistRecords(); CK.closeSheet(); renderRecords(); CK.toast('기록을 지웠어요');
    });
  }

  /* ── 설정 ── */
  function loadSettings() { var s = CK.store.get(CK.LS.famSettings, null); F.settings = (s && typeof s === 'object') ? Object.assign({ ai: false }, s) : { ai: false }; }
  function saveSettings() { CK.store.set(CK.LS.famSettings, F.settings); }
  function renderSettings() {
    $('#famAiSw').setAttribute('aria-checked', String(!!F.settings.ai));
    $('#famAiNote').hidden = !F.settings.ai;
    CK.renderAccount(); CK.renderInstall();
  }

  /* ── 소리: 홈 예시 쇼릴은 그 영상의 소리만, 테마 화면은 배경음악 미리듣기만 ── */
  function syncSoundBtns() {
    var b = $('#famSound'), tx = $('#famSoundTx');
    if (b) {
      b.setAttribute('aria-pressed', String(!!F.reelSound));
      var x = b.querySelector('.snd-x'), w = b.querySelector('.snd-w');
      if (x) x.toggleAttribute('hidden', !!F.reelSound);
      if (w) w.toggleAttribute('hidden', !F.reelSound);
    }
    if (tx) tx.textContent = F.reelSound ? '소리 끄기' : '소리 켜기';
    var b2 = $('#famSnd2');
    if (b2) {
      b2.setAttribute('aria-pressed', String(!!F.soundOn));
      var t2 = $('#famSnd2Tx'); if (t2) t2.textContent = F.soundOn ? '소리 끄기' : '소리 켜기';
    }
  }
  function toggleReelSound() {
    F.reelSound = !F.reelSound;
    var v = $('#famReelVideo');
    if (v) {
      v.muted = !F.reelSound;
      if (F.reelSound) { try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    }
    syncSoundBtns();
  }
  function toggleThemeSound() {
    F.soundOn = !F.soundOn;
    try { if (F.soundOn && F.music) CK.BGM.play(F.theme); else CK.BGM.stop(); } catch (e) {}
    syncSoundBtns();
  }

  function stopVideo() {
    var v = $('#famResultVideo'); if (v && !v.hidden) { try { v.pause(); } catch (e) {} try { v.muted = true; } catch (e) {} }
  }

  /* 홈 예시 쇼릴을 '무음'으로만 다시 재생 — 소리 버튼 상태는 켜지 않는다 */
  function startReelMuted() {
    var v = $('#famReelVideo');
    if (!v) return;
    try { v.muted = true; } catch (e) {}
    if (F.reelSound) { F.reelSound = false; syncSoundBtns(); }
    try { if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
  }
  function resumeQuiet() {
    if (CK.screen === 'scrFamHome') startReelMuted();
  }
  /* 무엇이든 소리를 멈출 때 — 상태 표시도 '꺼짐'으로 되돌린다 */
  function onMediaStop() {
    stopPreview();
    if (F.soundOn || F.reelSound) { F.soundOn = false; F.reelSound = false; }
    var v = $('#famReelVideo'); if (v) { try { v.muted = true; } catch (e) {} }
    var v2 = $('#famResultVideo'); if (v2) { try { v2.muted = true; } catch (e) {} }
    syncSoundBtns();
  }

  function fresh() {
    stopPreview(); stopVideo(); CK.BGM.stop();
    CK.releaseVideo($('#famResultVideo'));
    if (F.blobUrl) CK.revokeLater(F.blobUrl);
    F.files = []; F.photos = []; F.hasVideo = false; F.blob = null; F.blobUrl = ''; F.recExt = ''; F.recId = '';
    F.title = ''; F.sub = ''; F.titleTouched = false; F.subTouched = false;
    F.theme = 'cozy'; F.ratio = '4:5'; F.quality = 'hd'; F.font = 'auto'; F.frame = 'none'; F.zoom16 = false; F.music = true; F.face = false;
    F.soundOn = false; F.reelSound = false; F.publicWarned = false;
    syncSoundBtns();
    CK.go('scrFamHome');
  }

  /* ── (?family=1 전용 · v21n) 실제 편집 샘플 2개 ──
     · 아이들 영상은 이 저장소(git)에 없다 — Drive 비공개 폴더의 '링크가 있는 사용자 보기' 파일을 /preview 로만 띄운다
     · 주소에 ?family=1 이 있을 때만 보이고, 이 탭 세션(sessionStorage) 안에서만 유지된다. 일반 방문자에게는 절대 켜지지 않는다 */
  var SMP = { on: false, idx: -1, down: null, lastFocus: null };
  function samplesAllowed() {
    var on = false;
    try { on = new URLSearchParams(location.search).get('family') === '1'; }
    catch (e) { on = /[?&]family=1(?:&|$)/.test(location.search || ''); }
    try {
      if (on) sessionStorage.setItem('clipko.familySamples.v1', '1');
      else on = sessionStorage.getItem('clipko.familySamples.v1') === '1';
    } catch (e) {}
    return on;
  }
  function smpDrive(file, kind) { return 'https://drive.google.com/file/d/' + encodeURIComponent(file) + '/' + kind; }
  /* 재생·소리 즉시 정지 — iframe 을 통째로 지운다 */
  function smpStop() {
    var fr = $('#famSmpFrame'); if (fr) fr.innerHTML = '';
    SMP.idx = -1;
    var st = $('#famSmpStage'), li = $('#famSmpList');
    if (st) st.hidden = true;
    if (li) li.hidden = false;
  }
  function smpPlay(card) {
    var file = card.getAttribute('data-file');
    var fr = $('#famSmpFrame'); if (!file || !fr) return;
    fr.innerHTML = '';
    var f = document.createElement('iframe');
    f.src = smpDrive(file, 'preview');
    f.title = (card.getAttribute('data-now') || '가족 편집 샘플') + ' · Clipko 실제 편집 샘플';
    f.setAttribute('allow', 'autoplay; fullscreen; encrypted-media');
    f.setAttribute('allowfullscreen', '');
    f.setAttribute('loading', 'eager');
    f.setAttribute('referrerpolicy', 'origin');
    fr.appendChild(f);
    SMP.idx = Number(card.getAttribute('data-smp')) || 0;
    $('#famSmpNow').textContent = card.getAttribute('data-now') || '';
    var a = $('#famSmpNew'); if (a) a.href = smpDrive(file, 'view') + '?usp=sharing';
    $('#famSmpList').hidden = true;
    $('#famSmpStage').hidden = false;
    try { $('#famSmpSheet').scrollTop = 0; } catch (e) {}
  }
  function smpOpen() {
    var back = $('#famSmpBack'); if (!SMP.on || !back) return;
    SMP.lastFocus = document.activeElement;
    smpStop();
    CK.stopAllMedia();
    back.hidden = false;
    try { $('#famSmpClose').focus({ preventScroll: true }); } catch (e) {}
  }
  function smpClose() {
    var back = $('#famSmpBack'); if (!back || back.hidden) return;
    smpStop();
    back.hidden = true;
    CK.stopAllMedia();
    CK.resumeQuiet();   /* 홈 예시 쇼릴만 다시 무음으로 조용히 */
    var lf = SMP.lastFocus; SMP.lastFocus = null;
    if (lf && lf.focus) { try { lf.focus({ preventScroll: true }); } catch (e) {} }
  }
  function initSamples() {
    if (!samplesAllowed()) return;
    SMP.on = true;
    var btn = $('#famSmpOpen'), home = $('#scrFamHome'), back = $('#famSmpBack');
    if (!btn || !back) return;
    btn.hidden = false;
    if (home) home.classList.add('has-samples');
    btn.addEventListener('click', smpOpen);
    $('#famSmpClose').addEventListener('click', smpClose);
    $('#famSmpBackBtn').addEventListener('click', smpStop);
    $('#famSmpList').addEventListener('click', function (ev) {
      var c = ev.target.closest('.fsc'); if (c) smpPlay(c);
    });
    /* 바깥을 눌러 닫기 — pointerdown 이 바깥에서 시작됐을 때만 (안에서 끌다 놓은 건 닫지 않는다) */
    back.addEventListener('pointerdown', function (ev) { SMP.down = ev.target; });
    back.addEventListener('pointerup', function (ev) {
      var outside = SMP.down === back && ev.target === back;
      SMP.down = null;
      if (outside) smpClose();
    });
    back.addEventListener('pointercancel', function () { SMP.down = null; });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !back.hidden) { ev.preventDefault(); smpClose(); }
    });
  }

  /* ── 이벤트 바인딩 ── */
  function init() {
    loadRecords(); loadSettings();

    $('#famPick').addEventListener('click', function () { CK.pickFiles(onFiles); });
    $('#famRecStart').addEventListener('click', function () { CK.go('scrFamHome'); CK.pickFiles(onFiles); });
    $('#famSound').addEventListener('click', toggleReelSound);
    $('#famSnd2').addEventListener('click', toggleThemeSound);
    $('#famBackPick').addEventListener('click', function () { CK.stopAllMedia(); F.soundOn = false; F.reelSound = false; syncSoundBtns(); CK.pickFiles(onFiles); });

    $$('#famThemes .theme').forEach(function (b) { b.addEventListener('click', function () { setTheme(b.getAttribute('data-theme')); }); });
    $('#famCapEdit').addEventListener('click', openCapSheet);
    $('#capApply').addEventListener('click', applyCap);
    $('#capReset').addEventListener('click', resetCap);

    $('#famDetailOpen').addEventListener('click', openDetail);
    $('#detailClose').addEventListener('click', closeDetail);
    $('#detailTabs').addEventListener('click', function (ev) { var b = ev.target.closest('[data-dtab]'); if (b) selectDetailTab(b.getAttribute('data-dtab')); });
    bindSeg('segFont', function (v) { F.font = v; if (F.composer) F.composer.set('font', v); syncDetailUi(); });
    bindSeg('segFrame', function (v) { F.frame = v; if (F.composer) F.composer.set('frame', v); syncDetailUi(); });
    bindSeg('segRatio', function (v) { F.ratio = v; if (F.composer) F.composer.set('ratio', v); syncDetailUi(); });
    bindSeg('segQuality', function (v) { F.quality = v; syncDetailUi(); });
    $('#swZoom').addEventListener('click', function () { F.zoom16 = !F.zoom16; if (F.composer) F.composer.set('zoomTo', F.zoom16 ? 1.6 : 0); syncDetailUi(); });
    $('#swMusic').addEventListener('click', function () {
      F.music = !F.music; syncDetailUi();
      if (F.soundOn) { if (F.music) CK.BGM.play(F.theme); else CK.BGM.stop(); }
      CK.toast(F.music ? '영상에 배경음악을 넣어요' : '배경음악 없이 만드니까 미리듣기도 꺼요');
    });
    $('#swFace').addEventListener('click', function () {
      F.face = !F.face; if (F.composer) F.composer.set('face', F.face ? F.facePos : null); syncDetailUi();
      if (F.face) CK.toast('미리보기에서 가릴 자리를 눌러 옮길 수 있어요');
    });
    initFacePointer();

    window.addEventListener('resize', function () { layoutFamStage(); });
    window.addEventListener('orientationchange', function () { setTimeout(layoutFamStage, 250); });
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layoutFamStage(); }); } catch (e) {}

    $('#famMake').addEventListener('click', makeVideo);
    $('#famDoneBack').addEventListener('click', function () {
      stopVideo(); CK.releaseVideo($('#famResultVideo'));
      if (F.blobUrl) { CK.revokeLater(F.blobUrl); F.blobUrl = ''; }
      F.blob = null; F.recId = '';
      applyToComposer(); CK.go('scrFamTheme'); layoutFamStage(); mountFamCanvas('#famStage'); startPreview();
    });
    $('#famVis').addEventListener('change', function () {
      var v = $('#famVis').value; F.vis = v; updateVisNote();
      if (v === 'public' && !F.publicWarned) {
        F.publicWarned = true;
        CK.notice({ title: '모두 공개를 골랐어요', sub: '가족 사진이 다른 사람에게도 보일 수 있어요.', body: '<p>언제든 <b>가족만 보기</b>로 되돌릴 수 있어요. 기본값은 가족만 보기예요.</p>' });
      }
    });
    $('#famSave').addEventListener('click', doSave);
    $('#famCopyCap').addEventListener('click', copyCap);
    $('#famNew').addEventListener('click', function () { fresh(); });

    $('#famAiSw').addEventListener('click', function () {
      F.settings.ai = !F.settings.ai; saveSettings(); renderSettings();
      if (F.settings.ai) CK.toast('AI 가족 영상은 아직 준비 중이에요 · 켜 두시면 준비되는 대로 알려드려요');
    });
    $('#famWipe').addEventListener('click', function () {
      CK.confirm({
        title: '내 기록을 모두 지울까요?', sub: '이 기기에 저장된 가족 기록만 지워요. 되돌릴 수 없어요.', okLabel: '모두 지우기',
        onOk: function () { F.records = []; persistRecords(); renderRecords(); CK.toast('내 기록을 모두 지웠어요'); }
      });
    });

    /* 기록 카드 */
    $('#famRecList').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-rec]'); if (!b) return; openRecord(b.getAttribute('data-rec'));
    });

    renderRecords(); renderSettings();
    syncSoundBtns();
    initSamples();

    /* 첫 방문 자동재생 실패 대비 — 반드시 무음 */
    startReelMuted();
  }

  CK.Family.init = init;
  CK.Family.onModeShow = function (mode) {
    if (mode !== 'family') {
      /* Biz 모드로 나갈 때는 가족 기록을 화면(DOM)에서도 지운다 — 가족 데이터가 Biz 화면에 남기지 않게 */
      stopPreview(); stopVideo(); CK.BGM.stop();
      CK.releaseVideo($('#famResultVideo'));
      var rl = $('#famRecList'); if (rl) rl.innerHTML = '';
      return;
    }
    F.soundOn = false; F.reelSound = false;
    syncSoundBtns();
    startReelMuted();
    renderRecords();
  };
  CK.Family.onTabCreate = function () { stopPreview(); stopVideo(); CK.BGM.stop(); };
  CK.Family.onMediaStop = onMediaStop;
  CK.Family.onTrayClosed = function () { document.body.classList.remove('tray-open'); layoutFamStage(); };
  CK.Family.layoutStage = layoutFamStage;
  CK.Family.resumeQuiet = resumeQuiet;
  CK.Family.startReelMuted = startReelMuted;
  CK.Family.renderRecords = renderRecords;
  CK.Family.renderSettings = renderSettings;
})();
