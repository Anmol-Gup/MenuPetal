// A failed navigation can show a retry page without storing any dashboard data.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.mode !== "navigate" ||
    url.origin !== self.location.origin ||
    !/^\/dashboard(\/|$)/.test(url.pathname)
  )
    return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Reconnect • MenuPetal</title>
    <body style="font:16px system-ui;color:#221f1c;background:#faf9f7;padding:10vh 6vw;text-align:center">
    <main>
    <strong style="color:#c2410c">MenuPetal</strong><h1>You're offline</h1>
    <p>Reconnect to load your dashboard and make changes.</p>
    <button style="background:#c2410c;color:white;font:inherit;padding:14px 24px;border:0;border-radius:12px" onclick="location.reload()">Try again</button></main></body></html>`,
          {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  );
});
