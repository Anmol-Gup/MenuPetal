import { useUser } from "./Auth";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, RefreshCw, Mail, MessageCircle } from "lucide-react";
import { Button, Busy } from "./shared";
import { db, message, type Restaurant } from "./data";
import { active, type Access } from "./Plans";
import { contact, freePlan, plans, rupees } from "./site";
import {
  dateLabel,
  billingDrafts,
  paymentTerms,
  periodName,
  planName,
  accessName,
  sourceLabel,
  starterActive,
  scheduled,
  canOrder,
  type PaymentInfo,
} from "./billingUtils";

export type Entry = PaymentInfo & {
  status: "pending_verification" | "verified" | "rejected";
  reviewed_at: string | null;
  reason: string | null;
};
type Details = {
  grants?: { at: string; action: string; access: Access }[];

  access: Access | null;
  history: Entry[];
};
const labels = {
  pending_verification: "Pending verification",
  verified: "Verified",
  rejected: "Payment rejected",
};
function Badge({ text }: { text: string }) {
  const color = ["Verified", "Active"].includes(text)
    ? "bg-green-50 text-green-800"
    : ["Expired", "Payment rejected", "Suspended"].includes(text)
      ? "bg-red-50 text-red-800"
      : "bg-orange-50 text-orange-900";
  return (
    <span
      className={
        "inline-block text-xs font-bold rounded-full px-3 py-1 " + color
      }
    >
      {text}
    </span>
  );
}

export function History({ entries }: { entries: Entry[] }) {
  return (
    <section className="card min-w-0 space-y-3">
      <h2>Payment history</h2>
      {!entries.length ? (
        <p>Payments appear here after our team verifies them.</p>
      ) : (
        <>
          <p className="text-sm">
            Payment dates show when details were submitted or recorded by an
            admin.
          </p>
          <div
            role="region"
            aria-label="Payment history"
            tabIndex={0}
            className="overflow-x-auto"
          >
            <table className="text-sm text-left w-full whitespace-nowrap">
              <thead className="bg-orange-50">
                <tr>
                  {[
                    "Payment date",
                    "Plan",
                    "Period",
                    "Amount",
                    "UPI reference",
                    "Status",
                    "Verified on",
                  ].map((h) => (
                    <th key={h} scope="col" className="p-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {entries.map((e, i) => (
                  <tr key={i} className="border-b">
                    <td className="p-3">{dateLabel(e.submitted_at)}</td>
                    <td className="p-3">{planName(e.plan)}</td>
                    <td className="p-3">{periodName(e.months)}</td>
                    <td className="p-3">{rupees(e.amount)}</td>
                    <td className="p-3">{e.reference}</td>
                    <td className="p-3">
                      <Badge text={labels[e.status]} />
                      {e.reason && (
                        <p className="whitespace-normal min-w-44 max-w-xs break-words">
                          {e.reason}
                        </p>
                      )}
                    </td>
                    <td className="p-3">
                      {e.status === "verified" ? dateLabel(e.reviewed_at) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export default function Billing({
  r,
  sync,
}: {
  r: Restaurant;
  sync: (access?: Access, reason?: string) => void;
}) {
  const email = useUser("email");
  const [params] = useSearchParams();
  const [changing, setChanging] = useState(false);
  const [changeError, setChangeError] = useState("");
  async function cancelAtEnd(cancel: boolean, expiry: string) {
    if (
      cancel &&
      !confirm(
        "Keep access until " +
          dateLabel(expiry) +
          " and then return to Free? Your menu and settings will be saved.",
      )
    )
      return;
    setChanging(true);
    setChangeError("");
    try {
      const { error } = await db!.rpc("set_plan_cancellation", {
        rid: r.id,
        cancel,
      });
      if (error) throw error;
      refresh();
    } catch (e) {
      setChangeError(message(e));
    } finally {
      setChanging(false);
    }
  }
  const [data, set] = useState<Details>(),
    [error, fail] = useState(""),
    [rev, reload] = useState(0);
  const [selected, pick] = useState<string>(
    plans.find((p) => p.id === params.get("upgrade"))?.id ?? "",
  );

  const syncRef = useRef(sync);
  syncRef.current = sync;
  const pay = useRef<HTMLElement>(null);
  useEffect(() => {
    let current = true;
    db!.rpc("business_billing", { rid: r.id }).then(({ data, error }) => {
      if (!current) return;
      if (error)
        fail(
          error.code === "PGRST202"
            ? "Billing requires Supabase migration 015."
            : error.message,
        );
      else {
        set(data);
        if (
          data.history.some(
            (e: Entry) => e.status === "pending_verification",
          ) ||
          data.history[0]?.status === "rejected"
        )
          requestAnimationFrame(() =>
            document.getElementById("payment-update")?.focus(),
          );
        syncRef.current(
          data.access ?? undefined,
          data.history[0]?.status === "rejected"
            ? data.history[0].reason
            : undefined,
        );
      }
    });
    return () => {
      current = false;
    };
  }, [r.id, rev]);
  useEffect(() => {
    const now = Date.now();
    const next = Math.min(
      ...[data?.access?.starts, data?.access?.expires]
        .map((d) => Date.parse(d || ""))
        .filter((t) => t > now),
    );
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(
      () => reload((v) => v + 1),
      Math.min(next - now + 100, 2147483647),
    );
    return () => window.clearTimeout(timer);
  }, [data]);
  function refresh() {
    set(undefined);
    fail("");
    pick("");
    reload((x) => x + 1);
  }
  if (error)
    return (
      <section className="card space-y-4">
        <p role="alert">{error}</p>
        <Button onClick={refresh}>Retry</Button>
      </section>
    );
  if (!data) return <Busy />;
  const { access, history } = data;
  const current = plans.find((p) => p.id === access?.plan);
  const pending = history.find((e) => e.status === "pending_verification");
  const days = access?.expires
    ? Math.ceil((Date.parse(access.expires) - Date.now()) / 86400000)
    : null;
  const state = !access
    ? "Free draft"
    : access.suspended
      ? "Suspended"
      : scheduled(access)
        ? "Scheduled"
        : !active(access)
          ? access.cancel_at_end
            ? "Cancelled"
            : "Expired"
          : access.cancel_at_end
            ? "Ending at expiry"
            : days !== null && days <= 7
              ? "Expiring soon"
              : "Active";
  const currentId =
    !access ||
    (!active(access) &&
      !access.suspended &&
      !scheduled(access) &&
      !starterActive(access))
      ? "free"
      : active(access)
        ? access.plan === "legacy"
          ? "free"
          : access.plan
        : starterActive(access)
          ? "digital"
          : null;
  const existing = access?.plan === "legacy";
  const chosen = plans.find((p) => p.id === selected);
  const terms = chosen && paymentTerms(access, chosen);
  const canPay =
    !pending && !access?.suspended && !access?.starter_end && !changing;
  function choose(id: string) {
    pick(id);

    requestAnimationFrame(() => {
      pay.current?.focus();
      pay.current?.scrollIntoView({ block: "start" });
    });
  }
  const askingForUpi = !!chosen && canPay;
  const { whatsapp, subject, body } = billingDrafts(
    r.name,
    email,
    access,
    chosen && terms && canPay ? { name: chosen.name, ...terms } : undefined,
    pending,
  );
  const request = encodeURIComponent(whatsapp);
  const phone = contact.salesWhatsapp;
  const support = (
    <div className="space-y-3">
      {askingForUpi ? (
        <>
          <h3>Contact MenuPetal</h3>
          <p>
            Send us the prefilled message on WhatsApp or email. We’ll reply with
            our UPI ID or QR code. After paying, send the UTR or screenshot in
            the same conversation. We’ll verify the bank credit and{" "}
            {terms?.renewal ? "renew" : "activate"} your plan.
          </p>
        </>
      ) : (
        <h3>Need help with billing?</h3>
      )}
      <div className="flex flex-wrap gap-4">
        {phone && (
          <div className="w-full sm:w-auto space-y-1">
            <Button
              asChild
              variant={askingForUpi ? "default" : "outline"}
              className="w-full"
            >
              <a
                href={"https://wa.me/" + phone + "?text=" + request}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={18} className="shrink-0" aria-hidden />
                {askingForUpi
                  ? "Contact on WhatsApp"
                  : "WhatsApp billing support"}
              </a>
            </Button>
            <p className="text-center text-sm">
              +{phone.replace(/^91(\d{5})(\d{5})$/, "91 $1 $2")}
            </p>
          </div>
        )}
        {contact.email && (
          <div className="min-w-0 w-full sm:w-auto space-y-1">
            <Button asChild variant="outline" className="w-full">
              <a
                href={
                  "mailto:" +
                  contact.email +
                  "?subject=" +
                  encodeURIComponent(subject) +
                  "&body=" +
                  encodeURIComponent(body)
                }
              >
                <Mail size={18} aria-hidden />
                {askingForUpi ? "Contact by email" : "Email billing support"}
              </a>
            </Button>
            <p className="text-center text-sm [overflow-wrap:anywhere]">
              {contact.email}
            </p>
          </div>
        )}
        {!phone && !contact.email && (
          <Link to="/#contact" className="underline">
            Visit MenuPetal contact page
          </Link>
        )}
      </div>
    </div>
  );
  return (
    <>
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <p>{r.name} · Manual renewal – no automatic deductions.</p>
        <Button
          variant="outline"
          onClick={() => {
            refresh();
          }}
        >
          <RefreshCw size={16} />
          Refresh
        </Button>
      </div>
      {pending ? (
        <p
          id="payment-update"
          tabIndex={-1}
          className="notice [overflow-wrap:anywhere]"
          role="status"
        >
          <strong>Pending verification</strong> · {planName(pending.plan)} ·{" "}
          {rupees(pending.amount)} · {pending.reference}. Our team will verify
          your payment manually. Your access stays unchanged until approval.
          Please don’t pay again.
        </p>
      ) : history[0]?.status === "rejected" ? (
        <p
          id="payment-update"
          tabIndex={-1}
          className="notice [overflow-wrap:anywhere]"
          role="alert"
        >
          <strong>Payment rejected</strong> · {history[0].reason} Check the
          reference or contact support before paying again.
        </p>
      ) : null}
      <section className="card space-y-4">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div>
            <p className="text-sm">
              {currentId ? "Current plan" : "Subscription"}
            </p>
            <h2>
              {currentId === "free"
                ? "Free"
                : currentId === "digital"
                  ? "Starter"
                  : accessName(access)}
            </h2>
          </div>
          <Badge text={pending && !active(access) ? "Pending" : state} />
        </div>
        {access && (
          <p className="text-sm">
            {currentId === "free" && current ? current.name + " ended · " : ""}
            {sourceLabel(access)}
          </p>
        )}
        {access?.starter_end && (
          <p className="notice">
            Starter is scheduled. Plus ends on {dateLabel(access.expires)}.
            Starter runs until {dateLabel(access.starter_end)}. Your QR code
            keeps working.
          </p>
        )}
        {access?.cancel_at_end && active(access) && (
          <p className="notice">
            Cancellation scheduled. Access ends on {dateLabel(access.expires)}.
            Your menu stays saved as a Free draft.
          </p>
        )}
        {changeError && <p role="alert">{changeError}</p>}
        {access && access.plan !== "legacy" && (
          <dl className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt>Price & period</dt>
              <dd className="font-semibold">
                {access.complimentary
                  ? "Free · " + planName(access.plan)
                  : current
                    ? rupees(current.month) + " · Monthly"
                    : "—"}
              </dd>
            </div>
            <div>
              <dt>Activated on</dt>
              <dd className="font-semibold">{dateLabel(access.starts)}</dd>
            </div>
            <div>
              <dt>Expiry</dt>
              <dd className="font-semibold">
                {access.expires ? dateLabel(access.expires) : "No expiry"}
                {days !== null &&
                  days > 0 &&
                  " · " + days + " day" + (days === 1 ? "" : "s") + " left"}
              </dd>
            </div>
          </dl>
        )}
        <p>
          {active(access ?? undefined)
            ? !canOrder(access)
              ? "Menu publishing, branding, QR sharing and Google reviews are enabled."
              : "All digital menu features and WhatsApp ordering are available. Enable requests in Business Portfolio."
            : access?.suspended
              ? "Access suspended. Contact support for help."
              : starterActive(access)
                ? "WhatsApp ordering is paused."
                : "You can edit and preview your menu. Public access requires an active plan."}
        </p>
        {starterActive(access) && !active(access) && (
          <p className="notice">
            Starter is available through {dateLabel(access?.starter_until)}.
            Renew Plus to restore WhatsApp ordering.
          </p>
        )}
        {current && canPay && !access?.complimentary && active(access) && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => choose(current.id)}>Renew now</Button>
            {current.id === "digital" && (
              <Button variant="outline" onClick={() => choose("whatsapp")}>
                Upgrade to Plus
              </Button>
            )}
            {access?.source === "upi_verified" &&
              access.cancel_at_end !== undefined &&
              access.expires && (
                <Button
                  variant="ghost"
                  onClick={() =>
                    cancelAtEnd(!access.cancel_at_end, access.expires!)
                  }
                >
                  {access.cancel_at_end
                    ? "Undo cancellation"
                    : "Cancel at expiry"}
                </Button>
              )}
          </div>
        )}
      </section>
      <PlanComparison
        currentId={currentId}
        existing={existing}
        selected={selected}
        action={(p) => (
          <Button
            disabled={!canPay}
            variant={selected === p.id ? "default" : "outline"}
            onClick={() => choose(p.id)}
          >
            {current?.id === p.id && !access?.complimentary
              ? "Renew"
              : current && active(access) && !access?.complimentary
                ? p.id === "digital"
                  ? "Downgrade"
                  : "Upgrade"
                : "Choose"}{" "}
            {p.name}
          </Button>
        )}
      />
      {chosen && terms && canPay && (
        <section ref={pay} tabIndex={-1} className="card space-y-4 scroll-mt-4">
          <div className="flex gap-3 items-center justify-between flex-wrap">
            <h2>{terms.renewal ? "Renew your plan" : "Activate your plan"}</h2>
          </div>
          <div className="notice space-y-1">
            {terms.credit > 0 && (
              <p>
                Plus {rupees(chosen.month)} − unused Starter credit{" "}
                {rupees(terms.credit)}. Credit changes daily (IST). Confirm the
                amount with our team before paying.
              </p>
            )}
            <strong className="block">
              {chosen.name} · Monthly · {rupees(terms.amount)}
            </strong>
          </div>
          <p>{terms.description}</p>
          {chosen.ordering && !!access?.prepaid_seconds && (
            <p>Prepaid Starter time resumes after your Plus month.</p>
          )}
          {support}
        </section>
      )}
      {!askingForUpi && <section className="card">{support}</section>}
      <History entries={history} />
      {!!data.grants?.length && (
        <section className="card space-y-3">
          <h2>Admin access history</h2>
          {data.grants.map((g, i) => (
            <div key={i} className="border-t pt-3 text-sm">
              <strong>
                {g.action} · {planName(g.access.plan)}
              </strong>
              <p>
                {dateLabel(g.at)} ·{" "}
                {g.access.expires
                  ? "Expiry " + dateLabel(g.access.expires)
                  : "No expiry"}
              </p>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

export function PlanComparison({
  currentId = "free",
  existing = false,
  selected,
  action,
  startFree,
}: {
  startFree?: () => void;
  currentId?: string | null;
  existing?: boolean;
  selected?: string;
  action?: (p: (typeof plans)[number]) => React.ReactNode;
}) {
  const free = existing
    ? {
        ...freePlan,
        features: [
          ...plans[0].features,
          "Browse-only menu for existing accounts",
        ],
      }
    : freePlan;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Available plans</h2>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[free, ...plans].map((p) => (
          <article
            key={p.id}
            className={
              "card min-w-0 flex flex-col items-start gap-3 " +
              (currentId === p.id
                ? "ring-2 ring-green-700"
                : selected === p.id
                  ? "ring-2 ring-orange-600"
                  : "")
            }
          >
            <div className="flex flex-wrap items-center gap-2 justify-between w-full">
              <h3>{p.name}</h3>
              {currentId === p.id && (
                <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-900">
                  Current plan
                </span>
              )}
            </div>
            <p>
              <strong className="text-3xl text-stone-900">
                {rupees(p.month)}
              </strong>{" "}
              / month
            </p>
            <ul className="space-y-2 flex-1">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2 text-sm">
                  <Check className="text-orange-700 shrink-0" size={18} />
                  {f}
                </li>
              ))}
            </ul>
            {p.id === "free" ? (
              startFree ? (
                <Button
                  className="w-full"
                  variant="outline"
                  onClick={startFree}
                >
                  Continue with Free
                </Button>
              ) : (
                <p className="text-sm">
                  {existing
                    ? "Your existing access is preserved until you switch plans."
                    : "Choose a paid plan to publish."}
                </p>
              )
            ) : (
              action?.(p)
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
