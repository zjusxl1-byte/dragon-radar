/* Editorial reading: an article is the primary object, evidence supports it. */
(function(){
  'use strict';
  const O=window.RadarObservations,H=window.RadarHistory;
  const oldHub=O.hub,oldTopic=O.topic,oldShare=O.sharePayload;
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const href=(p,q={})=>'#'+p+(Object.keys(q).length?'?'+new URLSearchParams(q):'');
  const roles=[['local_potential','杭州潜力'],['local_benchmark','杭州标杆'],['unresolved','其他企业'],['external_reference','外部参照']];
  let current=null;
  function articleLink(item,topic,target){let back=Router.getRoute()==='/observations'?location.hash.slice(1):(topic?'/observations?view=topics':'/observations');if(target){const [path,query]=back.split('?'),params=new URLSearchParams(query||'');params.set('target',target);back=path+'?'+params;}return href('/topic',topic?{id:item.topic_id,back}:{company:item.company,back});}
  const chinaDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
  const todayYear=chinaDate.formatToParts(new Date()).find(p=>p.type==='year').value;
  const isoDay=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||'')&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x?x:'';
  const shortDate=x=>String(x||'').slice(0,10).replace(new RegExp('^'+todayYear+'-'),'').replace(/-/g,'/');
  function dated(value){
    if(typeof value!=='string'||!isoDay(value.slice(0,10)))return '';
    if(value.length===10)return value;
    if(!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value))return '';
    const local=/(Z|[+-]\d{2}:?\d{2})$/i.test(value)?value:value.replace(' ','T')+'+08:00';
    if(!Number.isFinite(Date.parse(local)))return '';
    const parts=chinaDate.formatToParts(new Date(local));
    return ['year','month','day'].map(type=>parts.find(p=>p.type===type).value).join('-');
  }
  // Collection, the publication of a judgment and new material in the file
  // are separate dates. Do not use an update flag or a reindex as new evidence.
  function material(x){
    const sources=x.article_sources||x.sources||[];
    const cited=sources.map(s=>dated(s.collected_date)).sort().pop()||'';
    const published=dated(x.article?.published_at);
    // A review of a short reading cannot extend the sources of a separate article.
    const cutoff=x.article&&cited?[cited,published].sort().pop():[cited,isoDay(x.as_of)].sort().pop();
    return {published,cited,cutoff,sources,asOf:isoDay(x.as_of)};
  }
  function dateLine(info){
    const labels=[];
    if(info.published)labels.push('研究更新 '+shortDate(info.published));
    else if(info.cutoff)labels.push('材料截至 '+(info.asOf||info.cutoff));
    if(info.published&&info.cited&&info.cited!==info.published)labels.push('引用资料至 '+shortDate(info.cited));
    else if(info.published&&!info.cited&&info.cutoff&&info.cutoff!==info.published)labels.push('资料截至 '+shortDate(info.cutoff));
    return labels.map(text=>'<span>'+esc(text)+'</span>').join('');
  }
  const companyName=x=>x.company||x.company_name||'';
  const canonical=x=>H.canonical(x)||x;
  const readerProgress=x=>O.readerProgress?O.readerProgress(x):x;
  function companyPath(name,target){
    const entity=window.RadarProfile?.archiveID?.(name);
    let back=location.hash.slice(1);
    if(target){
      const query=new URLSearchParams(back.split('?')[1]||'');
      query.delete('role');query.set('target',target);
      back='/observations?'+query;
    }
    return href('/company',{name:canonical(name),...(entity?{entity}:{}),back});
  }
  const roleOf=x=>roles.some(([role])=>x.role===role)?x.role:'unresolved';
  function archiveChanges(){
    const m=window.RadarData?.manifest,today=isoDay(m?.today),edition=m?.summary?.today?.fullEdition;
    const changes=new Map();
    if(!today||m.dailyLoadError||!edition||(edition.date&&edition.date!==today))return changes;
    for(const item of [...(edition.targets||[]),...(edition.negatives||[])]){
      if(item.identity_conflict||item.identity_status==='ambiguous'||!companyName(item))continue;
      const day=isoDay(item.day)||today,headline=String(item.event_headline||item.title||'').trim();
      if(day!==today||!headline)continue;
      const key=canonical(companyName(item));
      if(!changes.has(key))changes.set(key,[]);
      const report=dated(item.published_date);
      changes.get(key).push({day,headline,link:item.link,target:H.anchor?.(item),reported:report&&report<=day?report:''});
    }
    return changes;
  }
  function infoFor(x,changes,topic=false){
    const info=material(x);
    if(topic||!info.cutoff||x.identity_conflict||x.identity_status==='ambiguous')return info;
    const latest=isoDay(x.latest_material_date);
    const newer=(changes.get(canonical(x.company))||[]).filter(row=>
      row.day>info.cutoff&&!info.sources.some(s=>(s.link&&s.link===row.link)||s.event_headline===row.headline||s.article_title===row.headline)
    );
    const newest=[latest,...newer.map(row=>row.day)].sort().pop();
    if(newest>info.cutoff){
      info.newest=newest;
      info.change=newer.find(row=>row.day===newest);
    }
    return info;
  }
  const book='<svg class="journal-book" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14"/></svg>';
  const when=(day,label)=>'<time datetime="'+esc(day)+'">'+esc(shortDate(day))+' '+label+'</time>';
  // The event and the earlier research are separate reading destinations.
  // The anchor comes from the same daily row as the headline, never its position.
  function eventTitle(change,markup,back){
    if(!/^event-\d+$/.test(change.target||''))return markup;
    return '<a class="journal-event-link" href="'+esc(href('/today',{date:change.day,target:change.target,back}))+'">'+markup+'<i aria-hidden="true">›</i></a>';
  }
  function newerLink(x,info,full=false){
    if(!info.newest)return '';
    const {change,newest}=info,original=change&&H.safeURL(change.link);
    const dates=[change?.reported?when(change.reported,'报道'):'',when(newest,'收录')].filter(Boolean).join(' · ');
    const title=change?'该企业新收录的报道':'该企业新收录的资料';
    return '<aside class="journal-new-fact"><header><strong>'+title+'</strong><span>'+dates+'</span></header>'+
      (change?'<p class="journal-fact-title">'+eventTitle(change,esc(change.headline),location.hash.slice(1))+'</p>':'')+
      (full?'<p class="journal-fact-note">下文保留当时的研究判断，未纳入这条'+(change?'消息':'资料')+'。</p>':'')+
      '<div><a href="'+esc(companyPath(x.company))+'">历次进展 →</a>'+
      (original?'<a href="'+esc(original)+'" target="_blank" rel="noopener noreferrer">原报道 ↗</a>':'')+'</div></aside>';
  }
  function recentTitle(x,headline){
    const name=x.display_name||x.company;
    const matched=[name,x.company,...(x.aliases||[])].filter(n=>n&&headline.includes(n)).sort((a,b)=>b.length-a.length)[0];
    if(!matched)return '<strong>'+esc(name)+'</strong> · '+esc(headline);
    const pos=headline.indexOf(matched);
    return esc(headline.slice(0,pos))+'<strong>'+esc(matched)+'</strong>'+esc(headline.slice(pos+matched.length));
  }
  function pairedResearch(entries){
    const byCompany=new Map();
    const priority=e=>roleOf(e.x)==='local_potential'?0:roleOf(e.x)==='local_benchmark'?1:2;
    const changes=entries.filter(e=>e.info.change).sort((a,b)=>b.info.newest.localeCompare(a.info.newest)||priority(a)-priority(b));
    for(const entry of changes){
      const name=canonical(entry.x.company);
      if(!byCompany.has(name))byCompany.set(name,entry);
    }
    return byCompany;
  }
  function recentSection(pairs){
    const active=[...pairs.values()];
    if(!active.length)return '';
    const common=active.every(e=>e.info.newest===active[0].info.newest)?active[0].info.newest:'';
    const row=({x,info,index})=>{
      const day=info.published||info.cutoff;
      const date=day?'<time datetime="'+esc(day)+'">'+(info.published?'':'截至 ')+esc(shortDate(day))+'</time>':'';
      return '<li id="journal-recent-'+index+'"><article class="journal-story journal-pair" id="journal-entry-'+index+'">'+
        eventTitle(info.change,'<span class="journal-news-title">'+recentTitle(x,info.change.headline)+'</span>'+(!common?when(info.newest,'收录'):''),'/observations?target=journal-recent-'+index)+
        '<a class="journal-story-link" href="'+esc(articleLink(x,false,'journal-recent-'+index))+'">'+
        '<span class="journal-prior"><b>'+book+'往期研究'+date+'</b><span>'+esc(previewTitle(x))+'</span></span><i aria-hidden="true">›</i></a></article></li>';
    };
    return '<section class="journal-recent" id="journal-recent"><header class="journal-scope"><h2>近期企业进展</h2>'+
      '<p>'+active.length+' 家企业'+(common?' · '+when(common,'收录'):'')+'</p>'+
      '<p class="journal-key">'+book+'过往研究未包含本次新收录的消息</p></header><ul>'+active.map(row).join('')+'</ul></section>';
  }
  function otherCompanies(directory,excluded){
    const other=typeof directory==='function'?directory(excluded):directory;
    return other?'<div class="journal-other">'+other+'</div>':'';
  }
  function sourceDate(source){
    const published=dated(source.published_date),collected=dated(source.collected_date);
    if(published)return '发布于 '+shortDate(published);
    return collected?'收录于 '+shortDate(collected):'';
  }
  const titleOf=(x,topic)=>x.article?.title||(topic?x.question:(x.display_name||x.company));
  const deckOf=(x,topic)=>x.article?.deck.text||(topic?x.thesis.text:x.thesis||x.progress||'');
  function meta(x,topic){
    if(topic)return x.sector||'产业专题';
    const name=/(?:产业发展|产业园|产业投资)$/.test(x.display_name||'')?x.company:x.display_name||x.company;
    // Sector tags describe the company feed, not necessarily this article.
    return name;
  }
  const imageNames={footwear:'制鞋工序与柔性材料操作',robotics:'工业机器人与作业现场',computing:'芯片与计算基础设施',sensing:'传感与设备监测',health:'医疗与康复技术'};
  // Art depicts a particular scene. A general industry tag is not enough:
  // the sensing illustration shows a bearing, not a camera, lidar or satellite.
  const scene={
    sensing:/轴承|轴温|旋转机械|主轴|机械振动|设备测温/,
    robotics:/机械臂|机械手|灵巧手|夹爪|拣选|分拣|抓取|装配|搬运|上下料|机器人进厂|机器人作业/,
    computing:/芯片|算力|处理器|显存|服务器|晶圆|半导体|存储器|GPU|CPU|PCIe/i,
    health:/医疗|临床|医院|手术|治疗|试验|眼底|药物|新药|脑机|康复|诊断|植入|血管/,
    footwear:/制鞋|鞋面|鞋底|鞋厂|鞋业/
  };
  function imageOf(x){
    const key=x.presentation?.image_key;
    if(!Object.prototype.hasOwnProperty.call(scene,key))return null;
    const text=[x.presentation.headline,x.presentation.summary?.text,x.article?.title,x.article?.deck?.text].join(' ');
    if(!scene[key].test(text))return null;
    return {key,src:'./assets/editorial/'+key+'.jpg',alt:imageNames[key]+'主题配图'};
  }
  const updateNotice=()=>'<div class="radar-research-update" data-research-update role="status" hidden><span>观察已更新</span><button type="button" data-observation-refresh>查看新内容 →</button></div>';
  const previewTitle=x=>x.presentation?.headline||x.article?.title||x.question||x.display_name||x.company;
  const previewDeck=(x,topic)=>x.presentation?.summary?.text||deckOf(x,topic);
  function picture(x,kind){const im=imageOf(x);return im?'<img class="journal-picture '+kind+'" src="'+im.src+'" alt="'+im.alt+'" width="1200" height="720" loading="lazy" fetchpriority="low" decoding="async">':'';}
  function storyCard(entry,topic,feature,withImage){
    const {x,index,info}=entry,im=withImage?picture(x,feature?'journal-cover':'journal-thumb'):'';
    const update=topic&&Number(x.revision)>1?x.presentation?.update_summary:null;
    const kicker='<p class="journal-story-kicker">'+esc(meta(x,topic))+'</p>';
    return '<article class="journal-story'+(feature?' journal-feature':'')+(im?' journal-illustrated':'')+'" id="journal-entry-'+index+'">'+
      '<a class="journal-story-link" href="'+esc(articleLink(x,topic,'journal-entry-'+index))+'">'+(feature?kicker+im:'')+
      '<div class="journal-story-copy">'+(!feature?kicker:'')+'<h2>'+esc(previewTitle(x))+'</h2>'+
      '<p class="journal-story-meta">'+dateLine(info)+'<span>'+readingMinutes(x.article)+' 分钟阅读</span></p>'+
      '<p class="journal-story-deck">'+esc(previewDeck(x,topic))+'</p></div>'+(!feature?im:'')+'</a>'+
      (update?'<p class="journal-revision"><span>本次更新</span>'+esc(update)+'</p>':'')+newerLink(x,info)+'</article>';
  }
  function searchForm(p){return '<form id="radar-observation-search" class="journal-search" role="search" aria-label="搜索观察" '+(!p.q?'hidden':'')+'><label class="radar-sr-only" for="radar-observation-input">搜索企业、主题或正文</label><input id="radar-observation-input" type="search" value="'+esc(p.q||'')+'" placeholder="搜索企业、主题或正文" enterkeyhint="search"><button type="submit">搜索</button></form>';}
  // Outside search, let readers skim the whole library by research date. Keep
  // illustrated stories and entries with newer material in the expanded format.
  function libraryRow({x,index,info}){
    const day=info.published||info.cutoff;
    const date=day?'<time datetime="'+esc(day)+'">'+(info.published?'':'截至 ')+esc(shortDate(day))+'</time>':'';
    return '<article class="journal-story journal-index-row" id="journal-entry-'+index+'">'+
      '<a class="journal-story-link" href="'+esc(articleLink(x,false,'journal-entry-'+index))+'">'+date+
      '<h2>'+recentTitle(x,previewTitle(x))+'</h2><p class="journal-index-summary">'+esc(previewDeck(x,false))+'</p></a></article>';
  }
  function storyList(entries,topic,compact=false){
    // Keep article positions stable for direct jumps and browser find. Images load on approach.
    const used=new Set();
    const cards=entries.map((entry,i)=>{
      const key=imageOf(entry.x)?.key,show=!!key&&!used.has(key);
      if(show)used.add(key);
      if(compact&&i>0&&!show&&!entry.info.newest&&previewTitle(entry.x).length>=12)return libraryRow(entry);
      return storyCard(entry,topic,i===0,show);
    }).join('');
    return '<div class="journal-story-list">'+cards+'</div>';
  }
  // Search the latest headlines independently of the research directory.
  // A text match is enough to show a report, never to merge two companies.
  function currentMatches(changes,terms){
    const reports=new Map();
    for(const [name,rows] of changes)for(const row of rows){
      const text=(name+' '+row.headline).normalize('NFKC').toLowerCase();
      if(!/^event-\d+$/.test(row.target||'')||!terms.every(term=>text.includes(term)))continue;
      const key=JSON.stringify([row.link||row.target,row.headline]);
      if(!reports.has(key))reports.set(key,row);
    }
    return [...reports.values()];
  }
  function currentList(reports){
    if(!reports.length)return '';
    return '<section class="journal-matches"><header><h3>本期动态</h3>'+when(reports[0].day,'收录')+'</header>'+
      reports.map(row=>eventTitle(row,'<span>'+esc(row.headline)+'</span>',location.hash.slice(1))).join('')+'</section>';
  }
  function inNews(query){
    return '<a class="journal-search-news" href="'+esc(href('/today',{search:'all',scope:'all',q:query}))+'">在企业动态中搜索「'+esc(query)+'」 →</a>';
  }
  // Jump within long sections while leaving every article in the reading flow.
  function monthJump(entries,label){
    if(entries.length<12)return '';
    const months=new Map();
    for(const {info,index} of entries){
      const month=(info.published||info.cutoff).slice(0,7);
      if(month&&!months.has(month))months.set(month,index);
    }
    if(months.size<2)return '';
    const options=[...months].map(([month,index])=>'<option value="journal-entry-'+index+'">'+
      esc((month.startsWith(todayYear+'-')?'':month.slice(0,4)+'年')+Number(month.slice(5))+'月')+'</option>').join('');
    return '<select class="journal-month" aria-label="定位'+esc(label)+'研究月份"><option value="">按月定位</option>'+options+'</select>';
  }
  function leadList(leads,p){
    if(!leads.length)return '';
    const entries=leads.map(c=>({c,fields:H.sectors?.(c)||[]}));
    const fields=[...new Set(entries.flatMap(x=>x.fields))],selected=fields.includes(p.progressField)?p.progressField:'';
    const filter=fields.length&&entries.length>1?'<select id="journal-sector" aria-label="按领域筛选企业进展"><option value="">全部领域</option>'+
      fields.map(field=>'<option'+(field===selected?' selected':'')+'>'+esc(field)+'</option>').join('')+'</select>':'';
    return '<section class="journal-leads journal-group" id="journal-role-leads"><header><h3>企业进展</h3>'+filter+'</header>'+
      entries.map(({c,fields})=>{
        const name=readerProgress(c.display_name||c.company);
        const copy=readerProgress(c.progress||c.thesis||c.sector_label||c.sector||'');
        return '<a class="journal-lead"'+(selected&&!fields.includes(selected)?' hidden':'')+' data-sectors="'+esc(JSON.stringify(fields))+'" href="'+esc(companyPath(c.company))+'">'+
          '<strong>'+esc(name)+'</strong>'+(isoDay(c.as_of)?'<time datetime="'+esc(c.as_of)+'">截至 '+esc(shortDate(c.as_of))+'</time>':'')+
          '<p>'+esc(copy)+'</p></a>';
      }).join('')+'</section>';
  }
  // A single switch changes the whole section without leaving the current row.
  const expandedRoles=new Set();
  const recentFirst=(a,b)=>(b.info.published||b.info.cutoff).localeCompare(a.info.published||a.info.cutoff);
  // A dated issue preserves the distinction between what was known at
  // publication and later material in each company's live history.
  function focusIssue(value,terms){
    const issue=value.hangzhou,day=isoDay(issue?.as_of);
    if(!day||!Array.isArray(issue.entries))return {html:'',covered:[]};
    const entries=issue.entries.filter(e=>{
      const text=[e.name,e.company,e.sector,e.title,e.before,e.now,e.why,e.next].join(' ').normalize('NFKC').toLowerCase();
      return terms.every(t=>text.includes(t)||canonical(t)===canonical(e.company));
    });
    if(!entries.length)return {html:'',covered:[]};
    const current=isoDay(window.RadarData?.manifest?.today);
    const fresh=!current||(Date.parse(current)-Date.parse(day))<42*86400000;
    const cards=entries.map((e,i)=>{
      const target='journal-focus-'+issue.entries.indexOf(e);
      const related=value.topics.find(t=>t.status!=='archived'&&t.article&&t.companies.includes(e.company));
      const links=(e.sources||[]).filter(s=>H.safeURL(s.link)).map(s=>
        '<li><a target="_blank" rel="noopener noreferrer" href="'+esc(H.safeURL(s.link))+'">'+
        '<span>'+esc(s.source)+' · '+esc(shortDate(s.published_date))+'</span>'+esc(s.article_title)+' ↗</a></li>');
      return '<details class="journal-follow" id="'+target+'"'+((!i||entries.length<=3)&&(terms.length||fresh)?' open':'')+'><summary>'+
        '<span class="journal-firm"><b>'+esc(e.name)+'</b><small>'+esc(e.sector)+'</small></span>'+
        '<strong>'+esc(e.title)+'</strong></summary>'+
        '<div class="journal-follow-body"><p>'+esc(e.before)+'</p><p>'+esc(e.now)+'</p>'+
        '<p class="journal-reason">'+esc(e.why)+'</p>'+
        '<p class="journal-question"><b>下次追踪</b>'+esc(e.next)+'</p>'+
        '<div class="journal-follow-more"><a href="'+esc(companyPath(e.company,target))+'">'+esc(e.name)+'历次进展 →</a>'+
        '<details><summary>查看 '+links.length+' 份资料</summary><ol>'+links.join('')+'</ol></details></div>'+
        (related?'<a class="journal-follow-topic" href="'+esc(articleLink(related,true))+'"><span>相关专题</span>'+esc(related.article.title)+' →</a>':'')+
        '</div></details>';
    });
    const html='<section class="journal-focus" aria-label="杭州成长观察"><header><h2>杭州成长观察</h2>'+
      '<span>'+esc(day.slice(0,4))+' 年 '+Number(day.slice(5,7))+' 月 · '+entries.length+' 家</span></header>'+cards.join('')+'</section>';
    return {html,covered:entries};
  }
  function curated(value){
    if(!value.hangzhou)return value;
    const companies=new Set(value.hangzhou.selected_companies||[]);
    const topics=new Set(value.hangzhou.selected_topics||[]);
    return {...value,companies:value.companies.filter(c=>c.article&&companies.has(c.company_entity_id)),
      topics:value.topics.filter(t=>t.article&&topics.has(t.topic_id))};
  }
  O.hub=function(value,p,watch=''){
    const selected=!!value.hangzhou;
    if(selected){ value=curated(value);watch=''; }
    if(!selected&&p.view!=='topics'&&(p.view==='leads'||p.lead_page!==undefined||p.lead_count!==undefined))return oldHub(value,p);
    document.title=(p.view==='topics'?'产业专题':'企业观察')+'｜寻龙雷达';
    const topic=p.view==='topics',all=topic?value.topics.filter(t=>t.status!=='archived'):value.companies.filter(c=>c.has_reading!==false);
    const q=String(p.q||'').normalize('NFKC').toLowerCase().trim(),terms=q.split(/\s+/).filter(Boolean);
    const matches=x=>{
      if(!terms.length)return true;
      const names=topic?x.companies||[]:[x.company];
      const haystack=[titleOf(x,topic),deckOf(x,topic),previewTitle(x),previewDeck(x,topic),meta(x,topic),
        x.question,x.sector,x.display_name,...names,...names.flatMap(n=>H.archiveNames?.(n)||[canonical(n)]),...(x.aliases||[]),
        ...(x.article?.sections||[]).flatMap(s=>s.paragraphs.map(b=>b.text))].join(' ').normalize('NFKC').toLowerCase();
      return terms.every(t=>haystack.includes(t)||names.some(n=>canonical(n)===canonical(t)));
    };
    const issue=topic?{html:'',covered:[]}:focusIssue(value,terms);
    const changes=archiveChanges();
    const items=all.filter(x=>x.article&&matches(x)).map((x,index)=>({x,index,info:infoFor(x,changes,topic)}));
    // Keep the original indices for existing deep links. Only the displayed
    // order changes when the whole query is a company name or known alias.
    const exact=new Set();
    if(q&&!topic){
      const normalized=v=>String(v||'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
      const wanted=normalized(q);
      for(const {x} of items){
        if([x.company,x.display_name,...(x.aliases||[]),...(H.archiveNames?.(x.company)||[])].some(name=>normalized(name)===wanted))exact.add(x);
      }
    }
    const pending=topic?[]:all.filter(x=>!x.article&&matches(x));
    const target=/^journal-entry-\d+$/.test(p.target||'')?items[Number(p.target.slice(14))]:null;
    const recent=/^journal-recent-\d+$/.test(p.target||'')?items[Number(p.target.slice(15))]:null;
    const total=(group)=>selected&&group.length?'<small aria-hidden="true">'+group.length+'</small>':'';
    const tabs='<nav class="journal-tabs" aria-label="观察内容"><a href="#/observations" '+(!topic?'aria-current="page"':'')+'>企业观察'+total(value.companies)+'</a><a href="#/observations?view=topics" '+(topic?'aria-current="page"':'')+'>产业专题'+total(value.topics)+'</a>'+
      '<a href="'+esc(href('/weekly',{back:location.hash.slice(1)}))+'">收录分布</a></nav>';
    const toolbar='<div class="journal-toolbar">'+tabs+'<button type="button" class="journal-search-toggle" data-journal-search aria-label="搜索观察" aria-expanded="'+(p.q?'true':'false')+'">'+
      '<svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m16 16 5 5"/></svg></button></div>'+searchForm(p);
    let stories='',progressCount=0;
    const reports=!selected&&!topic&&q&&!issue.html&&!items.length?currentMatches(changes,terms):[];
    let jump=target||recent||p.target==='journal-recent'||p.target==='journal-top'?p.target:'';
    if(topic){
      const sorted=[...items].sort(recentFirst);
      stories='<h1 class="radar-sr-only">产业专题</h1>'+
        (items.length?'<header class="journal-section-heading journal-topic-archive"><h2>'+(selected?'精选专题':'专题回看')+'</h2><span>'+items.length+' 篇研究</span>'+monthJump(sorted,'产业专题')+'</header>'+storyList(sorted,true):'<div class="journal-empty"><p>没有找到相关专题。</p>'+(q?inNews(p.q):'')+'</div>');
    }else{
      const overview=!q,pairs=overview&&!selected?pairedResearch(items):new Map();
      const remaining=items.filter(e=>!pairs.has(canonical(e.x.company)));
      const groups=roles.map(([role,label])=>({role,label,entries:remaining.filter(e=>roleOf(e.x)===role).sort(recentFirst)})).filter(g=>g.entries.length);
      if(exact.size){
        for(const g of groups)g.entries.sort((a,b)=>Number(exact.has(b.x))-Number(exact.has(a.x)));
        groups.sort((a,b)=>Number(exact.has(b.entries[0].x))-Number(exact.has(a.entries[0].x)));
      }
      const known=new Set(items.map(e=>canonical(e.x.company)));
      const covered=new Set(issue.covered.flatMap(e=>[canonical(e.company),canonical(e.name)]));
      const leads=selected?[]:O.leadCandidates?.(value)||value.companies.filter(c=>c.role==='local_potential'&&c.has_reading===false);
      const progress=[...pending,...leads.filter(c=>!q||(O.matches?O.matches(c,q):matches(c)))].filter(c=>{
        const name=canonical(c.company);
        if(known.has(name)||(covered.has(name)&&isoDay(c.as_of)<=value.hangzhou.as_of))return false;
        known.add(name);return true;
      }).sort((a,b)=>isoDay(b.as_of).localeCompare(isoDay(a.as_of)));
      progressCount=progress.length;
      const showNavFirst=selected&&overview&&!!issue.html;
      if(!showNavFirst)stories+=issue.html;
      stories+=currentList(reports);
      if(/^journal-focus-\d+$/.test(p.target||'')&&issue.covered.includes(value.hangzhou?.entries[Number(p.target.slice(14))]))jump=p.target;
      if(!issue.html&&!items.length&&!progress.length&&!reports.length)stories+='<div class="journal-empty"><p>'+(q?'观察中没有找到相关内容。':'暂无企业研究。')+'</p>'+(q?inNews(p.q):'')+'</div>';
      const categories=groups.map(g=>[g.role,g.label]);
      if(pairs.size)categories.unshift(['recent','近期']);
      if(progress.length)categories.push(['leads','企业进展']);
      const shortLabels={leads:'简讯'};
      const groupId=role=>role==='recent'?'journal-recent':'journal-role-'+role;
      if(!jump&&categories.some(([role])=>role===p.role))jump=groupId(p.role);
      if(categories.length>1)stories+='<nav class="journal-categories" aria-label="企业分类">'+categories.map(([role,label],i)=>
        '<a data-journal-group="'+groupId(role)+'" aria-label="'+label+'" href="'+esc(href('/observations',{...(q?{q:p.q}:{}),role}))+'" '+(!i&&!showNavFirst?'aria-current="location"':'')+'>'+
        (shortLabels[role]?'<span>'+label+'</span><span class="journal-short">'+shortLabels[role]+'</span>':label)+'</a>').join('')+'</nav>';
      if(showNavFirst)stories+=issue.html;
      stories+=recentSection(pairs);
      if(overview&&!selected&&groups.length)stories+='<div class="journal-library">'+book+'<strong>企业研究库</strong><span>'+(pairs.size?'其余 ':'')+remaining.length+' 篇</span></div>';
      stories+=groups.map(({role,label,entries})=>{
        const list=storyList(entries,false,overview&&!selected);
        const open=expandedRoles.has(role);
        const toggle=list.includes('journal-index-row')?'<button type="button" data-journal-summaries="'+role+'" aria-pressed="'+open+'">'+(open?'收起摘要':'显示摘要')+'</button>':'';
        return '<section class="journal-group" id="journal-role-'+role+'"><header class="journal-section-heading">'+
          '<h2>'+label+'</h2><span data-journal-position>'+entries.length+' 篇研究</span>'+toggle+monthJump(entries,label)+'</header>'+list+'</section>';
      }).join('');
      if(overview&&watch)stories+=otherCompanies(watch,known);
      if(!selected)stories+=leadList(progress,p);
      if(selected&&overview&&value.topics.length)stories+='<a class="journal-next-topic" href="#/observations?view=topics">阅读产业专题 →</a>';
      if(q&&!items.length&&(progress.length||reports.length))stories+='<div class="journal-empty">'+inNews(p.q)+'</div>';
    }
    if(jump){
      const key=location.hash;
      requestAnimationFrame(()=>{
        if(location.hash!==key)return;
        const target=document.getElementById(jump);
        if(target&&jump.startsWith('journal-focus-'))target.open=true;
        target?.scrollIntoView({behavior:'instant',block:'start'});
      });
    }
    return '<section class="journal-hub" id="journal-top">'+(!topic?'<h1 class="radar-sr-only">企业观察</h1>':'')+toolbar+updateNotice()+
      (q?'<p class="journal-search-result">“'+esc(p.q)+'”'+(issue.covered.length?' · '+issue.covered.length+' 家跟踪':'')+(items.length?' · '+items.length+' 篇研究':'')+(reports.length?' · '+reports.length+' 条动态':progressCount?' · '+progressCount+' 家有进展':'')+'<a href="'+(topic?'#/observations?view=topics':'#/observations')+'">清除搜索</a></p>':'')+stories+'</section>';
  };
  function readingMinutes(article){return Math.max(2,Math.ceil(([article.deck,...article.sections.flatMap(s=>s.paragraphs)].reduce((n,p)=>n+p.text.length,0))/400));}
  function renderArticle(x,topic,p,value){
    const article=x.article;
    if(!article)return '<div class="journal-empty">'+(topic?'<p>研究正文正在更新。</p>':'<p>'+esc(x.display_name||x.company)+' 暂无研究文章。</p><a href="'+esc(companyPath(x.company))+'">查看企业进展 →</a>')+
      '<a href="'+esc(href('/observations',topic?{view:'topics'}:{}))+'">返回'+(topic?'产业专题':'企业观察')+' →</a></div>';
    const info=infoFor(x,archiveChanges(),topic);
    const sources=info.sources,sourceIndex=new Map(sources.map((s,i)=>[s.id,i+1]));
    const references=block=>'<sup class="journal-refs">'+(block.evidence_ids||[]).map(id=>sourceIndex.has(id)?'<a href="#journal-source-'+sourceIndex.get(id)+'" data-journal-source="'+sourceIndex.get(id)+'" aria-label="查看依据 '+sourceIndex.get(id)+'">'+sourceIndex.get(id)+'</a>':'').join('')+'</sup>';
    const sectionId=i=>'journal-section-'+i;
    const prose=article.sections.map((s,i)=>'<section id="'+sectionId(i)+'"><h2 tabindex="-1">'+esc(s.heading)+'</h2>'+s.paragraphs.map(b=>'<p>'+esc(b.text)+references(b)+'</p>').join('')+'</section>').join('');
    const revision=topic&&Number(x.revision)>1&&x.presentation?.update_summary?'<aside class="journal-revision journal-article-revision"><span>本次更新</span>'+esc(x.presentation.update_summary)+'</aside>':'';
    const names=topic?x.companies:[x.company];
    const history=topic&&x.research_history?.length?'<details class="journal-sources journal-research-history"><summary>历次研究判断 <span>'+x.research_history.length+' 次</span></summary><ol>'+[...x.research_history].reverse().map(h=>'<li><small>'+esc(String(h.updated_at||h.as_of||'').slice(0,10))+' · 第 '+Number(h.revision)+' 版</small><p>'+esc(h.thesis?.text||'')+'</p></li>').join('')+'</ol></details>':'';
    const directory='<aside class="journal-directory"><p>本文</p><nav aria-label="文章目录">'+article.sections.map((s,i)=>'<a href="#'+sectionId(i)+'" data-journal-section="'+sectionId(i)+'" '+(i===0?'aria-current="location"':'')+'>'+esc(s.heading)+'</a>').join('')+'</nav><div class="journal-directory-context"><span>'+(topic?'涉及企业':'企业进展')+'</span>'+names.map(n=>'<a href="'+esc(companyPath(n))+'">'+esc(O.displayName(n))+' →</a>').join('')+'</div></aside>';
    const sourceList='<details id="journal-sources" class="journal-sources"><summary>来源与资料说明 <span>'+sources.length+' 条</span></summary>'+(article.notes||[]).map(n=>'<p>'+esc(n.text)+references(n)+'</p>').join('')+'<ol>'+sources.map((s,i)=>'<li id="journal-source-'+(i+1)+'">'+(H.safeURL(s.link)?'<a href="'+esc(H.safeURL(s.link))+'" target="_blank" rel="noopener noreferrer">'+esc(s.article_title||s.event_headline||s.source||'原始资料')+'</a>':esc(s.article_title||s.event_headline||'已收录资料'))+'<small>'+esc(s.source||'原始来源')+(sourceDate(s)?' · '+esc(sourceDate(s)):'')+'</small></li>').join('')+'</ol></details>';
    const sectorKey=String(x.sector||'').split(/[／/]/)[0];
    const relatedTopics=curated(value).topics;
    const peers=topic?relatedTopics.filter(t=>t.topic_id!==x.topic_id&&t.status!=='archived'&&(t.companies.some(n=>x.companies.includes(n))||(sectorKey&&t.sector.split(/[／/]/)[0]===sectorKey))).slice(0,2):relatedTopics.filter(t=>t.status!=='archived'&&t.companies.some(n=>canonical(n)===canonical(x.company))).slice(0,2);
    const related=peers.length?'<section class="journal-related"><h2>延伸阅读</h2>'+peers.map(t=>'<a href="'+esc(articleLink(t,true))+'"><span>'+esc(t.sector)+'</span><h3>'+esc(previewTitle(t))+'</h3><p>'+esc(previewDeck(t,true))+'</p></a>').join('')+'</section>':'';
    const back=/^\/(?:observations|today|company|calendar|weekly|briefing|topic)?(?:\?|$)/.test(p.back||'')?p.back:(topic?'/observations?view=topics':'/observations');
    const backRoute=back.split('?')[0],backLabel=backRoute==='/observations'?(new URLSearchParams(back.split('?')[1]||'').get('view')==='topics'?'产业专题':'企业观察'):({'/':'主页','/today':'动态','/company':'企业进展','/calendar':'日历','/weekly':'收录分布','/briefing':'简报','/topic':'上一篇观察'})[backRoute]||(topic?'产业专题':'企业观察');
    current={title:article.title,text:article.deck.text,url:location.href.split('#')[0]+href('/topic',topic?{id:x.topic_id}:{company:x.company})};
    document.title=article.title+'｜寻龙雷达';
    return '<article class="journal-reading">'+updateNotice()+'<div class="journal-breadcrumb"><a href="#'+esc(back)+'">← '+esc(backLabel)+'</a><span>'+esc(topic?'':(x.display_name||x.company))+'</span></div><header class="journal-article-head"><p class="journal-eyebrow">'+esc(topic?'产业专题 · '+x.sector:'企业观察')+'</p><h1>'+esc(previewTitle(x))+'</h1><div class="journal-byline"><span>寻龙研究</span><span>'+readingMinutes(article)+' 分钟阅读</span>'+dateLine(info)+'</div>'+newerLink(x,info,true)+revision+'<p class="journal-deck">'+esc(article.deck.text)+references(article.deck)+'</p></header>'+picture(x,'journal-article-picture')+'<div class="journal-layout"><div class="journal-prose">'+prose+(imageOf(x)?'<p class="journal-art-credit">配图为产业场景示意</p>':'')+sourceList+history+'</div>'+directory+'</div>'+related+'<footer class="journal-article-end"><a href="#'+esc(back)+'">返回'+esc(backLabel)+' →</a>'+(topic?'':'<a href="'+esc(companyPath(x.company))+'">企业进展 →</a>')+'</footer></article>';
  }
  O.topic=function(value,p){
    const topic=!p.company,x=topic?value.topics.find(t=>t.topic_id===p.id):
      value.companies.find(c=>c.article&&c.company===p.company)||
      value.companies.find(c=>c.article&&canonical(c.company)===canonical(p.company))||
      value.companies.find(c=>c.company===p.company);
    if(!x){
      if(!topic)return '<div class="journal-empty"><p>没有找到这家企业的研究文章。</p><a href="'+esc(companyPath(p.company))+'">查看企业进展 →</a></div>';
      return oldTopic(value,p);
    }
    return renderArticle(x,topic,p,value);
  };
  O.sharePayload=function(){return Router.getRoute()==='/topic'&&current?current:oldShare();};
  const oldRelated=O.related;
  O.related=function(name){const topics=window.RadarData?.manifest?.company_observations?.[H.canonical(name)];if(!topics?.length)return oldRelated(name);return '<section class="radar-related-observations"><span>相关观察</span>'+topics.map(t=>'<a href="'+esc(href('/topic',{id:t.id,back:location.hash.slice(1)}))+'">'+esc(t.title||t.question)+' →</a>').join('')+'</section>';};
  document.addEventListener('change',e=>{
    if(e.target.id==='journal-week-picker')Router.navigate(e.target.value);
    if(e.target.matches?.('select.journal-month')){
      const item=document.getElementById(e.target.value);
      if(item){
        document.querySelector('.journal-story.is-month-start')?.classList.remove('is-month-start');
        item.classList.add('is-month-start');
        item.scrollIntoView({behavior:'instant',block:'start'});
        item.querySelector('a')?.focus({preventScroll:true});
      }
      if(!item)e.target.value='';
    }
    if(e.target.id==='journal-sector'){
      const field=e.target.value,q=Router.getQueryParams().q;
      const hash=href('/observations',{...(q?{q}:{}),...(field?{progressField:field}:{})});
      window.RadarReading.replaceRoute(hash);
      document.querySelectorAll('.journal-lead').forEach(a=>{
        a.hidden=!!field&&!JSON.parse(a.dataset.sectors).includes(field);
        const name=new URLSearchParams(a.hash.split('?')[1]).get('name');
        a.href=companyPath(name);
      });
    }
  });
  // A deep-link target is a landing point, not an instruction to keep jumping
  // there. Leaving the list must save the reader's actual position, including
  // after manual scrolling or switching sections. Preserve queries and filters.
  function releaseLandingPoint(){
    if(Router.getRoute()!=='/observations')return;
    const query=new URLSearchParams(location.hash.split('?')[1]||'');
    if(!query.has('target')&&!query.has('role'))return;
    query.delete('target');query.delete('role');
    window.RadarReading.replaceRoute('#/observations'+(query.toString()?'?'+query:''));
  }
  // A citation is a temporary reading position, not a new article route.
  // Keep the precise occurrence: a source can be cited in multiple paragraphs.
  let citation=null,serial=0;
  function revealCitation(c){
    c.details.open=true;
    c.node.append(c.button);
    c.node.scrollIntoView({behavior:'instant',block:'center'});
    (c.node.querySelector('a')||c.button).focus({preventScroll:true});
    c.visible=true;
  }
  function restoreCitation(c){
    if(!c.visible||!c.origin.isConnected||c.hash!==location.hash)return;
    c.visible=false;
    c.button.remove();
    c.details.open=c.wasOpen;
    c.origin.focus({preventScroll:true});
    window.scrollBy({top:c.origin.getBoundingClientRect().top-c.offset,behavior:'instant'});
  }
  function returnToText(){
    const c=citation;
    if(!c?.visible||!c.origin.isConnected||c.hash!==location.hash)return;
    if(c.token&&window.history.state?.radarCitation===c.token)window.history.back();
    else restoreCitation(c);
  }
  function showCitation(origin){
    const id=origin.dataset.journalSource;
    if(!/^\d+$/.test(id))return;
    const inline=origin.closest('.journal-feed-article');
    const article=inline||origin.closest('.journal-reading');
    const node=article?.querySelector(inline?'[data-journal-reference="'+id+'"]':'#journal-source-'+id);
    const details=node?.closest('details.journal-sources');
    if(!details||!article.contains(details))return;
    const history=window.history;
    const same=citation?.visible&&citation.hash===location.hash&&citation.origin.isConnected;
    if(same&&origin.closest('.journal-sources')===citation.details){
      // A note inside the source list should still lead back to the prose.
      citation.button.remove();
      citation.node=node;
      revealCitation(citation);
      return;
    }
    const button=document.createElement('button');
    button.className='journal-cite-back';button.type='button';
    button.textContent=origin.closest('.journal-sources')?'↑ 返回注释':'↑ 返回正文';
    button.addEventListener('click',returnToText);
    const c={origin,node,details,button,hash:location.hash,wasOpen:details.open,
             offset:origin.getBoundingClientRect().top,token:null};
    if(same){
      citation.button.remove();
      if(citation.details===details)c.wasOpen=citation.wasOpen;
      c.token=citation.token;
    }else if(history?.pushState&&!history.state?.radarSheet){
      // Keep the same hash so the router does not remount the article.
      const token=Date.now()+'-'+(++serial);
      try{history.pushState({...history.state,radarCitation:token},'',location.href);c.token=token;}
      catch{} // A local return still works if the browser prohibits pushState.
    }
    citation=c;
    revealCitation(c);
  }
  window.addEventListener('popstate',event=>{
    const c=citation;
    if(!c?.token||!c.origin.isConnected||c.hash!==location.hash||event.state?.radarSheet)return;
    if(event.state?.radarCitation===c.token){
      if(!c.visible)revealCitation(c);
    }else if(c.visible)restoreCitation(c);
  });
  window.addEventListener('hashchange',()=>{if(citation&&citation.hash!==location.hash)citation=null;});

  document.addEventListener('click',e=>{
    if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0&&e.target.closest('.journal-hub a[href^="#/"]')){
      releaseLandingPoint();
    }
    const summaries=e.target.closest('[data-journal-summaries]');
    if(summaries){
      const role=summaries.dataset.journalSummaries,group=summaries.closest('.journal-group');
      const line=summaries.closest('header').getBoundingClientRect().bottom;
      const row=[...group.querySelectorAll('.journal-story')].find(node=>node.getBoundingClientRect().bottom>line);
      const before=row?.getBoundingClientRect().top,open=!expandedRoles.has(role);
      if(open)expandedRoles.add(role);else expandedRoles.delete(role);
      summaries.setAttribute('aria-pressed',String(open));summaries.textContent=open?'收起摘要':'显示摘要';
      if(row)window.scrollBy({top:row.getBoundingClientRect().top-before,behavior:'instant'});
      return;
    }
    const group=e.target.closest('[data-journal-group]');
    if(group&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
      const node=document.getElementById(group.dataset.journalGroup);
      if(node){
        e.preventDefault();
        if(node.id==='journal-recent')window.scrollTo({top:0,behavior:'instant'});
        else node.scrollIntoView({behavior:'instant',block:'start'});
        const title=node.querySelector('h2,h3');title.tabIndex=-1;title.focus({preventScroll:true});
        activeSection();
      }
      return;
    }
    const search=e.target.closest('[data-journal-search]');if(search){const form=document.getElementById('radar-observation-search');if(form){form.hidden=!form.hidden;search.setAttribute('aria-expanded',String(!form.hidden));if(!form.hidden)form.querySelector('input')?.focus();}return;}

    const section=e.target.closest('[data-journal-section]');
    if(section){e.preventDefault();document.getElementById(section.dataset.journalSection)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'});document.getElementById(section.dataset.journalSection)?.querySelector('h2')?.focus({preventScroll:true});return;}
    const source=e.target.closest('[data-journal-source]');
    if(source){
      e.preventDefault();
      showCitation(source);
    }
  });
  // The heading stays pinned while reading a long category. Binary search
  // uses the actual card bounds so changing font size or expanding summaries
  // cannot change the reported position to that of an unrelated article.
  function readingPosition(group){
    if(!group)return;
    const heading=group.matches('.journal-topic-archive')?group:group.querySelector('.journal-section-heading');
    const label=heading?.querySelector('[data-journal-position]');
    const picker=heading?.querySelector('.journal-month');
    if(!label&&!picker)return;
    const items=heading.nextElementSibling?.children;
    if(!items?.length)return;
    let lo=0,hi=items.length;
    const edge=heading.getBoundingClientRect().bottom+1;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(items[mid].getBoundingClientRect().bottom<=edge)lo=mid+1;
      else hi=mid;
    }
    const title=lo?Math.min(lo+1,items.length)+' / '+items.length+' 篇':items.length+' 篇研究';
    if(label&&label.textContent!==title)label.textContent=title;
    if(picker){
      let option=0;
      // Use the rendered boundaries rather than source order, including
      // when two cards from different months share a desktop row.
      for(let j=1;j<picker.options.length;j++){
        const first=document.getElementById(picker.options[j].value);
        if(!first||first.getBoundingClientRect().top>edge+12)break;
        option=j;
      }
      if(picker.selectedIndex!==option)picker.selectedIndex=option;
    }
  }
  let scheduled=false;
  function activeSection(){
    scheduled=false;
    const categories=document.querySelectorAll('[data-journal-group]');
    if(categories.length){
      const focus=document.querySelector('.journal-focus');
      let active=focus&&focus.getBoundingClientRect().bottom>145?null:categories[0];
      for(const a of categories)if(document.getElementById(a.dataset.journalGroup)?.getBoundingClientRect().top<170)active=a;
      if(active)readingPosition(document.getElementById(active.dataset.journalGroup));
      categories.forEach(a=>{
        if(a===active){if(!a.hasAttribute('aria-current'))a.setAttribute('aria-current','location');}
        else if(a.hasAttribute('aria-current'))a.removeAttribute('aria-current');
      });
    }
    if(!categories.length)readingPosition(document.querySelector('.journal-topic-archive,.journal-group'));
    const sections=[...document.querySelectorAll('.journal-prose>section')];if(!sections.length)return;
    let active=sections[0].id;for(const section of sections)if(section.getBoundingClientRect().top<170)active=section.id;
    document.querySelectorAll('[data-journal-section]').forEach(a=>{if(a.dataset.journalSection===active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');});
  }
  window.addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(activeSection);}},{passive:true});
})();
