/* ══════════════════════════════════════════════════════════════════════════
   Clipko v2 · 장면 합성 렌더러 — "고르면, 영상이 됩니다"
   · 사진(여러 장) → 테마에 맞는 자막·전환·확대(켄번즈)가 들어간 한 편의 영상
   · 미리보기(canvas 실시간)와 저장(MediaRecorder)이 같은 drawFrame()을 쓴다
   · 100% 브라우저 로컬 — 어디로도 전송하지 않는다
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var RATIOS = { '4:5': [4, 5], '1:1': [1, 1], '9:16': [9, 16], '16:9': [16, 9] };

  /* 자막 스타일 종류: shadow(포근) · box(신남) · bubble(귀여움) · line(잔잔) · bar(깔끔) */
  /* transKinds: 장면이 바뀔 때마다 번갈아 쓰는 전환 — fade(겹침) · slide(오른→왼) · slideup(아래→위) · zoomin(빠르게 다가옴) · pop(살짝 튀어 오름) */
  var THEMES = {
    cozy: { id: 'cozy', name: '포근한 날', per: 2.8, trans: 0.9, kb: 1.12, capStyle: 'shadow', font: 'sans', subDefault: '포근한 하루였어요', scrim: 0.46, transKinds: ['fade', 'slideup', 'zoomin'] },
    fun: { id: 'fun', name: '신나는 하루', per: 1.9, trans: 0.34, kb: 1.2, capStyle: 'box', font: 'sans', subDefault: '신나는 하루!', scrim: 0.3, transKinds: ['slide', 'fade', 'slide'] },
    cute: { id: 'cute', name: '귀여운 순간', per: 2.4, trans: 0.4, kb: 1.1, capStyle: 'bubble', font: 'hand', subDefault: '귀여운 순간 발견', scrim: 0.14, transKinds: ['pop', 'slideup', 'pop'] },
    calm: { id: 'calm', name: '잔잔한 기록', per: 3.2, trans: 1.15, kb: 1.06, capStyle: 'line', font: 'sans', subDefault: '', scrim: 0.34, transKinds: ['fade', 'zoomin', 'fade'] },
    clean: { id: 'clean', name: '깔끔하게', per: 2.4, trans: 0.45, kb: 1.1, capStyle: 'bar', font: 'sans', subDefault: '', scrim: 0.5, transKinds: ['slide', 'fade', 'slide'] }
  };

  /* 자막 세이프존 — 아래 14%(숏폼 UI·카드 크롭)와 좌우 6.8% 안쪽에만 자막을 그린다 */
  var SAFE_BOTTOM = 0.14;
  var SAFE_SIDE = 0.068;

  var MAX_TOTAL = 28; /* 한 편 최대 길이(초) */

  function sizeFor(ratio, quality) {
    var r = RATIOS[ratio] || RATIOS['4:5'];
    var base = (quality === 'std') ? 720 : 1080;
    var rw = r[0], rh = r[1], W, H;
    if (rw < rh) { W = base; H = Math.round(base * rh / rw); }
    else if (rw === rh) { W = base; H = base; }
    else { H = base; W = Math.round(base * rw / rh); }
    return { W: W, H: H };
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function easeInOut(p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
  function easeOut(p) { return 1 - Math.pow(1 - p, 3); }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  /* 한 줄을 maxW 안에 들어가게 줄바꿈 — 띄어쓰기 우선, 한 어절이 너무 길면 글자 단위 */
  function wrapLines(ctx, text, maxW) {
    var out = [];
    var raw = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!raw) return out;
    var paras = raw.split(/\n/);
    paras.forEach(function (para) {
      var words = para.split(' ');
      var line = '';
      words.forEach(function (w) {
        var test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width <= maxW) { line = test; return; }
        if (line) { out.push(line); line = ''; }
        if (ctx.measureText(w).width <= maxW) { line = w; return; }
        var chunk = '';
        for (var i = 0; i < w.length; i++) {
          var t2 = chunk + w[i];
          if (ctx.measureText(t2).width > maxW && chunk) { out.push(chunk); chunk = w[i]; }
          else chunk = t2;
        }
        line = chunk;
      });
      if (line) out.push(line);
    });
    return out;
  }

  /* 자막 자동 맞춤 — maxLines 안에 들어올 때까지 글자 크기를 줄이고, 그래도 넘치면 마지막 줄을 말줄임 */
  function fitBlock(ctx, text, maxWFor, fontFn, startFs, minFs, maxLines) {
    var fs = startFs, lines = [], step = Math.max(1, Math.round(startFs * 0.03));
    var wOf = function (k) { return typeof maxWFor === 'function' ? maxWFor(k) : maxWFor; };
    for (; fs >= minFs; fs -= step) {
      ctx.font = fontFn(fs);
      lines = wrapLines(ctx, text, wOf(fs));
      if (lines.length <= maxLines) break;
    }
    if (fs < minFs) fs = minFs;
    ctx.font = fontFn(fs);
    lines = wrapLines(ctx, text, wOf(fs));
    if (!lines.length) lines = [''];
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1], w = wOf(fs);
      while (last.length > 1 && ctx.measureText(last + '…').width > w) last = last.slice(0, -1);
      lines[maxLines - 1] = last.replace(/\s+$/, '') + '…';
    }
    return { fs: fs, lines: lines };
  }

  function themeFont(theme, fontOpt, size, weight) {
    var family = (fontOpt === 'hand' || (fontOpt === 'auto' && theme.font === 'hand')) ? 'Gaegu' : 'Pretendard';
    var w = family === 'Gaegu' ? 700 : (weight || 800);
    return w + ' ' + Math.round(size) + 'px "' + family + '", "Pretendard", -apple-system, sans-serif';
  }

  /* ── 캔버스 위에 사진 한 장 ── */
  function drawPhoto(ctx, img, box, zoom, panX, panY) {
    var iw = img.naturalWidth || img.width || 1, ih = img.naturalHeight || img.height || 1;
    var s = Math.max(box.w / iw, box.h / ih) * zoom;
    var dw = iw * s, dh = ih * s;
    var dx = box.x + (box.w - dw) / 2 + panX * box.w;
    var dy = box.y + (box.h - dh) / 2 + panY * box.h;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function create(opts) {
    var photos = opts.photos || [];
    var st = { themeId: opts.theme || 'cozy', ratio: opts.ratio || '4:5', quality: opts.quality || 'hd', zoom: opts.zoom !== false, zoomTo: opts.zoomTo || 0, font: opts.font || 'auto', frame: opts.frame || 'none', title: opts.title || '', sub: opts.sub || '', badge: opts.badge || '', face: opts.face || null };
    var canvas = document.createElement('canvas');
    var W = 0, H = 0, theme = THEMES[st.themeId] || THEMES.cozy, per = 2.8, total = 2.8;
    var ctx = canvas.getContext('2d');
    var mcv = document.createElement('canvas'), mctx = mcv.getContext('2d');

    /* 얼굴 가리기 — 그 자리 픽셀을 모자이크 처리 */
    function drawFace(box) {
      if (!st.face) return;
      var cx = box.x + st.face.x * box.w, cy = box.y + st.face.y * box.h;
      var rr = Math.max(12, st.face.r * box.w);
      var x0 = Math.max(box.x, cx - rr), y0 = Math.max(box.y, cy - rr);
      var x1 = Math.min(box.x + box.w, cx + rr), y1 = Math.min(box.y + box.h, cy + rr);
      var w = x1 - x0, h = y1 - y0;
      if (w < 8 || h < 8) return;
      var cells = 7;
      var cols = Math.max(3, Math.round(cells)), rows = Math.max(3, Math.round(cells * h / w));
      mcv.width = cols; mcv.height = rows;
      mctx.imageSmoothingEnabled = true;
      try { mctx.drawImage(canvas, x0, y0, w, h, 0, 0, cols, rows); } catch (e) { return; }
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rr * 0.86, 0, Math.PI * 2);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mcv, 0, 0, cols, rows, x0, y0, w, h);
      ctx.restore();
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, rr * 0.86, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(3, box.w * 0.006); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
      ctx.restore();
    }

    function relayout() {
      theme = THEMES[st.themeId] || THEMES.cozy;
      var sz = sizeFor(st.ratio, st.quality);
      W = sz.W; H = sz.H; canvas.width = W; canvas.height = H;
      var n = Math.max(1, photos.length);
      per = theme.per;
      if (per * n > MAX_TOTAL) per = Math.max(1.1, MAX_TOTAL / n);
      total = per * n;
    }
    relayout();

    function contentBox() {
      if (st.frame === 'white') {
        var pad = Math.round(W * 0.038);
        return { x: pad, y: pad, w: W - pad * 2, h: H - pad * 2, r: W * 0.03 };
      }
      if (st.frame === 'round') return { x: 0, y: 0, w: W, h: H, r: W * 0.085 };
      return { x: 0, y: 0, w: W, h: H, r: 0 };
    }

    function drawBackdrop() {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);
    }

    function drawSlide(i, t) {
      var box = contentBox();
      ctx.save();
      if (box.r > 0) { roundRect(ctx, box.x, box.y, box.w, box.h, box.r); ctx.clip(); }
      ctx.fillStyle = '#EEF0F4';
      ctx.fillRect(box.x, box.y, box.w, box.h);
      var p = clamp01((t - i * per) / per);
      var kbTarget = (st.zoomTo && st.zoomTo > 1.001) ? st.zoomTo : theme.kb;
      var kbOn = st.zoom && kbTarget > 1.001;
      var e = easeInOut(p);
      /* 켄번즈: 짝수 장은 천천히 다가가고(확대), 홀수 장은 빠져나가며(축소) — 장마다 방향이 번갈아 단조롭지 않다 */
      var zoomIn = (i % 2 === 0) || (st.zoomTo > 1.001);
      var zoom = kbOn ? (zoomIn ? 1 + (kbTarget - 1) * e : kbTarget - (kbTarget - 1) * e) : 1.0;
      var dir = (i % 2 === 0) ? 1 : -1;
      var drift = kbOn ? (0.02 * (zoomIn ? (e - 0.5) : (0.5 - e)) * dir) : 0;
      var driftY = kbOn ? (0.008 * (zoomIn ? (e - 0.5) : (0.5 - e)) * (i % 3 === 0 ? -1 : 1)) : 0;
      drawPhoto(ctx, photos[i], box, zoom, drift, driftY);
      drawFace(box);
      /* 자막 가독성 그라데이션 — 자막이 놓이는 세이프존 위(아래 14% 위)까지 충분히 어둡게 */
      var sc = theme.scrim;
      if (sc > 0) {
        var g = ctx.createLinearGradient(0, box.y + box.h * 0.34, 0, box.y + box.h);
        g.addColorStop(0, 'rgba(8,12,20,0)');
        g.addColorStop(0.46, 'rgba(8,12,20,' + (sc * 0.42).toFixed(3) + ')');
        g.addColorStop(0.78, 'rgba(8,12,20,' + sc.toFixed(3) + ')');
        g.addColorStop(1, 'rgba(8,12,20,' + (Math.min(1, sc * 1.05)).toFixed(3) + ')');
        ctx.fillStyle = g;
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }
      ctx.restore();
      drawCaption(box, p, i);
      drawBadge(box, i);
    }

    function captionText() {
      var title = String(st.title || '').trim();
      var sub = String(st.sub || '').trim();
      return { title: title, sub: sub };
    }

    function drawBadge(box, i) {
      if (!st.badge) return;
      var p = box.w * 0.065;
      var fs = Math.round(box.w * 0.036);
      ctx.save();
      ctx.font = '700 ' + fs + 'px "Pretendard", sans-serif';
      var tw = ctx.measureText(st.badge).width;
      var h = fs * 2.0, w = tw + fs * 2.0;
      roundRect(ctx, box.x + p, box.y + p, w, h, h / 2);
      ctx.fillStyle = 'rgba(17,24,39,0.55)';
      ctx.fill();
      ctx.fillStyle = '#FF6B45';
      ctx.beginPath(); ctx.arc(box.x + p + fs * 0.78, box.y + p + h / 2, fs * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.badge, box.x + p + fs * 1.25, box.y + p + h / 2 + 1);
      ctx.restore();
    }

    /* 자막 — 모든 스타일이 '아래 14% 세이프존 위 · 좌우 6.8% 안쪽' 안에만 그려지도록
       글자 크기를 자동으로 맞추고(fitBlock) 박스·그림자·말풍선 꼬리까지 최하단을 계산한다. */
    function drawCaption(box, p, i) {
      var c = captionText();
      if (!c.title && !c.sub) return;
      var safeB = Math.round(box.h * SAFE_BOTTOM);
      var padX = Math.round(box.w * SAFE_SIDE);
      var maxW = box.w - padX * 2;
      var bottomY = box.y + box.h - safeB;      /* 자막(글자·박스·그림자·꼬리)의 최하단 한계선 */
      var x0 = box.x + padX;
      var style = theme.capStyle;
      var titleText = c.title || c.sub;
      var hasSub = !!(c.title && c.sub);
      var fSans = function (wgt) { return function (k) { return themeFont(theme, st.font, k, wgt); }; };
      var fHand = function (wgt) { return function (k) { return themeFont(theme, 'hand', k, wgt); }; };
      ctx.save();
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.letterSpacing = '-0.02em';

      if (style === 'shadow') {
        var T = fitBlock(ctx, titleText, maxW, fSans(800), box.w * 0.082, box.w * 0.050, 2);
        var S = hasSub ? fitBlock(ctx, c.sub, maxW, fSans(600), box.w * 0.048, box.w * 0.030, 2) : null;
        var lh = T.fs * 1.18;
        var yBase = bottomY - T.fs * 0.50;
        if (S) {
          var slh = S.fs * 1.36, sLast = bottomY - S.fs * 0.36;
          ctx.font = fSans(600)(S.fs);
          ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = 0.94;
          ctx.shadowColor = 'rgba(0,0,0,0.42)'; ctx.shadowBlur = S.fs * 0.28; ctx.shadowOffsetY = S.fs * 0.05;
          S.lines.forEach(function (ln, k) { ctx.fillText(ln, x0, sLast - (S.lines.length - 1 - k) * slh); });
          yBase = sLast - (S.lines.length - 1) * slh - S.fs * 1.65;
          ctx.globalAlpha = 1;
        }
        ctx.font = fSans(800)(T.fs);
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = T.fs * 0.26; ctx.shadowOffsetY = T.fs * 0.04;
        T.lines.forEach(function (ln, k) { ctx.fillText(ln, x0, yBase - (T.lines.length - 1 - k) * lh); });
        ctx.restore(); return;
      }

      if (style === 'box') {
        var T2 = fitBlock(ctx, titleText, function (k) { return maxW - k * 0.72; }, fSans(800), box.w * 0.092, box.w * 0.056, 2);
        var fsB = T2.fs, lh2 = fsB * 1.16;
        var boxBottom = bottomY;
        var S2 = null, sLast2 = 0, slh2 = 0;
        if (hasSub) {
          S2 = fitBlock(ctx, c.sub, maxW, fSans(700), box.w * 0.050, box.w * 0.030, 1);
          slh2 = S2.fs * 1.34;
          sLast2 = bottomY - S2.fs * 0.34;
          boxBottom = sLast2 - (S2.lines.length - 1) * slh2 - S2.fs * 1.05;
        }
        var lastBase2 = boxBottom - fsB * 0.30;
        ctx.font = fSans(800)(fsB);
        T2.lines.forEach(function (ln, k) {
          var ly = lastBase2 - (T2.lines.length - 1 - k) * lh2;
          var tw = ctx.measureText(ln).width;
          roundRect(ctx, x0 - fsB * 0.34, ly - fsB * 0.86, tw + fsB * 0.68, fsB * 1.16, fsB * 0.26);
          ctx.fillStyle = '#14213D'; ctx.fill();
          ctx.fillStyle = '#FFFFFF'; ctx.fillText(ln, x0, ly);
        });
        if (S2) {
          ctx.font = fSans(700)(S2.fs);
          ctx.fillStyle = '#FFFFFF';
          ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = S2.fs * 0.4;
          S2.lines.forEach(function (ln, k) { ctx.fillText(ln, x0, sLast2 - (S2.lines.length - 1 - k) * slh2); });
        }
        ctx.restore(); return;
      }

      if (style === 'bubble') {
        var T3 = fitBlock(ctx, titleText, function (k) { return maxW - k * 1.7; }, fHand(700), box.w * 0.086, box.w * 0.050, 3);
        var fs3 = T3.fs, lh3 = fs3 * 1.16;
        var bh = T3.lines.length * lh3 + fs3 * 0.62;
        var bx = x0, by = bottomY - fs3 * 0.60 - bh;
        ctx.font = fHand(700)(fs3);
        var maxLine = 0;
        T3.lines.forEach(function (ln) { maxLine = Math.max(maxLine, ctx.measureText(ln).width); });
        var bw = maxLine + fs3 * 1.1;
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        roundRect(ctx, bx, by, bw, bh, fs3 * 0.62); ctx.fill();
        /* 말풍선 꼬리 — 꼬리 끝까지 세이프존 위 */
        ctx.beginPath();
        ctx.moveTo(bx + fs3 * 0.9, by + bh - 2);
        ctx.lineTo(bx + fs3 * 0.55, by + bh + fs3 * 0.58);
        ctx.lineTo(bx + fs3 * 1.6, by + bh - 2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#14213D';
        T3.lines.forEach(function (ln, k) { ctx.fillText(ln, bx + fs3 * 0.55, by + fs3 * 0.86 + k * lh3); });
        /* 살구 점 2개 (귀여움 포인트) */
        ctx.fillStyle = '#F4966A';
        ctx.beginPath(); ctx.arc(bx + bw + fs3 * 0.28, by + fs3 * 0.2, fs3 * 0.15, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(bx + bw - fs3 * 0.2, by - fs3 * 0.34, fs3 * 0.10, 0, Math.PI * 2); ctx.fill();
        ctx.restore(); return;
      }

      if (style === 'line') {
        var T4 = fitBlock(ctx, titleText, maxW, fSans(700), box.w * 0.052, box.w * 0.034, 2);
        var S4 = hasSub ? fitBlock(ctx, c.sub, maxW, fSans(500), box.w * 0.036, box.w * 0.026, 1) : null;
        var fs4 = T4.fs, lh4 = fs4 * 1.42;
        var lineY, yb, sLast4 = 0;
        if (S4) {
          sLast4 = bottomY - S4.fs * 0.34;
          lineY = sLast4 - S4.fs * 1.62;
          yb = lineY - fs4 * 0.7;
        } else { lineY = bottomY - 1; yb = lineY - fs4 * 0.7; }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = fs4 * 0.4;
        ctx.font = fSans(700)(fs4);
        T4.lines.forEach(function (ln, k) { ctx.fillText(ln, box.x + box.w / 2, yb - (T4.lines.length - 1 - k) * lh4); });
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = Math.max(1.5, box.w * 0.003);
        var lw = box.w * 0.12;
        ctx.beginPath(); ctx.moveTo(box.x + box.w / 2 - lw / 2, lineY); ctx.lineTo(box.x + box.w / 2 + lw / 2, lineY); ctx.stroke();
        if (S4) {
          ctx.font = fSans(500)(S4.fs);
          ctx.globalAlpha = 0.86;
          ctx.fillText(S4.lines[0], box.x + box.w / 2, sLast4);
        }
        ctx.restore(); return;
      }

      /* bar — Biz 깔끔 톤: 왼쪽 포인트 바 + 굵은 제목 + 작은 설명 */
      var barW2 = Math.max(6, box.w * 0.012);
      var T5 = fitBlock(ctx, titleText, function (k) { return maxW - barW2 - k * 0.36; }, fSans(800), box.w * 0.084, box.w * 0.052, 2);
      var fs5 = T5.fs, lh5 = fs5 * 1.2;
      var S5 = hasSub ? fitBlock(ctx, c.sub, function (k) { return maxW - barW2 - k * 0.36; }, fSans(600), box.w * 0.046, box.w * 0.030, 2) : null;
      var slh5 = S5 ? S5.fs * 1.36 : 0;
      var sLast5 = S5 ? bottomY - S5.fs * 0.34 : 0;
      var lastBase5 = S5 ? sLast5 - (S5.lines.length - 1) * slh5 - S5.fs * 1.55 : bottomY - fs5 * 0.20;
      var firstBase5 = lastBase5 - (T5.lines.length - 1) * lh5;
      var barTop = firstBase5 - fs5 * 0.84;
      var barBot = lastBase5 + fs5 * 0.16;
      roundRect(ctx, x0, barTop, barW2, barBot - barTop, barW2 / 2);
      ctx.fillStyle = '#FF6B45'; ctx.fill();
      ctx.font = fSans(800)(fs5);
      ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = fs5 * 0.25;
      ctx.fillStyle = '#FFFFFF';
      T5.lines.forEach(function (ln, k) { ctx.fillText(ln, x0 + barW2 + fs5 * 0.34, firstBase5 + k * lh5); });
      if (S5) {
        ctx.font = fSans(600)(S5.fs);
        ctx.shadowBlur = S5.fs * 0.35; ctx.globalAlpha = 0.95;
        S5.lines.forEach(function (ln, k) { ctx.fillText(ln, x0 + barW2 + fs5 * 0.34, sLast5 - (S5.lines.length - 1 - k) * slh5); });
      }
      ctx.restore();
    }

    function transKind(i) {
      var list = theme.transKinds || ['fade'];
      return list[((i - 1) % list.length + list.length) % list.length];
    }

    function drawFrame(t) {
      if (!photos.length) return;
      t = Math.max(0, Math.min(total - 0.0001, t));
      drawBackdrop();
      var i = Math.floor(t / per);
      if (i >= photos.length) i = photos.length - 1;
      var local = t - i * per;
      var trans = Math.min(theme.trans, per * 0.6);
      if (i > 0 && local < trans) {
        var raw = local / trans;
        var q = easeOut(raw);
        var kind = transKind(i);
        if (kind === 'slide') {
          /* 새 장면이 오른쪽에서 매끄럽게 밀고 들어온다 */
          drawSlide(i - 1, t);
          ctx.save(); ctx.translate((1 - q) * W, 0); drawSlide(i, t); ctx.restore();
        } else if (kind === 'slideup') {
          /* 아래에서 위로 올라오며 덮는다 */
          drawSlide(i - 1, t);
          ctx.save(); ctx.translate(0, (1 - q) * H); drawSlide(i, t); ctx.restore();
        } else if (kind === 'zoomin') {
          /* 이전 장면은 살짝 밀려나며 어두워지고, 새 장면은 다가오며 드러난다 */
          ctx.save(); var s0 = 1 + 0.06 * q; ctx.translate(W / 2, H / 2); ctx.scale(s0, s0); ctx.translate(-W / 2, -H / 2); drawSlide(i - 1, t); ctx.restore();
          ctx.save(); ctx.globalAlpha = q; var s1 = 1.07 - 0.07 * q; ctx.translate(W / 2, H / 2); ctx.scale(s1, s1); ctx.translate(-W / 2, -H / 2); drawSlide(i, t); ctx.restore();
        } else if (kind === 'pop') {
          /* 살짝 작게 시작해 부풀며 나타난다 */
          drawSlide(i - 1, t);
          ctx.save(); ctx.globalAlpha = Math.min(1, q * 1.1); var s2 = 0.9 + 0.1 * q; ctx.translate(W / 2, H / 2); ctx.scale(s2, s2); ctx.translate(-W / 2, -H / 2); drawSlide(i, t); ctx.restore();
        } else {
          /* crossfade */
          drawSlide(i - 1, t);
          ctx.save(); ctx.globalAlpha = q; drawSlide(i, t); ctx.restore();
        }
      } else {
        drawSlide(i, t);
      }
    }

    return {
      canvas: canvas, ctx: ctx, photos: photos,
      get W() { return W; }, get H() { return H; }, get per() { return per; }, get duration() { return total; },
      get state() { return st; },
      set: function (k, v) { if (k === 'theme') k = 'themeId'; st[k] = v; if (k === 'themeId' || k === 'ratio' || k === 'quality') relayout(); },
      themeInfo: function () { return THEMES[st.themeId] || THEMES.cozy; },
      drawFrame: drawFrame,
      snapshot: function (t) { drawFrame(t == null ? Math.min(0.8, total * 0.3) : t); return canvas; }
    };
  }

  /* ── MediaRecorder로 실제 영상 파일 만들기 (canvas.captureStream) ── */
  function pickMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    var list = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < list.length; i++) {
      try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return '';
  }

  function record(composer, onProgress, audioStream) {
    return new Promise(function (resolve, reject) {
      var mime = pickMime();
      if (!mime || typeof composer.canvas.captureStream !== 'function') { reject(new Error('no-recorder')); return; }
      var fps = 30;
      var stream, rec;
      try {
        var vStream = composer.canvas.captureStream(fps);
        var tracks = vStream.getVideoTracks().slice();
        if (audioStream && audioStream.getAudioTracks) tracks = tracks.concat(audioStream.getAudioTracks());
        stream = new MediaStream(tracks);
        rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 });
      } catch (e) { reject(e); return; }
      var chunks = [];
      rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
      rec.onerror = function (ev) { reject(ev && ev.error ? ev.error : new Error('recorder-error')); };
      rec.onstop = function () {
        var blob = new Blob(chunks, { type: mime.split(';')[0] });
        resolve({ blob: blob, mime: mime, ext: mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm', duration: composer.duration });
      };
      var dur = composer.duration;
      var t0 = 0;
      composer.drawFrame(0);
      try { rec.start(120); } catch (e) { reject(e); return; }
      t0 = performance.now();
      function tick() {
        var t = (performance.now() - t0) / 1000;
        if (t >= dur) {
          composer.drawFrame(dur - 0.001);
          if (onProgress) onProgress(1);
          setTimeout(function () { try { rec.stop(); } catch (e) {} }, 160);
          return;
        }
        composer.drawFrame(t);
        if (onProgress) onProgress(Math.min(1, t / dur));
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  window.ClipkoRender = { THEMES: THEMES, RATIOS: RATIOS, sizeFor: sizeFor, create: create, record: record, pickMime: pickMime, wrapLines: wrapLines, SAFE_BOTTOM: SAFE_BOTTOM, SAFE_SIDE: SAFE_SIDE };
})();
