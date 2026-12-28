import { catalog } from "./fontCatalog";

export const fonts = {
  Modern: '"DM Sans Variable", sans-serif',
  Classic: '"Roboto Slab Variable", Georgia, serif',
  Elegant: '"Playfair Display Variable", Georgia, serif',
  Playful: '"Baloo 2 Variable", ui-rounded, sans-serif',
};
export type FontKey = keyof typeof fonts | `google:${string}`;
export function fontFamily(key: FontKey) {
  if (Object.hasOwn(fonts, key)) return fonts[key as keyof typeof fonts];
  const name = key?.slice(7);
  return key?.startsWith("google:") && catalog.has(name)
    ? `"${name}", ${fonts.Modern}`
    : fonts.Modern;
}

const specialWeights: Record<string, string> = {
  Sunflower: "wght@500;700",
  Molle: "ital@1",
  Buda: "wght@300",
  UnifrakturCook: "wght@700",
};
export function fontUrl(key: FontKey) {
  if (!key?.startsWith("google:")) return;
  const name = key.slice(7);
  const entry = catalog.get(name);
  if (!entry) return;
  const weights =
    specialWeights[name] || (entry.bold ? "wght@400;700" : "wght@400");
  return (
    "https://fonts.googleapis.com/css2?family=" +
    encodeURIComponent(name).replaceAll("%20", "+") +
    ":" +
    weights +
    "&display=swap"
  );
}
