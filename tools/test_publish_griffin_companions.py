import copy
import json
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch
from PIL import Image,PngImagePlugin

from publish_griffin_companions import checked, prepare_intake, validate_web, public_capture
from publish_mythic_companions import sha


class GriffinPublicationTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);self.path=self.root/'test.glb'
        states=['idle','Walk']+['motion_'+str(i) for i in range(44)]
        self.row=dict(states=states,bones=36,triangles=3)
        self.doc=dict(asset=dict(version='2.0'),buffers=[dict(byteLength=4)],meshes=[dict(primitives=[dict(indices=1)])],skins=[dict(joints=list(range(36)))],accessors=[dict(count=2),dict(count=9)],animations=[dict(name=s,channels=[dict(sampler=0,target=dict(node=0,path='translation'))],samplers=[dict(input=0,output=0)]) for s in states])

    def web(self,doc=None):
        text=json.dumps(self.doc if doc is None else doc).encode();text+=b' '*((-len(text))%4)
        self.path.write_bytes(struct.pack('<IIIII',0x46546c67,2,32+len(text),len(text),0x4e4f534a)+text+struct.pack('<II',4,0x004e4942)+bytes(4))
        return validate_web(self.path,self.row)

    def test_clip_names_and_case_survive(self):
        self.assertEqual([a['name'] for a in self.web()['animations']],self.row['states'])

    def test_capture_metadata_removed_with_exact_pixels_and_original_preserved(self):
        source=self.root/'capture.png';info=PngImagePlugin.PngInfo();info.add_text('File','K:/private/render.blend');info.add_itxt('Scene','internal')
        image=Image.new('RGBA',(3,2),(12,34,56,78));image.save(source,pnginfo=info);digest=sha(source)
        output=public_capture(source,self.root/'web')
        with Image.open(output) as after:
            self.assertEqual(after.tobytes(),image.tobytes());self.assertNotIn('File',after.info);self.assertNotIn('Scene',after.info)
        self.assertEqual(sha(source),digest);self.assertNotEqual(sha(output),digest)

    def test_corrupt_capture_rejected(self):
        source=self.root/'capture.png';Image.new('RGB',(2,2)).save(source);raw=bytearray(source.read_bytes());raw[20]^=1;source.write_bytes(raw)
        with self.assertRaises(ValueError):public_capture(source,self.root/'web')

    def test_lost_or_duplicated_motion_rejected(self):
        for mutate in (lambda d:d['animations'].pop(),lambda d:d['animations'].__setitem__(1,d['animations'][0])):
            doc=copy.deepcopy(self.doc);mutate(doc)
            with self.assertRaisesRegex(ValueError,'46 clips'):self.web(doc)

    def test_empty_motion_and_missing_time_keys_rejected(self):
        for mutate in (lambda d:d['animations'][0].update(channels=[]),lambda d:d['accessors'][0].update(count=1)):
            doc=copy.deepcopy(self.doc);mutate(doc)
            with self.assertRaises(ValueError):self.web(doc)

    def test_changed_geometry_or_skin_rejected(self):
        for mutate in (lambda d:d['skins'][0]['joints'].pop(),lambda d:d['accessors'][1].update(count=6)):
            doc=copy.deepcopy(self.doc);mutate(doc)
            with self.assertRaises(ValueError):self.web(doc)

    def test_external_resource_and_private_path_rejected(self):
        for mutate in (lambda d:d.update(images=[dict(uri='map.jpg')]),lambda d:d['asset'].update(generator='K:/private/source.blend')):
            doc=copy.deepcopy(self.doc);mutate(doc)
            with self.assertRaises(ValueError):self.web(doc)

    def test_changed_file_or_actor_boundary_rejected(self):
        self.path.write_bytes(b'selected');digest=sha(self.path)
        self.assertEqual(checked(self.path,digest,8,self.root),self.path)
        with self.assertRaises(ValueError):checked(self.path,digest,root=self.root/'other')
        self.path.write_bytes(b'changed')
        with self.assertRaises(ValueError):checked(self.path,digest)

    def intake(self,order):
        values={'Order.json':order,'ArtLead-Delivery-Readback.json':dict(deliverySHA256='d',members=[dict(id='uc-griffin-fair-wind'),dict(id='uc-griffin-red-sail')]),'Creature-Motion-Delivery.json':dict(members=[dict(character='uc-griffin-fair-wind'),dict(character='uc-griffin-red-sail')])}
        with patch('publish_griffin_companions.checked'),patch('publish_griffin_companions.read',side_effect=lambda p:values[Path(p).name]):
            return prepare_intake(self.root,'r','d')

    def test_wrong_art_or_production_version_rejected_before_export(self):
        for key,value in [('artVersion','V04'),('productionVersion','V02'),('quality','HQ')]:
            order=dict(artVersion='V05',productionVersion='V01',quality='SQ',collection='Companions');order[key]=value
            with self.assertRaisesRegex(ValueError,'Wrong approved'):self.intake(order)

    def test_duplicate_roster_cannot_publish(self):
        order=dict(artVersion='V05',productionVersion='V01',quality='SQ',collection='Companions',members=[dict(id='uc-griffin-fair-wind')]*2)
        with self.assertRaisesRegex(ValueError,'Exact two'):self.intake(order)


if __name__=='__main__':unittest.main()
