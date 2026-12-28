import { createClient } from "npm:@supabase/supabase-js@2.89.0";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const reply = (status: number, error?: string) =>
  Response.json(error ? { error } : { deleted: true }, { status, headers });
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return reply(405, "POST required.");
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return reply(401, "Sign in again.");
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const options = {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    };
    const auth = createClient(
      url,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      options,
    ).auth;
    const {
      data: { user },
      error,
    } = await auth.getUser(token);
    if (error || !user?.email) return reply(401, "Sign in again.");
    const body = await req.json().catch(() => null);
    if (
      body?.confirmation !== "DELETE" ||
      typeof body.password !== "string" ||
      !body.password
    )
      return reply(400, "Enter your password and type DELETE.");
    // Verify the caller again. Never accept an account ID or storage path from the request.
    const verified = await auth.signInWithPassword({
      email: user.email,
      password: body.password,
    });
    if (verified.error || verified.data.user?.id !== user.id)
      return reply(
        403,
        "Could not confirm your password. Check it and try again.",
      );
    const admin = createClient(
      url,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      options,
    );
    // Storage ownership blocks hard deletion in Auth. Remove only the caller's menu media.
    for (;;) {
      const { data, error } = await admin.rpc("account_media_paths", {
        account: user.id,
      });
      if (error || !Array.isArray(data))
        return reply(500, "Could not check uploaded images. Contact support.");
      if (!data.length) break;
      const removed = await admin.storage
        .from("menu-media")
        .remove(data.map((row) => row.path));
      if (removed.error || !removed.data?.length)
        return reply(
          500,
          "Could not finish removing uploaded images. Contact support.",
        );
    }
    const deletion = await admin.auth.admin.deleteUser(user.id);
    if (deletion.error)
      return reply(
        500,
        "Account deletion failed. Some images may have been removed. Contact support.",
      );
    return reply(200);
  } catch {
    return reply(
      500,
      "Could not complete account deletion. Contact support before retrying.",
    );
  }
});
