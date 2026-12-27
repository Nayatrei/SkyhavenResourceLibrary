"""Publish only the two approved V05 Griffin concepts and V01/SQ motion deliveries."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import subprocess
import struct
import zlib
from PIL import Image
from publish_mythic_companions import read,sha,glb_document,review_web_copy

IDS={'uc-griffin-fair-wind','uc-griffin-red-sail'}
ROLES={'BaseColor','Normal','Metallic','Roughness'}

def public_capture(path,scratch):
    """Keep original PNG pixels/color chunks; remove renderer text and EXIF only."""
    path=Path(path);raw=path.read_bytes()
    if raw[:8]!=b'\x89PNG\r\n\x1a\n':raise ValueError('PNG capture required')
    chunks=[];offset=8
    while offset<len(raw):
        length=struct.unpack_from('>I',raw,offset)[0];end=offset+12+length
        if end>len(raw):raise ValueError('Invalid capture chunk')
        kind=raw[offset+4:offset+8];body=raw[offset+8:offset+8+length]
        if zlib.crc32(kind+body)&0xffffffff!=struct.unpack_from('>I',raw,end-4)[0]:raise ValueError('Invalid capture checksum')
        if kind not in {b'tEXt',b'zTXt',b'iTXt',b'eXIf'}:chunks.append(raw[offset:end])
        offset=end
    clean=raw[:8]+b''.join(chunks)
    with Image.open(io.BytesIO(raw)) as before,Image.open(io.BytesIO(clean)) as after:
        if before.mode!=after.mode or before.size!=after.size or before.tobytes()!=after.tobytes():raise ValueError('Capture pixels changed')
    target=Path(scratch)/path.name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(clean)
    return target

def checked(path,digest,size=None,root=None):
    path=Path(path).resolve()
    if root and not path.is_relative_to(Path(root).resolve()):raise ValueError('Selected file escapes actor root')
    if not path.is_file() or sha(path)!=digest or (size is not None and path.stat().st_size!=size):raise ValueError('Selected file changed: '+path.name)
    return path

def prepare_intake(handoff,readback_sha,delivery_sha):
    handoff=Path(handoff).resolve();rb_path=handoff/'ArtLead-Delivery-Readback.json';delivery_path=handoff/'Creature-Motion-Delivery.json';order_path=handoff/'Order.json'
    checked(rb_path,readback_sha);checked(delivery_path,delivery_sha)
    rb,delivery,order=map(read,(rb_path,delivery_path,order_path))
    if rb['deliverySHA256']!=delivery_sha or order['artVersion']!='V05' or order['productionVersion']!='V01' or order['quality']!='SQ' or order['collection']!='Companions':raise ValueError('Wrong approved art/production intake')
    rosters=[order['members'],delivery['members'],rb['members']]
    if any(len(rows)!=2 or {r.get('id',r.get('character')) for r in rows}!=IDS for rows in rosters):raise ValueError('Exact two Griffin identities required')
    deliveries={r['character']:r for r in delivery['members']};reviews={r['id']:r for r in rb['members']};rows=[]
    for art in order['members']:
        actor=art['id'];m=deliveries[actor];review=reviews[actor];root=Path(art['root']).resolve()
        if (root.name,root.parent.name,root.parents[1].name,root.parents[2].name)!=('SQ','V01',actor,'Companions'):raise ValueError('Wrong production root')
        if review['stage']!='delivery' or review['state']!='done' or not review['clipsMatchManifest'] or review['distinctFBXAnimationStacks']!=46 or m['clips']!=46:raise ValueError('Reviewed46-clip delivery required')
        if art['sha256']!=review['artSHA256'] or art['name']!=review['name'] or m['name']!=review['name']:raise ValueError('Concept review mismatch')
        concept=checked(art['pinnedConcept'],art['sha256'],root=root);checked(art['source'],art['sha256'])
        if concept.parent.name!='01.Concept' or concept.suffix.lower()!='.png':raise ValueError('Pinned concept required')
        with Image.open(concept) as image:
            if list(image.size)!=art['pixels']:raise ValueError('Concept dimensions changed')
        verification_path=checked(m['verification'],m['verificationSHA256'],root=root);v=read(verification_path)
        if v['staticGameMeshPass'] is not True or v['validatedClipCount']!=46 or v['boneCount']!=m['bones']:raise ValueError('Delivery verification mismatch')
        def selected(path):
            path=Path(path).resolve();relative=path.relative_to(root).as_posix();f=v['files'][relative]
            checked(path,f['sha256'],f['bytes'],root)
            return dict(path=str(path),sha256=f['sha256'],bytes=f['bytes'])
        fbx=selected(m['fullFBX']);blend=selected(m['editingBlend'])
        if fbx['sha256']!=m['fbxSHA256'] or blend['sha256']!=m['blendSHA256'] or Path(fbx['path']).parent.name!='05.Delivery':raise ValueError('Selected FBX/BLEND changed')
        manifest=selected(m['manifest']);clips=read(manifest['path'])
        states=list(clips['clips'])
        if clips['fps']!=30 or clips['clipCount']!=46 or len(states)!=46 or any(not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,59}',s) for s in states):raise ValueError('Exact46 named30fps clips required')
        for clip in clips['clips'].values():
            if clip['fps']!=30 or clip['end']<=clip['start']:raise ValueError('Invalid motion range')
        signature=review['signatureClip'].split('|')[-1]
        if signature not in states:raise ValueError('Signature clip missing')
        maps={}
        for relative in v['files']:
            match=re.fullmatch(r'03\.Texture/[^/]+_(BaseColor|Normal|Metallic|Roughness)_4K\.(?:jpg|png)',relative)
            if not match:continue
            role=match[1]
            if role in maps:raise ValueError('Ambiguous map role')
            maps[role]=selected(root/relative)
            with Image.open(maps[role]['path']) as image:
                if image.size!=(4096,4096):raise ValueError('Selected4K map dimensions changed')
                if re.search(r'[A-Za-z]:[\\/]|/Users/|/home/',str(image.info)+str(dict(image.getexif()))):raise ValueError('Private image metadata')
        if set(maps)!=ROLES:raise ValueError('Four explicit PBR maps required')
        video=selected(m['preview']);capture=selected(m['signature'])
        if video['sha256']!=review['previewSHA256'] or Path(video['path']).suffix.lower()!='.mp4' or Path(capture['path']).suffix.lower()!='.png':raise ValueError('Review media mismatch')
        rows.append(dict(id=actor,name=art['name'],title=art['selectedTitle'],art=dict(path=str(concept),sha256=art['sha256'],bytes=concept.stat().st_size),fbx=fbx,blendSourceHash=blend['sha256'],maps=maps,video=video,capture=capture,manifest=manifest,states=states,clips=clips['clips'],signature=signature,bones=m['bones'],triangles=v['meshTriangles'],warnings=v['meshWarnings']))
    return dict(readbackSourceHash=readback_sha,deliverySourceHash=delivery_sha,artOrderSourceHash=sha(order_path),rows=rows)

def validate_web(path,row):
    doc=glb_document(path)
    joints={j for skin in doc['skins'] for j in skin['joints']}
    if len(joints)!=row['bones']:raise ValueError('Selected skin bone count changed')
    if len(doc['animations'])!=46 or {a['name'] for a in doc['animations']}!=set(row['states']):raise ValueError('Reviewed46 clips must survive export')
    for clip in doc['animations']:
        if not clip.get('channels') or not clip.get('samplers'):raise ValueError('Empty animation clip')
        if any(doc['accessors'][s['input']]['count']<2 for s in clip['samplers']):raise ValueError('Animation time keys missing')
    triangles=sum(doc['accessors'][p['indices']]['count']//3 for mesh in doc['meshes'] for p in mesh['primitives'])
    if triangles!=row['triangles']:raise ValueError('Selected geometry triangle count changed')
    return doc

def publish(handoff,site,scratch,blender,readback_sha,delivery_sha,qa_script=None):
    intake=prepare_intake(handoff,readback_sha,delivery_sha);site=Path(site).resolve();scratch=Path(scratch).resolve();scratch.mkdir(parents=True,exist_ok=True)
    qa_script=Path(qa_script) if qa_script else Path.home()/'.agents/skills/blender-asset-qa/scripts/qa_check.py'
    if not qa_script.is_file() or not qa_script.with_name('_bpyx.py').is_file():raise ValueError('Existing asset QA scripts required')
    exporter=Path(__file__).with_name('export_companion_preview.py');ready=[]
    for row in intake['rows']:
        work=scratch/row['id'];work.mkdir(exist_ok=True);output=work/'motion.glb';stamp=work/'export.stamp'
        signature=hashlib.sha256(json.dumps([row['fbx']['sha256'],{k:f['sha256'] for k,f in row['maps'].items()},sha(exporter),sha(qa_script),sha(qa_script.with_name('_bpyx.py'))],sort_keys=True).encode()).hexdigest()
        request=dict(fbx=row['fbx']['path'],maps={k:f['path'] for k,f in row['maps'].items()},output=str(output),source_contract=dict(bones=row['bones'],states=row['states'],triangles=row['triangles']),qa_script=str(qa_script),qa_report=str(work/'source-qa.json'))
        if not output.exists() or not stamp.exists() or stamp.read_text()!=signature:
            req=work/'request.json';req.write_text(json.dumps(request),encoding='utf-8')
            with (work/'conversion.log').open('w',encoding='utf-8') as log:subprocess.run([str(blender),'--background','--factory-startup','--disable-autoexec','--threads','4','--python-exit-code','1','--python',str(exporter),'--',str(req)],stdout=log,stderr=subprocess.STDOUT,check=True)
            validate_web(output,row);stamp.write_text(signature)
        if not read(work/'source-qa.json')['qa']['pass']:raise ValueError('Current source QA record required')
        validate_web(output,row);ready.append((row,output))
    media=site/'artwork/companions/media';media.mkdir(parents=True,exist_ok=True)
    def file(path,kind):
        path=Path(path);digest=sha(path);target=media/(digest+path.suffix.lower())
        if not target.exists():shutil.copyfile(path,target)
        if sha(target)!=digest:raise ValueError('Published copy mismatch')
        return dict(name=path.name,path=target.relative_to(site).as_posix(),url='/'+target.relative_to(site).as_posix(),sourceHash=digest,kind=kind,extension=path.suffix[1:].lower(),size=target.stat().st_size)
    entities=[]
    for row,output in ready:
        web=review_web_copy(output,media,True);validate_web(web,row)
        model=file(web,'model');model.update(name=row['id']+'.glb',originalSourceHash=row['fbx']['sha256'])
        art=file(row['art']['path'],'image');capture=file(public_capture(row['capture']['path'],scratch/row['id']/'metadata'),'image');capture['originalSourceHash']=row['capture']['sha256'];video=file(row['video']['path'],'video');maps=[file(row['maps'][role]['path'],'texture') for role in ('BaseColor','Normal','Metallic','Roughness')]
        related=[art,capture,*maps,video]
        variant=dict(id=row['id']+':V01:SQ',name='V01 SQ · 자체46동작',model=model,textures=[],images=[],rig='Creature',reviewCandidate=True,compatibility=dict(candidate=False,note='제작 검수 납품본 · 자체46클립 · Unity·게임 최종 판정 별도'))
        observation=f"원본 메시 QA 경고 {len(row['warnings'])}건 보존 · 웹 변환은 원본 수정과 구분"
        if row['fbx']['sha256']=='818c0bfce85021b227966d30bb74d47093117f7c90b38dbe2c838a8138ab4a93':observation+=' · 붉은돛: 원본 삼각화의 미세 UV 면20개 유지, 후속 보완 관찰'
        summary=dict(stage='motion-review',status='원화 V05 · V01/SQ 리그·46동작 검수 납품본',version='V01 SQ · 원화 V05',bindReview=f"선택 FBX 리그 검수 인계 · {row['bones']}본",motionReview='제작 담당46클립30fps 재반입 검수 인계 · Unity 반입 별도',observation=observation,states=row['states'],bones=row['bones'],triangles=row['triangles'],signatureClip=row['signature'])
        entities.append(dict(id='companion:'+row['id'],sourceCharacterId=row['id'],productionKey='Companions/'+row['id']+'/V01/SQ',name=row['name'],category='companions',group='Uncharted Griffins',game='uncharted',libraryScope='uncharted',quality='SQ',productionVersion='V01',artVersion='V05',status=summary['status'],griffinCompanion=True,reviewCandidate=True,artOnly=False,variants=[variant],cover=art,related=related,relatedCount=len(related),reviewSummary=summary,aliases=[row['id'],row['name'],row['title'],'그리핀','Griffin','Uncharted']))
    payload=dict(schemaVersion=1,collection='UnchartedGriffins',counts=dict(total=2,motion=2),entities=entities,**{k:v for k,v in intake.items() if k!='rows'})
    raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    if re.search(r'[A-Za-z]:[\\/]|/Users/|/home/|\.blend|billing|credits|studio',raw,re.I):raise ValueError('Private publication metadata')
    target=site/'data/griffin-companions.json';temp=target.with_suffix('.tmp');temp.write_text(raw,encoding='utf-8',newline='\n');temp.replace(target)
    return dict(count=2,clips=92,revision=sha(target))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for key in ('handoff','site','scratch','blender','readback-sha','delivery-sha'):p.add_argument('--'+key,required=True)
    p.add_argument('--qa-script')
    print(json.dumps(publish(**vars(p.parse_args()))))
