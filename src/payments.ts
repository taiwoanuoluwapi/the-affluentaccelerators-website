import { createHmac, timingSafeEqual } from "node:crypto";
import { Database, Query, one } from "./db.js";
import { audit } from "./services.js";
import { fail, obj, uuid, ref, integer, str } from "./validate.js";
/** Local-only Paystack-shaped TEST simulator. No production/test API network
 * calls, card data, payment link, real charge or provider receipt. */
export function simulateEvent(o: any, secret: string) {
  const payload = {
    event: "charge.success",
    data: {
      id: "TEST_" + o.id,
      reference: "TEST_" + o.reference,
      amount: Number(o.amount_minor),
      currency: o.currency,
      status: "success",
    },
  };
  const raw = JSON.stringify(payload);
  return {
    raw,
    signature: createHmac("sha512", secret).update(raw).digest("hex"),
  };
}
const compare = (a: string, b: string) =>
  /^[0-9a-f]{128}$/.test(a) &&
  /^[0-9a-f]{128}$/.test(b) &&
  timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
export async function verifySimulatorEvent(
  tx: Query,
  orderId: string,
  raw: string,
  signature: string,
  secret: string,
  actor: string,
) {
  const expected = createHmac("sha512", secret).update(raw).digest("hex");
  if (!compare(signature, expected)) fail(401, "Invalid test signature");
  const p = JSON.parse(raw);
  if (p.event !== "charge.success" || p.data?.status !== "success")
    fail(400, "Unsupported simulator event");
  const o = await one<any>(tx, "select * from orders where id=$1 for update", [
    uuid(orderId),
  ]);
  if (!o) fail(404, "Order not found");
  if (
    p.data.id !== "TEST_" + o!.id ||
    p.data.reference !== "TEST_" + o!.reference ||
    p.data.amount !== Number(o!.amount_minor) ||
    p.data.currency !== o!.currency
  )
    fail(409, "Test payment does not match the exact order.");
  const already = await one<any>(
    tx,
    "select event_id from payment_events where event_id=$1",
    [p.data.id],
  );
  if (already) {
    if (o!.status !== "paid_test")
      fail(409, "Order no longer in paid test state.");
    return o;
  }
  if (Date.parse(o!.created_at) + 1800000 <= Date.now())
    fail(409, "Order hold expired.");
  if (o!.status !== "pending_test")
    fail(409, "Order is not awaiting a test payment.");
  await tx.query(
    "insert into payment_events(event_id,order_id,provider,reference,amount_minor,currency,status) values($1,$2,'paystack_test_simulator',$3,$4,$5,'success')",
    [p.data.id, o!.id, p.data.reference, p.data.amount, p.data.currency],
  );
  const changed = await one<any>(
    tx,
    "update orders set status='paid_test',provider_ref=$2,revision=gen_random_uuid(),updated_at=now() where id=$1 returning *",
    [o!.id, p.data.reference],
  );
  await audit(tx, actor, "simulated_payment", "orders", o!.id, {
    provider: "paystack_test_simulator",
    amount_minor: p.data.amount,
    currency: p.data.currency,
  });
  return changed;
}
export async function payTest(
  db: Database,
  id: string,
  input: unknown,
  actor: string,
  secret: string | null,
) {
  if (!secret)
    fail(503, "Test payment simulation not configured. No payment was made.");
  const b = obj(input);
  if (b.confirmed !== true) fail(400, "Confirm synthetic payment simulation.");
  return db.transaction(async (tx) => {
    const o = await one<any>(
      tx,
      "select * from orders where id=$1 for update",
      [uuid(id)],
    );
    if (!o) fail(404, "Order not found");
    if (uuid(b.revision) !== o!.revision) fail(409, "Order changed.");
    const event = simulateEvent(o, secret!);
    const changed = await verifySimulatorEvent(
      tx,
      id,
      event.raw,
      event.signature,
      secret!,
      actor,
    );
    return {
      ...changed,
      amount_minor: Number(changed!.amount_minor),
      checkout_mode: "test_only",
      live_payment: false,
    };
  });
}

export async function refundTest(
  db: Database,
  id: string,
  input: unknown,
  actor: string,
  secret: string | null,
) {
  if (!secret)
    fail(503, "Test payment simulation not configured. No refund was made.");
  const b = obj(input);
  if (b.confirmed !== true) fail(400, "Confirm synthetic refund simulation.");
  return db.transaction(async (tx) => {
    const o = await one<any>(
      tx,
      "select * from orders where id=$1 for update",
      [uuid(id)],
    );
    if (!o) fail(404, "Order not found");
    if (uuid(b.revision) !== o!.revision || o!.status !== "paid_test")
      fail(409, "Order is not a paid synthetic order or changed.");
    const eventId = "REFUND_TEST_" + o!.id,
      reference = "REFUND_TEST_" + o!.reference;
    await tx.query(
      "insert into payment_events(event_id,order_id,provider,reference,amount_minor,currency,status) values($1,$2,'paystack_test_simulator',$3,$4,$5,'refund_processed')",
      [eventId, id, reference, o!.amount_minor, o!.currency],
    );
    const changed = await one<any>(
      tx,
      "update orders set status='refunded_test',revision=gen_random_uuid(),updated_at=now() where id=$1 returning *",
      [id],
    );
    await audit(tx, actor, "simulated_refund", "orders", id, {
      provider: "paystack_test_simulator",
      amount_minor: Number(o!.amount_minor),
      currency: o!.currency,
    });
    return {
      ...changed,
      amount_minor: Number(changed!.amount_minor),
      checkout_mode: "test_only",
      live_payment: false,
    };
  });
}
