/* For Daniel's Partners — 공용 코어 (v1.0 · 2026-12-27)
 *  · 시트 API(Apps Script) 또는 미리보기 모드(localStorage)를 같은 방식으로 다룹니다.
 *  · 원탭 복사(클립보드 + 폴백), 포맷, 토스트 포함.
 */
(function (global) {
  'use strict';

  var CFG = global.PARTNERS_CONFIG || {};

  var K = {
    listings: 'fdp:preview:listings',
    bids: 'fdp:preview:bids',
    partners: 'fdp:preview:partners',
    dealer: 'fdp:dealer:code',
    adminKey: 'fdp:admin:key',
    apiUrl: 'fdp:api:url'
  };

  /* ───────── 저장소 ───────── */

  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v === null ? (def === undefined ? '' : def) : v; } catch (e) { return def === undefined ? '' : def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }
  function readJSON(k, def) { try { var v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
  function writeJSON(k, v) { return lsSet(k, JSON.stringify(v)); }

  /* ───────── 설정 / 모드 ───────── */

  function apiUrl() {
    var local = lsGet(K.apiUrl, '');
    if (local) return local;
    return String(CFG.APPS_SCRIPT_URL || '').trim();
  }
  function setApiUrl(url) {
    url = String(url || '').trim();
    if (url) lsSet(K.apiUrl, url); else lsDel(K.apiUrl);
  }
  function isLive() { return !!apiUrl(); }
  function adminKey() { return lsGet(K.adminKey, ''); }
  function setAdminKey(k) { k = String(k || '').trim(); if (k) lsSet(K.adminKey, k); else lsDel(K.adminKey); }

  function saveDealerCode(code) { code = normCode(code); if (code) lsSet(K.dealer, code); else lsDel(K.dealer); }
  function savedDealerCode() { return normCode(lsGet(K.dealer, '')); }

  function link(kind) {
    var L = CFG.LINKS || {};
    if (L[kind]) return L[kind];
    var base = String(CFG.LINKS && CFG.LINKS.hub || '').replace(/\/$/, '');
    var map = { newCar: '/new/', dealer: '/partner/', admin: '/admin/' };
    return map[kind] ? base + map[kind] : '';
  }

  /* ───────── 복사용 문구 ───────── */

  function normCode(v) { return String(v === null || v === undefined ? '' : v).replace(/[^0-9]/g, ''); }

  function buildCopy(kind, opts) {
    opts = opts || {};
    var T = CFG.COPY_TEMPLATES || {};
    var tpl = kind === 'newCar' ? T.newCar : kind === 'dealer' ? T.dealer : (T.admin || '');
    var text = String(tpl || '');
    var code = normCode(opts.code);
    var codeLine = code.length === 4 ? ('· 입장 코드(4자리): ' + code) : '· 입장 코드(4자리)는 따로 안내드릴게요.';
    text = text
      .replace(/\{NEW_URL\}/g, link('newCar'))
      .replace(/\{PARTNER_URL\}/g, link('dealer'))
      .replace(/\{ADMIN_URL\}/g, link('admin'))
      .replace(/\{HUB_URL\}/g, link('hub'))
      .replace(/\{CODE_LINE\}/g, codeLine);
    return text;
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  function copyText(text) {
    var okLegacy = function () { return legacyCopy(text); };
    if (navigator.clipboard && global.isSecureContext && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(okLegacy);
    }
    return Promise.resolve(legacyCopy(text));
  }

  /* ───────── 토스트 ───────── */

  var toastTimer = null;
  function toast(msg, ms) {
    var el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, ms || 2400);
  }

  /* ───────── 포맷 ───────── */

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function fmtMan(won) {
    var n = Number(String(won === null || won === undefined ? '' : won).replace(/[^0-9.]/g, ''));
    if (!isFinite(n) || n <= 0) return '—';
    return Math.round(n / 10000).toLocaleString('ko-KR') + '만 원';
  }
  function fmtKm(v) {
    var n = Number(String(v === null || v === undefined ? '' : v).replace(/[^0-9.]/g, ''));
    if (!isFinite(n) || n <= 0) return '';
    return n.toLocaleString('ko-KR') + ' km';
  }
  function fmtTime(s) { return String(s || '').replace('T', ' ').slice(0, 16); }
  function statusLabel(s) { return s === 'awarded' ? '낙찰' : s === 'closed' ? '마감' : '입찰중'; }
  function roleLabel(r) { return r === 'admin' ? '파트너 등록' : '신차 파트너 등록'; }

  function err(code, message) {
    var e = new Error(message || '요청을 처리하지 못했어요.');
    e.code = code || 'ERROR';
    return e;
  }

  /* ───────── 미리보기 저장소 (시트 API 연결 전) ───────── */

  function seedPreview() {
    if (localStorage.getItem(K.listings) !== null) return;

    var partners = [
      { dealer_code: '1004', dealer_name: '샘플상사(테스트용)', active: true, memo: '미리보기 예시' },
      { dealer_code: '2002', dealer_name: '예시상사(테스트용)', active: true, memo: '미리보기 예시' }
    ];

    var listings = [
      {
        id: 'L-261226-K7Q2', created_at: '2026-12-26 14:20', source_role: 'new_car',
        submitter_name: '김파트너', submitter_phone: '010-0000-0001',
        brand_model: 'BMW 5시리즈 520d xDrive M스포츠', year_month: '2022-09', mileage_km: 41200,
        fuel: '디젤', color: '탄자니트블루',
        options: '파노라마 선루프, 드라이빙 어시스턴트 플러스, 컴포트 패키지',
        accident_history: '무사고', target_note: '목표 4,250만 원 선 · 즉시 출고 가능',
        status: 'open', awarded_dealer: '', awarded_price: '', memo: '미리보기 예시 데이터'
      },
      {
        id: 'L-261226-M3A8', created_at: '2026-12-26 16:05', source_role: 'new_car',
        submitter_name: '박파트너', submitter_phone: '010-0000-0002',
        brand_model: 'BMW 3시리즈 320i M스포츠', year_month: '2021-11', mileage_km: 58400,
        fuel: '가솔린', color: '알파인화이트',
        options: '컴포트 패키지, 하만카돈 사운드',
        accident_history: '앞범퍼 교환 1회', target_note: '목표 3,050만 원',
        status: 'open', awarded_dealer: '', awarded_price: '', memo: '미리보기 예시 데이터'
      },
      {
        id: 'L-261227-C9R4', created_at: '2026-12-27 09:40', source_role: 'admin',
        submitter_name: '전영진', submitter_phone: '010-0000-0000',
        brand_model: 'BMW X3 xDrive20d M스포츠', year_month: '2020-06', mileage_km: 77800,
        fuel: '디젤', color: '카본블랙',
        options: '드라이빙 어시스턴트, 통풍시트',
        accident_history: '무사고', target_note: '목표 3,300만 원',
        status: 'open', awarded_dealer: '', awarded_price: '', memo: '미리보기 예시 데이터'
      },
      {
        id: 'L-261225-D2T6', created_at: '2026-12-25 11:10', source_role: 'admin',
        submitter_name: '전영진', submitter_phone: '010-0000-0000',
        brand_model: 'BMW 4시리즈 420i 쿠페 M스포츠', year_month: '2022-03', mileage_km: 33500,
        fuel: '가솔린', color: '포티마오블루',
        options: 'M스포츠 프로, 헤드업 디스플레이',
        accident_history: '무사고', target_note: '목표 4,650만 원',
        status: 'awarded', awarded_dealer: '샘플상사(테스트용)', awarded_price: 46500000, memo: '미리보기 예시 데이터'
      }
    ];

    var bids = [
      { id: 'B-261226-AA11', created_at: '2026-12-26 15:10', listing_id: 'L-261226-K7Q2', dealer_name: '샘플상사(테스트용)', dealer_code: '1004', bid_price: 41500000, memo: '즉시 입고 가능' },
      { id: 'B-261226-BB22', created_at: '2026-12-26 15:40', listing_id: 'L-261226-K7Q2', dealer_name: '예시상사(테스트용)', dealer_code: '2002', bid_price: 42100000, memo: '일괄 2대 가능' },
      { id: 'B-261226-CC33', created_at: '2026-12-26 17:20', listing_id: 'L-261226-M3A8', dealer_name: '샘플상사(테스트용)', dealer_code: '1004', bid_price: 29800000, memo: '' },
      { id: 'B-261225-EE55', created_at: '2026-12-25 12:00', listing_id: 'L-261225-D2T6', dealer_name: '샘플상사(테스트용)', dealer_code: '1004', bid_price: 46500000, memo: '낙찰' },
      { id: 'B-261225-FF66', created_at: '2026-12-25 12:30', listing_id: 'L-261225-D2T6', dealer_name: '예시상사(테스트용)', dealer_code: '2002', bid_price: 45800000, memo: '' }
    ];

    writeJSON(K.partners, partners);
    writeJSON(K.listings, listings);
    writeJSON(K.bids, bids);
  }

  function previewData() {
    seedPreview();
    var p = readJSON(K.partners, []);
    var l = readJSON(K.listings, []);
    var b = readJSON(K.bids, []);
    return {
      partners: Array.isArray(p) ? p : [],
      listings: Array.isArray(l) ? l : [],
      bids: Array.isArray(b) ? b : []
    };
  }

  function resetPreview() {
    lsDel(K.listings); lsDel(K.bids); lsDel(K.partners);
  }

  function previewId(prefix, existing) {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var d = new Date();
    var day = String(d.getFullYear()).slice(2) + pad2(d.getMonth() + 1) + pad2(d.getDate());
    for (var a = 0; a < 20; a++) {
      var tail = '';
      for (var i = 0; i < 4; i++) tail += chars.charAt(Math.floor(Math.random() * chars.length));
      var id = prefix + '-' + day + '-' + tail;
      if (existing.indexOf(id) < 0) return id;
    }
    return prefix + '-' + day + '-' + String(Date.now()).slice(-4);
  }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function nowLocalStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function stripForDealer(l) {
    return {
      id: l.id, created_at: l.created_at, source_role: l.source_role,
      brand_model: l.brand_model, year_month: l.year_month, mileage_km: l.mileage_km,
      fuel: l.fuel, color: l.color, options: l.options, accident_history: l.accident_history,
      target_note: l.target_note, status: l.status
    };
  }

  /* ───────── 네트워크 ───────── */

  function fetchTimeout(url, opts) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctrl) { try { ctrl.abort(); } catch (e) { } }
        if (!settled) { settled = true; reject(new Error('응답이 너무 늦어요. 잠시 후 다시 시도해 주세요.')); }
      }, 25000);
      if (ctrl) opts.signal = ctrl.signal;
      fetch(url, opts).then(function (res) {
        if (!res.ok) throw new Error('서버 응답 오류 (' + res.status + ')');
        return res.text();
      }).then(function (text) {
        clearTimeout(timer);
        if (settled) return;
        settled = true;
        var data;
        try { data = JSON.parse(text); } catch (e) { reject(new Error('응답 형식이 올바르지 않아요. 배포 URL을 확인해 주세요.')); return; }
        if (data && data.ok === true) { resolve(data); return; }
        var er = new Error((data && (data.message || data.error)) || '요청을 처리하지 못했어요.');
        er.code = (data && data.error) || 'ERROR';
        reject(er);
      }).catch(function (err) {
        clearTimeout(timer);
        if (settled) return;
        settled = true;
        reject(err);
      });
    });
  }

  function apiGet(params) {
    var base = apiUrl();
    var qs = Object.keys(params).map(function (k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(params[k] === undefined ? '' : params[k]);
    }).join('&');
    return fetchTimeout(base + (base.indexOf('?') >= 0 ? '&' : '?') + qs, { method: 'GET', redirect: 'follow' });
  }

  function apiPost(payload) {
    return fetchTimeout(apiUrl(), {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
  }

  function ping() {
    return apiGet({ action: 'ping' });
  }

  /* ───────── 공개 API ───────── */

  function getDealerData(code) {
    code = normCode(code);
    if (!/^\d{4}$/.test(code)) return Promise.reject(err('INVALID_CODE', '상사 코드 4자리를 입력해 주세요.'));

    if (isLive()) {
      return apiGet({ action: 'dealer_listings', code: code }).then(function (res) {
        return { dealer: res.dealer, listings: res.listings || [], bids: res.bids || [], live: true, server_time: res.server_time };
      });
    }

    var p = previewData();
    var partner = null;
    for (var i = 0; i < p.partners.length; i++) {
      if (normCode(p.partners[i].dealer_code) === code && p.partners[i].active) { partner = p.partners[i]; break; }
    }
    if (!partner) return Promise.reject(err('INVALID_CODE', '등록되지 않았거나 사용이 중지된 상사 코드예요.'));

    var listings = p.listings.filter(function (l) { return l.status === 'open'; }).map(stripForDealer);
    var bids = p.bids.filter(function (b) { return normCode(b.dealer_code) === code; });
    return Promise.resolve({
      dealer: { dealer_code: code, dealer_name: partner.dealer_name },
      listings: listings, bids: bids, live: false
    });
  }

  function getAdminData() {
    if (isLive()) {
      var key = adminKey();
      if (!key) return Promise.reject(err('NEED_KEY', '연결 설정 탭에서 관리자 키를 먼저 입력해 주세요.'));
      return apiGet({ action: 'admin_overview', key: key }).then(function (res) {
        return { listings: res.listings || [], bids: res.bids || [], partners: res.partners || [], live: true, server_time: res.server_time };
      });
    }
    var p = previewData();
    return Promise.resolve({ listings: p.listings.slice(), bids: p.bids.slice(), partners: p.partners.slice(), live: false });
  }

  function submitListing(payload) {
    payload = payload || {};
    if (isLive()) {
      var body = {
        action: 'submit_listing',
        source_role: payload.source_role || 'new_car',
        submitter_name: payload.submitter_name || '',
        submitter_phone: payload.submitter_phone || '',
        brand_model: payload.brand_model || '',
        year_month: payload.year_month || '',
        mileage_km: payload.mileage_km === undefined ? '' : payload.mileage_km,
        fuel: payload.fuel || '',
        color: payload.color || '',
        options: payload.options || '',
        accident_history: payload.accident_history || '',
        target_note: payload.target_note || '',
        memo: payload.memo || ''
      };
      if (body.source_role === 'admin') body.key = payload.key || adminKey();
      return apiPost(body).then(function (res) { return res.listing; });
    }

    var role = payload.source_role || 'new_car';
    var brand = String(payload.brand_model || '').trim();
    var name = String(payload.submitter_name || '').trim();
    if (!brand) return Promise.reject(err('MISSING_MODEL', '차종을 입력해 주세요.'));
    if (role === 'new_car' && !name) return Promise.reject(err('MISSING_NAME', '작성자 이름을 입력해 주세요.'));

    var p = previewData();
    var id = previewId('L', p.listings.map(function (l) { return l.id; }));
    var rec = {
      id: id,
      created_at: nowLocalStr(),
      source_role: role,
      submitter_name: name,
      submitter_phone: String(payload.submitter_phone || '').trim(),
      brand_model: brand,
      year_month: String(payload.year_month || '').trim(),
      mileage_km: Number(String(payload.mileage_km || '').replace(/[^0-9.]/g, '')) || '',
      fuel: String(payload.fuel || '').trim(),
      color: String(payload.color || '').trim(),
      options: String(payload.options || '').trim(),
      accident_history: String(payload.accident_history || '').trim(),
      target_note: String(payload.target_note || '').trim(),
      status: 'open',
      awarded_dealer: '',
      awarded_price: '',
      memo: String(payload.memo || '').trim()
    };
    p.listings.push(rec);
    writeJSON(K.listings, p.listings);
    return Promise.resolve(rec);
  }

  function submitBid(payload) {
    payload = payload || {};
    var code = normCode(payload.code);
    if (isLive()) {
      return apiPost({
        action: 'submit_bid',
        code: code,
        listing_id: payload.listing_id || '',
        bid_price: payload.bid_price,
        memo: payload.memo || ''
      }).then(function (res) { return { bid: res.bid, updated: !!res.updated }; });
    }

    var p = previewData();
    var partner = null;
    for (var i = 0; i < p.partners.length; i++) {
      if (normCode(p.partners[i].dealer_code) === code && p.partners[i].active) { partner = p.partners[i]; break; }
    }
    if (!partner) return Promise.reject(err('INVALID_CODE', '등록되지 않았거나 사용이 중지된 상사 코드예요.'));
    var listing = null;
    for (var j = 0; j < p.listings.length; j++) {
      if (p.listings[j].id === payload.listing_id) { listing = p.listings[j]; break; }
    }
    if (!listing) return Promise.reject(err('LISTING_NOT_FOUND', '해당 매물을 찾을 수 없어요.'));
    if (listing.status !== 'open') return Promise.reject(err('NOT_OPEN', '입찰이 마감된 매물이에요.'));
    var price = Math.round(Number(String(payload.bid_price || '').replace(/[^0-9.]/g, '')));
    if (!(price > 0)) return Promise.reject(err('INVALID_PRICE', '입찰가를 숫자로 입력해 주세요.'));

    var existing = null;
    for (var k = 0; k < p.bids.length; k++) {
      if (p.bids[k].listing_id === payload.listing_id && normCode(p.bids[k].dealer_code) === code) { existing = p.bids[k]; break; }
    }
    if (existing) {
      existing.bid_price = price;
      existing.memo = String(payload.memo || '').trim();
      existing.dealer_name = partner.dealer_name;
      existing.created_at = nowLocalStr();
      writeJSON(K.bids, p.bids);
      return Promise.resolve({ bid: existing, updated: true });
    }
    var rec = {
      id: previewId('B', p.bids.map(function (b) { return b.id; })),
      created_at: nowLocalStr(),
      listing_id: payload.listing_id,
      dealer_name: partner.dealer_name,
      dealer_code: code,
      bid_price: price,
      memo: String(payload.memo || '').trim()
    };
    p.bids.push(rec);
    writeJSON(K.bids, p.bids);
    return Promise.resolve({ bid: rec, updated: false });
  }

  function updateListing(payload) {
    payload = payload || {};
    if (isLive()) {
      var body = {
        action: 'update_status',
        key: payload.key || adminKey(),
        listing_id: payload.listing_id,
        status: payload.status
      };
      if (payload.awarded_dealer !== undefined) body.awarded_dealer = payload.awarded_dealer;
      if (payload.awarded_price !== undefined) body.awarded_price = payload.awarded_price;
      if (payload.memo !== undefined) body.memo = payload.memo;
      if (payload.clear_award) body.clear_award = true;
      return apiPost(body).then(function (res) { return res.listing; });
    }

    var p = previewData();
    var row = null;
    for (var i = 0; i < p.listings.length; i++) {
      if (p.listings[i].id === payload.listing_id) { row = p.listings[i]; break; }
    }
    if (!row) return Promise.reject(err('LISTING_NOT_FOUND', '해당 매물을 찾을 수 없어요.'));
    if (['open', 'awarded', 'closed'].indexOf(payload.status) < 0) return Promise.reject(err('BAD_STATUS', '상태 값이 올바르지 않아요.'));
    row.status = payload.status;
    if (payload.awarded_dealer !== undefined) row.awarded_dealer = String(payload.awarded_dealer || '').trim();
    if (payload.awarded_price !== undefined) row.awarded_price = Number(String(payload.awarded_price).replace(/[^0-9.]/g, '')) || '';
    if (payload.memo !== undefined) row.memo = String(payload.memo || '').trim();
    if (payload.status !== 'awarded' && payload.clear_award) { row.awarded_dealer = ''; row.awarded_price = ''; }
    writeJSON(K.listings, p.listings);
    return Promise.resolve(row);
  }

  function upsertPartner(payload) {
    payload = payload || {};
    if (isLive()) {
      return apiPost({
        action: 'upsert_partner',
        key: payload.key || adminKey(),
        dealer_code: payload.dealer_code,
        dealer_name: payload.dealer_name,
        active: !!payload.active,
        memo: payload.memo || ''
      }).then(function (res) { return res.partner; });
    }

    var code = normCode(payload.dealer_code);
    if (!/^\d{4}$/.test(code)) return Promise.reject(err('BAD_CODE', '상사 코드는 숫자 4자리로 입력해 주세요.'));
    var name = String(payload.dealer_name || '').trim();
    if (!name) return Promise.reject(err('MISSING_NAME', '상사명을 입력해 주세요.'));

    var p = previewData();
    var row = null;
    for (var i = 0; i < p.partners.length; i++) {
      if (normCode(p.partners[i].dealer_code) === code) { row = p.partners[i]; break; }
    }
    var rec = { dealer_code: code, dealer_name: name, active: !!payload.active, memo: String(payload.memo || '').trim() };
    if (row) {
      row.dealer_name = rec.dealer_name; row.active = rec.active; row.memo = rec.memo;
    } else {
      p.partners.push(rec);
    }
    writeJSON(K.partners, p.partners);
    return Promise.resolve(rec);
  }

  /* ───────── 공개 ───────── */

  global.FDP = {
    CFG: CFG,
    K: K,
    apiUrl: apiUrl, setApiUrl: setApiUrl, isLive: isLive,
    adminKey: adminKey, setAdminKey: setAdminKey,
    saveDealerCode: saveDealerCode, savedDealerCode: savedDealerCode,
    link: link, buildCopy: buildCopy, copyText: copyText, toast: toast,
    esc: esc, fmtMan: fmtMan, fmtKm: fmtKm, fmtTime: fmtTime, statusLabel: statusLabel, roleLabel: roleLabel,
    normCode: normCode,
    ping: ping,
    getDealerData: getDealerData, getAdminData: getAdminData,
    submitListing: submitListing, submitBid: submitBid,
    updateListing: updateListing, upsertPartner: upsertPartner,
    resetPreview: resetPreview
  };
})(window);
