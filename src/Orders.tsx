import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { db, message, type Restaurant } from "./data";
import { whatsappLink, type Quote } from "./orders";
import { receiptUrl, rupees } from "./takeawayText";
import { canOrder } from "./billingUtils";
import { Button } from "./shared";

const stages = ["pending", "confirmed", "completed", "rejected"] as const;
type Stage = (typeof stages)[number];
type Row = {
  id: string;
  ticket: string;
  stage: Stage;
  customer: string;
  phone: string;
  utr: string;
  upi: string;
  number?: string;
  instructions?: string;
  preferred?: string;
  reason?: string;
  changed: boolean;
  ready_at?: string;
  has_proof: boolean;
  created_at: string;
  quote: Quote;
};

function customerMessage(row: Row) {
  return [
    "Hi " + row.customer + ",",
    row.stage === "rejected"
      ? "we couldn’t accept your order at " +
        row.quote.business +
        ". " +
        (row.reason || "")
      : "your order " +
        row.number +
        " at " +
        row.quote.business +
        (row.ready_at ? " is ready for pickup." : " is confirmed."),
    "Total " + rupees(row.quote.total) + ".",
    row.quote.address && "Collect from " + row.quote.address + ".",
    "Order details: " + receiptUrl(row.ticket),
  ]
    .filter(Boolean)
    .join("\n");
}

function beep() {
  try {
    const audio = new AudioContext(),
      tone = audio.createOscillator();
    tone.frequency.value = 880;
    tone.connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.25);
    tone.onended = () => void audio.close();
  } catch {
    // Sound is a bonus; browsers may block it.
  }
}

function Card({ row, done }: { row: Row; done: () => void }) {
  const [proof, setProof] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [copied, copy] = useState(false);
  async function run(call: () => PromiseLike<{ error: unknown }>) {
    wait(true);
    fail("");
    try {
      const { error } = await call();
      if (error) throw error;
      done();
    } catch (err) {
      fail(message(err));
    } finally {
      wait(false);
    }
  }
  function review(approved: boolean) {
    const who =
      row.customer +
      " · " +
      row.phone +
      "\n" +
      rupees(row.quote.total) +
      "\nUTR " +
      row.utr;
    const reason = approved
      ? null
      : window.prompt(
          "Why are you rejecting this order? The customer sees this.\n\n" + who,
        );
    if (!approved && !reason?.trim()) return;
    if (
      approved &&
      !confirm(
        who + "\n\nHave you seen this exact amount and UTR in your bank account?",
      )
    )
      return;
    void run(() =>
      db!.rpc("review_takeaway", {
        request_id: row.id,
        approved,
        rejection: reason,
      }),
    );
  }
  const advance = (step: "ready" | "collected") =>
    void run(() => db!.rpc("advance_takeaway", { request_id: row.id, step }));
  return (
    <article className="card space-y-2 break-words content-start">
      <div className="flex justify-between gap-2">
        <strong className="text-2xl">{rupees(row.quote.total)}</strong>
        <span className="text-sm">
          {new Date(row.created_at).toLocaleString("en-IN", {
            day: "numeric",
            month: "short",
            hour: "numeric",
            minute: "2-digit",
          })}
        </span>
      </div>
      {row.number && <p className="font-bold">Order {row.number}</p>}
      <p className="notice font-bold">UTR {row.utr}</p>
      <p>
        <strong>{row.customer}</strong> ·{" "}
        <a className="underline" href={"tel:" + row.phone}>
          {row.phone}
        </a>
      </p>
      <ul>
        {row.quote.lines.map((l) => (
          <li key={l.id}>
            {l.name} × {l.quantity}
          </li>
        ))}
      </ul>
      {row.preferred && <p>Pickup {row.preferred.replace("T", " ")}</p>}
      {row.instructions && <p className="text-sm">{row.instructions}</p>}
      {row.changed && (
        <p className="rounded-lg bg-red-50 text-red-800 p-2 text-sm">
          A dish or price changed while this customer was paying. Check the
          items, then substitute, refund or confirm.
        </p>
      )}
      {row.reason && <p className="text-sm">Rejected: {row.reason}</p>}
      {proof && (
        <img
          src={proof}
          className="max-h-96 object-contain"
          alt="Payment screenshot"
        />
      )}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {row.stage === "pending" && (
          <>
            {row.has_proof && !proof && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  const { data } = await db!.rpc("takeaway_proof", {
                    request_id: row.id,
                  });
                  if (data) setProof(data);
                  else fail("Screenshot unavailable.");
                }}
              >
                View screenshot
              </Button>
            )}
            <Button disabled={busy} onClick={() => review(true)}>
              Verify and confirm
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => review(false)}
            >
              Reject
            </Button>
          </>
        )}
        {row.stage === "confirmed" && !row.ready_at && (
          <Button disabled={busy} onClick={() => advance("ready")}>
            Mark ready
          </Button>
        )}
        {row.stage === "confirmed" && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => advance("collected")}
          >
            Mark collected
          </Button>
        )}
        {row.stage !== "pending" && (
          <>
            <Button asChild variant="outline">
              <a
                href={whatsappLink(row.phone, customerMessage(row))}
                target="_blank"
                rel="noreferrer"
              >
                Send on WhatsApp
              </a>
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                const text = customerMessage(row);
                try {
                  await navigator.clipboard.writeText(text);
                  copy(true);
                } catch {
                  window.prompt("Copy this message", text);
                }
              }}
            >
              {copied ? "Message copied" : "Copy message"}
            </Button>
          </>
        )}
      </div>
    </article>
  );
}

export function Orders({ r }: { r: Restaurant }) {
  const [rows, set] = useState<Row[]>(),
    [stage, show] = useState<Stage>("pending"),
    [query, search] = useState(""),
    [error, fail] = useState("");
  const seen = useRef<Set<string> | null>(null);
  const unlocked = canOrder(r.access);
  const load = useCallback(async () => {
    const { data, error } = await db!.rpc("owner_takeaways", { rid: r.id });
    if (error) return fail(message(error));
    fail("");
    const ids: string[] = (data as Row[])
      .filter((x) => x.stage === "pending")
      .map((x) => x.id);
    if (seen.current && ids.some((id) => !seen.current!.has(id))) beep();
    seen.current = new Set(ids);
    set(data);
  }, [r.id]);
  useEffect(() => {
    if (!unlocked) return;
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => clearInterval(timer);
  }, [load, unlocked]);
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
  const term = query.trim().toLowerCase();
  const count = (s: Stage) => rows?.filter((x) => x.stage === s).length || 0;
  const list = (rows || []).filter(
    (x) =>
      x.stage === stage &&
      (!term ||
        [x.number, x.customer, x.phone, x.utr]
          .join(" ")
          .toLowerCase()
          .includes(term)),
  );
  // Longest-waiting first while there is work to do; newest first afterwards.
  if (stage === "completed" || stage === "rejected") list.reverse();
  const setup =
    !r.ordering_enabled ||
    !r.pickup_enabled ||
    !r.takeaway_upi ||
    r.currency_code !== "INR";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2>Takeaway orders</h2>
        <Button variant="outline" onClick={() => void load()}>
          Refresh
        </Button>
      </div>
      <p className="text-sm">
        Delivery and custom enquiries go directly to WhatsApp. Keep this page
        open to hear new orders.
      </p>
      <div className="flex flex-wrap gap-2">
        {stages.map((s) => (
          <Button
            key={s}
            variant={s === stage ? "default" : "outline"}
            aria-pressed={s === stage}
            onClick={() => show(s)}
          >
            {s[0].toUpperCase() + s.slice(1)} ({count(s)})
          </Button>
        ))}
      </div>
      <label className="block">
        <span className="sr-only">Search orders</span>
        <input
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Search order number, name, phone or UTR"
        />
      </label>
      {stage === "pending" && !!list.length && (
        <p className="notice">
          Check your bank account before confirming. A screenshot or UTR isn’t
          proof of payment.
        </p>
      )}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {rows && !list.length && (
        <p className="card">
          {term ? (
            "No orders match your search."
          ) : stage === "pending" && setup ? (
            <>
              Takeaway payments aren’t set up.{" "}
              <Link
                className="underline font-semibold"
                to="/dashboard/profile?section=ordering"
              >
                Set up in Ordering
              </Link>{" "}
              to verify advance UPI payments here.
            </>
          ) : stage === "pending" ? (
            "No payments awaiting verification."
          ) : (
            "No " + stage + " orders yet."
          )}
        </p>
      )}
      <div className="grid gap-3 xl:grid-cols-3 sm:grid-cols-2">
        {list.map((row) => (
          <Card key={row.id} row={row} done={() => void load()} />
        ))}
      </div>
    </>
  );
}
