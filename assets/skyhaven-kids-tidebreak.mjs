import {escapeHTML as esc} from './skyhaven-command.mjs';
export function kidsTidebreakEntities(payload){
  if(payload?.schemaVersion!==1||payload.scope!=='kids-tidebreak'||![22,32].includes(payload.entities?.length))throw Error('AncientEgypt 등록 수 확인 필요');
  const ids=new Set();
  for(const e of payload.entities){
    if(!/^kids-tidebreak:(KT-(IS|EG)-[A-Za-z0-9-]+|FS-(IS|PH)-0[1-5])$/.test(e.id)||e.id!==`kids-tidebreak:${e.sourceCharacterId}`||ids.has(e.id)||e.game!=='kids-tidebreak'||e.libraryScope!=='kids-tidebreak'||e.category!=='characters'||!e.kidsTidebreak||!e.reviewCandidate||e.factoryFinal||e.productionKey!==`KidsTidebreak/${e.sourceCharacterId}${e.sourceCharacterId.startsWith('FS-')?'/V01/SQ':''}`)throw Error('AncientEgypt 제작 키 확인 필요');
    ids.add(e.id);
    if(!e.stageReview?.length||e.artOnly!==!e.variants.length)throw Error('AncientEgypt 단계 연결 확인 필요');
    for(const f of [...e.related,...e.variants.map(v=>v.model),...e.stageReview.flatMap(s=>s.files)]){
      if(!/^[a-f0-9]{64}$/.test(f.sourceHash)||!new RegExp(`^/artwork/kids-tidebreak/media/${f.sourceHash}\\.(png|jpg|jpeg|glb|mp4)$`).test(f.url))throw Error('AncientEgypt 공개 파일 확인 필요');
    }
  }
  const expected=new Set([...Array.from({length:10},(_,i)=>`KT-IS-${String(i+1).padStart(2,'0')}`),...[1,2,3,8,9,10,11,12,13,14].map(i=>`KT-EG-${String(i).padStart(2,'0')}`),'KT-EG-CH-01','KT-EG-CH-01-Horse',...(payload.entities.length===32?['IS','PH'].flatMap(g=>Array.from({length:5},(_,i)=>`FS-${g}-0${i+1}`)):[])]);
  if(payload.entities.some(e=>!expected.has(e.sourceCharacterId))||expected.size!==ids.size)throw Error('AncientEgypt 승인 인물 누락 확인 필요');
  return payload.entities;
}
export async function loadKidsTidebreak(){
  const response=await fetch('./data/kids-tidebreak.json',{cache:'no-cache'});
  if(!response.ok)throw Error('AncientEgypt 목록 HTTP '+response.status);
  return kidsTidebreakEntities(await response.json());
}
export function kidsTidebreakReviewHTML(entity){
  return `<section><h3>제작 단계 · AncientEgypt</h3><p>${esc(entity.aliases.filter(Boolean).join(' · '))}</p><p>원화·형상·재질·동작의 현재 납품 단계입니다. 게임 적용·최종 승인과 구분합니다.</p>${entity.stageReview.map(stage=>`<article><h4>${esc(stage.label)}</h4>${stage.note?`<p>${esc(stage.note)}</p>`:''}${stage.steps?`<ol>${stage.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>`:''}${stage.variantId?`<button data-asset-variant="${esc(stage.variantId)}">이 단계 3D 재생 ↗</button>`:''}${stage.files.map(f=>`${f.kind==='video'?`<video controls playsinline preload="none" style="width:100%;max-height:600px" src="${esc(f.url)}"></video>`:''}<p><a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a></p><p style="overflow-wrap:anywhere">${f.sourceModelHash?'선택 GLB SHA: '+esc(f.sourceModelHash)+'<br>':''}공개 파일 SHA: ${esc(f.sourceHash)}</p>`).join('')}</article>`).join('')}</section>`;
}
