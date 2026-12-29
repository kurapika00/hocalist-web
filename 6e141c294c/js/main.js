import { AppState } from "./app-state.js";
import { config } from "./config.js";
import { createHttp } from "./data/http.js";
import { ProfessorSource } from "./data/professors.js";
import { createStorage } from "./data/storage.js";
import { createLock, SupabaseAuth, SupabaseRatings, SupabaseSuggestions } from "./data/supabase.js";
import { strings } from "./strings.js";
import { startApp } from "./ui/app.js";

// Then the page keeps asking for an update of the phone, see index.html.
if (typeof HTMLDialogElement === "undefined") throw new Error("This browser is too old");

/** Throws in browsers that are set to block it. */
function localStorageOrNull() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function bundledCatalog() {
  const response = await fetch(new URL("../professors.json", import.meta.url));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

const storage = createStorage(localStorageOrNull());
const send = createHttp();
const auth = new SupabaseAuth({ config, send, storage, exclusively: createLock(navigator.locks) });
const professors = new ProfessorSource({
  bundled: bundledCatalog,
  storage,
  // Not for long, because there is a list to show without it.
  send: createHttp({ timeoutMs: 5000, cache: "default" }),
  url: `${config.url}/storage/v1/object/public/catalog/professors.json`,
  onDownloadFailed: (error) => console.warn("Downloading the list failed:", error),
});

startApp({
  root: document.getElementById("app"),
  strings,
  storage,
  createState: (callbacks) => new AppState({
    professors,
    ratings: new SupabaseRatings({ config, send, auth, storage }),
    suggestions: new SupabaseSuggestions({ config, send }),
    ...callbacks,
  }),
});

navigator.serviceWorker?.register("sw.js").catch((error) => console.warn("Opening without a connection won't work:", error));
