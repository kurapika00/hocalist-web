import { h } from "./dom.js";

/** A link that opens a new email with everything filled in. */
export const mailtoUrl = (address, subject, body) =>
  `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

async function copy(event, address, onCopied) {
  const shown = event.currentTarget.previousElementSibling;
  try {
    await navigator.clipboard.writeText(address);
    onCopied();
  } catch {
    getSelection().selectAllChildren(shown); // Not allowed to copy, so this leaves only that to the user.
  }
}

/** For questions and for professors who want their name removed: write an email or copy the address. */
export const contactCard = ({ t }, { isCopied, onCopied }) =>
  h("section", { class: "card contact" },
    h("h3", { class: "title-small semibold" }, t("contact_title")),
    h("p", { class: "body-medium" }, t("contact_intro")),
    h("div", { class: "title" },
      h("address", { class: "body-small" }, t("contact_email")),
      h("button", { class: "button outlined label-large", type: "button", onclick: (event) => copy(event, t("contact_email"), onCopied) },
        t("contact_copy"))),
    // Shown here, because a message at the bottom of the screen would be behind the sheet.
    isCopied && h("p", { class: "body-medium tertiary-text", role: "alert" }, t("contact_copied")),
    h("a", { class: "button filled label-large", href: mailtoUrl(t("contact_email"), t("contact_subject"), t("contact_body")) },
      t("contact_send")));
