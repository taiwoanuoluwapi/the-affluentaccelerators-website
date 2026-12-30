import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const origin=process.argv[2];
const ownerOrigin=process.argv[3];
if(!origin?.startsWith('https://')||!origin.includes('-git-affluent-')||!origin.endsWith('.vercel.app'))throw Error('Explicit preview branch URL required');
const base=origin+'/api/v1';
async function req(path,method='GET',data,extra={}){
 const r=await fetch(base+path,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...extra},body:data?JSON.stringify(data):undefined,redirect:'error'});
 const text=await r.text();let json;try{json=JSON.parse(text)}catch{throw Error(path+' returned non-JSON status '+r.status)}
 return {status:r.status,json,headers:r.headers};
}
const health=await req('/public/preview-status');assert.equal(health.status,200);assert.equal(health.json.preview,true);assert.equal(health.json.synthetic_only,true);assert.equal(health.json.live_payments,false);assert.equal(health.json.external_sends,false);
console.log('PASS isolated runtime health');
const auth=await req('/owner/dashboard');assert.equal(auth.status,401);
const bad=await req('/owner/dashboard','GET',undefined,{Authorization:'Bearer invalid-fixture'});assert.equal(bad.status,403);
const cross=await req('/owner/dashboard','GET',undefined,{Origin:'https://not-permitted.example.test'});assert.equal(cross.status,403);
if(ownerOrigin){const preflight=await fetch(base+'/owner/dashboard',{method:'OPTIONS',headers:{Origin:ownerOrigin,'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization'}});assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),ownerOrigin);}
console.log('PASS protected owner API and exact-origin CORS');
const c={name:'Fictional integration QA',email:'integration-qa-'+randomUUID().slice(0,8)+'@example.test',phone:'+12025550123'};
const mk=(resource,slug)=>req('/public/'+resource+'/'+slug);
const form=(await mk('forms','demo-audit')).json.item;
assert.equal(form.slug,'demo-audit');
const body={version:form.version,answers:{business_goal:'Fictional verification for approved preview only.'},contact:c,consent:{marketing:false},idempotency_key:randomUUID()};
const received=await req('/public/forms/demo-audit/submissions','POST',body);assert.equal(received.status,201);assert.equal(received.json.status,'received');assert.ok(received.json.reference);
const replay=await req('/public/forms/demo-audit/submissions','POST',body);assert.equal(replay.json.id,received.json.id);assert.equal(replay.json.duplicate,true);
const changed=await req('/public/forms/demo-audit/submissions','POST',{...body,answers:{business_goal:'Different fictional value'}});assert.equal(changed.status,409);
const mis=await req('/public/forms/demo-audit/submissions','POST',{...body,idempotency_key:randomUUID(),contact:{...c,email:'forbidden@invalid.test'}});assert.equal(mis.status,400);
console.log('PASS persisted form and duplicate/conflict/invalid-input guards');
const event=(await mk('events','demo-masterclass')).json.item;assert.ok(event.occurrences.length>=2);
const e=event.occurrences.find(x=>x.registration_open);assert.ok(e);
const reg=await req('/public/events/demo-masterclass/register','POST',{version:event.version,occurrence_id:e.id,answers:{demo_question:'Synthetic registration'},contact:c,consent:{marketing:false},idempotency_key:randomUUID()});assert.equal(reg.status,201);assert.equal(reg.json.status,'registered');
console.log('PASS recurring event registration');
const product=(await mk('products','demo-playbook')).json.item;assert.equal(product.checkout_mode,'test_only');
const ord=await req('/public/products/demo-playbook/orders','POST',{version:product.version,quantity:1,contact:c,consent:{marketing:false},idempotency_key:randomUUID()});assert.equal(ord.status,201);assert.equal(ord.json.status,'pending_test');assert.equal(ord.json.live_payment,false);assert.equal(ord.json.amount_minor,product.price_minor);
console.log('PASS synthetic order, server price, no payment');
const bt=(await mk('booking-types','demo-consultation')).json.item;
const date=new Date(Date.now()+86400000*2).toISOString().slice(0,10);
const slots=await req('/public/booking-types/demo-consultation/slots?date='+date);assert.equal(slots.status,200);const slot=slots.json.items[0];assert.ok(slot);
const bk=await req('/public/booking-types/demo-consultation/book','POST',{version:bt.version,start_at:slot.start_at,contact:c,consent:{marketing:false},note:'Synthetic appointment',idempotency_key:randomUUID()});assert.equal(bk.status,201);assert.equal(bk.json.status,'requested');
const collision=await req('/public/booking-types/demo-consultation/book','POST',{version:bt.version,start_at:slot.start_at,contact:{name:'Fictional collision',email:'second-test@example.test'},consent:{marketing:false},idempotency_key:randomUUID()});assert.equal(collision.status,409);
console.log('PASS booking hold and double-booking prevention');
console.log('Synthetic mode only; no outbound sends or real charges.');
