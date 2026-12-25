import { createClient } from "@supabase/supabase-js";
const {
  VITE_SUPABASE_URL: url,
  VITE_SUPABASE_ANON_KEY: key,
  VITE_PUBLIC_ORIGIN: origin,
} = import.meta.env;
function validKey(k: string) {
  if (k?.startsWith("sb_publishable_")) return k.length > 24;
  try {
    return JSON.parse(atob(k.split(".")[1])).role === "anon";
  } catch {
    return false;
  }
}
export const db =
  /^https:\/\/[\w.-]+(:\d+)?\/?$|^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(
    url,
  ) && validKey(key)
    ? createClient(url, key)
    : null;
export const setup =
  "Configure the Supabase URL and publishable key to use this feature.";
export function publicUrl(slug: string) {
  const base = origin?.trim().replace(/\/$/, "");
  if (base && /^https:\/\/[a-z0-9.-]+$/i.test(base))
    return base + "/menu/" + slug;
  if (
    !base &&
    import.meta.env.DEV &&
    ["localhost", "127.0.0.1"].includes(location.hostname)
  )
    return location.origin + "/menu/" + slug;
  return "";
}
export const diets = ["Veg", "Non-Veg", "Egg", "Other"];
export type Restaurant = {
  id: string;
  name: string;
  slug: string;
  published: boolean;
  tagline?: string;
  logo_url?: string;
  address?: string;
  phone?: string;
  email?: string;
  website_url?: string;
  instagram_url?: string;
  facebook_url?: string;
  theme_color: string;
  currency_code: string;
};
type Row = {
  id: string;
  description?: string;
  sort_order: number;
  active: boolean;
};
export type Category = Row & { name: string };
export type Dish = Row & {
  dish_name: string;
  category_id: string;
  price: number;
  image_url?: string;
  diet_label: string;
  available: boolean;
};
export type Menu = { categories: Category[]; items: Dish[] };
export function message(e: unknown) {
  return e && typeof e === "object" && "message" in e
    ? String(e.message)
    : "Something went wrong. Please try again.";
}
export async function loadMenu(id: string, live = false): Promise<Menu> {
  async function all(table: string) {
    const rows = [];
    for (let start = 0; ; start += 500) {
      let q = db!.from(table).select("*").eq("restaurant_id", id);
      if (live) q = q.eq("active", true);
      const { data, error } = await q
        .order("sort_order")
        .order("created_at")
        .order("id")
        .range(start, start + 499);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 500) return rows;
    }
  }
  const [categories, items] = await Promise.all([
    all("categories"),
    all("menu_items"),
  ]);
  return { categories, items };
}
export async function upload(id: string, file: File) {
  if (
    file.size > 2097152 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error("Use a PNG, JPEG or WebP up to 2 MB.");
  const bitmap = await createImageBitmap(file);
  bitmap.close();
  const path = id + "/" + crypto.randomUUID();
  const { error } = await db!.storage.from("menu-media").upload(path, file);
  if (error) throw error;
  return path;
}
