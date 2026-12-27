const actors=new Map([['uc-griffin-fair-wind',{name:'순풍',bones:36,signature:'welcome_captain'}],['uc-griffin-red-sail',{name:'붉은돛',bones:35,signature:'little_captain_salute'}]]);
export function griffinEntities(payload){
  if(payload?.schemaVersion!==1||payload.collection!=='UnchartedGriffins'||payload.entities?.length!==2||payload.counts?.total!==2||payload.counts?.motion!==2)throw Error('그리핀2종 등록 확인 필요');
  const ids=new Set();
  for(const e of payload.entities){
    const actor=actors.get(e.sourceCharacterId),v=e.variants?.[0],r=e.reviewSummary;
    if(!actor||ids.has(e.id)||e.id!=='companion:'+e.sourceCharacterId||e.name!==actor.name||e.productionKey!==`Companions/${e.sourceCharacterId}/V01/SQ`||e.category!=='companions'||e.game!=='uncharted'||e.libraryScope!=='uncharted'||e.productionVersion!=='V01'||e.quality!=='SQ'||e.artVersion!=='V05'||!e.griffinCompanion||e.mythicPet||!e.reviewCandidate||e.factoryFinal||e.artOnly)throw Error('그리핀 정체성·검토 범위 확인 필요');
    ids.add(e.id);
    if(e.variants.length!==1||v.id!==e.sourceCharacterId+':V01:SQ'||v.rig!=='Creature'||!v.reviewCandidate||v.compatibility?.candidate!==false||!/^[a-f0-9]{64}$/.test(v.model?.originalSourceHash)||r?.stage!=='motion-review'||r.bones!==actor.bones||r.states?.length!==46||new Set(r.states).size!==46||r.signatureClip!==actor.signature||!r.states.includes(actor.signature))throw Error('그리핀46동작·리그 연결 확인 필요');
    if(e.cover?.url!==e.related?.find(f=>f.kind==='image')?.url||e.related.filter(f=>f.kind==='texture').length!==4||e.related.filter(f=>f.kind==='video').length!==1)throw Error('채택 원화·PBR·영상 연결 확인 필요');
    for(const f of [...e.related,v.model])if(!/^[a-f0-9]{64}$/.test(f.sourceHash)||!new RegExp(`^/artwork/companions/media/${f.sourceHash}\\.(png|jpg|jpeg|glb|mp4)$`).test(f.url))throw Error('그리핀 공개 파일 경로 확인 필요');
  }
  return payload.entities;
}
export async function loadGriffinCompanions(){
  const response=await fetch('./data/griffin-companions.json',{cache:'no-cache'});
  if(!response.ok)throw Error('그리핀 목록 HTTP '+response.status);
  return griffinEntities(await response.json());
}
