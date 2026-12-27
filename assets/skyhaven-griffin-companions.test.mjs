import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {griffinEntities} from './skyhaven-griffin-companions.mjs';
import {companionEntities,companionReviewHTML} from './skyhaven-mythic-companions.mjs';
import {filterEntities} from './skyhaven-library-state.mjs';
const payload=JSON.parse(readFileSync(new URL('../data/griffin-companions.json',import.meta.url),'utf8'));

test('two reviewed griffins join existing Uncharted companions without changing Mythic30/11D',()=>{
  const griffins=griffinEntities(payload),mythic=companionEntities(JSON.parse(readFileSync(new URL('../data/mythic-companions.json',import.meta.url),'utf8')));
  assert.equal(griffins.length,2);assert.equal(mythic.length,30);assert.equal(new Set([...griffins,...mythic].map(e=>e.id)).size,32);
  assert.equal(mythic.find(e=>e.aliases.includes('11D')).artOnly,true);
  assert.equal(filterEntities([...griffins,...mythic],{scope:'uncharted'},'companions').length,32);
  assert.equal(filterEntities(griffins,{scope:'skyhaven'},'companions').length,0);
  assert.deepEqual(griffins.map(e=>e.name),['순풍','붉은돛']);
});
test('both griffins expose46 source clips, own review video and selected V05 artwork',()=>{
  for(const e of griffinEntities(payload)){
    assert.equal(e.reviewSummary.states.length,46);assert.equal(e.variants[0].rig,'Creature');assert.equal(e.artVersion,'V05');assert.equal(e.productionVersion,'V01');
    assert(e.reviewSummary.states.includes(e.reviewSummary.signatureClip));assert(!e.mythicPet&&!e.factoryFinal);
    const dom=new JSDOM(companionReviewHTML(e));assert.equal(dom.window.document.querySelectorAll('video').length,1);assert.match(dom.window.document.body.textContent,/46/);assert.match(dom.window.document.body.textContent,/게임 적용·최종 승인/);dom.window.close();
  }
});
test('selected Griffin files are content-addressed and match actual bytes without private metadata',()=>{
  const files=new Map(payload.entities.flatMap(e=>[...e.related,...e.variants.map(v=>v.model)]).map(f=>[f.url,f]));assert.equal(files.size,16);
  for(const f of files.values()){const b=readFileSync(new URL('..'+f.url,import.meta.url));assert.equal(b.length,f.size);assert.equal(createHash('sha256').update(b).digest('hex'),f.sourceHash);}
  assert.doesNotMatch(JSON.stringify(payload),/[A-Za-z]:[\\/]|\.blend|billing|credits|studio/i);
});
test('unreviewed identities, clip loss, final promotion and changed public file paths are rejected',()=>{
  for(const mutate of [p=>p.entities.pop(),p=>p.entities[1]=p.entities[0],p=>p.entities[0].artVersion='V04',p=>p.entities[0].factoryFinal=true,p=>p.entities[0].reviewSummary.states.pop(),p=>p.entities[0].reviewSummary.bones=35,p=>p.entities[0].variants[0].model.url='file:///K:/private.glb']){
    const changed=structuredClone(payload);mutate(changed);assert.throws(()=>griffinEntities(changed));
  }
});
