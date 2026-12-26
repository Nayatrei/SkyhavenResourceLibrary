# Skyhaven 전용 브랜딩

현재 앱 아이콘은 승인된 Genesis 유리 버전 `genesis-glass-20261226/apps/skyhaven`입니다. 중앙 정본의 `DOMAINS.json`에서 Skyhaven 키를 확인하고 `ICONS.json`의 SHA-256과 일치하는 파일 10개를 변형 없이 가져옵니다.

favicon ICO/16/32/48, touch 180, 앱 192/512/1024, maskable 192/512를 제공합니다. 헤더도 같은 192 아이콘을 사용합니다. HTML과 manifest의 캐시 버전은 `20261226-glass1`입니다. 설치 정체성인 manifest id·scope·start_url은 유지합니다.

재반영 명령(Python 표준 라이브러리만 사용):

```powershell
py -3 tools/build_branding.py "H:/Dropbox/10_Projects_Active/BrandIdentity/assets/app-icons/genesis-glass-20261226"
```

공개 파일의 SHA와 정본 파일 SHA는 `asset-sources.json`에 기록합니다. `source/`, `icon-64.png`, `mascot.webp`는 과거 제작 이력이며 현재 HTML·manifest에서 사용하지 않습니다. 예전 성탑과 로봇 원본·프롬프트는 보존합니다.
