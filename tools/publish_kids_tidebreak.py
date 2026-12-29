"""Publish the approved Kids Tidebreak stage input to the existing library cards."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
from PIL import Image
from publish_mythic_companions import read,sha,glb_document,review_web_copy

PEOPLE={f'KT-IS-{i:02}' for i in range(1,11)}|{f'KT-EG-{i:02}' for i in (1,2,3,8,9,10,11,12,13,14)}
UNITS={'KT-EG-CH-01-Horse','KT-EG-CH-01'}
STAGES={'shape':'형상 검수','pbr':'재질 검수','uv2k':'UV·2K 베이크','motion':'동작 검수'}
FIVE_STONE={f'FS-{group}-{i:02}' for group in ('IS','PH') for i in range(1,6)}

def public_png_bytes(path):
    """Keep the exact compressed pixels/colors; remove ancillary provenance."""
    import struct,zlib
    raw=Path(path).read_bytes();signature=b'\x89PNG\r\n\x1a\n'
    if raw[:8]!=signature:raise ValueError('PNG signature required')
    # Removing EXIF must not change the selected display orientation.
    with Image.open(path) as image:
        if image.getexif().get(274,1)!=1:raise ValueError('PNG orientation requires review')
    kept={b'IHDR',b'PLTE',b'IDAT',b'IEND',b'tRNS',b'gAMA',b'cHRM',b'sRGB',b'iCCP',b'sBIT',b'cICP',b'mDCV',b'cLLI'}
    result=bytearray(signature);i=8;types=[]
    while i<len(raw):
        if i+12>len(raw):raise ValueError('Truncated PNG chunk')
        n=struct.unpack_from('>I',raw,i)[0];kind=raw[i+4:i+8];end=i+12+n
        if end>len(raw) or zlib.crc32(raw[i+4:i+8+n])!=struct.unpack_from('>I',raw,i+8+n)[0]:raise ValueError('PNG CRC mismatch')
        if kind not in kept and not kind[0]&32:raise ValueError('Unknown critical PNG chunk')
        if kind in kept:result.extend(raw[i:end]);types.append(kind)
        i=end
        if kind==b'IEND':break
    if i!=len(raw) or not types or types[0]!=b'IHDR' or types[-1]!=b'IEND' or b'IDAT' not in types:raise ValueError('PNG structure required')
    return bytes(result)

PH05_DELTA_SHA = '1062a671bfae65167b91404854e2cd567116d4eae1638f99d6903efb649c82ff'


IS05_DELTA_SHA = '2047b3c3d77ee829f7fe752331a19a89b65bbf60ab856516a15133adfcbd2eb8'


IS05_UV2K_DELTA_SHA = '0bc6635fe0ff86bd5a1e105a65715220d0b151dccab57b2da25f9d2436db695b'


def five_stone_static_review(source, art, expected_sha):
    folder = source/'Handoff/V01/Skyhaven-Check-20261229'
    actor = art['id']
    is05 = actor == 'FS-IS-05'
    suffix = '-UV2K' if is05 else ''
    code = 'IS05' if is05 else 'PH05'
    delta_path = folder/f'Five-Stone-Stage-Delta-{code}{suffix}-20261229.json'
    if sha(delta_path) != expected_sha:
        raise ValueError(f'Approved {actor} delta changed')
    delta = read(delta_path)
    review = delta['existingReview']
    if Path(review['path']).resolve() != folder/(f'Manager-{actor}-UV2K-20261229.json' if is05 else f'Manager-{actor}-Static-20261229.json') or sha(review['path']) != review['sha256']:
        raise ValueError(f'Approved {actor} manager review changed')
    row, = delta['targets']
    if row['code'] != art['id'] or row['key'] != art['key'] or row['art'] != art['sha256'] or (source/row['artFile']).resolve() != Path(art['front']).resolve():
        raise ValueError(f'{actor} concept or production identity changed')
    def file(item):
        return dict(path=str(source/item['file']), sha256=item['sha256'])
    maps = delta['outputTextures']
    if row['stages'] != ['SD', 'pbr', 'uv2k'] or sorted(m['sha256'] for m in maps) != sorted(row['exportedMaps'] if 'exportedMaps' in row else row['uv2k']['textures']):
        raise ValueError(f'{actor} stage or map set changed')
    if is05:
        previous = folder/'Five-Stone-Stage-Delta-IS05-20261229.json'
        if Path(delta['previousStage']['path']).resolve() != previous or delta['previousStage']['sha256'] != IS05_DELTA_SHA or sha(previous) != IS05_DELTA_SHA or read(previous)['targets'][0]['pbr'] != row['pbr']:
            raise ValueError('FS-IS-05 approved 4K source changed')
    return dict(asset=dict(front=art['front'], sha256=art['sha256']), glb=file(row['pbr']),
                export=[file(row['uv2k']), *(file(item) for item in maps)],
                watch='C02 후두 수선본 · 4K PBR·UV 2K 검수 통과' if is05 else 'C01 본체 4K PBR·UV 2K 검수 통과')


def publish_five_stone(source,site,expected_sha,include_ph05=False,include_is05=False):
    """Append the explicitly approved body roster and static review batches."""
    source,site=Path(source).resolve(),Path(site).resolve()
    auth=source/'Handoff/V01/Body-Only-Production-Authorization.json'
    if expected_sha!='ff088505c2d8eb3a7a18bd756d9a269529a4c9fadddad4e6885e058bcf295d67' or sha(auth)!=expected_sha:raise ValueError('Approved Five Stone authorization changed')
    items=read(auth)['items']
    if len(items)!=10 or {x['id'] for x in items}!=FIVE_STONE:raise ValueError('Exact10 Five Stone identities required')
    target=site/'data/kids-tidebreak.json';payload=read(target)
    previous={e['sourceCharacterId']:e for e in payload['entities']}
    if set(previous)-FIVE_STONE!=PEOPLE|UNITS:raise ValueError('Existing22 identities required')
    def checked(f):
        p=Path(f['path']).resolve()
        if not p.is_relative_to(source) or sha(p)!=f['sha256'] or ('bytes'in f and p.stat().st_size!=f['bytes']):raise ValueError('Selected Five Stone file changed')
        return p
    reviews={}
    for name,digest in [('Batch-01.json','71ea086c6012d30389f4730cff0ce1e7cce85ad5125b1b73e8443efe60567bf1'),('Batch-02.json','6d1d9fc538a9eeb9454234f595d3a1293f3669611824d4639e721b0ed6ac28ff')]:
        p=source/'Review/V01/UV'/name
        if sha(p)!=digest:raise ValueError('Approved static batch changed')
        for r in read(p):
            if r['id'] in reviews or r['decision']!='pass_static_4k' or r['scope']!='static UV 2K only' or read(source/'Review/V01/UV'/r['id']/'Review.json')!=r:raise ValueError('Static review identity changed')
            reviews[r['id']]=r
    if set(reviews)!=FIVE_STONE-{'FS-IS-05','FS-PH-05'}:raise ValueError('Exact8 reviewed static people required')
    for actor, key, enabled, digest in (
        ('FS-PH-05', 'fiveStonePH05InputHash', include_ph05, PH05_DELTA_SHA),
        ('FS-IS-05', 'fiveStoneIS05InputHash', include_is05, IS05_UV2K_DELTA_SHA),
    ):
        if enabled or key in payload:
            reviews[actor] = five_stone_static_review(source, next(row for row in items if row['id'] == actor), digest)
            payload[key] = digest
    # Validate the entire allowlist before making any public copies.
    for row in items:
        actor=row['id']
        if row['key']!=f'KidsTidebreak/{actor}/V01/SQ':raise ValueError('Five Stone production key changed')
        checked(dict(path=row['front'],sha256=row['sha256']))
        if actor not in reviews:continue
        r=reviews[actor]
        if r['asset']['front']!=row['front'] or r['asset']['sha256']!=row['sha256']:raise ValueError('Reviewed concept changed')
        glb_document(checked(r['glb']),animated=False)
        exports=[f for f in r['export'] if Path(f['path']).suffix.lower() in {'.glb','.png'}]
        if len(exports)!=4:raise ValueError('One UV2K model and three maps required')
        for f in exports:
            p=checked(f)
            if p.suffix=='.glb':glb_document(p,animated=False)
            else:
                with Image.open(p) as image:
                    if image.size!=(2048,2048) or image.format!='PNG':raise ValueError('UV2K PNG required')
    media=site/'artwork/kids-tidebreak/media';media.mkdir(parents=True,exist_ok=True)
    def file(f,kind,name):
        p=checked(f)
        if kind=='model':dest=review_web_copy(p,media,False)
        else:
            raw=public_png_bytes(p)
            dest=media/(hashlib.sha256(raw).hexdigest()+'.png')
            if not dest.exists():dest.write_bytes(raw)
        result=dict(name=name+dest.suffix,path=dest.relative_to(site).as_posix(),url='/'+dest.relative_to(site).as_posix(),sourceHash=sha(dest),size=dest.stat().st_size,kind=kind,extension=dest.suffix[1:])
        if kind=='model':result['sourceModelHash']=f['sha256']
        else:result['originalSourceHash']=f['sha256']
        return result
    entities=[e for e in payload['entities'] if e['sourceCharacterId'] not in FIVE_STONE]
    for row in items:
        actor=row['id'];art=file(dict(path=row['front'],sha256=row['sha256']),'image',actor+' · 본체 정면 원화 V01');related=[art];variants=[];stages=[dict(label='본체 정면 원화 · V01',files=[art])]
        if actor in reviews:
            r=reviews[actor]
            for stage,model in [('pbr',r['glb']),('uv2k',next(f for f in r['export'] if f['path'].endswith('.glb')))]:
                label=STAGES[stage]+' · V01 SQ · '+('4K' if stage=='pbr' else '2K');model=file(model,'model',actor+' · '+stage);maps=[]
                if stage=='uv2k':
                    for role in ['BaseColor','ORM','Normal']:
                        f=next(f for f in r['export'] if role in Path(f['path']).name and f['path'].endswith('.png'));t=file(f,'texture',actor+' · '+role);t.update(mapType=role,dimensions=[2048,2048]);maps.append(t)
                v=dict(id=actor+':V01:SQ:'+stage,name=label,model=model,textures=maps,images=[],rig='Static',reviewCandidate=True,compatibility=dict(candidate=False,note='본체 정적 검토 공개 · 리그·게임 적용·최종 승인 전'))
                variants.insert(0,v);related.extend(maps);stages.append(dict(label=label,variantId=v['id'],files=[model,*maps],note=r['watch']+' · 정적 검수 한정 · 리그·게임 적용·최종 승인 전'))
        else:stages.append(dict(label='후두 보완 검수 대기' if actor=='FS-IS-05' else '4K 원본 재개방·2K 검수 대기',files=[],note='원화만 공개 · 모델 검수 통과 후 같은 카드에 연결'))
        e=dict(id='kids-tidebreak:'+actor,sourceCharacterId=actor,productionKey=row['key'],name=row['name'],group='AncientEgypt · Five Stone · '+('이스라엘' if actor.startswith('FS-IS') else '블레셋'),game='kids-tidebreak',libraryScope='kids-tidebreak',category='characters',kidsTidebreak=True,reviewCandidate=True,artOnly=not variants,status=stages[-1]['label'],cover=art,related=related,relatedCount=len(related),variants=variants,aliases=[actor,row['name'],'Five Stone','AncientEgypt','Kids Tidebreak','KidsTidebreak'],stageReview=stages)
        if actor in previous and not {v['id'] for v in previous[actor]['variants']}.issubset({v['id'] for v in variants}):raise ValueError('Five Stone update cannot remove later stages')
        entities.append(e)
    payload.update(entities=entities,counts=dict(total=32,people=30,units=2),fiveStoneInputHash=expected_sha)
    raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    if re.search(r'[A-Za-z]:[\\/]|\.blend|billing|credits|token',raw,re.I):raise ValueError('Private Five Stone metadata')
    target.write_text(raw,encoding='utf-8',newline='\n')
    return dict(count=32,revision=sha(target))
def map_type(f):
    types={'basecolor':'BaseColor','albedo':'BaseColor','normal':'Normal','roughness':'Roughness','metallic':'Metallic','orm':'ORM'}
    match=re.search(r'(?:^|[-_])(basecolor|albedo|normal|roughness|metallic|orm)\.[^.]+$',Path(f['file']).name,re.I)
    role=f.get('mapType') or (types[match[1].lower()] if match else None)
    if role not in set(types.values()):raise ValueError('Explicit PBR map type required')
    return role

def publish(source,site,expected_sha,input_name='Stage-Input.json'):
    if not re.fullmatch(r'Stage-Input(?:-[A-Za-z0-9-]+)?\.json',input_name):raise ValueError('Approved input filename required')
    source,site=Path(source).resolve(),Path(site).resolve();input_path=source/'Production/Publication'/input_name
    if sha(input_path)!=expected_sha:raise ValueError('Approved stage input hash changed')
    data=read(input_path)
    if data['scope']!='kids-tidebreak' or data['collection']!='KidsTidebreak':raise ValueError('Wrong game scope')
    people,units=data['people'],data['units'];motion=data['motion']
    if len(people)!=20 or {r['id'] for r in people}!=PEOPLE or len(units)!=2 or {r['id'] for r in units}!=UNITS:raise ValueError('Exact22 approved identities required')
    if set(motion['members'])!=UNITS or motion['version']!='v002' or motion['clip']!='Animation' or len(motion['steps'])!=7:raise ValueError('Approved drive set changed')
    previous_path=site/'data/kids-tidebreak.json'
    previous_payload=read(previous_path) if previous_path.exists() else {}
    previous={e['sourceCharacterId']:e for e in previous_payload.get('entities',[])}
    def checked(f):
        path=(source/f['file']).resolve()
        if not path.is_relative_to(source) or path.suffix.lower() not in {'.png','.jpg','.jpeg','.glb','.mp4'}:raise ValueError('Unapproved file boundary')
        if not path.is_file() or path.stat().st_size!=f['bytes'] or sha(path)!=f['sha256']:raise ValueError('Selected file changed: '+f['file'])
        return path
    selected=[];map_sizes={}
    for row in people:
        selected.extend([row['sd'],row['art']])
        delivery_ids=set()
        for delivery in row.get('deliveries',[]):
            if delivery['stage'] not in STAGES or delivery['reviewStatus']!='approved-for-review-publication':raise ValueError('Delivery review required')
            key=(delivery['version'],delivery['quality'],delivery['stage'])
            if not re.fullmatch(r'V[0-9]{2}',delivery['version']) or delivery['quality'] not in {'SD','SQ','HQ'} or key in delivery_ids:raise ValueError('Unique delivery version and quality required')
            delivery_ids.add(key)
            selected.extend([delivery['glb'],*delivery.get('maps',[])])
            if delivery.get('video'):selected.append(delivery['video'])
            for f in delivery.get('maps',[]):
                map_type(f)
                with Image.open(checked(f)) as image:
                    map_sizes[f['sha256']]=image.size
                    if delivery['stage']=='uv2k' and (image.format!='PNG' or image.size!=(2048,2048)):raise ValueError('UV2K requires 2048x2048 PNG maps')
            if delivery['stage']=='uv2k' and [map_type(f) for f in delivery.get('maps',[])]!=['BaseColor','ORM','Normal']:raise ValueError('UV2K requires BaseColor, ORM, Normal maps in order')
            glb_document(checked(delivery['glb']),animated=delivery['stage']=='motion')
        incoming={row['id']+':'+v['version']+':'+v['quality']+':'+v['stage'] for v in row.get('deliveries',[])}
        if not {v['id'] for v in previous.get(row['id'],{}).get('variants',[])}.issubset(incoming):raise ValueError('Cumulative input must retain published delivery stages')
    for row in units:selected.extend([row['art'],row['glb'],*row['maps']]);glb_document(checked(row['glb']),animated=False)
    selected.extend([motion['reference'],motion['glb'],motion['video']])
    for f in selected:checked(f)
    doc=glb_document(checked(motion['glb']))
    if [a['name'] for a in doc['animations']]!=[motion['clip']]:raise ValueError('Selected drive clip changed')
    media=site/'artwork/kids-tidebreak/media';media.mkdir(parents=True,exist_ok=True)
    def file(f,kind,name,animated=False,sanitize_png=False):
        original=checked(f)
        expected=f['sha256']
        if kind=='model':
            target=review_web_copy(original,media,animated)
        elif sanitize_png:
            raw=public_png_bytes(original)
            expected=hashlib.sha256(raw).hexdigest()
            target=media/(expected+'.png')
            if not target.exists():target.write_bytes(raw)
        else:
            target=media/(expected+original.suffix.lower())
            if not target.exists():shutil.copyfile(original,target)
        digest=sha(target)
        if kind!='model' and digest!=expected:raise ValueError('Published copy mismatch')
        result=dict(name=Path(name).stem+target.suffix.lower(),path=target.relative_to(site).as_posix(),url='/'+target.relative_to(site).as_posix(),sourceHash=digest,kind=kind,extension=target.suffix[1:],size=target.stat().st_size)
        if kind=='model':result['sourceModelHash']=f['sha256']
        elif sanitize_png:result['originalSourceHash']=f['sha256']
        return result
    drive=file(motion['glb'],'model','연결 주행 · v002.glb',True)
    video=file(motion['video'],'video','연결 주행 · 30fps.mp4')
    reference=file(motion['reference'],'image','연결 결합도 · V02.png')
    entities=[]
    def entity(row,cover,related,variants,stages):
        actor=row['id'];return dict(id='kids-tidebreak:'+actor,sourceCharacterId=actor,productionKey='KidsTidebreak/'+actor,name=row['name'],group='AncientEgypt · '+row['group'],game='kids-tidebreak',libraryScope='kids-tidebreak',category='characters',kidsTidebreak=True,reviewCandidate=True,artOnly=not variants,status=stages[-1]['label'],cover=cover,related=related,relatedCount=len(related),variants=variants,aliases=[actor,row['role'],row.get('tier',''),row.get('variant',''),row['group'],data['series'],'AncientEgypt','Kids Tidebreak','KidsTidebreak'],stageReview=stages)
    def variant(actor,version,label,model,animated=False):
        rig=('unknown' if actor in PEOPLE else 'Creature') if animated else 'Static'
        note=('인물 자체 동작 · Humanoid 호환성 검수 전 · ' if animated and actor in PEOPLE else '')+'제작 단계 검토 공개 · 게임 적용·최종 승인 전'
        return dict(id=actor+':'+version,name=label,model=model,textures=[],images=[],rig=rig,reviewCandidate=True,compatibility=dict(candidate=False,note=note))
    for row in people:
        actor=row['id'];sd=file(row['sd'],'image',f"{actor} · SD 원화 · {row['sd']['version']}.png");art=file(row['art'],'image',f"{actor} · 전신 원화 · {row['art']['version']}.png")
        related=[sd,art];variants=[];stages=[dict(label='전신 원화 · '+row['art']['version'],files=[art]),dict(label='SD 원화 · '+row['sd']['version'],files=[sd])]
        for delivery in row.get('deliveries',[]):
            key=delivery['version']+':'+delivery['quality']+':'+delivery['stage'];label=STAGES[delivery['stage']]+' · '+delivery['version']+' '+delivery['quality'];model=file(delivery['glb'],'model',actor+' · '+key+'.glb',delivery['stage']=='motion')
            sizes={map_sizes[f['sha256']] for f in delivery.get('maps',[])}
            if delivery['stage']=='pbr' and len(sizes)==1:
                width,height=next(iter(sizes))
                if width==height and width in (2048,4096):label+=' · '+str(width//1024)+'K'
            elif delivery['stage']=='pbr' and delivery['glb']['sha256']=='46165f096138f447d996e771f53e4174e87c83295c90cc7d5e206a3e8cbb7518':
                # The reviewed palace guard embeds its maps. The stage note records the mixed sizes.
                label+=' · 4K'
            if any(v['id']==actor+':'+key for v in variants):raise ValueError('Duplicate delivery stage')
            textures=[]
            for f in delivery.get('maps',[]):
                role=map_type(f)
                texture=file(f,'texture',actor+' · '+role+Path(f['file']).suffix,
                             sanitize_png=actor=='KT-EG-12' and delivery['stage']=='uv2k')
                texture['mapType']=role;texture['dimensions']=list(map_sizes[f['sha256']]);textures.append(texture)
            files=[model,*textures]
            if delivery.get('video'):files.append(file(delivery['video'],'video',actor+' · '+key+'.mp4'))
            variants.insert(0,variant(actor,key,label,model,delivery['stage']=='motion'));related.extend(files[1:]);stages.append(dict(label=label,variantId=actor+':'+key,files=files,note=delivery.get('note','')))
        entities.append(entity(row,sd,related,variants,stages))
    for row in units:
        actor=row['id'];art=file(row['art'],'image',actor+' · 원화.png');model=file(row['glb'],'model',actor+' · 독립 모델.glb');maps=[file(f,'texture',actor+' · 맵 '+str(i+1)+'.png') for i,f in enumerate(row['maps'])]
        variants=[variant(actor,'independent','독립 모델',model),variant(actor,'drive-v002','연결 주행 · v002',drive,True)]
        variants[1]['previewCamera']='follow-root'
        stages=[dict(label='원화 · '+row['art']['version'],files=[art]),dict(label='독립 모델',variantId=variants[0]['id'],files=[model,*maps]),dict(label='연결 주행 · v002',variantId=variants[1]['id'],files=[reference,drive,video],steps=motion['steps'],note=motion['note'],seconds=motion['seconds'])]
        entities.append(entity(row,art,[art,*maps,reference,video],variants,stages))
    extra=[e for actor,e in previous.items() if actor in FIVE_STONE]
    entities.extend(extra)
    payload=dict(schemaVersion=1,scope='kids-tidebreak',reviewId=data['reviewId'],sourceInputHash=expected_sha,entities=entities,counts=dict(total=len(entities),people=20+len(extra),units=2))
    for key in ('fiveStoneInputHash', 'fiveStonePH05InputHash', 'fiveStoneIS05InputHash'):
        if extra and key in previous_payload:
            payload[key] = previous_payload[key]
    raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    if re.search(r'[A-Za-z]:[\\/]|\.blend|/Users/|/home/|billing|credits',raw,re.I):raise ValueError('Private publication metadata')
    (site/'data').mkdir(parents=True,exist_ok=True)
    (site/'data/kids-tidebreak.json').write_text(raw,encoding='utf-8',newline='\n')
    return dict(count=len(entities),media=len(list(media.iterdir())),revision=sha(site/'data/kids-tidebreak.json'))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ['source','site','expected-sha']:p.add_argument('--'+name,required=True)
    p.add_argument('--input-name',default='Stage-Input.json')
    p.add_argument('--five-stone',action='store_true')
    p.add_argument('--include-ph05', action='store_true', help='Apply the approved FS-PH-05 static delta with --five-stone')
    p.add_argument('--include-is05', action='store_true', help='Apply the approved FS-IS-05 static delta with --five-stone')
    args=vars(p.parse_args());five=args.pop('five_stone')
    if not five:
        deltas = [args.pop(option) for option in ('include_ph05', 'include_is05')]
        if any(deltas):
            p.error('Five Stone deltas require --five-stone')
    if five:args.pop('input_name')
    print(json.dumps((publish_five_stone if five else publish)(**args)))
