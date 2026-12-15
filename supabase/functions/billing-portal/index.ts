// Opens Stripe's customer portal, where a subscriber can cancel, change their
// card or download receipts.
import { SITE_URL, getRow, getUser, json, preflight, stripe } from "../_shared/common.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  try {
    const user = await getUser(req);
    if (!user) return json({ error: "Please log in first." }, 401);
    const row = await getRow(user.id);
    if (!row?.stripe_customer_id) return json({ error: "No subscription found." }, 404);
    const portal = await stripe.billingPortal.sessions.create({
      customer: row.stripe_customer_id,
      return_url: `${SITE_URL}/checkout-done.html?status=portal`,
    });
    return json({ url: portal.url });
  } catch (e) {
    console.error("billing-portal failed:", (e as Error).message);
    return json({ error: "Couldn't open your subscription settings. Please try again." }, 500);
  }
});
