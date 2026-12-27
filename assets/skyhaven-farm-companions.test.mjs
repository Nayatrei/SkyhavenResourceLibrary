import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {farmEntities} from './skyhaven-farm-companions.mjs';
import {companionReviewHTML} from './skyhaven-mythic-companions.mjs';
import {filterEntities,readState,libraryScopes} from './skyhaven-library-state.mjs';
const payload=JSON.parse(readFileSync(new URL('../data/farm-companions.json',import.meta.url)));
test('29 standalone selected farm concepts have a separate scope and stable production keys',()=>{
 const entries=farmEntities(payload);assert.equal(entries.length,29);assert.equal(new Set(entries.map(e=>e.species)).size,18);
 assert(libraryScopes.some(([id,label])=>id==='farm-animal-companions'&&label==='Farm Animal Companions'));
 assert.equal(readState('https://example.test/?scope=farm-animal-companions#companions').scope,'farm-animal-companions');
 assert.equal(filterEntities(entries,{scope:'farm-animal-companions'},'companions').length,29);
 for(const scope of ['uncharted','skyhaven','kids-tidebreak'])assert.equal(filterEntities(entries,{scope},'companions').length,0);
 for(const e of entries){assert(!('game'in e));assert.equal(e.productionKey,`Companions/${e.sourceCharacterId}/V01/SQ`);assert.equal(e.variants.length,e.artOnly?0:1);assert.match(companionReviewHTML(e),e.artOnly?/모델·동작 공개 전/:/리그 검수 전/);}
});
test('19B uses its approved standing concept and each detail exposes exactly one public image',()=>{
 const e=payload.entities.find(e=>e.code==='19B');assert.equal(e.cover.originalSourceHash,'3cfc1e2dcff50b58e412a9829869c4edb85e4f9c586f26ee23945638dda95c41');assert.deepEqual(e.cover.dimensions,[1536,1024]);
 for(const e of payload.entities){assert.equal(e.related.filter(f=>f.kind==='image').length,1);assert.deepEqual(e.cover,e.related[0]);const bytes=readFileSync(new URL('..'+e.cover.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),e.cover.sourceHash);assert.equal(bytes.length,e.cover.size);}
 assert.doesNotMatch(JSON.stringify(payload),/[A-Za-z]:[\\/]|viewBox|ReferenceOnly|billing|credits/);
});

test('reviewed static stages expose four 4K maps and no motion or game claim;02A uses only the approvedv002',()=>{
 const models=payload.entities.filter(e=>e.variants.length);assert.equal(models.length,24);assert.equal(payload.counts.artOnly,5);
 assert.deepEqual(models.map(e=>e.code),['01A','01B','02A','03D','04A','04B','05C','06A','06B','07A','07D','08A','09B','10A','10D','11A','11D','12A','13D','15A','18D','19A','19B','19D']);
 for(const e of models){const v=e.variants[0];assert.equal(v.rig,'Static');assert.equal(v.compatibility.candidate,false);assert.equal(v.textures.length,4);assert.match(companionReviewHTML(e),/정적 GLB · 동작 없음/);
  for(const f of [v.model,...v.textures]){const bytes=readFileSync(new URL('..'+f.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sourceHash);assert.equal(bytes.length,f.size);}
 }
 const fixed=payload.entities.find(e=>e.code==='02A');assert.equal(fixed.artOnly,false);assert.equal(fixed.variants[0].sourceRevision,'v002');assert.equal(fixed.variants[0].model.sourceModelHash,'608033c14818593b036ab6bc14e4c19bc870d6b930fbb1407652a9356f8e8dd4');assert.doesNotMatch(JSON.stringify(fixed),/2b27d7698ea02849b6063aa39cf81f51eb8d6ca4381063173e9a6133cf8942ea/);
 assert.match(payload.entities.find(e=>e.code==='01B').reviewSummary.observation,/옆면/);assert.deepEqual(payload.entities.filter(e=>e.artOnly).map(e=>e.code),['16C','17B','17C','18A','19C']);
});

test('wrong rig,missing4K map,external GLB and static counts fail closed',()=>{
 for(const mutate of [e=>e.variants[0].rig='Creature',e=>e.related.pop(),e=>e.related[1].dimensions=[2048,2048],e=>e.variants[0].model.url='https://other.test/model.glb',e=>e.reviewSummary.states=['Run']]){const d=structuredClone(payload);mutate(d.entities.find(e=>e.variants.length));assert.throws(()=>farmEntities(d));}
 const d=structuredClone(payload);d.counts.staticPBR--;assert.throws(()=>farmEntities(d));
});
test('game inference, duplicate codes, unreviewed models and unsafe media fail closed',()=>{
 for(const mutate of [p=>p.entities.pop(),p=>p.entities[1].code=p.entities[0].code,p=>p.entities[0].game='uncharted',p=>p.entities[0].variants=[{}],p=>p.entities[0].factoryFinal=true,p=>p.entities[0].cover.url='file:///K:/source.png']){const d=structuredClone(payload);mutate(d);assert.throws(()=>farmEntities(d));}
});
test('existing UC pets including11D and AncientEgypt retain their separate catalogs',()=>{
 const mythic=JSON.parse(readFileSync(new URL('../data/mythic-companions.json',import.meta.url))),kids=JSON.parse(readFileSync(new URL('../data/kids-tidebreak.json',import.meta.url)));
 assert.equal(mythic.entities.length,30);assert(mythic.entities.find(e=>e.aliases.includes('11D')).artOnly);assert.equal(kids.entities.length,22);
 assert.equal(new Set([...payload.entities,...mythic.entities].map(e=>e.id)).size,59);
});
