import copy,json,struct,tempfile,unittest
from pathlib import Path
from publish_kids_tidebreak import publish,PEOPLE,UNITS
from publish_mythic_companions import sha,review_web_copy,glb_document

class KidsStageTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup);self.root=Path(self.temp.name);self.source=self.root/'source';self.site=self.root/'site';(self.source/'Production/Publication').mkdir(parents=True)
        def file(name,body):
            p=self.source/name;p.write_bytes(body);return dict(file=name,sha256=sha(p),bytes=len(body))
        binary=struct.pack('<9f',0,0,0,1,0,0,0,1,0)
        def glb(animated):
            d=dict(asset=dict(version='2.0'),meshes=[dict(name='source label',primitives=[dict(attributes={'POSITION':0})])],nodes=[dict(mesh=0,name='Source node',extras={'private':'label'})],buffers=[dict(byteLength=len(binary))])
            if animated:d.update(skins=[dict(joints=[0])],animations=[dict(name='Animation',samplers=[],channels=[])])
            text=json.dumps(d).encode();text+=b' '*((-len(text))%4);tail=struct.pack('<II',len(binary),0x004e4942)+binary
            return struct.pack('<III',0x46546c67,2,20+len(text)+len(tail))+struct.pack('<II',len(text),0x4e4f534a)+text+tail
        self.art=file('art.png',b'fixture image');self.static=file('static.glb',glb(False));self.motion=file('motion.glb',glb(True));self.video=file('video.mp4',b'fixture video')
        people=[dict(id=i,name=i,group='Israel',role='role',variant=None,art=dict(self.art,version='V02'),sd=dict(self.art,version='V03')) for i in sorted(PEOPLE)]
        units=[dict(id=i,name=i,group='Egypt',role='unit',art=dict(self.art,version='V01'),glb=self.static,maps=[]) for i in sorted(UNITS)]
        self.data=dict(scope='kids-tidebreak',collection='KidsTidebreak',reviewId='review',series='series',people=people,units=units,motion=dict(members=sorted(UNITS),version='v002',clip='Animation',steps=list('1234567'),reference=self.art,glb=self.motion,video=self.video,note='30fps',seconds=18.3))
    def run_publish(self,data=None):
        p=self.source/'Production/Publication/Stage-Input.json';p.write_text(json.dumps(data or self.data),encoding='utf-8');return publish(self.source,self.site,sha(p))
    def test_same22_cards_refresh_and_approved_person_delivery_joins_same_actor(self):
        first=self.run_publish();self.assertEqual(first['revision'],self.run_publish()['revision'])
        self.data['people'][0]['deliveries']=[dict(version='V01',quality='SQ',stage='pbr',reviewStatus='approved-for-review-publication',glb=self.static,maps=[])]
        self.run_publish();d=json.loads((self.site/'data/kids-tidebreak.json').read_text(encoding='utf-8'))
        self.assertEqual(len(d['entities']),22);self.assertEqual(len(d['entities'][0]['variants']),1);self.assertEqual(len(d['entities'][0]['stageReview']),3);self.assertFalse(d['entities'][0]['artOnly'])
    def test_unreviewed_delivery_wrong_actor_hash_and_path_are_rejected(self):
        for mutate in [lambda d:d['people'].pop(),lambda d:d['people'][0].update(deliveries=[dict(stage='motion',reviewStatus='hold')]),lambda d:d['people'][0]['art'].update(file='../outside.png'),lambda d:d['people'][0]['sd'].update(sha256='different')]:
            data=copy.deepcopy(self.data);mutate(data)
            with self.assertRaises(ValueError):self.run_publish(data)
        with self.assertRaisesRegex(ValueError,'input hash'):publish(self.source,self.site,'wrong')
        self.assertFalse((self.site/'data/kids-tidebreak.json').exists())
    def test_future_person_motion_is_not_a_creature_or_unverified_humanoid(self):
        self.data['people'][0]['deliveries']=[dict(version='V01',quality='SQ',stage='motion',reviewStatus='approved-for-review-publication',glb=self.motion)]
        self.run_publish();d=json.loads((self.site/'data/kids-tidebreak.json').read_text(encoding='utf-8'))
        person=d['entities'][0]['variants'][0]
        self.assertEqual(person['rig'],'unknown');self.assertIn('인물 자체 동작',person['compatibility']['note']);self.assertIn('Humanoid 호환성 검수 전',person['compatibility']['note'])
        self.assertEqual(d['entities'][-1]['variants'][1]['rig'],'Creature');self.assertEqual(len(d['entities']),22)
    def test_animated_web_copy_keeps_skin_clip_and_binary_without_source_labels(self):
        media=self.root/'web';media.mkdir();original=self.source/'motion.glb';before=original.read_bytes();web=review_web_copy(original,media,True);after=web.read_bytes();n=struct.unpack_from('<I',before,12)[0];m=struct.unpack_from('<I',after,12)[0]
        self.assertEqual(before[20+n:],after[20+m:]);self.assertEqual(before,original.read_bytes());d=glb_document(web)
        self.assertEqual(d['animations'][0]['name'],'Animation');self.assertEqual(d['skins'][0]['joints'],[0]);self.assertNotIn('name',d['nodes'][0]);self.assertNotIn('extras',d['nodes'][0])

if __name__=='__main__':unittest.main()
