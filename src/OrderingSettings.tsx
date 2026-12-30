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

  const delivery = f.has("delivery_enabled"),
    pickup = f.has("pickup_enabled"),
    custom = f.has("custom_orders");
  const enabled = unlocked && (pickup || delivery || custom);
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
  function amount(key: string) {
    const raw = String(f.get(key) || "0");
    if (enabled && !/^\d{1,10}(\.\d{1,2})?$/.test(raw))
      errors[key] =
        "Enter a non-negative amount with up to two decimal places.";
    return Number(raw);
  }
  const description =
    String(f.get("business_description") || "").trim() || null;
  const area = String(f.get("delivery_area") || "").trim() || null;
  const dineIn = f.has("dinein_enabled");
  return {
    // Sent only when used, so saving works before the column exists.
    ...(unlocked && (dineIn || r?.dinein_enabled)
      ? { dinein_enabled: dineIn }
      : {}),
    ...(area || r?.delivery_area ? { delivery_area: area } : {}),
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
          ...(delivery ? { delivery_fee: amount("delivery_fee") } : {}),
          ...(delivery || pickup
            ? { minimum_order: amount("minimum_order") }
            : {}),
          custom_orders: custom,
        }
      : unlocked && r?.ordering_enabled
        ? {
            ordering_enabled: false,
            pickup_enabled: false,
            delivery_enabled: false,
            custom_orders: false,
          }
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
  errors,
}: {
  r?: Restaurant;
  errors: Record<string, string>;
}) {
  // Older browse-only records may still have pickup_enabled set by default.
  const [services, setServices] = useState({
    pickup_enabled: !!(r?.ordering_enabled && r.pickup_enabled),
    delivery_enabled: !!(r?.ordering_enabled && r.delivery_enabled),
    custom_orders: !!(r?.ordering_enabled && r.custom_orders),
  });
  const {
    pickup_enabled: pickup,
    delivery_enabled: delivery,
    custom_orders: custom,
  } = services;
  const enabled = pickup || delivery || custom;
  const [dineIn, setDineIn] = useState(!!r?.dinein_enabled);
  // Re-evaluate access when a term starts or expires while the form stays open.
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
          <h2>Ordering preferences</h2>
          <fieldset>
            <legend className="text-sm mb-3">
              Choose the services you offer. Customers see only the ones you
              turn on.
            </legend>
            <div className="divide-y">
              {/* Hidden until the database has the column. */}
              {r?.dinein_enabled !== undefined && (
                <label className="flex gap-3 items-start cursor-pointer py-3">
                  <input
                    type="checkbox"
                    className="shrink-0"
                    name="dinein_enabled"
                    checked={dineIn}
                    onChange={(e) => setDineIn(e.target.checked)}
                  />
                  <span>
                    Dine-in
                    <span className="block mt-1 text-sm text-stone-600 font-normal">
                      Customers browse the menu and order with your waiter.
                    </span>
                  </span>
                </label>
              )}
              {(
                [
                  [
                    "pickup_enabled",
                    "Takeaway",
                    "Customers pay in advance by UPI. Verify the bank credit in Takeaway Orders before confirming.",
                  ],
                  [
                    "delivery_enabled",
                    "Delivery",
                    "Customers send their cart on WhatsApp. Agree on the address, delivery charges and payment in chat.",
                  ],
                  [
                    "custom_orders",
                    "Custom orders",
                    "Customers send their requirements on WhatsApp. You confirm availability, pricing and payment.",
                  ],
                ] as const
              ).map(([key, title, description]) => (
                <label
                  className="flex gap-3 items-start cursor-pointer py-3"
                  key={key}
                >
                  <input
                    type="checkbox"
                    className="shrink-0"
                    name={key}
                    checked={services[key]}
                    onChange={(e) =>
                      setServices({ ...services, [key]: e.target.checked })
                    }
                  />
                  <span>
                    {title}
                    <span className="block mt-1 text-sm text-stone-600 font-normal">
                      {description}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div hidden={!enabled} className="space-y-4">
            <div className="space-y-1">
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
                Use a public business number with the country code. Customers
                can see this number on your published menu.
              </p>
            </div>
            <div hidden={!pickup} className="space-y-1">
              <label className="block">
                Business UPI ID for takeaway *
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
                INR and a saved UPI ID. Verify bank credits under Takeaway
                Orders.
              </p>
            </div>
            <div hidden={!pickup && !delivery} className="space-y-4">
              <div className="profile-grid">
                <label hidden={!delivery}>
                  Estimated delivery charge
                  <input
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]{1,10}(\.[0-9]{1,2})?"
                    title="Enter an amount such as 229 or 229.50"
                    name="delivery_fee"
                    defaultValue={r?.delivery_fee ?? 0}
                  />
                  {error("delivery_fee")}
                </label>
                <label>
                  Minimum order
                  <input
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]{1,10}(\.[0-9]{1,2})?"
                    title="Enter an amount such as 229 or 229.50"
                    name="minimum_order"
                    defaultValue={r?.minimum_order ?? 0}
                  />
                  {error("minimum_order")}
                </label>
              </div>
              <p className="text-sm !mt-1">
                The minimum applies to delivery only. Set it to 0 to accept any
                amount.
                {delivery &&
                  " Delivery fees are excluded from the minimum. Set the fee to 0 for free delivery."}
              </p>
              <div hidden={!delivery} className="space-y-1">
                <label className="block">
                  Delivery area (optional)
                  <input
                    name="delivery_area"
                    defaultValue={r?.delivery_area || ""}
                    placeholder="We deliver within 3 km of Civil Lines"
                    maxLength={120}
                  />
                </label>
                <p className="text-sm">
                  Customers see this before entering their address. MenuPetal
                  does not check the distance.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
