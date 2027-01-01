import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {createUnchartedArt,filterUncharted,unityCards,unchartedState,unchartedMediaURL,UNCHARTED_API,DK4_API} from './skyhaven-uncharted-art.mjs';
import {libraryScopes,assetScope,readState,filterEntities} from './skyhaven-library-state.mjs';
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
  assert.deepEqual(unchartedState(catalog,'https://site.example/?ucRole=npc&ucLeader=unknown&ucFaction=../secret&ucView=wrong'),{leader:'',role:'npc',faction:'',track:'',mode:'both',grade:'',page:1});
});
test('cover and bust are together by default and missing media stays explicit',async()=>{
  const {host,view}=setup();await view.render();
  assert.equal(host.querySelectorAll('[data-uc-character]').length,12);
  assert.equal(host.querySelectorAll('img').length,21);
  assert.equal(host.querySelectorAll('.uc-art-missing').length,0);
  assert.equal(host.querySelectorAll('[data-art-mode=cover]').length,12);
  assert.equal(host.querySelectorAll('[data-art-mode=bust]').length,9);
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

const dkPublished=JSON.parse(readFileSync(new URL('../artwork/dk4.json',import.meta.url)));
test('DK final archive covers every role and the exact 140 reviewed identities',()=>{
  assert.equal(dkPublished.characters.length,248);
  assert.equal(dkPublished.counts.covers,94);
  assert.equal(new Set(dkPublished.characters.map(p=>p.id)).size,248);
  assert.deepEqual(Object.fromEntries(['A','B','C'].map(grade=>[grade,filterUncharted(dkPublished,{grade}).length])),{A:74,B:25,C:41});
  assert.equal(filterUncharted(dkPublished,{scope:'uncharted'}).length,0);
  assert.equal(filterUncharted(dkPublished,{scope:'dk4'}).length,248);
  assert.deepEqual(dkPublished.roles.map(role=>role.id),['protagonist','companion','enemy','npc','navy','pirate','other']);
  const gallery=dkPublished.characters.flatMap(p=>[...Object.values(p.artwork),...(p.gallery||[])]).filter(Boolean);
  assert.equal(new Set(gallery.map(art=>art.sourceHash)).size,447);
  assert.ok(gallery.every(art=>unchartedMediaURL(art)&&art.status==='current-web-art'));
  assert.doesNotMatch(JSON.stringify(dkPublished),/sourcePath|[A-Z]:[\\/]|generated_images|AppData/);
  assert.equal(dkPublished.characters.find(p=>p.id==='dk4-protagonist-5').reuseReview.actorIndex,194);
});

test('Uncharted keeps A candidates and registry identities while excluding seven duplicate role cards',()=>{
  const original={...published,characters:published.characters.filter(p=>!p.unitGrade)};
  const reviewed=published.characters.filter(p=>p.id.startsWith('uc-fleet-'));
  assert.equal(published.characters.length,167);
  assert.equal(reviewed.length,24);
  assert.equal(filterUncharted(original,{role:'navy'}).filter(p=>reviewed.includes(p)).length,12);
  assert.equal(filterUncharted(original,{role:'pirate'}).filter(p=>reviewed.includes(p)).length,12);
  assert.ok(reviewed.every(p=>p.name&&p.nameEn&&p.roleLabel&&p.region&&p.artwork.cover===null
    &&p.artwork.bust.status==='candidate'&&p.artwork.bust.sourceHash===p.artwork.bust.mediaHash
    &&unchartedMediaURL(p.artwork.bust)));
  assert.equal(filterUncharted(original,{faction:'amazon-coastal-navy'}).length,3);
  assert.equal(filterUncharted(original,{faction:'castile-gold-privateers'}).length,3);
  const reused=published.characters.filter(p=>p.sourceId?.startsWith('dk4-npcs-'));
  assert.equal(reused.length,74);
  assert.ok(reused.every(p=>p.reuseReview.grade==='A'&&p.reuseReview.legalClearance===false));
  const retired=['001','003','004','024','029','030','031'].map(id=>'uc-dk4-naval-'+id);
  assert.equal(published.characters.filter(p=>p.sourceId?.startsWith('dk4-naval-')).length,24);
  assert.ok(retired.every(id=>!published.characters.some(p=>p.id===id)));
  assert.equal(filterUncharted(original,{faction:'generic-japan-navy'}).length,2);
  assert.equal(filterUncharted(original,{faction:'generic-japan-pirates'}).length,0);
  assert.equal(published.characters.filter(p=>p.nameStatus==='임시 역할명 · 독립 설정 전').length,74);
  const cast=filterUncharted(original,{leader:'web-jp-sendai-heir'});
  assert.deepEqual(cast.map(p=>[p.name,p.role]),[
    ['켄 마사무네','protagonist'],['세실리아 발렌테','companion'],['겐지로','companion'],['카이','companion']
  ]);
  assert.ok(cast.every(p=>p.artwork.cover?.status==='user-accepted'&&p.artwork.bust?.status==='current-web-art'));
  assert.ok(['web-eng-ren-masamune','web-eng-john-turtle','uc-foreign-vice-captain'].every(id=>
    published.characters.some(p=>p.id===id&&p.role==='companion')));
});

test('Arcturus display keeps legacy bookmarks while DK and Uncharted have separate scopes',()=>{
  assert.deepEqual(libraryScopes.map(row=>row[1]),['All','Skyhaven','Purchased','Arcturus','Uncharted','DK','AncientEgypt','Farm Animal Companions']);
  assert.equal(readState('https://site.example/?scope=remake').scope,'remake');
  assert.equal(readState('https://site.example/?scope=dk4').scope,'dk4');
  assert.equal(assetScope({id:'character:dk4-protagonist-1',game:'skyhaven',libraryScope:'remake',group:'DK4RoyalCourtV2'}),'dk4');
  assert.equal(assetScope({group:'Arcturus 2'}),'remake');
  assert.match(commandNavigation(),/href="#characters\/dk4"/);
});

test('DK pills, pagination, review details and keyboard focus keep the selected classification',async()=>{
  const d=new JSDOM('<main></main>',{url:'https://site.example/?scope=dk4#characters/dk4'});
  d.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  d.window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new d.window.Event('close'));};
  d.window.HTMLElement.prototype.scrollIntoView=function(){};
  const host=d.window.document.querySelector('main');
  const view=createUnchartedArt({host,project:'dk4',fetchJSON:async path=>{assert.equal(path,DK4_API);return dkPublished;},isActive:()=>true,getURL:()=>d.window.location.href,replaceURL:url=>d.window.history.replaceState(null,'',url),navigate:hash=>{d.window.location.hash=hash;}});
  await view.render({scope:'dk4'});
  assert.equal(host.querySelectorAll('[data-uc-character]').length,36);
  host.querySelector('[data-uc-page="2"]').click();
  assert.equal(new URL(d.window.location.href).searchParams.get('dkPage'),'2');
  assert.equal(d.window.document.activeElement,host.querySelector('.character-art-results'));
  host.querySelector('[data-uc-grade="B"]').click();
  assert.equal(host.querySelector('[data-uc-grade="B"]').getAttribute('aria-pressed'),'true');
  assert.equal(host.querySelectorAll('[data-uc-character]').length,25);
  assert.equal(new URL(d.window.location.href).searchParams.has('dkPage'),false);
  assert.equal(new URL(d.window.location.href).searchParams.get('dkGrade'),'B');
  assert.equal(d.window.document.activeElement.dataset.ucGrade,'B');
  const trigger=host.querySelector('[data-uc-open]');trigger.click();
  await view.render({scope:'dk4',selectedId:trigger.dataset.ucOpen});
  assert.match(host.querySelector('dialog').textContent,/재사용 검토/);
  assert.match(host.querySelector('dialog').textContent,/법적 사용 허가를 뜻하지 않습니다/);
  host.querySelector('dialog').close();
  assert.equal(d.window.location.hash,'#characters/dk4');
  assert.equal(new URL(d.window.location.href).searchParams.get('dkGrade'),'B');
  assert.equal(d.window.document.activeElement,trigger);
  await view.render({scope:'dk4',refresh:true});
  assert.equal(host.querySelectorAll('[data-uc-character]').length,25);
});
test('Uncharted production scope is distinct from role, artwork format and release status',()=>{
  const portraits=filterUncharted(published,{track:'art-only'});
  const full=filterUncharted(published,{track:'full'});
  assert.equal(portraits.length,74);
  assert.equal(full.length,93);
  assert.equal(new Set([...portraits,...full].map(p=>p.id)).size,published.characters.length);
  assert(portraits.every(p=>p.role==='npc'&&p.artwork.bust&&!p.artwork.modeling&&!p.production));
  assert.equal(full.filter(p=>p.role==='npc').length,9);
  assert.equal(full.filter(p=>!p.production.publicModelUrl).length,2);
  assert.equal(filterUncharted(published,{track:'full',mode:'3d'}).length,91);
  const planned={...portraits[0],productionTrack:'full'};
  assert.deepEqual(filterUncharted({...published,characters:[planned]},{track:'full',role:'npc'}),[planned]);
  const url='https://site.example/?ucTrack=art-only&ucView=3d';
  assert.equal(unchartedState(published,url).mode,'both');
  assert.equal(unchartedState(published,url,'dk').track,'');
  assert.equal(unchartedState(published,url.replace('art-only','unknown')).track,'');
});
test('changing production scope keeps role, resets page and prevents false 3D pending prompts',async()=>{
  const {d,host,view,change}=setup(async()=>published);
  await view.render();
  const click=selector=>host.querySelector(selector).click();
  change('role','npc');
  click('[data-uc-mode="3d"]');
  click('[data-uc-track="art-only"]');
  assert.equal(host.querySelectorAll('[data-uc-character]').length,36);
  assert.equal(host.querySelectorAll('[data-track="art-only"]').length,36);
  assert(!host.querySelector('[data-uc-mode="3d"],.uc-production'));
  assert(!host.textContent.includes('연결 대기'));
  click('[data-uc-page="2"]');
  await view.render({refresh:true});
  assert.equal(host.querySelector('[data-uc-track="art-only"]').getAttribute('aria-pressed'),'true');
  const trigger=host.querySelector('[data-uc-open]');
  trigger.click();await view.render({selectedId:trigger.dataset.ucOpen});
  assert(host.querySelector('dialog [data-track="art-only"]'));
  assert(!host.querySelector('dialog [data-uc-preview]'));
  host.querySelector('dialog').close();
  assert.equal(new URL(d.window.location.href).searchParams.get('ucPage'),'2');
  click('[data-uc-track="full"]');
  const params=new URL(d.window.location.href).searchParams;
  assert.equal(params.get('ucRole'),'npc');
  assert.equal(params.get('ucTrack'),'full');
  assert.equal(params.get('ucPage'),null);
  assert.equal(host.querySelectorAll('[data-uc-character]').length,1);
  assert(host.querySelector('[data-uc-character="uc-gildong-00"] [data-track="full"]'));
  assert.match(host.querySelector('.uc-track-note').textContent,/공개 1명, 미공개 0명/);
  click('[data-uc-track=""]');
  assert.equal(new URL(d.window.location.href).searchParams.get('ucTrack'),null);
  view.hide();d.window.close();
});


test('seven fleets preserve departure crew and related NPC meanings without replacing primary roles',async()=>{
  assert.equal(published.protagonists.length,7);
  assert(!published.protagonists.some(f=>f.id==='ordo-ignis'));
  for(const [leader,expected] of [['uc-arua-rena-arua',['uc-arua-kaira-vent','uc-arua-rian-shade','uc-arua-hwayeon-leaf']],['uc-kumana-seraphis-mile',['uc-kumana-kairen-vask','uc-kumana-riona-redwyn','uc-kumana-elian-crowe']]]){
    const whole=filterUncharted(published,{leader});
    assert.equal(whole.length,4);assert(whole.every(p=>p.role==='npc'));
    assert.deepEqual(filterUncharted(published,{leader,role:'companion'}).map(p=>p.id),expected);
    const {d,host,view,change}=setup(async()=>published);await view.render();
    change('leader',leader);change('role','companion');
    assert.equal(host.querySelectorAll('[data-uc-character]').length,3);
    assert.match(host.querySelector('.uc-fleet-roster').textContent,/대표·출항 인원 4명/);
    assert.equal(host.querySelectorAll('#uc-leader option').length,8);
    assert(!host.querySelector('#uc-leader option[value="ordo-ignis"]'));
    assert.equal(host.querySelectorAll('.character-art-copy').length,3);
    change('role','');assert.equal(host.querySelectorAll('[data-uc-character]').length,4);
    view.hide();d.window.close();
  }
  const hong=published.protagonists.find(f=>f.id==='uc-hong-jin');
  assert.equal(hong.memberIds.length,3);assert.deepEqual(hong.relatedIds,['uc-gildong-00']);
  assert(!filterUncharted(published,{leader:hong.id,role:'companion'}).some(p=>p.id==='uc-gildong-00'));
  assert(filterUncharted(published,{leader:'web-eng-elizabeth-hood'}).some(p=>p.id==='web-eng-ren-masamune'));
  assert(!filterUncharted(published,{leader:'web-jp-sendai-heir'}).some(p=>p.id==='web-eng-ren-masamune'));
});


test('ordinary troops retain separate art and expose only the selected static review model',async()=>{
  const rows=filterUncharted(published,{unit:'line-troop',track:'full'});
  assert.equal(rows.length,19);assert.equal(new Set(rows.map(p=>p.id)).size,19);
  assert.equal(new Set(rows.map(p=>p.region)).size,7);
  assert.equal(filterUncharted(published,{unit:'line-troop',role:'navy'}).length,12);
  assert.equal(filterUncharted(published,{unit:'line-troop',role:'pirate'}).length,7);
  assert.equal(filterUncharted(published,{unit:'line-troop',track:'art-only'}).length,0);
  assert.equal(filterUncharted(published,{unit:'line-troop',mode:'3d'}).length,19);
  assert.equal(filterUncharted(published,{unit:'navy-troop',mode:'3d'}).length,12);
  assert.equal(filterUncharted(published,{unit:'pirate-troop',mode:'3d'}).length,7);
  for(const person of rows){assert.equal(person.protagonistId,'');assert.equal(person.artwork.fullbody.status,'user-accepted');assert.deepEqual([person.artwork.fullbody.width,person.artwork.fullbody.height],[1024,1536]);assert.deepEqual([person.artwork.bust.width,person.artwork.bust.height],[1122,1402]);assert.equal(person.artwork.modeling.status,'delivered');assert.notEqual(person.artwork.modeling.sourceHash,person.artwork.fullbody.sourceHash);assert.equal(person.production.modelingReference.parentSourceHash,person.artwork.fullbody.sourceHash);assert.equal(person.production.publicationKind,'production-preview');assert.match(person.production.candidate,/^C0[12]$/);assert.equal(person.production.status,'UV-and-rig-review');assert.deepEqual(person.production.files.map(f=>f.kind),['staticGLB','rigFBX']);assert(person.production.files.every(f=>f.bytes>0&&/^[0-9a-f]{64}$/.test(f.sourceHash)&&!f.url));}
  const {d,host,view,change}=setup(async()=>published);await view.render();
  change('unit','line-troop');assert.equal(host.querySelectorAll('[data-uc-character]').length,19);
  change('role','pirate');assert.equal(host.querySelectorAll('[data-uc-character]').length,7);
  await view.render({selectedId:rows[0].id});
  assert.equal(host.querySelectorAll('dialog [data-art-mode=fullbody]').length,1);
  assert.match(host.querySelector('dialog').textContent,/손 최종 검수/);
  assert.equal(host.querySelectorAll('dialog [data-art-mode=bust]').length,1);
  assert.equal(host.querySelectorAll('dialog [data-art-mode=modeling]').length,1);
  assert.match(host.querySelector('dialog').textContent,/UV·리깅 검토본/);
  assert.match(d.window.location.search,/ucUnit=line-troop/);
  view.hide();d.window.close();
});

test('the 52 unassigned companion candidates removed on 2026-12-20 stay out of the roster and the type filter',async()=>{
  assert(!published.characters.some(p=>/^uc-unassigned-\d{3}$/.test(p.id)||p.unitGrade==='unassigned-companion'));
  const {host,view,d}=setup(async()=>published);
  await view.render();
  assert(![...host.querySelectorAll('#uc-unit option')].some(option=>option.value==='unassigned-companion'));
  view.hide();d.window.close();
});

test('the seven canonical fleets give mutually exclusive roster roles and readable filtered detail',async()=>{
  const roles=['protagonist','companion','npc','navy','pirate'];
  const rows=roles.map(role=>filterUncharted(published,{role}));
  assert.deepEqual(rows.map(group=>group.length),[7,18,75,37,30]);
  assert.equal(new Set(rows.flat().map(person=>person.id)).size,167);
  assert.deepEqual(rows[0].map(person=>person.id),published.protagonists.map(fleet=>fleet.id));
  assert.equal(rows[2].find(person=>person.id==='uc-gildong-00').role,'npc');
  assert.deepEqual(filterUncharted(published,{query:'쿠마나',role:'protagonist'}).map(person=>person.id),['uc-kumana-seraphis-mile']);
  for(const query of ['크리스틴 게일','Christine J. Gale','전치','전지'])assert.deepEqual(filterUncharted(published,{query,role:'companion'}).map(person=>person.id),[query.startsWith('전')?'uc-port-017':'uc-foreign-vice-captain']);
  assert.deepEqual(filterUncharted(published,{query:'arua-rena arua',role:'protagonist'}).map(person=>person.id),['uc-arua-rena-arua']);
  const {d,host,view,change}=setup(async()=>published);
  d.window.history.replaceState(null,'','?ucRole=protagonist&ucLeader=uc-arua-rena-arua#characters/uncharted');
  await view.render();
  assert.match(host.querySelector('#uc-role option:checked').textContent,/주인공 · 1/);
  assert.equal(host.querySelectorAll('.uc-fleet-roster [data-uc-open]').length,1);
  assert.equal(host.querySelector('[data-uc-character]').dataset.ucCharacter,'uc-arua-rena-arua');
  await view.render({selectedId:'uc-arua-rena-arua'});
  assert.match(host.querySelector('dialog').textContent,/목록 분류 세력 대표 · 원본 분류 NPC/);
  host.querySelector('dialog').close();
  assert.equal(new URL(d.window.location.href).searchParams.get('ucLeader'),'uc-arua-rena-arua');
  change('role','companion');
  assert.match(host.querySelector('#uc-role option:checked').textContent,/동료 · 3/);
  assert.equal(host.querySelectorAll('.uc-fleet-roster [data-uc-open]').length,3);
  host.querySelector('[data-uc-reset]').click();
  assert.equal(new URL(d.window.location.href).searchParams.has('ucRole'),false);
  assert.match(host.querySelector('.character-art-results').textContent,/167명/);
  view.hide();d.window.close();
});

test('the Character Tales directory stays separate and joins nine pirate names by identity',async()=>{
  const guests=filterUncharted(published,{role:'story'});
  assert.equal(guests.length,195);
  assert.equal(new Set(guests.map(p=>p.id)).size,195);
  assert(guests.every(p=>!published.characters.some(c=>c.id===p.id)&&!p.production));
  assert(!guests.some(p=>p.id==='story-ordo'));
  assert.equal(guests.filter(p=>p.artwork.cover).length,32);
  assert(guests.filter(p=>p.artwork.cover).every(p=>unchartedMediaURL(p.artwork.cover)));
  assert.equal(unchartedState(published,'https://site.example/?ucRole=story&ucLeader=uc-hong-jin&ucTrack=full&ucView=cover').mode,'both');
  assert.equal(filterUncharted(published,{query:'항구',role:'story'}).length,6);
  assert.deepEqual(filterUncharted(published,{query:'uc-pirate-kaya'}).map(p=>p.id),['uc-dk4-naval-019']);
  assert.equal(filterUncharted(published,{role:'story',mode:'3d'}).length,0);
  for(const [query,id] of [['자히라','uc-dk4-naval-008'],['카야','uc-dk4-naval-019']]){
    assert.deepEqual(filterUncharted(published,{query,role:'pirate'}).map(p=>p.id),[id]);
    assert.equal(filterUncharted(published,{query,role:'story'}).length,0);
  }
  const {d,host,view,change}=setup(async()=>published);
  d.window.history.replaceState(null,'','?ucLeader=uc-hong-jin&ucRole=companion&ucView=3d#characters/uncharted');
  await view.render();
  change('role','story');
  assert.match(host.querySelector('.character-art-results').textContent,/195명/);
  assert.equal(new URL(d.window.location.href).searchParams.get('ucView'),null);
  await view.search('서도윤');
  const card=host.querySelector('[data-uc-character="uc-gildong-01"]');
  assert(card?.querySelector('[data-uc-open]'));
  await view.render({search:'서도윤',selectedId:'uc-gildong-01'});
  assert.match(host.querySelector('dialog').textContent,/서도윤.*조선|조선.*서도윤/s);
  assert(!host.querySelector('dialog img,dialog [data-uc-preview]'));
  host.querySelector('dialog').close();
  change('role','npc');
  assert.match(host.querySelector('[data-uc-story-results]').textContent,/열전 검색 결과 1명/);
  host.querySelector('[data-uc-story-results]').click();
  assert.equal(host.querySelector('#uc-role').value,'story');
  view.hide();d.window.close();
});

test('RPG_Lab pack filters retain Uncharted roles, links and preview scope',async()=>{
  const packs=[['pack-91','91.Uncharted',100],['pack-92','92.Military Pack',35],['pack-93','93.Pirate Pack',29],['pack-94','94.Elvish',2],['pack-95','95.Dwarf',1]];
  const ids=[],cards=unityCards(published);
  for(const [unit,label,count] of packs){
    const people=filterUncharted(published,{unit});
    assert.equal(people.length,count,label);
    const previews=cards.filter(card=>people.some(person=>person.id===card.unchartedId));
    assert.deepEqual(filterEntities(cards,{query:label},'characters'),previews);
    ids.push(...people.map(p=>p.id));
    assert.deepEqual(filterUncharted(published,{query:label}).map(p=>p.id),people.map(p=>p.id));
  }
  assert.equal(new Set(ids).size,published.characters.length);
  assert.ok(filterUncharted(published,{unit:'pack-93'}).some(p=>p.id==='uc-dk4-naval-025'));
  assert.equal(filterUncharted(published,{unit:'pack-94',role:'navy'}).length,2);
  assert.equal(filterUncharted(published,{unit:'pack-95',role:'pirate'}).length,1);
  const {d,host,view,change}=setup(async()=>published);await view.render();
  change('unit','pack-94');
  assert.match(d.window.location.search,/ucUnit=pack-94/);
  assert.equal(host.querySelectorAll('[data-uc-character]').length,2);
  assert.equal(unchartedState(published,d.window.location.href).unit,'pack-94');
  change('unit','pack-95');
  assert.equal(host.querySelectorAll('[data-uc-character]').length,1);
  assert.match(host.querySelector('[data-uc-character]').textContent,/95.Dwarf/);
  view.hide();d.window.close();
});
