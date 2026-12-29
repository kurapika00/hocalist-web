// The counterpart of ui/CatalogTexts.kt.
//
// The list of professors is in Turkish only. Its departments and titles are translated here, where they
// are shown, so that searching, filtering and suggestions keep working with the names in the list.

const DEPARTMENTS = {
  "Ortak Dersler": "department_common",
  "İngilizce Hazırlık": "department_english_prep",
  "Bilgisayar Mühendisliği": "department_computer",
  "Biyomühendislik": "department_bioengineering",
  "Elektrik-Elektronik Mühendisliği": "department_electrical",
  "Endüstri Mühendisliği": "department_industrial",
  "İnşaat Mühendisliği": "department_civil",
  "Makine Mühendisliği": "department_mechanical",
  "Malzeme Bilimi ve Nanoteknoloji": "department_materials",
  "Moleküler Biyoloji ve Genetik": "department_molecular_biology",
  "İşletme": "department_business",
  "Psikoloji": "department_psychology",
  "Ekonomi / Seçmeli": "department_economics",
  "Mimarlık / Seçmeli": "department_architecture",
  "Siyaset Bilimi / Seçmeli": "department_political_science",
  "DSBE (Lisansüstü)": "department_dsbe",
  "ECE (Lisansüstü)": "department_ece",
};

/** None of them starts with another one. A "Dr." after them stays, and "Prof." is the same in both languages. */
const TITLES = {
  "Doç.": "academic_title_associate_professor",
  "Dr. Öğr. Üyesi": "academic_title_assistant_professor",
  "Öğr. Gör.": "academic_title_lecturer",
  "Arş. Gör.": "academic_title_research_assistant",
};

/** The list can get a new department without a new site; that one is shown as it is in the list. */
export const departmentText = ({ t }, department) =>
  (Object.hasOwn(DEPARTMENTS, department) ? t(DEPARTMENTS[department]) : department);

/** The full name with its academic title in the language shown. */
export function professorNameText({ t }, name) {
  const title = Object.keys(TITLES).find((it) => name.startsWith(`${it} `));
  return title ? t(TITLES[title]) + name.slice(title.length) : name;
}
