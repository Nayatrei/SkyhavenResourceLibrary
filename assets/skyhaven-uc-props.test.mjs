import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {filterArt,artCard,createCharacterArtArchive} from './skyhaven-character-art.mjs';
import {artModelLinks} from './skyhaven-production-art.mjs';
import {weaponType} from './skyhaven-weapons.mjs';
const archive=JSON.parse(readFileSync(new URL('../artwork/catalog.json',import.meta.url)));
const props=JSON.parse(readFileSync(new URL('../data/uc-static-props.json',import.meta.url)));
const items=archive.items.filter(item=>item.pack===props.group);

test('all22 roles resolve to21 actual static GLBs with their pinned bytes',()=>{
  assert.equal(items.length,22);
  assert.equal(new Set(props.entities.map(e=>e.id)).size,22);
  const files=new Map(props.entities.map(e=>[e.variants[0].model.url,e.variants[0].model]));
  assert.equal(files.size,21);
  for(const file of files.values()){
    const bytes=readFileSync(new URL('..'+file.url,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sourceHash);
    const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    assert.equal(gltf.meshes.length,1);
    assert(!gltf.skins?.length);
    assert(gltf.images.every(image=>image.bufferView!==undefined));
  }
});

test('gear filters distinguish staffs and spears while preserving the212 legacy weapons',()=>{
  assert.equal(filterArt(archive,{view:'weapons',pack:props.group}).length,22);
  assert.equal(filterArt(archive,{view:'weapons',pack:props.group,type:'staff'}).length,1);
  assert.equal(filterArt(archive,{view:'weapons',pack:props.group,type:'spear'}).length,2);
  assert.equal(filterArt(archive,{view:'weapons'}).filter(i=>![props.group,'UnchartedChronicleStaff'].includes(i.pack)).length,212);
  assert.equal(weaponType(items.find(i=>i.identityId==='Cecilia_CompassStaff')),'staff');
  assert(!filterArt(archive,{view:'characters'}).some(i=>i.pack===props.group));
});

test('twelve equipped staves have the requested lengths and preserve earlier models and original art',()=>{
  const staff=JSON.parse(readFileSync(new URL('../data/uc-staff-models.json',import.meta.url)));
  const candidates=filterArt(archive,{view:'weapons',pack:staff.group,type:'staff'});
  assert.equal(candidates.length,12);
  assert.equal(staff.entities.length,12);
  assert.equal(staff.stage,'WEAPON12_TRIM512');
  const routes=JSON.parse(readFileSync(new URL('../data/current.json',import.meta.url))).routes;
  const library='/comfy/skyhaven/api/library';
  const catalog=JSON.parse(readFileSync(new URL('../'+routes[library],import.meta.url)));
  const weapons=catalog.entities.filter(e=>e.group===staff.group);
  assert.deepEqual(weapons.map(e=>e.id).sort(),staff.entities.map(e=>e.id).sort());
  for(const element of ['Fire','Ice','Lightning','Nature']){
    assert.equal(routes[library+'/assets/uc-staff%3A'+element+'-B'],undefined);
    assert.deepEqual(weapons.filter(e=>e.identityId.startsWith(element+'-')).map(e=>e.identityId.at(-1)).sort(),['A','C','D']);
  }
  assert.equal(new Set(staff.entities.map(e=>e.modelReview.geometryGroup)).size,12);
  const checkedFile=file=>{
    const bytes=readFileSync(new URL('..'+file.url,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sourceHash);
    return bytes;
  };
  for(const entity of staff.entities){
    const [current,previous,initial]=entity.variants;
    assert.equal(entity.primaryVariant,current.id);
    assert.equal(current.rig,'Static');
    assert.equal(current.compatibility.candidate,false);
    assert.equal(entity.modelReview.uv,true);
    assert.equal(entity.modelReview.bake,true);
    assert.equal(entity.modelReview.bakeReview,'PASS_WITH_LIMITS');
    assert(entity.priorSplitReview.shapeScore>=90);
    assert.equal(entity.modelReview.bodyFit,false);
    assert.equal(entity.modelReview.unity,true);
    assert.match(entity.modelReview.weaponGuid,/^[a-f0-9]{32}$/);
    assert.equal(entity.modelReview.finalArt,false);
    const card=candidates.find(c=>c.id===entity.id);
    assert.equal(card.previewKind,'model-capture');
    assert.equal(card.original.sourceHash,entity.cover.sourceHash);
    assert.notEqual(card.approvalKind,'accepted');
    checkedFile(card.original);
    const art=entity.related.find(item=>item.name.startsWith('원화 ·'));
    assert.notEqual(art.sourceHash,card.original.sourceHash);
    checkedFile(art);
    const bytes=checkedFile(current.model);
    const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    assert.equal(gltf.meshes.length,1);
    assert.equal(gltf.materials.length,1);
    assert.equal(gltf.images.length,4);
    assert(!gltf.skins?.length);
    const pos=gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];
    const factor={A:1.5,C:1.6,D:1.7}[entity.identityId.at(-1)];
    assert(Math.abs(pos.max[1]-pos.min[1]-factor*entity.modelReview.originalLengthM)<1e-6);
    assert.equal(entity.modelReview.radialDeltaM,0);
    const priorBytes=checkedFile(previous.model);
    const prior=JSON.parse(priorBytes.subarray(20,20+priorBytes.readUInt32LE(12)).toString());
    assert.equal(prior.meshes.length,2);
    assert.equal(prior.materials.length,2);
    assert.equal(prior.images.length,8);
    assert(prior.nodes.some(n=>n.name.endsWith('_Head')));
    assert(prior.nodes.some(n=>n.name.endsWith('_Pole')));
    const bin=28+bytes.readUInt32LE(12);
    for(const image of gltf.images){
      const start=bin+(gltf.bufferViews[image.bufferView].byteOffset||0);
      assert.equal(image.mimeType,'image/png');
      assert.equal(bytes.readUInt32BE(start+16),512);
      assert.equal(bytes.readUInt32BE(start+20),512);
    }
    for(const mat of gltf.materials){
      assert(mat.pbrMetallicRoughness.baseColorTexture && mat.pbrMetallicRoughness.metallicRoughnessTexture);
      assert(mat.normalTexture && mat.emissiveTexture);
    }
    const faces=gltf.meshes.flatMap(m=>m.primitives);
    assert(faces.every(p=>p.attributes.TEXCOORD_0!==undefined && p.attributes.TANGENT!==undefined));
    assert.equal(faces.reduce((sum,p)=>sum+gltf.accessors[p.indices].count/3,0),entity.modelReview.tris);
    assert.equal(entity.previousModelReview.uv,false);
    assert.equal(entity.previousModelReview.bake,false);
    assert.equal(initial.textures.length,0);
    const older=checkedFile(initial.model);
    const old=JSON.parse(older.subarray(20,20+older.readUInt32LE(12)).toString());
    assert.equal(old.meshes.length,1);
    assert.equal(old.images?.length||0,0);
    assert.equal(old.meshes[0].primitives.reduce((sum,p)=>sum+old.accessors[p.indices].count/3,0),entity.previousModelReview.tris);
  }
});

test('model captures stay identified as captures and technical approval does not imply a fitted character',()=>{
  for(const item of items){
    const links=artModelLinks(item,props.entities);
    assert.equal(links.length,1);
    assert.match(artCard(item,{hosted:true}),/모델 캡처 확대/);
    assert(!artCard(item,{hosted:true}).includes('data-live-src'));
    assert.equal(links[0].staticGear.bodyFit,false);
    assert.equal(links[0].staticGear.unity,false);
    assert.equal(links[0].variants[0].rig,'Static');
    assert.notEqual(item.approvalKind,'accepted');
  }
});

test('gear capture opens large with a link to its actual3D entity while source service is offline',async()=>{
  const dom=new JSDOM('<main></main>',{url:'https://site.example/?artPack=UnchartedChronicleProps#weapons'});
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new dom.window.Event('close'));};
  const host=dom.window.document.querySelector('main');
  const view=createCharacterArtArchive({host,fetchJSON:async()=>archive,isActive:()=>true,hosted:true,
    sourceOnline:()=>false,getEntities:()=>props.entities,getURL:()=>dom.window.location.href});
  const item=items.find(i=>i.identityId==='Juel_Mace');
  await view.render({view:'weapons',selectedId:item.id});
  assert.equal(host.querySelectorAll('.character-art-card').length,22);
  assert.equal(host.querySelector('dialog img').getAttribute('src'),item.original.url);
  assert.equal(host.querySelector('dialog img').getAttribute('fetchpriority'),'high');
  assert.equal(host.querySelector('dialog img').getAttribute('loading'),'eager');
  assert.equal(host.querySelector('dialog a[href^="#characters/"]').hash,'#characters/'+encodeURIComponent(item.assetId));
  view.hide();dom.window.close();
});
