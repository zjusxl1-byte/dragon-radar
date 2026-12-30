/* Integrate reading flows while preserving the original cards and government briefings. */
(function () {
  'use strict';
  const A=window.RadarHistory;
  const esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const params=()=>Router.getQueryParams();
  function routeTitle(route,p,m){
    const suffix='｜寻龙雷达';
    if(route==='/briefing'){
      const type=p.type||'weekly',aliases=m.briefing_aliases||{};
      const id=p.id||(m.briefings?.[type]||[]).find(id=>!aliases[id]);
      return (type==='monthly'?'月简报':'周简报')+(id?' '+(aliases[id]||id):'')+suffix;
    }
    if(route==='/company'){
      const name=window.RadarObservations?.displayName(A.canonical(p.name||''))||A.canonical(p.name||'');
      return (name?name+'｜':'')+'企业档案'+suffix;
    }
    if(route==='/topic')return (p.company?'企业观察':'产业专题')+suffix;
    if(route==='/observations')return (p.view==='topics'?'产业专题':p.view==='leads'?'进展线索':'企业观察')+suffix;
    return ({'/':'寻龙雷达 - 杭州未来"六小龙"发现系统','/today':'企业动态'+suffix,'/calendar':'采集日历'+suffix,'/weekly':'收录分布'+suffix})[route]||'寻龙雷达';
  }
  const shanghaiDay=()=>A.shanghaiClock().toISOString().slice(0,10);
  function editionNotice(data){
    const notes=[];
    if(data.today<shanghaiDay())notes.push('最新一期为 '+data.today+'，今日数据尚未发布。');
    if(data.dailyLoadError)notes.push((data.dailyLoadError==='timeout'?'完整日报读取超时':'暂时无法读取完整日报')+'，首页仅显示目录摘要。');
    const retry=data.dailyLoadError?' <button type="button" class="radar-retry" onclick="location.reload()">重新加载</button>':'';
    return notes.length?'<p class="radar-edition-note" role="status">'+esc(notes.join(' '))+retry+'</p>':'';
  }
  function briefingNotice(type,available,id,now=Date.now()){
    if(!A.expectedBriefing)return '';
    const label=type==='monthly'?'月报':'周报',due=A.expectedBriefing(type,now);
    if(id===due||available.some(value=>value.replace(/^(\d{4})-(\d{2})$/,'$1-M$2')===due))return '';
    return '<p class="radar-edition-note" role="status">'+esc(due)+' '+label+'尚未刊出。'+(id?'当前显示 '+esc(id)+'。':'')+'</p>';
  }
  function timingLine(row,digest=false){
    const timing=A.eventTiming(row,row.date||window.RadarData.manifest?.today);
    const parts=[timing.event?(timing.kind==='plan'?'计划 ':'事件 ')+timing.event:'',timing.published?'报道 '+timing.published:''].filter(Boolean);
    // Quote an explicit announcement in the opening clause. Never turn the
    // date of the article (or a future plan) into a verified event date.
    if(!row._radarSnapshot&&timing.kind==='unknown'){
      const text=String(row.event_desc||row.title||'').trim(),name=row.company||row.company_name||'';
      const clause=(name&&text.startsWith(name)?text.slice(name.length):text).split(/[。；！？]/)[0];
      const match=clause.match(/^((?:\d{4}年)?(?:1[0-2]|0?[1-9])月(?:3[01]|[12]\d|0?[1-9])日)(?:[，,][^。，,；！？]{1,22})?(宣布|发布|披露)/);
      if(match&&!/计划|预计|拟|将|有望|或于/.test(match[0]))
        return '<div class="radar-edition-dates"><span>据报道，'+esc(match[1]+match[2])+'</span>'+parts.map(text=>'<span>'+esc(text)+'</span>').join('')+'</div>';
    }
    // A press date is not necessarily the milestone date. Show only
    // what was verified on the digest and keep full timing in the archive.
    if(digest&&row.hz_focus&&timing.kind==='unknown')return timing.published
      ?'<div class="radar-edition-dates"><span>报道 '+esc(timing.published)+'</span></div>':'';
    return '<div class="radar-edition-dates"><span class="is-'+timing.kind+'">'+esc(timing.label)+'</span>'+
      parts.map(text=>'<span>'+esc(text)+'</span>').join('')+'</div>';
  }
  const routeLink=(route,q={})=>'#'+route+(Object.keys(q).length?'?'+new URLSearchParams(q):'');
  let historyPromise,historyRows,renderSequence=0,filterSequence=0,currentRows=[],visibleCount=20,activeKey='',filterTimer,pendingReadingRestore=null;
  const screenStates=new Map();
  // An explicit reading link overrides a previously closed reader. Back/forward
  // still restores the saved screen because it does not produce a link click.
  document.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const anchor=event.target.closest('a[href]');
    if(!anchor||window.RadarComponents?.handles(anchor))return;
    const [path,query]=anchor.hash.slice(1).split('?');
    if(path==='/company'&&new URLSearchParams(query).get('reading')==='1'){
      const saved=screenStates.get(anchor.hash);if(saved)saved.aiOpen=true;
    }
  },true);

  const dataRequests=new Map(),companyRequests=new Map();
  function reuseRequest(cache,key,load){
    if(cache.has(key))return cache.get(key);
    const pending=Promise.resolve().then(load).catch(error=>{cache.delete(key);throw error;});
    cache.set(key,pending);
    if(cache.size>32)cache.delete(cache.keys().next().value);
    return pending;
  }
  const field=id=>document.getElementById(id);
  const safeBack=value=>/^\/(?:today|company|calendar|weekly|briefing|observations|topic)?(?:\?|$)/.test(value||'')?value:'/today';
  function companyLink(name){return routeLink('/company',{name:A.canonical(name),back:safeBack(location.hash.slice(1)||'/')});}
  function readHistory(){
    if(!historyPromise){
      const light=window.RadarData.manifest.history_search_version,version=light||window.RadarData.manifest.history_version||'';
      historyPromise=fetch('./data/'+(light?'history-search':'company-history')+'.json?v='+encodeURIComponent(version)).then(r=>{if(!r.ok)throw Error('历史记录暂时无法读取');return r.json();}).then(h=>{historyRows=A.rows(h).map(r=>light?{...r,previewOnly:true}:r);return historyRows;}).catch(e=>{historyPromise=null;throw e;});
    }
    return historyPromise;
  }
  function readCompany(name){
    const canonical=A.canonical(name),versions=window.RadarData.manifest.company_history_buckets||{};
    const keys=[...new Set(A.archiveNames(name).map(A.bucket))],matches=r=>A.canonical(r.company)===canonical;
    if(historyRows&&!window.RadarData.manifest.history_search_version)return Promise.resolve(historyRows.filter(matches));
    if(keys.some(k=>!versions[k]))return readHistory().then(records=>records.filter(matches));
    return Promise.all(keys.map(key=>reuseRequest(companyRequests,key+':'+versions[key],()=>
      fetch('./data/companies/'+key+'.json?v='+encodeURIComponent(versions[key])).then(response=>{
        if(!response.ok)throw Error('企业记录暂时无法读取，请重试');
        return response.json();
      }).then(A.rows)))).then(groups=>A.orderHistory(groups.flat().filter(matches)));
  }
  const originalLoad=loadDailyData;
  loadDailyData=function(day,options={}){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return Promise.reject(Error('日期格式不正确'));
    const p=params(),explicit=options.snapshot===false?'':(Router.getRoute()==='/today'&&p.date===day&&p.v),
      version=explicit||window.RadarData.manifest?.daily_versions?.[day];
    const project=data=>A.currentDaily(data,{snapshot:!!explicit,day,sourceVersion:options.sourceVersion??version});
    if(!version){
      if(window.RadarData.manifest?.daily_versions)return Promise.reject(Error(day+' 暂无已发布版本'));
      return reuseRequest(dataRequests,'day:'+day,()=>originalLoad(day)).then(project);
    }
    if(typeof version!=='string'||!/^[a-f0-9]{64}$/.test(version))return Promise.reject(Error('版本链接不正确'));
    // Old shares retain their source version; public snapshots may omit metadata.
    const snapshot=window.RadarData.manifest?.snapshot_versions?.[day]?.[version]??version;
    if(typeof snapshot!=='string'||!/^[a-f0-9]{64}$/.test(snapshot))return Promise.reject(Error('版本链接不正确'));
    // Cache raw snapshots; current views and fixed shares derive separate copies.
    return reuseRequest(dataRequests,'day:'+day+':'+snapshot,()=>readRadarJSON('./data/releases/'+day+'/'+snapshot+'.json','该期内容暂时无法读取，请稍后重试',20000)).then(project);
  };
  const originalWeeklyLoad=loadWeeklyData,originalBriefingLoad=loadBriefingData;
  loadWeeklyData=week=>reuseRequest(dataRequests,'week:'+week,()=>originalWeeklyLoad(week));
  loadBriefingData=(type,id)=>reuseRequest(dataRequests,'brief:'+type+':'+id+':'+(params().original==='1'?'original':'latest:'+Math.floor(Date.now()/60000)),()=>originalBriefingLoad(type,id));
  function trackButton(name){return '<a class="radar-track" href="'+esc(companyLink(name))+'" aria-label="查看'+esc(name)+'历次进展">历次进展</a>';}
  function readingBadge(name){return window.RadarInterpretation?.badge(name,safeBack(location.hash.slice(1)||'/'))||'';}
  function originTitle(title){return title?'<details class="radar-original-source"><summary>原文标题</summary><p>'+esc(title)+'</p></details>':'';}
  function extendCard(html,item,compact){
    const name=item._radarRawName||item.company_name||item.company||'';
    if(A.region(item)==='海外')html=html.replace(/全国标杆/g,'海外参考').replace(/🌐标杆/g,'🌐海外');
    if(compact){return html.replace(/onclick="Router.navigate\([^\n]*?\)"/,'role="link" tabindex="0" data-company-card="'+esc(name)+'"');}
    html=html.replace('class="scroll-margin ','class="scroll-margin radar-overview-card ');
    html=html.replace('<div class="flex flex-col items-end shrink-0">','<div class="radar-overview-score flex flex-col items-end shrink-0"><span class="radar-score-label">当期评分</span>');
    const facts=item.event_desc||item.reason||'',caption=timelineEventText({...item,title:facts}).headline;
    html=html.replace(/(<div class="mb-(?:2|3) text-\[14px\][^"]*border-l-\[3px\][^"]*">)[\s\S]*?<\/div>/,(_,start)=>start+(item._radarEscaped?caption:esc(caption))+'</div>');
    if(!item._radarDetails){
      if(facts.length>110)html=html.replace(/<div class="mb-3\.5 text-\[13px\] text-gray-600 leading-relaxed text-justify">([\s\S]*?)<\/div>/,
        '<details class="radar-overview-facts"><summary aria-label="展开'+esc(name)+'的完整事实"><span class="radar-overview-facts-text">$1</span><span class="radar-facts-expand">展开事实 ↓</span><span class="radar-facts-collapse">收起事实 ↑</span></summary></details>');
      const origin=originTitle(item.event_description||item.article_title||item.title||'');
      html=html.replace('<div class="flex items-center gap-2 mt-4',origin+'<div class="flex items-center gap-2 mt-4');
    }
    html=html.replace('<div class="flex flex-wrap gap-1.5 mb-3.5">','<div class="radar-event-tags flex flex-wrap gap-1.5 mb-3.5">');
    html=html.replace('rounded bg-[#F4F6FB] text-[#4A6495]','rounded radar-tag-sector bg-[#F4F6FB] text-[#4A6495]');
    html=html.replace(/(<span class="[^"]*">📰 [\s\S]*?<\/span>)/,'<div class="radar-source-row">$1'+trackButton(name)+readingBadge(name)+'</div>');
    html=html.replace('<div class="mb-3 ml-2 flex justify-between items-start"><div>','<div class="mb-3 ml-2 flex justify-between items-start"><div class="min-w-0 flex-1 pr-2">');
    if(!item._radarDetails)html=html.replace('<div class="radar-event-tags ',timingLine(item)+'<div class="radar-event-tags ');
    else if(Router.getRoute()==='/company')html=html.replace('<div class="flex items-center gap-2 mt-4',timingLine(item)+'<div class="flex items-center gap-2 mt-4');
    return html.replace(/(<div id="[^"]+"[^>]*>)/,'$1<span class="radar-event-anchor" id="'+A.anchor(item)+'" aria-hidden="true"></span>');
  }
  const card=renderCompanyCard,negative=renderNegativeCard;
  renderCompanyCard=function(item,index,compact){return extendCard(card.apply(this,arguments),item,compact);};
  renderNegativeCard=function(item,compact){return extendCard(negative.apply(this,arguments),item,compact);};
  // This live reader aid is outside the signed report. Count entries by
  // their first day in the public archive, never by incorporation or event date.
  function briefingDirectory(data,html){
    const {start_date:from,end_date:to,report_id:id,report_type:type}=data.summary||{};
    if(![from,to].every(t=>/^\d{4}-\d\d-\d\d$/.test(t))||from>to||data._briefingOriginal)return html;
    const m=window.RadarData.manifest, first=m.company_first_seen||{},keys=new Map();
    for(const [track,list] of [['杭州观察',data.hangzhou_top],['全国标杆',data.national_top]]){
      for(const r of list||[]){
        const raw=r.company_name||r.company, name=A.canonical(raw), seen=first[name]||first[r.company_canonical_name]||first[raw];
        const known=r.identity_status!=='ambiguous'&&!r.identity_conflict&&/^\d{4}-\d\d-\d\d$/.test(seen)&&seen<=to;
        const group=!known?'首见待核':seen<from?'持续跟踪':'本期首见';
        const href=known?companyLink(raw):routeLink('/today',{search:'all',q:raw,from,to});
        if(!keys.has(group))keys.set(group,[]);
        keys.get(group).push('<li><a href="'+esc(href)+'"><b>'+esc(raw)+'</b><small>'+track+(known?' · 首次收录 '+esc(seen):' · 查阅记录')+' ↗</small></a></li>');
      }
    }
    if(!keys.size)return html;
    const groups=['本期首见','持续跟踪',...(keys.has('首见待核')?['首见待核']:[])];
    const list=groups.map(k=>'<span>'+k+' <b>'+(keys.get(k)?.length||0)+'</b></span>').join('');
    const content=groups.map(k=>keys.has(k)?'<h4>'+k+'</h4><ul>'+keys.get(k).join('')+'</ul>':'').join('');
    const directory='<details class="rd-brief"><summary><b>入选企业</b>'+list+'</summary><p>按当前档案的首次收录日期分组。点击企业名查看历次进展。</p>'+content+
      '<a href="'+esc(routeLink('/today',{search:'all',from,to}))+'">浏览同期全部动态 →</a></details>';
    const start=html.indexOf('<div class="h-[2px] w-full bg-red-600');
    return start<0?directory+html:html.slice(0,start)+directory+html.slice(start);
  }
  function trackLinks(rows,heading){
    if(!rows?.length)return '';
    return '<section class="rd-more" data-reader-track><h3>'+esc(heading)+'</h3><ul>'+rows.map(([day,title,view])=>
      '<li class="rd-entry"><a class="rd-fact" href="'+esc(routeLink('/',{date:day,view}))+'">'+esc(title)+'</a><small>'+esc(day)+(view==='watch'?' · 跟踪依据':' · 共同参与')+'</small></li>').join('')+'</ul></section>';
  }
  function watchDirectory(m){
    const days=Object.entries(m.reader_tracks||{}).flatMap(([name,rows])=>rows.filter(x=>x[2]==='watch').map(([day,title])=>[day,title,name]));
    if(!days.length)return '';
    days.sort((a,b)=>b[0].localeCompare(a[0]));
    const seen=new Set();
    const recent=days.filter(([, ,name])=>{const k=A.canonical(name);if(seen.has(k))return false;seen.add(k);return true;}).slice(0,5);
    return '<section class="rd-more" data-reader-track><h3>最近补充的企业跟踪依据</h3><ul>'+recent.map(([day,title,name])=>
      '<li class="rd-entry"><div><a class="rd-name" href="'+esc(companyLink(name))+'">'+esc(name)+'</a><span>'+esc(day)+'</span></div>'+
      '<a class="rd-fact" href="'+esc(routeLink('/',{date:day,view:'watch'}))+'">'+esc(title)+'</a></li>').join('')+'</ul></section>';
  }
  function editionDigest(data,edition,day){
    const d=A.digest(edition.targets||[],edition.negatives||[],day);
    const tracked=A.digest(edition.radar_watch||[],[],day).all;
    const company=r=>r.company_name||r.company||'主体待核';
    // Keep the evidence row, including its own link, partners and anchor. The
    // unit readers browse is a company in this edition, even after an addition.
    const all=[...d.all,...tracked].map((p,i)=>({...p,
      local:p.conflict||p.row.geography?.geography_status==='conflict'?p.local:
        p.local==='subject'||p.local==='link'?p.local:p.row.hz_focus?.area||p.local,
      subject:p.conflict?'conflict:'+i:'subject:'+(p.row.reading_group||p.entity)}));
    function bySubject(items){
      const groups=new Map();
      for(const item of items){
        if(!groups.has(item.subject))groups.set(item.subject,[]);
        groups.get(item.subject).push(item);
      }
      return [...groups.values()];
    }
    for(const group of bySubject(all)){
      const stage=group.some(p=>p.row.follow===true||p.stage==='follow'||p.row.prior?.some(h=>h.day<day))?'follow':
        group.some(p=>p.row.follow===false||p.stage==='first')?'first':'unknown';
      group.forEach(p=>{p.stage=p.conflict?'unknown':stage;});
    }
    const news=all.slice(0,d.all.length);
    const capital=p=>[p.row,...(p.row.additional||[])].some(r=>/融资|IPO|上市/i.test(r.capital||r.event_type||''));
    const entries={picks:news,subjects:all,watch:all.slice(news.length),local:all.filter(p=>p.local),
      first:all.filter(p=>p.stage==='first'),follow:all.filter(p=>p.stage==='follow'),unknown:all.filter(p=>p.stage==='unknown'),
      recent:news.filter(p=>p.timing.kind==='recent'),capital:news.filter(capital)};
    // Give distinct local discoveries space before repeating one source list.
    // No quotas: every company and every event remains directly readable.
    const place=p=>({subject:0,link:1,hint:2})[p.local]??3;
    const tier=p=>p.row.lens==='watch'?3:p.timing.kind==='history'?2:p.local?0:1;
    const order=(a,b)=>tier(a)-tier(b)||place(a)-place(b)||
      Number(b.stage==='first')-Number(a.stage==='first')||
      Number(b.timing.kind==='recent')-Number(a.timing.kind==='recent')||
      Number(b.row.event_signal==='major')-Number(a.row.event_signal==='major')||Number(!!a.row.reading_group)-Number(!!b.row.reading_group);
    function layout(items){
      const seen=new Map();
      return bySubject([...items].sort(order)).map(group=>{
        const lead=group[0],article=lead.article,n=seen.get(article)||0;
        seen.set(article,n+1);
        return {group,lead,n};
      }).sort((a,b)=>tier(a.lead)-tier(b.lead)||a.n-b.n||order(a.lead,b.lead));
    }
    const past=day!==data.today;
    const entityCount=items=>bySubject(items).length;
    const total=d.all.length+d.risks.length;
    const url=view=>routeLink('/',{...(past?{date:day}:{}),...(view==='picks'?{}:{view})});
    const view=params().view||'picks';
    const dailyCount=entityCount(news),subjectCount=entityCount(all),supplement=subjectCount-dailyCount;
    const views=[['picks','日报',dailyCount],['local','杭州线索',entityCount(entries.local)],
      ['first','首次收录',entityCount(entries.first)],['follow','持续跟踪',entityCount(entries.follow)]];
    const active=Object.prototype.hasOwnProperty.call(entries,view)||view==='risk'?view:'picks';
    const stage={first:'首次收录',follow:'持续跟踪',unknown:'首见待核'};
    function relationship(p){
      const r=p.row,text=[r.event_desc,r.event_headline,r.article_title].join(' ');
      if(p.local==='subject')return '主体属地已核 · 杭州';
      if(p.local==='hint')return '报道提及杭州 · 属地待核';
      if(p.local==='link'){
        if(/杭州杭资直投科创基金|杭州.{0,6}基金投资/.test(text))return '杭州基金投资';
        if(/临平区本次唯一获评/.test(text))return '临平区入选企业';
        if(r.geography?.classification==='hangzhou'){
          const district=(r.geography.display_location||'').match(/杭州市(?: \/ )?([一-鿿]{1,5}?[区县市])/);
          return '档案关联杭州'+(district?' · '+district[1]:'')+' · 属地待核';
        }
        if(/杭州|临平/.test(r.source||''))return '杭州关联 · 属地待核';
        if(/杭州/.test(r.article_title||''))return '杭州关联 · 原文标题提及';
        return '杭州关联 · 依据待补';
      }
      return A.region(r)==='海外'?'海外参考':r.hz_focus?.label?.includes('属地待核')?'属地待核':'';
    }
    function role(r){
      const name=company(r).replace(/[“”「」]/g,''),text=r.event_desc||'',headline=r.event_headline||'';
      if(text.replace(/[“”「」]/g,'').includes('产品'+name)||headline.includes('产品'+name))return '产品';
      if(headline.includes(name+'团队')&&r.event_type==='标杆')return '研究团队';
      return r.event_type==='标杆'?'对标案例':'';
    }
    const label=r=>r.event_headline||r.event_desc||r.reason||r.title||'查看收录详情';
    const go=r=>esc(r.lens==='watch'?companyLink(company(r)):eventLink({...r,date:day}));
    const companyAnchor=n=>'<a class="rd-name" href="'+esc(companyLink(n))+'">'+esc(n)+'</a>';
    // Use only the selected edition's headlines and evidence. Prompts are
    // questions for the reader, separate from published facts and judgments.
    const focusSubjects=[];
    function focus(){
      if(active!=='picks'||d.retrospective)return '';
      const signals=[
        [/医疗服务价格项目/,'核对收费项目覆盖范围和医院实际开单情况。'],
        [/灵巧手.*开源|开源.*灵巧手/,'关注其他团队能否在同款硬件上复现。'],
        [/交付.{0,9}(万台|万辆)/,'对照后续月度交付量，判断增长能否持续。'],
        [/融资.{0,10}(产能|扩产)/,'跟进新产线投产时间和产能利用情况。'],
        [/完成.{0,14}融资/,'核对资金用途和下一阶段交付节点。'],
        [/开源|开放.{1,10}(平台|模型)/,'关注外部团队的复现结果和实际采用情况。']
      ];
      const pool=news.filter(p=>!p.conflict&&p.row.event_headline&&A.safeURL(p.row.link)&&
        p.row.event_signal!=='context'&&!['plan','history'].includes(p.timing.kind)&&!role(p.row))
        .map(p=>({p,signal:signals.find(([rx])=>rx.test(p.row.event_headline))}))
        .filter(x=>x.signal).sort((a,b)=>order(a.p,b.p));
      const selected=[];
      for(const prefer of [p=>p.stage==='first'&&p.local,p=>p.local==='subject',p=>p.local,()=>true]){
        const item=pool.find(({p})=>prefer(p)&&!selected.some(x=>x.p.subject===p.subject||x.p.article===p.article));
        if(item)selected.push(item);
        if(selected.length===2)break;
      }
      if(!selected.length)return '';
      focusSubjects.push(...selected.map(x=>x.p.subject));
      return '<section class="rd-focus" aria-label="本期关注"><h2>本期关注</h2><div>'+selected.map(({p,signal})=>
        '<a href="'+esc(routeLink('/',{...(past?{date:day}:{}),target:A.anchor(p.row)}))+'" data-focus-event="'+esc(A.anchor(p.row))+'">'+
        '<span>'+esc([stage[p.stage],relationship(p),p.row.source].filter(Boolean).join(' · '))+'</span>'+
        '<strong>'+esc(p.row.event_headline)+'</strong><small><b>跟进</b> '+esc(signal[1])+'</small></a>').join('')+'</div></section>';
    }
    function narrative(r,previous,combined){
      const detail=r.event_desc||r.reason||'',source=r.article_title||'';
      // Old reader-v2 snapshots stored research questions in insight.
      const analysis=(text,fact,title)=>!combined&&text&&text!==fact&&text!==title&&
        !(r.hz_focus&&/[?？]|下次看什么|跟踪问题/.test(text))
        ?'<p style="margin-top:8px"><b style="color:var(--radar-iris)">解读　</b>'+esc(text)+'</p>':'';
      const additional=(r.additional||[]).map(item=>'<p><b>'+esc(item.title)+'</b></p><p>'+esc(item.fact)+'</p>'+analysis(item.insight,item.fact,item.title)).join('');
      const peers=(r.hz_peers||[]).length?'<p>共同参与　'+r.hz_peers.map(companyAnchor).join(' · ')+'</p>':'';
      const other=r.related_name||r.same_article;
      return '<div class="rd-detail" style="margin:10px 0 12px;overflow-wrap:anywhere">'+
        (detail&&detail!==label(r)?'<p>'+esc(detail)+'</p>':'')+
        analysis(r.insight,detail,label(r))+additional+peers+
        (other&&A.canonical(other)!==A.canonical(company(r))?'<small>同文称谓　'+esc(other)+'（主体关系待核）</small>':'')+
        (previous?'<small>上次收录　<a href="'+esc(routeLink('/',{date:previous.day}))+'">'+esc(previous.day+' · '+previous.title)+'</a></small>':'')+
        (source&&(!r.hz_focus||!A.safeURL(r.link))&&source!==detail&&source!==label(r)?'<small>原文　'+esc(source)+'</small>':'')+'</div>';
    }
    function card({group,lead},index){
      const name=lead.conflict?company(lead.row):lead.row.reading_name||lead.row.company_canonical_name||A.canonical(company(lead.row));
      const previous=group.flatMap(p=>p.row.prior||[]).filter(h=>h.day<day).sort((a,b)=>b.day.localeCompare(a.day))[0];
      const summary=group.find(p=>p.row.analysis_sources?.length&&p.row.insight)?.row;
      const sources=(summary?.analysis_sources||[]).filter(s=>A.safeURL(s.link)).map(s=>
        '<a href="'+esc(A.safeURL(s.link))+'" target="_blank" rel="noopener noreferrer">'+esc(s.source||'原文')+' ↗</a>');
      const take=summary?'<div class="rd-detail" data-company-insight style="margin:10px 0 12px;overflow-wrap:anywhere">'+
        '<p><b style="color:var(--radar-iris)">解读　</b>'+esc(summary.insight)+'</p>'+
        (sources.length?'<small>解读依据　'+sources.join(' · ')+'</small>':'')+'</div>':'';
      const events=group.map((p,i)=>{
        const r=p.row,source=A.safeURL(r.link),watch=r.lens==='watch';
        const share=!watch&&window.RadarShare?.registerEvent?.({...r,date:day});
        const attribution=[role(r),watch?r.hz_focus?.label?.split(' · ')[1]:r.event_type||r.hz_focus?.label?.split(' · ')[0],relationship(p),r.source].filter(Boolean).flatMap(s=>s.split(' · '));
        const caption=label(r),rest=caption.startsWith(name)?caption.slice(name.length):'';
        const short=!i&&r.event_headline&&/^(入选|列入|发布|推出|完成|获|宣布|披露|展示|启动|签署|联合|与)/.test(rest)&&rest.length>6;
        const title=(watch?'<span class="rd-source-kind">跟踪依据</span> ':'')+esc(short?rest:caption);
        return '<section data-digest-event="'+esc(A.anchor(r))+'" data-lens="'+(watch?'watch':'news')+'">'+
          (i?'<p style="font-size:15px;margin:12px 0 5px;font-weight:600">'+title+'</p>':'<h3>'+title+'</h3>')+
          '<p class="rd-attribution">'+esc([...new Set(attribution)].join(' · '))+'</p>'+
          timingLine({...r,date:day},true)+narrative(r,i?null:previous,summary)+(i===group.length-1?take:'')+
          '<footer>'+(!watch?'<a class="rd-open" href="'+go(r)+'">查看动态 →</a>':'')+
          (i?'':trackButton(name)+readingBadge(name))+
          (source?'<a href="'+esc(source)+'"'+(r.hz_focus&&r.article_title?' title="'+esc(r.article_title)+'"':'')+' target="_blank" rel="noopener noreferrer">原文 ↗</a>':'')+
          (share?'<button type="button" data-radar-share="'+esc(share)+'">分享</button>':'')+'</footer></section>';
      }).join('');
      const sourceCount=new Set(group.map(p=>p.article)).size;
      const related=A.archiveNames(name).length>1&&!previous&&lead.stage==='follow';
      return '<article class="rd-card" data-digest-row="'+esc(A.anchor(lead.row))+'" data-kind="'+(lead.row.lens==='watch'?'watch':'news')+'" tabindex="-1"><header><span class="rd-index">'+String(index+1).padStart(2,'0')+'</span>'+companyAnchor(name)+
        '<span class="rd-stage'+(lead.stage==='first'?' is-first':'')+'">'+stage[lead.stage]+'</span></header>'+
        (related?'<div class="rd-facts">有相关旧档案 · 原署名 '+esc(company(lead.row))+'，主体关系待核</div>':'')+
        (group.length>1?'<div class="rd-facts">'+sourceCount+' 篇来源 · '+group.length+' 项记录</div>':'')+events+'</article>';
    }
    const riskList=d.risks.map(r=>'<li><a href="'+go(r)+'"><b>'+esc(company(r))+'</b> '+esc(label(r))+'</a>'+narrative(r)+'</li>').join('');
    const risks=riskList?'<aside class="rd-risk"><h3>风险预警 · '+d.risks.length+' 条</h3><ul>'+riskList+'</ul></aside>':'';
    const archive=esc(routeLink('/today',{date:day}));
    const navigation='<nav class="rd-tabs" aria-label="按线索浏览">'+views.map(([id,title,count])=>'<a href="'+esc(url(id))+'" data-view="'+id+'"'+(active===id?' aria-current="page"':'')+'>'+title+'<b>'+count+'</b></a>').join('')+'</nav>';
    const counters=[['收录动态',total,archive,'','条'],['全部主体',subjectCount,esc(url('subjects')),'subjects','个'],['融资 / IPO',entries.capital.length,esc(url('capital')),'capital','条'],['风险记录',d.risks.length,esc(url('risk')),'risk','条']];
    const head='<div class="rd-mast"><a href="#/calendar?month='+esc(day.slice(0,7))+'"><time datetime="'+esc(day)+'">'+esc(day)+'</time> ▾</a>'+
      (past?'<a href="#/">返回最新一期</a>':'<a href="#/briefing?type=weekly">周报 ↗</a><a href="#/briefing?type=monthly">月报 ↗</a>')+'</div>';
    const stats='<div class="rd-stats">'+counters.map(([title,count,href,id,unit])=>'<a href="'+href+'"'+(id==='risk'&&count?' class="is-risk"':'')+(active===id?' aria-current="page"':'')+'><b>'+count+'<small>'+unit+'</small></b>'+title+'</a>').join('')+'</div>';
    const count=kind=>bySubject(entries.local).filter(g=>g.sort((a,b)=>place(a)-place(b))[0].local===kind).length;
    const localText='属地已核 '+count('subject')+' · 其他关联 '+count('link')+(count('hint')?' · 报道提及 '+count('hint'):'');
    const localBar='<a class="rd-local" href="'+esc(url('local'))+'"><b>杭州线索</b><span>'+localText+'</span><i aria-hidden="true">›</i></a>';
    const recentLink=entries.recent.length?'<a class="rd-recent" href="'+esc(url('recent'))+'">近 7 日进展 '+entries.recent.length+'</a>':'';
    const intro={recent:'近 7 日进展',capital:'融资 / IPO',picks:d.retrospective?'本期回顾':'日报 · '+dailyCount+' 组',local:'杭州线索',risk:'风险记录',subjects:'全部主体',watch:'跟踪档案',...stage}[active];
    const group=entries[active]||[];
    const switcher=(id,text)=>'<a data-view="'+id+'" href="'+esc(url(id))+'"'+(active===id?' aria-current="page"':'')+'>'+text+' ›</a>';
    const countLine='<div class="rd-count-line"><span>日报 '+dailyCount+' 组'+(supplement?' · 仅跟踪 '+supplement+' 个':'')+'</span>'+
      (tracked.length?switcher('watch','跟踪档案 '+entityCount(entries.watch)+' 个'):'')+
      (entries.unknown.length?switcher('unknown','首见待核 '+entityCount(entries.unknown)):'')+'</div>';
    const note={watch:entityCount(entries.watch)+' 个主体，'+tracked.length+' 条跟踪依据，不计入新增动态。',
      subjects:'日报涉及 '+dailyCount+' 个主体，另有 '+supplement+' 个仅有跟踪资料。按相关名称归组，含产品、研究团队等，不等同于企业家数。',
      local:'属地已核指有证据确认主体在杭州。其他关联包括投资、项目和报道线索，不代表主体在杭州。',
      first:'按相关名称下最早的收录日统计，含跟踪资料。首次收录不代表新成立。',
      follow:'本期有新材料，往期已有相关记录。可查看历次进展，对照原始署名和收录日期。',
      risk:'仅列出本期收录的风险记录。'}[active];
    const guide=focus();
    const rank=entry=>{const i=focusSubjects.indexOf(entry.lead.subject);return i<0?focusSubjects.length:i;};
    const body=active==='risk'?risks:layout(group).sort((a,b)=>rank(a)-rank(b)).map(card).join('');
    return '<section class="rd-digest">'+(past?'':editionNotice(data))+head+guide+stats+localBar+countLine+navigation+
      (active==='picks'?risks:'')+'<div class="rd-section"><h2>'+intro+'</h2>'+(active==='picks'?recentLink:'')+'<a href="'+archive+'">全部动态 →</a></div>'+
      (note?'<p class="rd-note">'+note+'</p>':'')+(body||(active==='picks'&&risks?'':'<p class="radar-empty">'+(active==='risk'?'本期未收录风险记录。':'本期暂无此类记录。')+'</p>'))+
      '<a class="rd-all" href="'+archive+'">查看 '+esc(day)+' 全部 '+total+' 条动态 →</a></section>';
  }
  const home=Views.home;
  Views.home=function(data){
    if(data.summary.today.fullEdition&&data.company_first_seen&&!data.dailyLoadError)
      return editionDigest(data,data.summary.today.fullEdition,data.today);
    const today={...data.summary.today},copy={...data,summary:{...data.summary,today}};
    today.total_companies=(today.record_count??today.total_events??today.total_companies??0)+(today.negative_count||0);
    copy.recent_updates=[];
    const stats=[['收录动态',today.total_companies],['重点领域进展',today.milestone_count||0],['融资/IPO',today.financing_count||0],['风险预警',today.negative_count||0]];
    const discovery=Number.isInteger(today.first_seen_count)&&Number.isInteger(today.updated_company_count)?'<p class="radar-home-discovery">首次收录 '+today.first_seen_count+' 家 <span>·</span> 持续更新 '+today.updated_company_count+' 家</p>':'';
    const period=data.today===shanghaiDay()?'今日收录':'本期收录';
    const summary=editionNotice(data)+'<section class="radar-home-summary" aria-label="'+period+'汇总"><div class="radar-home-summary-heading"><h2>'+period+'</h2><time datetime="'+esc(data.today)+'">'+esc(data.today)+'</time></div><dl class="radar-home-statistics">'+stats.map(([label,count])=>'<div><dt>'+label+'</dt><dd>'+esc(count)+'</dd></div>').join('')+'</dl>'+discovery+'</section>';
    let html=home(copy);
    // Replace only the original summary; keep priority risks and complete company cards.
    html=html.replace(/<div class="bg-gradient-to-br from-\[#FF6B35\] to-\[#FF8C61\] rounded-2xl[\s\S]*?风险预警<\/div><\/div><\/div><\/div>/,summary);
    return html.replace('<span class="text-xs text-gray-400">滑动直阅</span>','<a class="radar-text-link" href="#/today">全部动态 →</a>');
  };
  Views.calendar=function(data,month){
    const selected=/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month||'')?month:data.today.slice(0,7);
    const [year,m]=selected.split('-').map(Number);
    const {editions:dates,total,days,risks}=A.calendarStats(data.available_dates,selected);
    const dayKeys=(data.available_dates||[]).map(d=>d.date).sort(),firstDate=dayKeys[0],today=shanghaiDay();
    const monthKey=offset=>{const d=new Date(Date.UTC(year,m-1+offset,1));return d.toISOString().slice(0,7);};
    const prev=monthKey(-1),next=monthKey(1),months=dayKeys.map(d=>d.slice(0,7));
    // Empty months between archives remain reachable; disable only outside the archived range.
    const monthButton=(key,enabled,arrow)=>'<button type="button" class="radar-calendar-month" aria-label="查看 '+key+' 月" '+(enabled?'onclick="Router.navigate(\'/calendar?month='+key+'\')"':'disabled')+'>'+arrow+'</button>';
    const first=(new Date(Date.UTC(year,m-1,1)).getUTCDay()+6)%7,last=new Date(Date.UTC(year,m,0)).getUTCDate();
    let cells='<span class="radar-calendar-empty" aria-hidden="true"></span>'.repeat(first);
    for(let day=1;day<=last;day++){
      const date=selected+'-'+String(day).padStart(2,'0'),info=dates.get(date),risk=info?.negative_count>0;
      const missing=!info&&date>=firstDate&&date<=today,blank=info&&info.count===0;
      const classes='radar-calendar-day'+(missing?' no-edition':blank?' empty-edition':info?' has-records':'')+
        (info?.has_high_score?' has-selected':'')+(date===today?' is-today':'');
      const badge=missing?'未刊':info?info.count+'条':'';
      const content=(risk?'<span class="radar-calendar-risk" aria-hidden="true"></span>':'')+
        (info?.has_high_score?'<i class="rd-calendar-star" aria-hidden="true">★</i>':'')+
        '<span>'+day+'</span>'+(badge?'<small>'+badge+'</small>':'');
      const label=year+'年'+m+'月'+day+'日，'+(info?'已发布，'+info.count+'条动态'+(risk?'，含风险预警':'')+
        (info.has_high_score?'，含高分精选':''):missing?'暂无已发布版本':date>today?'未到日期':'暂无收录');
      const attrs=' class="'+classes+'" aria-label="'+label+'"'+(date===today?' aria-current="date"':'');
      cells+=info?'<a'+attrs+' href="'+esc(routeLink('/today',{date,calendar:selected}))+'">'+content+'</a>':'<div'+attrs+'>'+content+'</div>';
    }
    const back=selected!==data.today.slice(0,7)?'<a class="radar-calendar-current" href="#/calendar">回到本月</a>':'';
    const legend='<div class="radar-calendar-legend"><span><b aria-hidden="true">★</b>含高分精选（当期 ≥ 80 分）</span><span><i class="radar-calendar-risk-key"></i>含风险预警</span></div>';
    return '<section class="radar-calendar-view animate-fade-in"><div class="radar-calendar-heading">'+monthButton(prev,months.some(key=>key<selected),'‹')+'<div><h2>收录日历</h2><p>'+year+'年'+m+'月</p></div>'+monthButton(next,months.some(key=>key>selected),'›')+'</div>'+back+'<div class="radar-calendar-card"><div class="radar-calendar-weekdays" aria-hidden="true">'+['一','二','三','四','五','六','日'].map(d=>'<span>'+d+'</span>').join('')+'</div><div class="radar-calendar-grid" aria-label="'+year+'年'+m+'月已收录日期">'+cells+'</div>'+legend+'</div><p class="radar-calendar-summary"><span>有收录 <strong>'+days+'</strong> 天</span><span>本月收录动态 <strong>'+total+'</strong> 条</span></p>'+
      '<p class="radar-calendar-caption">已刊 '+dates.size+' 天'+(dates.size>days?'，其中 '+(dates.size-days)+' 天为零条':'')+'。'+(risks?'动态含 '+risks+' 条风险预警。':'')+'</p></section>';
  };
  const weekly=Views.weekly;
  Views.weekly=function(data,weeks){
    const copy=JSON.parse(JSON.stringify(data));
    const week=data.year!==undefined?data.year+'-W'+String(data.week).padStart(2,'0'):data.current_week;
    const count=window.RadarData.manifest.weekly_counts?.[week];
    if(count){if(copy.year!==undefined)copy.summary.total_companies=count.companies;else if(copy.summary?.week)copy.summary.week.total_companies=count.companies;}
    let html=weekly(copy,weeks).replace('前沿领域热度趋势','本期收录领域').replace('* 注：含跨界属性企业多重计次','* 按已收录材料统计，跨领域企业多重计次');
    const raw=data.year!==undefined?data.sector_distribution:(data.summary?.week?.sector_distribution||data.summary?.week?.top_sectors||[]);
    normalizeSectors(raw||{}).forEach((sector,i)=>{
      const label=(i+1)+'. '+sector.sector;
      const needle='<span class="text-xs font-bold text-gray-700">'+label+'</span>';
      html=html.replace(needle,'<a class="text-xs font-bold text-gray-700 radar-sector-link" href="'+esc(routeLink('/today',{search:'all',...A.weekRange(week),sector:sector.sector}))+'">'+esc(label)+' →</a>');
    });
    return html;
  };
  function dailyRows(data,day){
    return A.editionOrder([['targets','event'],['negatives','risk']].flatMap(([key,kind])=>(Array.isArray(data[key])?data[key]:[]).map(t=>({...t,company:t.company_name||t.company,date:day,kind,title:t.event_desc||t.reason||t.title||'',article_title:t.event_description||t.article_title||t.title||'',insight:t.insight||t.summary||'',event_date:t.event_date||t.event_time_evidence?.event_date||'',canonical_name:A.canonical(t.company_name||t.company),discovery_status:({first:'first_seen',follow:'update'})[A.discovery(t,day)]||'',region:A.region(t)}))),day);
  }
  function eventLink(r){const q={date:r.date,target:A.anchor(r)};const p=params();if(p.date===r.date&&p.v)q.v=p.v;return routeLink('/today',q);}
  function fullCard(r){
    const item={...r,company:r.company,event_desc:r.title,article_title:r.article_title,insight:/[?？]$/.test((r.insight||'').trim())?'':r.insight};
    // Existing renderers interpolate strings. Escape content and restrict outgoing URLs here.
    Object.keys(item).forEach(k=>{if(typeof item[k]==='string'&&k!=='link')item[k]=esc(item[k]);});
    item._radarEscaped=true;item._radarDetails=true;item._radarRawName=r.company;
    item.link=A.safeURL(r.link).replace(/'/g,'%27');
    let html=r.kind==='risk'?renderNegativeCard(item,false):renderCompanyCard(item,null,false);
    if(window.RadarShare){const shareKey=window.RadarShare.registerEvent({...r,event_desc:r.title});html=html.replace(/data-radar-share="[^"]+"/,'data-radar-share="'+shareKey+'"');}
    html=html.replace(/https:\/\/aiqicha\.baidu\.com\/s\?q=[^']*/, 'https://aiqicha.baidu.com/s?q='+encodeURIComponent(r.company).replace(/'/g,'%27'));
    html=html.replace(/id="card-[^"]+"/,'id="detail-'+r.date+'-'+A.anchor(r)+'"');
    html=html.replace(/<div class="mb-3 ml-2 flex justify-between items-start">[\s\S]*?(?=<div class="radar-event-tags flex flex-wrap gap-1.5 mb-3.5">)/,'');
    if(r.kind==='risk')html=html.replace(/<div class="flex items-start gap-2 mb-3">[\s\S]*?(?=<div class="radar-event-tags flex flex-wrap gap-1.5 mb-3.5">)/,'');
    return html;
  }
  function rowKey(r){return r.date+'-'+A.anchor(r);}
  function readingBody(r){
    const risk=r.kind==='risk'||/风险|负面/.test(r.event_type||'');
    let body=fullCard(risk?{...r,kind:'risk'}:r);
    // Use the existing card's actual tag row and article heading, including its event palette.
    const tags=body.match(/<div class="radar-event-tags flex flex-wrap gap-1.5 mb-3.5">[\s\S]*?<\/div>/)?.[0]||'';
    const title=body.match(/<div class="mb-(?:2|3) text-\[14px\][^"]*border-l-\[3px\][^"]*">[\s\S]*?<\/div>/)?.[0]||'';
    body=body.replace(tags,'').replace(title,'');
    return {body:body+originTitle(r.article_title),tags,title};
  }
  function observations(r){
    return (r.observations||[]).length>1?'<details class="radar-observations"><summary>'+r.observations.length+' 条收录记录与来源</summary>'+r.observations.map(o=>'<p>'+esc(o.date)+' · '+esc(o.company)+' · '+esc(o.source||'来源见原文')+' <a href="'+esc(eventLink(o))+'">查看记录</a>'+(A.safeURL(o.link)?' · <a target="_blank" rel="noopener noreferrer" href="'+esc(A.safeURL(o.link))+'">原文</a>':'')+'</p>').join('')+'</details>':'';
  }
  function timelineEventText(r){
    // History title stores the reviewed event facts, not the publisher's headline.
    // Keep an intact sentence: dates, amounts and tentative stages must survive.
    const facts=String(r.title||r.event_desc||r.reason||'').trim();
    if(!facts)return {headline:'企业相关报道已收录，事件要点待补充',excerpt:''};
    const caption=String(r.event_headline||'').trim();
    if(caption)return {headline:caption,excerpt:facts};
    const first=facts.match(/^[\s\S]*?[。！？][”’」』】）)]*/)?.[0]||facts;
    return {headline:first.trim(),excerpt:facts.slice(first.length).trim()};
  }
  function timelineRow(r,open=false,latest=false){
    const key=rowKey(r),risk=r.kind==='risk'||/风险|负面/.test(r.event_type||''),{body,tags}=readingBody(r);
    const {headline,excerpt}=timelineEventText(r);
    const origin=A.archiveNames(r.company).length>1?' · 原署名 '+esc(r.company):'';
    const pending=window.RadarInsightQuality?.needsReview(r.insight||'',window.RadarData.manifest)||/[?？]$/.test((r.insight||'').trim());
    const insight=latest&&r.insight&&!pending?'<aside class="radar-timeline-insight-preview"><strong>'+ (risk?'小贾风险洞察':'小贾深度洞察')+'</strong><p>'+esc(r.insight)+'</p></aside>':'';
    const score=Number.isFinite(r.score)?'<span class="radar-timeline-score">当期评分 '+esc(r.score)+'</span>':'';
    const shareKey=latest&&window.RadarShare?window.RadarShare.registerEvent({...r,event_desc:r.title}):'';
    const actions=latest?'<div class="radar-timeline-preview-actions">'+(A.safeURL(r.link)?'<a href="'+esc(A.safeURL(r.link))+'" target="_blank" rel="noopener noreferrer">阅读原文</a>':'')+(shareKey?'<button type="button" data-radar-share="'+esc(shareKey)+'">分享</button>':'')+'<button type="button" data-expand-record aria-label="展开'+esc(r.company)+'在'+esc(r.date)+'的动态解读">展开解读</button></div>':'';
    return '<article class="radar-stream-item radar-timeline-item '+(risk?'radar-risk-item':'')+(latest?' radar-timeline-latest':'')+'" data-row="'+esc(key)+'">'+
      '<div class="radar-timeline-stamp"><span>收录 <time tabindex="-1" datetime="'+esc(r.date)+'">'+esc(r.date)+'</time></span><span class="radar-timeline-source" title="'+esc(r.source||'来源见原文')+'">'+esc(r.source||'来源见原文')+origin+'</span>'+(risk?'<span class="radar-timeline-risk">风险预警</span>':'')+'</div><h3 class="radar-timeline-title" title="'+esc(headline)+'">'+esc(headline)+'</h3>'+
      '<details class="radar-event-details" data-event-details="'+esc(key)+'" '+(open?'open':'')+'><summary aria-label="展开'+esc(r.company)+'在'+esc(r.date)+'的动态解读">'+(excerpt?'<p class="radar-event-excerpt">'+esc(excerpt)+'</p>':'')+insight+(latest?'':'<span class="radar-reading-card-footer"><span class="radar-expand-label">展开解读 ↓</span></span>')+'</summary><div class="radar-event-body" tabindex="-1"><div class="radar-timeline-detail-meta">'+tags+score+'</div>'+body+'</div><div class="radar-reading-card-footer radar-collapse-footer"><button type="button" class="radar-expand-label" data-collapse-record aria-label="收起'+esc(r.company)+'在'+esc(r.date)+'的动态解读">收起解读 ↑</button></div></details>'+actions+observations(r)+'</article>';
  }
  function streamRow(r,open=false,inCompany=false,latest=false){
    if(inCompany)return timelineRow(r,open,latest);
    const key=rowKey(r),risk=r.kind==='risk'||/风险|负面/.test(r.event_type||''),{body}=readingBody(r);
    const {headline,excerpt}=timelineEventText(r),company=A.canonical(r.canonical_name||r.company);
    const heading='<a class="rd-event-company" href="'+esc(companyLink(r.company))+'" aria-label="查看'+esc(company)+'历次进展">'+esc(r._radarSnapshot?r.company:company)+' <span aria-hidden="true">→</span></a>';
    const recordedAt='<span class="radar-stream-meta">收录 <time datetime="'+esc(r.date)+'">'+esc(r.date)+'</time>'+ (r.discovery_status?'<span class="radar-discovery-label">'+(r.discovery_status==='first_seen'?'首次收录':'持续跟踪')+'</span>':'')+'</span>';
    const score=Number.isFinite(r.score)?'<span class="rd-event-score">当期 '+esc(r.score)+' 分</span>':'';
    const sectors=A.sectors(r),basis=r.reader_sector_basis||'',region=A.region(r);
    const sectorText=sectors.length?sectors.join(' / ')+(basis?' · '+basis:''):'赛道待分类';
    const local=region==='待核实'?'属地待核':region==='杭州'&&A.localEvidence(r)!=='subject'?'杭州关联 · 属地待核':region;
    const category=risk?'风险预警':r.event_type||'';
    const tags=[category,sectorText,local,r.is_national_star?(region==='海外'?'海外参考':'全国标杆'):''].filter(Boolean)
      .map(text=>'<span>'+esc(text)+'</span>').join('');
    const footerText=esc(company)+'在'+esc(r.date)+'的动态详情';
    return '<article class="radar-stream-item radar-dynamic-item '+(risk?'radar-risk-item':'')+'" data-row="'+esc(key)+'">'+
      '<div class="rd-event-line">'+heading+readingBadge(r.company)+score+'</div>'+
      '<h3 class="rd-event-headline">'+esc(headline)+'</h3>'+
      '<div class="rd-event-source"><span>'+esc(r.source||'来源见原文')+'</span>'+timingLine(r)+'</div>'+
      '<div class="rd-event-labels">'+tags+'</div>'+
      '<details class="radar-event-details" data-event-details="'+esc(key)+'" '+(open?'open':'')+'><summary aria-label="展开'+footerText+'">'+
      (excerpt?'<p class="radar-event-excerpt">'+esc(excerpt)+'</p>':'')+
      '<span class="radar-reading-card-footer">'+recordedAt+'<span class="radar-expand-label">查看详情 ↓</span></span></summary>'+
      '<div class="radar-event-body" tabindex="-1">'+(r.previewOnly?'<p class="radar-detail-loading" role="status">正在读取详情…</p>':body)+'</div>'+
      '<div class="radar-reading-card-footer radar-collapse-footer">'+recordedAt+'<button type="button" class="radar-expand-label" data-collapse-record aria-label="收起'+footerText+'">收起详情 ↑</button></div></details>'+observations(r)+'</article>';
  }
  async function hydrateRecord(article){
    const record=currentRows.find(r=>rowKey(r)===article.dataset.row),body=article.querySelector('.radar-event-body');
    if(!record?.previewOnly||article.dataset.loading==='true')return;
    article.dataset.loading='true';body.innerHTML='<p class="radar-detail-loading" role="status">正在读取详情…</p>';
    try{
      const rows=await readCompany(record.company),full=rows.find(r=>rowKey(r)===rowKey(record));
      if(!full)throw Error('record_missing');
      Object.assign(record,full,{previewOnly:false});
      if(article.isConnected)body.innerHTML=readingBody(record).body;
    }catch{if(article.isConnected)body.innerHTML='<p class="radar-detail-loading">全文暂时无法读取，<button type="button" class="radar-text-link" data-retry-record>点此重试</button></p>';}
    finally{delete article.dataset.loading;}
  }
  function toolbar(p,day){
    const scope=['today','week','all','custom'].includes(p.scope)?p.scope:
      (p.from||p.to)?(p.date===p.from&&p.date===p.to?'today':'custom'):p.search==='all'?'all':'today';
    const custom=scope==='custom',advanced=!!(custom||p.type||p.region||p.company||p.sector);
    const calendar=/^\d{4}-(?:0[1-9]|1[0-2])$/.test(p.calendar||'')?'<a class="radar-calendar-return" href="'+esc(routeLink('/calendar',{month:p.calendar}))+'">← 返回'+p.calendar.slice(0,4)+'年'+Number(p.calendar.slice(5))+'月日历</a>':'';
    const digestLink=p.date&&!p.v&&scope==='today'&&/^\d{4}-\d{2}-\d{2}$/.test(day)?'<a class="rd-return" href="'+esc(routeLink('/',{date:day}))+'">本期概览 →</a>':'';
    const scopes={today:day===shanghaiDay()?'今日':day,week:'近7天',all:'全部日期',custom:'自定义日期'};
    return (calendar||digestLink?'<div class="rd-event-return">'+calendar+digestLink+'</div>':'')+
      '<form id="radar-history-filter" class="radar-filter" role="search" aria-label="筛选企业动态">'+
      '<div class="radar-page-heading"><h2>企业动态</h2><div class="radar-period-picker"><label class="radar-sr-only" for="radar-scope">收录日期范围</label><select id="radar-scope">'+
      Object.entries(scopes).map(([k,v])=>'<option value="'+k+'"'+(k===scope?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select><span aria-hidden="true">▼</span></div></div>'+
      '<div class="radar-search-bar"><label class="radar-sr-only" for="radar-filter-input">搜索企业、赛道或事件</label><input id="radar-filter-input" type="search" placeholder="搜索企业、赛道或事件" value="'+esc(p.q||'')+'" autocomplete="off"><button type="button" data-toggle-filter aria-controls="radar-filter-more" aria-expanded="'+advanced+'">筛选</button></div>'+
      '<fieldset id="radar-date-range" '+(custom?'':'hidden')+'><legend>按收录日期筛选</legend><div class="radar-filter-grid"><label for="radar-from">开始日期<input id="radar-from" type="date" value="'+esc(custom?p.from:'')+'"></label><label for="radar-to">结束日期<input id="radar-to" type="date" value="'+esc(custom?p.to:'')+'"></label></div></fieldset>'+
      '<div id="radar-filter-more" '+(advanced?'':'hidden')+'><div class="radar-filter-caption"><strong>筛选动态</strong><button type="button" data-clear-filter>清除条件</button></div><label for="radar-company">主体名称</label><input id="radar-company" list="radar-companies" placeholder="输入企业、团队或产品名称" value="'+esc(p.company||'')+'" autocomplete="off"><datalist id="radar-companies"></datalist>'+
      '<div class="radar-filter-grid"><label for="radar-region">档案地域<select id="radar-region" aria-describedby="radar-region-hint">'+options(['','杭州','国内其他','海外','待核实'],p.region,'全部地域')+'</select></label><label for="radar-type">事件类型<select id="radar-type">'+options(['',p.type||''],p.type,'全部类型')+'</select></label></div>'+
      '<label id="radar-custom-type" hidden>搜索细分类型<input id="radar-type-name" list="radar-event-types" placeholder="输入并选择类型，如临床进展" autocomplete="off"><datalist id="radar-event-types"></datalist></label>'+
      '<label for="radar-sector">赛道<select id="radar-sector">'+options(['',p.sector||''],p.sector,'全部赛道')+'</select></label>'+
      '<p id="radar-region-hint">地域按档案标注筛选，包含主体属地和业务关联。首页“杭州线索”还包括基金投资、报道提及和补充跟踪资料。</p></div>'+
      '<div id="radar-quick-filters"><button type="button" id="radar-featured" aria-pressed="'+(p.featured==='1')+'" hidden></button>'+
      '<button type="button" id="radar-unclassified" aria-pressed="false" hidden></button></div>'+
      '<div class="radar-reading-caption"><p id="radar-filter-context" class="radar-filter-context"></p><p id="radar-result-status" class="radar-filter-result" role="status" aria-live="polite"></p></div></form><div id="radar-stream"></div><button class="radar-more" type="button" data-history-more hidden>显示更多</button>';
  }
  function options(values,current,empty){return [...new Set(values)].map(v=>'<option value="'+esc(v)+'"'+(v===(current||'')?' selected':'')+'>'+esc(v||empty)+'</option>').join('');}
  // Facets use the selected period, before other filters. Keep unusual labels
  // searchable without asking the reader to scroll through hundreds of types.
  const highScore=r=>r.kind!=='risk'&&Number.isFinite(r.score)&&r.score>=80;
  function populateFilters(records){
    const names=new Set(),types=new Map(),sectors=new Set();
    let pending=0,high=0;
    for(const r of records){
      names.add(A.canonical(r.canonical_name||r.company));
      const type=r.kind==='risk'||/风险|负面/.test(r.event_type)?'风险预警':/融资|IPO|上市/.test(r.event_type)?'融资/IPO':r.event_type;
      if(type)types.set(type,(types.get(type)||0)+1);
      const rowSectors=A.sectors(r);
      if(!rowSectors.length)pending++;
      rowSectors.forEach(x=>sectors.add(x));
      if(highScore(r))high++;
    }
    const list=items=>Array.from(items).sort((a,b)=>a.localeCompare(b,'zh-CN')).map(n=>'<option value="'+esc(n)+'"></option>').join('');
    field('radar-companies').innerHTML=list(names);
    const type=field('radar-type'),sector=field('radar-sector'),value=type.value;
    const common=[...types.keys()].sort((a,b)=>types.get(b)-types.get(a)||a.localeCompare(b,'zh-CN')).slice(0,10);
    for(const label of ['融资/IPO','风险预警'])if(types.has(label)&&!common.includes(label))common.push(label);
    const detail=value==='__detail__';
    type.innerHTML=options(['',...common,...(value&&!detail?[value]:[])],value,'全部类型')+
      (types.size>common.length||detail?'<option value="__detail__"'+(detail?' selected':'')+'>搜索细分类型…</option>':'');
    field('radar-event-types').innerHTML=list(types.keys());
    field('radar-custom-type').hidden=!detail;
    sector.innerHTML=options(['',...Array.from(sectors).sort(),...(pending?['待分类']:[]),sector.value],sector.value,'全部赛道');
    const featured=field('radar-featured'),unknown=field('radar-unclassified');
    featured.hidden=!high&&featured.getAttribute('aria-pressed')!=='true';
    featured.textContent='★ 高分精选 '+high;
    featured.title='所选日期内当期评分不低于 80 分的动态';
    unknown.hidden=!pending&&sector.value!=='待分类';
    unknown.textContent='赛道待分类 '+pending;
    unknown.setAttribute('aria-pressed',String(sector.value==='待分类'));
    unknown.title='所选日期内尚未分类的记录，未纳入其他赛道';
  }
  function values(){
    const type=field('radar-type').value;
    return {q:field('radar-filter-input').value.trim(),company:field('radar-company').value.trim(),region:field('radar-region').value,
      type:type==='__detail__'?field('radar-type-name').value.trim():type,sector:field('radar-sector').value,
      from:field('radar-from').value,to:field('radar-to').value};
  }
  function saveScreen(){
    if(!activeKey)return;
    const departure=window.RadarInteractions?.takeDeparture(activeKey);
    const state={scroll:departure??(window.scrollY||0),count:visibleCount,aiOpen:document.querySelector('[data-ai-reading]')?.getAttribute('aria-expanded')==='true',aiDetails:!!document.querySelector('[data-ai-details]')?.open&&document.querySelector('[data-ai-details]')?.dataset.targetOpen!=='false',open:[...document.querySelectorAll('[data-event-details][open]')].filter(x=>x.dataset.targetOpen!=='false').map(x=>x.dataset.eventDetails),contexts:[...document.querySelectorAll('[data-company-context][open]')].map(x=>x.dataset.companyContext),advanced:field('radar-filter-more')?!field('radar-filter-more').hidden:false};
    screenStates.set(activeKey,state);
    try{sessionStorage.setItem('radar-reading-state',JSON.stringify([...screenStates].slice(-15)));}catch{}
  }
  function replaceRoute(route){
    saveScreen();history.replaceState(history.state,'',route);activeKey=location.hash;
  }
  function restoreScreen(key,target){
    const state=screenStates.get(key);
    if(target){
      if(Router.getRoute()==='/'&&/^event-\d+$/.test(target)){
        const el=document.querySelector('[data-digest-event="'+target+'"]'),card=el?.closest('.rd-card');
        if(card){card.focus({preventScroll:true});card.classList.add('rd-highlight');(el===card.querySelector('[data-digest-event]')?card:el).scrollIntoView({block:'start'});}
        return;
      }
      const match=currentRows.find(r=>A.anchor(r)===target||generateSafeId(r.company)===target);
      if(match){const el=document.querySelector('[data-row="'+rowKey(match)+'"]');if(el){el.querySelector('details').open=true;el.scrollIntoView({block:'start'});el.classList.add('target-highlight');}}
    }else if(state){window.scrollTo({top:state.scroll||0,behavior:'instant'});}
    syncTimelineMonth();
  }
  function timelineMonths(records){
    const months=new Map();
    records.forEach((r,index)=>{const key=/^\d{4}-\d{2}-\d{2}$/.test(r.date)?r.date.slice(0,7):'undated';if(!months.has(key))months.set(key,{key,index,count:0});months.get(key).count++;});
    return [...months.values()];
  }
  function timelineMarkup(records,opened,target){
    let html='',month='',year='';
    records.forEach((r,i)=>{
      const date=/^\d{4}-\d{2}-\d{2}$/.test(r.date)?r.date:'',key=date?date.slice(0,7):'undated',y=date.slice(0,4);
      if(key!==month){
        if(month)html+='</section>';
        html+='<section class="radar-month-group" id="radar-month-'+esc(key)+'" data-timeline-group="'+esc(key)+'">';
        if(y!==year||!date){html+='<h3 class="radar-timeline-year" tabindex="-1">'+esc(date?y+'年':'未标注日期')+'</h3>';year=y;}
        month=key;
      }
      html+=streamRow(r,opened.has(rowKey(r))||A.anchor(r)===target||generateSafeId(r.company)===target,true,i===0);
    });
    return html+(month?'</section>':'');
  }
  function syncTimelineMonth(){
    const nav=field('radar-month-index');if(!nav)return;
    const groups=[...document.querySelectorAll('[data-timeline-group]')];
    if(!groups.length)return;
    const line=nav.getBoundingClientRect().bottom+24;
    const atEnd=window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-3;
    const active=atEnd?groups[groups.length-1]:groups.find(group=>group.getBoundingClientRect().bottom>line)||groups[groups.length-1];
    if(nav.dataset.activeMonth===active.dataset.timelineGroup)return;
    nav.dataset.activeMonth=active.dataset.timelineGroup;
    nav.querySelectorAll('[data-timeline-month]').forEach(button=>{const selected=button.dataset.timelineMonth===nav.dataset.activeMonth;button.setAttribute('aria-current',String(selected));if(selected)nav.scrollTo({left:Math.max(0,button.offsetLeft-(nav.clientWidth-button.offsetWidth)/2),behavior:'auto'});});
  }
  function jumpTimelineMonth(month){
    const index=timelineMonths(currentRows).find(item=>item.key===month)?.index;
    if(index===undefined)return;
    saveScreen();visibleCount=Math.max(visibleCount,index+20);showRows(true);
    const group=field('radar-month-'+month);if(!group)return;
    group.scrollIntoView({block:'start',behavior:'auto'});
    group.querySelector('.radar-timeline-stamp time')?.focus({preventScroll:true});
    syncTimelineMonth();saveScreen();
  }
  function emptyEdition(review){
    const notes=[];
    if(Number.isInteger(review?.reviewed_candidates))notes.push('已审核候选 '+review.reviewed_candidates+' 条');
    if(review?.pending_candidates>0)notes.push('待审核 '+review.pending_candidates+' 条');
    if(review?.source_pending_count>0)notes.push('待补充来源 '+review.source_pending_count+' 项');
    if(review?.evidence_excluded_sources>0)notes.push('未纳入来源 '+review.evidence_excluded_sources+' 项');
    return '本期已发布，共收录 0 条动态。'+(notes.length?'<br>'+esc(notes.join(' · '))+'。':'')+
      '<br>本期未公布完整的来源覆盖情况，零条不代表企业没有进展。';
  }
  function showRows(inCompany=false,empty=''){
    const stream=field('radar-stream');if(!stream)return;
    const saved=screenStates.get(activeKey),opened=new Set(saved?.open||[]),target=params().target;
    if(target){
      const match=currentRows.findIndex(r=>A.anchor(r)===target||generateSafeId(r.company)===target);
      if(match>=visibleCount)visibleCount=20*Math.ceil((match+1)/20);
    }
    const rows=currentRows.slice(0,visibleCount);
    const noMatches='没有符合条件的记录。可调整日期或筛选条件。<br><button type="button" class="radar-text-link" data-clear-filter>清除条件，保留日期</button>';
    stream.innerHTML=currentRows.length?(inCompany?timelineMarkup(rows,opened,target):rows.map(r=>streamRow(r,opened.has(rowKey(r))||A.anchor(r)===target||generateSafeId(r.company)===target)).join('')):'<p class="radar-empty">'+(inCompany?'暂未收录企业动态。':empty||noMatches)+'</p>';
    const more=document.querySelector('[data-history-more]');
    if(more){
      const left=currentRows.length-rows.length;
      more.hidden=!left;
      if(left)more.textContent='再显示 '+Math.min(20,left)+' 条';
    }
    const status=field('radar-result-status');if(status)status.textContent='共 '+currentRows.length+' 条'+(visibleCount<currentRows.length?' · 已显示 '+Math.min(visibleCount,currentRows.length)+' 条':'');
    stream.querySelectorAll('[data-event-details][open]').forEach(details=>hydrateRecord(details.closest('[data-row]')));
    if(inCompany)syncTimelineMonth();
  }
  function syncHeader(){
    const share=document.querySelector('.radar-share-header');if(!share)return;
    const r=Router.getRoute();share.hidden=!['/','/today','/company','/briefing','/observations','/topic'].includes(r)||(r==='/today'&&params().search==='all');
  }
  async function filter(changeURL=true){
    const form=field('radar-history-filter');if(!form)return;
    clearTimeout(filterTimer);
    const origin=params(),sequence=++filterSequence,scope=field('radar-scope').value,f=values();
    const featured=field('radar-featured').getAttribute('aria-pressed')==='true';
    const day=origin.date||window.RadarData.manifest.today;
    if(scope==='today'){f.from=day;f.to=day;}
    if(scope==='all'){f.from='';f.to='';}
    if(scope==='week'){const d=new Date(window.RadarData.manifest.today+'T00:00:00Z');f.to=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()-6);f.from=d.toISOString().slice(0,10);}
    const filters=!!(f.q||f.company||f.region||f.type||f.sector||featured);
    if(changeURL){
      renderSequence++;
      const p={};
      if(origin.date)p.date=origin.date;
      if(origin.v&&origin.date&&scope==='today')p.v=origin.v;
      if(/^\d{4}-(?:0[1-9]|1[0-2])$/.test(origin.calendar||''))p.calendar=origin.calendar;
      if(scope!=='today'||filters){
        p.search='all';p.scope=scope;
        if(scope==='today')p.date=day;
        if(featured)p.featured='1';
        for(const [k,v] of Object.entries(f))if(v)p[k]=v;
      }
      replaceRoute(routeLink('/today',p));visibleCount=20;syncHeader();
    }
    const digest=field('app-content').querySelector('.rd-event-return .rd-return');
    if(digest)digest.hidden=scope!=='today';
    field('radar-filter-context').textContent=[f.from===f.to&&f.from?f.from:(f.from||f.to?(f.from||'最早')+' 至 '+(f.to||'最新'):'全部日期'),
      f.company||'全部主体',f.region,f.type,f.sector,featured?'高分精选':''].filter(Boolean).join(' · ');
    const status=field('radar-result-status'),stream=field('radar-stream');
    status.textContent='正在读取动态…';
    form.setAttribute('aria-busy','true');
    const current=()=>sequence===filterSequence&&Router.getRoute()==='/today'&&form===field('radar-history-filter');
    try{
      if(f.from&&f.to&&f.from>f.to){
        currentRows=[];showRows(false,'开始日期不能晚于结束日期。');status.textContent='请调整日期';return;
      }
      // Use the exact edition for a single day, including immutable shared links.
      // Merely opening search must never switch the date or load all history.
      const single=scope==='today';
      const edition=single?await loadDailyData(day):null;
      const records=single?dailyRows(edition,day):(await readHistory()).filter(r=>(!f.from||r.date>=f.from)&&(!f.to||r.date<=f.to));
      if(!current())return;
      populateFilters(records);
      let matches=filters?A.search(records,f):records;
      if(featured)matches=matches.filter(highScore);
      currentRows=single&&filters?A.editionOrder(matches,day):matches;
      const incomplete=f.sector&&f.sector!=='待分类'&&!field('radar-unclassified').hidden;
      const empty=single&&!records.length?emptyEdition(edition.quality_review):!records.length?'所选日期没有已收录的动态，请调整日期范围。':
        incomplete?'所选赛道没有匹配的记录。仍有动态待分类。<br><button class="radar-text-link" type="button" data-show-unclassified>查看待分类动态</button>':'';
      showRows(false,empty);
      if(!changeURL)requestAnimationFrame(()=>{if(current())restoreScreen(activeKey,origin.target);});
    }catch(error){
      if(!current())return;
      currentRows=[];
      document.querySelector('[data-history-more]').hidden=true;
      stream.innerHTML='<button class="radar-text-link" data-retry-history type="button">重新读取</button>';
      status.textContent=scope==='today'?(error.message||'本期暂时无法读取，请重试。'):'历史记录暂时无法读取，请重试。';
    }finally{if(current())form.removeAttribute('aria-busy');}
  }
  function companyPage(name,records){
    const canonical=A.canonical(name),all=records.filter(r=>A.canonical(r.company)===canonical),grouped=A.grouped(all);
    currentRows=grouped;
    const latest=all[0],names=[...new Set(all.map(r=>r.company))],entity=(window.RadarData.manifest.reading_entities||[]).find(e=>e.name===canonical);
    const connected=A.archiveNames(name);
    const refs=[...new Map(connected.flatMap(n=>window.RadarData.manifest.company_briefings?.[n]||[]).map(b=>[b.type+'/'+b.id,b])).values()];
    const originalCount=new Set(all.map(r=>A.safeURL(r.link)||r.article_title).filter(Boolean)).size;
    const readerTracks=Object.entries(window.RadarData.manifest.reader_tracks||{}).filter(([n])=>A.canonical(n)===canonical).flatMap(([,rows])=>rows).sort((a,b)=>b[0].localeCompare(a[0]));
    const months=timelineMonths(grouped),multiYear=new Set(months.map(item=>item.key.slice(0,4))).size>1,contexts=new Set(screenStates.get(activeKey)?.contexts||[]);
    const monthIndex=months.length>1?'<nav id="radar-month-index" class="radar-month-index" aria-label="按收录月份定位">'+months.map(item=>'<button type="button" data-timeline-month="'+esc(item.key)+'" aria-label="定位'+esc(item.key==='undated'?'未标注日期':item.key.slice(0,4)+'年'+Number(item.key.slice(5))+'月')+'" aria-current="false">'+esc(item.key==='undated'?'未标注日期':(multiYear?item.key.slice(0,4)+'年 ':'')+Number(item.key.slice(5))+'月')+'</button>').join('')+'</nav>':'';
    return '<div class="radar-company-view'+(months.length<2?' radar-single-month':'')+'"><div class="radar-page-heading"><h2>企业追踪</h2><a class="radar-text-link radar-back-button" href="#'+esc(safeBack(params().back))+'">← 返回</a></div><div class="radar-company-heading"><h2 title="'+esc(canonical)+'">'+esc(window.RadarObservations?.displayName(canonical)||canonical)+'</h2>'+
      '<p>'+esc(latest?[latest.sector,latest.location].filter(v=>v&&v!=='未知赛道').join(' · '):readerTracks.length?'已收录跟踪依据':'暂未收录企业动态')+'</p>'+
      (connected.length>1?'<p class="rd-related-note">合看相关名称下的资料（'+connected.map(esc).join('、')+'）。保留原署名，主体关系待核实。</p>':'')+
      '<div class="radar-company-reading-row"><p>'+grouped.length+' 项动态'+(all.length!==grouped.length?' · '+all.length+' 条收录记录':'')+(originalCount?' · '+originalCount+' 篇来源':'')+(A.firstDay(name)?' · 首次收录 <time>'+esc(A.firstDay(name))+'</time>':'')+' · 按收录日期排列</p>'+(window.RadarInterpretation?.control(canonical)||'')+'</div><div class="radar-company-utilities">'+
      (all.some(row=>row.identity_status==='ambiguous')?'<span>同名主体待确认，记录分别保留</span>':'')+
      (names.length>1?'<details class="radar-company-context" data-company-context="names" '+(contexts.has('names')?'open':'')+'><summary>归集名称 '+names.length+'</summary><p>'+names.map(esc).join('、')+'</p>'+(entity&&A.safeURL(entity.source)?'<a href="'+esc(entity.source)+'" target="_blank" rel="noopener noreferrer">名称沿革依据</a>':'')+'</details>':'')+
      (refs.length?'<details class="radar-company-context" data-company-context="briefings" '+(contexts.has('briefings')?'open':'')+'><summary>简报收录 '+refs.length+'</summary><div class="radar-brief-links">'+refs.slice().reverse().map(b=>'<a href="'+esc(routeLink('/briefing',{type:b.type,id:b.id,back:location.hash.slice(1)}))+'">'+esc((b.type==='weekly'?'周简报 ':'月简报 ')+b.id)+'</a>').join('')+'</div></details>':'')+'</div>'+(window.RadarInterpretation?.panel(canonical)||'')+(window.RadarObservations?.related(canonical)||'')+'</div>'+trackLinks(readerTracks,'跟踪依据与参与记录')+monthIndex+
      '<div id="radar-stream" class="radar-timeline" aria-label="企业历史动态与研判"></div><button class="radar-more" type="button" data-history-more hidden>再显示20条</button></div>';
  }
  // One route owner prevents late responses from replacing a newer screen.
  renderPage=async function(){
    saveScreen();clearTimeout(filterTimer);filterSequence++;
    pendingReadingRestore=null;
    const seq=++renderSequence,key=location.hash||'#/',r=Router.getRoute(),p=params(),app=field('app-content');activeKey=key;
    document.title=routeTitle(r,p,window.RadarData.manifest||{});
    const saved=screenStates.get(key);let autoReading=null;visibleCount=saved?.count||20;
    Router.updateNavActive();syncHeader();
    if(window.RadarData.error){app.innerHTML=Views.error(window.RadarData.error.message);return;}
    if(!window.RadarData.loaded){app.innerHTML=Views.loading();return;}
    const m=window.RadarData.manifest;
    const mount=html=>{if(seq!==renderSequence)return false;app.innerHTML=html;return true;};
    window.scrollTo({top:0,behavior:'instant'});
    try{
      if(r==='/'&&p.date&&p.date!==m.today){
        mount(Views.loading());
        const historical=await loadDailyData(p.date,{snapshot:false});
        if(seq!==renderSequence)return;
        mount(editionDigest(m,historical,p.date));
      }else if(r==='/')mount(Views.home(m));
      else if(r==='/calendar')mount(Views.calendar(m,p.month));
      else if(r==='/today'){
        const day=p.date||m.today;mount((!p.date&&!p.search?editionNotice({...m,dailyLoadError:false}):'')+toolbar(p,day));
        if(saved){field('radar-filter-more').hidden=!saved.advanced;document.querySelector('[data-toggle-filter]').setAttribute('aria-expanded',String(saved.advanced));}
        await filter(false);return;
      }else if(r==='/company'){
        mount('<div class="radar-page-heading"><h2>企业追踪</h2><a class="radar-text-link radar-back-button" href="#'+esc(safeBack(p.back))+'">← 返回</a></div><div class="radar-company-heading radar-company-loading"><h2>'+esc(window.RadarObservations?.displayName(A.canonical(p.name||''))||A.canonical(p.name||''))+'</h2><p role="status">正在读取企业进展…</p><div class="radar-ai-skeleton" aria-hidden="true"><span></span><span></span><span></span></div></div>');const records=await readCompany(p.name||'');if(seq!==renderSequence)return;
        mount(companyPage(p.name||'',records));showRows(true);
        if(saved?saved.aiOpen:p.reading==='1')autoReading=A.canonical(p.name||'');
      }else if(r==='/observations'||r==='/topic'){
        mount(window.RadarObservations.loading());const observations=await window.RadarObservations.read();if(seq!==renderSequence)return;
        mount(r==='/topic'?window.RadarObservations.topic(observations,p):window.RadarObservations.hub(observations,p,!p.view&&!p.q?watchDirectory(m):''));
      }else if(r==='/weekly'){
        const week=p.week||m.current_week;mount(Views.loading());
        const data=week===m.current_week&&m.summary?.week?m:await loadWeeklyData(week);
        if(seq!==renderSequence)return;mount('<a class="radar-text-link radar-back" href="#/observations">← 返回观察</a>'+Views.weekly(data,m.available_weeks||[]));
      }else if(r==='/briefing'){
        const type=p.type==='monthly'?'monthly':'weekly',aliases=m.briefing_aliases||{};
        if(!m.briefings||Date.now()-m.briefingsReadAt>60000){
          mount(Views.loading());
          try{
            m.briefings=await loadBriefingsIndex();
            m.briefingsReadAt=Date.now();
          }catch{
            if(!p.id)throw Error('暂时无法读取简报目录，请重试。');
            m.briefings=null;
          }
          if(seq!==renderSequence)return;
          document.title=routeTitle(r,p,m);
        }
        const available=(m.briefings?.[type]||[]).filter(id=>!aliases[id]),id=p.id||available[0];
        const notice=m.briefings?briefingNotice(type,available,id):'<p class="radar-edition-note">简报目录暂不可用，仅显示指定期次。</p>';
        if(!id){
          const other=type==='weekly'?'monthly':'weekly';
          mount(notice+'<a class="radar-text-link" href="#/briefing?type='+other+'">查看'+(other==='weekly'?'周报':'月报')+' →</a>');
          return;
        }
        mount(Views.loading());
        const data=await loadBriefingData(type,aliases[id]||id);if(seq!==renderSequence)return;
        mount((p.back?'<a class="radar-text-link radar-back" href="#'+esc(safeBack(p.back))+'">← 返回企业记录</a>':'')+notice+briefingDirectory(data,Views.briefing(data,available,type)));
      }else throw Error('页面未找到');
      if(seq===renderSequence)requestAnimationFrame(()=>{
        if(seq!==renderSequence)return;restoreScreen(key,p.target);
        if(autoReading&&!window.RadarComponents?.openReading(autoReading)){pendingReadingRestore={key,saved};window.RadarInterpretation?.open(autoReading);}
      });
    }catch(error){if(seq===renderSequence){mount('<div class="radar-empty" role="alert">'+esc(error.message||'内容暂时无法读取')+'<p><button class="radar-text-link" type="button" data-retry-page>重新读取</button> · <a href="#/today">返回动态</a></p></div>');}}
  };
  // URLSearchParams also correctly decodes spaces and names containing '&'.
  Router.getQueryParams=function(){
    const p=Object.fromEntries(new URLSearchParams((location.hash.split('?')[1]||'')));
    if(!p.search&&['q','company','region','type','sector','from','to'].some(key=>p[key])){
      p.search='all';
      if(p.date&&!p.from&&!p.to){p.from=p.date;p.to=p.date;}
    }
    return p;
  };
  const nav=Router.updateNavActive;
  Router.updateNavActive=function(){nav.call(this);const route=this.getRoute();if(route==='/company'){document.querySelector('[data-route="'+(/^\/(observations|topic)/.test(params().back||'')?'/observations':'/today')+'"]')?.classList.add('active');}if(route==='/topic'||route==='/weekly')document.querySelector('[data-route="/observations"]')?.classList.add('active');document.querySelectorAll?.('.nav-item').forEach(item=>{if(item.classList.contains('active'))item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');});};
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-retry-page]'))renderPage();
    const compact=e.target.closest('[data-company-card]');if(compact)Router.navigate(companyLink(compact.dataset.companyCard).slice(1));
    const toggle=e.target.closest('[data-toggle-filter]');
    if(toggle){const box=field('radar-filter-more');box.hidden=!box.hidden;toggle.setAttribute('aria-expanded',String(!box.hidden));saveScreen();}
    if(e.target.closest('[data-clear-filter]')){
      ['radar-filter-input','radar-company','radar-region','radar-type','radar-type-name','radar-sector'].forEach(id=>field(id).value='');
      field('radar-featured').setAttribute('aria-pressed','false');field('radar-custom-type').hidden=true;filter();
    }
    const featured=e.target.closest('#radar-featured');
    if(featured){featured.setAttribute('aria-pressed',String(featured.getAttribute('aria-pressed')!=='true'));filter();}
    if(e.target.closest('#radar-unclassified,[data-show-unclassified]')){
      const sector=field('radar-sector');sector.value=sector.value==='待分类'?'':'待分类';filter();
    }
    if(e.target.closest('[data-retry-history]'))filter(false);
    if(e.target.closest('[data-retry-record]'))hydrateRecord(e.target.closest('[data-row]'));
    const month=e.target.closest('[data-timeline-month]');if(month)jumpTimelineMonth(month.dataset.timelineMonth);
    const expand=e.target.closest('[data-event-details]>summary')||e.target.closest('[data-expand-record]');
    if(expand){
      e.preventDefault();
      const details=expand.matches?.('[data-expand-record]')?expand.closest('[data-row]').querySelector('[data-event-details]'):expand.parentElement;
      details.open=true;
      details.querySelector('.radar-event-body').focus({preventScroll:true});
    }
    const collapse=e.target.closest('[data-collapse-record]');
    if(collapse){
      const details=collapse.closest('[data-event-details]'),article=details.closest('[data-row]');
      details.open=false;
      details.querySelector('summary').focus({preventScroll:true});
      if(article.getBoundingClientRect().top<64)article.scrollIntoView({block:'start',behavior:'auto'});
      saveScreen();
    }
    if(e.target.closest('[data-history-more]')){saveScreen();visibleCount+=20;showRows(Router.getRoute()==='/company');}
  });
  document.addEventListener('toggle',e=>{if(e.target.matches?.('[data-event-details]')&&e.target.open)hydrateRecord(e.target.closest('[data-row]'));if(e.target.matches?.('[data-company-context]')&&e.target.isConnected)saveScreen();},true);
  document.addEventListener('keydown',e=>{const compact=e.target.closest('[data-company-card]');if(compact&&(e.key==='Enter'||e.key===' ')){e.preventDefault();Router.navigate(companyLink(compact.dataset.companyCard).slice(1));}});
  document.addEventListener('submit',e=>{if(e.target.id==='radar-history-filter'){e.preventDefault();clearTimeout(filterTimer);filter();}});
  document.addEventListener('input',e=>{
    if(['radar-filter-input','radar-company','radar-type-name'].includes(e.target.id)){clearTimeout(filterTimer);filterTimer=setTimeout(()=>filter(),180);}
    if(['radar-from','radar-to'].includes(e.target.id))filter();
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='radar-scope'){
      const custom=e.target.value==='custom';field('radar-date-range').hidden=!custom;
      if(custom)field('radar-from').focus();
      filter();
    }else if(e.target.id==='radar-type'){
      const custom=e.target.value==='__detail__';field('radar-custom-type').hidden=!custom;
      field('radar-type-name').value='';if(custom)field('radar-type-name').focus();
      filter();
    }else if(['radar-company','radar-region','radar-type-name','radar-sector','radar-from','radar-to'].includes(e.target.id))filter();
  });
  document.addEventListener('DOMContentLoaded',()=>{history.scrollRestoration='manual';try{for(const [k,v] of JSON.parse(sessionStorage.getItem('radar-reading-state')||'[]'))screenStates.set(k,v);}catch{}});
  window.addEventListener('pagehide',saveScreen);
  let timelineScrollPending=false;
  window.addEventListener('scroll',()=>{if(!field('radar-month-index')||timelineScrollPending)return;timelineScrollPending=true;requestAnimationFrame(()=>{timelineScrollPending=false;syncTimelineMonth();});},{passive:true});
  function onReadingPaint(){
    if(!pendingReadingRestore||pendingReadingRestore.key!==activeKey)return;
    const {key,saved}=pendingReadingRestore;pendingReadingRestore=null;
    if(saved?.aiDetails){const details=document.querySelector('[data-ai-details]');if(details)details.open=true;}
    requestAnimationFrame(()=>{if(activeKey===key)restoreScreen(key,params().target);});
  }
  window.RadarReading={onReadingPaint,briefingNotice,editionNotice,eventLink,companyLink,streamRow,dailyRows,readCompany,companyPage,timelineMonths,jumpTimelineMonth,replaceRoute};
})();
