import { money, type Quote } from "./orders";

export const rupees = (value: number) => money(value, "INR", "en-IN");

// "2027-01-29T17:09" is already the restaurant's local time: format, don't convert.
export function pickupTime(at: string) {
  const [date, time] = at.split("T");
  const day = new Date(date + "T00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const [hour, minute] = time.split(":");
  const h = Number(hour);
  return `${day} · ${h % 12 || 12}:${minute} ${h < 12 ? "AM" : "PM"}`;
}

export function summary(q: Quote) {
  return [
    q.business + " · Takeaway",
    ...q.lines.map(
      (l) =>
        l.name +
        " × " +
        l.quantity +
        " @ " +
        rupees(l.price) +
        " = " +
        rupees(l.amount),
    ),
    "Total " + rupees(q.total),
    q.address && "Collect from " + q.address,
  ]
    .filter(Boolean)
    .join("\n");
}

export const receiptUrl = (ticket: string) =>
  location.origin + "/takeaway#" + ticket;

// The cart survives a reload. It holds only dish choices and quantities.
export const cartKey = (restaurant: string) => "menupetal:cart:" + restaurant;
export function savedCart(restaurant: string): Record<string, number> {
  try {
    const saved = JSON.parse(sessionStorage.getItem(cartKey(restaurant)) || "");
    return Object.fromEntries(
      Object.entries(saved).filter(
        (entry): entry is [string, number] =>
          Number.isInteger(entry[1]) &&
          (entry[1] as number) > 0 &&
          (entry[1] as number) <= 99,
      ),
    );
  } catch {
    return {};
  }
}

// Lets a customer who closed the browser find the private link again.
const key = (restaurant: string) => "menupetal:order:" + restaurant;
export function rememberOrder(restaurant: string, ticket: string) {
  try {
    localStorage.setItem(
      key(restaurant),
      JSON.stringify({ ticket, at: Date.now() }),
    );
  } catch {
    // Private browsing may block storage; the link itself still works.
  }
}
export function forgetOrder(restaurant: string) {
  try {
    localStorage.removeItem(key(restaurant));
  } catch {
    /* Private browsing may block storage. */
  }
}
export function recentOrder(restaurant: string): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key(restaurant)) || "null");
    return saved && Date.now() - saved.at < 86400000 ? saved.ticket : null;
  } catch {
    return null;
  }
}

// The last delivery message, kept in this tab so an unsent one can be reopened.
const sentKey = (restaurant: string) => "menupetal:sent:" + restaurant;
export function sentRequest(restaurant: string) {
  try {
    const link = sessionStorage.getItem(sentKey(restaurant));
    return link?.startsWith("https://wa.me/") ? link : null;
  } catch {
    return null;
  }
}
export function rememberSent(restaurant: string, link: string | null) {
  try {
    if (link) {
      sessionStorage.setItem(sentKey(restaurant), link);
      sessionStorage.removeItem(cartKey(restaurant));
    } else sessionStorage.removeItem(sentKey(restaurant));
  } catch {
    /* Private browsing may disable storage. */
  }
}
