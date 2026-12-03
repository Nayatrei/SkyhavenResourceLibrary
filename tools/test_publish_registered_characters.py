import hashlib
import json
from pathlib import Path
import struct
import tempfile
import unittest

from publish_registered_characters import API,build,publish


class RegisteredCharacterTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='test-registered-characters-')
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.members=[];art=[]
        ids=[f'dk4-protagonist-{n}' for n in range(1,8)]+[f'dk4-companion-{n}' for n in [*range(1,34),180]]
        for actor in ids:
            folder=self.root/'DK4RoyalCourtV2'/actor/'V01/SQ'
            model=folder/'05.Delivery'/f'{actor}_SQ_C01_PBR2K.glb';model.parent.mkdir(parents=True)
            self.glb(model)
            image=folder/'01.Concept'/f'{actor}_RoyalCourtV2.png';image.parent.mkdir();image.write_bytes(b'existing reference')
            self.members.append(dict(character=actor,name=actor,candidate='C01',stage='appearance-hold' if actor.endswith('-180') else 'rig-motion-verified-awaiting-unity-runtime',input=dict(glb=dict(path=str(model),sha256=self.sha(model)),fbx=dict(sha256='b'*64))))
            art.append(dict(id=actor,output=str(image),sha256=self.sha(image)))
        self.intake=self.root/'intake.json';self.art=self.root/'art.json'
        self.art.write_text(json.dumps(dict(items=art)))
        self.save()

    @staticmethod
    def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

    @staticmethod
    def glb(path,skins=False):
        value=dict(asset=dict(version='2.0'),meshes=[{}],images=[dict(bufferView=0)]*6)
        if skins:value['skins']=[{}]
        chunk=json.dumps(value).encode();chunk+=b' '*(-len(chunk)%4)
        path.write_bytes(struct.pack('<IIIII',0x46546c67,2,20+len(chunk),len(chunk),0x4e4f534a)+chunk)

    def save(self):self.intake.write_text(json.dumps(dict(batches=[dict(members=self.members)])))

    def test_selected_static_models_keep_hold_and_no_final_claim(self):
        payload=build(self.intake,self.art)
        self.assertEqual(len(payload['entities']),41)
        hold=next(e for e in payload['entities'] if e['sourceCharacterId'].endswith('-180'))
        self.assertIn('외형 보류',hold['status'])
        self.assertEqual(hold['variants'][0]['rig'],'Static')
        self.assertFalse(hold['variants'][0]['compatibility']['candidate'])
        self.assertNotIn(str(self.root),json.dumps(payload))

    def test_duplicate_actor_hash_change_skin_and_unknown_stage_are_rejected(self):
        original=json.loads(self.intake.read_text(encoding='utf-8'))
        self.members.append(self.members[0]);self.save()
        with self.assertRaises(ValueError):build(self.intake,self.art)
        self.members=original['batches'][0]['members']
        self.members[0]['stage']='approved';self.save()
        with self.assertRaises(ValueError):build(self.intake,self.art)
        self.members[0]['stage']='rig-motion-verified-awaiting-unity-runtime'
        model=Path(self.members[0]['input']['glb']['path']);model.write_bytes(b'changed');self.save()
        with self.assertRaises(ValueError):build(self.intake,self.art)
        self.glb(model,skins=True);self.members[0]['input']['glb']['sha256']=self.sha(model);self.save()
        with self.assertRaises(ValueError):build(self.intake,self.art)

    def test_publish_preserves_other_catalogs_and_is_idempotent_without_media_copies(self):
        site=self.root/'site';(site/'data').mkdir(parents=True)
        other=dict(id='character:Existing',group='Other',name='Keep')
        (site/'data/catalog.json').write_text(json.dumps(dict(entities=[other],packs=['keep'],counts=dict(identities=33))))
        (site/'data/other.json').write_bytes(b'{"preserved": true}\n')
        (site/'data/current.json').write_text(json.dumps(dict(mode='hosted-catalog',origin='https://comfy.genesisframeworks.com',routes={API:'data/catalog.json','/other':'data/other.json'})))
        payload=build(self.intake,self.art)
        result=publish(payload,site)
        self.assertTrue(result['changed']);self.assertEqual(result['mediaFilesCopied'],0)
        current=json.loads((site/'data/catalog.json').read_text(encoding='utf-8'))
        self.assertEqual(current['entities'][0],other);self.assertEqual(len(current['entities']),42)
        self.assertEqual(current['packs'],['keep']);self.assertEqual(current['counts'],dict(identities=33))
        self.assertEqual((site/'data/other.json').read_bytes(),b'{"preserved": true}\n')
        self.assertFalse(publish(payload,site)['changed'])
        self.assertEqual(len(list(site.rglob('*.glb'))),0)


if __name__=='__main__':unittest.main()
