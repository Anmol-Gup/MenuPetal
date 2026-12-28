import type { Restaurant, Menu } from "./data";
export function profileReady(r: Restaurant) {
  return Boolean(
    r.name.trim() &&
    r.slug &&
    r.currency_code &&
    r.country &&
    r.time_zone?.trim(),
  );
}
export function visibleDishes(m: Menu) {
  const ids = new Set(m.categories.filter((c) => c.active).map((c) => c.id));
  return m.items.filter((i) => i.active && ids.has(i.category_id));
}
export function publicationIssue(r: Restaurant, m: Menu) {
  if (!profileReady(r))
    return "Complete your business profile, including country and time zone.";
  if (!m.categories.length)
    return "Create your first category to start organizing your menu.";
  if (!m.categories.some((c) => c.active))
    return "Show at least one category on your public menu.";
  if (!m.items.length) return "Add your first dish to a visible category.";
  if (!visibleDishes(m).length)
    return "Enable at least one dish in a visible category.";
  return "";
}
export function confirmVisibility(publish: boolean) {
  return confirm(
    publish
      ? "Publish this menu? Anyone with the link or QR code will be able to see your menu and contact details."
      : "Unpublish this menu? Customers will lose access until you publish again.",
  );
}
export function previewKey(id: string) {
  return "menuzest:previewed:" + id;
}
