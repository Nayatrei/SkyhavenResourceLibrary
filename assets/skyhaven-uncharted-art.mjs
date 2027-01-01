import {packLabel} from './skyhaven-library-state.mjs?v=numbered-packs';
export const UNCHARTED_API='/comfy/skyhaven/api/library/uncharted-art';
export const DK4_API='/comfy/skyhaven/api/library/dk4-art';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={'user-accepted':'사용자 채택','current-web-art':'현행 원화',candidate:'미선택 시안',delivered:'제작본 · 채택 미확인','retouch-unconfirmed':'리터치 · 채택 미확인','review-art':'검토용 원화 · 사용자 채택 미확인'};
const modes={both:'함께 보기',cover:'Cover Art',bust:'Bust Mode',fullbody:'전신 원화',modeling:'모델링 원화',realisticBust:'실사 흉상','3d':'3D 모델'};
const characterPacks=[{id:'pack-91',name:'91.Uncharted'},{id:'pack-92',name:'92.Military Pack'},
  {id:'pack-93',name:'93.Pirate Pack'},{id:'pack-94',name:'94.Elvish'},{id:'pack-95',name:'95.Dwarf'}];
// Preserve the naval faction of each portrait, even when it belongs to the elf or dwarf series.
export function contentPack(person){
  if(person.sharedFromPack)return {name:packLabel(person.sharedFromPack)};
  if(person.id==='uc-troop-amazon-elf-deck-sailor'||person.id==='uc-troop-amazon-elf-marine')return characterPacks[3];
  if(person.id==='uc-troop-castile-gold-dwarf-boarder')return characterPacks[4];
  return characterPacks[person.role==='pirate'?2:person.role==='navy'?1:0];
}
const units=[...characterPacks,{id:'line-troop',name:'무명 일반 전투원'},{id:'navy-troop',name:'해군 일반 전투원'},
  {id:'pirate-troop',name:'해적 일반 전투원'},{id:'steampunk-town',name:'Steampunk Town'},
  {id:'frontier-guild',name:'Frontier Guild'},{id:'harbor-town',name:'Harbor Town'}];
const unitPacks={'steampunk-town':'SteampunkTown','frontier-guild':'FrontierGuild','harbor-town':'HarborTown'};
const searchGroups={
  steampunk:'steampunk-town','steampunk town':'steampunk-town','스팀펑크':'steampunk-town',
  kumana:'kumana','쿠마나':'kumana',
  'frontier guild':'frontier-guild','길드':'frontier-guild',
  'harbor town':'harbor-town','항구':'harbor-town',
};
const matchesUnit=(person,unit)=>!unit||person.unitGrade===unit||contentPack(person).id===unit||
  (Object.hasOwn(unitPacks,unit)?person.skyhaven?.group===unitPacks[unit]:
    person.unitGrade==='line-troop'&&unit===person.role+'-troop');
const tracks={'art-only':'원화 전용',full:'Full Pipeline'};
function modesForTrack(catalog,track){
  if(track!=='art-only')return Object.fromEntries(Object.entries(modes).filter(([key])=>
    key!=='realisticBust'||catalog.characters.some(person=>person.artwork.realisticBust)));
  const art=catalog.characters.filter(p=>p.productionTrack===track);
  return Object.fromEntries(Object.entries(modes).filter(([key])=>key==='both'||
    (['cover','bust','fullbody'].includes(key)&&art.some(person=>person.artwork[key]))));
}
const productionLabels={'modeling-art-delivered':'모델링 원화 납품 · 게임 모델 제작 대기','art-approved-awaiting-modeling':'전신·버스트 승인 · 모델 제작 대기','static-model-delivered':'정적 모델 납품','rig-for-review':'리깅 검토본','UV-and-rig-review':'UV·리깅 검토본'};
export function unityPreview(person){
  return person.production?.publicationKind==='unity-preview'?publicPreview(person):null;
}

export function publicPreview(person){
  const p=person.production,m=p?.webModel;
  if(p?.publicationKind==='factory-preview'){
    return p.model?.url===p.publicModelUrl&&p.model?.sourceHash&&
      /^https:\/\/3d\.genesisframeworks\.com\/(?:comfy\/)?api\/skyhaven\/(?:files|review-files)\//.test(p.model.url)?p.model:null;
  }
  if(!['unity-preview','production-preview'].includes(p?.publicationKind)||!m||m.art!==person.artwork.modeling?.sourceHash||
      !/^[a-z0-9-]+$/.test(person.id)||!/^[a-f0-9]{64}$/.test(m.sha256))return null;
  const url=`https://comfy.genesisframeworks.com/comfy/skyhaven/files/Library/Characters/UC-${person.id}/Web/${m.sha256}.glb`;
  if(p.publicModelUrl!==url)return null;
  return {url,extension:'glb',sourceHash:m.sha256,size:m.bytes,name:person.id+'.glb',path:person.id+'.glb'};
}

export function unityCards(catalog){
  return catalog.characters.filter(publicPreview).map(person=>({
    id:'uncharted/'+person.id,name:person.name,category:'characters',group:person.skyhaven?.group||'Uncharted Chronicle',
    game:'uncharted',unchartedId:person.id,previewLabel:previewLabel(person),variants:[],aliases:[person.id,person.nameEn,person.roleLabel,person.region],contentPack:contentPack(person).name,
    cover:{url:unchartedMediaURL(person.artwork.fullbody||person.artwork.modeling)}
  }));
}

function previewLabel(person){
  const kind=person.production?.publicationKind;
  return kind==='production-preview'?'3D · 정적 검토':kind==='factory-preview'?'3D · Factory 모델':'Unity · 3D';
}

export function productionHTML(person,{expanded=false}={}){
  const p=person.production;if(!p)return '';
  const file=publicPreview(person);
  const action=file?'3D 모델 · 원화 보기':'제작 정보·원화 확대';
  const records=expanded?`<p>${esc(p.note)}</p><details><summary>제작 파일·SHA 확인</summary>${file?`<p>공개 ${file.extension.toUpperCase()} <code>${esc(file.sourceHash)}</code></p>${p.publicationKind==='unity-preview'?`<p>${esc(p.webModel.sourceProject||'Unity')} FBX <code>${esc(p.webModel.sourceHash)}</code></p>`:''}`:''}${p.files.map(f=>`<p>${esc(f.kind)} · ${esc(f.name)}${Number.isSafeInteger(f.bytes)?' · '+f.bytes.toLocaleString('ko-KR')+' bytes':''}<br><code>${esc(f.sourceHash)}</code></p>`).join('')}</details>`:
    `<button type="button" data-uc-open="${esc(person.id)}">${action}</button>`;
  return `<section class="uc-production"><h3>${file?previewLabel(person)+(p.publicationKind==='unity-preview'?' 공개':''):p.factoryLookupFailed?'모델 연결 상태 확인 불가':'공개 3D 연결 대기'}</h3><p>${esc(p.version)} / ${esc(p.quality)} · ${p.candidate?esc(p.candidate)+' · ':''}${p.publicationKind==='unity-preview'?'이전 제작 기록 · ':''}${esc(productionLabels[p.status]||p.status)}</p>${records}</section>`;
}

function showPreview(host,person,signal){
  const file=publicPreview(person);
  const folder={id:person.id,name:person.name,files:[file,...(person.production.textures||[])]};
  async function load(){
    const attempt=new AbortController();
    const cancel=()=>{clearTimeout(timer);attempt.abort();};
    signal.addEventListener('abort',cancel,{once:true});
    host.innerHTML='<div role="status">3D 불러오는 중…</div>';
    const stage=host.firstElementChild;
    function retry(){
      signal.removeEventListener('abort',cancel);
      cancel();
      if(signal.aborted)return;
      host.innerHTML='<p role="status">3D 모델을 불러오지 못했습니다. 아래 원화는 계속 볼 수 있습니다.</p><button class="button ghost" type="button">3D 다시 열기</button>';
      host.querySelector('button').onclick=load;
    }
    const timer=setTimeout(retry,30000);
    try{
      const {createViewer}=await import('./skyhaven-viewer.mjs?v=fbx-root-sentinel');
      if(attempt.signal.aborted)return;
      await createViewer({host:stage,file,folder,folders:[folder],signal:attempt.signal});
      if(stage.dataset.viewerReady==='error'&&!attempt.signal.aborted)retry();
    }catch{
      if(!attempt.signal.aborted)retry();
    }finally{clearTimeout(timer);}
  }
  void load();
}
const grades={A:'우선 검토',B:'차별화 후 검토',C:'재사용 보류'};
const PAGE_SIZE=36;
export function unchartedMediaURL(art,base=new URL('../',import.meta.url)){
  return art&&/^artwork\/(?:(?:uncharted|dk4)\/)?media\/[a-f0-9]{64}\.(png|jpe?g|webp)$/.test(art.url)&&/^[a-f0-9]{64}$/.test(art.sourceHash)&&art.url.split('/').pop().split('.')[0]===(art.mediaHash||art.sourceHash)?new URL(art.url,base).href:'';
}
export function unchartedState(catalog,url,prefix='uc'){
  const params=new URL(url).searchParams;
  const roleOptions=prefix==='uc'?rosterRoles(catalog):catalog.roles;
  const choice=(key,rows)=>rows.some(row=>row.id===params.get(prefix+key))?params.get(prefix+key):'';
  const track=prefix==='uc'&&Object.hasOwn(tracks,params.get('ucTrack'))?params.get('ucTrack'):'';
  const requested=params.get(prefix+'View');
  const mode=(prefix==='uc'||['both','cover','bust'].includes(requested))&&Object.hasOwn(modesForTrack(catalog,track),requested)?requested:'both';
  if(prefix==='uc'&&choice('Role',roleOptions)==='story')return {role:'story',leader:'',faction:'',track:'',mode:'both',grade:'',page:Math.max(1,Math.min(999,Number.parseInt(params.get('ucPage'),10)||1))};
  return {leader:choice('Leader',catalog.protagonists),role:choice('Role',roleOptions),faction:choice('Faction',catalog.factions),
    track,mode,...(prefix==='uc'&&choice('Unit',units)?{unit:choice('Unit',units)}:{}),grade:Object.hasOwn(grades,params.get(prefix+'Grade'))?params.get(prefix+'Grade'):'',page:Math.max(1,Math.min(999,Number.parseInt(params.get(prefix+'Page'),10)||1))};
}
function fleetMembership(catalog,person){
  return catalog.protagonists.find(fleet=>fleet.memberIds?.includes(person.id));
}
export function rosterRole(catalog,person){
  const fleet=fleetMembership(catalog,person);
  if(fleet&&fleet.memberIds[0]===fleet.id)return person.id===fleet.id?'protagonist':'companion';
  return person.role;
}
export function inRole(catalog,person,role){return rosterRole(catalog,person)===role;}
export function inFleet(catalog,person,id){
  const fleet=catalog.protagonists.find(row=>row.id===id);
  return fleet?.memberIds?[...fleet.memberIds,...(fleet.relatedIds||[])].includes(person.id):person.protagonistId===id;
}
export function fleetRoster(catalog,id,visible){
  const fleet=catalog.protagonists.find(row=>row.id===id);
  if(!fleet?.memberIds)return '';
  const people=new Map(catalog.characters.map(person=>[person.id,person]));
  const present=ids=>ids.filter(key=>people.has(key)&&(!visible||visible.has(key)));
  const members=present(fleet.memberIds),related=present(fleet.relatedIds||[]);
  const list=ids=>ids.map(key=>{const person=people.get(key);return `<li><button type="button" data-uc-open="${esc(key)}">${esc(displayName(catalog,person))}</button> · ${esc(person.roleLabel)}</li>`;}).join('');
  return `<section class="uc-production uc-fleet-roster" aria-label="선단 명단"><h2>${esc(fleet.name)}</h2>${fleet.memberIds.length?`<h3>대표·출항 인원 ${fleet.memberIds.length}명${members.length!==fleet.memberIds.length?` · 현재 조건 ${members.length}명`:''}</h3>`:''}${members.length?`<ul>${list(members)}</ul>`:''}${related.length?`<h3>관련 NPC · 출항 인원과 별도</h3><ul>${list(related)}</ul>`:''}${fleet.worldCharacters?.length?`<p>육상 인물: ${fleet.worldCharacters.map(esc).join(' · ')} · 출항 인원과 별도</p>`:''}<a href="${esc(catalog.rosterDirectory?.fleetUrls?.[id]||fleet.archiveUrl)}" target="_blank" rel="noopener">공식 게임 소개 ↗</a></section>`;
}
const storyRole={id:'story',name:'열전 인물'};
const rosterRoles=catalog=>catalog.rosterDirectory?.storyGuests?.length?[...catalog.roles,storyRole]:catalog.roles;
const directoryNames=(catalog,person)=>catalog.rosterDirectory?.names?.[person.id];
const displayName=(catalog,person)=>directoryNames(catalog,person)?.name||person.name;
const storyPeople=catalog=>(catalog.rosterDirectory?.storyGuests||[]).map(row=>({
  id:row.id,name:row.name,region:row.region,role:'story',roleLabel:row.role,artwork:row.art?{cover:row.art}:{},
}));
const rosterCollator=new Intl.Collator('ko',{numeric:true,sensitivity:'base'});
const searchText=value=>String(value??'').normalize('NFKC').toLocaleLowerCase().replace(/[’‘']/g,'').replace(/[.‐‑–—_/-]/g,' ').trim();
export function filterUncharted(catalog,{query='',scope='all',leader='',role='',faction='',grade='',track='',mode='both',unit=''}={}){
  const words=searchText(query).split(/\s+/).filter(Boolean);
  const project=catalog.projectId||'uncharted';
  const phrase=words.join(' ');
  const searchGroup=project==='uncharted'&&role!=='story'&&Object.hasOwn(searchGroups,phrase)?searchGroups[phrase]:'';
  const matchesSearch=person=>{
    if(searchGroup==='kumana'){
      if((leader||role==='protagonist'||role==='companion')&&fleetMembership(catalog,person)?.sourceId==='seraphis-mile')return true;
      return matchesUnit(person,'steampunk-town')&&(person.factionId==='kumana'||
        person.production?.identityId?.startsWith('Steampunk_Kumana_'));
    }
    if(searchGroup)return matchesUnit(person,searchGroup);
    if(!words.length)return true;
    const fleet=fleetMembership(catalog,person);
    const roleName=catalog.roles.find(r=>r.id===rosterRole(catalog,person))?.name;
    const text=searchText([project==='dk4'?'21.DK4':person.role==='story'?'':contentPack(person).name,displayName(catalog,person),person.name,person.nameEn,...(directoryNames(catalog,person)?.aliases||[]),person.shortName,person.sourceName,person.sourceId,person.id,person.actorIndex,person.roleLabel,roleName,person.region,person.summary,person.production?.identityId,person.production?.version,person.production?.quality,fleet?.name,catalog.factions.find(f=>f.id===person.factionId)?.name].join(' '));
    return words.every(word=>text.includes(word));
  };
  const people=project==='uncharted'&&role==='story'?storyPeople(catalog):catalog.characters;
  const rows=people.filter(person=>matchesUnit(person,unit)&&(mode!=='fullbody'||!!person.artwork.fullbody)&&(!track||person.productionTrack===track)&&(mode!=='3d'||publicPreview(person))&&(mode!=='modeling'||!!person.artwork.modeling)&&(mode!=='realisticBust'||!!person.artwork.realisticBust)&&(mode!=='cover'||project!=='uncharted'||!!person.artwork.cover)&&(mode!=='bust'||project!=='uncharted'||!!person.artwork.bust)&&(scope==='all'||scope===project||scope==='remake'&&!catalog.projectId)&&(!leader||inFleet(catalog,person,leader))&&(!role||inRole(catalog,person,role))&&(!faction||(person.factionId||'unassigned')===faction)&&(!grade||person.reuseReview?.grade===grade)&&matchesSearch(person));
  if(project!=='uncharted')return rows;
  if(leader||role==='protagonist'||role==='companion'){
    const fleets=leader?catalog.protagonists.filter(fleet=>fleet.id===leader):catalog.protagonists;
    const order=new Map(fleets.flatMap(fleet=>[...(fleet.memberIds||[]),...(fleet.relatedIds||[])]).map((id,index)=>[id,index]));
    return rows.sort((a,b)=>(order.get(a.id)??order.size)-(order.get(b.id)??order.size));
  }
  if(role==='npc'||role==='story')return rows.sort((a,b)=>rosterCollator.compare(a.region,b.region)||rosterCollator.compare(a.name,b.name)||rosterCollator.compare(a.id,b.id));
  return rows;
}
export function createUnchartedArt({host,fetchJSON,isActive,project='uncharted',getURL=()=>location.href,replaceURL=url=>history.replaceState(null,'',url),navigate=hash=>{location.hash=hash;}}){
  const dk=project==='dk4',title=dk?'DK 원화':'Uncharted 원화 · 3D',prefix=dk?'dk':'uc',route='#characters/'+project,api=dk?DK4_API:UNCHARTED_API;
  const dkModes={both:'함께 보기',cover:'전신',bust:'초상'};
  let catalog,pending,dialog,version=0,query='',scope='all',state,trigger;
  let preview;
  function removeDialog(){preview?.abort();preview=null;dialog?.remove();dialog=null;}
  function hide(){version++;removeDialog();}
  function trackBadge(person){
    if(dk||!Object.hasOwn(tracks,person.productionTrack))return '';
    return `<span class="uc-track-badge" data-track="${person.productionTrack}">${tracks[person.productionTrack]}</span>`;
  }
  function trackFilters(){
    if(dk||state.role==='story'||!catalog.characters.some(p=>p.productionTrack))return '';
    const matches=filterUncharted(catalog,{query,scope,...state,track:'',mode:'both'});
    const buttons=Object.entries({'':'전체',...tracks}).map(([key,label])=>{
      const count=key?matches.filter(p=>p.productionTrack===key).length:matches.length;
      return `<button type="button" data-uc-track="${key}" aria-pressed="${state.track===key}">${label} <b>${count}</b></button>`;
    }).join('');
    const full=matches.filter(p=>p.productionTrack==='full');
    const published=full.filter(publicPreview).length;
    const note=state.track==='art-only'?'현재 원화만 등록한 인물입니다. 모델링과 리깅은 포함되지 않습니다.':
      state.track==='full'?`<span>모델링 원화 → 3D 제작 → 리깅 → Unity 적용</span> <span>3D 공개 ${published}명, 미공개 ${full.length-published}명</span>`:'';
    return `<div class="uc-tracks" role="group" aria-label="제작 범위">${buttons}</div>${note?`<p class="uc-track-note">${note}</p>`:''}`;
  }
  const roleName=role=>rosterRoles(catalog).find(item=>item.id===role)?.name||role;
  const displayRole=person=>{
    const role=rosterRole(catalog,person);
    return !dk&&role==='protagonist'&&person.role!==role?'세력 대표':roleName(role);
  };
  const badge=person=>person.reuseReview?`<span class="uc-review-badge" data-grade="${person.reuseReview.grade}">${person.reuseReview.grade} · ${esc(grades[person.reuseReview.grade])} · Actor ${Number(person.reuseReview.actorIndex)}</span>`:'';
  const figure=(person,mode,{large=false,eager=false,art=person.artwork[mode],label}={})=>{
    const name=displayName(catalog,person);
    const realisticCaption=art?.origin==='sprite-web'?'실사 흉상 · Sprite 웹 납품':'RPG_Lab 실사 흉상';
    const url=unchartedMediaURL(art),caption=label||(person.role==='story'?'기존 Skyhaven 원화':mode==='fullbody'?'전신 원화':mode==='modeling'?'모델링 원화':mode==='realisticBust'?realisticCaption:dk?(mode==='cover'?'전신':'초상'):(mode==='cover'?'Cover Art':'Bust'));
    const image=url?`<img src="${esc(url)}" alt="${esc(name)} · ${esc(caption)}" width="${Number(art.width)}" height="${Number(art.height)}"${!large&&!eager?' loading="lazy"':''} decoding="async">`:`<span class="uc-art-missing">${esc(caption)} 미등록</span>`;
    return `<figure data-art-mode="${mode}"><figcaption>${esc(caption)}</figcaption>${url?(large?`<a class="character-art-image" href="${esc(url)}" target="_blank" rel="noopener">${image}</a>${mode==='realisticBust'?`<a href="${esc(url)}" download>실사 흉상 원본 ↓</a>`:''}`:`<button type="button" class="uc-art-open" data-uc-open="${esc(person.id)}" data-uc-image="${mode}" aria-label="${esc(name)} ${esc(caption)} 확대"><span class="character-art-image">${image}</span></button>`):`<span class="character-art-image">${image}</span>`}<p class="character-art-status">${url?esc(labels[art.status]||art.status):'추가 예정'}</p></figure>`;
  };
  const visibleModes=person=>['cover','fullbody','bust','modeling','realisticBust'].filter(mode=>(state.mode==='both'||mode===state.mode||state.mode==='3d'&&mode==='modeling')&&person.artwork[mode]);
  function open(person){
    if(dialog?.open&&dialog.dataset.person===person.id)return;
    removeDialog();dialog=host.ownerDocument.createElement('dialog');dialog.className='character-art-dialog uc-art-dialog'+(dk?' dk4-art':'');dialog.dataset.person=person.id;dialog.setAttribute('aria-labelledby',prefix+'-art-title');dialog.setAttribute('closedby','any');
    const review=person.reuseReview,file=publicPreview(person),names=directoryNames(catalog,person);
    dialog.innerHTML=`<header><div><small>${esc(catalog.project)} · ${person.role==='story'?'':esc(dk?'21.DK4':contentPack(person).name)+' · '}${esc(person.region)}</small><h2 id="${prefix}-art-title">${esc(displayName(catalog,person))}</h2></div><form method="dialog"><button aria-label="원화 닫기" value="close">닫기 ×</button></form></header><div class="character-art-dialog-scroll"><p>${esc(person.roleLabel)}${rosterRole(catalog,person)!==person.role?` · 목록 분류 ${esc(displayRole(person))} · 원본 분류 ${esc(roleName(person.role))}`:''}${person.nameStatus?' · '+esc(person.nameStatus):''}${person.shortName?' · '+esc(person.shortName):''}</p>${names?.aliases?.length?`<p>${names.name?'이전 표기':'열전 이름'} · ${names.aliases.map(esc).join(' · ')}</p>`:''}${person.role==='story'?'<p>열전 명부 · 지역과 역할</p>':''}${trackBadge(person)}${badge(person)}${file?`<section class="uc-model"><header><strong>${previewLabel(person)} 모델</strong><a href="${esc(file.url)}" target="_blank" rel="noopener">${file.extension.toUpperCase()} 열기 ↗</a></header><div data-uc-preview></div></section>`:''}<div class="uc-art-pair">${['cover','fullbody','bust','modeling','realisticBust'].filter(mode=>person.artwork[mode]).map(mode=>figure(person,mode,{large:true})).join('')}</div><p>${esc(person.summary)}</p>${productionHTML(person,{expanded:true})}${review?`<section class="uc-review-detail"><h3>재사용 검토</h3><p>${esc(review.finding)}</p><p>${esc(review.requiredBeforeReuse)}</p><small>A/B/C는 제작 검토 분류이며 법적 사용 허가를 뜻하지 않습니다.</small></section>`:''}${person.gallery?.length?`<details class="uc-final-gallery"><summary>다른 최종 원화 · ${person.gallery.length}장</summary><div class="uc-art-pair">${person.gallery.map(art=>figure(person,'bust',{large:true,art,label:art.label})).join('')}</div></details>`:''}<details><summary>원화 상태·SHA 확인</summary>${person.sourceId?`<p>원본 분류 ID: ${esc(person.sourceId)}${person.sourceName?' · '+esc(person.sourceName):''}</p>`:''}${[...Object.entries(person.artwork).filter(([,art])=>art),...(person.gallery||[]).map(art=>[art.label,art])].map(([mode,art])=>`<p>${esc(mode)} · ${esc(labels[art.status])}<br>원본 SHA <code>${esc(art.sourceHash)}</code>${art.mediaHash&&art.mediaHash!==art.sourceHash?`<br>웹 열람본 SHA <code>${esc(art.mediaHash)}</code>`:''}</p>`).join('')}</details></div>`;
    dialog.addEventListener('close',event=>{if(event.target!==dialog)return;removeDialog();if(!isActive())return;const url=new URL(getURL());url.hash=route;replaceURL(url);trigger?.focus();});
    host.append(dialog);dialog.showModal();dialog.querySelector('button').focus();
    const stage=dialog.querySelector('[data-uc-preview]');
    if(stage){preview=new AbortController();void showPreview(stage,person,preview.signal);}
  }
  function draw(focus){
    removeDialog();
    const rows=filterUncharted(catalog,{query,scope,...state}),pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE)),page=Math.min(state.page,pages),start=(page-1)*PAGE_SIZE;
    const select=(key,label,options)=>`<label class="catalog-field">${label}<select id="uc-${key}" data-uc-filter="${key}"><option value="">전체</option>${options.map(option=>{
      const proposed=key==='role'&&option.id==='story'?{role:'story'}:{...state,[key]:option.id};
      const count=filterUncharted(catalog,{query,scope,...proposed}).length;
      return `<option value="${esc(option.id)}"${state[key]===option.id?' selected':''}>${esc(option.name)} · ${count}</option>`;
    }).join('')}</select></label>`;
    const storyMatches=!dk&&query.trim()&&state.role!=='story'?filterUncharted(catalog,{query,scope,role:'story'}).length:0;
    const hasReview=!!catalog.review;
    const shownModes=state.role==='story'?[]:Object.entries(dk?dkModes:modesForTrack(catalog,state.track));
    host.innerHTML=`<div class="library-heading"><h1>${title}</h1></div><section class="character-art-archive uncharted-art${dk?' dk4-art':''}" data-view="${state.mode}">${trackFilters()}${state.track?'':`<p class="character-art-source-note">${catalog.counts.characters}명 · ${dk?'전신':'Cover Art'} ${catalog.counts.covers}장${catalog.counts.fullBodies?` · 전신 원화 ${catalog.counts.fullBodies}장`:''} · ${dk?'초상':'Bust'} ${catalog.counts.busts}장. 원화 상태와 게임 적용은 별도로 관리합니다.${catalog.counts.modeling?` 모델링 원화 ${catalog.counts.modeling}장 · 공개 3D ${catalog.counts.publicModels||0}명 · 연결 대기 ${catalog.counts.production-(catalog.counts.publicModels||0)}명.`:''}</p>`}<search class="character-art-filters uc-art-filters" aria-label="${title} 인물 분류">${state.role!=='story'&&catalog.protagonists.length?select('leader','주인공 선단',catalog.protagonists):''}${select('role','인물 분류',dk?catalog.roles:rosterRoles(catalog))}${state.role==='story'?'':select('faction','세력',catalog.factions)}${state.role!=='story'&&!dk&&catalog.characters.some(p=>p.unitGrade)?select('unit','인물 유형',units):''}</search>${!dk&&(state.leader||state.role||state.faction||state.unit||state.track||state.mode!=='both')?'<button type="button" class="button ghost" data-uc-reset>분류 초기화</button>':''}${fleetRoster(catalog,state.leader,new Set(rows.map(person=>person.id)))}${storyMatches?`<button type="button" class="button ghost" data-uc-story-results>열전 검색 결과 ${storyMatches}명 보기</button>`:''}${hasReview?`<div class="character-art-filters uc-grade-filters" role="group" aria-label="Actor 80–219 재사용 검토"><button type="button" data-uc-grade="" aria-pressed="${!state.grade}">전체</button>${Object.entries(grades).map(([grade,label])=>`<button type="button" data-uc-grade="${grade}" aria-pressed="${state.grade===grade}">${grade} · ${label} <span>${catalog.review.counts[grade]}</span></button>`).join('')}</div><p class="character-art-source-note">A/B/C는 Actor 80–219의 제작 검토 분류입니다. 사용자 채택·법적 사용 허가와 별개입니다.</p>`:''}${shownModes.length<3?'':`<div class="character-art-filters" role="group" aria-label="원화 보기">${shownModes.map(([mode,label])=>`<button type="button" data-uc-mode="${mode}" aria-pressed="${state.mode===mode}">${label}</button>`).join('')}</div>`}<p class="character-art-results" role="status" tabindex="-1">${rows.length}명${rows.length?` · ${start+1}–${Math.min(start+PAGE_SIZE,rows.length)} 표시`:''}${state.role==='npc'&&!catalog.characters.some(p=>p.role==='npc')?' · NPC 추가 예정':''}</p><div class="character-art-grid">${rows.slice(start,start+PAGE_SIZE).map((person,index)=>{const shown=visibleModes(person);return `<article class="character-art-card" data-uc-character="${esc(person.id)}"><header class="character-art-copy"><div class="uc-card-meta"><small>${person.role==='story'?'':esc(dk?'21.DK4':contentPack(person).name)+' · '}${esc(person.region)} · ${esc(displayRole(person))}</small>${trackBadge(person)}</div><h2>${esc(displayName(catalog,person))}</h2>${person.nameEn&&person.nameEn!==displayName(catalog,person)&&!directoryNames(catalog,person)?.aliases?.includes(person.nameEn)?`<span>${esc(person.nameEn)}</span>`:''}${directoryNames(catalog,person)?.aliases?.length?`<span>${directoryNames(catalog,person).name?'이전 표기':'열전 이름'} · ${directoryNames(catalog,person).aliases.map(esc).join(' · ')}</span>`:''}<span>${esc(person.roleLabel)}</span>${badge(person)}${!dk&&fleetMembership(catalog,person)?`<span>${esc(fleetMembership(catalog,person).name)}</span>`:''}${person.nameStatus?`<span>이름 상태: ${esc(person.nameStatus)}${person.shortName?' · '+esc(person.shortName):''}</span>`:''}</header><div class="uc-art-pair" data-single="${shown.length===1}" data-count="${shown.length}">${shown.map(mode=>figure(person,mode,{eager:index===0})).join('')}</div>${productionHTML(person)||(!shown.length?`<button type="button" data-uc-open="${esc(person.id)}">인물 상세 보기</button>`:'')}</article>`;}).join('')||'<p class="empty">이 분류에 등록된 인물이 없습니다.</p>'}</div>${pages>1?`<nav class="uc-art-pagination" aria-label="원화 목록 페이지"><button type="button" data-uc-page="${page-1}"${page===1?' disabled':''}>← 이전</button><span>${page} / ${pages}</span><button type="button" data-uc-page="${page+1}"${page===pages?' disabled':''}>다음 →</button></nav>`:''}</section>`;
    if(focus)host.querySelector(focus)?.focus();
  }
  async function render({search='',scope:nextScope='all',selectedId='',refresh=false}={}){
    const current=++version;query=search;scope=nextScope;
    if(refresh){catalog=pending=null;}
    try{
      if(!catalog){host.innerHTML=`<progress aria-label="${title} 불러오는 중"></progress>`;pending??=fetchJSON(api,{refresh});const result=await pending;if(current!==version||!isActive())return;catalog=result;pending=null;}
      if(current!==version||!isActive())return;
      state=unchartedState(catalog,getURL(),prefix);
      const unchanged=host.querySelector('.uncharted-art')&&host.dataset.ucState===JSON.stringify([project,query,scope,state]);
      if(!unchanged){draw();host.dataset.ucState=JSON.stringify([project,query,scope,state]);}
      if(selectedId){const person=catalog.characters.find(row=>row.id===selectedId)||(!dk&&storyPeople(catalog).find(row=>row.id===selectedId));if(person)open(person);}
      else if(dialog){removeDialog();trigger?.focus();}
    }catch(error){if(current!==version||!isActive())return;pending=null;host.innerHTML=`<h1>${title}</h1><p role="alert">원화 목록을 읽지 못했습니다.</p><button type="button" data-uc-retry>다시 읽기</button>`;}
  }
  const update=(key,value,focus)=>{const url=new URL(getURL()),parameter=prefix+{leader:'Leader',role:'Role',faction:'Faction',unit:'Unit',track:'Track',mode:'View',grade:'Grade',page:'Page'}[key];if(value&&value!=='both'&&value!==1)url.searchParams.set(parameter,value);else url.searchParams.delete(parameter);if(key!=='page')url.searchParams.delete(prefix+'Page');
    if(key==='track'&&value!==state.track)url.searchParams.delete('ucView');
    if(!dk&&key==='role'&&value==='story')for(const filter of ['Leader','Faction','Track','View','Unit'])url.searchParams.delete(prefix+filter);
    replaceURL(url);state=unchartedState(catalog,url,prefix);draw(focus);host.dataset.ucState=JSON.stringify([project,query,scope,state]);};
  host.addEventListener('change',event=>{if(isActive()&&event.target.matches('[data-uc-filter]'))update(event.target.dataset.ucFilter,event.target.value,'#'+event.target.id);});
  host.addEventListener('click',event=>{
    if(!isActive())return;
    if(!dk&&event.target.closest('[data-uc-reset]')){
      const url=new URL(getURL());
      for(const key of ['Leader','Role','Faction','Unit','Track','View','Grade','Page'])url.searchParams.delete(prefix+key);
      replaceURL(url);state=unchartedState(catalog,url,prefix);draw('#uc-role');
      host.dataset.ucState=JSON.stringify([project,query,scope,state]);return;
    }
    if(!dk&&event.target.closest('[data-uc-story-results]'))return update('role','story','#uc-role');
    const track=event.target.closest('[data-uc-track]');
    if(track)return update('track',track.dataset.ucTrack,`[data-uc-track="${track.dataset.ucTrack}"]`);
    const mode=event.target.closest('[data-uc-mode]'),image=event.target.closest('[data-uc-open]'),grade=event.target.closest('[data-uc-grade]'),page=event.target.closest('[data-uc-page]');
    if(mode)update('mode',mode.dataset.ucMode,`[data-uc-mode="${mode.dataset.ucMode}"]`);
    if(grade)update('grade',grade.dataset.ucGrade,`[data-uc-grade="${grade.dataset.ucGrade}"]`);
    if(page){update('page',Number(page.dataset.ucPage),'.character-art-results');host.querySelector('.character-art-results')?.scrollIntoView({block:'center'});}
    if(image){trigger=image;navigate(route+'/'+encodeURIComponent(image.dataset.ucOpen));}
    if(event.target.closest('[data-uc-retry]'))void render({search:query,scope,refresh:true});
  });
  return {render,hide,search:value=>{if(catalog)update('page',1);return render({search:value,scope});}};
}
