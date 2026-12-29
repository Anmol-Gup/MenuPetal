import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { db } from "./data";
import { whatsappLink, type Quote } from "./orders";
import {
  pickupTime,
  receiptUrl,
  rupees,
  summary,
} from "./takeawayText";
import { Button } from "./shared";

type Order = {
  quote: Quote;
  status: string;
  number?: string;
  reason?: string;
  created: string;
  reviewed?: string;
  preferred?: string;
  ready?: string;
  collected?: string;
  changed?: boolean;
  utr?: string;
  customer?: string;
  phone_end?: string;
  logo?: string;
  contact?: string;
  review?: string;
};

const time = (at: string) =>
  new Date(at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

function headline(o: Order) {
  if (o.status === "rejected") return "Payment rejected";
  if (o.status !== "confirmed") return "Waiting for confirmation";
  if (o.collected) return "Order collected";
  return o.ready ? "Ready for pickup" : "Order confirmed";
}

// Signed links only work while the menu is published, so a logo is optional.
async function logoLink(path?: string) {
  if (!path || !db) return "";
  if (path.startsWith("https://")) return path;
  const { data } = await db.storage
    .from("menu-media")
    .createSignedUrl(path, 3600);
  return data?.signedUrl || "";
}

async function logoData(path?: string) {
  try {
    const url = await logoLink(path);
    if (!url) return "";
    const image = await createImageBitmap(await (await fetch(url)).blob());
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 200;
    canvas.getContext("2d")!.drawImage(image, 0, 0, 200, 200);
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}

async function downloadPdf(o: Order) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a5" });
  // The built-in PDF fonts have no rupee sign.
  const plain = (text: string) => text.replaceAll("₹", "Rs. ");
  let y = 14;
  function line(text: string, size = 10, bold = false) {
    pdf.setFontSize(size);
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    for (const part of pdf.splitTextToSize(plain(text), 124)) {
      if (y > 198) {
        pdf.addPage();
        y = 14;
      }
      pdf.text(part, 12, y);
      y += size * 0.5;
    }
  }
  const logo = await logoData(o.logo);
  if (logo) {
    pdf.addImage(logo, "PNG", 116, 8, 20, 20);
  }
  line(o.quote.business, 15, true);
  if (o.quote.address) line(o.quote.address);
  if (o.contact) line("Phone " + o.contact);
  y += 6;
  line("Order " + o.number + " · Takeaway", 13, true);
  line("Ordered " + time(o.created));
  line("Payment verified " + time(o.reviewed!));
  line("Customer " + o.customer + " · phone ending " + o.phone_end);
  y += 4;
  for (const item of o.quote.lines)
    line(
      item.name +
        "  " +
        item.quantity +
        " x " +
        rupees(item.price) +
        " = " +
        rupees(item.amount),
    );
  y += 3;
  line("Subtotal " + rupees(o.quote.subtotal));
  line("Total paid " + rupees(o.quote.total), 13, true);
  line("Payment method: UPI");
  if (o.utr) line("UTR " + o.utr);
  line("Payment status: verified by the business");
  pdf.save("receipt-" + o.number + ".pdf");
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="flex justify-between gap-4">
      <span className="text-stone-600 shrink-0">{label}</span>
      <span className="min-w-0 text-right font-semibold break-words">
        {children}
      </span>
    </p>
  );
}

export default function Receipt() {
  const [order, set] = useState<Order>(),
    [error, fail] = useState(""),
    [copied, copy] = useState(false),
    [numberCopied, copyNumber] = useState(false),
    [busy, wait] = useState(false),
    [logo, setLogo] = useState("");
  const ticket = location.hash.slice(1);
  const load = useCallback(async () => {
    const { data, error } = await db!.rpc("takeaway_receipt", {
      secret: ticket,
    });
    if (error || !data)
      fail(
        "Unable to load this order. Check your private link or contact the business.",
      );
    else {
      fail("");
      set(data);
    }
  }, [ticket]);
  const finished = !!order && (order.status === "rejected" || !!order.collected);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    logoLink(order?.logo)
      .then(setLogo)
      .catch(() => setLogo(""));
  }, [order?.logo]);
  useEffect(() => {
    if (finished) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 20000);
    return () => clearInterval(timer);
  }, [load, finished]);
  if (!order)
    return (
      <main className="max-w-lg mx-auto p-4 my-6">
        <p className="card" role="status">
          {error || "Loading order…"}
        </p>
      </main>
    );
  const confirmed = order.status === "confirmed";
  const rejected = order.status === "rejected";
  // Collecting straight away also stamps "ready" with the same time, so that
  // does not count as the restaurant marking the order ready.
  const ready = order.ready !== order.collected ? order.ready : undefined;
  const steps: [string, boolean, string?][] = [
    ["Order submitted", true],
    ["Payment verified", confirmed, order.reviewed],
    ["Order confirmed", confirmed],
    ["Ready for pickup", !!ready, ready],
    ["Collected", !!order.collected, order.collected],
  ];
  const share = [
    order.number && confirmed ? "Order " + order.number : "My takeaway order",
    summary(order.quote),
    receiptUrl(ticket),
  ].join("\n");
  return (
    <main className="max-w-lg mx-auto p-2 sm:p-4 sm:my-6">
      <section className="card space-y-5 break-words">
        <div
          className={
            "rounded-xl p-3 " +
            (confirmed
              ? "bg-green-50 text-green-900"
              : rejected
                ? "bg-red-50 text-red-900"
                : "bg-amber-50 text-amber-900")
          }
          role="status"
        >
          <h1 className="text-2xl">{headline(order)}</h1>
          {confirmed && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-3xl font-bold tracking-wide">{order.number}</p>
              <Button
                variant="outline"
                className="print:hidden"
                aria-label={"Copy order number " + order.number}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(order.number!);
                    copyNumber(true);
                  } catch {
                    window.prompt("Copy your order number", order.number);
                  }
                }}
              >
                {numberCopied ? <Check size={16} /> : <Copy size={16} />}
                {numberCopied ? "Copied" : "Copy"}
              </Button>
            </div>
          )}
          {!confirmed && !rejected && (
            <p>
              Your payment is being checked. This order is not confirmed yet. If
              you have already paid, do not pay again.
            </p>
          )}
          {rejected && (
            <p>
              {order.reason} If money left your account, contact the business
              before paying again.
            </p>
          )}
        </div>
        {!rejected && (
          <ol className="space-y-2 text-sm">
            {steps.map(([name, done, at]) => (
              <li
                key={name}
                className={
                  "flex flex-wrap justify-between gap-x-3 " +
                  (done ? "font-bold" : "text-stone-500")
                }
              >
                <span>
                  <span aria-hidden>{done ? "✓ " : "○ "}</span>
                  {name}
                  <span className="sr-only">{done ? " done" : " not yet"}</span>
                </span>
                {done && at && (
                  <time dateTime={at} className="font-normal text-stone-600">
                    {time(at)}
                  </time>
                )}
              </li>
            ))}
          </ol>
        )}
        <div>
          {logo && (
            <img
              src={logo}
              alt={order.quote.business + " logo"}
              className="mb-2 size-16 rounded-full border object-cover"
              onError={() => setLogo("")}
            />
          )}
          <h2 className="text-lg">{order.quote.business}</h2>
          <p className="text-sm">
            {order.customer} · phone ending {order.phone_end} · Takeaway ·{" "}
            {time(order.created)}
          </p>
        </div>
        <ul className="divide-y">
          {order.quote.lines.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-2">
              <span>
                {item.name} × {item.quantity}
                <small className="block text-stone-500">
                  {rupees(item.price)} each
                </small>
              </span>
              <span>{rupees(item.amount)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between text-sm">
          Subtotal <span>{rupees(order.quote.subtotal)}</span>
        </p>
        <p className="flex justify-between text-xl font-bold">
          {confirmed ? "Total paid" : "Total"}
          <span>{rupees(order.quote.total)}</span>
        </p>
        <section
          aria-labelledby="payment-heading"
          className="rounded-xl border p-3 space-y-1 text-sm"
        >
          <h2 id="payment-heading" className="text-base">
            Payment details
          </h2>
          <Detail label="Method">UPI</Detail>
          <Detail label={confirmed ? "Amount paid" : "Amount"}>
            {rupees(order.quote.total)}
          </Detail>
          {order.utr && <Detail label="UTR">{order.utr}</Detail>}
          <Detail label="Status">
            {confirmed
              ? "Verified"
              : rejected
                ? "Not accepted"
                : "Pending verification"}
          </Detail>
        </section>
        <section
          aria-labelledby="pickup-heading"
          className="rounded-xl border p-3 space-y-1 text-sm"
        >
          <h2 id="pickup-heading" className="text-base">
            Pickup information
          </h2>
          {order.preferred && (
            <Detail label="Preferred time">
              {pickupTime(order.preferred)}
            </Detail>
          )}
          {order.quote.address && (
            <Detail label="Address">{order.quote.address}</Detail>
          )}
          {order.contact && (
            <Detail label="Phone">
              <a className="underline" href={"tel:" + order.contact}>
                {order.contact}
              </a>
            </Detail>
          )}
        </section>
        {error && <p role="alert">{error}</p>}
        <div className="grid gap-2 print:hidden">
          {order.review && (
            <Button asChild>
              <a href={order.review} target="_blank" rel="noreferrer">
                Rate us on Google
              </a>
            </Button>
          )}
          {confirmed && (
            <>
              <Button
                className="bg-[#c44408] hover:bg-[#a83a07]"
                disabled={busy}
                onClick={async () => {
                  wait(true);
                  try {
                    await downloadPdf(order);
                  } catch {
                    fail("Couldn’t create the PDF. Try Print receipt instead.");
                  } finally {
                    wait(false);
                  }
                }}
              >
                {busy ? "Preparing…" : "Download receipt (PDF)"}
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                Print receipt
              </Button>
            </>
          )}
          {!finished && (
            <Button variant="outline" onClick={() => void load()}>
              Refresh order status
            </Button>
          )}
          <Button asChild variant="outline">
            <a
              href={whatsappLink(order.quote.phone, share)}
              target="_blank"
              rel="noreferrer"
            >
              Share with restaurant on WhatsApp
            </a>
          </Button>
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
        </div>
      </section>
    </main>
  );
}
