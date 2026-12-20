// Supabase Edge Function: admin-users  (BRD 11: Admin panel, NFR-2)
// Runs server-side with the service role key. Only callable by a logged-in admin.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  // Identify the caller from their JWT
  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData.user) return json({ error: "Not logged in" }, 401);
  const caller = userData.user;

  const { data: callerProfile } = await admin.from("profiles").select("role").eq("id", caller.id).single();
  if (callerProfile?.role !== "admin") return json({ error: "Admins only" }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const action = body.action as string;
  const userId = body.userId as string | undefined;

  if (userId && userId === caller.id && (action === "set_status" || action === "delete")) {
    return json({ error: "You cannot disable or delete your own admin account" }, 400);
  }

  switch (action) {
    case "create": {
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.password ?? "");
      const fullName = String(body.fullName ?? "").trim();
      if (!email || password.length < 8) return json({ error: "Email and a password of at least 8 characters are required" }, 400);

      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (error) return json({ error: error.message }, 400);

      const limitMb = Number(body.storageLimitMb);
      if (limitMb > 0) {
        await admin.from("profiles").update({ storage_limit_bytes: limitMb * 1048576 }).eq("id", data.user.id);
      }
      return json({ ok: true, id: data.user.id });
    }

    case "reset_password": {
      const password = String(body.password ?? "");
      if (!userId || password.length < 8) return json({ error: "Password must be at least 8 characters" }, 400);
      const { error } = await admin.auth.admin.updateUserById(userId, { password });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    case "set_status": {
      const status = body.status === "disabled" ? "disabled" : "active";
      if (!userId) return json({ error: "userId required" }, 400);
      const { error } = await admin.auth.admin.updateUserById(userId, {
        ban_duration: status === "disabled" ? "876000h" : "none",
      });
      if (error) return json({ error: error.message }, 400);
      await admin.from("profiles").update({ status }).eq("id", userId);
      return json({ ok: true });
    }

    case "delete": {
      if (!userId) return json({ error: "userId required" }, 400);
      // Remove the user's PDF files first (database rows cascade on user delete)
      const { data: files } = await admin.storage.from("pdfs").list(userId, { limit: 1000 });
      if (files && files.length) {
        await admin.storage.from("pdfs").remove(files.map((f) => `${userId}/${f.name}`));
      }
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    default:
      return json({ error: `Unknown action: ${action}` }, 400);
  }
});
