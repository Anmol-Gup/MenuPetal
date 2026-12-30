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

export { plans, rupees } from "../supabase/functions/_shared/plans";
export const instagram = /^[a-z0-9_.]{1,30}$/i.test(
  env.VITE_INSTAGRAM_HANDLE || "",
)
  ? "https://www.instagram.com/" + env.VITE_INSTAGRAM_HANDLE + "/"
  : "";

export const policies = [
  {
    path: "/privacy",
    title: "Privacy Policy",
    text: "We use account details to sign owners in and store restaurant information and images with Supabase. Published menus and contact details are public. Session data is stored in your browser. Opening WhatsApp passes your request and contact details to WhatsApp in the link. We store takeaway contact details, order details and payment references for verification and receipts. The business can view optional screenshots until review. Anyone with your private receipt link can see the order summary. Custom reference photos stay on your device. We record your subscription amount, dates and transaction reference to verify access. Optional payment images are available to our administrators during review and removed after a decision. Contact us to request correction or deletion.",
  },
  {
    path: "/terms",
    title: "Terms and Conditions",
    text: "Public access requires an active plan. Plans renew manually. After expiry your draft stays editable. Publish only content you have rights to use. Restaurant owners are responsible for accurate prices, availability, diet labels and allergen information. Confirm allergies directly with the restaurant. WhatsApp requests require the seller’s acceptance. Confirm prices, pickup and delivery directly with them.",
  },
  {
    path: "/refund",
    title: "Refund Policy",
    text: "MenuPetal subscriptions are paid directly by UPI. Include your transaction reference when contacting us about a refund. Contact us for written refund terms before paying for a plan.",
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
