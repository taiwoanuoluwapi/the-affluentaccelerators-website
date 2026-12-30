import { Database, one, json } from "./db.js";
import { docData,digest } from "./validate.js";
import { originalForms } from "./originalFormData.js";
import { audit } from "./services.js";
/** Explicit isolated preview maintenance. Never overwrite edited/scheduled/archived forms;
 * old publications and submissions remain tied to their original immutable snapshots. */
export async function seedOriginalIntake(db:Database,project:string){
 return db.transaction(async tx=>{
  const marker=await one<any>(tx,"select project_id,mode from preview_environment where singleton");
  if(marker?.project_id!==project||marker.mode!=="preview")throw Error("Preview project marker mismatch");
  await tx.query("lock table schema_migrations in exclusive mode");
  await tx.query("select singleton from calendar_lock where singleton for update");
  if(await one(tx,"select 1 from schema_migrations where name='004_original_intake'"))return {already_applied:true,created:[],updated:[],skipped:[]};
  const result={already_applied:false,created:[] as string[],updated:[] as string[],skipped:[] as string[]};
  for(const original of originalForms){
    const old=await one<any>(tx,"select d.*,v.snapshot from documents d left join publication_versions v on d.published_version=v.id and v.document_id=d.id where d.kind='forms' and d.slug=$1 for update of d",[original.slug]);
    if(old&&(old.state!=="published"||old.pending_version||!old.snapshot||digest(old.data)!==digest(old.snapshot)||digest(old.data.fields?.map((x:any)=>x.id))!==digest(original.legacy_expected))){result.skipped.push(original.slug);continue;}
    const {legacy_expected,...form}=original;
    const data=docData("forms",{...old?.data,...form,description:old?.data?.description||"Submit fictional preview information for review by the team."});
    const d=old?await one<any>(tx,"update documents set data=$2,revision=gen_random_uuid(),updated_at=now() where id=$1 returning *",[old.id,json(data)]):await one<any>(tx,"insert into documents(kind,slug,data) values('forms',$1,$2) returning *",[data.slug,json(data)]);
    const v=await one<any>(tx,"insert into publication_versions(document_id,source_revision,snapshot) values($1,$2,$3) returning id",[d!.id,d!.revision,json(data)]);
    await tx.query("update documents set state='published',published_version=$2,pending_version=null,publish_at=null,revision=gen_random_uuid() where id=$1",[d!.id,v!.id]);
    await audit(tx,"approved_preview_seed","publish_original_intake","forms",d!.id,{previous_version:old?.published_version??null,source:"production_49fb4b1_verified",version:v!.id});
    (old?result.updated:result.created).push(original.slug);
  }
  const home=await one<any>(tx,"select d.*,v.snapshot from documents d left join publication_versions v on d.published_version=v.id and v.document_id=d.id where d.kind='content' and d.slug='home' for update of d");
  if(home&&home.state==="published"&&!home.pending_version&&home.snapshot&&digest(home.data)===digest(home.snapshot)&&home.data.title==="Build a business that can grow beyond you."&&home.data.description==="We help you win clients, give your team clear responsibilities and put the way you work into a playbook others can follow."){
    const next=docData("content",{...home.data,title:"We Accelerate Businesses. We Develop People. We Build Growth Systems.",description:"The AffluentAccelerators is a business consulting and accelerator firm helping businesses unlock growth opportunities, strengthen their operations, and build sustainable systems while developing the next generation of business consultants and strategic thinkers.",button:"Get Your Free Business Audit",hero_image:"/preview-assets/strategy.webp"});
    const d=await one<any>(tx,"update documents set data=$2,revision=gen_random_uuid(),updated_at=now() where id=$1 returning *",[home.id,json(next)]);
    const v=await one<any>(tx,"insert into publication_versions(document_id,source_revision,snapshot) values($1,$2,$3) returning id",[d!.id,d!.revision,json(next)]);
    await tx.query("update documents set published_version=$2,revision=gen_random_uuid() where id=$1",[home.id,v!.id]);
    await audit(tx,"approved_preview_seed","publish_refined_home","content",home.id,{previous_version:home.published_version,version:v!.id});
  }
  await tx.query("insert into schema_migrations(name) values('004_original_intake')");
  return result;
 });
}
