import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd());
  const key = env.VITE_SUPABASE_ANON_KEY;
  if (key && !key.startsWith("sb_publishable_")) {
    let role;
    try {
      role = JSON.parse(
        Buffer.from(key.split(".")[1], "base64url").toString(),
      ).role;
    } catch {}
    if (role !== "anon")
      throw Error(
        "Only Supabase publishable or anon keys can be used in the browser.",
      );
  }
  const origin = env.VITE_PUBLIC_ORIGIN?.trim().replace(/\/$/, "");
  if (
    origin &&
    (!/^https:\/\/[a-z0-9.-]+$/i.test(origin) ||
      new URL(origin).origin !== origin)
  )
    throw Error(
      "Use a permanent HTTPS origin without a path for VITE_PUBLIC_ORIGIN.",
    );
  if (
    origin &&
    origin === "https://" + process.env.VERCEL_URL &&
    process.env.VERCEL_ENV === "preview"
  )
    throw Error("Do not use the preview deployment as the QR domain.");
  return {
    server: { allowedHosts: ["grouper-working-deadly.ngrok-free.app"] },
    plugins: [
      react(),
      tailwind(),
      {
        name: "discovery",
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "robots.txt",
            source:
              "User-agent: *\nDisallow: /dashboard\nDisallow: /reset\n" +
              (origin ? "Sitemap: " + origin + "/sitemap.xml" : ""),
          });
          if (origin)
            this.emitFile({
              type: "asset",
              fileName: "sitemap.xml",
              source:
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>' +
                origin +
                "/</loc></url></urlset>",
            });
        },
      },
    ],
  };
});
