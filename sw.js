// Lets the site open without a connection, like the Android app does.

const PREFIX = "hocalist-"; // The domain is shared with other sites, which have caches of their own.
const CACHE = PREFIX + "6e141c294c";
const FILES = [
  "./",
  "6e141c294c/js/app-state.js",
  "6e141c294c/js/config.js",
  "6e141c294c/js/data/aggregation.js",
  "6e141c294c/js/data/catalog.js",
  "6e141c294c/js/data/http.js",
  "6e141c294c/js/data/models.js",
  "6e141c294c/js/data/paging.js",
  "6e141c294c/js/data/professors.js",
  "6e141c294c/js/data/ranking.js",
  "6e141c294c/js/data/search.js",
  "6e141c294c/js/data/storage.js",
  "6e141c294c/js/data/supabase.js",
  "6e141c294c/js/i18n.js",
  "6e141c294c/js/main.js",
  "6e141c294c/js/strings.js",
  "6e141c294c/js/ui/app.js",
  "6e141c294c/js/ui/back.js",
  "6e141c294c/js/ui/catalog-texts.js",
  "6e141c294c/js/ui/components.js",
  "6e141c294c/js/ui/contact.js",
  "6e141c294c/js/ui/dom.js",
  "6e141c294c/js/ui/home.js",
  "6e141c294c/js/ui/icons.js",
  "6e141c294c/js/ui/pull.js",
  "6e141c294c/js/ui/ranking.js",
  "6e141c294c/js/ui/rating.js",
  "6e141c294c/js/ui/settings.js",
  "6e141c294c/js/ui/suggestion.js",
  "6e141c294c/professors.json",
  "6e141c294c/style.css"
];

/** How long to wait for the page before showing the saved one, when the connection is bad. */
const PAGE_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((it) => new Request(it, { cache: "no-cache" })))));
});

self.addEventListener("activate", (event) => {
  const isOld = (name) => name.startsWith(PREFIX) && name !== CACHE;
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter(isOld).map((it) => caches.delete(it))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { method, mode, url } = event.request;
  if (method !== "GET" || new URL(url).origin !== self.location.origin) return;
  if (mode === "navigate") event.respondWith(page(event.request));
  else if (url.includes("/6e141c294c/")) event.respondWith(saved(url).then((it) => it ?? fetch(event.request)));
});

const saved = async (url) => (await caches.open(CACHE)).match(url);

/** The newest page if there is a connection. The saved one belongs to the other saved files, so it is never replaced here. */
async function page(request) {
  const newest = fetch(new Request(request, { cache: "no-cache" }));
  const tooLate = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), PAGE_TIMEOUT_MS));
  try {
    const response = await Promise.race([newest, tooLate]);
    // Also "not found", so that the site is gone everywhere if it is ever removed. Other errors pass.
    if (response.status < 400 || response.status === 404 || response.status === 410) return response;
  } catch {
    // Offline, or the connection is too bad to wait for it.
  }
  return (await saved("./")) ?? newest;
}
