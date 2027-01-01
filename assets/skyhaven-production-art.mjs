import {artPackLabel} from './skyhaven-library-state.mjs?v=numbered-card-groups';
const packs=new Set(['Village','BanditCamp','HarborTown','FrontierGuild','Common','SteampunkTown','DynamicRobot']);
const frontierCostumeReview=new Set(['GuildPriest','Milo','Pavel','MysteryMage','Necromancer']);
const key=value=>String(value||'').replace(/[^a-z0-9]/gi,'').toLowerCase();
export function artMatchesEntity(item,entity){
  if(typeof entity==='string')return item.assetId===entity;
  if(item.assetId===entity.id)return true;
  return packs.has(item.pack)&&item.pack===entity.group&&item.identityId&&
    [entity.identityId,entity.name,...(entity.aliases||[])].some(value=>key(value)===key(item.identityId));
}
export function artModelLinks(item,entities){
  return entities.filter(entity=>!entity.artOnly&&(!entity.archivedRobot||entity.id===item.assetId)&&artMatchesEntity(item,entity))
    .sort((a,b)=>Number(!!b.factoryFinal)-Number(!!a.factoryFinal)||Number(!!b.factoryReview)-Number(!!a.factoryReview));
}
// Old robot variants refer to a former library location. Offer the registered final
// separately on a failed preview, without replacing the requested file or variant.
export function archivedRobotFinal(entities,id,variantId){
  const old=entities.find(e=>e.id===id);
  if(!old?.archivedRobot||old.factoryFinal||!old.variants.some(v=>v.id===variantId))return;
  const targets=entities.filter(e=>e.factoryFinal&&e.group===old.group&&e.name===variantId&&e.archivedRobot);
  if(targets.length===1)return targets[0];
}
export function preferredArtModel(item,entities){
  const models=artModelLinks(item,entities);
  for(const entity of models){
    const variant=entity.variants.find(v=>item.unity?.models?.some(file=>file.sourceHash===v.model.sourceHash));
    if(variant)return {entity,variant,installed:true};
  }
  const entity=models[0];
  return {entity,variant:entity?.variants[0],installed:false};
}
export function connectProductionArt(catalog,archive){
  // Keep historic detail URLs reachable while the live collection only shows departments.
  const retired=archive.legacyRobotArt||[];
  const entities=catalog.entities.map(e=>retired.some(i=>artMatchesEntity(i,e))?{...e,archivedRobot:true}:e);
  const seen=new Set();
  for(const item of archive.items||[]){
    if(!packs.has(item.pack)||!item.identityId)continue;
    const identity=item.pack+':'+item.identityId;
    const matches=entities.filter(entity=>artMatchesEntity(item,entity));
    const costumeReview=item.pack==='FrontierGuild'&&frontierCostumeReview.has(item.identityId);
    for(const entity of matches){
      // Add current project evidence without replacing the published model or its validation.
      if(item.pack==='DynamicRobot')entity.contentPack=artPackLabel(item);
      entity.unity=item.unity||entity.unity;
      if(costumeReview)entity.status='의상 검수 중 · '+(entity.status||'검토 모델');
      if(['Village','BanditCamp','HarborTown','FrontierGuild','SteampunkTown'].includes(item.pack)&&item.game==='skyhaven'&&(entity.factoryFinal||entity.factoryReview))entity.libraryScope='skyhaven';
    }
    if(item.pack==='SteampunkTown'&&matches.length>1){
      const {entity:primary}=preferredArtModel(item,matches);
      if(primary)for(const alternate of matches)if(alternate!==primary)alternate.hiddenFromRoster=true;
    }
    if(seen.has(identity))continue;
    seen.add(identity);
    if(matches.length)continue;
    entities.push({id:item.assetId,name:item.kind==='equipment'?item.identityId:item.name,
      identityId:item.identityId,group:item.pack,contentPack:artPackLabel(item),category:item.kind==='equipment'?'weapons':'characters',game:'skyhaven',libraryScope:'skyhaven',
      origin:'Production art',artOnly:true,kind:item.kind||'character',cover:item.preview,
      aliases:[item.name,item.nameKo,item.identityId,item.role,item.description,item.unity?.prefab?.name].filter(Boolean),
      variants:[],related:[],relatedCount:0,unity:item.unity,productionVariants:item.productionVariants,
      publishedModel:item.publishedModel,
      status:costumeReview?'의상 검수 중 · 공개 모델 연결 대기':item.publishedModel?'Live Office 공개 모델 · 외부 열람':'원화·제작 자료 등록 · 공개 모델 연결 대기'});
  }
  return {...catalog,entities};
}
