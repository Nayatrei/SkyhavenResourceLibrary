import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {artMatchesEntity,artModelLinks,connectProductionArt} from './skyhaven-production-art.mjs';
import {filterArt,linkedArt} from './skyhaven-character-art.mjs';

const art={id:'Bram-V04',identityId:'Bram',assetId:'character:Bram',pack:'Village',name:'Bram',
  game:'skyhaven',preview:{url:'/artwork/media/art.png',storage:'site'},unity:{prefab:{guid:'abc'},models:[]}};
const final={id:'factory:old-stable-id',name:'Bram',group:'Village',libraryScope:'remake',productionVersion:'V01',factoryFinal:true,variants:[{id:'V01'}]};
test('fixed identity binds versioned models without promoting art V04 or conflating packs',()=>{
  assert.equal(artMatchesEntity(art,final),true);
  assert.equal(artMatchesEntity(art,{...final,group:'HarborTown'}),false);
  assert.deepEqual(artModelLinks(art,[{...final,id:'character:Bram',factoryFinal:false},final]).map(e=>e.id),[final.id,'character:Bram']);
  const catalog=connectProductionArt({entities:[final]}, {items:[art]});
  assert.equal(catalog.entities.length,1);assert.equal(final.productionVersion,'V01');
  assert.equal(final.variants[0].id,'V01');assert.equal(final.unity.prefab.guid,'abc');
  assert.equal(final.libraryScope,'skyhaven');
  assert.match(linkedArt({items:[art]},final),/Bram/);
});
test('art-only identities get one preparation card, with no invented playable variant',()=>{
  const result=connectProductionArt({entities:[]},{items:[art,{...art,id:'Bram',name:'Bram older art'}]});
  assert.equal(result.entities.length,1);assert.equal(result.entities[0].artOnly,true);
  assert.equal(result.entities[0].variants.length,0);assert.equal(result.entities[0].id,'character:Bram');
});
test('published roster preserves old URLs and distinguishes 200 Common designs from 410 production options',()=>{
  const catalog=JSON.parse(readFileSync(new URL('../artwork/catalog.json',import.meta.url),'utf8'));
  const bytes=readFileSync(new URL('../artwork/catalog.json',import.meta.url),'utf8').replaceAll('\r\n','\n');
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const deployment=JSON.parse(html.match(/<script type="application\/json" id="skyhaven-deployment">(.*?)<\/script>/s)[1]);
  assert.equal(deployment.characterArt.revision,createHash('sha256').update(bytes).digest('hex'));
  const common=filterArt(catalog,{pack:'Common'});
  assert.equal(common.length,200);assert.equal(new Set(common.map(x=>x.identityId)).size,200);
  assert.equal(common.reduce((n,x)=>n+x.productionVariants.length,0),410);
  assert.equal(new Set(common.map(x=>x.unity.prefab.guid)).size,200);
  assert.equal(common.filter(x=>x.identityId.startsWith('SP')).length,70);
  assert.equal(common.filter(x=>x.identityId.startsWith('SW')).length,80);
  assert.equal(common.filter(x=>x.identityId.startsWith('FG')).length,50);
  assert.equal(filterArt(catalog,{pack:'BanditWeapons'}).length,12);
  assert.equal(catalog.items.filter(x=>x.bust).length,12);
  assert.equal(filterArt(catalog,{query:'네사'}).length,1);
  assert.equal(filterArt(catalog,{query:'러스크'}).length,1);
  assert.equal(filterArt(catalog,{pack:'BanditCamp'}).length,16);
  assert.equal(filterArt(catalog,{pack:'Village'}).length,22);
  assert.equal(filterArt(catalog,{pack:'HarborTown'}).length,12);
  for(const item of catalog.items.filter(x=>x.unity)){
    assert.doesNotMatch(JSON.stringify(item.unity),/[A-Z]:[\\/]|Assets\//);
    assert.equal(item.unity.prefab.guid.length,32);
    assert(item.unity.models.every(x=>x.sourceHash.length===64));
  }
  const legacy=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url),'utf8'));
  const connected=connectProductionArt(legacy,catalog);
  assert.equal(connected.entities.filter(x=>x.group==='Common').length,200);
  assert.equal(connected.entities.filter(x=>x.group==='HarborTown').length,12);
  for(const entity of legacy.entities)assert(connected.entities.some(x=>x.id===entity.id));
});
