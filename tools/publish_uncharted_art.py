"""Publish an explicitly registered Uncharted cast and its existing cover/bust files."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
from io import BytesIO
from PIL import Image

STATUSES={'user-accepted','current-web-art','candidate','delivered','retouch-unconfirmed'}
CHARACTER_FIELDS=('id','name','nameEn','role','roleLabel','protagonistId','factionId','region','summary','nameStatus','shortName','sourceId','sourceName','actorIndex','reuseReview','sourceAcceptance','sourceVersionKey')

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def publish(source,site):
    source,site=Path(source),Path(site)
    manifest=json.loads(source.read_text('utf-8'))
    project_id=manifest.get('projectId','uncharted')
    if project_id not in ('uncharted','dk4'):raise ValueError('Unknown artwork project')
    result={key:manifest[key] for key in ('schemaVersion','title','project','date','roles','protagonists','factions')}
    result['projectId']=project_id
    if 'review' in manifest:result['review']=manifest['review']
    result['characters']=[]
    ids={row['id'] for row in manifest['characters']}
    if len(ids)!=len(manifest['characters']):raise ValueError('Duplicate character ID')
    roles={row['id'] for row in result['roles']}
    factions={row['id'] for row in result['factions']}
    leaders={row['id'] for row in result['protagonists']}
    files={}
    cached={}
    previous_tracks={}
    for catalog_path in (site/'artwork/dk4.json',site/'artwork/uncharted.json'):
        if not catalog_path.exists():continue
        previous_catalog=json.loads(catalog_path.read_text('utf8'))
        if project_id=='uncharted' and catalog_path.stem==project_id:
            for key in ('realisticPortraits','rosterDirectory'):
                if key in previous_catalog:
                    result[key]=previous_catalog[key]
        for person in previous_catalog.get('characters',[]):
            if project_id=='uncharted' and catalog_path.stem==project_id and person.get('productionTrack'):
                previous_tracks[person['id']]=person['productionTrack']
            for art in [*person.get('artwork',{}).values(),*person.get('gallery',[])]:
                if art and art.get('delivery')=='webp-quality-94':cached[art['sourceHash']]=art
    prepared={}
    def artwork(art):
        path=Path(art['sourcePath'])
        if art['status'] not in STATUSES or path.suffix.lower() not in ('.png','.jpg','.jpeg','.webp'):
            raise ValueError('Unregistered or rejected artwork')
        sha=digest(path)
        if sha!=art['sourceHash']:raise ValueError('Source artwork hash changed')
        with Image.open(path) as image:
            width,height=image.size
            image.verify()
        if art.get('webOptimized'):
            if sha in prepared:return {**prepared[sha],'status':art['status']}
            previous=cached.get(sha)
            if previous and re.fullmatch(r'artwork/dk4/media/[a-f0-9]{64}\.webp',previous['url']) and previous['url'].split('/')[-1]==previous.get('mediaHash','')+'.webp' and (site/previous['url']).exists() and digest(site/previous['url'])==previous['mediaHash']:
                relative=previous['url'];files[relative]=(path,sha,previous['mediaHash'],None)
                prepared[sha]={key:previous[key] for key in ('url','sourceHash','mediaHash','width','height','storage','delivery')}
                return {**prepared[sha],'status':art['status']}
        body=None
        if art.get('webOptimized'):
            with Image.open(path) as image:
                output=BytesIO()
                image.convert('RGBA' if 'A' in image.getbands() else 'RGB').save(output,format='WEBP',quality=94,method=4)
                body=output.getvalue()
            media_sha=hashlib.sha256(body).hexdigest()
            relative='artwork/dk4/media/'+media_sha+'.webp'
        else:
            media_sha=sha
            relative='artwork/'+project_id+'/media/'+sha+path.suffix.lower()
        if (site/relative).exists() and digest(site/relative)!=media_sha:
            raise ValueError('Static artwork collision')
        files[relative]=(path,sha,media_sha,body)
        result={'url':relative,'sourceHash':sha,'mediaHash':media_sha,'width':width,'height':height,'status':art['status'],'storage':'site',**({'delivery':'webp-quality-94'} if body else {})}
        if art.get('webOptimized'):prepared[sha]=result
        return result
    for person in manifest['characters']:
        if person['role'] not in roles or person['factionId'] not in factions or (person['protagonistId'] and person['protagonistId'] not in leaders):
            raise ValueError('Unknown cast classification')
        row={key:person[key] for key in CHARACTER_FIELDS if key in person}
        if project_id=='uncharted':
            track=person.get('productionTrack',previous_tracks.get(person['id']))
            if track not in (None,'art-only','full'):
                raise ValueError('Unknown production track: '+person['id'])
            if track:row['productionTrack']=track
        row['artwork']={}
        for mode in ('cover','bust'):
            art=person['artwork'].get(mode)
            if not art:
                row['artwork'][mode]=None
                continue
            row['artwork'][mode]=artwork(art)
        if person.get('gallery'):
            row['gallery']=[{'key':art['key'],'label':art['label'],**artwork(art)} for art in person['gallery']]
        result['characters'].append(row)
    result['counts']={'characters':len(ids),'covers':sum(bool(row['artwork']['cover']) for row in result['characters']),'busts':sum(bool(row['artwork']['bust']) for row in result['characters'])}
    html=(site/'index.html').read_text('utf-8')
    match=re.search(r'(<script type="application/json" id="skyhaven-deployment">)(.*?)(</script>)',html,re.S)
    if not match:raise ValueError('Missing site deployment configuration')
    spec=json.loads(match[2])
    # Validate every source and target before publishing; preserve all existing bytes.
    for relative,(path,sha,media_sha,body) in files.items():
        if digest(path)!=sha:raise ValueError('Artwork changed while publishing')
    for relative,(path,sha,media_sha,body) in files.items():
        target=site/relative
        if not target.exists():
            target.parent.mkdir(parents=True,exist_ok=True)
            if body:target.write_bytes(body)
            else:shutil.copy2(path,target)
        if digest(target)!=media_sha:raise ValueError('Artwork copy verification failed')
    body=json.dumps(result,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    revision=hashlib.sha256(body.encode()).hexdigest()
    output=site/('artwork/'+project_id+'.json')
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(body,encoding='utf-8')
    spec[project_id+'Art']={'catalog':'artwork/'+project_id+'.json','revision':revision}
    (site/'index.html').write_text(html[:match.start(2)]+json.dumps(spec,ensure_ascii=False)+html[match.end(2):],encoding='utf-8')
    return {**result['counts'],'images':len(files),'revision':revision}

def publish_troops(source,site,modeling_source=None):
    """Append the approved ordinary troops; preserve every existing production record."""
    from collections import Counter
    site=Path(site)
    intake=json.loads(Path(source).read_text(encoding='utf-8-sig'))
    members=intake['members']
    if len({m['region'] for m in members})!=7 or len({art['sha256'] for m in members for art in m['artwork'].values()})!=38:
        raise ValueError('Expected seven regions and 38 distinct approved images')
    if len(members)!=19 or len({m['id'] for m in members})!=19 or Counter(m['role'] for m in members)!=dict(navy=12,pirate=7):
        raise ValueError('Expected 19 distinct approved troops (12 navy, 7 pirates)')
    output=site/'artwork/uncharted.json'
    catalog=json.loads(output.read_text(encoding='utf-8'))
    people={p['id']:p for p in catalog['characters']}
    files={}
    for member in members:
        if not re.fullmatch('uc-troop-[a-z-]+',member['id']) or member['sourceAcceptance']!='user-approved' or member['unitGrade']!='line-troop' or member['protagonistId'] is not None or member['productionTrack']!='full':
            raise ValueError('Unapproved troop identity or affiliation')
        if member['factionId'] not in {f['id'] for f in catalog['factions']}:
            raise ValueError('Unknown troop faction')
        artwork={'cover':None,'modeling':None}
        for mode,key,pixels in [('fullbody','conceptFullBody',(1024,1536)),('bust','bust',(1122,1402))]:
            item=member['artwork'][key];path=Path(item['path']);sha=digest(path)
            if sha!=item['sha256'] or path.suffix.lower()!='.png':raise ValueError('Approved image hash changed')
            with Image.open(path) as image:
                width,height=image.size;image.verify()
            if (width,height)!=pixels or tuple(item['pixels'])!=pixels:raise ValueError('Wrong approved image dimensions')
            relative='artwork/uncharted/media/'+sha+'.png'
            if (site/relative).exists() and digest(site/relative)!=sha:raise ValueError('Artwork collision')
            files[relative]=(path,sha)
            artwork[mode]=dict(url=relative,sourceHash=sha,mediaHash=sha,width=width,height=height,status='user-accepted',storage='site')
        key=member['id']
        if key in people:
            if any(people[key]['artwork'][mode]['sourceHash']!=artwork[mode]['sourceHash'] for mode in ('fullbody','bust')):
                raise ValueError('Do not replace an existing approved troop image')
            continue
        people[key]=dict(id=key,name=member['name'],nameEn='',role=member['role'],roleLabel='무명 일반 전투원 · '+('해군·수군' if member['role']=='navy' else '해적'),
            unitGrade=member['unitGrade'],unitAffiliation=member['unitAffiliation'],factionId=member['factionId'],protagonistId='',region=member['region'],
            summary='사용자 승인 전신·버스트. 고유 인물·장교·주인공 선단과 별도인 일반 전투원입니다.',
            productionTrack='full',sourceAcceptance='user-approved',artwork=artwork,
            production=dict(version=member['productionVersion'],quality=member['quality'],candidate='',status='art-approved-awaiting-modeling',
                publicationKind='unpublished',publicModelUrl=None,files=[],note='전신·버스트 승인 완료. Royal Court V2 모델링 원화와 게임 모델·리깅·Unity 적용은 후속 제작 단계입니다.'))
    if modeling_source:
        references=json.loads(Path(modeling_source).read_text(encoding='utf-8-sig'))['members']
        if len(references)!=19 or len({r['front']['sha256'] for r in references})!=19 or {r['id'] for r in references}!={m['id'] for m in members}:
            raise ValueError('Modeling references must match the 19 approved identities')
        for reference in references:
            row=people[reference['id']];art=reference['front'];identity=reference['identity']
            if identity!=dict(collection='UnchartedChronicleRoyalCourtV2',character=row['id'],version=row['production']['version'],quality=row['production']['quality']) or art['parentSourceSHA256']!=row['artwork']['fullbody']['sourceHash']:
                raise ValueError('Modeling reference identity or approved parent changed')
            path=Path(art['path']);sha=digest(path)
            if sha!=art['sha256'] or sha==art['parentSourceSHA256'] or path.suffix.lower()!='.png':raise ValueError('Modeling source hash changed')
            with Image.open(path) as image:
                width,height=image.size;image.verify()
            if (width,height)!=(1024,1536) or tuple(art['pixels'])!=(width,height):raise ValueError('Wrong modeling image dimensions')
            relative='artwork/uncharted/media/'+sha+'.png'
            if (site/relative).exists() and digest(site/relative)!=sha:raise ValueError('Modeling artwork collision')
            previous=row['artwork'].get('modeling')
            if previous and previous['sourceHash']!=sha:raise ValueError('Do not replace an existing modeling source')
            files[relative]=(path,sha)
            row['artwork']['modeling']=dict(url=relative,sourceHash=sha,mediaHash=sha,width=width,height=height,status='delivered',storage='site')
            row['production']['modelingReference']=dict(profile='Royal Court V2',sourceHash=sha,parentSourceHash=art['parentSourceSHA256'])
            if row['production']['status'] in {'art-approved-awaiting-modeling','modeling-art-delivered'}:
                row['production'].update(status='modeling-art-delivered',note='전신·버스트 승인 및 별도 Royal Court V2 모델링 원화 납품. 게임 모델·리깅·Unity 적용은 후속 제작 단계입니다.')
    if sum(p.get('unitGrade')!='unassigned-companion' for p in people.values())!=167 or len(catalog['protagonists'])!=7:raise ValueError('Preserve the 148-character baseline and seven fleets')
    catalog['characters']=list(people.values())
    counts=catalog['counts'];counts.update(characters=len(people),busts=sum(bool(p['artwork'].get('bust')) for p in people.values()),
        fullBodies=sum(bool(p['artwork'].get('fullbody')) for p in people.values()),modeling=sum(bool(p['artwork'].get('modeling')) for p in people.values()),production=sum(bool(p.get('production')) for p in people.values()))
    html=(site/'index.html').read_text(encoding='utf-8')
    match=re.search(r'(<script type="application/json" id="skyhaven-deployment">)(.*?)(</script>)',html,re.S)
    spec=json.loads(match[2])
    for relative,(path,sha) in files.items():
        if digest(path)!=sha:raise ValueError('Artwork changed during publication')
    for relative,(path,sha) in files.items():
        target=site/relative;target.parent.mkdir(parents=True,exist_ok=True)
        if not target.exists():shutil.copy2(path,target)
        if digest(target)!=sha:raise ValueError('Artwork copy verification failed')
    body=json.dumps(catalog,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    revision=hashlib.sha256(body.encode()).hexdigest();spec['unchartedArt']['revision']=revision
    output.write_text(body,encoding='utf-8',newline='\n')
    (site/'index.html').write_text(html[:match.start(2)]+json.dumps(spec,ensure_ascii=False)+html[match.end(2):],encoding='utf-8',newline='\n')
    return dict(characters=len(people),troops=19,images=len(files),revision=revision)


def publish_realistic_portraits(source, site, *, sprite_web=False):
    from collections import Counter
    from link_production_art import write_roster

    site=Path(site)
    catalog=json.loads((site/'artwork/uncharted.json').read_text(encoding='utf-8'))
    archive=json.loads((site/'artwork/catalog.json').read_text(encoding='utf-8'))
    art={item['id']:item for item in archive['items']}
    source=Path(source).resolve()
    rows=json.loads(source.read_text(encoding='utf-8-sig'))['rows']
    packs={'FrontierGuild':'05.FrontierGuild','HarborTown':'06.HarborTown','SteampunkTown':'03.Steampunk_SQ'}
    expected={'SteampunkTown':10} if sprite_web else {'FrontierGuild':14,'HarborTown':12,'SteampunkTown':10}
    count=sum(expected.values())
    if (Counter(row['group'] for row in rows)!=expected or len({row['sourceCard'] for row in rows})!=count or
            len({row['sha256'] for row in rows})!=count):
        raise ValueError('Portrait intake must match the expected packs and distinct identities')
    root=Path('K:/Unity Projects Personal/RPG_Lab/Assets/CelestialCycle/Character System/Content Packs').resolve()
    portraits=catalog.setdefault('realisticPortraits',{})
    copies={}
    for row in rows:
        key=row['sourceCard']
        item=art[key]
        folder=root/packs[row['group']]
        prefab=row['prefab']
        if (key!=row['webId'] or item['identityId']!=row['id'] or item['pack']!=row['group'] or
                item['original']['sourceHash']!=row['art'] or item['unity']['prefab']['sourceHash']!=prefab['sha256'] or
                item['unity']['prefab']['guid']!=prefab['guid']):
            raise ValueError('Existing art and prefab identities differ: '+key)
        path=Path(row['path']).resolve()
        prefab_path=Path(prefab['path']).resolve()
        if sprite_web:
            factory=Path('K:/GUI WebUI/3DFactory/AssemblyLine/Output/Character').resolve()
            production_key=f"SteampunkTown/{key}/V01/SQ"
            front=factory/production_key/'01.Concept'/f'{key}_V01_Front.png'
            if (not re.fullmatch(r'Steampunk_Kumana_[A-Za-z]+_SD',key) or
                    row['ucId']!='skyhaven-steampunk-'+key.lower().replace('_','-') or
                    path!=source.parent/(key+'.png') or row['productionKey']!=production_key or
                    Path(row['source']['path']).resolve()!=front or row['source']['sha256']!=row['art'] or
                    digest(front)!=row['art'] or
                    row['modelSHA256'] not in {model['sourceHash'] for model in item['unity']['models']}):
                raise ValueError('Sprite delivery, source art or model binding differs: '+key)
        elif path.parent!=folder/'Portrait':
            raise ValueError('Portrait must be in the verified RPG_Lab pack: '+key)
        if (prefab_path.parent!=folder/'Prefabs' or path.suffix.lower()!='.png' or
                not re.fullmatch('[a-f0-9]{64}',row['sha256']) or digest(path)!=row['sha256'] or
                path.stat().st_size!=row['size'] or digest(prefab_path)!=prefab['sha256']):
            raise ValueError('Verified portrait or RPG_Lab prefab differs: '+key)
        bindings=[(prefab_path,prefab)] if sprite_web else [(path,row),(prefab_path,prefab)]
        for target,value in bindings:
            guid=Path(str(target)+'.meta').read_text(encoding='utf-8-sig')
            if not re.fullmatch('[a-f0-9]{32}',value['guid']) or not re.search(r'^guid: '+value['guid']+r'$',guid,re.M):
                raise ValueError('Unity GUID differs: '+key)
        with Image.open(path) as image:
            if image.format!='PNG' or image.size!=(1122,1402) or image.size!=(row['width'],row['height']):
                raise ValueError('Portrait format or dimensions differ: '+key)
            image.verify()
        if sprite_web:
            with Image.open(path) as image:
                if image.mode!='RGBA' or image.getchannel('A').getextrema()!=(0,255):
                    raise ValueError('Sprite delivery must have transparent and opaque pixels: '+key)
        sha=row['sha256']
        relative='artwork/uncharted/media/'+sha+'.png'
        descriptor=dict(sourceArt=row['art'],art=dict(url=relative,sourceHash=sha,mediaHash=sha,
            width=row['width'],height=row['height'],status='current-web-art',storage='site'))
        if sprite_web:
            descriptor['art']['origin']='sprite-web'
        if key in portraits and portraits[key]!=descriptor:
            raise ValueError('Existing portrait differs: '+key)
        portraits[key]=descriptor
        copies[relative]=(path,sha)
    for relative,(path,sha) in copies.items():
        target=site/relative
        if digest(path)!=sha or target.exists() and digest(target)!=sha:
            raise ValueError('Portrait source changed or destination already contains different bytes')
    for relative,(path,sha) in copies.items():
        target=site/relative
        if not target.exists():shutil.copy2(path,target)
        if digest(target)!=sha:raise ValueError('Portrait copy verification failed')
    return dict(verified=len(copies),realisticBusts=len(portraits),revision=write_roster(site,catalog))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    inputs=parser.add_mutually_exclusive_group(required=True)
    inputs.add_argument('--source',type=Path)
    inputs.add_argument('--troops-intake',type=Path)
    inputs.add_argument('--rpg-lab-portraits',type=Path,help='Publish the verified Uncharted-only RPG_Lab portrait intake')
    inputs.add_argument('--sprite-web-portraits',type=Path,help='Publish the verified Uncharted-only Steampunk Kumana web portraits')
    parser.add_argument('--modeling-source',type=Path,help='Separate Royal Court V2 references for the approved troop intake')
    parser.add_argument('--site',type=Path,default=Path(__file__).resolve().parents[1])
    args=parser.parse_args()
    if args.modeling_source and not args.troops_intake:parser.error('--modeling-source requires --troops-intake')
    if args.rpg_lab_portraits or args.sprite_web_portraits:
        print(json.dumps(publish_realistic_portraits(args.rpg_lab_portraits or args.sprite_web_portraits,
            args.site,sprite_web=args.sprite_web_portraits is not None)))
    else:
        print(json.dumps(publish_troops(args.troops_intake,args.site,args.modeling_source) if args.troops_intake else publish(args.source,args.site)))
