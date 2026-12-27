export function farmEntities(payload){
  if(payload?.schemaVersion!==1||payload.scope!=='farm-animal-companions'||payload.collection!=='Farm Animal Companions'||payload.entities?.length!==29||payload.counts?.total!==29||payload.counts?.species!==18)throw Error('농장 동료29개 등록 확인 필요');
  const ids=new Set(),codes=new Set(),species=new Set();let statics=0;
  for(const e of payload.entities){
    if(!/^farm-pet-[a-z0-9-]+$/.test(e.sourceCharacterId)||e.id!=='companion:'+e.sourceCharacterId||ids.has(e.id)||codes.has(e.code)||e.productionKey!==`Companions/${e.sourceCharacterId}/V01/SQ`||e.category!=='companions'||e.libraryScope!==payload.scope||e.group!==payload.collection||'game'in e||e.productionVersion!=='V01'||e.artVersion!=='V01'||e.quality!=='SQ'||!e.farmCompanion||!e.reviewCandidate||e.factoryFinal)throw Error('농장 정체성·공개 범위 확인 필요');
    ids.add(e.id);codes.add(e.code);species.add(e.species);
    const f=e.related[0];if(e.cover?.url!==f.url||!/^\d{2}[A-D]$/.test(e.code)||!f.dimensions?.every(v=>Number.isInteger(v)&&v>0)||!/^[a-f0-9]{64}$/.test(f.originalSourceHash)||!new RegExp(`^/artwork/farm-companions/media/${f.sourceHash}\\.png$`).test(f.url)||!/^[a-f0-9]{64}$/.test(f.sourceHash)||f.kind!=='image'||f.extension!=='png')throw Error('채택 단독 PNG 연결 확인 필요');
    if(e.variants?.length){
      const v=e.variants[0],model=v.model,maps=e.related.slice(1);
      if(e.artOnly||e.variants.length!==1||e.reviewSummary?.stage!=='pbr'||e.reviewSummary.states?.length||v.rig!=='Static'||!v.reviewCandidate||e.related.length!==5||v.textures?.length!==4||maps.map(f=>f.role).sort().join(',')!=='BaseColor,Metallic,Normal,Roughness')throw Error('농장 정적 PBR 범위 확인 필요');
      for(const file of [model,...maps])if(!/^[a-f0-9]{64}$/.test(file?.sourceHash)||!new RegExp(`^/artwork/farm-companions/media/${file.sourceHash}\\.${file===model?'glb':'jpg'}$`).test(file.url))throw Error('농장 PBR 공개 파일 확인 필요');
      if(model.kind!=='model'||model.extension!=='glb'||!/^[a-f0-9]{64}$/.test(model.sourceModelHash)||maps.some(f=>f.kind!=='texture'||f.extension!=='jpg'||f.dimensions?.join(',')!=='4096,4096')||v.textures.some((f,i)=>f.url!==maps[i].url))throw Error('농장 4K 맵 연결 확인 필요');
      statics++;
    }else if(!e.artOnly||e.variants?.length!==0||e.reviewSummary?.stage!=='concept'||e.related.length!==1)throw Error('농장 원화 단계 확인 필요');
  }
  if(species.size!==18||!codes.has('19B'))throw Error('18종·19B 채택 목록 확인 필요');
  if(statics!==(payload.counts.staticPBR||0)||(payload.counts.artOnly??29)!==29-statics)throw Error('농장 단계별 등록 수 확인 필요');
  return payload.entities;
}
export async function loadFarmCompanions(){
  const response=await fetch('./data/farm-companions.json',{cache:'no-cache'});if(!response.ok)throw Error('농장 동료 목록 HTTP '+response.status);
  return farmEntities(await response.json());
}
