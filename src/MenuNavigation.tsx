import { useRef, useState } from "react";
import { UtensilsCrossed } from "lucide-react";
import { Dialog } from "./Dialog";

// A floating button that jumps to any category.
export function MenuNavigation({
  groups,
}: {
  groups: { id: string; name: string; dishes: unknown[] }[];
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  function jump(id: string) {
    setOpen(false);
    // The preview can hold a second copy of the menu, so search this one only.
    const section = button.current
      ?.closest(".restaurant-menu")
      ?.querySelector<HTMLDetailsElement>('[data-group="' + id + '"]');
    if (!section) return;
    section.open = true;
    // Wait for the popup to close, which hands focus back to the button.
    requestAnimationFrame(() => {
      section.querySelector("summary")?.focus({ preventScroll: true });
      section.scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    });
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        className="pointer-events-auto flex items-center gap-2 rounded-full bg-stone-900 px-5 min-h-12 text-sm font-bold uppercase text-white shadow-lg ring-1 ring-white/30"
        onClick={() => setOpen(true)}
      >
        <UtensilsCrossed aria-hidden size={16} />
        Menu
      </button>
      {open && (
        <Dialog title="Menu" close={() => setOpen(false)}>
          <nav aria-label="Menu categories" className="divide-y">
            {groups.map((g) => (
              <button
                type="button"
                key={g.id}
                className="flex w-full justify-between gap-3 py-3 text-left font-semibold"
                onClick={() => jump(g.id)}
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {g.name}
                </span>
                <span className="tabular-nums">{g.dishes.length}</span>
              </button>
            ))}
          </nav>
        </Dialog>
      )}
    </>
  );
}
