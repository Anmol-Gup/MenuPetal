import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy } from "lucide-react";
import { db, message, type Restaurant } from "./data";
import { whatsappLink, type Quote } from "./orders";
import { pickupTime, receiptUrl, rupees } from "./takeawayText";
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

function OrderRow({
  row,
  fresh,
  seen,
  done,
}: {
  row: Row;
  fresh: boolean;
  seen: () => void;
  done: () => void;
}) {
  const [proof, setProof] = useState(""),
    [open, expand] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [copied, copy] = useState(false),
    [utrCopied, copyUtr] = useState(false);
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
      row.utr +
      (row.changed ? "\nA dish or price changed during payment." : "");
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
  const items = row.quote.lines.reduce((n, l) => n + l.quantity, 0);
  const send = (
    <Button asChild variant="outline">
      <a
        href={whatsappLink(row.phone, customerMessage(row))}
        target="_blank"
        rel="noreferrer"
      >
        Send on WhatsApp
      </a>
    </Button>
  );
  return (
    <article
      className={
        "border-b last:border-0 p-3 break-words first:rounded-t-2xl last:rounded-b-2xl" +
        (fresh ? " bg-amber-100" : "")
      }
      onClick={fresh ? seen : undefined}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <strong className="text-lg w-24 tabular-nums">
          {rupees(row.quote.total)}
        </strong>
        {row.number && <strong className="w-20">{row.number}</strong>}
        <span className="inline-flex items-center gap-1">
          <span className="font-semibold tabular-nums">UTR {row.utr}</span>
          <Button
            variant="ghost"
            aria-label={"Copy UTR " + row.utr}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(row.utr);
                copyUtr(true);
                window.setTimeout(() => copyUtr(false), 2000);
              } catch {
                window.prompt("Copy the UTR", row.utr);
              }
            }}
          >
            {utrCopied ? <Check size={16} /> : <Copy size={16} />}
            <span className="sr-only" role="status">
              {utrCopied ? "Copied" : ""}
            </span>
          </Button>
        </span>
        {fresh && (
          <strong className="rounded-full bg-orange-700 px-2 text-xs text-white">
            New
          </strong>
        )}
        <span className="min-w-0 grow">
          {row.customer} · {items} {items === 1 ? "item" : "items"}
          {row.changed && (
            <strong className="text-red-800"> ⚠ Menu changed</strong>
          )}
          {row.ready_at && row.stage === "confirmed" && " · Ready"}
        </span>
        <span className="text-sm text-stone-600">
          {new Date(row.created_at).toLocaleString("en-IN", {
            day: "numeric",
            month: "short",
            hour: "numeric",
            minute: "2-digit",
          })}
        </span>
        <div className="flex flex-wrap gap-2">
          {row.stage === "pending" && (
            <>
              <Button disabled={busy} onClick={() => review(true)}>
                Verify &amp; Confirm
              </Button>
              <Button
                variant="outline"
                className="border-orange-700 bg-transparent text-orange-700"
                disabled={busy}
                onClick={() => review(false)}
              >
                Reject
              </Button>
            </>
          )}
          {row.stage === "confirmed" && (
            <>
              {!row.ready_at && (
                <Button disabled={busy} onClick={() => advance("ready")}>
                  Mark ready
                </Button>
              )}
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => advance("collected")}
              >
                Collected
              </Button>
              {send}
            </>
          )}
          <Button
            variant="ghost"
            aria-expanded={open}
            aria-label={"Details of " + row.customer + "’s order"}
            onClick={() => expand(!open)}
          >
            <span aria-hidden>{open ? "▴" : "▾"}</span>
          </Button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {open && (
        <div className="mt-2 space-y-2 text-sm">
          <p>
            <a className="underline" href={"tel:" + row.phone}>
              {row.phone}
            </a>
          </p>
          <ul>
            {row.quote.lines.map((l) => (
              <li key={l.id}>
                {l.name} × {l.quantity} · {rupees(l.amount)}
              </li>
            ))}
          </ul>
          {row.preferred && (
            <p>
              <strong>Preferred pickup:</strong> {pickupTime(row.preferred)}
            </p>
          )}
          {row.instructions && <p>{row.instructions}</p>}
          {row.changed && (
            <p className="rounded-lg bg-red-50 text-red-800 p-2">
              A dish or price changed while this customer was paying. Check the
              items, then substitute, refund or confirm.
            </p>
          )}
          {row.reason && <p>Rejected: {row.reason}</p>}
          {proof && (
            <img
              src={proof}
              className="max-h-96 object-contain"
              alt="Payment screenshot"
            />
          )}
          <div className="flex flex-wrap gap-2">
            {row.stage === "pending" && row.has_proof && !proof && (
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
            {row.stage !== "pending" && (
              <>
                {row.stage !== "confirmed" && send}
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
        </div>
      )}
    </article>
  );
}

// Pending orders already shown on this device, so later ones stand out.
const seenKey = (restaurant: string) => "menupetal:seen:" + restaurant;
function seenOrders(restaurant: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(seenKey(restaurant)) || "[]");
  } catch {
    return [];
  }
}

export function Orders({
  r,
  onPending,
}: {
  r: Restaurant;
  onPending: (count: number) => void;
}) {
  const [rows, set] = useState<Row[]>(),
    [stage, show] = useState<Stage>("pending"),
    [query, search] = useState(""),
    [error, fail] = useState(""),
    [fresh, setFresh] = useState<string[]>([]);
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
    const before = seenOrders(r.id);
    const unseen = ids.filter((id) => !before.includes(id));
    if (unseen.length) {
      setFresh((old) => [...old, ...unseen]);
      try {
        localStorage.setItem(seenKey(r.id), JSON.stringify(ids));
      } catch {
        // Without storage the highlight may repeat on the next visit.
      }
    }
    onPending(ids.length);
    set(data);
  }, [r.id, onPending]);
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
      <div className="flex flex-wrap items-center gap-2">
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
        <label className="grow min-w-48">
          <span className="sr-only">Search orders</span>
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Search number, name, phone or UTR"
          />
        </label>
        <Button variant="outline" onClick={() => void load()}>
          Refresh
        </Button>
      </div>
      <p className="text-sm">
        {stage === "pending" && "Check your bank before confirming. "}
        Keep this page open to hear new orders. Delivery and custom requests
        arrive in WhatsApp.
      </p>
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
      {!!list.length && (
        <div className="rounded-2xl border bg-white">
          {list.map((row) => (
            <OrderRow
              key={row.id}
              row={row}
              fresh={row.stage === "pending" && fresh.includes(row.id)}
              seen={() => setFresh((old) => old.filter((id) => id !== row.id))}
              done={() => void load()}
            />
          ))}
        </div>
      )}
    </>
  );
}
