import { useEffect, useRef, useState } from "react";
import { contact, freePlan, plans, rupees, policies } from "./site";
import { Link } from "react-router-dom";
import {
  Check,
  CircleCheck,
  ChevronDown,
  Mail,
  MessageCircle,
  Globe,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Download,
  Leaf,
  ListFilter,
  ScanLine,
  Palette,
  Star,
  ToggleRight,
  Utensils,
} from "lucide-react";
import { Brand, Button, useTitle, BackToTop } from "./shared";
import { sample, demo } from "./Menu";
import { Preview } from "./QR";
import { estimate, methods, orderText, type Method } from "./orders";
import { publicUrl } from "./data";
const features = [
  [
    ScanLine,
    "One QR code",
    "Guests scan at the table or open your link from social media. They can browse without an app or account.",
  ],
  [
    BookOpen,
    "Your menu, your order",
    "Group dishes into categories, drag them into place and add photos, descriptions and prices.",
  ],
  [
    ToggleRight,
    "Sold out today?",
    "Mark a dish sold out or hide a whole category. Guests see your changes when they refresh.",
  ],
  [
    Palette,
    "Your own look",
    "Add a logo and cover photo. Try different colours, fonts and layouts in a live preview.",
  ],
  [
    ListFilter,
    "Quick search",
    "Guests can search by dish name or description and jump between categories.",
  ],
  [
    Leaf,
    "Dietary preferences",
    "Label dishes as veg, non-veg, egg or other. Guests can filter for veg or non-veg dishes.",
  ],
  [
    Download,
    "Ready to print",
    "Download a QR code as a PNG or print an A4 poster. Keep the same code when prices change.",
  ],
  [
    Star,
    "Google reviews",
    "Add your Google review link, personalise a thank-you message and copy it to share after serving a customer.",
  ],
] as const;

const examples = {
  pickup:
    "Customers pay your UPI ID and submit a reference. Verify the bank credit to confirm the order and issue a receipt.",
  delivery:
    "Set a minimum order and an estimated delivery charge. Customers share their address in WhatsApp, where you agree on the final cost and timing.",
  custom:
    "Collect the occasion, size, date and special requests. Customers can attach a reference photo in WhatsApp. You decide the price.",
};
function OrderingExample() {
  const [method, select] = useState<Method>("pickup");
  const custom = method === "custom";
  const details = new FormData();
  details.set("customer", "Asha");
  details.set("phone", "[Customer’s number]");
  if (custom) {
    details.set("occasion", "Birthday cake");
    details.set("size", "1 kg");
    details.set("details", "Chocolate with strawberries");
    details.set("when", "[Requested date and time]");
  }
  const bill = estimate(
    demo.items,
    { "0": 1, "5": 2 },
    method === "delivery" ? 40 : 0,
  );
  const message = orderText(
    {
      business: sample.name,
      phone: "",
      currency: sample.currency_code,
      zone: "Asia/Kolkata",
      address: null,
      ...bill,
    },
    method,
    details,
    custom,
    false,
  );
  return (
    <section
      id="ordering"
      className="wrap blockpad grid gap-8 lg:grid-cols-2 items-center"
      aria-labelledby="ordering-heading"
    >
      <div>
        <div className="kicker">
          <MessageCircle aria-hidden /> Plus
        </div>
        <h2 id="ordering-heading">Takeaway payments and WhatsApp enquiries</h2>
        <p className="mt-4">
          Choose which orders to accept. See how each option works for your
          business.
        </p>
        <div
          className="flex gap-2 flex-wrap mt-6"
          role="group"
          aria-label="Example order type"
        >
          {(["pickup", "delivery", "custom"] as const).map((key) => (
            <Button
              key={key}
              variant={method === key ? "default" : "outline"}
              aria-pressed={method === key}
              onClick={() => select(key)}
            >
              {methods[key]}
            </Button>
          ))}
        </div>
        <p className="mt-4" aria-live="polite">
          {examples[method]}
        </p>
      </div>
      <div className="rounded-3xl bg-orange-50 p-4 sm:p-7">
        <div className="card">
          {method === "pickup" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3>Sample takeaway order</h3>
                <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-900">
                  Pending verification
                </span>
              </div>
              <p className="text-sm">{sample.name} · Asha</p>
              {bill.lines.map((line) => (
                <div key={line.id} className="flex justify-between gap-2">
                  <span>
                    {line.name} × {line.quantity}
                  </span>
                  <span>{rupees(line.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between border-t pt-3 font-bold">
                <span>Total due</span>
                <span>{rupees(bill.total)}</span>
              </div>
              <p className="text-sm">UPI reference · •••• •••• 1234</p>
              <p className="text-sm">
                Match the reference and amount with the credit in your bank
                account before confirming.
              </p>
            </div>
          ) : (
            <>
              <div className="kicker">
                Sample {methods[method].toLowerCase()} request
              </div>
              <p className="whitespace-pre-line text-sm leading-relaxed">
                {message}
              </p>
            </>
          )}
        </div>
        <p className="mt-4 text-sm">
          {method === "pickup"
            ? "Customers can share their order on WhatsApp. A receipt becomes available after you verify the credit."
            : "Customers tap Send in WhatsApp or copy the message into chat. You handle payment directly."}
        </p>
      </div>
    </section>
  );
}
function Plate({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 100 100" className="w-16 shrink-0 rounded-xl" aria-hidden>
      <rect
        width="100"
        height="100"
        fill={["#ffd4a4", "#eed3ac", "#dae4bf"][index]}
      />
      <circle cx="51" cy="53" r="44" fill="#241603" opacity=".15" />
      <circle cx="50" cy="49" r="44" fill="#fffaf2" />
      {index === 1 ? (
        <g transform="rotate(-26 50 50)">
          {["#ac5522", "#377539", "#b32718", "#f2bf6e"].map((fill, i) => (
            <rect
              key={fill}
              x="16"
              y={42 - i * 6}
              width="68"
              height="35"
              rx="9"
              fill={fill}
            />
          ))}
          <path
            d="M32 27l-6 13M49 27l-6 13M66 27l-6 13"
            stroke="#cb782e"
            strokeWidth="4"
          />
        </g>
      ) : (
        <>
          <circle cx="50" cy="49" r="36" fill={index ? "#618134" : "#edb053"} />
          <circle cx="50" cy="49" r="31" fill={index ? "#356b33" : "#da4417"} />
          {Array.from({ length: index ? 27 : 12 }, (_, i) => (
            <g key={i} transform={"rotate(" + i * 138 + " 50 49)"}>
              <ellipse
                cx="50"
                cy={50 - Math.sqrt(i) * (index ? 5 : 7)}
                rx={index ? 7 : 8}
                ry={index ? 5 : 7}
                fill={
                  (index
                    ? ["#f8db8d", "#ce4325", "#b1cd55"]
                    : ["#fff3c7", "#ffce75"])[i % (index ? 3 : 2)]
                }
              />
              <ellipse
                cx="56"
                cy={43 - Math.sqrt(i) * (index ? 4 : 6)}
                rx="3"
                ry="6"
                fill="#43832e"
              />
            </g>
          ))}
        </>
      )}
    </svg>
  );
}
function Phone() {
  const url = publicUrl("demo").replace("/menu/demo", "/demo");
  return (
    <div className="stage">
      <div className="phone">
        <div className="bg-emerald-950 text-white p-5 pt-10">
          <Leaf />
          <h3 className="mt-2">{sample.name}</h3>
          <small>{sample.tagline}</small>
        </div>
        <div className="p-4">
          <div className="flex gap-3 text-[11px] font-bold mb-3 text-emerald-900">
            <span>Favourites</span>
            <span>Small plates</span>
            <span>Drinks</span>
          </div>
          {demo.items.slice(0, 3).map((i, n) => (
            <div className="flex gap-2 items-center py-3 border-t" key={i.id}>
              <Plate index={n} />
              <div className="text-sm font-bold">
                {i.dish_name}
                <p className="text-[10px] font-normal">{i.description}</p>₹
                {i.price}
              </div>
            </div>
          ))}
        </div>
      </div>
      <Link to="/demo" className="ticket">
        {url ? (
          <Preview url={url} />
        ) : (
          <ScanLine size={84} className="mx-auto" />
        )}
        Scan to view menu
      </Link>
    </div>
  );
}
function Pricing() {
  return (
    <section id="pricing" className="wrap">
      <div className="rounded-3xl bg-orange-50 px-4 py-8 sm:p-10">
        <div className="text-center">
          <div className="kicker justify-center">Launch pricing</div>
          <h2>Simple pricing for your business</h2>
          <p className="mt-3">
            Create and preview for free. Choose a plan when you’re ready to
            publish.
          </p>
        </div>
        <ul
          aria-label="Included with both paid plans"
          className="mx-auto mt-6 grid max-w-4xl gap-3 rounded-2xl border border-orange-200 bg-white px-4 py-4 font-semibold sm:grid-cols-2 lg:flex lg:flex-wrap lg:justify-center lg:gap-x-6"
        >
          {[
            "No setup fees",
            "Zero order commission",
            "Hosting and storage included",
            "Maintenance included",
          ].map((benefit) => (
            <li key={benefit} className="flex items-center gap-2">
              <CircleCheck
                size={19}
                aria-hidden
                className="shrink-0 text-orange-700"
              />
              {benefit}
            </li>
          ))}
        </ul>
        <div className="grid lg:grid-cols-3 gap-5 my-6" aria-live="polite">
          {[freePlan, ...plans].map((plan) => (
            <article
              className={
                "card flex flex-col gap-4 " +
                (plan.id === "whatsapp" ? "border-orange-400" : "")
              }
              key={plan.id}
            >
              <div>
                <h3 className="text-xl">{plan.name}</h3>
                <p className="mt-1 text-sm">
                  {plan.id === "free"
                    ? "Build and preview your menu before publishing."
                    : plan.id === "digital"
                      ? "For restaurants and cafés where guests order with staff."
                      : "For prepaid takeaway orders and WhatsApp enquiries."}
                </p>
              </div>
              <div>
                <strong className="text-4xl tracking-tight">
                  {rupees(plan.month)}
                </strong>{" "}
                / month
              </div>
              <ul className="space-y-3 mb-2">
                {plan.features.map((feature) => (
                  <li className="flex gap-2" key={feature}>
                    <Check aria-hidden className="shrink-0 text-orange-700" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Button asChild className="mt-auto" variant="default">
                <Link to="/register">
                  {plan.id === "free"
                    ? "Start for free"
                    : "Create a free draft"}{" "}
                  <ArrowRight />
                </Link>
              </Button>
            </article>
          ))}
        </div>
        <section
          aria-labelledby="activation-heading"
          className="mx-auto max-w-4xl rounded-2xl border border-orange-200 bg-orange-100/70 p-5 sm:p-7"
        >
          <h3 id="activation-heading" className="text-2xl">
            How do I activate a paid plan?
          </h3>
          <ol className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [
                "Choose your plan",
                "Open Billing & Plan in your dashboard and select Starter or Plus.",
              ],
              [
                "Contact MenuPetal",
                "Message us on WhatsApp or email to get our UPI ID or QR code.",
              ],
              [
                "Complete your payment",
                "Pay by UPI and reply with your transaction reference or screenshot in the same conversation.",
              ],
              [
                "Get activated",
                "We’ll verify your payment and activate your plan. You can then publish your menu.",
              ],
            ].map(([title, step], index) => (
              <li key={title} className="flex gap-3 lg:flex-col">
                <span
                  aria-hidden
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-white font-bold text-orange-800"
                >
                  {index + 1}
                </span>
                <div>
                  <strong>{title}</strong>
                  <p className="mt-1 text-sm">{step}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-orange-200 pt-5">
            <strong>
              No automatic deductions. No hidden charges. Renew only when you
              choose.
            </strong>
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button asChild>
                {contact.salesWhatsapp ? (
                  <a
                    href={
                      "https://wa.me/" +
                      contact.salesWhatsapp +
                      "?text=" +
                      encodeURIComponent(
                        "Hi MenuPetal, I’d like to activate a monthly plan. Could you share the UPI payment details?",
                      )
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <MessageCircle aria-hidden className="size-5 shrink-0" />
                    Ask about plans on WhatsApp
                  </a>
                ) : (
                  <a href="#contact">Contact our team</a>
                )}
              </Button>
              <Button asChild>
                <a
                  href={
                    "mailto:" +
                    contact.email +
                    "?subject=" +
                    encodeURIComponent("MenuPetal plan activation") +
                    "&body=" +
                    encodeURIComponent(
                      "Hi MenuPetal, please send me the UPI payment details to activate my plan.",
                    )
                  }
                >
                  <Mail aria-hidden />
                  Email support
                </a>
              </Button>
            </div>
            <p className="text-sm">
              Already paid? Check your activation status under{" "}
              <Link className="font-semibold underline" to="/dashboard/billing">
                Billing &amp; Plan
              </Link>{" "}
              in your dashboard.
            </p>
          </div>
        </section>
      </div>
    </section>
  );
}
function Contact() {
  const channels = [
    [
      MessageCircle,
      "Plans and renewals on WhatsApp",
      contact.salesWhatsapp,
      "https://wa.me/",
    ],
    [
      MessageCircle,
      "General WhatsApp support",
      contact.whatsapp === contact.salesWhatsapp
        ? ""
        : contact.whatsapp.replace(/^91(\d{5})(\d{5})$/, "91 $1 $2"),
      "https://wa.me/",
    ],
    [Mail, "Email support", contact.email, "mailto:"],
  ] as const;
  return (
    <section
      id="contact"
      tabIndex={-1}
      aria-labelledby="contact-heading"
      className="bg-orange-50/60 border-y border-orange-100 focus:outline-none"
    >
      <div className="wrap blockpad grid gap-7 lg:grid-cols-[1fr_1.15fr] lg:gap-14 items-center">
        <div>
          <div className="kicker">Contact us</div>
          <h2 id="contact-heading" className="max-w-md text-balance">
            Need help getting started?
          </h2>
          <p className="mt-3 max-w-md">
            We can help you choose a plan, publish your menu or set up WhatsApp
            ordering.
          </p>
          <div className="mt-6 text-sm">
            <p className="font-semibold text-stone-800">{contact.company}</p>
            {contact.website && (
              <a
                className="inline-flex items-center gap-1.5 min-h-11 text-orange-800 font-semibold hover:underline"
                href={contact.website}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Globe size={16} aria-hidden />
                {new URL(contact.website).hostname}
                <ArrowUpRight size={16} aria-hidden />
              </a>
            )}
          </div>
        </div>
        <div className="card min-w-0 divide-y">
          {channels.map(
            ([Icon, label, value, prefix]) =>
              value && (
                <a
                  key={label}
                  href={prefix + value.replaceAll(" ", "")}
                  className="group grid grid-cols-[auto_1fr_auto] items-center gap-3 sm:gap-4 py-5 first:pt-1 last:pb-1 focus-visible:outline-orange-700 focus-visible:outline-offset-4"
                >
                  <span className="grid place-items-center rounded-2xl bg-orange-50 text-orange-700 size-10 sm:size-12 group-hover:bg-orange-100">
                    <Icon aria-hidden size={22} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold group-hover:text-orange-800">
                      {label}
                    </span>
                    <span className="block text-sm sm:text-base text-stone-600 mt-1 group-hover:underline">
                      {Icon === Mail ? value.split("@")[0] + "@" : "+" + value}
                      {Icon === Mail && (
                        <>
                          <wbr />
                          {value.split("@")[1]}
                        </>
                      )}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="text-orange-700"
                    size={19}
                    aria-hidden
                  />
                </a>
              ),
          )}
        </div>
      </div>
    </section>
  );
}
function Footer() {
  return (
    <footer className="py-5">
      <div className="wrap grid gap-8 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <Brand />
          <p className="my-3 max-w-xs">
            Share a QR menu, confirm takeaway payments and handle enquiries on
            WhatsApp.
          </p>
          <small>
            © {new Date().getFullYear()} {contact.company || "MenuPetal"}
          </small>
        </div>
        <nav aria-label="Product" className="grid gap-2 content-start">
          <h3>Product</h3>
          <a href="#features">Features</a>
          <a href="#ordering">Ordering</a>
          <a href="#how">How it works</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
          <a href="#contact">Contact</a>
        </nav>
        <nav aria-label="Legal" className="grid gap-2 content-start">
          <h3>Legal</h3>
          {policies.map((p) => (
            <a key={p.path} href={p.path}>
              {p.title}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
function HomeHeader() {
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const close = () => setOpen(false);
    function outside(event: Event) {
      if (!header.current?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close();
        toggle.current?.focus();
      }
    }
    desktop.addEventListener("change", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      desktop.removeEventListener("change", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <header
      ref={header}
      id="page-top"
      tabIndex={-1}
      className="wrap relative z-20 flex items-center justify-between outline-none"
      onClick={(e) => {
        if ((e.target as Element).closest("a")) setOpen(false);
      }}
    >
      <Brand />
      <button
        ref={toggle}
        type="button"
        className="lg:hidden flex flex-col items-center justify-center gap-1.5 size-11 rounded-xl bg-orange-50 text-orange-700 hover:bg-orange-100"
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        aria-controls="home-navigation"
        onClick={() => setOpen(!open)}
      >
        <span
          className={`h-0.5 w-5 rounded-full bg-current motion-safe:transition-transform duration-200 ${open ? "translate-y-2 rotate-45" : ""}`}
        />
        <span
          className={`h-0.5 w-5 rounded-full bg-current motion-safe:transition-opacity duration-200 ${open ? "opacity-0" : ""}`}
        />
        <span
          className={`h-0.5 w-5 rounded-full bg-current motion-safe:transition-transform duration-200 ${open ? "-translate-y-2 -rotate-45" : ""}`}
        />
      </button>
      <nav
        id="home-navigation"
        aria-label="Main navigation"
        data-open={open}
        className="lg:contents text-sm"
      >
        <div className="flex flex-col lg:flex-row lg:gap-6 font-semibold">
          {Object.entries({
            features: "Features",
            ordering: "Ordering",
            how: "How it works",
            pricing: "Pricing",
          }).map(([id, label]) => (
            <a
              key={id}
              href={"#" + id}
              className="max-lg:rounded-lg max-lg:px-3 max-lg:py-3 max-lg:hover:bg-orange-50 hover:text-orange-700"
            >
              {label}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-3 max-lg:border-t max-lg:mt-2 max-lg:pt-3">
          <Link className="max-lg:px-3 max-lg:py-3" to="/login">
            Login
          </Link>
          <Button asChild>
            <Link className="max-lg:flex-1" to="/register">
              Get Started <ArrowUpRight />
            </Link>
          </Button>
        </div>
      </nav>
    </header>
  );
}

export default function Home() {
  useTitle(
    "MenuPetal • QR menus, UPI takeaway payments & WhatsApp enquiries",
    "Create a QR menu for your restaurant, café, bakery, cloud kitchen or tiffin service. Accept prepaid takeaway orders by UPI and handle delivery and custom enquiries on WhatsApp.",
  );
  useEffect(() => {
    if (location.hash)
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <div className="bg-white">
      <HomeHeader />
      <main>
        <section className="wrap grid lg:grid-cols-2 gap-8 items-center hero">
          <div>
            <div className="kicker">
              <Utensils /> For restaurants, cafés, bakers, cloud kitchens & tiffin services
            </div>
            <h1>
              Share your menu.{" "}
              <span className="text-orange-600">Accept prepaid takeaway.</span>
            </h1>
            <p className="text-lg max-w-md">
              Let guests browse your menu by QR code or link. With Plus,
              customers can pay you directly by UPI for takeaway and ask about
              delivery or custom orders on WhatsApp.
            </p>
            <div className="flex flex-wrap gap-3 mt-7">
              <Button asChild>
                <Link to="/register">
                  Create a free menu draft <ArrowRight />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/demo">See menu demo</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm">
              Preview for free. Publish from {rupees(plans[0].month)}/month.{" "}
              <a className="underline text-orange-800" href="#pricing">
                Compare plans
              </a>
            </p>
          </div>
          <Phone />
        </section>
        <section id="features" className="bg-orange-50/60">
          <div className="wrap blockpad">
            <div className="kicker">Included in both paid plans</div>
            <h2>Keep your menu up to date</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-7">
              {features.map(([Icon, title, desc]) => (
                <article key={title} className="card">
                  <Icon aria-hidden className="text-orange-600 mb-4" />
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <OrderingExample />
        <section id="how" className="wrap blockpad border-t">
          <h2>How it works</h2>
          <div className="grid sm:grid-cols-4 gap-6 mt-8">
            {[
              [
                "Create a free account",
                "Add your business name, logo, contact details and opening hours.",
              ],
              [
                "Build your menu",
                "Add categories and dishes, then check the private preview on your phone.",
              ],
              [
                "Activate a plan",
                "Choose a plan in Billing & Plan. Contact us on WhatsApp or by email for payment and activation.",
              ],
              [
                "Publish and share",
                "Publish from Overview, then print your QR code or share your menu link online.",
              ],
            ].map(([title, body], i) => (
              <div key={title}>
                <span className="kicker">0{i + 1}</span>
                <h3>{title}</h3>
                <p className="mt-2">{body}</p>
              </div>
            ))}
          </div>
        </section>
        <Pricing />
        <section id="faq" className="wrap blockpad">
          <h2>Frequently Asked Questions</h2>
          {Object.entries({
            "Do customers need an app or account to view my menu?":
              "No. Customers scan your QR code with their phone camera and open the published menu in their browser.",
            "Which plan should I choose?":
              "Start with Free for a private preview. Choose Starter if guests browse and order with your staff. Choose Plus for a cart, takeaway, delivery or custom requests. You can enable each option separately.",
            "What can I do for free?":
              "Create an account, build your menu and try different designs in private preview. Activate a plan when you’re ready to make the menu public.",
            "How do I download and print my QR code?":
              "Open My QR Code in your dashboard. Download the A4 PDF for printing or the PNG for your own table cards and signs.",
            "Can I update my menu without reprinting the QR code?":
              "Yes. You can edit dishes, change prices or mark items as sold out. Customers see changes when they refresh. Codes from My QR Code keep working even if you change your menu slug.",
            "Can I use it for a tiffin service?":
              "Yes, for your menu and one-time orders. List your meals and sizes, take delivery requests on WhatsApp or prepaid pickup orders by UPI, and use custom requests for plan enquiries. It does not yet handle monthly subscriptions, skipped days or order cut-off times.",
            "Can guests order from their table?":
              "Guests can scan your QR code to browse dishes and prices. They place dine-in orders with your staff. There is no table checkout.",
            "Where do I set up Google reviews?":
              "Open Business Portfolio → Google Reviews. Add your review link and personalise the message you share with customers. Both Starter and Plus include this feature.",
            "How do customers pay for food?":
              "For takeaway, customers pay your UPI ID directly. Verify the credit in Takeaway Orders to issue a receipt. Agree on other payments in WhatsApp. MenuPetal does not collect food payments, arrange deliveries or charge a commission. Confirm the order yourself before preparing it.",
            "Can I accept custom requests without a shopping cart?":
              "Yes. With Plus, enable custom requests and leave takeaway and delivery off. Customers can ask about cakes, bulk orders or catering without seeing an automatic price.",
            "Can I change or cancel my plan?":
              "Upgrade to Plus and get credit for unused days on your paid Starter plan. If you switch to Starter, Plus stays active until expiry. Cancel at expiry in Billing & Plan to keep access through your paid term. Your menu stays saved as a free draft.",
            "How do subscriptions and renewals work?":
              "Plans renew monthly by manual payment. Choose Renew in Billing & Plan and message us on WhatsApp or by email for UPI details. We verify each payment manually. If your plan expires, the public menu goes offline, but you can still edit it. Renew to restore access with the same QR code.",
          }).map(([q, a], index) => (
            <details key={q} className="group">
              <summary className="flex items-center justify-between gap-4 py-5 hover:text-orange-800 focus-visible:outline-orange-700">
                <span>
                  {index + 1}. {q}
                </span>
                <ChevronDown
                  aria-hidden
                  className="shrink-0 text-orange-700 motion-safe:transition-transform group-open:rotate-180"
                />
              </summary>
              <p className="pb-5 max-w-3xl">{a}</p>
            </details>
          ))}
        </section>
        <section className="wrap !pt-0 !pb-14 text-center">
          <h2>Ready to build your menu?</h2>
          <p className="mt-2 mb-5">
            Start with a free draft and preview it before you pay.
          </p>
          <Button asChild>
            <Link to="/register">
              Create my menu <ArrowRight aria-hidden />
            </Link>
          </Button>
        </section>
        <Contact />
      </main>
      <Footer />
      <BackToTop target="#page-top" />
    </div>
  );
}
