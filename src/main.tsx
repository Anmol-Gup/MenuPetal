import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import "@fontsource-variable/dm-sans";
import "./style.css";
import { Busy } from "./shared";
import { Auth } from "./Auth";
import Legal from "./Legal";
import { policies } from "./site";
const Receipt = lazy(() => import("./Takeaway"));
const PublicMenu = lazy(() => import("./Menu"));
const Home = lazy(() => import("./Home"));
const Dashboard = lazy(() => import("./Dashboard"));
// Use the browser's editing operation to preserve selection, undo and input events.
document.addEventListener("paste", (event) => {
  const field = event.target;
  if (
    event.defaultPrevented ||
    !(
      field instanceof HTMLTextAreaElement ||
      (field instanceof HTMLInputElement &&
        ["text", "search", "tel", "url", "email", "number"].includes(
          field.type,
        ))
    ) ||
    field.disabled ||
    field.readOnly ||
    /password/i.test(field.name + field.autocomplete)
  )
    return;
  const raw = event.clipboardData?.getData("text/plain");
  if (!raw || raw === raw.trim()) return;
  const text = raw.trim();
  if (!text || document.execCommand("insertText", false, text))
    event.preventDefault();
});

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Suspense fallback={<Busy />}>
      <Routes>
        <Route path="/" element={<Home />} />
        {policies.map((policy) => (
          <Route
            key={policy.path}
            path={policy.path}
            element={<Legal policy={policy} />}
          />
        ))}
        <Route path="/takeaway" element={<Receipt />} />
        <Route path="/demo" element={<PublicMenu example />} />
        <Route path="/preview/:restaurantId" element={<PublicMenu preview />} />
        <Route path="/r/:restaurantId" element={<PublicMenu />} />
        <Route path="/menu/:slug" element={<PublicMenu />} />
        <Route path="/dashboard/*" element={<Dashboard />} />
        {(["login", "register", "forgot", "reset"] as const).map((mode) => (
          <Route
            key={mode}
            path={"/" + mode}
            element={<Auth key={mode} mode={mode} />}
          />
        ))}
        <Route
          path="*"
          element={
            <main className="wrap">
              <h1>Page not found</h1>
              <Link to="/">Back home</Link>
            </main>
          }
        />
      </Routes>
    </Suspense>
    {location.pathname !== "/takeaway" && <Analytics />}
  </BrowserRouter>,
);
