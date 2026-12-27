import copy
import json
from pathlib import Path
import tempfile
import unittest

from publish_mythic_companions import selected_motion_overlay, sha


class SelectedMotionTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);self.stages={};self.models={}
        for code in ('05A','05B','05C','05D','05E'):
            actor='pet-'+code;fbx={'path':'source.fbx','sha256':'fbx-hash'}
            maps={k:{'path':k+'.png','sha256':k+'-hash'} for k in ('BaseColor','Normal','Metallic','Roughness')}
            states=['Idle','Walk','Run','Turn_L','Turn_R','Hit','Interact']
            verification=self.root/(code+'.json')
            verification.write_text(json.dumps(dict(id=actor,fbx=fbx,maps=maps,boneCount=59,clips=[dict(name=k) for k in states])))
            self.models[code]=dict(verification=dict(path=str(verification),sha256=sha(verification)),fbx=fbx,movie=dict(path='review.mp4',sha256='video-hash'))
            self.stages[code]=dict(id=actor,code=code,key=f'Companions/{actor}/V01/SQ',stage='motion-review',version='v001',fbxSha256='fbx-hash',videoSha256='video-hash',bones=59,states=states,maps={k:f['sha256'] for k,f in maps.items()})

    def resolve(self,stages=None,models=None):
        stage=self.root/'stage.json';matrix=self.root/'matrix.json'
        stage.write_text(json.dumps(self.stages if stages is None else stages))
        matrix.write_text(json.dumps(dict(models=self.models if models is None else models)))
        return selected_motion_overlay(stage,matrix)

    def test_selected_five_resolve_exact_maps_and_motion_without_private_verification_fields(self):
        stages,motion=self.resolve()
        self.assertEqual(set(stages),set(self.stages))
        self.assertEqual(len(motion),5)
        self.assertEqual(motion['05C']['states'],self.stages['05C']['states'])
        self.assertEqual(motion['05C']['maps']['Normal']['sha256'],'Normal-hash')
        self.assertNotIn('verification',motion['05C'])

    def test_missing_or_unrelated_identity_cannot_enter_overlay(self):
        for changed in ({k:v for k,v in self.stages.items() if k!='05E'},dict(self.stages,**{'11D':self.stages['05C']})):
            with self.assertRaisesRegex(ValueError,'Exact five'):self.resolve(stages=changed)

    def test_changed_delivery_or_review_is_rejected(self):
        for field,value in [('key','Companions/other/V01/SQ'),('id','other'),('stage','final'),('fbxSha256','different'),('videoSha256','different'),('bones',58),('states',['Idle']),('maps',{})]:
            stages=copy.deepcopy(self.stages);stages['05C'][field]=value
            with self.subTest(field=field),self.assertRaises(ValueError):self.resolve(stages=stages)

    def test_modified_verification_is_rejected_before_use(self):
        Path(self.models['05C']['verification']['path']).write_text('{}')
        with self.assertRaisesRegex(ValueError,'verification changed'):self.resolve()

    def test_reviewed_extension_uses_delivery_clip_set_instead_of_fixed_seven(self):
        for code,s in self.stages.items():
            s['version']='v002';s['states']+=['Attack','Stomp','HitHeavy','Gallop']
            p=Path(self.models[code]['verification']['path']);v=json.loads(p.read_text())
            v['clips']=[dict(name=k) for k in s['states']];p.write_text(json.dumps(v))
            self.models[code]['verification']['sha256']=sha(p)
        stages,motion=self.resolve()
        self.assertEqual(len(motion['05C']['states']),11)
        self.assertEqual(motion['05C']['version'],'v002')
        self.assertEqual(stages['05C']['states'][:7],['Idle','Walk','Run','Turn_L','Turn_R','Hit','Interact'])
        self.stages['05C']['states'][-1]='Attack'
        with self.assertRaisesRegex(ValueError,'structure changed'):self.resolve()


if __name__=='__main__':unittest.main()
