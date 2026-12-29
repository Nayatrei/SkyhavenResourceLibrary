import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {kidsTidebreakEntities,kidsTidebreakReviewHTML} from './skyhaven-kids-tidebreak.mjs';
import {libraryScopes,readState,filterEntities,assetScope} from './skyhaven-library-state.mjs';
import {reviewFileForLink} from './skyhaven-registered-characters.mjs';
const payload=JSON.parse(readFileSync(new URL('../data/kids-tidebreak.json',import.meta.url),'utf8'));

test('AncientEgypt includes30 people and2 units while preserving the legacy20',()=>{
  const entries=kidsTidebreakEntities(payload);
  assert(libraryScopes.some(([id,label])=>id==='kids-tidebreak'&&label==='AncientEgypt'));
  assert.equal(readState('https://example.test/?scope=kids-tidebreak#characters').scope,'kids-tidebreak');
  assert.equal(filterEntities(entries,{scope:'kids-tidebreak'},'characters').length,32);
  assert.equal(filterEntities(entries,{scope:'skyhaven'},'characters').length,32);
  assert.equal(filterEntities(entries,{scope:'uncharted'},'characters').length,0);
  const people=entries.filter(e=>e.sourceCharacterId.startsWith('KT-')&&!e.sourceCharacterId.startsWith('KT-EG-CH-01'));assert.equal(people.length,20);assert.equal(people.filter(e=>e.artOnly).length,0);
  for(const e of people){assert.equal(assetScope(e),'kids-tidebreak');assert.deepEqual(e.cover,e.related[0]);assert.equal(e.related.filter(f=>f.kind==='image').length,2);assert.match(e.related[0].name,/SD 원화 · V03/);assert.ok(e.stageReview.length>=2);}
  assert.equal(entries.find(e=>e.sourceCharacterId==='KT-EG-11').aliases[3],'A');
  assert(!entries.some(e=>/KT-EG-0[4567]$/.test(e.sourceCharacterId)));
});
test('both unit cards share exact drivev002 while retaining independent models and seven review sections',()=>{
  const units=payload.entities.filter(e=>e.sourceCharacterId.startsWith('KT-EG-CH-01'));assert.equal(units.length,2);
  assert.equal(units[0].variants[1].model.url,units[1].variants[1].model.url);
  assert.notEqual(units[0].variants[0].model.url,units[1].variants[0].model.url);
  for(const e of units){
    assert.equal(e.variants[0].rig,'Static');assert.equal(e.variants[1].rig,'Creature');
    assert.equal(e.variants[0].previewCamera,undefined);assert.equal(e.variants[1].previewCamera,'follow-root');
    const d=new JSDOM(kidsTidebreakReviewHTML(e));const doc=d.window.document;
    assert.equal(doc.querySelectorAll('ol li').length,7);assert.equal(doc.querySelectorAll('video').length,1);
    assert.equal(doc.querySelectorAll('[data-asset-variant]').length,2);
    assert.match(doc.body.textContent,/30fps/);assert.match(doc.body.textContent,/게임 적용·최종 승인과 구분/);d.window.close();
  }
});
test('all286 cumulative files exist and match SHA without local paths or final claims',()=>{
  const files=new Map(payload.entities.flatMap(e=>[...e.related,...e.variants.map(v=>v.model),...e.stageReview.flatMap(s=>s.files)]).map(f=>[f.url,f]));
  assert.equal(files.size,286);
  for(const f of files.values()){const bytes=readFileSync(new URL('..'+f.url,import.meta.url));assert.equal(bytes.length,f.size);assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sourceHash);}
  assert.doesNotMatch(JSON.stringify(payload),/[A-Za-z]:[\\/]|\.blend|billing|credits/);
  assert(payload.entities.every(e=>e.reviewCandidate&&!e.factoryFinal));
});
test('nineteen people each retain reviewed 4K PBR and a separate static UV2K bake',()=>{
  const people=payload.entities.filter(e=>e.sourceCharacterId.startsWith('KT-')&&!e.sourceCharacterId.startsWith('KT-EG-CH-01')&&e.sourceCharacterId!=='KT-EG-12');
  assert.deepEqual(people.map(e=>e.sourceCharacterId),['KT-IS-01','KT-IS-02','KT-IS-03','KT-IS-04','KT-IS-05','KT-IS-06','KT-IS-07','KT-IS-08','KT-IS-09','KT-IS-10','KT-EG-01','KT-EG-02','KT-EG-03','KT-EG-11','KT-EG-13','KT-EG-14','KT-EG-08','KT-EG-09','KT-EG-10']);
  for(const e of people){
    assert.equal(e.variants.length,2);assert(e.variants.every(v=>v.rig==='Static'));assert.equal(e.stageReview.length,4);
    const pbr=e.variants.find(v=>v.id.endsWith(':pbr'));assert.match(pbr.name,/ · 4K$/);
    const maps=e.stageReview.find(s=>s.variantId===pbr.id).files.filter(f=>f.kind==='texture');assert.equal(maps.length,4);assert.deepEqual(maps.map(f=>f.mapType),['BaseColor','Normal','Roughness','Metallic']);
    for(const f of maps){const ext=e.sourceCharacterId==='KT-EG-01'&&f.mapType==='BaseColor'?'png':'jpg';assert.equal(f.extension,ext);assert.ok(f.name.endsWith(f.mapType+'.'+ext));assert.deepEqual(f.dimensions,[4096,4096]);}
    const uv=e.variants.find(v=>v.id.endsWith(':uv2k'));assert.ok(uv);assert.equal(e.variants[0],uv);assert.match(uv.name,/UV·2K 베이크/);
    const uvMaps=e.stageReview.find(s=>s.variantId===uv.id).files.filter(f=>f.kind==='texture');assert.deepEqual(uvMaps.map(f=>f.mapType),['BaseColor','ORM','Normal']);for(const f of uvMaps){assert.equal(f.extension,'png');assert.deepEqual(f.dimensions,[2048,2048]);}
    assert.equal(e.variants[0].previewCamera,undefined);assert.ok(!e.factoryFinal);
  }
  const guard=payload.entities.find(e=>e.sourceCharacterId==='KT-EG-12');
  assert.deepEqual(guard.variants.map(v=>[v.id,v.rig]),[['KT-EG-12:V03:SQ:uv2k','Static'],['KT-EG-12:V03:SQ:pbr','Static']]);
  assert.match(guard.variants[1].name,/ · 4K$/);
  assert.equal(guard.variants[1].model.sourceModelHash,'46165f096138f447d996e771f53e4174e87c83295c90cc7d5e206a3e8cbb7518');
  assert.equal(guard.variants[0].model.sourceModelHash,'4e4e33edf937a2eec8cfa0f7eac9c69a3770248dba123012b888067feab8f425');
  assert.match(guard.stageReview.find(s=>s.variantId===guard.variants[1].id).note,/512px.*이음/);
  const maps=guard.stageReview.at(-1).files.filter(f=>f.kind==='texture');
  assert.deepEqual(maps.map(f=>f.mapType),['BaseColor','ORM','Normal']);
  for(const f of maps){assert.deepEqual(f.dimensions,[2048,2048]);assert.notEqual(f.sourceHash,f.originalSourceHash);}
});
test('wrong scope, duplicate identity, private media and final promotion cannot enter the game',()=>{
  for(const mutate of [p=>p.entities[0].game='skyhaven',p=>p.entities[1]=p.entities[0],p=>p.entities[0].related[0].url='file:///K:/private.png',p=>p.entities[0].factoryFinal=true]){const copy=structuredClone(payload);mutate(copy);assert.throws(()=>kidsTidebreakEntities(copy));}
});
test('same-origin art downloads resolve relative media while retaining protected absolute links',()=>{
  const entity=payload.entities[0],base='https://skyhaven.genesisframeworks.com/?scope=kids-tidebreak#characters';
  assert.equal(reviewFileForLink(entity,new URL(entity.cover.url,base).href,base),entity.related[0]);
  const protectedFile={url:'https://3d.genesisframeworks.com/comfy/api/skyhaven/review-files/test/model.glb'};
  assert.equal(reviewFileForLink({reviewCandidate:true,related:[protectedFile],variants:[]},protectedFile.url,base),protectedFile);
  assert.equal(reviewFileForLink(entity,'https://example.test/other.png',base),undefined);
  assert.equal(reviewFileForLink({...entity,reviewCandidate:false},new URL(entity.cover.url,base).href,base),undefined);
});


test('AncientEgypt pack keeps old search and group URLs without changing actor or game identity',()=>{
 const entries=kidsTidebreakEntities(payload);
 for(const query of ['AncientEgypt','Kids Tidebreak','KidsTidebreak'])assert.equal(filterEntities(entries,{scope:'kids-tidebreak',query},'characters').length,32);
 for(const group of new Set(entries.map(e=>e.group))){
  assert.match(group,/^AncientEgypt · /);
  const state=readState('https://example.test/?scope=kids-tidebreak&group='+encodeURIComponent(group.replace('AncientEgypt','Kids Tidebreak'))+'#characters');
  assert.equal(state.group,group);assert.equal(filterEntities(entries,state,'characters').length,entries.filter(e=>e.group===group).length);
 }
 for(const e of entries){assert.equal(e.game,'kids-tidebreak');assert.equal(e.productionKey,'KidsTidebreak/'+e.sourceCharacterId+(e.sourceCharacterId.startsWith('FS-')?'/V01/SQ':''));assert.match(kidsTidebreakReviewHTML(e),/제작 단계 · AncientEgypt/);}
});


test('Five Stone keeps10 body identities,10 approved static pairs',()=>{
 const entries=kidsTidebreakEntities(payload),added=entries.filter(e=>e.sourceCharacterId.startsWith('FS-'));
 assert.equal(added.length,10);assert.equal(added.filter(e=>e.artOnly).length,0);
 for(const e of added){assert.equal(e.related.filter(f=>f.kind==='image').length,1);assert(e.variants.every(v=>v.rig==='Static'));assert.deepEqual(e.variants.map(v=>v.id.split(':').at(-1)),['uv2k','pbr']);}
 const is05=added.find(e=>e.sourceCharacterId==='FS-IS-05');
 assert.equal(is05.variants[0].model.sourceModelHash,'51945d44b94328d6e17c9e4349ee8338a0d0d15c1ff131deae1a33348824b378');
 assert.equal(is05.variants[1].model.sourceModelHash,'a069fbc070509e877501cd041e5828df1768ff767860ca19b86b07b66d22af80');
 assert.deepEqual(is05.variants[0].textures.map(t=>t.mapType),['BaseColor','ORM','Normal']);
 const ph05=added.find(e=>e.sourceCharacterId==='FS-PH-05');
 assert.equal(ph05.variants[0].model.sourceModelHash,'787da88d582586726f094239ad30ff93ea5c845347ab938b818e93dd99b40319');
 assert.equal(ph05.variants[1].model.sourceModelHash,'7ad81982cc63f6c2cd5664f2e8a45226fcf352d765eec485bfc9853eabee7c78');
 assert.deepEqual(ph05.variants[0].textures.map(t=>t.mapType),['BaseColor','ORM','Normal']);
 for(const query of ['다윗','골리앗'])assert.equal(filterEntities(entries,{scope:'kids-tidebreak',query},'characters').length,1);
 const missing=structuredClone(payload);missing.entities=missing.entities.filter(e=>e.sourceCharacterId!=='FS-IS-01');assert.throws(()=>kidsTidebreakEntities(missing));
 const swapped=structuredClone(payload);swapped.entities.find(e=>e.sourceCharacterId==='FS-IS-01').sourceCharacterId='FS-PH-01';assert.throws(()=>kidsTidebreakEntities(swapped));
 const wrong=structuredClone(payload);wrong.entities.find(e=>e.sourceCharacterId==='FS-IS-01').sourceCharacterId='FS-IS-09';assert.throws(()=>kidsTidebreakEntities(wrong));
});
