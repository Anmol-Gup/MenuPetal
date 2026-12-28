import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Copy, RefreshCw, Mail, MessageCircle } from "lucide-react";
import { Button, Busy } from "./shared";
import { db, message, type Restaurant } from "./data";
import { active, type Access } from "./Plans";
import { contact, freePlan, plans, rupees, instagram } from "./site";
import {
  dateLabel,
  paymentTerms,
  periodName,
  planName,
  accessName,
  sourceLabel,
  starterActive,
  scheduled,
  canOrder,
  type Payee,
  type PaymentInfo,
} from "./billingUtils";
import { generate } from "./generate.js";

export type Entry = PaymentInfo & {
  status: "pending_verification" | "verified" | "rejected";
  reviewed_at: string | null;
  reason: string | null;
};
type Details = {
  grants?: { at: string; action: string; access: Access }[];
  settings: Payee | null;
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
        <p>No payments yet. Submitted payments will appear here.</p>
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

function PaymentForm({
  amount,
  rid,
  settings,
  plan,
  done,
}: {
  rid: string;
  settings: Payee;
  plan: (typeof plans)[number];
  amount: number;
  done: () => void;
}) {
  const [qr, setQr] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [copy, say] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    let current = true;
    const payload =
      "upi://pay?pa=" +
      encodeURIComponent(settings.upi) +
      "&pn=" +
      encodeURIComponent(settings.payee) +
      "&am=" +
      amount.toFixed(2) +
      "&cu=INR";
    generate(payload, 600)
      .then((url) => {
        if (current) setQr(url);
      })
      .catch(() => {
        if (current) setQr("failed");
      });
    return () => {
      current = false;
    };
  }, [settings.upi, settings.payee, amount]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    const f = new FormData(e.currentTarget);
    lock.current = true;
    wait(true);
    fail("");
    try {
      const file = f.get("proof");
      let image_data = null,
        image_type = null;
      if (file instanceof File && file.size) {
        if (
          file.size > 1048576 ||
          !["image/jpeg", "image/png"].includes(file.type)
        )
          throw Error("Choose a JPEG or PNG up to 1 MB.");
        image_type = file.type;
        image_data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(Error("Could not read the file."));
          reader.readAsDataURL(file);
        });
      }
      const { error } = await db!.rpc("submit_payment", {
        rid,
        tier: plan.id,
        duration: 1,
        quoted: amount,
        utr: String(f.get("utr")).trim(),
        vpa: settings.upi,
        image_data,
        image_type,
      });
      if (error) throw error;
      done();
    } catch (err) {
      fail(message(err));
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      className="grid lg:grid-cols-[14rem_minmax(0,1fr)] gap-5"
    >
      <div className="space-y-2">
        {qr === "failed" ? (
          <p>QR unavailable. Use the UPI ID instead.</p>
        ) : qr ? (
          <img
            className="w-56 max-w-full mx-auto"
            src={qr}
            alt={"Scan to pay " + settings.payee + " " + rupees(amount)}
          />
        ) : (
          <p>Preparing QR…</p>
        )}
        <p className="font-bold">{settings.payee}</p>
        <strong className="block select-all break-all">{settings.upi}</strong>
        <Button
          variant="outline"
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(settings.upi);
              say("UPI ID copied.");
            } catch {
              say("Select the UPI ID above to copy it.");
            }
          }}
        >
          <Copy size={16} />
          Copy UPI ID
        </Button>
        <p role="status" className="text-sm">
          {copy}
        </p>
      </div>
      <fieldset disabled={busy} className="space-y-4 min-w-0">
        <p>
          Scan the HDFC UPI QR or pay using the UPI ID. Check the payee and
          amount in your banking app before paying.
        </p>
        <label className="block">
          UPI transaction reference (UTR) *
          <input
            required
            name="utr"
            pattern="[A-Za-z0-9\-]{6,64}"
            maxLength={64}
            minLength={6}
            autoComplete="off"
            placeholder="Reference from your payment receipt"
          />
        </label>
        <label className="block">
          Payment proof (optional)
          <input name="proof" type="file" accept="image/jpeg,image/png" />
        </label>
        <p className="text-sm">
          JPEG or PNG up to 1 MB. Hide unrelated details. We delete the image
          after review.
        </p>
        <p className="text-sm">
          We check the credit in our bank before activating your plan. A
          screenshot or reference alone cannot confirm payment.
        </p>
        {error && <p role="alert">{error}</p>}
        <Button disabled={busy}>
          {busy ? "Submitting…" : "Submit payment details"}
        </Button>
      </fieldset>
    </form>
  );
}

export default function Billing({
  r,
  sync,
}: {
  r: Restaurant;
  sync: (access?: Access, reason?: string) => void;
}) {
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

  const [success, say] = useState("");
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
          data.history[0]?.status === "rejected" ||
          success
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
  const { access, history, settings } = data;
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
          ? "Expired"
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
    say("");
    requestAnimationFrame(() => {
      pay.current?.focus();
      pay.current?.scrollIntoView({ block: "start" });
    });
  }
  const askingForUpi = !!chosen && canPay && !settings;
  const request = encodeURIComponent(
    [
      askingForUpi
        ? "Hi MenuPetal, please send me your UPI ID or payment QR code."
        : "Hi MenuPetal, I need help with billing.",
      r.name,
      chosen && terms && canPay
        ? chosen.name + " · " + rupees(terms.amount) + " due for one month"
        : "",
      "Business ID " + r.id,
    ]
      .filter(Boolean)
      .join("\n"),
  );
  const phone = contact.salesWhatsapp;
  const support = (
    <div className="space-y-3">
      {askingForUpi ? (
        <>
          <h3>Request your payment details</h3>
          <p>
            Message MenuPetal on WhatsApp or email us for the UPI ID or QR code.
            After paying, reply in the same conversation with your transaction
            reference (UTR). We’ll verify the payment and activate your plan.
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
                  ? "Get UPI details on WhatsApp"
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
                  encodeURIComponent(
                    askingForUpi
                      ? "MenuPetal UPI details"
                      : "MenuPetal billing support",
                  ) +
                  "&body=" +
                  request
                }
              >
                <Mail size={18} aria-hidden />
                Email billing support
              </a>
            </Button>
            <p className="text-center text-sm [overflow-wrap:anywhere]">
              {contact.email}
            </p>
          </div>
        )}
        {instagram && (
          <Button asChild variant="outline" className="self-start">
            <a href={instagram}>Instagram</a>
          </Button>
        )}
        {!phone && !contact.email && !instagram && (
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
            say("");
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
          {rupees(pending.amount)} · {pending.reference}. {success} Our team
          will verify your payment manually. Your access stays unchanged until
          approval. Please don’t pay again.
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
          <Badge
            text={currentId === "free" && current ? "Free draft" : state}
          />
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
        {access && currentId !== "free" && access.plan !== "legacy" && (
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
            <h2>Manual UPI payment</h2>
          </div>
          <div className="notice space-y-1">
            {terms.credit > 0 && (
              <p>
                Plus {rupees(chosen.month)} − unused Starter credit{" "}
                {rupees(terms.credit)}. Calculated by calendar day (IST). Submit
                your payment reference today to keep this amount.
              </p>
            )}
            <strong className="block">
              {chosen.name} · Monthly · Pay {rupees(terms.amount)}
            </strong>
          </div>
          <p>{terms.description}</p>
          {chosen.ordering && !!access?.prepaid_seconds && (
            <p>Prepaid Starter time resumes after your Plus month.</p>
          )}
          {askingForUpi && support}
          {settings && (
            <PaymentForm
              key={chosen.id}
              rid={r.id}
              settings={settings}
              plan={chosen}
              amount={terms.amount}
              done={() => {
                say("Payment details submitted.");
                refresh();
              }}
            />
          )}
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
