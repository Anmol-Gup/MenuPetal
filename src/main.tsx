import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import "@fontsource-variable/dm-sans";
import "./style.css";
import { Busy } from "./shared";
import { Auth } from "./Auth";
import PublicMenu from "./Menu";
const Home = lazy(() => import("./Home"));
const Dashboard = lazy(() => import("./Dashboard"));
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Suspense fallback={<Busy />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/demo" element={<PublicMenu example />} />
        <Route path="/menu/:slug" element={<PublicMenu />} />
        <Route path="/dashboard/*" element={<Dashboard />} />
        {(["login", "register", "forgot", "reset"] as const).map((mode) => (
          <Route key={mode} path={"/" + mode} element={<Auth mode={mode} />} />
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
  </BrowserRouter>,
);
