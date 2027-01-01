import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {createUnchartedArt,filterUncharted,productionHTML,publicPreview,unityPreview,unityCards} from './skyhaven-uncharted-art.mjs';
import {createCharacterArtArchive,filterArt} from './skyhaven-character-art.mjs';
import {archivedRobotFinal,artModelLinks,connectProductionArt} from './skyhaven-production-art.mjs';
import {shareSkyhavenArt,sharedSkyhavenCards,includeSkyhavenInUncharted} from './skyhaven-shared-characters.mjs';
import {assetScope,filterEntities,visibleGroupLabels,packLabel} from './skyhaven-library-state.mjs';
const read=name=>JSON.parse(readFileSync(new URL('../artwork/'+name,import.meta.url)));
const uc=read('uncharted.json'),robots=read('catalog.json');
function setup(hash){
  const d=new JSDOM('<main></main>',{url:'https://site.example/'+hash});
  d.window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  d.window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new d.window.Event('close'));};
  const host=d.window.document.querySelector('main');
  return {d,host,options:{host,isActive:()=>true,getURL:()=>d.window.location.href,replaceURL:url=>d.window.history.replaceState(null,'',url)}};
}
test('167 identities have distinct busts, with 91 public previews and review-only Castile art',()=>{
  assert.deepEqual(uc.counts,{characters:167,covers:26,busts:167,modeling:93,production:93,publicModels:91,fullBodies:19});
  assert.equal(new Set(uc.characters.map(p=>p.id)).size,167);
  assert.equal(filterUncharted(uc,{mode:'modeling'}).length,93);
  assert.equal(filterUncharted(uc,{mode:'cover'}).length,26);
  const publicCast=filterUncharted(uc,{mode:'3d'});
  assert.equal(publicCast.length,91);
  assert.equal(new Set(publicCast.map(p=>publicPreview(p).sourceHash)).size,91);
  assert.equal(unityCards(uc).length,91);
  const [a,b]=publicCast.filter(unityPreview);
  assert.equal(unityPreview({...a,production:b.production}),null);
  assert.equal(unityPreview({...a,production:{...a.production,publicModelUrl:'https://example.org/x.glb'}}),null);
  for(const person of uc.characters){
    assert(person.artwork.bust);
    assert.notEqual(person.artwork.bust.sourceHash,person.artwork.cover?.sourceHash);
    if(unityPreview(person)){
      assert.equal(person.production.publicationKind,'unity-preview');
      assert.equal(unityPreview(person).extension,'glb');
    }else if(publicPreview(person)){
      assert.equal(person.unitGrade,'line-troop');
      assert.equal(person.production.publicationKind,'production-preview');
      assert.equal(publicPreview(person).sourceHash,person.production.files.find(file=>file.kind==='staticGLB').sourceHash);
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
test('Skyhaven finals without current portrait cards use their own game and pack labels',()=>{
  const common={category:'characters',game:'skyhaven',libraryScope:'remake',factoryFinal:true};
  const groups=['DynamicRobot','Companions','LegacyStudies'];
  const items=groups.map(group=>({...common,group}));
  assert.deepEqual(items.map(assetScope),['skyhaven','skyhaven','skyhaven']);
  assert.deepEqual(items.map(e=>packLabel(e.group)),['09.DynamicRobot','08.Companions','90.LegacyStudies']);
  assert.deepEqual(filterEntities(items,{scope:'skyhaven',query:'08.Companions'},'characters'),[items[1]]);
  assert.deepEqual(filterEntities(items,{scope:'remake'},'characters'),[]);
  assert.equal(assetScope({...items[0],factoryFinal:false}),'remake');
  assert.equal(assetScope({...items[0],game:undefined}),'remake');
  assert.equal(assetScope({...items[1],game:'uncharted'}),'uncharted');
  assert.equal(assetScope({...common,group:'Other'}),'remake');
});

test('visible department cards use 07 while the archived 09 model retains its identity',()=>{
  const catalog=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url)));
  const joined=connectProductionArt(catalog,robots);
  const stored=joined.entities.find(e=>e.id==='character:DynamicRobot');
  assert(stored.archivedRobot);
  assert.equal(stored.group,'DynamicRobot');
  assert.equal(stored.primaryVariant,'Dynamic_Robot_SD');
  const visible=filterEntities(joined.entities,{group:'DynamicRobot'},'characters');
  assert.equal(visible.length,10);
  assert.equal(visibleGroupLabels(visible).get('DynamicRobot'),'07.RobotCompany');
  assert.equal(packLabel(stored.group),'09.DynamicRobot');
  assert.notEqual(packLabel('Economy4K'),packLabel('LegacyStudies'));
  assert.deepEqual(filterEntities(joined.entities,{query:'07.RobotCompany'},'characters'),visible);
  assert.deepEqual(filterEntities(joined.entities,{query:'09.DynamicRobot'},'characters'),[]);
  assert(visible.every(e=>e.artOnly&&e.publishedModel&&!e.variants.length));
});

test('archived robot links resolve a single published final for the selected variant without substituting files',()=>{
  const catalog=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url)));
  const finals=robots.legacyRobotArt.map(item=>({id:item.assetId,name:item.identityId,group:item.pack,
    factoryFinal:true,category:'characters',variants:[{id:'V01'}]}));
  const {entities}=connectProductionArt({entities:[...catalog.entities,...finals]},robots);
  const id='character:DynamicRobot';
  for(const item of robots.legacyRobotArt){
    const links=artModelLinks(item,entities);
    assert.deepEqual(links.map(e=>e.id),[item.assetId]);
    const result=archivedRobotFinal(entities,id,item.identityId);
    if(item.identityId==='DynamicRobot'){assert.equal(result,undefined);continue;}
    assert.equal(result.id,item.assetId);
    assert.equal(archivedRobotFinal([...entities,{...result,id:'duplicate'}],id,item.identityId),undefined);
    assert.equal(archivedRobotFinal(entities.filter(e=>e.id!==result.id),id,item.identityId),undefined);
    assert.equal(archivedRobotFinal(entities,result.id,item.identityId),undefined);
  }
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

test('shared troop and Steampunk cards retain one model URL per identity across both scopes',()=>{
  const troop=uc.characters.find(p=>p.unitGrade==='line-troop');
  const renamed={...uc,characters:uc.characters.map(p=>p===troop?{...p,name:'Uncharted 이름 테스트'}:p)};
  const archive=shareSkyhavenArt(robots,renamed);
  const sky=sharedSkyhavenCards(renamed);
  const first=sky.find(e=>e.identityId===troop.id);
  assert.equal(first.name,troop.skyhaven.name);
  assert.equal(first.variants[0].model.url,publicPreview(troop).url);
  const steamItems=robots.items.filter(i=>i.pack==='SteampunkTown');
  const factory=steamItems.map(i=>{
    const {sourceHash,name,size}=i.unity.models[0];
    return {id:'factory:'+i.identityId,identityId:i.identityId,group:i.pack,category:'characters',
      libraryScope:'remake',factoryFinal:true,productionVersion:'V01',quality:'SQ',
      variants:[{model:{sourceHash,name,size,extension:'fbx',
        url:`https://3d.genesisframeworks.com/comfy/api/skyhaven/files/${sourceHash}/${name}`}}]};
  });
  const legacy={...factory[0],id:steamItems[0].assetId,factoryFinal:false,libraryScope:'skyhaven'};
  const data=connectProductionArt({entities:[...factory,legacy,...sky]},archive);
  assert.equal(filterEntities(data.entities,{scope:'skyhaven',group:'SteampunkTown'},'characters').length,24);
  assert(data.entities.find(e=>e.id===legacy.id).hiddenFromRoster);
  const result=includeSkyhavenInUncharted(renamed,archive,data.entities);
  assert.equal(filterUncharted(result,{unit:'steampunk-town',mode:'3d'}).length,24);
  assert.equal(filterArt(archive,{scope:'skyhaven',pack:'SteampunkTown'}).length,24);
  const alias=result.characters.find(p=>p.production?.identityId===factory[0].identityId);
  assert.equal(publicPreview(alias).url,factory[0].variants[0].model.url);
  for(const [group,unit,count] of [['해군 일반 전투원','navy-troop',12],['해적 일반 전투원','pirate-troop',7]]){
    assert.equal(filterArt(archive,{scope:'skyhaven',pack:group}).length,count);
    assert.equal(filterUncharted(result,{unit,scope:'uncharted',mode:'3d'}).length,count);
  }
});

test('shared characters keep their RPG_Lab pack when the live roster expands to 213',()=>{
  const archive=shareSkyhavenArt(robots,uc);
  const cards=sharedSkyhavenCards(uc);
  const roster=includeSkyhavenInUncharted(uc,archive,cards);
  const units=['pack-91','pack-92','pack-93','pack-94','pack-95'];
  for(const unit of units){
    assert.deepEqual(filterUncharted(roster,{unit}).map(p=>p.id),filterUncharted(uc,{unit}).map(p=>p.id));
  }
  for(const [query,count] of [['03.Steampunk_SQ',20],['05.FrontierGuild',14],['06.HarborTown',12]]){
    assert.equal(filterUncharted(roster,{query}).length,count);
  }
  for(const [query,count] of [['94.Elvish',2],['95.Dwarf',1]]){
    assert.equal(filterArt(archive,{query}).length,count);
    assert.equal(filterEntities(cards,{query,scope:'skyhaven'},'characters').length,count);
  }
});

test('the 46 realistic portraits are Uncharted-only and keep the existing card identity',async()=>{
  assert.equal(Object.keys(uc.realisticPortraits).length,46);
  const connected=connectProductionArt({entities:[]},robots);
  const roster=includeSkyhavenInUncharted(uc,robots,connected.entities);
  const rows=filterUncharted(roster,{mode:'realisticBust'});
  assert.equal(roster.characters.length,213);
  assert.equal(rows.length,46);
  assert.equal(new Set(rows.map(p=>p.artwork.realisticBust.sourceHash)).size,46);
  assert.equal(filterUncharted(roster,{unit:'steampunk-town',mode:'realisticBust'}).length,20);
  const sprite=rows.filter(p=>p.artwork.realisticBust.origin==='sprite-web');
  assert.equal(sprite.length,10);
  assert(sprite.every(p=>/^Steampunk_Kumana_[A-Za-z]+_SD$/.test(p.production.identityId)));
  assert.equal(filterUncharted(roster,{unit:'steampunk-town'}).length,24);
  assert.equal(filterUncharted(roster,{unit:'frontier-guild',mode:'realisticBust'}).length,14);
  assert.equal(filterUncharted(roster,{unit:'harbor-town',mode:'realisticBust'}).length,12);
  assert(rows.every(p=>p.artwork.modeling&&p.artwork.modeling.sourceHash!==p.artwork.realisticBust.sourceHash));
  assert.equal(shareSkyhavenArt(robots,uc).items.some(item=>item.realisticBust),false);
  assert.equal(roster.characters.filter(p=>p.id.startsWith('uc-kumana-')).some(p=>p.artwork.realisticBust),false);
  const held=rows.find(p=>p.production.identityId==='NamelessOutlander');
  const {d,host,options}=setup('?ucView=realisticBust&ucUnit=frontier-guild#characters/uncharted');
  const view=createUnchartedArt({...options,fetchJSON:async()=>roster});
  await view.render({selectedId:held.id});
  const portrait=host.querySelector('dialog figure[data-art-mode=realisticBust]');
  assert.match(portrait.querySelector('figcaption').textContent,/실사 흉상/);
  assert.equal(portrait.querySelectorAll('a[href]').length,2);
  assert(portrait.querySelector('a[download]').href.endsWith(held.artwork.realisticBust.url));
  assert(host.querySelector('dialog figure[data-art-mode=modeling]'));
  await view.render({selectedId:sprite[0].id});
  const spritePortrait=host.querySelector('dialog figure[data-art-mode=realisticBust]');
  assert.match(spritePortrait.querySelector('figcaption').textContent,/Sprite 웹 납품/);
  assert.doesNotMatch(spritePortrait.textContent,/RPG_Lab/);
  assert.equal(spritePortrait.querySelector('a[download]').href,spritePortrait.querySelector('a[target]').href);
  view.hide();d.window.close();
});


test('Uncharted pack aliases resolve both languages to the same existing character IDs',()=>{
  const packs=['SteampunkTown','FrontierGuild','HarborTown'];
  const review=['MysteryMage','Necromancer','GuildPriest','Milo','Pavel'];
  const factory=robots.items.filter(item=>packs.includes(item.pack)&&!review.includes(item.identityId)).map(item=>{
    const {sourceHash,name,size}=item.unity.models[0];
    return {id:'factory:'+item.identityId,identityId:item.identityId,group:item.pack,category:'characters',
      libraryScope:'remake',factoryFinal:true,productionVersion:'V01',quality:'SQ',
      variants:[{model:{sourceHash,name,size,extension:'fbx',url:'https://3d.genesisframeworks.com/comfy/api/skyhaven/files/'+sourceHash+'/'+name}}]};
  });
  const connected=connectProductionArt({entities:factory},robots);
  const roster=includeSkyhavenInUncharted(uc,robots,connected.entities);
  const ids=options=>filterUncharted(roster,options).map(person=>person.id);
  for(const [mode,counts,total] of [['realisticBust',[20,10,14,12],46],['3d',[24,14,9,12],132]]){
    assert.equal(ids({mode}).length,total);
    const steam=ids({mode,unit:'steampunk-town'});
    const kumana=steam.filter(id=>id.startsWith('uc-kumana-')||id.startsWith('skyhaven-steampunk-steampunk-kumana-'));
    const cases=[
      [steam,['steampunk','Steampunk Town','스팀펑크']],
      [kumana,['kumana','쿠마나']],
      [ids({mode,unit:'frontier-guild'}),['Frontier Guild','길드']],
      [ids({mode,unit:'harbor-town'}),['Harbor Town','항구']],
    ];
    cases.forEach(([expected,queries],index)=>{
      assert.equal(expected.length,counts[index]);
      for(const query of queries)assert.deepEqual(ids({mode,query}),expected,mode+' / '+query);
    });
  }
  assert.deepEqual(ids({mode:'3d',query:'바스티앵 르루'}),['uc-fleet-europe-pirate-man']);
  assert.deepEqual(ids({mode:'3d',query:'말라카 해적 선장'}),['uc-dk4-naval-018']);
  assert.equal(ids({mode:'3d',unit:'line-troop'}).length,19);
  assert.equal(ids({mode:'3d',unit:'line-troop',query:'스팀펑크'}).length,0);
});

test('shared NPCs ignore legacy FBX and distinguish outage, review, final, and costume hold',()=>{
  const item=robots.items.find(i=>i.pack==='SteampunkTown');
  const {sourceHash,name,size}=item.unity.models[0];
  const legacy={id:item.assetId,identityId:item.identityId,group:item.pack,variants:[{model:{
    sourceHash,name,size,extension:'fbx',url:'https://comfy.genesisframeworks.com/legacy.fbx'}}]};
  const proposed=(kind,hash)=>({...legacy,id:'factory:'+kind,
    factoryFinal:kind==='final',factoryReview:kind==='review',productionVersion:'V01',quality:'SQ',
    variants:[{model:{...legacy.variants[0].model,sourceHash:hash,
      url:'https://3d.genesisframeworks.com/comfy/api/skyhaven/'+(kind==='final'?'files/':'review-files/')+hash+'/'+name}}]});
  const get=(entities,failed=false)=>{
    const connected=connectProductionArt({entities},robots);
    return includeSkyhavenInUncharted(uc,robots,connected.entities,{factoryLookupFailed:failed});
  };
  const npc=roster=>roster.characters.find(p=>p.production?.identityId===item.identityId);
  const unavailable=get([legacy],true);
  assert.equal(unavailable.characters.length,213);
  assert.equal(filterUncharted(unavailable,{role:'npc',mode:'3d'}).length,1);
  const shared=npc(unavailable);
  assert.equal(publicPreview(shared),null);
  assert.deepEqual(shared.production.files,[]);
  assert.match(productionHTML(shared),/모델 연결 상태 확인 불가/);
  assert.doesNotMatch(productionHTML(shared),/기존 공개 모델|공개 3D 연결 대기/);
  const held=unavailable.characters.filter(p=>p.production?.status==='의상 검수 중');
  assert.equal(held.length,5);
  assert(held.every(p=>!publicPreview(p)&&!p.production.factoryLookupFailed));
  assert.match(productionHTML(npc(get([legacy]))),/공개 3D 연결 대기/);
  const review=proposed('review','a'.repeat(64));
  assert.equal(publicPreview(npc(get([legacy,review],true))).url,review.variants[0].model.url);
  assert.match(productionHTML(npc(get([legacy,review],true))),/검토/);
  const final=proposed('final','b'.repeat(64));
  const resolved=npc(get([legacy,review,final]));
  assert.equal(publicPreview(resolved).url,final.variants[0].model.url);
  assert.match(productionHTML(resolved),/최종 FBX/);
});
