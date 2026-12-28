import { useState, useEffect } from "react";
import { db, type Menu } from "./data";
export function useDishPhotos(dishes: Menu["items"]) {
  const [urls, setUrls] = useState(new Map<string, string>());
  // Background list refreshes can return new objects with the same storage paths.
  const key = JSON.stringify(
    [
      ...new Set(
        dishes.flatMap((d) =>
          d.image_url && !d.image_url.startsWith("https://")
            ? [d.image_url]
            : [],
        ),
      ),
    ].sort(),
  );
  useEffect(() => {
    if (!db) return;
    const paths: string[] = JSON.parse(key);
    if (!paths.length) return;
    let current = true;
    const storage = db.storage.from("menu-media");
    async function sign() {
      const resolved = new Map<string, string>();
      for (let i = 0; i < paths.length && current; i += 100) {
        const { data } = await storage.createSignedUrls(
          paths.slice(i, i + 100),
          3600,
        );
        for (const photo of data || [])
          if (photo.path && photo.signedUrl)
            resolved.set(photo.path, photo.signedUrl);
        if (current) setUrls(new Map(resolved));
      }
    }
    void sign();
    const timer = window.setInterval(sign, 55 * 60 * 1000);
    return () => {
      clearInterval(timer);
      current = false;
    };
  }, [key]);
  return urls;
}
