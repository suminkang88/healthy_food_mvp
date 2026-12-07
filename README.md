# 건강한 편의점

편의점 가상 매장에서 기본 메뉴와 채소·과일 곁들임을 고르고, 세트 할인으로 가상 결제와 수령을 체험하는 모바일 웹앱입니다. 식사 기록, 주간 미션, 공용 광장과 개인 랭크를 제공합니다.

## 개발

Node.js 24 이상이 필요합니다.

```sh
npm ci
npm test
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다. 기본 포트는 `PORT`로 바꿀 수 있습니다. 공용 광장·랭크의 로컬 SQLite 파일은 기본적으로 `.data/gyeotdeulim.sqlite`에 저장됩니다. 별도 DB 경로는 `SQLITE_PATH`로 지정할 수 있습니다.

개발 변경은 `develop`에서 작업합니다. 기능별로 변경을 나누고 커밋 전에 범위와 검증 결과를 공유합니다. 최종 배포 시점에만 `main`에 반영합니다.

## 기능과 데이터

- 가상 매장·재고와 프로모션 실험값은 `data/catalog.mjs`에 있습니다. 초기값은 세트 할인 10%, 미션 주 2회, 쿠폰 500원·7일입니다.
- 메뉴별 식품군과 점수 가중치는 `public/meal-data.mjs` 기준입니다. 곡류 25점, 단백질 30점, 채소 30점, 과일 15점을 합산하는 MVP 점수입니다. 한국 시간 월요일에 주간 미션과 랭크가 갱신됩니다.
- 주문, 식사 기록, 쿠폰과 사진은 브라우저에 저장됩니다. 닉네임을 저장하면 공개 랭크에 자동 참여합니다. 닉네임·달성률과 직접 공유한 카드가 공동 저장소에 저장됩니다. 사진은 공유 화면에서 선택한 경우에만 크기를 줄이고 메타데이터를 제거한 JPEG로 게시됩니다.
- 사진 분석은 첫 사용 시 Transformers.js와 [Food-101 ConvNeXt 모델](https://huggingface.co/juan1211/pratos-convnext-tiny-food101)의 약 34MB 모델 파일을 다운로드합니다. 분석은 브라우저에서 실행됩니다. AI 후보는 Food-101의 101가지 메뉴 유형에서 나오며, 저장 전 메뉴 이름과 식품군을 수정할 수 있습니다. 분석을 완료하지 못하거나 지원하지 않는 사진이면 직접 기록할 수 있습니다.
- 랭크와 쿠폰은 로그인 없는 가상 체험용입니다. 실제 결제나 보상 정산에 사용할 수 없습니다.

## Cloudflare Workers와 D1

로컬에서 D1 마이그레이션을 적용하고 배포용 번들을 확인할 수 있습니다.

```sh
npm run cf:db:local
npm run cf:check
npm run cf:dev
```

공개 배포는 Workers Free 계정의 `gyeotdeulim` D1 데이터베이스를 사용합니다. `wrangler.jsonc`에 연결된 DB ID를 확인합니다. 다른 Cloudflare 계정에 배포한다면 해당 계정에서 D1을 생성한 뒤 DB ID를 바꿉니다. Wrangler가 사용할 계정 ID와 API 토큰은 환경 설정 또는 로컬의 안전한 비밀 관리 방식으로 주입합니다.

기본 공개 주소는 [healthy-store.suminkang2004.workers.dev](https://healthy-store.suminkang2004.workers.dev)입니다. [기존 주소](https://gyeotdeulim-mvp.suminkang2004.workers.dev)도 같은 D1을 사용합니다. 브라우저의 개인 기록은 각 주소에 저장됩니다. 기존 주소에도 앱 변경을 배포하려면 `npx wrangler deploy --name gyeotdeulim-mvp`를 실행합니다.

1. `npx wrangler d1 migrations apply gyeotdeulim --remote`로 스키마를 적용합니다.
2. 최종 배포 시 `main`으로 반영하고 `npx wrangler deploy`를 실행합니다.
3. 발급된 HTTPS 주소를 휴대폰 브라우저에서 열고 가상 구매·수령, 실사진 추론, 다른 브라우저에서의 광장 조회를 확인합니다.
