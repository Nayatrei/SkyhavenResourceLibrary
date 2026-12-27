"""Publish only the approved standalone Farm Animal Companions concept intake."""
import argparse,json,re,shutil
from pathlib import Path
from PIL import Image
from publish_mythic_companions import read,sha
from publish_griffin_companions import public_capture

ORDER_SHA='98b13905d89336fa32a25d277118191dae5874cbf1cc02bbc70c71f09c1e1972'
SCOPE='farm-animal-companions'
PACK='Farm Animal Companions'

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

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('source','site','scratch','expected-sha'):p.add_argument('--'+name,required=True)
    print(json.dumps(publish(**vars(p.parse_args()))))
