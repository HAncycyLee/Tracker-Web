const $ = s => document.querySelector(s);
const byId = id => document.getElementById(id);
const icons = {
  rows:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  cal:'M5 5h14a2 2 0 0 1 2 2v13H3V7a2 2 0 0 1 2-2ZM3 10h18M7 3v4m10-4v4M7 14h2m4 0h2m-8 3h2',
  plus:'M5 5h14a2 2 0 0 1 2 2v4M3 10h18M7 3v4m10-4v4M6 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6m6-7v7m-3.5-3.5h7',
  star:'m12 2 3 6.45 7.1.86-5.26 4.86 1.4 7.01L12 17.6l-6.24 3.58 1.4-7.01L1.9 9.31 9 8.45Z',
  clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 6v6l4 2.5',
  down:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  link:'M14 4h6v6m0-6L10 14m0-9H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  sliders:'M3 6h3m4 0h11M3 18h10m4 0h4M8 3a2.7 2.7 0 1 0 .1 5.4A2.7 2.7 0 0 0 8 3m7 12.3a2.7 2.7 0 1 0 .1 5.4 2.7 2.7 0 0 0-.1-5.4',
  reset:'M4 5v5h5m-5 0a8.3 8.3 0 1 1 .7 6',
  sort:'M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4',chev:'m6 9 6 6 6-6',
  left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',close:'m5 5 14 14M5 19 19 5',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  info:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 11v5m0-9v.3'
};
function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[name]+'"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach(el => el.outerHTML=icon(el.dataset.icon));
const esc = s => String(s??'').replace(/[&<>"']/g, x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const day=86400000, offset=8*3600000;
const isoLocal = ts => new Date(ts+offset).toISOString();
const dateKey = t => t.length===10?t:isoLocal(Date.parse(t)).slice(0,10);
const precise = t => t && t.length>10;
const fmt = t => precise(t)?isoLocal(Date.parse(t)).slice(0,19).replace('T',' '):t;
const ms = t => !t?Infinity:precise(t)?Date.parse(t):Date.parse(t+'T23:59:59+08:00');
const pad = n=>String(n).padStart(2,'0');
const storage='tracker.follow.v1';
let db, records, visible=[], view='list', range='all', limit=45, current=Date.now();
let month=isoLocal(current).slice(0,7), toastTimer, stars=new Set();
let filters={kind:new Set(),domain:new Set(),ccf:new Set(),source:new Set()};
try {stars=new Set(JSON.parse(localStorage.getItem(storage)||'[]'));} catch {}
function message(text) {
  clearTimeout(toastTimer);
  $('#toast').textContent=text;
  $('#toast').hidden=false;
  toastTimer=setTimeout(()=>$('#toast').hidden=true,2600);
}
const followed=r=>stars.has(r.series?'ccf:'+r.series:'extra:'+r.id);
const rank=r=>['A','B','C'].includes(r.ccf)?r.ccf:'其他';
const finalLabel=r=>r.stage||'全文';
const title=r=>r.code+(r.year?' '+r.year:'');
const makeTitle=r=>title(r)+(r.round?' · 第 '+r.round+' 轮':'');
function status(r) {
  if(r.rolling) return {type:'rolling',time:Infinity};
  if(!r.full && !r.abstract) return {type:'tbd',time:Infinity};
  if(r.full && ms(r.full)<current) return {type:'past',time:ms(r.full)};
  const abs=r.abstract && ms(r.abstract)>=current;
  if(!r.full && !abs) return {type:'past',time:ms(r.abstract)};
  const value=abs?r.abstract:r.full;
  return {type:r.abstract&&!abs?'registered':'open',value,time:ms(value),stage:abs?'摘要':finalLabel(r)};
}
function prepare() {
  const live=new Set(),last=new Map(),tbd=new Map();
  db.rows=db.rows.filter(r=>!r.reference);
  const year=Number(isoLocal(current).slice(0,4));
  for(const r of db.rows) {
    r.s=status(r);
    r.hidden=false;
    if(r.series) {
      if(r.s.type==='past') {
        if(!last.has(r.series)||last.get(r.series).s.time<r.s.time) last.set(r.series,r);
      } else if(r.s.type==='tbd'){
        if(r.year<year) r.hidden=true;
        else tbd.set(r.series,r);
      } else live.add(r.series);
    }
    r.search=[r.code,r.year,r.name,r.note,db.domains[r.domain],r.place,r.kind,r.source,
      r.ccf&&'CCF '+r.ccf,r.code==='ACL'?'NLP 自然语言处理 计算语言学':'',
      r.domain==='AI'?'AI ML 机器学习':'',r.domain==='DB'?'DM 数据挖掘 数据科学':'',
      r.domain==='SO'?'社会 网络 计算社科':'',r.domain==='HI'?'HCI':''].join(' ').toLowerCase();
  }
  for(const [series,prev] of last){
    if(tbd.has(series)){
      tbd.get(series).previous=prev;
    } else if(!live.has(series)){
      const r={...prev,id:'ref-'+prev.id,abstract:null,full:null,decision:null,year:null,round:null,
        dates:null,place:null,note:'',previous:prev,reference:true,s:{type:'tbd',time:Infinity}};
      db.rows.push(r);
    }
  }
  records=new Map(db.rows.map(r=>[r.id,r]));
}
const periods={all:'全部时间',30:'30 天内',90:'90 天内',180:'180 天内',tbd:'待公布',past:'已截止'};
const order=['all','30','90','180','tbd','past'];
function inRange(r) {
  const s=r.s;
  if(view==='calendar') return (r.abstract&&dateKey(r.abstract).startsWith(month))||(r.full&&dateKey(r.full).startsWith(month));
  if(range==='all') return s.type!=='past';
  if(range==='tbd'||range==='past') return s.type===range;
  return s.time>=current && s.time<current+Number(range)*day;
}
function match(r,skip) {
  return Object.entries(filters).every(([k,values])=>skip===k||!values.size||values.has(k==='ccf'?rank(r):r[k]));
}
function sorter(a,b) {
  const mode=$('#order').value;
  const name=a.code.localeCompare(b.code,'en');
  if(mode==='name') return name||b.year-a.year;
  if(mode==='ccf' && rank(a)!==rank(b)) return rank(a).localeCompare(rank(b),'en');
  if(mode==='full') return (ms(a.full)-ms(b.full))*(range==='past'?-1:1)||name;
  const priority={open:0,registered:1,rolling:2,tbd:3,past:4};
  return priority[a.s.type]-priority[b.s.type]||(a.s.time-b.s.time)*(a.s.type==='past'?-1:1)||name;
}
function facets(pool) {
  function section(k,label,items) {
    let counts=new Map();
    for(const r of pool) if(match(r,k)) counts.set(r[k],1+(counts.get(r[k])||0));
    return '<section class="filterGroup"><h3>'+label+'</h3>'+items.map(([key,name])=>
      '<label class="check"><input type="checkbox" data-key="'+esc(k)+'" value="'+esc(key)+'" '+(filters[k].has(key)?'checked':'')+'>'+esc(name)+'<em>'+(counts.get(key)||0)+'</em></label>').join('')+'</section>';
  }
  $('#filters').innerHTML=section('kind','投稿类型',db.kinds.map(x=>[x,x]))+
    '<section class="filterGroup"><h3>CCF 等级</h3><div class="grades">'+['A','B','C','其他'].map(x=>
    '<button data-grade="'+x+'" aria-pressed="'+filters.ccf.has(x)+'" class="'+(filters.ccf.has(x)?'active':'')+'" title="'+(x==='其他'?'含未标注 CCF 等级的征稿':'CCF '+x)+'">'+x+'</button>').join('')+'</div></section>'+
    section('source','数据来源',[['CCFDDL','CCFDDL'],['Tracker','扩展收录']])+
    section('domain','研究领域',Object.entries(db.domains));
}
function tags(r) {
  const g=rank(r);
  const badge=g!=='其他'?'<span class="label grade'+g+'">CCF '+g+'</span>':r.kind==='会议'?'':'<span class="label '+(r.rolling?'journal':'special')+'">'+r.kind+'</span>';
  return badge+'<span class="label">'+esc(db.domains[r.domain])+'</span>';
}
function star(r) {
  const yes=followed(r),hint=yes?'取消关注':'关注'+(r.series?'整个会议系列':'这项征稿');
  return '<button data-star="'+esc(r.id)+'" class="icon star '+(yes?'chosen':'')+'" aria-label="'+esc(hint+' '+r.code)+'" aria-pressed="'+yes+'" title="'+hint+'">'+icon('star')+'</button>';
}
function dateCell(t) {
  if(!t) return '<span class="dash">—</span>';
  const val=fmt(t);
  return '<div class="date '+(ms(t)<current?'muted':'')+'" title="'+val+'">'+val.slice(0,10)+'<small>'+(precise(t)?val.slice(11,16):'官网日期')+'</small></div>';
}
function countdown(r) {
  const s=r.s;
  if(s.type==='tbd') return '待公布<small>关注后续通知</small>';
  if(s.type==='rolling') return '常规投稿<small>见期刊官网</small>';
  if(s.type==='past') return '已截止';
  if(!precise(s.value)) return s.value.slice(5).replace('-',' 月 ')+' 日<small>'+s.stage+' · 时区待核</small>';
  let secs=Math.max(0,Math.floor((s.time-current)/1000));
  const d=Math.floor(secs/86400),clock=[Math.floor(secs/3600)%24,Math.floor(secs/60)%60,secs%60].map(pad).join(':');
  return '<b>'+d+'</b> 天<time>'+clock+'</time><small>'+(s.type==='registered'?'摘要已截止 · 仅全文':s.stage+'截止')+'</small>';
}
function urgency(r) {
  const left=(r.s.time-current)/day;
  return 'count '+(r.s.type==='past'||left===Infinity?'quiet':left<=10?'urgent':left<=21?'soon':'');
}
function outbound(r,full=false) {
  const u=/^https?:\/\//i.test(r.url)?r.url:'';
  return '<a class="'+(full?'primary':'icon')+'" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer" aria-label="打开 '+esc(r.code)+' 官网" title="访问征稿官网">'+(full?'查看官网':'')+icon('link')+'</a>';
}
function renderRow(r) {
  const id=esc(r.id);
  const loc=r.place&&r.place!=='TBD'?r.place:'';
  let extra=[r.round?'第 '+r.round+' 轮':'',loc].filter(Boolean).join(' · ');
  if(r.previous) extra='往届参考 · '+r.previous.year+' 届于 '+dateKey(r.previous.full||r.previous.abstract)+' 截稿';
  if(!extra&&r.source==='Tracker') extra=r.note;
  const brief=r.name;
  return '<article class="grid row" data-item="'+id+'">'+star(r)+
    '<div class="info"><div class="lead"><button data-detail="'+id+'">'+esc(title(r))+'</button>'+tags(r)+'</div>'+
    '<div class="desc" title="'+esc(brief)+'">'+esc(brief)+'</div>'+
    (extra?'<div class="meta" title="'+esc(extra)+'">'+(r.previous?icon('clock'):loc?icon('pin'):'')+'<span>'+esc(extra)+'</span></div>':'')+'</div>'+
    dateCell(r.stage==='摘要'?r.full:r.abstract)+dateCell(r.stage==='摘要'?null:r.full)+
    '<div class="'+urgency(r)+'" data-tick="'+id+'">'+countdown(r)+'</div><div class="actions">'+
    (r.s.value?'<button class="icon" data-add="'+id+'" title="添加到日历" aria-label="添加 '+esc(r.code)+' 到日历">'+icon('plus')+'</button>':'')+outbound(r)+'</div></article>';
}
function list() {
  const empty=view==='saved'&&!stars.size;
  $('#more').hidden=visible.length<=limit;
  $('#more button').textContent='加载更多 · 还有 '+Math.max(0,visible.length-limit)+' 项';
  if(!visible.length) return '<div class="empty">'+icon(empty?'star':'search')+'<h2>'+(empty?'还没有关注的投稿机会':'没有匹配的投稿机会')+'</h2><p>'+
    (empty?'点击列表左侧的星标，即可在这台电脑的当前浏览器中收藏。':'试试其他关键词、时间段或领域。')+'</p>'+
    (empty?'<button class="primary" data-page="list">浏览投稿机会</button>':'<button class="secondary reset">清空筛选</button>')+'</div>';
  return '<div class="grid cols"><span>会议 / 期刊</span><span>摘要截止</span><span>全文截止</span><span>剩余时间</span><span>操作</span></div>'+visible.slice(0,limit).map(renderRow).join('');
}
function render() {
  if(!db) return;
  const cal=view==='calendar',saved=view==='saved';
  $('#title').textContent=cal?'截稿月历':saved?'我的关注':'投稿机会';
  $('main').classList.toggle('calendar',cal);
  $('#nSaved').textContent=stars.size;
  $('nav').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.page===view));
  $('#listBar').hidden=cal;
  $('#calendarBar').hidden=!cal;
  $('#ranges').innerHTML=order.map(key=>'<button data-range="'+key+'" aria-pressed="'+(range===key)+'" class="'+(range===key?'active':'')+'">'+periods[key]+'</button>').join('');
  const query=$('#q').value.trim().toLowerCase().split(/\s+/);
  const pool=db.rows.filter(r=>!r.hidden&&(!(saved||(cal&&$('#onlyStars').checked))||followed(r))&&inRange(r)&&query.every(q=>r.search.includes(q)));
  visible=pool.filter(r=>match(r)).sort(sorter);
  facets(pool);
  const count=k=>visible.filter(r=>r.kind===k).length;
  const nSoon=visible.filter(r=>r.s.time>=current&&r.s.time<current+day*30).length;
  const nTbd=visible.filter(r=>r.s.type==='tbd').length;
  $('#summary').innerHTML='共 <b>'+visible.length+'</b> 项　·　'+(range==='all'&&!cal?
    '有截止日期 <b>'+(visible.length-nTbd-count('期刊'))+'</b>　待公布 <b>'+nTbd+'</b>　常规入口 <b>'+count('期刊')+'</b>　·　30 天内截止 <b>'+nSoon+'</b>':
    db.kinds.map(k=>esc(k)+' <b>'+count(k)+'</b>').join('　'));
  $('#more').hidden=true;
  $('#data').innerHTML=cal?calendar():list();
}
function stages(r) {
  const events=[];
  if(r.abstract) events.push({r,t:r.abstract,stage:'摘要'});
  if(r.full) events.push({r,t:r.full,stage:finalLabel(r)});
  return events;
}
function eventsForMonth() {
  const all=visible.flatMap(stages).filter(e=>dateKey(e.t).startsWith(month));
  return all.sort((a,b)=>ms(a.t)-ms(b.t));
}
function calendar() {
  const start=new Date(month+'-01T00:00:00Z');
  $('#month').textContent=start.getUTCFullYear()+' 年 '+(start.getUTCMonth()+1)+' 月';
  let output='<div class="month">'+[...'一二三四五六日'].map(x=>'<div class="weekday">周'+x+'</div>').join('');
  const events=eventsForMonth(),skip=(start.getUTCDay()+6)%7;
  const end=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
  for(let i=0;i<Math.ceil((skip+end)/7)*7;i++){
    const d=new Date(+start+(i-skip)*day),key=d.toISOString().slice(0,10);
    const items=events.filter(e=>dateKey(e.t)===key);
    output+='<div class="day '+(!key.startsWith(month)?'off':key===isoLocal(current).slice(0,10)?'today':'')+'"><span>'+d.getUTCDate()+'</span>';
    for(const e of items.slice(0,3)) output+='<button class="event '+(e.stage==='摘要'?'abs':'')+'" data-detail="'+esc(e.r.id)+'" title="'+esc(makeTitle(e.r)+' · '+e.stage+' '+fmt(e.t))+'">'+esc(e.r.code)+' · '+e.stage+'</button>';
    if(items.length>3) output+='<button class="dayMore" data-day="'+key+'">另有 '+(items.length-3)+' 项</button>';
    output+='</div>';
  }
  return output+'</div>';
}
function changeMonth(n) {
  const d=new Date(month+'-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth()+n);
  month=d.toISOString().slice(0,7);
  render();
}
function drawer(heading,body) {
  const node=$('#drawer');
  $('.dialogBody').innerHTML='<div class="dialogTop"><strong id="drawerTitle">'+esc(heading)+'</strong><button aria-label="关闭" class="icon" data-close>'+icon('close')+'</button></div>'+body;
  if(!node.open) node.showModal();
  node.scrollTop=0;
}
function detail(r) {
  const isDate=r.zone==='date';
  const dates=stages(r).map(({stage,t})=>'<div class="stage">'+stage+'截止'+(ms(t)<current?' · 已过':'')+'<strong>'+fmt(t)+'</strong>'+
    '<small>'+(precise(t)?'北京时间 UTC+8　·　原时区 '+esc(r.zone):'按主办方原日历日期展示，未换算时区')+'</small></div>').join('');
  drawer('投稿详情','<div class="nameLine"><h2>'+esc(makeTitle(r))+'</h2>'+star(r)+'</div><p>'+esc(r.name)+'</p><div class="tags">'+tags(r)+
    (r.core&&r.core!=='N'?'<span class="label">CORE '+esc(r.core)+'</span>':'')+'</div>'+
    (r.note?'<p>'+esc(r.note)+'</p>':'')+
    (r.s.type==='registered'?'<p>摘要截止时间已过。新投稿请先检查是否需要完成前置注册。</p>':'')+
    (r.rolling?'<p>期刊常规投稿入口。收稿状态、批次及临时休刊请以官网为准。</p>':dates||'<p>具体截稿时间待公布。</p>')+
    (r.previous?'<h3>往届参考</h3><p>'+esc(makeTitle(r.previous))+' · 截稿于 '+fmt(r.previous.full||r.previous.abstract)+'（北京时间）'+(r.reference?'。下方链接指向往届官网。':'。')+'</p>':'')+
    (isDate?'<p class="fine">日历按全天提醒处理。建议提前核实系统关闭时间。</p>':'')+
    (r.decision?'<p>预计通知　'+fmt(r.decision).slice(0,10)+'（北京时间）</p>':'')+
    (r.dates?'<h3>举办信息</h3><p>'+esc(r.dates)+'<br>'+esc(r.place)+'</p>':'')+
    '<div class="drawerActions">'+outbound(r,true)+(r.s.value?'<button class="secondary" data-add="'+esc(r.id)+'">'+icon('plus')+'添加到日历</button>':'')+'</div>'+
    '<p class="fine">来源　'+esc(r.source==='CCFDDL'?'CCFDDL 公开数据 · 截稿、等级请复核官网':'Tracker 扩展收录 · 整理于 '+r.checked)+'</p>');
}
function showDay(key) {
  drawer(key+' · 截稿节点',eventsForMonth().filter(e=>dateKey(e.t)===key).map(e=>
    '<button class="sectionLink" data-detail="'+esc(e.r.id)+'"><span>'+esc(makeTitle(e.r))+'</span><b>'+e.stage+' · '+(precise(e.t)?fmt(e.t).slice(11,16):'日期')+'</b></button>').join(''));
}
function sources() {
  drawer('数据来源','<div class="sourceText"><h2>Tracker</h2><h3>会议数据</h3><p>来自 <a href="https://ccfddl.com/" target="_blank" rel="noreferrer">CCFDDL</a> 的 '+db.series+' 个会议系列。不同轮次独立展示，CCF 和 CORE 标注沿用数据源。<a href="CCFDDL-LICENSE.txt" target="_blank" rel="noreferrer">MIT 许可</a></p><p>最近同步　'+fmt(db.updated)+'</p>'+
    '<h3>扩展收录</h3><p>另收录 '+db.rows.filter(r=>!r.series&&!r.rolling).length+' 项征稿和 '+db.rows.filter(r=>r.rolling).length+' 个期刊或专栏入口，由 Tracker 于 '+db.checked+' 人工整理。专题征稿涵盖会议分轨与期刊专刊，不套用主会评级。</p>'+
    '<h3>时间与关注</h3><p>倒计时优先显示摘要，其次为全文。仅剩全文的条目排在可新投条目之后。缺少时区的日期沿用官网原文，日历以全天事件表示。待公布、常规入口不计入倒计时。</p><p>星标只保存在当前浏览器。CCFDDL 会议按系列关注，扩展征稿按条目关注。所有日期请以主办方最终公告为准。</p></div>');
}
function toggleStar(r) {
  const k=r.series?'ccf:'+r.series:'extra:'+r.id;
  if(stars.has(k)) stars.delete(k); else stars.add(k);
  try {localStorage.setItem(storage,JSON.stringify([...stars]));}
  catch {message('浏览器限制了存储，本次关注仅在当前页面有效');}
  render();
  if($('#drawer').open) detail(r);
}
const icsText = s => String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&');
const compact = s=>s.replace(/[-:]/g,'').slice(0,15)+'Z';
function fold(line) {
  const enc=new TextEncoder();
  let out='',n=0;
  for(const c of line) {
    const size=enc.encode(c).length;
    if(n+size>75){out+='\r\n '; n=1;}
    out+=c;
    n+=size;
  }
  return out;
}
function fileFor(events) {
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tracker//Submission Calendar//ZH','CALSCALE:GREGORIAN'];
  for(const {r,t,stage} of events) {
    const timed=precise(t);
    const start=timed?'DTSTART:'+compact(t):'DTSTART;VALUE=DATE:'+t.replaceAll('-','');
    const id=encodeURIComponent(r.id)+'-'+(stage==='摘要'?'abs':'full')+'@tracker';
    lines.push('BEGIN:VEVENT','UID:'+id,'DTSTAMP:'+compact(new Date().toISOString()),start,
      'SUMMARY:'+icsText(makeTitle(r)+' · '+stage+'截止'+(timed?'':'（官网日期）')),
      'DESCRIPTION:'+icsText(r.name+'\n'+r.url),'URL:'+r.url,'TRANSP:TRANSPARENT',
      'BEGIN:VALARM','TRIGGER:-P2D','ACTION:DISPLAY','DESCRIPTION:Tracker deadline','END:VALARM','END:VEVENT');
  }
  return lines.concat('END:VCALENDAR','').map(fold).join('\r\n');
}
function download(events) {
  if(!events.length) return message('所选范围内没有可导出的未来节点');
  const url=URL.createObjectURL(new Blob([fileFor(events)],{type:'text/calendar;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download='Tracker-'+isoLocal(Date.now()).slice(0,10)+'.ics';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
  if($('#drawer').open) $('#drawer').close();
  message('已导出 '+events.length+' 个截止节点');
}
const future = e=>ms(e.t)>=Date.now();
function selectedEvents() {
  if(view==='calendar') return eventsForMonth().filter(future);
  const end=['30','90','180'].includes(range)?current+Number(range)*day:Infinity;
  return visible.flatMap(stages).filter(e=>future(e)&&ms(e.t)<=end);
}
function exportDialog() {
  const selection=selectedEvents().length;
  const favorites=db.rows.filter(followed).flatMap(stages).filter(future).length;
  drawer('导出日历','<h2>导出为 iCalendar</h2><p>摘要和全文各生成一个事件，附官网链接和提前 2 天提醒。只导出未来节点，仅标日期的按全天事件导出。</p>'+
    '<button class="primary exportOpt" data-download="selected" '+(!selection?'disabled':'')+'>'+icon('down')+'当前筛选结果 · '+selection+' 个节点</button>'+
    '<button class="secondary exportOpt" data-download="followed" '+(!favorites?'disabled':'')+'>'+icon('star')+'全部关注 · '+favorites+' 个节点</button>'+
    '<p class="fine">下载的 .ics 为当前快照，可导入 Outlook、Apple Calendar 或 Google Calendar。后续延期需重新导出。</p>');
}
function reset() {
  Object.values(filters).forEach(set=>set.clear());
  $('#q').value='';
  $('#onlyStars').checked=false;
  $('#order').value='next';
  range='all';
  limit=45;
}
function act(e) {
  const b=e.target.closest('button,a');
  if(!db||e.target.closest('a')) return;
  if(!b) {
    const row=e.target.closest('[data-item]');
    if(row) detail(records.get(row.dataset.item));
    if(e.target===$('#drawer')&&e.clientX<$('#drawer').getBoundingClientRect().left) $('#drawer').close();
    return;
  }
  const d=b.dataset;
  if('close' in d) return $('#drawer').close();
  if(d.star) return toggleStar(records.get(d.star));
  if(d.detail) return detail(records.get(d.detail));
  if(d.day) return showDay(d.day);
  if(d.add) return download(stages(records.get(d.add)).filter(future));
  if(d.download) return download(d.download==='selected'?selectedEvents():db.rows.filter(followed).flatMap(stages).filter(future));
  if(b.id==='prev'||b.id==='next') return changeMonth(b.id==='prev'?-1:1);
  if(b.id==='sources') return sources();
  if(b.id==='export') return exportDialog();
  limit=45;
  if(b.id==='today') month=isoLocal(current).slice(0,7);
  if(d.range) range=d.range;
  if(d.page){
    if(d.page==='calendar') $('#onlyStars').checked=view==='saved';
    if(d.page==='saved'||view==='saved') reset();
    view=d.page;
    range='all';
  }
  if(d.grade) {
    const set=filters.ccf;
    if(set.has(d.grade)) set.delete(d.grade);else set.add(d.grade);
  }
  if(b.classList.contains('reset')) reset();
  if(b.parentElement.id==='more') limit=$('#data').querySelectorAll('article').length+60;
  render();
}
function tick() {
  const before=current;
  current=Date.now();
  $('#now').textContent=isoLocal(current).slice(11,19);
  if(!db) return;
  if(Math.floor(before/60000)!==Math.floor(current/60000)||db.rows.some(r=>r.s.time>=before&&r.s.time<current)){
    prepare();render();return;
  }
  document.querySelectorAll('[data-tick]').forEach(el=>{
    const r=records.get(el.dataset.tick);
    if(r.s.value&&precise(r.s.value)) el.innerHTML=countdown(r);
  });
}
async function init() {
  tick();
  const res=await fetch('catalog.json',{cache:'no-cache'});
  if(!res.ok) throw Error('Missing catalog');
  db=await res.json();
  $('#sync').textContent='会议同步于 '+fmt(db.updated).slice(0,16)+' · 北京时间';
  $('.dot').classList.toggle('late',current-Date.parse(db.updated)>day*2);
  prepare();render();
  document.addEventListener('click',act);
  $('#filters').addEventListener('change',e=>{
    const el=e.target, set=filters[el.dataset.key];
    if(el.checked) set.add(el.value);else set.delete(el.value);
    limit=45;render();
  });
  $('#q').oninput=$('#order').onchange=$('#onlyStars').onchange=()=>{limit=45;render();};
  document.addEventListener('keydown',e=>{
    if(e.key==='/'&&!$('dialog').open&&document.activeElement!==$('#q')&&!e.ctrlKey&&!e.metaKey){
      e.preventDefault();$('#q').focus();
    }
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
  setInterval(tick,1000);
}
init().catch(err=>{
  $('#summary').textContent='读取数据失败，请刷新页面重试。';
  console.error(err);
});
