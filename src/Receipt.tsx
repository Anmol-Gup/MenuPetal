import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { db } from "./data";
import { whatsappLink, type Quote } from "./orders";
import regularFont from "./fonts/receipt-regular.ttf?url";
import boldFont from "./fonts/receipt-bold.ttf?url";
import { pickupTime, receiptUrl, rupees, summary } from "./takeawayText";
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
    const paint = canvas.getContext("2d")!;
    paint.arc(100, 100, 100, 0, Math.PI * 2);
    paint.clip();
    paint.drawImage(image, 0, 0, 200, 200);
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}

// The built-in PDF fonts have no rupee sign, so embed a small subset that does.
async function fontData(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw Error("Font unavailable.");
  let binary = "";
  for (const byte of new Uint8Array(await response.arrayBuffer()))
    binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function downloadPdf(o: Order) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a5" });
  const [regular, bolder] = await Promise.all([
    fontData(regularFont),
    fontData(boldFont),
  ]);
  pdf.addFileToVFS("regular.ttf", regular);
  pdf.addFont("regular.ttf", "receipt", "normal");
  pdf.addFileToVFS("bold.ttf", bolder);
  pdf.addFont("bold.ttf", "receipt", "bold");
  const left = 12,
    right = 136,
    middle = 74;
  let y = 0;
  let font = { size: 10, bold: false, color: "#1e1a17" };
  // jsPDF cannot shape Hindi and other complex scripts, but the browser can,
  // so text outside the embedded font is drawn as a picture.
  const embedded =
    /^[\u0020-\u007e\u00a0-\u017f\u2013\u2014\u2018-\u201d\u2022\u2026\u20ac\u20b9]*$/;
  const scale = 12; // canvas pixels per millimetre
  function canvasFont() {
    const canvas = document.createElement("canvas");
    const paint = canvas.getContext("2d")!;
    const px = font.size * 0.3528 * scale;
    paint.font = `${font.bold ? 700 : 400} ${px}px sans-serif`;
    return { canvas, paint, px };
  }
  function wrap(text: string, width: number): string[] {
    if (embedded.test(text)) return pdf.splitTextToSize(text, width);
    const { paint } = canvasFont();
    const lines = [""];
    for (const word of text.split(/\s+/)) {
      const next = (lines[lines.length - 1] + " " + word).trim();
      if (
        lines[lines.length - 1] &&
        paint.measureText(next).width > width * scale
      )
        lines.push(word);
      else lines[lines.length - 1] = next;
    }
    return lines;
  }
  function write(
    text: string,
    x: number,
    y: number,
    options?: { align: "center" | "right" },
  ) {
    if (embedded.test(text)) {
      pdf.text(text, x, y, options);
      return;
    }
    const { canvas, paint, px } = canvasFont();
    const chosen = paint.font;
    canvas.width = Math.ceil(paint.measureText(text).width) || 1;
    canvas.height = Math.ceil(px * 1.6);
    paint.font = chosen; // resizing a canvas resets its settings
    paint.fillStyle = font.color;
    paint.fillText(text, 0, px * 1.15);
    const width = canvas.width / scale;
    const shift =
      options?.align === "right"
        ? width
        : options?.align === "center"
          ? width / 2
          : 0;
    pdf.addImage(
      canvas.toDataURL("image/png"),
      "PNG",
      x - shift,
      y - (px * 1.15) / scale,
      width,
      canvas.height / scale,
      undefined,
      "FAST",
    );
  }
  function style(size: number, bold = false, color = "#1e1a17") {
    font = { size, bold, color };
    pdf.setFontSize(size);
    pdf.setFont("receipt", bold ? "bold" : "normal");
    pdf.setTextColor(color);
  }
  function room(height: number) {
    if (y + height > 196) {
      pdf.addPage();
      y = 16;
    }
  }
  function box(top: number, height: number, fill: string) {
    pdf.setFillColor(fill);
    pdf.roundedRect(left, top, right - left, height, 2, 2, "F");
  }
  function centred(text: string, size: number, bold = false, color?: string) {
    style(size, bold, color);
    for (const part of wrap(text, 110)) {
      write(part, middle, y, { align: "center" });
      y += size * 0.45;
    }
  }
  // A label on the left and its value against the right edge.
  function row(label: string, value: string, strong = false) {
    style(9, false, "#6e6660");
    write(label, left, y);
    style(9, strong);
    const parts: string[] = wrap(value, 80);
    for (const part of parts) {
      write(part, right, y, { align: "right" });
      y += 4.8;
    }
  }

  pdf.setFillColor("#c44408");
  pdf.rect(0, 0, 148, 4, "F");
  y = 12;
  const logo = await logoData(o.logo);
  if (logo) {
    pdf.addImage(logo, "PNG", middle - 9, y - 2, 18, 18);
    y += 23;
  } else y += 3;
  centred(o.quote.business, 16, true);
  for (const text of [o.quote.address, o.contact && "Phone " + o.contact])
    if (text) centred(text, 9, false, "#6e6660");

  y += 2;
  box(y, 17, "#fdf3ec");
  style(8, false, "#6e6660");
  write("ORDER NUMBER · TAKEAWAY", left + 4, y + 6);
  style(17, true, "#c44408");
  write(o.number || "", left + 4, y + 13);
  pdf.setFillColor("#dcfce7");
  pdf.roundedRect(right - 28, y + 5, 24, 8, 4, 4, "F");
  style(10, true, "#166534");
  write("PAID", right - 16, y + 10.3, { align: "center" });
  y += 24;

  row("Customer", o.customer + " · phone ending " + o.phone_end);
  row("Ordered", time(o.created));
  row("Confirmed", time(o.reviewed!));
  if (o.preferred) row("Preferred pickup", pickupTime(o.preferred), true);
  if (o.quote.address) row("Pickup address", o.quote.address);

  // Item table: name, quantity, unit price and amount.
  function tableHead() {
    box(y, 8, "#f4f1ee");
    style(8, false, "#6e6660");
    write("ITEM", left + 3, y + 5.3);
    write("QTY", 86, y + 5.3, { align: "right" });
    write("PRICE", 108, y + 5.3, { align: "right" });
    write("AMOUNT", right - 3, y + 5.3, { align: "right" });
    y += 13;
  }
  y += 2;
  room(20);
  tableHead();
  for (const item of o.quote.lines) {
    style(9.5);
    const name: string[] = wrap(item.name, 62);
    const height = name.length * 4.5 + 3;
    if (y + height > 196) {
      pdf.addPage();
      y = 12;
      tableHead();
      style(9.5);
    }
    write(String(item.quantity), 86, y, { align: "right" });
    write(rupees(item.price), 108, y, { align: "right" });
    write(rupees(item.amount), right - 3, y, { align: "right" });
    for (const part of name) {
      write(part, left + 3, y);
      y += 4.5;
    }
    pdf.setDrawColor("#e7e2de");
    pdf.line(left, y - 1.5, right, y - 1.5);
    y += 3;
  }

  room(48);
  row("Subtotal", rupees(o.quote.subtotal));
  box(y - 1, 11, "#c44408");
  style(12, true, "#ffffff");
  write("Total paid", left + 4, y + 6);
  write(rupees(o.quote.total), right - 4, y + 6, { align: "right" });
  y += 17;
  row("Payment method", "UPI");
  if (o.utr) row("UTR", o.utr);
  row("Payment status", "Verified by the business");

  y += 7;
  room(12);
  centred("Thank you for ordering from " + o.quote.business + ".", 9);
  centred("We look forward to serving you again!", 9);
  y += 2;
  centred("Powered by MenuPetal", 8, false, "#9a928c");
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
  const finished =
    !!order && (order.status === "rejected" || !!order.collected);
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
    ["Order submitted", true, order.created],
    ["Payment verified", confirmed, order.reviewed],
    ["Order confirmed", confirmed, order.reviewed],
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
                    fail("Couldn’t create the PDF. Please try again.");
                  } finally {
                    wait(false);
                  }
                }}
              >
                {busy ? "Preparing…" : "Download receipt (PDF)"}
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
          <p className="text-sm text-center text-stone-600">
            Copy the private link to open this order later. The shortcut on the
            menu disappears after 24 hours.
          </p>
        </div>
      </section>
    </main>
  );
}
