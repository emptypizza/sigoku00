# 청연당에서 나와 바람마루까지

공개판을 새 브라우저에서 열었다. 청연당의 **포구로 나가기**로 산책에 들어가 실제 키보드 또는 터치 입력만으로 개울, 바위턱, 정상 전망석을 지났다. 테스트는 캐릭터 좌표와 호흡 횟수를 관찰해 다음 입력의 시점을 정한다. [공개 게임](https://emptypizza.github.io/sigoku00/) · [게임 소스 db69567](https://github.com/emptypizza/sigoku00/commit/db6956771a49434e294859da4bc7e3745901a629)

| 조건 | 확인한 결과 |
| --- | --- |
| Chrome · 1440×900 · 키보드 | 한글 자판 전진과 대화, 일반 도약, 짧은 도약 실패와 복귀, 질주 도약을 재현했다. 바위턱에서 몸을 끌어올린 뒤 정상에서 한 번 일어났다가 다시 앉아 세 호흡을 마쳤다. 완주 사진을 PNG로 저장하고 포구에서 다시 시작했다. [입력·결과 기록](keyboard.json) · [질주 도약](keyboard-sprint.jpg) · [턱 잡기](keyboard-hang.jpg) · [저장한 풍경](keyboard-photo.png) |
| Chrome · 390×844 · 세로 터치 | 오른손으로 시점을 돌리고, 왼손의 이동을 유지하면서 오른손으로 점프를 눌렀다. 취소한 스틱이 풀리는지 확인한 뒤 두 틈과 벼랑을 건너 정상에서 세 호흡을 마쳤다. [터치 기록](mobile-portrait.json) · [도약](mobile-portrait-sprint-jump.png) · [완주](mobile-portrait-complete.png) |
| Chrome · 844×390 · 가로 터치 | 양손 입력으로 세 번 도약해 두 틈과 바위턱을 지났다. 정상에서 점프와 착석의 터치 영역이 겹치지 않았고 세 호흡을 마쳤다. [터치 기록](mobile-landscape.json) · [매달리기](mobile-landscape-hang.png) · [완주](mobile-landscape-complete.png) |
| 로컬 Node · 독립 Chrome 및 WebKit | 상대의 양손이 턱을 잡고 두 발이 올라오는 모습, 별개 전망석에서의 호흡, 한 사람의 추락·재시작, 퇴장으로 빈자리의 재사용을 확인했다. [공유 검증값](../island-shared/shared-results.json) · [함께 앉은 두 동자승](../island-shared/shared-two-seats.jpg) |

마지막 빌드의 정상 세 호흡 완료 시점은 키보드 86.67초, 세로 터치 187.5초, 가로 터치 69.7초였다. 세로에서는 스틱을 짧게 밀어 숲길을 걷고, 가로에서는 스틱을 끝까지 밀어 질주했다.

모바일 화면은 macOS 위에서 Chrome의 기기 에뮬레이션과 동시 터치 이벤트로 조작했다. 키보드와 터치의 JSON에는 공개 서버에서 받은 게임 모듈의 SHA-256과 브라우저 오류·API 요청 기록이 있다. [키보드 검사 코드](../../../tests/desktop.mjs) · [터치 검사 코드](../../../tests/touch.mjs) · [공유 수련 검사 코드](../../../tests/shared.mjs)
