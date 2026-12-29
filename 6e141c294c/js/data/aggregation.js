// The counterpart of data/Aggregation.kt.
import { tagById } from "./models.js";

/** Compares two texts in the order of the Turkish alphabet. */
export const compareNames = new Intl.Collator("tr").compare;

const TITLES = new Set(["Prof.", "Doç.", "Yrd.", "Dr.", "Öğr.", "Üyesi", "Gör.", "Arş."]);

function withoutTitle(name) {
  const words = name.split(" ");
  return words.slice(words.findIndex((it) => !TITLES.has(it))).join(" ");
}

/** Orders full names like a Turkish dictionary, by what comes after the academic title. */
export const comparePeople = (a, b) => compareNames(withoutTitle(a), withoutTitle(b));

/** `retakePercent` is the share of "Evet" answers; `tagCounts` has every used tag as [id, votes], most votes first. */
export const EMPTY_SUMMARY = Object.freeze({
  voteCount: 0, clarity: 0, gradingEase: 0, workloadEase: 0, retakePercent: 0, tagCounts: Object.freeze([]),
});

/** Tag order: most votes first, ties in the order of the rating form, so every language shows the same tags. */
export function rankTags(votes) {
  const counts = new Map();
  for (const { tags } of votes) for (const id of tags) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].sort(([a, countA], [b, countB]) => countB - countA || tagById(a).order - tagById(b).order);
}

const sumOf = (votes, value) => votes.reduce((sum, vote) => sum + value(vote), 0);

export function summarize(votes) {
  const n = votes.length;
  if (n === 0) return EMPTY_SUMMARY;
  return {
    voteCount: n,
    clarity: sumOf(votes, (it) => it.clarity) / n,
    gradingEase: sumOf(votes, (it) => it.gradingEase) / n,
    workloadEase: sumOf(votes, (it) => it.workloadEase) / n,
    retakePercent: Math.round((votes.filter((it) => it.wouldRetake).length * 100) / n),
    tagCounts: rankTags(votes),
  };
}

export const topTags = (summary, limit = 3) => summary.tagCounts.slice(0, limit).map(([id]) => id);

/** Summary across all of a professor's `courseCodes`, a Set. Pass only the courses that are shown. */
export const professorSummary = (votes, professorId, courseCodes) =>
  summarize(votes.filter((it) => it.professorId === professorId && courseCodes.has(it.courseCode)));

/** The values under the same key, as a Map from key to list. */
export function groupBy(items, keyOf) {
  const groups = new Map();
  for (const item of items) {
    const key = keyOf(item);
    if (groups.has(key)) groups.get(key).push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
