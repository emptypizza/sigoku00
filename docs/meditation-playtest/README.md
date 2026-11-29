# 네 박자 명상 플레이 기록

## GitHub Pages 공개판 검증

2026년 11월 29일 배포를 마친 뒤 공개 주소의 새 브라우저 세션에서 앞마당부터 플레이했다. 공개 서버에서 받은 HTML·스크립트·스타일·에셋 등 44개 파일은 게임 커밋 `e0984fe`의 파일과 바이트 단위로 일치했다. [공개 플레이](https://emptypizza.github.io/sigoku00/) · [게임 커밋](https://github.com/emptypizza/sigoku00/commit/e0984fe5b9e5cc9fa0485d17d0cadbb281d8a8bf) · [Pages 배포 기록](https://github.com/emptypizza/sigoku00/actions/runs/46260177120)

| 장소 | 공개 사이트에서 확인한 동작 | 플레이 기록 |
| --- | --- | --- |
| 청연당 방석 | Chrome 키보드와 세로 터치로 리듬 명상 세 호흡을 마친 뒤 자유 호흡을 이어갔다. WebKit에서도 한 호흡 후 일어나자 방석이 해제되고 누적 횟수가 유지됐다. | [키보드](pages/hall-keyboard.json) · [세로 터치](pages/hall-touch.json) · [터치 화면](pages/hall-touch.jpg) · [WebKit](pages/hall-webkit.json) |
| 바람마루 전망석 | Chrome 키보드로 자유 호흡을, 가로 터치로 리듬 명상을 각각 완주했다. 게임에서 풍경 PNG를 내려받은 뒤 포구에서 다시 시작했다. | [키보드](pages/summit-keyboard.json) · [가로 터치](pages/summit-touch.json) · [게임에서 저장한 PNG](pages/summit-photo.png) |

데스크톱은 1440×900, 모바일은 Chrome 터치 에뮬레이션 390×844와 844×390을 사용했다. 공개 플레이 다섯 세션 모두 페이지 오류, HTTP 오류, 게임 API 요청이 0건이었다.

## 로컬 플레이 검증

2026년 11월 29일 로컬 단독 모드에서 청연당과 바람마루 전망석을 각각 세 화면 크기로 플레이했다. 데스크톱은 macOS Chrome 158의 키보드, 세로·가로는 같은 브라우저의 터치 에뮬레이션이었다. 모든 세션은 앞마당에서 시작했다. 공유 모드는 별도 Node 서버에 두 브라우저로 접속했다.

| 화면 | 청연당 | 바람마루 |
| --- | --- | --- |
| 1440×900 데스크톱 | [정좌 시작](hall-desktop-seiza.jpg) · [키보드 기록](hall-desktop.json) | [세 호흡 후 경치](summit-desktop-rest.jpg) · [완주 기록](summit-desktop.json) |
| 390×844 세로 | [터치 패드](hall-portrait-cue.jpg) · [세로 기록](hall-portrait.json) | [완주 화면](summit-portrait-rest.jpg) · [저장한 풍경 PNG](summit-portrait-photo.png) · [세로 기록](summit-portrait.json) |
| 844×390 가로 | [터치 패드](hall-landscape-cue.jpg) · [가로 기록](hall-landscape.json) | [네 방향 입력](summit-landscape-cue.jpg) · [가로 기록](summit-landscape.json) |

## 박자와 자세

자세 비교표는 남자아이와 여자아이의 실제 캐릭터 모델에 청연당과 전망석의 손동작을 하나씩 적용해 렌더링했다. 아래 장면들은 게임 안에서 직접 앉거나 동행에게 다가가 촬영했다. [두 동자승의 자세 비교표](seated-gestures.jpg)

- 청연당에서 무릎을 접고 방석에 정좌한 모습을 동행의 시점으로 확인했다. 양손과 뒤꿈치 사이의 평균 거리를 캐릭터가 바라보는 방향으로 측정하면 청연당과 전망석 모두 손이 0.505 월드 단위 앞에 있었다. 시작 안내는 선명하고, 두 호흡을 쌓은 세 번째 구절에는 안내 투명도가 45%가 됐다. 그 상태에서도 네 방향을 계속 입력할 수 있었다. [옆에서 본 정좌](shared-desktop-side-seiza.jpg) · [첫 박자 안내](hall-desktop-first-guide.jpg) · [세 번째 구절 진행 중](hall-desktop-faint-guide.jpg)
- 두 박만 맞힌 구절은 점수 없이 다시 시작했다. 누른 채 이어진 키 반복, 같은 박에서 틀린 뒤 재입력, 입력을 건너뛴 경우도 확인했다. 세 박을 맞히면 한 호흡을 얻었고, 잘못 누르면 다음 박의 안내가 선명해졌다. 화면의 방향 버튼 네 개는 각각 48×48 CSS 픽셀이었다. [다시 입력하는 장면](hall-desktop-cue.jpg) · [판정과 중단 기록](hall-desktop.json)
- 청연당에서는 세 호흡을 마친 뒤 자유 호흡으로 이어갔다. 다시 앉아 구절 중간에 일어나면 방석이 반환되고 호흡 수는 늘지 않았다. 전망석에서는 단독 모드의 세 화면 모두 일반 도약, 질주 도약, 벼랑 턱 잡기를 거쳐 도착했다. 세 호흡 후 각 화면 크기로 PNG를 내려받고 포구에서 다시 시작했다.
- 수첩을 열면 박자가 멈췄다. 별도 Chrome 창에서 실제 다른 탭으로 전환해 브라우저가 기록한 숨김·포커스 상실도 확인했다. 1.1초 동안 다음 박까지 남은 시간은 그대로였고 원래 탭을 열었을 때 약 1.49초의 예고 시간이 주어졌다. [탭 전환 전후 기록](tab-resume.json)
- 서로 다른 두 방석에서 한 사람은 리듬 명상, 다른 사람은 자유 호흡을 했다. 상대 화면에서 네 손동작을 순서대로 관측했고 손바닥의 렌더링 위치가 최대 약 0.240 월드 단위 달라졌다. 리듬 명상을 끝낸 뒤에도 동행은 원래 방석에 남았다. [두 동자승](shared-desktop-observer.jpg) · [상대가 본 손 위치](shared-desktop.json)

정상에서는 Chrome과 WebKit으로 다른 전망석에 앉았다. 한 사람이 일어서거나 추락해 다시 시작해도 다른 사람의 자유 호흡은 이어졌고, 접속이 끝나면 그 좌석을 다시 사용할 수 있었다. [두 브라우저의 정상 산책](shared-summit.json)

단독 모드 여섯 세션에서 게임 API 요청은 0건이었다. 단독·공유 브라우저 플레이 중 HTTP·페이지 오류는 0건이었다. Chrome과 WebKit의 실제 출력에서 박자·정답·오답·완료 소리를 측정했고, 음소거와 중단 후에는 해당 출력이 무음으로 돌아갔다. [오디오 측정값](audio.json)

## 재현

저장소 루트에서 단독·공유 서버를 각각 실행한다. 브라우저 검증에는 설치된 Chrome과 Playwright가 필요하다. 별도 설치한 Playwright를 쓸 때는 `PLAYWRIGHT_MODULE`에 모듈 경로를 지정한다.

```sh
PORT=4198 node server.mjs --solo
```

```sh
PORT=4197 node server.mjs
```

```sh
for place in hall summit; do
  for screen in desktop portrait landscape; do
    node tests/meditation-play.mjs http://127.0.0.1:4198/sigoku00/ "$place" "$screen" /tmp/island-meditation
  done
done
node tests/meditation-play.mjs http://127.0.0.1:4197/sigoku00/ shared desktop /tmp/island-meditation
```
