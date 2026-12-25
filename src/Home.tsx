import { Link } from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Download,
  Leaf,
  ListFilter,
  ScanLine,
  Smartphone,
  ToggleRight,
  Utensils,
} from "lucide-react";
import { Brand, Button, useTitle } from "./shared";
import { sample, demo } from "./Menu";
import { Preview } from "./QR";
import { publicUrl } from "./data";
const features = [
  [ScanLine, "Digital QR menu", "One scan opens your menu in the browser."],
  [
    BookOpen,
    "Easy menu management",
    "Edit dishes, descriptions and prices from your dashboard.",
  ],
  [
    ToggleRight,
    "Availability updates",
    "Mark dishes sold out. Guests see changes on refresh.",
  ],
  [Leaf, "Diet labels", "Distinguish veg, non-veg, egg and other dishes."],
  [
    ListFilter,
    "Search and filters",
    "Help guests find a dish by name, ingredients or category.",
  ],
  [
    Download,
    "Downloadable QR codes",
    "Save a high-resolution PNG or an A4 poster.",
  ],
  [
    Smartphone,
    "Mobile-friendly design",
    "No app or customer account required.",
  ],
] as const;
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
const policies = {
  About:
    "MenuZest helps food businesses publish digital menus. Guests browse directly in their browser.",
  "Privacy Policy":
    "We use account details to sign owners in and store restaurant information and images with Supabase. Published menus and contact details are public. Session data is stored in your browser. Contact us to request correction or deletion.",
  "Terms and Conditions":
    "Publish only content you have rights to use. Restaurant owners are responsible for accurate prices, availability, diet labels and allergen information. Confirm allergies directly with the restaurant.",
  "Refund Policy":
    "This site does not collect payments. Contact us for written refund terms before accepting a founding offer.",
};
export default function Home() {
  useTitle("MenuZest • Digital restaurant menus");
  const contact = import.meta.env.VITE_CONTACT_EMAIL;
  return (
    <div className="bg-white">
      <header className="wrap flex flex-wrap gap-3 items-center justify-between">
        <Brand />
        <nav className="hidden md:flex gap-7 text-sm font-semibold">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#pricing">Pricing</a>
        </nav>
        <div className="flex items-center gap-3 text-sm">
          <Link to="/login">Login</Link>
          <Button asChild>
            <Link to="/register">
              Get Started <ArrowUpRight />
            </Link>
          </Button>
        </div>
      </header>
      <main>
        <section className="wrap grid lg:grid-cols-2 gap-8 items-center hero">
          <div>
            <div className="kicker">
              <Utensils /> For restaurants, cafés & bakeries
            </div>
            <h1>
              Your Restaurant Menu,{" "}
              <span className="text-orange-600">Just One Scan Away.</span>
            </h1>
            <p className="text-lg max-w-md">
              Give guests a menu they can open on their phone. Update dishes,
              prices and availability without reprinting a single page.
            </p>
            <div className="flex flex-wrap gap-3 mt-7">
              <Button asChild>
                <Link to="/register">
                  Create Your Digital Menu <ArrowRight />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/demo">See Demo</Link>
              </Button>
            </div>
          </div>
          <Phone />
        </section>
        <section id="features" className="bg-orange-50/60">
          <div className="wrap blockpad">
            <div className="kicker">Features</div>
            <h2>From the kitchen to the table</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-7">
              {features.map(([Icon, title, desc]) => (
                <article key={title} className="card">
                  <Icon className="text-orange-600 mb-4" />
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="how" className="wrap blockpad">
          <h2>How it works</h2>
          <div className="grid sm:grid-cols-4 gap-6 mt-8">
            {[
              "Create your restaurant profile",
              "Add your menu and publish",
              "Download your QR code",
              "Display it in your restaurant",
            ].map((s, i) => (
              <h3 key={s}>
                <span className="kicker">0{i + 1}</span>
                {s}
              </h3>
            ))}
          </div>
        </section>
        <section id="pricing" className="wrap">
          <div className="rounded-3xl bg-orange-100 p-8 sm:p-14">
            <div className="kicker">Pricing</div>
            <h2>Founding customer offer</h2>
            <p className="my-4">
              One-time price ·{" "}
              {import.meta.env.VITE_FOUNDING_PRICE || "Available on request"}
            </p>
            <Button asChild>
              <a href={contact ? "mailto:" + contact : "/register"}>
                {contact ? "Ask about the offer" : "Get Started"}
              </a>
            </Button>
          </div>
        </section>
        <section className="wrap blockpad">
          <h2>Frequently asked questions</h2>
          {Object.entries({
            "Do guests need an app?":
              "No. Scan with the phone camera and tap the link.",
            "Do I need to reprint when prices change?":
              "No. Keep your domain and menu slug unchanged.",
            "Can I manage several locations?":
              "Yes. Create a restaurant with a separate menu and QR code for each location.",
          }).map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
      </main>
      <footer className="wrap border-t">
        <Brand />
        {Object.entries(policies).map(([k, v]) => (
          <details key={k}>
            <summary>{k}</summary>
            <p>{v}</p>
          </details>
        ))}
        {contact ? (
          <a href={"mailto:" + contact}>Contact</a>
        ) : (
          <p>Contact · enquiries are closed until launch.</p>
        )}
      </footer>
    </div>
  );
}
