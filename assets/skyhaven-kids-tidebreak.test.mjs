import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {kidsTidebreakEntities,kidsTidebreakReviewHTML} from './skyhaven-kids-tidebreak.mjs';
import {libraryScopes,readState,filterEntities,assetScope} from './skyhaven-library-state.mjs';
import {reviewFileForLink} from './skyhaven-registered-characters.mjs';
const payload=JSON.parse(readFileSync(new URL('../data/kids-tidebreak.json',import.meta.url),'utf8'));

test('Kids Tidebreak is a separate game scope with20 people and2 independent unit cards',()=>{
  const entries=kidsTidebreakEntities(payload);
  assert(libraryScopes.some(([id,label])=>id==='kids-tidebreak'&&label==='Kids Tidebreak'));
  assert.equal(readState('https://example.test/?scope=kids-tidebreak#characters').scope,'kids-tidebreak');
  assert.equal(filterEntities(entries,{scope:'kids-tidebreak'},'characters').length,22);
  assert.equal(filterEntities(entries,{scope:'skyhaven'},'characters').length,0);
  assert.equal(filterEntities(entries,{scope:'uncharted'},'characters').length,0);
  const people=entries.filter(e=>!e.sourceCharacterId.startsWith('KT-EG-CH-01'));assert.equal(people.length,20);assert.equal(people.filter(e=>e.artOnly).length,10);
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
test('all140 cumulative files exist and match SHA without local paths or final claims',()=>{
  const files=new Map(payload.entities.flatMap(e=>[...e.related,...e.variants.map(v=>v.model),...e.stageReview.flatMap(s=>s.files)]).map(f=>[f.url,f]));
  assert.equal(files.size,140);
  for(const f of files.values()){const bytes=readFileSync(new URL('..'+f.url,import.meta.url));assert.equal(bytes.length,f.size);assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sourceHash);}
  assert.doesNotMatch(JSON.stringify(payload),/[A-Za-z]:[\\/]|\.blend|billing|credits/);
  assert(payload.entities.every(e=>e.reviewCandidate&&!e.factoryFinal));
});
test('ten approved people retain 4K PBR and select a separate static UV2K bake',()=>{
  const people=payload.entities.filter(e=>!e.sourceCharacterId.startsWith('KT-EG-CH-01')&&e.variants.length);
  assert.deepEqual(people.map(e=>e.sourceCharacterId),['KT-IS-01','KT-IS-02','KT-IS-04','KT-IS-05','KT-IS-06','KT-IS-07','KT-IS-08','KT-IS-09','KT-IS-10','KT-EG-02']);
  for(const e of people){
    assert.equal(e.variants.length,2);assert(e.variants.every(v=>v.rig==='Static'));assert.deepEqual(e.variants.map(v=>v.id),[e.sourceCharacterId+':V03:SQ:uv2k',e.sourceCharacterId+':V03:SQ:pbr']);assert.equal(e.stageReview.length,4);
    assert.match(e.variants[0].name,/UV·2K 베이크/);assert.match(e.variants[1].name,/ · 4K$/);
    const maps=e.related.filter(f=>f.kind==='texture');assert.equal(maps.length,7);
    assert.deepEqual(maps.map(f=>f.mapType),['BaseColor','Normal','Roughness','Metallic','BaseColor','ORM','Normal']);
    for(const f of maps.slice(0,4)){assert.equal(f.extension,'jpg');assert.ok(f.name.endsWith(f.mapType+'.jpg'));assert.deepEqual(f.dimensions,[4096,4096]);}
    for(const f of maps.slice(4)){assert.equal(f.extension,'png');assert.ok(f.name.endsWith(f.mapType+'.png'));assert.deepEqual(f.dimensions,[2048,2048]);}
    assert.equal(e.variants[0].previewCamera,undefined);assert.ok(!e.factoryFinal);
  }
  assert.equal(payload.entities.find(e=>e.sourceCharacterId==='KT-IS-03').variants.length,0);
  assert.equal(payload.entities.find(e=>e.sourceCharacterId==='KT-EG-01').variants.length,0);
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
