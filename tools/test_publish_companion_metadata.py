import json
from pathlib import Path
import struct
import tempfile
import unittest
from publish_mythic_companions import static_web_copy, glb_document

class StaticWebMetadataTests(unittest.TestCase):
    def test_labels_are_removed_without_changing_binary_geometry_or_source(self):
        with tempfile.TemporaryDirectory() as temporary:
            root=Path(temporary);media=root/'web';media.mkdir()
            binary=struct.pack('<9f',0,0,0,1,0,0,0,1,0)
            doc=dict(asset=dict(version='2.0',generator='Source tool'),
                buffers=[dict(byteLength=len(binary))],bufferViews=[dict(buffer=0,byteLength=len(binary))],
                accessors=[dict(bufferView=0,componentType=5126,count=3,type='VEC3')],
                meshes=[dict(name='remote_12345678_1234_1234_1234_123456789abc',primitives=[dict(attributes={'POSITION':0})])],
                nodes=[dict(mesh=0,name='Private label',extras={'remoteId':'private'})],scenes=[dict(nodes=[0])],scene=0)
            text=json.dumps(doc).encode();text+=b' '*((-len(text))%4)
            tail=struct.pack('<II',len(binary),0x004e4942)+binary
            original=struct.pack('<III',0x46546c67,2,20+len(text)+len(tail))+struct.pack('<II',len(text),0x4e4f534a)+text+tail
            source=root/'source.glb';source.write_bytes(original)
            web=static_web_copy(source,media);body=web.read_bytes();size=struct.unpack_from('<I',body,12)[0]
            self.assertEqual(source.read_bytes(),original)
            self.assertEqual(body[20+size:],tail)
            result=glb_document(web,animated=False)
            self.assertEqual(result['meshes'][0]['primitives'],doc['meshes'][0]['primitives'])
            self.assertNotIn('name',result['meshes'][0]);self.assertNotIn('extras',result['nodes'][0])
            self.assertNotIn('generator',result['asset']);self.assertNotIn('remote',json.dumps(result))
