import json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from PIL import Image
from publish_farm_companions import intake,publish

class FarmPublisherTests(unittest.TestCase):
 def test_changed_manifest_fails_before_any_file_copy(self):
  with tempfile.TemporaryDirectory() as temp:
   source=Path(temp)/'source.json';source.write_text('{}')
   with self.assertRaisesRegex(ValueError,'manifest changed'):intake(source,'different')
 def test_missing_or_duplicate_roster_is_rejected(self):
  from publish_farm_companions import ORDER_SHA
  members=[dict(id='farm-pet-'+str(i)) for i in range(29)]
  for rows in [members[:-1],members[:-1]+[members[0]]]:
   manifest=dict(orderSHA=ORDER_SHA,category='Farm Animal Companions',members=rows)
   with patch('publish_farm_companions.sha',side_effect=['pinned',ORDER_SHA]),patch('publish_farm_companions.read',side_effect=[manifest,dict(members=members)]):
    with self.assertRaisesRegex(ValueError,'Exact29'):intake(Path('V01/Manager/input.json'),'pinned')
 def test_concept_refresh_cannot_remove_later_reviewed_model(self):
  with tempfile.TemporaryDirectory() as temp:
   site=Path(temp);(site/'data').mkdir();(site/'data/farm-companions.json').write_text(json.dumps(dict(entities=[dict(variants=[dict(id='reviewed-model')])])) )
   with patch('publish_farm_companions.intake',return_value=[]):
    with self.assertRaisesRegex(ValueError,'cannot remove'):publish('source',site,site/'scratch','pin')
 def test_public_pngs_have_no_renderer_text_or_private_metadata(self):
  site=Path(__file__).resolve().parents[1];payload=json.loads((site/'data/farm-companions.json').read_text(encoding='utf-8'))
  for e in payload['entities']:
   with Image.open(site/e['cover']['path']) as image:
    self.assertEqual(list(image.size),e['cover']['dimensions']);self.assertFalse({'File','Scene','prompt','workflow'}&set(image.info))

if __name__=='__main__':unittest.main()
