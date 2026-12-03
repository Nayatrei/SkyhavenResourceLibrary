"""Verify all registered public bytes and embedded textures against the owner allowlist."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from io import BytesIO
import json
from pathlib import Path
import struct
import urllib.request

from PIL import Image


def inspect_glb(data):
    if struct.unpack_from('<III',data)!=(0x46546c67,2,len(data)):
        raise ValueError('Expected GLB2 bytes')
    size,kind=struct.unpack_from('<II',data,12)
    if kind!=0x4e4f534a:raise ValueError('Missing GLB JSON')
    gltf=json.loads(data[20:20+size]);bin_start=20+size+8
    if gltf.get('skins') or len(gltf.get('meshes',[]))!=2 or len(gltf.get('images',[]))!=6:
        raise ValueError('Selected static mesh/texture contract changed')
    if any('uri' in record for key in ('buffers','images') for record in gltf.get(key,[])):
        raise ValueError('Unexpected external texture/buffer dependency')
    textures=[]
    for image in gltf['images']:
        view=gltf['bufferViews'][image['bufferView']]
        start=bin_start+view.get('byteOffset',0);payload=data[start:start+view['byteLength']]
        with Image.open(BytesIO(payload)) as picture:
            width,height=picture.size;picture.verify()
        if (width,height)!=(2048,2048):raise ValueError('Expected actual 2K embedded textures')
        textures.append(dict(width=width,height=height,sha256=hashlib.sha256(payload).hexdigest(),mime=image['mimeType']))
    return dict(meshes=2,skins=0,embeddedTextures=textures)


def verify(payload,allowlist):
    entities=payload['entities'];ids=[e['sourceCharacterId'] for e in entities]
    if len(ids)!=41 or len(set(ids))!=41:raise ValueError('Expected 41 unique registered actors')
    expected={f['relativePath']:f for f in allowlist['files']}
    files=[f for e in entities for f in e['related']]
    if len(files)!=82 or {f['path'] for f in files}!=set(expected):raise ValueError('Missing, duplicated or extra public file')
    def check(file):
        result=dict(path=file['path'],url=file['url'],status='failed')
        try:
            owner=expected[file['path']]
            if file['sourceHash']!=owner['sha256']:raise ValueError('Registration differs from owner SHA')
            request=urllib.request.Request(file['url'],headers={'Origin':'https://skyhaven.genesisframeworks.com'})
            with urllib.request.urlopen(request,timeout=45) as response:
                result.update(http=response.status,contentType=response.headers.get('Content-Type'),cors=response.headers.get('Access-Control-Allow-Origin'))
                if response.status!=200 or result['cors'] not in {'*','https://skyhaven.genesisframeworks.com'}:
                    raise ValueError('Public browser access/CORS unavailable')
                data=response.read(owner['bytes']+1)
            if len(data)!=owner['bytes'] or hashlib.sha256(data).hexdigest()!=owner['sha256']:
                raise ValueError('Public file size/SHA differs from selected source')
            if owner['role']=='model':result.update(inspect_glb(data))
            else:
                with Image.open(BytesIO(data)) as image:result.update(width=image.width,height=image.height);image.verify()
            result.update(status='passed',sha256=owner['sha256'])
        except Exception as error:result['error']=str(error)
        return result
    with ThreadPoolExecutor(max_workers=4) as pool:results=list(pool.map(check,files))
    return dict(status='passed' if all(f['status']=='passed' for f in results) else 'failed',
        characters=41,files=len(results),passedFiles=sum(f['status']=='passed' for f in results),
        embeddedTextures=sum(len(f.get('embeddedTextures',[])) for f in results),results=results)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry',required=True,help='Published HTTPS JSON URL or local prepared registration')
    parser.add_argument('--allowlist',required=True,type=Path)
    parser.add_argument('--output',required=True,type=Path)
    args=parser.parse_args()
    if args.registry.startswith('https://'):
        with urllib.request.urlopen(args.registry,timeout=15) as response:payload=json.load(response)
    else:payload=json.loads(Path(args.registry).read_text(encoding='utf-8-sig'))
    result=verify(payload,json.loads(args.allowlist.read_text(encoding='utf-8-sig')))
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({key:result[key] for key in ('status','characters','files','passedFiles','embeddedTextures')}))
    raise SystemExit(0 if result['status']=='passed' else 1)
