# 바람매듭의 공덕 게이지

[온라인 도량 입장](https://emptypizza.github.io/sigoku00/?v=1.3.0) · [PC 적중 화면](merit/desktop-loss.png) · [모바일 피격 화면](merit/mobile-gain.png)

화면 위쪽 중앙의 연꽃 옆에 **나의 공덕**이 표시된다. 처음에는 [화면 중앙의 0](merit/neutral.png)에서 시작한다. 왼쪽 끝은 **악 −1000**, 오른쪽 끝은 **+1000 선**이다. 한 칸은 100점이다. 흰 선이 0에 고정되고 마름모가 현재 점수를 가리킨다. 음수는 중앙에서 왼쪽으로 주홍색이, 양수는 오른쪽으로 금빛이 차오른다. [다른 도량에서 +5점이 복원된 모습](merit/restored.png)

| PC · 적중 후 −10점 | 모바일 · 피격 후 +5점 |
| --- | --- |
| ![연꽃 옆에 공덕 −10과 감소량 10이 보이는 청운사 전망길](merit/desktop-loss.png) | ![공덕 +5와 증가량 5가 보이는 터치 화면](merit/mobile-gain.png) |

## 플레이 규칙

재접속하면 마지막으로 저장된 점수에서 이어진다. 기존의 폭력·인내 알림을 살려 공격자의 공덕이 줄고, 견딘 이의 공덕이 늘어난다. 점수가 음수여도 걸어서 운림당에 들어가 수행할 수 있다. 사망이나 이동 제한은 없다.

| 상황 | 나의 공덕 | 화면 피드백 |
| --- | ---: | --- |
| 다른 방문자나 동자승 봇에게 펀치를 맞힘 | −10 | 감소량과 직전 위치의 옅은 잔상, 폭력 알림 |
| 방문자에게 맞거나 봇의 반격을 받음 | +5 | 증가량과 인내 알림 |
| 운림당이나 바람마루에서 명상 한 호흡을 마침 | +5 | 증가량만 짧게 표시해 호흡 안내를 가리지 않는다 |
| 허공에 휘두르거나 적중이 인정되지 않음 | 0 | 게이지 유지 |

[공덕 규칙](../src/merit.js)에 따라 +5점에서 펀치를 맞히면 −5점이 된다. 그 상태에서 명상 한 호흡으로 0점, 다음 한 호흡으로 +5점이 된다. 양 끝에서는 실제로 바뀐 만큼만 표시한다. 예를 들어 −995점에서 타격하면 −1000점이 되고 변화량은 −5다. **M** 또는 오른쪽 위 수첩을 열면 현재 점수, 범위와 규칙을 볼 수 있다.

## 조사와 설계

Google 뉴스에서 `"health bars" game UI HUD design`으로 찾은 사례는 원문을 대조했다. GitHub와 GitLab에서는 체력 바의 위치, 수치 표현, 증감 처리와 애니메이션을 비교했다. 아래 자료의 설계 원리를 참고했으며 연꽃과 막대는 이 게임의 HTML·SVG·CSS로 직접 그렸다. 추가 폰트나 외부 UI 라이브러리는 필요 없다.

| 자료 | 확인한 내용 | 이 게임에 반영한 결정 |
| --- | --- | --- |
| [Game Developer · The Long Dark HUD 분석](https://www.gamedeveloper.com/design/long-dark-survival-game-hud-ui) | 글쓴이는 체력의 증감 방향을 알기 어렵다는 점을 짚었다. | 숫자와 막대를 함께 두고 실제 변화량에 부호를 붙여 1.7초간 보여 준다. |
| [80 Level · Zach Bohn 인터뷰](https://80.lv/articles/a-deep-dive-into-god-of-war-ragnar-k-s-user-interface) | 여러 보스의 상태 표시 위치와 움직임을 전담하는 코드가 있다. | 수치 규칙과 [화면 갱신](../src/merit-view.js)을 분리하고 [레이아웃](../src/merit.css)에서 나침반과 알림을 함께 배치한다. |
| [GitHub · GodotX Health Bar](https://github.com/godot-x/health-bar) | 아이콘, 외곽선, 수치 표기, 구간별 색을 조합한다. | 연꽃 문장과 짙은 청록색 바탕 위에 좌우 각 10칸과 현재치를 표시한다. |
| [GitHub · GameCodex 7절](https://github.com/WesleySalzer/GameCodex/blob/main/packages/server/docs/godot-arch/guides/G38_game_feel_and_juice.md) | 손실량을 잠시 남긴 뒤 뒤따라 줄이는 방식을 설명한다. | 현재 수치는 즉시 갱신하고, 손실 잔상은 0.28초 뒤부터 0.54초간 줄인다. |
| [GitLab · ROSEMIND](https://gitlab.com/astrelion/rosemind) | 현재 섬의 체력을 화면 상단 중앙에 배치했다. | 내 공덕을 같은 시선 높이에 두고, 방향 눈금과 방문 인원은 막대 밖에 배치한다. |
| [GitLab · Micro Bar 소스](https://gitlab.com/microlight-unity/micro-bar/-/blob/master/Assets/Microlight/MicroBar/Scripts/MicroBar.cs) | 이전 값과 경계 처리를 관리하면서 변화 연출을 갱신한다. | −1000부터 +1000까지 범위에서 실제로 적용된 변화량을 표시하고 연속 적중 시 이전 타이머를 취소한다. |
| [Xbox 접근성 지침 102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102) | 배경이 변하는 게임 화면에서 HUD의 대비를 유지하는 방법을 설명한다. | 밝은 하늘과 어두운 법당 모두에서 글자 뒤에 짙은 바탕을 유지한다. |
| [MDN · meter](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/meter_role) · [동작 줄이기](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Using_for_accessibility) | 범위가 정해진 수치의 의미 전달과 동작 설정을 다룬다. | 이름이 ‘공덕’인 네이티브 meter에 값과 범위를 제공한다. 동작 줄이기 설정에서는 잔상 이동과 강조 애니메이션을 끈다. |

## 서버와 저장 범위

- [도량 서버](../worker/src/room-core.mjs)가 적중 여부를 판정한다. 타격 동작은 다른 방문자도 보지만 공덕 총점은 [본인 연결에만 전송](../worker/src/index.mjs)한다. 클라이언트가 보낸 점수는 반영하지 않는다.
- 명상은 자리를 배정받은 상태에서 같은 방석 또는 전망석의 완료 호흡 수가 1 증가하고 5초 이상 경과했을 때 인정한다. 중복·건너뛴 횟수와 자리 반환 후 도착한 갱신은 보상하지 않는다. 리듬 입력 판정은 게임 클라이언트가 담당한다.
- [브라우저](../src/merit-save.js)는 첫 접속 때 생성한 무작위 키를 사이트 저장소에 보관한다. 온라인 점수는 도량·방문자 이름과 분리해 [개인별 저장소](../worker/src/merit-store.mjs)에 기록한다. 서버는 저장된 값에 확인한 행동만 적용하고 저장한 결과를 전송한다. 저장 키는 URL, 이름표, 다른 방문자에게 전송하는 정보에 포함하지 않는다.
- 같은 브라우저 프로필에서 새로고침, 자동 재연결, 브라우저 재실행과 도량 이동 후에도 공덕이 이어진다. 음수와 0점도 저장한다. v1.2.0의 저장 키와 점수를 그대로 사용하므로 예전에 100점이었던 방문자는 +100점으로 이어진다.
- 기기 또는 브라우저가 다르거나, 사이트 데이터를 지우거나, 시크릿 창을 모두 닫으면 기존 키로 돌아올 수 없다. 브라우저가 저장을 제한하면 탭 단위 또는 현재 페이지에서만 유지되며 수첩에 안내한다.
- 혼자 수련과 WebRTC 직접 연결은 각 모드의 공덕을 브라우저에 따로 저장한다. 두 기록은 온라인 점수와 합산되지 않는다.

## 검증 방법

Node.js와 Chrome, Playwright를 사용할 수 있는 환경에서 실행한다. Playwright를 별도 위치에 설치했다면 `PLAYWRIGHT_MODULE`에 모듈 경로를 지정한다.

```sh
npm test
node tests/merit-play.mjs 'https://emptypizza.github.io/sigoku00/?v=1.3.0' /tmp/sigoku00-merit
node tests/desktop.mjs 'https://emptypizza.github.io/sigoku00/?mode=solo&v=1.3.0' /tmp/sigoku00-summit
```

[2인 플레이 테스트](../tests/merit-play.mjs)는 임시 도량에서 PC와 터치 화면을 따로 연다. 점수는 (0, 0) → (−10, +5) → (−5, −5) 순서로 변한다. 한 사람이 운림당에서 두 호흡을 마치면 0을 지나 +5점이 된다. 두 브라우저를 재실행한 뒤 새 도량에서 +5점과 −5점이 복원되는지 확인한다. 한 번 더 타격한 뒤 새로고침해 −5점과 0점이 각각 유지되는지도 검사한다. 위 스크린샷은 로컬 Worker와 Chrome의 1440×900, 390×844 터치 에뮬레이션으로 기록했다.

[혼자 수련 테스트](../tests/desktop.mjs)는 전망길에서 바람마루까지 걸어간 뒤 한 호흡, 기립, 재착석, 세 호흡을 거쳐 20점이 되고 새로고침한 후에도 유지되는지 확인한다. [저장 테스트](../tests/merit-save.test.mjs)는 브라우저 분리, 저장 제한, 여러 도량에서 같은 점수를 갱신할 때의 동작을 확인한다. [도량 규칙 테스트](../tests/merit.test.mjs)와 [봇 테스트](../tests/bots.test.mjs)는 경계값, 중복 보상 방지, 휴면 복원과 반격을 검사한다.
