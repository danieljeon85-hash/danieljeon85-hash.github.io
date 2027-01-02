/* ══════════════════════════════════════════════════════════════════════════
   Clipko v2 · Biz 모드 — 사장님용
   만들기(홍보 영상 1편) · 내 콘텐츠 · 댓글(안전 초안) · 더보기
   · 저장 키는 전부 clipko_biz_* — 가족 기록과 섞이지 않는다
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var CK = window.CK, $ = CK.$, $$ = CK.$$;
  var MAX_PHOTOS = 8;
  var TONES = ['clean', 'cozy', 'fun'];
  var TONE_NAME = { clean: '깔끔하게', cozy: '다정하게', fun: '활기차게' };
  var B = {
    files: [], photos: [], hasVideo: false,
    line: '', tone: 'clean', ratio: '9:16', quality: 'hd', music: true,
    composer: null, raf: 0, t0: 0,
    blob: null, blobUrl: '', recExt: '', recId: '',
    records: [], settings: { shop: '' }, cmt: { text: '', kind: '', draft: '', checks: [], built: false }
  };
  CK.Biz = { state: B };

  function RD() { return window.ClipkoRender; }

  /* ── 파일 읽기 (v2.1.1 — 판별·읽기는 core.js 의 CK.readMediaFile 이 맡는다) ── */
  function shopName() { return String(B.settings.shop || '').trim(); }
  function captionTitle() { return String(B.line || '').trim() || shopName() || '우리 가게'; }
  function captionSub() { return shopName() && String(B.line || '').trim() ? shopName() : ''; }

  /* ── 홍보 영상 만들기: 파일 고르기 ── */
  function bizOnFiles(fileList) {
    var list = fileList.filter(function (f) { return CK.isImageFile(f) || CK.isVideoFile(f); });
    if (!list.length) { CK.toast('사진이나 영상 파일을 골라 주세요'); return; }
    list = list.slice(0, MAX_PHOTOS);
    var hasVid = list.some(function (f) { return CK.isVideoFile(f); });
    if (hasVid) CK.load.show('영상을 읽고 있어요', '대용량이면 몇 초 걸려요');
    else CK.load.show('사진을 불러오고 있어요', '이 기기 안에서만 읽어요');
    Promise.all(list.map(function (f) { return CK.readMediaFile(f); })).then(function (res) {
      CK.load.hide();
      var ok = res.filter(function (r) { return r && r.ok; });
      if (!ok.length) { CK.toast(CK.mediaFailMessage(res) || '사진을 읽지 못했어요 · 다른 파일로 다시 시도해 주세요', 4200); return; }
      stopPreview(); stopResultVideo();
      B.files = list; B.photos = ok.map(function (r) { return r.img; });
      B.hasVideo = ok.some(function (r) { return r.kind === 'video'; });
      B.blob = null; B.recExt = ''; B.recId = '';
      if (B.blobUrl) { CK.releaseVideo($('#bizResultVideo')); CK.revokeLater(B.blobUrl); B.blobUrl = ''; }
      if (!B.line) B.line = '';
      buildComposer();
      $('#bizLine').value = B.line;
      $('#bizShopLine').textContent = shopName() ? ('가게 이름: ' + shopName() + ' · 더보기에서 바꿀 수 있어요') : '가게 이름은 더보기에서 정할 수 있어요';
      $('#bizW2').hidden = false; $('#bizW3').hidden = true;
      CK.go('scrBizWizard');
      startPreview();
      /* 일부만 읽혔을 때도 어떤 파일이 왜 빠졌는지 알린다 */
      if (ok.length < list.length) { var msg = CK.mediaFailMessage(res); if (msg) CK.toast(msg, 4200); }
    }).catch(function () {
      CK.load.hide();
      CK.toast('사진을 읽지 못했어요 · 다른 파일로 다시 시도해 주세요', 4200);
    });
  }

  /* 합성기 캔버스를 무대 사이로 옮겨 다니며 직접 그린다 */
  function mountBizCanvas(targetSel) {
    var c = B.composer; if (!c) return null;
    var cv = c.canvas;
    cv.id = 'bizCanvas';
    cv.setAttribute('aria-label', '홍보 영상 미리보기');
    var target = $(targetSel || '#bizStage');
    $$('canvas', target).forEach(function (x) { if (x !== cv) x.remove(); });
    if (cv.parentNode !== target) target.insertBefore(cv, target.firstChild);
    cv.hidden = false;
    return cv;
  }
  function buildComposer() {
    B.composer = RD().create({
      photos: B.photos, theme: B.tone, ratio: B.ratio, quality: 'std', font: 'auto', frame: 'none', zoomTo: 0,
      title: captionTitle(), sub: captionSub(), badge: ''
    });
    mountBizCanvas('#bizStage');
    return B.composer;
  }
  function startPreview() {
    stopPreview();
    var c = B.composer; if (!c) return;
    B.t0 = performance.now();
    var step = function () {
      if (CK.screen !== 'scrBizWizard' || $('#bizW2').hidden) { B.raf = 0; return; }
      var t = ((performance.now() - B.t0) / 1000) % c.duration;
      c.drawFrame(t);
      B.raf = requestAnimationFrame(step);
    };
    B.raf = requestAnimationFrame(step);
  }
  function stopPreview() { if (B.raf) { cancelAnimationFrame(B.raf); B.raf = 0; } }
  function stopResultVideo() { var v = $('#bizResultVideo'); if (v && !v.hidden) { try { v.pause(); } catch (e) {} } }

  /* ── 실제로 올린 영상: BMW·MINI 경고등 색부터 EP.01 (실제 유튜브 업로드 · 29초) — 9:16 모달에서 소리와 함께 바로 재생 ── */
  function openProofModal() {
    var m = $('#bizProofModal'), v = $('#bizProofVideo'); if (!m || !v) return;
    CK.stopAllMedia();   /* 뒤에 떠 있던 다른 미리보기의 소리를 먼저 끊는다 */
    m.hidden = false;
    document.body.classList.add('vmodal-open');
    try { v.muted = false; v.volume = 1; v.currentTime = 0; } catch (e) {}
    try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    var x = $('#bizProofClose'); if (x) { try { x.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeProofModal() {
    var m = $('#bizProofModal'), v = $('#bizProofVideo'); if (!m || m.hidden) return;
    try { v.pause(); v.currentTime = 0; } catch (e) {}
    m.hidden = true;
    document.body.classList.remove('vmodal-open');
  }

  /* ── 결과 미리보기(캔버스 애니메이션) ── */
  function startResultPreview() {
    stopResultVideo();
    var v = $('#bizResultVideo');
    v.hidden = true;
    var c = B.composer; if (!c) return;
    mountBizCanvas('#bizStage2');
    var t0 = performance.now();
    (function step() {
      if (CK.screen !== 'scrBizWizard' || $('#bizW3').hidden) return;
      if (!$('#bizResultVideo').hidden) return;
      c.drawFrame(((performance.now() - t0) / 1000) % c.duration);
      requestAnimationFrame(step);
    })();
  }

  /* ── 영상 만들기 ── */
  function makeVideo() {
    if (!B.photos.length) { CK.toast('사진을 먼저 골라 주세요'); return; }
    stopPreview();
    CK.load.show('홍보 영상을 만들고 있어요', '사진에 홍보 한 줄과 톤을 얹는 중');
    var comp;
    try {
      comp = RD().create({
        photos: B.photos, theme: B.tone, ratio: B.ratio, quality: B.quality, font: 'auto', frame: 'none',
        zoomTo: 0, title: captionTitle(), sub: captionSub(), badge: ''
      });
    } catch (e) { CK.load.hide(); startPreview(); CK.toast('영상을 만들지 못했어요'); return; }
    var audioStream = null, audioReady = Promise.resolve(false);
    if (B.music) {
      try { audioStream = CK.BGM.capture(); audioReady = CK.BGM.play(B.tone, { duration: comp.duration, fadeIn: 0.5, gain: 1.3 }); } catch (e) { audioStream = null; }
    }
    audioReady.catch(function () {}).then(function () {
      return RD().record(comp, function (p) { CK.load.progress(p); }, audioStream);
    }).then(function (res) {
      try { CK.BGM.stop(); } catch (e) {}
      CK.load.hide();
      B.blob = res.blob; B.recExt = res.ext;
      if (B.blobUrl) { try { URL.revokeObjectURL(B.blobUrl); } catch (e) {} }
      B.blobUrl = URL.createObjectURL(res.blob);
      showResult(false);
    }).catch(function () {
      try { CK.BGM.stop(); } catch (e) {}
      CK.load.hide();
      B.blob = null; B.recExt = '';
      showResult(true);
    });
  }

  function showResult(noVideo) {
    $('#bizW2').hidden = true; $('#bizW3').hidden = false;
    CK.go('scrBizWizard');
    var v = $('#bizResultVideo');
    if (B.blobUrl && !noVideo) {
      v.src = B.blobUrl; v.hidden = false;
      if (B.composer && B.composer.canvas.parentNode) B.composer.canvas.hidden = true;
      v.loop = true; v.muted = true;
      try { v.currentTime = 0; v.play().catch(function () {}); } catch (e) {}
    } else {
      CK.toast('이 브라우저는 영상 저장을 지원하지 않아 문구와 사진으로 저장할게요');
      startResultPreview();
    }
    $('#bizToneName').textContent = TONE_NAME[B.tone] || '깔끔하게';
    $('#bizResTitle').textContent = captionTitle();
    renderChannels();
    saveRecord(noVideo);
  }

  function thumbDataUrl(t) {
    try {
      var src = B.composer.snapshot(t);
      var w = 180, h = Math.round(w * src.height / src.width);
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(src, 0, 0, w, h);
      return c.toDataURL('image/jpeg', 0.7);
    } catch (e) { return ''; }
  }

  /* ── 채널별 문구 (규칙 기반 · 적어 주신 한 줄만 씀) ── */
  function safeTag(s) { return '#' + String(s || '').replace(/[^\w가-힣]/g, ''); }
  function channelCopy() {
    var core = String(B.line || '').trim() || shopName() || '우리 가게';
    var shop = shopName();
    var st = shop ? safeTag(shop) : '#가게소식';
    var tags = [st, '#가게홍보'].join(' ');
    var out = {};
    if (B.tone === 'fun') {
      out.insta = { k: '인스타그램 릴스', t: core + '\n' + (shop ? shop + '의 ' : '가게 ') + '오늘 모습을 짧게 담았어요! 마음에 들면 저장·공유해 주세요 ✨\n\n' + tags + ' #오늘의가게' };
      out.youtube = { k: '유튜브 쇼츠 제목', t: (core + (shop ? ' | ' + shop : '')).slice(0, 40), t2: (shop ? shop + '의 ' : '가게 ') + '이야기를 짧은 영상으로 담았습니다. ' + tags };
      out.tiktok = { k: '틱톡', t: core + ' ✨ ' + (shop || '') + '\n' + tags + ' #틱톡추천' };
      out.blog = { k: '네이버 블로그', t: (shop ? shop + ' ' : '') + core + ' 이야기\n\n안녕하세요' + (shop ? ', ' + shop + '입니다.' : '입니다.') + ' 이번 글에는 ' + core + ' 모습을 담았어요. 궁금하신 점은 댓글로 남겨 주세요.\n\n' + tags };
      out.danggun = { k: '당근 동네소식', t: (shop ? shop + ' · ' : '') + core + '\n동네 이웃님들께 먼저 알려요! 궁금한 점은 댓글이나 채팅으로 편하게 물어봐 주세요.' };
    } else if (B.tone === 'cozy') {
      out.insta = { k: '인스타그램 릴스', t: core + '\n' + (shop ? shop + '에서 ' : '') + '천천히 둘러보실 수 있어요. 편한 마음으로 들러 주세요.\n\n' + tags };
      out.youtube = { k: '유튜브 쇼츠 제목', t: (core + (shop ? ' | ' + shop : '')).slice(0, 40), t2: (shop ? shop + '의 ' : '가게 ') + '한쪽을 조용히 담았습니다. ' + tags };
      out.tiktok = { k: '틱톡', t: core + '\n' + (shop || '') + ' ' + tags };
      out.blog = { k: '네이버 블로그', t: (shop ? shop + ' ' : '') + core + ' 이야기\n\n안녕하세요' + (shop ? ', ' + shop + '입니다.' : '입니다.') + ' 오늘은 ' + core + ' 모습을 천천히 담아 보았어요. 편하실 때 들러 주세요.\n\n' + tags };
      out.danggun = { k: '당근 동네소식', t: (shop ? shop + ' · ' : '') + core + '\n가까이 사시는 이웃님들께 조용히 알려요. 궁금하신 점은 편하게 물어봐 주세요.' };
    } else {
      out.insta = { k: '인스타그램 릴스', t: core + '\n' + (shop ? shop + '의 ' : '가게 ') + '소식을 한 편에 담았어요. 자세한 안내는 매장에서 확인해 주세요.\n\n' + tags };
      out.youtube = { k: '유튜브 쇼츠 제목', t: (core + (shop ? ' | ' + shop : '')).slice(0, 40), t2: (shop ? shop + '의 ' : '가게 ') + '이야기를 짧은 영상으로 담았습니다. ' + tags };
      out.tiktok = { k: '틱톡', t: core + ' · ' + (shop || '') + '\n' + tags };
      out.blog = { k: '네이버 블로그', t: (shop ? shop + ' ' : '') + core + ' 이야기\n\n안녕하세요' + (shop ? ', ' + shop + '입니다.' : '입니다.') + ' 이번 글에서는 ' + core + ' 내용을 정리했습니다. 자세한 안내는 매장에서 확인해 주세요.\n\n' + tags };
      out.danggun = { k: '당근 동네소식', t: (shop ? shop + ' · ' : '') + core + '\n동네 이웃님들께 먼저 알려요. 궁금하신 점은 댓글이나 채팅으로 문의해 주세요.' };
    }
    return out;
  }
  function channelText(v) { return v.t + (v.t2 ? '\n' + v.t2 : ''); }

  function renderChannels() {
    var c = channelCopy();
    var order = ['insta', 'youtube', 'tiktok', 'blog', 'danggun'];
    $('#bizChannels').innerHTML = order.map(function (k) {
      var v = c[k];
      return '<div class="ch"><div class="ch-h"><span class="ch-k">' + CK.esc(v.k) + '</span><button class="ch-c" type="button" data-ch="' + k + '">복사</button></div>' +
        '<p class="ch-t">' + CK.esc(channelText(v)) + '</p></div>';
    }).join('');
  }
  function copyToClipboard(t, okMsg) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(t).then(function () { CK.toast(okMsg || '복사했어요'); }, fallback);
    } else fallback();
    function fallback() {
      try {
        var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
        var ok = document.execCommand('copy'); document.body.removeChild(ta);
        CK.toast(ok ? (okMsg || '복사했어요') : '복사가 안 됐어요. 길게 눌러 직접 복사해 주세요');
      } catch (e) { CK.toast('복사가 안 됐어요. 길게 눌러 직접 복사해 주세요'); }
    }
  }

  /* ── 다른 톤으로 (실제로 톤을 바꿔 다시 만든다) ── */
  function cycleTone() {
    var i = TONES.indexOf(B.tone);
    B.tone = TONES[(i + 1) % TONES.length];
    if (B.composer) B.composer.set('theme', B.tone);
    $('#bizToneName').textContent = TONE_NAME[B.tone];
    renderChannels();
    /* 톤이 바뀌면 영상도 새로 만들어야 하므로 저장된 파일은 비운다 */
    CK.releaseVideo($('#bizResultVideo'));
    if (B.blobUrl) CK.revokeLater(B.blobUrl);
    B.blobUrl = ''; B.blob = null; B.recExt = '';
    startResultPreview();
    CK.toast('‘' + TONE_NAME[B.tone] + '’ 톤으로 바꿨어요');
  }

  /* ── 저장·공유 ── */
  function bizFileName() {
    var d = new Date(), pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var base = captionTitle().replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 24).replace(/-+$/, '') || 'clipko-biz';
    return 'clipko-biz-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + base + '.' + (B.recExt || 'mp4');
  }
  function downloadBlob(blob, name) {
    try {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a'); a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 5000);
      return true;
    } catch (e) { return false; }
  }
  function shareBlob(blob, name, title) {
    var file = null;
    try { file = new File([blob], name, { type: blob.type || 'video/mp4' }); } catch (e) {}
    if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: title, text: captionTitle() }).then(function () { CK.toast('공유 창을 열었어요'); }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        downloadBlob(blob, name); CK.toast('영상 파일을 저장했어요');
      });
      return;
    }
    var ok = downloadBlob(blob, name);
    CK.toast(ok ? '영상 파일을 저장했어요 (' + (B.recExt || 'mp4') + ')' : '저장이 안 됐어요. 길게 눌러 저장해 주세요');
  }
  function releaseBlobForRender() {
    CK.releaseVideo($('#bizResultVideo'));
    if (B.blobUrl) { CK.revokeLater(B.blobUrl); B.blobUrl = ''; }
    B.blob = null;
  }
  function doSave() {
    if (B.blob) { shareBlob(B.blob, bizFileName(), captionTitle()); return; }
    if (!B.photos.length) { CK.toast('먼저 홍보 영상을 만들어 주세요'); return; }
    /* 톤 변경 후 또는 첫 저장: 지금 톤으로 영상을 만들어 저장 */
    CK.load.show('영상을 만들고 있어요', '저장할 파일을 만드는 중');
    var comp;
    try {
      comp = RD().create({ photos: B.photos, theme: B.tone, ratio: B.ratio, quality: B.quality, font: 'auto', frame: 'none', zoomTo: 0, title: captionTitle(), sub: captionSub(), badge: '' });
    } catch (e) { CK.load.hide(); CK.toast('영상을 만들지 못했어요'); return; }
    var audioStream = null, audioReady = Promise.resolve(false);
    if (B.music) {
      try { audioStream = CK.BGM.capture(); audioReady = CK.BGM.play(B.tone, { duration: comp.duration, fadeIn: 0.5, gain: 1.3 }); } catch (e) { audioStream = null; }
    }
    audioReady.catch(function () {}).then(function () {
      return RD().record(comp, function (p) { CK.load.progress(p); }, audioStream);
    }).then(function (res) {
      try { CK.BGM.stop(); } catch (e) {}
      CK.load.hide();
      if (B.blobUrl) { CK.releaseVideo($('#bizResultVideo')); CK.revokeLater(B.blobUrl); }
      B.blob = res.blob; B.recExt = res.ext; B.blobUrl = URL.createObjectURL(res.blob);
      var v = $('#bizResultVideo');
      v.src = B.blobUrl; v.hidden = false;
      if (B.composer && B.composer.canvas.parentNode) B.composer.canvas.hidden = true;
      try { v.currentTime = 0; v.play().catch(function () {}); } catch (e) {}
      shareBlob(B.blob, bizFileName(), captionTitle());
    }).catch(function () {
      try { CK.BGM.stop(); } catch (e) {}
      CK.load.hide();
      CK.toast('이 브라우저는 영상 저장을 지원하지 않아요 · 채널 문구를 복사해 쓰실 수 있어요');
    });
  }

  /* ── 기록 ── */
  function loadRecords() { B.records = CK.store.get(CK.LS.bizRecords, []); if (!Array.isArray(B.records)) B.records = []; }
  function persistRecords() { CK.store.set(CK.LS.bizRecords, B.records.slice(0, 30)); }
  function saveRecord(noVideo) {
    if (!B.recId) B.recId = CK.uid();
    var rec = {
      id: B.recId, ts: Date.now(), line: String(B.line || '').trim(), shop: shopName(), tone: B.tone, toneName: TONE_NAME[B.tone],
      ratio: B.ratio, dur: B.composer ? Math.round(B.composer.duration * 10) / 10 : 0,
      thumb: B.composer ? thumbDataUrl(0.8) : '', kind: (noVideo || !B.blob) ? 'still' : 'video', format: B.recExt || ''
    };
    B.records = B.records.filter(function (r) { return r.id !== rec.id; });
    B.records.unshift(rec);
    persistRecords();
    renderCreate(); renderContents();
  }
  function recCard(r) {
    var title = r.line || r.shop || '홍보 영상';
    return '<button class="rec" type="button" data-brec="' + CK.esc(r.id) + '">' +
      (r.thumb ? '<img class="rec-th" src="' + r.thumb + '" alt="">' : '<span class="rec-th"></span>') +
      '<span class="rec-tx"><strong>' + CK.esc(title) + '</strong><span>' + CK.esc(r.toneName || '') + ' · ' + CK.esc(CK.dateLabel(new Date(r.ts))) + ' · ' + CK.esc(r.shop || '내 가게') + '</span></span>' +
      '<svg viewBox="0 0 10 10" width="12" height="12" aria-hidden="true"><path d="M3.4 1.6 6.8 5 3.4 8.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
  }
  function renderContents() {
    loadRecords();
    var n = B.records.length;
    var cnt = $('#bizNavCount'); if (cnt) cnt.textContent = String(n);
    var list = $('#bizContentList'), empty = $('#bizContentEmpty');
    if (!n) { list.innerHTML = ''; empty.hidden = false; } else { empty.hidden = true; list.innerHTML = B.records.map(recCard).join(''); }
    var rl = $('#bizRecentList'), re = $('#bizRecentEmpty'), rc = $('#bizRecentCount');
    if (rc) rc.textContent = n + '개';
    if (!n) { rl.innerHTML = ''; rl.hidden = true; re.hidden = false; } else { re.hidden = true; rl.hidden = false; rl.innerHTML = B.records.slice(0, 6).map(recCard).join(''); }
  }
  function openBizRecord(id) {
    loadRecords();
    var r = B.records.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    /* 문구는 저장된 한 줄·가게·톤으로 다시 계산한다 (같은 규칙 = 같은 결과) */
    var keep = { line: B.line, tone: B.tone };
    B.line = r.line || ''; B.tone = r.tone || 'clean';
    if (!B.settings.shop && r.shop) B.settings.shop = r.shop;
    var c = channelCopy();
    B.line = keep.line; B.tone = keep.tone;
    var order = ['insta', 'youtube', 'tiktok', 'blog', 'danggun'];
    var items = order.map(function (k) {
      return '<li><span class="ch-k">' + CK.esc(c[k].k) + '</span><br>' + CK.esc(channelText(c[k])).replace(/\n/g, '<br>') + '</li>';
    }).join('');
    CK.openSheet('<h3 id="sheetTitle">' + CK.esc(r.line || r.shop || '홍보 영상') + '</h3>' +
      '<p class="ssub">' + CK.esc(r.toneName || '') + ' · ' + CK.esc(CK.dateLabel(new Date(r.ts))) + ' · ' + CK.esc(r.shop || '내 가게') + '</p>' +
      '<ul class="sh-list">' + items + '</ul>' +
      '<div class="sh-acts"><button class="btn" id="brecDel" type="button">삭제</button><button class="btn primary" id="brecCopy" type="button">문구 복사</button></div>');
    $('#brecCopy').addEventListener('click', function () { copyToClipboard(order.map(function (k) { return '[' + c[k].k + ']\n' + channelText(c[k]); }).join('\n\n'), '문구를 복사했어요'); });
    $('#brecDel').addEventListener('click', function () {
      B.records = B.records.filter(function (x) { return x.id !== id; });
      persistRecords(); CK.closeSheet(); renderContents(); renderCreate(); CK.toast('콘텐츠를 지웠어요');
    });
  }

  /* ── 만들기 화면 그리기 ── */
  function renderCreate() {
    loadRecords();
    var n = B.records.length, shop = shopName();
    $('#bizGreet').textContent = n ? '사장님, 오늘 영상 한 편 만들어요' : '사장님, 첫 영상을 만들어요';
    $('#bizGreetSub').textContent = '만든 영상 ' + n;
    $('#bizShopName').textContent = shop || '내 가게';
    $('#bizTopSub').textContent = '만든 영상 ' + n;
    renderContents();
  }
  function renderMore() {
    $('#bizShopTxt').textContent = shopName() || '아직 정하지 않았어요';
    CK.renderAccount();
  }

  /* ── 가게 이름 ── */
  function openShopEdit() {
    CK.openSheet('<h3 id="sheetTitle">가게 이름</h3><p class="ssub">영상 자막과 채널 문구에 함께 들어가요.</p>' +
      '<input class="tin" id="shopInput" type="text" maxlength="20" autocomplete="off" placeholder="예: 온도커피 송도점" value="' + CK.esc(shopName()) + '">' +
      '<div class="sh-acts"><button class="btn" id="shopCancel" type="button">취소</button><button class="btn primary" id="shopSave" type="button">저장</button></div>');
    $('#shopSave').addEventListener('click', function () {
      B.settings.shop = $('#shopInput').value.trim().slice(0, 20);
      saveSettings(); CK.closeSheet(); renderCreate(); renderMore();
      if (B.composer) B.composer.set('sub', captionSub());
      CK.toast(B.settings.shop ? '가게 이름을 저장했어요' : '가게 이름을 지웠어요');
    });
    $('#shopCancel').addEventListener('click', CK.closeSheet);
  }

  /* ── 댓글 안전 초안 ── */
  var RULES = [
    { id: 'attack', label: '시비·불만', re: /(별로|최악|사기|환불|망했|노답|ㅋㅋ|ㅎㅎ|돈\s?아까|다신|개\s?같|쓰레기|형편없|불친절|화가|짜증|한심|왜\s?이래|뭐야|거지)/ },
    { id: 'ask', label: '문의', re: /(\?|나요|까요|인가요|있나요|얼마|가격|비용|몇\s?시|영업|시간|주차|예약|위치|어디|배달|가능|추천|사이즈|재고|언제|문의)/ },
    { id: 'praise', label: '칭찬', re: /(맛있|좋아요|좋았|감사|최고|친절하|예뻐|훌륭|만족|또\s?갈|추천해)/ }
  ];
  var TOPIC = [
    [/영업|몇\s?시|시간|언제/, '영업시간'],
    [/주차/, '주차'],
    [/예약/, '예약'],
    [/가격|얼마|비용|사이즈/, '가격'],
    [/위치|어디/, '위치'],
    [/배달/, '배달'],
    [/재고|가능/, '이용 가능 여부']
  ];
  function buildComment() {
    var text = $('#cmtInput').value.trim();
    if (text.length < 2) { CK.toast('댓글 내용을 붙여넣어 주세요'); $('#cmtInput').focus(); return; }
    var kind = 'general', label = '일반';
    for (var i = 0; i < RULES.length; i++) { if (RULES[i].re.test(text)) { kind = RULES[i].id; label = RULES[i].label; break; } }
    var head = '', draft = '', checks = [];
    if (kind === 'attack') {
      head = '감정으로 맞받지 말고, 사실만 짧게';
      draft = '불편한 경험을 드려 죄송합니다. 말씀 주신 부분은 매장에서 확인하고 개선하겠습니다. 편하실 때 매장으로 연락 주시면 자세히 안내드리겠습니다.';
      checks = ['공개 답글에는 사과와 사실만 · 자세한 내용은 DM이나 전화로', '상대의 화난 표현을 그대로 인용하지 않기', '확인하기 전에는 보상·환불을 약속하지 않기', '답을 쓴 뒤 하루 지나 다시 읽고 보내기'];
    } else if (kind === 'ask') {
      var topic = '';
      for (var j = 0; j < TOPIC.length; j++) { if (TOPIC[j][0].test(text)) { topic = TOPIC[j][1]; break; } }
      head = '질문에는 답 + 확인 안내를 함께';
      draft = '문의 감사합니다. ' + (topic ? topic + ' 관련해서는 ' : '') + '매장으로 연락 주시면 정확하게 안내드리겠습니다. 편하실 때 DM이나 전화로 연락 주세요.';
      checks = [topic ? ('확인해야 할 것: ' + topic) : '질문에서 묻는 내용이 무엇인지 먼저 확인', '숫자(가격·시간)는 확인된 것만 적기', '모르면 “매장에서 확인해 안내드릴게요”로 답하기', '가능·불가능을 추측해 약속하지 않기'];
    } else if (kind === 'praise') {
      head = '감사 인사를 짧고 따뜻하게';
      draft = '따뜻한 말씀 감사합니다! 다음에 오실 때도 정성껏 모시겠습니다.';
      checks = ['감사 표현에 구체적인 한 마디 더하기', '재방문 안내는 한 번만, 부담스럽지 않게'];
    } else {
      head = '확인하고 정중하게 한두 문장';
      draft = '말씀 감사합니다. 내용 확인해서 매장에서 안내드리겠습니다.';
      checks = ['무슨 내용인지 확인한 뒤 답하기', '확인 전에는 약속하지 않기'];
    }
    B.cmt = { text: text, kind: kind, draft: draft, checks: checks, built: true };
    $('#cmtKind').textContent = label;
    $('#cmtHead').textContent = head;
    $('#cmtDraft').textContent = draft;
    $('#cmtChecks').innerHTML = checks.map(function (c) { return '<li>' + CK.esc(c) + '</li>'; }).join('');
    $('#cmtRes').hidden = false;
    try { $('#cmtRes').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
  }

  /* ── 설정 ── */
  function loadSettings() {
    var s = CK.store.get(CK.LS.bizSettings, null);
    B.settings = (s && typeof s === 'object') ? Object.assign({ shop: '' }, s) : { shop: '' };
  }
  function saveSettings() { CK.store.set(CK.LS.bizSettings, B.settings); }

  function resetWizard() {
    stopPreview(); stopResultVideo(); CK.BGM.stop();
    CK.releaseVideo($('#bizResultVideo'));
    if (B.blobUrl) CK.revokeLater(B.blobUrl);
    B.files = []; B.photos = []; B.hasVideo = false; B.blob = null; B.blobUrl = ''; B.recExt = ''; B.recId = '';
    B.line = ''; B.tone = 'clean';
  }

  function bindDrop(el, cb) {
    ['dragenter', 'dragover'].forEach(function (ev) { el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.add('over'); }); });
    el.addEventListener('dragleave', function () { el.classList.remove('over'); });
    el.addEventListener('drop', function (e) { e.preventDefault(); el.classList.remove('over'); var f = e.dataTransfer && e.dataTransfer.files; if (f && f.length) cb(Array.prototype.slice.call(f)); });
  }

  function init() {
    loadRecords(); loadSettings();

    $('#bizMake').addEventListener('click', function () { CK.pickFiles(bizOnFiles); });
    $('#bizDrop').addEventListener('click', function () { CK.pickFiles(bizOnFiles); });
    bindDrop($('#bizDrop'), bizOnFiles);
    bindDrop($('#scrBizCreate'), bizOnFiles);
    $('#bizContentStart').addEventListener('click', function () { CK.go('scrBizCreate'); CK.pickFiles(bizOnFiles); });

    var pr = $('#bizProofThumb');
    if (pr) pr.addEventListener('click', openProofModal);
    var proofM = $('#bizProofModal');
    if (proofM) proofM.addEventListener('click', function (ev) { if (ev.target === proofM) closeProofModal(); });
    var proofX = $('#bizProofClose');
    if (proofX) proofX.addEventListener('click', closeProofModal);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeProofModal(); });

    $('#bizW2Back').addEventListener('click', function () { stopPreview(); CK.pickFiles(bizOnFiles); });
    $('#bizLine').addEventListener('input', function () {
      B.line = $('#bizLine').value;
      if (B.composer) { B.composer.set('title', captionTitle()); B.composer.set('sub', captionSub()); }
    });
    $('#bizRender').addEventListener('click', makeVideo);
    $('#bizW3Back').addEventListener('click', function () {
      stopPreview(); stopResultVideo(); CK.BGM.stop(); CK.releaseVideo($('#bizResultVideo'));
      if (B.blobUrl) { CK.revokeLater(B.blobUrl); B.blobUrl = ''; }
      B.blob = null; B.recId = '';
      $('#bizW2').hidden = false; $('#bizW3').hidden = true;
      if (B.composer) { B.composer.set('title', captionTitle()); B.composer.set('sub', captionSub()); mountBizCanvas('#bizStage'); }
      CK.go('scrBizWizard', { keepScroll: true });
      startPreview();
    });
    $('#bizToneBtn').addEventListener('click', cycleTone);
    $('#bizBlogBtn').addEventListener('click', function () {
      CK.notice({ title: '블로그 글 만들기 · 준비 중', sub: '이 기능은 아직 준비 중이에요.', body: '<p>지금은 위의 <b>네이버 블로그</b> 문구를 복사해 블로그에 붙여넣어 쓰실 수 있어요. 글 전체를 길게 써 주는 기능은 다음 단계에서 열려요.</p>' });
    });
    $('#bizSave').addEventListener('click', doSave);
    $('#bizNew').addEventListener('click', function () { resetWizard(); renderCreate(); CK.go('scrBizCreate'); });
    $('#bizChannels').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ch]'); if (!b) return;
      var c = channelCopy()[b.getAttribute('data-ch')];
      if (c) copyToClipboard(channelText(c), c.k + ' 문구를 복사했어요');
    });
    $('#bizContentList').addEventListener('click', function (ev) { var b = ev.target.closest('[data-brec]'); if (b) openBizRecord(b.getAttribute('data-brec')); });
    $('#bizRecentList').addEventListener('click', function (ev) { var b = ev.target.closest('[data-brec]'); if (b) openBizRecord(b.getAttribute('data-brec')); });

    /* 댓글 */
    var saved = CK.store.get(CK.LS.bizComment, '');
    if (typeof saved === 'string') $('#cmtInput').value = saved;
    $('#cmtInput').addEventListener('input', function () { CK.store.set(CK.LS.bizComment, $('#cmtInput').value.slice(0, 600)); });
    $('#cmtBuild').addEventListener('click', buildComment);
    $('#cmtCopy').addEventListener('click', function () { copyToClipboard(B.cmt.draft, '초안을 복사했어요'); });
    $('#cmtAgain').addEventListener('click', function () {
      $('#cmtInput').value = ''; CK.store.set(CK.LS.bizComment, '');
      $('#cmtRes').hidden = true; $('#cmtInput').focus();
    });

    /* 더보기 */
    $('#bizShopEdit').addEventListener('click', openShopEdit);
    $('#bizGuide').addEventListener('click', function () {
      CK.notice({ title: '처음 쓰는 순서 3단계', sub: '사진만 있으면 됩니다.',
        body: '<ul><li><b>1. 홍보 영상 만들기</b> — 가게 사진·영상을 고르고 한 줄만 적어요</li><li><b>2. 완성 확인</b> — 영상 1편과 다섯 채널 문구가 나와요</li><li><b>3. 저장·공유</b> — 영상을 저장하고, 채널 문구는 복사해 붙여넣어요</li></ul><p>댓글 탭에서는 받은 댓글에 대한 <b>안전 초안</b>을 만들 수 있어요.</p>' });
    });
    $('#bizPricing').addEventListener('click', function () {
      CK.notice({ title: '요금', sub: '지금은 무료 베타예요.', body: '<p>베타 기간에는 홍보 영상 만들기·채널 문구·댓글 초안을 무료로 쓰실 수 있어요. 유료 요금제는 준비되는 대로 이 화면에서 안내드릴게요.</p>' });
    });
    $('#bizAuto').addEventListener('click', function () {
      CK.notice({ title: '발행 설정 · 준비 중', sub: '채널 연동 후에 열려요.', body: '<p>지금은 채널에 직접 붙여넣는 방식이에요. 인스타그램·유튜브·틱톡·네이버·당근 연동은 권한 확인 뒤에 열릴 예정이에요.</p>' });
    });
    $('#bizLogin').addEventListener('click', CK.openAccount);
    $('#bizWipe').addEventListener('click', function () {
      CK.confirm({
        title: '내 콘텐츠를 모두 지울까요?', sub: '이 브라우저에 저장된 Biz 콘텐츠만 지워요. 되돌릴 수 없어요.', okLabel: '모두 지우기',
        onOk: function () { B.records = []; persistRecords(); renderContents(); renderCreate(); CK.toast('내 콘텐츠를 모두 지웠어요'); }
      });
    });

    renderCreate();
  }

  CK.Biz.init = init;
  CK.Biz.onModeShow = function (mode) {
    closeProofModal();
    if (mode !== 'biz') { stopPreview(); stopResultVideo(); CK.BGM.stop(); CK.releaseVideo($('#bizResultVideo')); return; }
    renderCreate();
  };
  CK.Biz.onMediaStop = function () {
    stopPreview(); stopResultVideo(); CK.BGM.stop();
    var v = $('#bizResultVideo'); if (v) { try { v.muted = true; } catch (e) {} }
    var pv = $('#bizProofVideo'); if (pv) { try { pv.pause(); } catch (e) {} }
  };
  CK.Biz.resumeQuiet = function () {
    if (CK.screen === 'scrBizWizard' && !$('#bizW3').hidden) {
      var v = $('#bizResultVideo');
      if (v && !v.hidden && v.paused) { try { v.muted = true; var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    }
  };
  CK.Biz.closeWizard = function () { stopPreview(); stopResultVideo(); CK.BGM.stop(); CK.releaseVideo($('#bizResultVideo')); $('#bizW2').hidden = false; $('#bizW3').hidden = true; };
  CK.Biz.renderContents = renderContents;
  CK.Biz.renderMore = renderMore;
  CK.Biz.renderCreate = renderCreate;
})();
