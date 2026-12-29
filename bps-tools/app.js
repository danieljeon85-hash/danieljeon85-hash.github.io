(() => {
  'use strict';

  const STORAGE_KEY = 'incheon-bps-tools-v1';

  const VEHICLES = [
    {
      id: 'bmw-520i',
      brand: 'BMW',
      name: 'BMW 520i M 스포츠',
      year: 2024,
      mileage: '21,400 km',
      priceMan: 5980,
      color: '미드나잇 네이비',
      statusLabel: '즉시 출고',
      statusKey: 'immediate',
      plate: '12가 3456',
      purchase: '리스 전용',
      image: 'assets/vehicles/bmw-520i.webp',
      alt: 'BMW 520i M 스포츠 스튜디오 이미지'
    },
    {
      id: 'mini-countryman',
      brand: 'MINI',
      name: 'MINI 컨트리맨 S',
      year: 2025,
      mileage: '9,800 km',
      priceMan: 4780,
      color: '브리티시 그린',
      statusLabel: '상품화 D+3',
      statusKey: 'prep',
      plate: '34나 5678',
      purchase: '리스·할부·현금 가능',
      image: 'assets/vehicles/mini-countryman.webp',
      alt: 'MINI 컨트리맨 S 브리티시 그린 스튜디오 이미지'
    }
  ];

  const REGIONS = [
    { name: '서울', fee: 400000 },
    { name: '부산', fee: 350000 },
    { name: '대구', fee: 350000 },
    { name: '인천', fee: 350000 },
    { name: '광주', fee: 320000 },
    { name: '대전', fee: 320000 },
    { name: '울산', fee: 320000 },
    { name: '세종', fee: 320000 },
    { name: '경기', fee: 350000 },
    { name: '강원', fee: 300000 },
    { name: '충북', fee: 300000 },
    { name: '충남', fee: 300000 },
    { name: '전북', fee: 300000 },
    { name: '전남', fee: 300000 },
    { name: '경북', fee: 300000 },
    { name: '경남', fee: 300000 },
    { name: '제주', fee: 350000 }
  ];

  const TERM_MIN = 24;
  const TERM_MAX = 60;
  /* 잔존가치 기준점(24·36·48·60개월) — 사이 개월은 구간별 선형 보간 · 간이 예시 */
  const MODES = [
    { id: 'lease', label: '운용리스', rate: 0.065, residual: 0.45, maxDepositRate: 0.30, anchors: [[24, 0.58], [36, 0.50], [48, 0.45], [60, 0.38]] },
    { id: 'finance', label: '금융리스', rate: 0.062, residual: 0.30, maxDepositRate: 0.30, anchors: [[24, 0.42], [36, 0.36], [48, 0.30], [60, 0.24]] },
    { id: 'installment', label: '할부', rate: 0.058, residual: 0, maxDepositRate: 0.50, anchors: null },
    { id: 'cash', label: '현금', rate: 0, residual: 0, maxDepositRate: 0, anchors: null }
  ];

  function residualRateFor(mode, months) {
    if (!mode || !mode.anchors) return 0;
    const m = Math.min(TERM_MAX, Math.max(TERM_MIN, Math.round(Number(months) || 48)));
    const a = mode.anchors;
    for (let i = 0; i < a.length - 1; i += 1) {
      if (m <= a[i + 1][0]) {
        return Math.round((a[i][1] + (a[i + 1][1] - a[i][1]) * (m - a[i][0]) / (a[i + 1][0] - a[i][0])) * 1000) / 1000;
      }
    }
    return a[a.length - 1][1];
  }

  function pctText(p) {
    const r = Math.round((Number(p) || 0) * 10) / 10;
    return r % 1 === 0 ? String(r) : r.toFixed(1);
  }

  function modeFineText(mode, months) {
    if (mode.id === 'cash') return '현금 구매 간이 예시 · 차량가 + 취득세 + 등록 실비';
    if (mode.id === 'installment') return '할부 간이 예시 · 연 5.8% · 원리금 균등상환 가정';
    const rr = residualRateFor(mode, months);
    return `${mode.label} 간이 예시 · 연 ${(mode.rate * 100).toFixed(1)}% · 만기 잔가 ${pctText(rr * 100)}% 가정`;
  }

  const MARGIN_KEY_MAP = {
    purchase: 'mPurchase',
    sale: 'mSale',
    recondition: 'mRecondition',
    transport: 'mTransport',
    ad: 'mAd',
    fee: 'mFee'
  };

  const MARGIN_KEYS = Object.keys(MARGIN_KEY_MAP);

  const DEFAULT_STATE = {
    vehicleId: 'bmw-520i',
    manualName: '',
    priceMan: 5980,
    year: 2024,
    region: '서울',
    mode: 'lease',
    deposit: null,
    depositMan: null,
    term: 48,
    memo: '',
    margin: { purchase: '', sale: '', recondition: '', transport: '', ad: '', fee: '' }
  };

  const $ = (id) => document.getElementById(id);
  const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const numberFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 });

  const els = {
    toast: $('toast'),
    viewHome: $('view-home'),
    viewSell: $('view-sell'),
    viewBuy: $('view-buy'),
    navBtns: Array.from(document.querySelectorAll('.nav-btn')),
    viewBtns: Array.from(document.querySelectorAll('[data-view]')),
    subTabs: Array.from(document.querySelectorAll('.sub-tab')),
    panelInventory: $('panel-inventory'),
    panelQuote: $('panel-quote'),
    inventorySearch: $('inventorySearch'),
    searchClear: $('searchClear'),
    inventoryGrid: $('inventoryGrid'),
    inventoryCount: $('inventoryCount'),
    subInventoryCount: $('subInventoryCount'),
    filterBtns: Array.from(document.querySelectorAll('.filter-pill')),
    vehicleSelect: $('vehicleSelect'),
    vehiclePreview: $('vehiclePreview'),
    manualNameField: $('manualNameField'),
    manualName: $('manualName'),
    priceInput: $('priceInput'),
    yearInput: $('yearInput'),
    regionSelect: $('regionSelect'),
    taxPreview: $('taxPreview'),
    regionLabel: $('regionLabel'),
    regPreview: $('regPreview'),
    modeBtns: Array.from(document.querySelectorAll('.mode-btn')),
    modeNote: $('modeNote'),
    modeFine: $('modeFine'),
    financeSliders: $('financeSliders'),
    cashNote: $('cashNote'),
    depositRange: $('depositRange'),
    depositOutput: $('depositOutput'),
    depositInput: $('depositInput'),
    depositPills: Array.from(document.querySelectorAll('#depositPills .quick-pill')),
    depositMaxScale: $('depositMaxScale'),
    termRange: $('termRange'),
    termOutput: $('termOutput'),
    termInput: $('termInput'),
    termPills: Array.from(document.querySelectorAll('#termPills .quick-pill')),
    summaryBigLabel: $('summaryBigLabel'),
    summaryAmount: $('summaryAmount'),
    summarySub: $('summarySub'),
    summaryRows: $('summaryRows'),
    printQuoteBtn: $('printQuoteBtn'),
    backToInventory: $('backToInventory'),
    quoteMemo: $('quoteMemo'),
    quoteSaveState: $('quoteSaveState'),
    printDate: $('printDate'),
    printVehicleName: $('printVehicleName'),
    printVehicleMeta: $('printVehicleMeta'),
    printPrice: $('printPrice'),
    printHeroLabel: $('printHeroLabel'),
    printHeroAmount: $('printHeroAmount'),
    printModeLabel: $('printModeLabel'),
    printTermLabel: $('printTermLabel'),
    printRows: $('printRows'),
    printMemo: $('printMemo'),
    marginResult: $('marginResult'),
    marginStatus: $('marginStatus'),
    marginTotalCost: $('marginTotalCost'),
    marginProfit: $('marginProfit'),
    marginPctValue: $('marginPctValue'),
    marginHint: $('marginHint'),
    marginBreakdown: $('marginBreakdown'),
    marginReset: $('marginReset')
  };

  let currentView = 'home';
  let currentSub = 'inventory';
  let inventoryFilter = 'all';
  let searchQuery = '';
  let toastTimer = null;
  let savedTimer = null;

  /* ───────── History back (마우스 뒤로가기 · 폰 스와이프 → 홈) ───────── */
  const HIST_KEY = 'fdp-tools';
  let isPopState = false;
  let histSilent = 0;

  function histState() {
    return { fdp: HIST_KEY, d: 0, view: currentView, sub: currentView === 'sell' ? currentSub : 'inventory' };
  }
  function histDepth() {
    const s = window.history.state;
    return s && s.fdp === HIST_KEY && typeof s.d === 'number' ? s.d : 0;
  }
  function withoutHist(fn) {
    histSilent += 1;
    try { return fn(); } finally { histSilent -= 1; }
  }
  function pushHist() {
    if (isPopState || histSilent) return;
    try {
      const st = histState();
      const prev = window.history.state;
      if (prev && prev.fdp === HIST_KEY && prev.view === st.view && prev.sub === st.sub) return;
      st.d = histDepth() + 1;
      window.history.pushState(st, '');
    } catch (e) { /* noop */ }
  }
  function replaceHist() {
    if (isPopState || histSilent) return;
    try {
      const st = histState();
      st.d = histDepth();
      window.history.replaceState(st, '');
    } catch (e) { /* noop */ }
  }
  function applyHist(st) {
    const src = st && st.fdp === HIST_KEY ? st : { view: 'home', sub: 'inventory' };
    const view = ['home', 'sell', 'buy'].includes(src.view) ? src.view : 'home';
    const sub = view === 'sell' && src.sub === 'quote' ? 'quote' : 'inventory';
    withoutHist(() => {
      setView(view, { scroll: false });
      setSub(sub, { scroll: false });
    });
  }
  window.addEventListener('popstate', (event) => {
    isPopState = true;
    try { applyHist(event.state); } finally { isPopState = false; }
  });

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function scrollTopSmooth() {
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  function parsePositive(value) {
    const num = Number(String(value ?? '').replace(/,/g, ''));
    return Number.isFinite(num) && num > 0 ? num : 0;
  }

  function formatWon(value) {
    const rounded = Math.round(Number(value) || 0);
    return `${numberFormat.format(rounded)}원`;
  }

  function formatManValue(man) {
    const rounded = Math.round((Number(man) || 0) * 10) / 10;
    return `${numberFormat.format(rounded)}만 원`;
  }

  function getToday() {
    const parts = new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const map = {};
    parts.forEach((part) => { map[part.type] = part.value; });
    return `${map.year}.${map.month}.${map.day}`;
  }

  function loadState() {
    const base = {
      ...DEFAULT_STATE,
      margin: { ...DEFAULT_STATE.margin }
    };
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (err) {
      raw = null;
    }
    if (!raw || typeof raw !== 'object') {
      base.depositMan = Math.round(base.priceMan * 0.20);
      return base;
    }

    if (raw.vehicleId === 'manual' || VEHICLES.some((v) => v.id === raw.vehicleId)) base.vehicleId = raw.vehicleId;
    if (typeof raw.manualName === 'string') base.manualName = raw.manualName.slice(0, 80);

    const rawPrice = Number(raw.priceMan);
    if (Number.isFinite(rawPrice) && rawPrice >= 0) base.priceMan = Math.min(100000, rawPrice);

    const rawYear = Number(raw.year);
    if (Number.isFinite(rawYear) && rawYear >= 1990 && rawYear <= 2030) base.year = Math.round(rawYear);

    if (REGIONS.some((r) => r.name === raw.region)) base.region = raw.region;
    if (MODES.some((m) => m.id === raw.mode)) base.mode = raw.mode;

    const rawDepositMan = Number(raw.depositMan);
    if (Number.isFinite(rawDepositMan) && rawDepositMan >= 0) {
      base.depositMan = rawDepositMan;
    } else {
      // 구버전(비율 %) 저장값 → 만 원 금액으로 변환
      const rawDeposit = Number(raw.deposit);
      if (Number.isFinite(rawDeposit)) base.depositMan = base.priceMan * Math.min(40, Math.max(0, rawDeposit)) / 100;
    }
    if (base.depositMan == null) base.depositMan = base.priceMan * 0.20;
    base.depositMan = Math.max(0, Math.round(Number(base.depositMan) || 0));
    if (!Number.isFinite(Number(raw.term)) || Number(raw.term) <= 0) base.term = 48;

    const rawTerm = Number(raw.term);
    if (Number.isFinite(rawTerm)) base.term = Math.min(TERM_MAX, Math.max(TERM_MIN, Math.round(rawTerm)));

    if (typeof raw.memo === 'string') base.memo = raw.memo.slice(0, 500);

    if (raw.margin && typeof raw.margin === 'object') {
      MARGIN_KEYS.forEach((key) => {
        const value = raw.margin[key];
        if (typeof value === 'string' || typeof value === 'number') base.margin[key] = String(value).slice(0, 14);
      });
    }
    return base;
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Storage can be unavailable in private or restricted contexts.
    }
  }

  function markSaved() {
    els.quoteSaveState.textContent = '방금 저장됨';
    if (savedTimer) window.clearTimeout(savedTimer);
    savedTimer = window.setTimeout(() => {
      els.quoteSaveState.textContent = '기기에 저장됨';
    }, 1100);
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => els.toast.classList.remove('show'), 2300);
  }

  function findVehicle(id) {
    return VEHICLES.find((v) => v.id === id) || null;
  }

  function getSelectedVehicle() {
    return state.vehicleId === 'manual' ? null : findVehicle(state.vehicleId);
  }

  /* ───────── Views & tabs ───────── */
  function setView(view, options = {}) {
    const { scroll = true } = options;
    if (!['home', 'sell', 'buy'].includes(view)) view = 'home';
    const viewChanged = currentView !== view;
    currentView = view;

    els.viewHome.hidden = view !== 'home';
    els.viewSell.hidden = view !== 'sell';
    els.viewBuy.hidden = view !== 'buy';

    els.navBtns.forEach((btn) => {
      if (btn.dataset.view === view) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    if (view === 'sell' && currentSub === 'quote') {
      syncQuoteControls();
      updateQuoteOutputs();
    }
    if (view === 'buy') {
      syncMarginInputs();
      updateMargin();
    }
    if (scroll) scrollTopSmooth();
    if (viewChanged) pushHist();
  }

  function setSub(sub, options = {}) {
    const { scroll = true } = options;
    if (!['inventory', 'quote'].includes(sub)) sub = 'inventory';
    const subChanged = currentSub !== sub;
    currentSub = sub;

    els.subTabs.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.sub === sub ? 'true' : 'false');
    });
    els.panelInventory.hidden = sub !== 'inventory';
    els.panelQuote.hidden = sub !== 'quote';

    if (sub === 'quote') {
      syncQuoteControls();
      updateQuoteOutputs();
    }
    if (scroll) scrollTopSmooth();
    if (subChanged) pushHist();
  }

  /* ───────── Inventory ───────── */
  function populateStaticControls() {
    els.vehicleSelect.innerHTML =
      VEHICLES.map((v) => `<option value="${v.id}">${escapeHtml(v.name)}</option>`).join('') +
      '<option value="manual">직접 입력</option>';

    els.regionSelect.innerHTML = REGIONS.map((r) => (
      `<option value="${escapeHtml(r.name)}">${escapeHtml(r.name)}</option>`
    )).join('');
  }

  function normalizeSearch(value) {
    return String(value || '').toLowerCase().replace(/\s+/g, '');
  }

  function getFilteredVehicles() {
    const query = normalizeSearch(searchQuery);
    return VEHICLES.filter((v) => {
      if (inventoryFilter === 'bmw' && v.brand !== 'BMW') return false;
      if (inventoryFilter === 'mini' && v.brand !== 'MINI') return false;
      if (inventoryFilter === 'immediate' && v.statusKey !== 'immediate') return false;
      if (inventoryFilter === 'prep' && v.statusKey !== 'prep') return false;

      if (!query) return true;
      const statusKeyword = v.statusKey === 'prep' ? '상품화중' : '즉시출고';
      const haystack = normalizeSearch([
        v.plate, v.name, v.brand, v.color, v.statusLabel, statusKeyword,
        `${v.year}년식`, v.purchase, v.id
      ].join(' '));
      return haystack.includes(query);
    });
  }

  function renderInventory() {
    const list = getFilteredVehicles();
    els.inventoryCount.textContent = `${list.length}대`;
    els.subInventoryCount.textContent = String(list.length);

    if (!list.length) {
      els.inventoryGrid.innerHTML = `
        <div class="empty">
          <span class="empty-icon"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-search"></use></svg></span>
          <strong>조건에 맞는 샘플 재고가 없습니다</strong>
          <p>다른 검색어나 필터를 선택해 보세요.</p>
          <button type="button" data-reset-inventory>필터 초기화</button>
        </div>`;
      return;
    }

    els.inventoryGrid.innerHTML = list.map((v) => {
      const statusClass = v.statusKey === 'immediate' ? 'immediate' : 'prep';
      return `
        <button class="car-card" type="button" data-vehicle-id="${v.id}" aria-label="${escapeHtml(v.name)} ${escapeHtml(formatManValue(v.priceMan))} ${escapeHtml(v.statusLabel)} 간이 견적서 열기">
          <span class="car-media">
            <img src="${v.image}" alt="${escapeHtml(v.alt)}" width="1152" height="864" loading="lazy" decoding="async">
            <span class="car-badge brand">${escapeHtml(v.brand)}</span>
            <span class="car-badge status ${statusClass}">${escapeHtml(v.statusLabel)}</span>
          </span>
          <span class="car-body">
            <span class="car-head">
              <span class="car-name">${escapeHtml(v.name)}</span>
              <span class="car-plate">${escapeHtml(v.plate)}</span>
            </span>
            <span class="car-meta">${v.year}년식 · ${escapeHtml(v.mileage)} · ${escapeHtml(v.color)}</span>
            <span class="car-foot">
              <span class="car-price">${escapeHtml(formatManValue(v.priceMan))}</span>
              <span class="car-terms">${escapeHtml(v.purchase)}</span>
            </span>
            <span class="car-cta">
              이 차량으로 간이 견적
              <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow-right"></use></svg>
            </span>
          </span>
        </button>`;
    }).join('');
  }

  function resetInventoryFilters() {
    inventoryFilter = 'all';
    searchQuery = '';
    els.inventorySearch.value = '';
    els.searchClear.hidden = true;
    els.filterBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.filter === 'all' ? 'true' : 'false');
    });
    renderInventory();
  }

  function openQuoteForVehicle(id) {
    const vehicle = findVehicle(id);
    if (!vehicle) return;

    state.vehicleId = vehicle.id;
    state.priceMan = vehicle.priceMan;
    state.year = vehicle.year;
    state.manualName = '';
    saveState();

    withoutHist(() => {
      setView('sell', { scroll: false });
      setSub('quote', { scroll: false });
    });
    pushHist();
    syncQuoteControls();
    updateQuoteOutputs();
    scrollTopSmooth();
    showToast(`${vehicle.name} · 간이 견적서를 열었어요`);
  }

  /* ───────── Quote ───────── */
  function calcQuote() {
    const priceMan = Math.max(0, Number(state.priceMan) || 0);
    const price = Math.round(priceMan * 10000);
    const region = REGIONS.find((r) => r.name === state.region) || REGIONS[0];
    const mode = MODES.find((m) => m.id === state.mode) || MODES[0];
    const tax = Math.round(price * 0.07 / 1000) * 1000;
    const reg = region.fee;
    const totalCost = price + tax + reg;
    const months = Math.min(TERM_MAX, Math.max(TERM_MIN, Math.round(Number(state.term) || 48)));
    const maxDepositMan = Math.max(0, Math.round(priceMan * (mode.maxDepositRate || 0)));
    const depositMan = Math.max(0, Math.min(maxDepositMan, Math.round(Number(state.depositMan) || 0)));
    const depositPct = priceMan > 0 ? Math.round((depositMan / priceMan) * 1000) / 10 : 0;
    const deposit = Math.round(depositMan * 10000);
    const residualRate = residualRateFor(mode, months);
    const residual = residualRate ? Math.round(price * residualRate / 10000) * 10000 : 0;

    let monthly = 0;
    let totalPeriod = 0;

    if (mode.id === 'cash') {
      totalPeriod = totalCost;
    } else {
      const monthlyRate = mode.rate / 12;
      const residualPV = residual ? residual / Math.pow(1 + monthlyRate, months) : 0;
      const principalPV = Math.max(0, totalCost - deposit - residualPV);
      const factor = Math.pow(1 + monthlyRate, months);
      const rawMonthly = monthlyRate === 0
        ? principalPV / months
        : principalPV * monthlyRate * factor / (factor - 1);
      monthly = Math.max(0, Math.round(rawMonthly / 1000) * 1000);
      totalPeriod = deposit + monthly * months;
    }

    return {
      priceMan, price, region, mode, tax, reg, totalCost,
      months, depositPct, deposit, depositMan, maxDepositMan, residualRate, residual, monthly, totalPeriod
    };
  }

  function getQuoteRows(q) {
    const rows = [
      { k: '차량가', v: formatWon(q.price) },
      { k: '취득세 (7%)', v: formatWon(q.tax) },
      { k: '등록 실비 예시', s: q.region.name, v: formatWon(q.reg) }
    ];

    if (q.mode.id === 'cash') {
      rows.push({ k: '결제 방식', v: '현금' });
      rows.push({ k: '총 납부 예상', s: '취득세·등록 실비 포함', v: formatWon(q.totalCost), total: true });
    } else {
      rows.push({ k: '선납금', s: `${pctText(q.depositPct)}%`, v: `−${formatWon(q.deposit)}` });
      rows.push({ k: '구매 방식', s: `연 ${(q.mode.rate * 100).toFixed(1)}%`, v: q.mode.label });
      rows.push({ k: '기간', v: `${q.months}개월` });
      if (q.residual > 0) {
        rows.push({ k: '만기 잔가 예상', s: `차량가의 ${pctText(q.residualRate * 100)}%`, v: formatWon(q.residual) });
      }
      rows.push({
        k: '기간 총 납입 예상',
        s: q.residual > 0 ? '선납금 포함 · 잔가 제외' : '선납금 포함',
        v: formatWon(q.totalPeriod),
        total: true
      });
    }
    return rows;
  }

  function setRangeFill(input, percent) {
    input.style.setProperty('--pct', `${Math.max(0, Math.min(100, percent))}%`);
  }

  function updateModeControls() {
    const mode = MODES.find((m) => m.id === state.mode) || MODES[0];
    els.modeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.mode === mode.id ? 'true' : 'false');
    });
    els.modeNote.textContent = mode.label;
    els.modeFine.textContent = modeFineText(mode, state.term);
    const isCash = mode.id === 'cash';
    els.financeSliders.hidden = isCash;
    els.cashNote.hidden = !isCash;
  }

  function renderVehiclePreview() {
    const vehicle = getSelectedVehicle();
    if (vehicle) {
      els.vehiclePreview.innerHTML = `
        <img src="${vehicle.image}" alt="" width="86" height="64">
        <div class="vp-copy">
          <span class="vp-kicker">${escapeHtml(vehicle.brand)} SAMPLE</span>
          <span class="vp-name">${escapeHtml(vehicle.name)}</span>
          <span class="vp-meta">${state.year}년식 · ${escapeHtml(vehicle.mileage)} · ${escapeHtml(vehicle.plate)} · ${escapeHtml(vehicle.color)}</span>
        </div>`;
      return;
    }
    els.vehiclePreview.innerHTML = `
      <span class="vp-empty"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-car"></use></svg></span>
      <div class="vp-copy">
        <span class="vp-kicker">MANUAL INPUT</span>
        <span class="vp-name">${escapeHtml(state.manualName.trim() || '직접 입력 차량')}</span>
        <span class="vp-meta">${state.year}년식 · 직접 입력 조건</span>
      </div>`;
  }

  function renderSummaryRows(q) {
    const rows = getQuoteRows(q);
    els.summaryRows.innerHTML = rows.map((row) => `
      <div class="summary-row${row.total ? ' total' : ''}">
        <dt class="k">${escapeHtml(row.k)}${row.s ? `<small>${escapeHtml(row.s)}</small>` : ''}</dt>
        <dd class="v">${escapeHtml(row.v)}</dd>
      </div>`).join('');
    return rows;
  }

  function renderPrintSheet(q, rows, valid) {
    const vehicle = getSelectedVehicle();
    const name = vehicle ? vehicle.name : (state.manualName.trim() || '직접 입력 차량');
    const meta = vehicle
      ? `${state.year}년식 · ${vehicle.mileage} · ${vehicle.plate} · ${vehicle.color}`
      : `${state.year}년식 · 직접 입력`;
    const isCash = q.mode.id === 'cash';

    els.printDate.textContent = getToday();
    els.printVehicleName.textContent = name;
    els.printVehicleMeta.textContent = meta;
    els.printPrice.textContent = formatManValue(q.priceMan);
    els.printHeroLabel.textContent = isCash ? '현금 일시 납부' : '월 납입 예상';
    els.printHeroAmount.textContent = valid ? formatWon(isCash ? q.totalCost : q.monthly) : '—';
    els.printModeLabel.textContent = q.mode.label;
    els.printTermLabel.textContent = isCash ? '일시 납부' : `${q.months}개월`;
    els.printRows.innerHTML = rows.map((row) => `
      <tr class="${row.total ? 'total' : ''}">
        <td>${escapeHtml(row.k)}${row.s ? ` · ${escapeHtml(row.s)}` : ''}</td>
        <td>${escapeHtml(row.v)}</td>
      </tr>`).join('');
    els.printMemo.textContent = state.memo.trim() || '—';
  }

  function refreshPrint() {
    const q = calcQuote();
    renderPrintSheet(q, getQuoteRows(q), q.price > 0);
  }

  function syncQuickControls(q) {
    if (state.depositMan !== q.depositMan) state.depositMan = q.depositMan;
    if (state.term !== q.months) state.term = q.months;
    els.depositPills.forEach((btn) => {
      const pct = Number(btn.dataset.depositPct);
      const target = Math.round(q.priceMan * pct / 100);
      btn.setAttribute('aria-pressed', Math.abs(q.depositMan - target) < 1 ? 'true' : 'false');
    });
    els.termPills.forEach((btn) => {
      btn.setAttribute('aria-pressed', Number(btn.dataset.term) === q.months ? 'true' : 'false');
    });
    if (document.activeElement !== els.depositInput) els.depositInput.value = q.depositMan.toLocaleString('ko-KR');
    if (document.activeElement !== els.termInput) els.termInput.value = String(q.months);
    els.depositRange.value = String(q.depositMan);
    els.termRange.value = String(q.months);
  }

  function syncQuoteControls() {
    els.vehicleSelect.value = state.vehicleId;
    const isManual = state.vehicleId === 'manual';
    els.manualNameField.hidden = !isManual;
    els.manualName.value = isManual ? state.manualName : '';
    els.priceInput.value = state.priceMan ?? '';
    els.yearInput.value = state.year ?? '';
    els.regionSelect.value = state.region;
    els.quoteMemo.value = state.memo ?? '';
    els.modeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.mode === state.mode ? 'true' : 'false');
    });
  }

  function updateQuoteOutputs() {
    const q = calcQuote();
    const mode = q.mode;
    updateModeControls();
    renderVehiclePreview();

    els.taxPreview.textContent = formatWon(q.tax);
    els.regionLabel.textContent = q.region.name;
    els.regPreview.textContent = `약 ${formatWon(q.reg)}`;

    els.depositOutput.textContent = `${pctText(q.depositPct)}% · ${formatManValue(q.depositMan)}`;
    els.depositMaxScale.textContent = `최대 ${formatManValue(q.maxDepositMan)} (${Math.round((mode.maxDepositRate || 0) * 100)}%)`;
    els.termOutput.textContent = `${q.months}개월`;
    setRangeFill(els.depositRange, q.maxDepositMan > 0 ? (q.depositMan / q.maxDepositMan) * 100 : 0);
    setRangeFill(els.termRange, ((q.months - TERM_MIN) / (TERM_MAX - TERM_MIN)) * 100);
    syncQuickControls(q);

    const rows = renderSummaryRows(q);
    const isCash = mode.id === 'cash';
    const valid = q.price > 0;

    els.summaryBigLabel.textContent = isCash ? '현금 일시 납부' : '월 납입 예상';
    els.summaryAmount.textContent = valid ? formatWon(isCash ? q.totalCost : q.monthly) : '—';
    els.summarySub.textContent = !valid
      ? '차량 가격을 입력해 주세요.'
      : isCash
        ? '차량가 + 취득세 + 등록 실비 예시'
        : '간이 예시 · 심사 후 확정';

    renderPrintSheet(q, rows, valid);
  }

  /* ───────── Margin calculator ───────── */
  function getMarginInput(key) {
    return $(MARGIN_KEY_MAP[key]);
  }

  function syncMarginInputs() {
    MARGIN_KEYS.forEach((key) => {
      getMarginInput(key).value = state.margin[key] ?? '';
    });
  }

  function getMarginValues() {
    const purchase = parsePositive(state.margin.purchase);
    const sale = parsePositive(state.margin.sale);
    const recondition = parsePositive(state.margin.recondition);
    const transport = parsePositive(state.margin.transport);
    const ad = parsePositive(state.margin.ad);
    const fee = parsePositive(state.margin.fee);
    const totalCost = purchase + recondition + transport + ad + fee;
    return { purchase, sale, recondition, transport, ad, fee, totalCost };
  }

  function updateMargin() {
    const values = getMarginValues();
    const margin = values.sale - values.totalCost;
    const percent = values.sale > 0 ? (margin / values.sale) * 100 : 0;
    const epsilon = 0.000001;
    const tone = margin > epsilon ? 'profit' : margin < -epsilon ? 'loss' : 'even';

    els.marginResult.dataset.tone = tone;
    els.marginStatus.textContent = tone === 'profit' ? '흑자' : tone === 'loss' ? '적자' : '손익분기';
    els.marginTotalCost.textContent = formatManValue(values.totalCost);

    const profitPrefix = margin > epsilon ? '+' : margin < -epsilon ? '−' : '';
    els.marginProfit.textContent = `${profitPrefix}${formatManValue(Math.abs(margin))}`;

    const percentPrefix = margin > epsilon ? '+' : margin < -epsilon ? '−' : '';
    els.marginPctValue.textContent = `${percentPrefix}${Math.abs(percent).toFixed(1)}%`;

    const hasAny = MARGIN_KEYS.some((key) => String(state.margin[key] ?? '').trim() !== '');
    els.marginHint.textContent = !hasAny
      ? '금액을 입력하면 즉시 계산됩니다.'
      : tone === 'profit'
        ? '예상 판매가에서 총 원가를 뺀 흑자 구간입니다.'
        : tone === 'loss'
          ? '총 원가가 예상 판매가를 넘어 적자 구간입니다.'
          : '총 원가와 예상 판매가가 같습니다.';

    const breakdown = [
      ['매입가', values.purchase],
      ['상품화비', values.recondition],
      ['탁송비', values.transport],
      ['광고/기타 비용', values.ad],
      ['매도비/수수료', values.fee]
    ];
    els.marginBreakdown.innerHTML = breakdown.map(([label, amount]) => `
      <div class="summary-row">
        <dt class="k">${label}</dt>
        <dd class="v">${formatManValue(amount)}</dd>
      </div>`).join('');
  }

  /* ───────── Event bindings ───────── */
  function bindEvents() {
    els.viewBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        if (view === 'home' && histDepth() > 0) {
          try { window.history.go(-histDepth()); return; } catch (e) { /* fall through */ }
        }
        withoutHist(() => {
          if (btn.dataset.portal === 'sell' && currentSub !== 'inventory') setSub('inventory', { scroll: false });
          setView(view);
        });
        pushHist();
      });
    });

    els.subTabs.forEach((btn) => {
      btn.addEventListener('click', () => setSub(btn.dataset.sub));
    });

    els.backToInventory.addEventListener('click', () => {
      const hs = window.history.state;
      if (hs && hs.fdp === HIST_KEY && hs.view === 'sell' && hs.sub === 'quote') {
        window.history.back();
        return;
      }
      withoutHist(() => setSub('inventory'));
      replaceHist();
    });

    els.inventorySearch.addEventListener('input', () => {
      searchQuery = els.inventorySearch.value;
      els.searchClear.hidden = searchQuery.length === 0;
      renderInventory();
    });

    els.searchClear.addEventListener('click', () => {
      searchQuery = '';
      els.inventorySearch.value = '';
      els.searchClear.hidden = true;
      renderInventory();
      els.inventorySearch.focus();
    });

    els.filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        inventoryFilter = btn.dataset.filter || 'all';
        els.filterBtns.forEach((other) => {
          other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
        });
        renderInventory();
      });
    });

    els.inventoryGrid.addEventListener('click', (event) => {
      const resetBtn = event.target.closest('[data-reset-inventory]');
      if (resetBtn) {
        resetInventoryFilters();
        return;
      }
      const card = event.target.closest('[data-vehicle-id]');
      if (card) openQuoteForVehicle(card.dataset.vehicleId);
    });

    els.vehicleSelect.addEventListener('change', () => {
      const id = els.vehicleSelect.value;
      state.vehicleId = id;
      if (id === 'manual') {
        state.manualName = '';
      } else {
        const vehicle = findVehicle(id);
        if (vehicle) {
          state.priceMan = vehicle.priceMan;
          state.year = vehicle.year;
          state.manualName = '';
        }
      }
      syncQuoteControls();
      updateQuoteOutputs();
      saveState();
      markSaved();
    });

    els.manualName.addEventListener('input', () => {
      state.manualName = els.manualName.value.slice(0, 80);
      renderVehiclePreview();
      refreshPrint();
      saveState();
      markSaved();
    });

    els.priceInput.addEventListener('input', () => {
      const value = Number(els.priceInput.value);
      state.priceMan = Number.isFinite(value) && value > 0 ? Math.min(100000, value) : 0;
      updateQuoteOutputs();
      saveState();
      markSaved();
    });

    els.yearInput.addEventListener('input', () => {
      const value = Number(els.yearInput.value);
      state.year = Number.isFinite(value) && value > 0
        ? Math.max(1990, Math.min(2030, Math.round(value)))
        : new Date().getFullYear();
      updateQuoteOutputs();
      saveState();
      markSaved();
    });

    els.regionSelect.addEventListener('change', () => {
      state.region = els.regionSelect.value;
      updateQuoteOutputs();
      saveState();
      markSaved();
    });

    els.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode || 'lease';
        updateQuoteOutputs();
        saveState();
        markSaved();
      });
    });

    els.depositRange.addEventListener('input', () => {
      state.depositMan = Math.round(Number(els.depositRange.value) || 0);
      updateQuoteOutputs();
      saveState();
      markSaved();
    });

    els.depositInput.addEventListener('input', () => {
      const digits = els.depositInput.value.replace(/[^0-9]/g, '');
      if (digits === '') return;
      const q0 = calcQuote();
      state.depositMan = Math.min(Number(digits), q0.maxDepositMan);
      updateQuoteOutputs();
      saveState();
      markSaved();
    });
    els.depositInput.addEventListener('blur', () => {
      els.depositInput.value = Math.round(Number(state.depositMan) || 0).toLocaleString('ko-KR');
      updateQuoteOutputs();
    });
    els.depositInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); els.depositInput.blur(); }
    });
    els.depositPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        const q0 = calcQuote();
        state.depositMan = Math.min(q0.maxDepositMan, Math.round(q0.priceMan * Number(btn.dataset.depositPct) / 100));
        updateQuoteOutputs();
        saveState();
        markSaved();
      });
    });

    els.termRange.addEventListener('input', () => {
      state.term = Math.min(TERM_MAX, Math.max(TERM_MIN, Math.round(Number(els.termRange.value) || 48)));
      updateQuoteOutputs();
      saveState();
      markSaved();
    });
    els.termInput.addEventListener('input', () => {
      const digits = els.termInput.value.replace(/[^0-9]/g, '');
      if (digits === '') return;
      const v = Number(digits);
      if (v >= TERM_MIN && v <= TERM_MAX) {
        state.term = v;
        updateQuoteOutputs();
        saveState();
        markSaved();
      }
    });
    els.termInput.addEventListener('blur', () => {
      els.termInput.value = String(state.term);
      updateQuoteOutputs();
    });
    els.termInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); els.termInput.blur(); }
    });
    els.termPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.term = Number(btn.dataset.term);
        updateQuoteOutputs();
        saveState();
        markSaved();
      });
    });

    els.quoteMemo.addEventListener('input', () => {
      state.memo = els.quoteMemo.value.slice(0, 500);
      refreshPrint();
      saveState();
      markSaved();
    });

    els.printQuoteBtn.addEventListener('click', () => {
      window.print();
    });

    MARGIN_KEYS.forEach((key) => {
      const input = getMarginInput(key);
      input.addEventListener('input', () => {
        state.margin[key] = input.value;
        updateMargin();
        saveState();
      });
    });

    els.marginReset.addEventListener('click', () => {
      MARGIN_KEYS.forEach((key) => {
        state.margin[key] = '';
        getMarginInput(key).value = '';
      });
      updateMargin();
      saveState();
      showToast('매입 계산기를 초기화했어요');
    });
  }

  function init() {
    populateStaticControls();
    bindEvents();
    renderInventory();
    syncQuoteControls();
    updateQuoteOutputs();
    syncMarginInputs();
    updateMargin();
    try { window.history.replaceState({ fdp: HIST_KEY, d: 0, view: 'home', sub: 'inventory' }, ''); } catch (e) { /* noop */ }
    withoutHist(() => {
      setView('home', { scroll: false });
      setSub('inventory', { scroll: false });
    });
  }

  init();
})();
