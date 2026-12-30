import { Database, rows, one } from "./db.js";
import { Gateway, media, explain } from "./gateway.js";
import { fail, str, obj, uuid, digest } from "./validate.js";
import { ownerDoc, ownerTables, listOwnerTable } from "./services.js";

type RecordRow = Record<string, any>;
const groups: Record<string, string[]> = {
  crm: ["leads", "contacts", "deals"],
  events: ["events", "registrations"],
  forms: ["forms", "submissions"],
  bookings: ["bookings", "booking-types"],
  products: ["products", "orders"],
  sales: ["orders", "products"],
  website: ["content"],
  home: [],
};
const docTypes = [
  "contacts",
  "deals",
  "leads",
  "events",
  "forms",
  "booking-types",
  "products",
  "content",
];
export async function quota(db: Database, owner: string, salt: string) {
  const key = digest("ai:" + owner + ":" + salt);
  const row = await one<any>(
    db,
    "insert into rate_limits(key_hash,bucket,count) values($1,date_trunc('hour',now()),1) on conflict(key_hash,bucket) do update set count=rate_limits.count+1 returning count",
    [key],
  );
  if (!row || row.count > 60)
    fail(
      429,
      "The hourly preview limit has been reached. Try again next hour.",
    );
}
const dateKey = (n: number) => new Date(n + 3600000).toISOString().slice(0, 10);
function windowFor(range: string, q: string, now: number) {
  if (!["auto", "all", "today", "week", "month", "7d", "30d"].includes(range))
    fail(400, "Unknown reporting period.");
  if (range === "auto")
    range = /\btoday\b/i.test(q)
      ? "today"
      : /this week/i.test(q)
        ? "week"
        : /this month/i.test(q)
          ? "month"
          : /(?:last|past) (?:7|seven) days/i.test(q)
            ? "7d"
            : /(?:last|past) (?:30|thirty) days/i.test(q)
              ? "30d"
              : "all";
  const midnight = Date.parse(dateKey(now) + "T00:00:00+01:00"),
    day = 86400000;
  const days = (new Date(midnight + 3600000).getUTCDay() + 6) % 7;
  const start =
    range === "all"
      ? 0
      : range === "month"
        ? Date.parse(dateKey(now).slice(0, 7) + "-01T00:00:00+01:00")
        : midnight -
          day *
            (range === "week"
              ? days
              : range === "7d"
                ? 6
                : range === "30d"
                  ? 29
                  : 0);
  return {
    start,
    period: start
      ? dateKey(start) + " to " + dateKey(now) + " WAT"
      : "All dates",
    end: midnight + day,
  };
}
const clean = (v: unknown, size = 130) =>
  String(v ?? "")
    .replace(/\S+@\S+\.\w+|https?:\/\/\S+|\+?\d[\d ()-]{8,}\d/gi, "[redacted]")
    .slice(0, size);
const label = (r: RecordRow) =>
  clean(r.name || r.title || r.reference || r.source || r.resource, 90);
const related = (r: RecordRow, id: string) =>
  [
    r.id,
    r.contact_id,
    r.form_id,
    r.event_id,
    r.product_id,
    r.booking_type_id,
  ].includes(id);
const byTime = (r: RecordRow) => Date.parse(r.created_at);
const ngn = (n: number) =>
  "₦" + (n / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });
const money = (n: unknown) => (typeof n === "number" ? ngn(n) : undefined);
function facts(r: RecordRow, people: Map<string, string>) {
  const answers = r.questions
    ?.filter(
      (q: any) =>
        !["email", "phone"].includes(q.type) && r.answers?.[q.id] != null,
    )
    .slice(0, 6)
    .map((q: any) => [clean(q.label, 70), clean(r.answers[q.id], 165)]);
  return {
    kind: r.resource,
    label: label(r),
    created: r.created_at,
    updated: r.updated_at,
    customer: people.get(r.contact_id) || clean(r.contact?.name) || undefined,
    status: r.status || r.stage || r.state,
    source: r.source,
    amount: money(r.amount_minor ?? r.price_minor ?? r.value_minor),
    quantity: r.quantity,
    session: r.start_at || r.occurrence?.start_at,
    holdUntil: r.hold_until,
    capacity: r.capacity,
    listing: r.unlisted ? "unlisted" : undefined,
    publishAt: r.publish_at,
    stockLimit: r.stock_quantity,
    available: r.available,
    fulfilment: r.fulfilment?.stage,
    reminder: r.reminder
      ? { title: clean(r.reminder.title), due: r.reminder.due }
      : undefined,
    answers: answers?.length ? answers : undefined,
  };
}
export async function report(db: Database, call: Gateway, b: RecordRow) {
  const question = str(b.question, 3000, true),
    scope = str(b.scope, 15, true),
    page = str(b.page, 20, true),
    record = b.record ? uuid(b.record) : "",
    file = b.file ? media(b.file) : undefined;
  if (
    !Object.hasOwn(groups, page) ||
    !["all", "first", "only", "module"].includes(scope) ||
    (scope === "only" && !record) ||
    (scope === "module" && !groups[page].length)
  )
    fail(400, "Invalid report scope.");
  const history = b.history ?? [];
  if (!Array.isArray(history) || history.length > 4)
    fail(400, "Invalid chat history.");
  const prior = history.map((a: unknown) => ({
    question: str(obj(a).question, 3000, true),
    answer: str(obj(a).answer, 1500),
  }));
  const now = Date.now(),
    checked = new Date(now).toISOString(),
    { start, period, end } = windowFor(
      str(b.range, 12) || "auto",
      question,
      now,
    );
  // Snapshot is separate from rate accounting. No activation jobs, user SQL or write tools.
  const { all, partial } = await db.transaction(async (tx) => {
    await tx.query(
      "set transaction isolation level repeatable read, read only",
    );
    const docs = await rows<any>(
      tx,
      "select * from documents where kind=any($1::text[]) order by updated_at desc limit 1500",
      [docTypes],
    );
    const all: RecordRow[] = docs.map(ownerDoc);
    let partial = docs.length === 1500;
    for (const resource of ownerTables) {
      const table = await listOwnerTable(tx, resource);
      partial ||= table.length === 500;
      all.push(...table.map((r) => ({ ...r, resource })));
    }
    return { all, partial };
  });
  const focus =
    record && ["first", "only"].includes(scope)
      ? all.find((r) => r.id === record)
      : undefined;
  if (record && ["first", "only"].includes(scope) && !focus)
    fail(
      404,
      "This record is no longer in the workspace. Refresh and select it again.",
    );
  const person = focus?.resource === "contacts" ? focus.id : focus?.contact_id;
  const linked = (r: RecordRow) =>
    !!focus && (related(r, focus.id) || (person && related(r, person)));
  const inGroup = (r: RecordRow) => groups[page].includes(r.resource);
  const source = all.filter((r) =>
    scope === "only"
      ? related(r, record)
      : scope === "module"
        ? inGroup(r)
        : true,
  );
  const people = new Map<string, string>(
    all.filter((r) => r.resource === "contacts").map((r) => [r.id, label(r)]),
  );
  const active = source.filter((r) => byTime(r) >= start);
  const of = (resource: string) =>
    active.filter((r) => r.resource === resource);
  const due = source.filter(
    (r) =>
      r.resource === "contacts" &&
      r.reminder &&
      Date.parse(r.reminder.due) < end,
  );
  const leads = source.filter(
      (r) => r.resource === "leads" && r.status === "new",
    ),
    holds = source.filter(
      (r) => r.resource === "bookings" && r.status === "requested",
    );
  const confirmed = source.filter(
    (r) =>
      r.resource === "bookings" &&
      r.status === "confirmed" &&
      Date.parse(r.start_at) >= start &&
      Date.parse(r.start_at) < end,
  );
  const sales = of("orders").filter((r) => r.status === "paid_test"),
    value = ngn(sales.reduce((a, r) => a + r.amount_minor, 0));
  const totals: Record<string, string | number> = {
    "Contacts added": of("contacts").length,
    "Lead records added": of("leads").length,
    "Deals added": of("deals").length,
    "Registrations created": of("registrations").length,
    "Cancelled registrations": of("registrations").filter(
      (r) => r.status === "cancelled",
    ).length,
    "Survey responses": of("submissions").length,
    "Bookings created": of("bookings").length,
    "Confirmed calls by session date": confirmed.length,
    "Orders placed": of("orders").length,
    "Paid test orders": sales.length,
    "Paid value of those orders": value,
    "Pending test orders": of("orders").filter(
      (r) => r.status === "pending_test",
    ).length,
    "Reminders due through today": due.length,
    "Open new leads now": leads.length,
    "Active booking holds now": holds.length,
  };
  for (const kind of [
    "events",
    "products",
    "content",
    "forms",
    "booking-types",
  ])
    totals[kind + " published now"] = source.filter(
      (r) => r.resource === kind && r.published_version,
    ).length;
  const words = question.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
  const subjects = [
    [/event|registr|attend/i, "events"],
    [/survey|form|response/i, "forms"],
    [/sale|order|product|revenue|payment|shop/i, "sales"],
    [/booking|call|meeting/i, "bookings"],
    [/lead|follow|contact|deal/i, "crm"],
    [/website|content/i, "website"],
  ] as const;
  const urgent = new Set([...due, ...leads, ...holds]);
  const score = (r: RecordRow) => {
    const name = (
      label(r) +
      " " +
      (people.get(r.contact_id) || "")
    ).toLowerCase();
    return (
      (r === focus ? 1000 : linked(r) ? 100 : 0) +
      (scope === "first" && inGroup(r) ? 6 : 0) +
      (urgent.has(r) ? 8 : 0) +
      (byTime(r) >= start ? 3 : 0) +
      words.filter((w) => name.includes(w)).length * 12 +
      subjects.filter(
        ([re, k]) => re.test(question) && groups[k].includes(r.resource),
      ).length *
        14
    );
  };
  const ranked = source
    .map((r) => ({ r, s: score(r) }))
    .sort((a, b) => b.s - a.s || byTime(b.r) - byTime(a.r))
    .slice(0, 36)
    .map((v) => v.r);
  const evidence = ranked.map((r, i) => ({
    key: "R" + (i + 1),
    ...facts(r, people),
  }));
  const context = {
    checked,
    timezone: "Africa/Lagos",
    scope,
    focus: scope === "all" ? "All tools" : focus ? label(focus) : page,
    period,
    totals,
    partial,
    note: "Totals count created records in this period, except current status, due reminders, and confirmed calls by scheduled date. Paid test value uses order creation date, not payment date. Related evidence can include older context. Evidence is ranked and capped at 36 records. Never extrapolate from a sample.",
    recordsInScope: source.length,
    evidence,
  };
  const refusal =
    /^\s*(?:(?:can|could|would|will) you |please )*(?:send|schedule|delete|refund|cancel|remind|publish|charge|update|create(?!\s+(?:(?:for me|me|a|an|the|my)\s+)*(?:[a-z]+\s+){0,3}(?:report|overview|summary|analysis|breakdown|comparison)\b)|save|email|text|edit|add|book|move|set)\b/i.test(
      question,
    );
  let mode = "ai",
    answer = "";
  if (refusal) {
    mode = "read-only";
    answer =
      "I can only analyse records. No changes were made. Ask me which records need attention or what to include in a follow-up.";
  } else
    try {
      answer = await explain(call, { question, context, prior }, file);
      if (
        [...answer.matchAll(/\[R(\d+)\]/g)].some(
          (m) => !evidence[Number(m[1]) - 1],
        ) ||
        (!file && answer.includes("[File]"))
      )
        throw new Error("Unknown source");
    } catch {
      mode = "calculated";
      answer =
        "AI analysis is unavailable. " +
        (file ? "The attachment was not analysed. " : "") +
        "Here is a calculated overview for this scope [Totals].\n\n" +
        leads.length +
        " leads marked new · " +
        due.length +
        " reminders due · " +
        holds.length +
        " booking holds now.\n" +
        of("orders").length +
        " orders placed · " +
        sales.length +
        " paid in test mode (" +
        value +
        ").";
    }
  const cited = evidence.filter((e) => answer.includes("[" + e.key + "]"));
  const sources = (cited.length ? cited : evidence.slice(0, 4)).map((e) => {
    const r = ranked[Number(e.key.slice(1)) - 1];
    return {
      key: e.key,
      id: r.resource === "leads" ? r.contact_id : r.id,
      resource: r.resource === "leads" ? "contacts" : r.resource,
      label: [e.label, e.customer, e.status].filter(Boolean).join(" · "),
    };
  });
  return {
    answer,
    mode,
    checked,
    period,
    totals,
    partial,
    sources: refusal ? [] : sources,
    sampled: ranked.length < source.length,
  };
}
