import { money, type Quote } from "./orders";

export const rupees = (value: number) => money(value, "INR", "en-IN");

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
export function recentOrder(restaurant: string): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key(restaurant)) || "null");
    return saved && Date.now() - saved.at < 2 * 86400000 ? saved.ticket : null;
  } catch {
    return null;
  }
}
