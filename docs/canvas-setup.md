# Canvas import: setup

Students can connect their school's Canvas account in **Classes & homework**. Their current classes and assignments then show up on their own, and update automatically.

How it works:

- The student makes a Canvas "access token" themselves (Canvas → Account → Settings → New Access Token). This needs no school or IT approval.
- The app sends the token once, to the `canvas` Edge Function. The function checks it with Canvas, encrypts it (AES-GCM), and saves it in `canvas_connections`. The token is never sent back to the browser and never logged.
- The function reads the student's active courses and their assignments, and saves them in the same `classes` and `assignments` tables as manual entries (`source = 'canvas'`, with Canvas's id in `external_id`). Updating again changes those rows instead of adding copies.
- What the student changes stays: a class's color and meeting times, and an assignment's status. New assignments that were already submitted in Canvas start as "Done".
- The tracker updates from Canvas when it opens if the last update was more than 6 hours ago. Students can also tap **Update now**.
- **Disconnect** deletes the saved token. Students can also choose to remove the classes and homework that came from Canvas. Their own classes are never touched.

## Setup steps (once)

1. **Make the table.** In Supabase, open SQL Editor → New query, paste `supabase/migrations/20261227000000_canvas_connections.sql`, and click Run.
2. **Make the encryption key.** Run this on any computer and copy the result:

   ```bash
   openssl rand -base64 32
   ```

   In Supabase, open Edge Functions → Secrets and add it as `CANVAS_TOKEN_KEY`. Keep it secret, and don't change it later: if it changes, saved connections can't be read and students have to connect again.
3. **Deploy the function.** With the Supabase CLI:

   ```bash
   supabase functions deploy canvas
   ```

   Or in the dashboard: Edge Functions → Deploy a new function → name it `canvas`, and paste `supabase/functions/canvas/index.ts` together with `supabase/functions/_shared/http.ts`.
4. **Try it** with your own Canvas account: open Classes & homework, tap **Connect Canvas**, and follow the steps.

Until steps 1–3 are done, the Connect Canvas card simply doesn't show, so the app works as before.

## Limits

- Up to 30 active courses, and up to 400 assignments per course.
- Assignments due more than 45 days ago, and unpublished ones, are skipped.
- Only Canvas sites on public web addresses work (for example `myschool.instructure.com` or `canvas.myschool.edu`).
