// The counterpart of ui/components/: what more than one screen is made of. Texts come in translated.
import { h } from "./dom.js";
import { icon } from "./icons.js";

/** Puts a space between texts that only look separate, for screen readers. */
const spaced = (children) => children.flat().filter(Boolean).map((it) => [it, " "]);

/** Children below each other. `spacing` is the distance in pixels: 2, 4, 6, 8, 10 or 16. */
export const column = (spacing, ...children) => h("span", { class: `column gap-${spacing}` }, spaced(children));

/** Labels next to each other, on as many lines as they need. */
export const flow = (...children) => h("span", { class: "flow" }, spaced(children));

/** A small label. `kind` is "", "primary" or "tertiary". */
export const pill = (text, { icon: name = null, kind = "" } = {}) =>
  h("span", { class: `pill ${kind} label-medium` }, name && icon(name), text);

export const button = (label, onclick, { kind = "filled", disabled = false } = {}) =>
  h("button", { class: `button ${kind} label-large`, type: "button", disabled, onclick }, label);

export const iconButton = (name, label, onclick, className = "") =>
  h("button", { class: `icon-button ${className}`, type: "button", "aria-label": label, onclick }, icon(name));

export const chip = (label, { selected, onClick, disabled = false, check = null }) =>
  h("button", { class: "chip label-large", type: "button", "aria-pressed": selected, disabled, onclick: onClick },
    check && icon("check", { label: check }), label);

/** Full-width switch between `options`, each { id, label }. */
export const segmentedToggle = (options, selected, onSelect) =>
  h("div", { class: "segments", role: "group" }, options.map(({ id, label }) =>
    h("button", { class: "label-large", type: "button", "aria-pressed": id === selected, onclick: () => onSelect(id) },
      id === selected && icon("check"), label)));

export const searchField = ({ query, hint, clear, onQuery }) =>
  h("div", { class: "search" },
    icon("search"),
    h("input", {
      class: "body-large", type: "text", value: query, placeholder: hint, "aria-label": hint,
      inputmode: "search", enterkeyhint: "search", autocomplete: "off", autocorrect: "off", autocapitalize: "none", spellcheck: "false",
      oninput: (event) => onQuery(event.target.value),
      onkeydown: (event) => event.key === "Enter" && event.target.blur(), // Closes the keyboard.
    }),
    query !== "" && iconButton("close", clear, () => onQuery("")));

export const progressBar = (label) => h("div", { class: "progress", role: "progressbar", "aria-label": label });

/** Shown when votes couldn't be loaded; the rest of the screen stays usable. */
export const votesErrorRow = (message, retry, onRetry) =>
  h("div", { class: "row" }, h("p", { class: "grow body-small error" }, message), button(retry, onRetry, { kind: "text" }));

export const stateMessage = (message, label, onClick) =>
  h("div", { class: "state" }, h("p", { class: "title-medium muted" }, message), button(label, onClick));

/** Why sending a form failed. Screen readers announce it, since focus stays on the button. */
export const errorText = (message) => message && h("p", { class: "body-medium error", role: "alert" }, message);

/** Previous, "Page 1 of 5" and next, below a list. Left out if everything fits on one page. */
export const pageControls = ({ t }, { index, count }, onPage) =>
  count > 1 && h("nav", { class: "row pages" },
    button(t("page_previous"), () => onPage(index - 1), { kind: "text", disabled: index === 0 }),
    h("span", { class: "grow body-medium muted" }, t("page_position", index + 1, count)),
    button(t("page_next"), () => onPage(index + 1), { kind: "text", disabled: index === count - 1 }));

/**
 * What opens above the screen. app.js shows it as soon as it is on the page. A tap next to it closes it,
 * but not a selection of text that ends there.
 */
export function dialog({ key, title, className, onClose }, ...children) {
  let pressedOutside = false;
  const isOutside = (event) => event.target === event.currentTarget;
  return h("dialog", {
    key, class: className, "aria-label": title,
    onpointerdown: (event) => { pressedOutside = isOutside(event); },
    onclick: (event) => { if (pressedOutside && isOutside(event)) onClose(); },
    oncancel: (event) => { event.preventDefault(); onClose(); },
  }, ...children);
}

/** Asks before something that can't be undone. */
export const confirmDialog = ({ key, title, text, confirm, cancel, onConfirm, onClose }) =>
  dialog({ key, title, className: "about", onClose },
    h("div", { class: "content" }, dialogTitle(title, "headline-small"), h("p", { class: "body-medium" }, text)),
    h("footer", null, button(cancel, onClose, { kind: "text" }), button(confirm, onConfirm, { kind: "text danger" })));

/** Gets the focus when its dialog opens, so that screen readers start there. */
export const dialogTitle = (text, className) => h("h2", { class: className, tabindex: -1, autofocus: true }, text);

/** Slides up from the bottom edge. `close` is the label of the button for that. */
export const sheet = ({ key, title, subtitle = null, close, onClose }, ...children) =>
  dialog({ key, title, className: "sheet", onClose },
    h("div", { class: "content" },
      iconButton("close", close, onClose, "close"),
      h("header", null,
        dialogTitle(title, "title-large bold"),
        subtitle && h("p", { class: "body-medium muted" }, subtitle)),
      children));
