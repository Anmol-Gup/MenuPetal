import { Check, Mail, MessageCircle } from "lucide-react";
import { contact } from "./site";
import { Button } from "./shared";

export default function Billing() {
  return (
    <div className="max-w-xl space-y-5">
      <section className="card space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2>Free plan</h2>
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-900">
            Active
          </span>
        </div>
        <p>Everything is free for now. There is nothing to pay.</p>
        <ul className="space-y-2 text-sm">
          {[
            "Publish your menu with a link and QR code",
            "Takeaway UPI payments and receipts",
            "WhatsApp delivery and custom orders",
            "Google review requests",
          ].map((feature) => (
            <li key={feature} className="flex gap-2">
              <Check
                aria-hidden
                size={18}
                className="shrink-0 text-orange-700"
              />
              {feature}
            </li>
          ))}
        </ul>
        <p className="notice">
          <strong>Paid plans are coming soon.</strong> We’ll tell you the price
          before they start.
        </p>
      </section>
      <section className="card space-y-3">
        <h2>Need help?</h2>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <a
              href={"https://wa.me/" + contact.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={18} aria-hidden />+
              {contact.whatsapp.replace(/^91(\d{5})(\d{5})$/, "91 $1 $2")}
            </a>
          </Button>
          {contact.email && (
            <Button asChild variant="outline" className="max-w-full">
              <a href={"mailto:" + contact.email}>
                <Mail size={18} className="shrink-0" aria-hidden />
                Email support
              </a>
            </Button>
          )}
        </div>
        {contact.email && (
          <p className="text-sm [overflow-wrap:anywhere]">{contact.email}</p>
        )}
      </section>
    </div>
  );
}
