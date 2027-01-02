import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Copy, ChevronDown } from "lucide-react";
import { db, message, type Restaurant } from "./data";
import { whatsappLink, type Quote } from "./orders";
import { pickupTime, receiptUrl, rupees } from "./takeawayText";
import { allowed } from "./access";
import { Button } from "./shared";

const stages = ["pending", "confirmed", "completed", "rejected"] as const;
type Stage = (typeof stages)[number];
const perPage = 10;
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
  done: (confirmed?: string) => void;
}) {
  const [proof, setProof] = useState(""),
    [open, expand] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [copied, copy] = useState(false),
    [utrCopied, copyUtr] = useState(false);
  async function run(
    call: () => PromiseLike<{ error: unknown }>,
    confirmed?: string,
  ) {
    wait(true);
    fail("");
    try {
      const { error } = await call();
      if (error) throw error;
      done(confirmed);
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
        who +
          "\n\nHave you seen this exact amount and UTR in your bank account?",
      )
    )
      return;
    void run(
      () =>
        db!.rpc("review_takeaway", {
          request_id: row.id,
          approved,
          rejection: reason,
        }),
      approved ? row.id : undefined,
    );
  }
  const advance = (step: "ready" | "collected") =>
    void run(() => db!.rpc("advance_takeaway", { request_id: row.id, step }));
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
  const amount = (value: number) => (
    <span className="shrink-0 tabular-nums">{rupees(value)}</span>
  );
  const items = row.quote.lines.reduce((n, l) => n + l.quantity, 0);
  const utr = (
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
  );
  return (
    <article
      className={
        "cursor-pointer border-b last:border-0 px-4 py-3 space-y-1 break-words first:rounded-t-2xl last:rounded-b-2xl" +
        (fresh ? " bg-amber-100" : "")
      }
      onClick={(e) => {
        if (fresh) seen();
        // The whole row opens the order, except its own controls, the opened
        // details and a drag to select text.
        const target = e.target as Element;
        if (
          !target.closest("a, button, [data-details]") &&
          !window.getSelection()?.toString()
        )
          expand(!open);
      }}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {row.number && (
          <strong className="rounded-lg bg-green-100 px-2.5 py-1 text-base tabular-nums text-green-900">
            {row.number}
          </strong>
        )}
        <span className="rounded-full bg-orange-100 text-orange-900 px-2 text-xs font-semibold">
          {row.stage === "pending"
            ? "Payment pending"
            : row.stage === "rejected"
              ? "Rejected"
              : row.stage === "completed"
                ? "Collected"
                : row.ready_at
                  ? "Ready"
                  : "Confirmed"}
        </span>
        {fresh && (
          <strong className="rounded-full bg-orange-700 px-2 text-xs text-white">
            New
          </strong>
        )}
        <span className="min-w-0 text-sm text-stone-600">
          <strong className="text-stone-900">{row.customer}</strong> ·{" "}
          {new Date(row.created_at).toLocaleString("en-IN", {
            day: "numeric",
            month: "short",
            hour: "numeric",
            minute: "2-digit",
          })}
        </span>
        <strong className="ml-auto">{amount(row.quote.total)}</strong>
        <Button
          variant="ghost"
          aria-expanded={open}
          aria-label={"Details of " + row.customer + "’s order"}
          onClick={() => expand(!open)}
        >
          <ChevronDown
            aria-hidden
            className={
              "motion-safe:transition-transform" + (open ? " rotate-180" : "")
            }
          />
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-60 text-sm">
          <p className="line-clamp-1">
            <strong>
              {items} {items === 1 ? "item" : "items"}:
            </strong>{" "}
            {row.quote.lines
              .map((l) =>
                l.quantity > 1 ? l.quantity + " × " + l.name : l.name,
              )
              .join(", ")}
          </p>
          {row.preferred && (
            <p>
              <strong>Preferred pickup:</strong> {pickupTime(row.preferred)}
            </p>
          )}
          {row.changed && (
            <strong className="block text-red-800">⚠ Menu changed</strong>
          )}
        </div>
        {row.stage === "pending" && utr}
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
          {row.stage === "completed" && send}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {open && (
        <div
          data-details
          className="cursor-auto space-y-2 border-t pt-2 text-sm"
        >
          <a className="underline" href={"tel:" + row.phone}>
            {row.phone}
          </a>
          <ul className="max-w-md space-y-1">
            {row.quote.lines.map((l) => (
              <li key={l.id} className="flex justify-between gap-3">
                <span className="min-w-0">
                  {l.quantity} × {l.name}
                </span>
                {amount(l.amount)}
              </li>
            ))}
          </ul>
          {row.instructions && <p>{row.instructions}</p>}
          {row.changed && (
            <p className="rounded-lg bg-red-50 text-red-800 p-2">
              A dish or price changed while this customer was paying. Check the
              items, then substitute, refund or confirm.
            </p>
          )}
          {row.reason && <p>Rejected: {row.reason}</p>}
          {row.stage !== "pending" && <p>{utr}</p>}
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
                {row.stage === "rejected" && send}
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
    [fresh, setFresh] = useState<string[]>([]),
    [confirmed, setConfirmed] = useState(""),
    [wanted, go] = useState(1);
  const seen = useRef<Set<string> | null>(null);
  const unlocked = allowed(r.access);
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
        <h2>Orders are paused</h2>
        <p>This business is suspended. Contact MenuPetal support.</p>
      </section>
    );
  const term = query.trim().toLowerCase();
  const toNotify = rows?.find((x) => x.id === confirmed && x.number);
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
  const pages = Math.max(1, Math.ceil(list.length / perPage));
  // Confirming the last order on a page must not leave an empty one behind.
  const page = Math.min(wanted, pages);
  const shown = list.slice((page - 1) * perPage, page * perPage);
  // Pending is oldest first, so new arrivals can land on a later page.
  const later = list.findIndex(
    (x, i) => i >= page * perPage && fresh.includes(x.id),
  );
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
            onClick={() => {
              show(s);
              go(1);
            }}
          >
            {s[0].toUpperCase() + s.slice(1)} ({count(s)})
          </Button>
        ))}
        <label className="grow min-w-48">
          <span className="sr-only">Search orders</span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              go(1);
            }}
            placeholder="Search number, name, phone or UTR"
          />
        </label>
        <Button variant="outline" onClick={() => void load()}>
          Refresh
        </Button>
      </div>
      {stage === "pending" && (
        <p className="text-sm">
          Check your bank before confirming. Only takeaway orders appear here.
          Delivery and custom requests come to your WhatsApp. Keep this page
          open to hear new orders.
        </p>
      )}
      {toNotify && (
        <div
          className="flex flex-wrap items-center gap-3 rounded-xl bg-green-50 p-3 text-green-900"
          role="status"
        >
          <strong className="grow">
            Order {toNotify.number} confirmed for {toNotify.customer}.
          </strong>
          <Button asChild>
            <a
              href={whatsappLink(toNotify.phone, customerMessage(toNotify))}
              target="_blank"
              rel="noreferrer"
              onClick={() => setConfirmed("")}
            >
              Send confirmation on WhatsApp
            </a>
          </Button>
          <Button variant="ghost" onClick={() => setConfirmed("")}>
            Not now
          </Button>
        </div>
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
      {stage === "pending" && later >= 0 && (
        <Button
          variant="outline"
          onClick={() => go(Math.floor(later / perPage) + 1)}
        >
          New order on a later page. Show it
        </Button>
      )}
      {!!list.length && (
        <div className="rounded-2xl border bg-white">
          {shown.map((row) => (
            <OrderRow
              key={row.id}
              row={row}
              fresh={row.stage === "pending" && fresh.includes(row.id)}
              seen={() => setFresh((old) => old.filter((id) => id !== row.id))}
              done={(id) => {
                if (id) setConfirmed(id);
                void load();
              }}
            />
          ))}
        </div>
      )}
      {pages > 1 && (
        <nav
          aria-label="Order pages"
          className="flex flex-wrap items-center justify-center gap-3"
        >
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => go(page - 1)}
          >
            Previous
          </Button>
          <span className="text-sm">
            Page {page} of {pages} · {list.length} orders
          </span>
          <Button
            variant="outline"
            disabled={page === pages}
            onClick={() => go(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </>
  );
}
