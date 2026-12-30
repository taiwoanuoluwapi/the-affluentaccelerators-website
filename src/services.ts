import { attachUpload } from "./intakeFiles.js";
import { Database, Query, one, rows, json } from "./db.js";
import {
  fail,
  uuid,
  obj,
  str,
  docData,
  docKinds,
  publicKinds,
  slug,
  time,
  contact,
  idem,
  digest,
  ref,
  yesno,
  integer,
  validateAnswers,
  dateOnly,
} from "./validate.js";
import { occurrences, availableSlots, localDateFor } from "./calendar.js";

export const audit = async (
  db: Query,
  actor: string,
  action: string,
  kind: string,
  id: string | null,
  detail: any = {},
) => {
  await db.query(
    "insert into audit_log(actor,action,kind,ref_id,detail) values($1,$2,$3,$4,$5)",
    [actor, action, kind, id, json(detail)],
  );
};
const checkKind = (kind: string) => {
  if (!docKinds.includes(kind)) fail(404, "Unknown resource");
  return kind;
};
const checkPublic = (kind: string) => {
  if (!publicKinds.includes(kind)) fail(404, "Unknown published resource");
  return kind;
};
export const pathFor = (kind: string, slug: string, contentKind?: string) =>
  kind === "content"
    ? contentKind === "programme"
      ? "/program?slug=" + encodeURIComponent(slug)
      : slug === "home"
        ? "/"
        : "/program?slug=" + encodeURIComponent(slug)
    : (
        {
          events: "/events?slug=",
          forms: "/survey?slug=",
          products: "/product?slug=",
          "booking-types": "/booking?slug=",
        } as Record<string, string>
      )[kind] + encodeURIComponent(slug);
export const ownerDoc = (r: any) => ({
  ...r.data,
  id: r.id,
  resource: r.kind,
  revision: r.revision,
  state: r.state,
  published_version: r.published_version,
  pending_version: r.pending_version,
  publish_at: r.publish_at,
  created_at: r.created_at,
  updated_at: r.updated_at,
  ...(r.kind==='forms' && typeof r.response_count==='number' ? { response_count:r.response_count, can_delete:r.can_delete===true } : {}),
  ...(publicKinds.includes(r.kind)
    ? { public_path: pathFor(r.kind, r.data.slug, r.data.kind) }
    : {}),
});
export async function getDoc(
  db: Query,
  kind: string,
  id: string,
  lock = false,
) {
  const r = await one<any>(
    db,
    "select * from documents where kind=$1 and id=$2" +
      (lock ? " for update" : ""),
    [checkKind(kind), uuid(id)],
  );
  if (!r) fail(404, "Record not found");
  return r!;
}
async function checkRefs(db: Query, kind: string, d: any) {
  if (["leads", "deals"].includes(kind))
    await getDoc(db, "contacts", d.contact_id);
}
export async function createDoc(
  db: Query,
  kind: string,
  input: unknown,
  actor: string,
) {
  const d = docData(checkKind(kind), input);
  if(kind==="content"&&d.form_slug){await db.query("select singleton from calendar_lock where singleton for update");if(!await one(db,"select 1 from documents where kind='forms' and slug=$1",[d.form_slug]))fail(409,"Choose an existing form for the website link.");}
  await checkRefs(db, kind, d);
  const r = await one<any>(
    db,
    "insert into documents(kind,slug,data) values($1,$2,$3) on conflict do nothing returning *",
    [kind, d.slug ?? null, json(d)],
  );
  if (!r) fail(409, "A record with that slug or email already exists.");
  await audit(db, actor, "create", kind, r!.id);
  return ownerDoc(r);
}
export async function updateDoc(
  db: Database,
  kind: string,
  id: string,
  input: unknown,
  actor: string,
) {
  const b = obj(input);
  return db.transaction(async (tx) => {
    if(kind==="content"||kind==="forms")await tx.query("select singleton from calendar_lock where singleton for update");
    const old = await getDoc(tx, kind, id, true);
    if (uuid(b.revision) !== old.revision)
      fail(409, "Record changed. Refresh before editing.");
    if(kind==="forms"&&old.state==="archived")fail(409,"Restore the archived form into a draft before editing.");
    const patch = b.patch === undefined ? b : obj(b.patch),
      d = docData(kind, { ...old.data, ...patch });
    if(kind==="content"&&d.form_slug&&!await one(tx,"select 1 from documents where kind='forms' and slug=$1",[d.form_slug]))fail(409,"Choose an existing form for the website link.");
    if(kind==="forms"&&old.slug!==d.slug&&(await formReferenced(tx,old,true)||await one(tx,"select 1 from publication_versions where document_id=$1",[id])))fail(409,"A referenced or previously published form slug cannot change.");
    await checkRefs(tx, kind, d);
    if (old.published_version && old.slug !== d.slug)
      fail(
        409,
        "A published slug cannot change. Create a new draft or unpublish first.",
      );
    const r = await one<any>(
      tx,
      "update documents set slug=$3,data=$4,revision=gen_random_uuid(),state='draft',pending_version=null,publish_at=null,updated_at=now() where id=$1 and revision=$2 returning *",
      [id, old.revision, d.slug ?? null, json(d)],
    );
    if (!r) fail(409, "Record changed.");
    await audit(tx, actor, "update", kind, id, {
      previous_revision: old.revision, schedule_cancelled: old.pending_version!==null,
    });
    return ownerDoc(r);
  });
}
function snapshot(r: any) {
  const d = docData(r.kind, r.data);
  return r.kind === "events" ? { ...d, occurrences: occurrences(r.id, d) } : d;
}
export async function reviewPublication(
  db: Database,
  kind: string,
  id: string,
  input: unknown,
  actor: string,
) {
  checkPublic(kind);
  const b = obj(input);
  return db.transaction(async (tx) => {
    const d = await getDoc(tx, kind, id, true);
    if (uuid(b.revision) !== d.revision) fail(409, "Review the latest draft.");
    if(kind==="forms"&&d.state==="archived")fail(409,"Restore the archived form into a draft before publishing.");
    const snap = snapshot(d);
    const r = await one<any>(
      tx,
      "insert into publication_reviews(document_id,base_revision,snapshot,actor) values($1,$2,$3,$4) returning id,expires_at",
      [id, d.revision, json(snap), actor],
    );
    await audit(tx, actor, "publication_review", kind, id);
    return {
      review_id: r!.id,
      expires_at: r!.expires_at,
      snapshot: snap,
      revision: d.revision,
    };
  });
}
export async function publish(
  db: Database,
  kind: string,
  id: string,
  input: unknown,
  actor: string,
) {
  checkPublic(kind);
  const b = obj(input);
  if (b.confirmed !== true)
    fail(400, "Explicit publication confirmation required.");
  const token = uuid(b.review_id);
  const schedule = b.scheduled_at ? time(b.scheduled_at) : null;
  if (schedule && Date.parse(schedule) <= Date.now())
    fail(400, "Choose a future publication time.");
  return db.transaction(async (tx) => {
    if (["events","forms","content"].includes(kind))
      await tx.query(
        "select singleton from calendar_lock where singleton for update",
      );
    const d = await getDoc(tx, kind, id, true);
    const r = await one<any>(
      tx,
      "select * from publication_reviews where id=$1 and document_id=$2 and actor=$3 and used_at is null and expires_at>now() for update",
      [token, id, actor],
    );
    if (!r || r.base_revision !== d.revision)
      fail(409, "Review expired or draft changed.");
    if(kind==="content"&&r!.snapshot.form_slug&&!await one(tx,"select 1 from documents where kind='forms' and slug=$1 and published_version is not null",[r!.snapshot.form_slug]))fail(409,"Publish the linked form before publishing this website content.");
    if (kind === "events") {
      const existing = await rows<any>(
        tx,
        "select occurrence_id,count(*)::int n from registrations where event_id=$1 and status<>'cancelled' group by occurrence_id",
        [id],
      );
      for (const a of existing)
        if (
          !r!.snapshot.occurrences?.some(
            (o: any) => o.id === a.occurrence_id,
          ) ||
          (r!.snapshot.capacity != null && a.n > r!.snapshot.capacity)
        )
          fail(
            409,
            "Keep registered dates and capacity or create a new series.",
          );
      for (const occurrence of r!.snapshot.occurrences ?? [])
        if (await busy(tx, occurrence.start_at, occurrence.end_at, id, false))
          fail(
            409,
            "An occurrence conflicts with an existing booking. Review the calendar before publishing.",
          );
    }
    const v = await one<any>(
      tx,
      "insert into publication_versions(document_id,source_revision,snapshot) values($1,$2,$3) returning id",
      [id, d.revision, json(r!.snapshot)],
    );
    const changed = await one<any>(
      tx,
      "update documents set state=$2,published_version=case when $3::timestamptz is null then $4::uuid else published_version end,pending_version=case when $3::timestamptz is null then null else $4::uuid end,publish_at=$3,revision=gen_random_uuid(),updated_at=now() where id=$1 returning *",
      [id, schedule ? "scheduled" : "published", schedule, v!.id],
    );
    await tx.query("update publication_reviews set used_at=now() where id=$1", [
      token,
    ]);
    await audit(
      tx,
      actor,
      schedule ? "schedule_publication" : "publish",
      kind,
      id,
      { version: v!.id, scheduled_at: schedule },
    );
    return ownerDoc(changed);
  });
}
export async function unpublish(
  db: Database,
  kind: string,
  id: string,
  input: unknown,
  actor: string,
) {
  checkPublic(kind);
  const b = obj(input);
  if (b.confirmed !== true) fail(400, "Confirm unpublishing.");
  return db.transaction(async (tx) => {
    if(kind==="forms")await tx.query("select singleton from calendar_lock where singleton for update");
    const d = await getDoc(tx, kind, id, true);
    if (uuid(b.revision) !== d.revision) fail(409, "Record changed.");
    if(kind==="forms"&&await formReferenced(tx,d,false))fail(409,"This form is linked by published or scheduled website content. Review and publish a replacement before archiving.");
    const r = await one<any>(
      tx,
      "update documents set state='archived',published_version=null,pending_version=null,publish_at=null,revision=gen_random_uuid(),updated_at=now() where id=$1 returning *",
      [id],
    );
    await audit(tx, actor, "unpublish", kind, id, {
      previous_version: d.published_version,
    });
    return ownerDoc(r);
  });
}
// Only business-owned preview records can be changed through the authenticated owner API.
export async function formReferenced(db:Query,d:any,includeDrafts:boolean){
 return !!await one(db,`select 1 from documents x where x.kind='content' and x.id<>$1 and (
 ($3::boolean and x.data->>'form_slug'=$2) or exists(select 1 from publication_versions v where v.document_id=x.id and (v.id=x.published_version or v.id=x.pending_version) and v.snapshot->>'form_slug'=$2)) limit 1`,[d.id,d.slug,includeDrafts]);
}
export async function formLifecycle(db:Query,d:any){
 const r=await one<any>(db,`select (select count(*)::int from submissions where form_id=$1) response_count,
 (exists(select 1 from publication_versions where document_id=$1) or exists(select 1 from intake_requests where resource_id=$1)
 or exists(select 1 from intake_files where form_id=$1) or exists(select 1 from source_ids where record_id=$1) or exists(select 1 from publication_reviews where document_id=$1 and used_at is not null)) dependent`,[d.id]);
 return {response_count:Number(r?.response_count??0),can_delete:d.state==='draft'&&!d.published_version&&!d.pending_version&&r?.response_count===0&&r?.dependent===false&&!(await formReferenced(db,d,true))};
}
export async function restoreForm(db:Database,id:string,input:unknown,actor:string){
 const b=obj(input);if(b.confirmed!==true)fail(400,"Confirm restoring this form to a private draft.");
 return db.transaction(async tx=>{
  const d=await getDoc(tx,'forms',id,true);if(uuid(b.revision)!==d.revision||d.state!=='archived')fail(409,"Only the current archived form can be restored.");
  const r=await one<any>(tx,"update documents set state='draft',published_version=null,pending_version=null,publish_at=null,revision=gen_random_uuid(),updated_at=now() where id=$1 and revision=$2 returning *",[id,d.revision]);
  await audit(tx,actor,"restore_draft","forms",id);return ownerDoc(r);
 });
}
export async function deleteEmptyForm(db:Database,id:string,input:unknown,actor:string){
 const b=obj(input);if(b.confirmed!==true||b.confirmation!=='DELETE')fail(400,"Type DELETE and confirm permanently deleting the empty draft.");
 return db.transaction(async tx=>{
  await tx.query("select singleton from calendar_lock where singleton for update");
  const d=await getDoc(tx,'forms',id,true);
  if(uuid(b.revision)!==d.revision)fail(409,"Record changed. Refresh before deleting.");
  const check=await formLifecycle(tx,d);if(!check.can_delete)fail(409,"Only an empty, unused, never-published draft can be permanently deleted. Archive this form instead.");
  const r=await one<any>(tx,"delete from documents where id=$1 and revision=$2 and kind='forms' and state='draft' returning id",[id,d.revision]);if(!r)fail(409,"Record changed.");
  await audit(tx,actor,"delete_empty_draft","forms",id,{title:d.data.title});return {id,deleted:true};
 });
}
/** Scheduled content is visible only from its exact previously approved version.
 * Opportunistic activation on relevant reads; owner cron can call activateDue.
 * No external posting, outbound messages, or payment action. */
export async function activateDue(db: Query) {
  await db.query(
    "select singleton from calendar_lock where singleton for update",
  );
  const changed = await rows<any>(
    db,
    "update documents set published_version=pending_version,pending_version=null,publish_at=null,state='published',revision=gen_random_uuid(),updated_at=now() where state='scheduled' and publish_at<=now() and pending_version is not null returning id,kind,published_version",
  );
  for (const r of changed)
    await audit(db, "scheduler", "publish_due", r.kind, r.id, {
      version: r.published_version,
    });
  return changed.length;
}
export async function getPublished(
  db: Query,
  kind: string,
  s: string,
  lock = false,
) {
  const r = await one<any>(
    db,
    "select d.id,d.kind,d.published_version,v.snapshot from documents d join publication_versions v on v.id=d.published_version and v.document_id=d.id where d.kind=$1 and d.slug=$2" +
      (lock ? " for update of d" : ""),
    [checkPublic(kind), slug(s)],
  );
  if (!r) fail(404, "Published item not found");
  return r!;
}
export async function publicDoc(db: Query, r: any) {
  const d = r.snapshot;
  const out = {
    ...d,
    version: r.published_version,
    public_path: pathFor(r.kind, d.slug, d.kind),
  };
  if (r.kind === "booking-types") {
    delete out.availability;
    return out;
  }
  if (r.kind === "products") {
    const remaining = await remainingStock(db, r.id, d);
    const available = !!d.available && (remaining === null || remaining > 0);
    return {
      ...out,
      available,
      remaining_quantity: remaining,
      checkout_mode: available ? "test_only" : "disabled",
    };
  }
  if (r.kind === "events") {
    delete out.private_link;
    const counts = await rows<any>(
      db,
      "select occurrence_id,count(*)::int as n from registrations where event_id=$1 and status<>'cancelled' group by occurrence_id",
      [r.id],
    );
    return {
      ...out,
      occurrences: (d.occurrences ?? []).map((o: any) => {
        const n = counts.find((x) => x.occurrence_id === o.id)?.n ?? 0;
        const remaining =
          d.capacity == null ? null : Math.max(0, d.capacity - n);
        return {
          ...o,
          registration_open:
            !!d.registration_open &&
            Date.parse(o.start_at) > Date.now() &&
            (remaining === null || remaining > 0),
          capacity_remaining: remaining,
        };
      }),
    };
  }
  return out;
}
export async function listPublished(
  db: Database,
  kind: string,
  filter?: string,
) {
  checkPublic(kind);
  await db.transaction(activateDue);
  const list = await rows<any>(
    db,
    "select d.id,d.kind,d.published_version,v.snapshot from documents d join publication_versions v on v.id=d.published_version and v.document_id=d.id where d.kind=$1 order by d.updated_at desc limit 200",
    [kind],
  );
  const result = await Promise.all(
    list
      .filter((r) => kind !== "forms" || !r.snapshot.unlisted)
      .map((r) => publicDoc(db, r)),
  );
  return filter && kind === "content"
    ? result.filter((r) => r.kind === filter)
    : result;
}
async function syntheticContact(db: Query, input: unknown) {
  const d = contact(input);
  let r = await one<any>(
    db,
    "insert into documents(kind,data) values('contacts',$1) on conflict do nothing returning *",
    [json(d)],
  );
  if (!r)
    r = await one<any>(
      db,
      "select * from documents where kind='contacts' and lower(data->>'email')=$1",
      [d.email],
    );
  if (!r) fail(409, "Could not save contact");
  return r!;
}
async function intakeLead(db: Query, c: any, title: string, source: string) {
  // Serialize repeat visits from a contact without changing previous enquiries or deal stages.
  await db.query("select id from documents where id=$1 for update", [c.id]);
  const active = await one(
    db,
    "select id from documents where kind='leads' and data->>'contact_id'=$1 and data->>'status' in ('new','contacted','qualified') limit 1",
    [c.id],
  );
  if (active) return active;
  return createDoc(
    db,
    "leads",
    { contact_id: c.id, title, source, status: "new" },
    "public_preview",
  );
}
async function consentEvent(
  db: Query,
  c: string,
  kind: string,
  id: string,
  b: any,
) {
  const marketing = b?.marketing === true;
  await db.query(
    "insert into consent_events(contact_id,purpose,granted,evidence,source_kind,source_id) values($1,$2,$3,$4,$5,$6) on conflict do nothing",
    [
      c,
      "marketing",
      marketing,
      marketing
        ? "Explicit preview checkbox selected"
        : "No explicit marketing opt-in",
      kind,
      id,
    ],
  );
}
async function idempotent(
  db: Query,
  kind: string,
  id: string,
  b: any,
  fn: () => Promise<any>,
) {
  const key = idem(b.idempotency_key),
    copy = { ...b };
  delete copy.idempotency_key;
  const hash = digest(copy);
  const claimed = await one(
    db,
    "insert into intake_requests(kind,resource_id,idempotency_key,request_hash) values($1,$2,$3,$4) on conflict do nothing returning idempotency_key",
    [kind, id, key, hash],
  );
  if (!claimed) {
    const prev = await one<any>(
      db,
      "select request_hash,response from intake_requests where kind=$1 and resource_id=$2 and idempotency_key=$3",
      [kind, id, key],
    );
    if (!prev || prev.request_hash !== hash)
      fail(
        409,
        "This request ID belongs to different details. Start a new reviewed request.",
      );
    if (!prev.response) fail(409, "Previous request outcome not confirmed.");
    return { ...prev.response, duplicate: true };
  }
  const response = await fn();
  await db.query(
    "update intake_requests set response=$4 where kind=$1 and resource_id=$2 and idempotency_key=$3",
    [kind, id, key, json(response)],
  );
  return { ...response, duplicate: false };
}
export async function submitForm(db: Database, s: string, input: unknown) {
  const b = obj(input);
  await db.transaction(activateDue);
  return db.transaction(async (tx) => {
    const r = await getPublished(tx, "forms", s, true);
    return idempotent(tx, "form", r.id, b, async () => {
      if (uuid(b.version) !== r.published_version)
        fail(409, "The form changed. Reload and review the latest questions.");
      const specs=r.snapshot.fields??[];
      const contactInput=contact(b.contact);
      const mapped=specs.filter((f:any)=>f.contact_key);
      const rawAnswers=obj(b.answers??{});
      const qspec=specs.filter((f:any)=>f.type!=="file"&&!f.contact_key);
      const answers=validateAnswers(qspec,rawAnswers);
      for(const f of mapped){
        const val=(contactInput as any)[f.contact_key];
        Object.assign(answers,validateAnswers([f],{[f.id]:val}));
      }
      // Hidden source metadata can identify the selected service; never trust arbitrary text.
      const allowedSources=["strategy-advisory","analysis-research","business-development","operations-systems","acceleration"];
      const source=allowedSources.includes(b.service_source) ? "Website form: "+b.service_source : "Website form";
      const c=await syntheticContact(tx,contactInput);
      const saved=await one<any>(tx,
        "insert into submissions(reference,form_id,form_version,contact_id,answers,source) values($1,$2,$3,$4,$5,$6) returning id,reference",
        [ref("AA-SUB"),r.id,r.published_version,c.id,json(answers),source]);
      await attachUpload(tx,r,b,saved!.id);
      await consentEvent(tx,c.id,"form",saved!.id,b.consent);
      const lead=await intakeLead(tx,c,r.snapshot.title,source);
      if(lead?.id)await tx.query("update submissions set lead_id=$2 where id=$1",[saved!.id,lead.id]);
      await audit(tx,"public_preview","submission","forms",r.id,{submission_id:saved!.id});
      return { ...saved, status: "received" };
    });
  });
}
export async function registerEvent(db: Database, s: string, input: unknown) {
  const b = obj(input);
  await db.transaction(activateDue);
  return db.transaction(async (tx) => {
    const r = await getPublished(tx, "events", s, true);
    return idempotent(tx, "event", r.id, b, async () => {
      if (uuid(b.version) !== r.published_version)
        fail(409, "Event changed. Reload.");
      const occurrence = (r.snapshot.occurrences ?? []).find(
        (x: any) => x.id === uuid(b.occurrence_id),
      );
      if (
        !occurrence ||
        !r.snapshot.registration_open ||
        Date.parse(occurrence.start_at) <= Date.now()
      )
        fail(409, "Registration is closed or unavailable.");
      const answers = validateAnswers(
        r.snapshot.registration_fields ?? [],
        b.answers ?? {},
      );
      const c = await syntheticContact(tx, b.contact);
      const prior = await one<any>(
        tx,
        "select id,reference,status from registrations where event_id=$1 and occurrence_id=$2 and contact_id=$3",
        [r.id, occurrence.id, c.id],
      );
      if (prior) {
        if (prior.status === "cancelled")
          fail(409, "A cancelled registration requires owner review.");
        return { ...prior, status: "registered", existing_registration: true };
      }
      const n = await one<any>(
        tx,
        "select count(*)::int n from registrations where event_id=$1 and occurrence_id=$2 and status<>'cancelled'",
        [r.id, occurrence.id],
      );
      if (r.snapshot.capacity != null && n!.n >= r.snapshot.capacity)
        fail(409, "This occurrence is full.");
      const saved = await one<any>(
        tx,
        "insert into registrations(reference,event_id,event_version,occurrence_id,contact_id,answers) values($1,$2,$3,$4,$5,$6) returning id,reference,status",
        [
          ref("AA-REG"),
          r.id,
          r.published_version,
          occurrence.id,
          c.id,
          json(answers),
        ],
      );
      await consentEvent(tx, c.id, "registration", saved!.id, b.consent);
      await intakeLead(tx, c, r.snapshot.title, "Event registration");
      await audit(tx, "public_preview", "registration", "events", r.id, {
        registration_id: saved!.id,
      });
      return saved;
    });
  });
}
async function occupied(
  db: Query,
  start: string,
  end: string,
  includeEvents = true,
) {
  const booked = await rows<any>(
    db,
    "select start_at,end_at from bookings where start_at<$2 and end_at>$1 and (status='confirmed' or (status='requested' and hold_until>now()))",
    [start, end],
  );
  if (!includeEvents) return booked;
  const events = await rows<any>(
    db,
    "select (o->>'start_at')::timestamptz as start_at,(o->>'end_at')::timestamptz as end_at from documents d join publication_versions v on (v.id=d.published_version or v.id=d.pending_version) and v.document_id=d.id cross join lateral jsonb_array_elements(coalesce(v.snapshot->'occurrences','[]')) o where d.kind='events' and (o->>'start_at')::timestamptz<$2::timestamptz and (o->>'end_at')::timestamptz>$1::timestamptz",
    [start, end],
  );
  return [...booked, ...events];
}
async function busy(
  db: Query,
  start: string,
  end: string,
  _eventId?: string,
  includeEvents = true,
) {
  return (await occupied(db, start, end, includeEvents)).length > 0;
}
export async function slots(db: Database, s: string, date: string) {
  await db.transaction(activateDue);
  const r = await getPublished(db, "booking-types", s);
  const all = availableSlots(r.snapshot, dateOnly(date));
  if (!all.length) return [];
  const busyRows = await occupied(db, all[0].start_at, all.at(-1)!.end_at);
  return all.filter(
    (slot) =>
      !busyRows.some(
        (x) =>
          Date.parse(x.start_at) < Date.parse(slot.end_at) &&
          Date.parse(x.end_at) > Date.parse(slot.start_at),
      ),
  );
}
export async function book(db: Database, s: string, input: unknown) {
  const b = obj(input);
  await db.transaction(activateDue);
  return db.transaction(async (tx) => {
    // Global calendar lock conflicts across booking types, not merely same type.
    await tx.query(
      "select singleton from calendar_lock where singleton for update",
    );
    const r = await getPublished(tx, "booking-types", s, true);
    return idempotent(tx, "booking", r.id, b, async () => {
      if (uuid(b.version) !== r.published_version)
        fail(409, "Booking options changed. Reload.");
      const start = time(b.start_at),
        date = localDateFor(start, r.snapshot.timezone),
        slot = availableSlots(r.snapshot, date).find(
          (x) => x.start_at === start,
        );
      if (!slot) fail(409, "That appointment is no longer available.");
      if (await busy(tx, slot.start_at, slot.end_at))
        fail(409, "That appointment was just reserved. Choose another time.");
      const c = await syntheticContact(tx, b.contact),
        note = str(b.note, 2000);
      const saved = await one<any>(
        tx,
        "insert into bookings(reference,booking_type_id,booking_type_version,contact_id,start_at,end_at,timezone,note,hold_until) values($1,$2,$3,$4,$5,$6,$7,$8,now()+interval '30 minutes') returning id,reference,status,start_at,end_at,hold_until",
        [
          ref("AA-BKG"),
          r.id,
          r.published_version,
          c.id,
          slot.start_at,
          slot.end_at,
          slot.timezone,
          note,
        ],
      );
      await consentEvent(tx, c.id, "booking", saved!.id, b.consent);
      await intakeLead(tx, c, r.snapshot.title, "Booking request");
      await audit(
        tx,
        "public_preview",
        "booking_request",
        "booking-types",
        r.id,
        { booking_id: saved!.id },
      );
      return saved;
    });
  });
}
async function remainingStock(db: Query, id: string, data: any) {
  if (data.kind !== "physical" || data.stock_quantity == null) return null;
  const n = await one<any>(
    db,
    "select coalesce(sum(quantity),0)::int n from orders where product_id=$1 and (status='paid_test' or (status='pending_test' and created_at>now()-interval '30 minutes'))",
    [id],
  );
  return Math.max(0, data.stock_quantity - (n?.n ?? 0));
}
export async function order(db: Database, s: string, input: unknown) {
  const b = obj(input);
  await db.transaction(activateDue);
  return db.transaction(async (tx) => {
    const r = await getPublished(tx, "products", s, true);
    return idempotent(tx, "order", r.id, b, async () => {
      if (uuid(b.version) !== r.published_version)
        fail(409, "Product changed. Reload.");
      if (!r.snapshot.available) fail(409, "Product unavailable.");
      const qty = integer(b.quantity, 1, 50),
        remaining = await remainingStock(tx, r.id, r.snapshot);
      if (remaining !== null && qty > remaining)
        fail(409, "Only " + remaining + " units remain. Review quantity.");
      const delivery: any = { method: "pickup", fee_minor: 0 };
      if (
        b.delivery &&
        r.snapshot.kind === "physical" &&
        obj(b.delivery).method === "delivery"
      ) {
        delivery.method = "delivery";
        delivery.address = str(b.delivery.address, 500, true);
        delivery.fee_minor = r.snapshot.delivery_minor ?? 0;
      }
      const amount = r.snapshot.price_minor * qty + delivery.fee_minor;
      if (!Number.isSafeInteger(amount)) fail(400, "Invalid amount.");
      const c = await syntheticContact(tx, b.contact);
      const saved = await one<any>(
        tx,
        "insert into orders(reference,product_id,product_version,contact_id,quantity,amount_minor,currency,delivery) values($1,$2,$3,$4,$5,$6,$7,$8) returning id,reference,status,amount_minor,currency",
        [
          ref("AA-ORD"),
          r.id,
          r.published_version,
          c.id,
          qty,
          amount,
          r.snapshot.currency,
          json(delivery),
        ],
      );
      await consentEvent(tx, c.id, "order", saved!.id, b.consent);
      await intakeLead(tx, c, r.snapshot.title, "Product order");
      await audit(tx, "public_preview", "order_created", "products", r.id, {
        order_id: saved!.id,
      });
      return {
        ...saved,
        amount_minor: Number(saved!.amount_minor),
        checkout_mode: "test_only",
        live_payment: false,
      };
    });
  });
}
export const ownerTables = [
  "bookings",
  "registrations",
  "submissions",
  "orders",
];
export async function listOwnerTable(db: Query, kind: string) {
  if (!ownerTables.includes(kind)) fail(404, "Unknown resource");
  const version = (
    {
      orders: "product_version",
      registrations: "event_version",
      bookings: "booking_type_version",
      submissions: "form_version",
    } as Record<string, string>
  )[kind];
  const records = await rows<any>(
    db,
    "select v.snapshot,r.*,jsonb_build_object('name',c.data->>'name','email',c.data->>'email','phone',c.data->>'phone') as contact " + (kind==="submissions"?",(select jsonb_build_object('id',f.id,'name',f.name,'size_bytes',f.size_bytes,'sha256',f.sha256,'chunks',ceil(f.size_bytes::numeric/1048576)::int) from intake_files f where f.submission_id=r.id and f.sha256 is not null) attachment ":" ")+"from " +
      kind +
      " r join documents c on c.id=r.contact_id join publication_versions v on v.id=r." +
      version +
      " order by r.created_at desc limit 500",
  );
  return records.map(({ snapshot, ...r }) => ({
    ...r,
    title: snapshot.title,
    questions: snapshot.registration_fields || snapshot.fields,
    occurrence: snapshot.occurrences?.find(
      (o: any) => o.id === r.occurrence_id,
    ),
    ...(kind === "orders"
      ? { amount_minor: Number(r.amount_minor), checkout_mode: "test_only" }
      : {}),
    ...(kind === "bookings" &&
    r.status === "requested" &&
    Date.parse(r.hold_until) <= Date.now()
      ? { status: "expired" }
      : {}),
  }));
}
export async function transition(
  db: Database,
  kind: string,
  id: string,
  b0: unknown,
  actor: string,
) {
  const b = obj(b0);
  if (!["bookings", "registrations", "orders"].includes(kind))
    fail(404, "Unknown editable resource");
  return db.transaction(async (tx) => {
    if (kind === "bookings")
      await tx.query(
        "select singleton from calendar_lock where singleton for update",
      );
    const r = await one<any>(
      tx,
      "select * from " + kind + " where id=$1 for update",
      [uuid(id)],
    );
    if (!r) fail(404, "Record not found");
    if (uuid(b.revision) !== r!.revision) fail(409, "Record changed.");
    if (kind === "orders" && b.fulfilment) {
      if (r!.status !== "paid_test")
        fail(409, "Only paid test orders can be prepared.");
      const info = obj(b.fulfilment),
        stage = str(info.stage, 40, true);
      if (!["Preparing", "Dispatched", "Delivered"].includes(stage))
        fail(400, "Invalid delivery stage.");
      const changed = await one(
        tx,
        "update orders set fulfilment=$2,revision=gen_random_uuid(),updated_at=now() where id=$1 returning *",
        [id, json({ stage, tracking: str(info.tracking, 120) })],
      );
      await audit(tx, actor, "test_delivery_update", kind, id, { stage });
      return changed;
    }
    const status = str(b.status, 30, true);
    const transitions: Record<string, Record<string, string[]>> = {
      bookings: {
        requested: ["confirmed", "cancelled"],
        confirmed: ["cancelled"],
      },
      registrations: { registered: ["attended", "no_show", "cancelled"] },
      orders: { pending_test: ["cancelled"] },
    };
    if (!transitions[kind][r!.status]?.includes(status))
      fail(409, "This status change is not permitted.");
    if (
      kind === "bookings" &&
      status === "confirmed" &&
      (Date.parse(r!.hold_until) <= Date.now() ||
        Date.parse(r!.start_at) <= Date.now())
    )
      fail(409, "The booking hold expired. Ask for a new booking.");
    const changed = await one<any>(
      tx,
      "update " +
        kind +
        " set status=$2,revision=gen_random_uuid(),updated_at=now() where id=$1 returning *",
      [id, status],
    );
    await audit(tx, actor, "status_change", kind, id, {
      from: r!.status,
      to: status,
    });
    return changed;
  });
}
