import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {companionEntities,companionReviewHTML} from './skyhaven-mythic-companions.mjs';
const catalog=JSON.parse(await readFile(new URL('../data/mythic-companions.json',import.meta.url)));
test('selected mythic pets are 30 unique Uncharted creatures, 24 motion reviews and six art-only holds',()=>{
  const rows=companionEntities(catalog);
  assert.equal(rows.length,30);assert.equal(new Set(rows.map(r=>r.productionKey)).size,30);
  assert.equal(rows.filter(r=>r.variants.length).length,24);
  assert.deepEqual(rows.filter(r=>r.artOnly).map(r=>r.aliases[0]).sort(),['05A','05B','05C','05D','05E','11D']);
  assert.ok(rows.every(r=>!r.factoryFinal&&r.game==='uncharted'));
});
test('review details preserve both source and web hashes, bind review, current motion and video',()=>{
  for(const row of catalog.entities.filter(r=>r.variants.length)){
    const html=companionReviewHTML(row),model=row.variants[0].model;
    assert.ok(html.includes(model.originalSourceHash));assert.ok(html.includes(model.sourceHash));assert.notEqual(model.originalSourceHash,model.sourceHash);
    assert.equal((html.match(/overflow-wrap:anywhere/g)||[]).length,2);assert.ok(html.includes(row.reviewSummary.version));
    assert.ok(html.includes(row.reviewSummary.bindReview));assert.ok(html.includes('controls preload="none"'));
    assert.ok(html.includes(row.related.find(f=>f.kind==='video').url));
    assert.equal(row.related.filter(f=>f.kind==='texture').length,4);
  }
});
test('private paths, unrelated identities and final promotion are rejected',()=>{
  for(const change of [r=>r.related[0].url='file:///K:/private.png',r=>r.id='character:other',r=>r.factoryFinal=true]){
    const bad=structuredClone(catalog);change(bad.entities[0]);assert.throws(()=>companionEntities(bad));
  }
  assert.ok(!/[A-Za-z]:[\\/]|credits|billing|\.blend/i.test(JSON.stringify(catalog)));
});
