import { useEffect, useRef, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { Brand, Button } from "./shared";

export function DishNavigation({ children }: { children: ReactNode }) {
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const desktop = matchMedia("(min-width: 64rem)");
    function close() {
      drawer.current?.close();
    }
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);
  return (
    <>
      <header className="lg:hidden bg-white border-b flex items-center gap-3 py-2 px-3">
        <Button
          variant="ghost"
          aria-label="Open navigation"
          aria-haspopup="dialog"
          onClick={() => drawer.current?.showModal()}
          className="size-11 p-2"
        >
          <Menu />
        </Button>
        <Brand />
      </header>
      <dialog
        ref={drawer}
        aria-label="Dashboard navigation"
        className="dish-drawer m-0 h-dvh max-h-none w-72 max-w-[90vw] bg-white text-inherit backdrop:bg-stone-950/40"
        onClick={(event) => {
          if (
            event.target === event.currentTarget ||
            (event.target as Element).closest("a,button")
          )
            drawer.current?.close();
        }}
        onChange={() => drawer.current?.close()}
      >
        <div className="min-h-full p-4 space-y-4">
          <div className="flex items-center justify-between">
            <Brand />
            <Button
              variant="ghost"
              aria-label="Close navigation"
              className="size-11 p-2"
            >
              <X />
            </Button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}
