import { createHash } from "node:crypto";
import { Database, Query, one, rows } from "./db.js";
import { fail, obj, idem, uuid, slug } from "./validate.js";

export const MAX_FILE_BYTES=10*1024*1024;
export const CHUNK_BYTES=1024*1024;
const QUOTA=40*1024*1024; // bounded isolated preview; production requires reviewed private object storage and scanning
const hash=(v:string|Uint8Array)=>createHash("sha256").update(v).digest("hex");
const tokenHash=(v:unknown)=>{if(typeof v!=="string"||!/^[a-f0-9]{64}$/.test(v))fail(400,"Upload token invalid");return hash(v as string)};
const nombre=(v:unknown)=>{if(typeof v!=="string"||v.length<5||v.length>140||!v.toLowerCase().endsWith(".pdf")||/[\\/\u0000-\u001f\u007f]/.test(v))fail(400,"Choose a PDF filename");return v as string};
const integer=(v:unknown,min:number,max:number)=>{if(typeof v!=="number"||!Number.isSafeInteger(v)||v<min||v>max)fail(400,"Invalid file length or chunk index");return v as number};

export async function beginUpload(db:Database, formSlug:string,input:unknown){
 const b=obj(input), key=idem(b.idempotency_key), version=uuid(b.version), size=integer(b.size_bytes,1,MAX_FILE_BYTES), name=nombre(b.name), token=tokenHash(b.upload_token);
 if(b.mime!=="application/pdf")fail(415,"Only PDF files are accepted");
 return db.transaction(async tx=>{
  await tx.query("select singleton from intake_file_quota where singleton for update");
  await tx.query("delete from intake_files where submission_id is null and expires_at<now()");
  const f=await one<any>(tx,"select d.id,d.published_version,v.snapshot from documents d join publication_versions v on v.id=d.published_version and v.document_id=d.id where d.kind='forms' and d.slug=$1 for update of d",[slug(formSlug)]);
  if(!f||f.published_version!==version)fail(409,"The form changed. Reload and review it.");
  if(!f.snapshot.fields.some((x:any)=>x.id===b.field_id&&x.type==='file'))fail(400,"This form does not accept that attachment.");
  const prior=await one<any>(tx,"select * from intake_files where form_version=$1 and request_key=$2",[version,key]);
  if(prior){
    if(prior.token_hash!==token||prior.form_id!==f.id||prior.name!==name||prior.size_bytes!==size||prior.field_id!==b.field_id||prior.submission_id)fail(409,"Upload differs from prior request. Use a new request.");
    return {id:prior.id,chunk_bytes:CHUNK_BYTES};
  }
  const used=await one<any>(tx,"select coalesce(sum(size_bytes),0)::int n from intake_files");
  if(Number(used?.n??0)+size>QUOTA)fail(429,"Preview attachment capacity is full. Contact the owner.");
  const saved=await one<any>(tx,"insert into intake_files(token_hash,form_id,form_version,request_key,field_id,name,size_bytes) values($1,$2,$3,$4,$5,$6,$7) returning id",[token,f.id,version,key,b.field_id,name,size]);
  return {id:saved.id,chunk_bytes:CHUNK_BYTES};
 });
}
function bytes(v:unknown,n:number){
 if(typeof v!=="string"||v.length>Math.ceil(CHUNK_BYTES/3)*4)fail(413,"Chunk too large");
 const raw=Buffer.from(v as string,"base64");
 if(raw.length!==n||raw.toString("base64")!==v)fail(400,"Invalid file chunk");
 return raw;
}
export async function uploadChunk(db:Database,formSlug:string,input:unknown){
 const b=obj(input),token=tokenHash(b.upload_token),id=uuid(b.id),i=integer(b.index,0,9);
 return db.transaction(async tx=>{
 const f=await one<any>(tx,"select f.*,d.slug,d.published_version from intake_files f join documents d on d.id=f.form_id where f.id=$1 and f.token_hash=$2 and f.expires_at>now() and f.submission_id is null for update of f",[id,token]);
 if(!f||f.slug!==slug(formSlug)||f.published_version!==f.form_version)fail(404,"Upload not found or expired.");
 const expected=Math.min(CHUNK_BYTES,f.size_bytes-i*CHUNK_BYTES);
 if(expected<=0)fail(400,"Chunk outside file size");
 const raw=bytes(b.data,expected);
 const prior=await one<any>(tx,"select bytes from intake_file_chunks where file_id=$1 and chunk_index=$2",[id,i]);
 if(prior){if(!Buffer.from(prior.bytes).equals(raw))fail(409,"Chunk differs from prior upload.");return {index:i,duplicate:true};}
 await tx.query("insert into intake_file_chunks(file_id,chunk_index,bytes) values($1,$2,$3)",[id,i,raw]);return {index:i,duplicate:false};
 });
}
function pdf(raw:Buffer){
 // Structural validation, not a malware scan. Download only, no browser rendering or AI extraction.
 if(!/^%PDF-(?:1\.[0-7]|2\.0)$/.test(raw.subarray(0,8).toString("ascii")))fail(415,"File is not a supported PDF.");
 const end=raw.subarray(-1024).toString("latin1").match(/startxref\s+(\d+)\s+%%EOF[\s\x00]*$/);
 const offset=end?Number(end[1]):-1;
 if(!Number.isSafeInteger(offset)||offset<9||offset>=raw.length||! /^(?:xref\b|\d+\s+\d+\s+obj\b)/.test(raw.subarray(offset,offset+80).toString("latin1")))fail(415,"PDF structure is incomplete or invalid.");
 const text=raw.toString("latin1").replace(/#([0-9a-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
 if(/\/(?:JavaScript|JS|Launch|EmbeddedFile|Encrypt|RichMedia|OpenAction|AA)\b/i.test(text))fail(415,"Active, embedded or encrypted PDF content is not accepted in preview.");
}
export async function attachUpload(tx:Query,r:any,b:any,submissionId:string){
 const fields=r.snapshot.fields.filter((f:any)=>f.type==='file');
 if(!b.upload_token){
   for(const f of fields)if(f.required&&!f.alternative_field)fail(400,"Required file: "+f.label);
   for(const f of fields)if(f.alternative_field&&!String(b.answers?.[f.alternative_field]??"").trim())fail(400,"Provide a PDF CV or portfolio link.");
   return null;
 }
 const token=tokenHash(b.upload_token), key=idem(b.idempotency_key);
 const f=await one<any>(tx,"select * from intake_files where token_hash=$1 and form_id=$2 and form_version=$3 and request_key=$4 and expires_at>now() and submission_id is null for update",[token,r.id,r.published_version,key]);
 if(!f||!fields.some((x:any)=>x.id===f.field_id))fail(400,"Upload not found for this submission.");
 const chunks=await rows<any>(tx,"select chunk_index,bytes from intake_file_chunks where file_id=$1 order by chunk_index",[f.id]);
 const expected=Math.ceil(f.size_bytes/CHUNK_BYTES);
 if(chunks.length!==expected||chunks.some((v,i)=>v.chunk_index!==i||Buffer.from(v.bytes).length!==Math.min(CHUNK_BYTES,f.size_bytes-i*CHUNK_BYTES)))fail(400,"The PDF upload is incomplete. Retry with the same details.");
 const raw=Buffer.concat(chunks.map(c=>Buffer.from(c.bytes)));pdf(raw);
 await tx.query("update intake_files set submission_id=$2,sha256=$3 where id=$1",[f.id,submissionId,hash(raw)]);
 return {id:f.id,name:f.name,size_bytes:f.size_bytes,chunks:expected};
}
export async function ownerFileChunk(db:Query,submissionId:string,fileId:string,index:string){
 const i=integer(Number(index),0,9),f=await one<any>(db,"select f.name,f.size_bytes,f.sha256,c.bytes from intake_files f join intake_file_chunks c on c.file_id=f.id where f.id=$1 and f.submission_id=$2 and f.sha256 is not null and c.chunk_index=$3",[uuid(fileId),uuid(submissionId),i]);
 if(!f)fail(404,"Attachment not found");
 return {index:i,data:Buffer.from(f.bytes).toString("base64"),size_bytes:f.size_bytes,sha256:f.sha256};
}
