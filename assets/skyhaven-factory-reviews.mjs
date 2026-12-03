import {factoryOrigin} from './skyhaven-factory-finals.mjs';

export const factoryReviewCatalog=factoryOrigin+'/comfy/api/skyhaven/review-characters';
export const reviewLabel=entity=>(entity.validationScope==='ta-selected-static-review'?'정적 검토 공개':'검토 공개')+' · '+entity.productionVersion+' '+entity.quality;
const targets={
  BanditCamp:{version:'V02',names:new Set('Archer Assassin Axefighter Berserker Crossbowman Dualblade Macefighter Shieldbearer Spearfighter Swordsman'.split(' ').map(name=>'Bandit_'+name+'_SD'))},
  Village:{version:'V03',names:new Set('Aldric Bram Elara Finn Garrick Hazel Lyra Mara Rowan Selene Tobin Wren'.split(' '))},
};

// Only explicitly published review files for this exact 22-character intake.
export function reviewEntities(payload){
  if(payload?.schemaVersion!==1||!Array.isArray(payload.entities))throw Error('캐릭터 검토 목록 형식을 확인해 주세요.');
  const ids=new Set();
  return payload.entities.map(entity=>{
    const target=targets[entity.group];
    if(!target?.names.has(entity.name)||entity.productionVersion!==target.version||entity.quality!=='SQ'||
      entity.publicationKind!=='review'||entity.category!=='characters'||entity.factoryFinal||
      entity.id!==`${entity.group}-${entity.name}-${target.version}-SQ`||ids.has(entity.id)||entity.variants?.length!==1)
      throw Error('명시된 캐릭터·버전·품질의 검토 공개만 연결할 수 있습니다.');
    ids.add(entity.id);
    const file=f=>{
      const url=new URL(f.url,factoryOrigin);
      const sameOrigin=typeof Origin!=='undefined'?Origin.from(url).isSameOrigin(Origin.from(factoryOrigin)):url.origin!=='null'&&url.origin===factoryOrigin;
      const path=decodeURIComponent(url.pathname).replace(/^\/comfy(?=\/api\/)/,'');
      if(!sameOrigin||url.username||url.password||url.search||url.hash||
        !/^[a-f0-9]{64}$/.test(f.sourceHash)||!Number.isSafeInteger(f.size)||f.size<=0||
        !/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,159}$/.test(f.name)||!f.name.toLowerCase().endsWith('.'+f.extension)||
        path!==`/api/skyhaven/review-files/${entity.group}/${entity.name}/${f.sourceHash}/${f.name}`)
        throw Error('등록된 검토 모델·맵의 경로와 SHA가 필요합니다.');
      return {...f,url:url.href};
    };
    const variants=entity.variants.map(variant=>{
      if(!['fbx','glb'].includes(variant.model?.extension))throw Error('등록된 FBX 또는 GLB 검토 모델이 필요합니다.');
      const staticReview=entity.validationScope==='ta-selected-static-review';
      if(staticReview&&variant.rig!=='none')throw Error('정적 검토 공개의 리깅 범위를 확인해 주세요.');
      const model=file(variant.model);
      if(model.materialBindings)model.materialBindings=Object.fromEntries(Object.entries(model.materialBindings).map(([name,binding])=>
        [name,Object.fromEntries(Object.entries(binding).map(([key,value])=>[key,value?.url?file(value):value]))]));
      const textures=(variant.textures||[]).map(texture=>{
        if(!['png','jpg','jpeg','webp','tga'].includes(texture.extension))throw Error('등록된 검토 맵 형식이 아닙니다.');
        return file(texture);
      });
      return {...variant,model,textures,images:[],thumbnail:null,rig:staticReview?'Static':'unknown',factoryFinal:false,factoryReview:true,reviewCandidate:true,
        compatibility:{candidate:true,web:'unverified',unity:'unverified',note:reviewLabel(entity)+' · 최종 납품·리깅·Unity·사용자 채택 판정은 별도입니다.'}};
    });
    return {...entity,id:'factory:'+entity.id,origin:'3DFactory review',libraryScope:'remake',factoryFinal:false,factoryReview:true,reviewCandidate:true,
      status:reviewLabel(entity),variants,cover:null,related:[],aliases:entity.aliases||[]};
  });
}

export async function loadFactoryReviews({fetcher=globalThis.fetch,timeoutMs=8000}={}){
  try{
    const response=await fetcher(factoryReviewCatalog,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(timeoutMs)});
    if(!response.ok)throw Error('HTTP '+response.status);
    const payload=await response.json();
    return {entities:reviewEntities(payload),issues:payload.issues||[],error:null};
  }catch(error){return {entities:[],issues:[],error:'캐릭터팀 검토 공개 연결 확인 필요 · '+(['TimeoutError','AbortError'].includes(error.name)?'응답 시간 초과':error.message)};}
}
