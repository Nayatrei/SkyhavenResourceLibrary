"""Publish the exact reviewed UC static gear through the existing catalog and viewer."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import shutil
import struct
from urllib.parse import quote

from PIL import Image

API = '/comfy/skyhaven/api/library'
GROUP = 'UnchartedChronicleProps'


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8-sig'))


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def publish(intake, site):
    site = Path(site)
    source = read(intake)
    if source['roleCount'] != 22 or source['uniqueModelCount'] != 21:
        raise ValueError('Expected the reviewed 22 roles / 21 unique models')
    current = read(site / 'data/current.json')
    routes = current['routes'].copy()
    catalog = read(site / routes[API])
    archive = read(site / 'artwork/catalog.json')
    entities, art, published = [], [], []

    def media(path, expected=None):
        path = Path(path)
        sha = digest(path)
        if expected and expected != sha:
            raise ValueError('Source bytes changed: ' + path.name)
        relative = 'artwork/uc-props/' + sha + path.suffix.lower()
        target = site / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists():
            if digest(target) != sha:
                raise ValueError('Published file collision')
        else:
            shutil.copyfile(path, target)
        return dict(name=path.name, path=relative, url='/' + relative,
                    storage='site', extension=path.suffix[1:].lower(),
                    sourceHash=sha, size=path.stat().st_size, kind='model' if path.suffix == '.glb' else 'image')

    for row in source['assets']:
        key = row['id']
        identity = 'uc-prop:' + key
        review = read(row['reviewer']['record'])
        if digest(row['reviewer']['record']) != row['reviewer']['sha256']:
            raise ValueError('Independent review changed')
        original_id = row.get('reusedFrom') or key
        verdict = next(x for x in review['assets'] if x['id'] == original_id)
        if verdict['uvVerdict'] != 'APPROVED' or verdict['bakeVerdict'] != 'APPROVED_512_WITH_RECORDED_LIMITATIONS':
            raise ValueError('Exact-file independent review required')
        if digest(row['native']['path']) != row['native']['sha256']:
            raise ValueError('Native changed')
        for item in row['maps'].values():
            if digest(item['path']) != item['sha256']:
                raise ValueError('Reviewed map changed')
        model = media(row['export']['path'], row['export']['sha256'])
        raw = Path(row['export']['path']).read_bytes()
        if struct.unpack_from('<III', raw) != (0x46546c67, 2, len(raw)):
            raise ValueError('Expected GLB2')
        gltf = json.loads(raw[20:20 + struct.unpack_from('<I', raw, 12)[0]])
        if gltf.get('skins') or len(gltf.get('meshes', [])) != 1 or any('uri' in x for k in ['buffers', 'images'] for x in gltf.get(k, [])):
            raise ValueError('Expected a self-contained static single mesh')
        preview = media(row['preview'])
        uv = media(row['staffUV']['sheet'], row['staffUV']['sheetSHA256'])
        with Image.open(row['preview']) as image:
            width, height = image.size
        weapon_type = ('staff' if 'Staff' in key else 'sword' if 'Sword' in key or 'Scabbard' in key
                       else 'spear' if 'Spear' in key else 'axe' if 'Axe' in key
                       else 'bow' if 'Longbow' in key else 'firearm' if 'Matchlock' in key
                       else 'blunt' if 'Mace' in key else 'other')
        status = '정적 모델 · UV·512 PBR 독립 검수 통과 · 착장 미검수'
        note = '512 검수 화면 범위 승인. 128 확대의 문양·금색 경계 한계 기록. 몸피팅·리깅·Unity·사용자 최종 채택은 별도. High 기하 복원/AO 생성 아님.'
        variant = dict(id=identity + ':V01:SQ', name='V01 SQ · 정적 Low · 512 PBR', model=model,
                       rig='Static', textures=[], images=[uv], thumbnail=preview,
                       reviewCandidate=True, compatibility=dict(candidate=False, web='unverified', unity='unverified', note=note))
        entity = dict(id=identity, name=key.replace('_', ' '), identityId=key, group=GROUP,
                      category='weapons', game='uncharted-chronicle', libraryScope='remake',
                      origin='Reviewed character gear', productionVersion='V01', quality='SQ',
                      reviewCandidate=True, status=status, variants=[variant], primaryVariant=variant['id'],
                      related=[model, preview, uv], relatedCount=3, cover=preview,
                      aliases=[key, 'Uncharted Chronicle', '언차티드', weapon_type],
                      staticGear=dict(tris=row['tris'], dimensions_m=row['dimensions_m'], pivot=row['pivot'],
                                      reusedFrom=row.get('reusedFrom'), bodyFit=False, rig=False, unity=False,
                                      reviewSHA256=row['reviewer']['sha256'], sourceIntakeSHA256=digest(intake)))
        entities.append(entity)
        art.append(dict(id=identity, assetId=identity, identityId=key, name=entity['name'],
                        pack=GROUP, package='Uncharted Chronicle · 별도 장비', game='uncharted-chronicle',
                        libraryScope='remake', kind='equipment', weaponType=weapon_type,
                        previewKind='model-capture', preview=preview, original=preview,
                        width=width, height=height, role=str(row['tris']) + ' tris · 실제 모델 캡처',
                        approvalKind='technical-review', status=status, reason=note, version='V01 SQ PBR512',
                        uvSheet=uv, reusedFrom=row.get('reusedFrom')))
        published.append(dict(id=identity, role=key, model=model, preview=preview, uv=uv))

    ids = {e['id'] for e in entities}
    for item in catalog['entities']:
        if item['id'] in ids and item.get('group') != GROUP:
            raise ValueError('Unrelated entity collision')
    catalog['entities'] = [e for e in catalog['entities'] if e['id'] not in ids] + [{k: v for k, v in e.items() if k != 'related'} for e in entities]
    archive['items'] = [a for a in archive['items'] if a['id'] not in ids] + art
    archive['packs'][GROUP] = dict(name='Uncharted Chronicle · 장비', package='Uncharted Chronicle',
                                  description='22개 장비 역할 · 21개 고유 정적 모델 · UV·512 PBR 검수')
    outputs = {routes[API]: catalog, 'data/uc-static-props.json': dict(schemaVersion=1, group=GROUP, entities=entities, published=published)}
    routes[API + '/uc-static-props'] = 'data/uc-static-props.json'
    for entity in entities:
        route = API + '/assets/' + quote(entity['id'], safe='')
        relative = 'data/details/' + hashlib.sha256(route.encode()).hexdigest() + '.json'
        routes[route] = relative
        outputs[relative] = entity
    for relative, value in outputs.items():
        (site / relative).write_text(encode(value), encoding='utf-8')
    (site / 'artwork/catalog.json').write_text(encode(archive), encoding='utf-8')
    current.update(routes=routes, revision=hashlib.sha256(encode({p: outputs.get(p, read(site / p)) for p in set(routes.values())}).encode()).hexdigest(),
                   publishedAt=datetime.now(timezone.utc).isoformat())
    (site / 'data/current.json').write_text(encode(current), encoding='utf-8')
    index = site / 'index.html'
    html = index.read_text(encoding='utf-8')
    marker = r'(<script type="application/json" id="skyhaven-deployment">)(.*?)(</script>)'
    def revision(match):
        spec = json.loads(match[2])
        spec['characterArt']['revision'] = digest(site / 'artwork/catalog.json')
        return match[1] + json.dumps(spec, ensure_ascii=False) + match[3]
    html, count = re.subn(marker, revision, html)
    if count != 1:
        raise ValueError('Deployment descriptor changed')
    html = re.sub(r'(assets/skyhaven-library\.mjs\?v=)[^" ]+', r'\g<1>uc-props-v1', html, count=1)
    index.write_text(html, encoding='utf-8')
    return dict(roles=len(entities), uniqueModels=len({e['variants'][0]['model']['sourceHash'] for e in entities}),
                group=GROUP, revision=current['revision'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--intake', required=True, type=Path)
    parser.add_argument('--site', type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    print(json.dumps(publish(args.intake, args.site)))
