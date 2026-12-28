import { useState, useEffect } from "react";
import { ArrowUp, ScanLine } from "lucide-react";
import { Link } from "react-router-dom";
import { db } from "./data";
import { Button } from "./components/ui/button";
export { Button };
export function Brand() {
  return (
    <Link
      to="/"
      className="flex gap-2 items-center font-bold text-xl tracking-tight"
    >
      <ScanLine size={34} className="bg-orange-600 text-white rounded-xl p-1" />
      MenuPetal
    </Link>
  );
}
export function Busy() {
  return (
    <div className="wrap space-y-4 animate-pulse" role="status">
      Loading…
      {[1, 2, 3].map((i) => (
        <div className="bg-stone-200 h-24 rounded-xl" key={i} />
      ))}
    </div>
  );
}
export function usePhotoUrl(path?: string, resolved = false) {
  const [src, set] = useState<string | null>("");
  useEffect(() => {
    set("");
    if (!path) return;
    if (resolved || path.startsWith("blob:") || path.startsWith("https://")) {
      set(path);
      return;
    }
    let current = true;
    db?.storage
      .from("menu-media")
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (current) set(data?.signedUrl || null);
      });
    return () => {
      current = false;
    };
  }, [path, resolved]);
  return [src, set] as const;
}

export function Photo({
  path,
  cover,
  dish,
}: {
  path?: string;
  cover?: boolean;
  dish?: boolean;
}) {
  const [src, set] = usePhotoUrl(path, dish);
  return src ? (
    <img
      loading={dish ? "lazy" : "eager"}
      decoding="async"
      alt=""
      referrerPolicy="no-referrer"
      className={
        cover
          ? "w-full aspect-[3/1] rounded-2xl object-cover mb-5"
          : dish
            ? "size-20 rounded-xl object-cover shrink-0"
            : "w-20 aspect-square rounded-2xl object-cover shrink-0"
      }
      src={src}
      onError={() => set("")}
    />
  ) : null;
}
export function useTitle(
  title: string,
  description = "Create a digital restaurant menu with MenuPetal.",
) {
  useEffect(() => {
    document.title = title;
    for (const [key, value] of Object.entries({
      "og:title": title,
      "og:description": description,
      description,
    })) {
      const attr = key === "description" ? "name" : "property";
      const tag =
        document.querySelector<HTMLMetaElement>(
          "meta[" + attr + '="' + key + '"]',
        ) || document.createElement("meta");
      tag.setAttribute(attr, key);
      tag.content = value;
      document.head.append(tag);
    }
  }, [title, description]);
}

export function BackToTop({
  target = ".dish-workspace h1",
}: {
  target?: string;
}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    function update() {
      setVisible(window.scrollY > 500);
    }
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
    };
  }, []);
  return visible ? (
    <Button
      type="button"
      variant="outline"
      aria-label="Back to top"
      className="fixed bottom-4 right-4 z-10 size-12 p-0 rounded-full shadow-lg text-orange-800"
      onClick={() => {
        document
          .querySelector<HTMLElement>(target)
          ?.focus({ preventScroll: true });
        window.scrollTo({
          top: 0,
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      }}
    >
      <ArrowUp aria-hidden />
    </Button>
  ) : null;
}
