import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import {
  parsePhoneNumberFromString,
  isSupportedCountry,
} from "libphonenumber-js/min";
import { Copy, MessageCircle } from "lucide-react";
import { db, type Restaurant, type Dish } from "./data";
import { Dialog } from "./Dialog";
import { ImageField, type Asset } from "./ImageField";
import { Button } from "./shared";
import {
  businessNow,
  estimate,
  matchesQuote,
  orderText,
  whatsappLink,
  methods,
  money,
  openAt,
  daysAhead,
  lastPickup,
  type Method,
  type Cart,
} from "./orders";
import { TakeawayPayment } from "./Takeaway";
import type { Quote } from "./orders";
import { Quantity } from "./Quantity";

export default function OrderDialog({
  r,
  dishes,
  cart,
  preferDelivery,
  onMethod,
  custom,
  change,
  clear,
  close,
  preview,
}: {
  r: Restaurant;
  dishes: Dish[];
  cart: Cart;
  preferDelivery: boolean;
  onMethod: (method: Method) => void;
  custom: boolean;
  change: (id: string, quantity: number) => void;
  clear: () => void;
  close: () => void;
  preview: boolean;
}) {
  const options: Method[] = [];
  if (r.pickup_enabled) options.push("pickup");
  if (r.delivery_enabled) options.push("delivery");
  const [method, choose] = useState<Method>(
    custom
      ? "custom"
      : preferDelivery && r.delivery_enabled
        ? "delivery"
        : options[0],
  );
  const [payment, pay] = useState<{
    hold: string;
    quote: Quote;
    details: FormData;
  }>();
  const [busy, wait] = useState(false);
  // Set once a delivery message has been handed to WhatsApp.
  const [sent, setSent] = useState("");
  function done() {
    clear();
    close();
  }
  const [error, fail] = useState("");
  const [copyResult, setCopyResult] = useState<{
    text: string;
    copied: boolean;
  } | null>(null);
  const [photo, setPhoto] = useState<Asset>(null);
  const [checking, check] = useState(false);
  const zone = r.time_zone || "UTC";
  const minimum = r.minimum_order || 0;
  const bill = custom
    ? null
    : estimate(dishes, cart, method === "delivery" ? r.delivery_fee || 0 : 0);
  const price = (value: number) => money(value, r.currency_code);
  const tooSmall = method === "delivery" && !!bill && bill.subtotal < minimum;
  // Custom requests are quotes for a later date, so hours don't block them.
  const closed = !custom && !openAt(r, businessNow(zone));
  const latest =
    method === "pickup"
      ? lastPickup(r, businessNow(zone))
      : daysAhead(zone, custom ? 90 : 7);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (busy || preview || !db || checking || tooSmall) return;
    const f = new FormData(e.currentTarget);
    const get = (key: string) => String(f.get(key) || "").trim();
    if (
      !get("customer") ||
      (custom && (!get("occasion") || !get("details") || !get("size")))
    )
      return fail("Complete all required fields.");
    if (
      custom &&
      /^[-+]?\d*\.?\d+/.test(get("size")) &&
      parseFloat(get("size")) <= 0
    )
      return fail("Enter a positive quantity or size.");
    if (f.has("phone")) {
      const phone = parsePhoneNumberFromString(get("phone"), {
        defaultCountry:
          r.country && isSupportedCountry(r.country) ? r.country : undefined,
        extract: false,
      });
      if (!phone?.isPossible() || phone.ext)
        return fail(
          "Enter a valid contact number, including the country code.",
        );
      f.set("phone", phone.number);
    }
    if (get("when") && get("when") > latest)
      return fail(
        method === "pickup"
          ? "Takeaway is for today only. Choose a time today."
          : "Choose a date within the next " + (custom ? 90 : 7) + " days.",
      );
    if (
      (custom && !get("when")) ||
      (get("when") && get("when") <= businessNow(zone))
    )
      return fail("Choose a future date and time in " + zone + ".");
    if (!custom && !openAt(r, get("when") || businessNow(zone)))
      return fail(
        get("when")
          ? "We’re closed at that time. Choose a time within opening hours."
          : method === "pickup"
            ? "Closed now. Takeaway is for today only, so choose a later time today if we open again."
            : "Closed now. Choose a preferred time within opening hours.",
      );
    const copyOnly =
      (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
      "copy";
    setCopyResult(null);
    const tab =
      copyOnly || method === "pickup"
        ? null
        : window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    wait(true);
    fail("");
    try {
      const { data, error } = await db.rpc("menu_quote", {
        restaurant: r.id,
        fulfillment: method,
        quantities: custom ? {} : cart,
        custom_request: custom,
      });
      if (error || !matchesQuote(r, data, bill)) {
        tab?.close();
        fail(
          error?.code === "P0001"
            ? error.message + " Refresh the menu and try again."
            : error
              ? "Couldn’t verify this request. Please try again."
              : "The menu or prices changed. Refresh the menu and review your request.",
        );
        return;
      }
      if (method === "pickup") {
        if (!data.total)
          return fail("Takeaway requires a positive order total.");
        const destination = await db
          .from("restaurants")
          .select("takeaway_upi")
          .eq("id", r.id)
          .eq("published", true)
          .maybeSingle();
        if (
          !r.takeaway_upi ||
          destination.data?.takeaway_upi !== r.takeaway_upi
        )
          return fail(
            "Payment details changed. Refresh the menu before paying.",
          );
        const started = await db.rpc("start_takeaway", {
          rid: r.id,
          quantities: cart,
          vpa: r.takeaway_upi,
        });
        if (started.error || !started.data)
          return fail("Couldn’t start the payment. Please try again.");
        pay({
          hold: started.data.hold,
          quote: started.data.quote,
          details: f,
        });
        return;
      }
      const message = orderText(data, method, f, custom, !!photo);
      if (copyOnly) {
        try {
          await navigator.clipboard.writeText(message);
          setCopyResult({ text: message, copied: true });
        } catch {
          setCopyResult({ text: message, copied: false });
        }
        return;
      }
      const link = whatsappLink(data.phone, message);
      if (tab && !tab.closed) tab.location.replace(link);
      else window.location.assign(link);
      if (method === "delivery") setSent(link);
    } catch {
      tab?.close();
      fail(
        "Couldn’t verify this request. Check your connection and try again.",
      );
    } finally {
      wait(false);
    }
  }

  return createPortal(
    <Dialog
      title={
        payment
          ? "Takeaway payment"
          : sent
            ? "Send it on WhatsApp"
            : custom
              ? "Request custom order"
              : "Your cart"
      }
      close={sent ? done : close}
      busy={busy}
    >
      {payment && (
        <TakeawayPayment
          r={r}
          hold={payment.hold}
          quote={payment.quote}
          details={payment.details}
          back={() => pay(undefined)}
          busy={busy}
          wait={wait}
        />
      )}
      {sent && (
        <div className="grid gap-4">
          <p role="status">
            Tap <strong>Send</strong> in WhatsApp to place your request. It is
            confirmed only when the business accepts it.
          </p>
          <Button type="button" onClick={done}>
            Done, clear my cart
          </Button>
          <Button asChild variant="outline">
            <a href={sent} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden /> Open WhatsApp again
            </a>
          </Button>
          <Button type="button" variant="ghost" onClick={() => setSent("")}>
            Not sent? Back to cart
          </Button>
        </div>
      )}
      <div hidden={!!payment || !!sent}>
        <form
          onSubmit={submit}
          className="order-form"
          onChange={() => {
            fail("");
            setCopyResult(null);
          }}
        >
          <fieldset disabled={busy} className="min-w-0 grid grid-cols-1 gap-4">
            {bill &&
              bill.lines.map((item) => (
                <div
                  key={item.id}
                  className="border-b pb-3 flex flex-wrap justify-between items-center gap-2"
                >
                  <div className="min-w-0 flex-1 basis-32">
                    <strong>{item.name}</strong>
                    <p className="text-sm">{price(item.price)} each</p>
                  </div>
                  <Quantity
                    name={item.name}
                    count={item.quantity}
                    change={(n) => {
                      setCopyResult(null);
                      change(item.id, n);
                      fail("");
                      if (!n && bill.lines.length === 1) close();
                    }}
                  />
                </div>
              ))}
            {custom && (
              <>
                <label>
                  Product or occasion *
                  <input
                    name="occasion"
                    placeholder="Birthday cake"
                    required
                    maxLength={100}
                  />
                </label>
                <label>
                  Quantity or size *
                  <input
                    name="size"
                    placeholder="1 kg or 12 pieces"
                    required
                    maxLength={60}
                  />
                </label>
                <label>
                  Customization details *
                  <textarea
                    name="details"
                    required
                    maxLength={600}
                    placeholder="Flavour, design, colours or message"
                  />
                </label>
                <ImageField
                  label="Reference image (optional)"
                  value={photo}
                  onChange={(value) => {
                    setCopyResult(null);
                    setPhoto(value);
                  }}
                  onCheck={(delta) => check(delta > 0)}
                />
                <p className="text-sm">
                  Preview only. Attach the original image yourself in WhatsApp.
                  MenuPetal does not upload it.
                </p>
              </>
            )}
            {!custom &&
              (options.length > 1 ? (
                <fieldset className="flex flex-wrap gap-4">
                  <legend className="font-semibold mb-2">Order type</legend>
                  {options.map((m) => (
                    <label key={m} className="min-h-11 flex items-center gap-2">
                      <input
                        type="radio"
                        name="method"
                        value={m}
                        checked={m === method}
                        onChange={() => {
                          choose(m);
                          onMethod(m);
                        }}
                      />
                      {methods[m]}
                    </label>
                  ))}
                </fieldset>
              ) : (
                <strong>{methods[method]}</strong>
              ))}
            {method === "pickup" && r.address && (
              <p>
                Collect from {[r.address, r.city].filter(Boolean).join(", ")}
              </p>
            )}
            {bill && (
              <div className="rounded-xl bg-stone-50 p-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  Subtotal <span>{price(bill.subtotal)}</span>
                </div>
                {method === "delivery" && (
                  <div className="flex justify-between">
                    Estimated delivery charge <span>{price(bill.fee)}</span>
                  </div>
                )}
                <strong className="flex justify-between text-xl">
                  Estimated total <span>{price(bill.total)}</span>
                </strong>
                {tooSmall && (
                  <p role="status">
                    Add {price(minimum - bill.subtotal)} more to reach the
                    minimum order before delivery.
                  </p>
                )}
              </div>
            )}
            <label>
              Your name *
              <input
                name="customer"
                autoComplete="name"
                required
                maxLength={80}
              />
            </label>
            <label>
              Phone number *
              <input
                type="tel"
                autoComplete="tel"
                name="phone"
                required
                maxLength={24}
                placeholder="Include country code"
              />
            </label>
            {method === "delivery" && r.delivery_area && (
              <p className="notice">
                <strong>Delivery area:</strong> {r.delivery_area}
              </p>
            )}
            {method === "delivery" && (
              <label>
                Delivery address *
                <textarea
                  name="address"
                  autoComplete="street-address"
                  required
                  maxLength={300}
                  placeholder="House or flat, street, area, landmark"
                />
              </label>
            )}
            {closed && (
              <p role="status" className="notice">
                <strong>Closed now.</strong> To order for later, choose a time
                within opening hours.
              </p>
            )}
            <label>
              {custom ? "Required" : "Preferred"} date and time{" "}
              {custom || closed ? "*" : "(optional)"} ({zone})
              <input
                type="datetime-local"
                name="when"
                required={custom || closed}
                min={businessNow(zone)}
                max={latest}
              />
            </label>
            <label>
              Instructions (optional)
              <textarea name="instructions" maxLength={400} />
            </label>
            <p className="text-sm">
              {
                {
                  pickup:
                    "Pay the business by UPI. Your order is confirmed only after the business verifies payment.",
                  delivery:
                    "Agree on delivery charges, payment and timing with the business in WhatsApp.",
                  custom:
                    "Ask the business about availability, pricing, payment and collection or delivery.",
                }[method]
              }
            </p>
            {method !== "pickup" && (
              <p className="text-sm">
                Tap Send in WhatsApp to send your request. Your order is
                confirmed only when the business accepts it.
              </p>
            )}
            {preview ? (
              <p className="notice">
                Preview only. Requests can be sent from the published menu.
              </p>
            ) : (
              <div className="order-action">
                {error && (
                  <p role="alert" className="text-red-800">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={tooSmall || busy || checking}>
                  {method !== "pickup" && <MessageCircle aria-hidden />}
                  {busy
                    ? "Checking…"
                    : method === "pickup"
                      ? "Continue to UPI payment"
                      : "Continue on WhatsApp"}
                  {bill && " · " + price(bill.total)}
                </Button>
              </div>
            )}
            {!preview && method !== "pickup" && (
              <>
                <Button
                  type="submit"
                  variant="outline"
                  value="copy"
                  disabled={tooSmall || busy || checking}
                >
                  <Copy className="size-4 shrink-0" aria-hidden />
                  Copy WhatsApp message
                </Button>
                {copyResult && (
                  <div className="space-y-2">
                    <p role="status" className="text-sm">
                      {copyResult.copied
                        ? "Message copied."
                        : "Select and copy the message below."}{" "}
                      Paste it into WhatsApp for {r.order_whatsapp} and tap
                      Send.
                    </p>
                    <textarea
                      aria-label="WhatsApp message"
                      rows={6}
                      readOnly
                      value={copyResult.text}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                  </div>
                )}
              </>
            )}
          </fieldset>
        </form>
      </div>
    </Dialog>,
    document.body,
  );
}
