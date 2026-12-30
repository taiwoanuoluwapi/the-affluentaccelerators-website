import { dateOnly,stableUuid } from './validate.js';
const parts=(d:Date,timezone:string)=>Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(d).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
const localDate=(p:any)=>p.year+'-'+p.month+'-'+p.day;
function localTime(p:any){return p.hour+':'+p.minute+':'+p.second;}
/** Missing DST wall times are rejected; ambiguous times choose earlier instant. */
export function localInstant(date:string,clock:string,tz:string){
 const wall=Date.parse(date+'T'+clock+(clock.length===5?':00':'')+'Z');if(!Number.isFinite(wall))return null;
 const offsets=new Set<number>();for(const shift of [-2,-1,0,1,2]){const sample=new Date(wall+shift*86400000),p=parts(sample,tz),local=Date.parse(localDate(p)+'T'+localTime(p)+'Z');offsets.add(local-sample.getTime());}
 const expected=clock.length===5?clock+':00':clock;
 const candidates=[...offsets].map(o=>wall-o).filter(ms=>{const p=parts(new Date(ms),tz);return localDate(p)===date&&localTime(p)===expected;}).sort((a,b)=>a-b);
 return candidates.length?new Date(candidates[0]).toISOString():null;
}
const dayAdd=(date:string,n:number)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const monthAdd=(date:string,n:number)=>{const d=new Date(date+'T00:00:00Z'),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const max=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,max));return d.toISOString().slice(0,10);};
export function occurrences(recordId:string,data:any){
 const start=new Date(data.start_at),initial=parts(start,data.timezone),date=localDate(initial),clock=localTime(initial);const duration=Date.parse(data.end_at)-start.getTime();
 const result:any[]=[];const r=data.recurrence??{count:1,interval:1,frequency:'weekly'};
 for(let i=0;i<r.count;i++){
  const local=r.frequency==='weekly'?dayAdd(date,i*r.interval*7):monthAdd(date,i*r.interval);
  const start_at=i===0?start.toISOString():localInstant(local,clock,data.timezone);
  if(!start_at)continue;
  result.push({id:stableUuid(recordId+':'+start_at),start_at,end_at:new Date(Date.parse(start_at)+duration).toISOString(),registration_open:!!data.registration_open});
 }
 return result;
}
export function availableSlots(data:any,date:string,now=Date.now()){
 date=dateOnly(date);const p=parts(new Date(now),data.timezone),today=localDate(p);if(date<today||date>dayAdd(today,90))return [];
 const day=new Date(date+'T00:00:00Z').getUTCDay(),minutes=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3));
 const fmt=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 const map=new Map<string,any>();
 for(const window of data.availability.filter((w:any)=>w.weekday===day)){
  const start=minutes(window.start),end=minutes(window.end);
  for(let i=start;i+data.duration_minutes<=end;i+=data.duration_minutes){
   const start_at=localInstant(date,fmt(i),data.timezone),end_at=localInstant(date,fmt(i+data.duration_minutes),data.timezone);
   if(start_at&&end_at&&Date.parse(start_at)>now&&Date.parse(end_at)-Date.parse(start_at)===data.duration_minutes*60000)map.set(start_at,{start_at,end_at,timezone:data.timezone});
  }
 }
 return [...map.values()].sort((a,b)=>a.start_at.localeCompare(b.start_at));
}
export const localDateFor=(iso:string,tz:string)=>localDate(parts(new Date(iso),tz));
