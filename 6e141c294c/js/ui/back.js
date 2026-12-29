/**
 * Lets the Back gesture close what is open instead of leaving the site, like on Android. For that, the
 * browser gets a step to go back to for everything that opens. It has to be added right after the tap,
 * because browsers skip steps that a page adds by itself.
 *
 * `countOpen` returns how many things lie on top of each other, and `close` closes the last one.
 * Returns a function to call after every change.
 */
export function createBackGuard(countOpen, close) {
  history.scrollRestoration = "manual"; // Every tab remembers its place by itself.
  const countSteps = () => history.state?.hocalist ?? 0;
  let isRemovingSteps = false;

  function sync() {
    if (isRemovingSteps) return; // Takes a moment and ends with a popstate event.
    while (countSteps() < countOpen()) history.pushState({ hocalist: countSteps() + 1 }, "");
    const surplus = countSteps() - countOpen();
    if (surplus > 0) {
      isRemovingSteps = true;
      history.go(-surplus);
    }
  }

  addEventListener("popstate", () => {
    if (!isRemovingSteps) for (let open = countOpen(); open > countSteps(); open--) close();
    isRemovingSteps = false;
    sync();
  });
  return sync;
}
