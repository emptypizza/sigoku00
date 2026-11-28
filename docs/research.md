# 바람마루의 첫 산책을 위한 조사

2026년 11월 28일, 《A Short Hike》의 길 안내, 《Jusant》의 등반과 실패 처리, 《Journey》의 동행을 개발사 자료에서 조사했다. 검색어에는 `A Short Hike developer marked trails`, `Jusant climbing system checkpoints`, `Journey companion mountain`, `Jeju batdam`, `Iya Valley rocky cliffs`를 사용했다. Google 직접 검색은 자동 트래픽 확인 화면까지 열렸으며, 웹 검색으로 찾은 아래 공식 원문을 열어 내용을 확인했다.

## 세 게임에서 가져온 설계 판단

| 게임 | 공식 자료에서 확인한 내용 | 첫 코스에 적용할 판단 | 플레이하면서 확인할 점 |
| --- | --- | --- | --- |
| A Short Hike | 산 정상이라는 목적지가 있고 표시된 등산로를 따라가거나 샛길을 탐색할 수 있다. 등산객과 대화하고 풍경을 보는 것도 여정의 일부다. | 돌담의 방향과 다음 천이 같은 길을 가리키게 한다. 선배는 첫 도약에 도움이 되는 말만 건네고 플레이어가 지나쳐도 길이 이어진다. | 새로 들어간 사람이 대화와 메뉴 없이 첫 안전 발판에 닿을 수 있는가. [게임 공식 소개](https://ashorthike.com/) · [개발자의 GDC 발표 개요](https://www.gdcvault.com/play/1028679/Independent-Games-Summit-Crafting-A) |
| Jusant | 양팔에 입력을 대응시켜 붙잡는 느낌을 살린다. 실패해도 마지막에 박은 피톤이 추락을 멎게 한다. 개발사는 패치에서 손의 위치, 등반로를 가리는 안내와 재질에 맞는 발소리도 손봤다. | 이동과 점프를 배운 두 손으로 벼랑까지 갈 수 있게 한다. 턱을 잡은 양손은 같은 자리에 머물고, 팔 아래로 다리가 늘어진 다음 몸을 끌어올린다. 도움닫기를 다시 할 수 있는 곳에 복귀시킨다. | 잘못 뛴 뒤 같은 간격에 곧바로 재도전할 수 있는가. 매달렸을 때 벽과 손의 접점, 올라섰을 때 발과 윗면이 작은 화면에서도 보이는가. [공동 디렉터의 등반 해설](https://dont-nod.com/en/scaling-new-heights-learn-more-about-jusants-innovative-climbing-system/) · [개발사 패치 기록](https://support.dont-nod.com/hc/en-gb/articles/14957643453853-Jusant-Patch-1-04-The-Accessibility-Update-November-2023) |
| Journey | 혼자 출발해 멀리 솟은 산을 목적지로 발견한다. 같은 길에서 만난 다른 사람과 동행할 수 있다. | 포구에서 정상 깃발을 보여 주고, 도착해서는 몸을 돌려 출발지를 다시 보여 준다. 공유 모드의 동행은 상대가 어떻게 건넜고 어디에 앉았는지 자세로 읽히게 한다. | 한 명이 일어나거나 떨어질 때 다른 사람의 호흡과 안전 지점이 보존되는가. [게임 공식 소개](https://thatgamecompany.com/journey/) |

## 실제 풍경의 관찰 기준

제주는 현무암질부터 조면암질까지의 용암류가 만든 섬이다. FAO가 소개하는 밭담은 바람과 흙 유실을 막으려 쌓은 검은 돌담이다. FAO의 항공 사진에서는 초록 밭을 나누는 가는 경계선 뒤로 해안선과 바다가 한눈에 들어온다. 포구에서도 개별 돌에 앞서 낮게 이어지는 담의 윗선을 읽게 한다. 게임에서는 카메라 가까이에 돌의 층을 두고 먼 깃발 아래의 하늘을 비워 두면 두 거리의 윤곽이 구분된다. [UNESCO 제주 세계지질공원](https://www.unesco.org/en/iggp/jeju-island-unesco-global-geopark?hub=67817) · [FAO 제주 밭담](https://www.fao.org/giahs/giahs-around-the-world/korea-jeju-batdam-agricultural-system/en)

이야 계곡으로 들어가는 오보케 협곡에는 물 위로 가파른 암벽이 솟아 있다. 관광국의 오보케 사진에서는 짙은 청록 수면, 양쪽의 밝은 바위 띠, 바위 위로 차오른 수관이 세 층으로 갈린다. 이 높이 차를 산책에 옮기려면 개울에서는 골벽이 프레임 바깥까지 차도록 시야를 좁히고, 전망석에서는 수면과 능선을 함께 보도록 열어야 한다. 포구와 삼나무 벼랑을 잇는 섬과 수련 전통은 이번 게임의 창작 설정이다. [일본정부관광국 이야 계곡](https://www.japan.travel/en/spot/ma_188/) · [오보케·고보케 협곡](https://www.japan.travel/en/spot/849/)

## 지정한 sansa2에서 실제로 확인한 입력

별도 디렉터리에 기준 커밋 `47894b39e31218e00d9457ccb900a5a96bc2ba67`을 체크아웃해 정적 서버로 열었다. Chrome 158.0.8127.38의 새 브라우저 컨텍스트마다 화면을 캡처했다. 검증 중 게임 좌표와 점프 높이는 읽기만 했으며, 이동과 점프는 Chrome 입력 인터페이스를 거쳤다. [기준 커밋](https://github.com/emptypizza/sansa2/tree/47894b39e31218e00d9457ccb900a5a96bc2ba67) · [관찰값](reference/observation.json)

| 조건 | 입력과 관찰 | 캡처 |
| --- | --- | --- |
| 데스크톱 1440×900 | 입장 직후 전방의 길과 캐릭터 발 위치를 확인했다. | [입구](reference/entrance.jpg) |
| 같은 세션 | 한글 키 값 `ㅈ`과 물리 코드 `KeyW`를 함께 보낸 상태에서 Space로 뛰었다. 공중 높이 0.47을 관측했고, 입력을 놓고 착지한 뒤 `idle`이었다. | [한글 전진 입력 중 점프](reference/korean-jump.jpg) |
| 모바일 세로 390×844, DPR 1, Chrome 터치 에뮬레이션 | 왼손 접점으로 스틱을 56px 위로 민 뒤 그 접점을 유지하며 오른손 접점으로 점프를 눌렀다. 캐릭터가 공중에 있고 왼쪽 스틱이 활성인 프레임을 확인했다. 양손 해제 후 착지해 정지했다. | [양손 스틱과 점프](reference/two-thumb.jpg) |

한글 검사는 브라우저가 받는 물리 키와 한글 키 값의 조합을 재현했다. 운영체제 한글 입력기를 전환하는 절차나 실물 휴대전화 검사는 포함하지 않았다. 위 세 장은 기준 게임을 관찰한 기록이다.

## 소스에서 확인한 차이와 설계 계획

1. **입력.** 기준 구현은 물리 키 코드를 먼저 읽고 코드가 없는 경우 한글 자모를 대체 키로 쓴다. 터치 스틱은 포인터 ID별 역할, 8px의 무반응 구간과 48px의 최대 이동량을 쓴다. 바람마루에서는 공중의 손가락 해제를 착지 전 감속과 구분하고, 창을 떠나거나 포인터가 취소될 때만 눌림을 모두 걷어낸다. [키보드 처리](https://github.com/emptypizza/sansa2/blob/47894b39e31218e00d9457ccb900a5a96bc2ba67/public/app.mjs#L1592-L1665) · [터치 스틱](https://github.com/emptypizza/sansa2/blob/47894b39e31218e00d9457ccb900a5a96bc2ba67/public/walk-stick.mjs)
2. **발판과 도약.** 기준값인 보행 속도 3.4, 도약 초속 5.8, 중력 17.5라면 같은 높이의 이상적인 비행 시간은 약 0.66초, 수평 거리는 약 2.25다. 기준 게임은 수평 이동을 보행 가능 구역으로 제한한다. 빈틈이 있는 섬에는 이 식만으로 착지를 보장할 수 없다. 발판 모형과 충돌 윗면을 같은 자료에서 만들고, 일반 도약으로 두 번째 틈에 떨어지는지 브라우저 입력으로 재서 간격을 정한다. [기준 도약](https://github.com/emptypizza/sansa2/blob/47894b39e31218e00d9457ccb900a5a96bc2ba67/public/app.mjs#L1341-L1426) · [기준 지형 판정](https://github.com/emptypizza/sansa2/blob/47894b39e31218e00d9457ccb900a5a96bc2ba67/public/world.mjs#L3404-L3412)
3. **시점과 사진.** 기준 카메라는 시점에 맞춰 이동 벡터를 회전한다. 사진 저장은 현재 장면을 다시 렌더링한 뒤 캔버스 자체를 PNG로 인코딩한다. 바람마루에서는 이 방식을 쓰면 화면 위 조작 버튼이 전망 사진에 찍히지 않는다. [렌더링과 PNG 저장](https://github.com/emptypizza/sansa2/blob/47894b39e31218e00d9457ccb900a5a96bc2ba67/public/world.mjs#L3412-L3430)
4. **동행.** 기준 서버는 SSE로 다른 방문자 상태를 보내고, 클라이언트는 위치·방향·자세 변경을 모아 전송한다. 바람마루는 서 있는지 외에 턱에 어떻게 매달렸는지, 어느 좌석에서 몇 번째 호흡 중인지도 원격 화면에 표현해야 한다. 이를 확인할 때에는 한쪽 입력과 다른 쪽 렌더링을 서로 다른 브라우저 세션에서 관찰한다. [기준 방문자 동기화](https://github.com/emptypizza/sansa2/blob/47894b39e31218e00d9457ccb900a5a96bc2ba67/public/presence.mjs)
