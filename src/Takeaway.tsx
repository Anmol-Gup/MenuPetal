import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { db, message, type Restaurant } from "./data";
import { type Quote, type Cart, whatsappLink } from "./orders";
import { Button } from "./shared";
import { canOrder } from "./billingUtils";
import { paymentImage, paymentQr } from "./upi";
import { rupees } from "./site";

type Request = {
  quote: Quote;
  preferred?: string;
  status: string;
  number?: string;
  reason?: string;
  created: string;
  reviewed?: string;
};
type Pending = Request & {
  id: string;
  customer: string;
  phone: string;
  utr: string;
  upi: string;
  instructions: string;
  has_proof: boolean;
  created_at: string;
};

function summary(q: Quote) {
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

export function TakeawayPayment({
  r,
  cart,
  quote,
  details,
  back,
  busy,
  wait,
}: {
  r: Restaurant;
  cart: Cart;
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
      const { data, error } = await db!.rpc("submit_takeaway", {
        rid: r.id,
        quantities: cart,
        expected: quote,
        vpa,
        buyer: details.get("customer"),
        contact: details.get("phone"),
        preferred_time: details.get("when"),
        notes: details.get("instructions"),
        reference_code: form.get("utr"),
        ...(await paymentImage(form.get("proof"))),
      });
      if (error || !data) throw error || Error("Payment submission failed.");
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
        12-digit UPI reference (UTR)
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

export default function Receipt() {
  const [order, set] = useState<Request>(),
    [error, fail] = useState(""),
    [copied, copy] = useState(false);
  useEffect(() => {
    db!
      .rpc("takeaway_receipt", { secret: location.hash.slice(1) })
      .then(({ data, error }) => {
        if (error || !data)
          fail(
            "Unable to load this receipt. Check your private link or contact the business.",
          );
        else set(data);
      });
  }, []);
  const confirmed = order?.status === "confirmed";
  const text = order
    ? [
        summary(order.quote),
        order.preferred &&
          "Preferred time " +
            order.preferred.replace("T", " ") +
            " " +
            order.quote.zone,
        confirmed
          ? "Paid · Order " +
            order.number +
            "\nConfirmed " +
            new Date(order.reviewed!).toLocaleString()
          : order.status === "rejected"
            ? "Payment rejected"
            : "Payment pending verification",
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  return (
    <main className="max-w-lg mx-auto p-4 my-6">
      <section className="card space-y-4 break-words">
        {order ? (
          <>
            <h1>
              {confirmed
                ? "Order confirmed"
                : order.status === "rejected"
                  ? "Payment rejected"
                  : "Pending verification"}
            </h1>
            <p className="whitespace-pre-line">{text}</p>
            {order.reason && <p>{order.reason}</p>}
            {!confirmed && !order.reason && (
              <p>
                The business must verify your payment. Save this private link
                and refresh to check for confirmation.
              </p>
            )}
            <div className="grid gap-2">
              {confirmed ? (
                <Button asChild>
                  <a
                    download={"receipt-" + order.number + ".txt"}
                    href={
                      "data:text/plain;charset=utf-8," +
                      encodeURIComponent(text)
                    }
                  >
                    Download receipt
                  </a>
                </Button>
              ) : (
                <Button onClick={() => location.reload()}>Refresh</Button>
              )}
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    copy(true);
                  } catch {
                    window.prompt("Copy your private link", location.href);
                  }
                }}
              >
                {copied ? "Link copied" : "Copy private link"}
              </Button>
              <Button asChild variant="outline">
                <a
                  href={whatsappLink(order.quote.phone, text)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Share with business on WhatsApp
                </a>
              </Button>
            </div>
          </>
        ) : (
          <p role="status">{error || "Loading receipt…"}</p>
        )}
      </section>
    </main>
  );
}

function PaymentReview({
  row,
  done,
}: {
  row: Pending;
  done: (message: string) => void;
}) {
  const [proof, setProof] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function action(kind: "view" | "approve" | "reject") {
    const reason =
      kind === "reject"
        ? window.prompt(
            "Why was this payment rejected? This is visible to the customer.",
          )
        : null;
    if (kind === "reject" && !reason?.trim()) return;
    if (
      kind === "approve" &&
      !confirm(
        "Have you checked your bank account and matched " +
          rupees(row.quote.total) +
          " to UTR " +
          row.utr +
          "? This confirms the order.",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      const { data, error } =
        kind === "view"
          ? await db!.rpc("takeaway_proof", { request_id: row.id })
          : await db!.rpc("review_takeaway", {
              request_id: row.id,
              approved: kind === "approve",
              rejection: reason,
            });
      if (error) throw error;
      if (kind === "view") {
        if (!data) throw Error("Proof unavailable.");
        setProof(data);
      } else done(data ? "Confirmed order " + data : "Payment rejected.");
    } catch (err) {
      fail(message(err));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="card space-y-3 break-words">
      <h3>
        {row.customer} · {row.phone}
      </h3>
      <p>{new Date(row.created_at).toLocaleString()}</p>
      <p className="whitespace-pre-line">{summary(row.quote)}</p>
      {row.preferred && (
        <p>
          Preferred pickup {row.preferred.replace("T", " ")} ({row.quote.zone})
        </p>
      )}
      <p>{row.instructions}</p>
      <p className="notice">
        UTR {row.utr} · {row.upi}
      </p>
      {proof && (
        <img
          src={proof}
          className="max-h-96 object-contain"
          alt="Payment screenshot"
        />
      )}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {row.has_proof && !proof && (
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => action("view")}
          >
            View screenshot
          </Button>
        )}
        <Button disabled={busy} onClick={() => action("approve")}>
          Verify and confirm
        </Button>
        <Button
          disabled={busy}
          variant="outline"
          onClick={() => action("reject")}
        >
          Reject
        </Button>
      </div>
    </section>
  );
}

export function Orders({ r }: { r: Restaurant }) {
  const [rows, set] = useState<Pending[]>(),
    [notice, say] = useState(""),
    [rev, reload] = useState(0);
  const unlocked = canOrder(r.access);
  useEffect(() => {
    if (!unlocked) return;
    let current = true;
    db!.rpc("pending_takeaways", { rid: r.id }).then(({ data, error }) => {
      if (current) {
        if (error) say(message(error));
        else set(data);
      }
    });
    return () => {
      current = false;
    };
  }, [r.id, rev, unlocked]);
  if (!unlocked)
    return (
      <section className="card space-y-4">
        <h2>Takeaway payments require Plus</h2>
        <p>
          Verify UPI payments and confirm takeaway orders. Plus also includes
          WhatsApp enquiries for delivery and custom orders.
        </p>
        <Button asChild>
          <Link to="/dashboard/billing?upgrade=whatsapp">Explore Plus</Link>
        </Button>
      </section>
    );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Pending takeaway payments</h2>
        <Button variant="outline" onClick={() => reload(rev + 1)}>
          Refresh
        </Button>
      </div>
      <p>
        Check each credit in your bank account. A screenshot or UTR alone cannot
        confirm payment. Delivery and custom enquiries go directly to WhatsApp.
      </p>
      {notice && (
        <p className="notice break-all" role="status">
          {notice}
        </p>
      )}
      {rows?.length === 0 &&
        (!r.ordering_enabled ||
        !r.pickup_enabled ||
        !r.takeaway_upi ||
        r.currency_code !== "INR" ? (
          <p className="card">
            Takeaway payments aren't set up.{" "}
            <Link className="underline font-semibold" to="/dashboard/profile?section=ordering">
              Set up in Ordering
            </Link>{" "}
            to verify advance UPI payments here.
          </p>
        ) : (
          <p className="card">No payments awaiting verification.</p>
        ))}
      {rows?.map((row) => (
        <PaymentReview
          row={row}
          key={row.id}
          done={(msg) => {
            say(msg);
            reload(rev + 1);
          }}
        />
      ))}
    </>
  );
}
