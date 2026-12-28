import json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from PIL import Image
from publish_farm_companions import intake,publish,static_intake,publish_stages,motion_intake,publish_motion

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

 def static_fixture(self):
  from publish_farm_companions import ORDER_SHA
  m=dict(id='farm-pet-hen-01a',code='01A',key='Companions/farm-pet-hen-01a/V01/SQ',sourceSHA256='art',stage='pbr',glb={},maps={})
  e=dict(code='01A',productionKey=m['key'],cover=dict(originalSourceHash='art'))
  data=dict(category='Farm Animal Companions',scope='farm-animal-companions',gameAssigned=False,version='V01',line='SQ',batch='static-v001',source=dict(path='review.json',sha256='review'),members=[m])
  return m,e,data,ORDER_SHA

 def test_unapproved_static_display_or_changed_concept_stops_before_copy(self):
  for change in ('held','different-art'):
   m,e,data,_=self.static_fixture();review={**m,'staticDisplay':change!='held'}
   if change=='different-art':m['sourceSHA256']='different'
   with patch('publish_farm_companions.checked'),patch('publish_farm_companions.read',side_effect=[data,dict(members=[]),dict(members=[review])]):
    with self.assertRaisesRegex(ValueError,'identity|does not approve'):static_intake('V01/Manager/input.json','pin',{'companion:'+m['id']:e})

 def test_duplicate_batch_or_missing_paired_hash_cannot_publish(self):
  with self.assertRaisesRegex(ValueError,'Paired'):publish_stages(['input'],[],'.')
  m,_,_,_=self.static_fixture()
  with patch('publish_farm_companions.read',return_value=dict(scope='farm-animal-companions',orderSourceHash=__import__('publish_farm_companions').ORDER_SHA,entities=[dict(id=str(i)) for i in range(29)])),patch('publish_farm_companions.static_intake',return_value=[m]):
   with self.assertRaisesRegex(ValueError,'Duplicate'):publish_stages(['a','b'],['one','two'],'.')

 def test_public_static_glbs_remain_static_embedded_and_without_private_metadata(self):
  from publish_mythic_companions import glb_document
  site=Path(__file__).resolve().parents[1];payload=json.loads((site/'data/farm-companions.json').read_text(encoding='utf-8'))
  models=[v['model'] for e in payload['entities'] for v in e['variants'] if v['rig']=='Static'];self.assertEqual(len(models),26)
  for model in models:
   doc=glb_document(site/model['path'],animated=False);self.assertGreaterEqual(len(doc['meshes']),1);self.assertEqual(len(doc['images']),3);self.assertNotIn('generator',doc['asset']);self.assertNotIn('extras',doc)

 def test_changed_motion_manifest_stops_before_any_public_copy(self):
  with tempfile.TemporaryDirectory() as temp:
   source=Path(temp)/'motion.json';source.write_text('{}')
   with self.assertRaisesRegex(ValueError,'Selected file changed'):motion_intake(source,'wrong',{})

 def test_motion_playback_permission_cannot_be_inferred_from_a_game_flag(self):
  header=dict(category='Farm Animal Companions',scope='farm-animal-companions',gameAssigned=False,version='V01',line='SQ',source=dict(path='review',sha256='pin'))
  for review in [dict(motionStagePlayback=False,gameApproval=False),dict(motionStagePlayback=True,gameApproval=True)]:
   with patch('publish_farm_companions.checked'),patch('publish_farm_companions.read',side_effect=[header,review]):
    with self.assertRaisesRegex(ValueError,'playback scope'):motion_intake('source','pin',{})

if __name__=='__main__':unittest.main()
