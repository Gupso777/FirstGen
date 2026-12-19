// Stripe calls this whenever a subscription starts, renews, changes or ends.
// It is the only thing that writes to public.subscriptions.
// Deploy with --no-verify-jwt: Stripe has no Supabase login; the Stripe
// signature check below is what proves the call is real.
import Stripe from "npm:stripe@17.7.0";
import { findUserByCustomer, stripe, upsertRow } from "../_shared/common.ts";

const crypto = Stripe.createSubtleCryptoProvider();

// Stripe can deliver events out of order, so never trust the copy inside the
// event: always fetch the subscription's current state before saving it.
async function syncById(id: string) {
  await sync(await stripe.subscriptions.retrieve(id));
}

async function sync(sub: Stripe.Subscription) {
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const userId = sub.metadata?.user_id || (await findUserByCustomer(customer));
  if (!userId) {
    console.error("No FirstGen user for subscription", sub.id);
    return;
  }
  const item = sub.items?.data?.[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  // Newer Stripe API versions keep the period end on the item instead of the subscription.
  const periodEnd = (sub as unknown as { current_period_end?: number }).current_period_end ?? item?.current_period_end;
  await upsertRow({
    user_id: userId,
    stripe_customer_id: customer,
    stripe_subscription_id: sub.id,
    status: sub.status,
    price_id: item?.price?.id ?? null,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: !!sub.cancel_at_period_end,
  });
}

Deno.serve(async (req) => {
  const signature = req.headers.get("Stripe-Signature");
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      body, signature ?? "", Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "", undefined, crypto,
    );
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as Stripe.Checkout.Session;
        if (s.mode === "subscription" && s.subscription) {
          const id = typeof s.subscription === "string" ? s.subscription : s.subscription.id;
          await syncById(id);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncById((event.data.object as Stripe.Subscription).id);
        break;
    }
    return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
  } catch (e) {
    console.error("stripe-webhook failed:", event.type, (e as Error).message);
    return new Response("Webhook error", { status: 500 }); // Stripe retries
  }
});
