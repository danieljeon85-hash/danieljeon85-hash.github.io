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
  var THEMES = {
    cozy: { id: 'cozy', name: '포근한 날', per: 2.8, trans: 0.9, kb: 1.12, capStyle: 'shadow', font: 'sans', subDefault: '포근한 하루였어요', scrim: 0.46 },
    fun: { id: 'fun', name: '신나는 하루', per: 1.9, trans: 0.32, kb: 1.2, capStyle: 'box', font: 'sans', subDefault: '신나는 하루!', scrim: 0.3 },
    cute: { id: 'cute', name: '귀여운 순간', per: 2.4, trans: 0.38, kb: 1.1, capStyle: 'bubble', font: 'hand', subDefault: '귀여운 순간 발견', scrim: 0.14 },
    calm: { id: 'calm', name: '잔잔한 기록', per: 3.2, trans: 1.15, kb: 1.06, capStyle: 'line', font: 'sans', subDefault: '', scrim: 0.34 },
    clean: { id: 'clean', name: '깔끔하게', per: 2.4, trans: 0.45, kb: 1.1, capStyle: 'bar', font: 'sans', subDefault: '', scrim: 0.5 }
  };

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
      var zoom = kbOn ? 1 + (kbTarget - 1) * easeInOut(p) : 1.0;
      /* 방향 번갈아 — 0: 왼→오른쪽, 1: 오른→왼쪽 */
      var dir = (i % 2 === 0) ? 1 : -1;
      var drift = kbOn ? (0.018 * (p - 0.5) * dir) : 0;
      drawPhoto(ctx, photos[i], box, zoom, drift, 0);
      drawFace(box);
      /* 자막 가독성 그라데이션 */
      var sc = theme.scrim;
      if (sc > 0) {
        var g = ctx.createLinearGradient(0, box.y + box.h * 0.42, 0, box.y + box.h);
        g.addColorStop(0, 'rgba(8,12,20,0)');
        g.addColorStop(0.62, 'rgba(8,12,20,' + (sc * 0.55).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(8,12,20,' + sc.toFixed(3) + ')');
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

    function drawCaption(box, p, i) {
      var c = captionText();
      if (!c.title && !c.sub) return;
      var pad = box.w * 0.068;
      var maxW = box.w - pad * 2;
      var style = theme.capStyle;
      ctx.save();
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.letterSpacing = '-0.02em';

      if (style === 'shadow') {
        var fs = Math.round(box.w * 0.082);
        ctx.font = themeFont(theme, st.font, fs, 800);
        var lines = wrapLines(ctx, c.title || c.sub, maxW).slice(0, 2);
        var lh = fs * 1.18;
        var baseY = box.y + box.h - pad - (c.sub ? fs * 0.9 : 0);
        ctx.shadowColor = 'rgba(0,0,0,0.42)'; ctx.shadowBlur = fs * 0.28; ctx.shadowOffsetY = fs * 0.05;
        ctx.fillStyle = '#FFFFFF';
        lines.forEach(function (ln, k) {
          ctx.fillText(ln, box.x + pad, baseY - (lines.length - 1 - k) * lh);
        });
        if (c.sub) {
          var sfs = Math.round(box.w * 0.048);
          ctx.font = themeFont(theme, st.font, sfs, 600);
          ctx.shadowBlur = sfs * 0.3;
          ctx.globalAlpha = 0.92;
          ctx.fillText(c.sub, box.x + pad, box.y + box.h - pad + sfs * 0.1 - 0);
        }
        ctx.restore(); return;
      }

      if (style === 'box') {
        var fs2 = Math.round(box.w * 0.092);
        var sfs2 = Math.round(box.w * 0.05);
        ctx.font = themeFont(theme, st.font, fs2, 800);
        var lines2 = wrapLines(ctx, c.title || c.sub, maxW).slice(0, 2);
        var lh2 = fs2 * 1.16;
        var subH2 = c.sub ? sfs2 * 1.75 : 0;
        var y2 = box.y + box.h - pad - subH2;
        /* 줄마다 네이비 박스 하이라이트 */
        lines2.forEach(function (ln, k) {
          var ly = y2 - (lines2.length - 1 - k) * lh2;
          var tw = ctx.measureText(ln).width;
          roundRect(ctx, box.x + pad - fs2 * 0.34, ly - fs2 * 0.86, tw + fs2 * 0.68, fs2 * 1.16, fs2 * 0.26);
          ctx.fillStyle = '#14213D';
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(ln, box.x + pad, ly);
        });
        if (c.sub) {
          ctx.font = themeFont(theme, st.font, sfs2, 700);
          ctx.fillStyle = '#FFFFFF';
          ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = sfs2 * 0.4;
          ctx.fillText(c.sub, box.x + pad, box.y + box.h - pad);
        }
        ctx.restore(); return;
      }

      if (style === 'bubble') {
        var fs3 = Math.round(box.w * 0.086);
        ctx.font = themeFont(theme, 'hand', fs3, 700);
        var lines3 = wrapLines(ctx, c.title || c.sub, maxW * 0.82).slice(0, 3);
        var lh3 = fs3 * 1.16;
        var maxLine = 0;
        lines3.forEach(function (ln) { maxLine = Math.max(maxLine, ctx.measureText(ln).width); });
        var bw = maxLine + fs3 * 1.1, bh = lines3.length * lh3 + fs3 * 0.62;
        var bx = box.x + pad, by = box.y + box.h - pad - bh - fs3 * 0.55;
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        roundRect(ctx, bx, by, bw, bh, fs3 * 0.62); ctx.fill();
        /* 말풍선 꼬리 */
        ctx.beginPath();
        ctx.moveTo(bx + fs3 * 0.9, by + bh - 2);
        ctx.lineTo(bx + fs3 * 0.55, by + bh + fs3 * 0.62);
        ctx.lineTo(bx + fs3 * 1.6, by + bh - 2);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#14213D';
        lines3.forEach(function (ln, k) {
          ctx.fillText(ln, bx + fs3 * 0.55, by + fs3 * 0.82 + k * lh3);
        });
        /* 살구 점 2개 (귀여움 포인트) */
        ctx.fillStyle = '#F4966A';
        ctx.beginPath(); ctx.arc(bx + bw + fs3 * 0.3, by + fs3 * 0.2, fs3 * 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(bx + bw - fs3 * 0.2, by - fs3 * 0.34, fs3 * 0.11, 0, Math.PI * 2); ctx.fill();
        ctx.restore(); return;
      }

      if (style === 'line') {
        var fs4 = Math.round(box.w * 0.052);
        ctx.font = themeFont(theme, st.font, fs4, 700);
        var lines4 = wrapLines(ctx, c.title || c.sub, maxW).slice(0, 2);
        var lh4 = fs4 * 1.5;
        var yb = box.y + box.h - pad - (c.sub ? fs4 * 1.5 : 0);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = fs4 * 0.4;
        lines4.forEach(function (ln, k) { ctx.fillText(ln, box.x + box.w / 2, yb - (lines4.length - 1 - k) * lh4); });
        /* 얇은 선 + 날짜 느낌의 작은 글씨 */
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = Math.max(1.5, box.w * 0.003);
        var lw = box.w * 0.12;
        var lineY = yb + fs4 * 0.62;
        ctx.beginPath(); ctx.moveTo(box.x + box.w / 2 - lw / 2, lineY); ctx.lineTo(box.x + box.w / 2 + lw / 2, lineY); ctx.stroke();
        if (c.sub) {
          var sfs4 = Math.round(box.w * 0.036);
          ctx.font = themeFont(theme, st.font, sfs4, 500);
          ctx.globalAlpha = 0.86;
          ctx.fillText(c.sub, box.x + box.w / 2, lineY + sfs4 * 1.75);
        }
        ctx.restore(); return;
      }

      /* bar — Biz 깔끔 톤: 왼쪽 포인트 바 + 굵은 제목 + 작은 설명 */
      var fs5 = Math.round(box.w * 0.084);
      var sfs5 = Math.round(box.w * 0.046);
      ctx.font = themeFont(theme, st.font, fs5, 800);
      var lines5 = wrapLines(ctx, c.title || c.sub, maxW - fs5 * 0.6).slice(0, 2);
      var lh5 = fs5 * 1.2;
      var subH5 = c.sub ? sfs5 * 1.8 : 0;
      var y5 = box.y + box.h - pad - subH5;
      var firstBase5 = y5 - (lines5.length - 1) * lh5;
      var barW = Math.max(6, box.w * 0.012);
      var barTop = firstBase5 - fs5 * 0.84;
      var barBot = y5 + fs5 * 0.16;
      roundRect(ctx, box.x + pad, barTop, barW, barBot - barTop, barW / 2);
      ctx.fillStyle = '#FF6B45'; ctx.fill();
      ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = fs5 * 0.25;
      ctx.fillStyle = '#FFFFFF';
      lines5.forEach(function (ln, k) { ctx.fillText(ln, box.x + pad + barW + fs5 * 0.34, firstBase5 + k * lh5); });
      if (c.sub) {
        ctx.font = themeFont(theme, st.font, sfs5, 600);
        ctx.shadowBlur = sfs5 * 0.35;
        ctx.globalAlpha = 0.95;
        ctx.fillText(c.sub, box.x + pad + barW + fs5 * 0.34, box.y + box.h - pad);
      }
      ctx.restore();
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
        drawSlide(i - 1, t);
        ctx.save();
        ctx.globalAlpha = easeOut(local / trans);
        drawSlide(i, t);
        ctx.restore();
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

  window.ClipkoRender = { THEMES: THEMES, RATIOS: RATIOS, sizeFor: sizeFor, create: create, record: record, pickMime: pickMime, wrapLines: wrapLines };
})();
