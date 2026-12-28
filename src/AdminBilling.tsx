import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "./shared";
import { Dialog } from "./Dialog";
import { db, message } from "./data";
import { rupees } from "./site";
import {
  dateLabel,
  periodName,
  planName,
  type PaymentInfo,
  type Payee,
} from "./billingUtils";

type Request = PaymentInfo & {
  id: string;
  business: string;
  restaurant_id: string;
  email: string;
  has_proof: boolean;
  upi: string;
  current_plan: string | null;
  current_expiry?: string;
  current_source?: string;
  starter_credit?: number;
  suspended: boolean;
};
type Queue = { settings: Payee | null; rows: Request[]; total: number };

function Review({
  row,
  close,
  done,
}: {
  row: Request;
  close: () => void;
  done: (notice: string) => void;
}) {
  const [proof, setProof] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const lock = useRef(false);
  async function run(approve?: boolean, reason?: string) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      if (approve === undefined) {
        const { data, error } = await db!.rpc("billing_proof", {
          request_id: row.id,
        });
        if (error) throw error;
        if (!data) throw Error("Proof unavailable. Refresh the queue.");
        setProof(data);
        return;
      }
      const { error } = await db!.rpc("review_payment", {
        request_id: row.id,
        approve,
        rejection_reason: reason ?? null,
      });
      if (error) throw error;
      done(
        row.business +
          (approve
            ? " · Payment verified and subscription updated."
            : " · Payment rejected. The reason is available in Billing & Plan."),
      );
    } catch (e) {
      fail(message(e));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <Dialog title="Review payment" close={close} busy={busy}>
      <div className="space-y-3 [overflow-wrap:anywhere]">
        <strong>{row.business}</strong>
        <p>{row.email}</p>
        <small>{row.restaurant_id}</small>
        <div className="notice space-y-1">
          <strong>
            {planName(row.plan)} · {periodName(row.months)} ·{" "}
            {rupees(row.amount)}
          </strong>
          <p>
            UTR <strong className="select-all">{row.reference}</strong>
          </p>
          <p>
            Paid to {row.upi} · Submitted {dateLabel(row.submitted_at)}
          </p>
          {!!row.starter_credit && (
            <p>Unused Starter credit applied: {rupees(row.starter_credit)}</p>
          )}
          {row.current_plan === "whatsapp" &&
            row.plan === "digital" &&
            row.current_source === "upi_verified" &&
            row.current_expiry &&
            Date.parse(row.current_expiry) > Date.now() && (
              <p>
                Plus stays active until {dateLabel(row.current_expiry)}. Starter
                begins then.
              </p>
            )}
        </div>
        {row.has_proof &&
          (proof ? (
            <img
              src={proof}
              alt="Submitted payment proof"
              className="max-w-full"
            />
          ) : (
            <Button disabled={busy} variant="outline" onClick={() => run()}>
              View payment proof
            </Button>
          ))}
        <p>
          {row.suspended
            ? "Resolve this suspension before approval."
            : row.current_plan === row.plan
              ? "Approval extends active access or restarts an expired plan."
              : row.current_plan
                ? "Approval replaces " +
                  planName(row.current_plan) +
                  " immediately. Unused time does not transfer."
                : "Approval starts a new subscription."}
        </p>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(true);
          }}
        >
          <label className="flex gap-2">
            <input type="checkbox" className="shrink-0" required />I matched the
            credit, amount and UTR in the company bank account.
          </label>
          <Button disabled={busy || row.suspended}>Verify payment</Button>
        </form>
        <form
          className="border-t pt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              false,
              String(new FormData(e.currentTarget).get("reason")).trim(),
            );
          }}
        >
          <label className="block">
            Reason for rejection (shown to owner)
            <textarea name="reason" required maxLength={500} />
          </label>
          <Button variant="danger" disabled={busy}>
            Reject payment
          </Button>
        </form>
        {error && <p role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}

export function AdminBilling({
  onChange,
  version,
}: {
  onChange: () => void;
  version: number;
}) {
  const [page, go] = useState(1),
    [data, set] = useState<Queue>(),
    [selected, pick] = useState<Request>();
  const [error, fail] = useState(""),
    [notice, say] = useState(""),
    [busy, wait] = useState(false);
  const [rev, reload] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    let current = true;
    set(undefined);
    fail("");
    db!.rpc("billing_queue", { page_number: page }).then(({ data, error }) => {
      if (!current) return;
      if (error)
        fail(
          error.code === "PGRST202"
            ? "Apply migration 015 to enable payment review."
            : error.message,
        );
      else if (page > 1 && !data.rows.length) go(1);
      else set(data);
    });
    return () => {
      current = false;
    };
  }, [rev, page, version]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    const f = new FormData(e.currentTarget);
    lock.current = true;
    wait(true);
    fail("");
    say("");
    try {
      const { error } = await db!.rpc("set_billing_payee", {
        vpa: String(f.get("upi")).trim(),
        recipient: String(f.get("payee")).trim(),
      });
      if (error) throw error;
      say(
        "Payment details updated. Check the QR and payee in Billing & Plan before sharing.",
      );
      reload((x) => x + 1);
    } catch (e) {
      fail(message(e));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <section className="card space-y-3">
      <h2>Pending payments{data ? " · " + data.total : ""}</h2>
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading payments…</p>}
      {data && (
        <>
          {!data.total ? (
            <p>No payments awaiting verification.</p>
          ) : (
            <div className="overflow-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {["Business", "Plan", "Amount", "Reference", "Action"].map(
                      (s, i) => (
                        <th
                          key={s}
                          scope="col"
                          className={
                            "py-2 " +
                            (i > 0 && i < 4 ? "hidden md:table-cell " : "")
                          }
                        >
                          {s}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.id} className="border-t">
                      <td className="py-3 pr-2 [overflow-wrap:anywhere]">
                        <strong>{row.business}</strong>
                        <p>{row.email}</p>
                        <p className="md:hidden">
                          {planName(row.plan)} · {periodName(row.months)} ·{" "}
                          {rupees(row.amount)}
                          <br />
                          {row.reference}
                        </p>
                      </td>
                      <td className="hidden md:table-cell">
                        {planName(row.plan)} · {periodName(row.months)}
                      </td>
                      <td className="hidden md:table-cell">
                        {rupees(row.amount)}
                      </td>
                      <td className="hidden md:table-cell max-w-48 break-all">
                        {row.reference}
                      </td>
                      <td>
                        <Button
                          aria-label={"Review payment for " + row.business}
                          onClick={() => pick(row)}
                        >
                          Review
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.total > 10 && (
            <nav
              className="flex gap-2 items-center flex-wrap"
              aria-label="Payment pages"
            >
              <Button
                variant="outline"
                disabled={page === 1}
                onClick={() => go(page - 1)}
              >
                Previous
              </Button>
              Page {page} of {Math.ceil(data.total / 10)}
              <Button
                disabled={page * 10 >= data.total}
                variant="outline"
                onClick={() => go(page + 1)}
              >
                Next
              </Button>
            </nav>
          )}
          <details open={!data.settings} className="border-t pt-3">
            <summary className="cursor-pointer font-semibold text-orange-800">
              HDFC UPI settings
            </summary>
            <form onSubmit={save} className="mt-3 space-y-3">
              <p>
                Enter the company’s verified HDFC payment details. Every
                business will see this payee and a QR generated for the selected
                amount.
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                <label>
                  UPI ID
                  <input
                    required
                    name="upi"
                    pattern="[A-Za-z0-9][A-Za-z0-9._\-]{1,127}@[A-Za-z0-9]{2,64}"
                    defaultValue={data.settings?.upi}
                  />
                </label>
                <label>
                  Registered payee name
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    name="payee"
                    defaultValue={data.settings?.payee}
                  />
                </label>
              </div>
              <label className="flex gap-2">
                <input type="checkbox" required />I verified these details with
                the company’s bank.
              </label>
              <Button disabled={busy}>
                {busy ? "Saving…" : "Save payment details"}
              </Button>
            </form>
          </details>
        </>
      )}
      {selected && (
        <Review
          row={selected}
          close={() => pick(undefined)}
          done={(s) => {
            pick(undefined);
            say(s);
            reload((x) => x + 1);
            onChange();
          }}
        />
      )}
    </section>
  );
}
