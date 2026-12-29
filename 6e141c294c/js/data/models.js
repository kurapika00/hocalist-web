// The counterpart of data/Models.kt.

export const MAX_STARS = 5;
export const MAX_TAGS = 5;

export const TAG_GROUPS = [
  { id: "EXAM", title: "tag_group_exam" },
  { id: "CLASS", title: "tag_group_class" },
  { id: "LOAD", title: "tag_group_load" },
];

/**
 * Predefined observational tags; hocaList deliberately never shows free text written by students.
 * The ids are stored in the database and shared with the Android app, so don't rename them.
 */
export const TAGS = [
  { id: "PAST_EXAMS", label: "tag_past_exams", group: "EXAM" },
  { id: "SURPRISE_EXAMS", label: "tag_surprise_exams", group: "EXAM" },
  { id: "BONUS", label: "tag_bonus", group: "EXAM" },
  { id: "EASY_EXAMS", label: "tag_easy_exams", group: "EXAM" },
  { id: "HARD_EXAMS", label: "tag_hard_exams", group: "EXAM" },
  { id: "GENEROUS_GRADES", label: "tag_generous_grades", group: "EXAM" },
  { id: "STRICT_GRADES", label: "tag_strict_grades", group: "EXAM" },

  { id: "READS_SLIDES", label: "tag_reads_slides", group: "CLASS" },
  { id: "INTERACTIVE", label: "tag_interactive", group: "CLASS" },
  { id: "SOLVES_EXAMPLES", label: "tag_solves_examples", group: "CLASS" },
  { id: "BORING", label: "tag_boring", group: "CLASS" },
  { id: "STRICT_ATTENDANCE", label: "tag_strict_attendance", group: "CLASS" },
  { id: "NO_ATTENDANCE", label: "tag_no_attendance", group: "CLASS" },

  { id: "HEAVY_LOAD", label: "tag_heavy_load", group: "LOAD" },
  { id: "LIGHT_LOAD", label: "tag_light_load", group: "LOAD" },
  { id: "STEADY_STUDY", label: "tag_steady_study", group: "LOAD" },
  { id: "LAST_WEEK_OK", label: "tag_last_week_ok", group: "LOAD" },
];

const OPPOSITES = [
  ["EASY_EXAMS", "HARD_EXAMS"],
  ["GENEROUS_GRADES", "STRICT_GRADES"],
  ["READS_SLIDES", "INTERACTIVE"],
  ["STRICT_ATTENDANCE", "NO_ATTENDANCE"],
  ["HEAVY_LOAD", "LIGHT_LOAD"],
  ["STEADY_STUDY", "LAST_WEEK_OK"],
];

const tagsById = new Map(TAGS.map((tag, order) => [tag.id, { ...tag, order }]));
const opposites = new Map(OPPOSITES.flatMap(([a, b]) => [[a, b], [b, a]]));

/** The tag with this id and its place in the rating form (`order`), or undefined if there is none. */
export const tagById = (id) => tagsById.get(id);

/** The id of the tag that cannot be chosen together with this one, if any. */
export const oppositeOf = (id) => opposites.get(id);

/**
 * Returns the selection after tapping `id`: tapping a selected tag removes it, selecting a tag drops
 * its opposite, and a new tag is ignored once MAX_TAGS are selected.
 */
export function toggleTag(selected, id) {
  const result = new Set(selected);
  if (result.delete(id)) return result;
  result.delete(oppositeOf(id));
  return result.size >= MAX_TAGS ? selected : result.add(id);
}

const isStars = (value) => Number.isInteger(value) && value >= 1 && value <= MAX_STARS;

/** One anonymous vote for a professor and a course. Higher stars are always better for students. */
export function createVote({ professorId, courseCode, clarity, gradingEase, workloadEase, wouldRetake, tags = new Set() }) {
  if (![clarity, gradingEase, workloadEase].every(isStars)) throw new RangeError(`Stars must be between 1 and ${MAX_STARS}`);
  if (tags.size > MAX_TAGS) throw new RangeError(`At most ${MAX_TAGS} tags`);
  return { professorId, courseCode, clarity, gradingEase, workloadEase, wouldRetake, tags };
}

/** Identifies what a vote is for. Everyone has at most one vote per key. */
export const voteKey = (professorId, courseCode) => JSON.stringify([professorId, courseCode]);
