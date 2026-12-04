// Only the generic offline message is available without a connection.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            "SpendWise is offline. Reconnect and refresh to access your account.",
            { headers: { "Content-Type": "text/plain; charset=utf-8" } },
          ),
      ),
    );
  }
});
