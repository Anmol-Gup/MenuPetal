import { fontFamily, type FontKey } from "./menuFonts";
import "@fontsource-variable/roboto-slab";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/baloo-2";
import type { CSSProperties } from "react";

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const layouts = ["Compact list", "Detailed list", "Grid"] as const;
export const themes = [
  ["Classic", "#c44408", "#ffffff"],
  ["Fresh", "#21624c", "#fffbf0"],
  ["Luxury", "#e6ba65", "#181714"],
  ["Café", "#774426", "#fff3df"],
  ["Spice", "#ba252c", "#ffffff"],
  ["Modern", "#205ab5", "#f2f5fa"],
] as const;

export type Appearance = {
  background: string;
  font: FontKey;
  layout: (typeof layouts)[number];
  images: boolean;
  descriptions: boolean;
  logo: boolean;
  cover: boolean;
};
export const defaults: Appearance = {
  background: "#ffffff",
  font: "Modern",
  layout: "Compact list",
  images: true,
  descriptions: true,
  logo: true,
  cover: true,
};

function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function contrast(a: number, b: number) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
export function menuTheme(color: string, settings: Appearance) {
  const accent = /^#[0-9a-f]{6}$/i.test(color) ? color : themes[0][1];
  const background = /^#[0-9a-f]{6}$/i.test(settings.background)
    ? settings.background
    : "#ffffff";
  const base = luminance(rgb(background));
  const dark = base < 0.179;
  const fill = rgb(accent);
  // Preserve the exact accent on buttons and adjust text toward black or white.
  let ink = fill;
  while (contrast(luminance(ink), base) < 4.5) {
    ink = ink.map((c) =>
      dark ? Math.ceil(c + (255 - c) * 0.1) : Math.floor(c * 0.9),
    );
  }
  const foreground = dark ? "#fff" : "#000";
  const text = [34, 31, 28];
  const normal =
    contrast(luminance(text), base) >= 4.5 && !dark ? "#221f1c" : foreground;
  return {
    fontFamily: fontFamily(settings.font),
    color: normal,
    backgroundColor: background,
    "--menu-bg": background,
    "--menu-text": normal,
    "--menu-line":
      "color-mix(in srgb, " + foreground + " 15%, " + background + ")",
    "--menu-accent": accent,
    "--menu-on-accent": luminance(fill) > 0.179 ? "#000" : "#fff",
    "--menu-ink": "rgb(" + ink.join(", ") + ")",
    "--menu-muted":
      base > 0.7 ? "#645d56" : base < 0.07 ? "#ddd6ca" : foreground,
  } as CSSProperties;
}
