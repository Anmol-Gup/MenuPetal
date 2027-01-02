import { useEffect, useState, type FormEvent } from "react";
import { Copy, Download } from "lucide-react";
import { db, message, type Restaurant } from "./data";
import { type Quote } from "./orders";
import { Button } from "./shared";
import { paymentImage, paymentQr } from "./upi";
import { cartKey, rememberOrder, rupees } from "./takeawayText";

export function TakeawayPayment({
  r,
  hold,
  quote,
  details,
  back,
  busy,
  wait,
}: {
  r: Restaurant;
  hold: string;
  quote: Quote;
  details: FormData;
  back: () => void;
  busy: boolean;
  wait: (b: boolean) => void;
}) {
  const [qr, setQr] = useState(""),
    [error, fail] = useState(""),
    [copied, copy] = useState(false);
  const vpa = r.takeaway_upi!;
  const count = quote.lines.reduce((total, l) => total + l.quantity, 0);
  const items = (
    <ul className="space-y-1 text-sm">
      {quote.lines.map((l) => (
        <li key={l.id} className="flex justify-between gap-3">
          <span className="min-w-0 break-words">
            {l.quantity} × {l.name}
          </span>
          <span className="shrink-0 tabular-nums">{rupees(l.amount)}</span>
        </li>
      ))}
    </ul>
  );
  useEffect(() => {
    paymentQr(vpa, quote.business, quote.total)
      .then(setQr)
      .catch(() => setQr("failed"));
  }, [vpa, quote]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    wait(true);
    fail("");
    try {
      const { data, error } = await db!.rpc("submit_held_takeaway", {
        hold_id: hold,
        buyer: details.get("customer"),
        contact: details.get("phone"),
        preferred_time: details.get("when"),
        notes: details.get("instructions"),
        reference_code: form.get("utr"),
        ...(await paymentImage(form.get("proof"))),
      });
      if (error || !data) throw error || Error("Payment submission failed.");
      rememberOrder(r.id, data);
      // Ordered, so don't offer the same items again.
      try {
        sessionStorage.removeItem(cartKey(r.id));
      } catch {
        /* Private browsing may disable storage. */
      }
      location.assign("/takeaway#" + data);
    } catch (err) {
      fail(
        message(err) +
          " If you already paid, contact the business before paying again.",
      );
      wait(false);
    }
  }
  return (
    <form className="order-form space-y-4" onSubmit={submit}>
      <h3>1. Pay {rupees(quote.total)} by UPI</h3>
      {/* A long list would push the QR down, so it starts closed. */}
      {quote.lines.length > 3 ? (
        <details>
          <summary className="cursor-pointer py-2 font-semibold">
            Show {count} items
          </summary>
          {items}
        </details>
      ) : (
        items
      )}
      {quote.address && <p className="text-sm">Collect from {quote.address}</p>}
      <p>
        Pay the business directly. Check the recipient and amount in your UPI
        app.
      </p>
      {qr && qr !== "failed" && (
        <img className="w-48 mx-auto" src={qr} alt="Takeaway UPI QR code" />
      )}
      <strong className="block break-all text-center">{vpa}</strong>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(vpa);
              copy(true);
            } catch {
              window.prompt("Copy the UPI ID", vpa);
            }
          }}
        >
          <Copy size={16} aria-hidden />
          {copied ? "UPI ID copied" : "Copy UPI ID"}
        </Button>
        {qr && qr !== "failed" && (
          <Button asChild variant="outline">
            <a href={qr} download="upi-payment-qr.png">
              <Download size={16} aria-hidden />
              Download QR
            </a>
          </Button>
        )}
      </div>
      <p className="text-sm text-center">
        Paying on this phone? Copy the UPI ID, or download the QR and open it in
        your UPI app.
      </p>
      <h3>2. Send us your payment reference</h3>
      <label className="block">
        12-digit payment reference number
        <span className="block text-sm font-normal">
          Open this payment in your UPI app and copy the number called “UTR”,
          “UPI Ref No.” or “UPI transaction ID”.
        </span>
        <input
          name="utr"
          required
          inputMode="numeric"
          pattern="[0-9]{12}"
          maxLength={12}
        />
      </label>
      <label className="block">
        Payment screenshot (optional, JPEG or PNG up to 1 MB)
        <input
          className="w-full min-w-0"
          type="file"
          name="proof"
          accept="image/jpeg,image/png"
        />
      </label>
      <p className="notice">
        Already paid? Don’t pay again. Your order is confirmed after the
        business checks its bank. It will see your contact details and payment
        reference.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} type="submit">
          {busy ? "Submitting…" : "Submit for verification"}
        </Button>
        <Button type="button" disabled={busy} variant="outline" onClick={back}>
          Back to cart
        </Button>
      </div>
    </form>
  );
}
