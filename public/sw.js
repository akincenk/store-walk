// Precache the built app on install, then network first with the cache as fallback,
// for same-origin GET requests. The build (build/precache.ts) fills in PRECACHE and CACHE.
const PRECACHE = /* PRECACHE */ [];
const CACHE = "store-walk-dev";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
});

// An update waits until the page asks for it, so a walk in progress is never reloaded under the user.
self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        // ignoreVary: servers send "Vary: Origin", and module scripts carry an Origin header that the
        // precache requests did not, so a plain match misses them.
        const hit =
          (await caches.match(req, { ignoreVary: true })) ??
          (req.mode === "navigate" ? await caches.match("/") : undefined);
        return hit ?? Response.error();
      }),
  );
});
