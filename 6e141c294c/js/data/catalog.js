// The counterpart of data/Catalog.kt.
//
// A "visible professor" is { professor, courses, matched }: `courses` are the ones that pass the
// graduate filter, and `matched` the part of them the search asked for, which is all of them unless
// it hit some courses only.
import { compareNames, comparePeople, groupBy, summarize } from "./aggregation.js";
import { voteKey } from "./models.js";
import { searchKey } from "./search.js";

export const DEPT_MECHANICAL = "Makine Mühendisliği";
export const DEPT_COMMON = "Ortak Dersler";

export const SORT_OPTIONS = [
  { id: "NAME", label: "sort_name" },
  { id: "CLARITY", label: "sort_clarity", metric: (summary) => summary.clarity },
  { id: "GRADING", label: "sort_grading", metric: (summary) => summary.gradingEase },
  { id: "WORKLOAD", label: "sort_workload", metric: (summary) => summary.workloadEase },
  { id: "RETAKE", label: "sort_retake", metric: (summary) => summary.retakePercent },
];

export const isVisible = (course, showGraduate) => showGraduate || !course.isGraduate;

/** Drops graduate courses unless `showGraduate`; professors left with no course are hidden. */
export const visibleFor = (professors, showGraduate) =>
  professors.flatMap((professor) => {
    const courses = professor.courses.filter((it) => isVisible(it, showGraduate));
    return courses.length ? [{ professor, courses, matched: courses }] : [];
  });

/** The departments without "Tümü", which is null everywhere else. */
export const departmentChips = (visible) => sortedDepartments([...new Set(visible.map((it) => it.professor.department))]);

/** Mechanical and common first, the others by `textOf`, which is what the chips say in the language shown. */
export function sortedDepartments(departments, textOf = (it) => it) {
  const front = [DEPT_MECHANICAL, DEPT_COMMON].filter((it) => departments.includes(it));
  const others = departments.filter((it) => !front.includes(it));
  return [...front, ...others.sort((a, b) => compareNames(textOf(a), textOf(b)))];
}

/** "ME" is every ME course but not MECH101; "ME3" and "ME301" are the codes that start that way. */
function hasCode(course, key) {
  const code = searchKey(course.code);
  return /\p{Nd}$/u.test(key) ? code.startsWith(key) : code.replace(/\p{Nd}.*$/u, "") === key;
}

/** Keeps people findable whose name is also a subject code, like Türk (TURK101) or Ece (ECE566). */
const hasNameWord = (professor, key) => wordsOf(professor.name).includes(key);

const wordsOf = (text) => text.split(" ").map(searchKey).filter(Boolean);

function isCalled({ name }, key, words) {
  if (searchKey(name).includes(key)) return true;
  const nameWords = wordsOf(name);
  return words.every((word) => nameWords.some((it) => it.startsWith(word)));
}

/**
 * Matches the query against professor name, course code and course name. A null `department` is all.
 *
 * A query that is a course code ("ME", "comp 2", "COMP205") finds those courses only. As plain text
 * "ME" is also in every Mehmet and "EE" in every "Engineering", which would bury the real matches.
 *
 * Each word of a name counts by itself, so "mehmet bakal" finds Mehmet Gökhan Bakal.
 */
export function filterBy(visible, query, department) {
  const key = searchKey(query);
  const words = wordsOf(query);
  // Decided across all departments, so "IE" is still a course code while another one is selected.
  const isCode = visible.some((it) => it.courses.some((course) => hasCode(course, key)));
  const nameMatches = (professor) => (isCode ? hasNameWord(professor, key) : isCalled(professor, key, words));
  const courseMatches = (course) =>
    isCode ? hasCode(course, key) : searchKey(course.code).includes(key) || searchKey(course.name).includes(key);

  return visible.flatMap((it) => {
    if (department !== null && it.professor.department !== department) return [];
    if (nameMatches(it.professor)) return [it];
    const matched = it.courses.filter(courseMatches);
    return matched.length ? [{ ...it, matched }] : [];
  });
}

/** Sorts by `sort`; for rating metrics, professors without votes always go to the bottom. */
export function sortedFor(items, sort, name, summary) {
  const byName = (a, b) => comparePeople(name(a), name(b));
  const { metric } = SORT_OPTIONS.find((it) => it.id === sort);
  if (!metric) return [...items].sort(byName);
  const voted = items.filter((it) => summary(it).voteCount > 0);
  const unvoted = items.filter((it) => summary(it).voteCount === 0);
  return [...voted.sort((a, b) => metric(summary(b)) - metric(summary(a)) || byName(a, b)), ...unvoted.sort(byName)];
}

/** Groups the courses of `visible` that match the search by course code: { code, name, entries: [{ professor, summary }] }. */
export function groupByCourse(visible, votes) {
  const byPair = groupBy(votes, (it) => voteKey(it.professorId, it.courseCode));
  const groups = new Map();
  for (const { professor, matched } of visible) {
    for (const { code, name } of matched) {
      if (!groups.has(code)) groups.set(code, { code, name, entries: [] });
      groups.get(code).entries.push({ professor, summary: summarize(byPair.get(voteKey(professor.id, code)) ?? []) });
    }
  }
  for (const { entries } of groups.values()) entries.sort((a, b) => comparePeople(a.professor.name, b.professor.name));
  return [...groups.values()].sort((a, b) => (a.code < b.code ? -1 : 1));
}
