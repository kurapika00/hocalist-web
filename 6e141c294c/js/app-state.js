// The counterpart of ui/ProfessorViewModel.kt: everything the screens show, and what can be done there.
import { groupBy, professorSummary } from "./data/aggregation.js";
import { departmentChips, filterBy, groupByCourse, sortedFor, visibleFor } from "./data/catalog.js";
import { createVote, voteKey } from "./data/models.js";
import { itemsOn, pageOf, rankingOn } from "./data/paging.js";
import { rankProfessors } from "./data/ranking.js";

const NO_RANKING = { ranked: [], unranked: [], rankedBefore: 0 };

/** Remembers the last result for as long as the arguments stay the same objects. */
function remember(compute) {
  let last = null;
  let result;
  return (...args) => {
    if (!last || args.some((it, i) => it !== last[i])) {
      result = compute(...args);
      last = args;
    }
    return result;
  };
}

/** The name of the text that explains why something wasn't sent or deleted; loading has its own. */
const writeErrorMessage = (error) =>
  ({ OFFLINE: "error_offline", AUTH: "error_auth", SERVER: "error_server" })[error.kind] ?? "vote_failed";

const STALE_AFTER_MS = 5 * 60_000;

export class AppState {
  #professors;
  #ratings;
  #suggestions;
  #onChange;
  #onMessage;
  #onFailure;
  #now;

  #catalog = null;
  #loadFailed = false;
  /** `known` is false until the votes have arrived once. Without them, nobody can say who has none. */
  #votesStatus = { loading: true, error: null, known: false };

  /** One download at a time, or the older of two answers could be the one that stays. */
  #isFetching = false;

  /** When the votes last arrived. */
  #votesArrivedAt = -Infinity;

  /** True while the votes are fetched again because the list was pulled down. */
  isRefreshing = false;

  #filters = { department: null, showGraduate: false, viewMode: "BY_PROFESSOR", sort: "NAME", page: 0 };
  #rankingChoice = { mode: "OVERALL", courseCode: null, page: 0 };

  query = "";
  rankingCourseQuery = "";

  /** { professor, courses, initialCourseCode, error }, or null while no professor is being rated. */
  ratingSheet = null;
  isSubmitting = false;

  /** What the report form starts with, and how sending it is going, or null while it is closed. */
  suggestionSheet = null;

  /**
   * `suggestions` is null if there is nowhere to send reports to. `onMessage` gets the names of texts
   * to show once. `onFailure` gets what went wrong, for the console.
   */
  constructor({ professors, ratings, suggestions, onChange, onMessage, onFailure = console.warn, now = Date.now }) {
    this.#professors = professors;
    this.#ratings = ratings;
    this.#suggestions = suggestions;
    this.#onChange = onChange;
    this.#onMessage = onMessage;
    this.#onFailure = onFailure;
    this.#now = now;
  }

  start() {
    return Promise.all([this.loadCatalog(), this.refreshVotes()]);
  }

  /** Fetches the votes (also signs in anonymously on the first visit); failures are shown, never thrown. */
  refreshVotes() {
    this.#votesStatus = { ...this.#votesStatus, loading: true, error: null };
    this.#onChange();
    return this.#startFetching();
  }

  /**
   * Like refreshVotes, but everything stays as it is until the answer is here, because the gesture has an
   * indicator of its own. Does nothing while the votes are being fetched anyway.
   */
  async pullToRefresh() {
    if (this.#votesStatus.loading || this.isRefreshing) return;
    this.isRefreshing = true;
    this.#onChange();
    await this.#startFetching();
  }

  /** For coming back to the site: others may have voted since, but nobody asked, so nothing moves meanwhile. */
  refreshIfStale() {
    const isFresh = this.#now() - this.#votesArrivedAt < STALE_AFTER_MS;
    if (!isFresh || this.#votesStatus.error) this.#startFetching();
  }

  async #startFetching() {
    if (this.#isFetching) return;
    this.#isFetching = true;
    this.#votesStatus = await this.#fetchVotes();
    this.isRefreshing = false;
    this.#isFetching = false;
    this.#onChange();
  }

  async #fetchVotes() {
    try {
      await this.#ratings.refresh();
      this.#votesArrivedAt = this.#now();
      if (this.#ratings.takeLossNotice()) this.#onMessage("votes_lost");
      return { loading: false, error: null, known: true };
    } catch (failure) {
      this.#onFailure("Loading votes failed:", failure);
      return { ...this.#votesStatus, loading: false, error: "votes_load_failed" };
    }
  }

  /** Shows the list that is already here at once and replaces it if a newer one has been published. */
  async loadCatalog() {
    this.#loadFailed = false;
    this.#onChange();
    try {
      await this.#professors.load((catalog) => {
        this.#catalog = catalog;
        this.#onChange();
      });
    } catch (failure) {
      this.#onFailure("Loading the list failed:", failure);
      this.#loadFailed = true;
      this.#onChange();
    }
  }

  // Professors and courses

  /**
   * `professorItems` ({ visible, summary, ratedCourseCodes }) and `courseGroups` are only the part that
   * is on `page`. `votesError` is the name of a text. `votesKnown` is false until the votes have arrived once.
   */
  get home() {
    return this.#home(this.#catalog, this.#loadFailed, this.#votesStatus, this.#ratings.votes, this.#ratings.myVotes, this.query, this.#filters);
  }

  #home = remember((catalog, loadFailed, votesStatus, votes, mine, query, filters) => {
    const visible = visibleFor(catalog ?? [], filters.showGraduate);
    const departments = departmentChips(visible);
    const department = departments.includes(filters.department) ? filters.department : null;
    const matched = filterBy(visible, query, department);

    const byProfessor = filters.viewMode === "BY_PROFESSOR";
    const all = byProfessor ? professorItems(matched, votes, mine, filters.sort) : groupByCourse(matched, votes);
    const page = pageOf(all.length, filters.page);
    return {
      isLoading: !catalog && !loadFailed,
      loadFailed: !catalog && loadFailed,
      votesLoading: votesStatus.loading,
      votesError: votesStatus.error,
      votesKnown: votesStatus.known,
      filters: { ...filters, department },
      departments,
      professorItems: byProfessor ? itemsOn(all, page) : [],
      courseGroups: byProfessor ? [] : itemsOn(all, page),
      page,
      myVotes: new Map(mine.map((it) => [voteKey(it.professorId, it.courseCode), it])),
      hasActiveFilters: query.trim() !== "" || department !== null || filters.showGraduate,
    };
  });

  setQuery(query) {
    if (query === this.query) return;
    this.query = query;
    this.setPage(0);
  }

  setDepartment(department) {
    this.#changeFilters({ department });
  }

  setShowGraduate(showGraduate) {
    this.#changeFilters({ showGraduate });
  }

  setViewMode(viewMode) {
    this.#changeFilters({ viewMode });
  }

  setSort(sort) {
    this.#changeFilters({ sort });
  }

  clearFilters() {
    this.setQuery("");
    this.#changeFilters({ department: null, showGraduate: false });
  }

  /** Goes back to the first page if something changed, because the old page would show other people. */
  #changeFilters(changes) {
    const old = this.#filters;
    if (Object.entries(changes).every(([name, value]) => old[name] === value)) return;
    this.#filters = { ...old, ...changes, page: 0 };
    // The ranking lists graduate courses by the same switch.
    if (this.#filters.showGraduate !== old.showGraduate) this.#rankingChoice = { ...this.#rankingChoice, page: 0 };
    this.#onChange();
  }

  setPage(page) {
    this.#filters = { ...this.#filters, page };
    this.#onChange();
  }

  /** For switching between the tabs. */
  showFirstPages() {
    this.setPage(0);
    this.setRankingPage(0);
  }

  // Ranking

  /**
   * `mode` is "OVERALL" or "BY_COURSE". `course` is the one being ranked, null until one has been
   * chosen from `courseChoices`. These and `ranking` are only the part that is on `page`.
   */
  get ranking() {
    return this.#ranking(this.#catalog, this.#loadFailed, this.#votesStatus, this.#ratings.votes, this.#filters.showGraduate, this.#rankingChoice, this.rankingCourseQuery);
  }

  #ranking = remember((catalog, loadFailed, votesStatus, votes, showGraduate, { mode, courseCode, page: requested }, courseQuery) => {
    const visible = visibleFor(catalog ?? [], showGraduate);
    const shown = {
      isLoading: !catalog && !loadFailed,
      loadFailed: !catalog && loadFailed,
      votesLoading: votesStatus.loading,
      votesError: votesStatus.error,
      showGraduate, mode, course: null, courseChoices: [], ranking: NO_RANKING,
    };
    if (mode === "BY_COURSE") {
      // No longer found once graduate courses are hidden, which leads back to choosing a course.
      shown.course = visible.flatMap((it) => it.courses).find((it) => it.code === courseCode) ?? null;
      if (!shown.course) {
        const choices = groupBy(filterBy(visible, courseQuery, null).flatMap((it) => it.matched), (it) => it.code);
        const courses = [...choices.values()].map(([first]) => first).sort((a, b) => (a.code < b.code ? -1 : 1));
        const page = pageOf(courses.length, requested);
        return { ...shown, courseChoices: itemsOn(courses, page), page };
      }
    }
    const ranking = rankProfessors(visible, votes, shown.course?.code ?? null);
    const page = pageOf(ranking.ranked.length + ranking.unranked.length, requested);
    return { ...shown, ranking: rankingOn(ranking, page), page };
  });

  setRankingPage(page) {
    this.#rankingChoice = { ...this.#rankingChoice, page };
    this.#onChange();
  }

  setRankingMode(mode) {
    if (mode === this.#rankingChoice.mode) return;
    this.#rankingChoice = { ...this.#rankingChoice, mode, page: 0 };
    this.#onChange();
  }

  setRankingCourseQuery(query) {
    if (query === this.rankingCourseQuery) return;
    this.rankingCourseQuery = query;
    this.setRankingPage(0);
  }

  /** Null goes back to choosing a course. */
  selectRankingCourse(courseCode) {
    this.#rankingChoice = { ...this.#rankingChoice, courseCode, page: 0 };
    this.rankingCourseQuery = "";
    this.#onChange();
  }

  // Rating

  openRating(professorId, courseCode = null) {
    const professor = this.#catalog?.find((it) => it.id === professorId);
    const courses = professor?.courses.filter((it) => it.code === courseCode || !it.isGraduate || this.#filters.showGraduate) ?? [];
    if (courses.length === 0) return;
    const initial = courses.find((it) => it.code === courseCode) ?? courses[0];
    this.ratingSheet = { professor, courses, initialCourseCode: initial.code, error: null };
    this.#onChange();
  }

  closeRating() {
    this.ratingSheet = null;
    this.#onChange();
  }

  /** `draft` has what the student picked: { clarity, gradingEase, workloadEase, wouldRetake, tags }. */
  submitVote(professorId, courseCode, draft) {
    const sheet = this.ratingSheet;
    if (sheet?.professor.id !== professorId || !sheet.courses.some((it) => it.code === courseCode)) return;
    this.#write(courseCode, "vote_not_changed", async () => {
      const result = await this.#ratings.upsert(createVote({ professorId, courseCode, ...draft }));
      return result === "UPDATED" ? "vote_updated" : "vote_saved";
    });
  }

  deleteVote(professorId, courseCode) {
    this.#write(courseCode, "vote_not_deleted", async () => {
      await this.#ratings.remove(professorId, courseCode);
      return "vote_deleted";
    });
  }

  /** The outcome goes to the sheet it was started from, or to a message if that is no longer open. */
  async #write(courseCode, ifSessionEnded, send) {
    if (this.isSubmitting || !this.ratingSheet) return;
    const sheet = { ...this.ratingSheet, error: null };
    this.ratingSheet = sheet;
    this.isSubmitting = true;
    this.#onChange();
    try {
      const message = await send();
      if (this.ratingSheet === sheet) this.ratingSheet = null;
      this.#onMessage(message);
    } catch (failure) {
      this.#onFailure("Saving or deleting a vote failed:", failure);
      const message = failure.kind === "SESSION_ENDED" ? ifSessionEnded : writeErrorMessage(failure);
      if (this.ratingSheet === sheet) this.ratingSheet = { ...sheet, error: { courseCode, message } };
      else this.#onMessage(message);
    }
    this.isSubmitting = false;
    this.#onChange();
  }

  // Reports

  get canSuggest() {
    return this.#suggestions !== null;
  }

  /** Opens the report form, filled in with what the student was looking for. */
  openSuggestion() {
    const query = this.query.trim();
    const isCode = /\p{Nd}/u.test(query);
    this.suggestionSheet = {
      professorName: isCode ? "" : query, courseCode: isCode ? query.toUpperCase() : "", isSending: false, error: null,
    };
    this.#onChange();
  }

  closeSuggestion() {
    this.suggestionSheet = null;
    this.#onChange();
  }

  /** `suggestion` is { professorName, department, courseCode, note }. */
  async submitSuggestion(suggestion) {
    const form = this.suggestionSheet;
    if (!this.#suggestions || !form || form.isSending) return;
    const sending = { ...form, isSending: true, error: null };
    this.suggestionSheet = sending;
    this.#onChange();
    try {
      await this.#suggestions.submit(suggestion);
      if (this.suggestionSheet === sending) this.suggestionSheet = null;
      this.#onMessage("suggestion_sent");
    } catch (failure) {
      this.#onFailure("Sending a report failed:", failure);
      const message = writeErrorMessage(failure);
      if (this.suggestionSheet === sending) this.suggestionSheet = { ...form, error: message };
      else this.#onMessage(message);
    }
    this.#onChange();
  }
}

/** The summary of an item covers all visible courses of the professor. */
function professorItems(matched, votes, mine, sort) {
  const votesByProfessor = groupBy(votes, (it) => it.professorId);
  const items = matched.map((visible) => {
    const { id } = visible.professor;
    const codes = new Set(visible.courses.map((it) => it.code));
    const rated = mine.filter((it) => it.professorId === id && codes.has(it.courseCode));
    return {
      visible,
      summary: professorSummary(votesByProfessor.get(id) ?? [], id, codes),
      ratedCourseCodes: new Set(rated.map((it) => it.courseCode)),
    };
  });
  return sortedFor(items, sort, (it) => it.visible.professor.name, (it) => it.summary);
}
