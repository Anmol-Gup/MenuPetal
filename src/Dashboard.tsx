import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import {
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
  type Category,
  type Dish,
} from "./data";
import { Brand, Busy, Button, useTitle } from "./shared";
import { Entry, Profile } from "./Editors";
import QR from "./QR";
const sections = [
  "Overview",
  "Restaurant Profile",
  "Menu Management",
  "Categories",
  "My QR Code",
  "Settings",
];
const icons = [LayoutDashboard, Store, Utensils, Tags, QrCode, Settings];
export default function Dashboard() {
  const user = useUser();
  useTitle("Dashboard • MenuZest");
  return user === undefined ? (
    <Busy />
  ) : user ? (
    <Workspace key={user} user={user} />
  ) : (
    <Navigate to="/login" replace />
  );
}
function Workspace({ user }: { user: string }) {
  const [list, set] = useState<Restaurant[]>(),
    [rid, select] = useState(""),
    [tab, open] = useState(0),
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
      .then(({ data, error }) => {
        if (!current) return;
        if (error) fail(error.message);
        else {
          set(data);
          select((id) =>
            data.some((r) => r.id === id) ? id : data[0]?.id || "",
          );
        }
      });
    return () => {
      current = false;
    };
  }, [user, rev]);
  const r = list?.find((r) => r.id === rid);
  function navigate(i: number) {
    open(i);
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
      <Busy />
    );
  return (
    <div className="max-w-7xl mx-auto md:flex min-h-screen">
      <aside className="bg-white p-5 md:w-64 shrink-0 border-r space-y-4">
        <Brand />
        {r && (
          <>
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
            <nav className="flex md:grid gap-1 overflow-auto">
              {sections.map((name, i) => {
                const Icon = icons[i];
                return (
                  <Button
                    key={name}
                    variant="ghost"
                    className={
                      "justify-start shrink-0 " +
                      (tab === i ? "bg-orange-100 text-orange-900" : "")
                    }
                    onClick={() => navigate(i)}
                  >
                    <Icon />
                    {name}
                  </Button>
                );
              })}
            </nav>
            <Button variant="outline" onClick={() => navigate(6)}>
              + New restaurant
            </Button>
          </>
        )}
        <Button
          variant="ghost"
          onClick={async () => {
            const { error } = await db!.auth.signOut();
            if (error) fail(error.message);
          }}
        >
          <LogOut />
          Log out
        </Button>
      </aside>
      <main className="grow p-4 md:p-10 min-w-0 space-y-5">
        <h1>{r && tab !== 6 ? sections[tab] : "Create your restaurant"}</h1>
        {(note || error) && (
          <p role="status" className="notice">
            {error || note}
          </p>
        )}
        {!r || tab === 1 || tab === 6 ? (
          <Profile
            key={tab === 6 ? "new" : rid}
            r={tab === 6 ? undefined : r}
            done={(id) => {
              select(id);
              refresh();
              navigate(0);
              say("Restaurant saved.");
            }}
          />
        ) : tab === 4 ? (
          <QR key={rid} r={r} />
        ) : tab === 5 ? (
          <section className="card grid gap-4">
            <h2>Account</h2>
            <Button asChild>
              <Link to="/reset">Change password</Link>
            </Button>
            <Button variant="outline" onClick={() => navigate(1)}>
              Edit publication and menu settings
            </Button>
          </section>
        ) : (
          <Manage key={rid + "-" + tab} r={r} tab={tab} navigate={navigate} />
        )}
      </main>
    </div>
  );
}
function Manage({
  r,
  tab,
  navigate,
}: {
  r: Restaurant;
  tab: number;
  navigate: (i: number) => void;
}) {
  const [m, set] = useState<Menu>(),
    [rev, refresh] = useState(0),
    [edit, show] = useState<Dish | Category | "new">(),
    [error, fail] = useState(""),
    [note, say] = useState(""),
    [pending, wait] = useState(false);
  useEffect(() => {
    let current = true;
    loadMenu(r.id)
      .then((x) => {
        if (current) set(x);
      })
      .catch((e) => {
        if (current) fail(message(e));
      });
    return () => {
      current = false;
    };
  }, [r.id, rev]);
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
  const dish = tab === 2;
  if (!tab)
    return (
      <>
        <section className="card space-y-3">
          <h2>{r.name}</h2>
          <p>
            {r.published
              ? "Published"
              : "Unpublished · only you can manage this draft"}
          </p>
          {r.published && (
            <Link className="underline" to={"/menu/" + r.slug}>
              View public menu
            </Link>
          )}
        </section>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries({
            "Total dishes": m.items.length,
            Active: m.items.filter((i) => i.active).length,
            "Sold out": m.items.filter((i) => !i.available).length,
            Categories: m.categories.length,
          }).map(([label, n]) => (
            <div key={label} className="card">
              <h2>{n}</h2>
              {label}
            </div>
          ))}
        </div>
        {!m.categories.length && (
          <p>Start with a category, then add your dishes.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {[3, 2, 4, 1].map((i) => (
            <Button key={i} onClick={() => navigate(i)}>
              {sections[i]}
            </Button>
          ))}
        </div>
      </>
    );
  if (dish && !m.categories.length)
    return (
      <Button onClick={() => navigate(3)}>Create your first category</Button>
    );
  if (edit)
    return (
      <Entry
        dish={dish}
        categories={m.categories}
        rid={r.id}
        row={edit === "new" ? undefined : edit}
        done={() => reload("Saved.")}
        cancel={() => show(undefined)}
      />
    );
  async function change(id: string, patch?: Record<string, boolean>) {
    if (
      !patch &&
      !confirm(
        dish
          ? "Delete this dish permanently?"
          : "Delete this category and all its dishes permanently?",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      const t = db!.from(dish ? "menu_items" : "categories");
      const { error } = await (patch ? t.update(patch) : t.delete())
        .eq("restaurant_id", r.id)
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw error;
      reload(patch ? "Updated." : "Deleted.");
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  const rows = dish ? m.items : m.categories;
  return (
    <>
      <Button onClick={() => show("new")}>
        + Add {dish ? "dish" : "category"}
      </Button>
      <p role="status">
        {error ||
          note ||
          (!rows.length
            ? "Nothing here yet."
            : "Edit the sort order to reorder entries.")}
      </p>
      {rows.map((row) => (
        <section className="card" key={row.id}>
          <h3>{"dish_name" in row ? row.dish_name : row.name}</h3>
          <p>
            #{row.sort_order} · {row.active ? "Active" : "Hidden"}{" "}
            {"price" in row &&
              " · " +
                m.categories.find((c) => c.id === row.category_id)?.name +
                " · " +
                r.currency_code +
                " " +
                row.price +
                (row.available ? "" : " · Sold out")}
          </p>
          <fieldset disabled={pending} className="flex flex-wrap gap-1 mt-3">
            <Button variant="outline" onClick={() => show(row)}>
              Edit
            </Button>
            <Button
              variant="ghost"
              onClick={() => change(row.id, { active: !row.active })}
            >
              {row.active ? "Hide" : "Enable"}
            </Button>
            {"available" in row && (
              <Button
                variant="ghost"
                onClick={() => change(row.id, { available: !row.available })}
              >
                {row.available ? "Mark sold out" : "Restore availability"}
              </Button>
            )}
            <Button variant="danger" onClick={() => change(row.id)}>
              Delete
            </Button>
          </fieldset>
        </section>
      ))}
    </>
  );
}
