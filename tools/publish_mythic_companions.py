"""Publish the explicitly selected Companions V01/SQ review stages; rerun to update the same IDs."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import struct
import subprocess

def read(p):return json.loads(Path(p).read_text(encoding='utf-8-sig'))
def sha(p):
    with Path(p).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def glb_document(p,animated=True):
    data=Path(p).read_bytes()
    if struct.unpack_from('<II',data)!=(0x46546c67,2):raise ValueError('GLB2 required')
    length=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+length])
    if not doc.get('meshes'):raise ValueError('Mesh required')
    if animated and (not doc.get('skins') or not doc.get('animations')):raise ValueError('Skin and motion must survive web export')
    if animated is False and (doc.get('skins') or doc.get('animations')):raise ValueError('PBR stage must remain static')
    if any('uri' in x for key in ('buffers','images') for x in doc.get(key,[])):raise ValueError('External GLB resource')
    if re.search(r'[A-Za-z]:[\\/]|/Users/|/home/',json.dumps(doc)):raise ValueError('Private path in web GLB')
    if animated and re.search(r'[a-fA-F0-9]{8}[-_][a-fA-F0-9]{4}[-_][a-fA-F0-9]{4}[-_][a-fA-F0-9]{4}[-_][a-fA-F0-9]{12}',json.dumps(doc)):raise ValueError('Generation identifier in motion web GLB')
    return doc

def review_web_copy(path,media,animated=False,preserve_motion_metadata=False):
    """Preserve BIN bytes; optionally retain reviewed joint names and motion events."""
    raw=Path(path).read_bytes();length=struct.unpack_from('<I',raw,12)[0]
    # Inspect structure first; optional private labels are removed below. The output
    # still passes the full static/motion and public-metadata validation.
    doc=glb_document(path,animated=None)
    def clean(value):
        if isinstance(value,dict):return {k:clean(v) for k,v in value.items() if (preserve_motion_metadata or k!='extras') and (k!='name' or preserve_motion_metadata and isinstance(v,str) and not re.search(r'Studio|[A-Za-z]:[\\/]|[a-fA-F0-9]{8}[-_][a-fA-F0-9]{4}[-_][a-fA-F0-9]{4}[-_][a-fA-F0-9]{4}[-_][a-fA-F0-9]{12}',v,re.I))}
        if isinstance(value,list):return [clean(v) for v in value]
        return value
    animation_names=[a.get('name','') for a in doc.get('animations',[])]
    if animated and any(not re.fullmatch(r'[A-Za-z][A-Za-z0-9_ -]{0,60}',name) for name in animation_names):raise ValueError('Unsafe motion name')
    doc=clean(doc);doc['asset'].pop('generator',None)
    for animation,name in zip(doc.get('animations',[]),animation_names):animation['name']=name
    text=json.dumps(doc,separators=(',',':')).encode();text+=b' '*((-len(text))%4)
    if re.search(rb'[a-fA-F0-9]{8}[-_][a-fA-F0-9]{4}[-_][a-fA-F0-9]{4}[-_][a-fA-F0-9]{4}[-_][a-fA-F0-9]{12}',text):raise ValueError('Remote identifier remains in web metadata')
    binary=raw[20+length:]
    body=struct.pack('<III',0x46546c67,2,20+len(text)+len(binary))+struct.pack('<II',len(text),0x4e4f534a)+text+binary
    target=media/(hashlib.sha256(body).hexdigest()+'.glb')
    if not target.exists():target.write_bytes(body)
    if target.read_bytes()!=body:raise ValueError('Static web copy mismatch')
    glb_document(target,animated=animated)
    return target

def static_web_copy(path,media):return review_web_copy(path,media)

def selected_motion_overlay(stage_file,matrix_file,allowed_codes=None):
    """Resolve a complete authorized group from its verified delivery."""
    stages=read(stage_file);models=read(matrix_file)['models']
    groups=[{'05A','05B','05C','05D','05E'}]
    if allowed_codes:groups.extend([set(allowed_codes),set(allowed_codes)|groups[0]])
    if set(stages)!=set(models) or set(stages) not in groups:raise ValueError('Exact five or baseline motion identities required')
    motion={}
    for code,s in stages.items():
        source=models[code];verification=source['verification']
        if sha(verification['path'])!=verification['sha256']:raise ValueError('Motion verification changed: '+code)
        v=read(verification['path'])
        if s['code']!=code or s['id']!=v['id'] or s['key']!=f"Companions/{s['id']}/V01/SQ" or s['stage']!='motion-review':raise ValueError('Motion identity changed: '+code)
        if s['fbxSha256']!=source['fbx']['sha256'] or v['fbx']!=source['fbx'] or s['videoSha256']!=source['movie']['sha256']:raise ValueError('Motion delivery changed: '+code)
        if s['bones']!=v['boneCount'] or not s['states'] or len(s['states'])!=len(set(s['states'])) or len(s['states'])!=len(v['clips']) or set(s['states'])!={c.get('name',c.get('state')) for c in v['clips']}:raise ValueError('Motion review structure changed: '+code)
        if s['maps']!={k:f['sha256'] for k,f in v['maps'].items()} or set(s['maps'])!={'BaseColor','Normal','Metallic','Roughness'}:raise ValueError('Selected motion maps changed: '+code)
        motion[code]=dict(key=s['key'],version=s['version'],fbx=source['fbx'],video=source['movie'],maps=v['maps'],states=s['states'])
    return stages,motion

def publish(handoff,site,scratch,blender,motion_stage=None,motion_matrix=None):
    handoff,site,scratch=map(Path,(handoff,site,scratch))
    motion=read(handoff/'V01/Manager/Review30-Motion-v002.json')['currentMotion']
    stage_path=handoff/'V01/Manager/Skyhaven/Stage-Review.json';stages=read(stage_path)
    pbr_path=stage_path.with_name('Stage-05-PBR.json');pbr=read(pbr_path)['rows'] if pbr_path.exists() else {}
    if not set(pbr).issubset({'05A','05B','05C','05D','05E'}):raise ValueError('Unapproved PBR identity')
    stages.update({code:row for code,row in pbr.items() if code not in motion})
    if bool(motion_stage)!=bool(motion_matrix):raise ValueError('Both approved motion inputs required')
    stage_files=motion_stage if isinstance(motion_stage,list) else [motion_stage] if motion_stage else []
    matrix_files=motion_matrix if isinstance(motion_matrix,list) else [motion_matrix] if motion_matrix else []
    if len(stage_files)!=len(matrix_files):raise ValueError('Paired motion inputs required')
    baseline_codes=set(motion);updated=set()
    for stage_file,matrix_file in zip(stage_files,matrix_files):
        selected_stages,selected_motion=selected_motion_overlay(stage_file,matrix_file,baseline_codes)
        if updated.intersection(selected_motion):raise ValueError('Duplicate motion group')
        updated.update(selected_motion);stages.update(selected_stages);motion.update(selected_motion)
    previous_path=site/'data/mythic-companions.json'
    previous={e['id']:e for e in read(previous_path)['entities']} if previous_path.exists() else {}
    members=read(handoff/'V01/Order.json')['members']+read(handoff/'V02/Order.json')['members']
    if len(members)!=30 or len({m['id'] for m in members})!=30 or not set(motion).issubset({m['code'] for m in members}):raise ValueError('Exact selected 30-pet intake required')
    # Validate the entire selected intake before exposing a catalog or copying any files.
    for m in members:
        s=stages[m['code']];v=motion.get(m['code'])
        if s['id']!=m['id'] or s['artSha256']!=m['sha256'] or sha(m['pinnedConcept'])!=m['sha256']:raise ValueError('Concept identity/hash changed')
        if v:
            if v['key']!=s['key'] or s['fbxSha256']!=v['fbx']['sha256'] or s['videoSha256']!=v['video']['sha256']:raise ValueError('Motion review source changed')
            if s['maps']!={k:f['sha256'] for k,f in v['maps'].items()}:raise ValueError('Motion review maps changed')
            for role,f in [('fbx',v['fbx']),('video',v['video']),*v['maps'].items()]:
                if sha(f['path'])!=f['sha256']:raise ValueError('Source changed: '+m['code']+'/'+role)
        elif m['code'] in pbr:
            if s['key']!=f"Companions/{m['id']}/V01/SQ" or s['stage']!='pbr':raise ValueError('PBR production key changed')
            for f in [s['glb'],*s['maps'].values()]:
                if sha(f['path'])!=f['sha256']:raise ValueError('PBR source changed')
            glb_document(s['glb']['path'],animated=False)
    media=site/'artwork/companions/media';media.mkdir(parents=True,exist_ok=True)
    def file(path,kind):
        path=Path(path);digest=sha(path);target=media/(digest+path.suffix.lower())
        if not target.exists():shutil.copyfile(path,target)
        if sha(target)!=digest:raise ValueError('Publication copy mismatch')
        return dict(name=path.name,path=target.relative_to(site).as_posix(),url='/'+target.relative_to(site).as_posix(),sourceHash=digest,kind=kind,extension=path.suffix.lower()[1:],size=target.stat().st_size)
    entities=[]
    for m in members:
        code=m['code'];s=stages[code];v=motion.get(code);concept=file(m['pinnedConcept'],'image');related=[concept];variants=[]
        if v:
            request=dict(fbx=v['fbx']['path'],maps={k:f['path'] for k,f in v['maps'].items()},output=str(scratch/(m['id']+'.glb')))
            stamp=hashlib.sha256(json.dumps([v['fbx']['sha256'],s['maps'],sha(Path(__file__).with_name('export_companion_preview.py'))],sort_keys=True).encode()).hexdigest()
            receipt=scratch/(m['id']+'.stamp')
            prior=previous.get('companion:'+m['id'],{});prior_model=(prior.get('variants') or [{}])[0].get('model',{})
            cached=media/(prior_model.get('sourceHash','')+'.glb')
            reusable=(prior_model.get('originalSourceHash')==v['fbx']['sha256'] and
                      {f['sourceHash'] for f in prior.get('related',[]) if f['kind']=='texture'}=={f['sha256'] for f in v['maps'].values()} and
                      cached.is_file() and sha(cached)==prior_model['sourceHash'])
            if reusable:request['output']=str(cached)
            elif not Path(request['output']).exists() or not receipt.exists() or receipt.read_text()!=stamp:
                scratch.mkdir(parents=True,exist_ok=True)
                req=scratch/'request.json';req.write_text(json.dumps(request),encoding='utf-8')
                with (scratch/'conversion.log').open('w',encoding='utf-8') as log:
                    subprocess.run([str(blender),'--background','--factory-startup','--disable-autoexec','--threads','4','--python',str(Path(__file__).with_name('export_companion_preview.py')),'--',str(req)],stdout=log,stderr=subprocess.STDOUT,check=True)
                receipt.write_text(stamp)
            doc=glb_document(request['output'])
            if len(doc['skins'])!=1 or len(doc['skins'][0]['joints'])!=s['bones']:raise ValueError('Selected skin joint count changed: '+code)
            if {a['name'] for a in doc['animations']}!=set(v['states']):raise ValueError('Selected clip names changed: '+code)
            model=file(request['output'],'model');model.update(name=m['id']+'.glb',originalSourceHash=v['fbx']['sha256'])
            related.extend(file(f['path'],'texture') for f in v['maps'].values());related.append(file(v['video']['path'],'video'))
            variants=[dict(id=m['id']+':V01:SQ',name='V01 SQ · '+v['version'],model=model,textures=[],images=[],rig='Creature',reviewCandidate=True,compatibility=dict(candidate=False,note='동작 검수 중 · 자체 클립 열람 · 게임 적용 및 최종 승인 전'))]
        elif code in pbr:
            web=static_web_copy(s['glb']['path'],media)
            model=file(web,'model');model.update(name=m['id']+'.glb',sourceModelHash=s['glb']['sha256']);related.extend(file(f['path'],'texture') for f in s['maps'].values())
            variants=[dict(id=m['id']+':V01:SQ',name='V01 SQ · '+s['modelVersion'],model=model,textures=[],images=[],rig='Static',reviewCandidate=True,compatibility=dict(candidate=False,note=s['status']))]
        summary={k:s[k] for k in ('stage','status','species','version','modelVersion','bindReview','motionReview','observation','states','bones','samples','triangles') if k in s}
        entities.append(dict(id='companion:'+m['id'],sourceCharacterId=m['id'],productionKey=s['key'],name=m['name']+' · '+m['selectedTitle'],category='companions',group='Uncharted Mythic Pets',game='uncharted',libraryScope='uncharted',quality='SQ',productionVersion='V01',status=s['status'],mythicPet=True,reviewCandidate=True,artOnly=not variants,variants=variants,cover=concept,related=related,relatedCount=len(related),reviewSummary=summary,aliases=[code,m['species'],m['selectedTitle'],'신화 펫']))
        print(code,'ready',flush=True)
    payload=dict(schemaVersion=1,entities=entities,counts=dict(total=30,motion=len(motion),static=len(set(pbr)-set(motion))),reviewSourceHash=sha(stage_path),pbrReviewSourceHash=sha(pbr_path) if pbr else None)
    if stage_files:payload.update(motionReviewSourceHash=sha(stage_files[-1]),motionMatrixSourceHash=sha(matrix_files[-1]),motionReviewSources=[sha(p) for p in stage_files],motionMatrixSources=[sha(p) for p in matrix_files])
    raw=json.dumps(payload,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    (site/'data/mythic-companions.json').write_text(raw,encoding='utf-8',newline='\n')
    return dict(count=len(entities),motion=len(motion),revision=hashlib.sha256(raw.encode()).hexdigest())

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('handoff','site','scratch','blender'):p.add_argument('--'+name,required=True,type=Path)
    for name in ('motion-stage','motion-matrix'):p.add_argument('--'+name,type=Path,action='append')
    print(json.dumps(publish(**vars(p.parse_args()))))
