import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewEntities,reviewLabel,loadFactoryReviews,factoryReviewCatalog} from './skyhaven-factory-reviews.mjs';
import {finalEntities} from './skyhaven-factory-finals.mjs';
import {mergeCharacterSources} from './skyhaven-registered-characters.mjs';
const sha='a'.repeat(64);
const file=(name='model.fbx')=>({name,extension:name.split('.').at(-1),sourceHash:sha,size:32,url:`/comfy/api/skyhaven/review-files/Village/Bram/${sha}/${name}`});
const payload=()=>({schemaVersion:1,entities:[{id:'Village-Bram-V03-SQ',name:'Bram',group:'Village',productionVersion:'V03',quality:'SQ',publicationKind:'review',category:'characters',variants:[{id:'model',model:file(),textures:[file('albedo.png')],rig:'Humanoid',compatibility:{unity:'passed'}}]}]});

test('explicit versioned review preserves bytes and maps without inheriting final, rig or Unity claims',()=>{
  const [entity]=reviewEntities(payload()),variant=entity.variants[0];
  assert.equal(entity.id,'factory:Village-Bram-V03-SQ');assert.equal(entity.libraryScope,'remake');
  assert.equal(reviewLabel(entity),'검토 공개 · V03 SQ');assert.equal(entity.factoryFinal,false);
  assert.equal(variant.rig,'unknown');assert.equal(variant.compatibility.unity,'unverified');
  assert.equal(variant.model.sourceHash,sha);assert.equal(variant.textures.length,1);
  assert.equal(variant.thumbnail,null);assert.match(variant.compatibility.note,/최종.*별도/);
});

test('reject wrong identity, version, scope, duplicated candidates and final feed claims',()=>{
  for(const mutate of [p=>p.entities[0].productionVersion='V01',p=>p.entities[0].group='DK4RoyalCourtV2',
    p=>p.entities[0].quality='HQ',p=>p.entities[0].id='unversioned',p=>p.entities[0].publicationKind='final',
    p=>p.entities.push(structuredClone(p.entities[0]))]){const p=payload();mutate(p);assert.throws(()=>reviewEntities(p));}
  assert.throws(()=>finalEntities(payload()));
  const invalidFile=payload();invalidFile.entities[0].variants[0].model.size=0;assert.throws(()=>reviewEntities(invalidFile));
  const wrongFormat=payload();wrongFormat.entities[0].variants[0].model.extension='glb';assert.throws(()=>reviewEntities(wrongFormat));
});

test('explicit TA-selected static reviews stay static without implying motion or rig approval',()=>{
  const p=payload();p.entities[0].validationScope='ta-selected-static-review';p.entities[0].variants[0].rig='none';
  const [entity]=reviewEntities(p);
  assert.equal(entity.variants[0].rig,'Static');assert.equal(reviewLabel(entity),'정적 검토 공개 · V03 SQ');
  assert.equal(entity.variants[0].compatibility.unity,'unverified');
  p.entities[0].variants[0].rig='Humanoid';assert.throws(()=>reviewEntities(p));
});

test('reject origin spoofing, credentials, private/final paths and mismatched model or map hashes',()=>{
  for(const url of ['https://3d.genesisframeworks.com.evil.test/api/skyhaven/review-files/x',
    'data:text/plain,model','https://user:secret@3d.genesisframeworks.com'+file().url,
    '/comfy/api/output/private.fbx','/comfy/api/skyhaven/files/token/model.fbx',
    file().url.replace(sha,'b'.repeat(64)),file().url+'?token=extra']){
    const p=payload();p.entities[0].variants[0].model.url=url;assert.throws(()=>reviewEntities(p));
  }
  const p=payload();p.entities[0].variants[0].textures[0].url='/comfy/api/output/private.png';assert.throws(()=>reviewEntities(p));
  const binding=payload();binding.entities[0].variants[0].model.materialBindings={Body:{baseColor:{...file('albedo.png'),url:'https://evil.test/map.png'}}};
  assert.throws(()=>reviewEntities(binding));
  const native=payload();native.entities[0].variants[0].model.url=file().url.replace('/comfy','');
  assert.match(reviewEntities(native)[0].variants[0].model.url,/\/api\/skyhaven\/review-files/);
});

test('final and review versions keep V01/original routes, and exact final ID wins a transition',()=>{
  const [review]=reviewEntities(payload());
  const original={id:'character:Bram'},oldFinal={id:'factory:old-v01'},final={...review,factoryReview:false,factoryFinal:true};
  const merged=mergeCharacterSources({entities:[original]},[oldFinal,final],[],[review]);
  assert.deepEqual(merged.entities,[oldFinal,final,original]);
  assert.equal(mergeCharacterSources({entities:[original]},[oldFinal],[],[review]).entities.length,3);
});

test('review feed uses anonymous CORS and deadline; unavailable service returns no fallback models',async()=>{
  let options;
  const result=await loadFactoryReviews({fetcher:async(url,opts)=>{assert.equal(url,factoryReviewCatalog);options=opts;return {ok:true,json:async()=>payload()};}});
  assert.equal(result.entities.length,1);assert.equal(options.credentials,'omit');assert.equal(options.mode,'cors');
  assert.equal(options.referrerPolicy,'no-referrer');assert.ok(options.signal instanceof AbortSignal);
  const unavailable=await loadFactoryReviews({fetcher:async()=>({ok:false,status:404})});
  assert.deepEqual(unavailable.entities,[]);assert.match(unavailable.error,/404/);
});
