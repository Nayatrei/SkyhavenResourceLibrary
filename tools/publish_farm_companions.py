"""Publish approved standalone Farm concepts or reviewed static stages on the same IDs."""
import argparse,json,re,shutil
from pathlib import Path
from PIL import Image
from publish_mythic_companions import read,sha,glb_document,review_web_copy
from publish_griffin_companions import public_capture,checked

ORDER_SHA='98b13905d89336fa32a25d277118191dae5874cbf1cc02bbc70c71f09c1e1972'
SCOPE='farm-animal-companions'
PACK='Farm Animal Companions'
ROLES={'BaseColor','Normal','Metallic','Roughness'}

def intake(source,expected_sha):
    source=Path(source).resolve()
    if sha(source)!=expected_sha:raise ValueError('Approved concept manifest changed')
    data=read(source);order_path=source.parent.parent/'Order.json'
    if sha(order_path)!=ORDER_SHA or data['orderSHA']!=ORDER_SHA or data['category']!=PACK:raise ValueError('Wrong approved order/category')
    order=read(order_path);expected={m['id']:m for m in order['members']};members=data['members']
    if len(members)!=29 or len({m['id'] for m in members})!=29 or {m['id'] for m in members}!=set(expected) or len({m['code'] for m in members})!=29:raise ValueError('Exact29 selected identities required')
    for m in members:
        original=expected[m['id']];path=Path(m['file']).resolve()
        if m['code']!=original['code'] or m['species']!=original['species'] or m['stage']!='concept' or m['key']!=f"Companions/{m['id']}/V01/SQ":raise ValueError('Concept identity/stage changed')
        if path.parent!=Path(original['root']).resolve()/'01.Concept' or path.suffix.lower()!='.png' or sha(path)!=m['sha256']:raise ValueError('Selected standalone source changed')
        if path.name!=m['code']+'-Model-Input-v001.png':raise ValueError('Standalone selected input required')
        with Image.open(path) as image:
            if list(image.size)!=m['pixels']:raise ValueError('Selected image dimensions changed')
    return members

def publish(source,site,scratch,expected_sha):
    members=intake(source,expected_sha);site=Path(site);scratch=Path(scratch);target=site/'data/farm-companions.json'
    if target.exists() and any(e.get('variants') for e in read(target)['entities']):raise ValueError('Concept refresh cannot remove later reviewed model stages')
    media=site/'artwork/farm-companions/media';media.mkdir(parents=True,exist_ok=True);entities=[]
    for m in members:
        clean=public_capture(m['file'],scratch/m['id']);digest=sha(clean);dest=media/(digest+'.png')
        if not dest.exists():shutil.copyfile(clean,dest)
        if sha(dest)!=digest:raise ValueError('Public image copy mismatch')
        file=dict(name=m['code']+' · '+m['name']+' · 채택 원화 V01.png',path=dest.relative_to(site).as_posix(),url='/'+dest.relative_to(site).as_posix(),kind='image',extension='png',size=dest.stat().st_size,sourceHash=digest,originalSourceHash=m['sha256'],dimensions=m['pixels'])
        summary=dict(stage='concept',status='채택 단독 원화 · 모델 공개 전',version='V01 SQ · 원화 V01',bindReview='원화 단계 · 리그 검수 전',motionReview='모델·동작 공개 전',observation='독립 자료 분류 · 게임 귀속 및 정식 게임 승인과 별도')
        entities.append(dict(id='companion:'+m['id'],sourceCharacterId=m['id'],productionKey=m['key'],name=m['name'],code=m['code'],species=m['species'],category='companions',group=PACK,libraryScope=SCOPE,farmCompanion=True,productionVersion='V01',artVersion='V01',quality='SQ',reviewCandidate=True,artOnly=True,variants=[],cover=file,related=[file],relatedCount=1,status=summary['status'],reviewSummary=summary,aliases=[m['code'],m['species'],m['name'],m['id'],PACK,'농장 동료']))
    payload=dict(schemaVersion=1,scope=SCOPE,collection=PACK,sourceInputHash=expected_sha,orderSourceHash=ORDER_SHA,entities=entities,counts=dict(total=29,species=18,concept=29))
    raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    if re.search(r'[A-Za-z]:[\\/]|ReferenceOnly|billing|credits|viewBox',raw,re.I):raise ValueError('Private/unselected publication metadata')
    target.parent.mkdir(parents=True,exist_ok=True);temp=target.with_suffix('.tmp');temp.write_text(raw,encoding='utf-8',newline='\n');temp.replace(target)
    return dict(count=29,revision=sha(target))

def static_intake(source,expected_sha,entities):
    source=Path(source).resolve();checked(source,expected_sha)
    data=read(source);review_file=data['source'];checked(review_file['path'],review_file['sha256'])
    if data['category']!=PACK or data['scope']!=SCOPE or data['gameAssigned'] is not False or data['version']!='V01' or data['line']!='SQ':raise ValueError('Wrong static publication scope')
    order_path=source.parent.parent/'Order.json';checked(order_path,ORDER_SHA)
    orders={m['id']:m for m in read(order_path)['members']};reviews={m['id']:m for m in read(review_file['path'])['members']};seen=set()
    if not data['members']:raise ValueError('Reviewed static members required')
    for m in data['members']:
        e=entities.get('companion:'+m['id']);review=reviews.get(m['id'],{})
        if not e or m['id'] in seen or m['code']!=e['code'] or m['key']!=e['productionKey'] or m['stage']!='pbr' or m['sourceSHA256']!=e['cover']['originalSourceHash']:raise ValueError('Static concept identity changed')
        seen.add(m['id'])
        if review.get('staticDisplay') is not True or any(m[k]!=review.get(k) for k in ('code','key','stage','sourceSHA256','glb','maps')):raise ValueError('Static review does not approve selected files')
        root=Path(orders[m['id']]['root']).resolve();model=checked(m['glb']['path'],m['glb']['sha256'],m['glb']['bytes'],root)
        if model.suffix.lower()!='.glb' or set(m['maps'])!=ROLES:raise ValueError('Selected static GLB and four maps required')
        glb_document(model,animated=False)
        for role,f in m['maps'].items():
            path=checked(f['path'],f['sha256'],f['bytes'],root)
            if path.parent!=root/'03.Texture' or path.name!=m['code']+'-'+role+'-4K.jpg':raise ValueError('Selected 4K map required')
            with Image.open(path) as image:
                if image.size!=(4096,4096) or image.format!='JPEG' or image.getexif() or 'comment' in image.info:raise ValueError('Clean 4K JPEG required')
        if e['variants'] and e['reviewSummary']['stage']!='pbr':raise ValueError('Static update cannot remove a later stage')
    return data['members']

def publish_stages(stage_source,stage_sha,site):
    if not stage_source or len(stage_source)!=len(stage_sha):raise ValueError('Paired approved stage sources and hashes required')
    site=Path(site);target=site/'data/farm-companions.json';payload=read(target)
    if payload['scope']!=SCOPE or payload['orderSourceHash']!=ORDER_SHA or len(payload['entities'])!=29 or len({e['id'] for e in payload['entities']})!=29:raise ValueError('Existing Farm roster required')
    entities={e['id']:e for e in payload['entities']};members=[]
    for source,digest in zip(stage_source,stage_sha):members.extend(static_intake(source,digest,entities))
    if len({m['id'] for m in members})!=len(members):raise ValueError('Duplicate static update')
    media=site/'artwork/farm-companions/media';media.mkdir(parents=True,exist_ok=True)
    for m in members:
        e=entities['companion:'+m['id']]
        revision=re.search(r'_v\d{3}$',Path(m['glb']['path']).stem).group()[1:]
        label='V01 SQ · 정적 PBR 4K · '+revision
        def public_file(dest,name,kind):
            relative=dest.relative_to(site).as_posix()
            return dict(name=name,path=relative,url='/'+relative,kind=kind,extension=dest.suffix[1:],size=dest.stat().st_size,sourceHash=sha(dest))
        clean=review_web_copy(m['glb']['path'],media)
        model=public_file(clean,m['code']+' · '+e['name']+' · V01 SQ 정적 PBR 4K.glb','model');model['sourceModelHash']=m['glb']['sha256']
        maps=[]
        for role in ('BaseColor','Normal','Metallic','Roughness'):
            f=m['maps'][role];dest=media/(f['sha256']+'.jpg')
            if not dest.exists():shutil.copyfile(f['path'],dest)
            if sha(dest)!=f['sha256']:raise ValueError('Public map copy mismatch')
            texture=public_file(dest,m['code']+' · '+role+' · 4K.jpg','texture');texture.update(role=role,dimensions=[4096,4096]);maps.append(texture)
        e['variants']=[dict(id=e['sourceCharacterId']+':V01:SQ:pbr',name=label,sourceRevision=revision,model=model,textures=maps,images=[],rig='Static',reviewCandidate=True,compatibility=dict(candidate=False,note='정적 PBR 검토 · 리그·동작 검수 전'))]
        e['artOnly']=False;e['related']=[e['cover'],*maps];e['relatedCount']=len(e['related'])
        summary=dict(stage='pbr',status='형상·PBR 검수 · 정적 4K',version=label,bindReview='리그 검수 전',motionReview='정적 GLB · 동작 없음',observation='독립 자료 분류 · 게임 귀속 및 정식 게임 승인과 별도')
        if m['code']=='01B':summary['observation']+=' · 원본 초기 시야는 옆면입니다. 드래그해 다른 면을 확인하세요.'
        e['reviewSummary']=summary;e['status']=summary['status']
    payload['staticInputHashes']=list(dict.fromkeys(payload.get('staticInputHashes',[])+stage_sha))
    payload['counts'].update(staticPBR=sum(bool(e['variants']) for e in entities.values()),artOnly=sum(e['artOnly'] for e in entities.values()))
    raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    if re.search(r'[A-Za-z]:[\\/]|ReferenceOnly|billing|credits|viewBox',raw,re.I):raise ValueError('Private publication metadata')
    temp=target.with_suffix('.tmp');temp.write_text(raw,encoding='utf-8',newline='\n');temp.replace(target)
    return dict(updated=len(members),counts=payload['counts'],revision=sha(target))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--site',required=True)
    for name in ('source','scratch','expected-sha'):p.add_argument('--'+name)
    p.add_argument('--stage-source',action='append',default=[]);p.add_argument('--stage-sha',action='append',default=[])
    args=p.parse_args()
    if args.stage_source:
        if args.source or args.expected_sha or args.scratch:p.error('Choose concept or static stage publication')
        result=publish_stages(args.stage_source,args.stage_sha,args.site)
    else:
        if not all((args.source,args.expected_sha,args.scratch)) or args.stage_sha:p.error('Concept source/hash/scratch required')
        result=publish(args.source,args.site,args.scratch,args.expected_sha)
    print(json.dumps(result))
