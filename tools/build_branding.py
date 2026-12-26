"""Import the approved glass icon release without altering its artwork."""
import argparse
import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'branding'
VERSION = '20261226-glass1'
FILES = ('favicon.ico', 'favicon-16x16.png', 'favicon-32x32.png',
         'favicon-48x48.png', 'apple-touch-icon.png', 'icon-192.png',
         'icon-512.png', 'icon-1024.png', 'maskable-icon-192.png', 'maskable-icon-512.png')


def build(release):
    domains = json.loads((release / 'DOMAINS.json').read_text(encoding='utf-8'))
    key = domains['skyhaven.genesisframeworks.com']
    if key != 'skyhaven':
        raise ValueError('The release must map Skyhaven to apps/skyhaven')
    source = release / 'apps' / key
    approved = json.loads((release / 'ICONS.json').read_text(encoding='utf-8'))['items'][key]['outputs']
    for name in FILES:
        if hashlib.sha256((source / name).read_bytes()).hexdigest() != approved[name]:
            raise ValueError(f'Approved release hash mismatch: {name}')
    for name in FILES:
        shutil.copyfile(source / name, ROOT / name)
    manifest = json.loads((ROOT / 'site.webmanifest').read_text(encoding='utf-8'))
    manifest['icons'] = [dict(src=f'/branding/{prefix}icon-{size}.png?v={VERSION}',
                              sizes=f'{size}x{size}', type='image/png',
                              purpose='maskable' if prefix else 'any')
                         for prefix, sizes in (('', (192, 512, 1024)), ('maskable-', (192, 512)))
                         for size in sizes]
    (ROOT / 'site.webmanifest').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n', encoding='utf-8', newline='\n')
    records = {p.relative_to(ROOT).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
               for p in ROOT.rglob('*') if p.is_file() and p.name != 'asset-sources.json'}
    provenance = dict(site='https://skyhaven.genesisframeworks.com/',
                      source='genesis-glass-20261226/apps/skyhaven', version=VERSION,
                      derivation='Byte-for-byte import of the approved Genesis glass icon release',
                      sourceFiles={name: approved[name] for name in FILES}, files=records)
    (ROOT / 'asset-sources.json').write_text(json.dumps(provenance, ensure_ascii=False, indent=2)+'\n', encoding='utf-8', newline='\n')
    print(json.dumps({'version': VERSION, 'imported': len(FILES)}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('release', type=Path, help='Genesis glass release containing DOMAINS.json, ICONS.json and apps/')
    build(parser.parse_args().release)
