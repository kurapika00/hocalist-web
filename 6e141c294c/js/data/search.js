// The counterpart of data/Search.kt.

/**
 * Case-, spacing- and diacritic-insensitive key: "İLMİYE" and "ilmiye", "Çınkır" and "cinkir",
 * "me 301" and "ME301" all produce the same key.
 */
export const searchKey = (text) =>
  text.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{Mn}+/gu, "").replaceAll("ı", "i").replace(/\s+/g, "");
