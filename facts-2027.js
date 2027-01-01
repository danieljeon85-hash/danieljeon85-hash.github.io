/* ════════════════════════════════════════════════════════════════════════
   facts-2027.js — 2027 세제·보조금 단일 팩트 파일 (SSOT)
   인천 BPS 4앱(데스크 · 운영 · 신차직원용 · 송도 운영) 공용 · 0원 정적 파일

   · 출처: work/2027-newyear-special-claude/FACT_SHEET.md (2027-01-01 검증)
   · 라벨: scope 'confirmed' = 법령 공포·시행 확정 / 'notice' = 정부 예고(1월 지침 확정 전)
   · 값·기준일·라벨은 이 파일 한 곳만 고칩니다. 앱은 window.FACTS_2027 만 읽습니다.
   · 숫자를 추정해 넣지 않습니다. 'notice' 항목은 계산에 쓰지 않습니다.
   ════════════════════════════════════════════════════════════════════════ */
(function (g) {
  'use strict';

  var F = {
    id: 'facts-2027',
    version: '2027-01-01.1',
    verifiedAt: '2027-01-01',
    source: 'work/2027-newyear-special-claude/FACT_SHEET.md',

    /* ── 세금 ─────────────────────────────────────────────────────────── */
    /* F1 · 하이브리드 개별소비세 감면 종료 (2026-12-31 반출분까지 → 2027-01-01 반출분부터 0원) */
    hybridExciseEnd: {
      code: 'F1', scope: 'confirmed', label: '확정', basis: '반출일',
      title: '하이브리드 개별소비세 감면 종료',
      detail: '2026-12-31 반출분까지 최대 70만 원 감면 → 2027-01-01 반출분부터 0원. 교육세 30%·부가세 10% 연동으로 차값 최대 +100만 1,000원',
      maxIncreaseWon: 1001000,
      note: '기준은 계약·등록일이 아니라 제조장·보세구역 반출일'
    },
    /* F2 · 전기차 개별소비세 감면 한도 300 → 200만 원 (2027 반출분) */
    evExcise: {
      code: 'F2', scope: 'confirmed', label: '확정', basis: '반출일',
      title: '전기차 개별소비세 감면 한도 300→200만 원',
      detail: '2027 반출분부터 한도 300→200만 원(2028년 100만, 2029년 종료). 교육세·부가세 포함 최대 +143만 원',
      limitWon: { '2026': 3000000, '2027': 2000000, '2028': 1000000, '2029': 0 },
      maxIncreaseWon: 1430000,
      note: '개소세액 자체가 200만 원을 넘는 차에만 한도가 걸림 · 수소차 400→300만'
    },
    /* F3 · 전기차 취득세 감면 한도 140 → 90만 원 (2027 취득분) — 취득세 계산이 쓰는 값 */
    evAcqTax: {
      code: 'F3', scope: 'confirmed', label: '확정', basis: '취득일',
      title: '전기차 취득세 감면 한도 140→90만 원',
      detail: '과세표준(부가세 뺀 차값)×7% − 90만 원(2027 취득분). 2028~2029년 70만 원, 기한 2029-12-31까지 연장',
      rate: 0.07,              /* 비영업 승용 승용차 취득세율 7% */
      vatDivisor: 1.1,         /* 차량가가 부가세 포함가 → 과세표준 = 차량가 ÷ 1.1 */
      creditWon: { '2026': 1400000, '2027': 900000, '2028': 700000, '2029': 700000, '2030': 0 },
      creditBasis: '취득일(인도일과 잔금지급일 중 빠른 날)',
      note: '영업용·경차·중고 EV 등 적용 조건은 세무 확인 필요'
    },
    /* F4 · 2027년 전기차 최대 세제혜택 376만 원 (2026년 569만 → 193만 감소) */
    evMaxBenefit: {
      code: 'F4', scope: 'confirmed', label: '확정',
      title: '2027년 전기차 최대 세제혜택 376만 원',
      detail: '개소세 200 + 교육세 60 + 부가세 26 + 취득세 90 = 376만 원 (2026년 569만 원 → 193만 원↓)',
      won: 3760000, prevWon: 5690000, dropWon: 1930000
    },

    /* ── 보조금 (예산 확정 / 가격기준은 예고) ─────────────────────────── */
    /* F5 · 2027년 전기차 보조금 예산 2조 1,403억 · 43만 대 (승용 36만 8,160대) */
    evSubsidyBudget: {
      code: 'F5', scope: 'confirmed', label: '확정',
      title: '2027년 전기차 보조금 예산 2조 1,403억 · 43만 대',
      detail: '2026년 1조 7,614억·30만 대 → 2027년 2조 1,403억·43만 대(승용 36만 8,160대)',
      budgetEok: 21403, units: 430000, passenger: 368160
    },
    /* F12 · 2027년 전기승용 국비 가격 기준 — 예고 (1월 지침 확정 전 · 계산에 쓰지 않음) */
    evPriceStandard: {
      code: 'F12', scope: 'notice', label: '예고',
      title: '2027년 전기승용 국비 가격 기준 (예고)',
      detail: '기본가 5,000만 미만 100% · 5,000~8,000만 미만 50% · 8,000만 이상 0% (2026년은 5,300만/8,500만) → 최종 기준·단가는 1월 지침 확정 후',
      tiers: [{ underWon: 50000000, rate: 100 }, { underWon: 80000000, rate: 50 }, { underWon: null, rate: 0 }],
      note: '예고 · 1월 지침 확정 전 — 보조금 계산에 반영하지 않음'
    },

    /* ── 생활 세금 (참고) ─────────────────────────────────────────────── */
    /* F8 · 2027년 자동차세 연납 1/16~2/1 · 공제율 4.5753% */
    autoTaxPrepay: {
      code: 'F8', scope: 'confirmed', label: '확정',
      title: '2027년 자동차세 연납 1월 16일~2월 1일',
      detail: '신청 1/16~2/1 · 공제율 4.5753%(연 5%, 334일분)',
      from: '2027-01-16', to: '2027-02-01', ratePct: 4.5753
    }
  };

  /* ── F3 계산 도우미 ───────────────────────────────────────────────────── */
  function yearOf(dateStr) {
    var m = /^(\d{4})-\d{2}-\d{2}$/.exec(String(dateStr || ''));
    return m ? Number(m[1]) : new Date().getFullYear();
  }
  /* 전기차 취득세 감면 한도 (취득일 연도 기준) */
  function evAcqCreditCap(dateStr) {
    var y = yearOf(dateStr);
    var tbl = F.evAcqTax.creditWon;
    if (tbl[String(y)] !== undefined) return tbl[String(y)];
    if (y < 2026) return tbl['2026'];
    return 0;
  }
  /* 취득세 계산
     priceWon : 차량가(부가세 포함가, 원)
     kind     : 'ice' | 'hybrid' | 'ev'
     acqDate  : 'YYYY-MM-DD' (취득일 — 인도일·잔금지급일 중 빠른 날)
     → { taxable, gross, credit, tax, cap, kind, acqDate } */
  function acqTax(priceWon, kind, acqDate) {
    var price = Math.max(0, Number(priceWon) || 0);
    var rate = F.evAcqTax.rate, div = F.evAcqTax.vatDivisor;
    var taxable = Math.round(price / div);                    /* 부가세 제외 과세표준 */
    var gross = Math.round(taxable * rate / 1000) * 1000;    /* 할인 전 취득세 (천 원 단위) */
    var k = (kind === 'ev' || kind === 'hybrid') ? kind : 'ice';
    var cap = k === 'ev' ? evAcqCreditCap(acqDate) : 0;       /* 하이브리드 취득세 감면은 2024년 말 종료 */
    var credit = Math.min(gross, cap);
    return {
      price: price, kind: k, acqDate: acqDate || '',
      rate: rate, vatDivisor: div, taxable: taxable, gross: gross,
      cap: cap, credit: credit, tax: Math.max(0, gross - credit)
    };
  }

  F.yearOf = yearOf;
  F.evAcqCreditCap = evAcqCreditCap;
  F.acqTax = acqTax;
  F.get = function (key) { return F[key]; };

  g.FACTS_2027 = F;
  if (typeof module !== 'undefined' && module.exports) module.exports = F;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
