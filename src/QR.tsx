import { useState, useEffect } from "react";
import { Copy, Download, RefreshCw } from "lucide-react";
import { Button } from "./shared";
import { permanentUrl, type Restaurant, message } from "./data";
import { generate } from "./generate";
async function poster(name: string, png: string, file: string) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ format: "a4", orientation: "portrait" });
  const canvas = document.createElement("canvas");
  canvas.width = 2100;
  canvas.height = 400;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 2100, 400);
  ctx.fillStyle = "black";
  ctx.textAlign = "center";
  ctx.font = 'bold 124px "DM Sans Variable", sans-serif';
  const lines =
    name.length > 32
      ? [
          name.slice(0, Math.ceil(name.length / 2)),
          name.slice(Math.ceil(name.length / 2)),
        ]
      : [name];
  lines.forEach((line, i) =>
    ctx.fillText(line, 1050, lines.length === 1 ? 240 : 155 + 155 * i, 2050),
  );
  pdf.addImage(canvas, "PNG", 15, 24, 180, 34);
  pdf
    .setFont("helvetica", "bold")
    .setFontSize(23)
    .text("SCAN TO VIEW OUR MENU", 105, 80, { align: "center" });
  pdf.addImage(png, "PNG", 30, 88, 150, 150);
  pdf
    .setFont("helvetica", "normal")
    .setFontSize(15)
    .text("Open your phone camera and scan this QR code.", 105, 253, {
      align: "center",
    });
  pdf.setProperties({ title: "Scan to View Menu" });
  pdf.save(file + ".pdf");
}
export function Preview({ url }: { url: string }) {
  const [src, set] = useState("");
  useEffect(() => {
    if (url)
      generate(url)
        .then(set)
        .catch(() => set(""));
  }, [url]);
  return src ? <img src={src} alt="Scan to open the sample menu" /> : null;
}
export default function QR({ r }: { r: Restaurant }) {
  const url = permanentUrl(r.id),
    file = r.slug + "-qr";
  const [size, resize] = useState(1600),
    [version, retry] = useState(0),
    [generationFailed, setGenerationFailed] = useState(false),
    [png, set] = useState(""),
    [note, say] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let current = true;
    set("");
    setGenerationFailed(false);
    say("");
    if (url)
      generate(url, size)
        .then((x) => {
          if (current) set(x);
        })
        .catch(() => {
          if (current) setGenerationFailed(true);
        });
    return () => {
      current = false;
    };
  }, [url, size, version]);
  async function act(copy: boolean) {
    wait(true);
    try {
      if (copy) await navigator.clipboard.writeText(url);
      else await poster(r.name, png, file);
      say(copy ? "Menu link copied!" : "PDF download started.");
    } catch (e) {
      say(
        copy
          ? "Copy failed. Select and copy the menu link manually."
          : message(e),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="card max-w-2xl mx-auto text-center grid gap-4">
      <h2>{r.name}</h2>
      {!r.published && (
        <p className="notice">
          Unpublished. Customers cannot access this menu yet.
        </p>
      )}
      <p>
        Customers can scan this QR code using their phone camera to open your
        digital restaurant menu.
      </p>
      {url ? (
        <>
          {url.startsWith("http:") && (
            <p className="notice">
              Local test only. Set your permanent HTTPS domain before printing.
            </p>
          )}
          {png ? (
            <img
              className="mx-auto w-full max-w-80"
              src={png}
              alt={"Menu QR for " + r.name}
            />
          ) : generationFailed ? (
            <div>
              <p role="alert">Couldn’t generate the QR code.</p>
              <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
                <RefreshCw aria-hidden />
                Retry
              </Button>
            </div>
          ) : (
            <span role="status">Generating QR…</span>
          )}
          <a className="underline select-all" href={url}>
            {url}
          </a>
          <Button variant="outline" disabled={busy} onClick={() => act(true)}>
            <Copy />
            Copy Link
          </Button>
          <label>
            QR resolution
            <select value={size} onChange={(e) => resize(+e.target.value)}>
              {["Small", "Medium", "Large"].map((s, i) => (
                <option key={s} value={[1024, 1600, 2400][i]}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <div className="grid sm:grid-cols-2 gap-2">
            {png && (
              <Button asChild>
                <a
                  download={file + ".png"}
                  href={png}
                  onClick={() => say("PNG download started.")}
                >
                  <Download />
                  Download PNG
                </a>
              </Button>
            )}
            <Button disabled={!png || busy} onClick={() => act(false)}>
              <Download />
              Download PDF
            </Button>
          </div>
          <p role="status">{note}</p>
        </>
      ) : (
        <p className="notice">
          Set VITE_PUBLIC_ORIGIN to your permanent HTTPS domain to enable QR
          downloads.
        </p>
      )}
      <small>
        This permanent link uses your restaurant ID. You can change your menu
        slug without reprinting this QR code.
      </small>
    </section>
  );
}
