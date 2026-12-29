import { plans, rupees } from "./site";
export type Payee = { upi: string; payee: string };
export type PaymentInfo = {
  plan: string;
  months: number;
  amount: number;
  reference: string;
  submitted_at: string;
};
export function planName(plan: string) {
  return (
    plans.find((p) => p.id === plan)?.name ??
    (plan === "legacy" ? "Free" : "Free")
  );
}
export function dateLabel(date?: string | null) {
  return date
    ? new Date(date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
}
export const periodName = (months: number) =>
  months === 12 ? "Yearly" : "Monthly";

export type Access = {
  plan: string;
  expires: string | null;
  suspended: boolean;
  starts?: string | null;
  source?: "legacy" | "admin_granted" | "upi_verified";
  complimentary?: boolean;
  starter_until?: string | null;
  starter_end?: string | null;
  credit?: number;
  prepaid_seconds?: number;
  cancel_at_end?: boolean;
};
export const scheduled = (a?: Access | null) =>
  !!a?.starts && Date.parse(a.starts) > Date.now();
export const active = (a?: Access | null) =>
  !!a &&
  !a.suspended &&
  !scheduled(a) &&
  (!a.expires || Date.parse(a.expires) > Date.now());
export const starterActive = (a?: Access | null) =>
  !!a?.starter_until &&
  !a.suspended &&
  Date.parse(a.starter_until) > Date.now();
export const menuActive = (a?: Access | null) => active(a) || starterActive(a);
export const canOrder = (a?: Access | null) =>
  active(a) && plans.some((p) => p.id === a?.plan && p.ordering);
export const accessName = (a?: Access | null) => planName(a?.plan || "");
export const sourceLabel = (a: Access) =>
  a.plan === "legacy"
    ? "Existing account · No payment required"
    : a.source === "admin_granted"
      ? a.complimentary
        ? "Complimentary grant"
        : "Admin granted · No payment recorded for this grant"
      : a.source === "upi_verified"
        ? "Verified UPI payment"
        : "Access source unavailable";

export function paymentTerms(
  access: Access | undefined | null,
  plan: (typeof plans)[number],
) {
  const paid =
    access?.source === "upi_verified" &&
    !!access.expires &&
    Date.parse(access.expires) > Date.now();
  const renewal = paid && access?.plan === plan.id;
  const downgrade =
    paid && access?.plan === "whatsapp" && plan.id === "digital";
  const credit =
    paid && access?.plan === "digital" && plan.ordering
      ? (access.credit ?? 0)
      : 0;
  const amount = Math.round((plan.month - credit) * 100) / 100;
  const date = dateLabel(access?.expires);
  const description = renewal
    ? "Adds one month to your current expiry on " + date + "."
    : downgrade
      ? "Plus and WhatsApp ordering stay available until " +
        date +
        ". After verification, Starter begins at that expiry or on approval, whichever is later."
      : "A new month starts on payment verification." +
        (plan.ordering
          ? " You control whether to accept WhatsApp requests."
          : " Starter includes menu publishing only.");
  return { amount, credit, description, renewal, downgrade };
}

type Selection = { name: string; amount: number; renewal: boolean };

function supportMessage(
  business: string,
  access?: Access | null,

  pending?: PaymentInfo,
) {
  const greeting = "Hi MenuPetal, ";
  if (pending)
    return (
      greeting +
      `could you check the pending ${rupees(pending.amount)} payment for ${business}’s ${planName(pending.plan)} plan?`
    );
  if (access?.suspended)
    return (
      greeting +
      `how can I restore ${business}’s suspended ${planName(access.plan)} plan?`
    );
  if (access?.starter_end)
    return (
      greeting +
      `could you confirm when ${business} will switch from Plus to Starter?`
    );
  if (access?.cancel_at_end)
    return (
      greeting +
      `could you check the cancellation of ${business}’s ${planName(access.plan)} plan?`
    );
  if (access && access.plan !== "legacy")
    return (
      greeting +
      `could you check the status of ${business}’s ${planName(access.plan)} plan?`
    );
  return greeting + `how do I activate a paid plan for ${business}?`;
}

export function billingDrafts(
  business: string,
  email: string | null | undefined,
  access?: Access | null,
  selection?: Selection,
  pending?: PaymentInfo,
) {
  if (!selection || pending || access?.suspended || access?.starter_end) {
    const text = supportMessage(business, access, pending);
    return { whatsapp: text, subject: "MenuPetal billing support", body: text };
  }
  const action = selection.renewal ? "renew" : "activate";
  const title = selection.renewal ? "Renewal" : "Activation";
  const name = business.replace(/[\r\n]+/g, " ").trim();
  const details = [
    "Business: " + name,
    ...(email ? ["Registered email: " + email] : []),
    "Plan: " + selection.name,
    "Billing cycle: Monthly",
    "Amount: " + rupees(selection.amount),
  ];
  return {
    subject: `Plan ${title} Request – ${selection.name} – ${name}`,
    body: [
      "Hello MenuPetal Team,",
      "",
      `I would like to ${action} the following subscription.`,
      "",
      ...details,
      "",
      `Please share the payment details and ${title.toLowerCase()} instructions.`,
      "",
      "Thank you.",
    ].join("\r\n"),
    whatsapp: [
      `Hi MenuPetal, I’d like to ${action} my subscription.`,
      "",
      ...details,
      "",
      "Please share the UPI ID or QR code.",
    ].join("\n"),
  };
}
