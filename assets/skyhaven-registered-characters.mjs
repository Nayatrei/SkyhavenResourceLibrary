const origin='https://3d.genesisframeworks.com';

export function registeredCharacters(payload){
  if(payload?.schemaVersion!==1||!Array.isArray(payload.entities))throw Error('검토 후보 목록 형식을 확인해 주세요.');
  const seen=new Set();
  for(const entity of payload.entities){
    const actor=entity.sourceCharacterId;
    if(!/^dk4-(protagonist|companion)-\d+$/.test(actor)||entity.id!=='character:'+actor||entity.group!=='DK4RoyalCourtV2'||entity.category!=='characters'||entity.factoryFinal||seen.has(actor))throw Error('검토 후보 정체성이 중복되거나 올바르지 않습니다.');
    seen.add(actor);
    if(entity.variants?.length!==1||!entity.reviewCandidate||!entity.publication?.livePreview)throw Error('명시적으로 등록된 검토 후보가 필요합니다.');
    const variant=entity.variants[0];
    if(variant.rig!=='Static'||variant.model?.extension!=='glb'||variant.compatibility?.candidate!==false||variant.factoryFinal||variant.textures?.length||variant.images?.length||entity.cover?.url!==entity.related?.find(f=>f.kind==='image')?.url)throw Error('정적 GLB와 리깅 검수 상태를 구분해야 합니다.');
    for(const file of [variant.model,...entity.related]){
      const url=new URL(file.url),path=decodeURIComponent(url.pathname);
      const leaf=file.extension==='glb'?'model.glb':file.extension==='png'?'artwork.png':'';
      const expected='/api/skyhaven/review-files/DK4RoyalCourtV2/'+actor+'/'+file.sourceHash+'/'+leaf;
      if(!leaf||url.origin!==origin||url.username||url.password||url.search||url.hash||path!==expected||!/^[a-f0-9]{64}$/.test(file.sourceHash))throw Error('등록된 모델·원화 파일 경로만 연결할 수 있습니다.');
    }
  }
  return payload.entities;
}

export function reviewFileForLink(entity,href,base=globalThis.location?.href){
  if(!entity?.reviewCandidate)return;
  const target=new URL(href,base).href;
  return [...entity.related,...entity.variants.flatMap(v=>[v.model,...v.textures])].find(f=>new URL(f.url,base).href===target);
}
export async function registeredFileBlob(file,{fetcher=globalThis.fetch,signal}={}){
  const hash=Uint8Array.from(file.sourceHash.match(/../g),byte=>parseInt(byte,16));
  const response=await fetcher(file.url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',
    integrity:'sha256-'+btoa(String.fromCharCode(...hash)),
    signal:signal?AbortSignal.any([signal,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000)});
  if(!response.ok)throw Error('등록된 파일 다운로드 실패 · HTTP '+response.status);
  return response.blob();
}

export async function loadRegisteredCharacters({fetcher=globalThis.fetch}={}){
  try{
    const response=await fetcher(new URL('../data/registered-characters.json',import.meta.url),{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw Error('HTTP '+response.status);
    return {entities:registeredCharacters(await response.json()),error:null};
  }catch(error){return {entities:[],error:'검토 후보 목록 연결 확인 필요 · '+(['TimeoutError','AbortError'].includes(error.name)?'응답 시간 초과':error.message)};}
}

export function mergeCharacterSources(catalog,finals,registered,reviews=[]){
  const ids=new Set(registered.map(e=>e.id));
  const selected=new Set(registered.map(e=>e.group+'\0'+e.sourceCharacterId));
  const remainingFinals=finals.filter(e=>!selected.has(e.group+'\0'+e.name));
  const finalIds=new Set(remainingFinals.map(e=>e.id));
  const remainingReviews=reviews.filter(e=>!ids.has(e.id)&&!finalIds.has(e.id));
  const reviewIds=new Set(remainingReviews.map(e=>e.id));
  return {...catalog,entities:[...registered,...remainingFinals,...remainingReviews,...catalog.entities.filter(e=>!ids.has(e.id)&&!finalIds.has(e.id)&&!reviewIds.has(e.id))]};
}
