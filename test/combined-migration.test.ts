import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
import {Database,migrate,one} from "../src/db.js";
import {seedOriginalIntake} from "../src/originalForms.js";
import {createDoc,reviewPublication,publish} from "../src/services.js";
test("upgrade existing 001+002 preview database, preserve legacy data and publish exact approved intake and hero",async()=>{
 const pg=new PGlite();
 const query=async<T=any>(s:string,p?:unknown[])=>pg.query<T>(s,p as any[]);
 const db:Database={query,async transaction(fn){await query("begin");try{const r=await fn({query});await query("commit");return r}catch(e){await query("rollback");throw e;}}};
 try{
  await query("create table schema_migrations(name text primary key,applied_at timestamptz not null default now())");
  for(const name of ["001_preview.sql","002_orders.sql"]){await pg.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));await query("insert into schema_migrations(name) values($1)",[name]);}
  await query("insert into preview_environment(singleton,project_id,mode) values(true,'legacy-fixture','preview')");
  const put=async(kind:string,data:any)=>{let d=await db.transaction(tx=>createDoc(tx,kind,data,"fixture"));const r=await reviewPublication(db,kind,d.id,{revision:d.revision},"fixture");return publish(db,kind,d.id,{review_id:r.review_id,confirmed:true},"fixture");};
  const old=await put("forms",{slug:"free-business-audit",title:"Legacy",description:"Fictional",fields:[{id:"focus",label:"Focus",type:"select",options:["Sales","Operations"],required:true},{id:"example",label:"Example",type:"textarea",required:true}]});
  const home=await put("content",{slug:"home",kind:"page",title:"Build a business that can grow beyond you.",description:"We help you win clients, give your team clear responsibilities and put the way you work into a playbook others can follow.",button:"Get a free audit",form_slug:old.slug});
  const contact=await db.transaction(tx=>createDoc(tx,"contacts",{name:"Fictional",email:"fixture@example.test"},"fixture"));
  const saved=await one<any>(db,"insert into submissions(reference,form_id,form_version,contact_id,answers) values('fixture-old',$1,$2,$3,'{}') returning id",[old.id,old.published_version,contact.id]);
  await migrate(db,"legacy-fixture");await migrate(db,"legacy-fixture");
  const seed=await seedOriginalIntake(db,"legacy-fixture");assert.ok(seed.updated.includes(old.slug));assert.ok((await seedOriginalIntake(db,"legacy-fixture")).already_applied);
  const updated=await one<any>(db,"select d.*,v.snapshot from documents d join publication_versions v on v.id=d.published_version where d.id=$1",[old.id]);assert.equal(updated.snapshot.fields.length,13);
  const revised=await one<any>(db,"select d.*,v.snapshot from documents d join publication_versions v on v.id=d.published_version where d.id=$1",[home.id]);assert.equal(revised.snapshot.hero_image,"/preview-assets/strategy.webp");assert.equal(revised.snapshot.form_slug,old.slug);assert.notEqual(revised.published_version,home.published_version);
  const historical=await one<any>(db,"select * from submissions where id=$1",[saved.id]);assert.equal(historical.form_version,old.published_version);assert.equal(historical.source,"Website form");assert.equal(historical.lead_id,null);
  assert.equal((await one<any>(db,"select count(*)::int n from schema_migrations")).n,4);
  await assert.rejects(migrate(db,"wrong-fixture"),/marker mismatch/);
 }finally{await pg.close();}
});
