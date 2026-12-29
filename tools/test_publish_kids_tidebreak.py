import copy,json,struct,tempfile,unittest
from pathlib import Path
from PIL import Image
from publish_kids_tidebreak import publish,PEOPLE,UNITS,public_png_bytes,publish_five_stone
from publish_mythic_companions import sha,review_web_copy,glb_document

class KidsStageTests(unittest.TestCase):
    def test_png_metadata_removed_without_reencoding_pixels_and_bad_crc_rejected(self):
        import zlib
        from PIL.PngImagePlugin import PngInfo
        with tempfile.TemporaryDirectory() as temp:
            p=Path(temp)/'art.png';info=PngInfo();info.add_text('source','private-path');Image.new('RGBA',(4,4),(10,20,30,40)).save(p,pnginfo=info)
            before=p.read_bytes();after=public_png_bytes(p);self.assertIn(b'tEXt',before);self.assertNotIn(b'private-path',after)
            def idat(raw):
                i=8;chunks=[]
                while i<len(raw):
                    n=struct.unpack_from('>I',raw,i)[0]
                    if raw[i+4:i+8]==b'IDAT':chunks.append(raw[i:i+n+12])
                    i+=n+12
                return chunks
            self.assertEqual(idat(before),idat(after));self.assertEqual(after,public_png_bytes(p))
            broken=bytearray(before);broken[-1]^=1;p.write_bytes(broken)
            with self.assertRaisesRegex(ValueError,'CRC'):public_png_bytes(p)

    def test_five_stone_authorization_cannot_be_substituted(self):
        with self.assertRaisesRegex(ValueError,'authorization'):publish_five_stone('.','.','wrong')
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
    def run_publish(self,data=None,input_name='Stage-Input.json'):
        p=self.source/'Production/Publication'/input_name;p.write_text(json.dumps(data or self.data),encoding='utf-8');return publish(self.source,self.site,sha(p),input_name)
    def test_same22_cards_refresh_and_approved_person_delivery_joins_same_actor(self):
        first=self.run_publish();self.assertEqual(first['revision'],self.run_publish()['revision'])
        self.data['people'][0]['deliveries']=[dict(version='V01',quality='SQ',stage='pbr',reviewStatus='approved-for-review-publication',glb=self.static,maps=[])]
        self.run_publish();d=json.loads((self.site/'data/kids-tidebreak.json').read_text(encoding='utf-8'))
        self.assertTrue(all(e['group'].startswith('AncientEgypt · ') and 'Kids Tidebreak' in e['aliases'] and 'AncientEgypt' in e['aliases'] for e in d['entities']));self.assertEqual(len(d['entities']),22);self.assertEqual(len(d['entities'][0]['variants']),1);self.assertEqual(len(d['entities'][0]['stageReview']),3);self.assertFalse(d['entities'][0]['artOnly'])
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
    def test_named_cumulative_input_preserves_base_and_jpeg_type_extension(self):
        self.run_publish();base=self.source/'Production/Publication/Stage-Input.json';before=base.read_bytes()
        image=self.source/'sample-normal.jpg';Image.new('RGB',(4096,4096)).save(image)
        self.data['people'][0]['deliveries']=[dict(version='V03',quality='SQ',stage='pbr',reviewStatus='approved-for-review-publication',glb=self.static,maps=[dict(file=image.name,sha256=sha(image),bytes=image.stat().st_size)])]
        result=self.run_publish(input_name='Stage-Input-PBR-01.json');self.assertEqual(base.read_bytes(),before)
        d=json.loads((self.site/'data/kids-tidebreak.json').read_text(encoding='utf-8'));texture=next(f for f in d['entities'][0]['related'] if f['kind']=='texture')
        self.assertEqual(texture['extension'],'jpg');self.assertEqual(texture['mapType'],'Normal');self.assertTrue(texture['name'].endswith('Normal.jpg'));self.assertTrue(texture['url'].endswith('.jpg'))
        self.assertEqual(texture['dimensions'],[4096,4096]);self.assertTrue(d['entities'][0]['variants'][0]['name'].endswith(' · 4K'))
        self.assertEqual(result['revision'],self.run_publish(input_name='Stage-Input-PBR-01.json')['revision'])
        self.data['people'][0].pop('deliveries')
        with self.assertRaisesRegex(ValueError,'Cumulative'):self.run_publish(input_name='Stage-Input-PBR-01.json')
        with self.assertRaisesRegex(ValueError,'filename'):publish(self.source,self.site,'anything','../Stage-Input.json')
    def test_animated_web_copy_keeps_skin_clip_and_binary_without_source_labels(self):
        media=self.root/'web';media.mkdir();original=self.source/'motion.glb';before=original.read_bytes();web=review_web_copy(original,media,True);after=web.read_bytes();n=struct.unpack_from('<I',before,12)[0];m=struct.unpack_from('<I',after,12)[0]
        self.assertEqual(before[20+n:],after[20+m:]);self.assertEqual(before,original.read_bytes());d=glb_document(web)
        self.assertEqual(d['animations'][0]['name'],'Animation');self.assertEqual(d['skins'][0]['joints'],[0]);self.assertNotIn('name',d['nodes'][0]);self.assertNotIn('extras',d['nodes'][0])
    def test_uv2k_keeps_same_version_pbr_as_a_separate_static_stage(self):
        pbr=dict(version='V03',quality='SQ',stage='pbr',reviewStatus='approved-for-review-publication',glb=self.static,maps=[])
        image=self.source/'uv.png';Image.new('RGB',(2048,2048)).save(image)
        uv_map=dict(file=image.name,sha256=sha(image),bytes=image.stat().st_size)
        uv=dict(pbr,stage='uv2k',maps=[dict(uv_map,mapType=t) for t in ['BaseColor','ORM','Normal']])
        self.data['people'][0]['deliveries']=[pbr];self.run_publish()
        self.data['people'][0]['deliveries'].append(uv);self.run_publish(input_name='Stage-Input-UV2K-01.json')
        actor=json.loads((self.site/'data/kids-tidebreak.json').read_text(encoding='utf-8'))['entities'][0]
        self.assertEqual([v['id'].split(':')[-1] for v in actor['variants']],['uv2k','pbr']);self.assertTrue(all(v['rig']=='Static' for v in actor['variants']))
        self.assertEqual(actor['stageReview'][-1]['label'],'UV·2K 베이크 · V03 SQ')
        self.assertEqual([f['mapType'] for f in actor['stageReview'][-1]['files'][1:]],['BaseColor','ORM','Normal'])
        uv['maps'].reverse()
        with self.assertRaisesRegex(ValueError,'UV2K'):self.run_publish(input_name='Stage-Input-UV2K-01.json')
        uv['maps'].reverse();Image.new('RGB',(1024,1024)).save(image)
        for f in uv['maps']:f.update(sha256=sha(image),bytes=image.stat().st_size)
        with self.assertRaisesRegex(ValueError,'2048x2048 PNG'):self.run_publish(input_name='Stage-Input-UV2K-01.json')

if __name__=='__main__':unittest.main()
