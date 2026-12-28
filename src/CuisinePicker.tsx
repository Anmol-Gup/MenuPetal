import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "./shared";

const groups = {
  "Indian cuisines": [
    "Indian",
    "North Indian",
    "South Indian",
    "Punjabi",
    "Gujarati",
    "Bengali",
    "Rajasthani",
    "Maharashtrian",
    "Mughlai",
    "Hyderabadi",
    "Goan",
    "Kashmiri",
    "Kerala",
    "Bihari",
    "Andhra",
    "Chettinad",
    "Assamese",
    "Awadhi",
  ],
  "International cuisines": [
    "Chinese",
    "Italian",
    "Mexican",
    "Thai",
    "Japanese",
    "Korean",
    "American",
    "Continental",
    "Mediterranean",
    "Middle Eastern",
    "Lebanese",
    "Turkish",
    "Vietnamese",
    "French",
    "Indo-Chinese",
  ],
  "Fast food & street food": [
    "Fast food",
    "Street Food",
    "Pizza",
    "Burgers",
    "Sandwiches",
    "Momos",
    "Rolls",
    "Wraps",
    "Chaat",
    "Pasta",
  ],
  Specialities: [
    "Biryani",
    "Tandoori",
    "BBQ",
    "Seafood",
    "Kebabs",
    "Grilled Food",
    "Thali",
    "Breakfast",
    "Other",
  ],
  Beverages: [
    "Beverages",
    "Tea",
    "Coffee",
    "Juices",
    "Smoothies",
    "Milkshakes",
    "Mocktails",
    "Soft Drinks",
    "Bubble Tea",
    "Lassi",
    "Shakes",
    "Fresh Lime Soda",
  ],
  "Bakery & desserts": [
    "Bakery",
    "Desserts",
    "Cakes",
    "Pastries",
    "Ice Cream",
    "Waffles",
    "Chocolates",
    "Indian Sweets",
  ],
  "Health & dietary": [
    "Healthy Food",
    "Salads",
    "Vegan",
    "Pure Vegetarian",
    "Jain Food",
    "Organic Food",
    "Millet Food",
  ],
  "Food business types": [
    "Café",
    "Dhaba",
    "Cloud Kitchen",
    "Food Truck",
    "Sweet Shop",
    "Juice Bar",
    "Restaurant",
    "Tea Stall",
    "Coffee Shop",
  ],
};
const presets = Object.values(groups).flat();
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
export default function CuisinePicker({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, search] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    root.current?.scrollIntoView({ block: "nearest" });
    function outside(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("click", outside);
    return () => document.removeEventListener("click", outside);
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  function toggle(value: string) {
    onChange(
      selected.includes(value)
        ? selected.filter((x) => x !== value)
        : [...selected, value],
    );
    search("");
  }
  const custom = query.trim().replace(/\s+/g, " ");
  const term = normalize(custom);
  const groupList = {
    ...groups,
    "Your custom options": selected.filter((value) => !presets.includes(value)),
  };
  const visible = Object.entries(groupList)
    .map(([label, values]) => ({
      label,
      values: normalize(label).includes(term)
        ? values
        : values.filter((value) => normalize(value).includes(term)),
    }))
    .filter((group) => group.values.length);
  const options = visible.flatMap((group) => group.values);
  const exact = options.find((value) => normalize(value) === term);
  const canAdd = Boolean(term && !exact);
  const searchInput = useRef<HTMLInputElement>(null);
  function pick(value: string) {
    toggle(value);
    searchInput.current?.focus();
  }
  return (
    <div
      className="relative col-span-full"
      ref={root}
      onBlur={(e) => {
        if (
          e.relatedTarget &&
          !e.currentTarget.contains(e.relatedTarget) &&
          !e.relatedTarget.closest("button[type=submit]")
        )
          setOpen(false);
      }}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
    >
      <label htmlFor="cuisines">
        Cuisine &amp; Specialities{" "}
        <span className="font-normal text-stone-500">(optional)</span>
      </label>
      <button
        id="cuisines"
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={open ? "cuisine-options" : undefined}
        className="mt-1 w-full min-h-[46px] flex items-center justify-between gap-2 px-3 py-2 text-left rounded-xl border border-[#ddd5cc] hover:border-orange-400 focus-visible:outline-orange-700"
        onClick={() => {
          search("");
          setOpen(!open);
        }}
      >
        {selected.length
          ? selected.length + " selected"
          : "Select cuisines and specialities"}
        <ChevronDown
          size={18}
          className={open ? "rotate-180 shrink-0" : "shrink-0"}
          aria-hidden
        />
      </button>
      {open && (
        <div
          id="cuisine-options"
          className="w-full rounded-2xl border bg-white p-3 mt-2 shadow-sm"
        >
          <input
            ref={searchInput}
            maxLength={60}
            autoFocus
            type="text"
            placeholder="Search or add a speciality"
            aria-label="Search cuisines and specialities"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (!e.nativeEvent.isComposing && (options.length || canAdd))
                  pick(exact || options[0] || custom);
              }
              if (e.key === "ArrowDown") {
                e.preventDefault();
                root.current
                  ?.querySelector<HTMLButtonElement>("[aria-pressed]")
                  ?.focus();
              }
            }}
          />
          <div className="mt-3 max-h-[min(36dvh,18rem)] overflow-y-auto overscroll-contain">
            {visible.map(({ label, values }) => (
              <fieldset key={label} className="min-w-0 mb-2">
                <legend className="px-3 py-1 text-sm font-bold text-orange-800">
                  {label}
                </legend>
                <div className="grid gap-1 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
                  {values.map((c) => (
                    <button
                      type="button"
                      key={c}
                      aria-pressed={selected.includes(c)}
                      onClick={() => pick(c)}
                      className="flex items-center gap-2 w-full min-h-11 rounded-lg px-3 py-2 text-left hover:bg-orange-50 focus-visible:outline-offset-[-2px] focus-visible:outline-orange-700 aria-pressed:bg-orange-50"
                    >
                      <span
                        aria-hidden
                        className={
                          "grid size-5 shrink-0 place-items-center rounded border " +
                          (selected.includes(c)
                            ? "bg-orange-700 text-white border-orange-700"
                            : "border-stone-300")
                        }
                      >
                        {selected.includes(c) ? "✓" : ""}
                      </span>
                      {c}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          {canAdd && (
            <button
              type="button"
              className="w-full text-left text-orange-800 bg-orange-50 rounded-lg p-3 mt-1"
              onClick={() => pick(custom)}
            >
              + Add “{custom}”
            </button>
          )}
          <div className="flex justify-between items-center border-t mt-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={!selected.length}
              onClick={() => {
                onChange([]);
                search("");
              }}
            >
              Clear all
            </Button>
            <Button type="button" onClick={close}>
              Done ({selected.length})
            </Button>
          </div>
        </div>
      )}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {selected.map((c) => (
            <button
              type="button"
              key={c}
              aria-label={"Remove " + c}
              className="rounded-full bg-orange-50 text-orange-900 text-sm px-3 py-1.5 hover:bg-orange-100"
              onClick={() => {
                toggle(c);
                trigger.current?.focus();
              }}
            >
              {c} <span aria-hidden>×</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
