import { isOrderable } from "./orders";
import { ArrowDown, ArrowUp, Pencil, Trash2, ChevronDown } from "lucide-react";
import { Button, Photo } from "./shared";
import type { Category, Dish } from "./data";
import { DishStatus, statusFields } from "./DishStatus";
import { useReorder } from "./useReorder";

export default function DishGroup({
  category,
  rows,
  sortable,
  money,
  photos,
  open,
  toggle,
  busy,
  edit,
  change,
  reorder,
}: {
  category: Category;
  rows: Dish[];
  sortable: boolean;
  money: (value: number) => string;
  photos: Map<string, string>;
  open: boolean;
  toggle: () => void;
  busy: boolean;
  edit: (row: Dish) => void;
  change: (id: string, patch?: Record<string, boolean>) => void;
  reorder: (category: string, ordered: Dish[]) => void;
}) {
  function move(from: number, to: number) {
    if (!sortable || busy || from === to || to < 0 || to >= rows.length) return;
    const next = [...rows];
    next.splice(to, 0, ...next.splice(from, 1));
    reorder(category.id, next);
  }
  const { drag, grip } = useReorder(busy, move);
  if (!rows.length) return null;
  const sold = category.active
    ? rows.filter((row) => row.active && !isOrderable(row)).length
    : 0;
  const controls = sortable && rows.length > 1;
  return (
    <details
      open={open}
      className="group @container rounded-2xl md:border md:bg-white"
    >
      <summary
        onClick={(event) => {
          event.preventDefault();
          toggle();
        }}
        className="flex items-center gap-2 min-h-11 py-2 md:p-3 list-none"
      >
        <ChevronDown
          aria-hidden
          className="size-5 shrink-0 -rotate-90 group-open:rotate-0"
        />
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h2 className="text-lg min-w-0">{category.name}</h2>
          <span className="rounded-full bg-orange-50 text-orange-900 text-xs font-bold px-2 py-1">
            {rows.length} {rows.length === 1 ? "dish" : "dishes"}
          </span>
          {sold > 0 && (
            <span className="text-xs text-red-800 font-semibold">
              {sold} sold out
            </span>
          )}
          {!category.active && (
            <span className="text-xs text-orange-900 font-semibold">
              Category Hidden
            </span>
          )}
        </div>
      </summary>
      {open && (
        <>
          <div
            aria-hidden
            className="dish-columns hidden md:grid gap-2 px-3 py-2 border-t bg-stone-50 text-xs font-semibold text-stone-600"
          >
            <span className="pl-[92px]">Dish</span>
            <span>Price</span>
            <span>Diet</span>
            <span className="text-center">{controls && "Order"}</span>
            <div className="grid grid-cols-[1fr_6rem]">
              <span>Status</span>
              <span className="text-center">Actions</span>
            </div>
          </div>
          <ol className="max-md:space-y-2">
            {rows.map((row, i) => (
              <li
                key={row.id}
                data-position={i}
                className={
                  "dish-columns grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center max-md:rounded-2xl max-md:border max-md:bg-white max-md:shadow-sm md:border-t p-3 md:py-2 scroll-mt-36 " +
                  (drag?.to === i ? "outline-2 outline-orange-600 " : "") +
                  (drag?.from === i ? "opacity-60" : "")
                }
              >
                <div className="flex gap-1 items-center min-w-0">
                  {controls ? (
                    grip(i)
                  ) : (
                    <span
                      className="hidden md:block w-[38px] shrink-0"
                      aria-hidden
                    />
                  )}
                  <div className="md:w-[46px] shrink-0 max-md:empty:hidden">
                    {row.image_url && (
                      <Photo
                        path={
                          row.image_url.startsWith("https://")
                            ? row.image_url
                            : photos.get(row.image_url)
                        }
                        dish
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words min-w-0">{row.dish_name}</h3>
                      {!category.active && (
                        <span className="rounded-full bg-orange-100 px-2 py-1 text-xs font-semibold text-orange-900">
                          Category Hidden
                        </span>
                      )}
                    </div>
                    {!!row.portions?.length && (
                      <p className="text-xs [overflow-wrap:anywhere]">
                        {row.portions
                          .map(
                            (p) =>
                              p.name +
                              " " +
                              money(p.price) +
                              (p.available ? "" : " (sold out)"),
                          )
                          .join(" · ")}
                      </p>
                    )}
                    <p className="text-sm md:hidden">
                      <span className="font-semibold">
                        {row.portions?.length ? "From " : ""}
                        {money(row.price)}
                      </span>{" "}
                      · {row.diet_label}
                      <span className="md:hidden block text-xs mt-0.5">
                        {category.name}
                      </span>
                    </p>
                  </div>
                </div>
                <span className="hidden md:block font-semibold text-sm tabular-nums">
                  {row.portions?.length ? "From " : ""}
                  {money(row.price)}
                </span>
                <span className="hidden md:flex gap-1.5 items-center text-sm">
                  <span
                    aria-hidden
                    className={
                      "size-2 shrink-0 rounded-full " +
                      (row.diet_label === "Veg"
                        ? "bg-green-700"
                        : row.diet_label === "Non-Veg"
                          ? "bg-red-700"
                          : "bg-stone-400")
                    }
                  />
                  {row.diet_label}
                </span>
                <fieldset
                  disabled={busy}
                  className="flex max-[380px]:flex-col items-center min-w-0"
                >
                  {controls && (
                    <>
                      <Button
                        variant="ghost"
                        className="size-11 p-2"
                        disabled={i === 0}
                        aria-label={"Move " + row.dish_name + " up"}
                        onClick={() => move(i, i - 1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        variant="ghost"
                        className="size-11 p-2"
                        disabled={i === rows.length - 1}
                        aria-label={"Move " + row.dish_name + " down"}
                        onClick={() => move(i, i + 1)}
                      >
                        <ArrowDown />
                      </Button>
                    </>
                  )}
                </fieldset>
                <fieldset
                  disabled={busy}
                  className="col-span-2 md:col-span-1 flex items-center gap-2 min-w-0"
                >
                  <div className="flex-1 min-w-0">
                    <DishStatus
                      item={row}
                      change={(value) =>
                        change(row.id, statusFields(value, row))
                      }
                    />
                  </div>
                  <Button
                    variant="outline"
                    className="size-11 p-2"
                    id={"dish-edit-" + row.id}
                    title="Edit dish"
                    aria-label={"Edit " + row.dish_name}
                    onClick={() => edit(row)}
                  >
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button
                    variant="danger"
                    className="size-11 p-2"
                    title="Delete dish"
                    aria-label={"Delete " + row.dish_name}
                    onClick={() => change(row.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </fieldset>
              </li>
            ))}
          </ol>
        </>
      )}
    </details>
  );
}
