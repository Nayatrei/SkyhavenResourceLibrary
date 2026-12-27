import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {companionEntities,companionReviewHTML} from './skyhaven-mythic-companions.mjs';
const catalog=JSON.parse(await readFile(new URL('../data/mythic-companions.json',import.meta.url)));
test('selected mythic pets retain 30 unique identities and their declared stage counts',()=>{
  const rows=companionEntities(catalog);
  assert.equal(rows.length,30);assert.equal(new Set(rows.map(r=>r.productionKey)).size,30);
  assert.equal(rows.filter(r=>r.variants[0]?.rig==='Creature').length,catalog.counts.motion);
  assert.equal(rows.filter(r=>r.variants[0]?.rig==='Static').length,catalog.counts.static);
  assert.equal(rows.filter(r=>r.artOnly).length,30-catalog.counts.motion-catalog.counts.static);
  assert.ok(rows.every(r=>!r.factoryFinal&&r.game==='uncharted'));
});
test('review details preserve both source and web hashes, bind review, current motion and video',()=>{
  for(const row of catalog.entities.filter(r=>r.variants[0]?.rig==='Creature')){
    const html=companionReviewHTML(row),model=row.variants[0].model;
    assert.ok(html.includes(model.originalSourceHash));assert.ok(html.includes(model.sourceHash));assert.notEqual(model.originalSourceHash,model.sourceHash);
    assert.equal((html.match(/overflow-wrap:anywhere/g)||[]).length,2);assert.ok(html.includes(row.reviewSummary.version));
    assert.ok(html.includes(row.reviewSummary.bindReview));assert.ok(html.includes('controls preload="none"'));
    assert.ok(html.includes(row.related.find(f=>f.kind==='video').url));
    assert.equal(row.related.filter(f=>f.kind==='texture').length,4);
  }
});
test('selected PBR stages have no inherited skin, motion, video or FBX claim',()=>{
  const rows=catalog.entities.filter(r=>r.reviewSummary.stage==='pbr');
  assert.equal(rows.length,catalog.counts.static);
  assert.ok(rows.every(r=>['05A','05B','05C','05D','05E'].includes(r.aliases[0])));
  for(const row of rows){
    const html=companionReviewHTML(row);assert.ok(html.includes('리그·동작 검수 전'));assert.ok(html.includes('v001'));
    assert.ok(html.includes(row.variants[0].model.sourceModelHash));assert.notEqual(row.variants[0].model.sourceModelHash,row.variants[0].model.sourceHash);
    assert.ok(!html.includes('선택 FBX SHA'));assert.ok(!html.includes('<video'));
    assert.equal(row.related.filter(f=>f.kind==='texture').length,4);
  }
});
test('approved 05A-E combat motion retains legacy clips and adds four while 11D remains on hold',()=>{
  const rows=catalog.entities.filter(r=>['05A','05B','05C','05D','05E'].includes(r.aliases[0]));
  assert.equal(rows.length,5);
  for(const row of rows){
    assert.equal(row.reviewSummary.stage,'motion-review');assert.equal(row.reviewSummary.version,'v004');
    assert.deepEqual(new Set(row.reviewSummary.states),new Set(['Idle','Walk','Run','Turn_L','Turn_R','Hit','Interact','Attack','Stomp','HitHeavy','Gallop']));
    assert.equal(row.variants[0].rig,'Creature');assert.ok(row.variants[0].model.originalSourceHash);
    assert.equal(row.related.filter(f=>f.kind==='video').length,1);assert.ok(!row.factoryFinal);
  }
  assert.equal(rows.find(r=>r.aliases[0]==='05C').reviewSummary.bones,59);
  const held=catalog.entities.find(r=>r.aliases[0]==='11D');
  assert.ok(held.artOnly);assert.equal(held.variants.length,0);
  assert.match(catalog.motionReviewSourceHash,/^[a-f0-9]{64}$/);assert.match(catalog.motionMatrixSourceHash,/^[a-f0-9]{64}$/);
});
test('private paths, unrelated identities and final promotion are rejected',()=>{
  for(const change of [r=>r.related[0].url='file:///K:/private.png',r=>r.id='character:other',r=>r.factoryFinal=true]){
    const bad=structuredClone(catalog);change(bad.entities[0]);assert.throws(()=>companionEntities(bad));
  }
  assert.ok(!/[A-Za-z]:[\\/]|credits|billing|\.blend/i.test(JSON.stringify(catalog)));
});
test('baseline 24 retain identities in the complete v004 sprite motion update',()=>{
  const rows=catalog.entities.filter(r=>!['05A','05B','05C','05D','05E','11D'].includes(r.aliases[0]));
  assert.equal(rows.length,24);assert.equal(rows.reduce((n,r)=>n+r.reviewSummary.states.length,0),196);
  assert.equal(rows.filter(r=>r.reviewSummary.states.length===11).length,7);
  assert.equal(rows.filter(r=>r.reviewSummary.states.length===7).length,17);
  for(const row of rows){assert.equal(row.reviewSummary.version,'v004');assert.ok(['Attack','HitHeavy','Dash'].every(s=>row.reviewSummary.states.includes(s)));assert.equal(row.variants[0].rig,'Creature');assert.ok(!row.factoryFinal);}
  assert.equal(catalog.motionReviewSources.length,1);assert.equal(catalog.motionMatrixSources.length,1);
});
