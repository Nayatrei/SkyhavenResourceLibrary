const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function companionEntities(payload){
  if(payload?.schemaVersion!==1||payload.entities?.length!==30)throw Error('신화 펫 30건 등록 확인 필요');
  const ids=new Set();let motion=0;
  for(const e of payload.entities){
    if(!/^companion:uc-pet-[a-z0-9-]+$/.test(e.id)||ids.has(e.id)||e.category!=='companions'||e.game!=='uncharted'||!e.reviewCandidate||e.factoryFinal||e.productionKey!==`Companions/${e.sourceCharacterId}/V01/SQ`)throw Error('펫 제작 키·검토 상태 확인 필요');
    ids.add(e.id);
    for(const f of [...e.related,...e.variants.map(v=>v.model)])if(!/^[a-f0-9]{64}$/.test(f.sourceHash)||!new RegExp(`^/artwork/companions/media/${f.sourceHash}\\.(png|jpg|jpeg|glb|mp4)$`).test(f.url))throw Error('펫 공개 미디어 경로 확인 필요');
    if(e.variants.length){motion++;if(e.artOnly||e.variants.length!==1||e.variants[0].rig!=='Creature'||e.reviewSummary.stage!=='motion-review')throw Error('동작 검토 상태 확인 필요');}
    else if(!e.artOnly||e.reviewSummary.stage!=='concept')throw Error('원화 단계 확인 필요');
  }
  if(motion!==payload.counts?.motion||payload.counts?.total!==30)throw Error('동작 검토 등록 수 확인 필요');
  return payload.entities;
}
export async function loadMythicCompanions(){
  const response=await fetch('./data/mythic-companions.json',{cache:'no-cache'});
  if(!response.ok)throw Error('신화 펫 목록 HTTP '+response.status);
  return companionEntities(await response.json());
}
export function companionReviewHTML(entity){
  const r=entity.reviewSummary,model=entity.variants[0]?.model,video=entity.related.find(f=>f.kind==='video');
  return `<section><h3>${esc(r.status)}${r.version?" · "+esc(r.version):""}</h3><p>${esc(entity.productionKey)}</p><p>${esc(r.bindReview||'채택 원화 단계')}</p><p>${esc(r.motionReview||'모델·동작 공개 전')}</p><p>${esc(r.observation)}</p><p>게임 적용·최종 승인과 별도로 관리하는 검토 공개입니다.</p>${model?`<p style="overflow-wrap:anywhere">선택 FBX SHA: ${esc(model.originalSourceHash)}</p><p style="overflow-wrap:anywhere">웹 GLB SHA: ${esc(model.sourceHash)}</p>`:''}${video?`<video controls preload="none" style="width:100%;max-height:600px" src="${esc(video.url)}"></video><p><a href="${esc(video.url)}" target="_blank" rel="noopener">검수 영상 열기</a></p>`:''}</section>`;
}
