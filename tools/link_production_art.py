"""Bind explicitly delivered production art to existing public identities (no model copies)."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import urllib.request
from PIL import Image


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))


def sha(path):
    result = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for block in iter(lambda: stream.read(4*1024*1024), b''):
            result.update(block)
    return result.hexdigest()


def attach_previews(people, previews):
    # An explicit release list is the only source of Unity previews. A delivery is not a release.
    ids = {v['id'] for v in previews}
    already_published = {key for key, person in people.items() if person.get('production', {}).get('publicationKind') == 'unity-preview'}
    if not previews or len(ids) != len(previews) or len({v['sha256'] for v in previews}) != len(previews) or not already_published <= ids:
        raise ValueError('Release list must preserve existing previews and use distinct IDs and hashes')
    for preview in previews:
        key = preview['id']
        person = people[key]
        digest = preview['sha256']
        expected = f'https://comfy.genesisframeworks.com/comfy/skyhaven/files/Library/Characters/UC-{key}/Web/{digest}.glb'
        if (not re.fullmatch('[a-z0-9-]+',key) or not re.fullmatch('[a-f0-9]{64}',digest)
                or not re.fullmatch('[a-f0-9]{64}',preview['sourceHash']) or preview['url']!=expected
                or preview['art']!=person['artwork']['modeling']['sourceHash']
                or type(preview['bytes']) is not int or preview['bytes']<=0):
            raise ValueError('Unity preview identity or content mismatch: '+key)
        model = {k:preview[k] for k in ('sha256','bytes','sourceHash','art')}
        note = 'RPG_Lab 프리팹에 연결된 모델을 웹용 GLB로 변환했습니다. 게임 내 동작과 최종 품질 검수는 별도입니다.'
        if 'sourceProject' in preview:
            change = preview.get('changeset')
            if preview['sourceProject']!='CharacterViewer' or type(change) is not int or change<=0:
                raise ValueError('Invalid CharacterViewer preview provenance: '+key)
            model.update(sourceProject=preview['sourceProject'],changeset=change)
            note = f'CharacterViewer cs{change} 승인 프리팹의 웹 미리보기입니다. RPG_Lab 설치 대기 중입니다.'
        if key in already_published:
            if any(person['production']['webModel'].get(k)!=v for k,v in model.items()) or person['production']['publicModelUrl'] != expected:
                raise ValueError('Published preview differs: '+key)
            continue
        person['production'].update(publicationKind='unity-preview',publicModelUrl=expected,
            webModel=model,note=note)


def append_unity_previews(site, release, receipt):
    site = Path(site)
    output = site/'artwork/uncharted.json'
    catalog = read(output)
    people = {person['id']:person for person in catalog['characters']}
    prior = {key:dict(id=key,url=p['production']['publicModelUrl'],**p['production']['webModel'])
             for key,p in people.items() if p.get('production',{}).get('publicationKind')=='unity-preview'}
    batch = read(release)
    if not batch or len({item['id'] for item in batch}) != len(batch):
        raise ValueError('Expected distinct verified releases')
    additions = []
    for item in batch:
        key = item['id']
        if key in prior:
            if any(item.get(field) != value for field,value in prior[key].items()):
                raise ValueError('Refusing to replace a published preview: '+key)
        else:
            if people[key]['production'].get('publicModelUrl'):
                raise ValueError('Refusing to replace a published preview: '+key)
            additions.append(item)
    attach_previews(people, [*prior.values(), *additions])
    catalog['counts']['publicModels'] = sum(bool(p.get('production', {}).get('publicModelUrl')) for p in people.values())
    revision = write_roster(site, catalog)
    result = dict(added=[item['id'] for item in additions],publicModels=catalog['counts']['publicModels'],revision=revision)
    Path(receipt).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    return result


def write_roster(site, catalog):
    output = site/'artwork/uncharted.json'
    body = json.dumps(catalog,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    revision = hashlib.sha256(body.encode()).hexdigest()
    index = site/'index.html'
    html = index.read_text(encoding='utf-8')
    match = re.search(r'(<script type="application/json" id="skyhaven-deployment">)(.*?)(</script>)',html,re.S)
    spec = json.loads(match[2])
    spec['unchartedArt']['revision'] = revision
    output.write_text(body,encoding='utf-8',newline='\n')
    index.write_text(html[:match.start(2)]+json.dumps(spec,ensure_ascii=False)+html[match.end(2):],encoding='utf-8',newline='\n')
    return revision


def publish_shared_previews(site, release, receipt):
    site = Path(site)
    catalog = read(site/'artwork/uncharted.json')
    people = {person['id']:person for person in catalog['characters']}
    batch = read(release)
    troop_ids = {p['id'] for p in people.values() if p.get('unitGrade')=='line-troop'}
    kumana = {'uc-kumana-seraphis-mile', 'uc-kumana-kairen-vask', 'uc-kumana-riona-redwyn', 'uc-kumana-elian-crowe'}
    if len(troop_ids)!=19 or len(batch)!=23 or {row['id'] for row in batch}!=troop_ids|kumana or len({row['sha256'] for row in batch})!=len(batch):
        raise ValueError('Expected the 19 current troops and the four verified CharacterViewer entries')
    for row in batch:
        key = row['id']
        person = people[key]
        production = person['production']
        digest = row['sha256']
        is_troop = key in troop_ids
        kind = 'production-preview' if is_troop else 'unity-preview'
        url = f'https://comfy.genesisframeworks.com/comfy/skyhaven/files/Library/Characters/UC-{key}/Web/{digest}.glb'
        if (row['publicationKind']!=kind or row['http']!=200 or row['cors'] not in ('https://skyhaven.genesisframeworks.com','*')
                or row['url']!=url or any(not re.fullmatch('[a-f0-9]{64}', row[field]) for field in ('sha256','sourceHash','art'))
                or type(row['bytes']) is not int or row['bytes']<=0 or row['art']!=person['artwork']['modeling']['sourceHash']
                or production['identityId']!=key or row['candidate'] not in ('C01','C02')):
            raise ValueError('Verified release identity differs: '+key)
        model = {field:row[field] for field in ('sha256','bytes','sourceHash','art')}
        if is_troop:
            if (row['sourceHash']!=digest or production['candidate']!=row['candidate'] or
                    not any(file['kind']=='staticGLB' and file['sourceHash']==digest and file['bytes']==row['bytes'] for file in production['files'])):
                raise ValueError('Shared preview must match the selected static delivery: '+key)
            group = {'navy':'해군 일반 전투원','pirate':'해적 일반 전투원'}[person['role']]
            note = '선택 정적 모델을 공개했습니다. 손 최종 검수 중이며 게임 반영은 대기 중입니다.'
        else:
            change = 228 if key=='uc-kumana-riona-redwyn' else 227
            if row['sourceProject']!='CharacterViewer' or row['changeset']!=change or row['candidate']!='C02':
                raise ValueError('CharacterViewer installation revision differs: '+key)
            model.update(sourceProject=row['sourceProject'],changeset=change)
            group = 'SteampunkTown'
            note = f'CharacterViewer cs{change} 프리팹의 FBX를 웹용 GLB로 변환했습니다.'
        prior = production.get('publicModelUrl')
        if prior and (prior!=url or production['webModel']!=model or production['publicationKind']!=kind):
            raise ValueError('Refusing to replace an existing published model: '+key)
        production.update(publicationKind=kind,publicModelUrl=url,webModel=model,candidate=row['candidate'],note=note)
        person.setdefault('skyhaven',dict(name=person['name'],group=group))
    catalog['counts']['publicModels'] = sum(bool(p.get('production', {}).get('publicModelUrl')) for p in people.values())
    result = dict(shared=len(batch),publicModels=catalog['counts']['publicModels'],revision=write_roster(site,catalog))
    Path(receipt).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    return result


def publish(site, sources, receipt, unity_models=None):
    site, sources = Path(site), Path(sources)
    cast = read(sources/'Uncharted-Model-Art-Crosswalk.json')
    finals = read(sources/'DynamicRobot-Final-Art-Crosswalk.json')
    teams = read(sources/'RobotCompany-Team-Art-Crosswalk.json')
    office = {m['id']:m for m in read(sources/'RobotCompany-Office-Links.json')['members']}
    busts = read(sources/'Castile-Bust-Delivery.json')
    uc, archive = read(site/'artwork/uncharted.json'), read(site/'artwork/catalog.json')
    files, verified, responses = {}, [], []

    def check(source):
        path = Path(source['path'])
        expected = source['sha256']
        if not re.fullmatch('[a-f0-9]{64}', expected) or sha(path)!=expected:
            raise ValueError('Production source changed: '+str(path))
        verified.append(dict(path=str(path), sha256=expected, bytes=path.stat().st_size))
        return path

    def image(source, project='uncharted', status='delivered'):
        path = check(source)
        if path.suffix.lower() not in {'.png','.jpg','.jpeg','.webp'}:
            raise ValueError('Unsupported artwork')
        with Image.open(path) as opened:
            width, height = opened.size
            opened.verify()
        relative = 'artwork/'+('media' if project=='archive' else project+'/media')+'/'+source['sha256']+path.suffix.lower()
        if (site/relative).exists() and sha(site/relative)!=source['sha256']:
            raise ValueError('Media collision')
        files[relative] = path
        if project=='archive':
            return dict(path=path.name,url='/'+relative,storage='site',sourceHash=source['sha256'],size=path.stat().st_size),width,height
        return dict(url=relative,sourceHash=source['sha256'],mediaHash=source['sha256'],width=width,height=height,status=status,storage='site')

    def model(source, kind):
        path = check(source)
        return dict(kind=kind,name=path.name,sourceHash=source['sha256'],bytes=path.stat().st_size)

    people = {person['id']:person for person in uc['characters']}
    previews = read(unity_models) if unity_models else [
        dict(id=key,url=p['production']['publicModelUrl'],**p['production']['webModel'])
        for key,p in people.items() if p.get('production',{}).get('publicationKind')=='unity-preview']
    if len(cast['members'])!=74 or len({m['publicId'] for m in cast['members']})!=74:
        raise ValueError('Expected 74 explicit production identities')
    for member in cast['members']:
        key = member['publicId']
        if key not in people:
            if member['existingCard']:
                raise ValueError('Existing Uncharted identity missing: '+key)
            faction = 'hwalbindang' if key=='uc-gildong-00' else 'arua' if key.startswith('uc-arua-') else 'kumana'
            if not any(f['id']==faction for f in uc['factions']):
                uc['factions'].append(dict(id=faction,name={'arua':'아루아','kumana':'쿠마나'}[faction]))
            people[key] = dict(id=key,name=member.get('nameKo') or member['name'],nameEn=member.get('nameEn') or member['name'],
                role='npc',roleLabel='홍길동 · 활빈당' if key=='uc-gildong-00' else '아루아 세력' if faction=='arua' else '쿠마나 세력',
                protagonistId='uc-hong-jin' if key=='uc-gildong-00' else '',factionId=faction,
                region='율도국 편' if key=='uc-gildong-00' else '세력 캐릭터',summary='',
                artwork={mode:image(member[mode],status='delivered') for mode in ('cover','bust')})
        person = people[key]
        if not member['existingCard']:
            for mode in ('cover','bust'):
                incoming = image(member[mode])
                if person['artwork'][mode]['sourceHash']!=incoming['sourceHash']:
                    raise ValueError('Published new cast artwork differs from source')
        if person.get('productionTrack')=='art-only':
            raise ValueError('Art-only character has a model delivery: '+key)
        person['productionTrack'] = 'full'
        modeling = image(member['modelingArt'])
        current = person.get('production', {})
        if current.get('publicationKind')=='unity-preview' and current['webModel'].get('sourceProject')=='CharacterViewer':
            if current['identityId']!=member['id'] or modeling['sourceHash']!=current['webModel']['art']:
                raise ValueError('CharacterViewer preview identity or artwork differs: '+key)
            continue
        person['artwork']['modeling'] = modeling
        person['production'] = dict(identityId=member['id'],version=member['version'],quality=member['quality'],
            candidate=member['candidate'],status=member['status'],publicationKind='unpublished',
            publicModelUrl=None,files=[model(member[k],k) for k in ('staticGLB','staticFBX','rigFBX') if member.get(k)],
            note='제작 납품 기록 · 공개 3D 연결 대기. 리깅 검토와 Unity 실행 판정은 별도입니다.')
    for member in busts['members']:
        person = people[member['publicId']]
        if person['artwork'].get('bust') and person['artwork']['bust']['sourceHash']!=member['delivery']['sha256']:
            raise ValueError('Would replace an existing Castile bust')
        person['artwork']['bust'] = image(member['delivery'],status='review-art')
    uc['characters'] = list(people.values())
    uc['counts'] = dict(characters=len(people),covers=sum(bool(p['artwork'].get('cover')) for p in people.values()),
        busts=sum(bool(p['artwork'].get('bust')) for p in people.values()),modeling=sum(bool(p['artwork'].get('modeling')) for p in people.values()),
        production=sum(bool(p.get('production')) for p in people.values()))
    troop_count=sum(p.get('unitGrade')=='line-troop' for p in people.values())
    troop_modeling=sum(p.get('unitGrade')=='line-troop' and bool(p['artwork'].get('modeling')) for p in people.values())
    companions=sum(p.get("unitGrade")=="unassigned-companion" for p in people.values())
    if troop_modeling not in {0,19} or troop_count not in {0,19} or uc['counts']!=dict(characters=148+troop_count+companions,covers=26,busts=148+troop_count,modeling=74+troop_modeling,production=74+troop_count):
        raise ValueError('Unexpected Uncharted coverage: '+str(uc['counts']))

    if troop_count or companions:uc['counts']['fullBodies']=troop_count+companions
    attach_previews(people,previews)
    uc['counts']['publicModels'] = sum(bool(p.get('production', {}).get('publicModelUrl')) for p in people.values())

    retired = set(finals['retireArtIds'])
    archive['items'] = [item for item in archive['items'] if item['id'] not in retired and not item.get('productionFamily') in {'factory-robot','robot-company'}]
    # Preserve old bookmarks without listing the three Factory studies as departments.
    archive['legacyRobotArt'] = []
    for member in finals['members']:
        descriptor,width,height = image(member['art'],'archive')
        model_file = model(member['model'],'staticFBX')
        archive['legacyRobotArt'].append(dict(id='DynamicRobot:'+member['id'],identityId=member['id'],assetId=member['publicId'],
            name=member['display'],pack='DynamicRobot',package='DynamicRobot · Factory 납품 3종',game='skyhaven',
            role='제작 원화',version=member.get('production','V01/SQ'),width=width,height=height,
            original=descriptor,preview=descriptor,productionFamily='factory-robot',productionModel=model_file,
            **({'modelCapture':image(member['preview'],'archive')[0]} if member.get('preview') else {}),
            status='공개 최종 FBX 연결',approvalKind='production-reference',reason='현재 공개 모델의 제작 입력 원화입니다. 원화와 모델 검증 범위는 별도입니다.'))
    for member in teams['members']:
        descriptor,width,height = image(member['art'],'archive')
        static_file = model(member['staticFBX'],'staticFBX')
        public = member['publicAnimatedGLB']
        page = office[member['id']]
        if page['department']!=member['department'] or page['asset']!=public or not re.fullmatch(r'https://www\.genesisframeworks\.com/team/[a-z-]+\.html',page['viewUrl']):
            raise ValueError('Office identity or model mismatch')
        with urllib.request.urlopen(page['viewUrl'],timeout=45) as response:
            page_body = response.read().decode('utf-8')
            department = page['viewUrl'].rsplit('/',1)[1].removesuffix('.html')
            if 'data-office-host' not in page_body or 'data-department="'+department+'"' not in page_body:
                raise ValueError('Wrong Live Office department page')
        url = public['url']
        if not re.fullmatch(r'https://www\.genesisframeworks\.com/uploads/team/models/[a-z-]+-animated\.glb\?v=[a-f0-9]{12}',url):
            raise ValueError('Unregistered Live Office model URL')
        with urllib.request.urlopen(urllib.request.Request(url,headers={'Origin':'https://skyhaven.genesisframeworks.com'}),timeout=45) as response:
            data = response.read()
            cors = response.headers.get('Access-Control-Allow-Origin')
        if hashlib.sha256(data).hexdigest()!=public['sha256'] or len(data)!=public['bytes'] or data[:4]!=b'glTF':
            raise ValueError('Live Office model changed: '+member['id'])
        responses.append(dict(id=member['id'],url=url,sha256=public['sha256'],bytes=len(data),cors=cors))
        archive['items'].append(dict(id='RobotCompany:'+member['id'],identityId=member['id'],assetId='office:'+member['id'],
            name=member['id'].split('_',1)[1],pack='DynamicRobot',package='RobotCompany · 팀 로봇 10종',game='skyhaven',
            role=member['department']+' 팀',version=member['modelVersion'],width=width,height=height,
            original=descriptor,preview=descriptor,productionFamily='robot-company',productionModel=static_file,
            publishedModel={**public,'provider':'live-office','extension':'glb','name':url.split('/')[-1].split('?')[0],'externalOnly':True,'viewUrl':page['viewUrl']},
            status='Live Office 공개 애니메이션 모델',approvalKind='production-reference',
            reason='팀별 제작 원화와 기존 Live Office 공개 모델을 연결합니다. 3DFactory 최종 승격과 Unity Humanoid 판정은 별도입니다.'))
    robots = [i for i in archive['items'] if i['pack']=='DynamicRobot']
    if len(robots)!=10 or len({i['id'] for i in robots})!=10 or not all(i.get('productionFamily')=='robot-company' for i in robots):
        raise ValueError('Expected ten distinct department robots')
    archive['counts'] = dict(items=len(archive['items']),characters=sum(i['pack'] not in {'Common','BanditWeapons'} for i in archive['items']),equipment=212)
    archive['packs']['DynamicRobot']['description'] = 'RobotCompany · 부서별 로봇 10종'
    # Source and public model verification above completes before publishing any output.
    for relative,path in files.items():
        target = site/relative
        target.parent.mkdir(parents=True,exist_ok=True)
        if sha(path)!=Path(relative).stem:raise ValueError('Artwork source changed during publication')
        if not target.exists():shutil.copy2(path,target)
        if sha(target)!=Path(relative).stem:raise ValueError('Artwork copy failed')
    html = (site/'index.html').read_text(encoding='utf-8')
    match = re.search(r'(<script type="application/json" id="skyhaven-deployment">)(.*?)(</script>)',html,re.S)
    spec = json.loads(match[2])
    revisions = {}
    for filename,payload,key in [('uncharted.json',uc,'unchartedArt'),('catalog.json',archive,'characterArt')]:
        body = json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
        (site/'artwork'/filename).write_text(body,encoding='utf-8',newline='\n')
        revisions[key] = hashlib.sha256(body.encode()).hexdigest()
        spec[key]['revision'] = revisions[key]
    (site/'index.html').write_text(html[:match.start(2)]+json.dumps(spec,ensure_ascii=False)+html[match.end(2):],encoding='utf-8',newline='\n')
    record = dict(uncharted=uc['counts'],robots=len(robots),files=verified,publicModels=responses,revisions=revisions)
    Path(receipt).write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf-8')
    return {k:v for k,v in record.items() if k not in {'files','publicModels'}}


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site',type=Path,default=Path(__file__).resolve().parents[1])
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--sources',type=Path)
    source.add_argument('--publish-shared-previews',type=Path,help='Publish the explicit shared troop and CharacterViewer models')
    source.add_argument('--append-unity-previews',type=Path,help='Append verified Unity project web releases to the existing catalog')
    parser.add_argument('--unity-models',type=Path,help='Complete verified RPG_Lab web release list')
    parser.add_argument('--receipt',type=Path,required=True)
    args = parser.parse_args()
    if args.publish_shared_previews:
        print(json.dumps(publish_shared_previews(args.site,args.publish_shared_previews,args.receipt),ensure_ascii=False))
    elif args.append_unity_previews:
        print(json.dumps(append_unity_previews(args.site,args.append_unity_previews,args.receipt),ensure_ascii=False))
    else:
        print(json.dumps(publish(args.site,args.sources,args.receipt,args.unity_models),ensure_ascii=False))
