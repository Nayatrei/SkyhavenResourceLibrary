import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {registeredCharacters,registeredFileBlob,loadRegisteredCharacters,mergeCharacterSources} from './skyhaven-registered-characters.mjs';

const payload=JSON.parse(await readFile(new URL('../data/registered-characters.json',import.meta.url),'utf8'));

test('41 selected static characters preserve fixed identities, source hashes and the Amina hold',()=>{
  const entries=registeredCharacters(payload);
  assert.equal(entries.length,41);
  assert.equal(new Set(entries.map(e=>e.sourceCharacterId)).size,41);
  assert.equal(entries.filter(e=>e.sourceCharacterId.startsWith('dk4-protagonist-')).length,7);
  assert.equal(entries.filter(e=>e.rigReview.recordedStatus==='appearance-hold').length,1);
  const amina=entries.find(e=>e.sourceCharacterId==='dk4-companion-180');
  assert.match(amina.status,/외형 보류/);
  assert.match(amina.variants[0].compatibility.note,/스킨 없음/);
  assert.equal(entries.filter(e=>e.rigReview.recordedStatus==='rig-motion-verified-awaiting-unity-runtime').length,40);
  for(const e of entries){
    assert.equal(e.variants[0].embeddedTextures,6);
    assert.equal(e.variants[0].compatibility.unity,'unverified');
    assert.equal(e.cover.kind,'concept');
    assert.equal(e.cover.url,e.related[1].url);
    assert.equal(e.factoryFinal,undefined);
    assert.doesNotMatch(e.status,/Unity.*대기/);
    assert.ok(e.rigReview.sourceRecordHash);
    assert.ok(e.rigReview.recordFileModifiedAt);
  }
});

test('reject duplicate actors, substituted private files, credentials and inherited final/rig claims',()=>{
  const change=mutate=>{const copy=structuredClone(payload);mutate(copy);assert.throws(()=>registeredCharacters(copy));};
  change(p=>p.entities.push(p.entities[0]));
  change(p=>p.entities[0].variants[0].model.url='https://3d.genesisframeworks.com/comfy/api/output/@factory/private.glb');
  change(p=>p.entities[0].variants[0].model.url=p.entities[1].variants[0].model.url);
  change(p=>p.entities[0].variants[0].model.url=p.entities[0].variants[0].model.url.replace('https://','https://user:secret@'));
  change(p=>p.entities[0].variants[0].model.sourceHash='');
  change(p=>p.entities[0].variants[0].rig='Humanoid');
  change(p=>p.entities[0].factoryFinal=true);
});

test('registration survives base catalog refreshes and never promotes a second final-only record for the same actor',()=>{
  const selected=payload.entities[0],other={id:'character:Elara',group:'Village',name:'Elara'};
  const final={id:'factory:dk4-final',group:selected.group,name:selected.sourceCharacterId};
  const otherFinal={id:'factory:other',group:'Village',name:'Other'};
  const catalog={entities:[other,{...selected,name:'old'}],packs:['keep'],counts:{identities:33}};
  const merged=mergeCharacterSources(catalog,[final,otherFinal],payload.entities);
  assert.equal(merged.entities.filter(e=>e.id===selected.id).length,1);
  assert.equal(merged.entities.some(e=>e.id===final.id),false);
  assert.equal(merged.entities.find(e=>e.id===other.id),other);
  assert.equal(merged.packs,catalog.packs);
  assert.equal(catalog.entities.length,2);
  assert.equal(mergeCharacterSources({entities:[other]},[],payload.entities).entities.length,42);
});

test('same-name final remakes retain original cards, IDs, model hashes and source objects',async()=>{
  const {finalEntities}=await import('./skyhaven-factory-finals.mjs');
  const {filterEntities}=await import('./skyhaven-library-state.mjs');
  const catalog=JSON.parse(await readFile(new URL('../data/catalog.json',import.meta.url),'utf8'));
  const originals=catalog.entities.filter(e=>['Village','BanditCamp'].includes(e.group));
  assert.equal(originals.length,22);
  const finals=finalEntities({schemaVersion:1,entities:originals.map((e,i)=>({
    id:'delivery-'+i,name:e.name,group:e.group,category:'characters',productionVersion:'V03',quality:'SQ',
    variants:[{model:{extension:'fbx',sourceHash:'final-'+i,url:'/comfy/api/skyhaven/files/test/model.fbx'}}]
  }))});
  const merged=mergeCharacterSources(catalog,finals,payload.entities);
  for(const original of originals)assert.equal(merged.entities.find(e=>e.id===original.id),original);
  assert.equal(new Set(merged.entities.map(e=>e.id)).size,merged.entities.length);
  assert.equal(filterEntities(merged.entities,{scope:'remake',group:'Village'},'characters').length,12);
  assert.equal(filterEntities(merged.entities,{scope:'remake',group:'BanditCamp'},'characters').length,10);
  assert.equal(merged.entities.filter(e=>e.group==='DK4RoyalCourtV2').length,41);
});

test('two explicit delivery versions preserve both routes alongside the same-name original',async()=>{
  const {finalEntities,finalLabel}=await import('./skyhaven-factory-finals.mjs');
  const original={id:'character:Bram',name:'Bram',group:'Village'};
  const finals=finalEntities({schemaVersion:1,entities:['V01','V03'].map(version=>({
    id:'fixture-'+version,name:'Bram',group:'Village',category:'characters',productionVersion:version,quality:'SQ',
    variants:[{model:{extension:'fbx',sourceHash:'fixture-'+version,url:'/comfy/api/skyhaven/files/test/'+version+'.fbx'}}]
  }))});
  const merged=mergeCharacterSources({entities:[original]},finals,[]);
  assert.equal(merged.entities.length,3);
  for(const entity of [original,...finals])assert.equal(merged.entities.find(e=>e.id===entity.id),entity);
  assert.deepEqual(finals.map(finalLabel),['최종 FBX · V01 SQ','최종 FBX · V03 SQ']);
  assert.notEqual(finals[0].variants[0].model.url,finals[1].variants[0].model.url);
});

test('load only published registration metadata with an abort deadline and no credentials',async()=>{
  let options;
  const loaded=await loadRegisteredCharacters({fetcher:async(url,opts)=>{options=opts;assert.equal(new URL(url).pathname.endsWith('/data/registered-characters.json'),true);return {ok:true,json:async()=>payload};}});
  assert.equal(loaded.entities.length,41);
  assert.equal(options.credentials,'omit');
  assert.ok(options.signal instanceof AbortSignal);
  const failed=await loadRegisteredCharacters({fetcher:async()=>{throw new DOMException('deadline','TimeoutError');}});
  assert.equal(failed.entities.length,0);
  assert.match(failed.error,/응답 시간 초과/);
});

test('downloads use anonymous CORS and the owner-pinned SHA rather than navigating to a URL without Origin',async()=>{
  const file=payload.entities[0].variants[0].model,blob=new Blob(['fixture']);
  let options;
  assert.equal(await registeredFileBlob(file,{fetcher:async(url,opts)=>{assert.equal(url,file.url);options=opts;return {ok:true,blob:async()=>blob};}}),blob);
  assert.equal(options.mode,'cors');assert.equal(options.credentials,'omit');
  assert.equal(options.integrity,'sha256-'+Buffer.from(file.sourceHash,'hex').toString('base64'));
  assert.ok(options.signal instanceof AbortSignal);
  await assert.rejects(registeredFileBlob(file,{fetcher:async()=>({ok:false,status:403})}),/403/);
});

test('a Comfy outage hides only Comfy card media, not independently served review artwork',async()=>{
  const {JSDOM}=createRequire(import.meta.url)(process.env.JSDOM_PATH||'jsdom');
  const css=await readFile(new URL('./skyhaven-library.css',import.meta.url),'utf8');
  const dom=new JSDOM('<style>'+css+'</style><body><div id="comfy" class="entity-image"></div><div id="review" class="entity-image" data-independent-source></div></body>');
  try{
    const {document}=dom.window;
    for(const state of ['offline','unknown']){
      document.body.dataset.sourceState=state;
      assert.equal(dom.window.getComputedStyle(document.getElementById('comfy')).display,'none');
      assert.notEqual(dom.window.getComputedStyle(document.getElementById('review')).display,'none');
    }
    document.body.dataset.sourceState='online';
    assert.notEqual(dom.window.getComputedStyle(document.getElementById('comfy')).display,'none');
  }finally{dom.window.close();}
});
