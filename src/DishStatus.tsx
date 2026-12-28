import type { Dish } from "./data";

export function dishStatus(item?: Dish) {
  return item?.active === false
    ? "hidden"
    : item?.available === false
      ? "sold"
      : "available";
}
export function statusFields(status: string, item?: Dish) {
  return {
    active: status !== "hidden",
    available:
      status === "hidden" ? (item?.available ?? true) : status === "available",
  };
}
export function DishStatus({
  item,
  change,
}: {
  item?: Dish;
  change?: (status: string) => void;
}) {
  const status = dishStatus(item);
  return (
    <select
      name="status"
      data-status={change ? status : undefined}
      aria-label={change ? "Status of " + item?.dish_name : undefined}
      {...(change
        ? {
            value: status,
            onChange: (e: React.ChangeEvent<HTMLSelectElement>) =>
              change(e.target.value),
          }
        : { defaultValue: status })}
    >
      <option value="available">Available</option>
      <option value="sold">Sold Out</option>
      <option value="hidden">Hidden</option>
    </select>
  );
}
