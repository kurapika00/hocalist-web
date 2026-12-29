// The counterpart of data/ProfessorRepository.kt.

/**
 * Looks for the catalog in three places, best first: the one published to Supabase Storage, the last
 * valid download, and the professors.json this version of the site was built with.
 */
export class ProfessorSource {
  #bundled;
  #storage;
  #send;
  #url;
  #onDownloadFailed;

  /** `bundled` returns the text of the built-in list; `url` is null if Supabase isn't configured. */
  constructor({ bundled, storage, send, url, onDownloadFailed = () => {} }) {
    this.#bundled = bundled;
    this.#storage = storage;
    this.#send = send;
    this.#url = url;
    this.#onDownloadFailed = onDownloadFailed;
  }

  /**
   * Calls `onCatalog` with the best list that is already here, then with the published one if that is
   * different. Throws only if there is no readable list at all.
   */
  async load(onCatalog) {
    const saved = this.#storage.get("catalog");
    const local = tryParse(saved) ?? tryParse(await this.#bundled().catch(() => null));
    if (local) onCatalog(local);
    const published = await this.#download(saved);
    if (published) onCatalog(published);
    if (!local && !published) throw new Error("There is no readable list of professors");
  }

  /** Returns null if nothing has changed since the `saved` download, or if the new one is unusable. */
  async #download(saved) {
    if (!this.#url) return null;
    try {
      const { code, body } = await this.#send("GET", this.#url, {}, null);
      if (code !== 200) throw new Error(`HTTP ${code}: ${body.slice(0, 200)}`);
      if (body === saved) return null;
      const professors = parseProfessors(body);
      this.#storage.set("catalog", body);
      return professors;
    } catch (error) {
      this.#onDownloadFailed(error);
      return null;
    }
  }
}

function tryParse(json) {
  try {
    return parseProfessors(json);
  } catch {
    return null;
  }
}

const isText = (value) => typeof value === "string" && value.trim() !== "";

/**
 * Reads a catalog. Throws if it is malformed, empty or repeats an ID: votes are kept by professor ID,
 * so a repeated one would mix up two people's votes.
 */
export function parseProfessors(json) {
  const professors = JSON.parse(json).map(({ id, name, department, courses }) => {
    if (!isText(id) || !isText(name) || typeof department !== "string" || courses.length === 0) {
      throw new TypeError(`Incomplete professor: ${id} ${name}`);
    }
    return {
      id, name, department,
      courses: courses.map((course) => {
        if (typeof course.code !== "string" || typeof course.name !== "string") throw new TypeError(`Incomplete course of ${id}`);
        return { code: course.code, name: course.name, ...(course.isGraduate === true && { isGraduate: true }) };
      }),
    };
  });
  if (professors.length === 0) throw new RangeError("The catalog has no professors");
  if (new Set(professors.map((it) => it.id)).size < professors.length) throw new RangeError("Repeated professor IDs");
  return professors;
}
