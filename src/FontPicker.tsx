import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Dialog } from "./Dialog";
import { Button } from "./shared";
import { catalog } from "./fontCatalog";
import { fonts, fontFamily, fontUrl, type FontKey } from "./menuFonts";

const choices = [
  ...Object.keys(fonts).map((key) => ({
    key: key as FontKey,
    name: key,
    category: "Local",
    family: fonts[key as keyof typeof fonts]
      .split('"')[1]
      .replace(" Variable", ""),
  })),
  ...Array.from(catalog, ([name, { category }]) => ({
    key: `google:${name}` as FontKey,
    name,
    category,
    family: name,
  })).sort((a, b) => a.name.localeCompare(b.name)),
];
const pageSize = 8;

export function FontPicker({
  value,
  change,
}: {
  value: FontKey;
  change: (key: FontKey) => void;
}) {
  const [open, show] = useState(false);
  const [query, search] = useState("");
  const [type, filter] = useState("");
  const [page, go] = useState(0);
  const selected = choices.find((c) => c.key === value) ?? choices[0];
  const results = open
    ? choices.filter(
        (c) =>
          (!type || type === c.category) &&
          (c.name + " " + c.family)
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      )
    : [];
  const start = page * pageSize;
  return (
    <div className="min-w-0">
      <span className="text-sm font-semibold">Font style</span>
      <Button
        type="button"
        aria-label={"Font style: " + selected.name}
        aria-haspopup="dialog"
        className="mt-1.5 w-full min-h-[46px] justify-between font-normal text-base px-3 py-2"
        variant="outline"
        onClick={() => {
          search("");
          filter("");
          go(0);
          show(true);
        }}
      >
        <span
          className="truncate"
          style={{ fontFamily: fontFamily(selected.key) }}
        >
          {selected.name}
        </span>
        <ChevronDown className="shrink-0" />
      </Button>
      {open && (
        <Dialog title="Choose a font" close={() => show(false)}>
          <input
            autoFocus
            type="search"
            aria-label="Search fonts"
            placeholder="Search fonts"
            value={query}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
          <select
            value={type}
            aria-label="Font category"
            onChange={(e) => {
              filter(e.target.value);
              go(0);
            }}
          >
            <option value="">All fonts ({choices.length})</option>
            {[
              "Local",
              "sans-serif",
              "serif",
              "display",
              "handwriting",
              "monospace",
            ].map((t) => (
              <option key={t} value={t}>
                {t[0].toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            {results.slice(start, start + pageSize).map((c) => {
              const url = fontUrl(c.key);
              return (
                <button
                  type="button"
                  key={c.key}
                  aria-pressed={value === c.key}
                  onClick={() => {
                    change(c.key);
                    show(false);
                  }}
                  className="min-w-0 text-left rounded-xl p-2 border hover:bg-orange-50 aria-pressed:border-orange-700 aria-pressed:bg-orange-50"
                >
                  {url && (
                    <link
                      rel="stylesheet"
                      referrerPolicy="no-referrer"
                      href={url}
                    />
                  )}
                  <span
                    style={{ fontFamily: fontFamily(c.key) }}
                    className="block text-xl"
                  >
                    Menu 123
                  </span>
                  <span className="block text-xs text-stone-700">
                    {c.name}
                    {c.category === "Local" ? " · " + c.family : ""}{" "}
                    {value === c.key && (
                      <Check className="inline" aria-hidden />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex justify-between items-center gap-1">
            <Button
              type="button"
              variant="outline"
              className="px-2"
              disabled={!page}
              onClick={() => go(page - 1)}
            >
              Previous
            </Button>
            <span role="status" className="text-xs text-center">
              {results.length
                ? `${start + 1}–${Math.min(start + pageSize, results.length)} of ${results.length}`
                : "No matching fonts"}
            </span>
            <Button
              type="button"
              variant="outline"
              className="px-2"
              disabled={start + pageSize >= results.length}
              onClick={() => go(page + 1)}
            >
              Next
            </Button>
          </div>
          <p className="text-xs">
            Local fonts work without Google Fonts. Other styles load from Google
            when previewed or used on your menu.
          </p>
        </Dialog>
      )}
    </div>
  );
}
