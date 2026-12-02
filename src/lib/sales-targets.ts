// Monthly sales targets per salesperson.
//
// Source of record: `All sales report AUG from 1-8 till 25-8-2026 all (1).numbers`,
// first Numbers sheet `Report Total Sales `, received 2026-08-28. Values are
// transcribed here rather than read at runtime so the dashboard has no deploy
// dependency on a workbook stored in one person's iCloud Drive.
//
// Two properties of the workbook are load-bearing and must survive any edit:
//
// 1. The displayed `name` is Odoo's current `res.users` name. Where the workbook
//    carries the HR/legal name (`Ahmed Shaaban Ali Muhammad`) or a role suffix
//    (`(website)`), that spelling is an explicit alias. The mapping was checked
//    against live `hr.employee.user_id` on 2026-08-28; it is never fuzzy-guessed.
// 2. A blank target is not zero. Maternity leave and the Operation staff are
//    deliberately untargeted while still producing sales, so `target: null`
//    means "no target published" and is reported as an em dash, while
//    `target: 0` means a real zero (a team leader carrying no personal quota).
// Explicit `.ts` so `node --experimental-strip-types` can run the guard script
// against this module directly, the same way `legacy-datasets.ts` imports.
import { normalizePersonName } from "./person-name.ts";

export interface SalesTarget {
  /** Employee id as written in the workbook — the stable identity across renames. */
  employeeId: string;
  /** Odoo's current salesperson display name. */
  name: string;
  /** HR/workbook spellings that resolve to the same Odoo salesperson. */
  aliases: string[];
  teamLeader: string;
  supervisor: string;
  branch: string;
  /** Monthly target in USD. `null` = deliberately untargeted, not zero. */
  target: number | null;
  note: string;
}

// Plan October - Mahfouz.xlsx, Sheet1 H2:K31 (received 2026-10-03).
// The spreadsheet has two *units* (Bahaa 82,500; Asmaa 75,000) and four
// subordinate teams (Bahaa, Ahmed Saeed, Nader, Asmaa). Preserve the August
// Odoo identities/aliases, but never carry an August quota into October.
const AUGUST_BY_ID = new Map<string, SalesTarget>();
function octoberRow(
  employeeId: string,
  workbookName: string,
  target: number | null,
  teamLeader: string,
  supervisor: string,
  extraAliases: string[] = [],
  note = "",
): SalesTarget {
  const previous = AUGUST_BY_ID.get(employeeId);
  return {
    employeeId,
    name: previous?.name ?? workbookName,
    aliases: [
      ...new Set([
        ...(previous?.aliases ?? []),
        ...(previous && previous.name !== workbookName ? [workbookName] : []),
        ...extraAliases,
      ]),
    ],
    teamLeader,
    supervisor,
    branch: "Egypt",
    target,
    note,
  };
}

/**
 * Targets by month (`YYYY-MM`). Add the next month as a new key; never edit a
 * past month, because achievement for a closed month has already been reported.
 */
export const SALES_TARGETS: Record<string, SalesTarget[]> = {
  "2026-08": [
    // Saudi Branch — Manager: Mahfouz Afify
    {
      employeeId: "335",
      name: "Abdullah Mohsen Abdelhamed Saeed Hassan eljamal",
      aliases: [
        "Abdullah Mohsen Abdul Hamid Saeed Hassan Al-Gamal",
        "Mr.Abdullah Mohsen Abdul Hamid Saeed Hassan Al-Gamal",
        "Abdullah Mohsen Abdul Hamid",
      ],
      teamLeader: "Mahfouz Afify",
      supervisor: "Mahfouz Afify",
      branch: "Saudi Branch",
      target: 10000,
      note: "",
    },

    // Team leader: Bahaa Ramdan — Supervisor: Bahaa Ramadan
    {
      employeeId: "238",
      name: "Sabrin Ebrahim Ali",
      aliases: [],
      teamLeader: "Bahaa Ramdan",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 7364,
      note: "",
    },
    {
      employeeId: "338",
      name: "Basma kamal ali Ibrahim alroby",
      aliases: [],
      teamLeader: "Bahaa Ramdan",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 9000,
      note: "",
    },
    {
      employeeId: "482",
      name: "Mr.Mohamad Abdullah Mohamad Mohsen",
      aliases: [],
      teamLeader: "Bahaa Ramdan",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 9000,
      note: "",
    },
    {
      employeeId: "503",
      name: "Menna Tullah Mustafa Ali Mustafa",
      aliases: [],
      teamLeader: "Bahaa Ramdan",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 9000,
      note: "",
    },
    {
      employeeId: "606",
      name: "Eslam Khaled Abdelmonem",
      aliases: [],
      teamLeader: "Bahaa Ramdan",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 9000,
      note: "",
    },
    {
      employeeId: "346",
      name: "Sherif Waleed Ahmed Mohamed",
      aliases: [],
      teamLeader: "Bahaa Ramdan",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 9000,
      note: "",
    },
    {
      employeeId: "630",
      name: "Yasmin Gaber Farghaly",
      aliases: [],
      teamLeader: "Bahaa Ramdan",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 4912,
      note: "",
    },

    // Team leader: Ahmed Saeed — Supervisor: Bahaa Ramadan
    {
      employeeId: "595",
      name: "Ahmed Saeed Ahmed Ibrahim",
      aliases: [],
      teamLeader: "Ahmed Saeed",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 4000,
      note: "",
    },
    {
      employeeId: "633",
      name: "Mariam Said Abdelfatah",
      aliases: [],
      teamLeader: "Ahmed Saeed",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 3000,
      note: "",
    },
    {
      employeeId: "635",
      name: "Mustafa Reda Abdelglel",
      aliases: [],
      teamLeader: "Ahmed Saeed",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 3000,
      note: "",
    },

    // Team leader: Hady Mahmoud Fahmy — Supervisor: Bahaa Ramadan
    {
      employeeId: "319",
      name: "Hady Mahmnoud Fahmy Elhenawy",
      aliases: [],
      teamLeader: "Hady Mahmoud Fahmy",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 3000,
      note: "",
    },
    {
      employeeId: "602",
      name: "Hessein Mohamed Abdullah",
      aliases: [],
      teamLeader: "Hady Mahmoud Fahmy",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 7773,
      note: "",
    },
    {
      employeeId: "637",
      name: "Moaz Ali Mohammed",
      aliases: [],
      teamLeader: "Hady Mahmoud Fahmy",
      supervisor: "Bahaa Ramadan",
      branch: "Egypt",
      target: 1904,
      note: "",
    },

    // Team leader: Nader Aziz — Supervisor: Asmaa Fathy
    {
      employeeId: "292",
      // Workbook/HR name → live Odoo user, verified through hr.employee.user_id.
      name: "Ahmed El-Shiekh",
      aliases: ["Ahmed Shaaban Ali Muhammad"],
      teamLeader: "Nader Aziz",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: 4000,
      note: "",
    },
    {
      employeeId: "558",
      name: "Dalia Mohamed Abdelfattah Ibrahim",
      aliases: [],
      teamLeader: "Nader Aziz",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: 6000,
      note: "",
    },
    {
      employeeId: "378",
      name: "AHMED FAROUK",
      aliases: [
        "Ahmed Farouk Mohamed Mohamed Abdel Dayem",
        "Mr.Ahmed Farouk Mohamed Mohamed Abdel Dayem",
        "Ahmed Farouk Mohamed Mohamed",
      ],
      teamLeader: "Nader Aziz",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: 6000,
      note: "",
    },
    {
      employeeId: "631",
      name: "Ahmed Ehab Hosny Ahmed",
      aliases: [],
      teamLeader: "Nader Aziz",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: 6000,
      note: "",
    },
    {
      employeeId: "619",
      name: "Hazem Talat",
      aliases: ["Hazem talaat", "Hazem Taalat Abdel Azem"],
      teamLeader: "Nader Aziz",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: 6000,
      note: "",
    },
    {
      employeeId: "632",
      name: "Mahmoud Hassan Elsayed Amer",
      aliases: ["mahmoud hassan elsayed amer (website)"],
      teamLeader: "Nader Aziz",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: 12000,
      note: "مبيعات الموقع",
    },
    {
      employeeId: "418",
      name: "Nader Aziz",
      aliases: ["Mr.Nader Refaat Aziz Naguib", "Nader Refaat Aziz Naguib"],
      teamLeader: "Nader Aziz",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: null,
      note: "لا يوجد تارجت شخصي منشور في الشيت المحدّث",
    },
    {
      employeeId: "457",
      name: "Mennatallah walid",
      aliases: ["Mennatallah walid Mohamed Fathy", "Miss.Mennatallah walid Mohamed Fathy"],
      teamLeader: "Nader Aziz",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: null,
      note: "أجازة وضع",
    },

    // Nesting team: Asmaa Fathy
    {
      employeeId: "638",
      name: "Mahmoud Mohamed Mahmoud",
      aliases: [],
      teamLeader: "Asmaa Fathy",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: 2323,
      note: "",
    },
    {
      employeeId: "235",
      name: "Mohamed Sami Mahmoud Abdel Hamid",
      aliases: ["Mr.Muhammad Samy Mahmoud Abdel Hamid"],
      teamLeader: "Asmaa Fathy",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: 3000,
      note: "",
    },
    {
      employeeId: "597",
      name: "Mohamed Ehab Fathy",
      aliases: ["محمد إيهاب فتحي", "mohamed.ehab@engosoft.com"],
      teamLeader: "Asmaa Fathy",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: null,
      note: "أضيف إلى فريق المبيعات من سبتمبر 2026؛ لا يوجد له تارجت أغسطس منشور",
    },
    {
      // Sara already has paid sales in Odoo, but management has not published
      // a personal quota for her. Keep the email as the stable identity until
      // the HR employee id is supplied, and show her revenue without inventing
      // a target value.
      employeeId: "sara.abdullah@engosoft.com",
      name: "Sara Abdullah Ahmed",
      aliases: ["sara.abdullah@engosoft.com"],
      teamLeader: "Asmaa Fathy",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: null,
      note: "مبيعات ضمن فريق أسماء فتحي؛ لا يوجد تارجت شخصي منشور",
    },

    // Website salespeople listed separately in the workbook. The report calls
    // employee 381 “Direct Website”; Odoo's linked user is Amira.
    {
      employeeId: "381",
      name: "Amira Muhammad Salah al-Din Awad",
      aliases: ["Direct Website"],
      teamLeader: "Website",
      supervisor: "Asmaa Fathy",
      branch: "Egypt",
      target: null,
      note: "مبيعات الموقع بدون تارجت منشور",
    },

    // Operation — Mahfouz Afify. They produce sales but carry no quota, so they
    // must appear with an explicit reason instead of looking like a data gap.
    // Odoo shortens several of these names, so the aliases matter here too:
    // without them an Operation seller reads as "no target published" instead
    // of "deliberately untargeted", which are very different answers.
    ...(
      [
        ["642", "Ahmed Alaa Sayed Mostafa", []],
        ["303", "Ahmed Hesham", ["Ahmed Hisham Abdel kader Mohamed Abdel Moneim"]],
        ["244", "Ramy Emad", ["Rami Emad Al-Sayed Fathi Al-Sayed Mohamed"]],
        ["472", "Wafaa Ahmed Adel Ahmed", []],
        ["399", "mennaallah magdy", ["Menna Tullah Magdy Saleh Mahmoud"]],
        ["417", "Abdulrahman Adel", ["Abdul Rahman Adel Ali Hassan"]],
        ["261", "Abdulrahman Tareq Abdullwahab", ["Abdul Rahman Tarik Abdul Wahab"]],
        ["529", "Mahmoud Abdel Naser sayed Mahmoud", []],
        ["350", "Asmaa Fathy", ["Asmaa Fathi Saleh Abdel Rahman"]],
      ] as const
    ).map(([employeeId, name, aliases]): SalesTarget => ({
      employeeId,
      name,
      aliases: [...aliases],
      teamLeader: "Operation",
      supervisor: "Mahfouz Afify",
      branch: "Egypt",
      target: null,
      note: "موظفي العمليات ليهم مبيعات وليس لهم تارجت",
    })),
  ],
};

for (const row of SALES_TARGETS["2026-08"]) AUGUST_BY_ID.set(row.employeeId, row);
const OCTOBER_PUBLISHED: SalesTarget[] = [
  // Bahaa's unit: 63,000 direct + 19,500 under Ahmed Saeed = 82,500.
  octoberRow("338", "Basma kamal ali Ibrahim alroby", 9000, "Bahaa Ramadan", "Bahaa Ramadan"),
  octoberRow("346", "Sherif Waleed Ahmed Mohamed", 9000, "Bahaa Ramadan", "Bahaa Ramadan"),
  octoberRow("606", "Eslam Khaled Abdelmonem", 9000, "Bahaa Ramadan", "Bahaa Ramadan"),
  octoberRow("503", "Menna Tullah Mustafa Ali Mustafa", 9000, "Bahaa Ramadan", "Bahaa Ramadan"),
  octoberRow("319", "Hady Mahmnoud Fahmy Elhenawy", 9000, "Bahaa Ramadan", "Bahaa Ramadan"),
  octoberRow("482", "Mr.Mohamad Abdullah Mohamad Mohsen", 9000, "Bahaa Ramadan", "Bahaa Ramadan"),
  octoberRow("238", "Sabrin Ebrahim Ali", 9000, "Bahaa Ramadan", "Bahaa Ramadan"),
  octoberRow("630", "Yasmin Gaber Farghaly", 9000, "Ahmed Saeed", "Bahaa Ramadan"),
  octoberRow("602", "Hessein Mohamed Abdullah", 7500, "Ahmed Saeed", "Bahaa Ramadan"),
  octoberRow("635", "Mustafa Reda Abdelglel", 3000, "Ahmed Saeed", "Bahaa Ramadan"),
  // Asmaa's unit: 51,000 under Nader + 24,000 direct = 75,000.
  octoberRow("558", "Dalia Mohamed Abdelfattah Ibrahim", 9000, "Nader Aziz", "Asmaa Fathy"),
  octoberRow(
    "632",
    "mahmoud hassan elsayed amer - Website",
    9000,
    "Nader Aziz",
    "Asmaa Fathy",
    ["mahmoud hassan elsayed amer (website)"],
    "مبيعات الموقع",
  ),
  octoberRow("619", "Hazem talaat", 7500, "Nader Aziz", "Asmaa Fathy"),
  octoberRow("631", "Ahmed Ehab hosny ahmed", 7500, "Nader Aziz", "Asmaa Fathy"),
  octoberRow("597", "Mohamed Ehab Fathy", 6000, "Nader Aziz", "Asmaa Fathy"),
  octoberRow("292", "Ahmed Shaaban Ali Muhammad", 6000, "Nader Aziz", "Asmaa Fathy"),
  octoberRow("457", "Mennatallah walid Mohamed Fathy", 6000, "Nader Aziz", "Asmaa Fathy"),
  octoberRow("378", "Ahmed Farouk Mohamed Mohamed", 6000, "Asmaa Fathy", "Asmaa Fathy"),
  octoberRow("235", "Mohamed Sami Mahmoud", 3000, "Asmaa Fathy", "Asmaa Fathy"),
  octoberRow(
    "sara.abdullah@engosoft.com",
    "Sara Abdullah Ahmed",
    3000,
    "Asmaa Fathy",
    "Asmaa Fathy",
  ),
  octoberRow(
    "workbook:mazen-ahmed-mahmoud",
    "Mazen Ahmed Mahmoud",
    3000,
    "Asmaa Fathy",
    "Asmaa Fathy",
    ["Mazen Ahmed"],
    "Odoo employee ID not published in workbook",
  ),
  octoberRow(
    "335",
    "Abdullah Mohsen Abdul Hamid - Website",
    9000,
    "Asmaa Fathy",
    "Asmaa Fathy",
    ["Abdullah Mohsen Abdul Hamid"],
    "مبيعات الموقع",
  ),
  // Explicit zeros in the workbook are not missing targets.
  octoberRow(
    "workbook:ahmed-salah-aboyazed",
    "Ahmed Salah Aboyazed Hassan",
    0,
    "Asmaa Fathy",
    "Asmaa Fathy",
    ["ahmed.salah@engosoft.com"],
  ),
  octoberRow(
    "workbook:abdelrahman-abdelhamid",
    "Abdelrahman Abdelhamid Nasreldin",
    0,
    "Asmaa Fathy",
    "Asmaa Fathy",
    ["abdelrahman.hamouda@engosoft.com"],
  ),
  octoberRow("workbook:solaf-ali", "Solaf Ali Mostafa Kamal", 0, "Asmaa Fathy", "Asmaa Fathy", [
    "solaf.ali@engosoft.com",
  ]),
  octoberRow("workbook:radwa-samah", "Radwa Samah Salem", 0, "Asmaa Fathy", "Asmaa Fathy", [
    "RADWA SAMEH SALEM",
    "radwa.sameh@engosoft.com",
  ]),
];
// Previously known staff absent from October's published plan remain visible
// to sales analysis, but cannot inherit an old target.
const octoberIds = new Set(OCTOBER_PUBLISHED.map((row) => row.employeeId));
SALES_TARGETS["2026-10"] = [
  ...OCTOBER_PUBLISHED,
  ...SALES_TARGETS["2026-08"]
    .filter((row) => !octoberIds.has(row.employeeId))
    .map((row) => ({
      ...row,
      aliases: [...row.aliases],
      target: null,
      note: "غير مدرج بتارجت في خطة أكتوبر",
    })),
];

// AAA.xlsx, Sheet1 A1:D28, received 2026-11-05. Names resolve only through
// the already verified October employee IDs/aliases, never fuzzy matching.
// 23 published people; 54,000 + 26,500 + 45,000 + 8,000 + 6,000 = 139,500 USD.
const NOVEMBER_PLAN: [string, number, string, string][] = [
  ["338", 9000, "Bahaa Ramadan", "Bahaa Ramadan"],
  ["346", 9000, "Bahaa Ramadan", "Bahaa Ramadan"],
  ["606", 9000, "Bahaa Ramadan", "Bahaa Ramadan"],
  ["503", 9000, "Bahaa Ramadan", "Bahaa Ramadan"],
  ["482", 9000, "Bahaa Ramadan", "Bahaa Ramadan"],
  ["238", 9000, "Bahaa Ramadan", "Bahaa Ramadan"],
  ["630", 9000, "Ahmed Saeed", "Bahaa Ramadan"],
  ["602", 7500, "Ahmed Saeed", "Bahaa Ramadan"],
  ["635", 6000, "Ahmed Saeed", "Bahaa Ramadan"],
  ["sara.abdullah@engosoft.com", 2000, "Ahmed Saeed", "Bahaa Ramadan"],
  ["workbook:radwa-samah", 2000, "Ahmed Saeed", "Bahaa Ramadan"],
  ["558", 9000, "Nader Aziz", "Asmaa Fathy"],
  ["632", 9000, "Nader Aziz", "Asmaa Fathy"],
  ["619", 7500, "Nader Aziz", "Asmaa Fathy"],
  ["631", 7500, "Nader Aziz", "Asmaa Fathy"],
  ["597", 6000, "Nader Aziz", "Asmaa Fathy"],
  ["235", 6000, "Nader Aziz", "Asmaa Fathy"],
  ["292", 4000, "Nader Aziz Resale", "Asmaa Fathy"],
  ["378", 4000, "Nader Aziz Resale", "Asmaa Fathy"],
  ["workbook:ahmed-salah-aboyazed", 2000, "Asmaa Fathy", "Asmaa Fathy"],
  ["workbook:abdelrahman-abdelhamid", 2000, "Asmaa Fathy", "Asmaa Fathy"],
  ["workbook:solaf-ali", 2000, "Asmaa Fathy", "Asmaa Fathy"],
  ["335", 0, "Asmaa Fathy", "Asmaa Fathy"],
];
const novemberIds = new Set(NOVEMBER_PLAN.map(([id]) => id));
const octoberById = new Map(SALES_TARGETS["2026-10"].map((row) => [row.employeeId, row]));
SALES_TARGETS["2026-11"] = [
  ...NOVEMBER_PLAN.map(([employeeId, target, teamLeader, supervisor]): SalesTarget => {
    const previous = octoberById.get(employeeId);
    if (!previous) throw new Error(`November employee missing verified identity: ${employeeId}`);
    return {
      ...previous,
      aliases: [...previous.aliases],
      target,
      teamLeader,
      supervisor,
      note: "خطة نوفمبر — AAA.xlsx، Sheet1 A1:D28",
    };
  }),
  // Staff absent from the supplied plan remain searchable, but have no
  // invented November quota or assumed November org assignment.
  ...SALES_TARGETS["2026-10"]
    .filter((row) => !novemberIds.has(row.employeeId))
    .map((row) => ({
      ...row,
      aliases: [...row.aliases],
      target: null,
      teamLeader: "",
      supervisor: "",
      note: "غير مدرج في خطة نوفمبر — AAA.xlsx؛ لا يوجد تارجت أو توزيع فريق منشور",
    })),
];

// December Plan - Mahfouz.xlsx, "Dec Plan" A2:E30. The detailed roster and
// declared team/unit subtotals reconcile to $127,000. The tier estimate at J5
// uses $8,000 rather than the $10,000 Website quota separately set in B18.
const DECEMBER_CERTIFICATES = "CFM · PMP · RMP · CMRP";
const DECEMBER_TECHNICAL = "Décor · BIM · Automotive";
const DECEMBER_PLAN: [string, number, string, string, string][] = [
  ["338", 8000, "Bahaa Ramadan", "Bahaa Ramadan", DECEMBER_CERTIFICATES],
  ["346", 8000, "Bahaa Ramadan", "Bahaa Ramadan", DECEMBER_CERTIFICATES],
  ["606", 8000, "Bahaa Ramadan", "Bahaa Ramadan", DECEMBER_CERTIFICATES],
  ["503", 8000, "Bahaa Ramadan", "Bahaa Ramadan", DECEMBER_CERTIFICATES],
  ["238", 8000, "Bahaa Ramadan", "Bahaa Ramadan", DECEMBER_CERTIFICATES],
  ["482", 4500, "Bahaa Ramadan", "Bahaa Ramadan", DECEMBER_TECHNICAL],
  ["630", 8000, "Ahmed Saeed", "Bahaa Ramadan", DECEMBER_CERTIFICATES],
  ["602", 4500, "Ahmed Saeed", "Bahaa Ramadan", DECEMBER_TECHNICAL],
  ["635", 4500, "Ahmed Saeed", "Bahaa Ramadan", DECEMBER_TECHNICAL],
  ["sara.abdullah@engosoft.com", 4500, "Ahmed Saeed", "Bahaa Ramadan", DECEMBER_TECHNICAL],
  // Management correction after publication: return Solaf to Asmaa's team.
  ["workbook:solaf-ali", 4500, "Asmaa Fathy", "Asmaa Fathy", DECEMBER_TECHNICAL],
  ["workbook:radwa-samah", 4500, "Ahmed Saeed", "Bahaa Ramadan", DECEMBER_TECHNICAL],
  ["558", 8000, "Nader Aziz", "Asmaa Fathy", DECEMBER_CERTIFICATES],
  ["632", 10000, "Nader Aziz", "Asmaa Fathy", `Website · ${DECEMBER_CERTIFICATES}`],
  ["619", 8000, "Nader Aziz", "Asmaa Fathy", DECEMBER_CERTIFICATES],
  ["631", 8000, "Nader Aziz", "Asmaa Fathy", DECEMBER_CERTIFICATES],
  ["597", 4500, "Nader Aziz", "Asmaa Fathy", DECEMBER_TECHNICAL],
  ["235", 4500, "Nader Aziz", "Asmaa Fathy", DECEMBER_TECHNICAL],
  ["292", 4500, "Nader Aziz", "Asmaa Fathy", DECEMBER_TECHNICAL],
  ["378", 4500, "Nader Aziz", "Asmaa Fathy", DECEMBER_TECHNICAL],
  ["workbook:ahmed-salah-aboyazed", 0, "Asmaa Fathy", "Asmaa Fathy", "Resale"],
  ["4290", 0, "Asmaa Fathy", "Asmaa Fathy", "Resale"],
  ["642", 0, "Asmaa Fathy", "Asmaa Fathy", "Resale"],
  ["335", 0, "Asmaa Fathy", "Asmaa Fathy", "2 leads per day"],
];
const decemberIds = new Set(DECEMBER_PLAN.map(([id]) => id));
const decemberBasis = new Map(SALES_TARGETS["2026-11"].map((row) => [row.employeeId, row]));
// Exact workbook name matched active hr.employee 4290. No linked Odoo login.
decemberBasis.set(
  "4290",
  octoberRow("4290", "Ziad Ashraf Abdelwahab", 0, "Asmaa Fathy", "Asmaa Fathy"),
);
SALES_TARGETS["2026-12"] = [
  ...DECEMBER_PLAN.map(([employeeId, target, teamLeader, supervisor, scope]): SalesTarget => {
    const previous = decemberBasis.get(employeeId);
    if (!previous) throw new Error(`December employee missing verified identity: ${employeeId}`);
    return {
      ...previous,
      aliases: [
        ...new Set([
          ...previous.aliases,
          ...(employeeId === "632" ? ["Mahmoud Hassan Elsayed Amer - Website"] : []),
        ]),
      ],
      target,
      teamLeader,
      supervisor,
      note: `December Plan - Mahfouz.xlsx · Dec Plan · ${scope}${
        employeeId === "workbook:solaf-ali" ? " · تصحيح إداري: فريق أسماء فتحي" : ""
      }`,
    };
  }),
  ...SALES_TARGETS["2026-11"]
    .filter((row) => !decemberIds.has(row.employeeId))
    .map((row) => ({
      ...row,
      aliases: [...row.aliases],
      target: null,
      teamLeader: "",
      supervisor: "",
      note: "غير مدرج في خطة ديسمبر؛ لا يوجد تارجت أو توزيع فريق منشور",
    })),
];

/**
 * A month-keyed set of quotas. The seed below is the default; the server merges
 * PostgreSQL overrides on top and passes the result in, so every function here
 * stays pure and directly testable.
 */
export type TargetSource = Record<string, SalesTarget[]>;

/** Months that carry a published target, oldest first. */
export function targetMonths(source: TargetSource = SALES_TARGETS): string[] {
  return Object.keys(source).sort();
}

/** A real calendar month, shared by the API and the month-creation UI. */
export function isTargetMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export interface MonthlyTargetRoster {
  /** The month the manager asked to view or prepare. */
  month: string;
  /** Whether this month is already stored/published as its own roster. */
  exists: boolean;
  /** The prior roster copied only as a starting point for a new month. */
  basisMonth: string;
  /** Detached rows: editing a draft must never mutate a historic month. */
  rows: SalesTarget[];
}

const cloneTarget = (row: SalesTarget): SalesTarget => ({ ...row, aliases: [...row.aliases] });

/**
 * Resolve a month without inventing a target history.
 *
 * A new month begins with the newest earlier roster as an explicitly labelled
 * draft. Saving it writes a complete, independent monthly roster, so changing
 * September can never change the already-reported August achievement.
 */
export function targetRosterForMonth(
  month: string,
  source: TargetSource = SALES_TARGETS,
): MonthlyTargetRoster {
  const months = targetMonths(source);
  const current = source[month];
  if (current?.length) {
    return { month, exists: true, basisMonth: month, rows: current.map(cloneTarget) };
  }

  const basisMonth = months.filter((candidate) => candidate < month).at(-1) ?? months.at(-1) ?? "";
  return {
    month,
    exists: false,
    basisMonth,
    rows: (source[basisMonth] ?? []).map(cloneTarget),
  };
}

/** Every spelling that must resolve to this person. */
export function targetNameKeys(entry: SalesTarget): string[] {
  return [...new Set([entry.name, ...entry.aliases].map(normalizePersonName).filter(Boolean))];
}

/**
 * Normalized name → target, for one month. A name declared twice in the same
 * month is a workbook error: the first entry wins and the duplicate is returned
 * so the caller can surface it rather than silently overwriting a quota.
 */
export function targetIndexForMonth(
  month: string,
  source: TargetSource = SALES_TARGETS,
): {
  byName: Map<string, SalesTarget>;
  duplicates: string[];
} {
  const byName = new Map<string, SalesTarget>();
  const duplicates: string[] = [];
  for (const entry of source[month] ?? []) {
    for (const key of targetNameKeys(entry)) {
      if (byName.has(key)) {
        duplicates.push(entry.name);
        continue;
      }
      byName.set(key, entry);
    }
  }
  return { byName, duplicates };
}

export interface PersonTargets {
  /** The newest month's entry, used for the label, team and note. */
  entry: SalesTarget;
  /** One row per published month, whether or not that month sets a number. */
  monthly: { month: string; target: number | null }[];
}

/**
 * Every person who appears in any published month, keyed by normalized name and
 * by each declared alias, so a lookup by the Odoo spelling finds them.
 */
export function targetsByPerson(source: TargetSource = SALES_TARGETS): {
  byName: Map<string, PersonTargets>;
  duplicates: string[];
} {
  const byEmployee = new Map<string, PersonTargets>();
  const duplicates: string[] = [];
  for (const month of targetMonths(source)) {
    const seen = new Set<string>();
    for (const entry of source[month] ?? []) {
      if (seen.has(entry.employeeId)) {
        duplicates.push(`${entry.name} (${month})`);
        continue;
      }
      seen.add(entry.employeeId);
      const existing = byEmployee.get(entry.employeeId);
      if (existing) {
        // Months are walked oldest first, so the last write is the newest entry.
        existing.entry = entry;
        existing.monthly.push({ month, target: entry.target });
      } else {
        byEmployee.set(entry.employeeId, {
          entry,
          monthly: [{ month, target: entry.target }],
        });
      }
    }
  }

  const byName = new Map<string, PersonTargets>();
  for (const person of byEmployee.values()) {
    for (const key of targetNameKeys(person.entry)) {
      const clash = byName.get(key);
      if (clash && clash.entry.employeeId !== person.entry.employeeId) {
        duplicates.push(`${person.entry.name} ↔ ${clash.entry.name}`);
        continue;
      }
      byName.set(key, person);
    }
  }
  return { byName, duplicates };
}

/* --- calendar helpers ------------------------------------------------------ */

/** Days in a calendar month, from its `YYYY-MM` key. */
export function daysInMonth(month: string): number {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return 0;
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

export function monthStart(month: string): string {
  return `${month}-01`;
}

export function monthEnd(month: string): string {
  return `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
}

/**
 * Fraction of `month` covered by the window, 0–1. An open-ended side means the
 * whole month on that side, which is what `range=all` should mean.
 */
export function monthCoverage(month: string, from?: string, to?: string): number {
  const total = daysInMonth(month);
  if (!total) return 0;
  const start = from && from > monthStart(month) ? from : monthStart(month);
  const end = to && to < monthEnd(month) ? to : monthEnd(month);
  if (end < start) return 0;
  const days =
    Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) +
    1;
  if (!Number.isFinite(days) || days <= 0) return 0;
  return Math.min(1, days / total);
}

/** Every `YYYY-MM` the window touches. Undefined bounds fall back to `fallback`. */
export function monthsInWindow(
  from: string | undefined,
  to: string | undefined,
  fallback: string[],
): string[] {
  if (!from || !to) return [...fallback].sort();
  const first = from.slice(0, 7);
  const last = to.slice(0, 7);
  if (first > last) return [];
  const months: string[] = [];
  let [year, month] = first.split("-").map(Number);
  for (let guard = 0; guard < 240; guard += 1) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    months.push(key);
    if (key >= last) break;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}

export interface WindowTarget {
  /**
   * The quota as management published it, for the months the window covers.
   * This is the number an employee is measured against — it does not shrink
   * because the month is only half over.
   */
  target: number | null;
  /** Months in the window that carry a published target. */
  monthsCovered: string[];
  /**
   * Months the window spans that publish no target at all. A non-empty list
   * means achievement is being measured against part of the period only, so the
   * percentage must be labelled partial rather than presented as the month's
   * result.
   */
  monthsMissing: string[];
  /** True when every month the window spans publishes a target. */
  complete: boolean;
}

/**
 * A monthly quota measured against an arbitrary dashboard window.
 *
 * `target` is the published quota, whole, and it is what achievement divides by,
 * because "did he hit his $9,000?" is the question managers are asking.
 *
 * An earlier version prorated it by the days the window covers, so that a
 * half-month was measured against half a quota. That divided 16 days of revenue
 * by 16 days of quota and reported 141.5% for an employee who had collected
 * $6,573 of $9,000 — 73%. The quota does not shrink because the month is only
 * half over.
 */
export function windowTarget(
  monthlyTargets: { month: string; target: number | null }[],
  from?: string,
  to?: string,
): WindowTarget {
  const published = monthlyTargets.filter((row) => row.target !== null);
  const spanned = monthsInWindow(
    from,
    to,
    published.map((row) => row.month),
  );
  const spannedSet = new Set(spanned);
  const covered = published.filter(
    (row) => spannedSet.has(row.month) && monthCoverage(row.month, from, to) > 0,
  );
  if (!covered.length) {
    return { target: null, monthsCovered: [], monthsMissing: spanned, complete: false };
  }
  const publishedMonths = new Set(published.map((row) => row.month));
  const coverages = covered.map((row) => monthCoverage(row.month, from, to));
  return {
    target: covered.reduce((sum, row) => sum + (row.target ?? 0), 0),
    monthsCovered: covered.map((row) => row.month),
    monthsMissing: spanned.filter((month) => !publishedMonths.has(month)),
    complete: spanned.every((month) => publishedMonths.has(month)),
  };
}
