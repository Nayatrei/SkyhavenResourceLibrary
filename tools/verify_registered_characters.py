"""Verify all registered public bytes and embedded textures against the owner allowlist."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from io import BytesIO
import json
from pathlib import Path
import struct
import subprocess

from PIL import Image


def fetch_public(url,limit,origin=''):
    # The public edge rejects Python-urllib with error 1010. Use the project's
    # normal Node fetch client; no user-agent impersonation or credentials.
    script="""const r=await fetch(process.argv[1],{headers:process.argv[3]?{Origin:process.argv[3]}:{},signal:AbortSignal.timeout(45000)});
process.stderr.write(JSON.stringify({status:r.status,contentType:r.headers.get('content-type'),cors:r.headers.get('access-control-allow-origin')}));
if(r.status!==200)process.exit(2);
const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>Number(process.argv[2]))process.exit(3);process.stdout.write(bytes);"""
    result=subprocess.run(['node','--input-type=module','-e',script,url,str(limit),origin],capture_output=True,timeout=60)
    headers=json.loads(result.stderr) if result.stderr.startswith(b'{') else {}
    if result.returncode:raise ValueError('Public fetch failed: HTTP '+str(headers.get('status','transport error')))
    return result.stdout,headers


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
            data,headers=fetch_public(file['url'],owner['bytes']+1,'https://skyhaven.genesisframeworks.com')
            result.update(http=headers['status'],contentType=headers['contentType'],cors=headers['cors'])
            if result['cors'] not in {'*','https://skyhaven.genesisframeworks.com'}:
                raise ValueError('Public browser access/CORS unavailable')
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
        payload=json.loads(fetch_public(args.registry,2*1024**2)[0])
    else:payload=json.loads(Path(args.registry).read_text(encoding='utf-8-sig'))
    result=verify(payload,json.loads(args.allowlist.read_text(encoding='utf-8-sig')))
    args.output.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps({key:result[key] for key in ('status','characters','files','passedFiles','embeddedTextures')}))
    raise SystemExit(0 if result['status']=='passed' else 1)
