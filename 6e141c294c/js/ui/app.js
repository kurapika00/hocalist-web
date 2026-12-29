// The counterpart of ui/HocaListApp.kt: two tabs, with sheets for rating, reporting and settings on top.
import { voteKey } from "../data/models.js";
import { createTexts, languageToShow } from "../i18n.js";
import { createBackGuard } from "./back.js";
import { h, render } from "./dom.js";
import { homeScreen } from "./home.js";
import { icon } from "./icons.js";
import { createPull } from "./pull.js";
import { rankingScreen } from "./ranking.js";
import { deleteDialog, draftFor, isUntouched, ratingSheet } from "./rating.js";
import { aboutDialog, settingsSheet } from "./settings.js";
import { suggestionFor, suggestionSheet } from "./suggestion.js";

const TABS = [
  { id: "PROFESSORS", label: "tab_professors", image: "list" },
  { id: "RANKING", label: "tab_ranking", image: "star" },
];

const MESSAGE_MS = 4000;
const LONG_MESSAGE_MS = 10_000;

/** `createState` gets `onChange` and `onMessage` and returns the AppState. */
export function startApp({ root, strings, storage, createState }) {
  let texts = null;
  let language = storage.get("language") ?? "system";
  let tab = "PROFESSORS";
  let expandedCourses = new Set();
  let ratingForm = null;
  let isDeleting = false;
  let suggestionForm = null;
  let isSettingsOpen = false;
  let isAboutOpen = false;
  let copiedIn = null;
  let message = null;
  let messageTimer = 0;
  // Only defined by iPhones and iPads, where it says whether the site was opened from the home screen.
  let canInstall = navigator.standalone === false && storage.get("install") !== "closed";

  const screens = { PROFESSORS: document.createElement("main"), RANKING: document.createElement("main") };
  const above = document.createElement("div");
  /** Where each tab was scrolled to, and in which list. */
  const places = { PROFESSORS: { list: null, top: 0 }, RANKING: { list: null, top: 0 } };
  let shownTab = null;

  let isDrawing = false;
  /** Once for all changes that are made at the same time. */
  function drawSoon() {
    if (isDrawing) return;
    isDrawing = true;
    queueMicrotask(() => {
      isDrawing = false;
      draw();
    });
  }

  const state = createState({
    onChange: drawSoon,
    onMessage(name) {
      message = name;
      clearTimeout(messageTimer);
      // Comes unasked and is longer than the others.
      messageTimer = setTimeout(change(() => { message = null; }), name === "votes_lost" ? LONG_MESSAGE_MS : MESSAGE_MS);
      drawSoon();
    },
  });

  const pull = navigator.standalone ? createPull({ onRefresh: () => state.pullToRefresh() }) : null;

  /** Returns a handler that changes something here and shows it. */
  const change = (run) => (...values) => {
    run(...values);
    drawSoon();
  };

  const selectTab = change((selected) => {
    if (selected === tab) return;
    places[tab].top = scrollY;
    state.showFirstPages();
    tab = selected;
  });

  const closeSettings = change(() => { isSettingsOpen = false; copiedIn = null; });
  const closeDelete = change(() => { isDeleting = false; });
  const closeAbout = change(() => { isAboutOpen = false; copiedIn = null; });

  const countOpen = () =>
    [isAboutOpen, isSettingsOpen, state.suggestionSheet, isDeleting, state.ratingSheet, tab !== "PROFESSORS"].filter(Boolean).length;

  const keepBackInApp = createBackGuard(countOpen, () => {
    if (isAboutOpen) closeAbout();
    else if (isSettingsOpen) closeSettings();
    else if (state.suggestionSheet) state.closeSuggestion();
    else if (isDeleting) closeDelete();
    else if (state.ratingSheet) state.closeRating();
    else selectTab("PROFESSORS");
  });

  function draw() {
    const shownLanguage = languageToShow(language, navigator.languages);
    if (texts?.language !== shownLanguage) {
      texts = createTexts(strings, shownLanguage);
      document.documentElement.lang = shownLanguage;
    }
    for (const { id } of TABS) screens[id].hidden = id !== tab;
    render(screens[tab], tab === "RANKING" ? rankingScreen(texts, state) : homeScreen(texts, state, {
      expanded: expandedCourses,
      onToggleCourse: change((code) => { if (!expandedCourses.delete(code)) expandedCourses.add(code); }),
      onSettings: change(() => { isSettingsOpen = true; }),
      onCloseInstall: canInstall ? change(() => { canInstall = false; storage.set("install", "closed"); }) : null,
    }));
    pull?.show(state.isRefreshing, texts.t("votes_loading"));
    render(above, [
      bar(),
      h("div", { role: "status" }, message && h("p", { class: "message body-medium" }, texts.t(message))),
      rating(),
      suggestion(),
      isSettingsOpen && settingsSheet(texts, {
        language,
        onLanguage: change((choice) => { language = choice; storage.set("language", choice); }),
        onAbout: change(() => { isAboutOpen = true; }),
        contact: contact("settings"),
        onClose: closeSettings,
      }),
      isAboutOpen && aboutDialog(texts, { contact: contact("about"), onClose: closeAbout }),
    ]);
    for (const it of above.querySelectorAll("dialog:not([open])")) it.showModal();
    scroll();
    keepBackInApp();
  }

  const contact = (place) => ({ isCopied: copiedIn === place, onCopied: change(() => { copiedIn = place; }) });

  const bar = () => h("nav", { class: "bar" }, TABS.map(({ id, label, image }) =>
    h("button", { class: "label-medium", type: "button", "aria-current": id === tab ? "page" : null, onclick: () => selectTab(id) },
      icon(image), texts.t(label))));

  function rating() {
    const sheet = state.ratingSheet;
    if (!sheet) {
      ratingForm = null;
      isDeleting = false;
      return null;
    }
    const { id } = sheet.professor;
    const { myVotes } = state.home;
    const start = (courseCode) => ({ courseCode, draft: draftFor(myVotes.get(voteKey(id, courseCode))) });
    ratingForm ??= start(sheet.initialCourseCode);
    // The votes can arrive after the sheet was opened. What has been picked by then stays.
    if (isUntouched(ratingForm.draft)) ratingForm = start(ratingForm.courseCode);
    return [ratingSheet(texts, {
      sheet, myVotes, form: ratingForm, isSubmitting: state.isSubmitting,
      onCourse: change((courseCode) => { if (courseCode !== ratingForm.courseCode) ratingForm = start(courseCode); }),
      onDraft: change((picked) => { ratingForm = { ...ratingForm, draft: { ...ratingForm.draft, ...picked } }; }),
      onSubmit() {
        // Asks the browser to keep the user ID when it runs out of space. Safari decides that by itself.
        navigator.storage?.persist?.().catch(() => {});
        state.submitVote(id, ratingForm.courseCode, ratingForm.draft);
      },
      onDelete: change(() => { isDeleting = true; }),
      onClose: () => state.closeRating(),
    }), isDeleting && deleteDialog(texts, {
      onDelete() {
        closeDelete();
        state.deleteVote(id, ratingForm.courseCode);
      },
      onClose: closeDelete,
    })];
  }

  function suggestion() {
    const sheet = state.suggestionSheet;
    if (!sheet) {
      suggestionForm = null;
      return null;
    }
    suggestionForm ??= suggestionFor(sheet);
    return suggestionSheet(texts, {
      sheet, form: suggestionForm,
      onForm: change((written) => { suggestionForm = { ...suggestionForm, ...written }; }),
      onSubmit: () => state.submitSuggestion(suggestionForm),
      onClose: () => state.closeSuggestion(),
    });
  }

  /** Another page, course or ranking starts at the top. Coming back to a tab finds it where it was left. */
  function scroll() {
    const place = places[tab];
    const { mode, course, page } = tab === "RANKING" ? state.ranking : state.home;
    const list = JSON.stringify([mode, course?.code, page.index]);
    const isNew = place.list !== list;
    if (isNew) Object.assign(place, { list, top: 0 });
    if (isNew || shownTab !== tab) scrollTo(0, place.top);
    shownTab = tab;
  }

  root.replaceChildren(...Object.values(screens), ...(pull ? [pull.element] : []), above);
  addEventListener("languagechange", drawSoon);
  document.addEventListener("visibilitychange", () => document.hidden || state.refreshIfStale());
  // iPhones only show that a button is being pressed if the page listens to touches.
  document.addEventListener("touchstart", () => {}, { passive: true });
  state.start();
}
