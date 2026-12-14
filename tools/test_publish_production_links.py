import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from PIL import Image
from link_production_art import attach_previews, publish


class PublicationBoundary(unittest.TestCase):
    def test_only_matching_profiles_can_receive_the_released_previews(self):
        uc = json.loads((Path(__file__).resolve().parents[1]/'artwork/uncharted.json').read_text(encoding='utf8'))
        people = {p['id']:p for p in uc['characters']}
        previews = [dict(id=k,url=p['production']['publicModelUrl'],**p['production']['webModel'])
                    for k,p in people.items() if p.get('production',{}).get('publicationKind')=='unity-preview']
        attach_previews(people,previews)
        for invalid in (previews[:-1],previews+[previews[0]],previews[:-1]+[previews[0]],
                        [dict(previews[0],url='https://example.com/unapproved.glb')]+previews[1:],
                        [dict(previews[0],art=previews[1]['art'])]+previews[1:]):
            with self.assertRaises(ValueError):
                attach_previews(people,invalid)

    def test_changed_source_and_media_collision_leave_catalog_and_index_untouched(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            site, sources = root/'site', root/'sources'
            (site/'artwork').mkdir(parents=True)
            sources.mkdir()
            image = root/'input.png'
            Image.new('RGB',(4,5)).save(image)
            digest = hashlib.sha256(image.read_bytes()).hexdigest()
            write = lambda path,data:path.write_text(json.dumps(data),encoding='utf-8')
            ids = ['person-'+str(i) for i in range(74)]
            catalog = dict(characters=[dict(id=key,artwork={}) for key in ids])
            write(site/'artwork/uncharted.json',catalog)
            write(site/'artwork/catalog.json',dict(items=[]))
            (site/'index.html').write_text('existing publication',encoding='utf-8')
            source = dict(path=str(image),sha256='0'*64)
            members = [dict(publicId=key,existingCard=True,modelingArt=source) for key in ids]
            write(sources/'Uncharted-Model-Art-Crosswalk.json',dict(members=members))
            for name in ['DynamicRobot-Final-Art-Crosswalk','RobotCompany-Team-Art-Crosswalk','RobotCompany-Office-Links','Castile-Bust-Delivery']:
                write(sources/(name+'.json'),dict(members=[]))
            before = (site/'artwork/uncharted.json').read_bytes()
            with self.assertRaisesRegex(ValueError,'source changed'):
                publish(site,sources,root/'receipt.json')
            source['sha256'] = digest
            write(sources/'Uncharted-Model-Art-Crosswalk.json',dict(members=members))
            collision = site/'artwork/uncharted/media'/(digest+'.png')
            collision.parent.mkdir(parents=True)
            collision.write_bytes(b'previous distinct content')
            with self.assertRaisesRegex(ValueError,'collision'):
                publish(site,sources,root/'receipt.json')
            self.assertEqual((site/'artwork/uncharted.json').read_bytes(),before)
            self.assertEqual((site/'index.html').read_text(), 'existing publication')
            self.assertEqual(collision.read_bytes(),b'previous distinct content')
            self.assertFalse((root/'receipt.json').exists())


if __name__=='__main__':unittest.main()
