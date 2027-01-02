import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import type { Category } from "./data";

function behavior() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "instant"
    : "smooth";
}

export function MenuNavigation({
  groups,
  embedded = false,
}: {
  groups: Category[];
  embedded?: boolean;
}) {
  const bar = useRef<HTMLElement>(null);
  const [active, select] = useState("");
  const [showTop, setShowTop] = useState(false);
  // The tab the customer tapped. A short menu may have nothing to scroll, so it
  // stays highlighted until they scroll.
  const picked = useRef<string | null>(null);

  useEffect(() => {
    const nav = bar.current!;
    const frameRoot = nav.closest<HTMLElement>(".appearance-viewport");
    const scroller = frameRoot ?? window;
    const menu = nav.closest(".restaurant-menu")!;
    const sections = groups.map((c) =>
      menu.querySelector<HTMLElement>('[data-group="' + c.id + '"]')!,
    );
    let frame = 0;
    function update() {
      frame = 0;
      setShowTop(!embedded && window.scrollY > 500);
      const offset = frameRoot?.getBoundingClientRect().top ?? 0;
      const limit = offset + nav.offsetHeight + 18;
      let id = "";
      if (nav.getBoundingClientRect().top <= offset + 2) {
        for (const [index, section] of sections.entries()) {
          if (section.getBoundingClientRect().top > limit) break;
          id = groups[index].id;
        }
        if (
          !embedded &&
          window.innerHeight + window.scrollY >=
            document.documentElement.scrollHeight - 1
        )
          id = groups[groups.length - 1].id;
      }
      select(picked.current ?? id);
    }
    function release(event: Event) {
      // Clicks and keys only count if they scroll the page.
      if (event instanceof KeyboardEvent && !scrollKeys.includes(event.key))
        return;
      const scrollbar = frameRoot ?? document.documentElement;
      if (event.type === "pointerdown" && event.target !== scrollbar) return;
      picked.current = null;
      schedule();
    }
    const gestures = ["wheel", "touchmove", "pointerdown", "keydown"];
    const scrollKeys = [
      "ArrowUp",
      "ArrowDown",
      "PageUp",
      "PageDown",
      "Home",
      "End",
      " ",
    ];
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    const observer = new ResizeObserver(schedule);
    observer.observe(nav.parentElement!);
    scroller.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    for (const type of gestures)
      window.addEventListener(type, release, { passive: true });
    update();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      scroller.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      for (const type of gestures) window.removeEventListener(type, release);
    };
  }, [groups, embedded]);

  const strip = useRef<HTMLDivElement>(null);
  const [leftEdge, setLeftEdge] = useState(true);
  const [rightEdge, setRightEdge] = useState(true);
  useEffect(() => {
    const list = strip.current!;
    function measure() {
      if (!bar.current) return;
      const fits = list.scrollWidth <= bar.current!.clientWidth + 1;
      setLeftEdge(fits || list.scrollLeft <= 1);
      setRightEdge(
        fits || list.scrollLeft + list.clientWidth >= list.scrollWidth - 1,
      );
    }
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    for (const tab of list.children) observer.observe(tab);
    list.addEventListener("scroll", measure, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", measure);
    };
  }, [groups]);

  function arrow(direction: -1 | 1) {
    if (leftEdge && rightEdge) return null;
    const previous = direction === -1;
    const Icon = previous ? ChevronLeft : ChevronRight;
    return (
      <button
        type="button"
        aria-label={
          previous ? "Scroll categories left" : "Scroll categories right"
        }
        disabled={previous ? leftEdge : rightEdge}
        className="grid shrink-0 w-11 min-h-12 place-items-center text-orange-800 hover:bg-orange-50 disabled:invisible focus-visible:-outline-offset-4"
        onClick={() => {
          const list = strip.current!;
          list.scrollBy({
            left: direction * list.clientWidth * 0.8,
            behavior: behavior(),
          });
        }}
      >
        <Icon aria-hidden />
      </button>
    );
  }

  useEffect(() => {
    const nav = strip.current!;
    const current = nav.querySelector<HTMLElement>('[aria-current="location"]');
    if (!current) return;
    const left = current.offsetLeft - nav.scrollLeft;
    if (left < 0 || left + current.offsetWidth > nav.clientWidth)
      nav.scrollTo({
        left: current.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2,
        behavior: behavior(),
      });
  }, [active, groups]);

  function top() {
    picked.current = null;
    select("");
    document
      .querySelector<HTMLElement>(".restaurant-menu")
      ?.focus({ preventScroll: true });
    (bar.current?.closest(".appearance-viewport") ?? window).scrollTo({
      top: 0,
      behavior: behavior(),
    });
  }
  return (
    <>
      <nav
        ref={bar}
        aria-label="Menu categories"
        className="sticky top-0 z-10 mt-2 -mx-4 flex bg-white border-b"
      >
        {arrow(-1)}
        <div
          ref={strip}
          className="relative min-w-0 flex flex-1 gap-5 px-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
        >
          {[{ id: "", name: "All Categories" }, ...groups].map((c) => (
            <button
              key={c.id}
              type="button"
              aria-current={active === c.id ? "location" : undefined}
              className={
                "shrink-0 max-w-full min-h-12 py-2 border-b-[3px] text-sm font-bold focus-visible:-outline-offset-4 " +
                (active === c.id
                  ? "text-orange-800 border-orange-700"
                  : "text-stone-600 border-transparent")
              }
              onClick={() => {
                if (!c.id) return top();
                picked.current = c.id;
                select(c.id);
                const section = bar
                  .current!.closest(".restaurant-menu")!
                  .querySelector<HTMLDetailsElement>(
                    '[data-group="' + c.id + '"]',
                  )!;
                section.open = true;
                section
                  .querySelector("summary")
                  ?.focus({ preventScroll: true });
                const root = bar.current!.closest(".appearance-viewport");
                (root ?? window).scrollBy({
                  top:
                    section.getBoundingClientRect().top -
                    bar.current!.offsetHeight -
                    (root?.getBoundingClientRect().top ?? 0),
                  behavior: behavior(),
                });
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
        {arrow(1)}
      </nav>
      {showTop && (
        <button
          type="button"
          aria-label="Back to top"
          onClick={top}
          className="fixed z-20 bottom-5 right-[max(1rem,calc(50%_-_224px))] rounded-full size-12 grid place-items-center border bg-white shadow-lg text-orange-800"
        >
          <ArrowUp />
        </button>
      )}
    </>
  );
}
