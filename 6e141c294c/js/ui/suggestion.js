// The counterpart of ui/suggest/SuggestionSheet.kt.
import { button, errorText, sheet as bottomSheet } from "./components.js";
import { h } from "./dom.js";

/** The limits are the ones of the database, see supabase/migrations/catalog_and_suggestions.sql. */
const FIELDS = [
  { id: "professorName", label: "suggest_professor", max: 100, capitalize: "words" },
  { id: "department", label: "suggest_department", max: 100, capitalize: "words" },
  { id: "courseCode", label: "suggest_course_code", max: 20, capitalize: "characters" },
];
const MAX_NOTE = 500;

/** What the form starts with. */
export const suggestionFor = ({ professorName, courseCode }) => ({
  professorName: professorName.slice(0, FIELDS[0].max), department: "", courseCode: courseCode.slice(0, FIELDS[2].max), note: "",
});

/** Enter goes on to the next field instead of sending a report without its note. */
function goOn(event) {
  if (event.key !== "Enter") return;
  event.preventDefault();
  event.target.closest("label").nextElementSibling.querySelector("input, textarea").focus();
}

export function suggestionSheet({ t }, { sheet, form, onForm, onSubmit, onClose }) {
  const isComplete = FIELDS.every(({ id }) => form[id].trim() !== "");
  return bottomSheet({ key: "suggestion", title: t("suggest"), subtitle: t("suggest_intro"), close: t("close"), onClose },
    h("div", { class: "column gap-16" },
      FIELDS.map(({ id, label, max, capitalize }) => h("label", { class: "field" },
        h("span", { class: "body-small muted" }, t(label)),
        h("input", {
          class: "body-large", type: "text", value: form[id], maxlength: max, autocapitalize: capitalize,
          enterkeyhint: "next", autocomplete: "off", autocorrect: "off", spellcheck: "false",
          onkeydown: goOn, oninput: (event) => onForm({ [id]: event.target.value }),
        }))),
      h("label", { class: "field" },
        h("span", { class: "body-small muted" }, t("suggest_note")),
        h("textarea", {
          class: "body-large", rows: 3, value: form.note, maxlength: MAX_NOTE, "aria-describedby": "note-hint",
          oninput: (event) => onForm({ note: event.target.value }),
        }),
        h("span", { class: "body-small muted", id: "note-hint" }, t("suggest_note_hint")))),
    errorText(sheet.error && t(sheet.error)),
    button(t("suggest_send"), onSubmit, { disabled: !isComplete || sheet.isSending }));
}
