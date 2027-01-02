const env = import.meta.env;
const email =
  env.VITE_CONTACT_EMAIL?.trim() || "contact.agbusinesssolutions@gmail.com";
function whatsappNumber(value: string) {
  const phone = value.replace(/[\s()-]/g, "");
  return /^\+?[1-9]\d{7,14}$/.test(phone) ? phone.replace(/^\+/, "") : "";
}
const whatsapp = whatsappNumber(
  env.VITE_WHATSAPP_NUMBER?.trim() || "+919250301128",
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
  company:
    env.VITE_COMPANY_LEGAL_NAME?.trim() ||
    "AG Enterprises & Technologies (OPC) Pvt. Ltd.",
  website: website(
    env.VITE_COMPANY_WEBSITE?.trim() ?? "https://agenterprisestech.vercel.app/",
  ),
};

export const rupees = (value: number) => "₹" + value.toLocaleString("en-IN");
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
export const policiesUpdated = "2 January 2027";
const registeredAddress =
  "397/12/1 Meerapur, Nehru Nagar, Allahabad 211003, Uttar Pradesh";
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
          "Plan payments made earlier: plan, amount, dates and transaction reference.",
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
          "WhatsApp and your UPI app handle messages and payments under their own policies.",
        ],
        "These providers may process data outside India. We do not sell your data.",
      ],
      [
        "How long we keep it",
        "We keep account, menu and order data while the account exists. Deleting your account in Settings removes your account, businesses, menus, images and their orders. Records of earlier plan payments and plan changes are kept for accounting and legal reasons. Copies may remain in provider backups for a limited time.",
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
    text: "The terms for using MenuPetal: fees, ordering and each party’s responsibilities.",
    sections: [
      [
        "The service",
        "MenuPetal lets a food business publish a digital menu with a link and QR code and, receive takeaway, delivery and custom order requests. By creating an account or placing an order through a menu, you accept these terms. Each account can create one business.",
      ],
      [
        "Fees",
        "MenuPetal is currently free. We may introduce paid plans later and will publish the price and payment terms before charging anyone.",
        "Dine-in mode is for browsing only.",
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
        "We may suspend or terminate an account that breaks these terms or the law. You can delete your account at any time in Settings.",
      ],
      [
        "Law and changes",
        "Indian law applies. The courts in Prayagraj, Uttar Pradesh have jurisdiction, subject to applicable jurisdiction rules. We may update these terms and will change the date on this page.",
      ],
      reach,
    ],
  },
  {
    path: "/refund",
    title: "Refund Policy",
    text: "MenuPetal is currently free. How refunds work for food orders and earlier plan payments.",
    sections: [
      [
        "MenuPetal fees",
        "MenuPetal is currently free, so we do not collect subscription fees. We will update this page before paid plans start.",
        "For a question about a plan payment you made earlier, email " +
          contact.email +
          " with your business name, amount, date and UPI transaction reference.",
      ],
      [
        "Food orders",
        "Money for a takeaway or delivery order goes directly to the business, not to MenuPetal. Ask that business for a cancellation or refund.",
      ],
      reach,
    ],
  },
];
