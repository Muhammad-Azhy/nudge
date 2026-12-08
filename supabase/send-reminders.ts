// Supabase Edge Function "send-reminders". Called every minute by pg_cron (see notify.sql).
// Reads the reminder list the app uploaded and sends any that are due as a Web Push notification.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT")!, Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET")) return new Response("no", { status: 401 });
  const now = Date.now();
  const { data: rows, error } = await sb.from("items").select("space,kind,id,data")
    .in("kind", ["remind", "push", "sent"]).eq("deleted", false);
  if (error) return new Response(error.message, { status: 500 });

  const spaces = new Map<string, { remind?: any; push?: any; sent?: any }>();
  for (const r of rows ?? []) {
    const s = spaces.get(r.space) ?? {};
    (s as any)[r.kind] = r.data;
    spaces.set(r.space, s);
  }
  let sentCount = 0;
  for (const [space, s] of spaces) {
    const sub = s.push?.sub;
    const items: any[] = s.remind?.items ?? [];
    if (!sub || !items.length) continue;
    const done = new Set<string>(s.sent?.ids ?? []);
    // due now, but not older than 10 minutes (so a late run never floods old alerts)
    const due = items.filter((i) => i.at <= now && i.at > now - 10 * 60000 && !done.has(i.id + ":" + i.at));
    for (const i of due) {
      try {
        await webpush.sendNotification(sub, JSON.stringify({ title: i.title, body: i.body, tag: i.id }), { TTL: 600 });
        done.add(i.id + ":" + i.at); sentCount++;
      } catch (e: any) {
        if (e.statusCode === 404 || e.statusCode === 410) { // phone unsubscribed
          await sb.from("items").update({ deleted: true }).match({ space, kind: "push", id: "sub" });
          break;
        }
        console.error("push failed", e.statusCode, e.body);
      }
    }
    if (due.length) {
      const keep = [...done].filter((k) => Number(k.split(":").pop()) > now - 24 * 3600000);
      await sb.from("items").upsert({ space, kind: "sent", id: "log", data: { ids: keep }, deleted: false, updated_at: new Date().toISOString() });
    }
  }
  return new Response(JSON.stringify({ sent: sentCount }), { headers: { "content-type": "application/json" } });
});
