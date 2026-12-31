/* Shared public archive semantics: exact entities, date ranges and event identity. */
(function () {
  'use strict';
  function region(row) {
    row=currentRow(row);
    const structured=row.geography;
    if(structured&&typeof structured==='object'&&!Array.isArray(structured)){
      // Region is a display/filter label; alert eligibility is reviewed separately.
      if(structured.geography_status==='confirmed'){
        if(structured.classification==='foreign')return '海外';
        if(structured.classification==='hangzhou')return '杭州';
        if(structured.classification==='domestic_non_hangzhou')return '国内其他';
      }
      return '待核实';
    }
    const geography=String(row.geography||''), place=String(row.location||'');
    if(/海外/.test(geography)||/美国|英国|德国|法国|日本|韩国|新加坡|加拿大|以色列|硅谷|旧金山|荷兰|瑞士|芬兰|瑞典|澳大利亚|印度|意大利|比利时|挪威|丹麦|西班牙|奥地利|俄罗斯|阿联酋|纽约|伦敦|东京|首尔/.test(place))return '海外';
    if(/杭州/.test(geography+' '+place))return '杭州';
    if(/中国|北京|上海|天津|重庆|浙江|江苏|广东|山东|福建|安徽|湖北|湖南|河南|河北|江西|四川|陕西|山西|辽宁|吉林|黑龙江|云南|贵州|广西|海南|甘肃|青海|宁夏|内蒙古|新疆|西藏|香港|澳门|台湾|深圳|苏州|南京|武汉|成都|合肥|广州|无锡|宁波|西安|厦门|青岛/.test(place))return '国内其他';
    return '待核实';
  }
  const nameKey=name=>String(name||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
  let entitySource=null,identityIndex=new Map();
  function identities(){
    const entries=window.RadarData?.manifest?.reading_entities||[];
    if(entitySource!==entries){
      entitySource=entries;identityIndex=new Map();
      for(const entity of entries){
        for(const name of [entity.name,...(entity.aliases||[])]){
          const key=nameKey(name),before=identityIndex.get(key);
          // Conflicts remain unresolved; array order cannot choose an owner.
          identityIndex.set(key,before===undefined?entity:(before?.id===entity.id?before:null));
        }
      }
    }
    return identityIndex;
  }
  function identityFor(name){
    const index=identities(),key=nameKey(name),exact=index.get(key);
    if(exact&&exact.identity_status!=='unresolved')return exact;
    const parts=key.match(/^([^()]+)\(([^()]+)\)$/)||key.match(/^(.+[\u4e00-\u9fff])\s*([a-z][a-z0-9 .&-]*)$/)||key.match(/^([a-z][a-z0-9 .&-]*)\s*(.+[\u4e00-\u9fff])$/);
    if(parts){const left=index.get(nameKey(parts[1])),right=index.get(nameKey(parts[2]));if(left&&right&&left.id===right.id&&left.identity_status!=='unresolved'&&right.identity_status!=='unresolved')return left;}
    return exact;
  }
  // The archive is sharded by the publisher's original canonical names. The
  // reader can join evidence without changing IDs, links, or shard keys.
  const archiveName=name=>identityFor(name)?.name||name;
  let joinedManifest,joinedEdition,readingGroups=new Map();
  // Legacy pairs reviewed against the public archive. The first three pairs
  // have a shared reading_group and article in the 30 December edition. The
  // last pair describes the same visual BCI programme in two separate files.
  // These are reading references only, never proof of legal identity or place.
  const legacyPairs=[
    ['dr-u-df205597e236011b5be3','dr-u-e31fa5058398557b4d09'],
    ['dr-u-0ea3e5f5a718d34e6a62','dr-u-e30f0efff9dcf01cb413'],
    ['dr-u-96b633282978f7f3aaad','dr-u-a306d23045ae78e95c91'],
    ['dr-u-72bad812e257de2b629c','dr-u-9ca120a340344bca1435']
  ];
  // A verified relationship only joins the reader timelines. Both named
  // subjects retain their own archive keys, readings, profiles and links.
  let pairCache;
  function decisionNames(name){
    if(typeof Router!=='undefined'&&(Router.getRoute?.()==='/briefing'||Router.getQueryParams?.()?.v))return;
    const m=window.RadarData?.manifest,meta=m?.daily_reading_metadata,edition=m?.summary?.today?.fullEdition;
    if(!meta||!Array.isArray(m.reading_entities))return;
    const pack=window.RadarData.home?.manifest===m?window.RadarData.home:null;
    if(pairCache?.m===m&&pairCache.meta===meta&&pairCache.entries===m.reading_entities&&
       pairCache.edition===edition&&pairCache.pack===pack)return pairCache.names.get(name);
    const names=new Map(),byID=new Map(),claims=new Map(),latest=new Map(),approved=[];
    pairCache={m,meta,entries:m.reading_entities,edition,pack,names};
    const packets=Object.entries(meta).filter(([,e])=>Array.isArray(e?.reader_v1?.identities)&&e.reader_v1.identities.length);
    if(!packets.length)return;
    const index=identities();
    for(const e of m.reading_entities)byID.set(e.id,byID.has(e.id)?null:e);
    const text=s=>typeof s==='string'&&s.trim()===s&&!!s;
    const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
    const validDay=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
    const bound=x=>hash(x.source_version)&&hash(x.snapshot_sha256)&&m.daily_versions?.[x.day]===x.source_version&&
      m.snapshot_versions?.[x.day]?.[x.source_version]===x.snapshot_sha256;
    const clear=e=>e&&!e.identity_conflict&&e.identity_status!=='ambiguous'&&!e._radarSnapshot;
    const lanes=['targets','negatives','radar_watch'];
    for(const [day,entry] of packets.sort(([a],[b])=>a.localeCompare(b))){
      const data=entry.reader_v1;
      if(data.day!==day||!validDay(day)||day>m.today||entry.source_version!==data.source_version||!bound(data))continue;
      const seen=new Set();
      for(const item of data.identities){
        const team=[item?.canonical,item?.alias];
        if(!text(item?.legal)||!validDay(item.first_seen)||!team.every(p=>{
          const e=byID.get(p?.id),first=m.company_first_seen?.[p?.name];
          return clear(e)&&text(p.name)&&/^dr-u-[a-f0-9]{20}$/.test(p.id)&&p.name===e.name&&
            !e.aliases?.length&&index.get(nameKey(p.name))===e&&validDay(first)&&first<=day;
        })||team[0].id===team[1].id)continue;
        const ids=team.map(p=>p.id),labels=team.map(p=>p.name);
        const dated=['day','source_version','snapshot_sha256'].some(k=>k in item);
        if(dated){
          if(!validDay(item.day)||item.day>day||!hash(item.source_version)||!hash(item.snapshot_sha256))continue;
          // A compact home holds exactly one day. Only its verified current
          // packet and a complete match to today's rows can carry older proof.
          const compact=pack&&edition&&day===m.today&&pack.day===day&&pack.source_version===data.source_version&&
            pack.snapshot_sha256===data.snapshot_sha256&&item.day<day&&!m.daily_versions?.[item.day];
          if(!compact&&!bound(item))continue;
        }else if(day!==m.today)continue;
        const keys=[...ids.sort(),'legal:'+nameKey(item.legal)],signature=JSON.stringify(keys);
        for(const key of keys){
          claims.set(key,seen.has(key)||claims.has(key)&&claims.get(key)!==signature?null:signature);
          seen.add(key);
        }
        latest.set(signature,day);
        if(item.first_seen!==labels.map(n=>m.company_first_seen[n]).sort()[0])continue;
        const members=item.members,rows=new Map();
        if(!Array.isArray(members)||!members.length||!members.every(r=>{
          if(!clear(r)||!text(r.id)||rows.has(r.id)||!lanes.includes(r.lane)||!safeURL(r.link)||
             !text(r.event_headline)||!team.some(p=>p.name===r.company&&p.id===r.company_entity_id))return false;
          rows.set(r.id,r);return true;
        })||!dated&&!ids.every(id=>members.some(r=>r.company_entity_id===id)))continue;
        if(day===m.today&&edition){
          if(edition.date!==day||!lanes.every(lane=>Array.isArray(edition[lane]||[])&&(edition[lane]||[]).every(row=>{
            const n=row.company_name||row.company;
            if(!labels.includes(n)&&!ids.includes(row.company_entity_id)&&!rows.has(row.id))return true;
            const r=rows.get(row.id);rows.delete(row.id);
            return clear(row)&&r?.lane===lane&&r.company===n&&r.company_entity_id===row.company_entity_id&&
              r.link===row.link&&r.event_headline===row.event_headline&&
              (!r.source_sha256||r.source_sha256===row.source_evidence?.sha256);
          }))||rows.size)continue;
        }
        approved.push({day,keys,labels,signature});
      }
    }
    for(const {day,keys,labels,signature}of approved)if(day===latest.get(signature)&&keys.every(k=>claims.get(k)===signature))
      for(const n of labels)names.set(n,labels);
    return names.get(name);
  }
  function verifiedPair(name){return !!decisionNames(name);}
  function archiveNames(name){
    const joined=decisionNames(name);if(joined)return joined.slice();
    const m=window.RadarData?.manifest||{},edition=m.summary?.today?.fullEdition;
    const namesIndex=identities();
    if(joinedManifest!==m.reading_entities||joinedEdition!==edition){
      joinedManifest=m.reading_entities;joinedEdition=edition;readingGroups=new Map();
      const ids=new Map((joinedManifest||[]).map(e=>[e.id,e])),owners=new Map();
      const link=(owner,member)=>{
        const a=ids.get(owner),b=ids.get(member);
        if(!a||!b||owner===member||a.identity_conflict||b.identity_conflict||
           a.identity_status==='ambiguous'||b.identity_status!=='unresolved'||
           namesIndex.get(nameKey(a.name))!==a||namesIndex.get(nameKey(b.name))!==b)return;
        if(!owners.has(member))owners.set(member,new Set());
        owners.get(member).add(owner);
      };
      for(const [a,b] of legacyPairs)link(a,b);
      // Require a named owner, its own record and the same source article.
      const rows=[...(edition?.targets||[]),...(edition?.radar_watch||[])].filter(r=>
        !r.identity_conflict&&r.identity_status!=='ambiguous'&&safeURL(r.link));
      const refs=new Set(rows.map(r=>JSON.stringify([r.company_entity_id,r.link])));
      for(const r of rows)if(r.reading_group&&r.reading_name&&
        nameKey(r.reading_name)===nameKey(ids.get(r.reading_group)?.name)&&
        refs.has(JSON.stringify([r.reading_group,r.link])))link(r.reading_group,r.company_entity_id);
      for(const [member,keys] of owners){
        const [owner]=keys;if(keys.size!==1||owners.has(owner))continue;
        const key=ids.get(owner).name,alias=ids.get(member).name;
        const group=readingGroups.get(key)||[key];
        group.push(alias);readingGroups.set(key,group);readingGroups.set(alias,group);
      }
    }
    const key=archiveName(name);
    return readingGroups.get(key)||[key];
  }
  function canonical(name){
    // The government briefing retains its own original directory and links.
    if(typeof Router!=='undefined'&&Router.getRoute?.()==='/briefing')return archiveName(name);
    return verifiedPair(name)?name:archiveNames(name)[0];
  }
  // The 20 August report explicitly states the short name and the new
  // company name. Bind only these two published events for continuity.
  // Neither the registry ID, the shard key nor legal locality changes.
  const coveragePair=[
    {day:'2026-08-20',version:'7c4413e2a4274bddd68bcadb43d357cce30d89cd77942c6164946bb8aaf2380a',
      name:'灵童机器人(杭州)有限公司',target:'event-471300100',entity:'dr-u-9afc1792b072e22541bf',
      link:'https://mp.weixin.qq.com/s/kU40rTb0Qmn7vGtBzbywpA',
      title:'灵童机器人总部迁入杭州西湖区，完成公司更名'},
    {day:'2026-12-30',version:'23ece13732a397405b1d6609b179accfad40780aa0e34d55a5b9486aaf6c5b58',
      name:'灵童机器人',entity:'dr-u-ecfeabd458593d36456b',id:'2026-12-30-cafee5f36f3c0cbbb872e975',
      link:'https://mp.weixin.qq.com/s/crAXm7gh6yuzArsUlEZK7w',
      title:'灵童机器人完成近亿元Pre-A轮融资'}
  ];
  function relatedReport(row){
    if(!row||row._radarSnapshot||row.identity_conflict||row.identity_status!=='unresolved')return null;
    const i=coveragePair.findIndex(a=>a.entity===row.company_entity_id);
    if(i<0)return null;
    const a=coveragePair[i],b=coveragePair[1-i],m=window.RadarData?.manifest;
    const ownerMatches=part=>{
      const owner=identities().get(nameKey(part.name));
      return owner?.id===part.entity&&
        owner.identity_status==='unresolved'&&!owner.identity_conflict;
    };
    const valid=part=>m?.daily_versions?.[part.day]===part.version&&ownerMatches(part);
    if(!valid(a)||nameKey(row.company_name||row.company)!==nameKey(a.name)||a.day!==(row.date||row.day)||
      a.link!==row.link||a.title!==row.event_headline||(a.id&&row.id!==a.id))return null;
    // The one-day home payload deliberately omits all older entity shards.
    if(!valid(b)&&!(i===1&&m.today===a.day&&!Object.keys(m.company_history_buckets||{}).length&&
      !m.daily_versions[b.day]&&(!identities().has(nameKey(b.name))||ownerMatches(b))))return null;
    return {...b};
  }
  function firstDay(name){
    const first=window.RadarData?.manifest?.company_first_seen||{};
    return archiveNames(name).map(n=>first[n]).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)).sort()[0]||'';
  }
  // Missing sectors are not evidence of a company's industry. These facets
  // index topics explicitly mentioned in the event, separate from source tags.
  const topics=[
    ['机器人与自动驾驶',/机器人|灵巧手|具身智能|自动驾驶|无人驾驶|机械臂|智能驾驶|人形机甲|辅助驾驶|汽车交付/],
    ['人工智能与算力',/人工智能|大模型|基础模型|智能体|推理芯片|算力|智算|深度学习|图像生成|神经网络|昇腾|(?:^|[^a-z])(?:AI|GPU|LLM|AIGC)(?![a-z])/i],
    ['医疗与生命科学',/脑机接口|医疗|基因检测|新药|药物递送|临床试验|诊断试剂|手术器械/],
    ['先进制造与新材料',/分子泵|半导体|芯片|晶圆|光刻|先进制造|新材料|工业装备|精密加工|DRAM|存储器/],
    ['新能源与双碳',/新能源|储能|固态电池|锂电|光伏|光储|电芯|动力电池|风电|碳排放/],
    ['新消费与泛互娱',/影视|微短剧|文创|音乐创作|游戏|电商|非遗|潮玩|短视频|视频生成/]
  ];
  const missingSector=s=>!s||/^(?:未知赛道|未知|暂无|未分类|待分类|赛道待核|未披露|待核实|不详|其他|[-—])$/.test(String(s).trim());
  function withTopics(row){
    if(!missingSector(row.sector)||row.reader_topics)return row;
    const text=[row.event_headline,row.event_desc||row.reason||row.title].filter(Boolean).join(' ');
    const tags=topics.filter(([,pattern])=>pattern.test(text)).map(([topic])=>topic);
    return {...row,reader_topics:tags,reader_sector_basis:tags.length?'正文提及':''};
  }
  function locationHint(value){
    const hint=String(value??'').trim().replace(/^(?:地点线索[：:]\s*)+/,'').replace(/\s+/g,' ');
    const placeholders=new Set(['地点待核','地点未知','地区待核实','待核','待核实','未核实','未披露','未知','不详','未提及','无','n/a','-','海外','全国','全球']);
    return placeholders.has(hint.replace(/\s+/g,'').toLowerCase())?'':hint;
  }
  function currentRow(row,{snapshot=false}={}){
    // Immutable shares retain the locality reviewed with that exact edition.
    if(snapshot||row._radarSnapshot)return {...row,_radarSnapshot:true};
    const articleLocation=Object.prototype.hasOwnProperty.call(row,'article_location')?row.article_location:
      String(row.location??'').trim().replace(/^(?:地点线索[：:]\s*)+/,'');
    const original=withTopics({...row,article_location:articleLocation});
    if(original.discovery_status&&!row.identity_conflict&&row.identity_status!=='ambiguous'&&row.date){
      const seen=firstDay(row.company||row.company_name);
      const earlier=relatedReport(row);
      if((seen&&seen<row.date)||(earlier&&earlier.day<row.date))original.discovery_status='update';
    }
    if(row.identity_status==='ambiguous'||row.identity_conflict){
      const geography={geography_status:'conflict',classification:'unknown',display_location:'主体待确认',
        located_status:'identity_conflict',display_basis:[],subject_evidence_ids:[],basis:[],needs_review:true};
      return {...original,geography,location:geography.display_location,location_status:geography.located_status,location_basis:[]};
    }
    const index=window.RadarData?.manifest?.company_geographies||{};
    let id=row.company_entity_id||'';
    if(!id||(!Object.prototype.hasOwnProperty.call(index,id)&&row.identity_status!=='confirmed')){
      const entity=identityFor(row.company_name||row.company||row.canonical_name);
      if(entity?.identity_status==='confirmed')id=entity.id;
    }
    const geo=id&&Object.prototype.hasOwnProperty.call(index,id)?index[id]:null;
    if(!geo||typeof geo!=='object'||Array.isArray(geo))return original;
    // Unknown/conflict entries also replace old confirmations. Names, article
    // places and project/branch mentions never establish subject locality here.
    let location=geo.display_location||'地点待核';
    const hint=locationHint(articleLocation);
    if(location==='地点待核'&&hint&&!geo.presentation?.label&&geo.located_status!=='business_confirmed_subject_pending'){
      const chars=[...hint];location='地点线索：'+(chars.length<=75?hint:chars.slice(0,74).join('')+'…');
    }
    return {...original,company_entity_id:id,geography:geo,location,
      location_status:geo.located_status,location_basis:geo.basis||[],location_next_action:geo.next_action};
  }
  function currentDaily(data,options={}){
    const result={...data};
    const {snapshot=false,day,sourceVersion}=options,manifest=window.RadarData?.manifest||{};
    const metadata=manifest.daily_reading_metadata?.[day];
    const bound=!snapshot&&typeof sourceVersion==='string'&&/^[a-f0-9]{64}$/.test(sourceVersion)
      &&sourceVersion===metadata?.source_version&&sourceVersion===manifest.daily_versions?.[day];
    const fields=new Set(['company_entity_id','identity_status','company_canonical_name','event_headline','event_signal']);
    for(const key of ['targets','negatives'])if(Array.isArray(data[key]))result[key]=data[key].map((row,index)=>{
      const revised={...row},patch=bound&&!row._radarSnapshot&&metadata[key]?.[index];
      if(patch&&typeof patch==='object'&&!Array.isArray(patch))for(const [field,value] of Object.entries(patch)){
        if(!fields.has(field))continue;
        if(value===null)delete revised[field];
        else if(typeof value==='string'&&(field!=='event_signal'||['major','material','context'].includes(value)))revised[field]=value;
      }
      return currentRow(revised,options);
    });
    return result;
  }
  function risk(row){return row.kind==='risk'||/风险|负面/.test(row.event_type||'');}
  function localityRank(row){
    const geo=row.geography;
    if(geo&&typeof geo==='object'&&geo.geography_status==='confirmed'){
      if(geo.classification==='hangzhou')return 0;
      if(['domestic_non_hangzhou','foreign'].includes(geo.classification))return 2;
    }
    return 1;
  }
  function eventKey(row){
    const identity=row.event_key||row.source_event_id||row.event_id||row.id||row.event_identity?.canonical_id||'';
    return JSON.stringify([row.company_entity_id||row.company_name||row.company||'',identity,
      row.link||'',row.event_desc||row.reason||row.title||'',row.event_date||row.event_time_evidence?.event_date||'',risk(row)?'risk':'event']);
  }
  function compareDaily(a,b){
    const signals={major:0,material:1,context:2};
    const signal=row=>signals[row.event_signal]??2;
    const score=row=>Number.isFinite(row.score)?row.score:0;
    const left=eventKey(a),right=eventKey(b);
    return Number(risk(b))-Number(risk(a))||localityRank(a)-localityRank(b)
      ||signal(a)-signal(b)||score(b)-score(a)||(left===right?0:left<right?-1:1);
  }
  function orderDaily(records,options={}){
    return records.map(row=>{const projected=currentRow(row,options);return {...projected,region:region(projected)};}).sort(compareDaily);
  }
  // The date of a report is not evidence for the date of its subject.
  const DAY_MS=86400000;
  function calendarDay(value){
    const text=formatDate(value);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(text))return '';
    const time=Date.parse(text+'T00:00:00Z');
    return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===text?text:'';
  }
  function reportedMonth(row,evidence){
    const month=row.event_month||evidence.event_month||evidence.event_date||row.event_date;
    if(/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month))return month;
    // Only accept an unambiguous event-month statement in the reviewed time field.
    // Never pull dates from the article body or subsequent publication notes.
    const clause=String(evidence.description||'').split(/[；;。]/)[0];
    if(/新闻|发布日|报道日|发布时间|首次收录|尚未|计划|预计|可能/.test(clause))return '';
    const match=clause.match(/(?:发生于|定位于|明确.{1,20}于|公布于|^.{1,16}于)(\d{4})年(1[0-2]|0?[1-9])月(?!\d)/);
    if(!match||clause.match(/\d{4}年/g)?.length!==1)return '';
    if(!/^(?:reported_event_month|month_known|historical)$/.test(evidence.status)&&!clause.includes('发生于'))return '';
    return match[1]+'-'+match[2].padStart(2,'0');
  }
  function eventTiming(row,edition){
    const evidence=row.event_time_evidence||{},status=String(evidence.status||'');
    const day=calendarDay(edition),event=calendarDay(row.event_date)||calendarDay(evidence.event_date);
    const published=calendarDay(row.published_date),month=event?'':reportedMonth(row,evidence);
    const age=day&&event?(Date.parse(day)-Date.parse(event))/DAY_MS:null;
    const earliest=day?new Date(Date.parse(day)-6*DAY_MS).toISOString().slice(0,7):'';
    const retrospective=/^historical(?:_|$)/.test(status)||/回顾/.test(row.event_headline||'')
      ||/^报道回顾/.test(evidence.description||'')||(age!==null&&age>=7)||(month&&month<earliest);
    const planned=status==='upcoming'||(age!==null&&age<0)||(day&&month>day.slice(0,7));
    const kind=retrospective?'history':planned?'plan':age!==null?'recent':month?'month':'unknown';
    const label=({history:'历史回顾',plan:'计划中',recent:'近7日进展',month:'仅知月份',unknown:'事件日期未明'})[kind];
    return {kind,label,event:event||month,published};
  }
  function editionOrder(records,day){
    const priority={recent:0,month:1,unknown:2,plan:3,history:4};
    // Keep risks first, and retain locality, signal, score and deterministic ties within a tier.
    return orderDaily(records).map(row=>({row,tier:priority[eventTiming(row,day).kind]}))
      .sort((a,b)=>Number(risk(b.row))-Number(risk(a.row))||a.tier-b.tier).map(item=>item.row);
  }
  function featured(records,day){
    const seen=new Set(),selected=[];
    for(const row of editionOrder(records,day)){
      const href=safeURL(row.link),headline=row.article_title||row.event_description||row.title;
      const article=href?href.split('#')[0]:headline?JSON.stringify([row.source,headline]):eventKey(row);
      if(seen.has(article))continue;
      // A day containing only retrospective material has a separately labelled section.
      if(selected.length&&eventTiming(row,day).kind==='history'&&eventTiming(selected[0],day).kind!=='history')continue;
      seen.add(article);selected.push(row);
      if(selected.length===5)break;
    }
    return selected;
  }
  // The digest only allocates space. It never rewrites a company ID, a
  // historical decision, a dated release or a source. Lists retain every row.
  function discovery(row,day){
    const name=row.company_name||row.company, first=window.RadarData?.manifest?.company_first_seen||{};
    const prior=relatedReport(row);
    if(prior&&prior.day<day&&(row.date||row.day)===day)return 'follow';
    const date=firstDay(name)||first[row.company_canonical_name]||first[name];
    return !calendarDay(date)||date>day?'unknown':date===day?'first':'follow';
  }
  function localEvidence(row){
    const geo=row.geography||{},subject=geo.subject_locality;
    if(row.identity_conflict||row.identity_status==='ambiguous'||geo.geography_status==='conflict'||subject?.status==='conflict')
      return /杭州/.test(row.article_location||'')?'hint':'';
    if(subject?.status==='confirmed'&&subject.classification==='hangzhou')return 'subject';
    if(geo.geography_status==='confirmed'&&geo.classification==='hangzhou')return 'link';
    // An article location alone can be a conference, project or branch.
    return /杭州/.test(row.article_location||'')?'hint':'';
  }
  function articleKey(row){
    const href=safeURL(row.link),headline=row.article_title||row.event_description||row.title;
    return href?href.split('#')[0]:headline?JSON.stringify([row.source,headline]):eventKey(row);
  }
  function profile(row,day){
    const name=row.company_name||row.company||'';
    const entity=row.company_entity_id||canonical(name)||eventKey(row);
    const timing=eventTiming(row,day),local=localEvidence(row),stage=discovery(row,day);
    const caption=nameKey(row.event_headline),facts=nameKey(row.event_desc||row.reason);
    const text=caption+' '+facts;
    const issuer=text.match(/(?:股票代码|证券代码|股票代号|股份代号|代码为)[为: ]*(\d{5,6})(?!\d)|\b(\d{5,6})\.(?:sh|sz|hk)\b/);
    const market=text.match(/科创板|创业板|港交所|北交所|沪市主板|深市主板/)?.[0];
    const price=text.match(/发行价(?:为|格为?)?\s*([\d.]+(?:港元|美元|元))/)?.[1];
    const listed=row.event_type==='IPO'&&/(?:挂牌上市|正式登陆|完成首次公开发行|完成.{1,8}ipo|在.{1,8}上市|登陆.{1,6}所)/.test(text)
      &&!/(?:拟|或将|将于|有望|预计|计划|启动招股|聆讯|获批|提交|注册)/.test(caption.split(/[,，。]/)[0]);
    const normalized=nameKey(name);
    return {row,name:normalized,entity,caption,facts,timing,local,stage,article:articleKey(row),
      listed,market,price,code:issuer?.[1]||issuer?.[2],conflict:row.identity_conflict||row.identity_status==='ambiguous'};
  }
  // Conservative corroboration. Don't use similarity, the news date, an
  // ambiguous alias or a related company's participation as proof of sameness.
  function corroborates(a,b){
    if(a.conflict||b.conflict||risk(a.row)!==risk(b.row))return false;
    const date=a.timing.event;
    if(date!==b.timing.event||a.timing.kind!==b.timing.kind)return false;
    if(a.entity===b.entity&&a.facts&&a.facts===b.facts&&a.row.event_type===b.row.event_type)return true;
    if(!a.listed||!b.listed||!date||date.length!==10||!a.market||a.market!==b.market)return false;
    if(a.code&&b.code&&a.code!==b.code||a.price&&b.price&&a.price!==b.price)return false;
    const short=a.name.length<b.name.length?a.name:b.name;
    const shared=short.length>=4&&[a,b].every(p=>p.name.includes(short)&&p.caption.startsWith(short));
    return !!((a.code&&a.code===b.code)||(shared&&a.price&&a.price===b.price));
  }
  // Related coverage competes for a single front-page position only. Keep
  // each row independently accessible, even for a different legal entity.
  function relatedTopic(a,b){
    if(corroborates(a,b))return true;
    if(a.conflict||b.conflict||!a.caption||!b.caption||a.row.event_type!==b.row.event_type)return false;
    if(a.timing.kind!==b.timing.kind||a.timing.event!==b.timing.event||['history','plan'].includes(a.timing.kind))return false;
    if(a.listed||b.listed||a.row.event_type==='IPO')return false;
    const short=a.name.length<b.name.length?a.name:b.name;
    if(short.length<4||![a,b].every(p=>p.caption.startsWith(short)))return false;
    const terms=p=>new Set((p.caption.replace(short,'')+' '+p.facts).match(/[a-z][a-z0-9.+-]{2,}|\d+(?:\.\d+)?(?:台|万|亿元|家|%|次)|[\u4e00-\u9fff]{3,}/g)||[]);
    const x=terms(a),y=terms(b);
    if(!a.timing.event)return [...x].filter(w=>y.has(w)&&!w.includes(short)&&/[a-z0-9]/.test(w)).length>=3;
    const grams=p=>{
      const text=p.facts.replaceAll(short,'').replace(/[^\u4e00-\u9fff0-9a-z]/g,'');
      return new Set(Array.from({length:Math.max(0,text.length-2)},(_,i)=>text.slice(i,i+3)));
    };
    const left=grams(a),right=grams(b);
    const common=[...left].filter(g=>right.has(g)).length;
    return common>=10&&common>=Math.min(left.size,right.size)*.12;
  }
  function digest(records,negatives,day){
    const all=editionOrder(records,day).map(row=>profile(row,day));
    const risks=editionOrder(negatives.map(row=>({...row,kind:'risk'})),day);
    const groups={first:[],follow:[],unknown:[],local:[]};
    const ranked=[...all].sort((a,b)=>{
      const rank=p=>p.local==='subject'?0:p.local==='link'?1:p.local==='hint'?2:3;
      return rank(a)-rank(b);
    });
    for(const p of ranked){
      groups[p.stage].push(p);
      if(p.local)groups.local.push(p);
    }
    const timely=all.filter(p=>p.timing.kind!=='history');
    const pool=timely.length?timely:all;
    const current=pool.filter(p=>p.timing.kind!=='plan');
    const local=p=>p.local==='subject'||p.local==='link';
    const selected=[],used=new Set(),entities=new Set(),sources=new Set();
    function take(items,limit=5,diversify=false){
      for(const p of items){
        if(selected.length===5||!limit)break;
        if(used.has(p.article)||entities.has(p.entity)||diversify&&p.row.source&&sources.has(p.row.source))continue;
        if(selected.some(other=>relatedTopic(p,other)))continue;
        selected.push(p);used.add(p.article);entities.add(p.entity);sources.add(p.row.source);limit--;
      }
    }
    // Retain high-signal and local stories visible in the existing ranking.
    // Then allow a local debut and a verified-date story to compete before
    // filling by the edition order. Source diversity is a tie-breaker only.
    const leading=featured(records,day);
    const prior=leading.map(row=>pool.find(p=>eventKey(p.row)===eventKey(row))).filter(Boolean);
    take(prior.filter(p=>local(p)||p.row.event_signal==='major'));
    take(current.filter(p=>local(p)&&p.stage==='first'),1);
    if(!selected.some(p=>local(p)))take(current.filter(local),1);
    const recent=current.filter(p=>p.timing.kind==='recent');
    take(recent.filter(p=>p.row.event_signal==='major'),5);
    take(recent,Math.max(0,4-selected.length),true);
    if(!selected.some(p=>p.local&&p.stage==='first'))take(current.filter(p=>p.local==='hint'&&p.stage==='first'),1);
    take(recent,5,true);take(recent);
    take(current.filter(p=>p.row.event_signal==='major'),1,true);
    take(current,5,true);take(pool);
    const highlights=selected.map(p=>({...p,related:pool.filter(q=>p!==q&&!selected.includes(q)&&relatedTopic(p,q))}));
    const covered=new Set([...selected,...highlights.flatMap(p=>p.related)]);
    const extra=[...new Set([...prior,...current.filter(p=>p.row.event_signal==='major')])].filter(p=>!covered.has(p));
    return {groups,all,risks,highlights,extra,retrospective:!!all.length&&!timely.length};
  }
  function calendarStats(dates,month){
    const editions=new Map(),result={editions,days:0,total:0,risks:0};
    for(const row of dates||[]){
      if(row.date.slice(0,7)!==month)continue;
      const risks=Number(row.negative_count)||0;
      editions.set(row.date,{...row,count:(Number(row.count)||0)+risks,negative_count:risks});
    }
    for(const row of editions.values()){
      result.total+=row.count;
      result.risks+=row.negative_count;
      if(row.count>0)result.days++;
    }
    return result;
  }
  function shanghaiClock(now=Date.now()){
    return new Date(Number(now)+8*3600000);
  }
  function expectedBriefing(type,now=Date.now()){
    const local=shanghaiClock(now),minutes=local.getUTCHours()*60+local.getUTCMinutes();
    const pad=value=>String(value).padStart(2,'0');
    if(type==='monthly'){
      // First day at 09:15, reporting the preceding calendar month.
      const offset=local.getUTCDate()===1&&minutes<555?2:1;
      local.setUTCMonth(local.getUTCMonth()-offset,1);
      return local.getUTCFullYear()+'-M'+pad(local.getUTCMonth()+1);
    }
    // Sunday at 08:30. The Thursday in that ISO week determines its year.
    const sinceSunday=local.getUTCDay()||(minutes<510?7:0);
    local.setUTCDate(local.getUTCDate()-sinceSunday-3);
    local.setUTCHours(0,0,0,0);
    const year=local.getUTCFullYear();
    return year+'-W'+pad(1+Math.floor((local-Date.UTC(year,0,1))/(7*DAY_MS)));
  }
  function orderHistory(records){
    return orderDaily(records).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||compareDaily(a,b));
  }
  function formatDate(value){
    const text=String(value||'');if(/^\d{4}-\d{2}-\d{2}$/.test(text))return text;
    if(!/^\d{4}-\d{2}-\d{2}T/.test(text))return text;
    const date=new Date(text);if(!Number.isFinite(date.getTime()))return text;
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
    const get=type=>parts.find(p=>p.type===type).value;return get('year')+'-'+get('month')+'-'+get('day');
  }
  function names(name){return archiveNames(name).flatMap(n=>[n,...(identityFor(n)?.aliases||[])]);}
  function sectors(row){
    if(missingSector(row.sector))return row._radarSnapshot?[]:withTopics(row).reader_topics;
    return normalizeSectors({[row.sector]:1}).map(s=>s.sector);
  }
  function bucket(name){let hash=0;const text=archiveName(name);for(let i=0;i<text.length;i++)hash=(31*hash+text.charCodeAt(i))>>>0;return (hash%64).toString(16).padStart(2,'0');}
  function rows(history) {
    return orderHistory(Object.entries(history).flatMap(([company,records])=>records.map(r=>({...r,company,canonical_name:canonical(r.canonical_name||company)}))));
  }
  // A roundup's headline may be about a completely different business.
  // The archive stores the event facts in title; raw day rows use event_desc.
  const roundup=title=>/[；;]|早报|晚报|早知道|早间新闻|速览|一周盘点|早参|每日快讯|[0-9八]点[一1]氪/.test(title||'');
  function search(records,f) {
    const terms=nameKey(f.q).split(/\s+/).filter(Boolean);
    if(f.from&&f.to&&f.from>f.to)return [];
    return orderHistory(records).filter(r=>(!f.from||r.date>=f.from)&&(!f.to||r.date<=f.to)
      &&(!f.company||canonical(r.canonical_name||r.company)===canonical(f.company)||relatedReport(r)?.name===canonical(f.company))
      &&(!f.region||r.region===f.region)&&(!f.sector||(f.sector==='待分类'?!sectors(r).length:sectors(r).includes(f.sector)||r.sector===f.sector))
      &&(!f.type||(f.type==='风险预警'?(r.kind==='risk'||/风险|负面/.test(r.event_type)):f.type==='融资/IPO'?/融资|IPO|上市/.test(r.event_type):r.event_type===f.type))
      &&terms.every(term=>nameKey([...names(r.canonical_name||r.company),r.company,relatedReport(r)?.name,r.event_headline,r.event_desc||r.reason||(r.title!==r.article_title?r.title:''),r.reader_search,r.sector,...sectors(r),r.location,r.article_location,r.source,r.event_type,r.kind==='risk'?'风险预警':''].join(' ')).includes(term)));
  }
  function anchor(item) {
    const name=item.company_name||item.company||'';
    const text=item.event_desc||item.reason||item.title||'';
    return generateSafeId([name,text,item.link||''].join('\n')).replace('card-','event-');
  }
  function grouped(records){
    const groups=new Map();
    for(const r of records){
      // Identical facts can collect multiple sources. Different text/analysis is never discarded.
      const key=JSON.stringify([r.company_entity_id||canonical(r.company),r.title||r.article_title,r.event_date||'',r.kind,r.insight||'',r.financing||'',r.core_tech||'',r.official_evaluation||'',r.founder_info||'']);
      if(!groups.has(key))groups.set(key,{...r,observations:[]});
      groups.get(key).observations.push(r);
    }
    return [...groups.values()];
  }
  function weekRange(id){
    if(!/^\d{4}-W\d{1,2}$/.test(id))return {};
    const [y,w]=id.split('-W').map(Number),d=new Date(Date.UTC(y,0,4));
    d.setUTCDate(d.getUTCDate()-(d.getUTCDay()||7)+1+(w-1)*7);
    const from=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);return {from,to:d.toISOString().slice(0,10)};
  }
  function safeURL(link){try{const u=new URL(link);return /^https?:$/.test(u.protocol)?u.href:'';}catch{return '';}}
  window.RadarHistory={region,canonical,archiveNames,verifiedPair,firstDay,sectors,rows,search,anchor,grouped,weekRange,safeURL,bucket,formatDate,currentRow,currentDaily,orderDaily,orderHistory,eventKey,
    eventTiming,editionOrder,featured,digest,discovery,relatedReport,roundup,localEvidence,calendarStats,expectedBriefing,shanghaiClock};
})();
