import hashlib,json,tempfile,unittest
from pathlib import Path
from PIL import Image
from publish_uncharted_art import publish

class PublishUnchartedTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);self.site=self.root/'site';self.site.mkdir()
        (self.site/'index.html').write_text('<script type="application/json" id="skyhaven-deployment">{"characterArt":{"revision":"keep"}}</script>',encoding='utf-8')
        self.image=self.root/'source.png';Image.new('RGB',(16,9)).save(self.image)
        self.sha=hashlib.sha256(self.image.read_bytes()).hexdigest()
        self.source=self.root/'source.json'
        self.data={'schemaVersion':1,'title':'Uncharted 원화','project':'Uncharted Chronicle','date':'2026-12-02','roles':[{'id':'npc','name':'NPC'}],'protagonists':[],'factions':[{'id':'unassigned','name':'세력 미정'}],'characters':[{'id':'test-npc','name':'NPC','role':'npc','roleLabel':'항구 주민','protagonistId':None,'factionId':'unassigned','region':'미정','summary':'초안','artwork':{'cover':{'sourcePath':str(self.image),'sourceHash':self.sha,'status':'delivered'}}}]}
        self.write()
    def write(self):self.source.write_text(json.dumps(self.data),encoding='utf-8')
    def test_exact_copies_public_metadata_and_repeatable_publication(self):
        before=self.image.read_bytes();result=publish(self.source,self.site)
        catalog=json.loads((self.site/'artwork/uncharted.json').read_bytes())
        self.assertEqual(result['busts'],0);self.assertIsNone(catalog['characters'][0]['artwork']['bust'])
        self.assertNotIn('sourcePath',json.dumps(catalog));self.assertNotIn(str(self.root),json.dumps(catalog))
        target=self.site/catalog['characters'][0]['artwork']['cover']['url'];self.assertEqual(target.read_bytes(),before)
        self.assertEqual(self.image.read_bytes(),before);self.assertEqual(publish(self.source,self.site),result)
        self.assertIn('"keep"',(self.site/'index.html').read_text('utf-8'))
    def test_production_scope_is_editorial_and_survives_republication(self):
        person=self.data['characters'][0]
        output=self.site/'artwork/uncharted.json'
        for value,expected in [('art-only','art-only'),(None,'art-only'),('full','full')]:
            if value:person['productionTrack']=value
            else:person.pop('productionTrack')
            self.write()
            publish(self.source,self.site)
            self.assertEqual(json.loads(output.read_bytes())['characters'][0]['productionTrack'],expected)
        before=output.read_bytes()
        person['productionTrack']='not-a-track'
        self.write()
        with self.assertRaisesRegex(ValueError,'Unknown production track'):publish(self.source,self.site)
        self.assertEqual(output.read_bytes(),before)

    def test_changed_or_rejected_source_never_publishes(self):
        for status in ['rejected','user-accepted']:
            self.data['characters'][0]['artwork']['cover']['status']=status
            self.data['characters'][0]['artwork']['cover']['sourceHash']='0'*64;self.write()
            with self.assertRaises(ValueError):publish(self.source,self.site)
            self.assertFalse((self.site/'artwork/uncharted.json').exists())
    def test_collisions_and_duplicate_ids_are_preserved(self):
        target=self.site/('artwork/uncharted/media/'+self.sha+'.png');target.parent.mkdir(parents=True);target.write_bytes(b'existing')
        with self.assertRaises(ValueError):publish(self.source,self.site)
        self.assertEqual(target.read_bytes(),b'existing')
        self.data['characters'].append(self.data['characters'][0]);self.write()
        with self.assertRaisesRegex(ValueError,'Duplicate'):publish(self.source,self.site)

    def test_dk_web_delivery_keeps_original_hash_and_review_and_reuses_encoded_files(self):
        self.data['projectId']='dk4'
        self.data['characters'][0]['reuseReview']={'grade':'B','legalClearance':False}
        self.data['characters'][0]['artwork']['cover']['webOptimized']=True
        self.data['characters'][0]['gallery']=[{'key':'other','label':'Another final',**self.data['characters'][0]['artwork']['cover']}]
        self.write();before=self.image.read_bytes();result=publish(self.source,self.site)
        public=json.loads((self.site/'artwork/dk4.json').read_bytes());row=public['characters'][0];art=row['artwork']['cover']
        self.assertEqual(art['sourceHash'],self.sha)
        self.assertEqual(hashlib.sha256((self.site/art['url']).read_bytes()).hexdigest(),art['mediaHash'])
        self.assertEqual(row['reuseReview'],{'grade':'B','legalClearance':False})
        self.assertEqual(row['gallery'][0]['url'],art['url'])
        self.assertEqual(result['images'],1)
        self.assertEqual(self.image.read_bytes(),before)
        self.assertEqual(publish(self.source,self.site),result)
        self.assertNotIn('sourcePath',json.dumps(public))

if __name__=='__main__':unittest.main()
