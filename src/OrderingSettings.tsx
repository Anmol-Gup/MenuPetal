import { useState } from "react";
import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import { allowed } from "./access";
import type { Restaurant } from "./data";

export function orderingFields(
  f: FormData,
  errors: Record<string, string>,
  r?: Restaurant,
) {
  // New businesses save their basics first; ordering comes after.
  const unlocked = !!r && allowed(r.access);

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
      {!allowed(r?.access) ? (
        <section className="card">
          <p>This business is suspended. Contact MenuPetal support.</p>
        </section>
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
                    "For special requests, like a birthday cake with a name on it or food for a party. Customers send the details on WhatsApp, and you reply with the price and how to pay.",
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
