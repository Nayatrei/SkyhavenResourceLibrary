"""Publish fixed-ID fleet rosters without changing characters, art or production records."""
import argparse
import hashlib
import json
from pathlib import Path
import re


def publish(source,site):
    site=Path(site)
    groups=[group for group in json.loads(Path(source).read_text(encoding='utf-8-sig'))['groups'] if group['sourceId']!='ordo-ignis']
    path=site/'artwork/uncharted.json'
    catalog=json.loads(path.read_text(encoding='utf-8'))
    people={p['id']:p for p in catalog['characters']}
    if len(groups)!=7 or sum(p.get('unitGrade')!='unassigned-companion' for p in people.values()) not in {148,167}:
        raise ValueError('Expected seven fleets and the existing character roster')
    rows=[]
    for group in groups:
        members=group['publicCharacterIds']
        related=group['publicRelatedIds']
        if len(set(members+related))!=len(members+related) or any(key not in people for key in members+related):
            raise ValueError('Duplicate or missing roster identity')
        leader=group.get('leaderId')
        if leader and (members!=[leader,*group['crew']]):
            raise ValueError('Leader and departure crew must match the fixed roster')
        url=group['archiveUrl'] if group['archiveStatusAtAudit']==200 else 'https://uncharted.genesisframeworks.com/'
        if not re.fullmatch(r'https://uncharted\.genesisframeworks\.com/(?:development/characters/[a-z-]+/)?',url):
            raise ValueError('Unsupported official fleet link')
        rows.append(dict(id=leader or group['sourceId'],name=group['label'],sourceId=group['sourceId'],
            memberIds=members,relatedIds=related,companionIds=group['crew'] if group['sourceId'] in {'rena-arua','seraphis-mile'} else [],
            worldCharacters=group.get('worldCharacters',[]),archiveUrl=url))
    if len({r['id'] for r in rows})!=7 or not {r['id'] for r in catalog['protagonists'] if r.get('sourceId')!='ordo-ignis'}<= {r['id'] for r in rows}:
        raise ValueError('Existing fleet filter identities must survive')
    catalog['protagonists']=rows
    body=json.dumps(catalog,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n'
    revision=hashlib.sha256(body.encode()).hexdigest()
    index=site/'index.html'
    html=index.read_text(encoding='utf-8')
    match=re.search(r'(<script type="application/json" id="skyhaven-deployment">)(.*?)(</script>)',html,re.S)
    spec=json.loads(match[2]);spec['unchartedArt']['revision']=revision
    path.write_text(body,encoding='utf-8',newline='\n')
    index.write_text(html[:match.start(2)]+json.dumps(spec,ensure_ascii=False)+html[match.end(2):],encoding='utf-8',newline='\n')
    return dict(fleets=len(rows),characters=len(people),revision=revision)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',required=True,type=Path)
    parser.add_argument('--site',type=Path,default=Path(__file__).resolve().parents[1])
    print(json.dumps(publish(**vars(parser.parse_args()))))
