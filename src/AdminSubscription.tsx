import { useEffect, useRef, useState, type FormEvent } from "react";
import { db, message } from "./data";
import { plans, rupees } from "./site";
import { Button } from "./shared";
import {
  accessName,
  dateLabel,
  periodName,
  planName,
  sourceLabel,
  type Access,
  type PaymentInfo,
} from "./billingUtils";

type Change = {
  id: number;
  changed_at: string;
  actor: string;
  action: string;
  note?: string;
  previous_access: Access | null;
  assigned_access: Access;
};
type Details = {
  access: Access | null;
  changes: Change[];
  history: (PaymentInfo & { status: string })[];
};
function local(d: Date) {
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function nextMonth(start: string) {
  if (!start) return "";
  const d = new Date(start),
    day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return local(d);
}
function term(a: Access) {
  return (
    (a.starts ? dateLabel(a.starts) + " – " : "") +
    (a.expires ? dateLabel(a.expires) : "No expiry")
  );
}

export function AdminSubscription({
  rid,
  busy,
  wait,
  done,
}: {
  rid: string;
  busy: boolean;
  wait: (value: boolean) => void;
  done: () => void;
}) {
  const [data, set] = useState<Details>(),
    [error, fail] = useState("");
  const [tier, pick] = useState("digital"),
    [free, grantFree] = useState(false);
  const [starts, start] = useState(() => local(new Date())),
    [expires, end] = useState(() => nextMonth(starts));
  const [unlimited, forever] = useState(false),
    [note, write] = useState("");
  const [review, confirm] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let current = true;
    db!.rpc("admin_subscription", { rid }).then(({ data, error }) => {
      if (!current) return;
      if (error) {
        fail(
          error.code === "PGRST202"
            ? "Apply Supabase migration 016 to assign plans."
            : error.message,
        );
        return;
      }
      set(data);
      if (data.access?.plan === "whatsapp") pick("whatsapp");
      grantFree(!!data.access?.complimentary);
    });
    return () => {
      current = false;
    };
  }, [rid]);
  if (!data) return <p role="status">{error || "Loading subscription…"}</p>;
  const a = data.access;
  const plan = plans.find((p) => p.id === tier)!;
  const noEnd = free && unlimited;
  const past = !noEnd && +new Date(expires) <= Date.now();
  function prepare(e: FormEvent) {
    e.preventDefault();
    fail("");
    if (!noEnd && new Date(expires) <= new Date(starts)) {
      fail("Expiry must follow activation. To end access now, use Expire now.");
      return;
    }
    confirm(true);
  }
  function expireNow() {
    const now = new Date();
    const previous = a?.starts ? new Date(a.starts) : null;
    start(
      local(
        previous && +previous < +now - 60000
          ? previous
          : new Date(+now - 60000),
      ),
    );
    end(local(now));
    pick(a?.plan === "whatsapp" ? "whatsapp" : "digital");
    grantFree(!!a?.complimentary);
    forever(false);
    fail("");
    confirm(true);
  }
  async function save() {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const { error } = await db!.rpc("grant_subscription", {
        rid,
        tier,
        starts: new Date(starts).toISOString(),
        expires: noEnd ? null : new Date(expires).toISOString(),
        complimentary: free,
        internal_note: note.trim(),
        confirmed: true,
      });
      if (error) throw error;
      done();
    } catch (e) {
      fail(message(e));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <div className="space-y-4">
      {a && (
        <p className="text-sm">
          {sourceLabel(a)} · {term(a)}
          {a.complimentary && " · " + planName(a.plan)}
        </p>
      )}
      {a?.suspended ? (
        <p className="notice">Resume access below before assigning a plan.</p>
      ) : review ? (
        <div className="notice space-y-3" role="status">
          <h3>Confirm subscription change</h3>
          <p>
            {accessName(a)} → {free ? "Complimentary access · " : ""}
            {plan.name}
            {past ? " · Expired" : ""}
          </p>
          <p>
            {new Date(starts).toLocaleString()} –{" "}
            {noEnd ? "No expiry" : new Date(expires).toLocaleString()}
          </p>
          <p>
            This replaces the current assignment immediately. No payment or
            invoice will be recorded.
          </p>
          {note && <p className="break-words">Internal note · {note}</p>}
          <div className="flex gap-2 flex-wrap">
            <Button disabled={busy} onClick={save}>
              {busy ? "Saving…" : "Confirm change"}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => confirm(false)}
            >
              Back
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={prepare} className="space-y-3 border-t pt-4">
          <h3>Assign access without payment</h3>
          <label className="block">
            Access type
            <select
              value={free ? "free" : "grant"}
              onChange={(e) => grantFree(e.target.value === "free")}
            >
              <option value="grant">Admin-granted plan</option>
              <option value="free">Complimentary / test access</option>
            </select>
          </label>
          <label className="block">
            {free ? "Included features" : "Monthly plan"}
            <select value={tier} onChange={(e) => pick(e.target.value)}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {free ? " features" : " · " + rupees(p.month) + "/month"}
                </option>
              ))}
            </select>
          </label>
          <p className="text-sm">
            Digital menu, branding, categories, QR and Google reviews.{" "}
            {plan.ordering
              ? "Includes WhatsApp takeaway, delivery, cart and custom requests."
              : "WhatsApp ordering is locked."}
          </p>
          <label className="block">
            Activate on
            <input
              type="datetime-local"
              value={starts}
              required
              onChange={(e) => {
                start(e.target.value);
                end(nextMonth(e.target.value));
              }}
            />
          </label>
          {free && (
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={unlimited}
                onChange={(e) => forever(e.target.checked)}
              />
              No expiry
            </label>
          )}
          {!noEnd && (
            <label className="block">
              Expires on
              <input
                type="datetime-local"
                value={expires}
                required
                onChange={(e) => end(e.target.value)}
              />
            </label>
          )}
          <p className="text-sm">
            Times use {Intl.DateTimeFormat().resolvedOptions().timeZone}. The
            default term is one calendar month.
          </p>
          <label className="block">
            Internal admin note (optional)
            <textarea
              rows={2}
              value={note}
              onChange={(e) => write(e.target.value)}
              maxLength={1000}
            />
          </label>
          <div className="flex gap-2 flex-wrap">
            <Button disabled={busy}>Review change</Button>
            {a && a.plan !== "legacy" && (
              <Button
                variant="danger"
                type="button"
                disabled={busy}
                onClick={expireNow}
              >
                Expire now
              </Button>
            )}
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      <details>
        <summary className="cursor-pointer font-semibold py-2">
          Subscription history ({data.changes.length})
        </summary>
        {data.changes.map((c) => (
          <div
            className="py-3 border-t text-sm [overflow-wrap:anywhere]"
            key={c.id}
          >
            <strong>
              {c.action} · {planName(c.assigned_access.plan)}
            </strong>
            <p>
              {new Date(c.changed_at).toLocaleString()} ·{" "}
              {term(c.assigned_access)}
            </p>
            <p>Previous · {accessName(c.previous_access)}</p>
            <p>Admin · {c.actor}</p>
            {c.note && <p>{c.note}</p>}
          </div>
        ))}
      </details>
      <details>
        <summary className="cursor-pointer font-semibold py-2">
          Payment history ({data.history.length})
        </summary>
        {data.history.map((h, i) => (
          <div
            key={i}
            className="py-3 border-t text-sm [overflow-wrap:anywhere]"
          >
            <strong>
              {planName(h.plan)} · {periodName(h.months)} · {rupees(h.amount)}
            </strong>
            <p>
              {dateLabel(h.submitted_at)} · {h.status.replaceAll("_", " ")} ·{" "}
              {h.reference}
            </p>
          </div>
        ))}
      </details>
    </div>
  );
}
