import {inLibraryScope,packLabel} from './skyhaven-library-state.mjs?v=numbered-packs';
import {artMatchesEntity,artModelLinks} from './skyhaven-production-art.mjs?v=shared-roster';
import {isWeapon,weaponTypes,weaponType,weaponTypeLabel} from './skyhaven-weapons.mjs';

// Ten team robot portraits kept the old DynamicRobot archive filter.
const artPackLabel=item=>item.contentPack||(item.id?.startsWith('RobotCompany:')?packLabel('RobotCompany'):packLabel(item.pack));
const artPackage=item=>artPackLabel(item)===item.pack?item.package:artPackLabel(item);
export const ART_API='/comfy/skyhaven/api/library/art-archive';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const media=(file,alt,hosted,original=false,slot=null)=>`<span class="character-art-image${slot?' character-art-crop':''}"><span class="character-art-placeholder" aria-hidden="true">◇</span><img ${hosted&&file.storage!=='site'?'data-live-src':'src'}="${esc(file.url)}" alt="${esc(alt)}" loading="${original?'eager':'lazy'}" ${original?'fetchpriority="high"':''} decoding="async"${slot?` style="position:absolute;width:200%;height:500%;max-width:none;object-fit:fill;left:-${(slot.column-1)*100}%;top:-${(slot.row-1)*100}%"`:''}></span>`;
const previewLabel=item=>item.previewKind==='model-capture'?'모델 캡처':'원화';
const href=(file,hosted)=>`${hosted&&file.storage!=='site'?'data-live-href':'href'}="${esc(file.url)}"`;
export function filterArt(catalog,{query='',pack='',scope='all',view='all',type=''}={}){
  const words=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return (catalog.items||[]).filter(item=>(view==='all'||(view==='weapons'?isWeapon(item):!isWeapon(item)))&&(!type||weaponType(item)===type)&&inLibraryScope(item,scope)&&(!pack||item.pack===pack)&&words.every(word=>[item.id,item.name,item.nameKo,artPackLabel(item),item.identityId,item.description,item.package,item.role,item.status,item.version,isWeapon(item)?weaponTypeLabel(item):''].join(' ').toLocaleLowerCase().includes(word)));
}
export function artCard(item,{hosted=false}={}){
  return `<article class="character-art-card" data-pack="${esc(item.pack)}"><button type="button" data-art-open="${esc(item.id)}" aria-label="${esc(item.name)} ${previewLabel(item)} 확대">${media(item.preview,item.name+' · '+item.package,hosted,false,item.slot)}<span class="character-art-copy"><small>${esc(artPackage(item))}</small><strong>${esc(item.kind==='equipment'?item.identityId:item.name)}</strong>${item.nameKo?`<span>${esc(item.nameKo)}</span>`:''}<span>${esc(item.role)}</span><span class="character-art-status" data-approval="${esc(item.approvalKind||'curated')}">${esc(item.status||'기존 비교 자료')}</span></span></button></article>`;
}
export function artComparison(caseData,{hosted=false}={}){
  const side=(key,title)=>`<figure>${media(caseData[key].preview,caseData.name+' '+title,hosted)}<figcaption>${title} · ${esc(caseData[key].version)}</figcaption></figure>`;
  return `<section class="character-art-comparison"><h3>${esc(caseData.caption)}</h3><div class="character-art-pair">${side('before','원본 원화')}${side('after','비교 결과')}</div><p>${esc(caseData.note)}</p>${caseData.prompt?`<details class="character-art-prompt"><summary>사용한 프롬프트</summary><pre>${esc(caseData.prompt.prompt)}</pre><button type="button" data-copy="${esc(caseData.prompt.prompt)}">프롬프트 복사</button>${caseData.prompt.model?`<small>${esc(caseData.prompt.model)}</small>`:''}</details>`:''}</section>`;
}
export function linkedArt(catalog,identity,{hosted=false}={}){
  const items=[...(catalog.items||[]),...(catalog.legacyRobotArt||[])].filter(item=>artMatchesEntity(item,identity));
  if(!items.length)return '';
  return `<section class="character-art-linked"><div class="character-art-section-title"><h3>Character Art Archive</h3><a href="#characters/art">원화 전체 보기 ↗</a></div><div class="character-art-grid">${items.map(item=>artCard(item,{hosted})).join('')}</div></section>`;
}
export function createCharacterArtArchive({host,fetchJSON,isActive,hosted=false,sourceOnline=()=>true,getEntities=()=>[],getURL=()=>location.href,replaceURL=url=>history.replaceState(null,'',url)}){
  let catalog,pending,version=0,loadVersion=0,query='',pack='',scope='all',view='characters',type='',dialog;
  const selectedArt=id=>[...(catalog?.items||[]),...(catalog?.legacyRobotArt||[])].find(item=>item.id===(catalog?.retiredArtIds?.[id]||id));
  const heading=()=>`<div class="library-heading"><h1>${view==='weapons'?'Weapons · 무기':'캐릭터 원화'}</h1></div>`;
  const sourceNote=()=>catalog?.mediaStorage==='site'?'<p class="character-art-source-note">원화 이미지는 사이트에 보관되어 원본 서비스 연결 없이 볼 수 있습니다.</p>':`<p class="character-art-source-note" data-source-message>${sourceOnline()?'':'원본 서버가 연결되면 이미지가 표시됩니다. 목록과 선정 상태는 계속 볼 수 있습니다.'}</p>`;
  async function load({refresh=false,signal}={}){
    if(refresh){catalog=null;pending=null;loadVersion++;}
    if(!catalog){
      const current=loadVersion;
      if(!pending)pending=fetchJSON(ART_API,{signal,refresh}).then(value=>{if(current===loadVersion)catalog=value;return value;}).finally(()=>{if(current===loadVersion)pending=null;});
      return pending;
    }
    return catalog;
  }
  function hide(){version++;if(dialog?.open)dialog.close();dialog?.remove();dialog=null;}
  function open(item){
    if(dialog?.open&&dialog.dataset.artId===item.id)return;
    dialog?.remove();dialog=host.ownerDocument.createElement('dialog');dialog.className='character-art-dialog';dialog.setAttribute('aria-labelledby','character-art-title');
    dialog.dataset.artId=item.id;
    const comparisons=(catalog.comparisons||[]).filter(caseData=>caseData.id===item.id);
    const models=artModelLinks(item,getEntities());
    const links=models.length?models.map(entity=>`<a href="#characters/${encodeURIComponent(entity.id)}">${esc(entity.factoryFinal?'최종 FBX':entity.factoryReview?'검토 모델':'기존 모델')} ${esc(entity.productionVersion||'')} ${esc(entity.quality||'')} ↗</a>`).join(''):view==='weapons'&&item.unity?'':item.assetId?`<a href="#characters/${encodeURIComponent(item.assetId)}">${item.unity||item.identityId?'제작 상태 보기':'3D 캐릭터 보기'} ↗</a>`:'<span>연결된 3D 모델 없음</span>';
    dialog.innerHTML=`<header><div><small>${esc(artPackage(item))}</small><h2 id="character-art-title">${esc(item.name)}</h2></div><button type="button" data-art-close aria-label="원화 미리보기 닫기">×</button></header><div class="character-art-dialog-scroll">${media(item.original,item.name+' '+(item.previewKind==='model-capture'?'모델 캡처':'선정 원화'),hosted,true)}<div class="character-art-inspector"><p>${esc(item.role)} · ${item.width} × ${item.height}</p><strong class="character-art-status" data-approval="${esc(item.approvalKind)}">${esc(item.status)}</strong><p>${esc(item.reason)}</p><small>버전: ${esc(item.version)} · 원화 선정과 3D·리그 검증은 별개입니다.</small>${sourceNote()}<div class="character-art-actions"><a ${href(item.original,hosted)} download="${esc(item.original.path.split('/').at(-1))}">원본 이미지 ↓</a>${item.assetId?`<a href="#characters/${encodeURIComponent(item.assetId)}">3D 캐릭터 보기 ↗</a>`:'<span>연결된 3D 모델 없음</span>'}</div></div>${comparisons.map(caseData=>artComparison(caseData,{hosted})).join('')}</div>`;
    const actions=dialog.querySelector('.character-art-actions');
    for(const old of [...actions.children].slice(1))old.remove();
    actions.insertAdjacentHTML('beforeend',links);
    const external=item.publishedModel;
    if(external?.externalOnly&&external.provider==='live-office'&&/^https:\/\/www\.genesisframeworks\.com\/uploads\/team\/models\/[a-z-]+-animated\.glb\?v=[a-f0-9]{12}$/.test(external.url)){
      if(/^https:\/\/www\.genesisframeworks\.com\/team\/[a-z-]+\.html$/.test(external.viewUrl))actions.insertAdjacentHTML('beforeend',`<a href="${esc(external.viewUrl)}" target="_blank" rel="noopener">Live Office 모델 열기 ↗</a>`);
      actions.insertAdjacentHTML('beforeend',`<a href="${esc(external.url)}" target="_blank" rel="noopener">공개 GLB 열기 ↗</a>`);
      dialog.querySelector('.character-art-inspector').insertAdjacentHTML('beforeend',`<details class="weapon-production"><summary>모델 버전·공개 SHA</summary><p>${esc(item.version)} · Live Office 애니메이션 GLB · ${esc(external.clips.join(' / '))}</p><code>${esc(external.sha256)}</code><p>기존 Live Office에서 모델을 확인합니다. Skyhaven 내부 3D 미리보기는 연결되지 않았습니다.</p></details>`);
    }
    if(item.modelCapture)dialog.querySelector('.character-art-inspector').insertAdjacentHTML('afterend',`<section><h3>현재 모델 캡처 · 3/4</h3>${media(item.modelCapture,item.name+' 실제 모델 캡처',hosted)}</section>`);
    if(item.slot)dialog.querySelector('.character-art-inspector').insertAdjacentHTML('afterbegin',`<p>${esc(item.identityId)} · ${esc(item.sheetId)} 시트 ${item.slot.row}행 ${item.slot.column===1?'왼쪽':'오른쪽'} · ${esc(item.description)}</p>`);
    for(const [title,file] of [['모델링 원화',item.modelingArt],['버스트',item.bust]]){
      if(file)dialog.querySelector('.character-art-inspector').insertAdjacentHTML('afterend',`<section><h3>${title}</h3>${media(file,item.name+' '+title,hosted)}<p>${esc(file.status)}</p><a ${href(file,hosted)} download>${title} 원본 ↓</a></section>`);
    }
    if(isWeapon(item)&&item.unity){
      dialog.querySelector('.character-art-inspector').insertAdjacentHTML('beforeend',`<details class="weapon-production"><summary>Prefab·제작 연결</summary><p>${esc(item.unity.prefab.name)}</p><p>Prefab GUID <code>${esc(item.unity.prefab.guid)}</code> <button type="button" data-copy="${esc(item.unity.prefab.guid)}">GUID 복사</button></p><p>Prefab SHA <code>${esc(item.unity.prefab.sourceHash)}</code></p>${item.unity.models.map(model=>`<p>${esc(model.name)}<br>GUID <code>${esc(model.guid)}</code><br>SHA <code>${esc(model.sourceHash)}</code></p>`).join('')}${item.productionVariants?.length?`<p>같은 디자인의 납품 옵션 ${item.productionVariants.length}개</p><ul>${item.productionVariants.map(v=>`<li>${esc(v.name)}<br><code>${esc(v.sourceHash)}</code></li>`).join('')}</ul>`:''}<p>공개 모델 등록 및 게임 실행 검증과는 별도입니다.</p></details>`);
    }
    dialog.querySelector('[data-art-close]').onclick=()=>{dialog.close();};
    dialog.addEventListener('close',()=>{const url=new URL(getURL()),hash=view==='weapons'?'#weapons':'#characters/art';if(isActive()&&url.hash!==hash){url.hash=hash;replaceURL(url);}});
    host.append(dialog);dialog.showModal();
  }
  async function render({search='',selectedId='',refresh=false,scope:nextScope=scope,view:nextView=view}={}){
    if(nextView==='weapons')nextScope='all';
    const current=++version,nextPack=new URL(getURL()).searchParams.get('artPack')||'';
    const nextType=weaponTypes.some(([id])=>id===new URL(getURL()).searchParams.get('weaponType'))?new URL(getURL()).searchParams.get('weaponType'):'';
    // Opening another art image keeps the roster DOM and its scroll position.
    if(catalog&&!refresh&&host.querySelector('.character-art-archive')&&search===query&&nextPack===pack&&nextScope===scope&&nextView===view&&nextType===type){
      const selected=selectedArt(selectedId);if(selected)open(selected);else if(dialog?.open)dialog.close();return;
    }
    query=search;pack=nextPack;scope=nextScope;view=nextView;
    type=nextType;
    host.innerHTML=`${heading()}<p role="status">원화 목록을 연결하고 있습니다…</p>`;
    try{
      await load({refresh});if(current!==version||!isActive())return;
      if(!catalog.available){host.insertAdjacentHTML('beforeend','<p>아직 연결된 Character Art Archive가 없습니다.</p>');return;}
      if(pack&&!filterArt(catalog,{pack,scope,view}).length)pack='';
      draw();
      const selected=selectedArt(selectedId);
      if(selected)open(selected);
    }catch(error){if(current===version&&isActive())host.innerHTML=`${heading()}<div class="empty"><p>원화 목록을 연결하지 못했습니다.</p><p>${esc(error.message)}</p><button type="button" data-art-retry>다시 연결</button></div>`;}
  }
  function draw(){
    dialog?.remove();dialog=null;
    const scoped=filterArt(catalog,{scope,view}),rows=filterArt(catalog,{query,pack,scope,view,type:view==='weapons'?type:''});
    const packs=Object.entries(catalog.packs).filter(([id])=>scoped.some(item=>item.pack===id));
    const namedPacks=packs.map(([id,group])=>{
      const labels=[...new Set(scoped.filter(item=>item.pack===id).map(artPackLabel))];
      return [id,labels.length===1&&labels[0]!==id?labels[0]:group.name];
    });
    const filter=packs.length?`<label class="catalog-field">컬렉션<select id="art-pack-choice"><option value="">전체 컬렉션</option>${namedPacks.map(([id,label])=>`<option value="${esc(id)}" ${id===pack?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`:'';
    const buttons=(values,current,attribute,all)=>`<button type="button" ${attribute}="" aria-pressed="${!current}">${all}</button>${values.map(([id,label,count])=>`<button type="button" ${attribute}="${esc(id)}" aria-pressed="${current===id}">${esc(label)}${count!=null?' · '+count:''}</button>`).join('')}`;
    const typeItems=filterArt(catalog,{scope,view,pack});
    const weaponFilters=view==='weapons'?`<search aria-label="무기 필터"><div class="character-art-filters weapon-types" role="group" aria-label="무기 유형">${buttons(weaponTypes.map(([id,label])=>[id,label,typeItems.filter(item=>weaponType(item)===id).length]).filter(([id,,count])=>count||id===type),type,'data-weapon-type','전체 무기')}</div><div class="character-art-filters weapon-pack-filters" role="group" aria-label="무기 컬렉션">${buttons(packs.map(([id,group])=>[id,group.name]),pack,'data-weapon-pack','모든 컬렉션')}</div></search>`:'';
    const cards=(pack==='DynamicRobot'?'<h2>RobotCompany · 부서별 로봇 10종</h2>':'')+`<div class="character-art-grid">${rows.map(item=>artCard(item,{hosted})).join('')||'<p class="empty">이 조건에 맞는 원화가 없습니다.</p>'}</div>`;
    host.innerHTML=`${heading()}<section class="character-art-archive">${weaponFilters}<div class="catalog-results">${view==='weapons'?'':filter}<p class="character-art-results" role="status">${rows.length}개 ${view==='weapons'?'무기':'원화'}</p></div>${sourceNote()}${cards}</section>`;
  }
  host.addEventListener('click',event=>{
    if(isActive()&&event.target.closest('[data-art-retry]'))void render({search:query,refresh:true});
    const choice=event.target.closest('[data-weapon-type],[data-weapon-pack]');
    if(!isActive()||!choice)return;
    const url=new URL(getURL());
    if(choice.hasAttribute('data-weapon-type')){type=choice.dataset.weaponType;if(type)url.searchParams.set('weaponType',type);else url.searchParams.delete('weaponType');}
    else{pack=choice.dataset.weaponPack;if(pack)url.searchParams.set('artPack',pack);else url.searchParams.delete('artPack');}
    replaceURL(url);draw();host.querySelector(choice.hasAttribute('data-weapon-type')?`[data-weapon-type="${type}"]`:`[data-weapon-pack="${pack}"]`)?.focus({preventScroll:true});
  });
  host.addEventListener('change',event=>{
    if(!isActive()||event.target.id!=='art-pack-choice')return;
    pack=event.target.value;
    const url=new URL(getURL());
    if(pack)url.searchParams.set('artPack',pack);else url.searchParams.delete('artPack');
    replaceURL(url);draw();host.querySelector('#art-pack-choice')?.focus({preventScroll:true});
  });
  return {load,render,hide,search(value){query=value;if(catalog&&isActive())draw();}};
}
