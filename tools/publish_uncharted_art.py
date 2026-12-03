"""Publish an explicitly registered Uncharted cast and its existing cover/bust files."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
from PIL import Image

STATUSES={'user-accepted','current-web-art','candidate','delivered','retouch-unconfirmed'}
CHARACTER_FIELDS=('id','name','nameEn','role','roleLabel','protagonistId','factionId','region','summary','nameStatus','shortName')

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def publish(source,site):
    source,site=Path(source),Path(site)
    manifest=json.loads(source.read_text('utf-8'))
    result={key:manifest[key] for key in ('schemaVersion','title','project','date','roles','protagonists','factions')}
    result['characters']=[]
    ids={row['id'] for row in manifest['characters']}
    if len(ids)!=len(manifest['characters']):raise ValueError('Duplicate character ID')
    roles={row['id'] for row in result['roles']}
    factions={row['id'] for row in result['factions']}
    leaders={row['id'] for row in result['protagonists']}
    files={}
    for person in manifest['characters']:
        if person['role'] not in roles or person['factionId'] not in factions or (person['protagonistId'] and person['protagonistId'] not in leaders):
            raise ValueError('Unknown cast classification')
        row={key:person[key] for key in CHARACTER_FIELDS if key in person}
        row['artwork']={}
        for mode in ('cover','bust'):
            art=person['artwork'].get(mode)
            if not art:
                row['artwork'][mode]=None
                continue
            path=Path(art['sourcePath'])
            if art['status'] not in STATUSES or path.suffix.lower() not in ('.png','.jpg','.jpeg','.webp'):
                raise ValueError('Unregistered or rejected artwork')
            sha=digest(path)
            if sha!=art['sourceHash']:raise ValueError('Source artwork hash changed: '+person['id'])
            with Image.open(path) as image:
                width,height=image.size
                image.verify()
            relative='artwork/uncharted/media/'+sha+path.suffix.lower()
            if (site/relative).exists() and digest(site/relative)!=sha:
                raise ValueError('Static artwork collision')
            files[relative]=(path,sha)
            row['artwork'][mode]={'url':relative,'sourceHash':sha,'width':width,'height':height,'status':art['status'],'storage':'site'}
        result['characters'].append(row)
    result['counts']={'characters':len(ids),'covers':sum(bool(row['artwork']['cover']) for row in result['characters']),'busts':sum(bool(row['artwork']['bust']) for row in result['characters'])}
    html=(site/'index.html').read_text('utf-8')
    match=re.search(r'(<script type="application/json" id="skyhaven-deployment">)(.*?)(</script>)',html,re.S)
    if not match:raise ValueError('Missing site deployment configuration')
    spec=json.loads(match[2])
    # Validate every source and target before publishing; preserve all existing bytes.
    for relative,(path,sha) in files.items():
        if digest(path)!=sha:raise ValueError('Artwork changed while publishing')
    for relative,(path,sha) in files.items():
        target=site/relative
        if not target.exists():
            target.parent.mkdir(parents=True,exist_ok=True)
            shutil.copy2(path,target)
        if digest(target)!=sha:raise ValueError('Artwork copy verification failed')
    body=json.dumps(result,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    revision=hashlib.sha256(body.encode()).hexdigest()
    output=site/'artwork/uncharted.json'
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(body,encoding='utf-8')
    spec['unchartedArt']={'catalog':'artwork/uncharted.json','revision':revision}
    (site/'index.html').write_text(html[:match.start(2)]+json.dumps(spec,ensure_ascii=False)+html[match.end(2):],encoding='utf-8')
    return {**result['counts'],'images':len(files),'revision':revision}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',required=True,type=Path)
    parser.add_argument('--site',type=Path,default=Path(__file__).resolve().parents[1])
    args=parser.parse_args()
    print(json.dumps(publish(args.source,args.site)))
