import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { generateKeyPair, SignJWT } from "jose";
import { Database, migrate, one, rows } from "../src/db.js";
import { buildApp } from "../src/app.js";
import { neonOwnerAuth } from "../src/auth.js";
import { seedPreview } from "../src/seed.js";
import { verifySimulatorEvent, simulateEvent } from "../src/payments.js";
import { occurrences, localInstant } from "../src/calendar.js";
let pg: PGlite, db: Database, app: ReturnType<typeof buildApp>;
const owner = "fixture-owner",
  project = "fixture-preview";
const sample = {
  name: "Fictional Client",
  email: "client@example.test",
  phone: "+12025550101",
};
const call = async (
  path: string,
  body?: any,
  method = body === undefined ? "GET" : "POST",
  token = "owner-fixture",
  origin?: string,
) => {
  const r = await app.request("/api/v1" + path, {
    method,
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(origin ? { Origin: origin } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return {
    status: r.status,
    data: (await r.json()) as any,
    headers: r.headers,
  };
};
const ok = (r: any, s = 200) => {
  assert.equal(r.status, s, JSON.stringify(r.data));
  return r.data;
};
const draft = async (kind: string, data: any) =>
  ok(await call("/owner/" + kind, data), 201).item;
const publishDoc = async (kind: string, d: any, scheduled_at?: string) => {
  const r = ok(
    await call("/owner/" + kind + "/" + d.id + "/review", {
      revision: d.revision,
    }),
    201,
  );
  return ok(
    await call("/owner/" + kind + "/" + d.id + "/publish", {
      review_id: r.review_id,
      confirmed: true,
      scheduled_at,
    }),
  ).item;
};
const cleanRate = async () => {
  await db.query("delete from rate_limits");
};
before(async () => {
  pg = new PGlite();
  let tail = Promise.resolve();
  const query = async <T = any>(s: string, p?: unknown[]) =>
    pg.query<T>(s, p as any[]);
  db = {
    query,
    transaction<T>(fn: (tx: any) => Promise<T>) {
      const run = tail.then(async () => {
        await pg.query("begin");
        try {
          const r = await fn({ query });
          await pg.query("commit");
          return r;
        } catch (e) {
          await pg.query("rollback");
          throw e;
        }
      });
      tail = run.then(
        () => {},
        () => {},
      );
      return run;
    },
  };
  await migrate(db, project);
  await migrate(db, project);
  app = buildApp({
    db,
    projectId: project,
    verifyOwner: async (t) =>
      t === "owner-fixture"
        ? { sub: owner, email: "owner@example.test" }
        : null,
    origins: ["https://os-preview.example.test"],
    rateSalt: "synthetic_fixture_rate_salt",
    paymentTestSecret: "local_test_only_fixture_secret",
  });
});
after(async () => {
  await pg?.close();
});
test("preview runtime marker, owner auth and exact CORS", async () => {
  assert.equal(
    (await call("/public/preview-status", undefined, "GET", "")).data
      .synthetic_only,
    true,
  );
  assert.equal(
    (await call("/owner/dashboard", undefined, "GET", "")).status,
    401,
  );
  assert.equal(
    (await call("/owner/dashboard", undefined, "GET", "wrong")).status,
    403,
  );
  assert.equal(
    (
      await call(
        "/owner/dashboard",
        undefined,
        "GET",
        "owner-fixture",
        "https://evil.example.test",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "/owner/dashboard",
        undefined,
        "GET",
        "owner-fixture",
        "https://os-preview.example.test",
      )
    ).headers.get("access-control-allow-origin"),
    "https://os-preview.example.test",
  );
  const bad = buildApp({
    db,
    projectId: "wrong-preview",
    verifyOwner: async () => ({ sub: owner, email: "owner@example.test" }),
    origins: [],
    rateSalt: "fixture",
  });
  assert.equal(
    (await bad.request("/api/v1/public/preview-status")).status,
    503,
  );
});
test("Neon JWT exact issuer, audience, role, verified owner email and expiration", async () => {
  const pair = await generateKeyPair("EdDSA"),
    issuer = "https://fixture.neonauth.eu-central-1.aws.neon.tech",
    verifier = neonOwnerAuth({
      baseUrl: issuer + "/affluent/auth",
      email: "owner@example.test",
      sub: "fixture-owner",
      key: async () => pair.publicKey,
    });
  const sign = (p: any, iss = issuer, aud = issuer, sub = owner, exp = "10m") =>
    new SignJWT({
      email: "owner@example.test",
      emailVerified: true,
      role: "authenticated",
      ...p,
    })
      .setProtectedHeader({ alg: "EdDSA" })
      .setIssuedAt()
      .setIssuer(iss)
      .setAudience(aud)
      .setSubject(sub)
      .setExpirationTime(exp)
      .sign(pair.privateKey);
  assert.equal((await verifier(await sign({})))?.sub, owner);
  for (const token of [
    await sign({ email: "other@example.test" }),
    await sign({ emailVerified: false }),
    await sign({ role: "anonymous" }),
    await sign({}, issuer, "wrong"),
    await sign({}, "https://other.neon.tech"),
    await sign({}, issuer, issuer, "other"),
    await sign({}, issuer, issuer, owner, "-1m"),
  ])
    assert.equal(await verifier(token), null);
});
test("immutable publication and exact links; stale review and scheduled edit invalidation", async () => {
  const d = await draft("content", {
    slug: "demo-article",
    title: "Demo private draft",
    description: "Draft",
    body: "First version",
    kind: "article",
  });
  assert.equal((await call("/public/content/demo-article")).status, 404);
  const review = ok(
    await call("/owner/content/" + d.id + "/review", { revision: d.revision }),
    201,
  );
  const update = ok(
    await call(
      "/owner/content/" + d.id,
      { revision: d.revision, title: "Edited" },
      "PATCH",
    ),
  ).item;
  assert.equal(
    (
      await call("/owner/content/" + d.id + "/publish", {
        review_id: review.review_id,
        confirmed: true,
      })
    ).status,
    409,
  );
  const published = await publishDoc("content", update);
  assert.equal(published.state, "published");
  assert.equal(
    (await call("/public/content/demo-article")).data.item.title,
    "Edited",
  );
  const after = ok(
    await call(
      "/owner/content/" + d.id,
      { revision: published.revision, title: "Second draft" },
      "PATCH",
    ),
  ).item;
  assert.equal(
    (await call("/public/content/demo-article")).data.item.title,
    "Edited",
  );
  const scheduled = await publishDoc(
    "content",
    after,
    new Date(Date.now() + 60000).toISOString(),
  );
  assert.equal(
    (await call("/public/content/demo-article")).data.item.title,
    "Edited",
  );
  const edited = ok(
    await call(
      "/owner/content/" + d.id,
      { revision: scheduled.revision, title: "Third draft" },
      "PATCH",
    ),
  ).item;
  assert.equal(edited.pending_version, null);
  assert.equal(
    (await call("/public/content/demo-article")).data.item.title,
    "Edited",
  );
  const next = await publishDoc(
    "content",
    edited,
    new Date(Date.now() + 60000).toISOString(),
  );
  await db.query(
    "update documents set publish_at=now()-interval '1 second' where id=$1",
    [d.id],
  );
  assert.equal(
    (await call("/public/content/demo-article")).data.item.title,
    "Third draft",
  );
  const latest = (await call("/owner/content/" + d.id)).data.item;
  ok(
    await call("/owner/content/" + d.id + "/unpublish", {
      revision: latest.revision,
      confirmed: true,
    }),
  );
  assert.equal((await call("/public/content/demo-article")).status, 404);
  assert.equal(
    (
      await rows(
        db,
        "select * from publication_versions where document_id=$1",
        [d.id],
      )
    ).length,
    3,
  );
});
test("fictional seed idempotent, all public routes align to website and no real customer records", async () => {
  const seeded = await seedPreview(db);
  assert.equal(seeded.created.length, 5);
  const again = await seedPreview(db);
  assert.equal(again.created.length, 0);
  assert.equal(again.skipped.length, 5);
  for (const [kind, s, expected] of [
    ["forms", "demo-audit", "/survey?slug=demo-audit"],
    ["events", "demo-masterclass", "/events?slug=demo-masterclass"],
    ["products", "demo-playbook", "/product?slug=demo-playbook"],
    ["booking-types", "demo-consultation", "/booking?slug=demo-consultation"],
    ["content", "demo-programme", "/program?slug=demo-programme"],
  ]) {
    const item = ok(await call("/public/" + kind + "/" + s)).item;
    assert.equal(item.public_path, expected);
    assert.match(item.title, /fictional preview/);
    assert.equal(item.id, undefined);
  }
  assert.equal(
    (await rows(db, "select id from documents where kind='contacts'")).length,
    0,
  );
});
test("versioned form validation, exact idempotency, CRM, no marketing default", async () => {
  await cleanRate();
  const form = ok(await call("/public/forms/demo-audit")).item;
  const b = {
    version: form.version,
    answers: { business_goal: "Synthetic target" },
    contact: sample,
    idempotency_key: "fixture-form-1",
  };
  const a = ok(await call("/public/forms/demo-audit/submissions", b), 201),
    dup = ok(await call("/public/forms/demo-audit/submissions", b), 201);
  assert.equal(a.id, dup.id);
  assert.equal(dup.duplicate, true);
  assert.equal(a.status, "received");
  assert.equal(
    (
      await call("/public/forms/demo-audit/submissions", {
        ...b,
        answers: { business_goal: "Different" },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call("/public/forms/demo-audit/submissions", {
        ...b,
        idempotency_key: "fixture-form-2",
        contact: { ...sample, email: "real@somewhere.com" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call("/public/forms/demo-audit/submissions", {
        ...b,
        idempotency_key: "fixture-form-3",
        answers: { unknown: "x" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call("/public/forms/demo-audit/submissions", {
        ...b,
        idempotency_key: "fixture-form-4",
        version: "00000000-0000-4000-a000-000000000000",
      })
    ).status,
    409,
  );
  assert.equal((await rows(db, "select * from submissions")).length, 1);
  assert.equal(
    (
      await one<any>(
        db,
        "select granted from consent_events where source_kind='form'",
      )
    ).granted,
    false,
  );
  assert.equal(
    (await rows(db, "select * from documents where kind='contacts'")).length,
    1,
  );
  assert.equal(
    (await rows(db, "select * from documents where kind='leads'")).length,
    1,
  );
});
test("event recurrence and custom questions, exact occurrence capacity and duplicate contact", async () => {
  await cleanRate();
  const e = await publishDoc(
    "events",
    await draft("events", {
      slug: "demo-small",
      title: "Synthetic capacity event",
      description: "Fixture only",
      start_at: new Date(Date.now() + 86400000).toISOString(),
      end_at: new Date(Date.now() + 90000000).toISOString(),
      timezone: "Africa/Lagos",
      registration_open: true,
      capacity: 1,
      recurrence: { frequency: "weekly", interval: 1, count: 2 },
      registration_fields: [
        { id: "question", label: "Question", type: "text", required: true },
      ],
    }),
  );
  const view = ok(await call("/public/events/demo-small")).item;
  assert.equal(view.occurrences.length, 2);
  const b = {
    version: view.version,
    occurrence_id: view.occurrences[0].id,
    answers: { question: "Fixture question" },
    contact: sample,
    idempotency_key: "fixture-reg-1",
    consent: { marketing: true },
  };
  const first = ok(await call("/public/events/demo-small/register", b), 201);
  assert.equal(first.status, "registered");
  const same = ok(
    await call("/public/events/demo-small/register", {
      ...b,
      idempotency_key: "fixture-reg-2",
    }),
    201,
  );
  assert.equal(same.id, first.id);
  const full = await call("/public/events/demo-small/register", {
    ...b,
    contact: { ...sample, email: "other@example.test" },
    idempotency_key: "fixture-reg-3",
  });
  assert.equal(full.status, 409);
  assert.equal(
    (await call("/public/events/demo-small")).data.item.occurrences[0]
      .capacity_remaining,
    0,
  );
  assert.equal(
    (
      await one<any>(db, "select answers from registrations where id=$1", [
        first.id,
      ])
    ).answers.question,
    "Fixture question",
  );
  assert.equal(
    (
      await one<any>(
        db,
        "select granted from consent_events where source_kind='registration'",
      )
    ).granted,
    true,
  );
});
test("booking atomic cross-type slots, expired hold, no external sends", async () => {
  await cleanRate();
  const current = (await call("/public/booking-types/demo-consultation")).data
    .item;
  const d = await publishDoc(
    "booking-types",
    await draft("booking-types", {
      slug: "demo-another-call",
      title: "Other fictional call",
      description: "Fixture",
      duration_minutes: 30,
      timezone: "Africa/Lagos",
      availability: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        start: "09:00",
        end: "16:00",
      })),
    }),
  );
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const first = ok(
    await call("/public/booking-types/demo-consultation/slots?date=" + date),
  ).items[0];
  const b = {
    version: current.version,
    start_at: first.start_at,
    contact: sample,
    idempotency_key: "fixture-book-1",
  };
  const a = ok(
    await call("/public/booking-types/demo-consultation/book", b),
    201,
  );
  assert.equal(a.status, "requested");
  const other = await call("/public/booking-types/demo-another-call/book", {
    ...b,
    version: d.published_version,
    idempotency_key: "fixture-book-2",
  });
  assert.equal(other.status, 409);
  const v = ok(await call("/owner/bookings")).items.find(
    (x: any) => x.id === a.id,
  );
  ok(
    await call(
      "/owner/bookings/" + a.id,
      { revision: v.revision, status: "confirmed" },
      "PATCH",
    ),
  );
  assert.equal(
    (
      await call("/public/booking-types/demo-consultation/slots?date=" + date)
    ).data.items.some((x: any) => x.start_at === first.start_at),
    false,
  );
  const next = ok(
    await call("/public/booking-types/demo-consultation/slots?date=" + date),
  ).items[0];
  const expired = ok(
    await call("/public/booking-types/demo-consultation/book", {
      ...b,
      start_at: next.start_at,
      idempotency_key: "fixture-book-3",
    }),
    201,
  );
  await db.query(
    "update bookings set hold_until=now()-interval '1 minute' where id=$1",
    [expired.id],
  );
  const stale = (await call("/owner/bookings")).data.items.find(
    (x: any) => x.id === expired.id,
  );
  assert.equal(
    (
      await call(
        "/owner/bookings/" + expired.id,
        { revision: stale.revision, status: "confirmed" },
        "PATCH",
      )
    ).status,
    409,
  );
  assert.equal(
    (await call("/owner/calendar")).data.items.find(
      (x: any) => x.id === expired.id,
    ).status,
    "expired",
  );
});
test("server-calculated stock/payment, no live payment, cancellation and local refund release", async () => {
  await cleanRate();
  const p = ok(await call("/public/products/demo-playbook")).item;
  const b = {
    version: p.version,
    quantity: 4,
    contact: sample,
    idempotency_key: "fixture-ord-1",
    amount_minor: 1,
  };
  const a = ok(await call("/public/products/demo-playbook/orders", b), 201);
  assert.equal(a.amount_minor, 600000);
  assert.equal(a.status, "pending_test");
  assert.equal(a.live_payment, false);
  assert.equal(
    (
      await call("/public/products/demo-playbook/orders", {
        ...b,
        quantity: 2,
        idempotency_key: "fixture-ord-2",
      })
    ).status,
    409,
  );
  const left = (await call("/public/products/demo-playbook")).data.item;
  assert.equal(left.remaining_quantity, 1);
  const v = (await call("/owner/orders")).data.items.find(
    (x: any) => x.id === a.id,
  );
  assert.equal(
    (
      await call(
        "/owner/orders/" + a.id,
        { revision: v.revision, status: "paid_test" },
        "PATCH",
      )
    ).status,
    409,
  );
  const paid = ok(
    await call("/owner/orders/" + a.id + "/test-payment", {
      revision: v.revision,
      confirmed: true,
    }),
  ).item;
  assert.equal(paid.status, "paid_test");
  assert.equal((await rows(db, "select id from orders")).length, 1);
  const o = await one<any>(db, "select * from orders where id=$1", [a.id]),
    fake = simulateEvent(o, "x");
  await assert.rejects(
    db.transaction((tx) =>
      verifySimulatorEvent(tx, a.id, fake.raw, fake.signature, "wrong", owner),
    ),
    /signature/,
  );
  const refund = ok(
    await call("/owner/orders/" + a.id + "/test-refund", {
      revision: paid.revision,
      confirmed: true,
    }),
  ).item;
  assert.equal(refund.status, "refunded_test");
  assert.equal(
    (await call("/public/products/demo-playbook")).data.item.remaining_quantity,
    5,
  );
  const five = ok(
    await call("/public/products/demo-playbook/orders", {
      ...b,
      quantity: 5,
      idempotency_key: "fixture-ord-3",
    }),
    201,
  );
  assert.equal(
    (await call("/public/products/demo-playbook")).data.item.available,
    false,
  );
  const fiveR = (await call("/owner/orders")).data.items.find(
    (x: any) => x.id === five.id,
  );
  ok(
    await call(
      "/owner/orders/" + five.id,
      { revision: fiveR.revision, status: "cancelled" },
      "PATCH",
    ),
  );
  assert.equal(
    (await call("/public/products/demo-playbook")).data.item.remaining_quantity,
    5,
  );
});
test("synthetic import dry-run, exact review and stable legacy IDs", async () => {
  const input = {
    source: "fixture sheet",
    rows: [
      {
        kind: "contacts",
        legacy_id: "old-c-1",
        data: { name: "Imported Fictional", email: "import@example.test" },
      },
      {
        kind: "leads",
        legacy_id: "old-lead-1",
        data: {
          contact_legacy_id: "old-c-1",
          title: "Imported synthetic lead",
          source: "Legacy fixture",
          status: "new",
        },
      },
    ],
  };
  const before = (
    await rows(db, "select * from documents where kind='contacts'")
  ).length;
  const stage = ok(await call("/owner/imports/dry-run", input), 201);
  assert.equal(stage.counts.ready, 2);
  assert.equal(
    (await rows(db, "select * from documents where kind='contacts'")).length,
    before,
  );
  assert.equal(
    (
      await call("/owner/imports/" + stage.batch_id + "/commit", {
        review_token: stage.review_token,
        confirmed: false,
      })
    ).status,
    400,
  );
  assert.equal(
    ok(
      await call("/owner/imports/" + stage.batch_id + "/commit", {
        review_token: stage.review_token,
        confirmed: true,
      }),
    ).imported,
    2,
  );
  assert.equal(
    (
      await call("/owner/imports/" + stage.batch_id + "/commit", {
        review_token: stage.review_token,
        confirmed: true,
      })
    ).status,
    409,
  );
  const dup = ok(await call("/owner/imports/dry-run", input), 201);
  assert.equal(dup.counts.duplicates, 2);
  const conflict = ok(
    await call("/owner/imports/dry-run", {
      ...input,
      rows: [
        {
          ...input.rows[0],
          data: { name: "Changed", email: "import@example.test" },
        },
      ],
    }),
    201,
  );
  assert.equal(conflict.issues.length, 1);
  assert.equal(
    (
      await call("/owner/imports/" + conflict.batch_id + "/commit", {
        review_token: conflict.review_token,
        confirmed: true,
      })
    ).status,
    409,
  );
  assert.equal((await rows(db, "select * from source_ids")).length, 2);
});
test("timezone DST recurrence and durable public write limiting", async () => {
  assert.equal(localInstant("2026-03-08", "02:30", "America/New_York"), null);
  assert.equal(
    localInstant("2026-11-01", "01:30", "America/New_York"),
    "2026-11-01T05:30:00.000Z",
  );
  const occ = occurrences("fixture", {
    start_at: "2026-03-01T15:00:00Z",
    end_at: "2026-03-01T16:00:00Z",
    timezone: "America/New_York",
    recurrence: { frequency: "weekly", interval: 1, count: 2 },
  });
  assert.equal(occ[1].start_at, "2026-03-08T14:00:00.000Z");
  await cleanRate();
  for (let i = 0; i < 15; i++)
    assert.equal(
      (await call("/public/forms/demo-audit/submissions", {})).status,
      400,
    );
  assert.equal(
    (await call("/public/forms/demo-audit/submissions", {})).status,
    429,
  );
});

test("approved internal event occurrence blocks booking slot; publishing over held booking refuses", async () => {
  await cleanRate();
  const type = ok(await call("/public/booking-types/demo-consultation")).item;
  const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const initial = ok(
    await call("/public/booking-types/demo-consultation/slots?date=" + date),
  ).items;
  assert.ok(initial.length >= 2);
  const event = await draft("events", {
    slug: "demo-block-booking",
    title: "Fictional event blocking calendar",
    description: "Fixture",
    start_at: initial[0].start_at,
    end_at: initial[0].end_at,
    timezone: "Africa/Lagos",
    registration_open: false,
  });
  await publishDoc("events", event);
  assert.equal(
    (
      await call("/public/booking-types/demo-consultation/slots?date=" + date)
    ).data.items.some((x: any) => x.start_at === initial[0].start_at),
    false,
  );
  assert.equal(
    (
      await call("/public/booking-types/demo-consultation/book", {
        version: type.version,
        start_at: initial[0].start_at,
        contact: sample,
        idempotency_key: "fixture-event-booking-conflict",
      })
    ).status,
    409,
  );
  const b = ok(
    await call("/public/booking-types/demo-consultation/book", {
      version: type.version,
      start_at: initial[1].start_at,
      contact: sample,
      idempotency_key: "fixture-event-booking-hold",
    }),
    201,
  );
  const conflict = await draft("events", {
    slug: "demo-conflict-event",
    title: "Conflicting fictional event",
    description: "Fixture",
    start_at: initial[1].start_at,
    end_at: initial[1].end_at,
    timezone: "Africa/Lagos",
    registration_open: false,
  });
  const review = ok(
    await call("/owner/events/" + conflict.id + "/review", {
      revision: conflict.revision,
    }),
    201,
  );
  assert.equal(
    (
      await call("/owner/events/" + conflict.id + "/publish", {
        review_id: review.review_id,
        confirmed: true,
      })
    ).status,
    409,
  );
});

test("standalone Vercel rewrite request preserves method, auth, body and query and rejects invalid routing", async () => {
  const { normalizeVercelRequest } = await import("../src/routing.js");
  const req = new Request(
    "https://preview.example.test/api/index?__affluent_route=owner%2Fforms&kind=demo",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer owner-fixture",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ example: true }),
    },
  );
  const n = normalizeVercelRequest(req)!;
  assert.equal(new URL(n.url).pathname, "/api/v1/owner/forms");
  assert.equal(new URL(n.url).searchParams.get("kind"), "demo");
  assert.equal(n.headers.get("Authorization"), "Bearer owner-fixture");
  assert.equal(n.method, "POST");
  assert.deepEqual(await n.json(), { example: true });
  assert.equal(
    normalizeVercelRequest(
      new Request(
        "https://preview.example.test/api/index?__affluent_route=..%2Fowner",
      ),
    ),
    null,
  );
  assert.equal(
    normalizeVercelRequest(
      new Request(
        "https://preview.example.test/api/index?__affluent_route=public%2Fforms&__affluent_route=owner%2Fforms",
      ),
    ),
    null,
  );
  const direct = normalizeVercelRequest(
    new Request("https://preview.example.test/api/v1/public/preview-status"),
  )!;
  assert.equal((await app.fetch(direct)).status, 200);
});

test("connected workspace groups repeat enquiries and preserves unlisted answers, delivery and reminders", async () => {
  await cleanRate();
  const { examples } = await import("../src/examples.js");
  for (const [kind, data] of examples)
    await publishDoc(kind, await draft(kind, data));
  const email = "repeat-visitor@example.test",
    contact = { name: "Example", email };
  const form = ok(await call("/public/forms/sales-follow-up")).item;
  assert(
    !ok(await call("/public/forms")).items.some(
      (r: any) => r.slug === form.slug,
    ),
  );
  const data = {
    version: form.version,
    answers: { followup: "Within a day" },
    contact,
    idempotency_key: "cross-tool-survey",
  };
  ok(await call("/public/forms/sales-follow-up/submissions", data), 201);
  const product = ok(await call("/public/products/the-ceos-playbook")).item;
  const order = ok(
    await call("/public/products/the-ceos-playbook/orders", {
      contact,
      delivery: { method: "delivery", address: "Example only", fee_minor: 0 },
      version: product.version,
      quantity: 1,
      idempotency_key: "cross-tool-order",
    }),
    201,
  );
  assert.equal(order.amount_minor, 10400000);
  const status = {
    reference: order.reference,
    idempotency_key: "cross-tool-order",
  };
  assert.equal(
    (
      await call("/public/order-status", {
        ...status,
        idempotency_key: "not-correct",
      })
    ).status,
    404,
  );
  assert.equal(
    ok(await call("/public/order-status", status)).item.status,
    "pending_test",
  );
  assert.equal(
    (await call("/owner/workspace", undefined, "GET", "")).status,
    401,
  );
  const w = ok(await call("/owner/workspace"));
  const c = w.documents.find((r: any) => r.email === email);
  assert.equal(
    w.documents.filter(
      (r: any) => r.resource === "leads" && r.contact_id === c.id,
    ).length,
    1,
  );
  assert.equal(
    w.submissions.find((r: any) => r.contact_id === c.id).questions[0].label,
    form.fields[0].label,
  );
  assert.equal(
    w.orders.find((r: any) => r.id === order.id).delivery.fee_minor,
    400000,
  );
  const reminder = { title: "Visit", due: new Date().toISOString() };
  ok(
    await call(
      "/owner/contacts/" + c.id,
      { revision: c.revision, reminder },
      "PATCH",
    ),
  );
  assert.equal(ok(await call("/owner/workspace")).metrics.due, 1);
  const home = w.documents.find((r: any) => r.slug === "home");
  assert.equal(
    ok(await call("/owner/content/" + home.id + "/history")).items[0].snapshot
      .title,
    home.title,
  );
  const r = w.orders.find((r: any) => r.id === order.id);
  assert.equal(
    (
      await call(
        "/owner/orders/" + r.id,
        { revision: r.revision, fulfilment: { stage: "Dispatched" } },
        "PATCH",
      )
    ).status,
    409,
  );
  const paid = ok(
    await call("/owner/orders/" + r.id + "/test-payment", {
      revision: r.revision,
      confirmed: true,
    }),
  ).item;
  ok(
    await call(
      "/owner/orders/" + r.id,
      { revision: paid.revision, fulfilment: { stage: "Dispatched" } },
      "PATCH",
    ),
  );
  assert.equal(
    ok(await call("/public/order-status", status)).item.stage,
    "Dispatched",
  );
});

test("owner-only intelligence, scoped source links, calculated fallback and media boundaries", async () => {
  const calls: any[] = [];
  let unavailable = false;
  const service = buildApp({
    db,
    projectId: project,
    rateSalt: "local-test-ai",
    origins: [],
    verifyOwner: async (t) =>
      t === "owner-fixture"
        ? { sub: owner, email: "owner@example.test" }
        : null,
    ai: async (path, body, headers) => {
      calls.push({ path, body, headers });
      if (unavailable) throw new Error("secret error");
      return {
        choices: [{ message: { content: "Review this contact [R1]." } }],
      };
    },
  });
  const send = async (body: any, op = "report", token = "owner-fixture") => {
    const r = await service.request("/api/v1/owner/ai/" + op, {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
    return { status: r.status, data: (await r.json()) as any };
  };
  await cleanRate();
  const c = await draft("contacts", {
    name: "AI Fixture",
    email: "assistant@example.test",
    phone: "+12025550137",
  });
  const lead = await draft("leads", {
    contact_id: c.id,
    title: "Sample project",
    source: "site",
    status: "new",
  });
  const ask = {
    page: "crm",
    record: c.id,
    scope: "only",
    question: "What is missing this week?",
  };
  assert.equal((await send(ask, "report", "")).status, 401);
  assert.equal((await send(ask, "report", "wrong")).status, 403);
  assert.equal((await send({ ...ask, record: "arbitrary" })).status, 400);
  assert.equal(
    (await send({ ...ask, record: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" }))
      .status,
    404,
  );
  assert.equal((await send({ ...ask, scope: "raw" })).status, 400);
  assert.equal(
    (await send({ ...ask, question: "Delete this contact" })).data.mode,
    "read-only",
  );
  assert.equal(calls.length, 0);
  const answer = ok(await send(ask));
  assert.equal(answer.mode, "ai");
  assert.equal(answer.sources[0].id, c.id);
  assert.equal(answer.totals["Lead records added"], 1);
  assert.equal(answer.totals["Orders placed"], 0);
  assert.match(answer.period, /WAT/);
  const payload = JSON.parse(calls[0].body.messages[1].content[0].text);
  assert.equal(payload.context.evidence.length, 2);
  assert.equal(payload.context.evidence[0].label, "AI Fixture");
  assert(!JSON.stringify(calls).includes("assistant@example.test"));
  assert(!JSON.stringify(calls).includes("12025550137"));
  assert(!JSON.stringify(calls).includes("owner-fixture"));
  assert(!calls[0].body.tools);
  assert.equal(
    ok(await call("/owner/leads/" + lead.id)).item.revision,
    lead.revision,
  );
  const file = {
    mime: "text/csv",
    data: Buffer.from("name,amount\nDemo,5").toString("base64"),
  };
  ok(await send({ ...ask, file }));
  assert.match(calls.at(-1).body.messages[1].content[1].text, /Demo,5/);
  assert.equal(
    (await send({ ...ask, file: { ...file, mime: "application/pdf" } })).status,
    415,
  );
  assert.equal(
    (await send({ ...ask, file: { ...file, mime: "text/html" } })).status,
    415,
  );
  assert.equal(
    (await send({ ...ask, file: { ...file, data: "a".repeat(67000) } })).status,
    413,
  );
  const voice = {
    mime: "audio/webm",
    data: Buffer.from("1a45dfa300", "hex").toString("base64"),
  };
  assert.equal((await send({ ...ask, file: voice })).status, 415);
  assert.equal((await send({ voice }, "transcribe")).status, 404);
  unavailable = true;
  const fallback = ok(await send({ ...ask, scope: "all", range: "all" }));
  assert.equal(fallback.mode, "calculated");
  assert(!JSON.stringify(fallback).includes("secret error"));
  assert(fallback.totals["Orders placed"] > 0);

  await db.query("update rate_limits set count=60");
  assert.equal((await send(ask)).status, 429);
});

test("direct Gemini transport uses server credential and inline attachment without sending media to another host", async () => {
  const { gateway, explain } = await import("../src/gateway.js");
  const prev = process.env.GEMINI_API_KEY,
    oldFetch = globalThis.fetch;
  try {
    process.env.GEMINI_API_KEY = "fixture-google";
    let count = 0;
    globalThis.fetch = async (url, opts) => {
      count++;
      assert.equal(
        new URL(String(url)).hostname,
        "generativelanguage.googleapis.com",
      );
      assert.equal(
        new Headers(opts?.headers).get("x-goog-api-key"),
        "fixture-google",
      );
      const body = JSON.parse(String(opts?.body));
      assert.deepEqual(body.contents[0].parts[1].inlineData, {
        mimeType: "application/pdf",
        data: "JVBERi0=",
      });
      return Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ text: "A test report [File]." }] },
          },
        ],
      });
    };
    assert.equal(
      await explain(
        gateway("ignored"),
        { question: "Summarise this." },
        { mime: "application/pdf", data: "JVBERi0=" },
      ),
      "A test report [File].",
    );
    assert.equal(count, 1);
  } finally {
    globalThis.fetch = oldFetch;
    if (prev === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prev;
  }
});

test("form lifecycle guards deletion, link dependencies, response retention, restore and schedule invalidation",async()=>{
 const form=()=>({slug:"lifecycle-"+crypto.randomUUID().slice(0,8),title:"Fictional lifecycle",description:"Preview only",fields:[{id:"goal",label:"Goal",type:"text",required:true}]});
 const d=await draft("forms",form());
 const details=ok(await call("/owner/forms/"+d.id)).item;assert.equal(details.can_delete,true);
 assert.equal((await call("/owner/forms/"+d.id+"/delete-draft",{revision:d.revision,confirmed:true,confirmation:"wrong"})).status,400);
 assert.equal((await call("/owner/forms/"+d.id+"/delete-draft",{revision:crypto.randomUUID(),confirmed:true,confirmation:"DELETE"})).status,409);
 assert.equal((await call("/owner/forms/"+d.id+"/delete-draft",{revision:d.revision,confirmed:true,confirmation:"DELETE"},"POST","")).status,401);
 ok(await call("/owner/forms/"+d.id+"/delete-draft",{revision:d.revision,confirmed:true,confirmation:"DELETE"}));assert.equal((await call("/owner/forms/"+d.id)).status,404);
 const f=await draft("forms",form()),published=await publishDoc("forms",f);
 await cleanRate();const submission=await call("/public/forms/"+f.slug+"/submissions",{version:published.published_version,contact:{...sample,email:"lifecycle@example.test"},answers:{goal:"fictional goal"},consent:{marketing:false},idempotency_key:crypto.randomUUID()});
 assert.ok(submission.status===200||submission.status===201,JSON.stringify(submission.data));
 const linked=await draft("content",{slug:"life-link-"+crypto.randomUUID().slice(0,8),title:"Fixture content",kind:"programme",form_slug:f.slug});
 assert.equal((await publishDoc("content",linked)).state,"published");
 assert.equal((await call("/owner/forms/"+f.id+"/unpublish",{revision:published.revision,confirmed:true})).status,409);
 const lc=ok(await call("/owner/content/"+linked.id)).item;ok(await call("/owner/content/"+linked.id+"/unpublish",{revision:lc.revision,confirmed:true}));
 const archived=ok(await call("/owner/forms/"+f.id+"/unpublish",{revision:published.revision,confirmed:true})).item;
 assert.equal(archived.state,"archived");assert.equal((await call("/public/forms/"+f.slug)).status,404);assert.equal(ok(await call("/owner/forms/"+f.id)).item.response_count,1);
 assert.equal((await call("/owner/forms/"+f.id+"/review",{revision:archived.revision})).status,409);
 const restored=ok(await call("/owner/forms/"+f.id+"/restore",{revision:archived.revision,confirmed:true})).item;assert.equal(restored.state,"draft");assert.equal(restored.published_version,null);
 assert.equal(ok(await call("/owner/forms/"+f.id)).item.can_delete,false);
 assert.equal((await call("/owner/forms/"+f.id+"/delete-draft",{revision:restored.revision,confirmed:true,confirmation:"DELETE"})).status,409);
 const scheduled=await publishDoc("forms",restored,new Date(Date.now()+3600000).toISOString());assert.equal(scheduled.state,"scheduled");
 const edited=ok(await call("/owner/forms/"+f.id,{revision:scheduled.revision,title:"Updated fixture"},"PATCH")).item;assert.equal(edited.state,"draft");assert.equal(edited.pending_version,null);assert.equal(edited.publish_at,null);
 assert.equal(ok(await call("/owner/forms/"+f.id)).item.response_count,1);
});

test("CSV-mapped contact dry run rejects conflicting email and real data before commit",async()=>{
 const source="CSV fixture "+crypto.randomUUID().slice(0,8);
 const row={kind:"contacts",legacy_id:"line1",data:{name:"Fictional A",email:"csv@example.test",company:"Synthetic"}};
 const stage=ok(await call("/owner/imports/dry-run",{source,rows:[row,{...row,legacy_id:"line2",data:{...row.data,name:"Conflicting"}}]}),201);
 assert.equal(stage.issues.length,1);
 assert.equal((await call("/owner/imports/"+stage.batch_id+"/commit",{review_token:stage.review_token,confirmed:true})).status,409);
 const r=ok(await call("/owner/imports/dry-run",{source,rows:[{...row,data:{...row.data,email:"not-example@domain.invalid"}}]}),201);assert.equal(r.issues.length,1);
});
