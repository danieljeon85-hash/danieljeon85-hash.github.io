/* For Daniel's Partners — 공용 설정 (2026-12-27)
 *
 * Apps Script 웹앱을 배포한 뒤, 아래 APPS_SCRIPT_URL 에 주소를 붙여넣으면
 * 모든 기기에서 실제 구글 시트 DB로 연결됩니다.
 *   APPS_SCRIPT_URL: "https://script.google.com/macros/s/XXXXXXXX/exec"
 * 비워 두면 "미리보기 모드"로 동작합니다(이 기기 브라우저 localStorage에만 저장).
 */
window.PARTNERS_CONFIG = {
  VERSION: '2026-12-27',
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbxPhIS36LkngsmB2cFLs3SyEM5mXyi3JseeU1xuROmpkZiHhnUiQMsumTs591nwHaVw/exec',

  LINKS: {
    hub: 'https://danieljeon85-hash.github.io/bps/',
    newCar: 'https://danieljeon85-hash.github.io/bps/new/',
    dealer: 'https://danieljeon85-hash.github.io/bps/partner/',
    admin: 'https://danieljeon85-hash.github.io/bps/admin/',
    sheetName: "For Daniel's Partners — 매물·입찰 DB"
  },

  /* {NEW_URL} {PARTNER_URL} {ADMIN_URL} {HUB_URL} {CODE_LINE} 은 자동으로 치환됩니다. */
  COPY_TEMPLATES: {
    newCar: [
      "[For Daniel's Partners · 차량 매물·시세 문의]",
      "안녕하세요, BMW 인천 BPS 전영진 과장입니다.",
      "신차 파트너 차량의 매물·시세 문의는 아래 링크에서 바로 올려 주세요.",
      "",
      "👉 {NEW_URL}",
      "",
      "· 차종·연식·주행거리만 짧게 적어도 접수됩니다.",
      "· 아이폰 사파리 / 안드로이드 크롬에서 [공유 → 홈 화면에 추가]하면 앱처럼 1초에 열려요."
    ].join('\n'),

    dealer: [
      "[For Daniel's Partners · 중고차 상사 블라인드 입찰]",
      "안녕하세요, BMW 인천 BPS 전영진 과장입니다.",
      "올라온 매물을 확인하고 아래 링크에서 입찰해 주세요.",
      "",
      "👉 {PARTNER_URL}",
      "{CODE_LINE}",
      "",
      "· 다른 상사의 입찰가는 보이지 않는 블라인드 방식입니다.",
      "· 아이폰 사파리 / 안드로이드 크롬에서 [공유 → 홈 화면에 추가]하면 앱처럼 1초에 열려요."
    ].join('\n'),

    admin: [
      "[For Daniel's Partners · 관리자]",
      "매물·입찰 관리, 원탭 복사, 낙찰 처리까지 한 곳에서.",
      "👉 {ADMIN_URL}"
    ].join('\n')
  }
};
