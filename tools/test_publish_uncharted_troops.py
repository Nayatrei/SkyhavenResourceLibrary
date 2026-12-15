import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from PIL import Image
from publish_uncharted_art import publish_troops


class TroopPublication(unittest.TestCase):
    def test_exact_art_repeatability_existing_people_and_reject_changed_input(self):
        current=json.loads((Path(__file__).resolve().parents[1]/'artwork/uncharted.json').read_text(encoding='utf8'))
        troops=[p for p in current['characters'] if p.get('unitGrade')=='line-troop']
        current['characters']=[p for p in current['characters'] if p not in troops]
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);(root/'artwork').mkdir()
            target=root/'artwork/uncharted.json';target.write_text(json.dumps(current),encoding='utf8')
            index=root/'index.html';index.write_text('<script type="application/json" id="skyhaven-deployment">{"unchartedArt":{}}</script>')
            members=[]
            for n,p in enumerate(troops):
                art={}
                for j,(key,pixels) in enumerate([('conceptFullBody',(1024,1536)),('bust',(1122,1402))]):
                    image=root/f'{n}-{j}.png';Image.new('RGB',pixels,(n,j,0)).save(image)
                    art[key]=dict(path=str(image),pixels=pixels,sha256=hashlib.sha256(image.read_bytes()).hexdigest())
                members.append({**{k:p[k] for k in ['id','name','region','role','unitGrade','factionId','unitAffiliation','productionTrack','sourceAcceptance']},
                    'protagonistId':None,'productionVersion':'V01','quality':'SQ','artwork':art})
            source=root/'intake.json';source.write_text(json.dumps(dict(members=members)),encoding='utf8')
            first=publish_troops(source,root);self.assertEqual(publish_troops(source,root),first)
            public=json.loads(target.read_text(encoding='utf8'))
            self.assertEqual(public['characters'][:148],current['characters'])
            self.assertEqual(first['images'],38)
            self.assertNotIn(str(root),json.dumps(public))
            before=target.read_bytes(),index.read_bytes()
            Path(members[0]['artwork']['bust']['path']).write_bytes(b'changed')
            with self.assertRaises(ValueError):publish_troops(source,root)
            self.assertEqual(before,(target.read_bytes(),index.read_bytes()))


if __name__=='__main__':unittest.main()
