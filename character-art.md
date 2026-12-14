# Character 원화 저장·게시

2026-10-28 사용자 변경: 원화 이미지는 복사해서 사이트에 보관한다. 이 예외는 Character Art Archive에만 적용한다. 운영 원본 서비스는 시작하거나 변경하지 않는다. 3D·모션·기타 구매 에셋은 기존 원본 연결 방식을 유지한다.

## 제작자가 저장할 폴더

Windows: `H:/Dropbox/10_Projects_Active/02.FinalResources/Library/Art/CharacterArtArchive/artwork`

Dropbox 상대 경로: `10_Projects_Active/02.FinalResources/Library/Art/CharacterArtArchive/artwork`

`<그룹>/<캐릭터ID>/<파일명>.png` 구조로 저장한다. 예: `Village/Elara/CA_Elara_Front_v005.png`. JPG·JPEG·WebP도 지원한다. 그룹은 Village, SteampunkTown, BanditCamp, Arcturus, DynamicRobot, BanditVillage, BanditWeapons이며 새 그룹도 폴더 이름으로 추가된다. 비교·후보 원화는 새 버전 파일로 넣고 기존 선정 파일을 덮어쓰지 않는다.

기존 보관함 150개 이미지와 69개 선정 항목·비교 6건을 복사하고 해시를 확인했다. 원본 UI DesignGuide 보관함은 보존했다. `catalog.json`은 기존 평가·선정·3D 연결 기준이며 새 파일을 넣을 때 수정할 필요가 없다. 같은 그룹/캐릭터 폴더의 새 이미지는 다음 게시 시 ‘미검토 원화’로 편입된다. 기존 대표 이미지·사용자 평가·3D 제작 승인을 자동 변경하지 않는다. `preview/`는 기존 작은 이미지 보관용이고 신규 이미지는 `artwork/`에만 넣는다.

## 게시 작업

사이트 저장소의 깨끗한 작업 브랜치에서 실행한다. Python 3.11+와 Pillow가 필요하다. 의존성: `py -3 -m pip install -r tools/requirements-character-art.txt`.

```powershell
py -3 tools/publish_character_art.py --source "H:/Dropbox/10_Projects_Active/02.FinalResources/Library/Art/CharacterArtArchive"
py -3 -m unittest discover -s tools -p test_publish_character_art.py
npm test
git diff --check
```

도구는 `artwork/catalog.json`, 해시로 이름을 정한 `artwork/media/` 복사본, `index.html`의 원화 게시 버전만 갱신한다. 원본 파일은 수정·삭제하지 않는다. 참조된 파일을 모두 검증하고 저장 중인 파일·원본 해시 변경·대상 충돌은 게시를 중단한다. 변경 없는 재실행은 같은 결과다. Git push, 서비스 실행, 이미지 생성, 자동 승인·삭제는 수행하지 않는다.

검사 후 일반 PR·main 병합·Pages 배포를 마쳐야 사이트에 나타난다. 브라우저 Refresh는 마지막 게시본을 읽으며 Dropbox의 새 파일을 업로드하지 않는다. 저장 후 게시 요청을 해야 한다. 원화 정적 경로와 버전은 사이트 배포 설정에 있어 기존 원본 서비스의 목록 게시가 실행되어도 원화 이미지가 원본 서비스 의존으로 돌아가지 않는다. 3D 상세의 원화 연결도 같은 정적 목록을 사용한다.


## 최종 원화의 특정 팩만 갱신

원화팀 final-only catalog와 production-selection의 identity·원본 경로·SHA가 일치하는 기존 팩만 게시합니다. 예: `py -3 tools/publish_character_art.py --source "H:/Dropbox/10_Projects_Active/CelestialCycle UI DesignGuide/12_캐릭터 원화·3D 제작" --pack Village`. 다른 팩과 비교 기록은 유지하며 이전 게시 항목은 catalog의 publicationHistory에 보존합니다. 원화 정본과 기존 생산 입력은 수정하지 않습니다.

## 프로젝트 캐릭터·Common 장비 대조 게시

`tools/reconcile_character_packs.py`는 위 final-only publisher를 재사용해 BanditCamp 확정 원화를 갱신하고, 기존 원화에 고정 인물 ID·검수된 버스트·현재 Prefab GUID/모델 SHA를 연결합니다. 원화와 프로젝트 바인딩을 먼저 검증하며, 모델을 복사하거나 공개 권한을 부여하지 않습니다. 공개 모델은 기존 3DFactory 최종·검토 피드만 사용합니다. 파일이 있어도 공개 피드에 없는 인물은 원화·준비 상태로 표시합니다. 원화의 V04와 최종 피드의 V01 등 서로 다른 버전을 합치지 않습니다.

```powershell
py -3 tools/reconcile_character_packs.py `
  --project "K:/Unity Projects Personal/RPG_Lab" `
  --art-source "H:/Dropbox/10_Projects_Active/CelestialCycle UI DesignGuide/12_캐릭터 원화·3D 제작" `
  --archive "H:/Dropbox/10_Projects_Active/02.FinalResources/Library/Art/CharacterArtArchive" `
  --expansion "K:/codex/Teams/Character/04-records/village-bandit-expansion-art-20261212" `
  --bust-qa "K:/codex/Teams/Concept/04-records/village-bandit-bust-20261212/verification.json" `
  --weapons "K:/codex/Teams/Character/01-work/generic-equipment-generations-20261203" `
  --links "K:/codex/Teams/Character/04-records/skyhaven-rpg-lab-art-links-20261214" `
  --kumana "K:/codex/Teams/Character/04-records/uncharted-kumana-steampunk-sd-20261203" `
  --receipt "<개인 작업 기록 폴더>/source-verification.json"
```

Common은 200개 기획 ID(창 70·칼 80·화승총풍 소품 50)입니다. 길이 등을 포함한 납품 GLB 410종은 같은 디자인의 옵션이며 별도 410개 캐릭터로 올리지 않습니다. 20장 원화의 행·열을 카드에서 표시하며 원본 시트를 그대로 보관합니다. 기존 BanditWeapons 12개 및 기존 원화 ID·URL을 보존합니다. 공개 JSON에는 로컬 절대 경로를 넣지 않고 제품명·GUID·SHA만 기록합니다. 자세한 경로 대조는 비공개 receipt에 남습니다.

2026-12-14 표시 교정: 신작 도적단 6명은 Body-Inputs의 무장 없는 정면을 게시합니다. Bram/Hazel은 V04만 남기고 구형 원화 링크는 V04 별칭으로 연결합니다. 구형 원화 이력은 비공개 검증 기록과 Git에 보존하며, 해당 교정에서 무참조가 된 정적 미디어만 사이트에서 제거합니다. 쿠마나 SD10은 SteampunkTown 원화에 합류하며 현재 20개 Prefab/참조 FBX를 GUID와 SHA로 대조합니다. 원화 선정 문구는 같은 이미지 SHA의 최종 선정 근거만 반영하고 모델 승인으로 전파하지 않습니다.
# 무기·로봇 제작 연결

상단 Weapons의 직접 주소는 `#weapons`입니다. 유형 pill과 컬렉션 pill, 검색을 함께 적용합니다. Common 200개 디자인과 BanditWeapons 12개(화살·볼트 포함)는 기존 ID를 유지합니다. 이전 `?artPack=Common#characters/art` 및 BanditWeapons 주소도 무기 목록으로 연결합니다. 일반 캐릭터 원화에는 무기를 중복 표시하지 않습니다. Common 상세에서 실제 Prefab GUID와 참조 모델 SHA, 한 디자인의 길이 옵션을 확인합니다.

DynamicRobot은 현재 Factory 최종 피드의 제작 원화 3종과 RobotCompany 팀 원화 10종으로 나눕니다. 팀 로봇의 기본 모델 링크는 각 부서의 기존 Live Office 페이지이며 GLB 링크는 별도 제공합니다. 해당 공개 GLB를 Skyhaven에 복사하거나 내부 미리보기로 임베드하지 않습니다. 모델 원화와 3/4 실제 캡처는 별도로 표시합니다.

기존 팩 게시 후 다음 제작 연결 단계를 실행합니다. 입력은 지정 담당자가 확정한 `Uncharted-Model-Art-Crosswalk.json`, `Castile-Bust-Delivery.json`, `DynamicRobot-Final-Art-Crosswalk.json`, `RobotCompany-Team-Art-Crosswalk.json`, `RobotCompany-Office-Links.json`입니다. 모든 이미지·제작 모델 원본 SHA와 공개 팀 모델 SHA, 팀 페이지의 부서 계약을 검사한 다음 정적 원화와 메타데이터만 게시합니다. 실패하면 수동 출력 교체로 우회하지 않습니다.

```powershell
python tools/link_production_art.py --sources <확정-교차대조-폴더> --receipt <비공개-검증기록.json>
python -m unittest discover -s tools -p 'test_publish*.py'
npm test
```
