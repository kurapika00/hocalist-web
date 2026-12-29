// The counterpart of data/supabase/: signing in, votes and reports. `config` is { url, key }, where
// the key is the public one: supabase/votes.sql decides what it may do.
import { RequestError } from "./http.js";
import { createVote, tagById, voteKey } from "./models.js";

const isSuccess = ({ code }) => code >= 200 && code < 300;

/**
 * Returns `exclusively(run)`, which runs one function at a time across all tabs of the site.
 *
 * Without `locks` (navigator.locks needs HTTPS) it only covers this page.
 */
export function createLock(locks, waitMs = 20_000) {
  if (!locks) {
    let last = Promise.resolve();
    return (run) => {
      const result = last.then(run);
      last = result.catch(() => {});
      return result;
    };
  }
  return async (run) => {
    const waiting = new AbortController();
    const timer = setTimeout(() => waiting.abort(), waitMs);
    let started = false;
    try {
      return await locks.request("hocalist.session", { signal: waiting.signal }, () => {
        started = true;
        clearTimeout(timer);
        return run();
      });
    } catch (error) {
      // iPhones pause tabs in the background, even while they hold the lock.
      if (!started) throw new RequestError("SERVER", "Another tab is still signing in", { cause: error });
      throw error;
    }
  };
}

const EXPIRY_MARGIN_MS = 60_000;

/**
 * Silent anonymous Supabase Auth. The session, and with it the user ID that owns the votes, is kept in
 * `storage`, reused on the next visit and refreshed when it is about to expire. A lost user ID can't
 * be brought back, so it is only replaced when Supabase says that it can't be refreshed.
 */
export class SupabaseAuth {
  #config;
  #send;
  #storage;
  #exclusively;
  #now;

  constructor({ config, send, storage, exclusively, now = Date.now }) {
    this.#config = config;
    this.#send = send;
    this.#storage = storage;
    this.#exclusively = exclusively;
    this.#now = now;
  }

  /**
   * Returns a valid { userId, accessToken }, refreshing or creating a session if needed. `rejected` is
   * an access token that the server didn't accept although it hasn't expired.
   */
  session(rejected = null) {
    return this.#exclusively(async () => {
      // Read inside the lock: a refresh token works only once, and another tab may have used it.
      const current = this.#load();
      if (!current) return this.#signIn();
      if (current.accessToken !== rejected && current.expiresAtMs - EXPIRY_MARGIN_MS > this.#now()) return current;
      return this.#refresh(current);
    });
  }

  async #refresh({ refreshToken }) {
    const result = await this.#post("token?grant_type=refresh_token", { refresh_token: refreshToken });
    if (isSuccess(result)) return this.#save(result);
    // The only answer that means "never again". Others, like 429 on a crowded Wi-Fi, pass.
    if (result.code === 400) return this.#signIn();
    const kind = result.code === 401 || result.code === 403 ? "AUTH" : "SERVER";
    throw new RequestError(kind, `Refreshing the session failed: ${result.code} ${result.body}`);
  }

  async #signIn() {
    const result = await this.#post("signup", {});
    if (isSuccess(result)) return this.#save(result);
    const kind = result.code >= 400 && result.code < 500 && result.code !== 429 ? "AUTH" : "SERVER";
    throw new RequestError(kind, `Anonymous sign-in failed: ${result.code} ${result.body}`);
  }

  #post(path, body) {
    const headers = { apikey: this.#config.key, "Content-Type": "application/json" };
    return this.#send("POST", `${this.#config.url}/auth/v1/${path}`, headers, JSON.stringify(body));
  }

  #save({ body }) {
    let answer = null;
    try {
      answer = JSON.parse(body);
    } catch {
      // Reported below, like an answer in which something is missing.
    }
    const session = toSession({
      userId: answer?.user?.id,
      accessToken: answer?.access_token,
      refreshToken: answer?.refresh_token,
      expiresAtMs: this.#now() + answer?.expires_in * 1000,
    });
    if (!session) throw new RequestError("AUTH", "Unexpected sign-in response");
    this.#storage.set("session", JSON.stringify(session));
    return session;
  }

  #load() {
    try {
      return toSession(JSON.parse(this.#storage.get("session")));
    } catch {
      return null;
    }
  }
}

/** Null if something is missing. */
function toSession(value) {
  const isText = (it) => typeof it === "string" && it !== "";
  const { userId, accessToken, refreshToken, expiresAtMs } = value ?? {};
  if (![userId, accessToken, refreshToken].every(isText) || !Number.isFinite(expiresAtMs)) return null;
  return { userId, accessToken, refreshToken, expiresAtMs };
}

const PAGE_SIZE = 1000;

// Every column, so that a vote can't move to another page between two requests.
const PAGE_ORDER = "professor_id,course_code,clarity,grading_ease,workload_ease,would_retake,tags,is_mine";

const keyOf = (vote) => voteKey(vote.professorId, vote.courseCode);

/**
 * Votes in `public.votes` (see supabase/votes.sql). Everyone's votes feed the aggregations. They come
 * from `public_votes()` (supabase/migrations/hide_vote_user_ids.sql), which marks the signed-in
 * anonymous user's own rows but doesn't say who cast the others.
 */
export class SupabaseRatings {
  #config;
  #send;
  #auth;
  #storage;
  #userId = null;
  #rows = [];
  #downloads = new Set();

  /** Every vote, and only this user's own ones. New arrays after each change. */
  votes = [];
  myVotes = [];

  constructor({ config, send, auth, storage }) {
    this.#config = config;
    this.#send = send;
    this.#auth = auth;
    this.#storage = storage;
  }

  /** Reloads `votes`. Throws a RequestError and keeps the old ones if that fails. */
  async refresh() {
    // What this user saves or deletes from now on may be missing in the download, which takes a while.
    const changes = new Map();
    this.#downloads.add(changes);
    try {
      let userId = null;
      let rows = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const answer = await this.#request("GET", () => ({ path: `rpc/public_votes?order=${PAGE_ORDER}&limit=${PAGE_SIZE}&offset=${offset}` }));
        if (answer.userId !== userId) rows = rows.map(notMine);
        userId = answer.userId;
        const page = parseArray(answer.body);
        rows.push(...page.flatMap(toRow));
        if (page.length < PAGE_SIZE) break;
      }
      this.#show(userId, rows);
      for (const [key, vote] of changes) this.#replaceMine(this.#userId, key, vote);
      this.#remember((own) => afterDownload(forUser(own, userId), this.#rows));
    } finally {
      this.#downloads.delete(changes);
    }
  }

  /**
   * Inserts the vote, or replaces this user's earlier vote for the same course. Returns "CREATED" or
   * "UPDATED". Throws "SESSION_ENDED" if the earlier vote belongs to a user that this browser has lost.
   */
  async upsert(vote) {
    const key = keyOf(vote);
    const { userId } = await this.#request("POST", (user) => {
      this.#checkNotLost(user, key);
      const body = {
        user_id: user,
        professor_id: vote.professorId,
        course_code: vote.courseCode,
        clarity: vote.clarity,
        grading_ease: vote.gradingEase,
        workload_ease: vote.workloadEase,
        would_retake: vote.wouldRetake,
        tags: [...vote.tags],
      };
      return { path: "votes?on_conflict=user_id,professor_id,course_code", body };
    }, "resolution=merge-duplicates,return=minimal");
    const existed = loadOwn(this.#storage).votes.some((it) => keyOf(it) === key);
    this.#replaceMine(userId, key, vote);
    this.#remember((own) => withVote(forUser(own, userId), key, vote));
    return existed ? "UPDATED" : "CREATED";
  }

  /**
   * Returns true if a vote existed and was removed. Throws "SESSION_ENDED" if it still exists but
   * belongs to a user that this browser has lost.
   */
  async remove(professorId, courseCode) {
    const key = voteKey(professorId, courseCode);
    const { userId, body } = await this.#request("DELETE", (it) => {
      this.#checkNotLost(it, key);
      const [user, professor, course] = [it, professorId, courseCode].map(encodeURIComponent);
      return { path: `votes?user_id=eq.${user}&professor_id=eq.${professor}&course_code=eq.${course}` };
    }, "return=representation");
    this.#replaceMine(userId, key, null);
    this.#remember((own) => withVote(forUser(own, userId), key, null));
    return parseArray(body).length > 0;
  }

  /**
   * True once after this browser has lost the user who cast some of the votes, which the student has to
   * be told. Known after a refresh.
   */
  takeLossNotice() {
    const { isLossNew } = loadOwn(this.#storage);
    if (isLossNew) this.#remember((own) => ({ ...own, isLossNew: false }));
    return isLossNew;
  }

  /**
   * Throws if the vote for `key` was cast by a user that this browser has lost. `userId` is who would
   * change it now: Supabase would keep the old vote and count another one, or say there is none.
   */
  #checkNotLost(userId, key) {
    this.#remember((own) => forUser(own, userId));
    this.#show(userId, this.#rowsFor(userId));
    if (isLost(loadOwn(this.#storage), key)) throw new RequestError("SESSION_ENDED", "The vote belongs to an earlier anonymous user");
  }

  /** Read again each time, because another tab may have changed it. */
  #remember(change) {
    const own = loadOwn(this.#storage);
    const changed = change(own);
    if (changed !== own) this.#storage.set("votes", JSON.stringify(changed, (_, value) => (value instanceof Set ? [...value] : value)));
  }

  /** The rows were marked for one user, so none of them belong to a different one. */
  #rowsFor(userId) {
    return userId === this.#userId ? this.#rows : this.#rows.map(notMine);
  }

  #replaceMine(userId, key, vote) {
    for (const changes of this.#downloads) changes.set(key, vote);
    const others = this.#rowsFor(userId).filter((it) => !(it.isMine && keyOf(it.vote) === key));
    this.#show(userId, vote ? [...others, { isMine: true, vote }] : others);
  }

  #show(userId, rows) {
    this.#userId = userId;
    this.#rows = rows;
    this.votes = rows.map((it) => it.vote);
    this.myVotes = rows.filter((it) => it.isMine).map((it) => it.vote);
  }

  /**
   * Sends one REST call, retrying once with a fresh session if the token was rejected. That session
   * belongs to a new user if the old one has ended, so `call` gets the user ID each time and returns
   * { path, body }. Returns { userId, body }.
   */
  async #request(method, call, prefer = null) {
    let rejected = null;
    for (;;) {
      const { userId, accessToken } = await this.#auth.session(rejected);
      const { path, body = null } = call(userId);
      const headers = { apikey: this.#config.key, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };
      if (prefer) headers.Prefer = prefer;
      const result = await this.#send(method, `${this.#config.url}/rest/v1/${path}`, headers, body && JSON.stringify(body));
      if (isSuccess(result)) return { userId, body: result.body };
      if (result.code === 401 && !rejected) {
        rejected = accessToken;
        continue;
      }
      const kind = result.code === 401 || result.code === 403 ? "AUTH" : "SERVER";
      throw new RequestError(kind, `HTTP ${result.code}: ${result.body}`);
    }
  }
}

const notMine = (row) => ({ ...row, isMine: false });

// What this browser remembers about the votes cast in it. The server doesn't tell whose votes the others
// are, so without this the votes of an anonymous user that was lost would look like anybody's.
//
// `votes` are the ones of `userId`, who can change them. `lost` are the ones of earlier users whose session
// has ended: they count, but nobody can change them any more. `isLossNew` says whether the student still
// has to be told.
const NOTHING_YET = { userId: null, votes: [], lost: [], isLossNew: false };

/** Nothing is remembered if it can't be read; the next download brings this user's votes again. */
function loadOwn(storage) {
  try {
    const { userId, votes, lost, isLossNew } = JSON.parse(storage.get("votes"));
    if (typeof userId !== "string") return NOTHING_YET;
    const [own, others] = [votes, lost].map((list) => list.map((it) => createVote({ ...it, tags: new Set(it.tags) })));
    return { userId, votes: own, lost: others, isLossNew: isLossNew === true };
  } catch {
    return NOTHING_YET;
  }
}

/** A different `userId` means that the session of the old one has ended, and with it the way to their votes. */
function forUser(own, userId) {
  if (own.userId === userId) return own;
  const known = new Set(own.lost.map(keyOf));
  const lost = [...own.lost, ...own.votes.filter((it) => !known.has(keyOf(it)))];
  return { userId, votes: [], lost, isLossNew: own.isLossNew || own.votes.length > 0 };
}

/** Replaces this user's vote for `key`, or takes it away if `vote` is null. */
const withVote = (own, key, vote) =>
  ({ ...own, votes: [...own.votes.filter((it) => keyOf(it) !== key), ...(vote ? [vote] : [])] });

function afterDownload(own, rows) {
  const same = ({ tags, ...vote }) => JSON.stringify([vote.professorId, vote.courseCode, vote.clarity, vote.gradingEase, vote.workloadEase, vote.wouldRetake, [...tags].sort()]);
  // A lost vote is one of the others now. If it isn't, it has been deleted together with its user.
  const others = new Set(own.lost.length ? rows.filter((it) => !it.isMine).map((it) => same(it.vote)) : []);
  const lost = own.lost.filter((it) => others.has(same(it)));
  return { ...own, votes: rows.filter((it) => it.isMine).map((it) => it.vote), lost, isLossNew: own.isLossNew && lost.length > 0 };
}

const isLost = (own, key) => own.lost.some((it) => keyOf(it) === key) && !own.votes.some((it) => keyOf(it) === key);

function parseArray(body) {
  let array = null;
  try {
    array = body.trim() === "" ? [] : JSON.parse(body);
  } catch {
    // Reported below, like an answer that isn't a list.
  }
  if (!Array.isArray(array)) throw new RequestError("SERVER", "Unreadable response");
  return array;
}

/** A list with the row, or an empty one if it makes no sense. */
function toRow(row) {
  try {
    const { professor_id: professorId, course_code: courseCode, would_retake: wouldRetake } = row;
    if (typeof professorId !== "string" || typeof courseCode !== "string" || typeof wouldRetake !== "boolean") return [];
    const vote = createVote({
      professorId, courseCode, wouldRetake,
      clarity: row.clarity, gradingEase: row.grading_ease, workloadEase: row.workload_ease,
      tags: new Set(Array.isArray(row.tags) ? row.tags.filter(tagById) : []),
    });
    return [{ isMine: row.is_mine === true, vote }];
  } catch {
    return [];
  }
}

/**
 * Adds reports to `public.course_suggestions`, which the site may write to but never read (see
 * supabase/migrations/catalog_and_suggestions.sql). They are sent without the student's session, so
 * a report can't be linked to their votes.
 */
export class SupabaseSuggestions {
  #config;
  #send;

  constructor({ config, send }) {
    this.#config = config;
    this.#send = send;
  }

  async submit({ professorName, department, courseCode, note }) {
    const body = { professor_name: professorName.trim(), department: department.trim(), course_code: courseCode.trim() };
    if (note.trim()) body.note = note.trim();
    const headers = { apikey: this.#config.key, "Content-Type": "application/json", Prefer: "return=minimal" };
    const result = await this.#send("POST", `${this.#config.url}/rest/v1/course_suggestions`, headers, JSON.stringify(body));
    if (!isSuccess(result)) throw new RequestError("SERVER", `HTTP ${result.code}: ${result.body}`);
  }
}
