import {companionReviewHTML} from './skyhaven-mythic-companions.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function farmEntities(payload){
  if(payload?.schemaVersion!==1||payload.scope!=='farm-animal-companions'||payload.collection!=='Farm Animal Companions'||payload.entities?.length!==29||payload.counts?.total!==29||payload.counts?.species!==18)throw Error('농장 동료29개 등록 확인 필요');
  const ids=new Set(),codes=new Set(),species=new Set();let statics=0,motions=0,clips=0;
  for(const e of payload.entities){
    if(!/^farm-pet-[a-z0-9-]+$/.test(e.sourceCharacterId)||e.id!=='companion:'+e.sourceCharacterId||ids.has(e.id)||codes.has(e.code)||e.productionKey!==`Companions/${e.sourceCharacterId}/V01/SQ`||e.category!=='companions'||e.libraryScope!==payload.scope||e.group!==payload.collection||'game'in e||e.productionVersion!=='V01'||e.artVersion!=='V01'||e.quality!=='SQ'||!e.farmCompanion||!e.reviewCandidate||e.factoryFinal)throw Error('농장 정체성·공개 범위 확인 필요');
    ids.add(e.id);codes.add(e.code);species.add(e.species);
    const f=e.related[0];if(e.cover?.url!==f.url||!/^\d{2}[A-D]$/.test(e.code)||!f.dimensions?.every(v=>Number.isInteger(v)&&v>0)||!/^[a-f0-9]{64}$/.test(f.originalSourceHash)||!new RegExp(`^/artwork/farm-companions/media/${f.sourceHash}\\.png$`).test(f.url)||!/^[a-f0-9]{64}$/.test(f.sourceHash)||f.kind!=='image'||f.extension!=='png')throw Error('채택 단독 PNG 연결 확인 필요');
    if(e.variants?.length){
      const v=e.variants.find(v=>v.rig==='Static'),motion=e.variants.find(v=>v.rig==='Creature'),maps=e.related.filter(f=>f.kind==='texture'),videos=e.related.filter(f=>f.kind==='video'),r=e.staticReviewSummary||e.reviewSummary;
      if(e.artOnly||!v||e.variants.length!==(motion?2:1)||r?.stage!=='pbr'||r.states?.length||!v.reviewCandidate||e.related.length!==(motion?6:5)||v.textures?.length!==4||maps.map(f=>f.role).sort().join(',')!=='BaseColor,Metallic,Normal,Roughness'||v.textures.some((f,i)=>f.url!==maps[i].url))throw Error('농장 정적 PBR 범위 확인 필요');
      for(const variant of e.variants)if(variant.model?.kind!=='model'||variant.model.extension!=='glb'||!/^[a-f0-9]{64}$/.test(variant.model.sourceModelHash))throw Error('농장 원본 GLB 연결 확인 필요');
      for(const file of [...e.variants.map(v=>v.model),...maps,...videos])if(!/^[a-f0-9]{64}$/.test(file?.sourceHash)||!new RegExp(`^/artwork/farm-companions/media/${file.sourceHash}\\.${file.kind==='model'?'glb':file.kind==='video'?'mp4':'jpg'}$`).test(file.url))throw Error('농장 공개 파일 확인 필요');
      if(maps.some(f=>f.extension!=='jpg'||f.dimensions?.join(',')!=='4096,4096'))throw Error('농장 4K 맵 연결 확인 필요');
      if(motion){
        const expected=['Walk','Run','Attack1','Attack2','Attack3',...(['01A','01B','02A','10A','10D','11A','11D','12A','16C','17B','17C'].includes(e.code)?['Fly']:[])],r=e.reviewSummary;
        if(!e.farmMotionReview||e.variants[0]!==motion||!motion.reviewCandidate||motion.compatibility?.candidate!==false||r?.stage!=='motion-review'||r.states?.join(',')!==expected.join(',')||r.clips?.map(c=>c.name).join(',')!==expected.join(',')||!r.observation||!r.reviewScope||!Number.isInteger(r.bones)||r.bones<1||videos.length!==1||videos[0].extension!=='mp4'||motion.textures?.some((f,i)=>f.url!==maps[i].url)||motion.textures?.length!==4)throw Error('농장 동작 검수 범위 확인 필요');
        motions++;clips+=expected.length;
      }else if(e.farmMotionReview||videos.length||e.reviewSummary.stage!=='pbr')throw Error('농장 정적 검수 상태 확인 필요');
      statics++;
    }else if(!e.artOnly||e.farmMotionReview||e.variants?.length!==0||e.reviewSummary?.stage!=='concept'||e.related.length!==1)throw Error('농장 원화 단계 확인 필요');
  }
  if(species.size!==18||!codes.has('19B'))throw Error('18종·19B 채택 목록 확인 필요');
  if(statics!==(payload.counts.staticPBR||0)||(payload.counts.artOnly??29)!==29-statics)throw Error('농장 단계별 등록 수 확인 필요');
  if(motions!==(payload.counts.motion||0)||clips!==(payload.counts.clips||0))throw Error('농장 동작 등록 수 확인 필요');
  return payload.entities;
}
export async function loadFarmCompanions(){
  const response=await fetch('./data/farm-companions.json',{cache:'no-cache'});if(!response.ok)throw Error('농장 동료 목록 HTTP '+response.status);
  return farmEntities(await response.json());
}

export function farmReviewHTML(entity,variant){
  if(variant?.rig==='Static'&&entity.staticReviewSummary)return companionReviewHTML({...entity,variants:[variant],reviewSummary:entity.staticReviewSummary,related:entity.related.filter(f=>f.kind!=='video')})+'<p>동작 검수 모델·비교 영상은 형태에서 동작 검수본을 선택해 확인하세요.</p>';
  const content=companionReviewHTML(entity),r=entity.reviewSummary;
  if(!entity.farmMotionReview)return content;
  return content+`<section><h3>검수 범위와 원화 대응</h3><p>${esc(r.reviewScope)}</p><p>미리보기는 반복 재생합니다. 아래 반복 여부는 제작 클립의 설정이며 게임 동작 승인을 뜻하지 않습니다.</p><ul>${r.clips.map(c=>`<li><strong>${esc(c.name)}</strong> · ${esc(c.intent)} · 원본 ${c.loop?'반복':'단발'} 클립</li>`).join('')}</ul></section>`;
}
