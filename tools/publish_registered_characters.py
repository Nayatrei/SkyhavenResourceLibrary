"""Register the explicit DK4 static previews; publish metadata without copying media."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import struct
from urllib.parse import quote

API='/comfy/skyhaven/api/library'
GROUP='DK4RoyalCourtV2'
ORIGIN='https://3d.genesisframeworks.com'


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))


def digest(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()


def build(intake,art_manifest):
    record_hash=digest(intake)
    record_modified=datetime.fromtimestamp(Path(intake).stat().st_mtime,timezone.utc).isoformat()
    art={row['id']:row for row in read(art_manifest)['items']}
    members=[row for batch in read(intake)['batches'] for row in batch['members']]
    ids=[row['character'] for row in members]
    if len(ids)!=41 or len(set(ids))!=41:
        raise ValueError('Expected the exact 41 unique DK4 actors')
    entities=[]
    for row in sorted(members,key=lambda r:(not r['character'].startswith('dk4-protagonist-'),int(r['character'].rsplit('-',1)[1]))):
        actor=row['character'];candidate=row['candidate']
        if row['stage'] not in {'appearance-hold','rig-motion-verified-awaiting-unity-runtime'}:
            raise ValueError('Unknown rig-review state; do not infer approval')
        if not re.fullmatch(r'dk4-(protagonist|companion)-\d+',actor) or not re.fullmatch(r'C\d{2}',candidate):
            raise ValueError('Invalid fixed actor/candidate identity')
        model=Path(row['input']['glb']['path'])
        if model.name!=f'{actor}_SQ_{candidate}_PBR2K.glb' or model.parent.name!='05.Delivery' or model.parents[1].name!='SQ' or model.parents[2].name!='V01' or model.parents[3].name!=actor or model.parents[4].name!=GROUP:
            raise ValueError('GLB is outside the selected actor/version/quality')
        sha=digest(model)
        if sha!=row['input']['glb']['sha256']:
            raise ValueError('Selected GLB hash changed: '+actor)
        data=model.read_bytes()
        if struct.unpack_from('<III',data)!=(0x46546c67,2,len(data)) or struct.unpack_from('<I',data,16)[0]!=0x4e4f534a:
            raise ValueError('Invalid GLB2: '+actor)
        length=struct.unpack_from('<I',data,12)[0];gltf=json.loads(data[20:20+length])
        if gltf.get('skins') or not gltf.get('meshes') or any('uri' in f for key in ('buffers','images') for f in gltf.get(key,[])):
            raise ValueError('Expected a self-contained static GLB: '+actor)
        reference=model.parents[1]/'01.Concept'/f'{actor}_RoyalCourtV2.png'
        if digest(reference)!=art[actor]['sha256'] or digest(art[actor]['output'])!=art[actor]['sha256']:
            raise ValueError('Corresponding original artwork hash changed: '+actor)
        prefix='Character/'+GROUP+'/'+actor+'/V01/SQ/'
        def descriptor(path,relative,source_hash,kind):
            return dict(name=path.name,path=prefix+relative,projectRelativePath=prefix+relative,
                url=ORIGIN+'/api/skyhaven/review-files/'+GROUP+'/'+actor+'/'+source_hash+'/'+('model.glb' if kind=='model' else 'artwork.png'),
                extension=path.suffix[1:],size=path.stat().st_size,sourceHash=source_hash,kind=kind)
        file=descriptor(model,'05.Delivery/'+model.name,sha,'model')
        image=descriptor(reference,'01.Concept/'+reference.name,art[actor]['sha256'],'image')
        hold=row['stage']=='appearance-hold'
        state='외형 보류 기록 · 오른쪽 소매' if hold else '별도 리깅 FBX 인계 기록 있음'
        note='현재 표시: V01 SQ '+candidate+' 정적 GLB · 스킨 없음 · 텍스처 '+str(len(gltf.get('images',[])))+'개 내장. '+state+'. 별도 FBX의 리깅·Unity 판정과 사용자 채택은 이 GLB에 상속하지 않습니다.'
        identity='character:'+actor
        variant=dict(id=actor+':V01:SQ:'+candidate,name='V01 SQ '+candidate+' · 정적 GLB',model=file,
            textures=[],images=[],rig='Static',reviewCandidate=True,thumbnail=None,
            embeddedTextures=len(gltf.get('images',[])),
            compatibility=dict(candidate=False,web='unverified',unity='unverified',note=note))
        entities.append(dict(id=identity,sourceCharacterId=actor,name=row['name'],category='characters',
            group=GROUP,game='skyhaven',libraryScope='remake',origin='Registered review candidate',
            candidate=candidate,productionVersion='V01',quality='SQ',reviewCandidate=True,
            status='검토 후보 · 정적 GLB · '+state,publication=dict(listed=True,livePreview=True),
            validationScope='static GLB preview; separate rig handoff; no inherited approval',
            rigReview=dict(recordedStatus=row['stage'],sourceRecord=Path(intake).name,
                sourceRecordHash=record_hash,recordFileModifiedAt=record_modified,
                scope='Historical FBX handoff provenance, not the current character verdict',
                fbxSourceHash=row['input']['fbx']['sha256']),
            variants=[variant],primaryVariant=variant['id'],related=[file,image],relatedCount=2,
            cover=dict(url=image['url'],sourceHash=image['sourceHash'],kind='concept',label='대응 전신 원화'),
            aliases=[actor,'DK4','대항해시대4','Royal Court V2']))
    return dict(schemaVersion=1,group=GROUP,entities=entities)


def body(value):
    return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(',',':'))


def publish(payload,site):
    site=Path(site);current=read(site/'data/current.json')
    if current['mode']!='hosted-catalog':raise ValueError('Expected existing hosted catalog')
    routes=current['routes'].copy();catalog=read(site/routes[API])
    ids={e['id'] for e in payload['entities']}
    for existing in catalog['entities']:
        if existing['id'] in ids and (existing.get('sourceCharacterId') not in {None,existing['id'].removeprefix('character:')} or existing['group']!=GROUP):
            raise ValueError('Existing unrelated character identity collision')
    catalog['entities']=[e for e in catalog['entities'] if e['id'] not in ids]+[{k:v for k,v in e.items() if k!='related'} for e in payload['entities']]
    outputs={routes[API]:catalog,'data/registered-characters.json':payload}
    routes[API+'/registered-characters']='data/registered-characters.json'
    for entity in payload['entities']:
        route=API+'/assets/'+quote(entity['id'],safe='')
        relative='data/details/'+hashlib.sha256(route.encode()).hexdigest()+'.json'
        routes[route]=relative;outputs[relative]=entity
    for relative in routes.values():
        path=(site/relative).resolve()
        if not path.is_relative_to((site/'data').resolve()):raise ValueError('Route escapes metadata directory')
    payloads={relative.removeprefix('data/'):body(outputs[relative] if relative in outputs else read(site/relative)) for relative in routes.values()}
    revision=hashlib.sha256(json.dumps(payloads,sort_keys=True).encode()).hexdigest()
    if revision==current.get('revision'):return dict(changed=False,characters=len(ids),revision=revision)
    for relative,value in outputs.items():
        path=site/relative;path.parent.mkdir(parents=True,exist_ok=True)
        temp=path.with_suffix('.tmp');temp.write_text(body(value),encoding='utf-8');temp.replace(path)
    current.update(routes=routes,revision=revision,publishedAt=datetime.now(timezone.utc).isoformat())
    (site/'data/current.json').write_text(body(current),encoding='utf-8')
    return dict(changed=True,characters=len(ids),revision=revision,mediaFilesCopied=0)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--intake',required=True,type=Path)
    parser.add_argument('--art-manifest',required=True,type=Path)
    parser.add_argument('--site',type=Path,default=Path(__file__).resolve().parents[1])
    args=parser.parse_args()
    print(json.dumps(publish(build(args.intake,args.art_manifest),args.site)))
