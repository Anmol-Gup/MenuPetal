import { useEffect, useState, type FormEvent } from "react";
import { db, message, type Restaurant } from "./data";
import { type Quote } from "./orders";
import { Button } from "./shared";
import { paymentImage, paymentQr } from "./upi";
import { cartKey, rememberOrder, rupees, summary } from "./takeawayText";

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
    [error, fail] = useState("");
  const vpa = r.takeaway_upi!;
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
      <h3>Pay {rupees(quote.total)} by UPI</h3>
      <p className="whitespace-pre-line break-words">{summary(quote)}</p>
      <p>
        Pay the business directly. Check the recipient and amount in your UPI
        app.
      </p>
      {qr && qr !== "failed" && (
        <img className="w-48 mx-auto" src={qr} alt="Takeaway UPI QR code" />
      )}
      <strong className="block break-all text-center">{vpa}</strong>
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
        If you have already paid, do not pay again. Submitting your reference
        does not confirm the order yet.
      </p>
      <p className="notice">
        The business will check its bank account before confirming your order.
        Your contact details and payment reference will be shared with the
        business.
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
