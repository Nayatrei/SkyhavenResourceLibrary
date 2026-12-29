import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {farmEntities,farmReviewHTML} from './skyhaven-farm-companions.mjs';
import {companionReviewHTML} from './skyhaven-mythic-companions.mjs';
import {filterEntities,readState,libraryScopes} from './skyhaven-library-state.mjs';
const payload=JSON.parse(readFileSync(new URL('../data/farm-companions.json',import.meta.url)));
test('29 standalone selected farm concepts have a separate scope and stable production keys',()=>{
 const entries=farmEntities(payload);assert.equal(entries.length,29);assert.equal(new Set(entries.map(e=>e.species)).size,18);
 assert(libraryScopes.some(([id,label])=>id==='farm-animal-companions'&&label==='Farm Animal Companions'));
 assert.equal(readState('https://example.test/?scope=farm-animal-companions#companions').scope,'farm-animal-companions');
 assert.equal(filterEntities(entries,{scope:'farm-animal-companions'},'companions').length,29);
 assert.equal(filterEntities(entries,{scope:'skyhaven'},'companions').length,29);
 assert.equal(filterEntities(entries,{scope:'all'},'companions').length,29);
 for(const scope of ['uncharted','kids-tidebreak'])assert.equal(filterEntities(entries,{scope},'companions').length,0);
 for(const e of entries){assert(!('game'in e));assert.equal(e.productionKey,`Companions/${e.sourceCharacterId}/V01/SQ`);assert.equal(e.variants.length,e.artOnly?0:e.farmMotionReview?2:1);assert.match(farmReviewHTML(e),e.artOnly?/모델·동작 공개 전/:/검수/);}
});
test('19B uses its approved standing concept and each detail exposes exactly one public image',()=>{
 const e=payload.entities.find(e=>e.code==='19B');assert.equal(e.cover.originalSourceHash,'3cfc1e2dcff50b58e412a9829869c4edb85e4f9c586f26ee23945638dda95c41');assert.deepEqual(e.cover.dimensions,[1536,1024]);
 for(const e of payload.entities){assert.equal(e.related.filter(f=>f.kind==='image').length,1);assert.deepEqual(e.cover,e.related[0]);const bytes=readFileSync(new URL('..'+e.cover.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),e.cover.sourceHash);assert.equal(bytes.length,e.cover.size);}
 assert.doesNotMatch(JSON.stringify(payload),/[A-Za-z]:[\\/]|viewBox|ReferenceOnly|billing|credits/);
});

test('reviewed static stages expose four 4K maps and no motion or game claim;02A uses only the approvedv002',()=>{
 const models=payload.entities.filter(e=>e.variants.length);assert.equal(models.length,29);assert.equal(payload.counts.artOnly,0);
 assert.deepEqual(models.map(e=>e.code),['01A','01B','02A','03D','04A','04B','05C','06A','06B','07A','07D','08A','09B','10A','10D','11A','11D','12A','13D','15A','16C','17B','17C','18A','18D','19A','19B','19C','19D']);
 for(const e of models){const v=e.variants.find(v=>v.rig==='Static');assert.equal(v.rig,'Static');assert.equal(v.compatibility.candidate,false);assert.equal(v.textures.length,4);assert.match(farmReviewHTML(e,v),/정적 GLB · 동작 없음/);
  for(const f of [v.model,...v.textures]){const bytes=readFileSync(new URL('..'+f.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sourceHash);assert.equal(bytes.length,f.size);}
 }
 const fixed=payload.entities.find(e=>e.code==='02A');assert.equal(fixed.artOnly,false);assert.equal(fixed.variants.find(v=>v.rig==='Static').sourceRevision,'v002');assert.equal(fixed.variants.find(v=>v.rig==='Static').model.sourceModelHash,'608033c14818593b036ab6bc14e4c19bc870d6b930fbb1407652a9356f8e8dd4');assert.doesNotMatch(JSON.stringify(fixed),/2b27d7698ea02849b6063aa39cf81f51eb8d6ca4381063173e9a6133cf8942ea/);
 assert.match(payload.entities.find(e=>e.code==='01B').staticReviewSummary.observation,/옆면/);assert.deepEqual(payload.entities.filter(e=>e.artOnly).map(e=>e.code),[]);
});

test('wrong rig,missing4K map,external GLB and static counts fail closed',()=>{
 for(const mutate of [e=>e.variants.find(v=>v.rig==='Static').rig='Creature',e=>e.related.pop(),e=>e.related[1].dimensions=[2048,2048],e=>e.variants[0].model.url='https://other.test/model.glb',e=>e.staticReviewSummary.states=['Run']]){const d=structuredClone(payload);mutate(d.entities.find(e=>e.variants.length));assert.throws(()=>farmEntities(d));}
 const d=structuredClone(payload);d.counts.staticPBR--;assert.throws(()=>farmEntities(d));
});
test('game inference, duplicate codes, unreviewed models and unsafe media fail closed',()=>{
 for(const mutate of [p=>p.entities.pop(),p=>p.entities[1].code=p.entities[0].code,p=>p.entities[0].game='uncharted',p=>p.entities[0].variants=[{}],p=>p.entities[0].factoryFinal=true,p=>p.entities[0].cover.url='file:///K:/source.png']){const d=structuredClone(payload);mutate(d);assert.throws(()=>farmEntities(d));}
});
test('existing UC pets including11D and AncientEgypt retain their separate catalogs',()=>{
 const mythic=JSON.parse(readFileSync(new URL('../data/mythic-companions.json',import.meta.url))),kids=JSON.parse(readFileSync(new URL('../data/kids-tidebreak.json',import.meta.url)));
 assert.equal(mythic.entities.length,30);assert(mythic.entities.find(e=>e.aliases.includes('11D')).artOnly);assert.equal(kids.entities.length,32);
 assert.equal(new Set([...payload.entities,...mythic.entities].map(e=>e.id)).size,59);
});

test('29 reviewed motion variants retain29 static sources,156 named clips and unchanged video bytes',()=>{
 const entries=farmEntities(payload),motion=entries.filter(e=>e.farmMotionReview);assert.equal(motion.length,29);assert.equal(motion.reduce((n,e)=>n+e.reviewSummary.states.length,0),156);
 for(const e of motion){const v=e.variants[0],r=e.reviewSummary;assert.equal(v.rig,'Creature');assert(e.variants.some(v=>v.rig==='Static'));assert.deepEqual(r.states,['Walk','Run','Attack1','Attack2','Attack3',...(['01A','01B','02A','10A','10D','11A','11D','12A','16C','17B','17C'].includes(e.code)?['Fly']:[])]);
  const video=e.related.find(f=>f.kind==='video');for(const f of [v.model,video]){const b=readFileSync(new URL('..'+f.url,import.meta.url));assert.equal(createHash('sha256').update(b).digest('hex'),f.sourceHash);assert.equal(b.length,f.size);}
  assert.match(farmReviewHTML(e,v),/검수 범위와 원화 대응/);assert(farmReviewHTML(e,v).includes(r.observation));assert.match(farmReviewHTML(e,e.variants[1]),/정적 GLB · 동작 없음/);assert(!farmReviewHTML(e,e.variants[1]).includes('<video'));
 }
 for(const e of motion.filter(e=>e.reviewSummary.states.includes('Fly')))assert.match(e.reviewSummary.observation,/전개 폭이 작다/);
 assert.doesNotMatch(JSON.stringify(payload),/Studio|[A-Za-z]:[\\/]/);
});

test('motion feed rejects missing video,wrong bird clips,missing static original and changed motion counts',()=>{
 for(const mutate of [e=>e.related=e.related.filter(f=>f.kind!=='video'),e=>e.reviewSummary.states.pop(),e=>e.variants.pop(),e=>e.reviewSummary.reviewScope='',e=>e.farmMotionReview=false]){const d=structuredClone(payload);mutate(d.entities.find(e=>e.farmMotionReview));assert.throws(()=>farmEntities(d));}
 const d=structuredClone(payload);d.counts.clips--;assert.throws(()=>farmEntities(d));
});
