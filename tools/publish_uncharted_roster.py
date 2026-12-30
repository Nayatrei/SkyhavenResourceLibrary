"""Publish only the reviewed Uncharted game names and Character Tales directory fields."""
import argparse
import hashlib
import json
from pathlib import Path
import re


ART_REVIEW_SHA = 'bb3aca40b46d1326aec922bcfa15f2450d38b8c61efb355d1cd7acdacb22565d'
REVIEW_SHA = 'd5e687a59e664d7c388c2cdd8a8ba2dcfb67369214d9d865d9bcf178f4c93947'


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def publish(site, game, review_path, art_review_path):
    if digest(review_path.read_bytes()) != REVIEW_SHA:
        raise ValueError('The reviewed Uncharted membership input changed')
    review = read(review_path)
    catalog_path = site / 'artwork/uncharted.json'
    catalog = read(catalog_path)
    characters = {p['id']: p for p in catalog['characters']}
    if len(characters) != len(catalog['characters']):
        raise ValueError('Duplicate published character ID')

    def checked(relative):
        relative = relative.replace('/', chr(92))
        path = (game / relative).resolve()
        if not path.is_relative_to(game.resolve()) or digest(path.read_bytes()) != review['sourceSha256'][relative]:
            raise ValueError('Reviewed game export changed: ' + relative)
        return read(path)

    roster = checked('Features/Roster/Editor/EntityWardrobe/UnchartedRoster.json')
    game_people = {p['id']: p for p in roster['people']}
    if len(game_people) != review['authoritativeIds'] or set(game_people) != set(characters):
        raise ValueError('The reviewed game and web IDs differ')
    names = {}
    for key, verified in review['correctNames'].items():
        if game_people[key]['name'] != verified['game'] or characters[key]['name'] != verified['old']:
            raise ValueError('Reviewed name or stable character ID changed')
        aliases = sorted(set([verified['old'], *verified['aliases']]))
        names[key] = {'name': verified['game'], 'aliases': aliases}

    guests = {}
    for book in review['storyByBook']:
        for guest in checked('Resources/CharacterTales/' + book).get('guests', []):
            row = {key: guest[key] for key in ('id', 'name', 'region', 'role')}
            if not re.fullmatch(r'[a-z0-9-]+', row['id']) or row['id'] in guests or row['id'] in characters:
                raise ValueError('Unreviewed or duplicate Character Tales identity')
            guests[row['id']] = row
    if len(guests) != review['guestOnly'] or set(review['excludeFromNewFleet']) != {'story-ordo'}:
        raise ValueError('Character Tales scope changed')
    for key in review['excludeFromNewFleet']:
        guests.pop(key)
    for key, verified in review['pirateProductionIdentityMatches'].items():
        person = characters[key]
        guest = guests.pop(verified['identityId'])
        if person['role'] != 'pirate' or person['production']['identityId'] != guest['id'] or guest['name'] != verified['storyName']:
            raise ValueError('Character Tales alias no longer matches its model identity')
        names[key] = {'aliases': [guest['name']]}

    if digest(art_review_path.read_bytes()) != ART_REVIEW_SHA:
        raise ValueError('The reviewed Character Tales art links changed')
    art_review = read(art_review_path)
    originals = read(site / 'artwork/catalog.json')['items']
    for link in art_review['matches']:
        guest = guests[link['id']]
        path = (game / link['source']).resolve()
        if guest['name'] != link['name'] or not path.is_relative_to(game.resolve()) or digest(path.read_bytes()) != link['sourceHash']:
            raise ValueError('The reviewed Character Tales original changed')
        item, = [p for p in originals if p['id'] == link['assetId'] and p['pack'] == link['pack']
                 and p['original']['sourceHash'] == link['sourceHash'] and p['approvalKind'] == link['approvalKind']]
        art = item['original']
        url = art['url'].lstrip('/')
        media_hash = art.get('mediaHash', art['sourceHash'])
        if not re.fullmatch(r'artwork/(?:dk4/)?media/[a-f0-9]{64}\.(?:png|jpe?g|webp)', url) or digest((site / url).read_bytes()) != media_hash:
            raise ValueError('The public Character Tales art bytes changed')
        guest['art'] = {'url': url, 'sourceHash': art['sourceHash'], 'mediaHash': media_hash,
                        'width': item['width'], 'height': item['height'], 'status': item['status'],
                        'approvalKind': item['approvalKind']}

    fleet_urls = {}
    fleets = {fleet['id'] for fleet in catalog['protagonists']}
    if set(art_review['fleetArchive']) != fleets:
        raise ValueError('Reviewed official links do not cover all seven fleets')
    for key, entry in art_review['fleetArchive'].items():
        url = entry['direct']
        if entry['http'] != 200 or not re.fullmatch(r'https://uncharted\.genesisframeworks\.com/development/characters/[a-z-]+/', url):
            raise ValueError('Unverified official fleet detail')
        fleet_urls[key] = url
    catalog['rosterDirectory'] = {'names': names, 'storyGuests': list(guests.values()), 'fleetUrls': fleet_urls}
    raw = json.dumps(catalog, ensure_ascii=False, sort_keys=True, separators=(',', ':')) + '\n'
    revision = digest(raw.encode())
    index = site / 'index.html'
    html = index.read_text(encoding='utf-8')
    match = re.search(r'(<script type="application/json" id="skyhaven-deployment">)(.*?)(</script>)', html, re.S)
    config = json.loads(match[2])
    config['unchartedArt']['revision'] = revision
    catalog_path.write_text(raw, encoding='utf-8', newline='\n')
    index.write_text(html[:match.start(2)] + json.dumps(config, ensure_ascii=False) + html[match.end(2):], encoding='utf-8', newline='\n')
    return {'storyGuests': len(guests), 'namesAndAliases': len(names), 'revision': revision}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('site', 'game', 'review_path', 'art_review_path'):
        parser.add_argument('--' + name.replace('_', '-'), type=Path, required=True)
    print(json.dumps(publish(**vars(parser.parse_args()))))
