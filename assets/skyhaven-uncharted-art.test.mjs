import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {createUnchartedArt,filterUncharted,unchartedState,unchartedMediaURL,UNCHARTED_API} from './skyhaven-uncharted-art.mjs';
import {commandNavigation} from './skyhaven-command.mjs';

const published=JSON.parse(readFileSync(new URL('../artwork/uncharted.json',import.meta.url)));
const identities=[['uc-hong-jin','홍진','Jean Hong'],['uc-foreign-vice-captain','Christine J Gale','Christine J Gale'],['uc-port-017','전지','Jeon Ji'],['uc-juel','주엘','Juel'],['uc-gam-jong','감종','Gam Jong'],['uc-yeo-yul','여율','Yeo Yul'],['web-castile-01','알론소','Alonso'],['web-castile-02','산초','Sancho'],['web-castile-03','루시아','Lucia'],['web-eng-ren-masamune','렌','Ren'],['web-eng-john-turtle','존','John'],['web-eng-sister-anna','안나','Anna']];
const leaders=['uc-hong-jin','uc-juel','web-castile-01','web-eng-elizabeth-hood'];
const art=(index,status='user-accepted')=>{const sha=index.toString(16).padStart(64,'0');return {url:'artwork/uncharted/media/'+sha+'.png',sourceHash:sha,width:1600,height:900,status};};
const catalog={roles:[{id:'protagonist',name:'주인공'},{id:'companion',name:'동료'},{id:'npc',name:'NPC'}],protagonists:leaders.map(id=>({id,name:id})),factions:[{id:'hwalbindang',name:'활빈당'},{id:'unassigned',name:'세력 미정'}],counts:{characters:12,covers:12,busts:9},characters:identities.map(([id,name,nameEn],index)=>({id,name,nameEn,role:[0,3,6].includes(index)?'protagonist':'companion',roleLabel:'항해사',region:['율도국 편','명나라 편','카스티야 편','잉글랜드 편'][Math.floor(index/3)],summary:'인물 배경',protagonistId:leaders[Math.floor(index/3)],factionId:index<3?'hwalbindang':'unassigned',artwork:{cover:art(index*2,index>=6&&index<9?'retouch-unconfirmed':'user-accepted'),bust:index>=6&&index<9?null:art(index*2+1)}}))};
test('published catalog counts remain valid when more characters are registered',()=>{
  assert.equal(published.counts.characters,published.characters.length);
  assert.equal(published.counts.covers,published.characters.filter(p=>p.artwork.cover).length);
  assert.equal(published.counts.busts,published.characters.filter(p=>p.artwork.bust).length);
  assert.equal(new Set(published.characters.map(p=>p.id)).size,published.characters.length);
  assert.doesNotMatch(JSON.stringify(published),/sourcePath|[A-Z]:[\\/]|generated_images|AppData/);
});
function setup(fetchJSON=async()=>catalog){
  const d=new JSDOM('<main></main>',{url:'https://site.example/?ucView=both#characters/uncharted'});
  d.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  d.window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new d.window.Event('close'));};
  const host=d.window.document.querySelector('main');
  const view=createUnchartedArt({host,fetchJSON,isActive:()=>true,getURL:()=>d.window.location.href,replaceURL:url=>d.window.history.replaceState(null,'',url),navigate:hash=>{d.window.location.hash=hash;}});
  const change=(key,value)=>{const select=host.querySelector('#uc-'+key);select.value=value;select.dispatchEvent(new d.window.Event('change',{bubbles:true}));};
  return {d,host,view,change};
}
test('registered cast preserves identities, approval states and missing busts',()=>{
  assert.deepEqual(catalog.counts,{characters:12,covers:12,busts:9});
  assert.equal(new Set(catalog.characters.map(p=>p.id)).size,12);
  assert.equal(catalog.characters.find(p=>p.id==='uc-port-017').name,'전지');
  assert.equal(catalog.characters.find(p=>p.id==='uc-foreign-vice-captain').name,'Christine J Gale');
  assert.equal(filterUncharted(catalog,{role:'protagonist'}).length,3);
  assert.equal(filterUncharted(catalog,{role:'npc'}).length,0);
  assert.equal(filterUncharted(catalog,{faction:'hwalbindang'}).length,3);
  assert.equal(filterUncharted(catalog,{leader:'web-eng-elizabeth-hood'}).length,3);
  assert.equal(catalog.characters.some(p=>p.name==='엘리자베스 후드'),false);
  assert.equal(catalog.characters.filter(p=>!p.artwork.bust).length,3);
  assert.equal(filterUncharted(catalog,{scope:'purchased'}).length,0);
  assert.match(commandNavigation(),/href="#characters\/uncharted"[^>]*>Uncharted 원화/);
  assert.doesNotMatch(JSON.stringify(catalog),/sourcePath|[A-Z]:[\\/]|generated_images|AppData/);
});
test('media and filter URLs reject unregistered paths and restore valid choices',()=>{
  const art=catalog.characters[0].artwork.cover;
  assert.equal(unchartedMediaURL(art,'https://site.example/library/'),'https://site.example/library/'+art.url);
  for(const url of ['javascript:alert(1)','https://other.example/a.png','artwork/uncharted/media/../../private.png'])assert.equal(unchartedMediaURL({...art,url}), '');
  assert.equal(unchartedMediaURL({...art,sourceHash:'f'.repeat(64)}),'');
  assert.deepEqual(unchartedState(catalog,'https://site.example/?ucRole=npc&ucLeader=unknown&ucFaction=../secret&ucView=wrong'),{leader:'',role:'npc',faction:'',mode:'both'});
});
test('cover and bust are together by default and missing media stays explicit',async()=>{
  const {host,view}=setup();await view.render();
  assert.equal(host.querySelectorAll('[data-uc-character]').length,12);
  assert.equal(host.querySelectorAll('img').length,21);
  assert.equal(host.querySelectorAll('.uc-art-missing').length,3);
  assert.equal(host.querySelectorAll('[data-art-mode=cover]').length,12);
  assert.equal(host.querySelectorAll('[data-art-mode=bust]').length,12);
  assert.equal(host.querySelector('[data-uc-character="web-castile-01"] [data-art-mode=cover] .character-art-status').textContent,'리터치 · 채택 미확인');
  for(const image of host.querySelectorAll('img'))assert.ok(Number(image.width)>0&&Number(image.height)>0);
});
test('leader, faction, role and mode filters persist independently and support later NPC entries',async()=>{
  const {d,host,view,change}=setup();await view.render();
  change('leader','uc-hong-jin');assert.equal(host.querySelectorAll('[data-uc-character]').length,3);
  host.querySelector('[data-uc-mode=bust]').click();
  assert.equal(host.querySelectorAll('[data-art-mode=cover]').length,0);assert.equal(host.querySelectorAll('img').length,3);
  assert.equal(new URL(d.window.location.href).searchParams.get('ucLeader'),'uc-hong-jin');
  assert.equal(new URL(d.window.location.href).searchParams.get('ucView'),'bust');
  await view.search('Jean Hong');assert.equal(host.querySelectorAll('[data-uc-character]').length,1);
  await view.search('');change('role','npc');assert.match(host.textContent,/NPC 추가 예정/);
  assert.equal(d.window.document.activeElement.id,'uc-role');
  const npc={...catalog.characters[0],id:'future-npc',role:'npc',protagonistId:null,factionId:'unassigned'};
  assert.equal(filterUncharted({...catalog,characters:[...catalog.characters,npc]},{role:'npc'}).length,1);
});
test('enlargement keeps both artworks, status and return focus without discarding filters',async()=>{
  const {d,host,view}=setup();await view.render();
  const trigger=host.querySelector('[data-uc-open="uc-hong-jin"]');trigger.focus();trigger.click();
  assert.equal(d.window.location.hash,'#characters/uncharted/uc-hong-jin');
  await view.render({selectedId:'uc-hong-jin'});
  const dialog=host.querySelector('dialog');assert.equal(dialog.open,true);assert.equal(dialog.querySelectorAll('img').length,2);
  assert.equal(dialog.querySelector('form').getAttribute('method'),'dialog');
  dialog.close();assert.equal(d.window.location.hash,'#characters/uncharted');assert.equal(d.window.document.activeElement,trigger);
});
test('load failure retries and a stale request cannot replace another view',async()=>{
  let attempts=0;const {host,view}=setup(async path=>{assert.equal(path,UNCHARTED_API);if(++attempts===1)throw new Error('offline');return catalog;});
  await view.render();assert.ok(host.querySelector('[data-uc-retry]'));await view.render({refresh:true});assert.equal(host.querySelectorAll('[data-uc-character]').length,12);
  let resolve;const waiting=setup(()=>new Promise(done=>{resolve=done;}));const pending=waiting.view.render();waiting.view.hide();waiting.host.innerHTML='<h1>다른 화면</h1>';resolve(catalog);await pending;
  assert.equal(waiting.host.textContent,'다른 화면');
});
