// Vercel cron job (see vercel.json): once a day, run a tiny query on Supabase so
// the free plan never pauses the database for inactivity. Uses only the public
// anon key and URL, the same ones the app already ships.
const SUPABASE_URL = "https://egrgfbqwnxmqlejmpgdp.supabase.co";
const ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVncmdmYnF3bnhtcWxlam1wZ2RwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEzODEzMDIsImV4cCI6MjA5Njk1NzMwMn0.YgzHpXqpWoAK8mWJBebh-Mh5EAJrWdHS8ENVIZuLIw8";

module.exports = async (req, res) => {
  // When CRON_SECRET is set in Vercel, only Vercel's own cron can run this.
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false });
  }
  const key = process.env.SUPABASE_ANON_KEY || ANON_KEY;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/keep_awake`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: "{}",
    });
    const body = await r.text();
    if (!r.ok) {
      console.error("keep-awake: Supabase answered", r.status, body.slice(0, 200));
      return res.status(502).json({ ok: false, status: r.status });
    }
    return res.status(200).json({ ok: true, database_time: JSON.parse(body) });
  } catch (e) {
    console.error("keep-awake: couldn't reach Supabase:", e.message);
    return res.status(502).json({ ok: false });
  }
};
