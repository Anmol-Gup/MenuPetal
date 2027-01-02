import type { Dish, Restaurant } from "./data";

export type Cart = Record<string, number>;
export const methods = {
  pickup: "Takeaway",
  delivery: "Delivery",
  custom: "Custom order",
};
export type Method = keyof typeof methods;
type Line = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  amount: number;
};
type Totals = { lines: Line[]; subtotal: number; fee: number; total: number };
export type Seller = {
  business: string;
  phone: string;
  currency: string;
  zone: string | null;
  address: string | null;
};
export type Quote = Seller & Totals;
const cents = (n: number) => Math.round(n * 100);

// Whole amounts show no decimals; anything else shows two.
export function money(value: number, currency: string, locale?: string) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    ...(Number.isInteger(value)
      ? { minimumFractionDigits: 0, maximumFractionDigits: 0 }
      : { minimumFractionDigits: 2 }),
  }).format(value);
}

const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

// "at" is a local business time, YYYY-MM-DDTHH:MM. No saved hours means open.
export function openAt(
  r: Pick<Restaurant, "open_24_hours" | "opening_hours">,
  at: string,
) {
  const hours = r.opening_hours || {};
  if (r.open_24_hours || !Object.keys(hours).length) return true;
  const day = new Date(at.slice(0, 10) + "T00:00Z").getUTCDay();
  const time = at.slice(11, 16);
  const today = hours[days[day]];
  const before = hours[days[(day + 6) % 7]];
  return !!(
    (today && time >= today[0] && (today[1] < today[0] || time <= today[1])) ||
    // Overnight service that started the previous day.
    (before && before[1] < before[0] && time <= before[1])
  );
}

// Takeaway is for the same day, including hours that run past midnight.
export function lastPickup(
  r: Pick<Restaurant, "opening_hours" | "open_24_hours">,
  now: string,
) {
  const date = new Date(now.slice(0, 10) + "T00:00Z");
  const hours = r.opening_hours?.[days[date.getUTCDay()]];
  if (r.open_24_hours || !hours || hours[1] >= hours[0])
    return now.slice(0, 10) + "T23:59";
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10) + "T" + hours[1];
}

export function isOrderable(d: Dish) {
  return (
    d.available && (!d.portions?.length || d.portions.some((p) => p.available))
  );
}

export function dishOptions(d: Dish) {
  if (!d.portions?.length)
    return [
      {
        id: d.id,
        dish_name: d.dish_name,
        price: d.price,
        available: d.available,
        label: "",
      },
    ];
  return d.portions.map((p) => ({
    id: d.id + ":" + p.id,
    dish_name: d.dish_name + " (" + p.name + ")",
    price: p.price,
    available: d.available && p.available,
    label: p.name,
  }));
}

export function estimate(dishes: Dish[], cart: Cart, fee: number): Totals {
  const lines = dishes
    .flatMap(dishOptions)
    .filter((d) => d.available !== false && cart[d.id] > 0)
    .map((d) => ({
      id: d.id,
      name: d.dish_name,
      price: Number(d.price),
      quantity: cart[d.id],
      amount: (cents(d.price) * cart[d.id]) / 100,
    }));
  const subtotal = lines.reduce((sum, line) => sum + cents(line.amount), 0);
  return {
    lines,
    subtotal: subtotal / 100,
    fee,
    total: (subtotal + cents(fee)) / 100,
  };
}
export function matchesQuote(
  r: Restaurant,
  quote: Quote,
  expected: Totals | null,
) {
  if (
    !quote ||
    quote.phone !== r.order_whatsapp ||
    quote.business !== r.name ||
    quote.currency !== r.currency_code ||
    (quote.zone ?? null) !== (r.time_zone ?? null) ||
    (quote.address ?? null) !== (r.address ?? null)
  )
    return false;
  if (!expected) return true;
  return (
    quote.total === expected.total &&
    quote.fee === expected.fee &&
    quote.subtotal === expected.subtotal &&
    quote.lines.length === expected.lines.length &&
    expected.lines.every((line) =>
      quote.lines.some(
        (q) =>
          line.id === q.id &&
          q.name === line.name &&
          q.quantity === line.quantity &&
          q.price === line.price &&
          q.amount === line.amount,
      ),
    )
  );
}

export function businessNow(zone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const fields = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return (
    fields.year +
    "-" +
    fields.month +
    "-" +
    fields.day +
    "T" +
    fields.hour +
    ":" +
    fields.minute
  );
}

// The same wall-clock time, a number of days from now.
export function daysAhead(zone: string, days: number) {
  const now = businessNow(zone);
  const date = new Date(now.slice(0, 10) + "T00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10) + now.slice(10);
}

// "2026-12-31T16:29" as typed in the business's time zone → "31 Dec 2026, 4:29 pm".
function readableTime(value: string) {
  const date = new Date(value + "Z");
  // The landing page preview passes a placeholder, not a date.
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(date);
}

export function orderText(
  quote: Quote,
  method: Method,
  details: FormData,
  custom: boolean,
) {
  const get = (key: string) => String(details.get(key) || "").trim();
  const message = [
    custom
      ? "Hi " + quote.business + "! I’d like a custom order."
      : methods[method] + " request for " + quote.business,
  ];
  if (custom) {
    message.push(
      "For: " + get("occasion"),
      "Size or quantity: " + get("size"),
      "Details: " + get("details"),
    );
  } else {
    for (const item of quote.lines)
      message.push(
        item.quantity +
          " × " +
          item.name +
          ": " +
          money(item.amount, quote.currency, "en"),
      );
    message.push(
      "Subtotal: " + money(quote.subtotal, quote.currency, "en"),
      ...(method === "delivery"
        ? [
            "Estimated delivery charge: " +
              money(quote.fee, quote.currency, "en"),
          ]
        : []),
      "Estimated total: " + money(quote.total, quote.currency, "en"),
    );
  }
  message.push("");
  if (get("customer")) message.push("Name: " + get("customer"));
  if (get("phone")) message.push("Phone: " + get("phone"));
  if (method === "delivery" && get("address"))
    message.push("Address: " + get("address"));
  if (method === "pickup" && quote.address)
    message.push("Collect from: " + quote.address);
  if (get("when"))
    message.push(
      (custom ? "Required" : "Preferred") +
        " time: " +
        readableTime(get("when")),
    );
  if (get("instructions")) message.push("Instructions: " + get("instructions"));
  message.push(
    "",
    {
      custom: "Can you make this? How much would it cost?",
      pickup: "I’ll pay by UPI and submit the reference for verification.",
      delivery: "Please confirm availability, delivery charges and payment.",
    }[method],
  );
  return message.join("\n");
}

export function whatsappLink(phone: string, message: string) {
  return (
    "https://wa.me/" + phone.slice(1) + "?text=" + encodeURIComponent(message)
  );
}
