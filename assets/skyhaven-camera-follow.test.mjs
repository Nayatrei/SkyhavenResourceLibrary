import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three/build/three.module.js';
import {followRootCamera} from './skyhaven-camera-follow.mjs';

test('travelling and rewinding root stays framed while orbit offset and model coordinates remain intact',()=>{
  const camera=new THREE.PerspectiveCamera(38,1280/720,.01,100),target=new THREE.Vector3(-.6,1,0),previous=target.clone();
  camera.position.set(3.4,3,5);const offset=camera.position.clone().sub(target);
  const points=[[0,0,0],[9,0,6],[18,0,-3],[-4,0,13],[0,0,0]];
  for(const [i,point] of points.entries()){
    const root=new THREE.Vector3(...point),q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),[0,.7,1.5,-.7,0][i]);
    const center=new THREE.Vector3(-.6,1,0).applyQuaternion(q).add(root),untouched=center.clone();followRootCamera(camera,target,previous,center);
    assert.deepEqual(center.toArray(),untouched.toArray());assert(camera.position.clone().sub(target).distanceTo(offset)<1e-12);
    camera.lookAt(target);camera.updateMatrixWorld();camera.updateProjectionMatrix();
    for(const x of [-1,1])for(const y of [0,2])for(const z of [-1.3,1.3]){
      const projected=new THREE.Vector3(x-.6,y,z).applyQuaternion(q).add(root).project(camera);
      assert(Math.abs(projected.x)<1&&Math.abs(projected.y)<1&&projected.z<1);
    }
  }
});
test('manual orbit and pan offsets survive the next root update',()=>{
  const camera=new THREE.PerspectiveCamera(),target=new THREE.Vector3(2,1,3),previous=new THREE.Vector3(2,0,3);
  camera.position.set(-3,4,7);const offset=camera.position.clone().sub(target);
  followRootCamera(camera,target,previous,new THREE.Vector3(12,0,-8));
  assert.deepEqual(target.toArray(),[12,1,-8]);assert.deepEqual(camera.position.clone().sub(target).toArray(),offset.toArray());assert.deepEqual(previous.toArray(),[12,0,-8]);
});
