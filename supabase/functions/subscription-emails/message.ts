import { plans, rupees } from "../_shared/plans.ts";

const subjects = {
  activated: "Your MenuPetal plan is active",
  renewed: "Your MenuPetal plan has been renewed",
  week: "Your MenuPetal plan expires in 7 days",
  three: "Your MenuPetal plan expires in 3 days",
  tomorrow: "Your MenuPetal plan expires tomorrow",
  expired: "Your MenuPetal plan has expired",
};
export type Job = {
  job: number;
  token: string;
  business: string;
  recipient: string;
  tier: string;
  expiry: string;
  event_name: keyof typeof subjects;
};
function escape(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
export function compose(job: Job, phone: string, support: string) {
  const plan = plans.find((p) => p.id === job.tier);
  if (!plan || !Object.hasOwn(subjects, job.event_name))
    throw Error("Invalid subscription event");
  const subject = subjects[job.event_name];
  const date =
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "long",
      timeStyle: "short",
    }).format(new Date(job.expiry)) + " IST";
  const expired = job.event_name === "expired";
  const receipt = ["activated", "renewed"].includes(job.event_name);
  const intro = receipt
    ? "Your payment has been verified. Open Overview in MenuPetal to check your publication status."
    : expired
      ? "Public access has paused. Your menu is saved. Renew to restore access using your existing QR code."
      : "Renew before expiry to keep your published menu available through the same QR code.";
  const pricing = rupees(plan.month) + " monthly";
  const link =
    "https://wa.me/" +
    phone +
    "?text=" +
    encodeURIComponent(
      "Hi MenuPetal, I’d like to renew " +
        plan.name +
        " for " +
        job.business +
        ". Please send UPI payment details.",
    );
  const greeting = "Hi " + job.business + ",";
  const period = (expired ? "Expired on " : "Access until ") + date;
  const action = "Renew via WhatsApp";
  const text = [
    subject,
    greeting,
    intro,
    plan.name,
    period,
    "Renewal options",
    pricing,
    action,
    link,
    "No automatic deductions. For help, email " + support,
    "Team MenuPetal",
  ].join("\n\n");
  const html = `<!doctype html><html lang="en"><body style="margin:0;padding:24px 12px;background:#fff7ed;color:#221f1c;font:16px/1.6 Arial,sans-serif"><div style="max-width:520px;margin:auto;background:white;padding:24px;border:1px solid #ede1d8;border-radius:20px"><strong style="color:#bc400c;font-size:22px">MenuPetal</strong><h1 style="font-size:24px;line-height:1.3">${subject}</h1><p>${escape(greeting)}</p><p>${intro}</p><div style="padding:16px;background:#fff7ed;border-radius:12px"><strong>${escape(plan.name)}</strong><br>${period}<br>Renew for ${pricing}</div><p style="margin:26px 0"><a style="display:inline-block;padding:12px 18px;background:#bc400c;color:white;font-weight:bold;text-decoration:none;border-radius:12px" href="${escape(link)}">${action}</a></p><p>No automatic deductions. For help, email <a href="mailto:${escape(support)}">${escape(support)}</a>.</p><p>Team MenuPetal</p></div></body></html>`;
  return { subject, text, html };
}
