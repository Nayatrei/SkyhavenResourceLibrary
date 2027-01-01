export const humanoidMotion=v=>v?.rig==='Humanoid'||v?.webRig?.humanoid===true;
export const libraryScopes=[['all','All'],['skyhaven','Skyhaven'],['purchased','Purchased'],['remake','Arcturus'],['uncharted','Uncharted'],['dk4','DK'],['kids-tidebreak','AncientEgypt'],['farm-animal-companions','Farm Animal Companions']];
// A presentation label never replaces a catalog group, variant ID or filter value.
const packLabels={Village:'01.Village',BanditCamp:'02.BanditCamp_SQ',SteampunkTown:'03.Steampunk_SQ',
  RoyalCourt:'04.RoyalCourt',RoyalCourtV2:'04.RoyalCourt · V2',FrontierGuild:'05.FrontierGuild',
  HarborTown:'06.HarborTown',RobotCompany:'07.RobotCompany',Companion:'08.Companions',Companions:'08.Companions','Uncharted Griffins':'08.Companions · Uncharted Griffins',DynamicRobot:'09.DynamicRobot',
  'Farm Animal Companions':'11.Creatures · Farm Animal Companions','Uncharted Mythic Pets':'11.Creatures · Myth Creature',
  FrontierGuildStudies:'14.Legacy · Frontier Guild Studies',DK4RoyalCourtV2:'21.DK4 · Royal Court V2',LegacyStudies:'90.LegacyStudies',Economy4K:'90.LegacyStudies · Economy4K',
  'Uncharted Chronicle':'91–95 · Uncharted Chronicle'};
export function packLabel(name){
  if(/^AncientEgypt(?: · |$)/.test(name))return '22.KidsTidebreak · '+name;
  return Object.hasOwn(packLabels,name)?packLabels[name]:name;
}
// Department portraits still use the original DynamicRobot archive key.
export const artPackLabel=item=>item.contentPack||(item.id?.startsWith('RobotCompany:')?packLabel('RobotCompany'):packLabel(item.pack));
export function visibleGroupLabels(entries){
  const labels=new Map();
  for(const {group,contentPack} of entries){
    if(!group)continue;
    const current=contentPack||packLabel(group);
    labels.set(group,labels.has(group)&&labels.get(group)!==current?packLabel(group):current);
  }
  return labels;
}
const legacyScopes={skyhaven:'skyhaven',companion:'skyhaven',legends:'skyhaven',shared:'purchased'};
const arcturus=/^arcturus(?:[ _-]|$)/i;
const externalOrigins=/POLYGON 색인|AssetOrigin productId|UnrealToUnity prefab catalog|Dekogon ResourceCatalog/i;
const externalGroups=new Set(['POLYGON','DETAILED','Dekogon','Laya Design','Epic Games']);
// These final-only groups have no matching active portrait to replace the default game.
const skyhavenFinalPacks=new Set(['DynamicRobot','Companions','LegacyStudies']);
const skyhavenArtPacks=new Set(['RoyalCourt','RoyalCourtV2','BanditWeapons','BanditVillage']);

export function assetScope(item) {
  if(item.game==='dk4'||/(^|:)dk4-/i.test(item.id||'')||/^DK4/i.test(item.group||''))return 'dk4';
  if(['uncharted','uncharted-chronicle'].includes(item.game))return 'uncharted';
  if(item.factoryFinal&&item.libraryScope==='remake'&&item.game==='skyhaven'&&skyhavenFinalPacks.has(item.group))return 'skyhaven';
  if(libraryScopes.some(([id])=>id!=='all'&&item.libraryScope===id))return item.libraryScope;
  const path=String(item.resourcePath||item.path||item.root||'').replaceAll('\\','/');
  const segments=path.split('/');
  const labels=[item.group,item.pack,String(item.id??'').split(':').at(-1),...segments];
  if(labels.some(label=>arcturus.test(label||''))||/^(?:Library\/Characters|Character\/Final)\/Sizz(?:\/|$)/i.test(path))return 'remake';
  if(item.sourcePackage||externalOrigins.test(item.origin||'')||externalGroups.has(item.group)||
    segments.some(part=>/^(?:PolygonLibrary|POLYGON-Nightclubs|Purchased)$/i.test(part)))return 'purchased';
  if(item.game==='skyhaven'||item.game==='companion'||item.game==='legends'||
    item.origin==='3DFactory final'||item.origin==='GameSet'||item.origin==='Registered manifest'||
    item.origin==='WorldConsole folder'||skyhavenArtPacks.has(item.pack)||
    labels.some(label=>/^(?:Celestial[ ]?Cycle|CC-Brand|CC-Product-Screenshots)(?:$| Dynamic Player$)/i.test(label||'')))return 'skyhaven';
  return item.game==='shared'?'purchased':'';
}
export const inLibraryScope=(item,scope='all')=>scope==='all'||assetScope(item)===scope||scope==='skyhaven'&&((item.kidsTidebreak===true&&assetScope(item)==='kids-tidebreak')||(item.farmCompanion===true&&assetScope(item)==='farm-animal-companions'));
export const cleanName=name=>String(name).replace(/^(SK_|SM_|Steampunk_|Bandit_)/,'').replace(/_SD$/,'').replaceAll('_',' ');
export function matches(value,query){return query.toLocaleLowerCase().trim().split(/\s+/).every(word=>JSON.stringify(value).toLocaleLowerCase().includes(word));}
export const packInSection=(pack,section)=>(pack.sections||[pack.category]).includes(section);
export function matchesPack(pack,query,section){
  const members=(pack.searchItems||[]).filter(item=>!section||!item[2]||(section==='characters'?item[2]==='character':item[2]!=='character'));
  return matches([pack.name,pack.id,pack.categories],query)||members.some(item=>matches(item,query));
}
export function filterPackItems(items,{query='',category='',assembly='',scope='',assetType=''}={}){
  return items.filter(item=>(!scope||(scope==='character'?item.kind==='character':item.kind!=='character'))&&(!assetType||(item.assetType||'prefab')===assetType)&&(!category||item.category===category)&&(!assembly||item.usedIn?.some(use=>use.use===assembly))&&matches([item.name,item.category,item.catalogCategory,item.prefab,item.path,item.guid],query));
}
export function formatBytes(value){if(value==null||!Number.isFinite(value))return '—';const unit=value>0?Math.min(3,Math.floor(Math.log(value)/Math.log(1024))):0;return (value/1024**unit).toLocaleString(undefined,{maximumFractionDigits:unit?2:0})+' '+['B','KiB','MiB','GiB'][unit];}
export function sortPackItems(items,order='name'){
  const score=item=>order==='triangles'?item.tris??-1:order==='bytes'?item.sourceBytes??-1:order==='resolution'?Math.max(item.textureMetrics?.width||0,item.textureMetrics?.height||0):-1;
  return [...items].sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name));
}
export function candidateMotions(motions,variant,{query='',pack='',label='',unknown=false}={}){
  const humanoid=humanoidMotion(variant);
  return motions.filter(m=>m.role!=='character'&&!(m.provider==='bank'&&!m.clips?.length)&&(!pack||m.pack===pack)&&(!label||m.motion?.labels?.some(x=>x===label||x.startsWith(label+'/')))&&matches([m.name,m.path,m.motion?.searchTerms,m.clips],query)
    &&(humanoid?(m.rig==='Humanoid'||unknown&&m.rig==='unknown'):variant?m.path.startsWith(variant.model.path.split('/').slice(0,-1).join('/')+'/'):true));
}
export function rankMotions(motions,variant){
  if(!humanoidMotion(variant))return [...motions];
  const profile=variant.motionProfile||{},verified=new Set(variant.webVerification?.motions?.map(c=>c.motion)||[]);
  const score=m=>{
    const preferred=(profile.preferredPacks||[]).indexOf(m.pack);
    return (preferred<0?0:1000-preferred*100)-((profile.deprioritizedPacks||[]).includes(m.pack)?1000:0)+(verified.has(m.id)?30:0)+(/@(Idle|Walk|Run)01(?:_Forward)?\.fbx$/i.test(m.name)?40:0);
  };
  return [...motions].sort((a,b)=>score(b)-score(a)||a.name.localeCompare(b.name)||String(a.id).localeCompare(String(b.id)));
}
export function recommendedMotions(motions,variant){
  if(!humanoidMotion(variant))return [];
  const ranked=rankMotions(motions,variant);
  return ['Idle','Walk','Run'].flatMap(intent=>{
    const exact=new RegExp('@'+intent+'01(?:_Forward)?\\.fbx$','i');
    const neutral=new RegExp('(?:^|[@_\\W])'+intent+'(?:\\d+)?(?:[_.\\W]|$)','i');
    const motion=ranked.find(m=>exact.test(m.name))||ranked.find(m=>neutral.test(m.name)&&!/combat|weapon|wounded|crouch|jump|start|stop|transition/i.test(m.name));
    return motion?[{intent,motion}]:[];
  });
}
export function readState(url){
  const u=new URL(url),p=u.searchParams;
  const requested=p.get('scope'),game=p.get('game');
  const scope=libraryScopes.some(([id])=>id===requested)?requested:(Object.hasOwn(legacyScopes,game)?legacyScopes[game]:'all');
  return {scope,query:p.get('q')||'',group:(p.get('group')||'').replace(/^Kids Tidebreak · /,'AncientEgypt · '),motionQuery:p.get('motion')||'',motionPack:p.get('pack')||'',motionLabel:p.get('motionCategory')||'',variant:p.get('variant')||''};
}
export function filterEntities(entities,{scope='all',query='',group=''},category){
  return entities.filter(e=>!e.archivedRobot&&!e.hiddenFromRoster&&e.category===category&&inLibraryScope(e,scope)&&(!group||e.group===group)&&matches([e.name,e.group,e.contentPack||packLabel(e.group),e.aliases],query));
}
export function filterPacks(packs,{scope='all',query='',group=''},category){
  return packs.filter(pack=>packInSection(pack,category)&&inLibraryScope(pack,scope)&&(!group||pack.group===group)&&matchesPack(pack,query,category));
}
export function smokeMotions(motions,pack='Basic Motions'){
  return ['Idle','Walk','Run'].map(name=>({name,motion:motions.find(m=>m.rig==='Humanoid'&&m.pack===pack&&m.name===(pack==='Human Basic Motions'?`HumanF@${name}01${name==='Idle'?'':'_Forward'}.fbx`:`BasicMotions@${name}01.fbx`))}));
}
