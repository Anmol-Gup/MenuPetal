import { canOrder } from "./billingUtils";
import {
  dishOptions,
  estimate,
  type Cart,
  money,
  openAt,
  businessNow,
} from "./orders";
import {
  cartKey,
  forgetOrder,
  recentOrder,
  rememberSent,
  savedCart,
  sentRequest,
} from "./takeawayText";
import { Quantity } from "./Quantity";
import { fontUrl } from "./menuFonts";
import { useDishPhotos } from "./useDishPhotos";
import { MenuNavigation } from "./MenuNavigation";
import { menuTheme, defaults } from "./menuTheme";
import { previewKey, visibleDishes } from "./publication";
import { lazy, Suspense, useState, useEffect, useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import {
  RefreshCw,
  ShoppingBag,
  Search,
  MapPin,
  Clock,
  LockKeyhole,
  Utensils,
  CookingPot,
  Check,
  X,
  ScanLine,
} from "lucide-react";
import {
  db,
  week,
  dailyHours,
  setup,
  loadMenu,
  message,
  type Restaurant,
  type Menu,
} from "./data";
import { MenuContacts } from "./MenuContacts";
import { Button, Photo, useTitle } from "./shared";
import { Dialog } from "./Dialog";
export const sample: Restaurant = {
  id: "example",
  name: "Basil & Bloom",
  tagline: "Seasonal plates • All-day café",
  currency_code: "INR",
  theme_color: "#21624c",
  published: true,
  slug: "sample",
};
export const demo: Menu = {
  categories: ["Favourites", "Small plates", "Drinks"].map((name, i) => ({
    id: String(i),
    name,
    active: true,
    sort_order: i,
  })),
  items: [
    ["Margherita", "Fresh mozzarella, basil & roasted tomato", 395, "Veg", 0],
    [
      "Chicken pesto",
      "Grilled chicken, pesto & rocket on focaccia",
      345,
      "Non-Veg",
      0,
    ],
    ["Garden bowl", "Quinoa, greens & lemon tahini", 285, "Veg", 0],
    ["Truffle fries", "Parmesan & garlic aioli", 195, "Veg", 1],
    ["Egg toast", "Soft eggs & chilli oil", 215, "Egg", 1],
    ["Iced latte", "Double espresso & oat milk", 180, "Veg", 2],
  ].map(([name, desc, price, diet, cat], i) => ({
    id: String(i),
    active: true,
    sort_order: i,
    dish_name: String(name),
    description: String(desc),
    price: Number(price),
    diet_label: String(diet),
    category_id: String(cat),
    available: i !== 3,
  })),
};
const unavailable =
  "This menu is temporarily unavailable. Please contact the business.";
export default function PublicMenu({
  example = false,
  preview = false,
}: {
  example?: boolean;
  preview?: boolean;
}) {
  const { slug, restaurantId } = useParams();
  return (
    <MenuPage
      key={JSON.stringify([slug, restaurantId, preview, example])}
      example={example}
      preview={preview}
    />
  );
}
function MenuPage({
  example,
  preview,
}: {
  example: boolean;
  preview: boolean;
}) {
  const { slug, restaurantId } = useParams();
  const [data, set] = useState<{ r: Restaurant; m: Menu }>(),
    [error, fail] = useState(""),
    [rev, refresh] = useState(0);
  useEffect(() => {
    let current = true;
    set(undefined);
    fail("");
    let owner: string | undefined;
    const subscription = preview
      ? db?.auth.onAuthStateChange((event, session) => {
          if (event === "SIGNED_OUT" || (owner && session?.user.id !== owner)) {
            current = false;
            set(undefined);
            fail("Sign in to preview your menu.");
          }
        }).data.subscription
      : undefined;
    async function read() {
      if (example) return { r: sample, m: demo };
      if (!db) throw Error(setup);
      if (preview) {
        const {
          data: { user },
        } = await db.auth.getUser();
        if (!user) throw Error("Sign in to preview your menu.");
        owner = user.id;
        const { data: r } = await db
          .from("restaurants")
          .select("*")
          .eq("owner_id", user.id)
          .eq("id", restaurantId)
          .maybeSingle()
          .throwOnError();
        if (!r || r.owner_id !== owner)
          throw Error("This preview is unavailable.");
        if (r.ordering_enabled) {
          const { data, error } = await db.rpc("my_menu_access");
          const grant = data?.plans?.[r.id];
          if (error || !canOrder(grant)) r.ordering_enabled = false;
        }
        return { r, m: await loadMenu(r.id, true) };
      }
      const lookup = (field: string, value: string) =>
        db!
          .from("restaurants")
          .select("*")
          .eq(field, value)
          .eq("published", true)
          .maybeSingle()
          .throwOnError();
      let { data: r } = restaurantId
        ? await lookup("id", restaurantId)
        : await lookup("slug", slug!);
      if (!r && slug) {
        const { data: alias } = await db
          .from("restaurant_slugs")
          .select("restaurant_id")
          .eq("slug", slug)
          .maybeSingle()
          .throwOnError();
        if (alias) r = (await lookup("id", alias.restaurant_id)).data;
      }
      // An owner can still read expired records under RLS for editing.
      if (
        r &&
        (await db.auth.getSession()).data.session?.user.id === r.owner_id
      ) {
        const access = await db.rpc("has_menu_access", {
          rid: r.id,
          ordering: false,
        });
        if (access.data !== true)
          throw Error(
            "This menu is offline. Check your plan in Overview or use private preview.",
          );
      }
      if (!r?.published) throw Error(unavailable);
      if (r.ordering_enabled) {
        const entitlement = await db.rpc("has_menu_access", {
          rid: r.id,
          ordering: true,
        });
        if (entitlement.data !== true) r.ordering_enabled = false;
      }
      return { r, m: await loadMenu(r.id, true) };
    }
    read()
      .then((x) => {
        if (current) {
          set(x);
          if (preview && visibleDishes(x.m).length) {
            try {
              localStorage.setItem(previewKey(x.r.id), "yes");
            } catch {
              /* Private browsing may disable storage. */
            }
          }
        }
      })
      .catch((e) => {
        if (current) fail(message(e));
      });
    return () => {
      current = false;
      subscription?.unsubscribe();
    };
  }, [slug, restaurantId, rev, example, preview]);
  const publicId = !preview && !example && !error ? data?.r.id : undefined;
  useEffect(() => {
    if (!publicId) return;
    let stale = false;
    let checking = false;
    async function check() {
      if (document.hidden || checking) return;
      checking = true;
      try {
        const result = await db!
          .from("restaurants")
          .select("*")
          .eq("id", publicId)
          .eq("published", true)
          .maybeSingle();
        if (stale || result.error) return;
        const row = result.data;
        if (!row) return fail(unavailable);
        // Owners can read their own expired rows even on the public route.
        const owner =
          (await db!.auth.getSession()).data.session?.user.id === row.owner_id;
        if (owner) {
          const access = await db!.rpc("has_menu_access", {
            rid: publicId,
            ordering: false,
          });
          if (stale || access.error) return;
          if (!access.data) return fail(unavailable);
        }
        if (row.ordering_enabled) {
          const access = await db!.rpc("has_menu_access", {
            rid: publicId,
            ordering: true,
          });
          if (stale || access.error) return;
          row.ordering_enabled = access.data === true;
        }
        // Pick up sold-out dishes and price changes without a manual reload.
        const menu = await loadMenu(publicId!, true);
        if (!stale) set((old) => old && { ...old, r: row, m: menu });
      } finally {
        checking = false;
      }
    }
    const timer = window.setInterval(check, 60000);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      stale = true;
      clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [publicId, rev]);
  useTitle(
    data ? data.r.name + " • Menu" : "Menu",
    data?.r.tagline ||
      (data ? "Explore the menu at " + data.r.name : "Restaurant menu"),
  );
  return error ? (
    <main className="mx-auto max-w-md px-4 py-12">
      <section className="card space-y-4 text-center">
        <h1>Menu unavailable</h1>
        <p role="alert">{error}</p>
        <Button onClick={() => refresh(rev + 1)}>Try again</Button>
      </section>
    </main>
  ) : data ? (
    <MenuView
      key={String(!!data.r.ordering_enabled)}
      {...data}
      preview={preview}
      reload={() => refresh(rev + 1)}
    />
  ) : (
    <main
      role="status"
      className="mx-auto max-w-[480px] min-h-screen bg-white p-4 space-y-5 motion-safe:animate-pulse"
    >
      <span className="sr-only">Loading menu…</span>
      <div className="h-36 bg-stone-100 rounded-xl" />
      <div className="mx-auto h-7 w-2/3 rounded bg-stone-100" />
      <div className="h-12 rounded-xl bg-stone-100" />
      {[1, 2, 3, 4].map((n) => (
        <div
          key={n}
          className="flex justify-between items-center border-t pt-4"
        >
          <div className="space-y-3 w-3/5">
            {["w-3/4", "w-full", "w-1/3"].map((w) => (
              <div key={w} className={"rounded bg-stone-100 h-4 " + w} />
            ))}
          </div>
          <div className="size-20 rounded-xl bg-stone-100" />
        </div>
      ))}
    </main>
  );
}
function Hours({ r }: { r: Restaurant }) {
  const daily = dailyHours(r.opening_hours);
  if (!r.open_24_hours && !Object.keys(r.opening_hours || {}).length)
    return null;
  const zone = r.time_zone ? " (" + r.time_zone + ")" : "";
  const icon = <Clock size={15} className="inline-block mr-1" aria-hidden />;
  // Without a time zone we can't tell what time it is at the business.
  const open = r.time_zone ? openAt(r, businessNow(r.time_zone)) : undefined;
  const status = open !== undefined && (
    <>
      <strong className={open ? "text-green-700" : "text-red-700"}>
        {open ? "Open now" : "Closed"}
      </strong>
      {" · "}
    </>
  );
  if (r.open_24_hours || daily)
    return (
      <span>
        {icon}
        {status}
        {r.open_24_hours
          ? "24 hours daily" + zone
          : daily?.join(" – ") + " daily" + zone}
      </span>
    );
  return (
    <details className="w-full max-w-xs border-none">
      <summary className="py-1 text-stone-700">
        {icon}
        {status}Opening hours{zone}
      </summary>
      <dl className="rounded-xl bg-stone-50 px-4 py-2">
        {week.map((day) => (
          <div key={day} className="flex justify-between gap-2 py-1">
            <dt>{day}</dt>
            <dd>{r.opening_hours?.[day]?.join(" – ") || "Closed"}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
function DietMark({ diet }: { diet: string }) {
  if (diet === "Non-Veg")
    return (
      <span
        aria-hidden
        className="inline-block border-x-[6px] border-x-transparent border-b-[11px] border-b-red-700"
      />
    );
  return (
    <span
      aria-hidden
      className={
        "inline-block size-2.5 rounded-full " +
        (diet === "Veg"
          ? "bg-green-700"
          : diet === "Egg"
            ? "bg-amber-600"
            : "bg-stone-500")
      }
    />
  );
}

const OrderDialog = lazy(() => import("./OrderDialog"));
export function MenuView({
  embedded = false,
  r,
  m,
  reload,
  preview,
}: {
  r: Restaurant;
  m: Menu;
  embedded?: boolean;
  reload: () => void;
  preview: boolean;
}) {
  const location = [r.address, r.city, r.state, r.postal_code];
  const address = [...location, location.some(Boolean) ? r.country : null]
    .filter(Boolean)
    .join(", ");
  // The header shows just street and city; the footer has the rest.
  const shortAddress =
    [r.address, r.city].filter(Boolean).join(", ") || address;
  const appearance = { ...defaults, ...r.menu_appearance };
  const stylesheet = fontUrl(appearance.font);
  const Root = embedded ? "div" : "main";
  const [q, search] = useState(""),
    [diet, filter] = useState("All");
  const price = (value: number) => money(value, r.currency_code);
  const dishes = useMemo(() => visibleDishes(m), [m]);
  // Previews don't share the customer's cart.
  const keepCart = !preview && !embedded;
  const [cart, setCart] = useState<Cart>(() =>
    keepCart ? savedCart(r.id) : {},
  );
  useEffect(() => {
    if (!keepCart) return;
    try {
      sessionStorage.setItem(cartKey(r.id), JSON.stringify(cart));
    } catch {
      /* Private browsing may disable storage. */
    }
  }, [cart, keepCart, r.id]);
  const [dialog, open] = useState<"cart" | "custom" | null>(null);
  const [request, setRequest] = useState(() =>
    keepCart ? sentRequest(r.id) : null,
  );
  function sent(link: string | null) {
    rememberSent(r.id, link);
    setRequest(link);
    if (!link) return;
    setCart({});
    open(null);
  }
  // Link back to an order until it has been collected.
  const [recent, setRecent] = useState<string | null>(null);
  useEffect(() => {
    const ticket = recentOrder(r.id);
    if (!ticket) return;
    if (!db) return setRecent(ticket);
    let current = true;
    db.rpc("takeaway_receipt", { secret: ticket }).then(
      ({ data }) => {
        if (!current) return;
        if (data?.collected) forgetOrder(r.id);
        else setRecent(ticket);
      },
      () => current && setRecent(ticket),
    );
    return () => {
      current = false;
    };
  }, [r.id]);
  const pickup = !!(
    r.pickup_enabled &&
    r.takeaway_upi &&
    r.currency_code === "INR"
  );
  const hasCart = pickup || !!r.delivery_enabled;
  const ordering = !!(
    r.ordering_enabled &&
    r.order_whatsapp &&
    (hasCart || r.custom_orders)
  );
  // Dine-in only shows the menu, so it needs no ordering plan of its own.
  const modes = (
    [
      r.dinein_enabled && "Dine-in",
      ordering && pickup && "Takeaway",
      ordering && r.delivery_enabled && "Delivery",
    ] as const
  ).filter((m): m is "Dine-in" | "Takeaway" | "Delivery" => !!m);
  const modeKey = "menupetal:mode:" + r.id;
  const [chosen, setChosen] = useState(() => {
    try {
      return sessionStorage.getItem(modeKey);
    } catch {
      return null;
    }
  });
  // Nothing is preselected, unless there is only one choice to make.
  const mode =
    modes.find((m) => m === chosen) ??
    (modes.length === 1 ? modes[0] : undefined);
  const [switching, askSwitch] = useState<(typeof modes)[number]>();
  function chooseMode(next: string) {
    setChosen(next);
    try {
      sessionStorage.setItem(modeKey, next);
    } catch {
      /* Private browsing may disable storage. */
    }
  }
  const dineIn = mode === "Dine-in";
  // With Dine-in as the only choice, custom orders must stay reachable.
  const browseOnly = dineIn && modes.length > 1;
  const canCart = ordering && (mode === "Takeaway" || mode === "Delivery");
  const deliveryTerms =
    mode === "Delivery"
      ? [
          "Delivery estimate " + price(r.delivery_fee || 0),
          !!r.minimum_order && "Delivery min. " + price(r.minimum_order),
          "Confirmed on WhatsApp",
        ]
          .filter(Boolean)
          .join(" · ")
      : mode === "Takeaway" && modes.length === 1
        ? "Takeaway"
        : "";
  const customButton = r.custom_orders && !browseOnly && (
    <Button
      type="button"
      variant="outline"
      className="menu-outline"
      onClick={() => open("custom")}
    >
      Request Custom Order
    </Button>
  );
  const bill = estimate(dishes, cart, 0);
  const count = bill.lines.reduce((total, line) => total + line.quantity, 0);
  function change(id: string, n: number) {
    setCart((prev) => {
      const next = { ...prev };
      if (n <= 0) delete next[id];
      else next[id] = Math.min(99, n);
      return next;
    });
  }
  const photos = useDishPhotos(appearance.images ? dishes : []);
  const term = q.trim().toLowerCase();
  const filtered = Boolean(q || diet !== "All");
  function clear() {
    search("");
    filter("All");
  }
  const byCategory = new Map<string, Menu["items"]>();
  for (const dish of dishes) {
    if (diet !== "All" && diet !== dish.diet_label) continue;
    if (
      term &&
      !(dish.dish_name + " " + (dish.description || ""))
        .toLowerCase()
        .includes(term)
    )
      continue;
    const list = byCategory.get(dish.category_id) || [];
    list.push(dish);
    byCategory.set(dish.category_id, list);
  }
  const groups = m.categories.flatMap((c) => {
    const matches = byCategory.get(c.id);
    return matches ? [{ ...c, dishes: matches }] : [];
  });
  return (
    <Root
      data-cart={(canCart && count > 0) || undefined}
      data-layout={appearance.layout}
      tabIndex={-1}
      className="restaurant-menu mx-auto flex flex-col min-h-dvh max-w-[480px] bg-white px-4 outline-none"
      style={menuTheme(r.theme_color, appearance)}
    >
      {stylesheet && (
        <link rel="stylesheet" href={stylesheet} referrerPolicy="no-referrer" />
      )}
      {preview && !r.published && (
        <div className="flex items-center justify-center gap-2 bg-orange-100 text-orange-900 font-semibold py-3 text-sm -mx-4">
          <LockKeyhole size={16} aria-hidden />
          Private Preview · Draft
        </div>
      )}
      <header className="menu-header -mx-4 text-center">
        {appearance.cover && <Photo path={r.cover_url} cover />}
        <div className="relative px-4 pt-5 grid gap-1 justify-items-center">
          <Button
            type="button"
            className="absolute right-1 top-3 p-3"
            aria-label="Refresh menu"
            variant="ghost"
            onClick={reload}
          >
            <RefreshCw />
          </Button>
          {appearance.logo && <Photo path={r.logo_url} />}
          <h1 className="px-7 text-[1.7rem]">{r.name}</h1>
          {r.tagline && <p>{r.tagline}</p>}
          {r.business_description && (
            <p className="text-sm whitespace-pre-line">
              {r.business_description}
            </p>
          )}
          {!!r.cuisines?.length && (
            <p className="text-sm font-semibold text-orange-800">
              {r.cuisines.join(" · ")}
            </p>
          )}
        </div>
        <div className="grid justify-items-center gap-1 text-sm mt-2 px-4 text-stone-600">
          {address && (
            <address className="not-italic">
              <MapPin className="inline-block mr-1" size={15} aria-hidden />
              {shortAddress}
            </address>
          )}
          <Hours r={r} />
        </div>
      </header>
      {(ordering || modes.length > 0) && (
        <div className="text-center mt-4 space-y-2">
          {modes.length > 1 && (
            <div
              role="group"
              aria-label="Order type"
              className="grid grid-flow-col auto-cols-fr gap-2"
            >
              {modes.map((label) => (
                <Button
                  key={label}
                  type="button"
                  variant={mode === label ? "default" : "outline"}
                  className={"px-2" + (mode === label ? "" : " menu-outline")}
                  aria-pressed={mode === label}
                  onClick={() => {
                    if (label === mode) return;
                    // Items already chosen are affected, so check first.
                    if (mode && count > 0) askSwitch(label);
                    else chooseMode(label);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
          )}
          {!mode && modes.length > 1 && (
            <p role="status" className="text-sm font-semibold">
              Choose how you&apos;d like to enjoy your food.
            </p>
          )}
          {dineIn && (
            <p role="status" className="text-sm font-semibold">
              Please contact your waiter to place an order.
            </p>
          )}
          {deliveryTerms && <p className="text-sm">{deliveryTerms}</p>}
          {canCart && !openAt(r, businessNow(r.time_zone || "UTC")) && (
            <p role="status" className="notice">
              <strong>Closed now.</strong>{" "}
              {mode === "Takeaway"
                ? "Takeaway is for today only."
                : "You can order for a later time."}
            </p>
          )}
          {recent && (
            <a
              className="underline font-semibold text-sm"
              href={"/takeaway#" + recent}
            >
              View your recent order
            </a>
          )}
          {request && (
            <div className="notice flex items-start gap-2 text-sm text-left">
              <p role="status" className="flex-1">
                <strong>Your request was opened in WhatsApp.</strong> Not sent
                yet?{" "}
                <a
                  className="underline font-semibold"
                  href={request}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open WhatsApp again
                </a>
              </p>
              <button
                type="button"
                aria-label="Dismiss"
                className="relative shrink-0 after:absolute after:-inset-3"
                onClick={() => sent(null)}
              >
                <X size={18} aria-hidden />
              </button>
            </div>
          )}
          {ordering && !hasCart && customButton}
        </div>
      )}
      {dishes.length > 0 && (
        <div className="mt-5 space-y-3">
          <div className="relative">
            <Search
              className="absolute left-3 top-3.5 text-stone-500"
              size={19}
              aria-hidden
            />
            <input
              className="px-10"
              onKeyDown={(e) => {
                if (embedded && e.key === "Enter") e.preventDefault();
              }}
              placeholder="Search dishes"
              aria-label="Search dishes"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {q && (
              <Button
                type="button"
                variant="ghost"
                className="absolute top-0 right-0 p-3"
                aria-label="Clear search"
                onClick={() => search("")}
              >
                <X />
              </Button>
            )}
          </div>
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Diet filters"
          >
            {["All", "Veg", "Non-Veg"].map((v) => (
              <Button
                type="button"
                key={v}
                aria-pressed={v === diet}
                variant="outline"
                className={
                  "flex-1 whitespace-nowrap px-2 py-2.5 gap-1.5 " +
                  (v === diet ? "menu-selected border-transparent" : "")
                }
                onClick={() => filter(v)}
              >
                {v === diet ? (
                  <Check aria-hidden />
                ) : (
                  v !== "All" && <DietMark diet={v} />
                )}
                {v}
              </Button>
            ))}
            {filtered && (
              <Button
                type="button"
                variant="ghost"
                className="text-orange-800 w-full py-1"
                onClick={clear}
              >
                Clear filters
              </Button>
            )}
          </div>
        </div>
      )}
      {groups.length > 0 && (
        <MenuNavigation groups={groups} embedded={embedded} />
      )}
      {!groups.length && (
        <section
          role="status"
          className="text-center grid justify-items-center gap-3 py-12"
        >
          <Utensils
            size={44}
            className="rounded-xl p-2 bg-orange-50 text-orange-700"
            aria-hidden
          />
          {dishes.length ? (
            <>
              <h2 className="text-xl">No matching dishes</h2>
              <p>Try another search or clear your filters.</p>
              <Button type="button" variant="outline" onClick={clear}>
                Show all dishes
              </Button>
            </>
          ) : (
            <>
              <h2 className="text-xl">No dishes to show yet</h2>
              {preview && !r.published ? (
                <>
                  <p>Add a dish to a visible category to see it here.</p>
                  <Button asChild>
                    <Link to="/dashboard/menu">Go to Menu Management</Link>
                  </Button>
                </>
              ) : (
                <p>
                  Please check back soon or ask the restaurant for today’s menu.
                </p>
              )}
            </>
          )}
        </section>
      )}
      {groups.map((c) => (
        <section
          key={c.id}
          tabIndex={-1}
          id={"group-" + c.id}
          aria-label={c.name}
          className="pt-5 outline-none"
        >
          <div>
            <h2 className="text-2xl">{c.name}</h2>
            {c.description && <p className="text-sm mt-1">{c.description}</p>}
          </div>
          <div className="menu-dishes">
            {c.dishes.map((i) => (
              <article
                key={i.id}
                className="flex items-center gap-3 py-3 border-b last:border-0"
              >
                <div className="min-w-0 grow space-y-1">
                  <h3 className="text-[17px] leading-snug">
                    <span className="mr-2" title={i.diet_label}>
                      <DietMark diet={i.diet_label} />
                      <span className="sr-only">{i.diet_label} · </span>
                    </span>
                    {i.dish_name}
                  </h3>
                  {appearance.descriptions && i.description && (
                    <p className="text-sm leading-snug">{i.description}</p>
                  )}
                  {dishOptions(i).map((option) => (
                    <div
                      key={option.id}
                      className="flex flex-wrap items-center gap-2 py-1"
                    >
                      <div className="font-bold tabular-nums flex flex-wrap gap-2 items-center">
                        {option.label && (
                          <span className="text-sm font-medium [overflow-wrap:anywhere]">
                            {option.label}
                          </span>
                        )}
                        {price(option.price)}
                        {!option.available && (
                          <strong className="bg-red-50 text-red-800 text-xs px-2 py-1 rounded-md">
                            SOLD OUT
                          </strong>
                        )}
                      </div>
                      {canCart && !option.available && (
                        <Button
                          type="button"
                          variant="outline"
                          className="ml-auto h-10 px-3 text-sm rounded-lg"
                          disabled
                        >
                          Add
                        </Button>
                      )}
                      {canCart && option.available && (
                        <div className="ml-auto">
                          <Quantity
                            name={option.dish_name}
                            count={cart[option.id] || 0}
                            change={(n) => change(option.id, n)}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                {appearance.images && (
                  <div
                    className="dish-photo grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-orange-50"
                    aria-hidden="true"
                  >
                    <CookingPot
                      className="text-orange-800 opacity-60"
                      size={32}
                      strokeWidth={1.5}
                    />
                    {i.image_url && (
                      <Photo
                        path={
                          i.image_url.startsWith("https://")
                            ? i.image_url
                            : photos.get(i.image_url)
                        }
                        dish
                      />
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      ))}
      <footer className="mt-auto pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] text-center">
        {ordering && hasCart && customButton && (
          <div className="mb-4">{customButton}</div>
        )}
        <hr className="mb-4" />
        {address !== shortAddress && (
          <address className="not-italic text-sm text-stone-600">
            <MapPin className="inline-block mr-1" size={15} aria-hidden />
            {address}
          </address>
        )}
        <MenuContacts r={r} />
        <Link
          className="inline-flex items-center gap-1 text-xs text-stone-600 py-3"
          to="/"
        >
          <ScanLine aria-hidden />
          Powered by MenuPetal
        </Link>
      </footer>
      {canCart && count > 0 && (
        <div className="sticky bottom-0 z-20 pt-2 pb-[max(.75rem,env(safe-area-inset-bottom))] bg-[var(--menu-bg)]">
          <button
            type="button"
            className="menu-selected flex flex-wrap items-center justify-between gap-2 w-full rounded-xl p-3 font-semibold shadow-lg"
            onClick={() => open("cart")}
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag aria-hidden />
              View cart ({count})
            </span>
            <span>{price(bill.subtotal)}</span>
          </button>
        </div>
      )}
      {switching && (
        <Dialog
          title={"Switch to " + switching + "?"}
          close={() => askSwitch(undefined)}
        >
          <p>
            {switching === "Dine-in"
              ? "Dine-in is for browsing only, so your cart will be hidden. Your items stay there if you switch back."
              : switching === "Delivery"
                ? "Your items stay in the cart. Delivery charges and any minimum order apply, and you confirm on WhatsApp."
                : "Your items stay in the cart. You pay by UPI in advance and collect your order."}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => askSwitch(undefined)}
            >
              Stay on {mode}
            </Button>
            <Button
              type="button"
              onClick={() => {
                chooseMode(switching);
                askSwitch(undefined);
              }}
            >
              Switch
            </Button>
          </div>
        </Dialog>
      )}
      {ordering && dialog && (
        <Suspense fallback={<span role="status">Loading request…</span>}>
          <OrderDialog
            key={String(pickup) + String(r.delivery_enabled) + r.takeaway_upi}
            r={{ ...r, pickup_enabled: pickup }}
            dishes={dishes}
            cart={cart}
            preferDelivery={mode === "Delivery"}
            onMethod={(m) =>
              chooseMode(m === "delivery" ? "Delivery" : "Takeaway")
            }
            custom={dialog === "custom"}
            change={change}
            sent={sent}
            close={() => open(null)}
            preview={preview || embedded || !r.published}
          />
        </Suspense>
      )}
    </Root>
  );
}
