/* Observations keep the original reading language and connect evidence to companies. */
(function(){
  'use strict';
  const H=window.RadarHistory,esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const link=(route,query={})=>'#'+route+(Object.keys(query).length?'?'+new URLSearchParams(query):'');
  const labels={tracking:'持续观察',resolved:'阶段结论',archived:'已归档'};
  const roles=[['local_potential','杭州潜力','优先发现新的成长'],['local_benchmark','杭州标杆','观察成熟企业的新变化'],['unresolved','其他企业','其他企业的研究解读'],['external_reference','外部对标','国内外企业提供比较参照']];
  let pending=null,data=null,version='',updateTimer,updatePending=null,nextManifest=null,updateCandidate=null,lastCheck=Date.now();
  const params=()=>Router.getQueryParams(),nameKey=x=>String(x||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
  function updatedTime(value){
    if(!value||!Number.isFinite(new Date(value).getTime()))return '';
    return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));
  }
  const locationIcon='<svg class="radar-local-location-icon" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z"/></svg>';
  function loading(){
    const p=params(),article=Router.getRoute()==='/topic';
    const title=article?(p.company||'产业专题'):p.view==='topics'?'产业专题':p.view==='leads'?'企业进展':'企业观察';
    // The daily highlights are a different group from the paired research list.
    // Never briefly show a different set of companies while the article file loads.
    const status=article?'正在打开研究文章…':'正在打开观察…';
    return '<section class="journal-loading" aria-busy="true"><h1>'+esc(title)+'</h1><p role="status">'+status+'</p>'+
      '<ul aria-hidden="true"><li></li><li></li><li></li></ul></section>';
  }
  function unseen(topic){
    try{return topic.revision>1&&Number(sessionStorage.getItem('radar-topic-seen-'+topic.topic_id)||0)<topic.revision;}catch{return false;}
  }
  const updateNotice=()=>'<div class="radar-research-update" data-research-update role="status" '+(nextManifest?'':'hidden')+'><span>观察已更新</span><button type="button" data-observation-refresh>查看新内容 →</button></div>';
  function stableJSON(value){
    if(Array.isArray(value))return '['+value.map(stableJSON).join(',')+']';
    if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stableJSON(value[k])).join(',')+'}';
    return JSON.stringify(value);
  }
  function articleMaterial(item){
    if(!item?.article)return null;
    const {published_at,...article}=item.article;
    return {article,sources:item.article_sources||item.sources||[]};
  }
  function visibleMaterial(value){
    const p=params();
    if(Router.getRoute()==='/topic'){
      const item=p.company?
        (value.companies.find(c=>c.article&&c.company===p.company)||value.companies.find(c=>c.article&&H.canonical(c.company)===H.canonical(p.company))):
        value.topics.find(t=>t.topic_id===p.id);
      return stableJSON([articleMaterial(item),item?.presentation,window.RadarObservations?.linkedMaterial?.(value,item,!p.company)]);
    }
    const topic=p.view==='topics',items=topic?value.topics:value.companies;
    const approved=value.hangzhou&&new Set((topic?value.hangzhou.selected_topics:value.hangzhou.selected_companies)||[]);
    return stableJSON([topic?null:value.hangzhou||null,items.filter(x=>!approved||approved.has(topic?x.topic_id:x.company_entity_id)).filter(x=>x.article&&(!topic||x.status!=='archived')).map(x=>
      [topic?x.topic_id:H.canonical(x.company),articleMaterial(x),x.presentation]).sort((a,b)=>a[0].localeCompare(b[0]))]);
  }
  function showUpdate(){
    if(updateCandidate&&data)nextManifest=visibleMaterial(data)!==visibleMaterial(updateCandidate.data)?updateCandidate.manifest:null;
    const notice=document.querySelector?.('[data-research-update]');if(notice)notice.hidden=!nextManifest;
  }
  function checkForUpdate(){
    if(updatePending)return updatePending;
    lastCheck=Date.now();const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
    updatePending=fetch('./data/manifest.json?research='+lastCheck,{cache:'no-store',signal:controller.signal}).then(r=>r.ok?r.json():null).then(async m=>{
      const entry=m?.observations;
      if(entry?.path!=='data/observations.json'||!/^[a-f0-9]{64}$/.test(entry.version||''))return false;
      if(entry.version===version){updateCandidate=null;nextManifest=null;showUpdate();return false;}
      let candidate=updateCandidate?.version===entry.version&&updateCandidate.verified?updateCandidate:null;
      if(!candidate){
        const response=await fetch('./'+entry.path+'?v='+entry.version,{cache:'no-store',signal:controller.signal});
        if(!response.ok)return false;
        const raw=await response.text(),value=JSON.parse(raw);
        if(value.schema!=='radar-observations-v1'||!Array.isArray(value.companies)||!Array.isArray(value.topics))return false;
        let verified=false;
        if(window.crypto?.subtle){
          const hash=await window.crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
          if([...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('')!==entry.version)return false;
          verified=true;
        }
        candidate={version:entry.version,data:value,manifest:m,verified};
        // Reuse only exact version bytes; transient CDN lag must be retried.
        updateCandidate=candidate;
      }
      nextManifest=data&&visibleMaterial(data)!==visibleMaterial(candidate.data)?m:null;
      showUpdate();return !!nextManifest;
    }).catch(()=>false).finally(()=>{clearTimeout(timeout);updatePending=null;});
    return updatePending;
  }
  function watchUpdates(immediate=false){
    clearTimeout(updateTimer);
    if(document.visibilityState!=='visible'||!['/observations','/topic'].includes(Router.getRoute()))return;
    if(immediate&&Date.now()-lastCheck>=60000)checkForUpdate();
    updateTimer=setTimeout(()=>{checkForUpdate().finally(()=>watchUpdates());},60000);
  }
  const validIndex=e=>e?.path==='data/observations.json'&&/^[a-f0-9]{64}$/.test(e.version||'');
  // A successful response is usable only after the whole published version
  // validates. The shared transport stops the slower request, including its body.
  async function download(entry,onConflict){
    const path='./'+entry.path+'?v='+entry.version, message='暂时无法读取观察文章，请重试。';
    const decode=async response=>{
      if(!response.ok)throw Error(message);
      let value;
      if(window.crypto?.subtle&&typeof radarDigest==='function'){
        const bytes=await response.arrayBuffer();
        if(await radarDigest(bytes)!==entry.version){onConflict?.();throw Error('观察文章已更新，请重试。');}
        value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      }else value=await response.json();
      if(value?.schema!=='radar-observations-v1'||!Array.isArray(value.companies)||!Array.isArray(value.topics))throw Error(message);
      return value;
    };
    decode.onConflict=onConflict;
    if(typeof readRadarJSON==='function')return readRadarJSON(path,message,7000,
      {credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'},decode);
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),8500);
    try{return await decode(await fetch(path,{signal:ctl.signal}));}finally{clearTimeout(timer);}
  }
  // Fetch only on a real reading route. While the full directory is being
  // verified, hold the response apart from the shared reader state.
  // Run once per unresolved version. A CDN may still have a valid exact
  // copy. Let it win until a complete replacement is also ready, never mix.
  function requestEdition(entry){
    const refresh=window.RadarReadingRefresh;
    if(!refresh||!window.crypto?.subtle||!Promise.any)return download(entry).then(value=>({value}));
    let start,stop;
    const next=new Promise((yes,no)=>{
      stop=no;
      start=()=>{
        if(!start)return;
        start=null;
        refresh.stage(entry.version).then(async full=>{
          const updated=full.manifest.observations;
          if(!validIndex(updated)||updated.version===entry.version)throw Error('stale_version');
          return {full,value:await download(updated)};
        }).then(yes,no);
      };
    });
    const exact=download(entry,()=>start?.()).then(value=>({value}),error=>{
      if(start){start=null;stop(error);}
      throw error;
    });
    return Promise.any([exact,next]).catch(e=>{throw e.errors?.[0]||e;})
      .finally(()=>{if(start){start=null;stop(Error('complete'));}});
  }
  let ahead=null;
  function beginArticleRoute(){
    const state=window.RadarData,entry=state?.manifest?.observations;
    if(!state?.home||!['/observations','/topic'].includes(Router.getRoute())||
        !validIndex(entry)||!window.crypto?.subtle||typeof radarDigest!=='function'||ahead?.version===entry.version)return;
    const request=requestEdition(entry);
    request.catch(()=>{}); // The user may switch tabs before consuming this request.
    ahead={version:entry.version,request};
  }
  window.addEventListener('hashchange',beginArticleRoute);
  async function read(current){
    const state=window.RadarData,entry=state.manifest?.observations;
    if(!entry)return {companies:[],topics:[]};
    if(!validIndex(entry))throw Error('暂时无法读取观察文章，请刷新后重试。');
    if(version!==entry.version){version=entry.version;pending=null;data=null;}
    if(!pending){
      const prepared=!state.home&&ahead?.version===entry.version?ahead.request:null;
      ahead=null;
      pending=prepared||requestEdition(entry);
    }
    const request=pending;
    try{
      const {value,full}=await request;
      // Pointer-down is only a prefetch. Switch both documents in the active
      // render, after checking the route again, even on repeated rapid taps.
      if(pending===request&&state.manifest?.observations?.version===entry.version){
        if(full){
          if(!current?.())return value;
          window.RadarReadingRefresh.install(full);
          version=full.manifest.observations.version;
          nextManifest=updateCandidate=null;
          pending=Promise.resolve({value});
        }
        data=value;watchUpdates();
      }
      return value;
    }catch(error){
      if(pending===request)pending=null;
      throw Error(error.name==='TimeoutError'?'观察加载较慢，其他栏目仍可使用。':'暂时无法读取观察文章，请重试。');
    }
  }
  // Begin the existing single-flight request as the reader selects the tab.
  function prepareReading(event){
    if(!pending&&!window.RadarData?.home&&window.RadarData?.manifest?.observations&&event.target.closest?.('a[data-route="/observations"],a[href^="#/topic?"]'))read().catch(()=>{});
  }
  document.addEventListener('pointerdown',prepareReading);
  document.addEventListener('focusin',prepareReading);
  // Home can link directly to published research without fetching the full
  // observation file. A cached short interpretation alone is not an article.
  function articleHref(row,back='/'){
    const name=typeof row==='string'?row:row?.company||row?.company_name;
    if(!name||row?.identity_conflict||row?.identity_status==='ambiguous')return '';
    const company=H.canonical(name),manifest=window.RadarData?.manifest;
    const index=manifest?.observations,entry=manifest?.company_interpretations?.[company];
    if(index?.path!=='data/observations.json'||!/^[a-f0-9]{64}$/.test(index.version||'')||
       entry?.has_article!==true||!window.RadarInterpretation?.hasReading(company))return '';
    if(data&&version===index.version&&!data.companies.some(c=>c.article&&H.canonical(c.company)===company))return '';
    return link('/topic',{company,back:/^\/(?:observations|today|company|calendar|weekly|briefing|topic)?(?:\?|$)/.test(back)?back:'/'});
  }
  function companyHref(name,back=location.hash.slice(1),reading=window.RadarInterpretation.hasReading(name)){
    return link('/company',{name:H.canonical(name),...(reading?{reading:'1'}:{}),back});
  }
  const hasReading=company=>company.has_reading!==false&&window.RadarInterpretation.hasReading(company.company);
  const publishedCompany=company=>hasReading(company)||(company.has_reading===false&&company.role==='local_potential'&&typeof company.progress==='string'&&company.progress.trim());
  const shortDate=value=>String(value||'').replace(/^(\d{4})-(\d{2})-(\d{2})$/,(_,year,month,day)=>(year===String(new Date().getFullYear())?'':year+'/')+Number(month)+'/'+Number(day));
  const dateMarkup=value=>'<time datetime="'+esc(value)+'" title="'+esc(H.formatDate(value))+'">'+esc(shortDate(H.formatDate(value)))+'</time>';
  // Keep limits stated in the source, without the archive's workflow labels.
  function readerProgress(value){
    return String(value||'')
      .replace(/本档案报道/g,'此前报道，')
      .replace(/据已收录报道/g,'据此前报道')
      .replace(/已收录报道/g,'此前报道')
      .replace(/现有播报/g,'相关报道')
      .replace(/现有两篇材料为累计融资回顾，不作为两次新增进展/g,'两篇报道回顾的是累计融资情况')
      .replace(/尚未见本轮交付证据/g,'实际交付情况仍不明确')
      .replace(/（(?:运营|项目|制造)?法人(?:全称|主体)?待核实）/g,'')
      .replace(/主体待核实?/g,'相关主体尚未明确')
      .replace(/(?:本|企业)档案(?:显示|记载|提及)/g,'此前报道提到');
  }
  function progressText(company,field){
    const text=readerProgress(company[field]);
    const names=[company.company,company.display_name].filter(Boolean).sort((a,b)=>b.length-a.length);
    for(const name of names){
      if(text.startsWith(name)&&/^[\s\u3400-\u9fff，,：:]/.test(text.slice(name.length))){
        return text.slice(name.length).replace(/^[\s，,：:]+/,'').replace(/^的/,'');
      }
    }
    return text;
  }
  function companyCard(company){
    const sector=company.sector_label||company.sector||'企业进展';
    const region=company.location&&company.location!==sector&&!/待核|待确认|未知|未标注|属地已核|地点线索/.test(company.location)?'<span class="radar-observation-location">'+esc(company.location)+'</span>':'';
    const explanation=company.explanation&&typeof company.explanation.text==='string'&&company.explanation.text.trim();
    return '<a class="radar-observation-card radar-company-observation" data-role="'+esc(company.role||'unresolved')+'" aria-label="阅读'+esc(company.company)+'的企业解读" href="'+esc(companyHref(company.company,location.hash.slice(1),true))+'"><div class="radar-observation-card-title"><h3 title="'+esc(company.company)+'">'+esc(company.display_name||company.company)+'</h3><p class="radar-observation-sector"><span class="radar-observation-field">'+esc(sector)+'</span>'+region+(company.is_new_discovery?'<span class="radar-new-discovery">近期发现</span>':'')+'</p></div><p class="radar-observation-thesis">'+esc(progressText(company,'thesis'))+'</p>'+(explanation?'<p class="radar-observation-explanation">'+esc(explanation)+'</p>':'')+'<div class="radar-observation-footer"><span>'+ (company.reading_generated_at?'解读 '+dateMarkup(company.reading_generated_at)+' · ':'')+'材料 '+dateMarkup(company.as_of)+'</span><span class="radar-observation-action">完整解读 →</span></div></a>';
  }
  function leadCard(company){
    return '<a class="radar-observation-lead" aria-label="查看'+esc(company.company)+'的已收录进展" href="'+esc(companyHref(company.company,location.hash.slice(1),false))+'"><div class="radar-observation-lead-heading"><h4 title="'+esc(company.company)+'">'+esc(company.display_name||company.company)+'</h4><span class="radar-observation-field">'+esc(company.sector_label||company.sector||'企业进展')+'</span></div><p>'+esc(progressText(company,'progress'))+'</p></a>';
  }
  function expanded(key){try{return sessionStorage.getItem('radar-observation-open-'+key)==='1';}catch{return false;}}
  const leadTiers=[['key','重点观察','重点'],['watch','值得关注','关注'],['follow','持续跟进','跟进'],['other','其他线索','其他']];
  const leadTier=company=>leadTiers.some(([key])=>key===company.attention?.tier)?company.attention.tier:'other';
  function leadPreview(items){
    return items.length?'<section class="radar-observation-leads radar-lead-preview"><div class="radar-observation-leads-heading"><h4>企业进展 <small>'+items.length+' 家</small></h4></div>'+items.map(leadCard).join('')+'</section>':'';
  }
  function leadCandidates(value){return value.companies.filter(publishedCompany).filter(c=>c.role==='local_potential'&&!hasReading(c));}
  function leadDirectory(value,p){
    const all=leadCandidates(value);
    // Reuse the site's shared sector families; overlapping fields stay searchable.
    const families=new Map();all.forEach(c=>H.sectors(c).forEach(field=>families.set(field,(families.get(field)||0)+1)));
    const field=families.has(p.sector)?p.sector:'',items=all.filter(c=>matches(c,p.q||'')&&(!field||H.sectors(c).includes(field)));
    const groups=leadTiers.map(([key,label,short])=>({key,label,short,items:items.filter(c=>leadTier(c)===key)})).filter(g=>g.items.length);
    const options='<option value="">全部领域</option>'+[...families].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'zh-CN')).map(([name,count])=>'<option value="'+esc(name)+'"'+(name===field?' selected':'')+'>'+esc(name)+' · '+count+'</option>').join('');
    const nav=groups.length?'<nav class="radar-lead-index" aria-label="按关注优先级定位">'+groups.map(g=>'<button type="button" data-lead-tier="'+g.key+'">'+g.short+' <small>'+g.items.length+'</small></button>').join('')+'</nav>':'';
    const news=nameKey(p.q)?'<a class="radar-text-link" href="'+esc(link('/today',{search:'all',scope:'all',q:p.q}))+'">在企业动态中搜索「'+esc(p.q)+'」 →</a>':'';
    const body=groups.length?'<div class="radar-lead-directory-list">'+groups.map(g=>'<section class="radar-lead-group" id="radar-lead-'+g.key+'" data-tier="'+g.key+'"><div class="radar-lead-group-heading"><h3 tabindex="-1">'+g.label+' <small>'+g.items.length+'</small></h3></div>'+g.items.map(leadCard).join('')+'</section>').join('')+'</div>':'<div class="radar-empty"><p>'+(all.length?'没有符合条件的企业。':'暂无企业进展。')+'</p><a class="radar-text-link" href="'+(all.length?'#/observations?view=leads':'#/observations')+'">'+(all.length?'清除筛选':'返回企业观察')+'</a>'+news+'</div>';
    return '<section class="radar-observation-view radar-lead-directory animate-fade-in"><div class="radar-page-heading"><h2>企业进展 <small>'+(field||nameKey(p.q)?items.length+' / '+all.length:all.length)+' 家</small></h2><a class="radar-text-link radar-back-button" href="#/observations">← 返回观察</a></div><p class="radar-lead-caption radar-sr-only" role="status" aria-live="polite">杭州潜力'+(field||nameKey(p.q)?' · 找到 '+items.length+' 家':'')+'</p>'+updateNotice()+'<div class="radar-lead-toolbar"><form id="radar-observation-search" class="radar-filter" role="search" aria-label="搜索企业进展"><div class="radar-search-bar"><label class="radar-sr-only" for="radar-observation-input">搜索企业、英文名或领域</label><input type="search" id="radar-observation-input" value="'+esc(p.q||'')+'" placeholder="搜索企业、领域" enterkeyhint="search"><label class="radar-sr-only" for="radar-lead-sector">筛选企业领域</label><select id="radar-lead-sector">'+options+'</select><button type="submit">搜索</button></div></form>'+nav+'</div><div id="radar-observation-results">'+body+'</div><p class="radar-lead-directory-end">'+(items.length?'已显示 '+items.length+' 家企业':'')+'</p></section>';
  }
  function topicCard(topic){
    return '<a class="radar-observation-card radar-topic-card'+(unseen(topic)?' radar-new-research':'')+'" href="'+esc(link('/topic',{id:topic.topic_id,back:location.hash.slice(1)}))+'"><p class="radar-observation-sector">'+esc(topic.sector)+'<span class="radar-topic-state">'+esc(labels[topic.status]||'持续观察')+'</span></p><h3>'+esc(topic.question)+'</h3><p class="radar-observation-thesis">'+esc(topic.thesis.text)+'</p><div class="radar-observation-footer"><span>'+topic.companies.length+' 家企业 · 判断第 '+Number(topic.revision||1)+' 版'+(topic.updated_at?' · 更新 '+esc(shortDate(H.formatDate(topic.updated_at))):'')+'</span><span class="radar-observation-action">查看观察 →</span></div></a>';
  }
  function matches(item,query,isTopic=false){
    const terms=nameKey(query).split(/\s+/).filter(Boolean);
    const names=isTopic?item.companies.flatMap(name=>[name,...((window.RadarData.manifest?.reading_entities||[]).find(e=>e.name===H.canonical(name))?.aliases||[])]):[...(item.aliases||[]),...(H.archiveNames?.(item.company)||[H.canonical(item.company)])];
    const value=nameKey([isTopic?item.question:item.company,item.display_name,item.sector,item.sector_label,isTopic?item.thesis.text:(item.thesis||item.progress),...names].join(' '));
    return terms.every(term=>value.includes(term));
  }
  function listing(value,p){
    const topics=p.view==='topics',query=p.q||'',items=(topics?value.topics.filter(t=>t.status!=='archived'):value.companies.filter(publishedCompany)).filter(item=>matches(item,query,topics));
    const cards=topics?items.map(topicCard).join(''):roles.map(([role,label,caption])=>{
      const group=items.filter(c=>(c.role||'unresolved')===role),readings=group.filter(hasReading),leads=group.filter(c=>!hasReading(c));
      const localLinks=role==='local_potential'&&readings.length?'<h4 class="radar-observation-subheading">已有解读 <small>'+readings.length+'</small></h4>':'';
      return group.length?'<section class="radar-observation-group" data-group="'+role+'"><div class="radar-observation-group-heading"><h3>'+(role==='local_potential'?locationIcon:'')+label+' <small>'+group.length+'</small></h3>'+localLinks+'</div>'+(readings.length?'<div class="radar-observation-readings">'+readings.map(companyCard).join('')+'</div>':'')+leadPreview(leads)+'</section>':'';
    }).join('');
    return '<div id="radar-observation-results">'+(cards||'<p class="radar-empty">'+(query?'没有符合关键词的'+(topics?'专题。':'企业。'):topics?'暂未形成专题判断。':'暂未形成企业观察。')+'</p>')+'</div><div class="radar-observation-list-footer"><span role="status">'+items.length+' '+(topics?'个专题':'家企业 · '+items.filter(hasReading).length+' 家已有解读')+'</span>'+'<a href="#/weekly?back=%2Fobservations">收录分布 →</a></div>';
  }
  function hub(value,p){
    value={...value,companies:value.companies.filter(publishedCompany)};
    const topics=p.view==='topics',count=value.topics.filter(t=>t.status!=='archived').length;
    // Existing paged/continued URLs now open the full directory without losing access.
    if(!topics&&(p.view==='leads'||p.lead_page!==undefined||p.lead_count!==undefined))return leadDirectory(value,p);
    return '<section class="radar-observation-view animate-fade-in"><div class="radar-page-heading"><h2>观察</h2></div>'+updateNotice()+'<div class="radar-observation-toolbar"><nav class="radar-observation-tabs" aria-label="观察内容"><a href="#/observations" '+(!topics?'aria-current="page"':'')+'>企业 <small>'+value.companies.length+'</small></a><a href="#/observations?view=topics" '+(topics?'aria-current="page"':'')+'>专题 <small>'+count+'</small></a></nav><form id="radar-observation-search" class="radar-filter" role="search" aria-label="搜索观察"><label class="radar-sr-only" for="radar-observation-input">'+(topics?'搜索专题、企业或领域':'搜索企业、英文名或领域')+'</label><div class="radar-search-bar"><input type="search" id="radar-observation-input" value="'+esc(p.q||'')+'" placeholder="'+(topics?'搜索专题、企业或领域':'搜索企业、领域')+'"><button type="submit">搜索</button></div></form></div>'+listing(value,p)+'</section>';
  }
  function related(name){
    const topics=window.RadarData.manifest?.company_observations?.[H.canonical(name)]||[];
    return topics.length?'<div class="radar-related-observations"><span>相关观察</span>'+topics.map(t=>'<a href="'+esc(link('/topic',{id:t.id,back:location.hash.slice(1)}))+'">'+esc(t.question)+' →</a>').join('')+'</div>':'';
  }
  function researchBody(item,refs){
    const research=item.research;if(!research)return '';
    const dateLabels={event:'发生',published:'报道',collected:'收录'};
    const timeline=research.timeline?.length?'<section class="radar-research-section"><h3>进展脉络</h3><ol class="radar-research-timeline">'+research.timeline.slice().sort((a,b)=>a.date.localeCompare(b.date)).map(node=>'<li><div class="radar-research-time"><time datetime="'+esc(node.date)+'">'+esc(node.date)+'</time><span>'+esc(dateLabels[node.date_basis]||'收录')+'</span></div><h4>'+esc(node.company)+'</h4><p>'+esc(node.text)+refs(node)+'</p></li>').join('')+'</ol></section>':'';
    const comparison=research.comparison;
    const table=comparison?'<section class="radar-research-section"><h3>企业比较</h3><div class="radar-research-comparison">'+comparison.rows.map(row=>'<article><h4><a href="'+esc(companyHref(row.company))+'">'+esc(row.company)+' →</a></h4><dl>'+row.cells.map((cell,i)=>'<div><dt>'+esc(comparison.columns[i])+'</dt><dd>'+esc(cell.text)+refs(cell)+'</dd></div>').join('')+'</dl></article>').join('')+'</div></section>':'';
    return timeline+table+(research.sections||[]).map(section=>'<section class="radar-research-section"><h3>'+esc(section.heading)+'</h3>'+section.paragraphs.map(paragraph=>'<p>'+esc(paragraph.text)+refs(paragraph)+'</p>').join('')+'</section>').join('');
  }
  function researchHistory(item){
    if(!item.research_history?.length)return '';
    return '<details class="radar-research-history"><summary>历次判断 · 第 '+Number(item.revision)+' 版</summary><ol>'+item.research_history.slice().reverse().map(entry=>'<li><span>第 '+Number(entry.revision)+' 版 · '+esc(updatedTime(entry.updated_at))+'</span><p>'+esc(entry.thesis.text)+'</p><small>'+esc(entry.changed_reason)+'</small></li>').join('')+'</ol></details>';
  }
  function topicUpdated(item){
    const when=updatedTime(item.updated_at);
    return when?'<p class="radar-topic-meta">判断更新 <time datetime="'+esc(item.updated_at)+'">'+esc(when)+'</time></p>':'';
  }
  function topicUpdateDetails(item,fresh){
    const key='topic-'+item.topic_id+'-update';
    const first=(item.research_history||[]).find(entry=>entry.revision===1);
    const initial=first?'<li><div><strong>初版判断</strong>'+(first.updated_at?'<time datetime="'+esc(first.updated_at)+'">'+esc(updatedTime(first.updated_at))+'</time>':'')+'</div>'+(first.changed_reason?'<p><span>当时的资料</span>'+esc(first.changed_reason)+'</p>':'')+'</li>':'';
    const change=item.revision>1&&item.changed_reason?'<li class="'+(fresh?'radar-new-research':'')+'"><div><strong>本次判断更新</strong>'+(item.updated_at?'<time datetime="'+esc(item.updated_at)+'">'+esc(updatedTime(item.updated_at))+'</time>':'')+'</div><p>'+esc(item.changed_reason)+'</p></li>':'';
    return '<details class="radar-topic-update-details" data-observation-expand="'+esc(key)+'" '+(expanded(key)?'open':'')+'><summary>更新详情</summary>'+((initial||change)?'<ol class="radar-research-trace" aria-label="历次研究">'+initial+change+'</ol>':'')+'<div class="radar-topic-agent-record"><span>判断第 '+Number(item.revision||1)+' 版</span><span>材料截至 '+esc(item.as_of)+'</span><button type="button" data-topic-sources>观察依据 '+item.sources.length+' 条 →</button></div></details>';
  }
  function topic(value,p){
    const item=value.topics.find(t=>t.topic_id===p.id);
    if(!item)throw Error('该专题暂未发布，请返回产业专题查看其他文章。');
    const byID=new Map(item.sources.map((s,i)=>[s.id,{...s,number:i+1}]));
    const refs=b=>'<span class="radar-ai-refs">'+(b.evidence_ids||[]).map(id=>byID.get(id)).filter(s=>s&&H.safeURL(s.link)).map(s=>'<a class="radar-ai-citation" href="'+esc(H.safeURL(s.link))+'" target="_blank" rel="noopener noreferrer" aria-label="依据'+s.number+'：'+esc(s.article_title||s.event_headline)+'">['+s.number+']</a>').join('')+'</span>';
    const back=/^\/(?:observations|company)(?:\?|$)/.test(p.back||'')?p.back:'/observations?view=topics';
    const note=item.note?.text?'<p class="radar-ai-note">'+esc(item.note.text)+refs(item.note)+'</p>':'';
    const fresh=unseen(item);try{sessionStorage.setItem('radar-topic-seen-'+item.topic_id,String(item.revision));}catch{}
    return '<section class="radar-topic-view animate-fade-in"><div class="radar-page-heading"><h2>专题观察</h2><a class="radar-text-link radar-back-button" href="#'+esc(back)+'">← 返回</a></div>'+updateNotice()+'<article class="radar-topic-reading" data-research-revision="'+Number(item.revision||1)+'"><p class="radar-observation-sector">'+esc(item.sector)+'<span class="radar-topic-state">'+esc(labels[item.status]||'持续观察')+'</span></p><h2>'+esc(item.question)+'</h2>'+topicUpdated(item)+'<div class="radar-topic-verdict"><span>当前判断</span><h3 class="radar-ai-verdict">'+esc(item.thesis.text)+refs(item.thesis)+'</h3></div>'+topicUpdateDetails(item,fresh)+'<ul class="radar-ai-points radar-topic-points">'+item.points.map(point=>'<li><p><strong class="radar-ai-point-label">'+esc(point.label)+'</strong>'+esc(point.text)+refs(point)+'</p></li>').join('')+'</ul>'+researchBody(item,refs)+'<section class="radar-research-section"><h3>这意味着什么</h3><p>'+esc(item.assessment.text)+refs(item.assessment)+'</p></section><section class="radar-ai-paragraph radar-ai-watch radar-topic-watch"><h4>下一步看什么</h4><p class="radar-ai-lead"><strong>'+esc(item.watch.lead)+'</strong></p><p>'+esc(item.watch.text)+refs(item.watch)+'</p></section><section class="radar-topic-companies"><h4>涉及企业</h4>'+item.companies.map(name=>'<a href="'+esc(companyHref(name))+'">'+esc(name)+'<span>'+(window.RadarInterpretation.hasReading(name)?'企业解读':'完整历史')+' →</span></a>').join('')+'</section>'+researchHistory(item)+'<details class="radar-ai-sources"><summary>观察依据 · '+item.sources.length+' 条</summary>'+note+'<ol>'+item.sources.map(s=>'<li>'+(H.safeURL(s.link)?'<a href="'+esc(H.safeURL(s.link))+'" target="_blank" rel="noopener noreferrer">'+esc(s.article_title||s.event_headline||'一手材料')+'</a>':esc(s.article_title||s.event_headline))+'<small>'+esc(s.source||'原始来源')+' · '+esc(s.collected_date)+'</small></li>').join('')+'</ol></details></article></section>';
  }
  function sharePayload(){
    if(Router.getRoute()==='/observations'){
      const p=params(),topics=p.view==='topics',leads=!topics&&(p.view==='leads'||p.lead_page!==undefined||p.lead_count!==undefined);
      return {title:(topics?'专题观察':leads?'企业进展':'企业观察')+'｜寻龙雷达',text:topics?'从企业进展看产业变化':leads?'杭州潜力企业的已收录进展':'杭州潜力企业、标杆与外部对标',url:location.href.split('#')[0]+link('/observations',topics?{view:'topics'}:leads?{view:'leads'}:{})};
    }
    if(Router.getRoute()!=='/topic'||!data)return null;
    const item=data.topics.find(t=>t.topic_id===params().id);if(!item)return null;
    return {title:item.question+'｜寻龙雷达',text:item.thesis.text+'\n材料截至 '+item.as_of,url:location.href.split('#')[0]+link('/topic',{id:item.topic_id})};
  }
  function searchObservations(){
    const p=params(),leads=!!document.getElementById('radar-lead-sector'),q=document.getElementById('radar-observation-input').value.trim(),sector=document.getElementById('radar-lead-sector')?.value||'';
    Router.navigate(link('/observations',{...(leads?{view:'leads'}:p.view==='topics'?{view:'topics'}:{}),...(q?{q}:{}),...(sector?{sector}:{})}).slice(1));
  }
  document.addEventListener('submit',event=>{if(event.target.id==='radar-observation-search'){event.preventDefault();searchObservations();}});
  document.addEventListener('change',event=>{if(event.target.id==='radar-lead-sector')searchObservations();});
  document.addEventListener('click',event=>{
    const tier=event.target.closest('[data-lead-tier]');if(tier){const group=document.getElementById('radar-lead-'+tier.getAttribute('data-lead-tier'));if(group){group.scrollIntoView({block:'start',behavior:'instant'});group.querySelector('h3')?.focus({preventScroll:true});}return;}
    if(event.target.closest('[data-topic-sources]')){const sources=document.querySelector('.radar-topic-view .radar-ai-sources');if(sources){sources.open=true;sources.scrollIntoView({block:'start',behavior:'instant'});sources.querySelector('summary')?.focus({preventScroll:true});}return;}
    if(event.target.closest('[data-observation-refresh]')&&nextManifest){location.reload();return;}
  });
  document.addEventListener('visibilitychange',()=>watchUpdates(true));
  document.addEventListener('toggle',event=>{const key=event.target.getAttribute?.('data-observation-expand');if(key){try{sessionStorage.setItem('radar-observation-open-'+key,event.target.open?'1':'0');}catch{}}},true);
  window.addEventListener('hashchange',()=>{watchUpdates(true);showUpdate();});
  document.addEventListener('click',event=>{
    if(['/observations','/topic'].includes(Router.getRoute())&&
       event.target.closest?.('#app-content [role="alert"] [data-retry-page]')){
      event.preventDefault();event.stopImmediatePropagation();location.reload();
    }
  },true);
  window.RadarObservations={readerProgress,articleHref,leadCandidates,displayName:name=>data?.companies.find(c=>H.canonical(c.company)===H.canonical(name))?.display_name||name,read,hub,topic,related,companyHref,sharePayload,companyCard,leadCard,topicCard,matches,loading,checkForUpdate};
})();
