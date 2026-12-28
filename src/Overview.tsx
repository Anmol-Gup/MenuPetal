import { isOrderable } from "./orders";
import { PlanPanel } from "./Plans";
import { menuActive } from "./billingUtils";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  Circle,
  CircleCheck,
  Eye,
  Store,
  Tags,
  Utensils,
  QrCode,
} from "lucide-react";
import { db, message, type Restaurant, type Menu } from "./data";
import { Button } from "./shared";
import {
  confirmVisibility,
  previewKey,
  profileReady,
  publicationIssue,
  visibleDishes,
} from "./publication";

export type Filter = "all" | "available" | "sold" | "hidden";
export default function Overview({
  r,
  menu,
  navigate,
  updated,
}: {
  r: Restaurant;
  menu: Menu;
  navigate: (tab: number, filter?: Filter) => void;
  updated: (r: Restaurant) => void;
}) {
  const [params] = useSearchParams();
  const upgrade = params.get("upgrade") === "whatsapp";
  const [showPlans, togglePlans] = useState(
    upgrade || params.get("plans") === "open",
  );
  const paid = menuActive(r.access);
  const live = r.published && paid;
  const [previewed, mark] = useState(false);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const [notice, say] = useState("");
  useEffect(() => {
    function check() {
      try {
        mark(localStorage.getItem(previewKey(r.id)) === "yes");
      } catch {
        mark(false);
      }
    }
    check();
    window.addEventListener("storage", check);
    return () => window.removeEventListener("storage", check);
  }, [r.id]);
  const issue = publicationIssue(r, menu);
  const preview = "/preview/" + r.id;
  const visible = visibleDishes(menu);
  const available = visible.filter(isOrderable).length;
  const visibleCount = visible.length;
  const steps = [
    ["Business Portfolio basics", profileReady(r), 1],
    [
      "Add a description or tagline (optional)",
      Boolean(r.business_description?.trim() || r.tagline?.trim()),
      1,
    ],
    [
      "Add contact details (optional)",
      Boolean(r.phone || r.email || r.address || r.website_url),
      "contact",
    ],
    [
      "Set opening hours (optional)",
      Boolean(r.open_24_hours || Object.keys(r.opening_hours ?? {}).length),
      "hours",
    ],
    ["Create a category", !!menu.categories.length, 3],
    ["Add a menu item", !!menu.items.length, 2],
    [
      "Customize menu (optional)",
      Boolean(
        r.logo_url ||
        r.cover_url ||
        r.theme_color !== "#c44408" ||
        Object.keys(r.menu_appearance ?? {}).length,
      ),
      "appearance",
    ],
    ["Preview menu", previewed && visibleCount > 0, "preview"],
    ["Activate plan and publish", live, "publish"],
  ] as const;
  const stats = [
    ["Total dishes", menu.items.length, 2, "all"],
    ["Available dishes", available, 2, "available"],
    ["Sold-out dishes", visibleCount - available, 2, "sold"],
    ["Total categories", menu.categories.length, 3, "all"],
  ] as const;
  async function toggle() {
    if (!menuActive(r.access)) {
      navigate(6);
      return;
    }
    if (busy || (!r.published && issue) || !confirmVisibility(!r.published))
      return;
    wait(true);
    fail("");
    say("");
    try {
      const { data, error } = await db!
        .from("restaurants")
        .update({ published: !r.published })
        .eq("id", r.id)
        .eq("published", r.published)
        .select("*")
        .single();
      if (error) throw error;
      updated(data);
      say(data.published ? "Menu published." : "Menu unpublished.");
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <section
        id="publication"
        tabIndex={-1}
        className="card flex flex-wrap items-center justify-between gap-4"
      >
        <div className="space-y-2 flex-1 basis-64">
          <div className="flex flex-wrap gap-3 items-center">
            <h2>{r.name}</h2>
            <span
              className={
                "text-xs font-bold px-3 py-1 rounded-full " +
                (live
                  ? "text-green-800 bg-green-50"
                  : "text-orange-900 bg-orange-100")
              }
            >
              {live ? "Published" : r.published ? "Offline" : "Draft"}
            </span>
          </div>
          <p>
            {live ? "Guests can open your menu. " : "Your menu is private. "}
            {issue || (!r.published ? "Ready to publish when you are." : "")}
          </p>
          {live && (
            <Link className="text-orange-800 underline" to={"/menu/" + r.slug}>
              View public menu
            </Link>
          )}
          {error && <p role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
        </div>
        <Button
          variant={live ? "outline" : "default"}
          disabled={busy || (!r.published && !!issue)}
          onClick={toggle}
        >
          {busy
            ? "Saving…"
            : live
              ? "Unpublish menu"
              : r.published
                ? "Restore access"
                : "Publish Menu"}
        </Button>
      </section>
      <PlanPanel
        upgrade={upgrade}
        r={r}
        open={showPlans}
        toggle={togglePlans}
      />
      <section
        aria-label="Menu statistics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {stats.map(([label, n, tab, filter]) => (
          <button
            key={label}
            className="card text-left hover:border-orange-400 focus-visible:outline-orange-700"
            onClick={() => navigate(tab, filter)}
          >
            <span className="flex items-center justify-between gap-1 text-sm text-stone-600">
              {label}
              <ArrowUpRight size={16} className="shrink-0" />
            </span>
            <strong className="block text-2xl mt-2">{n}</strong>
          </button>
        ))}
      </section>
      {visibleCount < menu.items.length && (
        <p className="text-sm">
          Total dishes includes hidden items. Hiding a category keeps its dishes
          off the public menu without changing their individual status.
        </p>
      )}
      <div className="grid lg:grid-cols-2 gap-5">
        <section className="card">
          <h2>Setup checklist</h2>
          <p className="text-sm my-2">
            {steps.filter((s) => s[1]).length} of {steps.length} complete
          </p>
          {steps.map(([label, complete, tab]) => {
            const Icon = complete ? CircleCheck : Circle;
            const content = (
              <>
                <Icon
                  size={19}
                  aria-hidden
                  className={complete ? "text-green-700" : "text-stone-400"}
                />
                <span className="sr-only">
                  {complete ? "Completed" : "Pending"}
                </span>
                {label}
              </>
            );
            const style =
              "w-full flex items-center gap-3 py-3 border-t text-left text-sm font-semibold hover:text-orange-800";
            if (tab === "appearance" || tab === "contact" || tab === "hours")
              return (
                <Link
                  key={label}
                  className={style}
                  to={"/dashboard/profile?section=" + tab}
                >
                  {content}
                </Link>
              );
            if (tab === "publish")
              return (
                <button
                  key={label}
                  className={style}
                  onClick={() => {
                    if (!paid) navigate(6);
                    document.getElementById("publication")?.focus();
                  }}
                >
                  {content}
                </button>
              );
            return tab !== "preview" ? (
              <button
                key={label}
                className={style}
                onClick={() => navigate(tab)}
              >
                {content}
              </button>
            ) : (
              <Link
                key={label}
                className={style}
                to={preview}
                target="_blank"
                rel="noopener"
              >
                {content}
                <ArrowUpRight size={16} />
              </Link>
            );
          })}
        </section>
        <section className="card">
          <h2>Quick actions</h2>
          <div className="mt-5 flex flex-wrap gap-2">
            {(
              [
                [3, "Manage categories", Tags],
                [2, "Manage menu items", Utensils],
                [1, "Business Portfolio", Store],
                [4, "QR code", QrCode],
              ] as const
            ).map(([tab, label, Icon]) => (
              <Button key={tab} variant="outline" onClick={() => navigate(tab)}>
                <Icon />
                {label}
              </Button>
            ))}
            <Button asChild>
              <Link to={preview} target="_blank" rel="noopener">
                <Eye />
                Preview menu
              </Link>
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}
