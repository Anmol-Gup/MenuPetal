import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "./shared";
import { Dialog } from "./Dialog";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  !!(navigator as Navigator & { standalone?: boolean }).standalone;

let pending: InstallEvent | undefined;
let installed = false;
export function useDashboardApp(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn) return;
    function capture(e: Event) {
      e.preventDefault();
      pending = e as InstallEvent;
    }
    function complete() {
      pending = undefined;
      installed = true;
    }
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", complete);
    const manifest = document.createElement("link");
    manifest.rel = "manifest";
    manifest.href = "/menupetal.webmanifest";
    const touch = document.createElement("link");
    touch.rel = "apple-touch-icon";
    touch.href = "/petal-180.png";
    const theme = document.createElement("meta");
    theme.name = "theme-color";
    theme.content = "#c2410c";
    document.head.append(touch, theme, manifest);
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/dashboard-sw.js", { scope: "/dashboard" })
        .catch(() => console.warn("MenuPetal offline fallback unavailable"));
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", complete);
      pending = undefined;
      manifest.remove();
      touch.remove();
      theme.remove();
    };
  }, [signedIn]);
}

export function InstallApp({ explain = false }: { explain?: boolean }) {
  const [hidden, hide] = useState(standalone);
  const [help, show] = useState(false);
  useEffect(() => {
    function complete() {
      hide(true);
      show(false);
    }
    window.addEventListener("appinstalled", complete);
    return () => window.removeEventListener("appinstalled", complete);
  }, []);
  if (hidden || installed) return null;
  async function install() {
    const prompt = pending;
    if (!prompt) return show(true);
    pending = undefined;
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") hide(true);
    } catch {
      show(true);
    }
  }
  return (
    <>
      {explain && (
        <p id="install-description" className="border-t pt-4 text-sm">
          Install MenuPetal to open your dashboard from your phone’s home screen
          or computer. Installation is optional. You can keep using your browser.
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        aria-describedby={explain ? "install-description" : undefined}
        onClick={install}
      >
        <Download size={18} aria-hidden />
        Install MenuPetal
      </Button>
      {help && (
        <Dialog title="Install MenuPetal" close={() => show(false)}>
          <p>Open your dashboard from your home screen.</p>
          <p>
            <strong>iPhone or iPad</strong>
            <br />
            Open this page in Safari. Tap Share → Add to Home Screen. Turn on
            Open as Web App if shown, then tap Add.
          </p>
          <p>
            <strong>Android</strong>
            <br />
            Open the browser menu and choose Add to Home screen or Install app.
          </p>
          <p>
            <strong>Computer</strong>
            <br />
            Look for the install icon in the address bar or the browser menu.
          </p>
          <p className="text-sm">
            If installation is unavailable, bookmark this page. You need an
            internet connection to manage menus and subscriptions.
          </p>
        </Dialog>
      )}
    </>
  );
}
