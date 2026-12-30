import { Database,one } from './db.js';
import { createDoc,publish,reviewPublication } from './services.js';
import { availableSlots } from './calendar.js';
export async function seedPreview(db:Database,actor='fixture_seed'){
 const when=new Date(Date.now()+7*86400000);when.setUTCHours(17,0,0,0);const start=when.toISOString(),end=new Date(+when+3600000).toISOString();
 const fixtures:[string,any][]=[
 ['forms',{slug:'demo-audit',title:'Demo business assessment • fictional preview',description:'Synthetic form for testing only. Not an actual consulting offer.',fields:[{id:'business_goal',label:'Fictional business goal',type:'textarea',required:true},{id:'contact_preference',label:'Demo contact preference',type:'select',required:false,options:['Online','In person']}]}],
 ['events',{slug:'demo-masterclass',title:'Demo masterclass • fictional preview',description:'Synthetic future event for testing registration. Not an actual scheduled masterclass.',start_at:start,end_at:end,timezone:'Africa/Lagos',venue:'Demo online room (not real)',category:'Demo event',registration_open:true,capacity:5,recurrence:{frequency:'weekly',interval:1,count:2},registration_fields:[{id:'demo_question',label:'Fictional question',type:'textarea',required:false}]}],
 ['products',{slug:'demo-playbook',title:'Demo physical playbook • fictional preview',description:'Fictional sample price and stock for simulated ordering only. No purchase or shipment.',kind:'physical',currency:'NGN',price_minor:150000,stock_quantity:5,available:true}],
 ['booking-types',{slug:'demo-consultation',title:'Demo consultation • fictional preview',description:'Synthetic availability only. No real appointment or external calendar.',duration_minutes:30,timezone:'Africa/Lagos',availability:[0,1,2,3,4,5,6].map(weekday=>({weekday,start:'09:00',end:'16:00'}))}],
 ['content',{slug:'demo-programme',kind:'programme',title:'Demo programme • fictional preview',description:'Preview-only programme, not an actual cohort.',body:'Fictional preview of a programme connected to the sample audit form.',form_slug:'demo-audit'}]
 ];
 const made:string[]=[],skipped:string[]=[];
 for(const [kind,data] of fixtures){
  const existing=await one<any>(db,'select id from documents where kind=$1 and slug=$2',[kind,data.slug]);if(existing){skipped.push(data.slug);continue;}
  const d=await db.transaction(tx=>createDoc(tx,kind,data,actor));const r=await reviewPublication(db,kind,d.id,{revision:d.revision},actor);await publish(db,kind,d.id,{review_id:r.review_id,confirmed:true},actor);made.push(data.slug);
 }
 return {created:made,skipped};
}
