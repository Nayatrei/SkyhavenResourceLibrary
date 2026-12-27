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

test('direct Staff candidates expose sixteen real models without claiming UV or bake approval',()=>{
  const staff=JSON.parse(readFileSync(new URL('../data/uc-staff-models.json',import.meta.url)));
  const candidates=filterArt(archive,{view:'weapons',pack:staff.group,type:'staff'});
  assert.equal(candidates.length,16);
  for(const entity of staff.entities){
    assert.equal(entity.modelReview.uv,false);
    assert.equal(entity.modelReview.bake,false);
    assert.equal(entity.modelReview.bodyFit,false);
    assert.equal(entity.variants[0].textures.length,0);
    const model=entity.variants[0].model;
    const bytes=readFileSync(new URL('..'+model.url,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),model.sourceHash);
    const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    assert.equal(gltf.meshes.length,1);
    assert.equal(gltf.images?.length||0,0);
    assert.equal(gltf.meshes[0].primitives.reduce((sum,p)=>sum+gltf.accessors[p.indices].count/3,0),entity.modelReview.tris);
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
