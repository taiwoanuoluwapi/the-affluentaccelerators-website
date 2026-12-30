import { Database,Query,one,rows,json } from './db.js';
import { audit,createDoc,getDoc } from './services.js';
import { fail,obj,str,docData,docKinds,digest,uuid } from './validate.js';
type ImportRow={kind:string,legacy_id:string,data:Record<string,any>,hash:string,contact_legacy_id?:string};
function sourceName(v:unknown){const s=str(v,80,true);if(!/^[a-zA-Z0-9 _.-]+$/.test(s))fail(400,'Invalid import source');return s;}
/** Dry runs hold only synthetic validated rows, never fetch old sheets or credentials.
 * Source IDs are immutable; changed legacy rows require owner reconciliation. */
export async function stageImport(db:Database,input:unknown,actor:string){
 const b=obj(input),source=sourceName(b.source);if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>500)fail(400,'Select 1–500 synthetic import rows.');
 const clean:ImportRow[]=[];const issues:any[]=[];const seen=new Set<string>();const emails=new Map<string,string>();let duplicate=0;
 for(const [i,val] of b.rows.entries()){
  try{
   const x=obj(val),kind=str(x.kind,30,true),legacy_id=str(x.legacy_id,200,true);if(!docKinds.includes(kind))fail(400,'Unsupported import category; submissions/registrations require a separate versioned import mapping.');
   const key=kind+':'+legacy_id;if(seen.has(key))fail(400,'Duplicate source ID in this batch');seen.add(key);
   const raw=obj(x.data),contact_legacy_id=['leads','deals'].includes(kind)&&raw.contact_legacy_id?str(raw.contact_legacy_id,200,true):undefined;
   const data=docData(kind,contact_legacy_id?{...raw,contact_id:'00000000-0000-4000-a000-000000000000'}:raw);
   const hash=digest({kind,legacy_id,data,contact_legacy_id:contact_legacy_id??null});
   if(kind==='contacts'){const fingerprint=digest(data);const prev=emails.get(data.email);if(prev&&prev!==fingerprint)fail(409,'Conflicting contact details for the same email in this CSV.');emails.set(data.email,fingerprint);const old=await one<any>(db,"select data from documents where kind='contacts' and lower(data->>'email')=$1",[data.email]);if(old&&digest(old.data)!==fingerprint)fail(409,'Existing contact has conflicting details. Reconcile before importing.');}
   const exist=await one<any>(db,'select content_hash from source_ids where source=$1 and kind=$2 and legacy_id=$3',[source,kind,legacy_id]);
   if(exist){if(exist.content_hash===hash){duplicate++;continue;}fail(409,'Existing source ID has different data; reconcile manually.');}
   clean.push({kind,legacy_id,data,hash,...(contact_legacy_id?{contact_legacy_id}:{})});
  }catch(e){issues.push({row:i+1,reason:e instanceof Error?e.message:'Invalid import row'});}
 }
 // References may target an existing source ID or a contact in the same batch.
 for(const [index,row] of clean.entries())if(row.contact_legacy_id&&!clean.some(r=>r.kind==='contacts'&&r.legacy_id===row.contact_legacy_id)&&!await one(db,"select 1 from source_ids where source=$1 and kind='contacts' and legacy_id=$2",[source,row.contact_legacy_id]))issues.push({row:row.legacy_id,reason:'Referenced contact source ID is missing.'});
 const counts={received:b.rows.length,ready:clean.length,duplicates:duplicate,issues:issues.length};
 const staged=await one<any>(db,'insert into import_batches(source,actor,rows,counts,issues) values($1,$2,$3,$4,$5) returning id,review_token,expires_at',[source,actor,json(clean),json(counts),json(issues)]);
 await audit(db,actor,'import_dry_run','import',staged!.id,{counts});return {batch_id:staged!.id,review_token:staged!.review_token,expires_at:staged!.expires_at,counts,issues};
}
export async function commitImport(db:Database,id:string,input:unknown,actor:string){
 const b=obj(input);if(b.confirmed!==true)fail(400,'Explicit import confirmation required.');
 return db.transaction(async tx=>{const r=await one<any>(tx,'select * from import_batches where id=$1 and review_token=$2 and actor=$3 and committed_at is null and expires_at>now() for update',[uuid(id),uuid(b.review_token),actor]);if(!r)fail(409,'Import review expired, invalid, or used.');if(r!.issues.length)fail(409,'Resolve dry-run issues before import.');
 const list=[...r!.rows] as ImportRow[];list.sort((a,b)=>Number(b.kind==='contacts')-Number(a.kind==='contacts'));let imported=0;
 for(const x of list){const prior=await one<any>(tx,'select content_hash from source_ids where source=$1 and kind=$2 and legacy_id=$3',[r!.source,x.kind,x.legacy_id]);if(prior){if(prior.content_hash!==x.hash)fail(409,'Source row changed since dry run.');continue;}
  const data={...x.data};if(x.contact_legacy_id){const contact=await one<any>(tx,"select record_id from source_ids where source=$1 and kind='contacts' and legacy_id=$2",[r!.source,x.contact_legacy_id]);if(!contact)fail(409,'Referenced source contact not found.');data.contact_id=contact!.record_id;}
  // Normalized duplicate contact is linked only on exact verified preview email,
  // with no overwrite of existing contact data. Other identities require review.
  let record:any=null;if(x.kind==='contacts'){const old=await one<any>(tx,"select id,data from documents where kind='contacts' and lower(data->>'email')=$1",[data.email]);if(old){if(digest(old.data)!==digest(data))fail(409,'Existing contact has conflicting details; reconcile before import.');record=old;}}
  if(!record)record=await createDoc(tx,x.kind,data,actor);
  await tx.query('insert into source_ids(source,kind,legacy_id,record_id,content_hash,batch_id) values($1,$2,$3,$4,$5,$6)',[r!.source,x.kind,x.legacy_id,record.id,x.hash,id]);imported++;
 }
 await tx.query('update import_batches set committed_at=now() where id=$1',[id]);await audit(tx,actor,'import_commit','import',id,{imported});return {batch_id:id,imported,status:'committed'};});
}
