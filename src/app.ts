import { beginUpload,uploadChunk,ownerFileChunk } from "./intakeFiles.js";
import { quota, report } from "./intelligence.js";
import { gateway, type Gateway } from "./gateway.js";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { Database, one, rows } from "./db.js";
import { Identity, VerifyOwner } from "./auth.js";
import {
  ApiError,
  fail,
  digest,
  docKinds,
  publicKinds,
  obj,
  uuid,
} from "./validate.js";
import {
  activateDue,
  audit,
  book,
  createDoc,
  formLifecycle,
  restoreForm,
  deleteEmptyForm,
  getDoc,
  getPublished,
  listOwnerTable,
  listPublished,
  order,
  ownerDoc,
  ownerTables,
  publicDoc,
  publish,
  registerEvent,
  reviewPublication,
  slots,
  submitForm,
  transition,
  unpublish,
  updateDoc,
} from "./services.js";
import { commitImport, stageImport } from "./imports.js";
import { payTest, refundTest } from "./payments.js";

type Env = { Variables: { identity: Identity } };
type Options = {
  db: Database;
  verifyOwner: VerifyOwner;
  ai?: Gateway;
  projectId: string;
  origins: string[];
  rateSalt: string;
  paymentTestSecret?: string;
};
const result = (x: any) => ({ item: x });
export function buildApp(options: Options) {
  const { db, verifyOwner } = options,
    app = new Hono<Env>().basePath("/api/v1");
  if (!options.projectId || !options.rateSalt)
    throw new Error("Explicit isolated preview config required");
  app.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    c.header("X-Content-Type-Options", "nosniff");
    c.header("X-Robots-Tag", "noindex,nofollow");
    const origin = c.req.header("Origin");
    // Same-origin requests need no CORS grant. Cross-origin allowlist exact only.
    if (origin) {
      if (
        !options.origins.includes(origin) &&
        origin !== new URL(c.req.url).origin
      )
        return c.json(
          { error: "Origin not allowed", code: "origin_denied" },
          403,
        );
      c.header("Access-Control-Allow-Origin", origin);
      c.header("Vary", "Origin");
      c.header(
        "Access-Control-Allow-Headers",
        "Authorization, Content-Type, Idempotency-Key",
      );
      c.header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
    }
    if (c.req.method === "OPTIONS") return c.body(null, 204);
    // Runtime role only reads marker; no migrate at runtime. Every request fails
    // closed if the exact preview project isn't marked.
    const marker = await one<any>(
      db,
      "select project_id,mode from preview_environment where singleton",
    ).catch(() => null);
    if (marker?.project_id !== options.projectId || marker.mode !== "preview")
      return c.json(
        {
          error: "Isolated preview database is not configured.",
          code: "preview_unavailable",
        },
        503,
      );
    await next();
  });
  app.use("*", (c, next) =>
    bodyLimit({
      maxSize:
        c.req.path === "/api/v1/owner/ai/report" ? 3 * 1024 * 1024 : /\/public\/forms\/[^/]+\/upload-chunk$/.test(c.req.path) ? 1536*1024 : 256 * 1024,
      onError: (c) => c.json({ error: "Request too large" }, 413),
    })(c, next),
  );
  app.use("/owner/*", async (c, next) => {
    const token = c.req
      .header("Authorization")
      ?.match(/^Bearer ([^\s]+)$/i)?.[1];
    if (!token || token.length > 8192)
      return c.json(
        { error: "Owner authentication required", code: "unauthenticated" },
        401,
      );
    const owner = await verifyOwner(token).catch(() => null);
    if (!owner)
      return c.json(
        { error: "Verified owner account required", code: "forbidden" },
        403,
      );
    c.set("identity", owner);
    await next();
  });
  app.use("/public/*", async (c, next) => {
    if (c.req.method === "POST") {
      // Fixed global and per-network limits survive transient serverless instances;
      // raw network addresses never persist. Vercel's forwarded IP is a hint; the
      // independent global cap protects even if a caller can spoof a header.
      const ip = (
        c.req.header("x-vercel-forwarded-for") ??
        c.req.header("x-forwarded-for") ??
        "unknown"
      )
        .split(",")[0]
        .trim()
        .slice(0, 128);
      const key = digest(options.rateSalt + ":" + ip);
      const allowed = await db.transaction(async (tx) => {
        await tx.query(
          "delete from rate_limits where bucket<now()-interval '2 hours'",
        );
        const global = await one<any>(
          tx,
          "insert into rate_limits(key_hash,bucket,count) values('global',date_trunc('hour',now()),1) on conflict(key_hash,bucket) do update set count=rate_limits.count+1 returning count",
        );
        const per = await one<any>(
          tx,
          "insert into rate_limits(key_hash,bucket,count) values($1,date_trunc('minute',now()),1) on conflict(key_hash,bucket) do update set count=rate_limits.count+1 returning count",
          [key],
        );
        return global!.count <= 100 && per!.count <= 15;
      });
      if (!allowed) {
        c.header("Retry-After", "60");
        return c.json(
          {
            error: "Preview write limit reached. Try later.",
            code: "rate_limited",
          },
          429,
        );
      }
    }
    await next();
  });
  const body = async (c: any) => {
    if (
      !c.req.header("Content-Type")?.toLowerCase().includes("application/json")
    )
      fail(415, "Use application/json");
    try {
      return obj(await c.req.json());
    } catch (e) {
      if (e instanceof ApiError) throw e;
      return fail(400, "Invalid JSON body");
    }
  };
  const actor = (c: any) => c.get("identity").sub as string;
  app.get("/public/preview-status", (c) =>
    c.json({
      preview: true,
      synthetic_only: true,
      live_payments: false,
      external_sends: false,
      checkout_mode: options.paymentTestSecret ? "test_only" : "disabled",
    }),
  );
  app.post("/public/order-status", async (c) => {
    const b = await body(c);
    const receipt = await one(
      db,
      "select o.reference,o.status,o.quantity,o.amount_minor::float8 as amount_minor,o.currency,o.created_at,o.fulfilment->>'stage' as stage,v.snapshot->>'title' as title from orders o join publication_versions v on v.id=o.product_version join intake_requests i on i.kind='order' and i.resource_id=o.product_id and i.response->>'reference'=o.reference where o.reference=$1 and i.idempotency_key=$2",
      [b.reference, b.idempotency_key],
    );
    if (!receipt) fail(404, "No matching test receipt.");
    return c.json(result(receipt));
  });
  app.get("/public/:kind", async (c) =>
    c.json({
      items: await listPublished(db, c.req.param("kind"), c.req.query("kind")),
    }),
  );
  app.get("/public/:kind/:slug", async (c) => {
    await db.transaction(activateDue);
    return c.json(
      result(
        await publicDoc(
          db,
          await getPublished(db, c.req.param("kind"), c.req.param("slug")),
        ),
      ),
    );
  });
  app.get("/public/booking-types/:slug/slots", async (c) =>
    c.json({
      items: await slots(db, c.req.param("slug"), c.req.query("date") ?? ""),
    }),
  );
  app.post("/public/forms/:slug/upload",async c=>c.json(await beginUpload(db,c.req.param("slug"),await body(c)),201));
  app.post("/public/forms/:slug/upload-chunk",async c=>c.json(await uploadChunk(db,c.req.param("slug"),await body(c))));
  app.get("/owner/submissions/:id/attachment/:fileId/:index",async c=>{
    const result=await ownerFileChunk(db,c.req.param("id"),c.req.param("fileId"),c.req.param("index"));
    await audit(db,actor(c),"attachment_download","submissions",uuid(c.req.param("id")),{part:result.index});
    return c.json(result);
  });
  app.post("/owner/submissions/:id/reviewed",async c=>{
    const id=uuid(c.req.param("id"));const b=await body(c);if(b.confirmed!==true)fail(400,"Confirm review.");
    const row=await one(db,"update submissions set reviewed_at=coalesce(reviewed_at,now()) where id=$1 returning id,reviewed_at",[id]);if(!row)fail(404,"Submission not found");
    await audit(db,actor(c),"submission_reviewed","submissions",id);return c.json({item:row});
  });
  app.post("/public/forms/:slug/submissions", async (c) =>
    c.json(await submitForm(db, c.req.param("slug"), await body(c)), 201),
  );
  app.post("/public/events/:slug/register", async (c) =>
    c.json(await registerEvent(db, c.req.param("slug"), await body(c)), 201),
  );
  app.post("/public/booking-types/:slug/book", async (c) =>
    c.json(await book(db, c.req.param("slug"), await body(c)), 201),
  );
  app.post("/public/products/:slug/orders", async (c) =>
    c.json(await order(db, c.req.param("slug"), await body(c)), 201),
  );
  app.get("/owner/me", (c) =>
    c.json({ owner: c.get("identity"), preview: true }),
  );
  app.get("/owner/dashboard", async (c) => {
    await db.transaction(activateDue);
    const docs = await rows<any>(
      db,
      "select kind,count(*)::int n from documents group by kind",
    );
    const counts: Record<string, number> = {
      leads: 0,
      contacts: 0,
      deals: 0,
      events: 0,
      forms: 0,
      products: 0,
      registrations: 0,
      bookings: 0,
      orders: 0,
      submissions: 0,
    };
    for (const d of docs) counts[d.kind] = d.n;
    for (const name of ownerTables)
      counts[name] = (await one<any>(
        db,
        "select count(*)::int n from " + name,
      ))!.n;
    counts.leads = (await one<any>(
      db,
      "select count(distinct data->>'contact_id')::int n from documents where kind='leads'",
    ))!.n;
    const recent = await rows(
      db,
      "select id,action,kind,ref_id,created_at from audit_log order by created_at desc limit 12",
    );
    return c.json({ counts, recent, preview: true });
  });
  app.get("/owner/calendar", async (c) => {
    await db.transaction(activateDue);
    const events = await rows<any>(
      db,
      "select d.id,d.data,v.snapshot from documents d left join publication_versions v on v.id=d.published_version where d.kind='events' and d.published_version is not null order by updated_at desc limit 200",
    );
    const out = events.flatMap((e) =>
      (e.snapshot?.occurrences ?? []).map((o: any) => ({
        id: o.id,
        type: "event",
        title: e.snapshot.title,
        start_at: o.start_at,
        end_at: o.end_at,
        status: "published",
      })),
    );
    const bookings = await rows<any>(
      db,
      "select b.id,b.start_at,b.end_at,b.status,b.hold_until,d.data->>'title' as title from bookings b join documents d on d.id=b.booking_type_id order by b.start_at desc limit 500",
    );
    return c.json({
      items: [
        ...out,
        ...bookings.map((b) => ({
          id: b.id,
          type: "booking",
          title: b.title,
          start_at: b.start_at,
          end_at: b.end_at,
          status:
            b.status === "requested" && Date.parse(b.hold_until) <= Date.now()
              ? "expired"
              : b.status,
        })),
      ].sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at)),
    });
  });
  app.get("/owner/integrations", (c) =>
    c.json({
      items: [
        {
          name: "Neon PostgreSQL",
          status: "connected",
          mode: "isolated_preview",
          configured: true,
        },
        {
          name: "Neon Auth",
          status: "owner_verified",
          mode: "preview",
          configured: true,
        },
        {
          name: "Google Sheets",
          status: "not_connected",
          mode: "dry_run_only",
          configured: false,
        },
        {
          name: "Google Calendar",
          status: "not_connected",
          mode: "internal_calendar_only",
          configured: false,
        },
        {
          name: "Paystack",
          status: options.paymentTestSecret ? "test_simulator" : "disabled",
          mode: "test_only_no_live_payment",
          configured: !!options.paymentTestSecret,
        },
        {
          name: "Email and WhatsApp",
          status: "disabled",
          mode: "no_external_sends",
          configured: false,
        },
      ],
    }),
  );
  app.get("/owner/audit", async (c) =>
    c.json({
      items: await rows(
        db,
        "select * from audit_log order by created_at desc limit 500",
      ),
    }),
  );
  app.get("/owner/imports", async (c) =>
    c.json({
      items: await rows(
        db,
        "select id,source,counts,issues,expires_at,committed_at,created_at from import_batches order by created_at desc limit 200",
      ),
    }),
  );
  app.post("/owner/imports/dry-run", async (c) =>
    c.json(await stageImport(db, await body(c), actor(c)), 201),
  );
  app.post("/owner/imports/:id/commit", async (c) =>
    c.json(await commitImport(db, c.req.param("id"), await body(c), actor(c))),
  );
  app.post("/owner/publications/activate-due", async (c) =>
    c.json({ activated: await db.transaction(activateDue) }),
  );
  app.get("/owner/consents", async (c) =>
    c.json({
      items: await rows(
        db,
        "select * from consent_events order by created_at desc limit 500",
      ),
    }),
  );
  app.post("/owner/ai/report", async (c) => {
    const b = await body(c);
    const call = options.ai ?? gateway(c.req.header("x-vercel-oidc-token"));
    await quota(db, c.get("identity").sub, options.rateSalt);
    return c.json(await report(db, call, b));
  });
  app.get("/owner/workspace", async (c) => {
    await db.transaction(activateDue);
    const metrics = await one(
      db,
      `select
 (select count(*)::int from documents where kind='contacts' and created_at>=date_trunc('week',now(),'Africa/Lagos')) contacts,
 (select count(*)::int from documents where kind='contacts' and (data->'reminder'->>'due')::timestamptz < date_trunc('day',now(),'Africa/Lagos')+interval '1 day') due,
 (select count(*)::int from bookings where status='confirmed' and (start_at at time zone 'Africa/Lagos')::date=(now() at time zone 'Africa/Lagos')::date) bookings,
 (select coalesce(sum(o.amount_minor),0)::float8 from orders o where o.status='paid_test' and exists (select 1 from payment_events e where e.order_id=o.id and e.status='success' and e.created_at>=date_trunc('week',now(),'Africa/Lagos'))) paid`,
    );
    const data = await rows<any>(
      db,
      `select d.*,case when d.kind='forms' then (select count(*)::int from submissions s where s.form_id=d.id) end response_count,
case when d.kind='forms' then (d.state='draft' and d.published_version is null and d.pending_version is null
and not exists(select 1 from submissions s where s.form_id=d.id)
and not exists(select 1 from intake_files f where f.form_id=d.id)
and not exists(select 1 from publication_versions v where v.document_id=d.id)
and not exists(select 1 from intake_requests i where i.resource_id=d.id)
and not exists(select 1 from source_ids s where s.record_id=d.id)
and not exists(select 1 from publication_reviews r where r.document_id=d.id and r.used_at is not null)
and not exists(select 1 from documents x where x.kind='content' and (x.data->>'form_slug'=d.slug or exists(select 1 from publication_versions v where v.document_id=x.id and (v.id=x.published_version or v.id=x.pending_version) and v.snapshot->>'form_slug'=d.slug)))) end can_delete
from documents d where d.kind in ('contacts','leads','deals','events','forms','content','products','booking-types') order by d.updated_at desc limit 1500`,
    );
    const [bookings, registrations, submissions, orders, consents] =
      await Promise.all([
        ...ownerTables.map((t) => listOwnerTable(db, t)),
        rows(
          db,
          "select * from consent_events order by created_at desc limit 500",
        ),
      ]);
    return c.json({
      metrics,
      documents: data.map(ownerDoc),
      bookings,
      registrations,
      orders,
      submissions,
      consents,
    });
  });
  app.get("/owner/:kind/:id/history", async (c) => {
    const d = await getDoc(db, c.req.param("kind"), uuid(c.req.param("id")));
    return c.json({
      items: await rows(
        db,
        "select id,created_at,snapshot from publication_versions where document_id=$1 order by created_at desc limit 100",
        [d.id],
      ),
    });
  });
  app.get("/owner/:kind", async (c) => {
    const kind = c.req.param("kind");
    if (ownerTables.includes(kind))
      return c.json({ items: await listOwnerTable(db, kind) });
    if (!docKinds.includes(kind)) fail(404, "Unknown resource");
    await db.transaction(activateDue);
    return c.json({
      items: (
        await rows<any>(
          db,
          "select * from documents where kind=$1 order by updated_at desc limit 500",
          [kind],
        )
      ).map(ownerDoc),
    });
  });
  app.get("/owner/:kind/:id", async (c) => {
    const kind = c.req.param("kind"),
      id = uuid(c.req.param("id"));
    if (ownerTables.includes(kind)) {
      const r = (await listOwnerTable(db, kind)).find((r) => r.id === id);
      if (!r) fail(404, "Record not found");
      return c.json(result(r));
    }
    const d=await getDoc(db,kind,id);return c.json(result(ownerDoc(kind==="forms"?{...d,...await formLifecycle(db,d)}:d)));
  });
  app.post("/owner/:kind", async (c) => {
    const kind = c.req.param("kind"),
      b = await body(c),
      who = actor(c);
    return c.json(
      result(await db.transaction((tx) => createDoc(tx, kind, b, who))),
      201,
    );
  });
  app.patch("/owner/:kind/:id", async (c) => {
    const kind = c.req.param("kind"),
      id = c.req.param("id"),
      b = await body(c);
    return c.json(
      result(
        ownerTables.includes(kind)
          ? await transition(db, kind, id, b, actor(c))
          : await updateDoc(db, kind, id, b, actor(c)),
      ),
    );
  });
  app.post("/owner/forms/:id/restore",async c=>c.json(result(await restoreForm(db,c.req.param("id"),await body(c),actor(c)))));
  app.post("/owner/forms/:id/delete-draft",async c=>c.json(result(await deleteEmptyForm(db,c.req.param("id"),await body(c),actor(c)))));
  app.post("/owner/:kind/:id/review", async (c) =>
    c.json(
      await reviewPublication(
        db,
        c.req.param("kind"),
        c.req.param("id"),
        await body(c),
        actor(c),
      ),
      201,
    ),
  );
  app.post("/owner/:kind/:id/publish", async (c) =>
    c.json(
      result(
        await publish(
          db,
          c.req.param("kind"),
          c.req.param("id"),
          await body(c),
          actor(c),
        ),
      ),
    ),
  );
  app.post("/owner/:kind/:id/unpublish", async (c) =>
    c.json(
      result(
        await unpublish(
          db,
          c.req.param("kind"),
          c.req.param("id"),
          await body(c),
          actor(c),
        ),
      ),
    ),
  );
  app.post("/owner/orders/:id/test-payment", async (c) =>
    c.json(
      result(
        await payTest(
          db,
          c.req.param("id"),
          await body(c),
          actor(c),
          options.paymentTestSecret ?? null,
        ),
      ),
    ),
  );
  app.post("/owner/orders/:id/test-refund", async (c) =>
    c.json(
      result(
        await refundTest(
          db,
          c.req.param("id"),
          await body(c),
          actor(c),
          options.paymentTestSecret ?? null,
        ),
      ),
    ),
  );
  app.notFound((c) => c.json({ error: "Not found", code: "not_found" }, 404));
  app.onError((e, c) => {
    if (e instanceof ApiError)
      return c.json({ error: e.message, code: e.code }, e.status as any);
    if ((e as any).code === "23505")
      return c.json(
        {
          error: "Record already exists. Refresh and review.",
          code: "conflict",
        },
        409,
      );
    // Never log raw customer content, tokens or DB connection details.
    console.error(
      "Preview request failed",
      e?.name ?? "Error",
      (e as any).code ?? "unknown",
    );
    return c.json(
      {
        error: "Unable to complete this preview request.",
        code: "internal_error",
      },
      500,
    );
  });
  return app;
}
