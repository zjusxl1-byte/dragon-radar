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
      return (name?name+'｜':'')+'企业进展'+suffix;
    }
    if(route==='/topic')return (p.company?'企业观察':'产业专题')+suffix;
    if(route==='/observations')return (p.view==='topics'?'产业专题':p.view==='leads'?'进展线索':'企业观察')+suffix;
    return ({'/':'寻龙雷达 - 杭州未来"六小龙"发现系统','/today':'企业动态'+suffix,'/calendar':'收录日历'+suffix,'/weekly':'收录分布'+suffix})[route]||'寻龙雷达';
  }
  const shanghaiDay=()=>A.shanghaiClock().toISOString().slice(0,10);
  function editionNotice(data){
    const notes=[];
    if(data.today<shanghaiDay())notes.push('最新一期为 '+data.today+'，今日新一期尚未刊出。');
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
    if(timing.kind==='unknown')return timing.published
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
      '<li class="rd-entry"><a class="rd-fact" href="'+esc(routeLink('/',{date:day,view}))+'">'+esc(title)+'</a><small>'+esc(day)+(view==='watch'?' · 相关报道':' · 共同参与')+'</small></li>').join('')+'</ul></section>';
  }
  function watchDirectory(m,excluded=new Set()){
    const days=Object.entries(m.reader_tracks||{}).flatMap(([name,rows])=>rows.filter(x=>x[2]==='watch').map(([day,title])=>[day,title,name]));
    if(!days.length)return '';
    days.sort((a,b)=>b[0].localeCompare(a[0]));
    const seen=new Set();
    const recent=days.filter(([, ,name])=>{const k=A.canonical(name);if(seen.has(k)||excluded.has(k))return false;seen.add(k);return true;}).slice(0,5);
    if(!recent.length)return '';
    return '<section class="rd-more" data-reader-track><h3>其他企业近况</h3><ul>'+recent.map(([day,title,name])=>
      '<li class="rd-entry"><div><a class="rd-name" href="'+esc(companyLink(name))+'">'+esc(name)+'</a><span>'+esc(day)+'</span></div>'+
      '<a class="rd-fact" href="'+esc(routeLink('/',{date:day,view:'watch'}))+'">'+esc(title)+'</a></li>').join('')+'</ul></section>';
  }
  // One reading guide per original event. Group aliases only where the daily
  // issue or history already links them. This does not alter the source rows.
  function readerIndex(records,day){
    const index=new Map(),groups=new Map();
    const nameOf=r=>String(r.company_name||r.company||'');
    for(const r of records){
      const name=nameOf(r),conflict=r.identity_conflict||r.identity_status==='ambiguous';
      const key=conflict||!name?r:r.reading_group||r.company_entity_id||(r._radarSnapshot?name:A.canonical(name));
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(r);
    }
    for(const group of groups.values()){
      const status=r=>r._radarSnapshot?'':A.discovery(r,day);
      const follow=group.some(r=>r.follow===true||r.prior?.some(h=>h.day<day)||status(r)==='follow');
      const first=!follow&&group.some(r=>r.follow===false||status(r)==='first');
      const aliases=group.map(nameOf).filter(n=>n.length>=2).sort((a,b)=>a.length-b.length);
      for(const r of group){
        const raw=nameOf(r),desc=String(r.event_desc||r.reason||'');
        let headline=r.event_headline||desc||r.title||r.article_title||raw;
        const explicit=headline.match(/^(.{2,16}?)(?=完成|发布|推出|获批|宣布|入选|连续完成|披露|签署|获得)/)?.[1];
        let name=aliases.find(n=>raw.includes(n))||raw;
        if(explicit&&raw.startsWith(explicit)&&explicit.length<name.length)name=explicit;
        name=name.replace(/^(.{4,}?)(?:科技)?(?:股份)?有限公司$/,'$1');
        if(raw&&headline.startsWith(raw))headline=name+headline.slice(raw.length);
        const reference=['product','research_team','institution','university'].includes(r.subject_type)||
          ['标杆','回顾'].includes(r.event_type)||r.event_signal==='context'||
          !!raw&&headline.includes('产品'+raw.replace(/[“”「」]/g,''));
        const blocked=!raw||r.identity_conflict||r.identity_status==='ambiguous'||r.kind==='risk'||r.lens==='watch';
        const lane=blocked?'':reference?'reference':follow?'follow':first?'first':'';
        // Use only the selected event for its reading note and deep link.
        const text=headline+'。'+desc;
        const insight=readableInsight(r.insight)?r.insight:'';
        let why='',evidence='',lead=false;
        const angle=text+'。'+insight;
        let sector=angle.match(/(?:磁悬浮分子泵|角色机器人|灵巧手|机器人技能|基因检测|四维重建|推理芯片|智能体数据库|微短剧|非遗数字化|机器人训练|AI教育|新能源汽车|固态电池|视频生成|脑机接口)/)?.[0]||A.sectors(r)[0]||'';
        if(/待分类|未分类|其他|未知|未明确/.test(sector))sector='';
        if(/非遗|越窑青瓷/.test(text))sector='非遗数字化';
        if(/汽车/.test(name)&&/车型|万辆/.test(angle))sector='汽车制造';
        if(/音乐创作智能体/.test(desc))sector='音乐生成';
        if(r.event_type==='融资'){
          const amount=desc.match(/完成([^。，]{2,22})融资/)?.[1];
          if(amount&&headline.startsWith(name+'完成')&&headline.endsWith('融资'))headline=name+'完成'+amount.replace(/人民币/,'')+'融资';
          headline=headline.replace(/融资拟/,'融资，拟').replace(/([亿万]元)([A-F]\+?轮)/,'$1 $2');
          if(/新厂/.test(desc)&&/批量交付/.test(desc)&&/售后/.test(desc))why='扩产后，批量交付和售后能否跟上？';
          else if(/研发/.test(desc)&&/全球市场/.test(desc)&&/海外用户的反馈/.test(insight)){
            const brand=desc.match(/品牌([A-Za-z0-9.-]+)所属公司/)?.[1];
            const investor=desc.match(/，由([^。]{2,10})独家投资。/)?.[1];
            if(investor)headline+='，'+investor+'独家投资';
            why=(brand?brand+' ':'')+'拟拓展海外市场，能否赢得付费用户？';
          }else evidence=desc.match(/资金(?:将|拟|主要)[^。]{4,60}。/)?.[0]||'';
        }
        if(/入选/.test(headline)){
          const only=desc.match(/是([\u4e00-\u9fa5]{2,6}[区县市])本次唯一获评企业。/)?.[1];
          if(only)headline=headline.replace(/名单$/,'')+'，'+only+'仅此一家';
        }
        const assay=insight.match(/公司用于([^。]{2,20}检测)的试剂盒和分析软件已于(\d{4})年获批，可用([^。]{1,5})样本开展检测/);
        if(assay&&/医疗服务价格项目/.test(desc)&&/医院开单/.test(insight)&&/各地项目对应的产品尚未披露/.test(insight)){
          lead=true;
          sector=assay[1].endsWith('基因检测')?'基因检测':assay[1];
          headline=name+assay[3]+'检测获批后，医院能常规开单吗？';
          evidence=assay[1]+'产品已于'+assay[2]+'年获批，多地陆续推出相关医疗服务价格项目。';
          const growth=/称，[^。]*检测量[^。]*均有明显增长/.test(desc);
          why=(growth?'公司称检测量增长。':'')+'各地收费项目是否覆盖这款产品，尚未披露。';
        }else if(/灵巧手/.test(text)&&/同款硬件/.test(insight)&&/控制程序/.test(insight)){
          why='若能在同款硬件上复现，开发者就能少写一套控制程序。';
        }else if(/机器人技能/.test(text)&&/复用已有的操作模型/.test(insight)&&/技能编排/.test(insight)){
          why='开发者可复用操作模型，把任务拆解和技能编排交给平台。';
        }else if(/青瓷拉坯/.test(desc)&&/切换视角/.test(desc)&&/固定机位/.test(insight)){
          if(/多台相机/.test(desc))headline=name+'用多台相机记录青瓷拉坯';
          why='学拉坯时可以暂停、换角度，看清师傅的手势。';
        }else if(/非遗知识图谱/.test(desc)&&/衍生设计/.test(desc)){
          why='把纹样与材料、工序关联起来，方便设计师开发衍生品。';
        }else if(/海外微短剧热榜/.test(text)&&/审校内容/.test(insight)){
          why='进入更多市场，还要看内容能否适应当地的文化习惯。';
        }else if(/音乐创作智能体/.test(desc)&&/联合首发/.test(desc)&&/音乐可视化/.test(desc)){
          const product=desc.match(/音乐创作智能体([^，。]{2,18})近期联合首发([^。]+)。/);
          if(product&&product[2].startsWith(name))headline=name+' '+product[2].slice(name.length)+' 由 '+product[1]+' 联合首发';
          if(/省去把音频导到另一款工具/.test(insight))why='创作者可以直接为音乐配上短视频画面，省去跨软件导出音频的步骤。';
        }else if(/仿真成功率/.test(headline)&&/自动评分的仿真任务/.test(insight)){
          why='开发者可把演示视频转为自动评分的仿真任务，减少手工搭建场景的工作。';
        }else if(/业务量达饱和/.test(headline)&&/强化训练占集群负载的近三分之二/.test(insight)){
          why='强化训练约占集群负载的三分之二，这批芯片已经在生产环境中承担训练任务。';
        }else if(/部分病例/.test(insight)&&/效果能维持多久/.test(insight)){
          why='这是公司披露的部分病例。效果能维持多久、对日常用眼帮助多大，仍需观察。';
        }else if(/固态电池/.test(text)&&/未将这两笔投资对应到同一融资轮次/.test(desc)){
          why='两级基金都已投资，是否属于同一轮融资尚不清楚。';
        }else if(/设计值/.test(text)&&/实测/.test(insight)){
          why='先看实测带宽能否接近设计值，再判断对推理速度的影响。';
        }else if(/开发阶段/.test(insight)&&/大规模上线/.test(insight)&&/提升约10倍/.test(desc)){
          why='开发阶段生成速度提升约 10 倍，大规模上线后的表现仍待观察。';
        }
        if(!why&&insight&&insight!==desc&&insight!==headline&&!/入选.+仅此一家/.test(headline)){
          const sentence=insight.match(/^([^。！？]{8,50}。)(?!但|不过|仍|尚|然而|实际|该结果|这一数据)/)?.[1];
          if(sentence&&!desc.includes(sentence)&&!headline.includes(sentence.slice(0,-1)))why=sentence;
        }
        index.set(A.anchor(r),{lane,name,sector,headline,why:why||evidence,evidence,lead});
      }
    }
    return index;
  }
  function coverLead(data){
    const edition=data.summary?.today?.fullEdition;
    return edition&&!data.dailyLoadError?editionDigest(data,edition,data.today,true):'';
  }
  function editionDigest(data,edition,day,leadOnly=false,target=params().target){
    const guide=readerIndex(edition.targets||[],day);
    const note=p=>guide.get(A.anchor(p.row))||{};
    const d=A.digest(edition.targets||[],edition.negatives||[],day);
    const tracked=A.digest(edition.radar_watch||[],[],day).all;
    const company=r=>r.company_name||r.company||'相关企业';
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
      first:news.filter(p=>note(p).lane==='first'),follow:news.filter(p=>note(p).lane==='follow'),reference:news.filter(p=>note(p).lane==='reference'),unknown:all.filter(p=>p.stage==='unknown'),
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
    const url=view=>routeLink('/',{...(past?{date:day}:{}),...(view==='picks'?{}:{view})});
    const view=params().view||'picks';
    const titles={edition:'完整日报',local:'杭州相关报道',subjects:'全部企业',first:'新发现',follow:'持续关注',
      recent:'近期进展',capital:'融资与上市',watch:'更多企业近况',risk:'风险提示',unknown:'其他动态'};
    const active=target?(entries.watch.some(p=>A.anchor(p.row)===target)?'watch':'edition'):
      Object.hasOwn(titles,view)?view:'picks';
    const label=r=>r.event_headline||r.event_desc||r.reason||r.title||r.article_title||company(r);
    const companyAnchor=n=>'<a class="rd-name" href="'+esc(companyLink(n))+'">'+esc(n)+'</a>';
    const go=r=>esc(r.lens==='watch'?companyLink(company(r)):eventLink({...r,date:day}));
    const monthDay=t=>/^\d{4}-\d\d-\d\d$/.test(t)?(t.slice(0,4)!==shanghaiDay().slice(0,4)?t.slice(0,4)+'年':'')+Number(t.slice(5,7))+'月'+Number(t.slice(8))+'日':'';
    const mast=title=>'<div class="rd-byline"><h2>'+esc(title)+'</h2><a href="'+esc(routeLink('/calendar',{month:day.slice(0,7)}))+'" aria-label="按日期浏览，当前为'+esc(day)+'"><time datetime="'+esc(day)+'">'+esc(monthDay(day))+'</time>  ›</a></div>';
    const sourceLink=r=>{
      const link=A.safeURL(r.link),date=A.eventTiming(r,day).published,published=date&&monthDay(date);
      const origin=link?'<a href="'+esc(link)+'"'+(r.article_title?' title="'+esc(r.article_title)+'"':'')+' target="_blank" rel="noopener noreferrer" aria-label="阅读'+esc(r.source||'报道')+'原文">'+esc(r.source||'原文')+' ↗</a>':esc(r.source);
      return origin+(published?(origin?' · ':'')+'<time datetime="'+esc(date)+'">'+esc(published)+'</time>'+(active==='picks'?'报道':''):'');
    };
    const previous=group=>group.flatMap(p=>p.row.prior||[]).filter(h=>h.day<day&&h.title).sort((a,b)=>b.day.localeCompare(a.day))[0];
    const archive=esc(routeLink('/today',{date:day}));
    const risks=d.risks.length?'<aside class="rd-risk"><h3>风险提示</h3><ul>'+d.risks.map(r=>
      '<li><a href="'+go(r)+'">'+esc(label(r).includes(company(r))?label(r):company(r)+'｜'+label(r))+'</a></li>').join('')+'</ul></aside>':'';
    const intro=past?'':editionNotice(data);
    const empty='<p class="rd-empty">这一期没有相应的企业动态。</p>';
    // Only use an editorial choice tied to a specific part of this exact issue.
    // The edition stays readable when optional context is absent.
    function chosen(){
      const today=data.summary?.today;
      const context=edition.reader_context||(!past&&today?.fullEdition===edition&&today?.reviewed_focus?
        {schema:'radar-reading.v1',focus:today.reviewed_focus,focus_status:today.focus_status}:null),choices=new Map();
      if(context?.schema!=='radar-reading.v1'||!['reviewed','partial'].includes(context.focus_status))return choices;
      for(const f of Array.isArray(context.focus)?context.focus:[]){
        const p=news.find(x=>x.row.id&&x.row.id===f?.card_id);
        if(!p||!Number.isInteger(f.part)||f.part<0||choices.has(p.subject))continue;
        const part=f.part?p.row.additional?.[f.part-1]:p.row;
        if(!part||!f.change||f.change!==(part.event_headline||part.title)||f.basis!==part.insight||!readableInsight(f.basis))continue;
        const known=new Set([p.row.link,...(part.analysis_sources||[]).map(s=>s.link)].map(link=>A.safeURL(link)).filter(Boolean));
        if(!Array.isArray(f.sources)||!f.sources.length||!f.sources.every(s=>known.has(A.safeURL(s?.link))))continue;
        choices.set(p.subject,{...f,p,rank:choices.size});
      }
      return choices;
    }
    function highlights(){
      const choices=chosen();
      // Rank distinct reports, never infer a registered location from a company name.
      const priority=p=>{
        const r=p.row,title=label(r);
        if(choices.get(p.subject)?.p===p)return choices.get(p.subject).rank-1000;
        if(note(p).lead)return -1;
        if(p.local&&/入选|获批|中标|投产/.test(title))return 0;
        if(/融资/.test(r.event_type)&&/完成|获得|获投/.test(title)&&(/^杭州/.test(company(r))||p.local))return 1;
        if(r.event_type==='技术'&&p.row.prior?.length&&/开源|发布|推出|开放/.test(title))return /开源/.test(title)?1.5:2;
        if(p.local&&/交付|量产|合作|销售/.test(title))return 3;
        if(p.local)return 4;
        return capital(p)?5:6;
      };
      const eligible=news.filter(p=>!p.conflict&&A.safeURL(p.row.link)&&
        (p.row.event_headline||p.row.event_desc)&&p.row.event_type!=='标杆'&&p.row.event_signal!=='context'&&
        !['plan','history'].includes(p.timing.kind)&&!label(p.row).includes('产品'+company(p.row).replace(/[“”「」]/g,''))&&
        !(p.row.identity_status==='unresolved'&&p.stage==='follow'&&!label(p.row).startsWith(company(p.row))));
      const pool=[...eligible].sort((a,b)=>priority(a)-priority(b)||order(a,b));
      const used=new Set(),articles=new Set(),main=[],follow=[];
      function fill(list,items,limit){
        for(const p of items){
          if(list.length>=limit)break;
          if(used.has(p.subject)||articles.has(p.article))continue;
          const group=news.filter(q=>q.subject===p.subject);
          list.push({p,group,choice:choices.get(p.subject)?.p===p?choices.get(p.subject):null});
          used.add(p.subject);articles.add(p.article);
        }
      }
      fill(main,pool.filter(p=>note(p).lane==='first'),3);
      if(!main.length)fill(main,pool.filter(p=>!note(p).lane),3);
      if(!main.length&&d.retrospective)fill(main,news.filter(p=>!p.conflict&&note(p).lane!=='reference'&&note(p).lane!=='follow'),3);
      // A news roundup can report unrelated events for a new company and a
      // returning company. Keep one article per section and one company per page.
      articles.clear();
      fill(follow,pool.filter(p=>note(p).lane==='follow'),2);
      const references=[];
      articles.clear();
      fill(references,entries.reference.filter(p=>!p.conflict&&A.safeURL(p.row.link)),2);
      return {main,follow,references};
    }
    if(leadOnly){
      const {main,follow,references}=highlights(),first=main[0]||follow[0]||references[0];
      if(leadOnly==='order')return [...main,...follow,...references].map(({p})=>A.anchor(p.row));
      return first?(first.choice?.change||note(first.p).headline||label(first.p.row)):'';
    }
    function cover({main,follow,references}){
      const targetFor=(p,choice)=>choice?.part?routeLink('/',{date:day,target:A.anchor(p.row)}):eventLink({...p.row,date:day});
      const heading=(lane,title)=>{
        const href=routeLink('/today',{date:day,lane});
        const count=lane==='reference'?entries.reference.length+' 条':bySubject(entries[lane]).length+' 家';
        return '<div class="rd-section-head"><h2>'+esc(title)+'</h2><a data-discovery="'+lane+'" href="'+esc(href)+'" aria-label="查看全部'+esc(title)+'">全部 '+count+' <span aria-hidden="true">→</span></a></div>';
      };
      const imageFor=sector=>{
        if(/基因|生物医药|医疗|生命健康|体外诊断/.test(sector))return 'health';
        if(/机器人|具身智能|灵巧手/.test(sector))return 'robotics';
        if(/算力|人工智能|芯片|半导体/.test(sector))return 'computing';
        if(/传感|光电/.test(sector))return 'sensing';
        if(/鞋履|制鞋/.test(sector))return 'footwear';
        return '';
      };
      function story({p,group,choice},featured){
        const r=p.row,raw=company(r),g=note(p),name=g.name||raw,href=esc(targetFor(p,choice));
        const title=choice?.change||g.headline||label(r);
        let action=title.startsWith(raw)?title.slice(raw.length):title.startsWith(name)?title.slice(name.length):title;
        if(p.timing.kind==='plan'&&!/计划|拟|预计/.test(title))action='计划｜'+action;
        if(p.timing.kind==='history'&&!/^回顾/.test(title))action='回顾｜'+action;
        const pic=featured&&imageFor(g.sector||'');
        const art=pic?'<img src="./assets/editorial/'+pic+'.jpg" fetchpriority="high" alt="" title="行业配图"><small class="rd-image-note">行业配图</small>':'';
        const sector=g.sector&&g.sector!==name?'<span class="rd-specialty">'+esc(g.sector)+'</span>':'';
        const headingText=esc(action).replace(/^.{2,10}，(?=.{5,12}？$)|[^，。！？]{5,11}？$|“[^”]{2,8}”|(?:Pre-)?[A-F]\+?轮融资|天使\+?轮融资/g,term=>'<span class="rd-term">'+term+'</span>');
        const prior=g.lane==='follow'&&previous(group);
        const prev=prior&&g.sector&&prior.title.includes(g.sector)?prior:null;
        const evidence=g.evidence&&g.evidence!==g.why?g.evidence:'';
        // Do not substitute an unverified briefing suggestion for a missing selection.
        const stale=!choice&&(edition.reader_context||!past&&data.summary?.today?.reviewed_focus);
        const why=choice?.basis||(!stale?g.why:'');
        const fact=(!choice&&!stale?evidence:'')||((!why||featured&&!choice)&&r.event_desc!==title?r.event_desc:'');
        const sources=choice?choice.sources:[r];
        const meta=sources.map(s=>sourceLink(s.link===r.link?r:s)).join(' · ');
        const stamp=!r.event_headline&&p.timing.event?'<small>事件 '+esc(p.timing.event)+'</small>':'';
        const related=window.RadarObservations?.articleHref?.(r,safeBack(location.hash.slice(1)||'/'));
        const links=(related?'<a class="rd-reading" href="'+esc(related)+'">读观察</a>':'')+trackButton(raw);
        return '<article class="rd-story" data-focus-event="'+esc(A.anchor(r))+'"><h3><a href="'+href+'" title="'+esc(raw)+'" aria-label="'+esc(title)+'">'+art+
          '<span class="rd-identity"><strong>'+esc(name)+'</strong>'+sector+'</span>'+
          (action?'<span class="rd-action">'+headingText+'</span>':'')+'</a></h3>'+
          (fact?'<p class="rd-proof">'+esc(fact)+'</p>':'')+
          (why&&why!==action&&why!==title?'<p class="rd-angle"><b>看点</b>'+esc(why)+'</p>':'')+stamp+
          (prev?'<a class="rd-before" href="'+esc(companyLink(raw))+'">'+esc(monthDay(prev.day)+' · '+prev.title)+'</a>':'')+
          '<div class="rd-source"><span>'+meta+'</span><span class="rd-read-links">'+links+'</span></div></article>';
      }
      const section=d.retrospective?'本期回顾':day===shanghaiDay()?'今日新发现':'当日新发现';
      const first=main[0]&&note(main[0].p).lane==='first';
      const date='<a class="rd-issue-date" href="'+esc(routeLink('/calendar',{month:day.slice(0,7)}))+'" aria-label="按日期浏览，当前为'+esc(day)+'"><time datetime="'+esc(day)+'">'+esc(monthDay(day))+'</time>  ›</a>';
      const top=first?heading('first',section):'<div class="rd-section-head"><h2>'+(d.retrospective?'本期回顾':main.length?'本期重点':'本期动态')+'</h2></div>';
      const opening='<header class="rd-front-head">'+top+date+'</header>';
      const leads=main.length?'<div class="rd-leads"><div class="rd-hero">'+story(main[0],true)+'</div>'+
        (main.length>1?'<div class="rd-side">'+main.slice(1).map(s=>story(s,false)).join('')+'</div>':'')+'</div>':
        (!news.length?(risks?'':empty):!follow.length&&!references.length?'<p class="rd-empty">本期企业进展见完整日报。</p>':'');
      const continuing=follow.length?'<section class="rd-follow">'+heading('follow','持续关注')+follow.map(s=>story(s,false)).join('')+'</section>':'';
      const aside=references.length?'<section class="rd-reference">'+heading('reference','行业参照')+references.map(({p})=>{
        const r=p.row,g=note(p),title=g.headline||label(r);
        return '<article><h3><a href="'+esc(targetFor(p))+'">'+esc(title)+'</a></h3>'+
          (g.why&&g.why!==title?'<p>'+esc(g.why)+'</p>':'')+'<div class="rd-source">'+sourceLink(r)+'</div></article>';
      }).join('')+'</section>':'';
      return '<section class="rd-digest rd-cover rd-dispatch">'+intro+opening+risks+leads+
        '<div class="rd-further">'+continuing+aside+'</div>'+
        '<nav class="rd-continue">'+(!data.dailyLoadError&&all.length?'<a href="'+esc(url('edition'))+'">阅读完整日报 →</a>':'')+
        '<a href="'+archive+'">查看全部动态 →</a></nav></section>';
    }
    if(active==='picks')return cover(highlights());
    function card({group,lead}){
      const name=lead.conflict?company(lead.row):lead.row.reading_name||lead.row.company_canonical_name||A.canonical(company(lead.row));
      const sources=new Map(),notes=new Set();
      const parts=group.map(p=>{
        const r=p.row,caption=label(r),fact=r.event_desc||r.reason||'',link=A.safeURL(r.link);
        if(link&&!sources.has(link))sources.set(link,r);
        const detail=(text,title,body)=>{
          if(!readableInsight(text)||notes.has(text)||text===title||text===body)return '';
          notes.add(text);
          return '<p class="rd-analysis"><b>解读　</b>'+esc(text)+'</p>';
        };
        const additional=(r.additional||[]).map(item=>'<h4>'+esc(item.title)+'</h4><p>'+esc(item.fact)+'</p>'+detail(item.insight,item.title,item.fact)).join('');
        const peers=(r.hz_peers||[]).length?'<p>共同参与　'+r.hz_peers.map(companyAnchor).join(' · ')+'</p>':'';
        for(const source of r.analysis_sources||[])if(A.safeURL(source.link)&&!sources.has(source.link))sources.set(source.link,source);
        const heading=caption.startsWith(name)&&/^(入选|发布|获|完成|宣布|推出|展示|与|联合|签署|启动)/.test(caption.slice(name.length))?caption.slice(name.length):caption;
        const title=r.lens==='watch'?esc(heading):'<a href="'+go(r)+'">'+esc(heading)+'</a>';
        return '<section data-digest-event="'+esc(A.anchor(r))+'" data-lens="'+(r.lens==='watch'?'watch':'news')+'"><h3>'+title+'</h3>'+
          (!link&&r.source?'<p class="rd-attribution">'+esc(r.source)+'</p>':'')+
          (p.timing.event||!link?timingLine({...r,date:day},true):'')+'<div class="rd-detail">'+
          (fact&&caption!==fact?'<p>'+esc(fact)+'</p>':'')+detail(r.insight,caption,fact)+additional+peers+'</div></section>';
      }).join('');
      const links=[...sources.values()].map(sourceLink).join(' · ');
      const share=lead.row.lens!=='watch'&&window.RadarShare?.registerEvent?.({...lead.row,date:day});
      return '<article class="rd-card" data-kind="'+(lead.row.lens==='watch'?'watch':'news')+'" data-digest-row="'+esc(A.anchor(lead.row))+'" tabindex="-1"><header>'+companyAnchor(name)+'</header>'+parts+
        (links?'<div class="rd-citations">'+links+'</div>':'')+'<footer>'+trackButton(name)+readingBadge(name)+
        (share&&group.length===1?'<button type="button" data-radar-share="'+esc(share)+'">分享</button>':'')+'</footer></article>';
    }
    const rows=active==='risk'?[]:layout(entries[active]||news);
    if(active==='edition'){
      const {main,follow}=highlights(),order=new Map([...main,...follow].map(({p},i)=>[p.subject,i]));
      rows.sort((a,b)=>(order.get(a.lead.subject)??order.size)-(order.get(b.lead.subject)??order.size));
    }
    const navigation=Object.entries(titles).filter(([key])=>key!=='unknown'&&(key==='edition'||(key==='risk'?d.risks:entries[key]).length)).map(([key,title])=>
      '<a href="'+esc(url(key))+'" data-view="'+key+'"'+(active===key?' aria-current="page"':'')+'>'+title+'</a>').join('');
    return '<section class="rd-digest rd-issue">'+intro+'<a class="rd-return" href="'+esc(url('picks'))+'">← 返回本期关注</a>'+mast(titles[active])+
      (active==='edition'||active==='risk'?risks:'')+(rows.length?rows.map(card).join(''):active==='risk'&&risks?'':empty)+
      '<nav class="rd-continue" aria-label="浏览本期其他内容">'+navigation+'<a href="'+archive+'">全部动态 →</a></nav></section>';
  }
  function readableInsight(text){
    return !!text&&!/[？?]|下次看什么|跟踪问题|属地[已待]核|主体关系待核|分析待完善|待审核/.test(text)&&
      !window.RadarInsightQuality?.needsReview(text,window.RadarData.manifest);
  }
  Views.home=function(data){
    const today=data.summary.today;
    const edition=today.fullEdition&&!data.dailyLoadError?today.fullEdition:{targets:today.top3||[],negatives:today.today_negatives||today.negatives||[]};
    return editionDigest(data,edition,data.today);
  };
  Views.calendar=function(data,month){
    const today=shanghaiDay(),current=today.slice(0,7);
    const selected=/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month||'')?month:data.today.slice(0,7);
    const [year,m]=selected.split('-').map(Number),title=year+'年'+m+'月';
    const {editions:dates,total,days,risks}=A.calendarStats(data.available_dates,selected);
    const dayKeys=(data.available_dates||[]).map(d=>d.date).sort(),firstDate=dayKeys[0];
    const monthKey=offset=>new Date(Date.UTC(year,m-1+offset,1)).toISOString().slice(0,7);
    const monthButton=(offset,enabled,arrow)=>{
      const key=monthKey(offset);
      return '<button type="button" class="radar-calendar-month" aria-label="查看 '+key+' 月" '+
        (enabled?'onclick="Router.navigate(\'/calendar?month='+key+'\')"':'disabled')+'>'+arrow+'</button>';
    };
    const dayLink=date=>esc(routeLink('/today',{date,calendar:date.slice(0,7)}));
    const first=(new Date(Date.UTC(year,m-1,1)).getUTCDay()+6)%7,last=new Date(Date.UTC(year,m,0)).getUTCDate();
    let cells='<span class="radar-calendar-empty" aria-hidden="true"></span>'.repeat(first),hasMissing=false;
    for(let day=1;day<=last;day++){
      const date=selected+'-'+String(day).padStart(2,'0'),info=dates.get(date),risk=info?.negative_count>0;
      const missing=!info&&date<=today&&(!firstDate||date>=firstDate),blank=info&&info.count===0;
      if(missing)hasMissing=true;
      const classes='radar-calendar-day'+(missing?' no-edition':blank?' empty-edition':info?' has-records':'')+(date===today?' is-today':'');
      const badge=missing?'未刊':info?info.count+'条':'';
      const content=(risk?'<span class="radar-calendar-risk" aria-hidden="true"></span>':'')+
        '<time datetime="'+date+'">'+day+'</time>'+(badge?'<small>'+badge+'</small>':'');
      const label=title+day+'日，'+(info?'已发布，'+info.count+'条动态'+(risk?'，含风险预警':''):
        missing?'未刊':date>today?'未到日期':'暂无收录');
      const attrs=' class="'+classes+'" aria-label="'+label+'"'+(date===today?' aria-current="date"':'');
      cells+=info?'<a'+attrs+' href="'+dayLink(date)+'">'+content+'</a>':'<div'+attrs+'>'+content+'</div>';
    }
    const todayAction=selected!==current?'<a class="radar-calendar-current" href="#/calendar?month='+current+'">回到今天</a>':
      dates.has(today)?'<a class="radar-calendar-current" href="'+dayLink(today)+'">查看今天 →</a>':'<span>今天尚未刊出</span>';
    const legend=[
      risks?'<span><i class="radar-calendar-risk-key" aria-hidden="true"></i>含风险预警（共 '+risks+' 条）</span>':'',
      dates.size>days?'<span><b>0条</b>当天无收录</span>':'',
      hasMissing?'<span><b>未刊</b>尚未发布</span>':''
    ].join('');
    const description='已刊 '+dates.size+' 天'+(dates.size>days?'，其中 '+(dates.size-days)+' 天为零条':'')+'。'+(risks?'动态含 '+risks+' 条风险预警。':'');
    // Use only titles already bound to this day's published version. Historical
    // patches cover a subset of stories, never a ranking for that edition.
    function dayPreview({date,count,negative_count}){
      const targetCount=count-negative_count;
      if(!targetCount)return {headline:'查看当天风险提示'};
      if(date===data.today){
        const lead=typeof coverLead==='function'&&coverLead(data);
        return typeof lead==='string'&&lead.trim()?{headline:lead}:{};
      }
      const patch=data.daily_reading_metadata?.[date],version=data.daily_versions?.[date];
      if(typeof version!=='string'||!/^[a-f0-9]{64}$/.test(version)||patch?.source_version!==version)return {};
      const entries=Object.entries(patch.targets||{}).filter(([i,r])=>/^(0|[1-9]\d*)$/.test(i)&&Number(i)<targetCount&&
        r&&r.event_signal!=='context'&&r.identity_status!=='ambiguous'&&
        typeof r.event_headline==='string'&&r.event_headline.trim()&&!/属地[已待]核|待审核|跟踪依据|主体待确认/.test(r.event_headline));
      const pick=entries.find(([,r])=>r.event_signal==='major')||entries[0];
      return pick?{headline:pick[1].event_headline,link:{slot:pick[0],version}}:{};
    }
    const recent=[...dates.values()].filter(d=>d.date<=today&&d.count>0&&/^\d{4}-\d\d-\d\d$/.test(d.date)&&d.date>=selected+'-01'&&d.date<=selected+'-'+last)
      .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3);
    const archive=recent.length?'<section class="rc-archive" aria-label="日报回看"><h3>日报回看</h3><ul>'+
      recent.map(entry=>{
        const {date}=entry,{headline,link}=dayPreview(entry),stamp=date.slice(5).replace('-','/');
        const caption=esc(headline||'查看当天重点').replace(/“[^”]{2,8}”/g,term=>'<span class="rc-term">'+term+'</span>');
        return '<li><a href="'+esc(routeLink('/',{date,...link}))+'"><span class="rc-stamp">'+esc(stamp)+'</span>'+
          '<span>'+caption+'</span><span aria-hidden="true">›</span></a></li>';
      }).join('')+'</ul></section>':'';
    return '<section class="radar-calendar-view animate-fade-in" aria-label="收录日历">'+
      '<div class="rc-title"><h2>收录日历</h2>'+todayAction+'</div>'+
      '<div class="radar-calendar-card"><div class="radar-calendar-heading">'+
      monthButton(-1,!!firstDate&&firstDate.slice(0,7)<selected,'‹')+'<div><p>'+title+'</p></div>'+
      monthButton(1,selected<current||dayKeys.some(key=>key.slice(0,7)>selected),'›')+'</div>'+
      '<div class="radar-calendar-weekdays" aria-hidden="true">'+['一','二','三','四','五','六','日'].map(d=>'<span>'+d+'</span>').join('')+'</div>'+
      '<div class="radar-calendar-grid" role="group" aria-label="'+title+'，选择日期查看动态" aria-description="'+description+'">'+cells+'</div>'+
      (legend?'<div class="radar-calendar-legend">'+legend+'</div>':'')+
      '<p class="radar-calendar-summary"><span>有收录 <strong>'+days+'</strong> 天</span><span>本月收录动态 <strong>'+total+'</strong> 条</span></p></div>'+archive+'</section>';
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
    const item={...r,company:r.company,event_desc:r.title,article_title:r.article_title,insight:readableInsight(r.insight)?r.insight:''};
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
    return html.replace(/<span(?: class="text-\[12px\]")?>(?:🏢|📰|💡)<\/span>/g,'').replace(/<p [^>]*>分析待完善[^<]*<\/p>/g,'').replace('小贾风险洞察','风险解读').replace('小贾深度洞察','解读');
  }
  function rowKey(r){return r.date+'-'+A.anchor(r);}
  function readingBody(r){
    const risk=r.kind==='risk'||/风险|负面/.test(r.event_type||'');
    let body=fullCard(risk?{...r,kind:'risk'}:r);
    // The reader supplies the headline and dates outside the legacy card.
    const tags=body.match(/<div class="radar-event-tags flex flex-wrap gap-1.5 mb-3.5">[\s\S]*?<\/div>/)?.[0]||'';
    const title=body.match(/<div class="mb-(?:2|3) text-\[14px\][^"]*border-l-\[3px\][^"]*">[\s\S]*?<\/div>/)?.[0]||'';
    body=body.replace(tags,'').replace(title,'');
    return {body:body+originTitle(r.article_title)};
  }
  function observations(r){
    return (r.observations||[]).length>1?'<details class="radar-observations"><summary>'+r.observations.length+' 篇相关报道</summary>'+r.observations.map(o=>'<p>'+esc(o.date)+' · '+esc(o.company)+' · '+esc(o.source||'来源见原文')+' <a href="'+esc(eventLink(o))+'">查看记录</a>'+(A.safeURL(o.link)?' · <a target="_blank" rel="noopener noreferrer" href="'+esc(A.safeURL(o.link))+'">原文</a>':'')+'</p>').join('')+'</details>':'';
  }
  function timelineEventText(r){
    // History title stores the reviewed event facts, not the publisher's headline.
    // Keep an intact sentence: dates, amounts and tentative stages must survive.
    const facts=String(r.title||r.event_desc||r.reason||'').trim();
    if(!facts)return {headline:'查看相关报道',excerpt:''};
    const caption=String(r.event_headline||'').trim();
    if(caption)return {headline:caption,excerpt:facts};
    const first=facts.match(/^[\s\S]*?[。！？][”’」』】）)]*/)?.[0]||facts;
    return {headline:first.trim(),excerpt:facts.slice(first.length).trim()};
  }
  function timelineRow(r,open=false,latest=false){
    const key=rowKey(r),risk=r.kind==='risk'||/风险|负面/.test(r.event_type||''),{body}=readingBody(r);
    const {headline,excerpt}=timelineEventText(r);
    const origin=A.archiveNames(r.company).length>1&&r.company!==A.canonical(r.company)?' · '+esc(r.company):'';
    const pending=!readableInsight(r.insight);
    const insight=latest&&r.insight&&!pending?'<aside class="radar-timeline-insight-preview"><strong>'+ (risk?'风险解读':'解读')+'</strong><p>'+esc(r.insight)+'</p></aside>':'';
    const shareKey=latest&&window.RadarShare?window.RadarShare.registerEvent({...r,event_desc:r.title}):'';
    const actions=latest?'<div class="radar-timeline-preview-actions">'+(A.safeURL(r.link)?'<a href="'+esc(A.safeURL(r.link))+'" target="_blank" rel="noopener noreferrer">阅读原文</a>':'')+(shareKey?'<button type="button" data-radar-share="'+esc(shareKey)+'">分享</button>':'')+'<button type="button" data-expand-record aria-label="展开'+esc(r.company)+'在'+esc(r.date)+'的动态解读">展开解读</button></div>':'';
    return '<article class="radar-stream-item radar-timeline-item '+(risk?'radar-risk-item':'')+(latest?' radar-timeline-latest':'')+'" data-row="'+esc(key)+'">'+
      '<div class="radar-timeline-stamp"><span><time tabindex="-1" datetime="'+esc(r.date)+'">'+esc(r.date)+'</time></span><span class="radar-timeline-source" title="'+esc(r.source||'来源见原文')+'">'+esc(r.source||'来源见原文')+origin+'</span>'+(risk?'<span class="radar-timeline-risk">风险预警</span>':'')+'</div><h3 class="radar-timeline-title" title="'+esc(headline)+'">'+esc(headline)+'</h3>'+
      '<details class="radar-event-details" data-event-details="'+esc(key)+'" '+(open?'open':'')+'><summary aria-label="展开'+esc(r.company)+'在'+esc(r.date)+'的动态解读">'+(excerpt?'<p class="radar-event-excerpt">'+esc(excerpt)+'</p>':'')+insight+(latest?'':'<span class="radar-reading-card-footer"><span class="radar-expand-label">展开解读 ↓</span></span>')+'</summary><div class="radar-event-body" tabindex="-1">'+body+'</div><div class="radar-reading-card-footer radar-collapse-footer"><button type="button" class="radar-expand-label" data-collapse-record aria-label="收起'+esc(r.company)+'在'+esc(r.date)+'的动态解读">收起解读 ↑</button></div></details>'+actions+observations(r)+'</article>';
  }
  // Reader notes belong to this edition. Never add them to the archive row
  // used for event identity, sources, rendering the original text or sharing.
  let streamNotes=new Map();
  function streamCategory(r,timing){
    if(r.kind==='risk'||/风险|负面/.test(r.event_type||''))return '风险';
    if(timing.kind==='history')return /^回顾/.test(r.event_headline||'')?'':'回顾';
    if(timing.kind==='plan')return '计划';
    return '';
  }
  function streamHeading(r,note){
    const name=String(note?.name||r.company_name||r.company||'').trim();
    const headline=String(note?.headline||timelineEventText(r).headline).trim();
    // Move a complete leading name into the byline. Preserve a headline
    // beginning with a date, quotation or another participant in its entirety.
    const prefix=headline.match(/^回顾[｜|]/)?.[0]||'';
    const rest=name&&headline.startsWith(prefix+name)?headline.slice(prefix.length+name.length).trim():'';
    const action=rest&&!/^[，。！？、；：:.,!?）)》”"’]|^(?:股份|有限|科技有限)公司/.test(rest)?rest:headline;
    const sector=note?note.sector:!r.reader_sector_basis&&A.sectors(r)[0];
    const why=String(note?.why||'').trim(),plain=text=>text.replace(/[\s。！？!?]+$/g,'');
    const repeated=[headline,action,r.title].some(t=>t&&plain(t)===plain(why));
    const lead=prefix&&action!==headline?'<span class="rd-event-leadin">'+esc(prefix)+'</span>':'';
    const identity='<span class="rd-event-identity">'+lead+'<strong class="rd-event-name">'+esc(name)+'</strong>'+
      (sector&&sector!==name?'<span class="rd-event-sector">'+esc(sector)+'</span>':'')+'</span>';
    return identity+'<h3 class="rd-event-headline" aria-label="'+esc(headline)+'">'+esc(action)+'</h3>'+
      (why&&!repeated?'<span class="rd-event-why">'+esc(why)+'</span>':'');
  }
  function streamRow(r,open=false,inCompany=false,latest=false,reading){
    if(inCompany)return timelineRow(r,open,latest);
    const key=rowKey(r),timing=A.eventTiming(r,r.date),category=streamCategory(r,timing);
    const note=reading||streamNotes.get(key);
    const company=note?.name||(r._radarSnapshot?r.company:A.canonical(r.canonical_name||r.company));
    const stamp=timing.published||r.date;
    const shortDate=stamp.slice(0,4)===window.RadarData.manifest.today.slice(0,4)?Number(stamp.slice(5,7))+'月'+Number(stamp.slice(8))+'日':stamp;
    const date='<time datetime="'+esc(stamp)+'">'+esc(shortDate)+(timing.published?'报道':'收录')+'</time>';
    const source=r.source?'<span>'+esc(r.source)+'</span>':'';
    const meta='<span class="rd-event-source">'+source+date+(category?'<span class="rd-event-category">'+esc(category)+'</span>':'')+'</span>';
    const eventDate=timing.event?(timing.kind==='plan'?'计划 ':'事件 ')+timing.event:'';
    const dates=[eventDate,timing.published&&r.date!==timing.published?'收录 '+r.date:''].filter(Boolean).join(' · ');
    const body=r.previewOnly?'<p class="radar-detail-loading" role="status">正在读取详情…</p>':readingBody(r).body;
    return '<article class="radar-stream-item radar-dynamic-item'+(category==='风险'?' radar-risk-item':'')+'" data-row="'+esc(key)+'" data-lane="'+esc(note?.lane)+'">'+
      '<details class="radar-event-details" data-event-details="'+esc(key)+'" '+(open?'open':'')+'>'+
      '<summary>'+streamHeading(r,note)+meta+'</summary>'+
      (dates?'<p class="rd-event-dates">'+esc(dates)+'</p>':'')+
      '<div class="radar-event-body" tabindex="-1">'+body+'</div>'+
      '<div class="rd-event-actions"><a class="rd-event-company" href="'+esc(companyLink(r.company))+'" aria-label="查看'+esc(company)+'历次进展">企业进展 →</a>'+
      '<button type="button" data-collapse-record aria-label="收起'+esc(company)+'的动态详情">收起 ↑</button></div></details>'+observations(r)+'</article>';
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
  const validLane=value=>['first','follow','reference'].includes(value)?value:'';
  function laneBar(day,lane,single){
    const labels={'':'全部',first:day===shanghaiDay()?'今日新发现':'当日新发现',follow:'持续关注',reference:'行业参照'};
    return '<div id="radar-lanes" role="group" aria-label="动态分类"'+(single?'':' hidden')+'>'+
      Object.entries(labels).map(([key,label])=>'<button type="button" data-stream-lane="'+key+
        '" aria-pressed="'+(lane===key)+'" aria-controls="radar-stream">'+label+'</button>').join('')+'</div>';
  }
  function toolbar(p,day){
    const scope=['today','week','all','custom'].includes(p.scope)?p.scope:
      (p.from||p.to)?(p.date===p.from&&p.date===p.to?'today':'custom'):p.search==='all'?'all':'today';
    const custom=scope==='custom',advanced=!!(p.company||p.sector||p.type&&p.type!=='融资'||p.region&&p.region!=='杭州');
    const calendar=/^\d{4}-(?:0[1-9]|1[0-2])$/.test(p.calendar||'')?'<a class="radar-calendar-return" href="'+esc(routeLink('/calendar',{month:p.calendar}))+'">← 返回'+p.calendar.slice(0,4)+'年'+Number(p.calendar.slice(5))+'月日历</a>':'';
    const digestLink=p.date&&!p.v&&/^\d{4}-\d{2}-\d{2}$/.test(day)?'<a class="rd-return" href="'+esc(routeLink('/',{date:day}))+'">看当天重点 →</a>':'';
    const scopes={today:day===shanghaiDay()?'今天 '+day.slice(5).replace('-','/') :day,week:'近7天',all:'全部日期',custom:'自定义日期'};
    return (calendar||digestLink?'<div class="rd-event-return">'+calendar+digestLink+'</div>':'')+
      '<form id="radar-history-filter" class="radar-filter" role="search" aria-label="筛选企业动态">'+
      laneBar(day,validLane(p.lane),scope==='today')+
      '<div class="rd-event-search"><h2 class="radar-sr-only">企业动态</h2><div class="radar-period-picker"><label class="radar-sr-only" for="radar-scope">收录日期范围</label><select id="radar-scope">'+
      Object.entries(scopes).map(([k,v])=>'<option value="'+k+'"'+(k===scope?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select><span aria-hidden="true">▼</span></div>'+
      '<div class="radar-search-bar"><label class="radar-sr-only" for="radar-filter-input">搜索企业、赛道或事件</label><input id="radar-filter-input" type="search" placeholder="搜企业、赛道或事件" value="'+esc(p.q||'')+'" autocomplete="off"></div></div>'+
      '<fieldset id="radar-date-range" '+(custom?'':'hidden')+'><legend>收录日期</legend><div class="radar-filter-grid"><label for="radar-from">开始日期<input id="radar-from" type="date" value="'+esc(custom?p.from:'')+'"></label><label for="radar-to">结束日期<input id="radar-to" type="date" value="'+esc(custom?p.to:'')+'"></label></div></fieldset>'+
      '<div id="radar-quick-filters"><button type="button" id="radar-local" aria-pressed="'+(p.region==='杭州')+'">杭州</button>'+
      '<button type="button" id="radar-funding" aria-pressed="'+(p.type==='融资')+'">融资</button>'+
      '<button type="button" id="radar-featured" aria-pressed="'+(p.featured==='1')+'" hidden>精选</button>'+
      '<button type="button" data-toggle-filter aria-controls="radar-filter-more" aria-expanded="'+advanced+'">筛选</button>'+
      '<button type="button" id="radar-clear" data-clear-filter hidden>清空</button>'+
      '<p id="radar-result-status" class="radar-filter-result" role="status" aria-live="polite"></p></div>'+
      '<div id="radar-filter-more" '+(advanced?'':'hidden')+'><label for="radar-company">企业名称</label><input id="radar-company" list="radar-companies" placeholder="输入并选择企业" value="'+esc(p.company||'')+'" autocomplete="off"><datalist id="radar-companies"></datalist>'+
      '<div class="radar-filter-grid"><label for="radar-region">企业所在地<select id="radar-region">'+options(['','杭州','国内其他','海外',p.region==='待核实'?p.region:''],p.region,'全部地域')+'</select></label><label for="radar-type">事件类型<select id="radar-type">'+options(['','融资',p.type||''],p.type,'全部类型')+'</select></label></div>'+
      '<label id="radar-custom-type" hidden>搜索细分类型<input id="radar-type-name" list="radar-event-types" placeholder="输入并选择类型，如临床进展" autocomplete="off"><datalist id="radar-event-types"></datalist></label>'+
      '<label for="radar-sector">赛道<select id="radar-sector">'+options(['',p.sector||''],p.sector,'全部赛道')+'</select></label></div>'+
      '<p id="radar-filter-context" class="radar-filter-context"></p></form><div id="radar-stream" class="rd-event-list"></div><button class="radar-more" type="button" data-history-more hidden>显示更多</button>';
  }
  function filterLabel(value){return value==='待核实'?'未标注地区':value==='待分类'?'未标注赛道':value;}
  function options(values,current,empty){return [...new Set(values)].map(v=>'<option value="'+esc(v)+'"'+(v===(current||'')?' selected':'')+'>'+esc(filterLabel(v)||empty)+'</option>').join('');}
  // Facets use the selected period, before other filters. Keep unusual labels
  // searchable without asking the reader to scroll through hundreds of types.
  const highScore=r=>r.kind!=='risk'&&Number.isFinite(r.score)&&r.score>=80;
  function populateFilters(records){
    const names=new Set(),types=new Map(),sectors=new Set();
    let high=0;
    for(const r of records){
      names.add(A.canonical(r.canonical_name||r.company));
      const type=r.kind==='risk'||/风险|负面/.test(r.event_type)?'风险预警':r.event_type;
      if(type)types.set(type,(types.get(type)||0)+1);
      const sectorName=streamNotes.size&&streamNotes.get(rowKey(r))?.sector;
      const rowSectors=sectorName?[sectorName]:A.sectors(r);
      rowSectors.forEach(x=>sectors.add(x));
      if(highScore(r))high++;
    }
    const list=items=>Array.from(items).sort((a,b)=>a.localeCompare(b,'zh-CN')).map(n=>'<option value="'+esc(n)+'"></option>').join('');
    field('radar-companies').innerHTML=list(names);
    const type=field('radar-type'),sector=field('radar-sector'),value=type.value;
    const common=[...types.keys()].sort((a,b)=>types.get(b)-types.get(a)||a.localeCompare(b,'zh-CN')).slice(0,10);
    if(!common.includes('融资'))common.unshift('融资');
    if(types.has('风险预警')&&!common.includes('风险预警'))common.push('风险预警');
    const detail=value==='__detail__';
    type.innerHTML=options(['',...common,...(value&&!detail?[value]:[])],value,'全部类型')+
      ([...types.keys()].some(k=>!common.includes(k))||detail?'<option value="__detail__"'+(detail?' selected':'')+'>搜索细分类型…</option>':'');
    field('radar-event-types').innerHTML=list(types.keys());
    field('radar-custom-type').hidden=!detail;
    sector.innerHTML=options(['',...Array.from(sectors).sort(),sector.value],sector.value,'全部赛道');
    const featured=field('radar-featured');
    featured.hidden=!high&&featured.getAttribute('aria-pressed')!=='true';
    featured.textContent='精选';
  }
  function values(){
    const type=field('radar-type').value;
    return {q:field('radar-filter-input').value.trim(),company:field('radar-company').value.trim(),region:field('radar-region').value,
      type:type==='__detail__'?field('radar-type-name').value.trim():type,sector:field('radar-sector').value,
      from:field('radar-from').value,to:field('radar-to').value};
  }
  // Keep the query editable as entered. A combined search and the two quick
  // filters should find the same events, without weakening any other filter.
  function streamCriteria(f){
    if(!/^(?:杭州[\s+＋]*融资|融资[\s+＋]*杭州)$/.test(f.q))return f;
    return {...f,q:'',region:f.region||'杭州',type:f.type||'融资'};
  }
  function streamSubject(row){
    const name=row.company_name||row.company||row.canonical_name;
    const names=A.archiveNames(name);
    return names.length>1?names[0]:row.company_entity_id||names[0];
  }
  function articleGroup(row){
    // Roundups can cover unrelated companies. Only the same subject and
    // exact source article qualify, never a source name or similar title.
    if(row.identity_conflict||row.identity_status==='ambiguous'||row.kind==='risk'||/风险|负面/.test(row.event_type||''))return '';
    const url=A.safeURL(row.link).split('#')[0];
    const subject=streamSubject(row);
    return url&&subject?JSON.stringify([row.date,row.published_date||'',url,subject]):'';
  }
  function streamOrder(records){
    const groups=new Map();
    for(const r of records){
      const key=articleGroup(r)||r;
      if(!groups.has(key))groups.set(key,{day:r.date,published:A.eventTiming(r,r.date).published,rows:[]});
      groups.get(key).rows.push(r);
    }
    const ordered=[...groups.values()].sort((a,b)=>b.day.localeCompare(a.day)||b.published.localeCompare(a.published));
    // Within a reporting day, give every subject its first story before a
    // second one. A new date always takes priority and risks stay up front.
    const result=[],seen=new Set(),sources=new Set(),later=[];
    let previous;
    for(const {day,published,rows} of ordered){
      if(day+published!==previous){
        result.push(...later);later.length=0;seen.clear();sources.clear();previous=day+published;
      }
      // In a single report, show the business update before its award.
      if(rows.length>1)rows.sort((a,b)=>Number(!!streamNotes.get(rowKey(b))?.lead)-Number(!!streamNotes.get(rowKey(a))?.lead));
      const first=rows[0],subject=streamSubject(first),source=A.safeURL(first.link).split('#')[0];
      if((seen.has(subject)||source&&sources.has(source))&&first.kind!=='risk'&&!/风险|负面/.test(first.event_type||''))later.push(...rows);
      else{result.push(...rows);seen.add(subject);sources.add(source);}
    }
    return result.concat(later);
  }
  function streamResults(records,filters,featured){
    const f=streamCriteria(filters),local=f.region==='杭州',funding=f.type==='融资';
    const archive={...f,region:local?'':f.region,type:funding?'':f.type};
    let matches=records;
    if(streamNotes.size&&archive.sector){
      matches=matches.filter(r=>streamNotes.get(rowKey(r))?.sector===archive.sector||
        (archive.sector==='待分类'?!A.sectors(r).length:A.sectors(r).includes(archive.sector)||r.sector===archive.sector));
      archive.sector='';
    }
    if(streamNotes.size&&archive.q){
      // Include the short name and industry visible in this edition, while
      // passing the untouched records on to detail and share renderers.
      const searchable=matches.map(r=>{
        const note=streamNotes.get(rowKey(r));
        return {...r,article_title:[r.article_title,note?.name,note?.sector,note?.headline].filter(Boolean).join(' '),original:r};
      });
      matches=A.search(searchable,archive).map(r=>r.original);
    }else if(archive.q||archive.company||archive.sector||archive.region||archive.type)matches=A.search(matches,archive);
    if(funding)matches=matches.filter(r=>/融资/.test(r.event_type||''));
    if(featured)matches=matches.filter(highScore);
    if(!local)return {primary:streamOrder(matches),names:[]};
    const primary=[],names=[];
    for(const r of matches){
      if(A.localEvidence(r)==='subject'){primary.push(r);continue;}
      const subject=r.geography?.subject_locality;
      if(subject?.status==='confirmed'||['海外','国内其他'].includes(r.region))continue;
      if(/杭州/.test(r.company_name||r.company||''))names.push(r);
    }
    return {primary:streamOrder(primary),names:streamOrder(names)};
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
  function emptyEdition(day){
    const message='当天已发布，收录 0 条动态。';
    if(!/^\d{4}-\d\d-\d\d$/.test(day||''))return message;
    const dates=(window.RadarData.manifest.available_dates||[])
      .filter(d=>d.count>0||d.negative_count>0).map(d=>d.date).sort();
    const before=dates.filter(d=>d<day).at(-1),after=dates.find(d=>d>day);
    const link=date=>{
      const [year,month,num]=date.split('-').map(Number);
      const label=(date.slice(0,4)===day.slice(0,4)?'':year+'年')+month+'月'+num+'日';
      return '<a class="radar-text-link" href="'+esc(routeLink('/today',{date,calendar:date.slice(0,7)}))+'">'+
        (date<day?'← '+label:label+' →')+'</a>';
    };
    const links=[before,after].filter(Boolean).map(link).join('　');
    return message+'<br>'+(links||'<a class="radar-text-link" href="#/calendar?month='+day.slice(0,7)+'">查看日历</a>');
  }
  let streamPrimaryCount=0,groupArticles=false;
  function newsList(rows,opened,target,multipleDays){
    const contexts=new Set(screenStates.get(activeKey)?.contexts||[]);
    const selected=r=>target&&(A.anchor(r)===target||generateSafeId(r.company)===target);
    const reasons=new Map();
    const item=r=>{
      const note=streamNotes.get(rowKey(r)),group=note?.why&&articleGroup(r);
      const open=opened.has(rowKey(r))||selected(r);
      if(!group)return streamRow(r,open);
      if(!reasons.has(group))reasons.set(group,new Set());
      const seen=reasons.get(group);
      const reading=seen.has(note.why)?{...note,why:''}:note;
      seen.add(note.why);
      return streamRow(r,open,false,false,reading);
    };
    let html='',lastDay;
    for(let i=0;i<rows.length;i++){
      const r=rows[i];
      if(multipleDays&&r.date!==lastDay)html+='<h3 class="rd-event-day">'+esc(r.date)+' 收录</h3>';
      lastDay=r.date;
      const key=groupArticles&&articleGroup(r),others=[];
      if(key)while(rows[i+1]&&articleGroup(rows[i+1])===key)others.push(rows[++i]);
      if(!others.length){html+=item(r);continue;}
      const context='article-'+rowKey(r),expand=contexts.has(context)||others.some(selected);
      html+='<div class="rd-event-story">'+item(r)+
        '<details class="rd-event-related" data-company-context="'+esc(context)+'"'+(expand?' open':'')+'>'+
        '<summary><span>展开</span><span>收起</span>同篇另 '+others.length+' 条</summary>'+
        others.map(item).join('')+'</details></div>';
    }
    return html;
  }
  function storyBoundary(limit,count){
    let end=Math.min(limit,count);
    if(groupArticles&&end&&end<count){
      const key=articleGroup(currentRows[end-1]);
      if(key)while(end<count&&articleGroup(currentRows[end])===key)end++;
    }
    return end;
  }
  function showRows(inCompany=false,empty=''){
    const stream=field('radar-stream');if(!stream)return;
    const saved=screenStates.get(activeKey),opened=new Set(saved?.open||[]),target=params().target;
    const count=inCompany?currentRows.length:streamPrimaryCount,namesCount=currentRows.length-count;
    if(target){
      let match=currentRows.findIndex(r=>A.anchor(r)===target||generateSafeId(r.company)===target);
      if(match>=count)match-=count;
      if(match>=visibleCount)visibleCount=20*Math.ceil((match+1)/20);
    }
    const rows=currentRows.slice(0,inCompany?visibleCount:storyBoundary(visibleCount,count));
    const names=namesCount?currentRows.slice(count,count+visibleCount):[];
    if(inCompany)stream.innerHTML=rows.length?timelineMarkup(rows,opened,target):'<p class="radar-empty">暂未收录企业动态。</p>';
    else if(!currentRows.length)stream.innerHTML='<div class="radar-empty">'+(empty||'没有匹配的动态，请调整日期或筛选条件。')+'</div>';
    else{
      const multiple=field('radar-scope').value!=='today'&&field('radar-from').value!==field('radar-to').value||
        ['week','all'].includes(field('radar-scope').value);
      const primary=newsList(rows,opened,target,multiple);
      const other=names.length?'<section class="rd-event-names"><h3>名称含“杭州”的企业'+(count?' · '+namesCount+' 条':'')+'</h3>'+
        newsList(names,opened,target,multiple)+'</section>':'';
      stream.innerHTML=primary+other;
    }
    const more=document.querySelector('[data-history-more]');
    if(more){
      const next=inCompany?Math.min(20,count-rows.length):
        storyBoundary(visibleCount+20,count)-rows.length+Math.min(20,namesCount-names.length);
      more.hidden=!next;
      if(next)more.textContent='再显示 '+next+' 条';
    }
    const status=field('radar-result-status');
    if(status){
      const lane=!inCompany&&validLane(params().lane);
      const companies=count&&!namesCount&&(lane==='first'||lane==='follow')
        ?new Set(currentRows.slice(0,count).map(r=>r.reading_group||r.company_entity_id||streamSubject(r))).size:0;
      const prefix=companies?companies+' 家 · ':namesCount?'杭州企业 ':'';
      status.textContent=namesCount&&!count?'名称匹配 '+namesCount+' 条':prefix+count+' 条';
    }
    stream.querySelectorAll('[data-event-details][open]').forEach(details=>hydrateRecord(details.closest('[data-row]')));
    if(inCompany)syncTimelineMonth();
  }
  function syncHeader(){
    const share=document.querySelector('.radar-share-header');if(!share)return;
    const r=Router.getRoute();share.hidden=!['/','/today','/company','/briefing','/observations','/topic'].includes(r)||(r==='/today'&&params().search==='all');
  }
  async function filter(changeURL=true,selection){
    const form=field('radar-history-filter');if(!form)return;
    clearTimeout(filterTimer);
    const origin=params(),sequence=++filterSequence,scope=field('radar-scope').value,f=values();
    const featured=field('radar-featured').getAttribute('aria-pressed')==='true';
    const day=origin.date||window.RadarData.manifest.today;
    const single=scope==='today',lane=single?validLane(selection??origin.lane):'';
    const lanes=field('radar-lanes');
    lanes.hidden=!single;
    lanes.querySelectorAll('[data-stream-lane]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.streamLane===lane)));
    if(scope==='today'){f.from=day;f.to=day;}
    if(scope==='all'){f.from='';f.to='';}
    if(scope==='week'){const d=new Date(window.RadarData.manifest.today+'T00:00:00Z');f.to=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()-6);f.from=d.toISOString().slice(0,10);}
    const filters=!!(f.q||f.company||f.region||f.type||f.sector||featured);
    if(changeURL){
      renderSequence++;
      const p={};
      if(origin.date||lane)p.date=day;
      if(lane)p.lane=lane;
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
    field('radar-filter-context').textContent=[f.company,f.region!=='杭州'&&f.region,f.type!=='融资'&&f.type,f.sector].filter(Boolean).map(filterLabel).join(' · ');
    field('radar-local').setAttribute('aria-pressed',String(f.region==='杭州'));
    field('radar-funding').setAttribute('aria-pressed',String(f.type==='融资'));
    field('radar-clear').hidden=!filters;
    const status=field('radar-result-status'),stream=field('radar-stream');
    status.textContent='正在读取动态…';
    form.setAttribute('aria-busy','true');
    const current=()=>sequence===filterSequence&&Router.getRoute()==='/today'&&form===field('radar-history-filter');
    try{
      if(f.from&&f.to&&f.from>f.to){
        streamPrimaryCount=0;currentRows=[];showRows(false,'开始日期不能晚于结束日期。');status.textContent='请调整日期';return;
      }
      // Use the exact edition for a single day, including immutable shared links.
      // Merely opening search must never switch the date or load all history.
      const edition=single?await loadDailyData(day):null;
      const records=single?dailyRows(edition,day):(await readHistory()).filter(r=>(!f.from||r.date>=f.from)&&(!f.to||r.date<=f.to));
      if(!current())return;
      streamNotes=new Map();
      if(single&&records.length){
        const notes=readerIndex(records,day);
        for(const [anchor,note] of notes)streamNotes.set(day+'-'+anchor,note);
      }
      lanes.hidden=!single||!records.length;
      const pool=lane?records.filter(r=>streamNotes.get(rowKey(r))?.lane===lane):records;
      populateFilters(pool);
      const {primary,names}=streamResults(pool,f,featured);
      groupArticles=!filters;
      // The chronological list stays in publication order. Within each reading
      // lane the front-page stories come first, together with sibling events.
      if(lane&&!filters&&primary.length){
        const picks=editionDigest(window.RadarData.manifest,edition,day,'order');
        const rank=new Map(),articles=new Map();
        for(const row of primary){
          const i=picks.indexOf(A.anchor(row)),key=articleGroup(row);
          if(i<0)continue;
          rank.set(row,i);
          if(key)articles.set(key,i);
        }
        const position=row=>rank.get(row)??articles.get(articleGroup(row))??picks.length;
        primary.sort((a,b)=>position(a)-position(b)||Number(rank.has(b))-Number(rank.has(a)));
      }
      streamPrimaryCount=primary.length;
      currentRows=primary.concat(names);
      const empty=single&&!records.length?emptyEdition(day):!records.length?'所选日期没有收录动态，请调整日期范围。':
        lane&&!pool.length?'当天这个栏目没有动态。<br><button type="button" class="radar-text-link" data-stream-lane="">查看全部动态</button>':'';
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
    const monthIndex=months.length>1?'<nav id="radar-month-index" class="radar-month-index" aria-label="按月份定位">'+months.map(item=>'<button type="button" data-timeline-month="'+esc(item.key)+'" aria-label="定位'+esc(item.key==='undated'?'未标注日期':item.key.slice(0,4)+'年'+Number(item.key.slice(5))+'月')+'" aria-current="false">'+esc(item.key==='undated'?'未标注日期':(multiYear?item.key.slice(0,4)+'年 ':'')+Number(item.key.slice(5))+'月')+'</button>').join('')+'</nav>':'';
    return '<div class="radar-company-view'+(months.length<2?' radar-single-month':'')+'"><div class="radar-page-heading"><h2>企业追踪</h2><a class="radar-text-link radar-back-button" href="#'+esc(safeBack(params().back))+'">← 返回</a></div><div class="radar-company-heading"><h2 title="'+esc(canonical)+'">'+esc(window.RadarObservations?.displayName(canonical)||canonical)+'</h2>'+
      '<p>'+esc(latest?[latest.sector,latest.location].filter(v=>v&&!/未知|待核|待分类|待确认|未分类|未披露|待补|暂无/.test(v)).join(' · '):readerTracks.length?'':'暂时没有这家企业的动态')+'</p>'+
      '<div class="radar-company-reading-row"><p>'+grouped.length+' 项动态'+(all.length!==grouped.length?' · '+all.length+' 条报道':'')+(originalCount?' · '+originalCount+' 篇来源':'')+(A.firstDay(name)?' · 最早记录 <time>'+esc(A.firstDay(name))+'</time>':'')+'</p>'+(window.RadarInterpretation?.control(canonical)||'')+'</div><div class="radar-company-utilities">'+
      (all.some(row=>row.identity_status==='ambiguous')?'<span>同名企业的报道分开列出</span>':'')+
      (names.length>1?'<details class="radar-company-context" data-company-context="names" '+(contexts.has('names')?'open':'')+'><summary>报道中的名称 '+names.length+'</summary><p>'+names.map(esc).join('、')+'</p>'+(entity&&A.safeURL(entity.source)?'<a href="'+esc(entity.source)+'" target="_blank" rel="noopener noreferrer">名称沿革</a>':'')+'</details>':'')+
      (refs.length?'<details class="radar-company-context" data-company-context="briefings" '+(contexts.has('briefings')?'open':'')+'><summary>简报收录 '+refs.length+'</summary><div class="radar-brief-links">'+refs.slice().reverse().map(b=>'<a href="'+esc(routeLink('/briefing',{type:b.type,id:b.id,back:location.hash.slice(1)}))+'">'+esc((b.type==='weekly'?'周简报 ':'月简报 ')+b.id)+'</a>').join('')+'</div></details>':'')+'</div>'+(window.RadarInterpretation?.panel(canonical)||'')+(window.RadarObservations?.related(canonical)||'')+'</div>'+trackLinks(readerTracks,'更多相关报道')+monthIndex+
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
        const version=m.daily_versions?.[p.date];
        const historical=await loadDailyData(p.date,{snapshot:false});
        if(seq!==renderSequence)return;
        if(Object.hasOwn(p,'slot')){
          // A numeric index is meaningful only for the issue that supplied it.
          // A stale link should still open that date without selecting a story.
          const patch=m.daily_reading_metadata?.[p.date];
          const bound=/^[a-f0-9]{64}$/.test(p.version)&&p.version===version&&version===m.daily_versions?.[p.date]&&
            patch?.source_version===version&&/^(0|[1-9]\d*)$/.test(p.slot);
          const row=bound&&historical.targets?.[p.slot],headline=bound&&patch.targets?.[p.slot]?.event_headline;
          p.target=row&&typeof headline==='string'&&headline.trim()&&row.event_headline===headline?A.anchor(row):'';
        }
        mount(editionDigest(m,historical,p.date,false,p.target));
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
        mount(r==='/topic'?window.RadarObservations.topic(observations,p):window.RadarObservations.hub(observations,p,!p.view&&!p.q?excluded=>watchDirectory(m,excluded):''));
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
    const lane=e.target.closest('[data-stream-lane]');
    if(lane)filter(true,lane.dataset.streamLane);
    const toggle=e.target.closest('[data-toggle-filter]');
    if(toggle){const box=field('radar-filter-more');box.hidden=!box.hidden;toggle.setAttribute('aria-expanded',String(!box.hidden));saveScreen();}
    if(e.target.closest('[data-clear-filter]')){
      ['radar-filter-input','radar-company','radar-region','radar-type','radar-type-name','radar-sector'].forEach(id=>field(id).value='');
      field('radar-featured').setAttribute('aria-pressed','false');field('radar-custom-type').hidden=true;filter();
    }
    const featured=e.target.closest('#radar-featured');
    if(featured){featured.setAttribute('aria-pressed',String(featured.getAttribute('aria-pressed')!=='true'));filter();}
    if(e.target.closest('#radar-local')){
      const region=field('radar-region');region.value=region.value==='杭州'?'':'杭州';filter();
    }
    if(e.target.closest('#radar-funding')){
      const type=field('radar-type');
      type.value=type.value==='融资'?'':'融资';
      field('radar-type-name').value='';filter();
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
