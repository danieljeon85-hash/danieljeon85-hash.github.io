(() => {
  'use strict';

  const STORAGE_KEY = 'incheon-bps-tools-v1';

  /* 재고 종류 1줄 분류 (2026-12-29 clean02)
     · 1줄: 전체 · 데모 · 일반 · 랜/비딩 · 위탁
     · 일반 선택 시 서브: 전체 · 현금 · 할부 · 리스 (차량 fundTypes 기준) */
  const STOCK_TYPES = [
    { key: 'demo', label: '데모' },
    { key: 'general', label: '일반' },
    { key: 'landing', label: '랜/비딩', keys: ['landing', 'bidding'] },
    { key: 'consign', label: '위탁' }
  ];
  const FUND_TYPES = [
    { key: 'cash', label: '현금' },
    { key: 'installment', label: '할부' },
    { key: 'lease', label: '리스' }
  ];

  /* 보증 4단계 신호등 — extended(연장) · basic(기본) · check(확인 필요) · void(중간 해지·환불) */
  const WARRANTY_META = {
    extended: { label: '보증연장 적용', tone: 'extended' },
    basic: { label: '기본 보증 잔여', tone: 'basic' },
    check: { label: '⚠ 연장/환불 확인 필요', tone: 'check' },
    void: { label: '⛔ 중간 해지·환불 (보증 불가)', tone: 'void' }
  };

  const MARGIN_WARRANTY = {
    check: { tone: 'check', title: '⚠ 연장/환불 확인 필요', desc: '최초 신차 구매 시 보증연장 가입·중간 환불 이력을 확인하세요.' },
    extended: { tone: 'extended', title: '보증연장 적용', desc: '잔여 보증기간을 확인하고 고객에게 안내하세요.' },
    basic: { tone: 'basic', title: '기본 보증 잔여', desc: '보증기간 내 수리 해당 여부를 확인하세요.' },
    void: { tone: 'void', title: '⛔ 중간 해지·환불 (보증 불가)', desc: '보증 적용 불가 — 매입가·고객 안내 시 주의' }
  };

  const AD_PLATFORMS = [
    { key: 'encar', short: '엔카', full: 'SK엔카', card: '엔카', color: '#E1251B' },
    { key: 'bps', short: 'BPS', full: 'BMW BPS', card: 'BMW KR', color: '#17406F' },
    { key: 'kcar', short: 'KCar', full: 'K Car', card: '케이카', color: '#D22626' },
    { key: 'bavarian', short: '바바리안', full: '바바리안 BPS', card: '바바리안', color: '#475569' }
  ];

  /* 판매완료 → 4대장 내림 완료 샘플 (입사 후 실제 연동 예정) */
  const AD_SOLD_SAMPLES = [
    { name: 'MINI 쿠퍼 S', plate: '23마 1122', soldDate: '2026-12-27' }
  ];

  const SERVICE_KINDS = {
    accident: '사고',
    longRepair: '보증 장기수리',
    breakdown: '일반 고장',
    consumable: '소모품'
  };

  const GATE_WARRANTY_LABEL = {
    extended: '보증연장',
    basic: '기본 보증',
    check: '미확인 · 확인 필요',
    expired: '보증 만료',
    void: '중간 해지·환불 (보증 불가)'
  };

  /* 유료 보증연장 안내 — 차급별 1년 / 2년 (공식 요금표 연동 예정 · 예시 자리) */
  const WARRANTY_EXT_TIERS = [
    { key: 'bmw-3', label: 'BMW 3·4시리즈', y1: '예: 89만 원', y2: '예: 158만 원' },
    { key: 'bmw-5', label: 'BMW 5시리즈', y1: '예: 109만 원', y2: '예: 196만 원' },
    { key: 'bmw-x', label: 'BMW X·6·7시리즈', y1: '예: 139만 원', y2: '예: 250만 원' },
    { key: 'mini', label: 'MINI', y1: '예: 79만 원', y2: '예: 142만 원' }
  ];
  const WARRANTY_TIER_OF = {
    'bmw-520i': 'bmw-5',
    'bmw-530i': 'bmw-5',
    'mini-countryman': 'mini',
    'mini-countryman-grey': 'mini'
  };

  /* ───────── 내 고객 (CRM) 5단계 ───────── */
  const CRM_STAGES = [
    { key: 'prospect', label: '가망' },
    { key: 'consulting', label: '상담 중' },
    { key: 'contract', label: '계약 중' },
    { key: 'delivered', label: '출고 완료' },
    { key: 'lost', label: '해약·이탈' }
  ];
  const CRM_CHANCE_LABEL = { high: '상', mid: '중', low: '하' };
  /* 샘플 고객 5명 (단계별 1명 · localStorage에 저장됨) */
  const CRM_SAMPLES = [
    { id: 'crm-s1', name: '김민준', phone: '010-1234-0001', model: 'BMW 520i M 스포츠', chance: 'high', lastContact: '2026-12-27', stage: 'prospect', memo: '주말 시승 예약 · 배우자와 재방문 예정', sample: true },
    { id: 'crm-s2', name: '이서연', phone: '010-1234-0002', model: 'MINI 컨트리맨 S', chance: 'mid', lastContact: '2026-12-28', stage: 'consulting', memo: '운용리스 48개월 견적 전달 · 선납금 조정 문의', sample: true },
    { id: 'crm-s3', name: '박지훈', phone: '010-1234-0003', model: 'BMW 530i M 스포츠', chance: 'high', lastContact: '2026-12-26', stage: 'contract', memo: '금융 심사 서류 접수 · 12/30 계약 예정', sample: true },
    { id: 'crm-s4', name: '최유진', phone: '010-1234-0004', model: 'MINI 컨트리맨 S (그레이)', chance: 'mid', lastContact: '2026-12-22', stage: 'delivered', memo: '12/24 출고 완료 · 1주 후 사후 연락 예정', sample: true },
    { id: 'crm-s5', name: '정현우', phone: '010-1234-0005', model: 'BMW 520i M 스포츠', chance: 'low', lastContact: '2026-12-19', stage: 'lost', memo: '금리 부담으로 보류 · 3개월 후 재문의 요청', sample: true }
  ];

  const VEHICLES = [
    {
      id: 'bmw-520i',
      brand: 'BMW',
      series: '5시리즈',
      name: 'BMW 520i M 스포츠',
      year: 2024,
      mileage: '21,400 km',
      priceMan: 5980,
      color: '미드나잇 네이비',
      interior: '코냑',
      accident: 'none',
      accidentItems: [],
      recondition: '앞범퍼 도색 1 · 교환 없음',
      recondItems: [
        { label: '앞범퍼 도색', when: '2026.12.20', note: '교환 없음' },
        { label: '앞범퍼 좌측 휠아치 판금', when: '2026.12.18', note: '미세 판금' },
        { label: '운전석 도어 미세 흠집 보정', when: '2026.12.17', note: '경미' },
        { label: '실내 크리닝 · 광택', when: '2026.12.16', note: '상품화' }
      ],
      insurance: { count: 0, amountMan: 0 },
      insuranceItems: [],
      wheelScratches: 0,
      statusLabel: '즉시 출고',
      statusKey: 'immediate',
      plate: '12가 3456',
      vin: 'WBA53FJ00RWH12345',
      purchase: '리스 전용',
      stockType: 'general',
      fundTypes: ['lease'],
      intakeDate: '2026-12-18',
      dailyCost: 33000,
      estMargin: 3200000,
      warranty: { state: 'extended', until: '2028-06-30' },
      ads: { encar: true, bps: true, kcar: true, bavarian: true },
      image: 'assets/vehicles/bmw-520i.webp',
      alt: 'BMW 520i M 스포츠 스튜디오 이미지',
      lookup: {
        market: { buyFrom: 5250, buyTo: 5550, saleFrom: 5800, saleTo: 6100 },
        auto: { purchase: 5400, sale: 5980 },
        service: [
          { date: '2026.08', item: '엔진오일/필터 교환', km: '18,400km' },
          { date: '2026.05', item: '앞 브레이크 패드 교체', km: '15,900km' },
          { date: '2025.11', item: '타이어 4본 교체', km: '12,600km' }
        ]
      }
    },
    {
      id: 'mini-countryman',
      brand: 'MINI',
      series: '컨트리맨',
      name: 'MINI 컨트리맨 S',
      year: 2025,
      mileage: '9,800 km',
      priceMan: 4780,
      color: '브리티시 그린',
      interior: '라이트 그레이',
      accident: 'none',
      accidentItems: [],
      recondition: '뒤 범퍼 도색 1 · 교환 없음',
      recondItems: [
        { label: '뒤 범퍼 도색', when: '2026.11.28', note: '교환 없음' }
      ],
      insurance: { count: 1, amountMan: 185 },
      insuranceItems: [
        { label: '자차 · 뒤 범퍼 도색', when: '2026.09.14', note: '185만 원' }
      ],
      wheelScratches: 2,
      statusLabel: '상품화 D+3',
      statusKey: 'prep',
      plate: '34나 5678',
      vin: 'WMZ53BR00S3P56789',
      purchase: '리스·할부·현금 가능',
      stockType: 'demo',
      fundTypes: ['lease', 'installment', 'cash'],
      intakeDate: '2026-11-20',
      dailyCost: 28000,
      estMargin: 2600000,
      warranty: { state: 'basic', until: '2027-11-15' },
      ads: { encar: true, bps: true, kcar: false, bavarian: true },
      image: 'assets/vehicles/mini-countryman.webp',
      alt: 'MINI 컨트리맨 S 브리티시 그린 스튜디오 이미지',
      lookup: {
        market: { buyFrom: 4150, buyTo: 4380, saleFrom: 4650, saleTo: 4900 },
        auto: { purchase: 4280, sale: 4780 },
        service: [
          { date: '2026.09', item: '엔진오일/필터 교환', km: '8,200km' },
          { date: '2026.03', item: '에어컨 필터 교체', km: '5,100km' }
        ]
      }
    },
    {
      id: 'bmw-530i',
      brand: 'BMW',
      series: '5시리즈',
      name: 'BMW 530i M 스포츠',
      year: 2024,
      mileage: '28,600 km',
      priceMan: 6480,
      color: '미드나잇 네이비',
      interior: '블랙',
      accident: 'simpleExchange',
      accidentItems: [
        { label: '운전석 앞 휀더 교환', when: '2026.10.08', note: '보험 처리' },
        { label: '조수석 앞도어 교환', when: '2025.11.21', note: '보험 처리' },
        { label: '앞범퍼 판금', when: '2026.02.12', note: '단순 수리' }
      ],
      recondition: '운전석 휀더 교환 · 도색 2',
      recondItems: [
        { label: '운전석 앞 휀더 교환', when: '2026.10.20', note: '교환 1' },
        { label: '앞범퍼 도색', when: '2026.10.18', note: '도색 1' },
        { label: '조수석 앞도어 도색', when: '2026.10.17', note: '도색 2' },
        { label: '휠 4본 광택 · 실내 크리닝', when: '2026.10.15', note: '상품화' }
      ],
      insurance: { count: 2, amountMan: 420 },
      insuranceItems: [
        { label: '자차 · 운전석 앞 휀더 교환', when: '2026.10.08', note: '320만 원' },
        { label: '자차 · 조수석 앞도어 교환', when: '2025.11.21', note: '100만 원' }
      ],
      wheelScratches: 3,
      statusLabel: '즉시 출고',
      statusKey: 'immediate',
      plate: '56다 9012',
      vin: 'WBA53FJ05RWH67890',
      purchase: '할부·현금 가능',
      stockType: 'landing',
      fundTypes: ['installment', 'cash'],
      intakeDate: '2026-10-26',
      dailyCost: 55000,
      estMargin: 4200000,
      warranty: { state: 'check', note: '보증연장 가입·환불 이력 미확인' },
      ads: { encar: true, bps: true, kcar: true, bavarian: true },
      image: 'assets/vehicles/bmw-530i-rear.webp',
      alt: 'BMW 530i M 스포츠 리어 스튜디오 이미지',
      lookup: {
        market: { buyFrom: 5700, buyTo: 5980, saleFrom: 6300, saleTo: 6650 },
        auto: { purchase: 5860, sale: 6480 },
        service: [
          { date: '2026.10', item: '운전석 휀더 교환', km: '27,900km' },
          { date: '2026.07', item: '엔진오일/필터 교환', km: '25,300km' },
          { date: '2026.02', item: '앞범퍼 도색', km: '22,100km' }
        ]
      }
    },
    {
      id: 'mini-countryman-grey',
      brand: 'MINI',
      series: '컨트리맨',
      name: 'MINI 컨트리맨 S (그레이)',
      year: 2025,
      mileage: '12,300 km',
      priceMan: 4590,
      color: '멜팅 실버',
      interior: '블랙',
      accident: 'none',
      accidentItems: [],
      recondition: '도색 없음 · 교환 없음',
      recondItems: [],
      insurance: { count: 0, amountMan: 0 },
      insuranceItems: [],
      wheelScratches: 1,
      statusLabel: '상품화 D+1',
      statusKey: 'prep',
      plate: '78라 3456',
      vin: 'WMZ53BR02S3P43210',
      purchase: '리스승계 · 현금 가능',
      stockType: 'general',
      fundTypes: ['lease', 'cash'],
      isLease: true,
      intakeDate: '2026-12-22',
      dailyCost: 40000,
      estMargin: 1900000,
      warranty: { state: 'void', note: '중간 해지·환불 이력' },
      ads: { encar: false, bps: false, kcar: false, bavarian: false },
      image: 'assets/vehicles/mini-countryman-grey.webp',
      alt: 'MINI 컨트리맨 S 멜팅 실버 스튜디오 이미지',
      lookup: {
        market: { buyFrom: 3950, buyTo: 4200, saleFrom: 4480, saleTo: 4700 },
        auto: { purchase: 4080, sale: 4590 },
        service: [
          { date: '2026.11', item: '엔진오일/필터 교환', km: '11,200km' },
          { date: '2026.06', item: '브레이크 오일 교환', km: '7,800km' }
        ]
      }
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

  /* ───────── 고객 유형별 필요서류 · 이전·계약 절차 (공유 스펙) ───────── */
  const CUST_TYPES = {
    '개인': {
      docs: ['매수인 신분증 (본인 확인)', '도장 — 개인 인감 또는 자필 서명', '잔금 (계좌이체 영수증)', '자동차보험 가입 확인', '취득세 감면 대상이면 증빙서류 (다자녀 · 장애인 · 국가유공자 등)', '등록 대행 위임장 (대행 시)'],
      steps: ['계약 · 가계약금 납부', '서류 확인 · 잔금 납부', '명의이전 등록 (취득세 신고)', '보험 가입 · 인도']
    },
    '공동명의': {
      docs: ['공동명의자 전원 신분증', '공동명의자 전원 도장 또는 자필 서명', '공동명의 합의 확인 (지분 비율)', '주민등록등본 (공동명의 확인)', '잔금 (계좌이체 영수증)', '자동차보험 가입 확인', '취득세 감면 대상이면 증빙서류'],
      steps: ['공동명의자 전원 동의 · 계약', '전원 서류 확인 · 잔금 납부', '공동명의 명의이전 등록', '보험 가입 · 인도']
    },
    '개인사업자': {
      docs: ['사업자등록증 사본', '대표자 신분증 · 도장 (개인 인감)', '사업자 계좌 입금 내역 · 잔금', '매입세액공제용 세금계산서 발행 정보', '자동차보험 가입 확인', '등록 대행 위임장 (대행 시)'],
      steps: ['계약 · 가계약금 납부', '사업자 서류 확인 · 잔금 납부', '사업자 명의 이전 등록 · 세금계산서', '보험 가입 · 인도']
    },
    '법인': {
      docs: ['사업자등록증 사본', '법인등기부등본 (최근 발급분)', '법인인감증명서 · 법인 인감도장', '대표자 신분증', '법인 결재 서류 (품의 · 계약 승인)', '매입세액공제용 세금계산서 발행 정보', '법인 계좌 입금 내역 · 잔금', '자동차보험 가입 확인'],
      steps: ['법인 결재 · 계약', '법인 서류 확인 · 법인계좌 입금', '법인 명의 이전 등록', '보험 가입 · 인도']
    }
  };

  const TERM_MIN = 24;
  const TERM_MAX = 60;
  /* 잔존가치 기준점(24·36·48·60개월) — 사이 개월은 구간별 선형 보간 · 간이 예시 */
  const MODES = [
    { id: 'lease', label: '운용리스', rate: 0.065, residual: 0.40, maxDepositRate: 0.30, anchors: [[24, 0.46], [36, 0.43], [48, 0.40], [60, 0.35]] },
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

  function modeFineText(mode, months, residualRate) {
    if (mode.id === 'cash') return '현금 구매 간이 예시 · 차량가 + 취득세 + 등록 실비';
    if (mode.id === 'installment') return '할부 간이 예시 · 연 5.8% · 원리금 균등상환 가정';
    const rr = (typeof residualRate === 'number') ? residualRate : residualRateFor(mode, months);
    return `${mode.label} 간이 예시 · 연 ${(mode.rate * 100).toFixed(1)}% · 만기 잔가 ${pctText(rr * 100)}% 가정`;
  }

  const MARGIN_KEY_MAP = {
    purchase: 'mPurchase',
    sale: 'mSale',
    recondition: 'mRecondition',
    transport: 'mTransport',
    transfer: 'mTransfer',
    ad: 'mAd',
    fee: 'mFee'
  };

  const MARGIN_KEYS = Object.keys(MARGIN_KEY_MAP);
  /* 02 매입 · 사고·수리 부위 메모(선택) — 계산에는 쓰지 않고 요약에만 표시 */
  const MARGIN_MEMO_MAX = 80;

  const DEFAULT_STATE = {
    vehicleId: 'bmw-520i',
    manualName: '',
    priceMan: 5980,
    year: 2024,
    region: '인천',
    acqKind: 'ice',
    acqDate: '',
    mode: 'lease',
    deposit: null,
    depositMan: null,
    term: 48,
    residualPct: null,
    memo: '',
    customerName: '',
    customerPhone: '',
    custType: '개인',
    managerName: '전영진',
    managerPhone: '010-4083-3205',
    savedQuotes: [],
    compareOptions: [],
    crmCustomers: [],
    margin: { purchase: '', sale: '', recondition: '', transport: '', transfer: '', ad: '', fee: '' },
    marginAccidentMemo: '',
    marginMode: 'cash',
    monthlyLease: '',
    holdDays: '30',
    warrantyStatus: 'check',
    serviceQueue: [],
    sns: { naver: '', instagram: '', youtube: '' }
  };

  const $ = (id) => document.getElementById(id);
  const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const numberFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 1 });

  const els = {
    toast: $('toast'),
    viewHome: $('view-home'),
    viewSell: $('view-sell'),
    viewBuy: $('view-buy'),
    /* 20261231-bpsglass01 · 3안 — 판매·매입에서만 보이는 초슬림 상단 탭 (홈은 히어로 하단 글래스 탭) */
    slimNav: $('slimNav'),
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
    filterBtns: Array.from(document.querySelectorAll('.filter-pill:not(.type-pill):not(.fund-pill)')),
    stockTypeBtns: Array.from(document.querySelectorAll('.type-pill')),
    fundTypeBtns: Array.from(document.querySelectorAll('.fund-pill')),
    fundRow: $('fundRow'),
    myStockBar: $('myStockBar'),
    msHold: $('msHold'),
    msOver60: $('msOver60'),
    msAdjust: $('msAdjust'),
    msDaily: $('msDaily'),
    msOver60Wrap: $('msOver60Wrap'),
    msAdjustWrap: $('msAdjustWrap'),
    msList: $('msList'),
    msCountAll: $('msCountAll'),
    msCountLong: $('msCountLong'),
    msCountIssue: $('msCountIssue'),
    stockModal: $('stockModal'),
    stockClose: $('stockClose'),
    stockBody: $('stockBody'),
    stockChips: $('stockChips'),
    stockTitle: $('stockModalTitle'),
    inventoryReportBtn: $('inventoryReportBtn'),
    adLive: $('adLive'),
    adUnreg: $('adUnreg'),
    adSold: $('adSold'),
    vehicleSelect: $('vehicleSelect'),
    vehiclePreview: $('vehiclePreview'),
    manualNameField: $('manualNameField'),
    manualName: $('manualName'),
    priceInput: $('priceInput'),
    yearInput: $('yearInput'),
    regionSelect: $('regionSelect'),
    taxPreview: $('taxPreview'),
    taxBasisLabel: $('taxBasisLabel'),
    acqKindChips: Array.from(document.querySelectorAll('#acqKindChips [data-acq-kind]')),
    acqDateInput: $('acqDateInput'),
    acqCreditLabel: $('acqCreditLabel'),
    acqNote: $('acqNote'),
    regionLabel: $('regionLabel'),
    regPreview: $('regPreview'),
    modeBtns: Array.from(document.querySelectorAll('.mode-btn')),
    modeNote: $('modeNote'),
    modeFine: $('modeFine'),
    financeSliders: $('financeSliders'),
    cashNote: $('cashNote'),
    depositInput: $('depositInput'),
    depositPills: Array.from(document.querySelectorAll('#depositPills .quick-pill')),
    termInput: $('termInput'),
    termPills: Array.from(document.querySelectorAll('#termPills .quick-pill')),
    residualPctInput: $('residualPctInput'),
    residualPills: Array.from(document.querySelectorAll('#residualPills .quick-pill')),
    residualRow: $('residualRow'),
    vehiclePicker: $('vehiclePicker'),
    vehiclePickerClose: $('vehiclePickerClose'),
    quickAddBtn: $('quickAddBtn'),
    quickAddCount: $('quickAddCount'),
    cmpChips: $('cmpChips'),
    cmpPdfBtn: $('cmpPdfBtn'),
    quoteCustAcc: $('quoteCustAcc'),
    modelPanel: $('modelPanel'),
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
    printHeroNote: $('printHeroNote'),
    printGMode: $('printGMode'),
    printGTerm: $('printGTerm'),
    printGDeposit: $('printGDeposit'),
    printGResidual: $('printGResidual'),
    printTableLeft: $('printTableLeft'),
    printTableRight: $('printTableRight'),
    printCarMedia: $('printCarMedia'),
    printCarImg: $('printCarImg'),
    printSpecs: $('printSpecs'),
    printWarranty: $('printWarranty'),
    printCustomer: $('printCustomer'),
    printCustomerPhone: $('printCustomerPhone'),
    printMemo: $('printMemo'),
    custName: $('custName'),
    custPhone: $('custPhone'),
    custType: $('custType'),
    custDocs: $('custDocs'),
    mgrName: $('mgrName'),
    mgrPhone: $('mgrPhone'),
    printManager: $('printManager'),
    printCustType: $('printCustType'),
    printCustDocs: $('printCustDocs'),
    printCustSteps: $('printCustSteps'),
    copyQuoteBtn: $('copyQuoteBtn'),
    cmpCard: $('cmpCard'),
    cmpAddBtn: $('cmpAddBtn'),
    cmpCount: $('cmpCount'),
    cmpLead: $('cmpLead'),
    cmpTable: $('cmpTable'),
    cmpEditors: $('cmpEditors'),
    printSheet: $('printSheet'),
    printCmp: $('printCmp'),
    printCmpTable: $('printCmpTable'),
    printCmpNote: $('printCmpNote'),
    custDocsAccSub: $('custDocsAccSub'),
    a4Preview: $('a4Preview'),
    a4PreviewFrame: $('a4PreviewFrame'),
    a4PreviewPrint: $('a4PreviewPrint'),
    a4PreviewClose: $('a4PreviewClose'),
    a4PreviewClose2: $('a4PreviewClose2'),
    saveQuoteBtn: $('saveQuoteBtn'),
    savedQuoteToggle: $('savedQuoteToggle'),
    savedQuoteCount: $('savedQuoteCount'),
    savedQuoteList: $('savedQuoteList'),
    crmModal: $('crmModal'),
    crmClose: $('crmClose'),
    crmStageChips: $('crmStageChips'),
    crmList: $('crmList'),
    crmListTitle: $('crmListTitle'),
    crmListCount: $('crmListCount'),
    crmAddToggle: $('crmAddToggle'),
    crmForm: $('crmForm'),
    crmFormCancel: $('crmFormCancel'),
    crmName: $('crmName'),
    crmPhone: $('crmPhone'),
    crmModel: $('crmModel'),
    crmChance: $('crmChance'),
    crmStage: $('crmStage'),
    crmLastContact: $('crmLastContact'),
    crmMemo: $('crmMemo'),
    crmCopyBtn: $('crmCopyBtn'),
    crmTotalBadge: $('crmTotalBadge'),
    marginResult: $('marginResult'),
    marginStatus: $('marginStatus'),
    marginTotalCost: $('marginTotalCost'),
    marginProfit: $('marginProfit'),
    marginPctValue: $('marginPctValue'),
    marginHint: $('marginHint'),
    marginBreakdown: $('marginBreakdown'),
    marginReset: $('marginReset'),
    marginModeBtns: Array.from(document.querySelectorAll('.seg-btn')),
    leaseBlock: $('leaseBlock'),
    mMonthlyLease: $('mMonthlyLease'),
    mHoldDays: $('mHoldDays'),
    leaseDaily: $('leaseDaily'),
    leaseCum: $('leaseCum'),
    leaseHoldLabel: $('leaseHoldLabel'),
    leaseDdayCell: $('leaseDdayCell'),
    leaseDday: $('leaseDday'),
    leaseStrip: $('leaseStrip'),
    stripDaily: $('stripDaily'),
    stripCum: $('stripCum'),
    stripDays: $('stripDays'),
    stripDdayCell: $('stripDdayCell'),
    stripDday: $('stripDday'),
    taxList: $('taxList'),
    mWarranty: $('mWarranty'),
    mAccidentMemo: $('mAccidentMemo'),
    warrantyBanner: $('warrantyBanner'),
    marginForm: document.querySelector('.margin-form'),
    plateForm: $('plateForm'),
    plateInput: $('plateInput'),
    plateResult: $('plateResult'),
    plateChips: Array.from(document.querySelectorAll('.plate-chip')),
    serviceModal: $('serviceModal'),
    warrantyModal: $('warrantyModal'),
    warrantyClose: $('warrantyClose'),
    warrantyBody: $('warrantyBody'),
    snsModal: $('snsModal'),
    snsClose: $('snsClose'),
    snsSaveBtn: $('snsSaveBtn'),
    snsNaver: $('snsNaver'),
    snsInsta: $('snsInsta'),
    snsYoutube: $('snsYoutube'),
    snsRegBadge: $('snsRegBadge'),
    snsTile: $('openSnsBtn'),
    serviceClose: $('serviceClose'),
    svPlate: $('svPlate'),
    svPlateHint: $('svPlateHint'),
    svType: $('svType'),
    svWhen: $('svWhen'),
    svMemo: $('svMemo'),
    svLongWrap: $('svLongWrap'),
    svLong: $('svLong'),
    svLoaner: $('svLoaner'),
    loanerGate: $('loanerGate'),
    svWarranty: $('svWarranty'),
    svUsed: $('svUsed'),
    svDays: $('svDays'),
    loanerChecks: $('loanerChecks'),
    loanerBanner: $('loanerBanner'),
    svCopy: $('svCopy'),
    svQueue: $('svQueue'),
    svLoanerCopy: $('svLoanerCopy'),
    svQueueList: $('svQueueList')
  };

  let currentView = 'home';
  let currentSub = 'inventory';
  let currentModal = null;
  let currentWarrantyId = null;
  let currentStockId = null;
  let currentLookup = null;
  let inventoryFilter = 'all';
  let modelFilter = 'all';
  let modelPanelBrand = null;
  let stockTypeFilter = 'all';
  let fundTypeFilter = 'all';
  let msFilter = 'all';
  let adCheckMap = {};
  let searchQuery = '';
  let toastTimer = null;
  let savedTimer = null;
  let crmFilter = 'all';
  let crmFormOpen = false;
  let crmEditingMemoId = null;
  let crmEditId = null;
  let crmMemoFlashId = null;
  let crmMemoFlashTimer = null;

  /* ───────── History back (마우스 뒤로가기 · 폰 스와이프 → 홈) ───────── */
  const HIST_KEY = 'fdp-tools';
  let isPopState = false;
  let histSilent = 0;

  function histState() {
    return { fdp: HIST_KEY, d: 0, view: currentView, sub: currentView === 'sell' ? currentSub : 'inventory', modal: currentModal, warranty: currentWarrantyId, stock: currentStockId, lookup: currentView === 'buy' ? currentLookup : null };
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
      if (prev && prev.fdp === HIST_KEY && prev.view === st.view && prev.sub === st.sub && (prev.modal || null) === (st.modal || null) && (prev.lookup || null) === (st.lookup || null) && (prev.warranty || null) === (st.warranty || null) && (prev.stock || null) === (st.stock || null)) return;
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
    const src = st && st.fdp === HIST_KEY ? st : { view: 'home', sub: 'inventory', modal: null, warranty: null, stock: null, lookup: null };
    const view = ['home', 'sell', 'buy'].includes(src.view) ? src.view : 'home';
    const sub = view === 'sell' && src.sub === 'quote' ? 'quote' : 'inventory';
    const modal = (src.modal === 'service' || src.modal === 'warranty' || src.modal === 'sns' || src.modal === 'crm' || src.modal === 'stock') ? src.modal : null;
    const warrantyId = typeof src.warranty === 'string' && src.warranty ? src.warranty : null;
    const stockId = typeof src.stock === 'string' && src.stock ? src.stock : null;
    const lookup = typeof src.lookup === 'string' && src.lookup ? src.lookup : null;
    withoutHist(() => {
      setView(view, { scroll: false });
      setSub(sub, { scroll: false });
      currentWarrantyId = warrantyId;
      currentStockId = stockId;
      setModal(modal);
      currentLookup = lookup;
      renderLookup(lookup);
      if (lookup && els.plateInput) els.plateInput.value = lookup;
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

  const sampleCrmCustomers = () => CRM_SAMPLES.map((c) => ({ ...c }));

  function cleanCrmCustomer(it) {
    if (!it || typeof it !== 'object') return null;
    const name = String(it.name || '').trim().slice(0, 30);
    if (!name) return null;
    const stage = CRM_STAGES.some((s) => s.key === it.stage) ? it.stage : 'prospect';
    const chance = ['high', 'mid', 'low'].includes(it.chance) ? it.chance : 'mid';
    const lastContact = /^\d{4}-\d{2}-\d{2}$/.test(String(it.lastContact || '')) ? it.lastContact : '';
    return {
      id: String(it.id || ('crm-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36))).slice(0, 40),
      name,
      phone: String(it.phone || '').slice(0, 20),
      model: String(it.model || '').slice(0, 60),
      chance,
      lastContact,
      stage,
      memo: String(it.memo || '').slice(0, 300),
      sample: !!it.sample
    };
  }

  function cleanSavedQuote(it) {
    if (!it || typeof it !== 'object') return null;
    const vehicleLabel = String(it.vehicleLabel || '').trim().slice(0, 80);
    if (!vehicleLabel) return null;
    const mode = MODES.some((m) => m.id === it.mode) ? it.mode : 'lease';
    const region = REGIONS.some((r) => r.name === it.region) ? it.region : '인천';
    const vehicleId = it.vehicleId === 'manual' || VEHICLES.some((v) => v.id === it.vehicleId) ? it.vehicleId : 'manual';
    return {
      id: String(it.id || ('sq-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36))).slice(0, 40),
      savedAt: String(it.savedAt || ''),
      customerName: String(it.customerName || '').trim().slice(0, 30) || '이름 없음',
      customerPhone: String(it.customerPhone || '').trim().slice(0, 20),
      vehicleId,
      vehicleLabel,
      manualName: String(it.manualName || '').slice(0, 80),
      priceMan: Math.max(0, Math.min(100000, Number(it.priceMan) || 0)),
      year: Math.max(1990, Math.min(2030, Math.round(Number(it.year) || 2024))),
      region,
      mode,
      depositMan: Math.max(0, Number(it.depositMan) || 0),
      term: Math.min(TERM_MAX, Math.max(TERM_MIN, Math.round(Number(it.term) || 48))),
      residualPct: (it.residualPct === null || it.residualPct === undefined || it.residualPct === '') ? null : Math.max(0, Math.min(80, Math.round(Number(it.residualPct) * 10) / 10)),
      monthly: Math.max(0, Number(it.monthly) || 0),
      totalPeriod: Math.max(0, Number(it.totalPeriod) || 0),
      residual: Math.max(0, Number(it.residual) || 0),
      memo: String(it.memo || '').slice(0, 500)
    };
  }

  /* ───────── 비교 견적 — 최대 4안 (20261230-bpspolish02) ───────── */
  const CMP_MAX = 4;                 /* 1안(기본 견적) + 추가 비교안 3개 = 최대 4안 */
  const CMP_MAX_EXTRA = CMP_MAX - 1;
  const CMP_PRESETS = [
    { key: 'none',   label: '무선납',      name: '무선납',      mode: 'lease',       initType: '선납', initPct: 0,  term: 48, rate: 6.5, residualPct: null },
    { key: 'pre30',  label: '선납 30%',    name: '선납 30%',    mode: 'lease',       initType: '선납', initPct: 30, term: 48, rate: 6.5, residualPct: null },
    { key: 'guar30', label: '보증금 30%',  name: '보증금 30%',  mode: 'lease',       initType: '보증', initPct: 30, term: 48, rate: 6.5, residualPct: null },
    { key: 'inst60', label: '할부 60개월', name: '할부 60개월', mode: 'installment', initType: '선납', initPct: 0,  term: 60, rate: 5.8, residualPct: 0 }
  ];
  const CMP_ROWS = [
    ['init', '초기 비용(선납/보증)'],
    ['monthly', '월 납입금'],
    ['term', '기간/금리'],
    ['maturity', '만기 인수/잔가'],
    ['total', '총 납입액']
  ];

  function cmpManText(won) {
    const man = Math.round((Number(won) || 0) / 10000);
    return `${numberFormat.format(man)}만 원`;
  }

  function cmpCleanOption(it) {
    if (!it || typeof it !== 'object') return null;
    const mode = MODES.some((m) => m.id === it.mode) ? it.mode : 'lease';
    const md = MODES.find((m) => m.id === mode) || MODES[0];
    const term = Math.min(TERM_MAX, Math.max(TERM_MIN, Math.round(Number(it.term) || 48)));
    const name = String(it.name || md.label).trim().slice(0, 16) || md.label;
    return {
      id: String(it.id || ('cmp-' + Math.random().toString(36).slice(2, 9))).slice(0, 40),
      preset: CMP_PRESETS.some((p) => p.key === it.preset) ? it.preset : '',
      name,
      mode,
      initType: it.initType === '보증' ? '보증' : '선납',
      initMan: Math.max(0, Math.round(Number(it.initMan) || 0)),
      term,
      rate: Math.max(0, Math.min(30, Math.round((Number(it.rate) || 0) * 100) / 100)),
      residualPct: Math.max(0, Math.min(80, Math.round((Number(it.residualPct) || 0) * 10) / 10)),
      recommended: !!it.recommended
    };
  }

  function cmpOptionFromPreset(preset) {
    const q0 = calcQuote();
    const md = MODES.find((m) => m.id === preset.mode) || MODES[0];
    const rr = residualRateFor(md, preset.term);
    const capMan = Math.round(q0.priceMan * (md.maxDepositRate || 0));
    const initMan = Math.min(capMan, Math.round(q0.priceMan * (preset.initPct || 0) / 100));
    return {
      id: 'cmp-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
      preset: preset.key,
      name: preset.name,
      mode: preset.mode,
      initType: preset.initType,
      initMan,
      term: preset.term,
      rate: preset.rate,
      residualPct: preset.residualPct == null ? Math.round(rr * 1000) / 10 : preset.residualPct,
      recommended: false
    };
  }

  function calcCompareOption(opt, base) {
    const mode = MODES.find((m) => m.id === opt.mode) || MODES[0];
    const price = base.price;
    const priceMan = base.priceMan;
    const isCash = mode.id === 'cash';
    const months = Math.min(TERM_MAX, Math.max(TERM_MIN, Math.round(Number(opt.term) || 48)));
    const capMan = Math.max(0, Math.round(priceMan * (mode.maxDepositRate || 0)));
    const initMan = Math.max(0, Math.min(capMan, Math.round(Number(opt.initMan) || 0)));
    const init = Math.round(initMan * 10000);
    const initPct = priceMan > 0 ? Math.round(initMan / priceMan * 1000) / 10 : 0;
    const hasRes = !!mode.anchors;
    const residualPct = hasRes ? Math.max(0, Math.min(80, Math.round((Number(opt.residualPct) || 0) * 10) / 10)) : 0;
    const residual = hasRes && residualPct > 0 ? Math.round(price * residualPct / 100 / 10000) * 10000 : 0;
    const ratePct = isCash ? 0 : Math.max(0, Math.min(30, Math.round((Number(opt.rate) || 0) * 100) / 100));
    const rate = ratePct / 100;
    const totalCost = base.totalCost;
    let monthly = 0;
    let totalPeriod = 0;
    if (isCash) {
      totalPeriod = totalCost;
    } else {
      const monthlyRate = rate / 12;
      const residualPV = residual ? residual / Math.pow(1 + monthlyRate, months) : 0;
      const principalPV = Math.max(0, totalCost - init - residualPV);
      const factor = Math.pow(1 + monthlyRate, months);
      const rawMonthly = monthlyRate === 0 ? principalPV / months : principalPV * monthlyRate * factor / (factor - 1);
      monthly = Math.max(0, Math.round(rawMonthly / 1000) * 1000);
      totalPeriod = init + monthly * months;
    }
    return {
      isCash, mode, months, initMan, init, initPct,
      initType: opt.initType === '보증' ? '보증' : '선납',
      hasRes, residualPct, residual, ratePct, monthly, totalPeriod, totalCost
    };
  }

  function baseCompareInfo(q) {
    const isCash = q.mode.id === 'cash';
    return {
      isCash, mode: q.mode, months: q.months,
      initMan: q.depositMan, init: q.deposit, initPct: q.depositPct, initType: '선납',
      hasRes: !!q.residualRate, residualPct: Math.round(q.residualRate * 1000) / 10, residual: q.residual,
      ratePct: Math.round(q.mode.rate * 1000) / 10, monthly: q.monthly, totalPeriod: q.totalPeriod, totalCost: q.totalCost
    };
  }

  function cmpCells(c) {
    const isCash = c.isCash;
    const initMain = c.init > 0 ? `${c.initType} ${cmpManText(c.init)}` : (isCash ? '—' : '없음');
    const initSub = c.init > 0
      ? `${pctText(c.initPct)}%${c.initType === '보증' ? ' · 만기 반환' : ''}`
      : (isCash ? '' : '0%');
    const monthlyMain = isCash ? '일시 납부' : formatWon(c.monthly);
    const monthlySub = isCash ? '' : (c.residual > 0 ? '만기 잔가 별도' : '');
    const termMain = isCash ? '일시 납부' : `${c.months}개월 · 연 ${c.ratePct.toFixed(1)}%`;
    const matMain = c.residual > 0 ? cmpManText(c.residual) : '—';
    const matSub = c.residual > 0 ? `${pctText(c.residualPct)}%` : (isCash ? '' : (c.hasRes ? '잔가 없음' : '해당 없음'));
    const totalMain = cmpManText(isCash ? c.totalCost : c.totalPeriod);
    let totalSub = '';
    if (isCash) totalSub = '취득세·등록 실비 포함';
    else if (c.init > 0) totalSub = c.initType === '보증' ? '보증금 포함 · 만기 반환' : '선납금 포함';
    return {
      init: { main: initMain, sub: initSub },
      monthly: { main: monthlyMain, sub: monthlySub },
      term: { main: termMain, sub: '' },
      maturity: { main: matMain, sub: matSub },
      total: { main: totalMain, sub: totalSub }
    };
  }

  function compareColumns() {
    const q = calcQuote();
    const base = baseCompareInfo(q);
    const baseLabel = q.mode.label + (base.isCash ? '' : ` · ${q.months}개월`);
    const cols = [{
      isBase: true, no: 1, name: '기본안', modeLabel: baseLabel, recommended: false, cells: cmpCells(base)
    }];
    (Array.isArray(state.compareOptions) ? state.compareOptions : []).forEach((opt, i) => {
      const c = calcCompareOption(opt, q);
      cols.push({
        isBase: false, no: i + 2, name: (opt.name || `${i + 2}안`).slice(0, 16),
        modeLabel: c.mode.label + (c.isCash ? '' : ` · ${c.months}개월`),
        recommended: !!opt.recommended, cells: cmpCells(c), opt, calc: c
      });
    });
    return cols;
  }

  function cmpScreenTableHtml(cols) {
    const head = '<thead><tr><th scope="col" class="cmp-k cmp-corner">구분</th>'
      + cols.map((c) => {
        const cls = 'cmp-col' + (c.isBase ? ' is-base' : '') + (c.recommended ? ' is-rec' : '');
        return `<th scope="col" class="${cls}">`
          + `<span class="cmp-col-no">${c.no}안</span>${c.recommended ? '<span class="cmp-badge">추천</span>' : ''}`
          + `<b class="cmp-col-nm">${escapeHtml(c.name)}</b>`
          + `<span class="cmp-col-s">${escapeHtml(c.modeLabel)}</span>`
          + '</th>';
      }).join('') + '</tr></thead>';
    const body = '<tbody>' + CMP_ROWS.map(([k, label]) => {
      const cells = cols.map((c) => {
        const v = c.cells[k];
        const cls = 'cmp-v' + (c.recommended ? ' is-rec' : '');
        return `<td class="${cls}"><b>${escapeHtml(v.main)}</b>${v.sub ? `<small>${escapeHtml(v.sub)}</small>` : ''}</td>`;
      }).join('');
      return `<tr class="cmp-row cmp-row-${k}"><th scope="row" class="cmp-k">${label}</th>${cells}</tr>`;
    }).join('') + '</tbody>';
    return head + body;
  }

  function cmpPrintTableHtml(cols) {
    const head = '<thead><tr><th class="pck">구분</th>'
      + cols.map((c) => `<th class="pcx${c.recommended ? ' rec' : ''}"><span>${c.no}안</span>${c.recommended ? '<i>추천</i>' : ''}`
        + `<b>${escapeHtml(c.name)}</b><em>${escapeHtml(c.modeLabel)}</em></th>`).join('') + '</tr></thead>';
    const body = '<tbody>' + CMP_ROWS.map(([k, label]) => {
      const cells = cols.map((c) => {
        const v = c.cells[k];
        return `<td class="pcv${c.recommended ? ' rec' : ''}">${escapeHtml(v.main)}${v.sub ? `<small>${escapeHtml(v.sub)}</small>` : ''}</td>`;
      }).join('');
      return `<tr class="pc-${k}"><th class="pck">${label}</th>${cells}</tr>`;
    }).join('') + '</tbody>';
    return head + body;
  }

  /* 프리셋(선납 30% 등)으로 만든 비교안은 차량가가 바뀌면 같은 비율로 자동 재계산 */
  function cmpRescalePresets(q) {
    const opts = state.compareOptions || [];
    let changed = false;
    opts.forEach((opt, i) => {
      if (!opt.preset) return;
      const preset = CMP_PRESETS.find((p) => p.key === opt.preset);
      if (!preset || !preset.initPct) return;
      const md = MODES.find((m) => m.id === opt.mode) || MODES[0];
      if (!md.maxDepositRate) return;
      const cap = Math.round(q.priceMan * md.maxDepositRate);
      const want = Math.min(cap, Math.round(q.priceMan * preset.initPct / 100));
      if (want === opt.initMan) return;
      opt.initMan = want;
      changed = true;
      const ed = els.cmpEditors ? els.cmpEditors.querySelector(`[data-cmp-idx="${i}"]`) : null;
      const inp = ed ? ed.querySelector('[data-cmp-k="initMan"]') : null;
      if (inp && document.activeElement !== inp) inp.value = want.toLocaleString('ko-KR');
      updateCmpHint(i);
    });
    if (changed) saveState();
    return changed;
  }

  function renderCompareTable() {
    if (!els.cmpTable) return;
    const opts = Array.isArray(state.compareOptions) ? state.compareOptions : [];
    const total = 1 + opts.length;
    if (els.cmpCount) els.cmpCount.textContent = `${total} / ${CMP_MAX}안`;
    if (els.cmpAddBtn) {
      const full = total >= CMP_MAX;
      els.cmpAddBtn.disabled = full;
      els.cmpAddBtn.setAttribute('aria-disabled', full ? 'true' : 'false');
      els.cmpAddBtn.textContent = full ? `최대 ${CMP_MAX}안 · 추가 완료` : '+ 비교안 추가';
      els.cmpAddBtn.setAttribute('aria-label', full ? `비교안 최대 ${CMP_MAX}안에 도달했습니다` : `비교안 추가 (최대 ${CMP_MAX}안)`);
    }
    els.cmpTable.innerHTML = cmpScreenTableHtml(compareColumns());
    renderCompareSlots();
  }

  /* 결과 바 [＋ 비교안 담기 (n/4)] + 비교안 슬롯 1안~4안 칩 동기화 */
  function renderCompareSlots() {
    const opts = Array.isArray(state.compareOptions) ? state.compareOptions : [];
    const total = 1 + opts.length;
    if (els.quickAddCount) els.quickAddCount.textContent = `(${total}/${CMP_MAX})`;
    if (els.quickAddBtn) {
      const full = total >= CMP_MAX;
      els.quickAddBtn.disabled = full;
      els.quickAddBtn.setAttribute('aria-disabled', full ? 'true' : 'false');
      els.quickAddBtn.setAttribute('aria-label', full ? `비교안 최대 ${CMP_MAX}안에 도달했습니다` : `비교안 담기 (현재 ${total}안 / 최대 ${CMP_MAX}안)`);
    }
    if (!els.cmpChips) return;
    let html = `<button type="button" class="cmp-chip is-base" data-cmp-goto="0"><b>1안</b>기본</button>`;
    opts.forEach((opt, i) => {
      html += `<button type="button" class="cmp-chip${opt.recommended ? ' is-rec' : ''}" data-cmp-goto="${i + 1}">${opt.recommended ? '★ ' : ''}<b>${i + 2}안</b>${escapeHtml(opt.name || '')}</button>`;
    });
    if (total < CMP_MAX) html += `<button type="button" class="cmp-chip is-empty" data-cmp-add-slot="${total + 1}">＋ ${total + 1}안</button>`;
    els.cmpChips.innerHTML = html;
  }

  function renderPrintCompare(q) {
    const opts = Array.isArray(state.compareOptions) ? state.compareOptions : [];
    const has = opts.length > 0;
    if (els.printSheet) els.printSheet.classList.toggle('has-cmp', has);
    if (els.printCmp) els.printCmp.hidden = !has;
    if (!has) { if (els.printCmpTable) els.printCmpTable.innerHTML = ''; return; }
    if (els.printCmpTable) els.printCmpTable.innerHTML = cmpPrintTableHtml(compareColumns());
    if (els.printCmpNote) {
      els.printCmpNote.textContent = `차량가 ${formatManValue(q.priceMan)} · 취득세 ${formatWon(q.tax)} · 등록 실비 ${formatWon(q.reg)} (${q.region.name}) · ${1 + opts.length}안 비교`;
    }
  }

  function cmpHintText(opt, q) {
    const md = MODES.find((m) => m.id === opt.mode) || MODES[0];
    if (md.id === 'cash') return '현금 구매 · 일시 납부 (차량가 + 취득세 + 등록 실비)';
    const cap = Math.round(q.priceMan * (md.maxDepositRate || 0));
    const im = Math.min(cap, Math.max(0, Math.round(Number(opt.initMan) || 0)));
    const pct = q.priceMan > 0 ? Math.round(im / q.priceMan * 1000) / 10 : 0;
    const label = opt.initType === '보증' ? '보증금' : '선납금';
    let txt = `${label} ${numberFormat.format(im)}만 원 (차량가의 ${pctText(pct)}% · 최대 ${numberFormat.format(cap)}만 원)`;
    if (!md.anchors) txt += ' · 할부는 선납금만 가능';
    return txt;
  }

  function cmpEditorHtml(opt, i) {
    const q = calcQuote();
    const md = MODES.find((m) => m.id === opt.mode) || MODES[0];
    const isCash = md.id === 'cash';
    const hasRes = !!md.anchors;
    const capMan = Math.round(q.priceMan * (md.maxDepositRate || 0));
    const presets = CMP_PRESETS.map((p) => `<button type="button" class="cmp-preset" data-cmp-preset="${p.key}" aria-pressed="${opt.preset === p.key ? 'true' : 'false'}">${p.label}</button>`).join('');
    const modeOpts = MODES.map((m) => `<option value="${m.id}"${m.id === opt.mode ? ' selected' : ''}>${m.label}</option>`).join('');
    const initVal = Number(opt.initMan) ? Number(opt.initMan).toLocaleString('ko-KR') : '0';
    return `<div class="cmp-ed${opt.recommended ? ' is-rec' : ''}" data-cmp-idx="${i}">
      <div class="cmp-ed-head">
        <span class="cmp-no">${i + 2}안</span>
        <input class="cmp-name" type="text" data-cmp-k="name" value="${escapeHtml(opt.name)}" maxlength="16" aria-label="${i + 2}안 이름" placeholder="비교안 이름" autocomplete="off">
        <button type="button" class="cmp-rec" data-cmp-act="rec" aria-pressed="${opt.recommended ? 'true' : 'false'}" aria-label="${i + 2}안 추천 표시">★ 추천</button>
        <button type="button" class="cmp-x" data-cmp-act="remove" aria-label="${i + 2}안 삭제">×</button>
      </div>
      <div class="cmp-presets" role="group" aria-label="${i + 2}안 빠른 프리셋">${presets}</div>
      <div class="cmp-fields">
        <label class="cmp-f"><span>방식</span><select data-cmp-k="mode" aria-label="${i + 2}안 구매 방식">${modeOpts}</select></label>
        <label class="cmp-f"><span>초기 유형</span><select data-cmp-k="initType" aria-label="${i + 2}안 초기 납입 유형"${(!hasRes || isCash) ? ' disabled' : ''}>
          <option value="선납"${opt.initType !== '보증' ? ' selected' : ''}>선납금</option>
          <option value="보증"${opt.initType === '보증' ? ' selected' : ''}>보증금</option>
        </select></label>
        <label class="cmp-f"><span>초기 금액</span><span class="cmp-box"><input type="text" inputmode="numeric" data-cmp-k="initMan" value="${initVal}" aria-label="${i + 2}안 초기 납입 금액 (만 원)" autocomplete="off"${(isCash || capMan <= 0) ? ' disabled' : ''}><em>만 원</em></span></label>
        <label class="cmp-f"><span>기간</span><span class="cmp-box"><input type="number" inputmode="numeric" data-cmp-k="term" value="${opt.term}" min="${TERM_MIN}" max="${TERM_MAX}" step="1" aria-label="${i + 2}안 기간 (개월)"${isCash ? ' disabled' : ''}><em>개월</em></span></label>
        <label class="cmp-f"><span>금리 (연)</span><span class="cmp-box"><input type="number" inputmode="decimal" data-cmp-k="rate" value="${opt.rate}" min="0" max="30" step="0.1" aria-label="${i + 2}안 금리 (연 %)"${isCash ? ' disabled' : ''}><em>%</em></span></label>
        <label class="cmp-f"><span>만기 잔가</span><span class="cmp-box"><input type="number" inputmode="decimal" data-cmp-k="residualPct" value="${opt.residualPct}" min="0" max="80" step="1" aria-label="${i + 2}안 만기 잔가율 (%)"${!hasRes ? ' disabled' : ''}><em>%</em></span></label>
      </div>
      <p class="cmp-hint" data-cmp-hint>${escapeHtml(cmpHintText(opt, q))}</p>
    </div>`;
  }

  function renderCompareEditors() {
    if (!els.cmpEditors) return;
    const opts = Array.isArray(state.compareOptions) ? state.compareOptions : [];
    els.cmpEditors.innerHTML = opts.map((opt, i) => cmpEditorHtml(opt, i)).join('');
  }

  function updateCmpHint(idx) {
    if (!els.cmpEditors) return;
    const ed = els.cmpEditors.querySelector(`[data-cmp-idx="${idx}"]`);
    const opt = (state.compareOptions || [])[idx];
    if (!ed || !opt) return;
    const hint = ed.querySelector('[data-cmp-hint]');
    if (hint) hint.textContent = cmpHintText(opt, calcQuote());
  }

  function cmpIndexOf(el) {
    const ed = el && el.closest ? el.closest('[data-cmp-idx]') : null;
    return ed ? Number(ed.dataset.cmpIdx) : -1;
  }

  function cmpRerenderAll() {
    renderCompareEditors();
    renderCompareTable();
    refreshPrint();
  }

  function addCompareOption() {
    const opts = (Array.isArray(state.compareOptions) ? state.compareOptions : []).slice();
    if (opts.length >= CMP_MAX_EXTRA) {
      showToast(`비교안은 최대 ${CMP_MAX}안까지예요 — 이미 ${CMP_MAX}안을 비교 중입니다`);
      return;
    }
    const used = opts.map((o) => o.preset);
    const preset = CMP_PRESETS.find((p) => !used.includes(p.key)) || CMP_PRESETS[Math.min(opts.length, CMP_PRESETS.length - 1)];
    opts.push(cmpOptionFromPreset(preset));
    state.compareOptions = opts;
    cmpRerenderAll();
    saveState();
    markSaved();
    showToast(`${opts.length + 1}안 · ${preset.name} 비교안을 추가했어요 (최대 ${CMP_MAX}안)`);
  }

  function removeCompareOption(idx) {
    const opts = (Array.isArray(state.compareOptions) ? state.compareOptions : []).slice();
    if (idx < 0 || idx >= opts.length) return;
    opts.splice(idx, 1);
    state.compareOptions = opts;
    cmpRerenderAll();
    saveState();
    markSaved();
    showToast('비교안을 삭제했어요');
  }

  function applyComparePreset(idx, key) {
    const preset = CMP_PRESETS.find((p) => p.key === key);
    const opts = (Array.isArray(state.compareOptions) ? state.compareOptions : []).slice();
    if (!preset || !opts[idx]) return;
    const fresh = cmpOptionFromPreset(preset);
    fresh.id = opts[idx].id;
    fresh.recommended = opts[idx].recommended;
    opts[idx] = fresh;
    state.compareOptions = opts;
    cmpRerenderAll();
    saveState();
    markSaved();
  }

  function toggleCompareRecommended(idx) {
    const opts = (Array.isArray(state.compareOptions) ? state.compareOptions : []).slice();
    if (!opts[idx]) return;
    const next = !opts[idx].recommended;
    opts.forEach((o, i) => { o.recommended = next && i === idx; });
    state.compareOptions = opts;
    cmpRerenderAll();
    saveState();
    markSaved();
    if (next) showToast(`${idx + 2}안을 추천안으로 표시했어요`);
  }

  function onCompareInput(e) {
    const el = e.target;
    const k = el && el.dataset ? el.dataset.cmpK : '';
    if (!k) return;
    const idx = cmpIndexOf(el);
    const opt = (state.compareOptions || [])[idx];
    if (!opt) return;
    if (k === 'name') {
      opt.name = el.value.slice(0, 16);
      renderCompareTable();
      refreshPrint();
      saveState();
      markSaved();
      return;
    }
    if (k === 'initMan') {
      const digits = String(el.value || '').replace(/[^0-9]/g, '');
      const q = calcQuote();
      const md = MODES.find((m) => m.id === opt.mode) || MODES[0];
      const cap = Math.round(q.priceMan * (md.maxDepositRate || 0));
      opt.initMan = Math.min(cap, digits ? Number(digits) : 0);
      opt.preset = '';
      updateCmpHint(idx);
      renderCompareTable();
      refreshPrint();
      saveState();
      markSaved();
      return;
    }
    if (k === 'term') {
      const v = Number(el.value);
      if (Number.isFinite(v) && v >= TERM_MIN && v <= TERM_MAX) {
        opt.term = Math.round(v);
        opt.preset = '';
        updateCmpHint(idx);
        renderCompareTable();
        refreshPrint();
        saveState();
        markSaved();
      }
      return;
    }
    if (k === 'rate') {
      const v = Number(el.value);
      if (Number.isFinite(v)) {
        opt.rate = Math.max(0, Math.min(30, Math.round(v * 100) / 100));
        opt.preset = '';
        updateCmpHint(idx);
        renderCompareTable();
        refreshPrint();
        saveState();
        markSaved();
      }
      return;
    }
    if (k === 'residualPct') {
      const v = Number(el.value);
      if (Number.isFinite(v)) {
        opt.residualPct = Math.max(0, Math.min(80, Math.round(v * 10) / 10));
        opt.preset = '';
        updateCmpHint(idx);
        renderCompareTable();
        refreshPrint();
        saveState();
        markSaved();
      }
    }
  }

  function onCompareChange(e) {
    const el = e.target;
    const k = el && el.dataset ? el.dataset.cmpK : '';
    if (k !== 'mode' && k !== 'initType') return;
    const idx = cmpIndexOf(el);
    const opt = (state.compareOptions || [])[idx];
    if (!opt) return;
    if (k === 'initType') {
      opt.initType = el.value === '보증' ? '보증' : '선납';
      opt.preset = '';
      cmpRerenderAll();
      saveState();
      markSaved();
      return;
    }
    const newMode = MODES.some((m) => m.id === el.value) ? el.value : 'lease';
    const md = MODES.find((m) => m.id === newMode) || MODES[0];
    const q = calcQuote();
    opt.mode = newMode;
    opt.preset = '';
    if (newMode === 'cash') {
      opt.initMan = 0;
      opt.rate = 0;
      opt.residualPct = 0;
      opt.initType = '선납';
    } else {
      opt.rate = Math.round(md.rate * 1000) / 10;
      opt.residualPct = md.anchors ? Math.round(residualRateFor(md, opt.term) * 1000) / 10 : 0;
      const cap = Math.round(q.priceMan * (md.maxDepositRate || 0));
      opt.initMan = Math.min(cap, Math.max(0, Math.round(Number(opt.initMan) || 0)));
      if (!md.anchors) opt.initType = '선납';
    }
    cmpRerenderAll();
    saveState();
    markSaved();
  }

  function onCompareClick(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    const idx = cmpIndexOf(t);
    if (idx < 0) return;
    const presetBtn = t.closest('[data-cmp-preset]');
    if (presetBtn) { applyComparePreset(idx, presetBtn.dataset.cmpPreset); return; }
    const act = t.closest('[data-cmp-act]');
    if (!act) return;
    if (act.dataset.cmpAct === 'remove') removeCompareOption(idx);
    else if (act.dataset.cmpAct === 'rec') toggleCompareRecommended(idx);
  }

  function onCompareFocusOut(e) {
    const el = e.target;
    const k = el && el.dataset ? el.dataset.cmpK : '';
    if (k !== 'initMan' && k !== 'term') return;
    const idx = cmpIndexOf(el);
    const opt = (state.compareOptions || [])[idx];
    if (!opt) return;
    if (k === 'initMan') el.value = (Number(opt.initMan) || 0).toLocaleString('ko-KR');
    if (k === 'term') el.value = String(opt.term);
  }

  function loadState() {
    const base = {
      ...DEFAULT_STATE,
      margin: { ...DEFAULT_STATE.margin },
      sns: { ...DEFAULT_STATE.sns },
      savedQuotes: [],
      compareOptions: [],
      crmCustomers: sampleCrmCustomers()
    };
    let raw = null;
    let corruptReason = '';
    let storedRaw = null;
    try {
      storedRaw = localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      storedRaw = null;
    }
    if (storedRaw) {
      try {
        raw = JSON.parse(storedRaw);
      } catch (err) {
        raw = null;
        corruptReason = 'json-parse-error';
      }
      if (!corruptReason && (!raw || typeof raw !== 'object' || Array.isArray(raw))) {
        raw = null;
        corruptReason = 'invalid-root';
      }
      if (!corruptReason && raw) {
        if (raw.crmCustomers !== undefined && !Array.isArray(raw.crmCustomers)) corruptReason = 'customers-not-array';
        else if (raw.savedQuotes !== undefined && !Array.isArray(raw.savedQuotes)) corruptReason = 'quotes-not-array';
      }
    }
    /* 20261231-bpssafe01 · 로컬 파싱 실패·손상 → 클라우드에 알려 '서버 pull 전용' 안전 모드로 전환
       (샘플만 남은 로컬 상태로 서버 고객·견적을 지우는 사고 방지 — cloud.js 참조) */
    if (corruptReason && window.BpsCloud && typeof window.BpsCloud.markLocalCorrupt === 'function') {
      try { window.BpsCloud.markLocalCorrupt(corruptReason); } catch (err) { /* noop */ }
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
    if (['ice', 'hybrid', 'ev'].includes(raw.acqKind)) base.acqKind = raw.acqKind;
    if (typeof raw.acqDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.acqDate)) base.acqDate = raw.acqDate;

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
    if (typeof raw.customerName === 'string') base.customerName = raw.customerName.slice(0, 30);
    if (typeof raw.customerPhone === 'string') base.customerPhone = raw.customerPhone.slice(0, 20);
    if (typeof raw.custType === 'string' && CUST_TYPES[raw.custType]) base.custType = raw.custType;
    if (typeof raw.managerName === 'string') base.managerName = raw.managerName.slice(0, 20);
    if (typeof raw.managerPhone === 'string') base.managerPhone = raw.managerPhone.slice(0, 20);
    if (Array.isArray(raw.savedQuotes)) {
      base.savedQuotes = raw.savedQuotes.map(cleanSavedQuote).filter(Boolean).slice(0, 30);
    }
    if (Array.isArray(raw.compareOptions)) {
      let recSeen = false;
      base.compareOptions = raw.compareOptions.map(cmpCleanOption).filter(Boolean).slice(0, CMP_MAX_EXTRA);
      base.compareOptions.forEach((o) => { if (o.recommended) { if (recSeen) o.recommended = false; recSeen = true; } });
    }
    if (raw.residualPct !== null && raw.residualPct !== undefined && raw.residualPct !== '') {
      const rp = Number(raw.residualPct);
      if (Number.isFinite(rp) && rp >= 0 && rp <= 80) base.residualPct = Math.round(rp * 10) / 10;
    }
    if (Array.isArray(raw.crmCustomers)) {
      base.crmCustomers = raw.crmCustomers.map(cleanCrmCustomer).filter(Boolean).slice(0, 200);
    }

    if (raw.margin && typeof raw.margin === 'object') {
      MARGIN_KEYS.forEach((key) => {
        const value = raw.margin[key];
        if (typeof value === 'string' || typeof value === 'number') base.margin[key] = String(value).slice(0, 14);
      });
    }
    if (typeof raw.marginAccidentMemo === 'string') base.marginAccidentMemo = raw.marginAccidentMemo.slice(0, MARGIN_MEMO_MAX);

    if (raw.marginMode === 'lease' || raw.marginMode === 'cash') base.marginMode = raw.marginMode;
    if (typeof raw.monthlyLease === 'string' || typeof raw.monthlyLease === 'number') {
      base.monthlyLease = String(raw.monthlyLease).replace(/[^0-9]/g, '').slice(0, 12);
    }
    if (raw.holdDays !== undefined && raw.holdDays !== null && raw.holdDays !== '') {
      const rawHoldDays = Number(raw.holdDays);
      if (Number.isFinite(rawHoldDays) && rawHoldDays >= 0) base.holdDays = String(Math.min(365, Math.round(rawHoldDays)));
    }
    if (['check', 'extended', 'basic', 'void'].includes(raw.warrantyStatus)) base.warrantyStatus = raw.warrantyStatus;
    if (raw.sns && typeof raw.sns === 'object') {
      ['naver', 'instagram', 'youtube'].forEach((key) => {
        if (typeof raw.sns[key] === 'string') base.sns[key] = raw.sns[key].slice(0, 300);
      });
    }
    if (Array.isArray(raw.serviceQueue)) {
      base.serviceQueue = raw.serviceQueue.filter((it) => it && typeof it === 'object').slice(0, 12).map((it) => ({
        id: String(it.id || ''),
        plate: String(it.plate || '').slice(0, 12),
        kindLabel: String(it.kindLabel || '').slice(0, 20),
        whenText: String(it.whenText || '').slice(0, 30),
        loaner: !!it.loaner,
        status: String(it.status || '접수 대기(시연)').slice(0, 20),
        createdAt: String(it.createdAt || '')
      }));
    }
    return base;
  }

  let state = loadState();
  let cloudMuted = false;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Storage can be unavailable in private or restricted contexts.
    }
    if (!cloudMuted && window.BpsCloud && window.BpsCloud.notifyLocalChange) {
      try { window.BpsCloud.notifyLocalChange(); } catch (err) { /* noop */ }
    }
  }

  /* ───────── Cloud sync bridge (bps-incheon-free · Supabase) ───────── */
  function initCloudBridge() {
    if (!window.BpsCloud || !window.BpsCloud.attachStore) return;
    window.BpsCloud.attachStore({
      getLocal: function () {
        return {
          customers: (state.crmCustomers || []).filter((c) => c && !c.sample),
          quotes: (state.savedQuotes || []).slice()
        };
      },
      applyRemote: function (remote) {
        if (!remote) return;
        const samples = (state.crmCustomers || []).filter((c) => c && c.sample);
        let merged = [];
        (remote.customers || []).forEach((c) => { const cleaned = cleanCrmCustomer(c); if (cleaned) merged.push(cleaned); });
        merged = merged.concat(samples);
        state.crmCustomers = merged.slice(0, 200);
        state.savedQuotes = (remote.quotes || []).map(cleanSavedQuote).filter(Boolean).slice(0, 30);
        cloudMuted = true;
        saveState();
        cloudMuted = false;
        renderCrm();
        renderSavedQuotes();
      }
    });
  }

  /* 첫 방문 시 샘플 CRM 포함 기본값을 localStorage에 한 번 저장 */
  function saveDefaultStateOnce() {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) saveState();
    } catch (err) { /* noop */ }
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

  /* ───────── 보증 4단계 신호등 ───────── */
  function daysUntilYmd(ymd) {
    const today = ymdToUtc(kstTodayYmd());
    const until = ymdToUtc(ymd);
    if (today == null || until == null) return null;
    return Math.round((until - today) / 86400000);
  }

  function warrantyInfo(v) {
    const w = (v && v.warranty) || {};
    const state = ['extended', 'basic', 'check', 'void'].includes(w.state) ? w.state : 'check';
    const meta = WARRANTY_META[state];
    let days = null;
    if ((state === 'extended' || state === 'basic') && w.until) {
      days = daysUntilYmd(w.until);
      if (days != null && days < 0) {
        return { state: 'void', tone: 'void', text: `⛔ 보증 만료 (D+${-days})`, until: w.until, note: w.note || '', days };
      }
    }
    const text = days != null && days >= 0 ? `${meta.label} · D-${days}` : meta.label;
    return { state, tone: state, text, until: w.until || '', note: w.note || '', days };
  }

  /* ───────── 차량 상세 스펙 (외장·시트 · 사고 · 상품화 · 보험 · 휠기스) ───────── */
  function accidentInfo(v) {
    return v && v.accident === 'simpleExchange'
      ? { label: '단순교환', tone: 'warn' }
      : { label: '무사고', tone: 'ok' };
  }

  function wheelInfo(v) {
    const n = Math.max(0, Math.round(Number(v && v.wheelScratches) || 0));
    return { count: n, text: `${n}개`, tone: n === 0 ? 'ok' : (n <= 2 ? 'warn' : 'bad') };
  }

  function insuranceText(v) {
    const ins = (v && v.insurance) || {};
    const count = Math.max(0, Math.round(Number(ins.count) || 0));
    if (!count) return '0건 (0원)';
    const amount = Number(ins.amountMan) || 0;
    return `${count}건 · ${amount ? `${numberFormat.format(amount)}만 원` : '0원'}`;
  }

  function recondTone(v) {
    if (v && v.recondTone) return v.recondTone;
    const text = String((v && v.recondition) || '');
    return text.includes('교환') && !text.includes('교환 없음') ? 'warn' : 'plain';
  }

  /* ───────── 내 광고 현황 (4대장) ───────── */
  function adChipText(v) {
    const total = AD_PLATFORMS.length;
    const ads = (v && v.ads) || {};
    const on = AD_PLATFORMS.filter((p) => !!ads[p.key]);
    const missing = AD_PLATFORMS.filter((p) => !ads[p.key]);
    if (!on.length) return `4대장 미등록 ${total}`;
    if (!missing.length) return `엔카·BPS·KCar·바바리안 ${on.length}/${total}`;
    return `4대장 ${on.length}/${total} · 미등록 ${missing.length} (${missing.map((p) => p.short).join('·')})`;
  }

  function adChipHtml(v) {
    const ads = (v && v.ads) || {};
    const on = AD_PLATFORMS.filter((p) => !!ads[p.key]).length;
    const cls = on === 0 ? 'off' : (on === AD_PLATFORMS.length ? 'on' : 'partial');
    return `<span class="ad-chip ${cls}">${escapeHtml(adChipText(v))}</span>`;
  }

  function renderAdBoard() {
    const live = VEHICLES.filter((v) => AD_PLATFORMS.some((p) => v.ads && v.ads[p.key])).length;
    const unreg = VEHICLES.length - live;
    const sold = AD_SOLD_SAMPLES.length;
    if (els.adLive) els.adLive.textContent = String(live);
    if (els.adUnreg) els.adUnreg.textContent = String(unreg);
    if (els.adSold) els.adSold.textContent = String(sold);
  }

  /* ───────── Views & tabs ───────── */
  function setView(view, options = {}) {
    const { scroll = true } = options;
    if (!['home', 'sell', 'buy'].includes(view)) view = 'home';
    const viewChanged = currentView !== view;
    currentView = view;

    if (view !== 'buy' && currentLookup) {
      currentLookup = null;
      renderLookup(null);
    }

    els.viewHome.hidden = view !== 'home';
    els.viewSell.hidden = view !== 'sell';
    els.viewBuy.hidden = view !== 'buy';
    if (els.slimNav) els.slimNav.hidden = view === 'home';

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

  /* ── 내 재고 관리: 입고일 → 보유일 · 일할 비용 · D-Day · 가격 조정 권고 ── */
  function kstTodayYmd() {
    try {
      const parts = new Intl.DateTimeFormat('ko-KR', {
        timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
      }).formatToParts(new Date());
      const map = {};
      parts.forEach((part) => { map[part.type] = part.value; });
      return `${map.year}-${map.month}-${map.day}`;
    } catch (e) {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
  }

  function ymdToUtc(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function holdingDaysOf(v) {
    const today = ymdToUtc(kstTodayYmd());
    const intake = ymdToUtc(v.intakeDate);
    if (today == null || intake == null) return 0;
    return Math.max(0, Math.round((today - intake) / 86400000));
  }

  function stockTypeLabel(key) {
    const found = STOCK_TYPES.find((t) => t.key === key || (t.keys && t.keys.includes(key)));
    return found ? found.label : '일반';
  }
  function matchesStockType(v, key) {
    if (key === 'all') return true;
    if (key === 'landing') return v.stockType === 'landing' || v.stockType === 'bidding';
    return v.stockType === key;
  }
  function matchesFundType(v, key) {
    if (key === 'all') return true;
    return Array.isArray(v.fundTypes) && v.fundTypes.includes(key);
  }

  function inventoryMetrics(v) {
    const held = holdingDaysOf(v);
    const daily = Math.max(0, Math.round(Number(v.dailyCost) || 0));
    const est = Math.max(0, Number(v.estMargin) || 0);
    const breakEven = daily > 0 ? Math.floor(est / daily) : null;
    const remain = breakEven != null ? breakEven - held : null;
    let tier = 'ok';
    if (held >= 60 || (remain != null && remain <= 15)) tier = 'adjust';
    else if (held >= 31) tier = 'check';
    return { held, daily, est, breakEven, remain, tier, isLease: v.stockType === 'lease' || !!v.isLease };
  }

  function adviceLabel(tier) {
    if (tier === 'adjust') return '⚠ 가격 조정 필요';
    if (tier === 'check') return '노출·가격 점검';
    return '정상';
  }

  function ddayShort(m) {
    if (m.remain == null) return '';
    if (m.remain < 0) return `적자 D+${-m.remain}`;
    return `D-${m.remain}`;
  }

  function ddayCardText(m) {
    const d = ddayShort(m);
    if (!d) return '';
    if (d.indexOf('적자') === 0) return d;
    return `손익분기 ${d}`;
  }

  function summarizeStock() {
    const rows = VEHICLES.map((v) => ({ v, m: inventoryMetrics(v) }));
    const over60 = rows.filter((r) => r.m.held >= 60).length;
    const adjust = rows.filter((r) => r.m.tier === 'adjust').length;
    const daily = rows.reduce((sum, r) => sum + r.m.daily, 0);
    return { rows, total: rows.length, over60, adjust, daily };
  }

  function renderMyStock() {
    const s = summarizeStock();
    if (els.msHold) els.msHold.textContent = String(s.total);
    if (els.msOver60) els.msOver60.textContent = String(s.over60);
    if (els.msAdjust) els.msAdjust.textContent = String(s.adjust);
    if (els.msDaily) els.msDaily.textContent = s.daily > 0 ? `-${formatWon(s.daily)}` : '0원';
    if (els.msOver60Wrap) els.msOver60Wrap.classList.toggle('hot', s.over60 > 0);
    if (els.msAdjustWrap) els.msAdjustWrap.classList.toggle('bad', s.adjust > 0);
    document.querySelectorAll('[data-type-count]').forEach((el) => {
      const key = el.getAttribute('data-type-count');
      el.textContent = String(VEHICLES.filter((v) => matchesStockType(v, key)).length);
    });
    document.querySelectorAll('[data-fund-count]').forEach((el) => {
      const key = el.getAttribute('data-fund-count');
      el.textContent = String(VEHICLES.filter((v) => v.stockType === 'general' && matchesFundType(v, key)).length);
    });
    renderAdBoard();
    renderMsList();
  }

  /* ───────── 내 재고 한눈에 + 차량 · 광고 상세 시트 (2026-12-29 clean02) ───────── */
  const AD_CHECK_KEY = 'incheon-bps-tools-adcheck-v1';
  function loadAdCheckMap() {
    try {
      const raw = JSON.parse(localStorage.getItem(AD_CHECK_KEY) || '{}');
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch (e) { return {}; }
  }
  function saveAdCheckMap() {
    try { localStorage.setItem(AD_CHECK_KEY, JSON.stringify(adCheckMap)); } catch (e) { /* noop */ }
  }
  function adPlatformByKey(key) { return AD_PLATFORMS.find((p) => p.key === key) || AD_PLATFORMS[0]; }
  function adLiveCount(v) {
    const ads = (v && v.ads) || {};
    return AD_PLATFORMS.filter((p) => !!ads[p.key]).length;
  }
  function msAdIssue(v) { return adLiveCount(v) < AD_PLATFORMS.length; }
  function msFilterMatch(v, key) {
    if (key === 'long') return holdingDaysOf(v) >= 60;
    if (key === 'adissue') return msAdIssue(v);
    return true;
  }
  function msAdPillsHtml(v) {
    const ads = (v && v.ads) || {};
    return AD_PLATFORMS.map((p) => {
      const on = !!ads[p.key];
      return `<span class="ms-ad ${on ? 'ok' : 'miss'}">${escapeHtml(p.card || p.short)}${on ? ' <b>✓</b>' : ' 미등록'}</span>`;
    }).join('');
  }
  function msCardHtml(v, m) {
    const advice = m.tier === 'adjust' ? '⚠ 가격 조정' : (m.tier === 'check' ? '노출·가격 점검' : '정상');
    const tierCls = m.tier === 'ok' ? 'ok' : 'warn';
    const on = adLiveCount(v);
    return `<button class="ms-card" type="button" data-stock-open="${escapeHtml(v.id)}" aria-label="${escapeHtml(v.name)} 상세·광고 보기">
      <span class="ms-card-top">
        <span class="ms-thumb"><img src="${escapeHtml(v.image)}" alt="" width="88" height="62" loading="lazy" decoding="async"></span>
        <span class="ms-info">
          <span class="ms-row1"><span class="ms-name">${escapeHtml(v.name)}</span><span class="ms-plate">${escapeHtml(v.plate)}</span></span>
          <span class="ms-meta">${v.year} · ${escapeHtml(v.mileage)} · ${escapeHtml(v.color)}</span>
          <span class="ms-line"><span class="ms-held">보유 ${m.held}일</span><span class="ms-sep">·</span><span class="ms-daily">−${formatWon(m.daily)}/일</span><span class="ms-badge ${tierCls}">${escapeHtml(advice)}</span></span>
        </span>
      </span>
      <span class="ms-ads">${msAdPillsHtml(v)}</span>
      <span class="ms-card-foot">
        <span class="ms-adsum">4대장 광고 <b>${on}</b>/${AD_PLATFORMS.length} 등록${on === 0 ? ' · 미등록 1대' : ''}</span>
        <span class="ms-tap">상세·광고 보기 <svg class="ico" aria-hidden="true"><use href="#i-arrow-right"></use></svg></span>
      </span>
    </button>`;
  }
  function renderMsList() {
    if (!els.msList) return;
    const rows = VEHICLES.map((v) => ({ v, m: inventoryMetrics(v) }));
    const counts = {
      all: rows.length,
      long: rows.filter((r) => r.m.held >= 60).length,
      adissue: rows.filter((r) => msAdIssue(r.v)).length
    };
    if (els.msCountAll) els.msCountAll.textContent = String(counts.all);
    if (els.msCountLong) els.msCountLong.textContent = String(counts.long);
    if (els.msCountIssue) els.msCountIssue.textContent = String(counts.adissue);
    document.querySelectorAll('.ms-pill[data-ms-filter]').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.msFilter === msFilter ? 'true' : 'false');
    });
    const list = rows.filter((r) => msFilterMatch(r.v, msFilter));
    if (!list.length) {
      els.msList.innerHTML = '<div class="ms-empty">조건에 맞는 재고가 없습니다 · 다른 필터를 선택해 보세요</div>';
      return;
    }
    els.msList.innerHTML = list.map((r) => msCardHtml(r.v, r.m)).join('');
  }
  function stockAdExample(v, p) {
    const held = holdingDaysOf(v);
    const seed = (v.id.length * 7 + p.key.length * 13 + String(v.plate || '').charCodeAt(0) * 3) % 97 + 11;
    return { days: held, views: 120 + (seed * 7) % 380, inq: seed % 6 };
  }
  function stockAdCopyText(v, p) {
    const w = warrantyInfo(v);
    const acc = accidentInfo(v);
    return [
      `[인천 BPS] ${v.name} (${v.plate}) · ${p.full} 등록 문구`,
      `${v.year}년식 · ${v.mileage} · ${v.color} / 시트 ${v.interior}`,
      `판매가 ${formatManValue(v.priceMan)} · ${acc.label} · 보증 ${w.text}`,
      `상태: ${v.recondition}`,
      '문의 010-4083-3205 (인천 BPS 전영진) · 4대장 광고 등록용 예시 문구'
    ].join('\n');
  }
  function stockChannelHtml(v, p) {
    const live = !!(v.ads && v.ads[p.key]);
    const key = `${v.id}:${p.key}`;
    const checked = !live && !!adCheckMap[key];
    const ex = stockAdExample(v, p);
    const status = live
      ? '<span class="stock-astat live">광고중</span>'
      : (checked ? '<span class="stock-astat done">처리 확인됨</span>' : '<span class="stock-astat miss">미등록</span>');
    const meta = live
      ? `<span class="stock-ameta"><b>D+${ex.days}</b> · 조회 <b>${ex.views}</b> · 문의 <b>${ex.inq}</b> <span class="stock-ex">예시</span></span>`
      : `<span class="stock-ameta">${checked ? '직접 등록·내림 처리 확인됨 · 입사 후 자동 반영' : '문구 복사 → ' + escapeHtml(p.full) + '에 직접 등록'} <span class="stock-ex">예시</span></span>`;
    const btns = live
      ? `<button class="stock-abtn primary" type="button" data-stock-act="link-copy" data-ad="${p.key}">링크 복사</button>`
      : `<button class="stock-abtn primary" type="button" data-stock-act="text-copy" data-ad="${p.key}">문구 복사</button>
         <button class="stock-abtn${checked ? ' done' : ''}" type="button" data-stock-act="ad-check" data-ad="${p.key}" aria-pressed="${checked ? 'true' : 'false'}">${checked ? '✓ 처리 확인됨' : '처리 확인'}</button>`;
    return `<div class="stock-arow" style="--bc:${p.color}">
      <span class="bar" aria-hidden="true"></span>
      <div class="stock-abody">
        <div class="stock-atop"><span class="stock-abrand" style="color:${p.color}">${escapeHtml(p.card || p.short)}</span>${status}</div>
        ${meta}
      </div>
      <div class="stock-abtns">${btns}</div>
    </div>`;
  }
  function renderStockSheet() {
    if (!els.stockBody) return;
    const v = findVehicle(currentStockId);
    if (!v) return;
    const m = inventoryMetrics(v);
    const acc = accidentInfo(v);
    const wh = warrantyInfo(v);
    const wheel = wheelInfo(v);
    if (els.stockTitle) els.stockTitle.textContent = v.name;
    if (els.stockChips) {
      const badge = m.tier === 'adjust' ? '<span class="stock-chip warn">⚠ 가격 조정 권고</span>'
        : (m.tier === 'check' ? '<span class="stock-chip warn">노출·가격 점검</span>' : '<span class="stock-chip ok">정상</span>');
      els.stockChips.innerHTML = `<span class="stock-chip">${escapeHtml(v.plate)}</span><span class="stock-chip">보유 ${m.held}일</span>${badge}<span class="stock-chip cost">−${formatWon(m.daily)}/일</span>`;
    }
    const specs = [
      `<span class="stock-spec"><i></i>외장 ${escapeHtml(v.color)}</span>`,
      `<span class="stock-spec navy"><i></i>시트 ${escapeHtml(v.interior)}</span>`,
      `<span class="stock-spec ${acc.tone === 'ok' ? 'good' : 'warn'}"><i></i>${escapeHtml(acc.label)}</span>`,
      `<span class="stock-spec ${wheel.tone === 'ok' ? 'good' : 'warn'}"><i></i>휠기스 ${wheel.count}</span>`,
      `<span class="stock-spec navy"><i></i>${escapeHtml(wh.text)}</span>`
    ].join('');
    const rows = AD_PLATFORMS.map((p) => stockChannelHtml(v, p)).join('');
    const advice = m.tier === 'ok' ? '' : `<div class="stock-advice">
      <span class="aic"><svg viewBox="0 0 24 24" fill="none"><path d="M12 3.8 21 19.5H3L12 3.8Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9.5v4.2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="16.4" r="1.15" fill="currentColor"/></svg></span>
      <div class="atxt"><strong>${m.tier === 'adjust' ? `가격 조정 권고 — 보유 ${m.held}일${m.held >= 60 ? ' · 60일 초과' : ' · 손익분기 임박'}` : `노출·가격 점검 — 보유 ${m.held}일`}</strong>
      <span>일 <b>−${formatWon(m.daily)}</b>이 누적 중입니다. 가격 조정 계산으로 회전을 검토하세요.</span></div>
    </div>`;
    els.stockBody.innerHTML = `
      <div class="stock-specs">${specs}</div>
      <div class="stock-sechead"><span class="st">4대장 광고 상세 현황</span><span class="stock-sync"><i></i>예시 데이터 · 입사 후 자동 동기화</span></div>
      <div class="stock-rows">${rows}</div>
      ${advice}
      <div class="stock-quick">
        <div class="stock-qlabel">QUICK ACTIONS<span>이 차량 기준</span></div>
        <div class="stock-qa-row single">
          <button class="stock-qa primary" type="button" data-stock-act="price-adjust"><svg class="ico" aria-hidden="true"><use href="#i-calc"></use></svg>가격 조정 계산</button>
        </div>
      </div>
      <p class="stock-foot">4대장 = SK엔카 · BMW BPS · K Car · 바바리안 BPS · 조회·문의 수치는 예시 · 판매완료 시 자동 내림 (입사 후 연동)</p>
    `;
  }
  function openStockSheet(vehicleId) {
    const v = findVehicle(vehicleId);
    if (!v) return;
    if (currentModal === 'stock' && currentStockId === vehicleId) return;
    currentStockId = vehicleId;
    withoutHist(() => setModal('stock'));
    pushHist();
  }
  function closeStockSheet() {
    const hs = window.history.state;
    if (hs && hs.fdp === HIST_KEY && hs.modal === 'stock') { window.history.back(); return; }
    currentStockId = null;
    withoutHist(() => setModal(null));
    replaceHist();
  }
  function stockPriceAdjust(v) {
    if (!v) return;
    currentStockId = null;
    withoutHist(() => { setModal(null); setView('buy', { scroll: false }); });
    applyLookupToCalculator(v);
    replaceHist();
  }

  function buildWeeklyReport() {
    const today = getToday();
    const s = summarizeStock();
    const lines = [];
    lines.push(`[인천 BPS] 내 재고 주간 보고 (${today} 기준)`);
    lines.push(`보유 ${s.total}대 · 60일↑ ${s.over60}대 · 조정 권고 ${s.adjust}대 · 일일 비용 합계 -${formatWon(s.daily)}`);
    s.rows.forEach(({ v, m }, i) => {
      const dday = ddayCardText(m);
      lines.push(`${i + 1}. ${v.name} (${v.plate}) · ${stockTypeLabel(v.stockType)} · 입고 ${v.intakeDate} · 보유 ${m.held}일 · ${adviceLabel(m.tier)}`);
      lines.push(`   예상 판매가 ${formatManValue(v.priceMan)} · 예상 순마진 ${formatManValue(m.est / 10000)} · ${m.isLease ? '일 리스료' : '재고이자'} -${formatWon(m.daily)}/일${dday ? ` · ${dday}` : ''}`);
      lines.push(`   보증 ${warrantyInfo(v).text} · 광고 ${adChipText(v)}`);
    });
    lines.push('※ 샘플 재고 기준 자동 생성 · 인천 BPS 데스크');
    return lines.join('\n');
  }

  function copyToClipboard(text) {
    return new Promise((resolve) => {
      const fallback = () => {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-1000px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          const ok = document.execCommand('copy');
          document.body.removeChild(ta);
          resolve(!!ok);
        } catch (e) {
          resolve(false);
        }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => resolve(true)).catch(fallback);
      } else {
        fallback();
      }
    });
  }

  function getFilteredVehicles() {
    const query = normalizeSearch(searchQuery);
    return VEHICLES.filter((v) => {
      if (inventoryFilter === 'bmw' && v.brand !== 'BMW') return false;
      if (inventoryFilter === 'mini' && v.brand !== 'MINI') return false;
      if (modelFilter !== 'all' && (inventoryFilter === 'bmw' || inventoryFilter === 'mini') && vehicleSeries(v) !== modelFilter) return false;
      if (inventoryFilter === 'immediate' && v.statusKey !== 'immediate') return false;
      if (inventoryFilter === 'prep' && v.statusKey !== 'prep') return false;
      if (!matchesStockType(v, stockTypeFilter)) return false;
      if (stockTypeFilter === 'general' && !matchesFundType(v, fundTypeFilter)) return false;

      if (!query) return true;
      const statusKeyword = v.statusKey === 'prep' ? '상품화중' : '즉시출고';
      const acc = accidentInfo(v);
      const wheel = wheelInfo(v);
      const haystack = normalizeSearch([
        v.plate, v.name, v.brand, v.color, v.interior, v.statusLabel, statusKeyword,
        `${v.year}년식`, v.purchase, v.id, stockTypeLabel(v.stockType), v.intakeDate,
        `시트 ${v.interior}`, v.recondition, acc.label, `보험 ${insuranceText(v)}`, `휠기스 ${wheel.text}`
      ].join(' '));
      return haystack.includes(query);
    });
  }

  /* ───────── BMW ▾ / MINI ▾ 모델 서브필터 (20261231-bpsfinal01 · #53894) ───────── */
  const MODEL_SERIES = {
    bmw: ['5시리즈', 'X3', '3시리즈', '7시리즈', 'X5·X7', 'i시리즈'],
    mini: ['컨트리맨', '3도어', '5도어', '에이스맨', 'JCW']
  };
  function vehicleSeries(v) {
    if (!v) return '';
    if (v.series) return v.series;
    const n = String(v.name || '').toUpperCase();
    if (v.brand === 'MINI') {
      if (n.includes('컨트리맨') || n.includes('COUNTRYMAN')) return '컨트리맨';
      if (n.includes('에이스맨') || n.includes('ACEMAN')) return '에이스맨';
      if (n.includes('JCW')) return 'JCW';
      if (n.includes('5도어') || n.includes('5-DOOR')) return '5도어';
      if (n.includes('3도어') || n.includes('3-DOOR')) return '3도어';
      return '';
    }
    if (/530|540|520|550|5시리즈/.test(n)) return '5시리즈';
    if (/320|330|340|3시리즈/.test(n)) return '3시리즈';
    if (/730|740|750|7시리즈/.test(n)) return '7시리즈';
    if (/X3/i.test(n)) return 'X3';
    if (/X5|X6|X7/i.test(n)) return 'X5·X7';
    if (/^I|I4|I5|IX|i시리즈/i.test(n)) return 'i시리즈';
    return '';
  }
  function brandBaseVehicles(brand) {
    const query = normalizeSearch(searchQuery);
    const want = brand === 'bmw' ? 'BMW' : (brand === 'mini' ? 'MINI' : '');
    return VEHICLES.filter((v) => {
      if (want && v.brand !== want) return false;
      if (!matchesStockType(v, stockTypeFilter)) return false;
      if (stockTypeFilter === 'general' && !matchesFundType(v, fundTypeFilter)) return false;
      if (!query) return true;
      const statusKeyword = v.statusKey === 'prep' ? '상품화중' : '즉시출고';
      const acc = accidentInfo(v);
      const wheel = wheelInfo(v);
      const haystack = normalizeSearch([
        v.plate, v.name, v.brand, v.color, v.interior, v.statusLabel, statusKeyword,
        `${v.year}년식`, v.purchase, v.id, stockTypeLabel(v.stockType), v.intakeDate,
        `시트 ${v.interior}`, v.recondition, acc.label, `보험 ${insuranceText(v)}`, `휠기스 ${wheel.text}`
      ].join(' '));
      return haystack.includes(query);
    });
  }
  function syncInventoryFilterUI() {
    els.filterBtns.forEach((btn) => {
      const f = btn.dataset.filter;
      btn.setAttribute('aria-pressed', f === inventoryFilter ? 'true' : 'false');
      if (f === 'bmw' || f === 'mini') btn.setAttribute('aria-expanded', modelPanelBrand === f ? 'true' : 'false');
    });
    renderModelPanel();
  }
  function renderModelPanel() {
    const panel = els.modelPanel;
    if (!panel) return;
    const brand = modelPanelBrand;
    if (!brand || (brand !== 'bmw' && brand !== 'mini') || inventoryFilter !== brand) {
      panel.hidden = true;
      panel.innerHTML = '';
      return;
    }
    const base = brandBaseVehicles(brand);
    const list = MODEL_SERIES[brand] || [];
    const counts = {};
    list.forEach((s) => { counts[s] = 0; });
    base.forEach((v) => { const s = vehicleSeries(v); if (counts[s] !== undefined) counts[s] += 1; });
    const chip = (key, label, n) => `<button class="mchip${n === 0 ? ' zero' : ''}" type="button" data-model="${escapeHtml(key)}" aria-pressed="${modelFilter === key ? 'true' : 'false'}">${escapeHtml(label)}<small class="cnt">${n}</small></button>`;
    let html = chip('all', '전체', base.length);
    html += list.map((s) => chip(s, s, counts[s] || 0)).join('');
    panel.innerHTML = html;
    panel.hidden = false;
    const btn = els.filterBtns.find((b) => b.dataset.filter === brand);
    if (btn) {
      requestAnimationFrame(() => {
        try {
          const pb = panel.getBoundingClientRect();
          const bb = btn.getBoundingClientRect();
          panel.style.setProperty('--caret', Math.max(14, Math.round(bb.left + bb.width / 2 - pb.left - 5)) + 'px');
        } catch (e) { /* noop */ }
      });
    }
  }

  function renderInventory() {
    const list = getFilteredVehicles();
    els.inventoryCount.textContent = `${list.length}대`;
    els.subInventoryCount.textContent = String(list.length);
    renderModelPanel();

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
      const m = inventoryMetrics(v);
      const typeLabel = stockTypeLabel(v.stockType);
      const costLabel = m.isLease ? '일 리스료' : '재고이자';
      const barPct = Math.min(100, Math.round((m.held / 60) * 100));
      const dday = ddayCardText(m);
      const w = warrantyInfo(v);
      const wDate = w.until && (w.state === 'extended' || w.state === 'basic') ? w.until.replace(/-/g, '.') : '';
      const acc = accidentInfo(v);
      const wheel = wheelInfo(v);
      const insCount = Math.max(0, Math.round(Number((v.insurance && v.insurance.count) || 0)));
      const leaseOnly = /리스 전용/.test(String(v.purchase || '')) || !!v.isLease;
      const ads = v.ads || {};
      const adOn = AD_PLATFORMS.filter((p) => !!ads[p.key]);
      const adMissing = AD_PLATFORMS.filter((p) => !ads[p.key]);

      /* 긴 이력 규칙 (#54045) — 목록은 1줄 요약 + 건수(›), 탭하면 건별 상세 펼침 */
      const accItems = Array.isArray(v.accidentItems) ? v.accidentItems : [];
      const recondItems = Array.isArray(v.recondItems) ? v.recondItems : [];
      const insItems = Array.isArray(v.insuranceItems) ? v.insuranceItems : [];
      const accSummary = (() => {
        if (!accItems.length) return { text: '무사고', count: 0 };
        if (accItems.length === 1) return { text: accItems[0].label, count: 1 };
        const nEx = accItems.filter((it) => /교환/.test(it.label)).length;
        const nPa = accItems.filter((it) => /판금/.test(it.label)).length;
        const parts = [];
        if (nEx) parts.push(`교환 ${nEx}`);
        if (nPa) parts.push(`판금 ${nPa}`);
        if (!parts.length) return { text: `${accItems[0].label} 등 ${accItems.length}건`, count: accItems.length };
        return { text: parts.join(' · '), count: accItems.length };
      })();
      const recondSummary = (() => {
        if (!recondItems.length) return { text: String(v.recondition || '도색 없음'), count: 0 };
        if (recondItems.length === 1) return { text: recondItems[0].label, count: 1 };
        return { text: `${recondItems[0].label} 등 ${recondItems.length}건`, count: recondItems.length };
      })();
      const insSummary = insItems.length > 1 ? `보험 ${insItems.length}건` : insuranceText(v);
      const adSummary = adOn.length === AD_PLATFORMS.length ? `4대장 ${adOn.length}/${AD_PLATFORMS.length}` : `4대장 ${adOn.length}/${AD_PLATFORMS.length} · 누락 ${adMissing.length}`;

      const detailBlock = (kind, title, rows) => rows.length ? `
        <span class="sc-detail" id="scd-${v.id}-${kind}" hidden>
          <span class="sc-detail-h">${escapeHtml(title)} · ${rows.length}건 <em>건별 상세</em></span>
          ${rows.map((r) => `<span class="sc-detail-item"><b>${escapeHtml(r.label)}</b><span>${escapeHtml(r.note)}</span></span>`).join('')}
        </span>` : '';
      const details = [
        detailBlock('accident', '사고 이력', accItems.map((it) => ({ label: it.label, note: [it.when, it.note].filter(Boolean).join(' · ') }))),
        detailBlock('recond', '상품화 이력', recondItems.map((it) => ({ label: it.label, note: [it.when, it.note].filter(Boolean).join(' · ') }))),
        detailBlock('insurance', '보험 이력', insItems.map((it) => ({ label: it.label, note: [it.when, it.note].filter(Boolean).join(' · ') }))),
        `
        <span class="sc-detail" id="scd-${v.id}-ads" hidden>
          <span class="sc-detail-h">4대장 광고 등록 현황 · ${adOn.length}/${AD_PLATFORMS.length} <em>플랫폼별</em></span>
          ${AD_PLATFORMS.map((p) => `<span class="sc-detail-item"><b>${escapeHtml(p.full)}</b><span>${ads[p.key] ? '등록됨' : '미등록'}</span></span>`).join('')}
        </span>`
      ].join('');

      const expBtn = (kind, kCls, kTxt, bCls, bTxt, hasDetail) => {
        if (!hasDetail) return `<span class="sc-cell${kCls.includes('g') ? ' tint' : ''}"><em class="k${kCls}">${kTxt}</em><b class="${bCls}">${escapeHtml(bTxt)}</b></span>`;
        return `<button type="button" class="sc-cell${kCls.includes('g') ? ' tint' : ''}" data-expand="${kind}" aria-expanded="false" aria-controls="scd-${v.id}-${kind}"><em class="k${kCls}">${kTxt}</em><b class="${bCls}">${escapeHtml(bTxt)}</b><i class="sc-more" aria-hidden="true">›</i></button>`;
      };

      const wTone = w.tone === 'extended' || w.tone === 'basic' ? 'g' : (w.tone === 'void' ? 'warn' : 'warn');
      const wTint = w.tone === 'extended' || w.tone === 'basic' ? ' tint' : '';
      const wShort = w.tone === 'extended' ? '보증연장' : (w.tone === 'basic' ? '기본보증' : (w.tone === 'void' ? '보증불가' : '보증확인'));
      const wTxt = w.tone === 'extended' ? w.text.replace('보증연장 적용 · ', '적용 · ') : (w.tone === 'basic' ? w.text.replace('기본 보증 잔여 · ', '잔여 · ') : w.text.replace('⚠ ', '').replace('⛔ ', ''));

      return `
        <div class="car-card sc-a" role="button" tabindex="0" data-vehicle-id="${v.id}" aria-label="${escapeHtml(v.name)} ${escapeHtml(formatManValue(v.priceMan))} ${escapeHtml(typeLabel)} 보유 ${m.held}일 ${escapeHtml(adviceLabel(m.tier))} ${escapeHtml(w.text)} ${escapeHtml(acc.label)} 간이 견적서 열기">
          <span class="sc-b">
            <span class="sc-head">
              <span class="sc-hl">
                <span class="sc-name">${escapeHtml(v.name)}</span>
                <span class="sc-meta">${v.year}년식 · ${escapeHtml(v.mileage)}</span>
              </span>
              <span class="sc-hr">
                <span class="sc-plate">${escapeHtml(v.plate)}</span>
                ${leaseOnly ? '<span class="sc-lease">리스 전용</span>' : ''}
              </span>
            </span>

            <span class="sc-bento">
              <span class="sc-cell span2"><em class="k">외장</em><b>${escapeHtml(v.color)} · 시트 ${escapeHtml(v.interior)}</b></span>
              ${expBtn('accident', accItems.length ? '' : ' g', '사고', accItems.length ? 'warn' : 'g', accSummary.text, accItems.length > 1)}
              ${expBtn('wheel', wheel.count === 0 ? ' g' : '', '휠기스', wheel.count === 0 ? 'g' : 'warn', wheel.text, false)}
              ${expBtn('recond', recondTone(v) === 'warn' ? '' : '', '상품화', recondTone(v) === 'warn' ? 'warn' : '', recondSummary.text, recondItems.length > 1)}
              ${expBtn('insurance', insCount ? '' : ' g', '보험', insCount ? 'warn' : 'g', insSummary, insItems.length > 1)}
              <button type="button" class="sc-cell${wTint}" data-warranty-for="${v.id}" data-warranty="${w.tone}" aria-haspopup="dialog" aria-label="${escapeHtml(w.text)} — 유료 보증연장 안내 보기" title="유료 보증연장 안내 보기"><em class="k ${wTone === 'g' ? 'g' : ''}">${wShort}</em><b class="${wTone === 'g' ? 'g' : 'warn'}">${escapeHtml(wTxt)}</b>${wDate ? `<span class="tiny">${escapeHtml(wDate)}</span>` : ''}</button>
              <button type="button" class="sc-cell" data-expand="ads" aria-expanded="false" aria-controls="scd-${v.id}-ads"><em class="k b">광고</em><b class="b">${escapeHtml(adSummary)}</b><i class="sc-more" aria-hidden="true">›</i></button>
              ${details}
            </span>

            <span class="sc-stockrow">
              <span class="sc-slate ${escapeHtml(v.stockType || '')}">${escapeHtml(typeLabel)}</span>
              <span class="sc-stk">입고 ${escapeHtml(v.intakeDate)} · <b>보유 ${m.held}일</b>${dday ? ` · <b>${escapeHtml(dday)}</b>` : ''}</span>
            </span>

            <span class="sc-advrow">
              <span class="sc-reco ${m.tier}">${escapeHtml(adviceLabel(m.tier))}</span>
              <span class="sc-track" data-tier="${m.tier}" aria-hidden="true"><i style="width:${barPct}%"></i></span>
              <span class="sc-daily">${costLabel} <b>-${escapeHtml(formatWon(m.daily))}/일</b></span>
            </span>

            <span class="sc-foot">
              <span class="sc-price">${escapeHtml(formatManValue(v.priceMan))}</span>
              <span class="sc-cta">이 차량으로 간이 견적
                <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow-right"></use></svg>
              </span>
            </span>
          </span>
        </div>`;
    }).join('');
    /* eager 로딩 + 즉시 디코딩 — 화면 밖 카드도 스크롤 전에 선명하게 준비 */
    els.inventoryGrid.querySelectorAll('img').forEach((img) => {
      if (img.decode) img.decode().catch(() => {});
    });
  }

  function resetInventoryFilters() {
    inventoryFilter = 'all';
    modelFilter = 'all';
    modelPanelBrand = null;
    stockTypeFilter = 'all';
    fundTypeFilter = 'all';
    searchQuery = '';
    els.inventorySearch.value = '';
    els.searchClear.hidden = true;
    els.filterBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.filter === 'all' ? 'true' : 'false');
    });
    els.stockTypeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.stockType === 'all' ? 'true' : 'false');
    });
    els.fundTypeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.fundType === 'all' ? 'true' : 'false');
    });
    if (els.fundRow) els.fundRow.hidden = true;
    syncInventoryFilterUI();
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
  function openInventoryView() {
    if (currentView === 'sell' && currentSub === 'inventory') return;
    withoutHist(() => {
      setView('sell', { scroll: false });
      setSub('inventory', { scroll: false });
    });
    pushHist();
    scrollTopSmooth();
  }

  function kstToday() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function acqTaxSub(q) {
    if (!q || !q.acq) return '';
    if (q.acq.kind === 'ev') return q.acq.credit > 0 ? '전기 · 감면 −' + formatWon(q.acq.credit) : '전기 · 감면 0원';
    return q.acq.kind === 'hybrid' ? '하이브리드 · 감면 없음' : '과세표준 ' + formatWon(q.acq.taxable) + ' × 7%';
  }

  function calcQuote() {
    const priceMan = Math.max(0, Number(state.priceMan) || 0);
    const price = Math.round(priceMan * 10000);
    const region = REGIONS.find((r) => r.name === state.region) || REGIONS[0];
    const mode = MODES.find((m) => m.id === state.mode) || MODES[0];
    /* 2027-01-01 · 취득세 = 과세표준(부가세 뺀 차값)×7% − 전기차 감면(2027 취득분 90만) — facts-2027.js F3 */
    const acqKind = ['ice', 'hybrid', 'ev'].includes(state.acqKind) ? state.acqKind : 'ice';
    const acqDate = /^\d{4}-\d{2}-\d{2}$/.test(state.acqDate || '') ? state.acqDate : kstToday();
    const FACT17 = window.FACTS_2027;
    const acq = FACT17 && typeof FACT17.acqTax === 'function'
      ? FACT17.acqTax(price, acqKind, acqDate)
      : { kind: acqKind, acqDate, taxable: Math.round(price / 1.1), gross: Math.round(price / 1.1 * 0.07 / 1000) * 1000, cap: 0, credit: 0, tax: Math.round(price / 1.1 * 0.07 / 1000) * 1000 };
    const tax = acq.tax;
    const reg = region.fee;
    const totalCost = price + tax + reg;
    const months = Math.min(TERM_MAX, Math.max(TERM_MIN, Math.round(Number(state.term) || 48)));
    const maxDepositMan = Math.max(0, Math.round(priceMan * (mode.maxDepositRate || 0)));
    const depositMan = Math.max(0, Math.min(maxDepositMan, Math.round(Number(state.depositMan) || 0)));
    const depositPct = priceMan > 0 ? Math.round((depositMan / priceMan) * 1000) / 10 : 0;
    const deposit = Math.round(depositMan * 10000);
    const hasResidual = !!mode.anchors;
    const autoResidualRate = residualRateFor(mode, months);
    let residualRate = autoResidualRate;
    if (hasResidual && state.residualPct !== null && state.residualPct !== undefined && state.residualPct !== '') {
      const rp = Number(state.residualPct);
      if (Number.isFinite(rp)) residualRate = Math.max(0, Math.min(80, rp)) / 100;
    }
    if (!hasResidual) residualRate = 0;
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
      priceMan, price, region, mode, tax, reg, totalCost, acq, acqKind, acqDate,
      months, depositPct, deposit, depositMan, maxDepositMan, residualRate, autoResidualRate, hasResidual, residual, monthly, totalPeriod
    };
  }

  function getQuoteRows(q) {
    const rows = [
      { k: '차량가', v: formatWon(q.price) },
      { k: '취득세 예상', s: acqTaxSub(q), v: formatWon(q.tax) },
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

  function updateModeControls(q) {
    const mode = MODES.find((m) => m.id === state.mode) || MODES[0];
    const quote = q || calcQuote();
    els.modeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.mode === mode.id ? 'true' : 'false');
    });
    els.modeNote.textContent = mode.label;
    els.modeFine.textContent = modeFineText(mode, state.term, quote.residualRate);
    const isCash = mode.id === 'cash';
    els.financeSliders.hidden = isCash;
    els.cashNote.hidden = !isCash;
    const rr = document.getElementById('residualRow');
    if (rr) rr.hidden = !mode.anchors;
  }

  function setVehiclePicker(open) {
    if (!els.vehiclePicker) return;
    els.vehiclePicker.hidden = !open;
    const btns = els.vehiclePreview ? els.vehiclePreview.querySelectorAll('[data-pick-vehicle]') : [];
    btns.forEach((b) => b.setAttribute('aria-expanded', open ? 'true' : 'false'));
  }

  function renderVehiclePreview() {
    const vehicle = getSelectedVehicle();
    if (vehicle) {
      const leaseOnly = /리스 전용/.test(String(vehicle.purchase || '')) || !!vehicle.isLease;
      els.vehiclePreview.innerHTML = `
        <img src="${vehicle.image}" alt="" width="78" height="60" loading="eager" decoding="async">
        <div class="vp-main">
          <div class="vp-copy">
            <span class="vp-kicker">${escapeHtml(vehicle.brand)} SAMPLE</span>
            <span class="vp-name">${escapeHtml(vehicle.name)}</span>
          </div>
          <div class="vp-platecol">
            <span class="vp-plate">${escapeHtml(vehicle.plate)}</span>
            ${leaseOnly ? '<span class="vp-lease">리스 전용</span>' : ''}
          </div>
        </div>
        <span class="vp-meta">${state.year}년식 · ${escapeHtml(vehicle.mileage)} · ${escapeHtml(vehicle.color)}</span>
        <div class="vp-actions">
          <span class="vp-price">차량가 <b>${escapeHtml(formatManValue(state.priceMan))}</b></span>
          <button type="button" class="vp-change" data-pick-vehicle aria-controls="vehiclePicker" aria-expanded="false">차량 변경</button>
        </div>`;
      return;
    }
    els.vehiclePreview.innerHTML = `
      <span class="vp-empty"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-car"></use></svg></span>
      <div class="vp-main">
        <div class="vp-copy">
          <span class="vp-kicker">MANUAL INPUT</span>
          <span class="vp-name">${escapeHtml(state.manualName.trim() || '직접 입력 차량')}</span>
        </div>
        <div class="vp-platecol"><span class="vp-lease">직접 입력</span></div>
      </div>
      <span class="vp-meta">${state.year}년식 · 직접 입력 조건</span>
      <div class="vp-actions">
        <span class="vp-price">차량가 <b>${escapeHtml(formatManValue(state.priceMan))}</b></span>
        <button type="button" class="vp-change" data-pick-vehicle aria-controls="vehiclePicker" aria-expanded="false">차량 변경</button>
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

  function printTableBodyHtml(rows) {
    return rows.map((row) => `
      <tr class="${row.total ? 'total' : ''}">
        <td class="k">${escapeHtml(row.k)}${row.s ? `<small>${escapeHtml(row.s)}</small>` : ''}</td>
        <td class="v">${escapeHtml(row.v)}</td>
      </tr>`).join('');
  }

  function renderPrintSheet(q, rows, valid) {
    const vehicle = getSelectedVehicle();
    const name = vehicle ? vehicle.name : (state.manualName.trim() || '직접 입력 차량');
    const meta = vehicle
      ? `${state.year}년식 · ${vehicle.mileage} · ${vehicle.plate} · ${vehicle.color} · ${vehicle.interior}`
      : `${state.year}년식 · 직접 입력`;
    const isCash = q.mode.id === 'cash';
    const custName = (state.customerName || '').trim();
    const custPhone = (state.customerPhone || '').trim();

    els.printDate.textContent = getToday();
    els.printCustomer.textContent = custName ? `${custName} 고객님` : '고객명 미입력';
    els.printCustomerPhone.textContent = custPhone;
    els.printVehicleName.textContent = name;
    els.printVehicleMeta.textContent = meta;
    els.printPrice.textContent = formatManValue(q.priceMan);

    /* 차량 스튜디오 사진 + 5종 핵심 스펙 + 보증 배지 */
    if (vehicle) {
      els.printCarMedia.hidden = false;
      if (els.printCarImg) {
        els.printCarImg.src = vehicle.image;
        els.printCarImg.alt = vehicle.alt || vehicle.name;
      }
      const acc = accidentInfo(vehicle);
      const wheel = wheelInfo(vehicle);
      const insCount = Math.max(0, Math.round(Number((vehicle.insurance && vehicle.insurance.count) || 0)));
      const w = warrantyInfo(vehicle);
      els.printSpecs.innerHTML = `
        <span class="ps-spec wide plain"><em>외장·시트</em><b>${escapeHtml(vehicle.color)} · ${escapeHtml(vehicle.interior)}</b></span>
        <span class="ps-spec ${acc.tone}"><em>사고</em><b>${escapeHtml(acc.label)}</b></span>
        <span class="ps-spec ${wheel.tone}"><em>휠기스</em><b>${escapeHtml(wheel.text)}</b></span>
        <span class="ps-spec wide ${recondTone(vehicle)}"><em>상품화</em><b>${escapeHtml(vehicle.recondition)}</b></span>
        <span class="ps-spec wide ${insCount > 0 ? 'warn' : 'ok'}"><em>보험</em><b>${escapeHtml(insuranceText(vehicle))}</b></span>`;
      els.printWarranty.hidden = false;
      els.printWarranty.className = `ps-war ${w.tone}`;
      els.printWarranty.textContent = w.text;
    } else {
      els.printCarMedia.hidden = true;
      if (els.printCarImg) els.printCarImg.removeAttribute('src');
      els.printSpecs.innerHTML = '<span class="ps-spec wide plain"><em>차량</em><b>직접 입력 차량 · 상세 스펙은 재고 차량 선택 시 표시</b></span>';
      els.printWarranty.hidden = true;
      els.printWarranty.textContent = '';
    }

    /* 고대비 월 납입금 + 4칸 그리드 */
    els.printHeroLabel.textContent = isCash ? '현금 일시 납부' : '월 납입 예상';
    els.printHeroAmount.textContent = valid ? formatWon(isCash ? q.totalCost : q.monthly) : '—';
    els.printHeroNote.textContent = isCash
      ? '현금 구매 · 차량가 + 취득세 + 등록 실비'
      : `${q.mode.label} · 연 ${(q.mode.rate * 100).toFixed(1)}% · 만기 잔가 ${pctText(q.residualRate * 100)}% 가정`;
    els.printGMode.textContent = q.mode.label;
    els.printGTerm.textContent = isCash ? '일시 납부' : `${q.months}개월`;
    els.printGDeposit.textContent = isCash ? '—' : formatWon(q.deposit);
    els.printGResidual.textContent = (!isCash && q.residual > 0) ? formatWon(q.residual) : '—';

    /* 2열 상세 내역 표 — 왼쪽: 차량가 · 취득세 · 등록 실비 · 선납금 / 오른쪽: 구매 방식 · 기간 · 만기 잔가 · 총 납입 예상 */
    const leftRows = [
      { k: '차량가', v: formatWon(q.price) },
      { k: '취득세 예상', s: q.acq && q.acq.kind === 'ev' ? '과표×7% − 감면' : '과표×7%', v: formatWon(q.tax) },
      { k: '등록 실비', s: q.region.name, v: formatWon(q.reg) },
      { k: '선납금', s: isCash ? '현금 결제' : `${pctText(q.depositPct)}%`, v: isCash ? '—' : formatWon(q.deposit) }
    ];
    const rightRows = [
      { k: '구매 방식', s: isCash ? '일시 납부' : `연 ${(q.mode.rate * 100).toFixed(1)}%`, v: q.mode.label },
      { k: '기간', v: isCash ? '일시 납부' : `${q.months}개월` },
      { k: '만기 잔가', s: q.residual > 0 ? `차량가의 ${pctText(q.residualRate * 100)}%` : '해당 없음', v: q.residual > 0 ? formatWon(q.residual) : '—' },
      { k: isCash ? '총 납부 예상' : '총 납입 예상', s: isCash ? '취득세·등록 실비 포함' : (q.residual > 0 ? '선납금 포함 · 잔가 제외' : '선납금 포함'), v: formatWon(isCash ? q.totalCost : q.totalPeriod), total: true }
    ];
    els.printTableLeft.querySelector('tbody').innerHTML = printTableBodyHtml(leftRows);
    els.printTableRight.querySelector('tbody').innerHTML = printTableBodyHtml(rightRows);
    els.printMemo.textContent = state.memo.trim() || '—';

    /* 고객 유형 · 필요서류 · 절차 + 담당자 */
    const ct = custTypeOf(), cd = CUST_TYPES[ct];
    if (els.printCustType) els.printCustType.textContent = '고객 유형 — ' + ct + (custName ? ' · ' + custName + ' 님' : '');
    if (els.printCustDocs) els.printCustDocs.textContent = cd.docs.join(' · ');
    if (els.printCustSteps) els.printCustSteps.textContent = cd.steps.map((x, i) => (i + 1) + ') ' + x).join(' → ');
    if (els.printManager) els.printManager.textContent = '담당 ' + (managerText() || '—');

    /* 비교 견적 (최대 4안 · 20261230-bpspolish02) */
    renderPrintCompare(q);
  }

  function refreshPrint() {
    const q = calcQuote();
    renderPrintSheet(q, getQuoteRows(q), q.price > 0);
  }

  /* ───────── A4 인앱 미리보기 — 아이폰 Safari(window.print 무반응) 대응 ───────── */
  function buildPreviewDoc() {
    const sheet = document.getElementById('printSheet');
    let styles = '';
    Array.prototype.forEach.call(document.querySelectorAll('head style'), (st) => {
      styles += '<style>' + st.textContent + '</style>';
    });
    const fitScript = '<' + 'script>window.addEventListener("load",function(){'
      + 'try{Array.prototype.forEach.call(document.styleSheets,function(ss){try{Array.prototype.forEach.call(ss.cssRules||[],function(r){if(r.type===4&&/print/i.test((r.conditionText||(r.media&&r.media.mediaText)||""))){r.media.mediaText="all";}});}catch(e){}});}catch(e){}'
      + 'try{var w=document.documentElement.clientWidth;var s=Math.min(1,w / 760);if(s<0.999){document.body.style.zoom=s;}}catch(e){}'
      + '});<' + '/script>';
    return '<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
      + '<link rel="stylesheet" href="styles.css">' + styles
      + '<style>html,body{margin:0;padding:0;background:#E9EEF4}body{padding:12px 10px}</style>'
      + '</head><body>' + (sheet ? sheet.outerHTML : '') + fitScript + '</body></html>';
  }
  function openA4Preview() {
    if (!els.a4Preview || !els.a4PreviewFrame) { window.print(); return; }
    els.a4PreviewFrame.srcdoc = buildPreviewDoc();
    els.a4Preview.hidden = false;
    document.body.classList.add('no-scroll');
  }
  function closeA4Preview() {
    if (!els.a4Preview) return;
    els.a4Preview.hidden = true;
    document.body.classList.remove('no-scroll');
    if (els.a4PreviewFrame) els.a4PreviewFrame.srcdoc = '';
  }
  function buildQuoteText() {
    const q = calcQuote();
    const vehicle = getSelectedVehicle();
    const name = vehicle ? vehicle.name : (state.manualName.trim() || '직접 입력 차량');
    const isCash = q.mode.id === 'cash';
    const ct = custTypeOf(), cd = CUST_TYPES[ct];
    const L = [];
    L.push('[인천 BPS 간이 견적] ' + name + ' ' + state.year + '년식');
    if (String(state.customerName || '').trim()) L.push('고객: ' + String(state.customerName).trim() + ' 님 (' + ct + ')');
    if (isCash) L.push('· 현금 일시 납부: ' + formatWon(q.totalCost));
    else L.push('· ' + q.mode.label + ' ' + q.months + '개월 · 월 ' + formatWon(q.monthly) + ' (선납금 ' + formatWon(q.deposit) + (q.residual > 0 ? ' · 만기 잔가 ' + formatWon(q.residual) : '') + ')');
    L.push('· 차량가 ' + formatWon(q.price) + ' · 취득세 ' + formatWon(q.tax) + ' · 등록 실비(' + q.region.name + ') ' + formatWon(q.reg));
    if (!isCash) L.push('· ' + q.mode.label + ' 조건: 연 ' + (q.mode.rate * 100).toFixed(1) + '%' + (q.residual > 0 ? ' · 만기 잔가 차량가의 ' + pctText(q.residualRate * 100) + '%' : ''));
    L.push('');
    L.push('[고객 유형] ' + ct);
    L.push('[필요 서류 · ' + ct + ']');
    cd.docs.forEach((d, i) => L.push((i + 1) + '. ' + d));
    L.push('[이전 · 계약 절차]');
    cd.steps.forEach((st, i) => L.push((i + 1) + ') ' + st));
    const cmpOpts = Array.isArray(state.compareOptions) ? state.compareOptions : [];
    if (cmpOpts.length) {
      L.push('');
      L.push('[비교 견적 · 최대 4안]');
      cmpOpts.forEach((opt, i) => {
        const c = calcCompareOption(opt, q);
        const tag = (i + 2) + '안 ' + opt.name + (opt.recommended ? ' (추천)' : '');
        if (c.isCash) L.push('· ' + tag + ' — 현금 일시 납부 ' + formatWon(c.totalCost));
        else L.push('· ' + tag + ' — ' + c.mode.label + ' ' + c.months + '개월 · 월 ' + formatWon(c.monthly)
          + ' · 초기 ' + c.initType + ' ' + formatWon(c.init)
          + (c.residual > 0 ? ' · 잔가 ' + formatWon(c.residual) : '') + ' · 총 ' + formatWon(c.totalPeriod));
      });
    }
    L.push('');
    L.push('※ 간이 예시 · 실제 취득세·등록 비용·금리·잔가는 심사와 지자체 기준에 따라 달라집니다.');
    L.push('담당: ' + (managerText() || '인천 BPS'));
    return L.join('\n');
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

    /* 잔존가치 % — 선택/직접입력 시 월 납입금·잔존금액·비교표 실시간 재계산 */
    const rPct = Math.round(q.residualRate * 1000) / 10;
    const customRes = state.residualPct !== null && state.residualPct !== undefined && state.residualPct !== '';
    if (els.residualPills) {
      els.residualPills.forEach((btn) => {
        const on = q.hasResidual && Math.abs(Number(btn.dataset.residualPct) - rPct) < 0.05;
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    if (els.residualPctInput && document.activeElement !== els.residualPctInput) {
      els.residualPctInput.value = q.hasResidual ? pctText(rPct) : '';
    }
    if (els.residualRow) els.residualRow.hidden = !q.hasResidual;
  }

  function custTypeOf() { return CUST_TYPES[state.custType] ? state.custType : '개인'; }
  function renderCustDocs() {
    const box = els.custDocs; if (!box) return;
    const ct = custTypeOf(), d = CUST_TYPES[ct];
    box.innerHTML = '<div class="ctd-col"><b>필요 서류 · ' + escapeHtml(ct) + '</b><ul>' + d.docs.map((x) => '<li>' + escapeHtml(x) + '</li>').join('') + '</ul></div>'
      + '<div class="ctd-col"><b>이전 · 계약 절차</b><ol>' + d.steps.map((x) => '<li>' + escapeHtml(x) + '</li>').join('') + '</ol></div>';
    if (els.custType && els.custType.value !== ct) els.custType.value = ct;
    if (els.custDocsAccSub) els.custDocsAccSub.textContent = ct + ' 고객 기준';
  }
  function managerText() {
    const nm = String(state.managerName || '').trim();
    const ph = String(state.managerPhone || '').trim();
    return [nm, ph].filter(Boolean).join(' · ');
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
    if (els.custName) els.custName.value = state.customerName ?? '';
    if (els.custPhone) els.custPhone.value = state.customerPhone ?? '';
    if (els.custType) els.custType.value = custTypeOf();
    if (els.mgrName) els.mgrName.value = state.managerName ?? '';
    if (els.mgrPhone) els.mgrPhone.value = state.managerPhone ?? '';
    renderCustDocs();
    els.modeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.mode === state.mode ? 'true' : 'false');
    });
  }

  function updateQuoteOutputs() {
    const q = calcQuote();
    const mode = q.mode;
    updateModeControls(q);
    renderVehiclePreview();

    els.taxPreview.textContent = formatWon(q.tax);
    if (els.acqKindChips) els.acqKindChips.forEach((b) => b.setAttribute('aria-pressed', b.dataset.acqKind === q.acqKind ? 'true' : 'false'));
    if (els.acqDateInput && document.activeElement !== els.acqDateInput) els.acqDateInput.value = q.acqDate;
    if (els.acqCreditLabel) {
      els.acqCreditLabel.textContent = q.acq.kind === 'ev'
        ? (q.acq.credit > 0 ? '전기차 감면 −' + formatWon(q.acq.credit) + ' (' + q.acq.acqDate.slice(0, 4) + ' 취득분)' : q.acq.acqDate.slice(0, 4) + '년 취득분은 전기차 감면 0원')
        : (q.acq.kind === 'hybrid' ? '하이브리드 취득세 감면 없음 (2024년 말 종료)' : '과세표준 ' + formatWon(q.acq.taxable));
    }
    els.regionLabel.textContent = q.region.name;
    els.regPreview.textContent = `약 ${formatWon(q.reg)}`;

    syncQuickControls(q);
    cmpRescalePresets(q);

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

    renderCompareTable();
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
    const isLease = state.marginMode === 'lease';
    els.marginModeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.marginMode === (isLease ? 'lease' : 'cash') ? 'true' : 'false');
    });
    els.leaseBlock.hidden = !isLease;
    els.leaseStrip.hidden = !isLease;
    if (document.activeElement !== els.mMonthlyLease) {
      els.mMonthlyLease.value = state.monthlyLease ? Number(state.monthlyLease).toLocaleString('ko-KR') : '';
    }
    if (document.activeElement !== els.mHoldDays) {
      els.mHoldDays.value = state.holdDays === '' || state.holdDays == null ? '' : String(state.holdDays);
    }
    if (els.mWarranty) els.mWarranty.value = ['check', 'extended', 'basic', 'void'].includes(state.warrantyStatus) ? state.warrantyStatus : 'check';
    if (els.mAccidentMemo) els.mAccidentMemo.value = state.marginAccidentMemo || '';
  }

  /* 매입 계산기 · 보증 상태 배지 */
  function renderWarrantyBanner() {
    if (!els.warrantyBanner || !els.mWarranty) return;
    const key = ['check', 'extended', 'basic', 'void'].includes(state.warrantyStatus) ? state.warrantyStatus : 'check';
    const meta = MARGIN_WARRANTY[key];
    els.mWarranty.value = key;
    els.warrantyBanner.dataset.state = meta.tone;
    els.warrantyBanner.innerHTML = `<strong>${escapeHtml(meta.title)}</strong><span>${escapeHtml(meta.desc)}</span>`;
  }

  function getMarginValues() {
    const purchase = parsePositive(state.margin.purchase);
    const sale = parsePositive(state.margin.sale);
    const recondition = parsePositive(state.margin.recondition);
    const transport = parsePositive(state.margin.transport);
    const transfer = parsePositive(state.margin.transfer);
    const ad = parsePositive(state.margin.ad);
    const fee = parsePositive(state.margin.fee);
    const baseCost = purchase + recondition + transport + transfer + ad + fee;
    const isLease = state.marginMode === 'lease';
    const monthlyLease = isLease ? Math.round(parsePositive(state.monthlyLease)) : 0;
    const holdRaw = Number(String(state.holdDays ?? '').replace(/,/g, ''));
    const holdDays = isLease ? Math.max(0, Math.min(365, Number.isFinite(holdRaw) ? Math.round(holdRaw) : 0)) : 0;
    const dailyLease = isLease ? Math.round(monthlyLease / 30) : 0;
    const leaseCostWon = isLease ? dailyLease * holdDays : 0;
    const saleWon = sale * 10000;
    const baseCostWon = baseCost * 10000;
    const preLeaseMarginWon = saleWon - baseCostWon;
    const totalCostWon = baseCostWon + leaseCostWon;
    const netMarginWon = saleWon - totalCostWon;
    return {
      purchase, sale, recondition, transport, transfer, ad, fee,
      baseCost, isLease, monthlyLease, holdDays, dailyLease, leaseCostWon,
      preLeaseMarginWon, totalCostWon, netMarginWon
    };
  }

  /* 손익분기 보유일 (D-Day) = (누적 리스료 차감 전 순마진) ÷ 일 리스료 */
  function calcLeaseDday(v) {
    const out = { tone: 'none', text: '—', breakEvenDays: null, remain: null };
    if (!v.isLease) return out;
    if (v.dailyLease <= 0) { out.text = '월 리스료 입력'; return out; }
    if (v.preLeaseMarginWon <= 0) {
      out.tone = 'bad';
      out.text = '적자 전환 D+0';
      out.breakEvenDays = 0;
      out.remain = -v.holdDays;
      return out;
    }
    const be = Math.floor(v.preLeaseMarginWon / v.dailyLease);
    out.breakEvenDays = be;
    const remain = be - v.holdDays;
    out.remain = remain;
    if (remain < 0) { out.tone = 'bad'; out.text = `적자 전환 D+${-remain}`; }
    else if (be > 30) { out.tone = 'ok'; out.text = `D-${be} 적자 전환`; }
    else { out.tone = 'warn'; out.text = `D-${be} 적자 전환`; }
    return out;
  }

  function taxRowHtml(kind, icon, title, desc) {
    return `<li class="tax-row${kind ? ` ${kind}` : ''}">
      <svg class="ico tax-ic" aria-hidden="true"><use href="#${icon}"></use></svg>
      <div><strong>${escapeHtml(title)}</strong>${desc ? `<span>${escapeHtml(desc)}</span>` : ''}</div>
    </li>`;
  }

  function renderTaxCheck(v) {
    if (!els.taxList) return;
    const rows = [];
    const hasAnyInput = MARGIN_KEYS.some((key) => String(state.margin[key] ?? '').trim() !== '');

    /* 1) 일반 마진 부가세 — (예상 판매가 − 매입가) ÷ 11 */
    if (v.sale > 0 && v.purchase > 0) {
      const diffWon = (v.sale - v.purchase) * 10000;
      if (diffWon > 0) {
        const vatWon = Math.round(diffWon / 11);
        rows.push(taxRowHtml('info', 'i-note', `마진 부가세 (예상) ${formatWon(vatWon)}`, '(예상 판매가 − 매입가) ÷ 11 · 판매·매입가 모두 부가세 포함일 때 차액 기준 · 별도 정산이면 실수익에서 차감 확인'));
      } else {
        rows.push(taxRowHtml('ok', 'i-note', '과세 마진 없음', '예상 판매가가 매입가 이하라 (차액) ÷ 11 부가세가 0원입니다.'));
      }
    } else {
      rows.push(taxRowHtml('', 'i-note', '마진 부가세 자동 계산 대기', '예상 판매가·매입가를 입력하면 (예상 판매가 − 매입가) ÷ 11을 자동 계산합니다.'));
    }

    /* 2) 리스 선택 시 — 리스 정산서·미회수원금·잔존가치 부가세/감액패널티 확인 */
    if (v.isLease) {
      rows.push(taxRowHtml('warn', 'i-alert', '리스 정산서 확인 필요', '미회수원금 · 잔존가치 부가세 · 감액패널티를 리스사 정산서로 꼭 확인하세요.'));
    }

    /* 3) 상품화·탁송·이전·매도비 0원 누락 점검 */
    if (!hasAnyInput) {
      rows.push(taxRowHtml('', 'i-alert', '비용 누락 자동 점검 대기', '금액을 입력하면 상품화·탁송·이전·매도비 0원 누락을 바로 알려드립니다.'));
    } else {
      const checks = [
        ['상품화비', v.recondition],
        ['탁송비', v.transport],
        ['이전비', v.transfer],
        ['매도비/수수료', v.fee]
      ];
      const missing = checks.filter(([, amount]) => amount <= 0).map(([label]) => label);
      if (missing.length) {
        rows.push(taxRowHtml('warn', 'i-alert', `0원 누락 확인: ${missing.join(' · ')}`, '상품화·탁송·이전·매도비가 0원이면 실제 마진이 줄어듭니다. 빠진 비용이 없는지 확인하세요.'));
      } else {
        rows.push(taxRowHtml('ok', 'i-alert', '주요 비용 4항목 입력 확인', '상품화비 · 탁송비 · 이전비 · 매도비/수수료가 모두 입력되었습니다.'));
      }
    }

    els.taxList.innerHTML = rows.join('');
  }

  function updateMargin() {
    const v = getMarginValues();
    const dday = calcLeaseDday(v);
    const net = v.netMarginWon;
    const rate = v.sale > 0 ? (net / (v.sale * 10000)) * 100 : 0;
    const epsilon = 1;
    const hasAny = MARGIN_KEYS.some((key) => String(state.margin[key] ?? '').trim() !== '')
      || (v.isLease && v.monthlyLease > 0);

    const lowRate = v.sale > 0 && net > epsilon && rate < 3;
    const nearDday = v.isLease && v.dailyLease > 0 && dday.remain != null && dday.remain <= 15;
    const shortBreak = v.isLease && v.dailyLease > 0 && dday.breakEvenDays != null && dday.breakEvenDays <= 30;

    let tone;
    if (!hasAny) tone = 'even';
    else if (net < -epsilon) tone = 'loss';
    else if (net <= epsilon) tone = 'even';
    else tone = (lowRate || nearDday || shortBreak) ? 'warn' : 'profit';

    els.marginResult.dataset.tone = tone;
    els.marginStatus.textContent = tone === 'profit' ? '흑자' : tone === 'warn' ? '주의' : tone === 'loss' ? '적자' : '손익분기';
    els.marginTotalCost.textContent = formatManValue(v.totalCostWon / 10000);

    const profitPrefix = net > epsilon ? '+' : net < -epsilon ? '−' : '';
    els.marginProfit.textContent = `${profitPrefix}${formatManValue(Math.abs(net) / 10000)}`;

    const percentPrefix = net > epsilon ? '+' : net < -epsilon ? '−' : '';
    els.marginPctValue.textContent = `${percentPrefix}${Math.abs(rate).toFixed(1)}%`;

    if (!hasAny) {
      els.marginHint.textContent = '금액을 입력하면 즉시 계산됩니다.';
    } else if (tone === 'loss') {
      els.marginHint.textContent = v.isLease && v.leaseCostWon > 0
        ? '총 원가(누적 리스료 포함)가 예상 판매가를 넘어 적자 구간입니다. 보유일이 늘수록 적자가 커집니다.'
        : '총 원가가 예상 판매가를 넘어 적자 구간입니다.';
    } else if (tone === 'warn') {
      const reasons = [];
      if (lowRate) reasons.push('마진율 3% 미만');
      if (nearDday) reasons.push('손익분기 15일 이내');
      if (shortBreak) reasons.push('손익분기 30일 이내');
      els.marginHint.textContent = `${reasons.join(' · ')} — 주의 구간입니다. 비용·보유일을 다시 점검하세요.`;
    } else if (tone === 'profit') {
      els.marginHint.textContent = '예상 판매가에서 총 원가를 뺀 흑자 구간입니다.';
    } else {
      els.marginHint.textContent = '총 원가와 예상 판매가가 같습니다.';
    }

    const breakdown = [
      ['매입가', v.purchase],
      ['상품화비', v.recondition],
      ['탁송비', v.transport],
      ['이전비', v.transfer],
      ['광고/기타 비용', v.ad],
      ['매도비/수수료', v.fee]
    ];
    let breakdownHtml = breakdown.map(([label, amount]) => `
      <div class="summary-row">
        <dt class="k">${label}</dt>
        <dd class="v">${formatManValue(amount)}</dd>
      </div>`).join('');
    if (v.isLease) {
      breakdownHtml += `
      <div class="summary-row lease-row">
        <dt class="k">누적 리스료 <small>예상 보유 ${v.holdDays}일 · ${v.dailyLease > 0 ? `-${formatWon(v.dailyLease)}/일` : '월 리스료 미입력'}</small></dt>
        <dd class="v">${formatManValue(v.leaseCostWon / 10000)}</dd>
      </div>`;
    }
    var memoText = String(state.marginAccidentMemo || '').trim();
    if (memoText) {
      breakdownHtml += `
      <div class="summary-row memo-row">
        <dt class="k">사고·수리 부위 메모</dt>
        <dd class="v" style="white-space:normal;text-align:right">${escapeHtml(memoText)}</dd>
      </div>`;
    }
    els.marginBreakdown.innerHTML = breakdownHtml;

    /* 리스 자동 계산 표시 (일 리스료 · 누적 리스료 · 손익분기 D-Day) */
    els.marginModeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.marginMode === (v.isLease ? 'lease' : 'cash') ? 'true' : 'false');
    });
    els.leaseBlock.hidden = !v.isLease;
    els.leaseStrip.hidden = !v.isLease;
    if (v.isLease) {
      const dailyText = v.dailyLease > 0 ? `-${formatWon(v.dailyLease)}/일` : '-0원/일';
      const cumText = v.leaseCostWon > 0 ? `-${formatWon(v.leaseCostWon)}` : '-0원';
      els.leaseDaily.textContent = dailyText;
      els.leaseCum.textContent = cumText;
      els.leaseHoldLabel.textContent = `${v.holdDays}일`;
      els.leaseDdayCell.dataset.tone = dday.tone;
      els.leaseDday.textContent = dday.text;
      els.stripDaily.textContent = dailyText;
      els.stripCum.textContent = cumText;
      els.stripDays.textContent = `${v.holdDays}일`;
      els.stripDdayCell.dataset.tone = dday.tone;
      els.stripDday.textContent = dday.text;
    }

    renderTaxCheck(v);
    renderWarrantyBanner();
  }

  /* ───────── 센터 예약 · 대차 요청 모달 + 대차 적격 게이트 ───────── */
  function matchVehicleByPlate(plate) {
    const norm = String(plate || '').replace(/\s+/g, '').toLowerCase();
    if (!norm) return null;
    return VEHICLES.find((v) => v.plate.replace(/\s+/g, '').toLowerCase() === norm) || null;
  }

  /* ───────── 차량번호 · 차대번호(VIN) 원샷 조회 (샘플) ───────── */
  function matchVehicleByQuery(text) {
    const norm = String(text || '').replace(/[\s-]+/g, '').toUpperCase();
    if (!norm) return null;
    return VEHICLES.find((v) => {
      const plate = String(v.plate || '').replace(/[\s-]+/g, '').toUpperCase();
      const vin = String(v.vin || '').toUpperCase();
      if (plate === norm) return true;
      if (vin && (vin === norm || vin.slice(-7) === norm)) return true;
      return false;
    }) || null;
  }

  function plateLookupRangeText(from, to) {
    const f = Number(from) || 0;
    const t = Number(to) || 0;
    return `${numberFormat.format(f)}~${numberFormat.format(t)}만 원`;
  }

  function syncPlateChips(vehicle) {
    els.plateChips.forEach((chip) => {
      const same = !!vehicle && normalizeSearch(chip.dataset.plate) === normalizeSearch(vehicle.plate);
      chip.setAttribute('aria-pressed', same ? 'true' : 'false');
    });
  }

  function renderLookup(query) {
    if (!els.plateResult) return;
    const raw = String(query || '').trim();
    if (!raw) {
      els.plateResult.hidden = true;
      els.plateResult.innerHTML = '';
      syncPlateChips(null);
      return;
    }
    const v = matchVehicleByQuery(raw);
    if (!v) {
      syncPlateChips(null);
      els.plateResult.hidden = false;
      els.plateResult.innerHTML = `
        <div class="lookup-miss" role="status">
          <span class="lookup-miss-ic" aria-hidden="true">?</span>
          <p>샘플에 없는 번호예요 — 위 예시 번호를 눌러 체험하거나 아래 계산기에 직접 입력하세요</p>
        </div>`;
      return;
    }
    syncPlateChips(v);
    const lk = v.lookup || {};
    const mkt = lk.market || {};
    const w = warrantyInfo(v);
    const wUntil = w.until && (w.state === 'extended' || w.state === 'basic') ? `보증 만료 ${w.until.replace(/-/g, '.')}` : w.note;
    const acc = accidentInfo(v);
    const insCount = Math.max(0, Math.round(Number((v.insurance && v.insurance.count) || 0)));
    const accDetail = v.accident === 'simpleExchange' ? '단순교환 1건 · 외판 교환' : '사고 이력 없음';
    const insDetail = insCount > 0 ? '보험 이력 있음 · 보험사 확인 필요' : '보험 처리 이력 없음';
    const services = Array.isArray(lk.service) ? lk.service : [];
    els.plateResult.hidden = false;
    els.plateResult.innerHTML = `
      <div class="lookup-card" data-vehicle-id="${escapeHtml(v.id)}">
        <div class="lookup-head">
          <div class="lookup-id">
            <span class="eyebrow">PLATE · VIN LOOKUP</span>
            <h4 class="lookup-title">${escapeHtml(v.name)}</h4>
            <p class="lookup-meta">${v.year}년식 · ${escapeHtml(v.mileage)} · ${escapeHtml(v.plate)}</p>
            <p class="lookup-color">외장 ${escapeHtml(v.color)} · 시트 ${escapeHtml(v.interior)}</p>
            <p class="lookup-vin"><span>VIN</span><b>${escapeHtml(v.vin || '')}</b></p>
          </div>
          <div class="warranty-row lookup-warranty">
            <span class="warranty-badge ${w.tone}" data-warranty="${w.tone}">${escapeHtml(w.text)}</span>
            ${wUntil ? `<span class="warranty-until">${escapeHtml(wUntil)}</span>` : ''}
          </div>
        </div>
        <div class="lookup-cols">
          <div class="lookup-col">
            <div class="lookup-sec">
              <span class="lookup-sec-title">참고 시세 <em>예상 매입 · 예상 판매</em></span>
              <div class="lookup-prices">
                <div class="lp-cell"><span>예상 매입</span><strong>${escapeHtml(plateLookupRangeText(mkt.buyFrom, mkt.buyTo))}</strong></div>
                <div class="lp-cell sale"><span>예상 판매</span><strong>${escapeHtml(plateLookupRangeText(mkt.saleFrom, mkt.saleTo))}</strong></div>
              </div>
            </div>
            <button class="primary-btn lookup-apply" id="lookupApplyBtn" type="button" data-apply-lookup="${escapeHtml(v.id)}">
              계산기에 자동 채우기
              <svg class="ico" aria-hidden="true"><use href="#i-arrow-right"></use></svg>
            </button>
          </div>
          <div class="lookup-col">
            <div class="lookup-sec">
              <span class="lookup-sec-title">사고 · 보험 이력</span>
              <div class="lookup-history">
                <div class="lh-box ${acc.tone === 'ok' ? 'ok' : 'warn'}" data-lookup="accident">
                  <span>사고</span>
                  <strong>${escapeHtml(acc.label)}</strong>
                  <em>${escapeHtml(accDetail)}</em>
                </div>
                <div class="lh-box ${insCount > 0 ? 'warn' : 'ok'}" data-lookup="insurance">
                  <span>보험</span>
                  <strong>${escapeHtml(insuranceText(v))}</strong>
                  <em>${escapeHtml(insDetail)}</em>
                </div>
              </div>
            </div>
            <div class="lookup-sec">
              <span class="lookup-sec-title">센터 정비 이력 <em>최근 ${services.length}건</em></span>
              <ul class="lookup-services">
                ${services.map((s) => `<li><span class="ls-date">${escapeHtml(s.date)}</span><span class="ls-sep" aria-hidden="true">·</span><strong>${escapeHtml(s.item)}</strong><span class="ls-sep" aria-hidden="true">·</span><em>${escapeHtml(s.km)}</em></li>`).join('')}
              </ul>
            </div>
          </div>
        </div>
      </div>`;
  }

  function runPlateLookup(plate, options = {}) {
    const query = String(plate || (els.plateInput ? els.plateInput.value : '')).trim();
    if (!query) {
      showToast('차량번호 또는 차대번호(VIN)를 입력해 주세요');
      if (els.plateInput) els.plateInput.focus();
      return;
    }
    if (els.plateInput && els.plateInput.value !== query) els.plateInput.value = query;
    currentLookup = query;
    renderLookup(query);
    if (options.hist === false) return;
    const hs = window.history.state;
    if (hs && hs.fdp === HIST_KEY && hs.lookup) replaceHist();
    else pushHist();
  }

  function applyLookupToCalculator(v) {
    if (!v) return;
    const lk = v.lookup || {};
    const auto = lk.auto || {};
    state.margin.purchase = auto.purchase != null ? String(auto.purchase) : '';
    state.margin.sale = auto.sale != null ? String(auto.sale) : '';
    const ws = warrantyInfo(v).state;
    state.warrantyStatus = ['extended', 'basic', 'check', 'void'].includes(ws) ? ws : 'check';
    syncMarginInputs();
    updateMargin();
    saveState();
    showToast(`${v.plate} · 매입가·예상 판매가·보증 상태를 계산기에 채웠어요`);
    if (els.marginForm && els.marginForm.scrollIntoView) {
      els.marginForm.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function serviceKindOf(type, longRepair) {
    if (type === 'accident') return 'accident';
    if (type === 'breakdown') return longRepair ? 'longRepair' : 'breakdown';
    return 'consumable';
  }

  function serviceTypeText() {
    const type = els.svType.value;
    if (type === 'accident') return '사고';
    if (type === 'consumable') return '소모품';
    return els.svLong.checked ? '고장 · 보증 장기수리' : '고장';
  }

  function serviceWhenText() {
    const raw = String(els.svWhen.value || '');
    return raw ? raw.replace('T', ' ') : '일시 미정';
  }

  function loanerGateResult() {
    const kind = serviceKindOf(els.svType.value, els.svLong.checked);
    const warranty = els.svWarranty.value;
    const used = Math.max(0, Math.min(3, Number(els.svUsed.value) || 0));
    const rawDays = Number(els.svDays.value);
    const days = Number.isFinite(rawDays) ? Math.round(rawDays) : 0;

    const wOk = warranty === 'extended' || warranty === 'basic';
    const wDetail = GATE_WARRANTY_LABEL[warranty] || GATE_WARRANTY_LABEL.check;

    const kOk = kind === 'accident' || kind === 'longRepair';
    const kDetail = kOk ? SERVICE_KINDS[kind] : `${SERVICE_KINDS[kind]} · 대상 아님`;

    const uOk = used <= 2;
    const uDetail = uOk ? `${used}회 사용 · 연 3회 중` : '3회 소진 · 올해 한도 초과';

    const dOk = days >= 1 && days <= 5;
    const dWarn = days > 5;
    const dDetail = days < 1 ? '1일 이상 입력' : (dOk ? `${days}일 · 최대 5일` : `${days}일 · 최대 5일 초과 경고`);

    const checks = [
      { key: 'warranty', state: wOk ? 'ok' : 'bad', label: '보증 상태', detail: wDetail },
      { key: 'kind', state: kOk ? 'ok' : 'bad', label: '수리 유형', detail: kDetail },
      { key: 'used', state: uOk ? 'ok' : 'bad', label: '올해 사용 횟수', detail: uDetail },
      { key: 'days', state: dOk ? 'ok' : (dWarn ? 'warn' : 'bad'), label: '요청 기간', detail: dDetail }
    ];

    const reasons = [];
    if (!wOk) reasons.push(warranty === 'void' ? '중간 해지·환불 (보증 불가)' : warranty === 'expired' ? '보증 만료' : '보증 상태 확인 필요');
    if (!kOk) reasons.push(`${SERVICE_KINDS[kind]} · 대상 아님`);
    if (!uOk) reasons.push('올해 한도 초과 (3회 소진)');
    if (!dOk) reasons.push(days < 1 ? '요청 기간 1일 이상' : `최대 5일 초과 (${days}일)`);

    const eligible = wOk && kOk && uOk && dOk;
    return { checks, eligible, reasons, kind, warranty, used, days };
  }

  function evaluateLoanerGate() {
    if (!els.loanerChecks || !els.loanerBanner) return null;
    const r = loanerGateResult();
    els.loanerChecks.innerHTML = r.checks.map((c) => `
      <li class="gate-item ${c.state}" data-gate="${c.key}" data-state="${c.state}">
        <span class="gate-mark" aria-hidden="true">${c.state === 'ok' ? '✓' : c.state === 'warn' ? '⚠' : '⛔'}</span>
        <span class="gate-k">${escapeHtml(c.label)}</span>
        <span class="gate-v">${escapeHtml(c.detail)}</span>
      </li>`).join('');
    els.loanerBanner.dataset.tone = r.eligible ? 'ok' : 'bad';
    els.loanerBanner.innerHTML = r.eligible
      ? '<strong>✓ 대차 요청 가능</strong><span>4조건 모두 충족 — 대차 요청 문자를 복사할 수 있어요.</span>'
      : `<strong>⛔ 대차 불가</strong><span>${escapeHtml(r.reasons.join(' · '))}</span>`;
    els.svLoanerCopy.disabled = !r.eligible;
    return r;
  }

  function syncLoanerUI() {
    const on = !!els.svLoaner.checked;
    els.loanerGate.hidden = !on;
    if (on) evaluateLoanerGate();
    else els.svLoanerCopy.disabled = true;
  }

  function syncServiceTypeUI() {
    const type = els.svType.value;
    const isBreakdown = type === 'breakdown';
    els.svLongWrap.hidden = !isBreakdown;
    if (!isBreakdown) els.svLong.checked = false;
    if (type === 'accident' || (isBreakdown && els.svLong.checked)) els.svLoaner.checked = true;
    else els.svLoaner.checked = false;
    syncLoanerUI();
  }

  function buildServiceText() {
    const loanerOn = !!els.svLoaner.checked;
    const wLabel = GATE_WARRANTY_LABEL[els.svWarranty.value] || GATE_WARRANTY_LABEL.check;
    const lines = [
      '[인천 BPS] 센터 예약 · 대차 요청 정리',
      `· 차량번호: ${els.svPlate.value.trim() || '(미입력)'}`,
      `· 유형: ${serviceTypeText()}`,
      `· 희망 일시: ${serviceWhenText()}`,
      `· 증상/메모: ${els.svMemo.value.trim() || '-'}`,
      `· 보증 상태: ${wLabel}`
    ];
    if (loanerOn) {
      const r = loanerGateResult();
      lines.push(r.eligible
        ? `· 대차(렌트카) 요청: 함께 요청 · ${r.days}일 · 올해 ${r.used}회 사용 · 적격`
        : `· 대차(렌트카) 요청: 함께 요청 · ⛔ 대차 불가 (${r.reasons.join(' · ')})`);
    } else {
      lines.push('· 대차(렌트카) 요청: 없음');
    }
    lines.push('※ 실제 접수는 회사 전산·센터에서 진행됩니다.');
    return lines.join('\n');
  }

  function buildLoanerText(r) {
    const wLabel = GATE_WARRANTY_LABEL[els.svWarranty.value] || GATE_WARRANTY_LABEL.check;
    return [
      '[인천 BPS] 대차(렌트카) 요청',
      `· 차량번호: ${els.svPlate.value.trim() || '(미입력)'}`,
      `· 수리 유형: ${SERVICE_KINDS[r.kind]}`,
      `· 보증 상태: ${wLabel}`,
      `· 요청 기간: ${r.days}일 (1회 최대 5일 · 연 3회)`,
      `· 올해 사용: ${r.used}회 / 3회`,
      `· 희망 일시: ${serviceWhenText()}`,
      `· 증상/메모: ${els.svMemo.value.trim() || '-'}`,
      '※ BPS 보증 대차 1회 최대 5일 · 연 3회 (입사 후 사내 규정·약관 최종 확인)'
    ].join('\n');
  }

  function renderServiceQueue() {
    if (!els.svQueueList) return;
    const q = Array.isArray(state.serviceQueue) ? state.serviceQueue : [];
    els.svQueueList.hidden = q.length === 0;
    if (!q.length) { els.svQueueList.innerHTML = ''; return; }
    els.svQueueList.innerHTML = `
      <div class="sv-queue-head">
        <strong>접수 대기 ${q.length}건 <em>(시연 · 실제 접수 아님)</em></strong>
        <button class="sv-queue-clear" id="svQueueClear" type="button">비우기</button>
      </div>
      <ul class="sv-queue-items">
        ${q.map((it) => `
          <li class="sv-queue-item">
            <strong>${escapeHtml(it.plate || '차량번호 없음')} · ${escapeHtml(it.kindLabel || '')}</strong>
            <span>${escapeHtml(it.whenText || '일시 미정')}${it.loaner ? ' · 대차 요청' : ''} · ${escapeHtml(it.status || '접수 대기(시연)')}</span>
          </li>`).join('')}
      </ul>`;
  }

  function setModal(modal) {
    const next = (modal === 'service' || modal === 'warranty' || modal === 'sns' || modal === 'crm' || modal === 'stock') ? modal : null;
    currentModal = next;
    if (els.serviceModal) els.serviceModal.hidden = next !== 'service';
    if (els.warrantyModal) els.warrantyModal.hidden = next !== 'warranty';
    if (els.snsModal) els.snsModal.hidden = next !== 'sns';
    if (els.crmModal) els.crmModal.hidden = next !== 'crm';
    if (els.stockModal) els.stockModal.hidden = next !== 'stock';
    document.body.classList.toggle('no-scroll', !!next);
    if (next === 'service') {
      renderServiceQueue();
      syncServiceTypeUI();
    }
    if (next === 'warranty') renderWarrantyModal();
    if (next === 'sns') renderSnsModal();
    if (next === 'crm') renderCrm();
    if (next === 'stock') renderStockSheet();
  }

  function openServiceModal() {
    if (currentModal === 'service') return;
    withoutHist(() => setModal('service'));
    pushHist();
  }

  function closeServiceModal() {
    const hs = window.history.state;
    if (hs && hs.fdp === HIST_KEY && hs.modal === 'service') {
      window.history.back();
      return;
    }
    withoutHist(() => setModal(null));
    replaceHist();
  }

  /* ───────── 유료 보증연장 안내 모달 ───────── */
  function warrantyTierFor(v) {
    const key = WARRANTY_TIER_OF[v && v.id];
    return WARRANTY_EXT_TIERS.find((t) => t.key === key) || WARRANTY_EXT_TIERS[1];
  }

  function renderWarrantyModal() {
    if (!els.warrantyBody) return;
    const v = findVehicle(currentWarrantyId);
    if (!v) { els.warrantyBody.innerHTML = ''; return; }
    const w = warrantyInfo(v);
    const wUntil = w.until && (w.state === 'extended' || w.state === 'basic') ? `보증 만료 ${w.until.replace(/-/g, '.')}` : w.note;
    const tier = warrantyTierFor(v);
    const tierRows = WARRANTY_EXT_TIERS.map((t) => `
      <tr class="${t.key === tier.key ? 'current' : ''}" data-tier="${t.key}">
        <th scope="row">${escapeHtml(t.label)}${t.key === tier.key ? ' <em>내 차량</em>' : ''}</th>
        <td>${escapeHtml(t.y1)}</td>
        <td>${escapeHtml(t.y2)}</td>
      </tr>`).join('');
    const stateNote = w.state === 'void'
      ? '<p class="wm-warn">⛔ 중간 해지·환불 이력이 있어 보증연장 재가입이 제한될 수 있어요. 보증사에 확인하세요.</p>'
      : (w.state === 'check' ? '<p class="wm-warn wm-warn-check">⚠ 최초 신차 구매 시 보증연장 가입·환불 이력을 먼저 확인하세요.</p>' : '');
    els.warrantyBody.innerHTML = `
      <div class="wm-car">
        <div class="wm-car-id">
          <strong class="wm-car-name">${escapeHtml(v.name)}</strong>
          <span class="wm-car-meta">${v.year}년식 · ${escapeHtml(v.mileage)} · ${escapeHtml(v.plate)}</span>
        </div>
        <div class="warranty-row">
          <span class="warranty-badge ${w.tone}" data-warranty="${w.tone}">${escapeHtml(w.text)}</span>
          ${wUntil ? `<span class="warranty-until">${escapeHtml(wUntil)}</span>` : ''}
        </div>
      </div>
      ${stateNote}
      <div class="wm-official">
        <strong>공식 요금표 연동 예정 (예시)</strong>
        <span>입사 후 사내 전산·보증사 공식 요금표가 자동 연동됩니다. 아래 금액은 자리만 보여 주는 예시예요.</span>
      </div>
      <div class="wm-block">
        <div class="lookup-sec-title">차종별 보증연장 요금 <em>1년 / 2년 비교 · 예시</em></div>
        <table class="wm-table">
          <thead><tr><th scope="col">차종</th><th scope="col">1년</th><th scope="col">2년</th></tr></thead>
          <tbody>${tierRows}</tbody>
        </table>
        <p class="wm-fine">실제 요금은 차량 연식·주행거리·보증 개시일·가입 시점에 따라 달라집니다.</p>
      </div>
      <div class="wm-block">
        <div class="lookup-sec-title">보증 범위 요약</div>
        <ul class="wm-range">
          <li class="in"><span>보장</span><p>엔진·변속기(미션)·구동계와 주요 전장부품(ECU·전자제어) 등 — 공식 약관 기준</p></li>
          <li class="out"><span>제외</span><p>타이어·브레이크 패드·오일·필터 등 소모품, 사고·침수·화재·개조 차량</p></li>
          <li class="out"><span>확인</span><p>보증 기간 내 정비 이력 누락, 순정 외 부품 사용, 최초 보증연장 가입·중간 환불 이력</p></li>
        </ul>
      </div>
      <div class="modal-actions">
        <button class="ghost-btn sv-btn" id="warrantyCopyBtn" type="button">
          <svg class="ico" aria-hidden="true"><use href="#i-copy"></use></svg>
          고객 안내 문구 복사
        </button>
        <button class="primary-btn sv-btn" id="warrantyCertBtn" type="button">
          <svg class="ico" aria-hidden="true"><use href="#i-printer"></use></svg>
          보증서 출력 (입사 후 공식 연동)
        </button>
      </div>
      <p class="modal-fine">※ 실제 보증연장 가입·보증서 발급은 회사 전산·보증사 공식 절차로 진행됩니다. 이 화면은 고객 상담용 안내입니다.</p>
    `;
  }

  function buildWarrantyText(v) {
    const w = warrantyInfo(v);
    const tier = warrantyTierFor(v);
    const wUntil = w.until && (w.state === 'extended' || w.state === 'basic') ? ` (보증 만료 ${w.until.replace(/-/g, '.')})` : '';
    return [
      `[인천 BPS] 유료 보증연장 안내 · ${v.name} (${v.plate})`,
      `· 현재 보증 상태: ${w.text}${wUntil}`,
      `· 보증연장 요금 (예시 · 공식 요금표 연동 예정): 1년 ${tier.y1.replace('예: ', '')} / 2년 ${tier.y2.replace('예: ', '')}`,
      '· 보증 범위: 엔진·변속기(미션)·구동계·주요 전장부품 등 (공식 약관 기준)',
      '· 제외: 타이어·브레이크 패드·오일·필터 등 소모품, 사고·침수·화재·개조 차량 등',
      '· 실제 요금·보증 범위는 차량 상태와 보증사 공식 요금표·약관으로 확정됩니다.'
    ].join('\n');
  }

  function openWarrantyModal(vehicleId) {
    const v = findVehicle(vehicleId);
    if (!v) return;
    if (currentModal === 'warranty' && currentWarrantyId === vehicleId) return;
    currentWarrantyId = vehicleId;
    withoutHist(() => setModal('warranty'));
    pushHist();
  }

  function closeWarrantyModal() {
    const hs = window.history.state;
    if (hs && hs.fdp === HIST_KEY && hs.modal === 'warranty') {
      window.history.back();
      return;
    }
    currentWarrantyId = null;
    withoutHist(() => setModal(null));
    replaceHist();
  }

  /* ───────── 내 블로그 · SNS 링크 등록 모달 ───────── */
  const SNS_LINK_KEYS = ['naver', 'instagram', 'youtube'];

  function snsCount() {
    const s = state.sns || {};
    return SNS_LINK_KEYS.filter((key) => String(s[key] || '').trim() !== '').length;
  }

  function renderSnsBadge() {
    const n = snsCount();
    if (els.snsRegBadge) {
      els.snsRegBadge.hidden = n === 0;
      els.snsRegBadge.textContent = `등록됨 (${n}/3)`;
    }
    if (els.snsTile) els.snsTile.classList.toggle('has-reg', n > 0);
  }

  function renderSnsModal() {
    if (els.snsNaver) els.snsNaver.value = state.sns.naver || '';
    if (els.snsInsta) els.snsInsta.value = state.sns.instagram || '';
    if (els.snsYoutube) els.snsYoutube.value = state.sns.youtube || '';
  }

  function openSnsModal() {
    if (currentModal === 'sns') return;
    withoutHist(() => setModal('sns'));
    pushHist();
  }

  function closeSnsModal() {
    const hs = window.history.state;
    if (hs && hs.fdp === HIST_KEY && hs.modal === 'sns') {
      window.history.back();
      return;
    }
    withoutHist(() => setModal(null));
    replaceHist();
  }

  function saveSnsLinks() {
    const clean = (value) => {
      let t = String(value || '').trim().slice(0, 300);
      if (t && !/^https?:\/\//i.test(t)) t = `https://${t}`;
      return t;
    };
    state.sns = {
      naver: clean(els.snsNaver ? els.snsNaver.value : ''),
      instagram: clean(els.snsInsta ? els.snsInsta.value : ''),
      youtube: clean(els.snsYoutube ? els.snsYoutube.value : '')
    };
    saveState();
    renderSnsBadge();
    const n = snsCount();
    showToast(n ? `링크를 저장했어요 · 등록됨 (${n}/3)` : '저장했어요 · 등록된 링크 없음 (0/3)');
    closeSnsModal();
  }

  /* ───────── 내 고객 (CRM) 5단계 ───────── */
  function crmStageMeta(key) {
    return CRM_STAGES.find((s) => s.key === key) || CRM_STAGES[0];
  }

  function crmCounts() {
    const counts = {};
    CRM_STAGES.forEach((s) => { counts[s.key] = 0; });
    (state.crmCustomers || []).forEach((c) => {
      if (counts[c.stage] != null) counts[c.stage] += 1;
    });
    return counts;
  }

  function renderCrmBadge() {
    if (els.crmTotalBadge) els.crmTotalBadge.textContent = `${(state.crmCustomers || []).length}명`;
  }

  function renderCrmChips() {
    if (!els.crmStageChips) return;
    const counts = crmCounts();
    els.crmStageChips.innerHTML = CRM_STAGES.map((s) => `
      <button class="crm-chip ${s.key}" type="button" data-crm-filter="${s.key}" aria-pressed="${crmFilter === s.key ? 'true' : 'false'}">${escapeHtml(s.label)}<span class="crm-chip-count">${counts[s.key]}</span></button>`).join('');
  }

  function crmMemoLabel(c) {
    return c.stage === 'lost' ? '해약·이탈 사유' : '메모';
  }

  function crmCardEditHtml(c) {
    const id = escapeHtml(c.id);
    const chanceOpts = ['high', 'mid', 'low'].map((k) => `<option value="${k}"${c.chance === k ? ' selected' : ''}>${CRM_CHANCE_LABEL[k]}</option>`).join('');
    return `
        <form class="crm-card crm-card-edit" data-crm-edit-form="${id}" data-crm-stage="${escapeHtml(c.stage)}" novalidate>
          <div class="crm-edit-head">
            <strong>고객 정보 수정${c.sample ? ' <span class="crm-sample">샘플</span>' : ''}</strong>
            <span class="crm-edit-sub">이 기기에 저장</span>
          </div>
          <div class="field-grid crm-fields">
            <label class="field">
              <span>이름</span>
              <input type="text" data-crm-edit-field="name" maxlength="30" value="${escapeHtml(c.name)}" placeholder="예: 김민준" autocomplete="off" enterkeyhint="next">
            </label>
            <label class="field">
              <span>전화번호</span>
              <input type="tel" inputmode="tel" data-crm-edit-field="phone" maxlength="20" value="${escapeHtml(c.phone || '')}" placeholder="예: 010-0000-0000" autocomplete="off">
            </label>
            <label class="field full">
              <span>관심 차종</span>
              <input type="text" data-crm-edit-field="model" maxlength="60" value="${escapeHtml(c.model || '')}" placeholder="예: BMW 520i M 스포츠" autocomplete="off">
            </label>
            <label class="field">
              <span>가능성</span>
              <select data-crm-edit-field="chance">${chanceOpts}</select>
            </label>
            <label class="field crm-edit-date">
              <span>최근 연락일</span>
              <input type="date" data-crm-edit-field="lastContact" value="${escapeHtml(c.lastContact || '')}">
            </label>
            <label class="field full">
              <span>메모 · 해약·이탈 사유</span>
              <textarea data-crm-edit-field="memo" rows="2" maxlength="300" placeholder="예: 주말 시승 예약 · 해약 시 사유">${escapeHtml(c.memo || '')}</textarea>
            </label>
          </div>
          <div class="crm-form-actions">
            <button class="ghost-btn" type="button" data-crm-edit-cancel="${id}">취소</button>
            <button class="primary-btn" type="submit">저장</button>
          </div>
        </form>`;
  }

  function crmCardHtml(c) {
    const meta = crmStageMeta(c.stage);
    const chanceLabel = CRM_CHANCE_LABEL[c.chance] || '중';
    const id = escapeHtml(c.id);
    const label = crmMemoLabel(c);
    const memoClass = c.stage === 'lost' ? ' reason' : '';
    let memoHtml;
    if (crmEditingMemoId === c.id) {
      memoHtml = `
          <div class="crm-memo-edit${memoClass}" data-crm-memo-editor="${id}">
            <label class="crm-memo-edit-label" for="crmMemoInline-${id}">${label}<em>✎ 메모 수정 중</em></label>
            <textarea class="crm-memo-input" id="crmMemoInline-${id}" data-crm-memo-input="${id}" rows="2" maxlength="300" placeholder="메모를 입력하세요 (예: 주말 시승 예약 · 배우자와 재방문)">${escapeHtml(c.memo || '')}</textarea>
            <div class="crm-memo-actions">
              <span class="crm-memo-tip">고친 뒤 저장을 눌러 주세요</span>
              <button class="crm-memo-cancel" type="button" data-crm-memo-cancel="${id}">취소</button>
              <button class="crm-memo-save" type="button" data-crm-memo-save="${id}">저장</button>
            </div>
          </div>`;
    } else {
      const saved = crmMemoFlashId === c.id;
      memoHtml = `
          <button class="crm-memo crm-memo-tap${memoClass}${c.memo ? '' : ' is-empty'}${saved ? ' is-saved' : ''}" type="button" data-crm-memo-edit="${id}" aria-label="${escapeHtml(c.name)} ${label} 수정">
            <span class="crm-memo-head">${label}<em class="crm-memo-hint">${saved ? '저장됨 ✓' : '✎ 메모 수정'}</em></span>
            <span class="crm-memo-text">${c.memo ? escapeHtml(c.memo) : '탭해서 메모를 입력하세요'}</span>
          </button>`;
    }
    return `
        <article class="crm-card" data-crm-id="${id}" data-crm-stage="${escapeHtml(c.stage)}">
          <div class="crm-card-top">
            <div class="crm-id">
              <strong class="crm-name">${escapeHtml(c.name)}${c.sample ? ' <span class="crm-sample">샘플</span>' : ''}</strong>
              <span class="crm-phone">${escapeHtml(c.phone || '연락처 미입력')}</span>
            </div>
            <span class="crm-stage-badge ${escapeHtml(c.stage)}">${escapeHtml(meta.label)}</span>
          </div>
          <dl class="crm-meta">
            <div><dt>관심 차종</dt><dd>${escapeHtml(c.model || '미정')}</dd></div>
            <div><dt>가능성</dt><dd><span class="crm-chance ${escapeHtml(c.chance)}">${escapeHtml(chanceLabel)}</span></dd></div>
            <div><dt>최근 연락</dt><dd>${escapeHtml(c.lastContact || '—')}</dd></div>
          </dl>
          ${memoHtml}
          <div class="crm-card-foot">
            <label class="crm-stage-edit">
              <span>단계 변경</span>
              <select data-crm-stage-set="${id}" aria-label="${escapeHtml(c.name)} 단계 변경">
                ${CRM_STAGES.map((s) => `<option value="${s.key}"${s.key === c.stage ? ' selected' : ''}>${escapeHtml(s.label)}</option>`).join('')}
              </select>
            </label>
            <div class="crm-card-actions">
              <button class="crm-edit-btn" type="button" data-crm-edit="${id}" aria-label="${escapeHtml(c.name)} 정보 수정">✎ 수정</button>
              <button class="crm-del" type="button" data-crm-del="${id}" aria-label="${escapeHtml(c.name)} 삭제">삭제</button>
            </div>
          </div>
        </article>`;
  }

  function renderCrmList() {
    if (!els.crmList) return;
    const all = state.crmCustomers || [];
    const shown = crmFilter === 'all' ? all.slice() : all.filter((c) => c.stage === crmFilter);
    if (els.crmListTitle) els.crmListTitle.textContent = crmFilter === 'all' ? '전체 고객' : `${crmStageMeta(crmFilter).label} 고객`;
    if (els.crmListCount) els.crmListCount.textContent = `${shown.length}명`;
    if (!shown.length) {
      els.crmList.innerHTML = '<div class="crm-empty">이 단계의 고객이 없습니다. + 고객 추가로 등록해 보세요.</div>';
      return;
    }
    els.crmList.innerHTML = shown.map((c) => c.id === crmEditId ? crmCardEditHtml(c) : crmCardHtml(c)).join('');
  }

  function flashCrmMemoSaved(id) {
    crmMemoFlashId = id;
    if (crmMemoFlashTimer) window.clearTimeout(crmMemoFlashTimer);
    crmMemoFlashTimer = window.setTimeout(() => {
      crmMemoFlashTimer = null;
      if (crmMemoFlashId === id) {
        crmMemoFlashId = null;
        renderCrmList();
      }
    }, 1900);
  }

  function startCrmMemoEdit(id) {
    const c = (state.crmCustomers || []).find((it) => it.id === id);
    if (!c) return;
    crmEditId = null;
    crmMemoFlashId = null;
    if (crmMemoFlashTimer) { window.clearTimeout(crmMemoFlashTimer); crmMemoFlashTimer = null; }
    crmEditingMemoId = id;
    renderCrmList();
    const ta = els.crmList ? els.crmList.querySelector('[data-crm-memo-input]') : null;
    if (ta) {
      try {
        ta.focus({ preventScroll: true });
        ta.setSelectionRange(ta.value.length, ta.value.length);
      } catch (e) { /* noop */ }
      try { ta.scrollIntoView({ block: 'nearest' }); } catch (e) { /* noop */ }
    }
  }

  function cancelCrmMemoEdit() {
    if (crmEditingMemoId == null) return;
    crmEditingMemoId = null;
    renderCrmList();
  }

  function saveCrmMemoInline(id) {
    const c = (state.crmCustomers || []).find((it) => it.id === id);
    const ta = els.crmList ? els.crmList.querySelector('[data-crm-memo-input]') : null;
    crmEditingMemoId = null;
    if (!c || !ta) { renderCrmList(); return; }
    const next = String(ta.value || '').replace(/\r/g, '').trim().slice(0, 300);
    if (next !== (c.memo || '')) {
      c.memo = next;
      saveState();
    }
    flashCrmMemoSaved(id);
    renderCrmList();
  }

  function startCrmEdit(id) {
    const c = (state.crmCustomers || []).find((it) => it.id === id);
    if (!c) return;
    crmEditingMemoId = null;
    crmMemoFlashId = null;
    if (crmMemoFlashTimer) { window.clearTimeout(crmMemoFlashTimer); crmMemoFlashTimer = null; }
    crmFormOpen = false;
    crmEditId = id;
    renderCrm();
    const form = els.crmList ? els.crmList.querySelector('[data-crm-edit-form]') : null;
    if (form) { try { form.scrollIntoView({ block: 'nearest' }); } catch (e) { /* noop */ } }
  }

  function saveCrmEdit(id) {
    const c = (state.crmCustomers || []).find((it) => it.id === id);
    const form = els.crmList ? els.crmList.querySelector('[data-crm-edit-form]') : null;
    if (!c || !form) { crmEditId = null; renderCrmList(); return; }
    const fieldVal = (k) => { const el = form.querySelector(`[data-crm-edit-field="${k}"]`); return el ? el.value : ''; };
    const name = String(fieldVal('name') || '').trim().slice(0, 30);
    if (!name) {
      showToast('고객 이름을 입력해 주세요');
      const nameEl = form.querySelector('[data-crm-edit-field="name"]');
      if (nameEl) nameEl.focus();
      return;
    }
    const updated = cleanCrmCustomer({
      ...c,
      name,
      phone: fieldVal('phone'),
      model: fieldVal('model'),
      chance: fieldVal('chance'),
      lastContact: fieldVal('lastContact'),
      memo: String(fieldVal('memo') || '').replace(/\r/g, '')
    });
    if (!updated) return;
    state.crmCustomers = (state.crmCustomers || []).map((it) => (it.id === id ? updated : it));
    saveState();
    crmEditId = null;
    renderCrm();
    showToast(`${updated.name} 고객 정보를 수정했어요`);
  }

  function renderCrm() {
    renderCrmBadge();
    renderCrmChips();
    renderCrmList();
    if (els.crmForm) els.crmForm.hidden = !crmFormOpen;
    if (els.crmAddToggle) els.crmAddToggle.setAttribute('aria-expanded', crmFormOpen ? 'true' : 'false');
  }

  function openCrmModal() {
    if (currentModal === 'crm') return;
    crmFormOpen = false;
    crmEditingMemoId = null;
    crmEditId = null;
    crmMemoFlashId = null;
    if (crmMemoFlashTimer) { window.clearTimeout(crmMemoFlashTimer); crmMemoFlashTimer = null; }
    withoutHist(() => setModal('crm'));
    pushHist();
  }

  function closeCrmModal() {
    const hs = window.history.state;
    if (hs && hs.fdp === HIST_KEY && hs.modal === 'crm') {
      window.history.back();
      return;
    }
    crmFormOpen = false;
    crmEditingMemoId = null;
    crmEditId = null;
    withoutHist(() => setModal(null));
    replaceHist();
  }

  function setCrmFormOpen(open) {
    crmFormOpen = !!open;
    if (crmFormOpen) {
      crmEditingMemoId = null;
      crmEditId = null;
      renderCrmList();
    }
    if (els.crmForm) els.crmForm.hidden = !crmFormOpen;
    if (els.crmAddToggle) els.crmAddToggle.setAttribute('aria-expanded', crmFormOpen ? 'true' : 'false');
    if (crmFormOpen) {
      if (els.crmName) els.crmName.value = '';
      if (els.crmPhone) els.crmPhone.value = '';
      if (els.crmModel) els.crmModel.value = '';
      if (els.crmChance) els.crmChance.value = 'mid';
      if (els.crmStage) els.crmStage.value = crmFilter !== 'all' ? crmFilter : 'prospect';
      if (els.crmLastContact) els.crmLastContact.value = kstTodayYmd();
      if (els.crmMemo) els.crmMemo.value = '';
      if (els.crmName) els.crmName.focus();
    }
  }

  function addCrmCustomerFromForm() {
    const name = String(els.crmName ? els.crmName.value : '').trim().slice(0, 30);
    if (!name) {
      showToast('고객 이름을 입력해 주세요');
      if (els.crmName) els.crmName.focus();
      return;
    }
    const item = cleanCrmCustomer({
      id: 'crm-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
      name,
      phone: els.crmPhone ? els.crmPhone.value : '',
      model: els.crmModel ? els.crmModel.value : '',
      chance: els.crmChance ? els.crmChance.value : 'mid',
      lastContact: els.crmLastContact ? els.crmLastContact.value : '',
      stage: els.crmStage ? els.crmStage.value : 'prospect',
      memo: els.crmMemo ? els.crmMemo.value : '',
      sample: false
    });
    if (!item) return;
    state.crmCustomers = [item, ...(Array.isArray(state.crmCustomers) ? state.crmCustomers : [])].slice(0, 200);
    saveState();
    crmFormOpen = false;
    renderCrm();
    showToast(`${item.name} 고객을 ${crmStageMeta(item.stage).label} 단계에 추가했어요`);
  }

  function updateCrmStage(id, stage) {
    const c = (state.crmCustomers || []).find((it) => it.id === id);
    if (!c || !CRM_STAGES.some((s) => s.key === stage)) return;
    c.stage = stage;
    saveState();
    renderCrm();
    showToast(`${c.name} → ${crmStageMeta(stage).label}`);
  }

  function deleteCrmCustomer(id) {
    const c = (state.crmCustomers || []).find((it) => it.id === id);
    if (c) {
      const signedIn = !!(window.BpsCloud && window.BpsCloud.isSignedIn && window.BpsCloud.isSignedIn());
      const lines = [
        `고객 "${c.name}${c.phone ? ` (${c.phone})` : ''}"을(를) 삭제할까요?`,
        '',
        '삭제하면 되돌릴 수 없어요 — 최근에 지운 항목도 복구할 수 없습니다.'
      ];
      if (signedIn && !c.sample) lines.push('클라우드에 로그인되어 있어 다른 기기에서도 함께 삭제돼요.');
      if (typeof window.confirm === 'function' && !window.confirm(lines.join('\n'))) return;
    }
    if (c && !c.sample && window.BpsCloud && typeof window.BpsCloud.queueDelete === 'function') {
      try { window.BpsCloud.queueDelete('customers', id); } catch (err) { /* noop */ }
    }
    state.crmCustomers = (state.crmCustomers || []).filter((it) => it.id !== id);
    if (crmEditingMemoId === id) crmEditingMemoId = null;
    if (crmEditId === id) crmEditId = null;
    saveState();
    renderCrm();
    showToast(c ? `${c.name} 고객을 삭제했어요` : '고객을 삭제했어요');
  }

  function buildCrmPipelineText() {
    const list = Array.isArray(state.crmCustomers) ? state.crmCustomers : [];
    const counts = crmCounts();
    const lines = [];
    lines.push(`[인천 BPS] 내 고객 파이프라인 (${getToday()} 기준)`);
    lines.push(CRM_STAGES.map((s) => `${s.label} ${counts[s.key]}명`).join(' · '));
    CRM_STAGES.forEach((s) => {
      const group = list.filter((c) => c.stage === s.key);
      lines.push('');
      lines.push(`■ ${s.label} (${group.length}명)`);
      if (!group.length) { lines.push('- 없음'); return; }
      group.forEach((c) => {
        lines.push(`· ${c.name}${c.phone ? ` (${c.phone})` : ''}${c.model ? ` · ${c.model}` : ''} · 가능성 ${CRM_CHANCE_LABEL[c.chance] || '중'}${c.lastContact ? ` · 최근 연락 ${c.lastContact}` : ''}`);
        if (c.memo) lines.push(`  ${s.key === 'lost' ? '사유' : '메모'}: ${c.memo}`);
      });
    });
    lines.push('');
    lines.push('※ 내 기기에 저장된 간이 CRM · 입사 후 공통 시트 연동 예정');
    return lines.join('\n');
  }

  /* ───────── 간이 견적서 · 고객 이름/연락처 · 견적 저장/불러오기 ───────── */
  function formatSavedAt(iso) {
    const d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) return getToday();
    try {
      const parts = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
      const map = {};
      parts.forEach((p) => { map[p.type] = p.value; });
      return `${map.year}.${map.month}.${map.day}`;
    } catch (e) { return getToday(); }
  }

  function renderSavedQuotes() {
    if (!els.savedQuoteList) return;
    const arr = Array.isArray(state.savedQuotes) ? state.savedQuotes : [];
    if (els.savedQuoteCount) els.savedQuoteCount.textContent = String(arr.length);
    if (!arr.length) {
      els.savedQuoteList.innerHTML = '<p class="sq-empty">저장된 견적이 없습니다. 고객 이름을 넣고 ‘견적 저장’을 눌러 보세요.</p>';
      return;
    }
    els.savedQuoteList.innerHTML = arr.map((it) => {
      const modeLabel = (MODES.find((m) => m.id === it.mode) || MODES[0]).label;
      const amount = it.mode === 'cash' ? `총 ${formatWon(it.monthly)}` : `월 ${formatWon(it.monthly)}`;
      const termTxt = it.mode === 'cash' ? '일시 납부' : `${it.term}개월`;
      return `
        <div class="saved-quote" data-quote-id="${escapeHtml(it.id)}">
          <button class="sq-load" type="button" data-sq-load="${escapeHtml(it.id)}">
            <span class="sq-line1"><strong class="sq-name">${escapeHtml(it.customerName)}</strong><span class="sq-phone">${escapeHtml(it.customerPhone || '연락처 없음')}</span></span>
            <span class="sq-line2">${escapeHtml(it.vehicleLabel)} · ${escapeHtml(modeLabel)} ${escapeHtml(termTxt)} · ${escapeHtml(amount)}</span>
            <span class="sq-line3">${escapeHtml(formatSavedAt(it.savedAt))} 저장</span>
          </button>
          <button class="sq-del" type="button" data-sq-del="${escapeHtml(it.id)}" aria-label="${escapeHtml(it.customerName)} 견적 삭제">×</button>
        </div>`;
    }).join('');
  }

  function setSavedQuotesOpen(open) {
    if (!els.savedQuoteList || !els.savedQuoteToggle) return;
    els.savedQuoteList.hidden = !open;
    els.savedQuoteToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function quoteSnapshot() {
    const q = calcQuote();
    const vehicle = getSelectedVehicle();
    const label = vehicle ? vehicle.name : (state.manualName.trim() || '직접 입력 차량');
    const isCash = q.mode.id === 'cash';
    return {
      id: 'sq-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
      savedAt: new Date().toISOString(),
      customerName: (state.customerName || '').trim().slice(0, 30),
      customerPhone: (state.customerPhone || '').trim().slice(0, 20),
      vehicleId: state.vehicleId,
      vehicleLabel: label,
      manualName: state.manualName.trim().slice(0, 80),
      priceMan: q.priceMan,
      year: state.year,
      region: q.region.name,
      mode: q.mode.id,
      depositMan: q.depositMan,
      term: q.months,
      residualPct: (q.hasResidual && state.residualPct !== null && state.residualPct !== undefined && state.residualPct !== '') ? state.residualPct : null,
      monthly: isCash ? q.totalCost : q.monthly,
      totalPeriod: q.totalPeriod,
      residual: q.residual,
      memo: (state.memo || '').trim().slice(0, 500)
    };
  }

  function saveQuote() {
    const name = String(els.custName ? els.custName.value : '').trim().slice(0, 30);
    if (!name) {
      showToast('고객 이름을 입력해 주세요');
      if (els.quoteCustAcc) els.quoteCustAcc.open = true;
      if (els.custName) els.custName.focus();
      return;
    }
    state.customerName = name;
    state.customerPhone = String(els.custPhone ? els.custPhone.value : '').trim().slice(0, 20);
    const snap = quoteSnapshot();
    const arr = Array.isArray(state.savedQuotes) ? state.savedQuotes.slice() : [];
    const idx = arr.findIndex((it) => it.customerName === snap.customerName && (it.customerPhone || '') === (snap.customerPhone || ''));
    if (idx >= 0) {
      snap.id = arr[idx].id;
      arr.splice(idx, 1);
    }
    arr.unshift(snap);
    state.savedQuotes = arr.slice(0, 30);
    saveState();
    refreshPrint();
    renderSavedQuotes();
    setSavedQuotesOpen(true);
    showToast(`견적을 저장했어요 · ${snap.customerName} 고객님 · ${snap.vehicleLabel}`);
  }

  function loadSavedQuote(id) {
    const it = (state.savedQuotes || []).find((q) => q.id === id);
    if (!it) return;
    state.vehicleId = (it.vehicleId === 'manual' || VEHICLES.some((v) => v.id === it.vehicleId)) ? it.vehicleId : 'manual';
    state.manualName = it.manualName || '';
    state.priceMan = it.priceMan;
    state.year = it.year;
    state.region = REGIONS.some((r) => r.name === it.region) ? it.region : '인천';
    state.mode = MODES.some((m) => m.id === it.mode) ? it.mode : 'lease';
    state.depositMan = it.depositMan;
    state.term = Math.min(TERM_MAX, Math.max(TERM_MIN, it.term || 48));
    state.residualPct = (it.residualPct === null || it.residualPct === undefined) ? null : it.residualPct;
    state.memo = it.memo || '';
    state.customerName = it.customerName;
    state.customerPhone = it.customerPhone || '';
    saveState();
    syncQuoteControls();
    updateQuoteOutputs();
    markSaved();
    showToast(`견적을 불러왔어요 · ${it.customerName} 고객님`);
    scrollTopSmooth();
  }

  function deleteSavedQuote(id) {
    const it = (state.savedQuotes || []).find((q) => q.id === id);
    if (it) {
      const signedIn = !!(window.BpsCloud && window.BpsCloud.isSignedIn && window.BpsCloud.isSignedIn());
      const lines = [
        `저장된 견적 "${it.customerName} · ${it.vehicleLabel}"을(를) 삭제할까요?`,
        '',
        '삭제하면 되돌릴 수 없어요 — 최근에 지운 항목도 복구할 수 없습니다.'
      ];
      if (signedIn) lines.push('클라우드에 로그인되어 있어 다른 기기에서도 함께 삭제돼요.');
      if (typeof window.confirm === 'function' && !window.confirm(lines.join('\n'))) return;
    }
    if (it && window.BpsCloud && typeof window.BpsCloud.queueDelete === 'function') {
      try { window.BpsCloud.queueDelete('quotes', id); } catch (err) { /* noop */ }
    }
    state.savedQuotes = (state.savedQuotes || []).filter((q) => q.id !== id);
    saveState();
    renderSavedQuotes();
    showToast('저장된 견적을 삭제했어요');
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
        const f = btn.dataset.filter || 'all';
        if (f === 'bmw' || f === 'mini') {
          if (inventoryFilter === f) {
            modelPanelBrand = modelPanelBrand === f ? null : f;
          } else {
            inventoryFilter = f;
            modelFilter = 'all';
            modelPanelBrand = f;
          }
        } else {
          inventoryFilter = f;
          modelFilter = 'all';
          modelPanelBrand = null;
        }
        syncInventoryFilterUI();
        renderInventory();
      });
    });

    if (els.modelPanel) {
      els.modelPanel.addEventListener('click', (event) => {
        const chip = event.target.closest('.mchip[data-model]');
        if (!chip) return;
        modelFilter = chip.dataset.model || 'all';
        renderModelPanel();
        renderInventory();
      });
    }

    els.stockTypeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        stockTypeFilter = btn.dataset.stockType || 'all';
        els.stockTypeBtns.forEach((other) => {
          other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
        });
        if (stockTypeFilter !== 'general') {
          fundTypeFilter = 'all';
          els.fundTypeBtns.forEach((other) => other.setAttribute('aria-pressed', other.dataset.fundType === 'all' ? 'true' : 'false'));
        }
        if (els.fundRow) els.fundRow.hidden = stockTypeFilter !== 'general';
        renderInventory();
      });
    });
    els.fundTypeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        fundTypeFilter = btn.dataset.fundType || 'all';
        els.fundTypeBtns.forEach((other) => {
          other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
        });
        renderInventory();
      });
    });

    if (els.inventoryReportBtn) {
      els.inventoryReportBtn.addEventListener('click', () => {
        copyToClipboard(buildWeeklyReport()).then((ok) => {
          showToast(ok ? '주간 재고 보고를 복사했어요' : '복사에 실패했어요 — 다시 시도해 주세요');
        });
      });
    }

    /* 홈의 내 재고 한눈에: 필터 · 카드 탭 → 광고 상세 시트 · 나머지 영역 → 01 판매 재고표 */
    if (els.myStockBar) {
      els.myStockBar.addEventListener('click', (event) => {
        const pill = event.target.closest('.ms-pill[data-ms-filter]');
        if (pill) {
          msFilter = pill.dataset.msFilter || 'all';
          renderMsList();
          return;
        }
        const card = event.target.closest('[data-stock-open]');
        if (card) {
          openStockSheet(card.dataset.stockOpen);
          return;
        }
        const inner = event.target.closest('button, a, input, select, textarea');
        if (inner && !inner.hasAttribute('data-open-inventory')) return;
        openInventoryView();
      });
    }

    /* ── 차량 · 광고 상세 시트 ── */
    if (els.stockClose) els.stockClose.addEventListener('click', closeStockSheet);
    if (els.stockModal) {
      els.stockModal.addEventListener('click', (event) => {
        if (event.target === els.stockModal) closeStockSheet();
      });
    }
    if (els.stockBody) {
      els.stockBody.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-stock-act]');
        if (!btn) return;
        const v = findVehicle(currentStockId);
        if (!v) return;
        const act = btn.dataset.stockAct;
        if (act === 'link-copy') {
          const p = adPlatformByKey(btn.dataset.ad);
          const txt = `${p.full} 광고 링크 · ${v.name} (${v.plate}) — 입사 후 실제 광고 링크 자동 연동 (현재 예시)`;
          copyToClipboard(txt).then((ok) => showToast(ok ? `${p.card || p.short} 광고 링크를 복사했어요` : '복사에 실패했어요 — 다시 시도해 주세요'));
        } else if (act === 'text-copy') {
          const p = adPlatformByKey(btn.dataset.ad);
          copyToClipboard(stockAdCopyText(v, p)).then((ok) => showToast(ok ? `${p.card || p.short} 등록 문구를 복사했어요` : '복사에 실패했어요 — 다시 시도해 주세요'));
        } else if (act === 'ad-check') {
          const p = adPlatformByKey(btn.dataset.ad);
          const key = `${v.id}:${p.key}`;
          if (adCheckMap[key]) delete adCheckMap[key]; else adCheckMap[key] = true;
          saveAdCheckMap();
          renderStockSheet();
          showToast(adCheckMap[key] ? `${p.card || p.short} 처리 확인 표시했어요 (내 기기 저장)` : `${p.card || p.short} 처리 확인을 해제했어요`);
        } else if (act === 'price-adjust') {
          stockPriceAdjust(v);
        }
      });
    }

    els.inventoryGrid.addEventListener('click', (event) => {
      const resetBtn = event.target.closest('[data-reset-inventory]');
      if (resetBtn) {
        resetInventoryFilters();
        return;
      }
      const expBtn = event.target.closest('[data-expand]');
      if (expBtn) {
        const card = expBtn.closest('[data-vehicle-id]');
        const vid = card ? card.dataset.vehicleId : '';
        const kind = expBtn.dataset.expand;
        const box = document.getElementById(`scd-${vid}-${kind}`);
        if (box) {
          const open = box.hidden;
          box.hidden = !open;
          expBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
        return;
      }
      const warrantyBtn = event.target.closest('[data-warranty-for]');
      if (warrantyBtn) {
        openWarrantyModal(warrantyBtn.dataset.warrantyFor);
        return;
      }
      const card = event.target.closest('[data-vehicle-id]');
      if (card) openQuoteForVehicle(card.dataset.vehicleId);
    });
    els.inventoryGrid.addEventListener('keydown', (event) => {
      const card = event.target.closest('.car-card[data-vehicle-id]');
      if (!card || event.target !== card) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openQuoteForVehicle(card.dataset.vehicleId);
      }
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
      setVehiclePicker(id === 'manual');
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

    /* 2027-01-01 · 취득세 기준 — 차종 · 취득일 (facts-2027.js F3) */
    if (els.acqKindChips) els.acqKindChips.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.acqKind = btn.dataset.acqKind || 'ice';
        updateQuoteOutputs();
        saveState();
        markSaved();
      });
    });
    if (els.acqDateInput) els.acqDateInput.addEventListener('change', () => {
      state.acqDate = /^\d{4}-\d{2}-\d{2}$/.test(els.acqDateInput.value) ? els.acqDateInput.value : '';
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

    /* ── 비교 견적 (최대 4안 · 20261230-bpspolish02 · 20261231-bpsfinal01 슬롯/결과바) ── */
    if (els.cmpAddBtn) els.cmpAddBtn.addEventListener('click', addCompareOption);
    if (els.quickAddBtn) els.quickAddBtn.addEventListener('click', addCompareOption);
    if (els.cmpPdfBtn) els.cmpPdfBtn.addEventListener('click', openA4Preview);
    if (els.cmpChips) {
      els.cmpChips.addEventListener('click', (event) => {
        const addSlot = event.target.closest('[data-cmp-add-slot]');
        if (addSlot) { addCompareOption(); return; }
        const goto = event.target.closest('[data-cmp-goto]');
        if (goto && els.cmpCard) {
          try { els.cmpCard.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' }); } catch (e) { /* noop */ }
        }
      });
    }
    if (els.cmpCard) {
      els.cmpCard.addEventListener('click', onCompareClick);
      els.cmpCard.addEventListener('input', onCompareInput);
      els.cmpCard.addEventListener('change', onCompareChange);
      els.cmpCard.addEventListener('focusout', onCompareFocusOut);
    }

    /* ── 차량 변경 피커 (슬림 카드 [차량 변경]) ── */
    if (els.vehiclePreview) {
      els.vehiclePreview.addEventListener('click', (event) => {
        if (event.target.closest('[data-pick-vehicle]')) setVehiclePicker(els.vehiclePicker ? els.vehiclePicker.hidden : false);
      });
    }
    if (els.vehiclePickerClose) els.vehiclePickerClose.addEventListener('click', () => setVehiclePicker(false));

    /* ── 잔존가치 % — 퀵칩 + 직접입력 (월 납입금·잔존금액·비교표 실시간 재계산) ── */
    els.residualPills.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.residualPct = Number(btn.dataset.residualPct);
        updateQuoteOutputs();
        saveState();
        markSaved();
      });
    });
    if (els.residualPctInput) {
      els.residualPctInput.addEventListener('input', () => {
        const raw = els.residualPctInput.value.replace(/[^0-9.]/g, '');
        if (raw === '') {
          state.residualPct = null;
          updateQuoteOutputs();
          saveState();
          markSaved();
          return;
        }
        const v = Number(raw);
        if (!Number.isFinite(v)) return;
        state.residualPct = Math.max(0, Math.min(80, Math.round(v * 10) / 10));
        updateQuoteOutputs();
        saveState();
        markSaved();
      });
      els.residualPctInput.addEventListener('blur', () => {
        const q = calcQuote();
        els.residualPctInput.value = q.hasResidual ? pctText(q.residualRate * 100) : '';
        updateQuoteOutputs();
      });
      els.residualPctInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); els.residualPctInput.blur(); }
      });
    }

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
      openA4Preview();
    });
    if (els.a4PreviewPrint) els.a4PreviewPrint.addEventListener('click', () => {
      try { const f = els.a4PreviewFrame; if (f && f.contentWindow) { f.contentWindow.focus(); f.contentWindow.print(); return; } } catch (e) {}
      try { window.print(); } catch (e) {}
    });
    if (els.a4PreviewClose) els.a4PreviewClose.addEventListener('click', closeA4Preview);
    if (els.a4PreviewClose2) els.a4PreviewClose2.addEventListener('click', closeA4Preview);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.a4Preview && !els.a4Preview.hidden) closeA4Preview();
    });
    if (els.copyQuoteBtn) els.copyQuoteBtn.addEventListener('click', () => {
      copyToClipboard(buildQuoteText()).then((ok) => {
        showToast(ok ? '견적 문자 문구를 복사했어요' : '복사에 실패했어요 — 다시 시도해 주세요');
      });
    });
    if (els.custType) els.custType.addEventListener('change', () => {
      state.custType = CUST_TYPES[els.custType.value] ? els.custType.value : '개인';
      renderCustDocs();
      refreshPrint();
      saveState();
      markSaved();
    });
    if (els.mgrName) els.mgrName.addEventListener('input', () => {
      state.managerName = els.mgrName.value.slice(0, 20);
      refreshPrint();
      saveState();
      markSaved();
    });
    if (els.mgrPhone) els.mgrPhone.addEventListener('input', () => {
      state.managerPhone = els.mgrPhone.value.slice(0, 20);
      refreshPrint();
      saveState();
      markSaved();
    });

    /* ── 고객 이름 · 연락처 + 견적 저장/불러오기 ── */
    if (els.custName) {
      els.custName.addEventListener('input', () => {
        state.customerName = els.custName.value.slice(0, 30);
        refreshPrint();
        saveState();
        markSaved();
      });
    }
    if (els.custPhone) {
      els.custPhone.addEventListener('input', () => {
        state.customerPhone = els.custPhone.value.slice(0, 20);
        refreshPrint();
        saveState();
        markSaved();
      });
    }
    if (els.saveQuoteBtn) els.saveQuoteBtn.addEventListener('click', saveQuote);
    if (els.savedQuoteToggle) {
      els.savedQuoteToggle.addEventListener('click', () => {
        const open = els.savedQuoteList ? els.savedQuoteList.hidden : false;
        setSavedQuotesOpen(open);
      });
    }
    if (els.savedQuoteList) {
      els.savedQuoteList.addEventListener('click', (event) => {
        const del = event.target.closest('[data-sq-del]');
        if (del) { deleteSavedQuote(del.dataset.sqDel); return; }
        const load = event.target.closest('[data-sq-load]');
        if (load) loadSavedQuote(load.dataset.sqLoad);
      });
    }

    MARGIN_KEYS.forEach((key) => {
      const input = getMarginInput(key);
      input.addEventListener('input', () => {
        state.margin[key] = input.value;
        updateMargin();
        saveState();
      });
    });
    if (els.mAccidentMemo) {
      els.mAccidentMemo.addEventListener('input', () => {
        state.marginAccidentMemo = els.mAccidentMemo.value.slice(0, MARGIN_MEMO_MAX);
        updateMargin();
        saveState();
      });
    }

    els.marginModeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.marginMode = btn.dataset.marginMode === 'lease' ? 'lease' : 'cash';
        syncMarginInputs();
        updateMargin();
        saveState();
      });
    });

    els.mMonthlyLease.addEventListener('input', () => {
      const digits = els.mMonthlyLease.value.replace(/[^0-9]/g, '').slice(0, 12);
      state.monthlyLease = digits;
      const formatted = digits ? Number(digits).toLocaleString('ko-KR') : '';
      if (els.mMonthlyLease.value !== formatted) els.mMonthlyLease.value = formatted;
      updateMargin();
      saveState();
    });
    els.mMonthlyLease.addEventListener('blur', () => {
      els.mMonthlyLease.value = state.monthlyLease ? Number(state.monthlyLease).toLocaleString('ko-KR') : '';
      updateMargin();
    });

    els.mHoldDays.addEventListener('input', () => {
      const digits = els.mHoldDays.value.replace(/[^0-9]/g, '');
      if (digits === '') {
        state.holdDays = '';
        updateMargin();
        return;
      }
      const n = Math.min(365, Number(digits));
      state.holdDays = String(n);
      if (Number(digits) > 365) els.mHoldDays.value = '365';
      updateMargin();
      saveState();
    });
    els.mHoldDays.addEventListener('blur', () => {
      if (state.holdDays === '' || state.holdDays == null) state.holdDays = '30';
      els.mHoldDays.value = String(state.holdDays);
      updateMargin();
      saveState();
    });

    els.marginReset.addEventListener('click', () => {
      MARGIN_KEYS.forEach((key) => {
        state.margin[key] = '';
        getMarginInput(key).value = '';
      });
      state.marginAccidentMemo = '';
      if (els.mAccidentMemo) els.mAccidentMemo.value = '';
      state.marginMode = 'cash';
      state.monthlyLease = '';
      state.holdDays = '30';
      state.warrantyStatus = 'check';
      syncMarginInputs();
      updateMargin();
      saveState();
      showToast('매입 계산기를 초기화했어요');
    });

    if (els.mWarranty) {
      els.mWarranty.addEventListener('change', () => {
        state.warrantyStatus = ['check', 'extended', 'basic', 'void'].includes(els.mWarranty.value) ? els.mWarranty.value : 'check';
        renderWarrantyBanner();
        saveState();
      });
    }

    /* ── 차량번호 원샷 조회 ── */
    if (els.plateForm) {
      els.plateForm.addEventListener('submit', (event) => {
        event.preventDefault();
        runPlateLookup(els.plateInput ? els.plateInput.value : '');
      });
    }
    els.plateChips.forEach((chip) => {
      chip.addEventListener('click', () => runPlateLookup(chip.dataset.plate || ''));
    });
    if (els.plateResult) {
      els.plateResult.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-apply-lookup]');
        if (btn) applyLookupToCalculator(findVehicle(btn.dataset.applyLookup));
      });
    }

    /* ── 센터 예약 · 대차 요청 모달 ── */
    document.querySelectorAll('[data-open-service]').forEach((btn) => {
      btn.addEventListener('click', openServiceModal);
    });
    if (els.serviceClose) els.serviceClose.addEventListener('click', closeServiceModal);
    if (els.serviceModal) {
      els.serviceModal.addEventListener('click', (event) => {
        if (event.target === els.serviceModal) closeServiceModal();
      });
    }
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      if (currentModal === 'service') closeServiceModal();
      else if (currentModal === 'warranty') closeWarrantyModal();
      else if (currentModal === 'sns') closeSnsModal();
      else if (currentModal === 'crm') closeCrmModal();
      else if (currentModal === 'stock') closeStockSheet();
    });

    /* ── 유료 보증연장 안내 모달 ── */
    if (els.warrantyClose) els.warrantyClose.addEventListener('click', closeWarrantyModal);
    if (els.warrantyModal) {
      els.warrantyModal.addEventListener('click', (event) => {
        if (event.target === els.warrantyModal) closeWarrantyModal();
      });
    }
    if (els.warrantyBody) {
      els.warrantyBody.addEventListener('click', (event) => {
        if (event.target.closest('#warrantyCopyBtn')) {
          const v = findVehicle(currentWarrantyId);
          if (!v) return;
          copyToClipboard(buildWarrantyText(v)).then((ok) => {
            showToast(ok ? '고객 안내 문구를 복사했어요' : '복사에 실패했어요 — 다시 시도해 주세요');
          });
        } else if (event.target.closest('#warrantyCertBtn')) {
          showToast('보증서 출력은 입사 후 공식 전산·보증사 연동 예정이에요');
        }
      });
    }

    /* ── 내 블로그 · SNS 링크 등록 모달 ── */
    document.querySelectorAll('[data-open-sns]').forEach((btn) => {
      btn.addEventListener('click', openSnsModal);
    });
    if (els.snsClose) els.snsClose.addEventListener('click', closeSnsModal);
    if (els.snsModal) {
      els.snsModal.addEventListener('click', (event) => {
        if (event.target === els.snsModal) closeSnsModal();
      });
      els.snsModal.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && event.target && event.target.tagName === 'INPUT') {
          event.preventDefault();
          saveSnsLinks();
        }
      });
    }
    if (els.snsSaveBtn) els.snsSaveBtn.addEventListener('click', saveSnsLinks);

    /* ── 내 고객 (CRM) 5단계 모달 ── */
    document.querySelectorAll('[data-open-crm]').forEach((btn) => {
      btn.addEventListener('click', openCrmModal);
    });
    if (els.crmClose) els.crmClose.addEventListener('click', closeCrmModal);
    if (els.crmModal) {
      els.crmModal.addEventListener('click', (event) => {
        if (event.target === els.crmModal) closeCrmModal();
      });
    }
    if (els.crmStageChips) {
      els.crmStageChips.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-crm-filter]');
        if (!chip) return;
        const key = chip.dataset.crmFilter;
        crmFilter = crmFilter === key ? 'all' : key;
        crmEditingMemoId = null;
        crmEditId = null;
        renderCrmChips();
        renderCrmList();
      });
    }
    if (els.crmList) {
      els.crmList.addEventListener('click', (event) => {
        const memoEdit = event.target.closest('[data-crm-memo-edit]');
        if (memoEdit) { startCrmMemoEdit(memoEdit.dataset.crmMemoEdit); return; }
        const memoSave = event.target.closest('[data-crm-memo-save]');
        if (memoSave) { saveCrmMemoInline(memoSave.dataset.crmMemoSave); return; }
        const memoCancel = event.target.closest('[data-crm-memo-cancel]');
        if (memoCancel) { cancelCrmMemoEdit(); return; }
        const editBtn = event.target.closest('[data-crm-edit]');
        if (editBtn) { startCrmEdit(editBtn.dataset.crmEdit); return; }
        const editCancel = event.target.closest('[data-crm-edit-cancel]');
        if (editCancel) { crmEditId = null; renderCrmList(); return; }
        const del = event.target.closest('[data-crm-del]');
        if (del) deleteCrmCustomer(del.dataset.crmDel);
      });
      els.crmList.addEventListener('change', (event) => {
        const sel = event.target.closest('[data-crm-stage-set]');
        if (sel) updateCrmStage(sel.dataset.crmStageSet, sel.value);
      });
      els.crmList.addEventListener('submit', (event) => {
        const form = event.target.closest('[data-crm-edit-form]');
        if (!form) return;
        event.preventDefault();
        saveCrmEdit(form.dataset.crmEditForm);
      });
      els.crmList.addEventListener('keydown', (event) => {
        const ta = event.target && event.target.closest ? event.target.closest('[data-crm-memo-input]') : null;
        if (!ta) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          cancelCrmMemoEdit();
        } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          saveCrmMemoInline(ta.dataset.crmMemoInput);
        }
      });
    }
    if (els.crmAddToggle) {
      els.crmAddToggle.addEventListener('click', () => setCrmFormOpen(!crmFormOpen));
    }
    if (els.crmFormCancel) els.crmFormCancel.addEventListener('click', () => setCrmFormOpen(false));
    if (els.crmForm) {
      els.crmForm.addEventListener('submit', (event) => {
        event.preventDefault();
        addCrmCustomerFromForm();
      });
    }
    if (els.crmCopyBtn) {
      els.crmCopyBtn.addEventListener('click', () => {
        copyToClipboard(buildCrmPipelineText()).then((ok) => {
          showToast(ok ? '주간 파이프라인을 복사했어요' : '복사에 실패했어요 — 다시 시도해 주세요');
        });
      });
    }

    if (els.svPlate) {
      els.svPlate.addEventListener('input', () => {
        const v = matchVehicleByPlate(els.svPlate.value);
        if (v) {
          const w = warrantyInfo(v);
          const map = { extended: 'extended', basic: 'basic', check: 'check', void: 'void' };
          els.svWarranty.value = map[w.state] || 'check';
          els.svPlateHint.dataset.state = w.tone;
          els.svPlateHint.textContent = `샘플 재고 매칭: ${v.name} · 보증 ${w.text} 자동 반영`;
          els.svPlateHint.hidden = false;
        } else {
          els.svPlateHint.hidden = true;
          els.svPlateHint.textContent = '';
        }
        if (els.svLoaner.checked) evaluateLoanerGate();
      });
      els.svType.addEventListener('change', syncServiceTypeUI);
      els.svLong.addEventListener('change', () => {
        if (els.svType.value === 'breakdown') els.svLoaner.checked = els.svLong.checked;
        syncLoanerUI();
      });
      els.svLoaner.addEventListener('change', syncLoanerUI);
      els.svWarranty.addEventListener('change', () => { if (els.svLoaner.checked) evaluateLoanerGate(); });
      els.svUsed.addEventListener('change', () => { if (els.svLoaner.checked) evaluateLoanerGate(); });
      els.svDays.addEventListener('input', () => { if (els.svLoaner.checked) evaluateLoanerGate(); });

      els.svCopy.addEventListener('click', () => {
        copyToClipboard(buildServiceText()).then((ok) => {
          showToast(ok ? '요청 내용을 복사했어요' : '복사에 실패했어요 — 다시 시도해 주세요');
        });
      });
      els.svLoanerCopy.addEventListener('click', () => {
        const r = loanerGateResult();
        if (!r.eligible) return;
        copyToClipboard(buildLoanerText(r)).then((ok) => {
          showToast(ok ? '대차 요청 문자를 복사했어요' : '복사에 실패했어요 — 다시 시도해 주세요');
        });
      });
      els.svQueue.addEventListener('click', () => {
        const kind = serviceKindOf(els.svType.value, els.svLong.checked);
        const item = {
          id: 'sv-' + Date.now(),
          plate: els.svPlate.value.trim(),
          kindLabel: SERVICE_KINDS[kind],
          whenText: serviceWhenText(),
          loaner: !!els.svLoaner.checked,
          status: '접수 대기(시연)',
          createdAt: new Date().toISOString()
        };
        state.serviceQueue = [item, ...(Array.isArray(state.serviceQueue) ? state.serviceQueue : [])].slice(0, 12);
        saveState();
        renderServiceQueue();
        showToast('접수 대기 목록에 추가했어요 (시연 · 실제 접수 아님)');
      });
      els.svQueueList.addEventListener('click', (event) => {
        if (event.target.closest('#svQueueClear')) {
          state.serviceQueue = [];
          saveState();
          renderServiceQueue();
          showToast('접수 대기 목록을 비웠어요 (시연)');
        }
      });
    }
  }

  function init() {
    populateStaticControls();
    bindEvents();
    adCheckMap = loadAdCheckMap();
    renderMyStock();
    renderInventory();
    syncQuoteControls();
    renderCompareEditors();
    updateQuoteOutputs();
    syncMarginInputs();
    updateMargin();
    renderServiceQueue();
    renderSnsBadge();
    renderCrm();
    renderSavedQuotes();
    saveDefaultStateOnce();
    try { window.history.replaceState({ fdp: HIST_KEY, d: 0, view: 'home', sub: 'inventory', modal: null, warranty: null, lookup: null }, ''); } catch (e) { /* noop */ }
    withoutHist(() => {
      setView('home', { scroll: false });
      setSub('inventory', { scroll: false });
      setModal(null);
    });
    initCloudBridge();
  }

  init();
})();
