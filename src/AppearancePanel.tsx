import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, Check, Smartphone } from "lucide-react";
import { fonts, type FontKey } from "./menuFonts";
import { themes, type Appearance } from "./menuTheme";
import { loadMenu, type Restaurant, type Menu } from "./data";
import { MenuView } from "./Menu";
import { Button } from "./shared";
import { visibleDishes } from "./publication";
import type { Asset } from "./ImageField";

function useAsset(asset: Asset) {
  const [url, set] = useState<string>();
  useEffect(() => {
    if (!(asset instanceof File)) return;
    const src = URL.createObjectURL(asset);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [asset]);
  return asset instanceof File ? url : asset || undefined;
}

// Shown only in the preview, so the design can be judged before dishes exist.
const sampleMenu: Menu = {
  categories: [
    { id: "sample", name: "Sample dishes", active: true, sort_order: 0 },
  ],
  items: [
    ["Paneer Tikka", "Cottage cheese with mint chutney", 249, "Veg"],
    [
      "Chicken Biryani",
      "Basmati and saffron, served with raita",
      299,
      "Non-Veg",
    ],
  ].map(([name, description, price, diet], i) => ({
    id: "sample-" + i,
    category_id: "sample",
    dish_name: String(name),
    description: String(description),
    price: Number(price),
    diet_label: String(diet),
    active: true,
    available: true,
    sort_order: i,
  })),
};

export type Design = Appearance & { primary: string };
export function AppearancePanel({
  restaurant,
  logo,
  cover,
  value,
  change,
  children,
}: {
  restaurant: Restaurant;
  logo: Asset;
  cover: Asset;
  value: Design;
  change: (next: Design) => void;
  children: ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [showTop, setShowTop] = useState(false);
  function backToTop() {
    const el = viewport.current;
    el?.querySelector<HTMLElement>(".restaurant-menu")?.focus({
      preventScroll: true,
    });
    el?.scrollTo({
      top: 0,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const [menu, setMenu] = useState<Menu>();
  const [error, fail] = useState(false);
  const [revision, reload] = useState(0);
  const logo_url = useAsset(logo);
  const cover_url = useAsset(cover);
  useEffect(() => {
    let current = true;
    fail(false);
    if (!restaurant.id) {
      setMenu({ categories: [], items: [] });
      return;
    }
    loadMenu(restaurant.id, true)
      .then((m) => {
        if (current) setMenu(m);
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [restaurant.id, revision]);
  const patch = (next: Partial<Design>) => change({ ...value, ...next });
  const { primary, ...settings } = value;
  const sampled = !!menu && !visibleDishes(menu).length;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,43%)]">
      <section className="card @container min-w-0 space-y-5">
        <div>
          <h2>Menu appearance</h2>
          <p className="mt-2 text-sm">
            Customize what guests see when they scan your QR code.
          </p>
        </div>
        <div>
          <h3 className="mb-3">Theme presets</h3>
          <div className="grid gap-2 grid-cols-2">
            {themes.map(([name, accent, background]) => {
              const selected =
                primary.toLowerCase() === accent &&
                settings.background.toLowerCase() === background;
              return (
                <button
                  type="button"
                  key={name}
                  aria-pressed={selected}
                  onClick={() => patch({ primary: accent, background })}
                  style={
                    selected
                      ? {
                          borderColor: accent,
                          boxShadow: "inset 0 0 0 1px " + accent,
                        }
                      : undefined
                  }
                  className="rounded-xl border flex items-center gap-1 @min-[26rem]:gap-2 py-4 px-1 @min-[26rem]:px-2 text-sm font-semibold hover:bg-stone-50"
                >
                  <span className="flex -space-x-1">
                    {[accent, background].map((color, i) => (
                      <span
                        key={i}
                        style={{ backgroundColor: color }}
                        className="size-4 @min-[26rem]:size-5 border rounded-md"
                      />
                    ))}
                  </span>
                  {name}
                  {selected && <Check aria-hidden className="ml-auto" />}
                </button>
              );
            })}
          </div>
        </div>
        <details>
          <summary className="cursor-pointer py-2 text-sm font-semibold">
            Custom colours
          </summary>
          <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
            {(
              [
                ["primary", "Primary color"],
                ["background", "Background"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <span className="relative flex items-center mt-1.5">
                  <input
                    type="color"
                    className="cursor-pointer appearance-color"
                    value={value[key]}
                    onChange={(e) => patch({ [key]: e.target.value })}
                  />
                  <span
                    aria-hidden
                    className="absolute left-14 pointer-events-none font-normal"
                  >
                    {value[key].toUpperCase()}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </details>
        <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
          <label>
            Font style
            <select
              value={value.font}
              onChange={(e) => patch({ font: e.target.value as FontKey })}
            >
              {Object.keys(fonts).map((name) => (
                <option key={name}>{name}</option>
              ))}
              {/* Saved before the list was shortened, so it stays selectable. */}
              {!(value.font in fonts) && (
                <option value={value.font}>
                  {value.font.replace("google:", "")}
                </option>
              )}
            </select>
          </label>
        </div>
        <div className="grid @min-[22rem]:grid-cols-2 gap-x-2 border-t pt-3">
          {(
            [
              ["images", "Dish images"],
              ["descriptions", "Descriptions"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="switch"
              aria-checked={value[key]}
              onClick={() => patch({ [key]: !value[key] })}
              className="flex items-center min-h-11 gap-2 text-sm font-medium"
            >
              <span
                aria-hidden
                className={
                  "w-10 p-0.5 rounded-full " +
                  (value[key] ? "bg-orange-700" : "bg-stone-400")
                }
              >
                <span
                  className={
                    "block size-5 rounded-full bg-white " +
                    (value[key] ? "ml-auto" : "")
                  }
                />
              </span>
              {label}
            </button>
          ))}
        </div>
        {value.images && (
          <p className="text-sm text-stone-600">
            Only dishes with a photo show an image. Add photos in Menu
            Management.
          </p>
        )}
        {children}
      </section>
      <section className="min-w-0 rounded-2xl border bg-white shadow-sm p-2 sm:p-4">
        <h2 className="flex items-center text-xl gap-2 mb-4">
          <Smartphone aria-hidden /> Live preview
        </h2>
        {sampled && (
          <p className="text-sm mb-3">
            Showing sample dishes. Yours appear here once you add them.
          </p>
        )}
        <div className="relative mx-auto max-w-[430px]">
          <div
            ref={viewport}
            onScroll={(e) =>
              setShowTop(
                e.currentTarget.scrollTop >
                  Math.min(240, e.currentTarget.clientHeight / 2),
              )
            }
            className="appearance-viewport relative rounded-2xl border overflow-auto overscroll-contain max-h-[min(78dvh,800px)]"
          >
            {error ? (
              <div role="alert" className="p-4">
                Couldn’t load the menu.{" "}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => reload(revision + 1)}
                >
                  Retry
                </Button>
              </div>
            ) : menu ? (
              <MenuView
                r={{
                  ...restaurant,
                  theme_color: primary,
                  menu_appearance: settings,
                  logo_url,
                  cover_url,
                }}
                m={sampled ? sampleMenu : menu}
                embedded
                preview={false}
              />
            ) : (
              <p role="status" className="p-5">
                Loading menu…
              </p>
            )}
          </div>
          {showTop && (
            <button
              type="button"
              aria-label="Back to top"
              onClick={backToTop}
              className="absolute bottom-4 right-5 z-20 grid size-11 place-items-center rounded-full bg-white border text-orange-800 shadow-lg"
            >
              <ArrowUp aria-hidden />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
