import { Link } from "react-router-dom";
import { useState, useEffect, useReducer } from "react";
import { Check, LockKeyhole } from "lucide-react";
import { Button } from "./components/ui/button";
import { plans, rupees } from "./site";
import {
  active,
  canOrder,
  dateLabel,
  scheduled,
  starterActive,
  type Access,
} from "./billingUtils";
import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import type { Restaurant } from "./data";

export function orderingFields(
  f: FormData,
  errors: Record<string, string>,
  r?: Restaurant,
) {
  const unlocked = canOrder(r?.access);
  const enabled = unlocked && f.get("ordering_enabled") === "whatsapp";
  const delivery = f.has("delivery_enabled"),
    pickup = f.has("pickup_enabled");
  const upi = String(f.get("takeaway_upi") || "").trim();
  if (
    enabled &&
    pickup &&
    upi &&
    !/^[a-z0-9][a-z0-9._-]{1,127}@[a-z0-9]{2,64}$/i.test(upi)
  )
    errors.takeaway_upi = "Enter a valid UPI ID.";
  if (
    enabled &&
    pickup &&
    !upi &&
    (!r?.ordering_enabled || !r.pickup_enabled || r.takeaway_upi)
  )
    errors.takeaway_upi = "Enter your business UPI ID for takeaway.";
  const raw = String(f.get("order_whatsapp") || "").trim();
  const number = parsePhoneNumberFromString(raw, { extract: false });
  if (enabled && (!raw.startsWith("+") || !number?.isPossible() || number.ext))
    errors.order_whatsapp =
      "Enter a WhatsApp number with its country code, starting with +.";
  if (enabled && !delivery && !pickup && !f.has("custom_orders"))
    errors.pickup_enabled = "Choose at least one order type.";
  function amount(key: string) {
    const raw = String(f.get(key) || "0");
    if (enabled && !/^\d{1,10}(\.\d{1,2})?$/.test(raw))
      errors[key] =
        "Enter a non-negative amount with up to two decimal places.";
    return Number(raw);
  }
  const description =
    String(f.get("business_description") || "").trim() || null;
  return {
    ...(description || r?.business_description
      ? { business_description: description }
      : {}),
    ...(enabled
      ? {
          ordering_enabled: true,
          order_whatsapp: number?.number,
          delivery_enabled: delivery,
          pickup_enabled: pickup,
          ...(pickup && upi ? { takeaway_upi: upi } : {}),
          delivery_fee: delivery ? amount("delivery_fee") : 0,
          minimum_order: amount("minimum_order"),
          custom_orders: f.has("custom_orders"),
        }
      : unlocked && r?.ordering_enabled
        ? { ordering_enabled: false }
        : {}),
  };
}

const plus = plans.find((plan) => plan.ordering)!;
const billing = "/dashboard/billing";

function PlanBanner({ access }: { access?: Access }) {
  const tier = plans.find((plan) => plan.id === access?.plan);
  const status = !access
    ? "Draft"
    : access.suspended
      ? "Suspended"
      : scheduled(access)
        ? "Scheduled"
        : active(access)
          ? "Active"
          : "Expired";
  const name = access?.complimentary
    ? "Complimentary Access"
    : tier
      ? "MenuPetal " + tier.name
      : "Free";
  const action =
    status === "Expired"
      ? "Renew Plan"
      : !tier && !access?.suspended
        ? "View upgrade options"
        : "Manage Plan";
  let description =
    "Your restaurant menu is being prepared. Upgrade to publish your menu and unlock additional features.";
  if (access) {
    if (status === "Active") {
      description = canOrder(access)
        ? "Publish your menu and choose whether to accept WhatsApp requests."
        : "Publish your digital menu and share its QR code. WhatsApp ordering requires Plus.";
    } else if (starterActive(access)) {
      description =
        "Starter keeps your public menu available until " +
        dateLabel(access.starter_until) +
        ". WhatsApp ordering is unavailable.";
    } else {
      description =
        "Public menu access and WhatsApp ordering are unavailable. Your menu and settings are saved.";
    }
  }
  return (
    <section
      aria-label="Current plan"
      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-orange-200 bg-orange-50 p-4 sm:p-5"
    >
      <div className="min-w-0 flex-1 basis-80 space-y-1">
        <p className="text-sm">Current plan</p>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl">{name}</h2>
          <span
            className={
              "rounded-full px-3 py-1 text-xs font-semibold " +
              (status === "Active"
                ? "bg-green-100 text-green-900"
                : status === "Expired" || status === "Suspended"
                  ? "bg-red-100 text-red-900"
                  : "bg-orange-100 text-orange-900")
            }
          >
            {status}
          </span>
        </div>
        {access && (
          <p className="text-sm font-semibold">
            {access.complimentary && tier && tier.name + " features · "}
            {scheduled(access) && "Starts " + dateLabel(access.starts) + " · "}
            {access.expires
              ? (status === "Expired" ? "Expired on " : "Expires ") +
                dateLabel(access.expires)
              : "No expiry"}
          </p>
        )}
        <p className="text-sm">{description}</p>
      </div>
      <Button asChild variant="outline">
        <Link
          to={
            status === "Expired" && tier
              ? billing + "?upgrade=" + tier.id
              : billing
          }
        >
          {action}
        </Link>
      </Button>
    </section>
  );
}

function LockedOrdering({ upgrade }: { upgrade: boolean }) {
  return (
    <section className="card space-y-4">
      <div className="flex items-center gap-3">
        <LockKeyhole aria-hidden className="shrink-0 text-orange-700" />
        <h2>WhatsApp ordering is locked</h2>
      </div>
      <p>
        Confirm prepaid takeaway orders and receive delivery and custom
        enquiries on WhatsApp.
      </p>
      <ul className="profile-grid text-sm">
        {[
          "Takeaway UPI payments and receipts",
          "Delivery enquiries",
          "Custom cake, catering and bulk orders",
          "Pre-filled WhatsApp order messages",
        ].map((label) => (
          <li key={label} className="flex items-start gap-2">
            <Check aria-hidden size={18} className="shrink-0 text-orange-700" />
            {label}
          </li>
        ))}
      </ul>
      {upgrade && (
        <Button asChild className="max-w-full text-center">
          <Link to={billing + "?upgrade=" + plus.id}>
            Explore MenuPetal {plus.name} – {rupees(plus.month)}/month
          </Link>
        </Button>
      )}
    </section>
  );
}

export function OrderingSettings({
  r,
  enabled,
  toggle,
  errors,
}: {
  r?: Restaurant;
  enabled: boolean;
  toggle: (on: boolean) => void;
  errors: Record<string, string>;
}) {
  // Re-evaluate access when a term starts or expires while the form stays open.
  const [pickup, selectPickup] = useState(r?.pickup_enabled ?? true);
  const [tick, refresh] = useReducer((n) => n + 1, 0);
  const access = r?.access;
  useEffect(() => {
    const now = Date.now();
    const next = Math.min(
      ...[access?.starts, access?.expires, access?.starter_until]
        .map((date) => Date.parse(date || ""))
        .filter((time) => time > now),
    );
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(
      refresh,
      Math.min(next - now + 1, 2147483647),
    );
    return () => window.clearTimeout(timer);
  }, [access, tick]);
  function error(key: string) {
    return (
      errors[key] && (
        <small className="block text-red-700" role="alert">
          {errors[key]}
        </small>
      )
    );
  }
  return (
    <>
      <PlanBanner access={access} />
      {!canOrder(access) ? (
        <LockedOrdering
          upgrade={!access || (active(access) && !canOrder(access))}
        />
      ) : (
        <section className="card space-y-4">
          <h2>WhatsApp ordering</h2>
          <p className="text-sm">
            Verify takeaway payments in WhatsApp Orders. Delivery and custom
            requests open in WhatsApp.
          </p>
          <fieldset className="profile-grid order-modes">
            <legend className="mb-2 font-semibold">
              Accept WhatsApp requests?
            </legend>
            {[false, true].map((on) => (
              <label
                key={String(on)}
                className={
                  "flex items-start rounded-xl p-4 gap-3 cursor-pointer border " +
                  (on === enabled ? "bg-orange-50 border-orange-600" : "")
                }
              >
                <input
                  type="radio"
                  name="ordering_enabled"
                  value={on ? "whatsapp" : "browse"}
                  checked={enabled === on}
                  onChange={() => toggle(on)}
                />
                <span>
                  {on ? "Enable WhatsApp ordering" : "Browse only"}
                  <small className="block font-normal mt-1">
                    {on
                      ? "Choose takeaway, delivery or custom requests."
                      : "Customers can browse products and prices without a cart."}
                  </small>
                </span>
              </label>
            ))}
          </fieldset>
          <div hidden={!enabled} className="space-y-4">
            <label className="block">
              Business WhatsApp number *
              <input
                type="tel"
                name="order_whatsapp"
                defaultValue={r?.order_whatsapp || r?.phone || ""}
                placeholder="+ country code and number"
                aria-invalid={!!errors.order_whatsapp}
              />
              {error("order_whatsapp")}
            </label>
            <p className="text-sm">
              Use a public business number with the country code. Customers can
              see this number on your published menu.
            </p>
            <div className="flex flex-wrap gap-5">
              <label>
                <input
                  type="checkbox"
                  name="pickup_enabled"
                  checked={pickup}
                  onChange={(e) => selectPickup(e.target.checked)}
                />{" "}
                Takeaway
              </label>
              <label>
                <input
                  type="checkbox"
                  name="delivery_enabled"
                  defaultChecked={r?.delivery_enabled}
                />{" "}
                Delivery
              </label>
            </div>
            {error("pickup_enabled")}
            <div hidden={!pickup}>
              <label>
                Business UPI ID for takeaway
                <input
                  name="takeaway_upi"
                  defaultValue={r?.takeaway_upi || ""}
                  placeholder="business@bank"
                  maxLength={193}
                />
              </label>
              {error("takeaway_upi")}
              <p className="text-sm">
                Customers pay this public UPI ID in advance. Takeaway requires
                INR and a saved UPI ID. Verify bank credits under WhatsApp
                Orders.
              </p>
            </div>
            <div className="profile-grid">
              <label>
                Estimated delivery charge
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  name="delivery_fee"
                  defaultValue={r?.delivery_fee ?? 0}
                />
                {error("delivery_fee")}
              </label>
              <label>
                Minimum order
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  name="minimum_order"
                  defaultValue={r?.minimum_order ?? 0}
                />
                {error("minimum_order")}
              </label>
            </div>
            <p className="text-sm">
              Enter amounts in your menu currency. Delivery fees don’t count
              toward the minimum order. Set the minimum to 0 to accept any
              amount. Set the delivery fee to 0 for free delivery.
            </p>
            <label className="block">
              <input
                type="checkbox"
                name="custom_orders"
                defaultChecked={r?.custom_orders}
              />{" "}
              Allow custom order requests
            </label>
            <p className="text-sm">
              Customers can ask for something special, like a birthday cake. You
              reply on WhatsApp with the price and whether you can make it.
            </p>
          </div>
        </section>
      )}
    </>
  );
}
