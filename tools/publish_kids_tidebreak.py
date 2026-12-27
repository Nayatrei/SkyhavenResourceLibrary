"""Publish the approved Kids Tidebreak stage input to the existing library cards."""
import argparse
import json
from pathlib import Path
import re
import shutil
from PIL import Image
from publish_mythic_companions import read,sha,glb_document,review_web_copy

PEOPLE={f'KT-IS-{i:02}' for i in range(1,11)}|{f'KT-EG-{i:02}' for i in (1,2,3,8,9,10,11,12,13,14)}
UNITS={'KT-EG-CH-01-Horse','KT-EG-CH-01'}
STAGES={'shape':'형상 검수','pbr':'재질 검수','uv2k':'UV·2K 베이크','motion':'동작 검수'}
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
    previous={e['sourceCharacterId']:e for e in read(previous_path)['entities']} if previous_path.exists() else {}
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
    def file(f,kind,name,animated=False):
        original=checked(f);target=review_web_copy(original,media,animated) if kind=='model' else media/(f['sha256']+original.suffix.lower())
        if not target.exists():shutil.copyfile(original,target)
        digest=sha(target)
        if kind!='model' and digest!=f['sha256']:raise ValueError('Published copy mismatch')
        result=dict(name=Path(name).stem+target.suffix.lower(),path=target.relative_to(site).as_posix(),url='/'+target.relative_to(site).as_posix(),sourceHash=digest,kind=kind,extension=target.suffix[1:],size=target.stat().st_size)
        if kind=='model':result['sourceModelHash']=f['sha256']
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
            if any(v['id']==actor+':'+key for v in variants):raise ValueError('Duplicate delivery stage')
            textures=[]
            for f in delivery.get('maps',[]):
                role=map_type(f)
                texture=file(f,'texture',actor+' · '+role+Path(f['file']).suffix);texture['mapType']=role;texture['dimensions']=list(map_sizes[f['sha256']]);textures.append(texture)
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
    payload=dict(schemaVersion=1,scope='kids-tidebreak',reviewId=data['reviewId'],sourceInputHash=expected_sha,entities=entities,counts=dict(total=22,people=20,units=2))
    raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    if re.search(r'[A-Za-z]:[\\/]|\.blend|/Users/|/home/|billing|credits',raw,re.I):raise ValueError('Private publication metadata')
    (site/'data').mkdir(parents=True,exist_ok=True)
    (site/'data/kids-tidebreak.json').write_text(raw,encoding='utf-8',newline='\n')
    return dict(count=22,media=len(list(media.iterdir())),revision=sha(site/'data/kids-tidebreak.json'))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ['source','site','expected-sha']:p.add_argument('--'+name,required=True)
    p.add_argument('--input-name',default='Stage-Input.json')
    print(json.dumps(publish(**vars(p.parse_args()))))
