// Starts a $3.99/month FirstGen Plus checkout on Stripe's hosted page and
// returns its URL. Called by the app with the student's access token.
import { ACTIVE, SITE_URL, getRow, getUser, json, preflight, stripe, upsertRow } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "Please log in first." }, 401);

    const row = await getRow(user.id);
    if (row && ACTIVE.has(row.status ?? "")) return json({ already: true });

    let customer = row?.stripe_customer_id ?? null;
    if (!customer) {
      const c = await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } });
      customer = c.id;
      await upsertRow({ user_id: user.id, stripe_customer_id: customer });
    }

    const trialDays = Number(Deno.env.get("TRIAL_DAYS") ?? 0);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: user.id,
      line_items: [{ price: Deno.env.get("STRIPE_PRICE_ID")!, quantity: 1 }],
      subscription_data: {
        metadata: { user_id: user.id },
        ...(trialDays > 0 ? { trial_period_days: trialDays } : {}),
      },
      allow_promotion_codes: true,
      success_url: `${SITE_URL}/checkout-done.html?status=success`,
      cancel_url: `${SITE_URL}/checkout-done.html?status=canceled`,
    });
    return json({ url: session.url });
  } catch (e) {
    console.error("create-checkout failed:", (e as Error).message);
    return json({ error: "Couldn't start checkout. Please try again." }, 500);
  }
});
