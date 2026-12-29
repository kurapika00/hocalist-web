/** The site shares its storage with everything else on the same domain. */
const PREFIX = "hocalist.";

/**
 * Keeps texts in `area`, the localStorage of the browser. Without it, or while it is full or blocked,
 * they last until the page is closed.
 */
export function createStorage(area) {
  const unsaved = new Map();
  return {
    get(key) {
      if (unsaved.has(key)) return unsaved.get(key);
      try {
        return area.getItem(PREFIX + key);
      } catch {
        return null;
      }
    },
    /** Returns false if the value is lost when the page is closed. */
    set(key, value) {
      try {
        area.setItem(PREFIX + key, value);
        unsaved.delete(key);
        return true;
      } catch {
        unsaved.set(key, value);
        return false;
      }
    },
  };
}
