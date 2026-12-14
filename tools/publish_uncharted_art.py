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
        for person in json.loads(catalog_path.read_text('utf8')).get('characters',[]):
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

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',required=True,type=Path)
    parser.add_argument('--site',type=Path,default=Path(__file__).resolve().parents[1])
    args=parser.parse_args()
    print(json.dumps(publish(args.source,args.site)))
