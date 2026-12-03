# Uncharted 원화 등록

캐릭터 메뉴의 **Uncharted 원화**는 `#characters/uncharted`에서 엽니다. 기본은 Cover Art와 Bust를 나란히 보는 화면이며, 각각만 보는 모드도 제공합니다. 없는 흉상은 다른 이미지로 대체하지 않고 ‘미등록 · 추가 예정’으로 표시합니다.

## 인물 분류

`protagonistId`는 어느 주인공 선단의 이야기인지, `factionId`는 실제 소속 세력인지 구분합니다. 지역이나 선단 이름을 확정된 세력명으로 간주하지 않습니다. 현재 확인된 활빈당 외 소속은 ‘세력 미정’입니다.

`role`은 `protagonist`(주인공), `companion`(동료), `npc`(NPC)입니다. NPC는 현재 빈 분류지만 같은 카탈로그에 인물을 추가하면 기존 화면에서 사용할 수 있습니다. 주인공 선단 분류에는 원화가 아직 선정되지 않은 주인공을 미리 둘 수 있습니다. 엘리자베스 후드는 V06 커버·흉상 제작 전달본으로 연결하며, 별도 사용자 채택으로 표시하지 않습니다. 시스터 안나는 V02를 현행으로 연결하고 V01 원본과 이전 게시 파일은 보존합니다. 이전 A–D 후보는 이 게시에 포함하지 않습니다.

각 인물은 고유한 `id`를 유지합니다. 이름이 바뀌어도 ID를 바꾸지 않으며, 웹 전용 ID를 게임 적용이나 게임의 고정 ID로 취급하지 않습니다. `ucLeader`, `ucRole`, `ucFaction`, `ucView` URL 매개변수로 선택을 복원하며 확대 원화는 `#characters/uncharted/<id>`로 엽니다.

## 추가·게시

작성용 `catalog-source.json`은 원화 원본 경로와 SHA를 보관하는 비공개 자료입니다. 기존 등록 항목을 유지하고 신규 인물만 추가합니다. 공개 데이터의 항목은 다음과 같습니다.

```json
{
  "id": "new-port-npc",
  "name": "새 항구 인물",
  "nameEn": "",
  "role": "npc",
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
