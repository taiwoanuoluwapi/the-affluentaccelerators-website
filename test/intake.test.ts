import {test,before,after} from "node:test";
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {PGlite} from "@electric-sql/pglite";
import {Database,migrate,one,rows} from "../src/db.js";
import {buildApp} from "../src/app.js";
import {seedOriginalIntake} from "../src/originalForms.js";
import {createDoc,reviewPublication,publish,updateDoc} from "../src/services.js";
import {MAX_FILE_BYTES,CHUNK_BYTES} from "../src/intakeFiles.js";
let pg:PGlite,db:Database,app:ReturnType<typeof buildApp>, original:any;
const project="intake-fixture",owner="fixture-owner";
const token=()=>randomBytes(32).toString("hex");
const sample={name:"Fictional Client",company:"Example Business",email:"client@example.test",phone:"+12025550101"};
const request=async(path:string,b?:any,method=b===undefined?"GET":"POST",auth="owner-fixture")=>{
 const r=await app.request("/api/v1"+path,{method,headers:{...(auth?{Authorization:"Bearer "+auth}:{}),...(b!==undefined?{"Content-Type":"application/json"}:{})},...(b!==undefined?{body:JSON.stringify(b)}:{})});
 return {status:r.status,data:await r.json() as any};
};
const ok=(r:any,status=200)=>{assert.equal(r.status,status,JSON.stringify(r.data));return r.data;};
const rate=()=>db.query("delete from rate_limits");
async function pub(slug:string,fields:any[]){
 const d=await createDoc(db,"forms",{slug,title:slug,description:"Synthetic fixture",fields},owner);
 const v=await reviewPublication(db,"forms",d.id,{revision:d.revision},owner);
 return publish(db,"forms",d.id,{review_id:v.review_id,confirmed:true},owner);
}
function fixturePDF(target=0){
 const h=Buffer.from("%PDF-1.4\n"),body=Buffer.from("1 0 obj\n<< /Type /Catalog >>\nendobj\n"),tail=(offset:number)=>Buffer.from("xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \ntrailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n"+offset+"\n%%EOF\n");
 const minimum=h.length+body.length;
 let pad=target?target-minimum-tail(target-100).length:0;
 let offset=minimum+Math.max(0,pad);
 if(target){for(let i=0;i<3;i++){pad=target-minimum-tail(offset).length;offset=minimum+pad;}}
 return Buffer.concat([h,body,Buffer.alloc(pad,32),tail(offset)]);
}
function answersFor(it:any){const result:any={};for(const f of it.fields){if(f.contact_key||f.type==="file")continue;if(!f.required)continue;result[f.id]=f.type==="select"?f.options[0]:"Fictional response"}return result;}
async function upload(file:Buffer, it=original,key=randomUUID(),cap=token()){
 const endpoint="/public/forms/"+it.slug;
 const out=ok(await request(endpoint+"/upload",{version:it.version,idempotency_key:key,field_id:it.fields.find((f:any)=>f.type==="file").id,upload_token:cap,name:"fictional.pdf",size_bytes:file.length,mime:"application/pdf"}),201);
 for(let i=0;i<Math.ceil(file.length/CHUNK_BYTES);i++)ok(await request(endpoint+"/upload-chunk",{id:out.id,index:i,upload_token:cap,data:file.subarray(i*CHUNK_BYTES,(i+1)*CHUNK_BYTES).toString("base64")}));
 return {key,cap,id:out.id};
}
before(async()=>{
 pg=new PGlite();let tail=Promise.resolve();const query=async<T=any>(s:string,p?:unknown[])=>pg.query<T>(s,p as any[]);
 db={query,transaction<T>(fn:any){const run=tail.then(async()=>{await pg.query("begin");try{const v=await fn({query});await pg.query("commit");return v;}catch(e){await pg.query("rollback");throw e;}});tail=run.then(()=>{},()=>{});return run as Promise<T>}};
 await migrate(db,project);await migrate(db,project);
 app=buildApp({db,projectId:project,rateSalt:"fixture-local",origins:[],verifyOwner:async t=>t==="owner-fixture"?{sub:owner,email:"owner@example.test"}:null});
 await pub("free-business-audit",[{id:"focus",label:"What needs attention first?",type:"select",required:true,options:["Sales","Operations"]},{id:"example",label:"What happened recently?",type:"textarea",required:true}]);
 const pending=await pub("advisory-enquiry",[{id:"custom",label:"Custom old question",type:"text",required:true}]);
 await updateDoc(db,"forms",pending.id,{revision:pending.revision,patch:{title:"Owner's draft"}},owner);
});
after(()=>pg.close());
test("versioned original intake seed preserves old publications and custom drafts",async()=>{
 const found=ok(await request("/public/forms/free-business-audit")).item;
 const old=await request("/public/forms/free-business-audit/submissions",{version:found.version,contact:sample,answers:{focus:"Sales",example:"Synthetic"} ,idempotency_key:randomUUID()});
 ok(old,201);
 const beforeCount=Number((await one<any>(db,"select count(*) n from publication_versions")).n);
 const s=await seedOriginalIntake(db,project);assert.deepEqual(s.updated,["free-business-audit"]);assert.deepEqual(s.skipped,["advisory-enquiry"]);assert.ok(s.created.includes("career-application")&&s.created.includes("internship-application"));
 assert.equal((await seedOriginalIntake(db,project)).already_applied,true);
 assert.ok(Number((await one<any>(db,"select count(*) n from publication_versions")).n)>beforeCount);
 const preserved=await one<any>(db,"select form_version from submissions where id=$1",[old.data.id]);assert.equal(preserved.form_version,found.version);
 original=ok(await request("/public/forms/free-business-audit")).item;assert.notEqual(original.version,found.version);assert.equal(original.fields.length,13);assert.equal(original.fields.filter((f:any)=>f.required).length,12);
 assert.equal(original.fields.find((f:any)=>f.id==="unified-industry").options.length,22);
 assert.equal(original.fields.find((f:any)=>f.id==="unified-stage").options.length,5);
 assert.equal(original.fields.find((f:any)=>f.id==="unified-team-size").options.length,6);
 const ad=ok(await request("/public/forms/advisory-enquiry")).item;assert.equal(ad.fields[0].id,"custom");
});
test("required original fields and exact select choices remain enforced",async()=>{
 await rate();const base={version:original.version,contact:sample,answers:answersFor(original),idempotency_key:randomUUID()};
 assert.equal((await request("/public/forms/free-business-audit/submissions",{...base,contact:{...sample,phone:""}})).status,400);
 assert.equal((await request("/public/forms/free-business-audit/submissions",{...base,answers:{...base.answers,"unified-industry":"invalid choice"}})).status,400);
 assert.equal((await request("/public/forms/free-business-audit/submissions",{...base,answers:{...base.answers,"unified-goal":""}})).status,400);
 const v=ok(await request("/public/forms/free-business-audit/submissions",base),201);assert.equal(v.status,"received");
 const again=ok(await request("/public/forms/free-business-audit/submissions",base),201);assert.equal(again.id,v.id);assert.equal(again.duplicate,true);
 assert.equal((await request("/public/forms/free-business-audit/submissions",{...base,answers:{...base.answers,"unified-goal":"Changed"}})).status,409);
});
test("private PDF chunking up to 10 MB, exact idempotent submit and authorized download",async()=>{
 await rate();const pdf=fixturePDF(MAX_FILE_BYTES);assert.equal(pdf.length,MAX_FILE_BYTES);
 const u=await upload(pdf);
 const payload={version:original.version,contact:sample,answers:answersFor(original),idempotency_key:u.key,upload_token:u.cap,service_source:"strategy-advisory"};
 const result=ok(await request("/public/forms/free-business-audit/submissions",payload),201);
 assert.equal(ok(await request("/public/forms/free-business-audit/submissions",payload),201).id,result.id);
 const list=ok(await request("/owner/submissions")).items;const row=list.find((r:any)=>r.id===result.id);
 assert.equal(row.attachment.id,u.id);assert.equal(row.attachment.size_bytes,MAX_FILE_BYTES);assert.ok(row.lead_id);assert.equal(row.source,"Website form: strategy-advisory");
 assert.equal(row.answers["unified-name"],sample.name);
 const route="/owner/submissions/"+result.id+"/attachment/"+u.id+"/";
 assert.equal((await request(route+"0",undefined,"GET","")).status,401);
 assert.equal((await request(route+"0",undefined,"GET","wrong")).status,403);
 assert.equal((await request("/owner/submissions/"+randomUUID()+"/attachment/"+u.id+"/0")).status,404);
 const chunks=[];for(let i=0;i<10;i++){const p=ok(await request(route+i));assert.ok(p.data.length<1536*1024);chunks.push(Buffer.from(p.data,"base64"))}
 assert.ok(Buffer.concat(chunks).equals(pdf));
 assert.ok(ok(await request("/owner/submissions/"+result.id+"/reviewed",{confirmed:true})).item.reviewed_at);
 assert.equal((await request("/public/forms/free-business-audit/attachment/"+u.id)).status,404);
});
test("spoofed MIME, oversize, wrong token and incomplete transfer rejected; no false success",async()=>{
 await rate();const path="/public/forms/free-business-audit";const base={version:original.version,idempotency_key:randomUUID(),field_id:"unified-doc-file",upload_token:token(),name:"fake.pdf",size_bytes:50,mime:"application/pdf"};
 assert.equal((await request(path+"/upload",{...base,size_bytes:MAX_FILE_BYTES+1})).status,400);
 assert.equal((await request(path+"/upload",{...base,mime:"image/png"})).status,415);
 const b=ok(await request(path+"/upload",base),201);
 assert.equal((await request(path+"/upload-chunk",{id:b.id,index:0,upload_token:token(),data:Buffer.alloc(50).toString("base64")})).status,404);
 const payload={version:original.version,contact:sample,answers:answersFor(original),idempotency_key:base.idempotency_key,upload_token:base.upload_token};
 assert.equal((await request(path+"/submissions",payload)).status,400);
 ok(await request(path+"/upload-chunk",{id:b.id,index:0,upload_token:base.upload_token,data:Buffer.alloc(50).toString("base64")}));
 assert.equal((await request(path+"/submissions",payload)).status,415);
 assert.equal((await one<any>(db,"select submission_id from intake_files where id=$1",[b.id])).submission_id,null);
});
test("internship alternative CV or valid portfolio",async()=>{
 await rate();const it=ok(await request("/public/forms/internship-application")).item;
 const base={version:it.version,contact:sample,answers:answersFor(it),idempotency_key:randomUUID()};
 assert.equal((await request("/public/forms/internship-application/submissions",base)).status,400);
 assert.equal((await request("/public/forms/internship-application/submissions",{...base,answers:{...base.answers,"internship-portfolio":"javascript:bad"}})).status,400);
 ok(await request("/public/forms/internship-application/submissions",{...base,answers:{...base.answers,"internship-portfolio":"https://example.test/portfolio"}}),201);
});
test("combined lifecycle: archive preserves private attachment, restore is private and delete rejects history",async()=>{
 const withPdf=(ok(await request("/owner/submissions")).items as any[]).find(r=>r.attachment&&r.attachment.size_bytes===MAX_FILE_BYTES);
 assert.ok(withPdf);
 const d=ok(await request("/owner/forms/"+withPdf.form_id)).item;
 const archive=ok(await request("/owner/forms/"+d.id+"/unpublish",{revision:d.revision,confirmed:true})).item;
 assert.equal(archive.state,"archived");
 assert.equal((await request("/public/forms/"+d.slug)).status,404);
 const p=ok(await request("/owner/submissions/"+withPdf.id+"/attachment/"+withPdf.attachment.id+"/0"));assert.equal(Buffer.from(p.data,"base64").length,CHUNK_BYTES);
 const restored=ok(await request("/owner/forms/"+d.id+"/restore",{revision:archive.revision,confirmed:true})).item;
 assert.equal(restored.state,"draft");assert.equal(restored.published_version,null);
 assert.equal((await request("/owner/forms/"+d.id+"/delete-draft",{revision:restored.revision,confirmed:true,confirmation:"DELETE"})).status,409);
 assert.equal((await request("/owner/forms/"+d.id)).data.item.can_delete,false);
});
