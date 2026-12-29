import { ReviewSettings, reviewFields } from "./ReviewSettings";
import { canOrder } from "./billingUtils";
import { OrderingSettings, orderingFields } from "./OrderingSettings";
import { AppearancePanel, type Design } from "./AppearancePanel";
import { defaults as appearanceDefaults } from "./menuTheme";
import { ImageField, type Asset } from "./ImageField";
import CuisinePicker from "./CuisinePicker";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LoaderCircle, ChevronDown } from "lucide-react";
import {
  getAllCountries,
  getAllTimezones,
  getCountry,
} from "countries-and-timezones";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";
import {
  db,
  message,
  publicUrl,
  upload,
  week,
  dailyHours,
  type Restaurant,
} from "./data";
import { Button } from "./shared";

const countries = Object.values(getAllCountries()).sort((a, b) =>
  a.name.localeCompare(b.name),
);
const phoneCountries = getCountries();
const region = new Intl.DisplayNames(["en"], { type: "region" });
const currencies = Intl.supportedValuesOf("currency");
const timeZones = Object.keys(getAllTimezones()).sort();
const defaults: Record<string, string> = {
  US: "America/New_York",
  CA: "America/Toronto",
  AU: "Australia/Sydney",
  BR: "America/Sao_Paulo",
  MX: "America/Mexico_City",
  RU: "Europe/Moscow",
  CN: "Asia/Shanghai",
  ID: "Asia/Jakarta",
  NZ: "Pacific/Auckland",
  ES: "Europe/Madrid",
};
function zone(country: string) {
  return defaults[country] || getCountry(country)?.timezones[0] || "UTC";
}
function slugify(text: string) {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 64)
    .replace(/^-|-$/g, "");
}
function slugError(slug: string) {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) &&
    slug.length >= 3 &&
    slug.length <= 64
    ? ""
    : "Use 3–64 lowercase letters or numbers with single hyphens between words.";
}
async function available(slug: string, id?: string) {
  const { data, error } = await db!.rpc("menu_slug_available", {
    candidate: slug,
    editing_id: id ?? null,
  });
  if (error) throw error;
  return data === true;
}
const taken = "That menu address is already reserved. Try another slug.";
const links = [
  ["website_url", "Website"],
  ["instagram_url", "Instagram"],
  ["facebook_url", "Facebook"],
] as const;
type Hours = NonNullable<Restaurant["opening_hours"]>;
export default function Profile({
  panel,
  selectPanel,
  r,
  done,
}: {
  panel: string;
  selectPanel: (panel: string) => void;
  r?: Restaurant;
  done: (id: string) => void;
}) {
  const initial: Design = {
    ...appearanceDefaults,
    ...r?.menu_appearance,
    primary: r?.theme_color || "#c44408",
  };
  const [design, setDesign] = useState(initial);
  const [snapshot, setSnapshot] = useState(r);
  const appearanceOpen = !!r && panel === "Menu appearance";
  const [ordering, setOrdering] = useState(!!r?.ordering_enabled);
  const [slug, setSlug] = useState(r?.slug || "");
  const [manual, edit] = useState(Boolean(r));
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const draft = useRef(r?.id);
  const [logo, setLogo] = useState<Asset>(r?.logo_url || null);
  const [cover, setCover] = useState<Asset>(r?.cover_url || null);
  const [cuisines, choose] = useState(r?.cuisines || []);
  const [country, setCountry] = useState(r?.country || "IN");
  const [timezone, setZone] = useState(r?.time_zone || zone(country));
  const originalPhone = r?.phone?.startsWith("+")
    ? parsePhoneNumberFromString(r.phone)
    : undefined;
  const [dial, setDial] = useState<CountryCode>(
    originalPhone?.country ||
      (phoneCountries.includes(country as CountryCode)
        ? (country as CountryCode)
        : "IN"),
  );
  const [phone, setPhone] = useState(
    originalPhone?.formatNational() || r?.phone || "",
  );
  const [hours, setHours] = useState<Hours>(r?.opening_hours || {});
  const [schedule, scheduleEnabled] = useState(
    Boolean(r?.open_24_hours || Object.keys(hours).length),
  );
  const [mode, setMode] = useState(
    r?.open_24_hours
      ? "always"
      : Object.keys(hours).length && !dailyHours(hours)
        ? "weekly"
        : "daily",
  );
  const [daily, setDaily] = useState<[string, string]>(
    dailyHours(hours) || Object.values(hours)[0] || ["09:00", "18:00"],
  );
  const intervals: Hours = mode === "daily" ? { "Every day": daily } : hours;

  const [checks, setChecks] = useState(0);
  function onCheck(delta: number) {
    setChecks((n) => n + delta);
  }
  const [failure, fail] = useState("");
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let current = true;
    setStatus("");
    if (!slug || slugError(slug) || busy) return;
    const timer = setTimeout(() => {
      setStatus("Checking availability…");
      available(slug, draft.current)
        .then((ok) => {
          if (current) setStatus(ok ? "Available" : taken);
        })
        .catch(() => {
          if (current)
            setStatus("Could not check availability. Try saving again.");
        });
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [slug, busy]);
  function issue(key: string) {
    return errors[key] ? (
      <small
        className="block text-red-700 mt-1"
        id={key + "-error"}
        role="alert"
      >
        {errors[key]}
      </small>
    ) : null;
  }
  function validation(key: string) {
    return {
      "aria-invalid": !!errors[key],
      "aria-describedby": errors[key] ? key + "-error" : undefined,
    };
  }
  function showErrors(next: Record<string, string>) {
    setErrors(next);
    const key = Object.keys(next)[0];
    if (r)
      selectPanel(
        [
          "takeaway_upi",
          "order_whatsapp",
          "pickup_enabled",
          "delivery_fee",
          "minimum_order",
        ].includes(key)
          ? "Ordering"
          : key === "google_review_url"
            ? "Google Reviews"
            : ["slug", "name"].includes(key)
              ? "Basic information"
              : key === "phone" || key === "email" || key.endsWith("_url")
                ? "Contact"
                : "Currency & hours",
      );
    requestAnimationFrame(() =>
      form.current?.querySelector<HTMLElement>('[name="' + key + '"]')?.focus(),
    );
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || checks) return;
    const f = new FormData(event.currentTarget);
    const text = (key: string) => String(f.get(key) || "").trim() || null;
    const next: Record<string, string> = {};
    fail("");
    if (!text("name")) next.name = "Enter a business name.";
    if (slugError(slug)) next.slug = slugError(slug);
    const email = text("email");
    if (
      email &&
      email !== r?.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    )
      next.email = "Enter a valid email address.";
    const parsed = parsePhoneNumberFromString(phone, {
      defaultCountry: dial,
      extract: false,
    });
    const unchanged =
      r &&
      phone === (originalPhone?.formatNational() || r.phone) &&
      dial === (originalPhone?.country || r.country || "IN");
    if (
      phone.trim() &&
      !unchanged &&
      (!parsed?.isPossible() ||
        parsed.countryCallingCode !== getCountryCallingCode(dial))
    )
      next.phone = "Check your country code and phone number.";
    for (const [key] of links) {
      const raw = text(key);
      if (!raw || raw === r?.[key]) continue;
      try {
        const url = new URL(raw);
        if (
          !/^https:\/\//.test(raw) ||
          !url.hostname.includes(".") ||
          /\s/.test(raw) ||
          url.username ||
          url.password
        )
          throw Error();
        if (
          key === "instagram_url" &&
          !/(^|\.)instagram\.com$/i.test(url.hostname)
        )
          next[key] = "Use a link from instagram.com.";
      } catch {
        next[key] =
          "Use a complete HTTPS address, such as https://example.com.";
      }
    }
    if (schedule && mode === "weekly" && !Object.keys(hours).length)
      next.hours = "Choose at least one open day or turn off opening hours.";
    if (schedule && mode !== "always")
      for (const [day, [start, end]] of Object.entries(intervals)) {
        if (!start || !end || start === end)
          next[day] = "Choose different opening and closing times.";
      }
    const business = {
      ...reviewFields(f, next, r),
      ...orderingFields(f, next, r),
    };
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    setErrors({});
    saving.current = true;
    setBusy(true);
    try {
      if (!(await available(slug, draft.current))) {
        showErrors({ slug: taken });
        return;
      }
      const { primary, ...appearance } = design;
      const changed = Object.keys(appearanceDefaults).some((key) => {
        const setting = key as keyof typeof appearanceDefaults;
        return appearance[setting] !== initial[setting];
      });
      const fields = {
        ...business,
        name: text("name"),
        slug,
        cuisines,
        tagline: text("tagline"),
        theme_color: primary,
        ...(changed ? { menu_appearance: appearance } : {}),
        address: text("address"),
        city: text("city"),
        state: text("state"),
        postal_code: text("postal_code"),
        country,
        phone: unchanged ? r?.phone : phone.trim() ? parsed?.number : null,
        email,
        website_url: text("website_url"),
        instagram_url: text("instagram_url"),
        facebook_url: text("facebook_url"),
        currency_code: text("currency_code"),
        time_zone: timezone,
        open_24_hours: schedule && mode === "always",
        opening_hours:
          !schedule || mode === "always"
            ? {}
            : mode === "daily"
              ? Object.fromEntries(week.map((day) => [day, daily]))
              : hours,
      };
      // Storage only accepts paths under an existing restaurant owned by the caller.
      if (!draft.current) {
        const needsUpload = logo instanceof File || cover instanceof File;
        const { data, error } = await db!
          .from("restaurants")
          .insert({ ...fields, published: false })
          .select("id")
          .single();
        if (error) throw error;
        if (!needsUpload) {
          done(data.id);
          return;
        }
        draft.current = data.id;
      }
      const id = draft.current!;
      const logo_url = logo instanceof File ? await upload(id, logo) : logo;
      if (logo instanceof File) setLogo(logo_url);
      const cover_url = cover instanceof File ? await upload(id, cover) : cover;
      if (cover instanceof File) setCover(cover_url);
      const { error } = await db!
        .from("restaurants")
        .update({ ...fields, logo_url, cover_url })
        .eq("id", id)
        .select("id")
        .single();
      if (error) throw error;
      done(id);
    } catch (e) {
      if (
        (e as { code?: string })?.code === "PGRST204" &&
        !message(e).includes("menu_appearance")
      )
        fail(
          "Apply Supabase migrations through 011 to save ordering and review settings.",
        );
      else if (
        (e as { code?: string })?.code === "PGRST204" &&
        message(e).includes("menu_appearance")
      )
        fail("Apply Supabase migration 007 to save menu appearance settings.");
      else if (
        (e as { code?: string })?.code === "23514" &&
        design.font.startsWith("google:") &&
        message(e).includes("restaurants_menu_appearance_check")
      )
        fail("Apply Supabase migration 008 to save Google Fonts.");
      else if ((e as { code?: string })?.code === "23505")
        showErrors({ slug: taken });
      else
        fail(
          (draft.current && !r
            ? "A private draft was saved. Retry here to finish. "
            : "") + message(e),
        );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  function selectSection(name: string) {
    if (name === "Menu appearance" && r && form.current) {
      const f = new FormData(form.current);
      const field = (key: string) => String(f.get(key) || "").trim();
      setSnapshot({
        ...r,
        ...reviewFields(f, {}, r),
        ...orderingFields(f, {}, r),
        ordering_enabled: ordering && canOrder(r.access),
        business_description: field("business_description"),
        name: field("name") || r.name,
        tagline: field("tagline"),
        cuisines,
        country,
        city: field("city"),
        state: field("state"),
        postal_code: field("postal_code"),
        address: field("address"),
        currency_code: field("currency_code") || r.currency_code,
        time_zone: timezone,
        open_24_hours: schedule && mode === "always",
        opening_hours:
          !schedule || mode === "always"
            ? {}
            : mode === "daily"
              ? Object.fromEntries(week.map((day) => [day, daily]))
              : hours,
      });
    }
    selectPanel(name);
  }
  const countryField = (
    <label>
      Country *
      <select
        required
        name="country"
        value={country}
        onChange={(e) => {
          const c = e.target.value;
          setCountry(c);
          setZone(zone(c));
          if (!phone && phoneCountries.includes(c as CountryCode))
            setDial(c as CountryCode);
        }}
      >
        {countries.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
  const zoneField = (
    <label>
      Time zone *
      <select
        required
        name="time_zone"
        value={timezone}
        onChange={(e) => setZone(e.target.value)}
      >
        {[
          ...new Set([
            ...(getCountry(country)?.timezones || []),
            timezone,
            ...timeZones,
          ]),
        ].map((t) => (
          <option key={t} value={t}>
            {t.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </label>
  );
  const actions = (
    <>
      {failure && (
        <p className="notice" role="alert">
          {failure}
        </p>
      )}
      <div className="flex gap-2 items-center flex-wrap">
        <Button
          type="submit"
          disabled={checks > 0 || busy}
          className="w-full sm:w-auto"
        >
          {busy ? (
            <>
              <LoaderCircle className="motion-safe:animate-spin" />
              Saving…
            </>
          ) : !r ? (
            "Continue to business details"
          ) : (
            "Save changes"
          )}
        </Button>
        {appearanceOpen && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setDesign(initial)}
          >
            Reset
          </Button>
        )}
      </div>
    </>
  );
  return (
    <form
      ref={form}
      onSubmit={save}
      noValidate
      onChange={(e) => {
        const key = e.target.getAttribute("name") || "";
        if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" }));
      }}
      aria-busy={busy}
    >
      <fieldset
        disabled={busy}
        className={r ? "min-w-0 space-y-5" : "min-w-0 space-y-4 max-w-2xl"}
      >
        {r && (
          <nav
            aria-label="Business profile sections"
            className="flex flex-wrap gap-x-4 border-b"
          >
            {[
              "Basic information",
              "Branding",
              "Menu appearance",
              "Contact",
              "Currency & hours",
              "Ordering",
              "Google Reviews",
            ].map((name) => (
              <button
                type="button"
                key={name}
                aria-pressed={panel === name}
                className={
                  "text-sm font-semibold min-h-11 border-b-2 " +
                  (panel === name
                    ? "border-orange-700 text-orange-800"
                    : "border-transparent text-stone-600")
                }
                onClick={() => selectSection(name)}
              >
                {name}
              </button>
            ))}
          </nav>
        )}
        <section
          hidden={!!r && panel !== "Basic information"}
          className="card space-y-4"
        >
          {r ? (
            <>
              <h2>Basic information</h2>
              <p className="text-sm">
                Fields marked * are required. Everything else is optional.
              </p>
            </>
          ) : (
            <p>
              Start with a few details. You can add your logo, contact
              information and ordering preferences later.
            </p>
          )}
          <label className="block">
            Business name *
            <input
              required
              name="name"
              maxLength={80}
              defaultValue={r?.name}
              placeholder="The Spice Kitchen"
              {...validation("name")}
              onChange={(e) => {
                if (!manual) {
                  setSlug(slugify(e.target.value));
                  setErrors((prev) => ({ ...prev, slug: "" }));
                }
              }}
            />
            {issue("name")}
          </label>
          {r && (
            <label className="block">
              Business description (optional)
              <textarea
                name="business_description"
                maxLength={600}
                defaultValue={r?.business_description || ""}
              />
            </label>
          )}
          <div>
            <label>
              Menu URL *
              <input
                name="slug"
                required
                maxLength={64}
                placeholder="the-spice-kitchen"
                autoCapitalize="none"
                spellCheck={false}
                value={slug}
                {...validation("slug")}
                onChange={(e) => {
                  edit(Boolean(e.target.value));
                  setSlug(e.target.value);
                }}
              />
            </label>
            {issue("slug")}
            <div className="mt-2 text-sm text-stone-600 break-all">
              {publicUrl(slug || "your-restaurant") ||
                "/menu/" + (slug || "your-restaurant")}
            </div>
            <small
              role="status"
              className={
                status === taken || (slug && slugError(slug))
                  ? "text-red-700"
                  : "text-green-800"
              }
            >
              {!errors.slug && slug && (slugError(slug) || status)}
            </small>
            <p className="text-sm mt-1">
              {r
                ? "Use the permanent link from My QR Code for printing. Your printed codes will still work if you change this URL."
                : "We suggest a link based on your business name. You can edit it."}
            </p>
          </div>
          {!r ? (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                {countryField}
                <CurrencyField />
              </div>
              {zoneField}
              <p className="text-sm">
                Your menu starts as a private draft. Create and preview it for
                free. No payment required.
              </p>
              {actions}
            </>
          ) : (
            <div className="profile-grid">
              <label className="col-span-full">
                Tagline
                <input
                  name="tagline"
                  defaultValue={r?.tagline || ""}
                  placeholder="Fresh, local and seasonal"
                />
              </label>
              <CuisinePicker selected={cuisines} onChange={choose} />
            </div>
          )}
        </section>
        {r && (
          <>
            <section hidden={panel !== "Branding"} className="card space-y-4">
              <h2>Restaurant branding</h2>
              <p className="text-sm">
                Use a square logo and a wide cover. Choose a JPG, JPEG, PNG or
                WebP up to 2 MB each. Select another file to replace an image.
              </p>
              <div className="profile-grid">
                <ImageField
                  onCheck={onCheck}
                  label="Restaurant logo"
                  value={logo}
                  onChange={setLogo}
                />
                <ImageField
                  onCheck={onCheck}
                  label="Cover image"
                  value={cover}
                  onChange={setCover}
                  cover
                />
              </div>
              {!r && (
                <label className="block max-w-44">
                  Theme color
                  <input
                    type="color"
                    name="theme_color"
                    value={design.primary}
                    onChange={(e) =>
                      setDesign({ ...design, primary: e.target.value })
                    }
                  />
                </label>
              )}
            </section>
            <section hidden={panel !== "Contact"} className="card space-y-4">
              <h2>Contact information</h2>
              <p className="text-sm">
                Share only details you want guests to see on your published
                menu.
              </p>
              <label className="block">
                Address
                <input
                  name="address"
                  autoComplete="street-address"
                  defaultValue={r?.address || ""}
                />
              </label>
              <div className="profile-grid">
                {(
                  [
                    ["city", "City"],
                    ["state", "State or province"],
                    ["postal_code", "Postal code"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input name={key} defaultValue={r?.[key] || ""} />
                  </label>
                ))}
                {countryField}
                <div>
                  <label htmlFor="phone">Phone number</label>
                  <div className="mt-1 flex rounded-xl border border-[#ddd5cc] bg-white transition-colors hover:border-[#f59a60] focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-orange-700 has-[input[aria-invalid=true]]:border-red-700">
                    <div className="relative flex shrink-0 items-center rounded-l-xl border-r px-3 hover:bg-orange-50 focus-within:bg-orange-50">
                      <span
                        aria-hidden="true"
                        className="flex items-center gap-2 font-medium tabular-nums"
                      >
                        +{getCountryCallingCode(dial)}{" "}
                        <ChevronDown size={16} className="text-stone-500" />
                      </span>
                      <select
                        className="absolute inset-0 h-full w-full opacity-0"
                        title={region.of(dial)}
                        aria-label="Phone country code"
                        value={dial}
                        onChange={(e) => setDial(e.target.value as CountryCode)}
                      >
                        {phoneCountries.map((c) => (
                          <option key={c} value={c}>
                            {region.of(c)} (+{getCountryCallingCode(c)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      className="min-h-11 flex-1 rounded-l-none border-0 focus:shadow-none focus:outline-none"
                      autoComplete="tel-national"
                      type="tel"
                      id="phone"
                      name="phone"
                      value={phone}
                      {...validation("phone")}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                  {issue("phone")}
                </div>
                <label>
                  Email
                  <input
                    type="email"
                    name="email"
                    defaultValue={r?.email || ""}
                    {...validation("email")}
                  />
                  {issue("email")}
                </label>
                {links.map(([key, label]) => (
                  <label key={key}>
                    {label} URL
                    <input
                      type="url"
                      name={key}
                      placeholder={
                        key === "instagram_url"
                          ? "https://instagram.com/yourname"
                          : "https://"
                      }
                      defaultValue={r?.[key] || ""}
                      {...validation(key)}
                    />
                    {issue(key)}
                  </label>
                ))}
              </div>
            </section>
            <section
              hidden={panel !== "Currency & hours"}
              className="card space-y-4"
            >
              <h2>Currency and opening hours</h2>
              <p className="text-sm">
                Changing currency updates the displayed currency without
                converting prices.
              </p>
              <div className="profile-grid">
                <CurrencyField currency={r?.currency_code} />
                {zoneField}
              </div>
              <label className="block">
                <input
                  type="checkbox"
                  name="hours"
                  checked={schedule}
                  onChange={(e) => scheduleEnabled(e.target.checked)}
                />
                Show opening hours
              </label>
              {schedule && (
                <label className="block">
                  Schedule
                  <select
                    name="schedule"
                    value={mode}
                    onChange={(e) => {
                      setMode(e.target.value);
                      setErrors((prev) => ({ ...prev, hours: "" }));
                    }}
                  >
                    <option value="daily">Same hours every day</option>
                    <option value="weekly">Different hours by day</option>
                    <option value="always">Open 24 hours</option>
                  </select>
                </label>
              )}
              {issue("hours")}
              {schedule && mode !== "always" && (
                <div className="space-y-3">
                  <p className="text-sm">
                    {mode === "weekly" &&
                      "Select open days. Unchecked days are closed. "}
                    Earlier closing times mean the next day.
                  </p>
                  {(mode === "daily" ? ["Every day"] : week).map((day) => (
                    <div key={day} className="border-b pb-3">
                      {mode === "weekly" && (
                        <label>
                          <input
                            type="checkbox"
                            name={day}
                            checked={!!hours[day]}
                            onChange={(e) => {
                              const copy = { ...hours };
                              if (e.target.checked) copy[day] = [...daily];
                              else delete copy[day];
                              setHours(copy);
                              setErrors((prev) => ({
                                ...prev,
                                hours: "",
                                [day]: "",
                              }));
                            }}
                          />
                          {day}
                        </label>
                      )}
                      {intervals[day] && (
                        <div className="grid grid-cols-2 gap-2 mt-2">
                          {["Opens", "Closes"].map((label, i) => (
                            <label key={label} className="min-w-0">
                              {label}
                              <input
                                aria-label={day + " " + label}
                                name={day}
                                type="time"
                                value={intervals[day][i]}
                                {...validation(day)}
                                onChange={(e) => {
                                  const pair: [string, string] = [
                                    ...intervals[day],
                                  ];
                                  pair[i] = e.target.value;
                                  if (mode === "daily") setDaily(pair);
                                  else setHours({ ...hours, [day]: pair });
                                }}
                              />
                            </label>
                          ))}
                        </div>
                      )}
                      {issue(day)}
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section hidden={panel !== "Ordering"} className="space-y-4">
              <OrderingSettings
                r={r}
                enabled={ordering}
                toggle={setOrdering}
                errors={errors}
              />
            </section>
            <div hidden={panel !== "Google Reviews"}>
              <ReviewSettings r={r} error={errors.google_review_url} />
            </div>
            {appearanceOpen && snapshot ? (
              <AppearancePanel
                restaurant={snapshot}
                logo={logo}
                cover={cover}
                value={design}
                change={setDesign}
              >
                {actions}
              </AppearancePanel>
            ) : (
              actions
            )}
          </>
        )}
      </fieldset>
    </form>
  );
}
const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
function CurrencyField({ currency = "INR" }: { currency?: string }) {
  return (
    <label>
      Currency *
      <select required name="currency_code" defaultValue={currency}>
        {[
          ...new Set(["INR", "USD", "EUR", "GBP", ...currencies, currency]),
        ].map((c) => (
          <option key={c} value={c}>
            {c} · {currencyNames.of(c)}
          </option>
        ))}
      </select>
    </label>
  );
}
