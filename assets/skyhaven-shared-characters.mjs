import {publicPreview,unchartedMediaURL} from './skyhaven-uncharted-art.mjs?v=shared-roster';
import {preferredArtModel} from './skyhaven-production-art.mjs?v=shared-roster';
import {finalLabel} from './skyhaven-factory-finals.mjs';
import {reviewLabel} from './skyhaven-factory-reviews.mjs';

const groups = ['SteampunkTown','해군 일반 전투원','해적 일반 전투원'];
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
      name,pack:group,package:group,game:'skyhaven',kind:'character',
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
      group:person.skyhaven.group,game:'skyhaven',libraryScope:'skyhaven',origin:'Shared character preview',
      related:[],relatedCount:0,status:p.note,sharedPreview:true,
      cover:{url:unchartedMediaURL(person.artwork.fullbody||person.artwork.modeling)},
      aliases:[person.id,person.roleLabel,person.region],
      variants:[{id:p.candidate,name:[p.version,p.quality,p.candidate].join(' '),model,textures:[],
        rig:staticReview?'Static':'unknown',compatibility:{note:staticReview?'정적 검토 모델 · 손 최종 검수 중':'CharacterViewer 설치본 · 웹 미리보기'}}]};
  });
}

export function includeSteampunkInUncharted(roster,archive,entities){
  const originals=(archive.items||[]).filter(item=>item.pack==='SteampunkTown'&&item.unity?.models?.length);
  const characters=[...roster.characters];
  for(const item of originals){
    const {entity,variant,installed}=preferredArtModel(item,entities);
    const name=item.unchartedName||item.name;
    const source=item.original;
    const modelArt={url:source.url.replace(/^\//,''),sourceHash:source.sourceHash,mediaHash:source.mediaHash||source.sourceHash,
      status:item.approvalKind==='accepted'?'user-accepted':'delivered'};
    const files=variant?[{kind:'FBX',name:variant.model.name,sourceHash:variant.model.sourceHash,bytes:variant.model.size}]:[];
    const note=variant?(installed?'Skyhaven과 동일한 공개 모델입니다.':'Skyhaven 기존 공개 FBX입니다. RPG_Lab 설치 모델과 SHA가 다릅니다.'):'설치 프리팹 확인 · Factory 공개 모델 연결 대기';
    characters.push({id:'skyhaven-steampunk-'+item.identityId.toLowerCase().replaceAll('_','-'),
      name,role:'npc',roleLabel:item.role,region:'Steampunk Town',factionId:'',productionTrack:'full',
      skyhaven:{name:item.name,group:'SteampunkTown'},
      artwork:{modeling:modelArt},production:{identityId:item.identityId,version:entity?.productionVersion||item.version,
        quality:entity?.quality||'SQ',status:variant?(entity.factoryFinal?finalLabel(entity):entity.factoryReview?reviewLabel(entity):'기존 공개 모델'):'modeling-art-delivered',
        publicationKind:variant?'factory-preview':'unpublished',publicModelUrl:variant?.model.url||null,note,files,
        model:variant?.model,textures:variant?.textures||[]}});
  }
  if(!originals.length)return roster;
  return {...roster,characters,counts:{...roster.counts,characters:characters.length,
    modeling:roster.counts.modeling+originals.length,production:roster.counts.production+originals.length,
    publicModels:characters.filter(publicPreview).length}};
}
