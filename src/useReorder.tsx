import { useState, type PointerEvent } from "react";
import { GripVertical } from "lucide-react";
export function useReorder(
  busy: boolean,
  move: (from: number, to: number) => void,
) {
  const [drag, setDrag] = useState<{ from: number; to: number }>();
  function target(e: PointerEvent) {
    const el = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-position]");
    return el && el.closest("ol") === e.currentTarget.closest("ol")
      ? Number(el.dataset.position)
      : -1;
  }
  function grip(i: number) {
    return (
      <span
        aria-hidden="true"
        className="p-2 cursor-grab active:cursor-grabbing touch-none select-none text-stone-500"
        onPointerDown={(e) => {
          if (!busy && e.isPrimary && e.button === 0) {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag({ from: i, to: i });
          }
        }}
        onPointerMove={(e) => {
          if (drag && e.currentTarget.hasPointerCapture(e.pointerId)) {
            if (e.clientY < 60) window.scrollBy(0, -14);
            if (e.clientY > innerHeight - 60) window.scrollBy(0, 14);
            const to = target(e);
            if (to !== drag.to) setDrag({ ...drag, to });
          }
        }}
        onPointerUp={(e) => {
          if (drag && e.currentTarget.hasPointerCapture(e.pointerId))
            move(i, target(e));
          setDrag(undefined);
        }}
        onLostPointerCapture={() => setDrag(undefined)}
      >
        <GripVertical />
      </span>
    );
  }
  return { drag, grip };
}
