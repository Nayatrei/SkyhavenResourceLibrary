import json
from pathlib import Path
import tempfile
import unittest
from publish_uncharted_fleets import publish


class FleetPublication(unittest.TestCase):
    def test_preserves_people_and_excludes_unpublished_story_and_rejects_missing_identity(self):
        current=json.loads((Path(__file__).resolve().parents[1]/'artwork/uncharted.json').read_text(encoding='utf8'))
        groups=[dict(sourceId=f['sourceId'],leaderId=f['id'],label=f['name'],crew=f['memberIds'][1:],
                     publicCharacterIds=f['memberIds'],publicRelatedIds=f['relatedIds'],
                     archiveUrl=f['archiveUrl'],archiveStatusAtAudit=200,worldCharacters=f['worldCharacters']) for f in current['protagonists']]
        groups.append(dict(sourceId='ordo-ignis'))
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);(root/'artwork').mkdir()
            path=root/'artwork/uncharted.json';path.write_text(json.dumps(current),encoding='utf8')
            index=root/'index.html';index.write_text('<script type="application/json" id="skyhaven-deployment">{"unchartedArt":{}}</script>')
            source=root/'source.json';source.write_text(json.dumps(dict(groups=groups)),encoding='utf8')
            first=publish(source,root);self.assertEqual(publish(source,root),first)
            result=json.loads(path.read_text(encoding='utf8'))
            self.assertEqual(result['characters'],current['characters'])
            self.assertEqual(len(result['protagonists']),7)
            self.assertNotIn('ordo-ignis',json.dumps(result['protagonists']))
            before=path.read_bytes(),index.read_bytes()
            groups[0]['publicCharacterIds'][0]='missing-character'
            source.write_text(json.dumps(dict(groups=groups)),encoding='utf8')
            with self.assertRaises(ValueError):publish(source,root)
            self.assertEqual(before,(path.read_bytes(),index.read_bytes()))


if __name__=='__main__':unittest.main()
