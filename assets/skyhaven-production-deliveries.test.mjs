import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {createUnchartedArt,filterUncharted,unityPreview,unityCards} from './skyhaven-uncharted-art.mjs';
import {createCharacterArtArchive} from './skyhaven-character-art.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../artwork/'+name,import.meta.url)));
const uc=read('uncharted.json'),robots=read('catalog.json');
function setup(hash){
  const d=new JSDOM('<main></main>',{url:'https://site.example/'+hash});
  d.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  d.window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new d.window.Event('close'));};
  const host=d.window.document.querySelector('main');
  return {d,host,options:{host,isActive:()=>true,getURL:()=>d.window.location.href,replaceURL:url=>d.window.history.replaceState(null,'',url)}};
}
test('167 busts and 52 unassigned full-body candidates, with 45 public Unity previews and review-only Castile art',()=>{
  assert.deepEqual(uc.counts,{characters:219,covers:26,busts:167,modeling:93,production:93,publicModels:45,fullBodies:71});
  assert.equal(new Set(uc.characters.map(p=>p.id)).size,219);
  assert.equal(filterUncharted(uc,{mode:'modeling'}).length,93);
  assert.equal(filterUncharted(uc,{mode:'cover'}).length,26);
  const publicCast=filterUncharted(uc,{mode:'3d'});
  assert.equal(publicCast.length,45);
  assert.equal(new Set(publicCast.map(p=>unityPreview(p).sourceHash)).size,45);
  assert.equal(unityCards(uc).length,45);
  const [a,b]=publicCast;
  assert.equal(unityPreview({...a,production:b.production}),null);
  assert.equal(unityPreview({...a,production:{...a.production,publicModelUrl:'https://example.org/x.glb'}}),null);
  for(const person of uc.characters){
    if(person.unitGrade==='unassigned-companion'){
      assert(person.artwork.fullbody&&!person.artwork.bust&&!person.production);
      continue;
    }
    assert(person.artwork.bust);
    assert.notEqual(person.artwork.bust.sourceHash,person.artwork.cover?.sourceHash);
    if(unityPreview(person)){
      assert.equal(person.production.publicationKind,'unity-preview');
      assert.equal(unityPreview(person).extension,'glb');
    }else if(person.production){assert.equal(person.production.publicModelUrl,null);assert.equal(person.production.publicationKind,'unpublished');assert(person.artwork.modeling||person.unitGrade==='line-troop');}
  }
  for(const id of ['web-castile-01','web-castile-02','web-castile-03'])assert.equal(uc.characters.find(p=>p.id===id).artwork.bust.status,'review-art');
  assert.doesNotMatch(JSON.stringify(uc),/sourcePath|[A-Z]:[\\/]|AppData/);
});
test('modeling mode shows only delivered art; detail separates production state from approval',async()=>{
  const {d,host,options}=setup('?ucView=modeling#characters/uncharted');
  const view=createUnchartedArt({...options,fetchJSON:async()=>uc});
  await view.render();
  assert.match(host.querySelector('[role=status]').textContent,/93명/);
  assert.equal(host.querySelectorAll('.uc-art-missing').length,0);
  assert.equal(host.querySelectorAll('[data-art-mode=modeling]').length,36);
  await view.render({selectedId:'uc-hong-jin'});
  assert.match(host.querySelector('dialog').textContent,/V01 \/ SQ/);
  assert.match(host.querySelector('dialog').textContent,/Unity · 3D 공개/);
  assert(host.querySelector('[data-uc-preview]'));
  assert.equal(host.querySelector('.uc-model a').href,uc.characters.find(p=>p.id==='uc-hong-jin').production.publicModelUrl);
  host.querySelector('dialog').close();
  assert(!host.querySelector('[data-uc-preview]'));
  const pending=uc.characters.find(p=>p.production&&!p.production.publicModelUrl);
  await view.render({selectedId:pending.id});
  assert.match(host.querySelector('dialog').textContent,/공개 3D 연결 대기/);
  assert(!host.querySelector('[data-uc-preview]'));
  assert.equal(host.querySelectorAll('dialog [data-art-mode=modeling]').length,1);
  view.hide();d.window.close();
});
test('Only ten departments appear in the robot collection and open exact team pages without fabricating embedded 3D',async()=>{
  const {d,host,options}=setup('?artPack=DynamicRobot#characters/art');
  const view=createCharacterArtArchive({...options,fetchJSON:async()=>robots});
  await view.render({scope:'all'});
  assert.equal(host.querySelectorAll('.character-art-card').length,10);
  assert.doesNotMatch(host.textContent,/Factory 공개 납품/);assert.match(host.textContent,/부서별 로봇 10종/);
  await view.render({selectedId:robots.legacyRobotArt[0].id});
  assert(host.querySelector('dialog'));
  host.querySelector('dialog').close();
  await view.render({selectedId:'RobotCompany:Robot01_IvoryEngine'});
  const dialog=host.querySelector('dialog');
  assert.equal([...dialog.querySelectorAll('a')].find(a=>a.textContent.includes('Live Office 모델')).href,'https://www.genesisframeworks.com/team/celestial-cycle.html');
  assert.match(dialog.textContent,/d67672cbe9694a52e10c6834073f822b5bdebdbc2ff66aff02869b4bbbc585b5/);
  assert(!dialog.querySelector('canvas'));
  view.hide();d.window.close();
});
