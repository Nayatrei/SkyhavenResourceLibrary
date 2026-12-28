"""Publish approved standalone Farm concepts or reviewed stages on the same IDs."""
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
    orders={m['id']:m for m in read(order_path)['members']};review_doc=read(review_file['path']);reviews={m.get('id') or m['key'].split('/')[1]:m for m in review_doc['members']} if 'members' in review_doc else None;seen=set()
    if not data['members']:raise ValueError('Reviewed static members required')
    for m in data['members']:
        e=entities.get('companion:'+m['id']);review=reviews.get(m['id'],{}) if reviews is not None else None
        if not e or m['id'] in seen or m['code']!=e['code'] or m['key']!=e['productionKey'] or m['stage']!='pbr' or m['sourceSHA256']!=e['cover']['originalSourceHash']:raise ValueError('Static concept identity changed')
        seen.add(m['id'])
        if review is not None:
            if review.get('stage')=='staticReview':
                if review.get('key')!=m['key'] or review.get('code')!=m['code'] or review.get('glb')!=m['glb'] or review.get('motionApproved') is not False or review.get('after',{}).get('animated')!=0 or not review.get('decision'):raise ValueError('Static attachment packet mismatch')
                m['reviewObservation']=review['decision']
            elif review.get('bind') and review.get('skinFBX'):
                if review.get('key')!=m['key'] or review.get('code')!=m['code'] or review.get('glb')!=m['glb'] or not review_doc.get('decision') or not review.get('notes'):raise ValueError('Selected static bind review mismatch')
                m['reviewObservation']=review['notes']
                revision=re.search(r'(?:^|[-_])(v\d{3})$',data.get('batch',''))
                if revision:m['reviewRevision']=revision.group(1)
            elif review.get('staticDisplay') is not True or any(m[k]!=review.get(k) for k in ('code','key','stage','sourceSHA256','glb','maps')):raise ValueError('Static review does not approve selected files')
        elif len(data['members'])!=1 or review_doc.get('id')!=m['id'] or review_doc.get('key')!=m['key'] or review_doc.get('selected')!=m['glb'] or not review_doc.get('decision'):raise ValueError('Selected attachment review mismatch')
        else:
            m['reviewObservation']=review_doc['decision']
            revision=re.search(r'(?:^|[-_])(v\d{3})$',data.get('batch',''))
            if revision:m['reviewRevision']=revision.group(1)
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
        match=re.search(r'_v\d{3}$',Path(m['glb']['path']).stem)
        revision=match.group()[1:] if match else m.get('reviewRevision','검수 보완본')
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
        if m.get('reviewObservation'):summary['observation']+=' · '+m['reviewObservation']
        e['reviewSummary']=summary;e['status']=summary['status']
    payload['staticInputHashes']=list(dict.fromkeys(payload.get('staticInputHashes',[])+stage_sha))
    payload['counts'].update(staticPBR=sum(bool(e['variants']) for e in entities.values()),artOnly=sum(e['artOnly'] for e in entities.values()))
    raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    if re.search(r'[A-Za-z]:[\\/]|ReferenceOnly|billing|credits|viewBox',raw,re.I):raise ValueError('Private publication metadata')
    temp=target.with_suffix('.tmp');temp.write_text(raw,encoding='utf-8',newline='\n');temp.replace(target)
    return dict(updated=len(members),counts=payload['counts'],revision=sha(target))

def motion_intake(source,expected_sha,entities):
    source=Path(source).resolve();checked(source,expected_sha);data=read(source)
    if data['category']!=PACK or data['scope']!=SCOPE or data['gameAssigned'] is not False or data['version']!='V01' or data['line']!='SQ':raise ValueError('Wrong motion publication scope')
    selected=data['source'];checked(selected['path'],selected['sha256']);review=read(selected['path'])
    if review['motionStagePlayback'] is not True or review['gameApproval'] is not False:raise ValueError('Motion review playback scope required')
    order_path=source.parent.parent/'Order.json';checked(order_path,ORDER_SHA);orders={m['id']:m for m in read(order_path)['members']}
    reviews={m['code']:m for m in review['members']};seen=set();total=0
    if not data['members'] or len(data['members'])!=len(reviews) or len(review['members'])!=len(reviews) or {m['code'] for m in data['members']}!=set(reviews):raise ValueError('Exact reviewed motion group required')
    for m in data['members']:
        e=entities.get('companion:'+m['id']);v=reviews.get(m['code'],{});static=next((v for v in e.get('variants',[]) if v['rig']=='Static'),None) if e else None
        if not static or m['id'] in seen or m['code']!=e['code'] or m['key']!=e['productionKey'] or m['sourceSHA256']!=e['cover']['originalSourceHash'] or m['staticSHA256']!=static['model']['sourceModelHash'] or m['stage']!='motion' or m['motionVersion']!='v001' or m['fps']!=30:raise ValueError('Motion concept/static identity changed')
        seen.add(m['id'])
        if v.get('sourceAndPlaybackVerified') is not True or v.get('embeddedTexturesUnchanged') is not True or v['key']!=m['key'] or v['modelSHA']!=m['glb']['sha256'] or v['movieSHA']!=m['video']['sha256'] or v['states']!=m['states'] or v['observation']!=m['observation'] or v['rigRevision']!=m['rigVersion']:raise ValueError('Selected motion review mismatch')
        root=Path(orders[m['id']]['root']).resolve();checked(v['source']['path'],v['source']['sha256'],root=root);production=read(v['source']['path'])
        if any(production[k]!=m[k] for k in ('id','key','glb','video','states','fps')) or [{k:c[k] for k in m['clips'][0]} for c in production['clips']]!=m['clips']:raise ValueError('Motion delivery changed')
        states=['Walk','Run','Attack1','Attack2','Attack3']+(['Fly'] if m['code'] in {'01A','01B','02A','10A','10D','11A','11D','12A','16C','17B','17C'} else [])
        if m['states']!=states or [c['name'] for c in m['clips']]!=states or len(set(states))!=len(states):raise ValueError('Approved animal clip set changed')
        for role in ('glb','video'):
            f=m[role];path=checked(f['path'],f['sha256'],f['bytes'],root)
            if path.parent!=root/'05.Delivery' or path.suffix.lower()!=('.glb' if role=='glb' else '.mp4'):raise ValueError('Selected motion/video file required')
        doc=glb_document(m['glb']['path'],animated=None)
        if len(doc.get('skins',[]))!=1 or len(doc['skins'][0]['joints'])!=v['joints'] or len(doc.get('animations',[]))!=len(states) or {a.get('name') for a in doc['animations']}!=set(states):raise ValueError('Motion skin/clip structure changed')
        total+=len(states)
    if total!=review['clips'] or sum(c['samples'] for m in data['members'] for c in m['clips'])!=review['perFormatSamples']:raise ValueError('Motion reviewed totals changed')
    return data,review

def publish_motion(motion_source,motion_sha,site):
    site=Path(site);target=site/'data/farm-companions.json';payload=read(target);entities={e['id']:e for e in payload['entities']}
    if payload['scope']!=SCOPE or len(entities)!=29 or payload['orderSourceHash']!=ORDER_SHA:raise ValueError('Existing Farm roster required')
    data,review=motion_intake(motion_source,motion_sha,entities);reviews={v['code']:v for v in review['members']};media=site/'artwork/farm-companions/media'
    for m in data['members']:
        e=entities['companion:'+m['id']];static=next(v for v in e['variants'] if v['rig']=='Static');v=reviews[m['code']]
        if not e.get('staticReviewSummary'):e['staticReviewSummary']=e['reviewSummary']
        def file(dest,name,kind):
            relative=dest.relative_to(site).as_posix();return dict(name=name,path=relative,url='/'+relative,kind=kind,extension=dest.suffix[1:],size=dest.stat().st_size,sourceHash=sha(dest))
        clean=review_web_copy(m['glb']['path'],media,animated=True,preserve_motion_metadata=True);model=file(clean,m['code']+' · '+e['name']+' · 동작 검수 v001.glb','model');model['sourceModelHash']=m['glb']['sha256']
        original=glb_document(m['glb']['path'],animated=None);web=glb_document(clean,animated=True)
        if any(original[k]!=web[k] for k in ('nodes','skins','animations')):raise ValueError('Motion nodes/skin/curves changed')
        dest=media/(m['video']['sha256']+'.mp4')
        if not dest.exists():shutil.copyfile(m['video']['path'],dest)
        if sha(dest)!=m['video']['sha256']:raise ValueError('Motion video copy mismatch')
        video=file(dest,m['code']+' · 원화·3D 비교 v001.mp4','video')
        motion=dict(id=e['sourceCharacterId']+':V01:SQ:motion:v001',name='동작 검수 v001 · '+str(len(m['states']))+'클립',sourceRevision='v001',model=model,textures=static['textures'],images=[],rig='Creature',reviewCandidate=True,compatibility=dict(candidate=False,note='자체 클립 검수용 재생 · 게임·최종 승인과 별도'))
        e['variants']=[motion,static];e['farmMotionReview']=True;e['related']=[f for f in e['related'] if f['kind']!='video']+[video];e['relatedCount']=len(e['related'])
        e['reviewSummary']=dict(stage='motion-review',status='동작 검수용 재생 · v001',version='V01 SQ · 동작 v001 · 리그 '+m['rigVersion'],bones=v['joints'],states=m['states'],clips=m['clips'],bindReview='리그 '+m['rigVersion']+' · '+str(v['joints'])+'본 · 게임 적용 검증과 별도',motionReview=v['decision'],reviewScope=review['scope'],observation=m['observation'])
        e['status']=e['reviewSummary']['status']
    payload['motionInputHashes']=list(dict.fromkeys(payload.get('motionInputHashes',[payload['motionInputHash']] if payload.get('motionInputHash') else [])+[motion_sha]));payload['motionInputHash']=motion_sha
    current=[e for e in payload['entities'] if e.get('farmMotionReview')];payload['counts'].update(motion=len(current),clips=sum(len(e['reviewSummary']['states']) for e in current))
    raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    if re.search(r'[A-Za-z]:[\\/]|ReferenceOnly|billing|credits|viewBox|Studio',raw,re.I):raise ValueError('Private motion publication metadata')
    temp=target.with_suffix('.tmp');temp.write_text(raw,encoding='utf-8',newline='\n');temp.replace(target)
    return dict(updated=len(data['members']),counts=payload['counts'],revision=sha(target))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--site',required=True)
    for name in ('source','scratch','expected-sha'):p.add_argument('--'+name)
    p.add_argument('--stage-source',action='append',default=[]);p.add_argument('--stage-sha',action='append',default=[])
    p.add_argument('--motion-source');p.add_argument('--motion-sha')
    args=p.parse_args()
    if args.motion_source:
        if not args.motion_sha or args.source or args.stage_source:p.error('Choose one approved publication mode')
        result=publish_motion(args.motion_source,args.motion_sha,args.site)
    elif args.stage_source:
        if args.source or args.expected_sha or args.scratch:p.error('Choose concept or static stage publication')
        result=publish_stages(args.stage_source,args.stage_sha,args.site)
    else:
        if not all((args.source,args.expected_sha,args.scratch)) or args.stage_sha:p.error('Concept source/hash/scratch required')
        result=publish(args.source,args.site,args.scratch,args.expected_sha)
    print(json.dumps(result))
