import { useState } from "react";
import { Plus } from "lucide-react";
import { Dialog } from "./Dialog";
import { Quantity } from "./Quantity";
import { Photo } from "./shared";
import { dishOptions, type Cart } from "./orders";
import type { Dish } from "./data";

// A bordered square with a dot or triangle, as printed on Indian food labels.
export function DietMark({ diet }: { diet: string }) {
  const colour =
    diet === "Veg"
      ? "text-green-700"
      : diet === "Non-Veg"
        ? "text-red-700"
        : diet === "Egg"
          ? "text-amber-600"
          : "text-stone-500";
  return (
    <span
      aria-hidden
      className={
        "inline-grid size-4 shrink-0 place-items-center rounded-[3px] border-2 border-current " +
        colour
      }
    >
      {diet === "Non-Veg" ? (
        <span className="border-x-4 border-b-[7px] border-x-transparent border-b-current" />
      ) : (
        <span className="size-1.5 rounded-full bg-current" />
      )}
    </span>
  );
}

const soldOut = (
  <strong className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-800">
    SOLD OUT
  </strong>
);

export function DishRow({
  dish,
  price,
  description,
  photo,
  cart,
  change,
}: {
  dish: Dish;
  price: (value: number) => string;
  description?: string;
  photo?: string;
  cart: Cart;
  // Missing when the customer can only browse.
  change?: (id: string, quantity: number) => void;
}) {
  const options = dishOptions(dish);
  const sizes = options.length > 1 || !!options[0].label;
  const available = options.filter((o) => o.available);
  const added = options.reduce((total, o) => total + (cart[o.id] || 0), 0);
  const lowest = Math.min(
    ...(available.length ? available : options).map((o) => Number(o.price)),
  );
  const [choosing, choose] = useState(false);
  const [more, expand] = useState(false);
  const long = (description?.length || 0) > 70;

  const action = change && available.length > 0 && (
    <>
      {sizes ? (
        <button
          type="button"
          className="menu-add"
          aria-label={"Add " + dish.dish_name + ", choose a size"}
          onClick={() => choose(true)}
        >
          <Plus aria-hidden size={16} />
          {added ? added + " added" : "Add"}
        </button>
      ) : (
        <Quantity
          name={options[0].dish_name}
          count={cart[options[0].id] || 0}
          change={(n) => change(options[0].id, n)}
        />
      )}
    </>
  );

  return (
    <article className="flex gap-4 py-5 border-b last:border-0">
      <div className="min-w-0 grow space-y-1.5">
        <span className="flex" title={dish.diet_label}>
          <DietMark diet={dish.diet_label} />
          <span className="sr-only">{dish.diet_label}</span>
        </span>
        <h3 className="text-[17px] leading-snug [overflow-wrap:anywhere]">
          {dish.dish_name}
        </h3>
        <p className="menu-price font-semibold tabular-nums">
          {options.length > 1 && "From "}
          {price(lowest)}
        </p>
        {!available.length && soldOut}
        {/* With no cart, every size is listed so its price can be read. */}
        {sizes && !change && (
          <ul className="text-sm">
            {options.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2">
                <span>{o.label}</span>
                <span className="tabular-nums">{price(o.price)}</span>
                {!o.available && available.length > 0 && soldOut}
              </li>
            ))}
          </ul>
        )}
        {description && (
          <div className="text-sm leading-snug">
            <p className={more ? "" : "line-clamp-2"}>{description}</p>
            {long && (
              <button
                type="button"
                className="min-h-8 font-semibold underline"
                aria-expanded={more}
                onClick={() => expand(!more)}
              >
                {more ? "less" : "more"}
              </button>
            )}
          </div>
        )}
      </div>
      {photo !== undefined ? (
        <div className="w-32 shrink-0 self-start">
          <div
            className={
              "dish-photo size-32 overflow-hidden rounded-2xl bg-orange-50 " +
              (available.length ? "" : "grayscale opacity-60")
            }
          >
            <Photo path={photo || undefined} dish />
          </div>
          {action && (
            <div className="relative -mt-5 flex justify-center">{action}</div>
          )}
          {action && sizes && (
            <p className="mt-1 text-center text-xs">customisable</p>
          )}
        </div>
      ) : (
        action && (
          <div className="w-32 shrink-0 self-center text-center">
            {action}
            {sizes && <p className="mt-1 text-xs">customisable</p>}
          </div>
        )
      )}
      {choosing && change && (
        <Dialog title={dish.dish_name} close={() => choose(false)}>
          <ul className="divide-y">
            {options.map((o) => (
              <li key={o.id} className="flex items-center gap-3 py-3">
                <span className="min-w-0 grow [overflow-wrap:anywhere]">
                  {o.label}
                  <span className="block font-semibold tabular-nums">
                    {price(o.price)}
                  </span>
                </span>
                {o.available ? (
                  <Quantity
                    name={o.dish_name}
                    count={cart[o.id] || 0}
                    change={(n) => change(o.id, n)}
                  />
                ) : (
                  soldOut
                )}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="menu-selected w-full rounded-xl p-3 font-semibold"
            onClick={() => choose(false)}
          >
            Done
          </button>
        </Dialog>
      )}
    </article>
  );
}
