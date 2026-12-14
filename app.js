import {defaults, nutrients, routines, phases, weekday, dateKey, dateAt, monday, addDays, dayIndex, program, emptyDay, totals, session, tasks} from './plan.js';
import {snapshot, saveDay, saveSettings, restore} from './db.js';

const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const format=(v,d=1)=>v==null?'—':Number(v.toFixed(d)).toLocaleString('zh-CN');
const percent=(a,b)=>b?Math.round(a/b*100):0;
const clock=()=>dateKey();
const shortDate=key=>key.slice(5).replace('-','/');
const fullDate=key=>dateAt(key).toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
const getDay=key=>records.get(key)||emptyDay(key);
const getPlan=key=>program(settings.start,key);
const currentPlan=()=>getPlan(clock());
const initialWeek=()=>Math.min(12,Math.max(1,Math.floor(dayIndex(settings.start,clock())/7)+1));
const sorted=()=>[...records.values()].sort((a,b)=>a.date.localeCompare(b.date));
const latest=()=>sorted().filter(d=>d.date<=clock()&&d.health.weight!=null).at(-1)?.health.weight??settings.initialWeight;
const average=list=>list.length?list.reduce((a,b)=>a+b,0)/list.length:null;
const link=(page,label,cls='')=>`<a class="${cls}" href="#${page}">${label}</a>`;
const button=(action,label,cls='secondary',attrs='')=>`<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`;
const icon=(name,size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const icons={
 today:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-8h6v8"/>',
 plan:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18m-13 5h2m4 0h2"/>',
 data:'<path d="M4 4v16h16M8 16l4-5 4 2 4-7"/><circle cx="20" cy="6" r="1"/>',
 me:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
 lift:'<path d="m6 7 11 11M3 9l6-6m-7 3 4-4m9 19 6-6m-3 7 4-4M5 11l6-6m2 14 6-6"/>',
 right:'<path d="m9 6 6 6-6 6"/>',
 bolt:'<path d="m13 2-9 12h7l-1 8 10-12h-8z"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 shoe:'<path d="M3 13c5 1 6-2 6-7h3l3 7 5 2a3 3 0 0 1 1 4H3z"/>',
 moon:'<path d="M20 15a8 8 0 0 1-11-11 9 9 0 1 0 11 11z"/>',
 scale:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 10h8m-4 0 2-2"/>'
};
let settings, records=new Map(), selectedWeek, installEvent, openExercises=new Set(), renderKey='', movementId=routines.A[0].id, toastTimer, swReady=false, pending=false, drafts=new Map();
let channel;
try{channel=new BroadcastChannel('fitness-tracker');channel.onmessage=async()=>{try{await readState();render();}catch(error){notify(error.message);}};}catch{}
async function readState(){
  const state=await snapshot();
  settings={...defaults,...state.settings};
  records=new Map(state.days.map(day=>[day.date,day]));
}
function bar(value,cls=''){return `<div class="bar ${cls}" role="progressbar" aria-label="完成进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,value)}"><i style="width:${Math.min(100,value)}%"></i></div>`;}
function heading(title,description='',extra=''){return `<div class="section-head"><div><h2>${title}</h2>${description?`<p>${description}</p>`:''}</div>${extra}</div>`;}
function route(){ const [page,date]=location.hash.slice(1).split('/'); return {page:['plan','data','me','day'].includes(page)?page:'today',date:/^\d{4}-\d{2}-\d{2}$/.test(date??'')&&Number.isFinite(Date.parse(date))?date:clock()}; }
function render(){
  if(!settings)return;
  const {page,date}=route();
  const key=page==='day'?date:clock();
  if(renderKey!==key){openExercises.clear();renderKey=key;}
  document.documentElement.dataset.theme=settings.theme;
  document.querySelector('meta[name=theme-color]').content=settings.theme==='light'?'#f0f4ef':'#101715';
  $('nav').innerHTML=[['today','今日'],['plan','计划'],['data','数据'],['me','我的']].map(([id,label])=>`<a href="#${id}" ${(page==='day'?key===clock()?'today':'plan':page)===id?'aria-current="page"':''}>${icon(id)}<span>${label}</span></a>`).join('');
  $('app').innerHTML=({today:home,plan:calendar,data:analytics,me:profile,day:()=>detail(date)})[page]();
  status();
}
function status(){
  $('status').textContent=!navigator.onLine?'离线模式':swReady?'可离线使用':'本机存储';
}
function hero(plan){
  const count=Math.max(0,Math.min(84,dayIndex(settings.start,clock())+1));
  const weight=latest(), delta=weight<settings.low?settings.low-weight:Math.max(0,weight-settings.high);
  return `<section class="hero"><div class="hero-top"><span class="eyebrow"><i></i>${plan.week?`第 ${plan.week} 周 · 第 ${plan.day+1} 天`:count?'12 周计划已结束':'12 周计划尚未开始'}</span><span>${plan.phase?.[0]||'体型重塑计划'}</span></div>
  <div class="hero-body"><div><span class="muted">当前体重</span><div class="big">${format(weight)}<small> kg</small></div></div><div class="hero-target"><span class="muted">阶段目标</span><strong>${format(settings.low)}–${format(settings.high)} <small>kg</small></strong><span>${delta?'相差 '+format(delta)+' kg':'已在目标区间'}</span></div></div>
  <div class="hero-foot"><span>12 周计划进度</span><strong>${count} / 84 天</strong></div>${bar(percent(count,84))}</section>`;
}
function trainSummary(plan,day){
  const s=session(plan,day);
  const active=['strength','cardio'].includes(plan.type);
  const sub=plan.type==='strength'?`${s.exercises} 个动作 · ${s.total} 组`:plan.type==='cardio'?`计划 ${plan.minutes} 分钟${plan.optional?' · 可选':''}`:'记录饮食、步数和睡眠';
  return `<section class="card training-summary"><div class="train-head"><div class="tile lift">${icon('lift')}</div><div><h2>${plan.title}</h2><p>${sub}</p></div>${active?`<strong class="train-pct">${s.percent}%</strong>`:''}</div>
  ${active?bar(s.percent):''}${link('day/'+plan.key,s.finished?'查看训练记录':active?s.percent?'继续今日训练':'开始今日训练':'查看今日任务','primary full')}</section>`;
}
function nutrition(key){
  const day=getDay(key), values=totals(day);
  return `<section class="card">${heading('营养摄入',day.meals.length?'手动补录与 '+day.meals.length+' 笔饮食合计':'手动补录与饮食明细自动合计',button('nutrition','记录','text-btn',`data-date="${key}"`))}
  <div class="nutrients">${nutrients.map(([id,label,unit])=>{
    const v=values?.[id]??0,target=settings[id],pct=percent(v,target);
    return `<div class="nutrient"><div><span>${label}</span><span>${pct}%</span></div><strong>${format(v)} <small>/ ${format(target)} ${unit}</small></strong>${bar(pct,id)}<small>${v>target?'超出':'尚余'} ${format(Math.abs(target-v))} ${unit}</small></div>`;
  }).join('')}</div></section>`;
}
function activities(key){
  const plan=getPlan(key), h=getDay(key).health;
  const items=[['步数','shoe',h.steps,'步',plan.steps?(plan.week===4?'目标 7,500–8,000 步':'目标 '+format(plan.steps)+' 步'):''],['睡眠','moon',h.sleep,'小时',''],['腰围','scale',h.waist,'cm','每周记录']];
  return `<section class="card">${heading('日常记录','',button('health','记录','text-btn',`data-date="${key}"`))}<div class="activity">${items.map(([label,i,v,unit,sub])=>`<div><span class="activity-icon">${icon(i,19)}</span><span>${label}</span><strong>${format(v)} <small>${unit}</small></strong>${sub?`<small>${sub}</small>`:''}</div>`).join('')}</div></section>`;
}
function remaining(plan,day){
  const todo=tasks(plan,day).filter(([,done])=>!done);
  return `<section class="card">${heading('待完成任务')}<div class="chips">${todo.length?todo.map(([label])=>`<span>${label}</span>`).join(''):'今日目标已达成'}</div></section>`;
}
function home(){
  const key=clock(),plan=getPlan(key),day=getDay(key);
  return `<div class="page-title"><div><p class="date">${fullDate(key)}</p><h1>今日概览</h1></div><span class="cycle">12 周计划</span></div>
  <div class="dashboard"><div class="stack">${hero(plan)}${trainSummary(plan,day)}</div><div class="stack">${nutrition(key)}${activities(key)}</div></div>${remaining(plan,day)}`;
}
function dateInput(key){return `<label class="date-picker">查看日期<input type="date" aria-label="查看日期" id="lookup" value="${key}"></label>`;}
function detail(key){
  const plan=getPlan(key),day=getDay(key),s=session(plan,day);
  const strength=plan.type==='strength';
  return `<div class="page-title"><div><p class="date">${fullDate(key)}${plan.week?' · 第 '+plan.week+' 周':''}</p><h1>${plan.title}</h1></div>${link(key===clock()?'today':'plan','返回','secondary')}</div>
  ${strength?`<section class="card"><div class="section-head"><div><h2>${s.finished?'训练已完成':'训练进度'}</h2><p>${s.complete}/${s.exercises} 个动作 · ${s.done}/${s.total} 组</p></div><strong class="train-pct">${s.percent}%</strong></div>${bar(s.percent)}<p class="work-guidance">每组保留约 ${plan.week<=2?3:2} 次余力 · 复合动作休息 2–3 分钟 · 辅助动作休息 60–90 秒</p></section>
  <div class="stack exercise-list">${plan.exercises.map(e=>exerciseCard(e,day)).join('')}</div>`:plan.type==='cardio'?`<section class="card">${heading(s.finished?'有氧已完成':'有氧打卡',`计划 ${plan.minutes} 分钟${plan.optional?' · 可选':''} · 快走、椭圆机或骑行`)}${day.cardio?`<p>${esc(day.cardio.type)} · ${day.cardio.minutes} 分钟${day.cardio.distance!=null?' · '+day.cardio.distance+' km':''} · ${day.cardio.intensity}</p>`:''}${button('cardio',day.cardio?'编辑有氧记录':'记录有氧','primary full',`data-date="${key}"`)}</section>`:`<section class="card">${heading(plan.type==='rest'?'今日恢复':'日常打卡','可以记录营养、步数、睡眠、体重和腰围。')}</section>`}
  <div class="dashboard"><div class="stack">${nutrition(key)}${activities(key)}</div><div class="stack">${remaining(plan,day)}${dateInput(key)}</div></div>`;
}
function input(name,label,value='',kind='number',attrs='',className=''){
  return `<label class="field ${className}"><span>${label}</span><input type="${kind}" name="${name}" value="${esc(value)}" ${attrs}></label>`;
}
function numeric(name,label,value='',min=0,max=1000000,step='0.1',required=false){
  return input(name,label,value,'number',`inputmode="${step==1?'numeric':'decimal'}" min="${min}" max="${max}" step="${step}" ${required?'required':''}`);
}
function exerciseCard(e,day){
  const saved=day.sets[e.id]||{};
  const current=Object.keys(saved).filter(i=>Number(i)<e.sets).length;
  const expanded=openExercises.has(e.id);
  const draft=(i,k,fallback)=>drafts.get([day.date,e.id,i,k].join('/'))??fallback;
  return `<section class="card exercise ${current===e.sets?'finished':''}"><button class="exercise-toggle" type="button" data-action="expand" data-id="${e.id}" aria-expanded="${expanded}" aria-controls="exercise-${e.id}"><span class="tile">${icon(current===e.sets?'check':'lift',20)}</span><span><strong>${e.name}</strong><small>目标 ${e.sets} 组 × ${e.reps} ${e.unit}</small></span><span class="set-count">${current}/${e.sets}</span>${icon('right',18)}</button>
  <div id="exercise-${e.id}" ${expanded?'':'hidden'} class="exercise-body">
    ${Array.from({length:e.sets},(_,i)=>{
      const last=Object.entries(saved).filter(([n])=>Number(n)<i).at(-1)?.[1];
      const row=saved[i], disabled=row?'disabled':'';
      return `<form class="set-row" data-form="set" data-id="${e.id}" data-index="${i}" data-date="${day.date}"><span>第 ${i+1} 组</span>
      <div class="set-inputs">${input('weight','重量 kg',row?.weight??draft(i,'weight',last?.weight??(e.unit==='秒'||e.id==='crunch'?0:'')),'number',`min="0" max="1000" step="0.1" inputmode="decimal" placeholder="0" ${disabled}`)}
      ${input('reps',e.unit==='秒'?'时长 秒':'次数',row?.reps??draft(i,'reps',last?.reps??e.minimum),'number',`min="1" max="3600" step="1" inputmode="numeric" required ${disabled}`)}</div>
      ${row?button('undo','撤销','secondary',`data-id="${e.id}" data-index="${i}" data-date="${day.date}"`):'<button class="primary" type="submit">完成</button>'}</form>`;
    }).join('')}
    <form class="notes" data-form="note" data-id="${e.id}" data-date="${day.date}">${input('note','动作备注',draft('note','note',day.notes[e.id]),'text','maxlength="300" placeholder="例如每只哑铃重量或动作感受"')}<button class="secondary" type="submit">保存</button></form>
  </div></section>`;
}

function weekData(w){
  return Array.from({length:7},(_,i)=>{
    const key=addDays(settings.start,(w-1)*7+i),plan=getPlan(key),day=getDay(key);
    return {plan,day,key,s:session(plan,day)};
  });
}
function weekMetrics(w){
  const entries=weekData(w), strength=entries.filter(x=>x.plan.type==='strength'), cardio=entries.filter(x=>x.plan.type==='cardio'&&!x.plan.optional), checklist=entries.flatMap(x=>tasks(x.plan,x.day));
  return {strength:percent(strength.filter(x=>x.s.finished).length,strength.length),
    cardio:percent(cardio.filter(x=>x.s.finished).length,cardio.length),
    cardioDone:cardio.filter(x=>x.s.finished).length,cardioTotal:cardio.length,
    steps:average(entries.map(x=>x.day.health.steps).filter(x=>x!=null)),
    tasks:percent(checklist.filter(([,ok])=>ok).length,checklist.length)};
}
function calendar(){
  const w=selectedWeek??initialWeek(), m=weekMetrics(w),phase=phases[Math.floor((w-1)/4)];
  return `<div class="page-title"><div><p class="date">84 天训练日历</p><h1>12 周计划</h1></div></div>
  <section class="card">${heading(phase[0],phase[1])}
  <label class="field"><span>查看计划周次</span><select id="week">${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${i+1===w?'selected':''}>第 ${i+1} 周 · ${shortDate(addDays(settings.start,i*7))} 开始</option>`).join('')}</select></label>
  <div class="week-stats"><div><span>力量完成率</span><strong>${m.strength}%</strong></div><div><span>有氧完成</span><strong>${m.cardioDone}/${m.cardioTotal}</strong></div><div><span>日均步数</span><strong>${format(m.steps,0)}</strong></div></div>
  <div class="week-list">${weekData(w).map(({plan,day,key,s})=>{
    const checklist=tasks(plan,day);
    return link('day/'+key,`<span class="day-pill ${plan.type}">周${weekday[plan.day]}</span><span><strong>${plan.title}${key===clock()?' · 今天':''}</strong><small>${shortDate(key)} · ${checklist.filter(([,ok])=>ok).length}/${checklist.length} 项任务${plan.type==='cardio'?' · '+plan.minutes+' 分钟':''}</small></span>${s.finished?`<span class="complete-icon">${icon('check',19)}</span>`:icon('right',18)}`,'calendar-entry');
  }).join('')}</div></section>
  <section class="card">${heading('历史记录','选择任意日期查看或补录。')}${dateInput(clock())}
  <div class="week-list">${sorted().filter(d=>d.date<=clock()).reverse().slice(0,7).map(d=>link('day/'+d.date,`<span><strong>${d.date}</strong><small>${getPlan(d.date).title}</small></span>${icon('right',18)}`,'calendar-entry history')).join('')}</div></section>`;
}
function svgChart(points,unit,band){
  if(!points.length)return '<p class="empty">录入数据后即可查看趋势。</p>';
  const values=points.map(p=>p[1]).concat(band||[]);
  const min=Math.floor(Math.min(...values)-0.5),max=Math.ceil(Math.max(...values)+0.5),start=points[0][0],span=Math.max(1,dayIndex(start,points.at(-1)[0]));
  const coords=points.map(([key,v])=>[40+252*dayIndex(start,key)/span,20+104*(max-v)/(max-min)]);
  const y=v=>20+104*(max-v)/(max-min);
  return `<svg class="chart" viewBox="0 0 310 153" role="img" aria-label="${unit}趋势图，从 ${start} 的 ${points[0][1]} 到 ${points.at(-1)[0]} 的 ${points.at(-1)[1]}">
  ${band?`<rect class="chart-band" x="40" width="252" y="${y(band[1])}" height="${y(band[0])-y(band[1])}"/>`:''}
  ${[max,(max+min)/2,min].map(n=>`<path class="grid-line" d="M40 ${y(n)} H292"/><text x="35" y="${y(n)+4}" text-anchor="end">${n}</text>`).join('')}
  <polyline class="chart-line" points="${coords.map(p=>p.join(',')).join(' ')}"/>
  ${coords.map(([x,y],i)=>`<circle class="chart-dot" cx="${x}" cy="${y}" r="2.5"><title>${points[i][0]} · ${points[i][1]} ${unit}</title></circle>`).join('')}
  <text x="40" y="144">${shortDate(start)}</text>${points.length>1?`<text x="292" y="144" text-anchor="end">${shortDate(points.at(-1)[0])}</text>`:''}</svg>`;
}
function analytics(){
  const key=clock(),days=sorted().filter(d=>d.date<=key),recent=days.filter(d=>dayIndex(d.date,key)<=6), nutritionDays=recent.map(totals).filter(Boolean);
  const measurements=k=>days.filter(d=>d.health[k]!=null).map(d=>[d.date,d.health[k]]);
  const weight=measurements('weight'),waist=measurements('waist');
  const inPlan=weight.filter(([date])=>{const i=dayIndex(settings.start,date);return i>=0&&i<84;});
  const startWeight=[settings.start,settings.initialWeight];
  const chartWeight=weight.some(([date])=>date===settings.start)?weight:[...weight,startWeight].sort((a,b)=>a[0].localeCompare(b[0]));
  const metric=(label,v,unit='')=>`<div><span>${label}</span><strong>${format(v)} <small>${unit}</small></strong></div>`;
  const movements=[...routines.A,...routines.B], selected=movements.find(e=>e.id===movementId);
  const log=days.flatMap(d=>Object.entries(d.sets[movementId]||{}).map(([i,v])=>({date:d.date,i,...v}))).reverse();
  return `<div class="page-title"><div><p class="date">身体指标与训练记录</p><h1>我的数据</h1></div></div>
  <div class="dashboard"><div class="stack">
  <section class="card">${heading('体重变化','目标区间 '+settings.low+'–'+settings.high+' kg')}
  <div class="week-stats">${metric('当前',latest(),'kg')}${metric('较初始',latest()-settings.initialWeight,'kg')}${metric('近 7 天均值',average(recent.map(d=>d.health.weight).filter(v=>v!=null)),'kg')}${metric('计划期变化',inPlan.length?inPlan.at(-1)[1]-settings.initialWeight:null,'kg')}</div>
  ${svgChart(chartWeight,'kg',[settings.low,settings.high])}</section>
  <section class="card">${heading('腰围变化',waist.length?'最近一次 '+format(waist.at(-1)[1])+' cm':'尚未测量')}${svgChart(waist,'cm')}</section>
  <section class="card">${heading('近 7 天平均营养',nutritionDays.length+' 天有记录')}<div class="week-stats">${nutrients.map(([id,name,unit])=>metric(name,average(nutritionDays.map(d=>d[id])),unit)).join('')}</div></section>
  </div><div class="stack"><section class="card">${heading('每周完成率','力量、有氧及日常任务')}
  <div class="completion-list">${Array.from({length:12},(_,i)=>{
    const m=weekMetrics(i+1);return `<details><summary>第 ${i+1} 周<span>总体 ${m.tasks}%</span></summary><div>${[['力量',m.strength],['有氧',m.cardio],['总体',m.tasks]].map(([label,value])=>`<p>${label} · ${value}%</p>${bar(value)}`).join('')}</div></details>`;
  }).join('')}</div></section></div></div>
  <section class="card">${heading('训练表现')}<label class="field"><span>选择力量动作</span><select id="movement">${movements.map(e=>`<option value="${e.id}" ${e.id===movementId?'selected':''}>${e.name}</option>`).join('')}</select></label>
  <div class="log-list">${log.length?log.map(v=>`<div><span>${v.date} · 第 ${Number(v.i)+1} 组</span><strong>${v.weight} kg × ${v.reps} ${selected.unit}</strong></div>`).join(''):'<p class="empty">该动作还没有训练记录。</p>'}</div></section>`;
}
function profile(){
  return `<div class="page-title"><div><p class="date">个人资料与本地数据</p><h1>我的</h1></div></div>
  <div class="dashboard"><div class="stack">
  <section class="card">${heading('个人资料','体型重塑 · 恢复力量与基础活动量',button('settings','编辑','text-btn'))}
  <div class="week-stats"><div><span>年龄 / 性别</span><strong>${settings.age} · ${esc(settings.sex)}</strong></div><div><span>身高</span><strong>${settings.height} cm</strong></div><div><span>初始体重 / BMI</span><strong>${settings.initialWeight} kg · ${format(settings.initialWeight/(settings.height/100)**2)}</strong></div></div></section>
  <section class="card">${heading('计划与每日目标','计划起始日 '+settings.start,button('settings','编辑','text-btn'))}
  <p>阶段体重目标 ${settings.low}–${settings.high} kg</p><p>${nutrients.map(([k,label,unit])=>label+' '+settings[k]+' '+unit).join(' · ')}</p>
  <p>主要目标：减少体脂和腰围，恢复核心、胸、背、肩和手臂力量，改善体态与轮廓。</p>
  <ol class="phases">${phases.map(([title,desc],i)=>`<li><strong>第 ${i*4+1}–${i*4+4} 周 · ${title}</strong><p>${desc}</p></li>`).join('')}</ol></section>
  </div><div class="stack">
  <section class="card">${heading('数据备份','手机、电脑及各浏览器的数据互相独立。可通过 JSON 文件在设备间迁移。')}
  <div class="action-grid">${button('export-json','导出 JSON')}${button('import','恢复 JSON')}${button('export-training','训练 CSV')}${button('export-weight','体重 CSV')}</div></section>
  <section class="card">${heading('应用设置')}<div class="action-grid">${button('theme',settings.theme==='dark'?'切换浅色主题':'切换深色主题')}${button('install','安装到主屏幕')}</div></section>
  </div></div>`;
}

const meals=['早餐','午餐','晚餐','加餐'];
function select(name,label,options,value){
  return `<label class="field"><span>${label}</span><select name="${name}">${options.map(v=>`<option ${v===value?'selected':''}>${v}</option>`).join('')}</select></label>`;
}
function macros(values={}){
  return `<div class="form-grid">${nutrients.map(([k,label,unit])=>numeric(k,label+' '+unit,values[k]??'',0,100000,'0.1',true)).join('')}</div>`;
}
function sheet(title,body){
  const el=$('sheet');
  el.innerHTML=`<div class="sheet-head"><h2 id="sheet-title">${title}</h2>${button('close','关闭','text-btn')}</div><p class="sheet-notice" role="status"></p><div class="sheet-body">${body}</div>`;
  if(!el.open)el.showModal();
  el.querySelector('.sheet-head button').focus({preventScroll:true});
}
const form=(mode,key,contents,label='保存')=>`<form class="sheet-form" data-form="${mode}" data-date="${key}">${contents}<button class="primary full" type="submit">${label}</button></form>`;
const macroValues=data=>Object.fromEntries(nutrients.map(([k])=>[k,Number(data.get(k))]));
function nutritionSheet(key){
  const d=getDay(key);
  sheet('营养记录',`<p class="muted">${key} · 手动补录只填写饮食明细尚未包含的摄入量。</p>
  ${form('manual',key,macros(d.manual||{kcal:0,protein:0,carbs:0,fat:0}),'保存补录营养')}
  ${d.manual?button('clear-manual','撤销补录','text-btn',`data-date="${key}"`):''}
  <div class="section-head meals-head"><h2>饮食明细</h2>${button('meal','添加食物','secondary',`data-date="${key}"`)}</div>
  <div class="week-list">${d.meals.map(m=>button('meal',`<span><strong>${esc(m.name)}</strong><small>${m.time} · ${esc(m.portion)} · ${m.kcal} kcal</small></span>${icon('right',18)}`,'calendar-entry history',`data-date="${key}" data-id="${esc(m.id)}"`)).join('')||'<p class="empty">还没有饮食明细。</p>'}</div>`);
}
function mealSheet(key,id){
  const m=getDay(key).meals.find(x=>x.id===id);
  sheet(m?'编辑食物':'添加食物',form('meal',key,
    `<input type="hidden" name="id" value="${esc(m?.id)}">${input('name','食物名称',m?.name,'text','required maxlength="100"')}${input('portion','食用份量',m?.portion,'text','required maxlength="60" placeholder="例如 1 碗或 150 g"')}${select('time','用餐时段',meals,m?.time)}${macros(m)}`) +
    (m?button('delete-meal','删除这笔食物','danger',`data-date="${key}" data-id="${esc(m.id)}"`):'')+
    button('nutrition','返回营养记录','text-btn',`data-date="${key}"`));
}
function healthSheet(key){
  const h=getDay(key).health;
  sheet('日常记录',form('health',key,`<p class="muted">${key} · 未测量的项目可以留空。</p><div class="form-grid">${numeric('weight','晨起体重 kg',h.weight,20,500)}${numeric('waist','腰围 cm',h.waist,20,300)}${numeric('steps','实际步数',h.steps,0,200000,1)}${numeric('sleep','睡眠 小时',h.sleep,0,24)}</div>`));
}
function cardioSheet(key){
  const c=getDay(key).cardio, plan=getPlan(key);
  sheet('有氧记录',form('cardio',key,`<p class="muted">${key} · 计划 ${plan.minutes} 分钟</p>
   ${input('type','有氧类型',c?.type??'跑步机坡度快走','text','required maxlength="100"')}
   <div class="form-grid">${numeric('minutes','实际时长 分钟',c?.minutes??'',1,1440,1,true)}${numeric('distance','距离 km（可选）',c?.distance,0,1000)}</div>
   ${select('intensity','主观强度',['轻松','中等','较高'],c?.intensity??'中等')}
   <label class="check"><input type="checkbox" name="done" ${c?.done?'checked':''}>标记本次有氧已完成</label>`));
}
function settingsSheet(){
  const locked=sorted().some(d=>d.cardio||Object.values(d.sets).some(sets=>Object.keys(sets).length));
  sheet('个人信息与目标',form('settings','',`<div class="form-grid">
  ${numeric('age','年龄',settings.age,1,120,1,true)}
  ${input('sex','性别',settings.sex,'text','maxlength="20" required')}
  ${numeric('height','身高 cm',settings.height,50,260,'0.1',true)}
  ${numeric('initialWeight','初始体重 kg',settings.initialWeight,20,500,'0.1',true)}
  ${numeric('low','目标下限 kg',settings.low,20,500,'0.1',true)}
  ${numeric('high','目标上限 kg',settings.high,20,500,'0.1',true)}
  </div>${input('start','计划首日（星期一）',settings.start,'date',locked?'disabled':'required')}
  ${locked?'<p class="muted">已有训练记录，已锁定计划首日以保留历史安排。</p>':''}
  <div class="form-grid">${nutrients.map(([k,label,unit])=>numeric(k,label+'目标 '+unit,settings[k],1,k==='kcal'?10000:1000,'0.1',true)).join('')}</div>`));
}
function installSheet(){
  sheet('安装到手机主屏幕',`<div class="install-help">
  ${matchMedia('(display-mode: standalone)').matches||navigator.standalone?'<p>当前已在独立应用窗口中运行。</p>':''}
  ${!isSecureContext?'<p>当前是 HTTP 局域网预览。安装和离线使用需要 HTTPS 地址。</p>':''}
  <p><strong>Android</strong> 用 Chrome 打开 HTTPS 地址，从菜单选择「安装应用」或「添加到主屏幕」。</p>
  <p><strong>iPhone</strong> 用 Safari 打开 HTTPS 地址，点「分享」，选择「添加到主屏幕」。如果看到「作为网页 App 打开」，保持开启。</p>
  <p>安装后先联网打开应用，等待顶部显示「可离线使用」。</p>
  ${installEvent?button('install-native','安装应用','primary full'):''}</div>`);
}
function notify(message){
  const notice=$('sheet').open?$('sheet').querySelector('.sheet-notice'):$('toast');
  clearTimeout(toastTimer);notice.textContent=message;
  if(notice===$('toast')){
    notice.classList.add('visible');
    toastTimer=setTimeout(()=>notice.classList.remove('visible'),3300);
  }
}
async function writeDay(key,change){
  const day=await saveDay(key,change);records.set(key,day);channel?.postMessage('updated');
}
async function writeSettings(change){
  settings=await saveSettings(change);channel?.postMessage('updated');
}
function download(name,content,type){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function csv(rows){
  return '\uFEFF'+rows.map(row=>row.map(value=>{
    let s=String(value??'');
    if(typeof value==='string'&&/^[\s]*[=+@\-]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n');
}
function exportData(kind){
  if(kind==='json'){
    download('fitness-'+clock()+'.json',JSON.stringify({app:'12-week-fitness-tracker',version:1,settings,days:sorted()},null,2),'application/json');
    return;
  }
  if(kind==='weight'){
    download('体重记录.csv',csv([['日期','体重 kg','腰围 cm'],...sorted().filter(d=>d.health.weight!=null||d.health.waist!=null).map(d=>[d.date,d.health.weight,d.health.waist])]),'text/csv;charset=utf-8');
    return;
  }
  const movements=[...routines.A,...routines.B];
  const rows=sorted().flatMap(d=>{
    const notes=d.notes;
    const strength=Object.entries(d.sets).flatMap(([id,sets])=>{
      const e=movements.find(m=>m.id===id);
      return Object.entries(sets).map(([i,v])=>[d.date,'力量',e.name,Number(i)+1,v.weight,v.reps,e.unit,'','','','是',notes[id]]);
    });
    if(d.cardio){const c=d.cardio;strength.push([d.date,'有氧',c.type,'','','','',c.minutes,c.distance,c.intensity,c.done?'是':'否','']);}
    return strength;
  });
  download('训练记录.csv',csv([['日期','类型','项目','组','重量 kg','次数或秒数','计量','分钟','距离 km','强度','完成','备注'],...rows]),'text/csv;charset=utf-8');
}
async function operation(work){
  if(pending)return;
  pending=true;
  try{await work();}catch(error){notify(error.message||'保存失败，请重试。');}
  finally{pending=false;}
}
function closeSheet(){if($('sheet').open)$('sheet').close();}
document.addEventListener('click',event=>{
  const b=event.target.closest('[data-action]');
  if(!b||!settings)return;
  const {action,date:key,id,index}=b.dataset;
  const handlers={
    close:closeSheet,nutrition:()=>nutritionSheet(key),health:()=>healthSheet(key),meal:()=>mealSheet(key,id),
    cardio:()=>cardioSheet(key),settings:settingsSheet,install:installSheet,
    'install-native':async()=>{await installEvent?.prompt();installEvent=null;installSheet();},
    'clear-manual':async()=>{await writeDay(key,d=>({...d,manual:null}));render();nutritionSheet(key);notify('已撤销补录');},
    'delete-meal':async()=>{await writeDay(key,d=>({...d,meals:d.meals.filter(m=>m.id!==id)}));render();nutritionSheet(key);notify('已删除食物');},
    theme:async()=>{await writeSettings({theme:settings.theme==='dark'?'light':'dark'});render();},
    expand:()=>{
      const isOpen=openExercises.has(id);
      if(isOpen)openExercises.delete(id);else openExercises.add(id);
      b.setAttribute('aria-expanded',String(!isOpen));$('exercise-'+id).hidden=isOpen;
    },
    undo:async()=>{
      await writeDay(key,d=>{delete d.sets[id]?.[index];return d;});
      render();notify('已撤销第 '+(Number(index)+1)+' 组');
    },
    'export-json':()=>exportData('json'),'export-training':()=>exportData('training'),'export-weight':()=>exportData('weight'),
    import:()=>sheet('恢复 JSON',form('import','',`<p class="muted">导入缺失日期。已有日期的记录会保留。有日期记录时，现有个人设置也会保留。</p><label class="field"><span>选择本应用导出的备份</span><input type="file" name="file" accept=".json,application/json" required></label>`,'恢复备份'))
  };
  if(handlers[action])void operation(handlers[action]);
});
document.addEventListener('submit',event=>{
  const element=event.target;
  const {form:mode,date:key,id,index}=element.dataset;
  if(!mode)return;
  event.preventDefault();
  const data=new FormData(element);
  void operation(async()=>{
    let message='已保存';
    switch(mode){
      case 'set': {
        const reps=Number(data.get('reps')),weight=Number(data.get('weight'));
        await writeDay(key,d=>{(d.sets[id]??={})[index]={weight,reps};return d;});
        for(const k of ['reps','weight'])drafts.delete([key,id,index,k].join('/'));
        message='第 '+(Number(index)+1)+' 组已保存';break;
      }
      case 'note':
        await writeDay(key,d=>{d.notes[id]=data.get('note').trim();return d;});
        drafts.delete([key,id,'note','note'].join('/'));break;
      case 'manual':
        await writeDay(key,d=>({...d,manual:macroValues(data)}));break;
      case 'meal': {
        const name=data.get('name').trim(),portion=data.get('portion').trim();
        if(!name||!portion)throw new Error('请填写食物名称与份量。');
        const meal={...macroValues(data),id:data.get('id')||(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2)),name,portion,time:data.get('time')};
        await writeDay(key,d=>{const i=d.meals.findIndex(m=>m.id===meal.id);if(i<0)d.meals.push(meal);else d.meals[i]=meal;return d;});break;
      }
      case 'health': {
        const health={};
        for(const k of ['weight','waist','steps','sleep'])if(data.get(k)!=='')health[k]=Number(data.get(k));
        await writeDay(key,d=>({...d,health}));break;
      }
      case 'cardio': {
        const type=data.get('type').trim();if(!type)throw new Error('请填写有氧类型。');
        await writeDay(key,d=>({...d,cardio:{type,minutes:Number(data.get('minutes')),distance:data.get('distance')===''?null:Number(data.get('distance')),intensity:data.get('intensity'),done:data.has('done')}}));break;
      }
      case 'settings': {
        const values=Object.fromEntries([...data].map(([k,v])=>[k,['sex','start'].includes(k)?v.trim():Number(v)]));
        if(!values.sex)throw new Error('请填写性别。');
        if(values.start&&monday(values.start)!==values.start)throw new Error('请选择星期一作为计划首日。');
        if(values.low>values.high)throw new Error('目标下限应小于或等于目标上限。');
        await writeSettings(values);selectedWeek=undefined;break;
      }
      case 'import': {
        const file=data.get('file');
        if(file.size>20*1024*1024)throw new Error('备份文件超过 20 MB。');
        let backup;try{backup=JSON.parse(await file.text());}catch{throw new Error('无法读取此 JSON 文件。');}
        const result=await restore(backup);await readState();selectedWeek=undefined;channel?.postMessage('updated');
        message=`已导入 ${result.restored} 天，保留 ${result.skipped} 天已有记录`;break;
      }
    }
    render();
    if(mode==='meal'||mode==='manual')nutritionSheet(key);
    else if(mode!=='set'&&mode!=='note')closeSheet();
    if(mode==='set'){
      document.querySelector(`form[data-form="set"][data-id="${id}"][data-index="${index}"] button`)?.focus({preventScroll:true});
    }
    notify(message);
  });
});
document.addEventListener('input',event=>{
  const field=event.target,f=field.form?.dataset;
  if(f&&['set','note'].includes(f.form))drafts.set([f.date,f.id,f.index??'note',field.name].join('/'),field.value);
});
document.addEventListener('change',e=>{
  if(e.target.id==='week'){selectedWeek=Number(e.target.value);render();$('week').focus({preventScroll:true});}
  if(e.target.id==='movement'){movementId=e.target.value;render();$('movement').focus({preventScroll:true});}
  if(e.target.id==='lookup'&&e.target.value)location.hash='day/'+e.target.value;
});
function fitViewport(){
  const viewport=window.visualViewport;
  const hidden=viewport?Math.max(0,innerHeight-viewport.height-viewport.offsetTop):0;
  document.documentElement.style.setProperty('--keyboard',hidden+'px');
  if(viewport)document.documentElement.style.setProperty('--visual-height',viewport.height+'px');
  const focus=document.activeElement;
  if(focus?.matches('input:not([type=checkbox]),textarea,select')&&viewport){
    const bounds=focus.getBoundingClientRect();
    if(bounds.bottom>viewport.offsetTop+viewport.height-85)focus.scrollIntoView({block:'center'});
  }
}
window.visualViewport?.addEventListener('resize',fitViewport);
window.visualViewport?.addEventListener('scroll',fitViewport);
document.addEventListener('focusin',()=>setTimeout(fitViewport,260));
window.addEventListener('hashchange',()=>{closeSheet();render();window.scrollTo(0,0);});
for(const type of ['online','offline'])window.addEventListener(type,status);
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event;});
window.addEventListener('appinstalled',()=>{installEvent=null;if($('sheet').open)installSheet();notify('应用已安装');});
let visibleDate=clock();
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&visibleDate!==clock()){visibleDate=clock();selectedWeek=undefined;render();}
});
setInterval(()=>{if(visibleDate!==clock()){visibleDate=clock();selectedWeek=undefined;render();}},30000);
try{
  await readState();
  if(!settings.start)await writeSettings({start:monday(clock())});
  render();
  if('serviceWorker' in navigator&&isSecureContext){
    navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{swReady=true;status();}).catch(()=>notify('离线缓存初始化失败。请联网刷新后重试。'));
  }
}catch(error){
  $('app').innerHTML='<section class="card"><h1>无法打开本机数据库</h1><p>请在允许本地存储的浏览器窗口中重新打开应用。</p></section>';
  console.error(error);
}



