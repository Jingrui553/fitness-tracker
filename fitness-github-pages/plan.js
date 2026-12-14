export const defaults = {age:25, sex:'未设置', height:170, initialWeight:75, low:70, high:73, kcal:2050, protein:150, carbs:215, fat:65, theme:'dark', start:''};
export const nutrients = [['kcal','热量','kcal'],['protein','蛋白质','g'],['carbs','碳水','g'],['fat','脂肪','g']];
export const phases = [
  ['恢复适应','恢复训练习惯，熟悉动作，建立饮食记录习惯并增加步行。'],
  ['稳定减脂','保持力量训练和蛋白质摄入，逐步增加有氧，观察腰围变化。'],
  ['巩固体型','保持力量表现，恢复核心和肩背肌肉，评估 12 周成果。']
];
const movement = (id, name, sets, reps, minimum, unit='次') => ({id,name,sets,reps,minimum,unit});
export const routines = {
  A:[movement('legpress','坐姿腿举',3,'10–12',10),movement('bench','哑铃卧推',3,'8–12',8),movement('pulldown','高位下拉',3,'10–12',10),movement('rdl','哑铃罗马尼亚硬拉',2,'10',10),movement('raise','哑铃侧平举',2,'12–15',12),movement('plank','平板支撑',3,'30–45',30,'秒')],
  B:[movement('squat','史密斯深蹲',3,'8–12',8),movement('incline','上斜哑铃卧推',3,'8–12',8),movement('row','坐姿绳索划船',3,'10–12',10),movement('thrust','臀推',2,'10–12',10),movement('facepull','绳索面拉',2,'12–15',12),movement('crunch','仰卧反向卷腹',3,'12–15',12)]
};
export const weekday = ['一','二','三','四','五','六','日'];
export const dateKey = (d=new Date()) => [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
export const dateAt = key => new Date(key+'T12:00:00');
export function addDays(key, days) { const d=dateAt(key); d.setDate(d.getDate()+days); return dateKey(d); }
export function monday(key) { return addDays(key,-((dateAt(key).getDay()+6)%7)); }
export function dayIndex(start,key) { return Math.round((Date.parse(key)-Date.parse(start))/86400000); }
export function stepsGoal(week) { return [6000,6500,7000,7500,8000,8000,8500,8500,9000,9000,9000,9000][week-1]; }
export function program(start,key) {
  const index=dayIndex(start,key);
  if (index<0 || index>=84) return {key,type:'outside',title:'计划外日期',exercises:[]};
  const week=Math.floor(index/7)+1, day=index%7;
  const base={key,week,day,steps:stepsGoal(week),phase:phases[Math.floor((week-1)/4)],exercises:[]};
  if ([0,2,4].includes(day)) {
    const routine=(week + day/2)%2 ? 'A' : 'B';
    return {...base,type:'strength',title:'力量训练 '+routine,routine,exercises:routines[routine].map(e=>({...e,sets:week<=2?2:e.sets}))};
  }
  if (day===6) return {...base,type:'rest',title:'休息与恢复'};
  const minutes=day===5 ? (week<3?20:week<=8?45:50) : [20,25,30,30,40,45,45,50,50,50,50,50][week-1];
  return {...base,type:'cardio',title:day===5?'低强度有氧':'有氧训练',minutes,optional:day===5&&week<=2};
}
export const emptyDay = date => ({date,health:{},manual:null,meals:[],sets:{},notes:{},cardio:null});
export function totals(day) {
  if (!day.meals.length && !day.manual) return null;
  return Object.fromEntries(nutrients.map(([k])=>[k,(day.manual?.[k]??0)+day.meals.reduce((sum,m)=>sum+m[k],0)]));
}
export function session(plan, day) {
  if (plan.type==='strength') {
    const counts=plan.exercises.map(e=>Array.from({length:e.sets},(_,i)=>day.sets[e.id]?.[i]).filter(Boolean).length);
    const complete=counts.filter((n,i)=>n===plan.exercises[i].sets).length;
    const done=counts.reduce((a,b)=>a+b,0);
    const total=plan.exercises.reduce((a,e)=>a+e.sets,0);
    return {done,total,complete,exercises:plan.exercises.length,finished:done===total,percent:Math.round(100*done/total)};
  }
  const finished=plan.type==='cardio' && Boolean(day.cardio?.done);
  return {finished,percent:finished?100:0};
}
export function tasks(plan, day) {
  const list=[['营养',!!totals(day)],['步数',plan.steps ? day.health.steps>=plan.steps : day.health.steps!=null],['睡眠',day.health.sleep!=null],['晨起体重',day.health.weight!=null]];
  if (plan.type==='strength'||(plan.type==='cardio'&&!plan.optional)) list.unshift(['训练',session(plan,day).finished]);
  return list;
}

