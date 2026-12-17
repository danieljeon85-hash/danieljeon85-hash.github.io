# 🌐 Daniel Jeon · OnPage Studio — 개인 비즈니스 홈페이지

전영진(Youngjin Jeon / Daniel Jeon) 개인 비즈니스 사이트. **한국어 · 영어 원클릭 전환**, 완전 정적(HTML/CSS/JS 한 장), 외부 CDN·추적 없음.

```
work/personal-site/
├── index.html          # 사이트 전체 (약 52KB, CSS·JS 인라인)
├── portrait.jpg        # 히어로 인물 사진 (모노톤 처리, 900×1200)
├── fonts/
│   ├── bodoni.woff2      # 제목용 (Bodoni Moda, 31KB)
│   ├── outfit.woff2      # 본문·라벨용 (Outfit, 21KB)
│   └── notoserifkr.woff2 # 한국어 제목용 (Noto Serif KR 서브셋, 130KB)
└── README.md
```

## 미리보기

```bash
cd work/personal-site && python3 -m http.server 8825
# http://127.0.0.1:8825/
```

파일을 더블클릭해 `file://`로 열어도 폰트·이미지·토글이 모두 동작합니다(Chrome·Safari 확인).

## 배포 (GitHub Pages — 무료·글로벌 CDN)

**현재 상태: 배포 완료 — https://danieljeon85-hash.github.io/**

- 리포지토리: `danieljeon85-hash/danieljeon85-hash.github.io` (Public, main 브랜치 루트)
- Pages는 `<아이디>.github.io` 이름의 리포지토리라 별도 설정 없이 자동 활성화됐습니다(HTTPS 강제, Fastly CDN).
- 수정 후 반영은 `git add -A && git commit -m "..." && git push` → 1분 안에 자동 재배포.

새로 배포할 때 절차:

1. GitHub에 **Public** 저장소를 하나 만들고 이 폴더의 파일들을 그대로 올립니다.
2. 저장소 → **Settings → Pages → Source: Deploy from a branch → main / (root)** → Save.
3. 1~2분 뒤 `https://<아이디>.github.io/<저장소>/` 로 전 세계 어디서나 접속됩니다.
4. 원하는 주소가 있으면 **Custom domain**에 도메인을 넣고, 도메인 업체에서 CNAME/A 레코드를 안내된 값으로 설정합니다.

> 호스팅 비용 0원. Cloudflare Pages·Netlify에 같은 폴더를 드래그해도 동일하게 동작합니다.

## 고칠 때

- **문구는 모두 `index.html` 안에 있고, 한국어·영어가 짝으로 붙어 있습니다.**
  ```html
  <span class="lang-en">Six years selling BMW and MINI in Korea.</span>
  <span class="lang-ko">한국에서 6년간 BMW·MINI를 팔았습니다.</span>
  ```
  한쪽만 고치면 다른 언어는 예전 문구가 남으니 **두 줄을 같이** 고쳐 주세요.
- 첫 화면 언어는 **방문자 브라우저 언어**로 자동 선택되고(한국어 브라우저 → 한국어), 우측 상단 `EN / KR`로 바꾸면 그 선택이 기억됩니다.
- 인물 사진을 바꾸려면 `portrait.jpg`를 같은 이름으로 덮어쓰면 됩니다(3:4 비율 권장).
- 폰트는 모두 OFL 라이선스(상업적 사용 가능)이며, 쓰인 글자만 잘라 넣어 180KB 안쪽입니다. 문구를 크게 늘리면 `Noto Serif KR` 서브셋에 글자가 빠질 수 있으니 그때는 폰트 파일을 다시 만들어야 합니다.

## 담긴 내용

- 히어로(이름·한 줄 소개·사진·숫자 4개) → 소개(짧은 이력·인용·"제가 아닌 것") → 작업 3건(뉴질랜드 Plate to Offer / 온페이지공작소 / 글로벌 AI 미디어·커머스) → 경력(삼천리EV·BYD, 온페이지공작소, 바바리안모터스 BMW·MINI, 세네카 컬리지) → 하는 일 5가지 → 문의(이메일·링크드인·거주지·언어).
- 전시장 주소·휴대폰 번호 등 민감 정보는 넣지 않았습니다. 연락은 `daniel.jeon85@gmail.com`과 링크드인으로만 받습니다.
- 검색·AI 노출용 구조화 데이터(`schema.org/Person`)와 OG 태그가 들어 있습니다.
