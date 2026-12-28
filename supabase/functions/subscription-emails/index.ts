// @deno-types="npm:@types/nodemailer@7.0.12"
import nodemailer from "npm:nodemailer@8.0.11";
import { compose, type Job } from "./message.ts";

function secret(key: string) {
  const value = Deno.env.get(key)?.trim();
  if (!value) throw Error("Missing " + key);
  return value;
}
async function rpc(name: string, body: Record<string, unknown> = {}) {
  const key = secret("SUPABASE_SERVICE_ROLE_KEY");
  const res = await fetch(secret("SUPABASE_URL") + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error("Database request failed");
  return res;
}
Deno.serve(async (req) => {
  const auth = Deno.env.get("MENU_CRON_SECRET");
  if (
    req.method !== "POST" ||
    !auth ||
    auth.length < 32 ||
    req.headers.get("x-menu-cron") !== auth
  )
    return new Response(null, { status: 403 });
  const start = Date.now();
  let sent = 0;
  try {
    const user = secret("MENU_GMAIL_USER");
    const phone = secret("MENU_SALES_WHATSAPP").replace(/[\s()+-]/g, "");
    if (!/^[1-9]\d{7,14}$/.test(phone)) throw Error("Invalid sales number");
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass: secret("MENU_GMAIL_APP_PASSWORD") },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    while (sent < 10 && Date.now() - start < 40000) {
      const [job]: Job[] = await (await rpc("claim_subscription_email")).json();
      if (!job) break;
      let delivered = false;
      try {
        if (!/^[^\s,;<>@]+@[^\s,;<>@]+\.[^\s,;<>@]+$/.test(job.recipient))
          throw Error("Invalid recipient");
        const result = await transport.sendMail({
          from: { name: "MenuPetal", address: user },
          to: { name: "", address: job.recipient },
          messageId:
            "<menupetal-plan-" + job.job + "@" + user.split("@")[1] + ">",
          ...compose(job, phone, user),
        });
        delivered = result.accepted.length === 1;
      } finally {
        await rpc("finish_subscription_email", {
          job: job.job,
          token: job.token,
          delivered,
        });
      }
      if (!delivered) throw Error("SMTP rejected");
      sent++;
    }
    return Response.json({ sent });
  } catch {
    console.error(
      "Subscription email worker failed. Check secrets, queue and SMTP availability.",
    );
    return Response.json(
      { sent, error: "Email processing failed" },
      { status: 502 },
    );
  }
});
