# DESIGN.md

DataTerrain UI는 **IBM Carbon Design System v11, Gray 100(다크) 테마**를 따른다.
`@carbon/react`는 쓰지 않고, 토큰만 `src/style/theme.ts`로 옮겨 styled-components `ThemeProvider`로 주입한다.

## 원칙

- **하드코딩 금지**: 색·간격·타이포는 `theme`에서 가져온다 (`${({ theme }) => theme.color.layer01}`).
  새 값이 필요하면 Carbon 토큰 이름 그대로 `theme.ts`에 추가한다.
- **지도가 주인공**: UI 크롬은 무채색(gray 100 레이어)으로 두고, 색은 데이터(히트맵)에만 쓴다.
  파랑(`interactive`, `buttonPrimary`)은 조작 가능한 요소와 AI 메시지 표시에만 쓴다.
- **각진 모서리**: Carbon 기본대로 border-radius 0.
- **포커스**: 모든 조작 요소는 `outline: 2px solid theme.color.focus; outline-offset: -2px`.

## 테마 선택

베이스맵이 CARTO `dark-matter-nolabels`이므로 g100(`background #161616`)을 쓴다.
밝은 베이스맵으로 바꾸면 Carbon White/G10 토큰으로 `theme.ts`의 `color`만 교체한다.

## 토큰 (`src/style/theme.ts`)

| 그룹 | 예 | 용도 |
|---|---|---|
| `color.background` | `#161616` | 앱 배경 |
| `color.layer01/02/03` | `#262626` / `#393939` / `#525252` | 위로 쌓이는 면(패널, 사용자 메시지) |
| `color.field01` | `#262626` | 입력 필드 |
| `color.borderSubtle01` / `borderStrong01` | `#393939` / `#6f6f6f` | 구분선 / 필드 하단선 |
| `color.textPrimary/Secondary/Helper/Placeholder` | `#f4f4f4` … `#6f6f6f` | 텍스트 위계 |
| `color.buttonPrimary` | `#0f62fe` | 주요 버튼 |
| `color.interactive` | `#4589ff` | 강조 표시, 선택 |
| `spacing.s01…s10` | 2 4 8 12 16 24 32 40 48 64px | 모든 여백 |
| `type.*` | `body01`, `headingCompact01`, `label01`, `display04` … | 타이포 믹스인 |
| `motion.*` | `durationFast01` 70ms, productive easing | 호버/전환 |
| `layout.chatWidth` | 400px | 채팅 레일 폭 |

서체: 영문은 **IBM Plex Sans**, 한글은 **Noto Sans KR**(Plex에 한글 글리프가 없어 글자 단위로 대체), 숫자/코드는 IBM Plex Mono. `index.html`에서 Google Fonts로 로드.

## 레이아웃 (데스크탑)

```
┌──────────── 400px ───────────┬──────────────── flex: 1 ────────────────┐
│ ChatHeader (제목 + 도움말)    │                                          │
├──────────────────────────────┤                                          │
│ ChatLog (스크롤, 아래 정렬)   │          DeckGL + Mapbox (Viz)            │
│   AI: 왼쪽, 파란 세로선        │                                          │
│   User: 오른쪽, layer02 면    │                                          │
├──────────────────────────────┤                                          │
│ ChatInput (field + 전송 버튼) │                                          │
└──────────────────────────────┴──────────────────────────────────────────┘
```

960px 이하에서는 세로로 쌓는다(채팅 60vh → 지도 100vh).

## 데이터 시각화

- 센서 값은 센서마다 원 하나로 그린다(`ScatterplotLayer`, 반지름 7px, 배경색 1px 테두리). 밀도 히트맵은 쓰지 않는다.
- 색 단계는 기존 `COLOR_RANGES`를 유지하고 `src/utils/colorScale.ts`로 옮겼다.
  색 범위는 `src/config/sensorRanges.json`의 `display` 값으로 고정한다. 그래서 같은 값은 어느 지역에서나 같은 색이고, 범위 밖 값은 양 끝 색을 쓴다.
- 범례(`Legend.tsx`): 지도 오른쪽 아래, `layer01` 면. 데이터 이름, 단위, 기간, 센서 수, 최솟값과 최댓값(Plex Mono)을 보여 준다.
- 툴팁: `layer02` 면, 값과 단위(Plex Mono 600), 센서 번호, 기간.
- 관심 지역 도형: 선은 `interactive` 2px, 채우기는 같은 색 16 %. 라벨은 `layer01` 배경 위 `textPrimary`.
- 서울 경계선: `textHelper` 1.5px.
- 그래프·범례를 추가할 때는 `dataviz` 스킬 기준(순차/발산 팔레트, 범례, 툴팁)을 따르고,
  축·격자·라벨 색은 `textHelper` / `borderSubtle01` 토큰을 쓴다.
