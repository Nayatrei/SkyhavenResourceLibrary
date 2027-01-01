import {contentPack,publicPreview,unchartedMediaURL} from './skyhaven-uncharted-art.mjs?v=numbered-shared-packs';
import {packLabel} from './skyhaven-library-state.mjs?v=numbered-packs';
import {artMatchesEntity,preferredArtModel} from './skyhaven-production-art.mjs?v=shared-roster';
import {finalLabel} from './skyhaven-factory-finals.mjs';
import {reviewLabel} from './skyhaven-factory-reviews.mjs';

const groups = ['SteampunkTown','해군 일반 전투원','해적 일반 전투원'];
const sharedLabel=person=>person.skyhaven.group==='SteampunkTown'?packLabel('SteampunkTown'):contentPack(person).name;
const skyhavenId = person=>'skyhaven:'+person.id;
const shared = roster=>roster.characters.filter(p=>groups.includes(p.skyhaven?.group) && publicPreview(p));
const imageStatus = art=>art?.status==='user-accepted'?'사용자 채택':art?.status==='review-art'?'검토용 원화':'제작 원화';

function galleryImage(art){
  return art&&{...art,path:art.url.split('/').at(-1),url:unchartedMediaURL(art),storage:'site',status:imageStatus(art)};
}

export function shareSkyhavenArt(archive,roster){
  if(!roster)return archive;
  const items=shared(roster).map(person=>{
    const {name,group}=person.skyhaven, art=person.artwork, orig=art.fullbody||art.modeling;
    const original=galleryImage(orig);
    return {id:skyhavenId(person),assetId:skyhavenId(person),identityId:person.id,
      name,pack:group,package:group,contentPack:sharedLabel(person),game:'skyhaven',kind:'character',
      width:orig.width,height:orig.height,status:imageStatus(orig),
      approvalKind:orig.status==='user-accepted'?'accepted':'curated',
      version:person.production.version,reason:person.production.note,role:person.roleLabel,
      original,preview:original,bust:galleryImage(art.bust),
      modelingArt:art.fullbody?galleryImage(art.modeling):null};
  });
  const packs={...archive.packs};
  for(const item of items) packs[item.pack]??={name:item.package};
  return {...archive,packs,items:[...(archive.items||[]),...items]};
}

export function sharedSkyhavenCards(roster){
  return shared(roster).map(person=>{
    const p=person.production,model=publicPreview(person);
    const staticReview=p.publicationKind==='production-preview';
    return {id:skyhavenId(person),identityId:person.id,name:person.skyhaven.name,category:'characters',
      group:person.skyhaven.group,contentPack:sharedLabel(person),game:'skyhaven',libraryScope:'skyhaven',origin:'Shared character preview',
      related:[],relatedCount:0,status:p.note,sharedPreview:true,
      cover:{url:unchartedMediaURL(person.artwork.fullbody||person.artwork.modeling)},
      aliases:[person.id,person.roleLabel,person.region],
      variants:[{id:p.candidate,name:[p.version,p.quality,p.candidate].join(' '),model,textures:[],
        rig:staticReview?'Static':'unknown',compatibility:{note:staticReview?'정적 검토 모델 · 손 최종 검수 중':'CharacterViewer 설치본 · 웹 미리보기'}}]};
  });
}

export function includeSkyhavenInUncharted(roster,archive,entities,{factoryLookupFailed=false}={}){
  const portraits=roster.realisticPortraits||{};
  const groups={SteampunkTown:['steampunk','Steampunk Town'],FrontierGuild:['frontier-guild','Frontier Guild'],HarborTown:['harbor-town','Harbor Town']};
  const originals=(archive.items||[]).filter(item=>Object.hasOwn(groups,item.pack)&&item.unity?.models?.length&&
    (item.pack==='SteampunkTown'||portraits[item.id]?.sourceArt===item.original.sourceHash));
  const characters=[...roster.characters];
  const factoryModels=entities.filter(entity=>entity.factoryFinal||entity.factoryReview);
  for(const item of originals){
    const held=entities.some(e=>e.status?.startsWith('의상 검수 중')&&artMatchesEntity(item,e));
    const {entity,variant,installed}=preferredArtModel(item,held?[]:factoryModels);
    const lookupUnavailable=!held&&!variant&&factoryLookupFailed;
    const [slug,region]=groups[item.pack];
    const portrait=portraits[item.id];
    const realistic=portrait?.sourceArt===item.original.sourceHash?portrait.art:null;
    const name=item.unchartedName||item.name;
    const source=item.original;
    const modelArt={url:source.url.replace(/^\//,''),sourceHash:source.sourceHash,mediaHash:source.mediaHash||source.sourceHash,
      width:item.width,height:item.height,status:item.approvalKind==='accepted'?'user-accepted':'delivered'};
    const files=variant?[{kind:variant.model.extension.toUpperCase(),name:variant.model.name,sourceHash:variant.model.sourceHash,bytes:variant.model.size}]:[];
    const note=variant?(installed?'Skyhaven과 동일한 공개 모델입니다.':'공개 모델과 RPG_Lab 설치 모델의 SHA가 다릅니다.'):held?'의상 검수 중 · 원화 공개':lookupUnavailable?'Factory 목록을 불러오지 못했습니다. 원화와 흉상은 열 수 있습니다.':'Factory 공개 모델 연결 대기';
    characters.push({id:'skyhaven-'+slug+'-'+item.identityId.toLowerCase().replaceAll('_','-'),
      name,role:'npc',roleLabel:item.role,region,factionId:'',productionTrack:'full',
      sharedFromPack:item.pack,skyhaven:{name:item.name,group:item.pack},
      artwork:{modeling:modelArt,...(realistic?{realisticBust:realistic}:{})},production:{identityId:item.identityId,version:entity?.productionVersion||item.version,
        quality:entity?.quality||'SQ',status:variant?(entity.factoryFinal?finalLabel(entity):reviewLabel(entity)):held?'의상 검수 중':'설치 프리팹 확인',
        factoryLookupFailed:lookupUnavailable,
        publicationKind:variant?'factory-preview':'unpublished',publicModelUrl:variant?.model.url||null,note,files,
        model:variant?.model,textures:variant?.textures||[]}});
  }
  if(!originals.length)return roster;
  return {...roster,characters,counts:{...roster.counts,characters:characters.length,
    modeling:roster.counts.modeling+originals.length,production:roster.counts.production+originals.length,
    publicModels:characters.filter(publicPreview).length,realisticBusts:characters.filter(p=>p.artwork.realisticBust).length}};
}
