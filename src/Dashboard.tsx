import { Orders } from "./Orders";
import { MessageCircle } from "lucide-react";
import { isOrderable } from "./orders";
import { plans } from "./site";
import { useDashboardApp } from "./InstallApp";
import { BackToTop } from "./shared";
import Billing, { PlanComparison } from "./Billing";
import { PlanAdmin } from "./Plans";
import { canOrder, menuActive } from "./billingUtils";
import { Link } from "react-router-dom";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  LockKeyhole,
  CreditCard,
  LayoutDashboard,
  Store,
  Utensils,
  Tags,
  QrCode,
  Settings,
  LogOut,
} from "lucide-react";
import { useUser } from "./Auth";
import {
  db,
  loadMenu,
  message,
  type Restaurant,
  type Menu,
  type Dish,
} from "./data";
import { Brand, Busy, Button, useTitle } from "./shared";
import Profile from "./Profile";
import { DishNavigation } from "./DishNavigation";
import { useDishPhotos } from "./useDishPhotos";
import DishGroup from "./DishGroup";
import { visibleDishes } from "./publication";
import { Entry } from "./Editors";
import Categories from "./Categories";
import Overview, { type Filter } from "./Overview";
import SettingsPage from "./Settings";
import QR from "./QR";
const sections = [
  "Overview",
  "Business Portfolio",
  "Menu Management",
  "Categories",
  "My QR Code",
  "Settings",
  "Billing & Plan",
  "Takeaway Orders",
];
const pages = [
  "",
  "profile",
  "menu",
  "categories",
  "qr",
  "settings",
  "billing",
  "orders",
];
// Sidebar order is independent of route IDs used by the overview shortcuts.
const sidebarOrder = [
  "",
  "profile",
  "categories",
  "menu",
  "qr",
  "orders",
  "billing",
  "settings",
].map((page) => pages.indexOf(page));
const icons = [
  LayoutDashboard,
  Store,
  Utensils,
  Tags,
  QrCode,
  Settings,
  CreditCard,
  MessageCircle,
];
export default function Dashboard() {
  const user = useUser();
  useDashboardApp(!!user);
  const launch = useSearchParams()[0].get("launch") === "app";
  const adminRoute = useParams()["*"]?.replace(/\/$/, "") === "admin";
  useTitle("Dashboard • MenuPetal");
  return user === undefined ? (
    <DashboardSkeleton />
  ) : user ? (
    <Workspace key={user} user={user} />
  ) : (
    <Navigate
      to={
        adminRoute ? "/login?admin=1" : launch ? "/login?launch=app" : "/login"
      }
      replace
    />
  );
}
function DashboardSkeleton() {
  const dishes = useParams()["*"]?.replace(/\/$/, "") === "menu";
  return (
    <div
      className={
        dishes ? "w-full lg:flex min-h-screen" : "w-full md:flex min-h-screen"
      }
    >
      {dishes && (
        <div className="lg:hidden bg-white p-3 border-b">
          <Brand />
        </div>
      )}
      <aside
        className={
          (dishes
            ? "hidden lg:block lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto "
            : "md:sticky md:top-0 md:h-dvh md:overflow-y-auto ") +
          "bg-white p-5 md:w-64 shrink-0 border-r space-y-4"
        }
      >
        <Brand />
        <div
          aria-hidden
          className="flex md:grid gap-2 overflow-hidden animate-pulse"
        >
          {sections.map((s) => (
            <div key={s} className="min-w-24 h-11 rounded-xl bg-stone-100" />
          ))}
        </div>
      </aside>
      <main className="grow min-w-0 p-4 md:p-10">
        <Busy />
      </main>
    </div>
  );
}
function Workspace({ user }: { user: string }) {
  const go = useNavigate();
  const page = useParams()["*"]?.replace(/\/$/, "") || "";
  const tab = pages.indexOf(page);
  const [params] = useSearchParams();
  const requested = plans.find((p) => p.id === params.get("upgrade"));
  const [rejections, setRejections] = useState<
    Record<string, string | undefined>
  >({});
  const [admin, isAdmin] = useState(false);
  const [profileSection, setProfileSection] = useState("Basic information");
  useEffect(() => {
    if (tab === 1)
      setProfileSection(
        params.get("section") === "ordering"
          ? "Ordering"
          : params.get("section") === "appearance"
            ? "Menu appearance"
            : params.get("section") === "contact"
              ? "Contact"
              : params.get("section") === "hours"
                ? "Currency & hours"
                : "Basic information",
      );
  }, [tab, params]);
  const value = params.get("filter");
  const filter: Filter =
    value === "hidden" || value === "sold" || value === "available"
      ? value
      : "all";
  const storageKey = "menuzest:restaurant:" + user;
  const [list, set] = useState<Restaurant[]>(),
    [rid, select] = useState(() => {
      try {
        return sessionStorage.getItem(storageKey) || "";
      } catch {
        return "";
      }
    }),
    [rev, reload] = useState(0),
    [error, fail] = useState(""),
    [note, say] = useState("");
  useEffect(() => {
    let current = true;
    db!
      .from("restaurants")
      .select("*")
      .eq("owner_id", user)
      .order("created_at")
      .then(async ({ data, error }) => {
        if (!current) return;
        if (error) fail(error.message);
        else {
          const access = await db!.rpc("my_menu_access");
          if (!current) return;
          if (access.error)
            fail(
              "Could not load plans. Check your connection and Supabase migration 012.",
            );
          isAdmin(access.data?.admin === true);
          setRejections(access.data?.rejections ?? {});
          set(
            data.map((row) => ({
              ...row,
              access: access.data?.plans?.[row.id],
            })),
          );
          select((id) =>
            data.some((r) => r.id === id) ? id : data[0]?.id || "",
          );
        }
      });
    return () => {
      current = false;
    };
  }, [user, rev]);
  // Recheck entitlements when returning from admin or another browser tab.
  // Keep mounted owner forms and their unsaved fields intact.
  useEffect(() => {
    if (!list || page === "admin" || page === "billing") return;
    let current = true;
    async function refreshAccess() {
      const { data, error } = await db!.rpc("my_menu_access");
      if (!current || error || !data) return;
      setRejections(data.rejections ?? {});
      isAdmin(data.admin === true);
      set((prev) =>
        prev?.map((row) => ({ ...row, access: data.plans?.[row.id] })),
      );
    }
    void refreshAccess();
    const timer = window.setInterval(() => {
      if (!document.hidden) void refreshAccess();
    }, 60000);
    window.addEventListener("focus", refreshAccess);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("focus", refreshAccess);
    };
  }, [page, Boolean(list)]);
  useEffect(() => {
    if (rid)
      try {
        sessionStorage.setItem(storageKey, rid);
      } catch {
        /* Browser storage disabled */
      }
  }, [storageKey, rid]);
  useEffect(() => {
    const active = document.querySelector<HTMLElement>(
      "aside [aria-current=page]",
    );
    if (
      active &&
      active.parentElement &&
      active.parentElement.scrollWidth > active.parentElement.clientWidth
    )
      active.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [tab, list]);
  const r = list?.find((r) => r.id === rid);
  const needsSetup = !r;
  const eligible = !!r && canOrder(r.access);
  const [waiting, setWaiting] = useState<{ rid: string; count: number }>();
  const pendingCount = eligible && waiting?.rid === r.id ? waiting.count : 0;
  const countPending = useCallback(
    (count: number) => setWaiting({ rid: rid!, count }),
    [rid],
  );
  // The orders page reports its own count; elsewhere, ask only for the number.
  useEffect(() => {
    if (!eligible || tab === 7) return;
    let current = true;
    const check = () =>
      db!
        .rpc("pending_takeaways", { rid }, { head: true, count: "exact" })
        .then(({ count, error }) => {
          if (current && !error && count !== null) countPending(count);
        });
    void check();
    const timer = window.setInterval(() => void check(), 30000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [rid, eligible, tab, countPending]);
  function updated(next: Restaurant) {
    set((prev) =>
      prev?.map((x) => (x.id === next.id ? { ...next, access: x.access } : x)),
    );
  }
  async function logout() {
    const { error } = await db!.auth.signOut();
    if (error) fail(error.message);
  }
  function navigate(i: number, filter: Filter = "all") {
    go(
      "/dashboard" +
        (pages[i] ? "/" + pages[i] : admin ? "?view=owner" : "") +
        (filter === "all" ? "" : "?filter=" + filter),
    );
    fail("");
    say("");
  }
  function refresh() {
    set(undefined);
    fail("");
    reload(rev + 1);
  }

  if (!list)
    return error ? (
      <div className="wrap">
        {error}
        <Button onClick={refresh}>Retry</Button>
      </div>
    ) : (
      <DashboardSkeleton />
    );
  if (
    !page &&
    ((admin && params.get("view") !== "owner") ||
      params.get("launch") === "app")
  )
    return <Navigate replace to={admin ? "/dashboard/admin" : "/dashboard"} />;
  if (page === "admin" && admin) return <PlanAdmin />;
  if (tab < 0 || (needsSetup && [2, 3, 4, 7].includes(tab)))
    return <Navigate replace to="/dashboard" />;
  const dishes = tab === 2 && !!r;
  const navigation = (
    <>
      {r && list.length > 1 && (
        <select
          aria-label="Restaurant"
          value={rid}
          onChange={(e) => {
            select(e.target.value);
            navigate(0);
          }}
        >
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      )}
      <nav className="flex flex-wrap md:grid gap-1 overflow-auto">
        {sidebarOrder.map((i) => {
          const name = sections[i];
          const Icon = icons[i];
          const locked = needsSetup && [2, 3, 4, 7].includes(i);
          return (
            <Button
              aria-current={tab === i ? "page" : undefined}
              key={name}
              disabled={locked}
              aria-describedby={locked ? "setup-hint" : undefined}
              variant="ghost"
              className={
                "justify-start shrink-0 " +
                (tab === i ? "bg-orange-100 text-orange-900" : "")
              }
              onClick={() => navigate(i)}
            >
              <Icon />
              {name}
              {i === 7 && pendingCount > 0 && (
                <span className="ml-auto rounded-full bg-orange-700 px-2 text-xs font-bold text-white">
                  {pendingCount}
                  <span className="sr-only"> pending</span>
                </span>
              )}
              {locked && (
                <LockKeyhole aria-hidden className="ml-auto" size={15} />
              )}
            </Button>
          );
        })}
      </nav>
      {needsSetup && (
        <p
          id="setup-hint"
          className="rounded-xl bg-orange-50 p-3 text-sm text-orange-950"
        >
          Set up your Business Portfolio to unlock these sections. You can build
          your menu for free.
        </p>
      )}
      <Button variant="ghost" onClick={logout}>
        <LogOut />
        Log out
      </Button>
    </>
  );
  return (
    <div
      className={
        dishes
          ? "dish-workspace w-full lg:flex min-h-screen"
          : "w-full md:flex min-h-screen"
      }
    >
      {dishes && <DishNavigation>{navigation}</DishNavigation>}
      <aside
        className={
          (dishes
            ? "hidden lg:block lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto "
            : "md:sticky md:top-0 md:h-dvh md:overflow-y-auto ") +
          "bg-white p-5 md:w-64 shrink-0 border-r space-y-4"
        }
      >
        <Brand />
        {navigation}
      </aside>
      <main
        className={
          dishes
            ? "grow p-4 md:p-6 lg:p-10 min-w-0 space-y-4 lg:space-y-5"
            : "grow p-4 md:p-10 min-w-0 space-y-5"
        }
      >
        <h1
          tabIndex={dishes ? -1 : undefined}
          className={dishes ? "max-sm:text-2xl" : undefined}
        >
          {needsSetup && tab === 0 ? "Welcome to MenuPetal" : sections[tab]}
        </h1>
        {admin && (
          <Link
            className="inline-flex items-center min-h-12 px-4 font-semibold bg-orange-100 text-orange-900 rounded-xl"
            to="/dashboard/admin"
          >
            Plan administration
          </Link>
        )}
        {r && tab === 0 && rejections[r.id] && (
          <p className="notice [overflow-wrap:anywhere]" role="alert">
            <strong>Payment rejected</strong> · {rejections[r.id]}{" "}
            <Link className="underline" to="/dashboard/billing">
              View payment details
            </Link>
          </p>
        )}
        {(note || error) && (
          <p role="status" className="notice">
            {error || note}
          </p>
        )}
        {tab === 1 && r && requested && (
          <Button asChild>
            <Link to={"/dashboard/billing?upgrade=" + requested.id}>
              Continue to {requested.name} billing
            </Link>
          </Button>
        )}
        {tab === 1 && !r && requested && (
          <p className="notice">
            You chose {requested.name}. Save your Business Portfolio to contact
            us about activation. Your plan stays Free until payment is verified.
          </p>
        )}
        {tab === 6 ? (
          r ? (
            <Billing
              key={r.id}
              r={r}
              sync={(access, reason) => {
                setRejections((old) => ({ ...old, [r.id]: reason }));
                set((prev) =>
                  prev?.map((x) => (x.id === r.id ? { ...x, access } : x)),
                );
              }}
            />
          ) : (
            <>
              <section className="card space-y-4">
                <h2>You're on the Free plan</h2>
                <p>
                  Create your business to add categories, manage dishes and
                  preview your menu for free. Choose Starter to publish and
                  share your QR code, or Plus to also take WhatsApp orders.
                </p>
                <Button onClick={() => navigate(1)}>Business Portfolio</Button>
                <p className="text-sm">
                  Choose a plan below. You’ll set up your Business Portfolio
                  before payment.
                </p>
              </section>
              <PlanComparison
                startFree={() => navigate(1)}
                action={(plan) => (
                  <Button
                    className="w-full"
                    onClick={() => go("/dashboard/profile?upgrade=" + plan.id)}
                  >
                    Choose {plan.name}
                  </Button>
                )}
              />
            </>
          )
        ) : tab === 5 ? (
          <SettingsPage user={user} logout={logout} />
        ) : tab === 1 ? (
          <Profile
            panel={profileSection}
            selectPanel={setProfileSection}
            key={rid}
            r={r}
            done={(id) => {
              select(id);
              refresh();
              if (!r) {
                setProfileSection("Basic information");
                window.scrollTo(0, 0);
              }
              say(
                r
                  ? "Business portfolio saved."
                  : "Business basics saved. Add your description, branding, contact details and hours below.",
              );
            }}
          />
        ) : needsSetup ? (
          <section className="card max-w-2xl space-y-5">
            <h2>Set up your first menu</h2>
            <p>
              Build and preview your menu for free. Choose a plan when you’re
              ready to publish.
            </p>
            <ol className="space-y-4">
              {[
                "Enter your business name and choose a menu link.",
                "Create categories and add your dishes and prices.",
                "Preview your menu, then publish and share your QR code.",
              ].map((step, index) => (
                <li key={step} className="flex gap-3 items-center">
                  <span
                    aria-hidden="true"
                    className="grid place-items-center rounded-full bg-orange-100 text-orange-900 font-bold shrink-0 size-8"
                  >
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
            <Button onClick={() => navigate(1)}>
              Set up Business Portfolio
            </Button>
          </section>
        ) : tab === 7 ? (
          <Orders key={r.id} r={r} onPending={countPending} />
        ) : tab === 4 ? (
          <QR
            key={rid}
            r={menuActive(r.access) ? r : { ...r, published: false }}
          />
        ) : (
          <Manage
            key={rid + "-" + tab}
            r={r}
            tab={tab}
            navigate={navigate}
            filter={filter}
            updated={updated}
          />
        )}
      </main>
    </div>
  );
}
function Manage({
  r,
  tab,
  navigate,
  filter,
  updated,
}: {
  r: Restaurant;
  tab: number;
  navigate: (i: number, filter?: Filter) => void;
  filter: Filter;
  updated: (r: Restaurant) => void;
}) {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [m, set] = useState<Menu>(),
    [rev, refresh] = useState(0),
    [edit, show] = useState<Dish | "new">(),
    [error, fail] = useState(""),
    [note, say] = useState(""),
    [pending, wait] = useState(false);
  const photos = useDishPhotos(tab === 2 && m ? m.items : []);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [filteredClosed, setFilteredClosed] = useState<string[]>([]);
  const filtering = Boolean(query.trim() || categoryId || filter !== "all");
  const closed = filtering ? filteredClosed : collapsed;
  const setClosed = filtering ? setFilteredClosed : setCollapsed;
  useEffect(() => {
    setFilteredClosed([]);
  }, [query, categoryId, filter]);

  const returnTo = useRef<{ y: number; id: string } | null>(null);
  function startEdit(item: Dish | "new") {
    returnTo.current = {
      y: window.scrollY,
      id: item === "new" ? "new" : item.id,
    };
    show(item);
  }
  useLayoutEffect(() => {
    if (!m || !returnTo.current) return;
    if (edit) {
      window.scrollTo(0, 0);
      document
        .querySelector<HTMLInputElement>(".dish-workspace input[name=name]")
        ?.focus({ preventScroll: true });
      return;
    }
    const { y, id } = returnTo.current;
    returnTo.current = null;
    const target =
      document.getElementById("dish-edit-" + id) ??
      document.getElementById("dish-edit-new");
    target?.focus({ preventScroll: true });
    window.scrollTo(0, y);
  }, [edit, m]);
  useEffect(() => {
    if (tab !== 2 || !note || !m) return;
    const timer = window.setTimeout(() => say(""), 3000);
    return () => clearTimeout(timer);
  }, [tab, note, !!m]);
  useEffect(() => {
    let current = true;
    loadMenu(r.id)
      .then((x) => {
        if (!current) return;
        if (tab === 2 && rev === 0 && x.items.length >= 50) {
          const populated = new Set(x.items.map((item) => item.category_id));
          setCollapsed(
            x.categories
              .filter((c) => populated.has(c.id))
              .slice(1)
              .map((c) => c.id),
          );
        }
        set(x);
      })
      .catch((e) => {
        if (current) fail(message(e));
      });
    return () => {
      current = false;
    };
  }, [r.id, rev, tab]);
  // Refresh the visible list without interrupting an edit or replacing a pending save.
  useEffect(() => {
    if (tab !== 2 || !m || edit || pending) return;
    let current = true;
    let reading = false;
    async function sync() {
      if (
        reading ||
        document.hidden ||
        document.querySelector(".dish-workspace .cursor-grab:active")
      )
        return;
      reading = true;
      try {
        const next = await loadMenu(r.id);
        if (current) {
          set(next);
          setCategoryId((id) =>
            next.categories.some((c) => c.id === id) ? id : "",
          );
        }
      } catch (e) {
        if (current) fail(message(e));
      } finally {
        reading = false;
      }
    }
    const timer = window.setInterval(sync, 30000);
    window.addEventListener("focus", sync);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, [tab, r.id, m, edit, pending]);
  function reload(msg = "") {
    set(undefined);
    show(undefined);
    fail("");
    say(msg);
    refresh(rev + 1);
  }
  if (!m)
    return error ? (
      <div>
        {error}
        <Button onClick={() => reload()}>Retry</Button>
      </div>
    ) : (
      <Busy />
    );
  if (tab === 0)
    return <Overview r={r} menu={m} navigate={navigate} updated={updated} />;
  if (tab === 3)
    return (
      <Categories
        menu={m}
        rid={r.id}
        reload={reload}
        note={note}
        manage={() => navigate(2)}
      />
    );
  if (!m.categories.length)
    return (
      <section className="card space-y-3">
        <p>Choose a category for your dishes before adding menu items.</p>
        <Button onClick={() => navigate(3)}>Create your first category</Button>
      </section>
    );
  if (edit)
    return (
      <Entry
        dish
        items={m.items}
        categories={m.categories}
        rid={r.id}
        row={edit === "new" ? undefined : edit}
        done={() => reload("Saved.")}
        cancel={() => show(undefined)}
      />
    );
  async function change(id: string, patch?: Record<string, boolean>) {
    if (!patch && !confirm("Delete this dish permanently?")) return;
    wait(true);
    fail("");
    try {
      const t = db!.from("menu_items");
      const { error } = await (patch ? t.update(patch) : t.delete())
        .eq("restaurant_id", r.id)
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw error;
      set(
        (prev) =>
          prev && {
            ...prev,
            items: patch
              ? prev.items.map((item) =>
                  item.id === id ? { ...item, ...patch } : item,
                )
              : prev.items.filter((item) => item.id !== id),
          },
      );
      say(patch ? "Updated." : "Deleted.");
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  async function reorder(category: string, ordered: Dish[]) {
    if (pending || filter !== "all") return;
    wait(true);
    fail("");
    say("");
    try {
      const { error } = await db!.rpc("reorder_dishes", {
        restaurant: r.id,
        category,
        ordered_ids: ordered.map((i) => i.id),
      });
      if (error) throw error;
      set(
        (prev) =>
          prev && {
            ...prev,
            items: [
              ...prev.items.filter((i) => i.category_id !== category),
              ...ordered.map((row, i) => ({ ...row, sort_order: i + 1 })),
            ],
          },
      );
      say("Dish order saved.");
    } catch (e) {
      fail(
        (e as { code?: string }).code === "PGRST202"
          ? "Dish sorting is unavailable. Apply Supabase migration 006 to enable it."
          : message(e),
      );
    } finally {
      wait(false);
    }
  }
  const visible = new Set(visibleDishes(m));
  const term = query.trim().toLowerCase();
  const sortable = filter === "all" && !term;
  const rows = m.items.filter((item) => {
    if (categoryId && item.category_id !== categoryId) return false;
    if (term && !item.dish_name.toLowerCase().includes(term)) return false;
    if (filter === "all") return true;
    if (filter === "hidden") return !visible.has(item);
    return visible.has(item) && isOrderable(item) === (filter === "available");
  });
  const groups = m.categories
    .map((category) => ({
      category,
      dishes: rows.filter((row) => row.category_id === category.id),
    }))
    .filter((group) => group.dishes.length);
  const whole = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: r.currency_code,
    minimumFractionDigits: 0,
  });
  const fractional = new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: r.currency_code,
    minimumFractionDigits: 2,
  });
  const money = (value: number) =>
    (Number.isInteger(value) ? whole : fractional).format(value);
  return (
    <>
      <div className="dish-toolbar sticky top-0 z-10 grid grid-cols-2 md:grid-cols-[minmax(0,1fr)_minmax(9rem,14rem)_minmax(9rem,12rem)_auto] md:items-center gap-2 py-2 bg-[#faf9f7]">
        <input
          type="search"
          aria-label="Search dishes"
          placeholder="Search dishes"
          className="min-w-0"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button
          className="min-h-11 md:order-last"
          disabled={pending}
          id="dish-edit-new"
          onClick={() => startEdit("new")}
        >
          + Add dish
        </Button>
        <select
          aria-label="Filter category"
          className="min-w-0"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="">All categories</option>
          {m.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <label className="min-w-0">
          <span className="sr-only">Filter availability</span>
          <select
            value={filter}
            onChange={(e) => navigate(2, e.target.value as Filter)}
          >
            <option value="all">All dishes</option>
            <option value="available">Available</option>
            <option value="sold">Sold Out</option>
            <option value="hidden">Hidden</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p role="status" className="text-sm">
          {error ||
            (!rows.length
              ? m.items.length
                ? "No dishes match this filter."
                : "Add your first dish to get started."
              : sortable
                ? "Drag or use the arrows to reorder dishes within a category."
                : "Clear search and select All dishes to reorder.")}
        </p>
        {groups.length > 1 && (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              className="px-3 text-orange-800"
              onClick={() => setClosed([])}
            >
              Expand all
            </Button>
            <Button
              variant="ghost"
              className="px-3 text-orange-800"
              onClick={() => setClosed(groups.map((g) => g.category.id))}
            >
              Collapse all
            </Button>
          </div>
        )}
      </div>
      {note && !error && (
        <div
          role="status"
          className="pointer-events-none fixed z-20 bottom-5 inset-x-0 mx-auto w-fit rounded-xl bg-stone-900 text-white shadow-lg px-4 py-3 text-sm"
        >
          {note}
        </div>
      )}
      <BackToTop />
      {groups.map(({ category: c, dishes }) => (
        <DishGroup
          key={c.id}
          category={c}
          rows={dishes}
          open={!closed.includes(c.id)}
          toggle={() =>
            setClosed((prev) =>
              prev.includes(c.id)
                ? prev.filter((id) => id !== c.id)
                : [...prev, c.id],
            )
          }
          photos={photos}
          sortable={sortable}
          money={money}
          busy={pending}
          edit={startEdit}
          change={change}
          reorder={reorder}
        />
      ))}
    </>
  );
}
