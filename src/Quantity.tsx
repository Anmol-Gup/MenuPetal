import { Minus, Plus } from "lucide-react";
export function Quantity({
  count,
  change,
  name,
}: {
  count: number;
  change: (count: number) => void;
  name: string;
}) {
  if (!count)
    return (
      <button
        type="button"
        className="menu-selected inline-flex gap-1 items-center px-4 min-h-11 font-semibold text-sm rounded-xl"
        aria-label={"Add " + name}
        onClick={() => change(1)}
      >
        <Plus aria-hidden />
        Add
      </button>
    );
  return (
    <div className="inline-flex max-w-full items-center text-sm border rounded-xl font-semibold">
      <button
        type="button"
        className="size-11 grid place-items-center"
        aria-label={"Decrease " + name}
        onClick={() => change(count - 1)}
      >
        <Minus aria-hidden />
      </button>
      <span className="min-w-5 text-center" aria-live="polite">
        {count}
      </span>
      <button
        type="button"
        className="size-11 grid place-items-center disabled:opacity-40"
        aria-label={"Increase " + name}
        disabled={count >= 99}
        onClick={() => change(count + 1)}
      >
        <Plus aria-hidden />
      </button>
    </div>
  );
}
