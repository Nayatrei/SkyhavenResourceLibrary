# 등록된 DK4 검토 후보

[DK4 Royal Court V2 3D 목록](https://skyhaven.genesisframeworks.com/?scope=remake&group=DK4RoyalCourtV2#characters)은 고정 actor ID 41명(주인공 7명·동료 34명)의 선택된 V01 SQ 정적 GLB를 연결합니다. 대응 전신 원화는 상세의 원화 탭에 있습니다. 목록의 이미지는 원화이며 모델 렌더나 리깅 통과 증거가 아닙니다.

GLB 41개에는 스킨이 없고 각각 텍스처 6개가 내장돼 있습니다. 별도 리깅 FBX 40명의 인계와 아미나의 오른쪽 소매 외형 보류는 원본 기록의 SHA·파일 시각과 함께 provenance로 보존합니다. 과거 인계 기록의 Unity 대기 상태를 현재 캐릭터 판정으로 표시하지 않습니다. 이 정적 GLB는 별도 FBX의 최신 리깅·Unity 판정이나 사용자 채택을 상속하지 않습니다.

`data/registered-characters.json`은 선택된 파일·SHA와 상태를 명시한 검토 후보 등록부입니다. 기존 캐릭터 목록·상세·3D 뷰어에서 읽으며, 일반 원본 목록 갱신과 별도로 보존합니다. 같은 actor의 최종 전용 기록이 응답해도 이 정적 검토 후보를 덮어쓰거나 중복 카드로 만들지 않습니다. 다른 캐릭터의 최종 API 동작은 유지합니다.

목록과 상세 메타데이터는 사이트에 보관하고 GLB·원화는 3DFactory의 정상 읽기 전용 URL을 참조합니다. 원본 모델·맵·이미지 복사, 개인 폴더 검색, 최종 전용 API의 승인 조건 변경은 하지 않습니다. 원본 호스트가 꺼져 있거나 권한 오류를 반환하면 실제 3D가 열렸다고 보고하지 않습니다.

현재 정본 intake와 원화 manifest를 지정해 같은 게시 도구를 다시 실행합니다.

```text
python tools/publish_registered_characters.py --intake <RigQA-Intake.json> --art-manifest <RoyalCourtV2_FullBody/manifest.json>
```

도구는 41개 고정 ID, 선택 후보·버전·품질·GLB SHA, 정적/내장 리소스 구조, 대응 Concept 원화 SHA와 알려진 검수 상태를 확인한 후 JSON만 갱신합니다. 다른 그룹과 기존 자료는 보존합니다. 코드 검사·PR/main 통합·현재 호스팅 게시 후 41명과 원본 파일의 해시/CORS, 내장 텍스처, 실제 브라우저 미리보기를 확인합니다.
