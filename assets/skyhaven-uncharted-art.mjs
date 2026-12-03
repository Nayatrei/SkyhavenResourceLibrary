export const UNCHARTED_API='/comfy/skyhaven/api/library/uncharted-art';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={'user-accepted':'사용자 채택','current-web-art':'현행 원화',candidate:'미선택 시안',delivered:'제작본 · 채택 미확인','retouch-unconfirmed':'리터치 · 채택 미확인'};
const modes={both:'함께 보기',cover:'Cover Art',bust:'Bust Mode'};
export function unchartedMediaURL(art,base=new URL('../',import.meta.url)){
  return art&&/^artwork\/uncharted\/media\/[a-f0-9]{64}\.(png|jpe?g|webp)$/.test(art.url)&&art.url.split('/').pop().split('.')[0]===art.sourceHash?new URL(art.url,base).href:'';
}
export function unchartedState(catalog,url){
  const params=new URL(url).searchParams;
  const choice=(key,rows)=>rows.some(row=>row.id===params.get(key))?params.get(key):'';
  return {leader:choice('ucLeader',catalog.protagonists),role:choice('ucRole',catalog.roles),faction:choice('ucFaction',catalog.factions),mode:Object.hasOwn(modes,params.get('ucView'))?params.get('ucView'):'both'};
}
export function filterUncharted(catalog,{query='',scope='all',leader='',role='',faction=''}={}){
  const words=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return catalog.characters.filter(person=>(scope==='all'||scope==='remake')&&(!leader||person.protagonistId===leader)&&(!role||person.role===role)&&(!faction||person.factionId===faction)&&words.every(word=>[person.name,person.nameEn,person.roleLabel,person.region,person.summary,catalog.factions.find(f=>f.id===person.factionId)?.name].join(' ').toLocaleLowerCase().includes(word)));
}
export function createUnchartedArt({host,fetchJSON,isActive,getURL=()=>location.href,replaceURL=url=>history.replaceState(null,'',url),navigate=hash=>{location.hash=hash;}}){
  let catalog,pending,dialog,version=0,query='',scope='all',state,trigger;
  function hide(){version++;dialog?.remove();dialog=null;}
  const figure=(person,mode,{large=false,eager=false}={})=>{
    const art=person.artwork[mode],url=unchartedMediaURL(art),title=mode==='cover'?'Cover Art':'Bust';
    const image=url?`<img src="${esc(url)}" alt="${esc(person.name)} · ${title}" width="${Number(art.width)}" height="${Number(art.height)}"${!large&&!eager?' loading="lazy"':''} decoding="async">`:`<span class="uc-art-missing">${title} 미등록</span>`;
    return `<figure data-art-mode="${mode}"><figcaption>${title}</figcaption>${url?(large?`<a class="character-art-image" href="${esc(url)}" target="_blank" rel="noopener">${image}</a>`:`<button type="button" class="uc-art-open" data-uc-open="${esc(person.id)}" data-uc-image="${mode}" aria-label="${esc(person.name)} ${title} 확대"><span class="character-art-image">${image}</span></button>`):`<span class="character-art-image">${image}</span>`}<p class="character-art-status">${url?esc(labels[art.status]||art.status):'추가 예정'}</p></figure>`;
  };
  function open(person){
    if(dialog?.open&&dialog.dataset.person===person.id)return;
    dialog?.remove();dialog=host.ownerDocument.createElement('dialog');dialog.className='character-art-dialog uc-art-dialog';dialog.dataset.person=person.id;dialog.setAttribute('aria-labelledby','uc-art-title');dialog.setAttribute('closedby','any');
    dialog.innerHTML=`<header><div><small>Uncharted Chronicle · ${esc(person.region)}</small><h2 id="uc-art-title">${esc(person.name)}</h2></div><form method="dialog"><button aria-label="원화 닫기" value="close">닫기 ×</button></form></header><div class="character-art-dialog-scroll"><p>${esc(person.roleLabel)}${person.nameStatus?' · '+esc(person.nameStatus):''}${person.shortName?' · '+esc(person.shortName):''}</p><div class="uc-art-pair">${figure(person,'cover',{large:true})}${figure(person,'bust',{large:true})}</div><p>${esc(person.summary)}</p><details><summary>원화 상태·SHA 확인</summary>${Object.entries(person.artwork).filter(([,art])=>art).map(([mode,art])=>`<p>${mode==='cover'?'Cover Art':'Bust'} · ${esc(labels[art.status])}<br><code>${esc(art.sourceHash)}</code></p>`).join('')}</details></div>`;
    dialog.addEventListener('close',()=>{if(!isActive())return;const url=new URL(getURL());url.hash='#characters/uncharted';replaceURL(url);trigger?.focus({preventScroll:true});});
    host.append(dialog);dialog.showModal();dialog.querySelector('button').focus();
  }
  function draw(focus){
    dialog?.remove();dialog=null;
    const rows=filterUncharted(catalog,{query,scope,...state});
    const select=(key,title,options,field)=>`<label class="catalog-field">${title}<select id="uc-${key}" data-uc-filter="${key}"><option value="">전체</option>${options.map(option=>{const count=catalog.characters.filter(person=>person[field]===option.id).length;return `<option value="${esc(option.id)}"${state[key]===option.id?' selected':''}>${esc(option.name)} · ${count}${!count?' · 추가 예정':''}</option>`;}).join('')}</select></label>`;
    host.innerHTML=`<div class="library-heading"><h1>Uncharted 원화</h1></div><section class="character-art-archive uncharted-art" data-view="${state.mode}"><p class="character-art-source-note">${catalog.counts.characters}명 · Cover Art ${catalog.counts.covers}장 · Bust ${catalog.counts.busts}장. 원화 상태와 게임 적용은 별도로 관리합니다.</p><search class="character-art-filters uc-art-filters" aria-label="Uncharted 인물 분류">${select('leader','주인공 선단',catalog.protagonists,'protagonistId')}${select('role','인물 분류',catalog.roles,'role')}${select('faction','세력',catalog.factions,'factionId')}</search><div class="character-art-filters" role="group" aria-label="원화 보기">${Object.entries(modes).map(([mode,label])=>`<button type="button" data-uc-mode="${mode}" aria-pressed="${state.mode===mode}">${label}</button>`).join('')}</div><p class="character-art-results" role="status">${rows.length}명${state.role==='npc'&&!rows.length?' · NPC 추가 예정':''}</p><div class="character-art-grid">${rows.map((person,index)=>`<article class="character-art-card" data-uc-character="${esc(person.id)}"><header class="character-art-copy"><small>${esc(person.region)} · ${esc(catalog.roles.find(role=>role.id===person.role)?.name)}</small><h2>${esc(person.name)}</h2><span>${esc(person.nameEn)}</span><span>${esc(person.roleLabel)}</span>${person.nameStatus?`<span>이름 상태: ${esc(person.nameStatus)}${person.shortName?' · '+esc(person.shortName):''}</span>`:''}</header><div class="uc-art-pair">${['cover','bust'].filter(mode=>state.mode==='both'||mode===state.mode).map(mode=>figure(person,mode,{eager:index===0})).join('')}</div></article>`).join('')||'<p class="empty">이 분류에 등록된 인물이 없습니다.</p>'}</div></section>`;
    if(focus)host.querySelector(focus)?.focus({preventScroll:true});
  }
  async function render({search='',scope:nextScope='all',selectedId='',refresh=false}={}){
    const current=++version;query=search;scope=nextScope;
    if(refresh){catalog=pending=null;}
    try{
      if(!catalog){host.innerHTML='<progress aria-label="Uncharted 원화 불러오는 중"></progress>';pending??=fetchJSON(UNCHARTED_API,{refresh});const result=await pending;if(current!==version||!isActive())return;catalog=result;pending=null;}
      if(current!==version||!isActive())return;
      state=unchartedState(catalog,getURL());
      const unchanged=host.querySelector('.uncharted-art')&&host.dataset.ucState===JSON.stringify([query,scope,state]);
      if(!unchanged){draw();host.dataset.ucState=JSON.stringify([query,scope,state]);}
      if(selectedId){const person=catalog.characters.find(row=>row.id===selectedId);if(person)open(person);}
      else if(dialog){dialog.remove();dialog=null;}
    }catch(error){if(current!==version||!isActive())return;pending=null;host.innerHTML='<h1>Uncharted 원화</h1><p role="alert">원화 목록을 읽지 못했습니다.</p><button type="button" data-uc-retry>다시 읽기</button>';}
  }
  const update=(key,value,focus)=>{const url=new URL(getURL()),parameter={leader:'ucLeader',role:'ucRole',faction:'ucFaction',mode:'ucView'}[key];if(value&&value!=='both')url.searchParams.set(parameter,value);else url.searchParams.delete(parameter);replaceURL(url);state=unchartedState(catalog,url);draw(focus);host.dataset.ucState=JSON.stringify([query,scope,state]);};
  host.addEventListener('change',event=>{if(isActive()&&event.target.matches('[data-uc-filter]'))update(event.target.dataset.ucFilter,event.target.value,'#'+event.target.id);});
  host.addEventListener('click',event=>{
    if(!isActive())return;
    const mode=event.target.closest('[data-uc-mode]'),image=event.target.closest('[data-uc-open]');
    if(mode)update('mode',mode.dataset.ucMode,`[data-uc-mode="${mode.dataset.ucMode}"]`);
    if(image){trigger=image;navigate('#characters/uncharted/'+encodeURIComponent(image.dataset.ucOpen));}
    if(event.target.closest('[data-uc-retry]'))void render({search:query,scope,refresh:true});
  });
  return {render,hide,search:value=>render({search:value,scope})};
}
