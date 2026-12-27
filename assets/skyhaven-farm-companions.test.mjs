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
 for(const e of entries){assert(!('game'in e));assert.equal(e.productionKey,`Companions/${e.sourceCharacterId}/V01/SQ`);assert.equal(e.variants.length,0);assert(e.artOnly);assert.match(companionReviewHTML(e),/모델·동작 공개 전/);}
});
test('19B uses its approved standing concept and each detail exposes exactly one public image',()=>{
 const e=payload.entities.find(e=>e.code==='19B');assert.equal(e.cover.originalSourceHash,'3cfc1e2dcff50b58e412a9829869c4edb85e4f9c586f26ee23945638dda95c41');assert.deepEqual(e.cover.dimensions,[1536,1024]);
 for(const e of payload.entities){assert.equal(e.related.length,1);assert.deepEqual(e.cover,e.related[0]);const bytes=readFileSync(new URL('..'+e.cover.url,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),e.cover.sourceHash);assert.equal(bytes.length,e.cover.size);}
 assert.doesNotMatch(JSON.stringify(payload),/[A-Za-z]:[\\/]|viewBox|ReferenceOnly|billing|credits/);
});
test('game inference, duplicate codes, unreviewed models and unsafe media fail closed',()=>{
 for(const mutate of [p=>p.entities.pop(),p=>p.entities[1].code=p.entities[0].code,p=>p.entities[0].game='uncharted',p=>p.entities[0].variants=[{}],p=>p.entities[0].factoryFinal=true,p=>p.entities[0].cover.url='file:///K:/source.png']){const d=structuredClone(payload);mutate(d);assert.throws(()=>farmEntities(d));}
});
test('existing UC pets including11D and AncientEgypt retain their separate catalogs',()=>{
 const mythic=JSON.parse(readFileSync(new URL('../data/mythic-companions.json',import.meta.url))),kids=JSON.parse(readFileSync(new URL('../data/kids-tidebreak.json',import.meta.url)));
 assert.equal(mythic.entities.length,30);assert(mythic.entities.find(e=>e.aliases.includes('11D')).artOnly);assert.equal(kids.entities.length,22);
 assert.equal(new Set([...payload.entities,...mythic.entities].map(e=>e.id)).size,59);
});
