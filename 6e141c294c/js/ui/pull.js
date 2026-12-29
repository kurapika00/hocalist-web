// Pulling the list down loads the votes again, like in the Android app.
import { h, render } from "./dom.js";
import { icon } from "./icons.js";

/** How far the finger has to move down, in pixels, and from where on it is clear that it does. */
const DISTANCE = 120;
const DIRECTION_DISTANCE = 8;

/**
 * Returns the indicator, as `element`, and `show`, which draws it. `isRefreshing` keeps it on the screen.
 *
 * Only for a site that was opened from the home screen of an iPhone. Browsers have this gesture
 * themselves and reload the page, which loads the votes too.
 */
export function createPull({ onRefresh }) {
  const element = document.createElement("div");
  element.className = "pull";
  let start = null;
  let pulled = 0; // 1 is far enough.

  /** Without drawing the whole screen again, because the finger moves all the time. */
  function follow(distance) {
    pulled = Math.min(Math.max(distance / DISTANCE, 0), 1);
    element.style.setProperty("--pulled", pulled);
    element.classList.toggle("pulling", start !== null);
  }

  function release() {
    start = null;
    follow(0);
  }

  addEventListener("touchstart", ({ touches, target }) => {
    const [{ clientX, clientY }] = touches;
    if (touches.length > 1 || scrollY > 0 || target.closest("dialog, .bar")) release();
    else start = { x: clientX, y: clientY, isDown: false };
  }, { passive: true });

  addEventListener("touchmove", ({ touches: [{ clientX, clientY }] }) => {
    if (!start) return;
    const down = clientY - start.y;
    const sideways = Math.abs(clientX - start.x);
    if (!start.isDown && Math.max(Math.abs(down), sideways) < DIRECTION_DISTANCE) return;
    // Only the beginning decides, so that moving the chips sideways stays that.
    start.isDown ||= down > sideways;
    if (start.isDown && scrollY <= 0) follow(down);
    else release();
  }, { passive: true });

  addEventListener("touchend", () => {
    const isFarEnough = pulled === 1;
    release();
    if (isFarEnough) onRefresh();
  });
  addEventListener("touchcancel", release);

  return {
    element,
    show(isRefreshing, label) {
      element.classList.toggle("refreshing", isRefreshing);
      render(element, [h("div", isRefreshing ? { role: "progressbar", "aria-label": label } : { "aria-hidden": true }, icon("refresh"))]);
    },
  };
}
