const env = import.meta.env;
const email =
  env.VITE_CONTACT_EMAIL?.trim() || "contact.agbusinesssolutions@gmail.com";
const salesNumber = "919250301128";
function whatsappNumber(value: string) {
  const phone = value.replace(/[\s()-]/g, "");
  if (phone.replace(/^\+/, "") === salesNumber.slice(2)) return salesNumber;
  return /^\+?[1-9]\d{7,14}$/.test(phone) ? phone.replace(/^\+/, "") : "";
}
const whatsapp = whatsappNumber(
  env.VITE_WHATSAPP_NUMBER?.trim() || "+917317482162",
);
function website(value: string) {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      url.hostname.includes(".") &&
      !url.username &&
      !url.password
    )
      return url.href;
  } catch {
    /* Leave missing or malformed links inactive. */
  }
}

export const contact = {
  email:
    /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(
      email,
    )
      ? email
      : "",
  whatsapp,
  salesWhatsapp: whatsappNumber(
    env.VITE_SALES_WHATSAPP_NUMBER?.trim() || salesNumber,
  ),
  company:
    env.VITE_COMPANY_LEGAL_NAME?.trim() ||
    "AG Enterprises & Technologies (OPC) Pvt. Ltd.",
  website: website(
    env.VITE_COMPANY_WEBSITE?.trim() ?? "https://agenterprisestech.vercel.app/",
  ),
};

import { plans, rupees } from "../supabase/functions/_shared/plans";
export { plans, rupees };
export const instagram = /^[a-z0-9_.]{1,30}$/i.test(
  env.VITE_INSTAGRAM_HANDLE || "",
)
  ? "https://www.instagram.com/" + env.VITE_INSTAGRAM_HANDLE + "/"
  : "";

type Section = [heading: string, ...body: (string | string[])[]];
type Policy = {
  path: string;
  title: string;
  text: string;
  sections: Section[];
};
export const policiesUpdated = "30 December 2026";
const [starter, plus] = plans.map((plan) => rupees(plan.month));
const registeredAddress =
  "397/12/1 Meerapur, Nehru Nagar, Allahabad 211003, Uttar Pradesh";
const paymentMethod =
  "Plans are paid manually by UPI, using the UPI ID or QR code we share with you. There is no payment gateway, automatic renewal or automatic deduction. We activate or renew a plan after we manually verify that your payment has reached us.";
const reach: Section = [
  "Contact us",
  "MenuPetal is run by " + contact.company + ".",
  "Registered office: " + registeredAddress,
  "Email " + contact.email + " with any question or complaint about this page.",
];

export const policies: Policy[] = [
  {
    path: "/privacy",
    title: "Privacy Policy",
    text: "What MenuPetal collects from business owners and their customers, how it is used and how to have it deleted.",
    sections: [
      [
        "Who this covers",
        "Business owners who create a MenuPetal account, and customers who open a menu or place an order through one. When you order from a business, that business receives your details and is responsible for how it uses them. MenuPetal stores and shows them for the business.",
      ],
      [
        "What business owners give us",
        [
          "Account details: name, email and password. Passwords are stored in hashed form.",
          "Business details: name, address, phone, email, social links, hours, UPI ID, logo, photos and menu. Once you publish, the menu and contact details are public.",
          "Plan payments: plan, amount, dates and transaction reference. A payment screenshot you send us on WhatsApp or email stays in that conversation.",
        ],
      ],
      [
        "What customers give us",
        [
          "Takeaway orders: name, phone number, preferred time, instructions, items, UPI reference and, if you choose to attach it, a payment screenshot. The business uses these to check your payment and prepare your order. The screenshot is removed once the business confirms or rejects the payment.",
          "Delivery and custom requests: these open a WhatsApp message that you send yourself. We do not store them, your delivery address or your reference photos.",
          "Browsing a menu needs no account.",
        ],
      ],
      [
        "Your private receipt link",
        "Anyone who has the link can see the order summary, your name and the last four digits of your phone number. Share it only with people you trust.",
      ],
      [
        "What stays in your browser",
        "We use browser storage, not advertising cookies, to keep owners signed in, remember a cart and the chosen order type until the tab is closed, keep your last delivery message (including your name, phone number and address) until then so you can reopen it, show a recent takeaway order link for 24 hours and remember a few dashboard choices. You can clear it in your browser settings.",
      ],
      [
        "Services we use",
        [
          "Supabase stores accounts, menus, orders and images.",
          "Vercel hosts the website and provides visit statistics without cookies.",
          "Google Fonts may be loaded when a menu or the appearance settings use an additional font.",
          "Gmail may be used to send plan confirmations and expiry reminders.",
          "WhatsApp and your UPI app handle messages and payments under their own policies.",
        ],
        "These providers may process data outside India. We do not sell your data.",
      ],
      [
        "How long we keep it",
        "We keep account, menu and order data while the account exists. Deleting your account in Settings removes your account, businesses, menus, images and their orders. Records of plan payments and plan changes are kept for accounting and legal reasons. Copies may remain in provider backups for a limited time.",
      ],
      [
        "Your choices",
        "You can ask to see, correct or delete your data, or raise a grievance, by emailing us. We aim to respond within 30 days of receiving a complete request. Customers can also ask the business they ordered from. We may share information when the law requires it.",
      ],
      [
        "Changes",
        "We will update this page and its date when our practices change.",
      ],
      reach,
    ],
  },
  {
    path: "/terms",
    title: "Terms and Conditions",
    text: "The terms for using MenuPetal: plans, payments, ordering and each party’s responsibilities.",
    sections: [
      [
        "The service",
        "MenuPetal lets a food business publish a digital menu with a link and QR code and, on the Plus plan, receive takeaway, delivery and custom order requests. By creating an account or placing an order through a menu, you accept these terms. Each account can create one business.",
      ],
      [
        "Plans",
        [
          "Free, ₹0: build and preview your menu privately. It is not public.",
          "Starter, " +
            starter +
            " a month: a public menu with QR code, custom branding, search, diet filters and Google review requests.",
          "Plus, " +
            plus +
            " a month: everything in Starter, plus takeaway with UPI verification and receipts, delivery requests on WhatsApp, a cart and custom enquiries. Dine-in mode is for browsing only.",
        ],
      ],
      [
        "Payment and activation",
        "Paid plans are monthly. " + paymentMethod,
        "Refunds are covered by our Refund Policy.",
      ],
      [
        "Renewal, changes and expiry",
        [
          "Renewing the same plan adds one month to the current expiry.",
          "Upgrading from a paid Starter plan to Plus gives credit for its unused days. Starter months paid in advance continue after the Plus month.",
          "Moving from Plus to Starter keeps Plus until it expires.",
          "You can cancel at expiry in Billing & Plan and keep access for the paid term.",
          "After expiry your public menu goes offline. Your draft stays editable, and renewing restores the same QR link.",
        ],
      ],
      [
        "Your responsibilities as a business",
        [
          "Keep prices, availability, diet labels and allergen information accurate.",
          "Hold the licences your business needs, such as FSSAI registration, and charge any taxes that apply.",
          "Publish only content you have the right to use. Nothing unlawful or misleading.",
          "Check every takeaway payment in your bank account before confirming it.",
          "Use customer details only to handle their orders and enquiries.",
          "Keep your password private.",
        ],
      ],
      [
        "Orders between customers and businesses",
        "The business sells the food. Customers pay the business directly, and MenuPetal does not receive that money or take commission. A takeaway order is confirmed only when the business verifies the payment. A WhatsApp request needs the seller’s acceptance. For allergies, delivery, cancellations and refunds of an order, contact the business.",
      ],
      [
        "Availability and liability",
        "We work to keep MenuPetal running but cannot promise it will be free of interruptions or errors. It also depends on services such as your internet connection, WhatsApp and UPI apps. To the extent the law allows, we are not liable for indirect losses or for disputes between a business and its customers, and our total liability for a claim is limited to the subscription fees you paid or owed to us during the three months immediately before the event giving rise to it. These limits apply subject to applicable law, and do not limit liability for fraud, wilful misconduct or any liability that cannot be limited by law.",
      ],
      [
        "Suspension and closing",
        "We may suspend or terminate an account that breaks these terms or the law. Fees for the affected subscription period are then generally not refunded, subject to applicable law. You can delete your account at any time in Settings.",
      ],
      [
        "Law and changes",
        "Indian law applies. The courts in Prayagraj, Uttar Pradesh have jurisdiction, subject to applicable jurisdiction rules. We may update these terms and will change the date on this page. A price change does not affect a month you have already paid for.",
      ],
      reach,
    ],
  },
  {
    path: "/refund",
    title: "Refund Policy",
    text: "When MenuPetal plan payments are refunded and how to cancel a plan.",
    sections: [
      [
        "Plan payments",
        "This covers subscription fees you pay MenuPetal.",
        [
          "Free: ₹0, to set up and privately preview your menu.",
          "Starter: " + starter + " a month.",
          "Plus: " + plus + " a month.",
        ],
        paymentMethod,
      ],
      [
        "When we refund",
        [
          "You ask before the plan is activated.",
          "You paid twice for the same month.",
          "You paid more than the amount due. We refund the extra.",
          "We received your payment but cannot activate the plan you bought.",
        ],
      ],
      [
        "When we do not refund",
        "Activated plans are generally non-refundable, including when you cancel, stop using the plan or move to a smaller one, except where a refund is required by applicable law. Accounts suspended or terminated for breaking our Terms are generally not eligible for a refund for the affected subscription period, subject to applicable law.",
      ],
      [
        "Cancelling",
        "Plans never renew automatically. Choose Cancel at expiry in Billing & Plan, or simply do not renew. You keep access until the expiry date.",
      ],
      [
        "How to ask",
        "Email " +
          contact.email +
          " within 7 calendar days of payment, with your business name, registered email, amount, date and UPI transaction reference. Approved refunds are processed within 7 working days.",
      ],
      [
        "Food orders",
        "Money for a takeaway or delivery order goes directly to the business, not to MenuPetal. Ask that business for a cancellation or refund.",
      ],
      reach,
    ],
  },
];

export const freePlan = {
  id: "free",
  name: "Free",
  month: 0,
  features: [
    "Set up your Business Portfolio",
    "Add categories, dishes and photos",
    "Customise your menu",
    "Private preview only",
  ],
} as const;
