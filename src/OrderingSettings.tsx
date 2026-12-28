import { Link } from "react-router-dom";
import { planLabel } from "./Plans";
import { active, canOrder, sourceLabel } from "./billingUtils";
import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import { ReviewSettings, validReview } from "./ReviewSettings";
import type { Restaurant } from "./data";

export function orderingFields(
  f: FormData,
  errors: Record<string, string>,
  r?: Restaurant,
) {
  const unlocked = !r?.access || canOrder(r.access);
  const enabled = unlocked && f.get("ordering_enabled") === "whatsapp";
  const google_review_url =
    String(f.get("google_review_url") || "").trim() || null;
  const google_review_enabled = f.has("google_review_enabled");
  if (
    google_review_url ? !validReview(google_review_url) : google_review_enabled
  )
    errors.google_review_url =
      "Paste a secure Google Maps or Google review link.";
  const delivery = f.has("delivery_enabled"),
    pickup = f.has("pickup_enabled");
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
    ...(google_review_url || r?.google_review_url
      ? { google_review_url, google_review_enabled }
      : {}),
    ...(description || r?.business_description
      ? { business_description: description }
      : {}),
    ...(enabled
      ? {
          ordering_enabled: true,
          order_whatsapp: number?.number,
          delivery_enabled: delivery,
          pickup_enabled: pickup,
          delivery_fee: delivery ? amount("delivery_fee") : 0,
          minimum_order: amount("minimum_order"),
          custom_orders: f.has("custom_orders"),
        }
      : unlocked && r?.ordering_enabled
        ? { ordering_enabled: false }
        : {}),
  };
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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-50 px-4 py-2">
        <div>
          <p className="text-sm">Current plan</p>
          <strong>{planLabel(r?.access)}</strong>
          {r?.access && <p className="text-sm">{sourceLabel(r.access)}</p>}
        </div>
        <Link
          className="inline-flex min-h-11 items-center rounded-xl bg-orange-700 px-4 text-sm font-semibold text-white hover:bg-orange-800"
          to={
            r?.access?.plan === "digital"
              ? "/dashboard/billing?upgrade=whatsapp"
              : "/dashboard/billing"
          }
        >
          {r?.access?.suspended
            ? "Contact support"
            : r?.access?.plan === "digital"
              ? "View upgrade options"
              : r?.access
                ? "Manage plan"
                : "Choose a plan"}
        </Link>
      </div>
      {r?.access && !canOrder(r.access) ? (
        <>
          <h2>WhatsApp ordering is locked</h2>
          <p>
            {active(r.access)
              ? "Upgrade to Plus to accept takeaway, delivery and custom requests."
              : "Your subscription is inactive. Open Billing & Plan to restore access. Your WhatsApp settings are saved."}
          </p>
        </>
      ) : (
        <>
          <h2>WhatsApp ordering</h2>
          <p className="text-sm">
            Use your business name, logo, address and hours from this profile.
            Customers send requests through WhatsApp. You confirm each request
            in chat.
          </p>
          <fieldset className="profile-grid order-modes">
            <legend className="mb-2 font-semibold">
              {r?.access ? "Accept WhatsApp requests?" : "Private preview mode"}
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
          {!r?.access && (
            <p className="text-sm">
              Preview for free. Public ordering requires Plus.
            </p>
          )}
          <div hidden={!enabled} className="space-y-4">
            <label className="block">
              Business WhatsApp number *
              <input
                type="tel"
                name="order_whatsapp"
                defaultValue={r?.order_whatsapp || ""}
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
                  defaultChecked={r?.pickup_enabled ?? true}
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
        </>
      )}
      <ReviewSettings r={r} error={errors.google_review_url} />
    </>
  );
}
