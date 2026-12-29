// The counterpart of ui/rating/RatingSheet.kt.
import { MAX_STARS, MAX_TAGS, TAG_GROUPS, TAGS, toggleTag, voteKey } from "../data/models.js";
import { departmentText, professorNameText } from "./catalog-texts.js";
import { button, chip, confirmDialog, errorText, sheet as bottomSheet } from "./components.js";
import { h } from "./dom.js";
import { ratedBadge } from "./home.js";
import { icon } from "./icons.js";

const CRITERIA = [
  { id: "clarity", title: "criterion_clarity", hint: "criterion_clarity_hint" },
  { id: "gradingEase", title: "criterion_grading", hint: "criterion_grading_hint" },
  { id: "workloadEase", title: "criterion_workload", hint: "criterion_workload_hint" },
];

/** What the student has picked so far, starting with their earlier vote for the course, if there is one. */
export const draftFor = (existing) => ({
  clarity: existing?.clarity ?? 0,
  gradingEase: existing?.gradingEase ?? 0,
  workloadEase: existing?.workloadEase ?? 0,
  wouldRetake: existing?.wouldRetake ?? null,
  tags: existing?.tags ?? new Set(),
});

export const isUntouched = (draft) => CRITERIA.every(({ id }) => draft[id] === 0) && draft.wouldRetake === null && draft.tags.size === 0;

const isComplete = (draft) => CRITERIA.every(({ id }) => draft[id] > 0) && draft.wouldRetake !== null;

/** `form` is { courseCode, draft }. `onCourse` starts a new draft, so that drafts never leak between courses. */
export function ratingSheet(texts, { sheet, form, myVotes, isSubmitting, onCourse, onDraft, onSubmit, onDelete, onClose }) {
  const { t } = texts;
  const { professor, courses, error } = sheet;
  const { courseCode, draft } = form;
  const course = courses.find((it) => it.code === courseCode);
  const hasVoted = (code) => myVotes.has(voteKey(professor.id, code));
  const existing = hasVoted(courseCode);
  const title = professorNameText(texts, professor.name);
  const subtitle = departmentText(texts, professor.department);
  return bottomSheet({ key: "rating", title, subtitle, close: t("close"), onClose },
    courses.length > 1 && h("div", { class: "column gap-8" },
      h("h3", { class: "title-small" }, t("rate_course_question")),
      h("div", { class: "flow chips" }, courses.map(({ code }) =>
        chip(code, { selected: code === courseCode, check: hasVoted(code) && t("rated"), onClick: () => onCourse(code) })))),
    h("p", { class: "body-medium muted" }, `${course.code}\u2002${course.name}`),
    existing && h("div", { class: "column gap-8" },
      h("div", null, ratedBadge(texts)),
      h("p", { class: "body-small muted" }, t("rate_edit_note"))),
    CRITERIA.map((it) => starQuestion(texts, it, draft[it.id], (stars) => onDraft({ [it.id]: stars }))),
    h("div", { class: "column gap-8", role: "group", "aria-labelledby": "retake" },
      h("h3", { class: "title-small", id: "retake" }, t("retake_question")),
      h("div", { class: "flow chips" },
        chip(t("yes"), { selected: draft.wouldRetake === true, onClick: () => onDraft({ wouldRetake: true }) }),
        chip(t("no"), { selected: draft.wouldRetake === false, onClick: () => onDraft({ wouldRetake: false }) }))),
    tagChoice(texts, draft.tags, (tags) => onDraft({ tags })),
    h("p", { class: "body-small muted" }, t("disclaimer")),
    !isComplete(draft) && h("p", { class: "body-small muted" }, t("submit_hint")),
    errorText(error?.courseCode === courseCode && t(error.message)),
    button(t(existing ? "submit_update" : "submit"), onSubmit, { disabled: !isComplete(draft) || isSubmitting }),
    existing && button(t("delete_vote"), onDelete, { kind: "text danger", disabled: isSubmitting }));
}

export const deleteDialog = ({ t }, { onDelete, onClose }) => confirmDialog({
  key: "delete", title: t("delete_vote_question"), text: t("delete_vote_warning"),
  confirm: t("delete_vote_confirm"), cancel: t("cancel"), onConfirm: onDelete, onClose,
});

const starQuestion = ({ t, plural }, { id, title, hint }, value, onValue) =>
  h("div", { role: "radiogroup", "aria-labelledby": `${id}-title`, "aria-describedby": `${id}-hint` },
    h("h3", { class: "title-small", id: `${id}-title` }, t(title)),
    h("p", { class: "body-small muted", id: `${id}-hint` }, t(hint)),
    h("div", { class: "stars" }, Array.from({ length: MAX_STARS }, (_, i) => i + 1).map((stars) =>
      h("label", null,
        h("input", { type: "radio", name: id, "aria-label": plural("star_count", stars), checked: stars === value, onchange: () => onValue(stars) }),
        icon("star", { className: stars <= value ? "star on" : "star" })))));

const tagChoice = ({ t }, tags, onTags) =>
  h("div", { class: "column gap-10" },
    h("div", { class: "row" },
      h("h3", { class: "grow title-small" }, t("tags_title", MAX_TAGS)),
      h("span", { class: "label-medium muted" }, t("tags_counter", tags.size, MAX_TAGS))),
    TAG_GROUPS.map((group) => [
      h("h4", { class: "label-large primary-text" }, t(group.title)),
      h("div", { class: "flow chips" }, TAGS.filter((it) => it.group === group.id).map(({ id, label }) => {
        const selected = tags.has(id);
        // The others lock once the limit is reached, unless picking one swaps out its opposite.
        const disabled = !selected && toggleTag(tags, id) === tags;
        return chip(t(label), { selected, disabled, onClick: () => onTags(toggleTag(tags, id)) });
      })),
    ]));
