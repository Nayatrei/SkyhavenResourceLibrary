"""Publish existing pack art and read-only Unity bindings; never publish local models."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess

from PIL import Image
from publish_character_art import digest, publish_final_pack


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))


def unity_file(path, project):
    path = path.resolve()
    relative = path.relative_to(project.resolve()).as_posix()
    meta = path.with_name(path.name+'.meta')
    match = re.search(r'^guid: ([a-f0-9]{32})$', meta.read_text(encoding='utf-8-sig'), re.M)
    if not match:
        raise ValueError('Missing Unity GUID: '+relative)
    return dict(path=relative, guid=match[1], sourceHash=digest(path), size=path.stat().st_size)


def prefab_binding(prefab, project, models):
    binding = unity_file(prefab, project)
    refs = set(re.findall(r'guid: ([a-f0-9]{32})', prefab.read_text(encoding='utf-8-sig')))
    linked = [v for k, v in models.items() if k in refs]
    if not linked:
        raise ValueError('No canonical model reference: '+str(prefab))
    return dict(prefab=binding, models=linked)


def reconcile(site, project, art_source, archive, expansion, bust_qa, weapons, links, kumana, receipt):
    site, project = Path(site).resolve(), Path(project).resolve()
    art_source, archive, expansion, weapons = map(Path, (art_source, archive, expansion, weapons))
    output = site/'artwork/catalog.json'
    before = read(output)
    # The established final-only publisher checks both curated art and production selection.
    result, files = publish_final_pack(art_source, site, 'BanditCamp', write=False)
    items = {i['id']: i for i in result['items']}
    evidence = []
    selected_steam,_ = publish_final_pack(art_source, site, 'SteampunkTown', write=False)
    for selected in selected_steam['items']:
        if selected['pack']=='SteampunkTown' and selected['id'] in items:
            current = items[selected['id']]
            if selected['original']['sourceHash']!=current['original']['sourceHash']:
                raise ValueError('Steampunk accepted artwork differs from its existing image')
            current.update({key:selected[key] for key in ['status','approvalKind','reason']})

    def public_binding(binding):
        def descriptor(file):
            return {**{k:v for k,v in file.items() if k!='path'}, 'name':Path(file['path']).name}
        return {k:[descriptor(f) for f in v] if isinstance(v,list) else descriptor(v) for k,v in binding.items()}

    def image(path, expected):
        path = Path(path)
        sha = digest(path)
        if sha != expected:
            raise ValueError('Source image hash changed: '+str(path))
        with Image.open(path) as opened:
            opened.verify()
        relative = 'artwork/media/'+sha+path.suffix.lower()
        files[relative] = (path, sha)
        return dict(path=path.name, url='/'+relative, storage='site', sourceHash=sha, size=path.stat().st_size)

    packs_root = project/'Assets/CelestialCycle/Character System/Content Packs'
    pack_folders = {'Village':'01.Village', 'BanditCamp':'02.BanditCamp_SQ', 'HarborTown':'06.HarborTown', 'Common':'10.Props', 'SteampunkTown':'03.Steampunk_SQ'}
    bindings = {}
    for pack, folder in pack_folders.items():
        root = packs_root/folder
        model_dir, prefab_dir = ('Model','Prefab') if pack=='Common' else ('Models','Prefabs')
        models = [unity_file(p, project) for p in sorted((root/model_dir).glob('*.fbx'))]
        model_index = {m['guid']:m for m in models}
        for prefab in sorted((root/prefab_dir).glob('*.prefab')):
            key = prefab.stem.removeprefix('PF_')
            if pack=='HarborTown':
                key = key.removesuffix('_SQ')
            binding = prefab_binding(prefab, project, model_index)
            portrait = root/'Portrait'/f'{key}.png'
            if portrait.exists():
                binding['portrait'] = unity_file(portrait, project)
            bindings[(pack,key)] = binding

    # The producer's fixed-ID mapping is a cross-check, not permission to publish its local paths.
    links = Path(links)
    producer_characters = read(links/'Characters.json')
    producer_weapons = read(links/'Common-Weapons.json')
    producer_steam = read(links/'Steampunk-Unity-Bindings.json')['members']
    expected = [i['prefab'] for i in producer_characters['installed']]
    expected += [v['localPrefab'] for i in producer_weapons['designs'] for v in i['variants'] if v.get('localPrefab')]
    expected += [i['prefab'] for i in producer_steam]
    by_guid = {v['prefab']['guid']:v for v in bindings.values()}
    if len(expected)!=256 or len(by_guid)!=256:
        raise ValueError('Expected exactly 56 character and 200 equipment prefab bindings')
    for prefab in expected:
        current = by_guid[prefab['guid']]['prefab']
        if current['sourceHash']!=prefab['sha256'] or (project/current['path']).resolve()!=Path(prefab['path']).resolve():
            raise ValueError('Producer prefab evidence changed: '+prefab['filename'])
    for member in producer_steam:
        current = bindings[('SteampunkTown',member['id'])]
        if {(m['guid'],m['sourceHash']) for m in current['models']}!={(m['guid'],m['sha256']) for m in member['models']}:
            raise ValueError('Steampunk actual FBX GUID/SHA changed: '+member['id'])

    # Verify existing full-body artwork against its authoritative source, retaining decisions.
    source_items = {i['id']:i for i in read(art_source/'catalog.json')['items']}
    archive_items = {i['id']:i for i in read(archive/'catalog.json')['items']}
    robot = source_items['DynamicRobot']
    current_robot = items.get('Dynamic_Robot_Original_Soft')
    if current_robot:
        if not robot.get('humanFinal') or digest(art_source/robot['original'])!=robot['sha256'] or robot['sha256']!=current_robot['original']['sourceHash']:
            raise ValueError('Existing DynamicRobot image does not match the accepted source')
        current_robot.update({key:robot[key] for key in ['status','approvalKind','reason']})
    for item in items.values():
        if item['pack'] not in {'Village','BanditCamp','HarborTown','SteampunkTown'}:
            continue
        key = item.get('identityId') or item['id'].removeprefix('HarborTown:')
        if key.endswith('-V04'):
            key = key[:-4]
        item['identityId'] = key
        item['assetId'] = 'character:'+key if item['pack']!='HarborTown' else 'character:HarborTown:'+key
        if (item['pack'],key) in bindings:
            item['unity'] = public_binding(bindings[(item['pack'],key)])
        source = source_items.get(item['id']) or archive_items.get(item['id'])
        if source:
            original = source['original']
            root = art_source if source['id'] in source_items else archive
            path = root/(original if isinstance(original,str) else original['path'])
            if digest(path)!=item['original']['sourceHash']:
                raise ValueError('Published source does not match canonical art: '+item['id'])
            evidence.append(dict(id=item['id'], role='full-body', path=str(path), sha256=digest(path)))

    brief_path = expansion/'Village-Bandit-Burst-Brief.json'
    brief = read(brief_path)
    qa = read(bust_qa)
    if digest(brief_path)!=qa['briefSha256']:
        raise ValueError('Bust brief changed since QA')
    if qa['technicalQa']!='pass' or len(qa['items'])!=12:
        raise ValueError('Expected 12 technically reviewed busts')
    qa_items = {i['id']:i for i in qa['items']}
    body_path = expansion/'BanditCamp-SQ-Body-Inputs.json'
    bodies = {m['identity']['character']:m['providerFiles']['front'] for m in read(body_path)['members']}
    body_roles = dict(zip(('Rusk_Ironjaw','Dax_Copperhook','Tilda_Twig','Bess_Ashveil','Kit_Flint','Nev_Stitch'),
                          ('두목','파수꾼','보초','약탈자','중갑 도적','후열 지원')))
    if set(bodies)!=set(body_roles):
        raise ValueError('Expected the six fixed unarmed body identities')
    for member in brief['members']:
        key = member['id']
        source = bodies.get(key,dict(path=member['source'],sha256=member['sha256']))
        original = image(source['path'],source['sha256'])
        item = items.get(key)
        if item and key not in bodies and item['original']['sourceHash']!=member['sha256']:
            raise ValueError('Expansion identity has a different selected full-body: '+key)
        if not item:
            item = dict(id=key, name=member['name'], pack=member['pack'], package=result['packs'][member['pack']]['package'],
                        role=member['role'], version=member['artVersion'], width=member['width'], height=member['height'],
                        status='제작 기준 원화 · 사용자 채택 미확인', approvalKind='production-reference',
                        reason='제작 인계 원화입니다. 3D 및 최종 채택 판정은 별도입니다.', original=original, preview=original, game='skyhaven')
            items[key] = item
        item.update(identityId=key, assetId='character:'+key, nameKo=member['nameKo'])
        if key in bodies:
            item.update(original=original,preview=original,width=1024,height=1024,role=body_roles[key],
                        reason='무장 없는 본체 정면 원화입니다. 3D 및 최종 채택 판정은 별도입니다.')
        bust = qa_items[key]
        item['bust'] = dict(image(member['portraitTarget'],bust['deliverySha256']), width=bust['size'][0], height=bust['size'][1],
                            status='납품 검수 통과 · 사용자 채택 대기', approvalKind='review', version='V001')
        evidence.extend([dict(id=key,role='full-body',path=source['path'],sha256=source['sha256']),
                         dict(id=key,role='bust',path=member['portraitTarget'],sha256=bust['deliverySha256'])])

    kumana = Path(kumana)
    intake = read(kumana/'SQ-Intake.json')
    verified = read(kumana/'Kumana-Unity-Verified.json')
    ids = {m['id'] for m in verified['members']}
    if len(intake)!=10 or ids!={m['source']['assetKey'] for m in intake}:
        raise ValueError('Kumana intake and verification identities disagree')
    for member in intake:
        source,front = member['source'],member['front']
        if source['sha256']!=front['sha256'] or digest(Path(source['path']))!=front['sha256']:
            raise ValueError('Kumana canonical and production front disagree')
        original = image(front['path'],front['sha256'])
        key = source['assetKey']
        if key in items and items[key]['original']['sourceHash']!=front['sha256']:
            raise ValueError('Kumana identity already has different published artwork')
        items[key] = dict(id=key,identityId=key,assetId='character:'+key,unity=public_binding(bindings[('SteampunkTown',key)]),name=source['name'],nameKo=source['ko'],role=source['role'],
                         pack='SteampunkTown',package='SteampunkTown · Kumana SD',game='skyhaven',
                         original=original,preview=original,width=source['width'],height=source['height'],version='V01 SQ',
                         approvalKind='production-reference',status='쿠마나 SD · 팩 합류 원화',
                         reason='SteampunkTown에 합류한 제작 원화입니다. 모델 승인 상태와 공개 경로는 별도입니다.')
        evidence.append(dict(id=key,role='full-body',path=front['path'],sha256=front['sha256']))

    retired = {'Bram':'Bram-V04','Hazel':'Hazel-V04'}
    for old,new in retired.items():
        if new not in items or items[new]['identityId']!=old:
            raise ValueError('Missing retained V04 identity')
        items.pop(old,None)
    result.setdefault('retiredArtIds',{}).update(retired)

    sheets = read(weapons/'Final-Manifest.json')['sheets']
    named_path = weapons/'Production/Named-v005/Delivery.json'
    named = {a['id']:a for a in read(named_path)['assets']}
    weapon_ids = []
    for sheet in sheets:
        original = image(weapons/sheet['path'],sheet['sha256'])
        for n, design in enumerate(sheet['conceptPrompts']):
            key = design['id']
            asset = named[key]
            candidates = [v for (pack,name),v in bindings.items() if pack=='Common' and (name==asset['base'] or name in asset['models'])]
            if len(candidates)!=1:
                raise ValueError('Ambiguous or missing installed weapon prefab: '+key)
            binding = candidates[0]
            variants = []
            for name, model in asset['models'].items():
                path = named_path.parent/model['path']
                if digest(path)!=model['sha256']:
                    raise ValueError('Named weapon delivery hash changed: '+name)
                variants.append(dict(name=name,sourceHash=model['sha256']))
            weapon_ids.append(key)
            items['Common:'+key] = dict(id='Common:'+key, identityId=key, assetId='equipment:Common:'+key,
                name=asset['base'], pack='Common', package='Common · 범용 무기', game='skyhaven', kind='equipment',
                role={'SP':'창','SW':'칼','FG':'화승총풍 소품'}[key[:2]], version='V01',
                width=sheet['width'], height=sheet['height'], original=original, preview=original,
                sheetId=sheet['id'], slot=dict(row=n//2+1,column=n%2+1,rows=5,columns=2),
                description=design['description'], unity=public_binding(binding), productionVariants=variants, status='제작 원화 · Prefab 연결 확인',
                approvalKind='production-reference', reason='원화 시트의 개별 디자인입니다. 공개 모델 검증 및 Unity 실행 판정은 별도입니다.',
                modelReview=asset['sourceIndependentReview'])
    if len(weapon_ids)!=200 or len(set(weapon_ids))!=200 or len([k for k in bindings if k[0]=='Common'])!=200:
        raise ValueError('Common must bind exactly 200 distinct designs and prefabs')

    result['packs']['Common'] = dict(name='Common', package='Common · 범용 무기', description='창 70 · 칼 80 · 화승총풍 소품 50')
    result['items'] = list(items.values())
    result['counts'] = dict(items=len(items), characters=sum(i['pack'] not in {'BanditWeapons','Common'} for i in items.values()),
                            equipment=sum(i['pack'] in {'BanditWeapons','Common'} for i in items.values()))
    result['date'] = max(result['date'],'2026-12-14')
    result.setdefault('packSources',{})['Common'] = dict(catalogSha256=digest(weapons/'Final-Manifest.json'), namingSha256=digest(named_path))
    history = result.setdefault('publicationHistory',[])
    for old in before['items']:
        if old['id'] in items and old != items[old['id']] and old not in history:
            history.append(old)
    retired_ids = set(retired)|set(retired.values())|set(bodies)
    result['publicationHistory'] = [i for i in history if i.get('id') not in retired_ids]
    result['comparisons'] = [c for c in result['comparisons'] if not any(
        x.get('id') in retired_ids for x in (c,c.get('before',{}),c.get('after',{})))]
    result.setdefault('packSources',{})['BanditCampBody'] = dict(manifestSha256=digest(body_path))
    result['packSources']['KumanaSD'] = dict(intakeSha256=digest(kumana/'SQ-Intake.json'),verificationSha256=digest(kumana/'Kumana-Unity-Verified.json'))
    # Retire only this correction's media, and only when no current tracked site file references it.
    media_urls = lambda value:set(re.findall(r'artwork/media/[a-f0-9]{64}\.(?:png|jpg|jpeg|webp)',json.dumps(value,ensure_ascii=False)))
    candidates = media_urls([i for i in before['items']+before.get('publicationHistory',[]) if i.get('id') in retired_ids])
    candidates |= media_urls([c for c in before.get('comparisons',[]) if c not in result['comparisons']])
    referenced = media_urls(result)
    tracked = subprocess.run(['git','ls-files','-z'],cwd=site,check=True,capture_output=True,text=True).stdout.split('\0')
    for name in tracked:
        path = site/name
        if name!='artwork/catalog.json' and path.suffix in {'.json','.html','.md','.mjs','.css','.txt','.yml'} and path.is_file():
            referenced.update(re.findall(r'artwork/media/[a-f0-9]{64}\.(?:png|jpg|jpeg|webp)',path.read_text(encoding='utf-8-sig')))
    removed = []
    for relative in sorted(candidates-referenced):
        path = site/relative
        if path.resolve().parent!=(site/'artwork/media').resolve():
            raise ValueError('Unbounded media retirement')
        if path.is_file():
            removed.append(dict(path=relative,sha256=digest(path),size=path.stat().st_size))
    for relative, (_,sha) in files.items():
        target = site/relative
        if target.exists() and digest(target)!=sha:
            raise ValueError('Artwork destination collision')
    for relative, (path,sha) in files.items():
        target = site/relative
        if not target.exists():
            shutil.copy2(path,target)
        if digest(target)!=sha:
            raise ValueError('Artwork copy failed')
    body = json.dumps(result,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    output.write_text(body,encoding='utf-8',newline='\n')
    index = site/'index.html'
    html = index.read_text(encoding='utf-8')
    pattern = r'(<script type="application/json" id="skyhaven-deployment">)(.*?)(</script>)'
    match = re.search(pattern,html,re.S)
    spec = json.loads(match[2])
    spec['characterArt']['revision'] = digest(output)
    index.write_text(html[:match.start(2)]+json.dumps(spec,ensure_ascii=False)+html[match.end(2):],encoding='utf-8')
    for entry in removed:
        (site/entry['path']).unlink()
    record = dict(sourceProject=str(project), artEvidence=evidence, bindings=[dict(pack=k[0],identity=k[1],**v) for k,v in bindings.items()],
                  producerEvidence={f:digest(links/f) for f in ['Characters.json','Common-Weapons.json','Steampunk-Unity-Bindings.json']},
                  retiredMedia=removed,
                  before={p:sum(i['pack']==p for i in before['items']) for p in pack_folders},
                  after={p:sum(i['pack']==p for i in result['items']) for p in pack_folders}, revision=digest(output))
    Path(receipt).write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf-8')
    return dict(counts=result['counts'], packs=record['after'], revision=record['revision'])


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ['project','art-source','archive','expansion','bust-qa','weapons','links','kumana','receipt']:
        parser.add_argument('--'+name,required=True,type=Path)
    parser.add_argument('--site',type=Path,default=Path(__file__).resolve().parents[1])
    print(json.dumps(reconcile(**vars(parser.parse_args())),ensure_ascii=False))
