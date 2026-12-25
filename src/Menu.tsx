import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { RefreshCw, Search } from "lucide-react";
import {
  db,
  setup,
  loadMenu,
  message,
  type Restaurant,
  type Menu,
} from "./data";
import { Button, Photo, Busy, useTitle, Brand } from "./shared";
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
export default function PublicMenu({ example = false }: { example?: boolean }) {
  const { slug } = useParams();
  const [data, set] = useState<{ r: Restaurant; m: Menu }>(),
    [error, fail] = useState(""),
    [rev, refresh] = useState(0);
  useEffect(() => {
    let current = true;
    set(undefined);
    fail("");
    async function read() {
      if (example) return { r: sample, m: demo };
      if (!db) throw Error(setup);
      const { data: r, error } = await db
        .from("restaurants")
        .select("*")
        .eq("slug", slug)
        .eq("published", true)
        .maybeSingle();
      if (error) throw error;
      if (!r)
        throw Error(
          "This menu is unavailable. Check the link or ask the restaurant if it has been published.",
        );
      return { r, m: await loadMenu(r.id, true) };
    }
    read()
      .then((x) => {
        if (current) set(x);
      })
      .catch((e) => {
        if (current) fail(message(e));
      });
    return () => {
      current = false;
    };
  }, [slug, rev, example]);
  return error ? (
    <section className="wrap card">
      <p role="alert">{error}</p>
      <Button onClick={() => refresh(rev + 1)}>Try again</Button>
    </section>
  ) : data ? (
    <View {...data} reload={() => refresh(rev + 1)} />
  ) : (
    <Busy />
  );
}
function View({
  r,
  m,
  reload,
}: {
  r: Restaurant;
  m: Menu;
  reload: () => void;
}) {
  useTitle(r.name + " • Menu", r.tagline || "Explore the menu at " + r.name);
  const [q, search] = useState(""),
    [diet, filter] = useState("All"),
    [cat, choose] = useState("");
  const price = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: r.currency_code,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  const groups = m.categories
    .filter((c) => !cat || cat === c.id)
    .map((c) => ({
      ...c,
      dishes: m.items.filter(
        (i) =>
          i.category_id === c.id &&
          (diet === "All" || diet === i.diet_label) &&
          (i.dish_name + " " + (i.description || ""))
            .toLowerCase()
            .includes(q.trim().toLowerCase()),
      ),
    }))
    .filter((c) => c.dishes.length);
  return (
    <main
      className="max-w-2xl mx-auto bg-white min-h-screen border-t-8 p-5 sm:p-9"
      style={{ borderTopColor: r.theme_color }}
    >
      <header className="grid gap-2 justify-items-center text-center relative">
        <Button
          className="absolute right-0 top-0"
          aria-label="Refresh menu"
          variant="ghost"
          onClick={reload}
        >
          <RefreshCw />
        </Button>
        <Photo path={r.logo_url} />
        <h1 className="px-10">{r.name}</h1>
        <p>{r.tagline}</p>
        <small>{r.address}</small>
      </header>
      <div className="relative my-4">
        <Search className="absolute left-3 top-3" />
        <input
          style={{ paddingLeft: 42 }}
          placeholder="Search dishes"
          aria-label="Search dishes"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="flex gap-1">
        {["All", "Veg", "Non-Veg"].map((v) => (
          <Button
            key={v}
            aria-pressed={v === diet}
            variant={v === diet ? "default" : "outline"}
            onClick={() => filter(v)}
          >
            {v}
          </Button>
        ))}
      </div>
      <nav className="flex overflow-auto my-3">
        {[{ id: "", name: "All categories" }, ...m.categories].map((c) => (
          <Button
            variant="ghost"
            className={"shrink-0 " + (cat === c.id ? "bg-orange-100" : "")}
            key={c.id}
            aria-pressed={cat === c.id}
            onClick={() => choose(c.id)}
          >
            {c.name}
          </Button>
        ))}
      </nav>
      {!groups.length && (
        <p>
          {q || cat || diet !== "All"
            ? "No dishes match these filters."
            : "No dishes to show yet."}
        </p>
      )}
      {groups.map((c) => (
        <section key={c.id} className="mt-8">
          <h2>{c.name}</h2>
          <p>{c.description}</p>
          {c.dishes.map((i) => (
            <article
              key={i.id}
              className="flex gap-3 items-center border-b py-5"
            >
              <div className="grow">
                <small
                  className={
                    i.diet_label === "Veg"
                      ? "text-green-700"
                      : "text-orange-800"
                  }
                >
                  ● {i.diet_label}
                </small>{" "}
                {!i.available && (
                  <strong className="text-xs text-red-700">SOLD OUT</strong>
                )}
                <h3>{i.dish_name}</h3>
                <p className="text-sm mb-2">{i.description}</p>
                <b>{price.format(i.price)}</b>
              </div>
              <Photo path={i.image_url} />
            </article>
          ))}
        </section>
      ))}
      <footer className="grid gap-3 py-10 justify-items-center">
        {r.phone && <a href={"tel:" + r.phone}>{r.phone}</a>}
        {r.email && <a href={"mailto:" + r.email}>{r.email}</a>}
        {Object.entries({
          Website: r.website_url,
          Instagram: r.instagram_url,
          Facebook: r.facebook_url,
        }).map(
          ([label, url]) =>
            url &&
            /^https:\/\//.test(url) && (
              <a key={label} href={url}>
                {label}
              </a>
            ),
        )}
        <Brand />
      </footer>
    </main>
  );
}
