// The counterpart of ui/settings/SettingsSheet.kt and ui/about/AboutDialog.kt.
import { LANGUAGE_CHOICES } from "../i18n.js";
import { button, dialog, dialogTitle, sheet } from "./components.js";
import { contactCard } from "./contact.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";

/** The language, the way to the privacy notice, and how to reach us. */
export const settingsSheet = (texts, { language, onLanguage, onAbout, contact, onClose }) => {
  const { t } = texts;
  return sheet({ key: "settings", title: t("settings"), close: t("close"), onClose },
    h("div", { role: "radiogroup", "aria-labelledby": "language" },
      h("h3", { class: "title-small", id: "language" }, t("language_title")),
      LANGUAGE_CHOICES.map(({ id, label }) => h("label", { class: "option body-large" },
        h("input", { type: "radio", name: "language", checked: id === language, onchange: () => onLanguage(id) }),
        t(label)))),
    h("button", { class: "card small", type: "button", onclick: onAbout },
      h("span", { class: "row" }, icon("info"), h("span", { class: "grow title-small semibold" }, t("about_title")), icon("arrowRight"))),
    contactCard(texts, contact));
};

const SECTIONS = [
  { title: "about_unofficial_title", body: "about_unofficial" },
  { title: "about_source_title", body: "about_source" },
  { title: "about_ratings_title", body: "disclaimer" },
  { title: "about_controller_title", body: "about_controller" },
  { title: "about_professor_data_title", body: "about_professor_data" },
  { title: "about_user_data_title", body: "about_user_data" },
  { title: "about_storage_title", body: "about_storage" },
  { title: "about_security_title", body: "about_security" },
  { title: "about_retention_title", body: "about_retention" },
  { title: "about_rights_title", body: "about_rights" },
];

/** How to reach us, not an official AGÜ app, where the catalog comes from, and the privacy notice. */
export const aboutDialog = (texts, { contact, onClose }) => {
  const { t } = texts;
  return dialog({ key: "about", title: t("about_title"), className: "about", onClose },
    h("div", { class: "content" },
      dialogTitle(t("about_title"), "headline-small"),
      contactCard(texts, contact),
      SECTIONS.map(({ title, body }) => h("section", { class: "column gap-4" },
        h("h3", { class: "title-small semibold" }, t(title)),
        h("p", { class: "body-medium" }, t(body))))),
    h("footer", null, button(t("ok"), onClose, { kind: "text" })));
};
