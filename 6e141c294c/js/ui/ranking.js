// The counterpart of ui/ranking/RankingScreen.kt.
import { MIN_VOTES_FOR_RANKING, hasFewVotes, votesNeeded } from "../data/ranking.js";
import { departmentText, professorNameText } from "./catalog-texts.js";
import { button, chip, column, pageControls, pill, progressBar, searchField, segmentedToggle, stateMessage, votesErrorRow } from "./components.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";

const MODES = [
  { id: "OVERALL", label: "ranking_overall" },
  { id: "BY_COURSE", label: "ranking_by_course" },
];

/** The first places get a stronger badge. */
const PODIUM_SIZE = 3;

export function rankingScreen(texts, state) {
  const { t, plural } = texts;
  const ranking = state.ranking;
  return [
    h("header", { class: "column gap-4" },
      h("h1", { class: "headline-small bold" }, t("tab_ranking")),
      h("p", { class: "body-small muted" }, plural("ranking_explanation", MIN_VOTES_FOR_RANKING))),
    segmentedToggle(MODES.map(({ id, label }) => ({ id, label: t(label) })), ranking.mode, (it) => state.setRankingMode(it)),
    h("div", { class: "chips" },
      chip(t("graduate_chip"), { selected: ranking.showGraduate, onClick: () => state.setShowGraduate(!ranking.showGraduate) })),
    (ranking.isLoading || ranking.votesLoading) && progressBar(t("votes_loading")),
    ranking.votesError && votesErrorRow(t(ranking.votesError), t("retry"), () => state.refreshVotes()),
    ranking.loadFailed && stateMessage(t("load_failed"), t("retry"), () => state.loadCatalog()),
    !ranking.isLoading && !ranking.loadFailed
      && (ranking.mode === "BY_COURSE" && !ranking.course ? courseChoice(texts, state, ranking) : places(texts, state, ranking)),
    pageControls(texts, ranking.page, (it) => state.setRankingPage(it)),
  ];
}

function courseChoice({ t }, state, { courseChoices }) {
  return h("div", { class: "column gap-12" },
    h("div", { class: "column gap-8" },
      h("h2", { class: "title-small" }, t("ranking_choose_course")),
      searchField({
        query: state.rankingCourseQuery, hint: t("ranking_course_hint"), clear: t("clear_search"),
        onQuery: (it) => state.setRankingCourseQuery(it),
      })),
    courseChoices.length === 0 && stateMessage(t("no_results"), t("clear_search"), () => state.setRankingCourseQuery("")),
    courseChoices.map((it) =>
      h("button", { key: it.code, class: "card small", type: "button", onclick: () => state.selectRankingCourse(it.code) }, courseLabel(it))));
}

const courseLabel = ({ code, name }) => column(2,
  h("span", { class: "title-medium semibold" }, code),
  h("span", { class: "body-medium muted" }, name));

function places(texts, state, { course, ranking, votesLoading, votesError }) {
  const { t, plural } = texts;
  const { ranked, unranked, rankedBefore } = ranking;
  const open = ({ professor }) => state.openRating(professor.id, course?.code);
  return h("div", { class: "column gap-12" },
    course && h("div", { class: "row" },
      h("div", { class: "grow" }, courseLabel(course)),
      button(t("ranking_change_course"), () => state.selectRankingCourse(null), { kind: "text" })),
    // Without the votes there is no telling whether anyone has enough of them.
    ranked.length === 0 && rankedBefore === 0 && !votesLoading && !votesError
      && h("p", { class: "state title-medium muted" }, course
        ? plural("ranking_empty_course", MIN_VOTES_FOR_RANKING, course.code, MIN_VOTES_FOR_RANKING)
        : plural("ranking_empty", MIN_VOTES_FOR_RANKING)),
    ranked.map((it, i) => rankedCard(texts, rankedBefore + i + 1, it, () => open(it))),
    unranked.length > 0 && h("h2", { class: "title-small muted" }, t("ranking_unranked")),
    unranked.map((it) => unrankedCard(texts, it, () => open(it))));
}

const rankedCard = (texts, position, entry, onclick) =>
  h("button", { key: entry.professor.id, class: "card", type: "button", onclick },
    h("span", { class: "row" },
      h("span", { class: `place ${position <= PODIUM_SIZE ? "podium" : ""} title-small bold` }, texts.t("ranking_position", position)), " ",
      h("span", { class: "grow" }, column(2,
        h("span", { class: "title-medium semibold" }, professorNameText(texts, entry.professor.name)),
        h("span", { class: "body-medium muted" }, departmentText(texts, entry.professor.department)),
        h("span", { class: "label-large" }, texts.t("retake_percent", entry.summary.retakePercent)))),
      score(texts, entry, true)));

/** Quieter than a ranked card, and says what is missing instead of giving a place. */
const unrankedCard = (texts, entry, onclick) =>
  h("button", { key: entry.professor.id, class: "card quiet", type: "button", onclick },
    h("span", { class: "row" },
      h("span", { class: "grow" }, column(2,
        h("span", { class: "title-small" }, professorNameText(texts, entry.professor.name)),
        h("span", { class: "body-small" }, departmentText(texts, entry.professor.department)),
        h("span", { class: "label-medium primary-text" }, texts.plural("ranking_votes_needed", votesNeeded(entry))))),
      score(texts, entry, false)));

const score = ({ t, plural, formatScore }, entry, isRanked) =>
  h("span", { class: "score" },
    h("span", { class: "row" },
      icon("star", { label: t("ranking_average"), className: isRanked ? "star on" : "star" }), " ",
      h("span", { class: isRanked ? "title-large bold" : "title-medium" }, formatScore(entry.average))), " ",
    h("span", { class: "row" },
      h("span", { class: "body-small muted" }, plural("ranking_vote_count", entry.summary.voteCount)),
      // Without a place, the card already says how many votes are missing.
      isRanked && hasFewVotes(entry) && [" ", pill(t("ranking_few_votes"), { kind: "quiet" })]));
