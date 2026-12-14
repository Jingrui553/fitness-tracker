import {defaults, emptyDay, nutrients, routines} from './plan.js';
const open = new Promise((resolve,reject)=>{
  const request=indexedDB.open('fitness-tracker',1);
  request.onupgradeneeded=()=>{
    const db=request.result;
    if (!db.objectStoreNames.contains('days')) db.createObjectStore('days',{keyPath:'date'});
    if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(new Error('请先关闭其他打开的应用窗口。'));
});
async function tx(names, mode, run) {
  const db=await open;
  return new Promise((resolve,reject)=>{
    const t=db.transaction(names,mode);
    let result, failure;
    t.oncomplete=()=>resolve(result);
    t.onabort=()=>reject(failure||t.error||new Error('存储操作已取消'));
    const guard=fn=>event=>{try{fn(event.target.result);}catch(error){failure=error;t.abort();}};
    try{run(name=>t.objectStore(name),value=>{result=value;},guard);}
    catch(error){failure=error;t.abort();}
  });
}
export function snapshot() {
  return tx(['days','settings'],'readonly',(store,set,guard)=>{
    const result={days:[],settings:null};
    store('days').getAll().onsuccess=guard(value=>{result.days=value;});
    store('settings').get('profile').onsuccess=guard(value=>{result.settings=value;});
    set(result);
  });
}
export function saveDay(key,change) {
  return tx(['days'],'readwrite',(store,set,guard)=>{
    const days=store('days');
    days.get(key).onsuccess=guard(value=>{
      const next=change(value||emptyDay(key));
      days.put(next);set(next);
    });
  });
}
export function saveSettings(change) {
  return tx(['settings'],'readwrite',(store,set,guard)=>{
    const settings=store('settings');
    settings.get('profile').onsuccess=guard(value=>{
      const next={...defaults,...value,...change}; settings.put(next,'profile');set(next);
    });
  });
}
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const number=(v,min=0,max=1000000)=>Number.isFinite(v)&&v>=min&&v<=max;
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const str=(v,n=300)=>typeof v==='string'&&v.length<=n;
const macro=v=>obj(v)&&nutrients.every(([k])=>number(v[k]));
const ids=[...routines.A,...routines.B].map(e=>e.id);
export function validateBackup(data) {
  if (!obj(data)||data.app!=='12-week-fitness-tracker'||data.version!==1||!Array.isArray(data.days)||!obj(data.settings)) throw new Error('请选择本应用版本 1 导出的 JSON。');
  const s=data.settings;
  const constraints={age:[1,120],height:[50,260],initialWeight:[20,500],low:[20,500],high:[20,500],kcal:[1,10000],protein:[1,1000],carbs:[1,1000],fat:[1,1000]};
  if (!date(s.start)||!str(s.sex,20)||!['light','dark'].includes(s.theme)||s.low>s.high||Object.entries(constraints).some(([k,[min,max]])=>!number(s[k],min,max))) throw new Error('备份中的个人资料无效。');
  const keys=new Set();
  for(const d of data.days){
    if(!obj(d)||!date(d.date)||keys.has(d.date)||!obj(d.health)||!(d.manual===null||macro(d.manual))||!Array.isArray(d.meals)||!obj(d.sets)||!obj(d.notes)) throw new Error('备份包含无效日期或重复记录。');
    keys.add(d.date);
    const limits={steps:[0,200000],sleep:[0,24],weight:[20,500],waist:[20,300]};
    if(Object.entries(d.health).some(([k,v])=>!limits[k]||!number(v,...limits[k]))||
       d.meals.some(m=>!macro(m)||!str(m.id,100)||!str(m.name,100)||!m.name||!str(m.portion,60)||!['早餐','午餐','晚餐','加餐'].includes(m.time))||
       new Set(d.meals.map(m=>m.id)).size!==d.meals.length||
       Object.entries(d.notes).some(([id,n])=>!ids.includes(id)||!str(n))||
       Object.entries(d.sets).some(([id,sets])=>!ids.includes(id)||!obj(sets)||Object.entries(sets).some(([i,v])=>!['0','1','2'].includes(i)||!obj(v)||!number(v.weight,0,1000)||!Number.isInteger(v.reps)||!number(v.reps,1,3600)))||
       !(d.cardio===null||(obj(d.cardio)&&str(d.cardio.type,100)&&number(d.cardio.minutes,1,1440)&&(d.cardio.distance===null||number(d.cardio.distance,0,1000))&&['轻松','中等','较高'].includes(d.cardio.intensity)&&typeof d.cardio.done==='boolean'))) throw new Error('备份包含无效的打卡明细。');
  }
  return data;
}
export function restore(data) {
  const backup=validateBackup(data);
  return tx(['days','settings'],'readwrite',(store,set,guard)=>{
    const days=store('days'), settings=store('settings');
    let restored=0, skipped=0;
    days.getAllKeys().onsuccess=guard(keys=>{
      const known=new Set(keys);
      for(const day of backup.days){
        if(known.has(day.date)){skipped++;continue;}
        days.add(day);restored++;
      }
      if(!known.size) settings.put(backup.settings,'profile');
      set({restored,skipped,settings:!known.size});
    });
  });
}

