# Uncharted 원화 등록

캐릭터 메뉴의 **Uncharted 원화**는 `#characters/uncharted`에서 엽니다. 기본은 Cover Art와 Bust를 나란히 보는 화면이며, 각각만 보는 모드도 제공합니다. 없는 흉상은 다른 이미지로 대체하지 않고 ‘미등록 · 추가 예정’으로 표시합니다.

## 제작 범위

역할과 제작 범위를 따로 등록합니다. 인물별 `productionTrack` 값이 목록 필터와 상세창의 기준입니다.

- [원화 전용](https://skyhaven.genesisframeworks.com/?scope=uncharted&ucTrack=art-only#characters/uncharted) `art-only` · 범용 항구 NPC 74명은 대화와 삽화에 쓸 원화까지만 제작합니다. 모델링·리깅·Unity 작업 대상에서 제외합니다.
- [Full Pipeline](https://skyhaven.genesisframeworks.com/?scope=uncharted&ucTrack=full#characters/uncharted) `full` · 모델링 원화부터 3D 제작, 리깅, Unity 적용까지 계획하는 인물입니다. 홍길동, 아루아·쿠마나 8명도 이 범위에 속하는 NPC입니다. 각 단계의 완료 여부와 공개 여부는 별도로 확인합니다.

새 인물은 제작 범위를 지정합니다. 미지정 인물은 미정으로 남고, 역할이나 공개 모델의 유무로 범위를 정하지 않습니다. 기존 ID를 재게시할 때 필드를 생략하면 이전 분류를 유지합니다. 원화 전용에 모델 납품을 연결하려면 해당 인물의 제작 범위를 먼저 확인하고 변경합니다. 분류 자체로 제작을 실행하거나 공개하지 않습니다.

## 인물 분류

`protagonistId`는 어느 주인공 선단의 이야기인지, `factionId`는 실제 소속 세력인지 구분합니다. 지역이나 선단 이름을 확정된 세력명으로 간주하지 않습니다. 인물의 실제 소속이 정해지면 해당 세력을 선택하고, 소속 정보가 없는 인물은 ‘세력 미정’으로 표시합니다.

`role`은 `protagonist`(주인공), `companion`(동료), `npc`(NPC)입니다. 해군·수군(navy), 해적·사략선(pirate)도 역할로 조회할 수 있습니다. 주인공 선단 분류에는 원화가 아직 선정되지 않은 주인공을 미리 둘 수 있습니다. 엘리자베스 후드는 V06 커버·흉상 제작 전달본으로 연결하며, 별도 사용자 채택으로 표시하지 않습니다. 시스터 안나는 V02를 현행으로 연결하고 V01 원본과 이전 게시 파일은 보존합니다. 이전 A–D 후보는 이 게시에 포함하지 않습니다.

각 인물은 고유한 `id`를 유지합니다. 이름이 바뀌어도 ID를 바꾸지 않으며, 웹 전용 ID를 게임 적용이나 게임의 고정 ID로 취급하지 않습니다. `ucTrack`, `ucLeader`, `ucRole`, `ucFaction`, `ucView` URL 매개변수로 선택을 복원하며 확대 원화는 `#characters/uncharted/<id>`로 엽니다.

## 추가·게시

작성용 `catalog-source.json`은 원화 원본 경로와 SHA를 보관하는 비공개 자료입니다. 기존 등록 항목을 유지하고 신규 인물만 추가합니다. 공개 데이터의 항목은 다음과 같습니다.

```json
{
  "id": "new-port-npc",
  "name": "새 항구 인물",
  "nameEn": "",
  "role": "npc",
  "productionTrack": "art-only",
  "roleLabel": "항구 주민",
  "protagonistId": null,
  "factionId": "unassigned",
  "region": "미정",
  "summary": "",
  "artwork": {"cover": null, "bust": null}
}
```

작성용 이미지 항목에는 기존 원화의 `sourcePath`, 정확한 `sourceHash`, 원래의 `status`를 지정합니다. 이 경로는 공개 카탈로그에 내보내지 않습니다. 상태는 `user-accepted`, `current-web-art`, `candidate`, `delivered`, `retouch-unconfirmed`를 보존하며 등록으로 채택을 승격하지 않습니다. 탈락 원화는 게시 대상에서 제외합니다.

```powershell
python tools/publish_uncharted_art.py --source <비공개-catalog-source.json>
python -m unittest discover -s tools -p test_publish_uncharted_art.py
npm test
git diff --check
```

2026-12-02 사용자가 요청한 Uncharted 원화 등록은 기존 Character Art Archive처럼 지정 원화의 복사본을 정적 사이트에 보관합니다. 원본은 수정·이동하지 않습니다. 도구가 `artwork/uncharted/media/<SHA>.<확장자>`, 공개 `artwork/uncharted.json`, `index.html`의 해당 게시 버전만 갱신합니다. 다른 라이브러리·원화·영상 카탈로그는 유지합니다. 새 파일은 덮어쓰지 않으며 입력 SHA 변경이나 충돌은 게시를 중단합니다.

검사 후 일반 PR·main 통합·Pages 배포가 끝나야 사이트에서 보입니다. 새로고침은 게시된 목록을 다시 읽는 기능입니다. 파일을 저장하는 것만으로 자동 업로드하거나 이미지를 생성하지 않습니다. 3D·모션·구매 에셋의 원본 연결 정책은 그대로입니다.

## 해군·해적 권역별 초상

유럽, 카리브·대서양, 지중해·북아프리카, 서아프리카, 인도양·동아프리카, 동남아시아, 동아시아의 초상 시안 24장을 Uncharted 원화에 등록했습니다. 해군 12명과 해적 12명이며, 각 카드에서 이름·활동 지역·역할과 버스트를 확인합니다. 카리브의 아마존 연안 수군과 카스티야 황금 사략단은 각각의 세력 필터에서 찾을 수 있습니다. 해군·해적 목록은 종전 권역 배역 18명을 포함합니다.

## 2026-12-03 DK 원화와 NPC 검토 분류

상단 자료 범위는 All / Skyhaven / Purchased / Arcturus / Uncharted / DK입니다. Arcturus의 내부 키 `remake`는 기존 북마크 호환을 위해 유지합니다. DK 3D 등록부도 DK 범위로 분류하며 기존 파일/등록부는 바꾸지 않습니다.

`#characters/dk4`는 주인공·동료·적군·NPC·해군·해적·기타의 현행 제작 원화 248명을 보여 줍니다. Actor80–219에 한정한 A74/B25/C41 pill은 제작상 재사용 검토이며 법적 사용 허가나 사용자 채택 등급이 아닙니다. 등급과 역할·세력·검색을 함께 적용하고 36명 단위로 넘깁니다. 인물 확대에서 다른 현행 초상과 전신, 검토 사유 및 원본/열람본 SHA를 확인합니다. 원작 PNG·탈락·과정본은 등록하지 않습니다.

Uncharted는 기존13명과 그 원화23장을 유지하고 A74 범용 역할 후보, 별도 생성된 해군·해적31인을 추가합니다. 일본 수군2인·해적4인은 해당 범용 분류로 찾을 수 있으며 고유 세력 이름이나 인물 설정이 확정됐다는 뜻은 아닙니다. 원작 인물 ID는 `sourceId`로 유지하고 Uncharted의 새 역할 ID와 분리합니다.

동일 publisher에 `projectId: "dk4"`를 주면 `artwork/dk4.json` 및 `dk4Art` 정적 경로를 게시합니다. 새 이미지의 `webOptimized: true`는 **원본 크기 그대로 WebP quality94 열람본**을 만들고 원본 `sourceHash`와 실제 웹 바이트 `mediaHash`를 분리합니다. 원본 파일은 수정하지 않습니다. 열람본은 `artwork/dk4/media/<mediaHash>.webp`를 두 카탈로그가 공유하며 최초 변환 뒤 기존 바이트를 검증해 재사용합니다. 기존 Uncharted 원화의 URL/상태/바이트는 바꾸지 않습니다. `gallery`에는 다른 최종 원화만 등록합니다.
# 제작 원화·모델 상태 연결

`tools/link_production_art.py`는 기존 인물 ID와 커버·버스트를 보존하며, 명시적인 제작 ID 대조로 모델링 원화와 버전·품질·후보·검토 상태·파일 SHA를 연결합니다. 기존 고정 목록의 Full Pipeline 93명 중 84명은 공개 3D를 열 수 있습니다. 일반 전투원 19명은 선택 정적 GLB를 열 수 있고 손 최종 검수 중으로 표시합니다. 일반 전투원은 제작 후보·파일명·크기·SHA를 확인할 수 있습니다. 전체 219명에는 별도 동료 후보 52명이 포함됩니다. 버스트는 167장, 커버는 26장, 모델링 원화는 93장입니다. 카스티야 버스트 3장은 검토용입니다.

Unity 프리뷰를 추가할 때는 RPG_Lab 설치 프리팹이 가리키는 FBX와 모델링 원화 해시를 검증하고, 실제 공개 GET으로 확인한 GLB 목록을 `python tools/link_production_art.py --append-unity-previews <release.json> --receipt <receipt.json>`에 전달합니다. 이 단계에서 기존 공개 ID·URL·해시는 보존됩니다. 제작 납품 파일의 메타데이터는 이 공개 목록과 별도로 관리합니다.

두 범위의 일반 전투원과 쿠마나 공유 미리보기는 공개 GET·SHA 확인을 마친 뒤 `python tools/link_production_art.py --publish-shared-previews <release.json> --receipt <receipt.json>`으로 등록합니다. 해군 12명과 해적 7명은 별도 유형으로 표시됩니다. Steampunk Town은 기존 20명의 원화와 4명의 CharacterViewer 프리뷰를 합쳐 24명을 표시합니다. 기존 20명의 공개 모델 URL은 Factory가 제공합니다. 원래 ID와 원화·모델 주소를 공유하고 Uncharted의 `name` 및 Skyhaven의 `skyhaven.name`을 독립적으로 사용합니다. 원화 아카이브에서 시작한 기존 스팀펑크의 Uncharted 표기명은 `unchartedName`으로 지정할 수 있습니다.

함께 보기에서는 실제 등록된 원화만 표시합니다. Uncharted의 Cover Art와 모델링 원화 전용 모드는 각각 실제 원화가 있는 26명·74명만 표시합니다. 기존 분류·검색·페이지·인물 상세 경로는 유지합니다. DK 원화의 전신 모드와 등록부는 변경하지 않습니다. 기본 원화 재게시 후에는 [제작 연결 단계](character-art.md)를 다시 실행해야 합니다.

## 선단 명단 연결

`tools/publish_uncharted_fleets.py --source <Game-Fleets-8.json>`은 확정 ID 대조표에서 올드 이그니스를 제외한 7개 선단과 대표·출항 인원 명단을 게시합니다. 기존 148명의 원화·생산 트랙·3D·기본 역할·세력 필드는 변경하지 않습니다. 아루아와 쿠마나의 실제 출항 동료 3명씩은 선단 관계로 동료 필터에도 포함되며 NPC 기본 분류와 별도로 관리합니다. 홍길동은 홍진 편 관련 NPC이며 출항 명단과 나눠 표시합니다. 신규 인물 등록이나 원화 제작은 포함하지 않습니다. 기본 원화/생산 연결 재게시 뒤 이 단계를 실행합니다.

## 승인된 무명 일반 전투원

`python tools/publish_uncharted_art.py --troops-intake <Troops19-Approved-Intake.json>`은 승인된 해군·수군12/해적7의 고정 ID와 7권역, 전신19·버스트19의 SHA·크기·승인 상태를 검증한 뒤 기존 인물은 그대로 두고 추가합니다. 전신은 `artwork.fullbody`이며 Cover Art나 Royal Court V2 모델링 원화로 표시하지 않습니다. `ucUnit=line-troop` 유형과 기존 군종/세력/선단/생산 트랙 필터를 함께 사용할 수 있습니다. 선단 소속 없는 Full Pipeline 제작 예정이며 게임 모델·리깅·Unity 공개를 승인으로 간주하지 않습니다. 기존 제작 연결과 선단 publisher는 신규19를 유지합니다.

같은 intakeに `--modeling-source <RoyalCourtV2-Modeling-Sources.json>`를 추가하면 19명의 별도 모델링 원화를 부모 승인 전신 SHA·고정 ID·V01/SQ와 대조해 연결합니다. 원화는 제작 납품 상태이며 승인 전신/버스트와 구분합니다. 기존 게임 모델 공개 상태를 승격하거나 이미 진행된 제작 상태를 되돌리지 않습니다.

## Unassigned 동료 리스트

[Uncharted의 인물 유형에서 동료 후보 보기](https://skyhaven.genesisframeworks.com/?scope=uncharted&ucUnit=unassigned-companion#characters/uncharted)

선단 미배정 동료 후보 52명은 전신 원화만 등록합니다. 기존 DK 모델의 몸체와 다른 인물의 헤어를 조합하고 의상과 머리의 배색을 변경한 렌더입니다. 이름은 가칭입니다. 각 항목에는 별도 Uncharted ID와 몸체 출처 sourceId, 헤어 출처 hairSourceId가 있습니다. 세력과 선단을 지정하거나 제작·게임 적용을 승인하지 않습니다.

### RPG_Lab 실사 흉상

`python tools/publish_uncharted_art.py --rpg-lab-portraits <RPG-Lab-Portrait-Inputs.json>`는 스팀펑크 10명·Frontier Guild 14명·Harbor Town 12명의 설치 팩 Portrait를 기존 원화 ID에 연결합니다. 원본 PNG·SHA·Unity GUID를 대조하고 Uncharted의 **실사 흉상** 보기와 상세 확대·원본 링크에 표시합니다. 기존 전신·버스트와 각 캐릭터의 모델 링크는 보존합니다. 길드 의상 검수 5명은 원화와 실사 흉상을 열 수 있습니다.

`python tools/publish_uncharted_art.py --sprite-web-portraits <Sprite-Web-10.json>`는 스팀펑크 쿠마나 10명의 투명 PNG를 기존 카드에 추가합니다. V01/SQ 정면 원화·프리팹·모델의 해시를 대조하며, 상세와 갤러리에 Sprite 웹 납품 출처를 표시합니다. 실사 흉상은 전체 46장, 스팀펑크 20장입니다.
