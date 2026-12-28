import { plans } from "./site";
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
  active(a) &&
  (a?.plan === "legacy" || plans.some((p) => p.id === a?.plan && p.ordering));
export const accessName = (a?: Access | null) =>
  planName(a?.plan || "");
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
