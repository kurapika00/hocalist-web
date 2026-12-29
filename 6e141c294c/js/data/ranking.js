// The counterpart of data/Ranking.kt.
import { comparePeople, groupBy, summarize } from "./aggregation.js";
import { voteKey } from "./models.js";

/**
 * Votes needed for a place in the ranking. Applies to a professor's votes overall, and in the course
 * ranking to their votes for that course. It is 1 while there are few votes. Raise it to 3 once there
 * are more, so that a single 5-star vote can't be #1. A test compares it with the one in Ranking.kt.
 */
export const MIN_VOTES_FOR_RANKING = 1;

/** Ranked professors with fewer votes than this are marked, because one more vote can change a lot. */
export const FEW_VOTES_BELOW = 3;

export const hasFewVotes = (entry) => entry.summary.voteCount < FEW_VOTES_BELOW;

/** Votes still missing for a place in the ranking. */
export const votesNeeded = (entry, minVotes = MIN_VOTES_FOR_RANKING) => Math.max(0, minVotes - entry.summary.voteCount);

/** Divides only once: averaging three averages can make equal ratings differ in the last digit. */
const averageStars = (votes) =>
  votes.reduce((sum, it) => sum + it.clarity + it.gradingEase + it.workloadEase, 0) / (3 * votes.length);

/**
 * Ranks the visible professors by their votes for all of their courses, or only for `courseCode`.
 * Ties go to whoever has more votes, then to the first name in the alphabet.
 *
 * Entries are { professor, average, summary }. `ranked` is ordered best first. `unranked` have votes,
 * but fewer than `minVotes`. `rankedBefore` is how many are ranked on earlier pages, if
 * this is only one page of a ranking.
 */
export function rankProfessors(visible, votes, courseCode = null, minVotes = MIN_VOTES_FOR_RANKING) {
  const byPair = groupBy(votes, (it) => voteKey(it.professorId, it.courseCode));
  const entries = visible.flatMap(({ professor, courses }) => {
    const codes = new Set(courses.map((it) => it.code).filter((it) => courseCode === null || it === courseCode));
    const own = [...codes].flatMap((code) => byPair.get(voteKey(professor.id, code)) ?? []);
    return own.length ? [{ professor, average: averageStars(own), summary: summarize(own) }] : [];
  });
  const moreVotesThenName = (a, b) =>
    b.summary.voteCount - a.summary.voteCount || comparePeople(a.professor.name, b.professor.name);
  return {
    ranked: entries.filter((it) => votesNeeded(it, minVotes) === 0).sort((a, b) => b.average - a.average || moreVotesThenName(a, b)),
    unranked: entries.filter((it) => votesNeeded(it, minVotes) > 0).sort(moreVotesThenName),
    rankedBefore: 0,
  };
}
