export function farmEntities(payload){
  if(payload?.schemaVersion!==1||payload.scope!=='farm-animal-companions'||payload.collection!=='Farm Animal Companions'||payload.entities?.length!==29||payload.counts?.total!==29||payload.counts?.species!==18)throw Error('농장 동료29개 등록 확인 필요');
  const ids=new Set(),codes=new Set(),species=new Set();
  for(const e of payload.entities){
    if(!/^farm-pet-[a-z0-9-]+$/.test(e.sourceCharacterId)||e.id!=='companion:'+e.sourceCharacterId||ids.has(e.id)||codes.has(e.code)||e.productionKey!==`Companions/${e.sourceCharacterId}/V01/SQ`||e.category!=='companions'||e.libraryScope!==payload.scope||e.group!==payload.collection||'game'in e||e.productionVersion!=='V01'||e.artVersion!=='V01'||e.quality!=='SQ'||!e.farmCompanion||!e.reviewCandidate||e.factoryFinal||!e.artOnly||e.variants?.length!==0||e.reviewSummary?.stage!=='concept'||e.related?.length!==1)throw Error('농장 원화 정체성·공개 범위 확인 필요');
    ids.add(e.id);codes.add(e.code);species.add(e.species);
    const f=e.related[0];if(e.cover?.url!==f.url||!/^\d{2}[A-D]$/.test(e.code)||!f.dimensions?.every(v=>Number.isInteger(v)&&v>0)||!/^[a-f0-9]{64}$/.test(f.originalSourceHash)||!new RegExp(`^/artwork/farm-companions/media/${f.sourceHash}\\.png$`).test(f.url)||!/^[a-f0-9]{64}$/.test(f.sourceHash)||f.kind!=='image'||f.extension!=='png')throw Error('채택 단독 PNG 연결 확인 필요');
  }
  if(species.size!==18||!codes.has('19B'))throw Error('18종·19B 채택 목록 확인 필요');
  return payload.entities;
}
export async function loadFarmCompanions(){
  const response=await fetch('./data/farm-companions.json',{cache:'no-cache'});if(!response.ok)throw Error('농장 동료 목록 HTTP '+response.status);
  return farmEntities(await response.json());
}
