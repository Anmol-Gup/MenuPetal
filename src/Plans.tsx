import { AdminBilling } from "./AdminBilling";
import { AdminSubscription } from "./AdminSubscription";
import {
  paymentTerms,
  active,
  accessName,
  scheduled,
  type Access,
} from "./billingUtils";
import { InstallApp } from "./InstallApp";
import { useState, useEffect, useRef } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "./shared";
import { db, type Restaurant } from "./data";
import { Dialog } from "./Dialog";
import { plans, rupees, contact, instagram } from "./site";

export { active, type Access } from "./billingUtils";
export const planLabel = (a?: Access) =>
  !a
    ? "Free draft"
    : accessName(a) +
      (scheduled(a)
        ? " · Scheduled"
        : a.suspended
          ? " · Suspended"
          : a.expires
            ? (active(a) ? " · Ends " : " · Expired ") +
              new Date(a.expires).toLocaleDateString("en-IN")
            : "");

function useSelection(initial?: string, access?: Access) {
  const [tier, select] = useState(
    initial === "whatsapp" ? "whatsapp" : "digital",
  );
  const months = 1;
  const plan = plans.find((p) => p.id === tier)!;
  return {
    tier,
    months,
    ...paymentTerms(access, plan),
    name: plan.name,
    fields: (
      <label className="block">
        Monthly plan
        <select value={tier} onChange={(e) => select(e.target.value)}>
          {plans.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {rupees(p.month)}
            </option>
          ))}
        </select>
      </label>
    ),
  };
}
function expiryCountdown(expires: string) {
  const minutes = Math.max(
    1,
    Math.ceil((Date.parse(expires) - Date.now()) / 60000),
  );
  if (minutes < 60)
    return minutes === 1 ? "1 minute left" : minutes + " minutes left";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour left" : hours + " hours left";
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day left" : days + " days left";
}
export function PlanPanel({
  r,
  open,
  upgrade,
  toggle,
}: {
  r: Restaurant;
  open: boolean;
  upgrade?: boolean;
  toggle: (v: boolean) => void;
}) {
  const a = r.access;
  const choice = useSelection(
    upgrade
      ? "whatsapp"
      : a?.plan || (r.ordering_enabled ? "whatsapp" : "digital"),
    a,
  );
  const [email, setEmail] = useState("");
  useEffect(() => {
    db!.auth
      .getSession()
      .then(({ data }) => setEmail(data.session?.user.email || ""));
  }, []);
  const planPhone = a?.suspended ? contact.whatsapp : contact.salesWhatsapp;
  const request = [
    a?.suspended || a?.starter_end
      ? "Hi MenuPetal, I need help with my plan."
      : "Hi MenuPetal, please send UPI payment details for my plan.",
    r.name,
    email,
    r.id,
    ...(a?.starter_end || a?.suspended
      ? []
      : [choice.name + " · " + rupees(choice.amount) + " due for one month"]),
  ].join("\n");
  const encoded = encodeURIComponent(request);
  return (
    <section className="card flex flex-wrap items-center justify-between gap-4">
      <div>
        <h3>{planLabel(a)}</h3>
        {active(a) && a?.expires && (
          <p className="font-semibold">{expiryCountdown(a.expires)}</p>
        )}
        {a?.suspended ? (
          <p>Contact support to restore access.</p>
        ) : a?.starter_end ? (
          <p>Starter takes over when Plus expires.</p>
        ) : a?.cancel_at_end && active(a) ? (
          <p>Cancellation scheduled. Access continues until expiry.</p>
        ) : !active(a) ? (
          <p>
            Your private preview is free. Activate a plan to share your menu.
          </p>
        ) : a?.expires && Date.parse(a.expires) - Date.now() < 604800000 ? (
          <p>Renew this week to keep your QR code working.</p>
        ) : null}
      </div>
      <div className="flex gap-2 flex-wrap">
        <Button asChild>
          <Link to="/dashboard/billing">Billing &amp; Plan</Link>
        </Button>
        <Button variant="outline" onClick={() => toggle(true)}>
          Contact team
        </Button>
      </div>
      {open && (
        <Dialog
          title={a?.suspended ? "Contact support" : "Choose your plan"}
          close={() => toggle(false)}
        >
          {a?.suspended || a?.starter_end ? (
            <p>Contact our team before making another payment.</p>
          ) : (
            <>
              {choice.fields}
              <strong className="block text-xl">
                {rupees(choice.amount)} for 1 month
              </strong>
              <p className="text-sm">
                {choice.tier === "digital"
                  ? "Public QR menu, customization and Google reviews."
                  : "Includes the QR menu, takeaway, delivery and custom enquiries."}
              </p>
              <p>
                {choice.description} To pay by UPI and submit your reference,
                use Billing &amp; Plan.
              </p>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {planPhone && (
              <Button asChild>
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href={"https://wa.me/" + planPhone + "?text=" + encoded}
                >
                  WhatsApp
                </a>
              </Button>
            )}
            {contact.email && (
              <Button asChild variant="outline">
                <a
                  href={
                    "mailto:" +
                    contact.email +
                    "?subject=MenuPetal%20plan&body=" +
                    encoded
                  }
                >
                  Email
                </a>
              </Button>
            )}
            {instagram && (
              <Button asChild variant="outline">
                <a href={instagram} target="_blank" rel="noopener noreferrer">
                  Instagram
                </a>
              </Button>
            )}
          </div>
          <textarea
            aria-label="Message to MenuPetal"
            className="text-sm"
            rows={5}
            readOnly
            onFocus={(e) => e.target.select()}
            value={request}
          />
          <Button variant="ghost" onClick={() => window.location.reload()}>
            Refresh after activation
          </Button>
        </Dialog>
      )}
    </section>
  );
}

type Row = Access & {
  account_id?: string;
  status?: string;
  id: string;
  business: string;
  email: string;
};
type Action = "activate" | "suspend" | "resume";
type Payment = { tier: string; months: number; amount: number; utr: string };
function statusOf(row: Row) {
  if (!row.plan) return "Free draft";
  if (row.suspended) return "Suspended";
  if (scheduled(row)) return "Scheduled";
  if (!active(row)) return "Expired";
  if (row.expires && Date.parse(row.expires) - Date.now() <= 7 * 86400000)
    return "Due soon";
  return "Active";
}

export function PlanAdmin() {
  const [queueVersion, refreshQueue] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [term, search] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [selected, pick] = useState<Row>();
  const [loading, setLoading] = useState(true);
  const [status, say] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const request = useRef(0);
  const saving = useRef(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [limited, setLimited] = useState(false);
  const results = useRef<HTMLParagraphElement>(null);
  const pages = Math.ceil(total / 10);
  async function load(q: string, target = page, state = filter) {
    const seq = ++request.current;
    setLoading(true);
    setProblem("");
    setQuery(q);
    setFilter(state);
    const response = await db!.rpc("plan_directory_page", {
      search_term: q,
      status_filter: state,
      page_number: target,
    });
    if (seq !== request.current) return;
    let { data, error } = response;
    setLimited(false);
    // Older projects still return up to 100 businesses until migration 014.
    if (error?.code === "PGRST202") {
      const legacy = await db!.rpc("plan_directory", { search_term: q });
      if (seq !== request.current) return;
      error = legacy.error;
      const all: Row[] = legacy.data || [];
      setLimited(all.length === 100);
      const matches = all.filter(
        (row) => state === "All" || statusOf(row) === state,
      );
      const current = Math.max(
        1,
        Math.min(target, Math.ceil(matches.length / 10)),
      );
      data = {
        rows: matches.slice((current - 1) * 10, current * 10),
        page: current,
        total: matches.length,
      };
    }
    setRows(data?.rows ?? []);
    setTotal(data?.total ?? 0);
    setPage(data?.page ?? 1);
    if (error) setProblem(error.message);
    setLoading(false);
  }
  useEffect(() => {
    load("");
  }, []);
  async function update(operation: Action, payment?: Payment) {
    if (!selected || saving.current) return;
    saving.current = true;
    wait(true);
    fail("");
    try {
      const { error } = await db!.rpc("manage_plan", {
        rid: selected.id,
        operation,
        ...payment,
      });
      if (error) {
        fail(
          error.code === "23505"
            ? "This payment reference has already been used. Check the current plan before retrying."
            : error.message,
        );
        return;
      }
      pick(undefined);
      say(
        selected.business +
          " · " +
          (payment
            ? "Payment recorded. Subscription updated."
            : operation === "resume"
              ? "Access resumed."
              : "Access suspended."),
      );
      await load(query);
    } finally {
      saving.current = false;
      wait(false);
    }
  }
  function move(target: number) {
    results.current?.focus();
    results.current?.scrollIntoView({ block: "start" });
    void load(query, target);
  }
  return (
    <main className="w-full space-y-5 px-4 pt-5 pb-12 md:px-6 lg:px-10">
      <div className="flex justify-between items-center">
        <Link
          to="/dashboard?view=owner"
          className="inline-flex items-center gap-2 min-h-11 text-orange-800 font-semibold"
        >
          <ArrowLeft size={18} /> Dashboard
        </Link>
        <Button
          variant="outline"
          disabled={loading}
          onClick={() => {
            say("");
            refreshQueue((x) => x + 1);
            load(query);
          }}
        >
          <RefreshCw className={loading ? "animate-spin" : ""} size={16} />
          Refresh
        </Button>
      </div>
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-3xl">Plan administration</h1>
        <InstallApp />
      </div>
      <AdminBilling
        version={queueVersion}
        onChange={() => {
          void load(query);
        }}
      />
      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_12rem] gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          say("");
          load(term.trim(), 1);
        }}
      >
        <input
          type="search"
          aria-label="Business, email or ID"
          placeholder="Business, email or ID"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <Button disabled={loading}>Search</Button>
        <select
          className="max-sm:col-span-2"
          aria-label="Filter results by status"
          value={filter}
          onChange={(e) => load(query, 1, e.target.value)}
        >
          {[
            "All",
            "Free draft",
            "Active",
            "Scheduled",
            "Due soon",
            "Expired",
            "Cancelled",
            "Suspended",
          ].map((key) => (
            <option key={key} value={key}>
              {key === "All" ? "All statuses" : key}
            </option>
          ))}
        </select>
      </form>
      {status && (
        <p className="notice" role="status">
          {status}
        </p>
      )}
      {problem ? (
        <p role="alert">{problem}</p>
      ) : (
        <p
          ref={results}
          tabIndex={-1}
          role="status"
          className="text-sm scroll-mt-4"
        >
          {loading
            ? "Loading businesses…"
            : !total
              ? "No matches. Try another name, email or status."
              : `Showing ${(page - 1) * 10 + 1}–${(page - 1) * 10 + rows.length} of ${total}`}
          {!loading &&
            limited &&
            " · Limited to 100 results until Supabase migration 014 is applied."}
        </p>
      )}
      {!loading && rows.length > 0 && (
        <div className="overflow-hidden rounded-2xl border bg-white">
          <table
            aria-label="Business subscriptions"
            className="w-full table-fixed text-left text-sm [overflow-wrap:anywhere]"
          >
            <thead className="bg-orange-50 text-stone-700">
              <tr>
                <th scope="col" className="p-3 sm:px-5">
                  Business
                </th>
                <th scope="col" className="hidden md:table-cell w-[23%] p-3">
                  Plan
                </th>
                <th scope="col" className="hidden lg:table-cell w-32 p-3">
                  Expires
                </th>
                <th scope="col" className="hidden md:table-cell w-32 p-3">
                  Status
                </th>
                <th scope="col" className="w-28 sm:w-44 p-3 sm:px-5 text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const state = row.status ?? statusOf(row);
                const plan = accessName(row);
                const badge = (
                  <span
                    className={
                      "inline-block rounded-full px-2 py-1 text-xs font-semibold " +
                      (state === "Active"
                        ? "bg-green-50 text-green-800"
                        : state === "Free draft"
                          ? "bg-stone-100 text-stone-700"
                          : "bg-orange-50 text-orange-900")
                    }
                  >
                    {state}
                  </span>
                );
                const expiry = row.expires
                  ? new Date(row.expires).toLocaleDateString("en-IN")
                  : null;
                const action = row.plan ? "Manage" : "Activate";
                return (
                  <tr
                    key={row.id || row.account_id}
                    className="border-t hover:bg-orange-50/40"
                  >
                    <th scope="row" className="p-3 sm:px-5 font-normal">
                      <strong className="block">{row.business}</strong>
                      <span className="block text-stone-600">{row.email}</span>
                      <small className="block text-stone-500 select-all">
                        {row.id}
                      </small>
                      {row.plan && (
                        <span className="block mt-1 md:hidden">{plan}</span>
                      )}
                      {expiry && (
                        <span className="block text-xs lg:hidden">
                          Expires {expiry}
                        </span>
                      )}
                      <div className="mt-1 md:hidden">{badge}</div>
                    </th>
                    <td className="hidden md:table-cell p-3">{plan}</td>
                    <td className="hidden lg:table-cell p-3">
                      {expiry || "—"}
                    </td>
                    <td className="hidden md:table-cell p-3">{badge}</td>
                    <td className="p-3 sm:px-5 text-right">
                      {row.id ? (
                        <Button
                          className="w-full min-h-11 justify-center whitespace-nowrap max-sm:px-2"
                          aria-label={action + " plan for " + row.business}
                          onClick={() => {
                            fail("");
                            say("");
                            pick(row);
                          }}
                        >
                          <span>
                            {action}
                            <span className="hidden sm:inline"> plan</span>
                          </span>
                        </Button>
                      ) : (
                        <span className="text-sm">Awaiting setup</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {!loading && pages > 1 && (
        <nav
          aria-label="Business pages"
          className="flex flex-wrap gap-2 justify-center items-center"
        >
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => move(page - 1)}
          >
            Previous
          </Button>
          <span className="text-sm">
            Page {page} of {pages}
          </span>
          <Button
            variant="outline"
            disabled={page === pages}
            onClick={() => move(page + 1)}
          >
            Next
          </Button>
        </nav>
      )}
      {selected && (
        <Dialog
          title={selected.business}
          busy={busy}
          close={() => pick(undefined)}
        >
          <p>{selected.email}</p>
          <p className="text-sm">
            {planLabel(selected.plan ? selected : undefined)}
            {selected.cancel_at_end &&
              active(selected) &&
              " · Cancellation scheduled"}
            {selected.starter_end && " · Starter scheduled"}
          </p>
          <AdminSubscription
            rid={selected.id}
            busy={busy}
            wait={wait}
            done={() => {
              pick(undefined);
              say(selected.business + " · Subscription updated.");
              void load(query);
            }}
          />
          <details className="border-t pt-3">
            <summary className="cursor-pointer text-orange-800 font-semibold mb-3">
              Record a verified UPI payment or suspend access
            </summary>
            <Activation row={selected} busy={busy} update={update} />
          </details>
          {error && (
            <p role="alert" className="text-red-800">
              {error}
            </p>
          )}
        </Dialog>
      )}
    </main>
  );
}

function Activation({
  row,
  busy,
  update,
}: {
  row: Row;
  busy: boolean;
  update: (op: Action, payment?: Payment) => void;
}) {
  const {
    tier,
    months,
    fields,
    amount,
    name,
    credit,
    description,
    renewal,
    downgrade,
  } = useSelection(row.plan, row);
  const [review, setReview] = useState<{ op: Action; payment?: Payment }>();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (review) heading.current?.focus();
  }, [review]);
  const action = downgrade
    ? "Schedule Starter"
    : renewal
      ? "Renew plan"
      : credit > 0
        ? "Upgrade to Plus"
        : "Activate plan";
  return (
    <>
      <form
        hidden={!!review}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setReview({
            op: "activate",
            payment: {
              tier,
              months,
              amount: Number(f.get("amount")),
              utr: String(f.get("utr")).trim(),
            },
          });
        }}
      >
        <fieldset disabled={busy} className="space-y-4 min-w-0">
          {row.starter_end && (
            <p className="notice">
              Starter is already scheduled. No further payment is due.
            </p>
          )}
          {fields}
          {credit > 0 && <p>Unused Starter credit: {rupees(credit)}</p>}
          <label className="block">
            Verified amount (₹)
            <input
              key={amount}
              name="amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="1"
              required
              readOnly
              value={amount}
            />
          </label>
          <label className="block">
            UPI transaction reference (UTR)
            <input
              name="utr"
              required
              pattern="[A-Za-z0-9\-]{6,64}"
              minLength={6}
              maxLength={64}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
          </label>
          <label className="flex items-center min-h-12">
            <input className="shrink-0" type="checkbox" required />I checked the
            credit in my bank account.
          </label>
          <div className="grid gap-2">
            <Button disabled={!!row.starter_end}>Review payment</Button>
            {row.plan && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  setReview({ op: row.suspended ? "resume" : "suspend" })
                }
              >
                {row.suspended ? "Resume" : "Suspend"}
              </Button>
            )}
          </div>
        </fieldset>
      </form>
      {review && (
        <div className="space-y-4">
          <h3 ref={heading} tabIndex={-1}>
            Confirm access change
          </h3>
          {review.payment ? (
            <div className="notice space-y-2">
              <strong>{name} · Monthly</strong>
              <p>
                Payment of {rupees(review.payment.amount)} · UTR{" "}
                {review.payment.utr}
              </p>
              {credit > 0 && (
                <p>Includes {rupees(credit)} unused Starter credit.</p>
              )}
              <p>{description}</p>
              {row.suspended && <p>Activation also removes the suspension.</p>}
            </div>
          ) : (
            <p>
              {review.op === "resume"
                ? "Remove the suspension without changing the expiry date."
                : "Block public access immediately. Menu data and the expiry date stay unchanged."}
            </p>
          )}
          <div className="grid gap-2">
            <Button
              disabled={busy || (!!review.payment && !!row.starter_end)}
              onClick={() => update(review.op, review.payment)}
            >
              {busy
                ? "Saving…"
                : review.payment
                  ? action
                  : review.op === "resume"
                    ? "Resume access"
                    : "Suspend access"}
            </Button>
            <Button
              disabled={busy}
              variant="outline"
              onClick={() => setReview(undefined)}
            >
              Go back
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
