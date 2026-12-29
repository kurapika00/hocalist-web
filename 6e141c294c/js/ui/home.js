// The counterpart of ui/home/HomeScreen.kt.
import { topTags } from "../data/aggregation.js";
import { SORT_OPTIONS, sortedDepartments } from "../data/catalog.js";
import { tagById, voteKey } from "../data/models.js";
import { departmentText, professorNameText } from "./catalog-texts.js";
import {
  button, chip, column, flow, iconButton, pageControls, pill, progressBar, searchField, segmentedToggle, stateMessage, votesErrorRow,
} from "./components.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";

const VIEW_MODES = [
  { id: "BY_PROFESSOR", label: "view_by_professor" },
  { id: "BY_COURSE", label: "view_by_course" },
];

/** `expanded` has the codes of the courses that are open. `onCloseInstall` is null while there is nothing to install. */
export function homeScreen(texts, state, { expanded, onToggleCourse, onSettings, onCloseInstall }) {
  const { t } = texts;
  const { home } = state;
  const { filters } = home;
  const byProfessor = filters.viewMode === "BY_PROFESSOR";
  const isEmpty = !home.isLoading && !home.loadFailed && (byProfessor ? home.professorItems : home.courseGroups).length === 0;
  return [
    h("header", { class: "row" },
      // The badge moves below the name when they don't fit side by side.
      h("div", { class: "title" },
        h("h1", { class: "headline-small bold" }, t("app_name")),
        pill(t("privacy_badge"), { icon: "lock", kind: "tertiary" })),
      iconButton("settings", t("settings"), onSettings)),
    h("p", { class: "body-small muted" }, t("unofficial_note")),
    onCloseInstall && installCard(texts, onCloseInstall),
    searchField({ query: state.query, hint: t("search_hint"), clear: t("clear_search"), onQuery: (it) => state.setQuery(it) }),
    segmentedToggle(VIEW_MODES.map(({ id, label }) => ({ id, label: t(label) })), filters.viewMode, (it) => state.setViewMode(it)),
    h("div", { class: "chips scrolling" },
      chip(t("graduate_chip"), { selected: filters.showGraduate, onClick: () => state.setShowGraduate(!filters.showGraduate) }),
      chip(t("all_departments"), { selected: filters.department === null, onClick: () => state.setDepartment(null) }),
      sortedDepartments(home.departments, (it) => departmentText(texts, it)).map((it) =>
        chip(departmentText(texts, it), { selected: filters.department === it, onClick: () => state.setDepartment(it) }))),
    byProfessor && !isEmpty && sortMenu(texts, filters.sort, (it) => state.setSort(it)),
    (home.isLoading || home.votesLoading) && progressBar(t("votes_loading")),
    home.votesError && votesErrorRow(t(home.votesError), t("retry"), () => state.refreshVotes()),
    home.loadFailed && stateMessage(t("load_failed"), t("retry"), () => state.loadCatalog()),
    isEmpty && stateMessage(t("no_results"), t("clear_filters"), () => state.clearFilters()),
    home.professorItems.map((item) => {
      const { professor, matched } = item.visible;
      // Starts on the course that was searched for, so the vote doesn't end up on another one.
      return professorCard(texts, item, home.votesKnown, () => state.openRating(professor.id, matched[0].code));
    }),
    home.courseGroups.map((group) => courseCard(texts, group, {
      expanded: expanded.has(group.code),
      myVotes: home.myVotes,
      votesKnown: home.votesKnown,
      onToggle: () => onToggleCourse(group.code),
      onRate: (professorId) => state.openRating(professorId, group.code),
    })),
    pageControls(texts, home.page, (it) => state.setPage(it)),
    state.canSuggest && !home.isLoading && !home.loadFailed && h("div", { class: "suggest" },
      h("p", { class: "body-medium muted" }, t("suggest_question")),
      button(t("suggest"), () => state.openSuggestion(), { kind: "text" })),
  ];
}

/** Only for the web: Safari deletes the user ID, and with it the way to one's votes, unless the site is on the home screen. */
const installCard = ({ t }, onClose) =>
  h("section", { class: "card", "aria-label": t("install_title") },
    h("div", { class: "row top" },
      icon("share", { className: "primary-text" }),
      h("div", { class: "grow" }, column(8,
        h("strong", { class: "title-small semibold" }, t("install_title")),
        h("span", { class: "body-medium" }, t("install_steps")),
        h("span", { class: "body-medium muted" }, t("install_reason"))))),
    h("div", { class: "end" }, button(t("close"), onClose, { kind: "text" })));

/** The phone's own menu, which lies invisible on top of the label. */
function sortMenu({ t }, sort, onSort) {
  const label = t("sort_label", t(SORT_OPTIONS.find((it) => it.id === sort).label));
  return h("div", { class: "sort label-large" },
    label, icon("arrowDown"),
    h("select", { "aria-label": label, value: sort, onchange: (event) => onSort(event.target.value) },
      SORT_OPTIONS.map((it) => h("option", { value: it.id }, t(it.label)))));
}

function professorCard(texts, { visible, summary, ratedCourseCodes }, votesKnown, onRate) {
  const { t } = texts;
  const { professor, courses } = visible;
  return h("button", { key: professor.id, class: "card", type: "button", onclick: onRate },
    h("span", { class: "row top" },
      h("span", { class: "grow" }, column(2,
        h("span", { class: "title-medium semibold" }, professorNameText(texts, professor.name)),
        h("span", { class: "body-medium muted" }, departmentText(texts, professor.department)))),
      ratedCourseCodes.size > 0 && ratedBadge(texts)),
    flow([...new Set(courses.map((it) => it.code))].map((it) => pill(it))),
    summary.voteCount > 0 ? summaryBlock(texts, summary) : votesKnown && h("span", { class: "row" },
      pill(t("no_votes_yet")), " ",
      // Only a label: the card itself is the button.
      h("span", { class: "grow end label-large primary-text" }, t("be_first_to_vote"))));
}

export const ratedBadge = ({ t }) => pill(t("rated"), { icon: "check", kind: "tertiary" });

/** Retake %, vote count, three mini scores and the most voted tags. */
function summaryBlock({ t, plural, formatScore }, summary) {
  const tags = topTags(summary);
  return column(8,
    h("span", { class: "row gap-8" },
      h("span", { class: "title-small semibold" }, t("retake_percent", summary.retakePercent)), " ",
      h("span", { class: "body-small muted" }, plural("vote_count", summary.voteCount))),
    flow(
      pill(t("mini_clarity", formatScore(summary.clarity)), { kind: "primary" }),
      pill(t("mini_grading", formatScore(summary.gradingEase)), { kind: "primary" }),
      pill(t("mini_workload", formatScore(summary.workloadEase)), { kind: "primary" })),
    tags.length > 0 && flow(tags.map((it) => pill(t(tagById(it).label)))));
}

function courseCard(texts, { code, name, entries }, { expanded, myVotes, votesKnown, onToggle, onRate }) {
  const { t } = texts;
  return h("div", { key: code, class: "card" },
    h("button", { class: "row", type: "button", "aria-expanded": expanded, onclick: onToggle },
      h("span", { class: "grow" }, column(2,
        h("span", { class: "title-medium semibold" }, code),
        h("span", { class: "body-medium muted" }, name))),
      entries.length > 1 && pill(t("instructors_count", entries.length), { kind: "primary" }),
      icon(expanded ? "arrowUp" : "arrowDown")),
    expanded && entries.map(({ professor, summary }) => h("div", { key: professor.id, class: "entry" },
      h("div", { class: "row gap-8" },
        h("h2", { class: "grow title-small semibold" }, professorNameText(texts, professor.name)),
        myVotes.has(voteKey(professor.id, code)) && ratedBadge(texts)),
      summary.voteCount > 0 ? summaryBlock(texts, summary) : votesKnown && h("div", null, pill(t("no_votes_yet"))),
      button(t("rate"), () => onRate(professor.id), { kind: "text" }))));
}
