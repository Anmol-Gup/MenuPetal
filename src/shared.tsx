import { useState, useEffect } from "react";
import { ScanLine } from "lucide-react";
import { Link } from "react-router-dom";
import { db } from "./data";
export { Button } from "./components/ui/button";
export function Brand() {
  return (
    <Link
      to="/"
      className="flex gap-2 items-center font-bold text-xl tracking-tight"
    >
      <ScanLine size={34} className="bg-orange-600 text-white rounded-xl p-1" />
      MenuZest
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
export function Photo({ path }: { path?: string }) {
  const [src, set] = useState("");
  useEffect(() => {
    set("");
    if (!path) return;
    if (path.startsWith("https://")) {
      set(path);
      return;
    }
    let current = true;
    db?.storage
      .from("menu-media")
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (current) set(data?.signedUrl || "");
      });
    return () => {
      current = false;
    };
  }, [path]);
  return src ? (
    <img
      loading="lazy"
      alt=""
      referrerPolicy="no-referrer"
      className="w-20 sm:w-28 aspect-square rounded-2xl object-cover shrink-0"
      src={src}
      onError={() => set("")}
    />
  ) : null;
}
export function useTitle(
  title: string,
  description = "Create a digital restaurant menu with MenuZest.",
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
