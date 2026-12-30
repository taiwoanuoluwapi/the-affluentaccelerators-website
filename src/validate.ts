import { createHash, randomUUID } from "node:crypto";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "invalid_request",
  ) {
    super(message);
  }
}
export const fail = (s: number, m: string, c?: string): never => {
  throw new ApiError(s, m, c);
};
export const isUuid = (v: unknown): v is string =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function uuid(v: unknown) {
  if (!isUuid(v)) fail(400, "Invalid record identifier");
  return v as string;
}
export const obj = (v: unknown): Record<string, any> => {
  if (!v || typeof v !== "object" || Array.isArray(v))
    fail(400, "Expected an object");
  return v as Record<string, any>;
};
export const str = (v: unknown, max = 500, required = false) => {
  if ((v === null || v === undefined) && !required) return "";
  if (
    typeof v !== "string" ||
    v.length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(v)
  )
    fail(400, "Invalid text field");
  const s = (v as string).trim();
  if (required && !s) fail(400, "A required text field is missing");
  return s;
};
export const integer = (v: unknown, min: number, max: number) => {
  if (!Number.isInteger(v) || Number(v) < min || Number(v) > max)
    fail(400, "Invalid integer");
  return Number(v);
};
export const yesno = (v: unknown, defaultValue = false) => {
  if (v === undefined) return defaultValue;
  if (typeof v !== "boolean") fail(400, "Expected a boolean");
  return v as boolean;
};
export const choice = (v: unknown, list: string[], fallback?: string) => {
  if (v === undefined && fallback !== undefined) return fallback;
  if (typeof v !== "string" || !list.includes(v)) fail(400, "Invalid option");
  return v as string;
};
export const time = (v: unknown) => {
  if (
    typeof v !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(
      v,
    ) ||
    !Number.isFinite(Date.parse(v))
  )
    fail(400, "Enter an ISO date/time with timezone");
  return new Date(v as string).toISOString();
};
export const zone = (v: unknown) => {
  const z = str(v, 100, true);
  try {
    new Intl.DateTimeFormat("en", { timeZone: z }).format();
    return z;
  } catch {
    return fail(400, "Invalid timezone");
  }
};
export const dateOnly = (v: unknown) => {
  if (
    typeof v !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(v) ||
    !Number.isFinite(Date.parse(v)) ||
    new Date(v).toISOString().slice(0, 10) !== v
  )
    fail(400, "Invalid calendar date");
  return v as string;
};
export const slug = (v: unknown) => {
  const s = str(v, 120, true);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s))
    fail(400, "Use a URL-safe lower-case slug");
  return s;
};
export const email = (v: unknown, synthetic = true) => {
  const s = str(v, 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(400, "Invalid email");
  if (
    synthetic &&
    !/@(?:example\.(?:com|org|net|test)|[^@.]+\.example\.test)$/.test(s)
  )
    fail(
      400,
      "Preview only accepts fictional example-domain emails; do not enter real client data.",
    );
  return s;
};
export const phone = (v: unknown) => {
  const s = str(v, 32).replace(/[ ()-]/g, "");
  if (s && !/^\+120255501\d\d$/.test(s))
    fail(
      400,
      "Preview only accepts reserved fictional phone numbers (+1 202 555 0100–0199).",
    );
  return s;
};
export function contact(v: unknown) {
  const x = obj(v);
  return {
    name: str(x.name, 200, true),
    email: email(x.email),
    phone: phone(x.phone),
    company: str(x.company, 200),
    notes: str(x.notes, 2000),
  };
}
export const idem = (v: unknown) => {
  const s = str(v, 100, true);
  if (!/^[\w-]{8,100}$/.test(s))
    fail(400, "A stable request identifier is required");
  return s;
};
const canonical = (x: any): any =>
  Array.isArray(x)
    ? x.map(canonical)
    : x && typeof x === "object"
      ? Object.fromEntries(
          Object.entries(x)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, canonical(v)]),
        )
      : x;
export const digest = (x: any) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(x)))
    .digest("hex");
export const ref = (prefix: string) =>
  prefix + "-" + randomUUID().toUpperCase();
export const stableUuid = (x: string) => {
  const h = createHash("sha256").update(x).digest("hex");
  return (
    h.slice(0, 8) +
    "-" +
    h.slice(8, 12) +
    "-5" +
    h.slice(13, 16) +
    "-a" +
    h.slice(17, 20) +
    "-" +
    h.slice(20, 32)
  );
};
export const publicKinds = [
  "content",
  "events",
  "forms",
  "products",
  "booking-types",
];
export const docKinds = [...publicKinds, "contacts", "leads", "deals"];
function mediaUrl(v: unknown) {
  const s = str(v, 1000);
  if (!s) return "";
  if (s.startsWith("/") && !s.startsWith("//")) return s;
  try {
    if (new URL(s).protocol === "https:") return s;
  } catch {}
  return fail(400, "Use HTTPS or a same-site image URL");
}
function fields(v: unknown, intake=false) {
  if (!Array.isArray(v) || v.length < 1 || v.length > 50)
    fail(400, "Create 1–50 form fields");
  const ids = new Set<string>();
  const mapped = (v as any[]).map((raw) => {
    const f = obj(raw);
    const id = str(f.id, 80, true);
    if (
      !/^[\w-]+$/.test(id) ||
      Object.hasOwn(Object.prototype, id) ||
      ids.has(id)
    )
      fail(400, "Each field must have a distinct ID");
    ids.add(id);
    const type = choice(f.type, [
      "text",
      "email",
      "phone",
      "textarea",
      "select",
      "checkbox",
      "number",
      ...(intake ? ["file","url"] : []),
    ]);
    let options: string[] | undefined;
    if (type === "select") {
      if (
        !Array.isArray(f.options) ||
        f.options.length < 1 ||
        f.options.length > 30
      )
        fail(400, "Select fields require options");
      options = f.options.map((x: any) => str(x, 120, true));
      if (new Set(options).size !== options!.length)
        fail(400, "Duplicate options");
    }
    const contact_key = intake && f.contact_key ? choice(f.contact_key,["name","email","phone","company"]) : undefined;
    if(contact_key && !["text","email","phone"].includes(type))fail(400,"Invalid contact field.");
    const option_labels = options && Array.isArray(f.option_labels) && f.option_labels.length===options.length ? f.option_labels.map((x:any)=>str(x,180,true)) : undefined;
    return {
      id,label: str(f.label, 180, true),type,required: yesno(f.required),
      ...(options ? {options} : {}),...(option_labels?{option_labels}:{}),
      ...(intake&&f.placeholder?{placeholder:str(f.placeholder,500)}:{}),
      ...(options&&f.default_option&&options.includes(f.default_option)?{default_option:f.default_option}:{}),
      ...(contact_key?{contact_key}:{}),
      ...(intake&&type==="file"&&f.alternative_field?{alternative_field:str(f.alternative_field,80,true)}:{}),
    };
  });
  if(intake){
    const keys=mapped.filter(x=>x.contact_key).map(x=>x.contact_key);
    if(keys.length && (!keys.includes("name")||!keys.includes("email")||new Set(keys).size!==keys.length))fail(400,"Contact fields must include unique name and email.");
    const file=mapped.filter(x=>x.type==="file");
    if(file.length>1)fail(400,"Only one PDF attachment is supported.");
    if(file.some(x=>x.alternative_field&&!mapped.some(y=>y.id===x.alternative_field&&y.type==="url")))fail(400,"File alternate must be a URL field.");
  }
  return mapped;
}
const clock = (v: unknown) => {
  const s = str(v, 5, true);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) fail(400, "Invalid local clock");
  return s;
};
export function docData(kind: string, input: unknown): Record<string, any> {
  const x = obj(input);
  if (kind === "contacts")
    return {
      ...contact(x),
      reminder: x.reminder
        ? {
            title: str(x.reminder.title, 180, true),
            due: time(x.reminder.due),
            note: str(x.reminder.note, 2000),
          }
        : null,
    };
  if (kind === "leads")
    return {
      contact_id: uuid(x.contact_id),
      title: str(x.title, 200, true),
      source: str(x.source, 120, true),
      status: choice(
        x.status,
        ["new", "contacted", "qualified", "converted", "closed"],
        "new",
      ),
      stage: str(x.stage, 100),
      notes: str(x.notes, 6000),
    };
  if (kind === "deals")
    return {
      contact_id: uuid(x.contact_id),
      title: str(x.title, 200, true),
      stage: str(x.stage, 100, true),
      value_minor: integer(x.value_minor ?? 0, 0, 100_000_000_000),
      currency: choice(x.currency, ["NGN"], "NGN"),
      notes: str(x.notes, 6000),
    };
  const basic = {
    slug: slug(x.slug),
    title: str(x.title, 200, true),
    description: str(x.description, 6000),
  };
  if (kind === "content")
    return {
      ...basic,
      button: str(x.button, 60),
      event_slug: x.event_slug ? slug(x.event_slug) : "",
      product_slug: x.product_slug ? slug(x.product_slug) : "",
      kind: choice(
        x.kind,
        ["page", "article", "announcement", "programme"],
        "page",
      ),
      body: str(x.body, 30000),
      hero_image: mediaUrl(x.hero_image),
      form_slug: x.form_slug ? slug(x.form_slug) : "",
      link_slug: x.link_slug ? slug(x.link_slug) : "",
    };
  if (kind === "forms")
    return { ...basic, unlisted: yesno(x.unlisted), fields: fields(x.fields,true), ...(x.source_form ? {source_form:choice(x.source_form,["free-business-audit","analyst-application","internship-application","consulting-inquiry"])} : {}) };
  if (kind === "products")
    return {
      ...basic,
      delivery_minor: integer(x.delivery_minor ?? 0, 0, 100_000_000),
      price_minor: integer(x.price_minor, 0, 100_000_000_000),
      currency: choice(x.currency, ["NGN"], "NGN"),
      kind: choice(x.kind, ["physical", "digital", "service"], "physical"),
      available: yesno(x.available),
      stock_quantity:
        x.stock_quantity == null ? null : integer(x.stock_quantity, 0, 1000000),
      hero_image: mediaUrl(x.hero_image),
    };
  if (kind === "events") {
    const start_at = time(x.start_at),
      end_at = time(x.end_at);
    if (
      Date.parse(end_at) <= Date.parse(start_at) ||
      Date.parse(end_at) - Date.parse(start_at) > 7 * 86400000
    )
      fail(400, "Event end must follow start (max 7 days)");
    let recurrence: any = null;
    if (x.recurrence) {
      const r = obj(x.recurrence);
      recurrence = {
        frequency: choice(r.frequency, ["weekly", "monthly"]),
        interval: integer(r.interval, 1, 12),
        count: integer(r.count, 1, 52),
      };
    }
    return {
      ...basic,
      start_at,
      end_at,
      timezone: zone(x.timezone),
      venue: str(x.venue, 500),
      private_link: mediaUrl(x.private_link),
      category: str(x.category, 120),
      registration_open: yesno(x.registration_open),
      capacity: x.capacity == null ? null : integer(x.capacity, 1, 100000),
      recurrence,
      registration_fields:
        Array.isArray(x.registration_fields) &&
        x.registration_fields.length === 0
          ? []
          : x.registration_fields
            ? fields(x.registration_fields)
            : [],
      hero_image: mediaUrl(x.hero_image),
    };
  }
  if (kind === "booking-types") {
    if (
      !Array.isArray(x.availability) ||
      !x.availability.length ||
      x.availability.length > 35
    )
      fail(400, "Add 1–35 availability windows");
    const availability = x.availability.map((v: any) => {
      const y = obj(v);
      const start = clock(y.start),
        end = clock(y.end);
      if (end <= start) fail(400, "Availability end must follow start");
      return { weekday: integer(y.weekday, 0, 6), start, end };
    });
    return {
      ...basic,
      duration_minutes: integer(x.duration_minutes, 5, 240),
      timezone: zone(x.timezone),
      availability,
    };
  }
  return fail(404, "Unknown resource");
}
export function validateAnswers(fields: any[], answers: unknown) {
  const a = obj(answers);
  if (Object.keys(a).some((k) => !fields.some((f) => f.id === k)))
    fail(400, "Unknown answer field");
  const result: Record<string, any> = {};
  for (const f of fields) {
    let v = a[f.id];
    if (v === undefined || v === null || v === "") {
      if (f.required) fail(400, "Required field: " + f.label);
      continue;
    }
    if (f.type === "checkbox") {
      if (typeof v !== "boolean" || (f.required && !v))
        fail(400, "Required checkbox: " + f.label);
    } else if (f.type === "number") {
      if (typeof v !== "number" || !Number.isFinite(v))
        fail(400, "Invalid number: " + f.label);
    } else if (f.type === "email") v = email(v);
    else if (f.type === "phone") v = phone(v);
    else if(f.type==="url"){v=str(v,500,true);try{const u=new URL(v);if(!["https:","http:"].includes(u.protocol))throw Error();}catch{fail(400,"Invalid URL: "+f.label);}}
    else if (f.type === "select") {
      if (!f.options?.includes(v)) fail(400, "Invalid option: " + f.label);
    } else v = str(v, f.type === "textarea" ? 6000 : 500, f.required);
    result[f.id] = v;
  }
  return result;
}
