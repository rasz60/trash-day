# 버리는 날 (trash-day)

우리 동네 쓰레기 배출 요일·시간을 알려주는 앱인토스 비게임 미니앱(WebView)이에요.
데이터는 공공데이터포털 [행정안전부_생활쓰레기배출정보 조회서비스](https://www.data.go.kr/data/15155080/openapi.do)를 써요.

- 지금 내놓을 수 있는 종류와 마감 시간, 요일별 배출표
- 종류별 배출 방법·장소, 수거 안 하는 날, 문의처
- 일정 공유, 배출일 토스 알림(설정 후 켜짐)

## 바로 실행

```bash
npm ci
npm run data:mock   # 예시 데이터 (실제 배출 일정 아님)
npm run dev
npm test
```

## 처음 설정

저장소는 **공개**여야 무료 GitHub Pages를 쓸 수 있어요.

1. 공공데이터포털에서 위 API를 활용신청하고 **일반 인증키(Decoding)** 를 받아요.
2. 저장소 Settings › Secrets and variables › Actions에 `DATA_GO_KR_KEY`로 등록해요.
3. Settings › Pages › Source를 **GitHub Actions**로 바꿔요.
4. Actions › "배출 정보 수집 및 GitHub Pages 배포"를 실행해요. 이후 매일 오전 6시 23분에 자동으로 돌아요.

저장소 이름이나 계정이 바뀌면 `src/lib/data.ts`의 `PAGES_DATA_URL`도 바꿔야 해요.

## 데이터 흐름

`collect.mjs`(전체 약 2만 건, 100건씩 호출) → `transform.mjs`(중복 정리) → `public/data/index.json`, `public/data/r/<지역코드>.json` → GitHub Pages → 앱

- 일정이 하나뿐인 지역은 동네를 고르지 않아요.
- 건수가 맞지 않거나 지역이 180곳보다 적으면 수집 실패로 처리하고, 배포된 기존 데이터를 유지해요.
- 미니앱 번들에는 데이터를 넣지 않아요.
- 필드 이름은 같은 API를 쓰는 공개 저장소의 실제 응답(2026-12-20 수집)으로 확인했어요.

### 데이터의 한계
- 요일은 "내놓기 시작하는 날"로 해석해요. 예: 월요일 20:00~05:00 → 월요일 저녁부터 화요일 새벽까지.
- 미수거일은 자유 문장이라 원문을 그대로 보여주고, 공휴일과 겹칠 가능성이 있을 때만 "수거하지 않을 수 있어요"라고 안내해요. 대체·임시공휴일은 계산하지 못해요.
- 지자체마다 자료 기준일이 달라요. 1년이 넘으면 오래된 자료라고 표시해요.

## 품목 찾기 (이건 어떻게 버리지?)

[기후에너지환경부_분리배출 정보조회 서비스](https://www.data.go.kr/data/15156866/openapi.do)를 써요. **배출 정보 API와 별도로 활용신청**해야 하고, 인증키는 같은 `DATA_GO_KR_KEY`를 써요.

- `scripts/collect-items.mjs`가 `item-names.json`의 이름으로 검색해 `items.json`을 만들어요. 7일마다 다시 받아요.
- 받지 못하면 앱에서 품목 찾기 메뉴가 숨겨지고, 배출 일정은 그대로 배포돼요. 이유는 Actions 로그의 경고에 나와요.
- 배출방법은 공식 용어(예: `종량제봉투`, `플라스틱 수거함`) 그대로 보여줘요. 분류는 `src/lib/items.ts`의 `TERMS`에서 정하고, 어떤 용어가 몇 개인지는 수집 로그에 나와요.

## 미니앱 빌드

```bash
npm run build:ait   # trash-day.ait
```

콘솔에 등록한 앱 ID·이름이 다르면 `apps-in-toss.config.ts`, `src/config/brand.ts`, `index.html`을 같이 바꿔요.
출시 절차는 `.claude/skills/toss-miniapp-launch/`에 있어요(오르락 사례 포함).

## 배출일 알림 켜기

`src/config/push.json`의 세 값이 모두 있어야 앱에 알림 메뉴가 보여요.

1. Supabase SQL Editor에서 `supabase/schema.sql` 실행 → `supabaseUrl`, `supabaseAnonKey`(공개 키) 입력
2. 앱인토스 콘솔에서 알림동의문과 푸시알림 캠페인(직접 API로 발송하기) 등록 → 발송 코드를 `templateCode`에 입력
   - 제목 예: `배출일 알림` / 내용 예: `{{ when }} {{ items }} 배출일이에요.`
   - 변수: `when`(오늘/내일), `items`(예: 음식물·재활용)
3. GitHub 시크릿 등록: `SUPABASE_SERVICE_ROLE_KEY`, `TOSS_MTLS_CERT`, `TOSS_MTLS_KEY`

매일 오후 5시 13분에 `notify.yml`이 실행돼 한 사람에게 하루 한 번만 보내요.
서버에는 토스 익명 키, 지역·동네 코드, 알림 종류, 마지막 발송일만 저장하고, 모두 끄면 지워요.

## 광고

광고 ID가 자리표시값(`YOUR_`)이면 토스 앱에서는 광고 자리가 보이지 않아요.
누적 자연 유입 방문자 500명을 넘긴 뒤 콘솔에서 받은 ID를 `src/config/ads.ts`에 넣고 다시 검수받아요.
