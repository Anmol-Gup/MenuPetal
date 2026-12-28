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

export function orderText(
  quote: Quote,
  method: Method,
  details: FormData,
  custom: boolean,
  hasImage: boolean,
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
    if (hasImage) message.push("I’ll send a photo separately.");
  } else {
    const money = new Intl.NumberFormat("en", {
      style: "currency",
      currency: quote.currency,
      minimumFractionDigits: 2,
    });
    for (const item of quote.lines)
      message.push(
        item.name +
          " × " +
          item.quantity +
          " @ " +
          money.format(item.price) +
          " = " +
          money.format(item.amount),
      );
    message.push(
      "Subtotal: " + money.format(quote.subtotal),
      ...(method === "delivery"
        ? ["Estimated delivery charge: " + money.format(quote.fee)]
        : []),
      "Estimated total: " + money.format(quote.total),
    );
  }
  message.push("");
  if (get("customer")) message.push("Name: " + get("customer"));
  if (get("phone")) message.push("Phone: " + get("phone"));
  if (method === "pickup" && quote.address)
    message.push("Collect from: " + quote.address);
  if (get("when"))
    message.push(
      (custom ? "Required" : "Preferred") +
        " time: " +
        get("when").replace("T", " ") +
        " (" +
        (quote.zone || "UTC") +
        ")",
    );
  if (get("instructions")) message.push("Instructions: " + get("instructions"));
  message.push(
    "",
    {
      custom: "Can you make this? How much would it cost?",
      pickup:
        "Please confirm availability and send payment instructions before preparation.",
      delivery:
        "I’ll share my address and phone here. Please confirm availability, delivery charges and payment.",
    }[method],
  );
  return message.join("\n");
}

export function whatsappLink(phone: string, message: string) {
  return (
    "https://wa.me/" + phone.slice(1) + "?text=" + encodeURIComponent(message)
  );
}
