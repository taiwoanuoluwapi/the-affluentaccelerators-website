# AffluentAccelerators shared preview API v1

Same-origin public website /api/v1; OS cross-origin exact allowlist. Owner requires verified branch Neon Auth Bearer access token. All errors {error,code}. No external messages, payments, Google sync, or production mode.

## Public
GET /public/preview-status -> {preview:true,synthetic_only:true,live_payments:false,external_sends:false,checkout_mode:"test_only"|"disabled"}; 503 unless exact preview DB marker and deployment configured.
GET /public/{content,events,forms,products,booking-types} -> {items}; GET /public/:kind/:slug -> {item}. content?kind=programme optional. Exact published snapshots only. Each has version UUID and public_path.
- Form {slug,title,description,version,fields:[{id,label,type,required,options?}]}. Types text/email/phone/textarea/select/checkbox/number. POST /public/forms/:slug/submissions {version,answers,contact:{name,email,phone?},consent:{marketing:boolean},idempotency_key} -> {id,reference,status:"received",duplicate}.
- Event {slug,title,description,version,start_at,end_at,timezone,venue,category,registration_open,capacity,recurrence,registration_fields,occurrences:[{id,start_at,end_at,registration_open,capacity_remaining}]}. POST /public/events/:slug/register {version,occurrence_id,answers?,contact,consent,idempotency_key} -> {id,reference,status:"registered",duplicate,existing_registration?}. Closed/past/full/stale reject 409; same contact/event/occurrence cannot duplicate.
- GET /public/booking-types/:slug/slots?date=YYYY-MM-DD -> {items:[{start_at,end_at,timezone}]}. POST /public/booking-types/:slug/book {version,start_at,contact,note?,consent?,idempotency_key} -> {id,reference,status:"requested",start_at,end_at,hold_until,duplicate}. 30-minute local hold, cross-type calendar lock; no Google Calendar or external notifications.
- Product {slug,title,description,version,price_minor,currency:"NGN",kind,available,stock_quantity,remaining_quantity,hero_image,checkout_mode}. POST /public/products/:slug/orders {version,quantity,contact,consent?,idempotency_key} -> {id,reference,status:"pending_test",amount_minor,currency,checkout_mode:"test_only",live_payment:false,duplicate}. Amount server-calculated; no checkout URL.
- Synthetic contacts example.com/.org/.net/.test, optional reserved fictional +12025550100-0199. No CV upload or real details. Stable idempotency key 8–100 alphanumeric/_/-, changed reuse 409. Durable global/per-network write limit.
- public_path routes events /events?slug=, forms /survey?slug=, product /product?slug=, booking /booking?slug=, programmes /program?slug=, general content /#slug.

## Owner
GET /owner/me, /owner/dashboard {counts,recent,preview:true}, /owner/calendar {items:[{id,type,title,start_at,end_at,status}]}, /owner/integrations {items:[{name,status,mode,configured}]}, /owner/audit, /owner/consents.
GET /owner/:kind -> {items}; GET /owner/:kind/:id -> {item}.
Mutable documents: content, events, forms, products, booking-types, contacts, leads, deals. POST /owner/:kind -> {item}; PATCH /owner/:kind/:id {revision,...fields} or {revision,patch:{...}} -> {item}. Includes id,resource,revision,state,published_version,pending_version,publish_at,created_at,updated_at and public_path if relevant.
- content {kind:"page"|"article"|"announcement"|"programme",slug,title,description,body,hero_image?,form_slug?,link_slug?}.
- events {slug,title,description,start_at,end_at,timezone,venue?,category?,recurrence?:{frequency:"weekly"|"monthly",interval,count},registration_open,capacity?,registration_fields?:Field[],hero_image?}.
- forms {slug,title,description,fields:Field[]}.
- products {slug,title,description,price_minor,currency:"NGN",kind:"physical"|"digital"|"service",available,stock_quantity?,hero_image?}.
- booking-types {slug,title,description,duration_minutes,timezone,availability:[{weekday:0..6,start:"HH:MM",end:"HH:MM"}]}.
- contacts {name,email,phone?,company?,notes?}.
- leads {contact_id,title,source,status:"new"|"contacted"|"qualified"|"converted"|"closed",stage?,notes?}.
- deals {contact_id,title,stage,value_minor,currency:"NGN",notes?}.
Publication: POST /owner/:kind/:id/review {revision} -> {review_id,expires_at,snapshot,revision}. POST /owner/:kind/:id/publish {review_id,confirmed:true,scheduled_at?} -> {item}; stale/expired 409. Unpublish POST /owner/:kind/:id/unpublish {revision,confirmed:true}. Editing preserves previous published version until new approval and clears pending schedule. Due schedule activated on reads or POST /owner/publications/activate-due.
GET /owner/{registrations,submissions,bookings,orders} -> {items}; each includes contact{name,email,phone}. Submissions read-only. PATCH registration registered→attended/no_show/cancelled; booking requested→confirmed/cancelled (hold must be fresh), confirmed→cancelled; order pending_test→cancelled. PATCH {revision,status} -> {item}.
POST /owner/orders/:id/test-payment {revision,confirmed:true} -> {item}, local simulator only. paid_test is not real payment/fulfillment. Secret absent rejects. POST /owner/orders/:id/test-refund {revision,confirmed:true} -> refunded_test; physical stock reserved by pending_test and paid_test, released on cancelled/refunded_test.
GET /owner/imports; POST /owner/imports/dry-run {source,rows:[{kind,legacy_id,data}]} -> {batch_id,review_token,expires_at,counts,issues}; commit POST /owner/imports/:batch_id/commit {review_token,confirmed:true}. Synthetic document kinds only. Lead/deal may use data.contact_legacy_id for same-source contact. Stable source ID dedup; changed/unresolved rows reject. Historical submissions/registrations require separate mapping, no sheet access.
