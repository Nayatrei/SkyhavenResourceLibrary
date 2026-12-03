# 등록된 DK4 검토 후보

[DK4 Royal Court V2 3D 목록](https://skyhaven.genesisframeworks.com/?scope=remake&group=DK4RoyalCourtV2#characters)은 고정 actor ID 41명(주인공 7명·동료 34명)의 선택된 V01 SQ 정적 GLB를 연결합니다. 대응 전신 원화는 상세의 원화 탭에 있습니다. 목록의 이미지는 원화이며 모델 렌더나 리깅 통과 증거가 아닙니다.

GLB 41개에는 스킨이 없고 각각 텍스처 6개가 내장돼 있습니다. 별도 리깅 FBX 40명의 인계와 아미나의 오른쪽 소매 외형 보류는 원본 기록의 SHA·파일 시각과 함께 provenance로 보존합니다. 과거 인계 기록의 Unity 대기 상태를 현재 캐릭터 판정으로 표시하지 않습니다. 이 정적 GLB는 별도 FBX의 최신 리깅·Unity 판정이나 사용자 채택을 상속하지 않습니다.

`data/registered-characters.json`은 선택된 파일·SHA와 상태를 명시한 검토 후보 등록부입니다. 기존 캐릭터 목록·상세·3D 뷰어에서 읽으며, 일반 원본 목록 갱신과 별도로 보존합니다. 같은 actor의 최종 전용 기록이 응답해도 이 정적 검토 후보를 덮어쓰거나 중복 카드로 만들지 않습니다. 다른 캐릭터의 최종 API 동작은 유지합니다.

목록과 상세 메타데이터는 사이트에 보관하고 GLB·원화는 3DFactory의 정상 읽기 전용 URL을 참조합니다. 원본 모델·맵·이미지 복사, 개인 폴더 검색, 최종 전용 API의 승인 조건 변경은 하지 않습니다. 원본 호스트가 꺼져 있거나 권한 오류를 반환하면 실제 3D가 열렸다고 보고하지 않습니다.

파일 계약은 `/api/skyhaven/review-files/DK4RoyalCourtV2/<actor>/<해당 파일 SHA>/model.glb` 또는 `artwork.png`입니다. Skyhaven Origin을 보내는 익명 CORS만 사용합니다. 원화 이미지에는 `crossorigin="anonymous"`를 src보다 먼저 지정하며, 내려받기는 Origin 없는 직접 탐색 대신 CORS fetch와 고정 SHA 검증 후 Blob으로 저장합니다.

3DFactory에서 직접 제공하는 등록 자료는 별도 Comfy 서비스의 OFFLINE 판정으로 숨기지 않습니다. 뷰어의 로딩 화면은 렌더 프레임 또는 짧은 타이머 중 먼저 오는 쪽으로 대기를 끝내므로, 숨김 탭에서 rAF가 멈춰도 파일 요청이 시작됩니다. 백그라운드 WebGL 렌더 루프를 강제로 실행하지 않습니다.

최종 FBX 피드는 Remake에서 별도 ID로 표시합니다. 같은 컬렉션·이름의 Polygon 원본도 기존 ID·파일로 보존하며, 이름만으로 덮어쓰지 않습니다. 카드와 상세의 버전·품질은 최종 피드의 `productionVersion`·`quality`를 그대로 사용합니다. 내부 제작 진행이나 새 폴더가 있다는 이유로 최종 버전을 추정하지 않습니다. 최신 제작본이 빠져 있으면 최종 납품 등록 담당자가 피드 등록을 확인해야 하며, UI가 비공개 후보로 대체하지 않습니다.

BanditCamp V02/SQ 10명과 Village V03/SQ 12명의 추가 공개는 Factory의 후보별 TA 선정 매니페스트를 사용합니다. 최종본은 기존 `final-characters`, 검토 공개본은 별도 `/comfy/api/skyhaven/review-characters`에서 읽습니다. `<collection>-<character>-<version>-SQ` ID를 공통 `factory:` 라우트에 연결하고 기존 V01 ID·URL은 보존합니다. 같은 버전이 검토에서 최종으로 전환되면 최종 피드가 우선합니다.

검토 공개는 `검토 공개 · V0x SQ`로 표시하며 리깅·Unity·사용자 최종 판정으로 승격하지 않습니다. 모델·명시 맵은 정확한 Factory Origin과 `/api/skyhaven/review-files/<collection>/<character>/<SHA>/<name>`(또는 `/comfy` 별칭), 해시·크기·형식을 검증합니다. 뷰어와 고정 SHA CORS 다운로드를 그대로 사용하며, DK4 전용 정적 등록 검증기는 변경하지 않습니다. 실제 공개 수는 TA 판정과 운영 피드에 따라 달라지므로 22건 전체 통과를 가정하지 않습니다.

현재 정본 intake와 원화 manifest를 지정해 같은 게시 도구를 다시 실행합니다.

```text
python tools/publish_registered_characters.py --intake <RigQA-Intake.json> --art-manifest <RoyalCourtV2_FullBody/manifest.json>
```

도구는 41개 고정 ID, 선택 후보·버전·품질·GLB SHA, 정적/내장 리소스 구조, 대응 Concept 원화 SHA와 알려진 검수 상태를 확인한 후 JSON만 갱신합니다. 다른 그룹과 기존 자료는 보존합니다. 코드 검사·PR/main 통합·현재 호스팅 게시 후 41명과 원본 파일의 해시/CORS, 내장 텍스처, 실제 브라우저 미리보기를 확인합니다.

`tools/verify_registered_characters.py`는 담당자의 exact-file allowlist와 공개 URL의 82개 전체 바이트를 대조합니다. Node 22+의 기본 fetch와 Python/Pillow를 사용하며 최대 4개 파일만 동시에 검사합니다. Python-urllib에 대한 공개 edge 1010 응답을 사용자 에이전트 위장이나 인증 변경으로 우회하지 않습니다.
