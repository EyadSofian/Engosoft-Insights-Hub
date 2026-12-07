export type MediaPlanStatus = "approved" | "draft";

export type MediaPlanDeliverableCategory =
  "website" | "paid_media" | "landing_page" | "webinar" | "creative" | "organic" | "other";

export type MediaPlanDeliverableMetric =
  | "leads"
  | "visits"
  | "submissions"
  | "campaigns"
  | "creatives"
  | "videos"
  | "posts"
  | "registrations"
  | "custom";

/** A management promise with a canonical source for its actual value. */
export interface MediaPlanDeliverable {
  key: string;
  label: string;
  category: MediaPlanDeliverableCategory;
  metric: MediaPlanDeliverableMetric;
  target: number;
  unit: string;
  actualSource: string;
  matchTerms?: string[];
}

export interface MediaPlanCourseTarget {
  /** Stable editor id. Custom courses are allowed for future monthly plans. */
  key: string;
  label: string;
  targetLeads: number;
  targetCpl: number;
  /** Explicit source allocation; may differ from the rounded target CPL. */
  budgetUsd?: number;
  owners: string[];
  /** Extra campaign/course-name fragments used when linking live delivery. */
  matchTerms?: string[];
}

export interface MediaPlanActivityBudget {
  key: string;
  label: string;
  budgetUsd: number;
  owners?: string[];
  /** Optional delivery promise; legacy budget-only activities remain valid. */
  category?: MediaPlanDeliverableCategory;
  metric?: MediaPlanDeliverableMetric;
  target?: number;
  unit?: string;
  actualSource?: string;
  /** A month-to-date figure entered by an authorized editor when no API exists. */
  reportedActual?: number;
  matchTerms?: string[];
}

export interface MonthlyMediaPlan {
  month: string;
  status: MediaPlanStatus;
  basisMonth?: string;
  leadTarget: number;
  paidLeadTarget: number;
  organicWebinarLeadTarget: number;
  leadGenerationBudgetUsd: number;
  /** Source-wide envelope when the split between lead-gen and other work is unknown. */
  overallMarketingBudgetUsd?: number;
  salesTargetUsd: number;
  courses: MediaPlanCourseTarget[];
  additionalActivities: MediaPlanActivityBudget[];
}

const AUGUST_COURSES: MediaPlanCourseTarget[] = [
  { key: "cfm", label: "CFM", targetLeads: 1_000, targetCpl: 7, owners: ["Sayed"] },
  {
    key: "interior",
    label: "Interior / Decor",
    targetLeads: 1_000,
    targetCpl: 3.5,
    owners: ["Shazly", "Sayed"],
  },
  { key: "pmp", label: "PMP", targetLeads: 500, targetCpl: 6, owners: ["Sayed"] },
  { key: "cmrp", label: "CMRP", targetLeads: 500, targetCpl: 5, owners: ["Sayed"] },
  {
    key: "bim",
    label: "BIM",
    targetLeads: 500,
    targetCpl: 3.5,
    owners: ["Shazly", "Sayed"],
  },
  {
    key: "automotive",
    label: "Automotive",
    targetLeads: 500,
    targetCpl: 3.5,
    owners: ["Shazly"],
  },
];

const ADDITIONAL_ACTIVITIES: MediaPlanActivityBudget[] = [
  {
    key: "website",
    label: "Website campaigns",
    budgetUsd: 3_000,
    category: "website",
    metric: "leads",
    target: 200,
    unit: "leads",
    actualSource: "website_crm_leads",
    matchTerms: ["web", "website", "web con", "web sign", "signup"],
  },
  {
    key: "webinar",
    label: "Webinar promotion",
    budgetUsd: 500,
    category: "webinar",
    metric: "leads",
    target: 1_000,
    unit: "leads",
    actualSource: "webinar_crm_leads",
    matchTerms: ["webinar"],
  },
  { key: "youtube", label: "YouTube", budgetUsd: 250, matchTerms: ["youtube"] },
  {
    key: "branding",
    label: "Social media branding",
    budgetUsd: 250,
    category: "creative",
    metric: "creatives",
    target: 25,
    unit: "creatives",
    actualSource: "creative_catalog",
    matchTerms: ["branding", "awareness"],
  },
];

const basePlan = (
  month: string,
  status: MediaPlanStatus,
  basisMonth?: string,
): MonthlyMediaPlan => ({
  month,
  status,
  basisMonth,
  leadTarget: 5_000,
  paidLeadTarget: 4_000,
  organicWebinarLeadTarget: 1_000,
  leadGenerationBudgetUsd: 20_000,
  salesTargetUsd: 150_000,
  courses: AUGUST_COURSES.map((row) => ({ ...row, owners: [...row.owners] })),
  additionalActivities: ADDITIONAL_ACTIVITIES.map((row) => ({
    ...row,
    matchTerms: row.matchTerms ? [...row.matchTerms] : [],
  })),
});

/**
 * August is the approved source plan. September's sales target and 17% overall
 * marketing ceiling were confirmed by management on 2026-10-01. Its course
 * lead targets and activity allocations are still copied August draft values.
 */
export const MEDIA_PLANS: Record<string, MonthlyMediaPlan> = {
  "2026-08": basePlan("2026-08", "approved"),
  "2026-09": {
    ...basePlan("2026-09", "draft", "2026-08"),
    salesTargetUsd: 135_000,
    overallMarketingBudgetUsd: 22_950,
  },
  // Imported from the supplied October image as a DRAFT. The image says
  // 24,700 total leads, but its six course rows sum to 4,176 and the website
  // goal is 3,000. YouTube (300) and branding (500) have no stated unit, so
  // they remain separate custom goals, not inferred leads in KPI denominators.
  "2026-10": {
    month: "2026-10",
    status: "draft",
    paidLeadTarget: 4_176,
    organicWebinarLeadTarget: 0,
    leadTarget: 4_176,
    leadGenerationBudgetUsd: 0,
    overallMarketingBudgetUsd: 27_575,
    salesTargetUsd: 157_500,
    courses: [
      { key: "cfm", label: "CFM", targetLeads: 648, targetCpl: 0, owners: ["Sayed"] },
      { key: "pmp", label: "PMP", targetLeads: 864, targetCpl: 0, owners: ["Sayed"] },
      { key: "cmrp", label: "CMRP", targetLeads: 288, targetCpl: 0, owners: ["Shazly"] },
      {
        key: "interior",
        label: "Décor / Interior",
        targetLeads: 864,
        targetCpl: 0,
        owners: ["Sayed"],
      },
      { key: "bim", label: "BIM", targetLeads: 504, targetCpl: 0, owners: ["Shazly"] },
      { key: "automotive", label: "Auto", targetLeads: 1_008, targetCpl: 0, owners: ["Shazly"] },
    ],
    additionalActivities: [
      {
        key: "website",
        label: "Website leads",
        budgetUsd: 0,
        category: "website",
        metric: "leads",
        target: 3_000,
        unit: "leads",
        actualSource: "website_crm_leads",
        matchTerms: ["website"],
      },
      {
        key: "youtube",
        label: "YouTube",
        budgetUsd: 0,
        category: "organic",
        metric: "custom",
        target: 300,
        unit: "units",
        actualSource: "manual_reported",
        matchTerms: ["youtube"],
      },
      {
        key: "branding",
        label: "Social media branding",
        budgetUsd: 0,
        category: "creative",
        metric: "custom",
        target: 500,
        unit: "units",
        actualSource: "manual_reported",
        matchTerms: ["branding", "awareness"],
      },
    ],
  },
  // November source image has an unresolved $1,000 gap between its envelope
  // and line items. Keep it draft and unallocated, never invent a course split.
  "2026-11": {
    month: "2026-11",
    status: "draft",
    paidLeadTarget: 3_400,
    organicWebinarLeadTarget: 0,
    leadTarget: 3_400,
    leadGenerationBudgetUsd: 19_200,
    overallMarketingBudgetUsd: 23_500,
    salesTargetUsd: 140_000,
    courses: [
      { key: "cfm", label: "CFM", targetLeads: 600, targetCpl: 9, owners: ["Sayed"] },
      { key: "pmp", label: "PMP", targetLeads: 450, targetCpl: 7, owners: ["Sayed"] },
      {
        key: "interior",
        label: "Interior Design",
        targetLeads: 600,
        targetCpl: 6,
        owners: ["Sayed"],
      },
      {
        key: "rmp-capm",
        label: "RMP & CAPM — New Track",
        targetLeads: 150,
        targetCpl: 7,
        owners: ["Shazly"],
        matchTerms: ["rmp", "capm"],
      },
      { key: "cmrp", label: "CMRP", targetLeads: 300, targetCpl: 5, owners: ["Shazly"] },
      {
        key: "automotive",
        label: "Automotive",
        targetLeads: 600,
        targetCpl: 1.6,
        budgetUsd: 1_000,
        owners: ["Shazly"],
      },
      { key: "bim", label: "BIM", targetLeads: 500, targetCpl: 5, owners: ["Sayed"] },
      {
        key: "membership",
        label: "Membership",
        targetLeads: 200,
        targetCpl: 5,
        owners: ["Shazly"],
        matchTerms: ["membership"],
      },
    ],
    additionalActivities: [
      {
        key: "website",
        label: "Website Marketing",
        budgetUsd: 2_000,
        owners: ["Sayed"],
        category: "website",
        matchTerms: ["website", "web con", "web sign", "signup"],
      },
      {
        key: "branding",
        label: "Branding",
        budgetUsd: 300,
        owners: ["Sayed"],
        category: "creative",
        matchTerms: ["branding", "awareness"],
      },
      {
        key: "youtube",
        label: "YouTube",
        budgetUsd: 1_000,
        owners: ["Shazly"],
        category: "paid_media",
        metric: "custom",
        target: 7_000,
        unit: "USD sales",
        actualSource: "manual_reported",
        matchTerms: ["youtube"],
      },
    ],
  },
  // December PDF targets are a fresh plan, not a copy of November. The PDF
  // does not name owners or put YouTube/Website into the course denominator.
  "2026-12": {
    month: "2026-12",
    status: "approved",
    paidLeadTarget: 3_240,
    organicWebinarLeadTarget: 0,
    leadTarget: 3_240,
    leadGenerationBudgetUsd: 19_350,
    overallMarketingBudgetUsd: 21_550,
    salesTargetUsd: 127_000,
    courses: [
      { key: "cfm", label: "CFM", targetLeads: 540, targetCpl: 10, owners: [] },
      { key: "pmp", label: "PMP", targetLeads: 500, targetCpl: 7, owners: [] },
      { key: "rmp", label: "RMP", targetLeads: 100, targetCpl: 7, owners: [] },
      { key: "cmrp", label: "CMRP", targetLeads: 450, targetCpl: 6, owners: [] },
      { key: "interior", label: "Décor (Interior)", targetLeads: 600, targetCpl: 6, owners: [] },
      { key: "bim", label: "BIM", targetLeads: 450, targetCpl: 5, owners: [] },
      { key: "automotive", label: "Automotive", targetLeads: 600, targetCpl: 2, owners: [] },
    ],
    additionalActivities: [
      {
        key: "website",
        label: "Website Unit",
        budgetUsd: 1_500,
        category: "website",
        metric: "custom",
        target: 10_000,
        unit: "USD sales",
        actualSource: "manual_reported",
        matchTerms: ["website", "web con", "web sign", "signup"],
      },
      {
        key: "youtube",
        label: "YouTube · Mechanical & Electrical",
        budgetUsd: 500,
        category: "paid_media",
        metric: "leads",
        target: 100,
        unit: "leads",
        actualSource: "manual_reported",
        matchTerms: ["youtube"],
      },
      {
        key: "branding",
        label: "Branding · TikTok & Instagram",
        budgetUsd: 200,
        category: "organic",
        matchTerms: ["branding", "awareness"],
      },
    ],
  },
};

/** PDF page 2 and course channels, as published; never additional spend. */
export const DECEMBER_2026_SOURCE = {
  filename: "Engosoft_December_2026_Media_Plan--.pdf",
  dailyCourseLeadsApprox: 108,
  courseChannels: [
    {
      key: "cfm",
      channels: ["Meta", "Google Search", "LinkedIn"],
      tests: ["Google Search", "LinkedIn", "Saudi Page"],
    },
    {
      key: "pmp",
      channels: ["Meta", "TikTok", "Google Search"],
      tests: ["TikTok", "Google Search"],
    },
    {
      key: "rmp",
      channels: ["Meta", "TikTok", "Google Search"],
      tests: ["TikTok", "Google Search"],
    },
    { key: "cmrp", channels: ["Meta", "LinkedIn"], tests: ["LinkedIn"] },
    { key: "interior", channels: ["Meta", "TikTok"], tests: ["Saudi Page", "TikTok"] },
    {
      key: "bim",
      channels: ["Meta", "TikTok", "Google Search"],
      tests: ["Google Search", "TikTok"],
    },
    { key: "automotive", channels: ["Meta", "TikTok"], tests: ["TikTok"] },
  ],
  markets: [
    { en: "Saudi Arabia", ar: "السعودية", share: 80, budgetUsd: 15_480 },
    { en: "Qatar", ar: "قطر", share: 10, budgetUsd: 1_935 },
    { en: "Kuwait", ar: "الكويت", share: 10, budgetUsd: 1_935 },
  ],
  qualityTests: [
    {
      name: "TikTok Quality Test",
      courses: "PMP · Décor",
      budgetUsd: 600,
      startDay: 2,
      endDay: 15,
      allocation: "courses",
    },
    {
      name: "Google Search Test",
      courses: "CFM · PMP · BIM",
      budgetUsd: 900,
      startDay: 1,
      endDay: 31,
      allocation: "courses",
    },
    {
      name: "LinkedIn Quality Test",
      courses: "CFM · CMRP",
      budgetUsd: 700,
      startDay: 2,
      endDay: 22,
      allocation: "courses",
    },
    {
      name: "Engosoft Saudi Page Test",
      courses: "CFM · Décor",
      budgetUsd: 1_800,
      startDay: 2,
      endDay: 15,
      allocation: "courses",
    },
    {
      name: "YouTube Mech & Elec Test",
      courses: "Mechanical · Electrical",
      budgetUsd: 500,
      startDay: 2,
      endDay: 29,
      allocation: "youtube",
    },
  ],
  youtubeTargets: [
    { course: "Mechanical", leads: 50 },
    { course: "Electrical", leads: 50 },
  ],
  brandingAllocations: [
    { platform: "TikTok", budgetUsd: 100 },
    { platform: "Instagram", budgetUsd: 100 },
  ],
} as const;

export const OCTOBER_2026_SOURCE = {
  image: "/media-plan/october-2026-source.png",
  statedTotalLeads: 24_700,
  courseLeads: 4_176,
  websiteLeads: 3_000,
  youtubeGoal: 300,
  brandingGoal: 500,
  marketingBudgetUsd: 26_775,
  overallMarketingBudgetUsd: 27_575,
  salesTargetUsd: 157_500,
  staffTotal: 51,
  dailyCourseLeads: 174,
  workingDays: 24,
} as const;

export const mediaPlanMonths = (): string[] =>
  Object.keys(MEDIA_PLANS).sort((a, b) => b.localeCompare(a));

export function mediaPlanForMonth(month?: string): MonthlyMediaPlan {
  const selected = (month && MEDIA_PLANS[month]) || MEDIA_PLANS[mediaPlanMonths()[0]];
  return {
    ...selected,
    courses: selected.courses.map((row) => ({
      ...row,
      owners: [...row.owners],
      matchTerms: row.matchTerms ? [...row.matchTerms] : undefined,
    })),
    additionalActivities: selected.additionalActivities.map((row) => ({
      ...row,
      matchTerms: row.matchTerms ? [...row.matchTerms] : [],
    })),
  };
}

export function plannedCourseBudget(row: MediaPlanCourseTarget): number {
  return row.budgetUsd ?? row.targetLeads * row.targetCpl;
}

export function mediaPlanBudgetSummary(plan: MonthlyMediaPlan) {
  const courses = plan.courses.reduce((sum, row) => sum + plannedCourseBudget(row), 0);
  const activities = plan.additionalActivities.reduce((sum, row) => sum + row.budgetUsd, 0);
  const allocated = courses + activities;
  const total = plan.overallMarketingBudgetUsd ?? plan.leadGenerationBudgetUsd + activities;
  const owners = new Map<string, number>();
  let sharedOrUnassigned = 0;
  for (const row of [
    ...plan.courses.map((course) => ({ ...course, budgetUsd: plannedCourseBudget(course) })),
    ...plan.additionalActivities,
  ]) {
    if (row.owners?.length === 1)
      owners.set(row.owners[0], (owners.get(row.owners[0]) ?? 0) + row.budgetUsd);
    else sharedOrUnassigned += row.budgetUsd;
  }
  return {
    allocated,
    total,
    unallocated: total - allocated,
    sharedOrUnassigned,
    owners: [...owners].map(([owner, budgetUsd]) => ({
      owner,
      budgetUsd,
      share: total > 0 ? budgetUsd / total : null,
    })),
  };
}

const normalized = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Maps live dashboard course labels to the six course targets in the plan. */
export function mediaPlanCourseKey(value: string): MediaPlanCourseTarget["key"] | null {
  const key = normalized(value);
  if (/\bcfm\b|facility management/.test(key)) return "cfm";
  if (/\bcmrp\b|maintenance/.test(key)) return "cmrp";
  if (/\binterior\b|\bdecor\b/.test(key)) return "interior";
  if (/\bpmp\b/.test(key)) return "pmp";
  if (/\bbim\b/.test(key)) return "bim";
  if (/\bautomotive\b|\bauto\b/.test(key)) return "automotive";
  return null;
}

/** Match both the six canonical courses and future editor-added course aliases. */
export function matchMediaPlanCourse(
  targets: MediaPlanCourseTarget[],
  ...values: string[]
): MediaPlanCourseTarget | null {
  for (const value of values) {
    if (!value) continue;
    const canonical = mediaPlanCourseKey(value);
    if (canonical) {
      const target = targets.find((row) => row.key === canonical);
      if (target) return target;
    }

    const candidate = normalized(value);
    if (!candidate) continue;
    for (const target of targets) {
      const terms = [target.key, target.label, ...(target.matchTerms ?? [])]
        .map(normalized)
        .filter(Boolean);
      if (
        terms.some(
          (term) =>
            candidate === term ||
            candidate.includes(` ${term} `) ||
            candidate.startsWith(`${term} `) ||
            candidate.endsWith(` ${term}`),
        )
      ) {
        return target;
      }
    }
  }
  return null;
}

export function matchMediaPlanActivity(
  activities: MediaPlanActivityBudget[],
  ...values: string[]
): MediaPlanActivityBudget | null {
  for (const value of values) {
    const candidate = normalized(value);
    if (!candidate) continue;
    for (const activity of activities) {
      const terms = [activity.key, activity.label, ...(activity.matchTerms ?? [])]
        .map(normalized)
        .filter(Boolean);
      if (
        terms.some(
          (term) =>
            candidate === term ||
            candidate.includes(` ${term} `) ||
            candidate.startsWith(`${term} `) ||
            candidate.endsWith(` ${term}`),
        )
      ) {
        return activity;
      }
    }
  }
  return null;
}

export function nextMediaPlanMonth(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!Number.isInteger(year) || !Number.isInteger(monthNumber)) return "";
  const next = new Date(Date.UTC(year, monthNumber, 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
}

const validMonth = (value: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const boundedNumber = (value: unknown, label: string, max = 1_000_000_000): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > max) {
    throw new Error(`${label} must be a number between 0 and ${max}.`);
  }
  return parsed;
};
const shortText = (value: unknown, label: string, max: number, required = true): string => {
  const parsed = typeof value === "string" ? value.trim() : "";
  if ((required && !parsed) || parsed.length > max) {
    throw new Error(`${label} must be ${required ? "1–" : "at most "}${max} characters.`);
  }
  return parsed;
};
const stringList = (value: unknown, label: string, limit: number): string[] => {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array.`);
  return [...new Set(value.map((item) => shortText(item, label, 100)).filter(Boolean))].slice(
    0,
    limit,
  );
};

/** Validate and detach a plan received from either PostgreSQL or the editor. */
export function normalizeMonthlyMediaPlan(value: unknown): MonthlyMediaPlan {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Media plan must be an object.");
  }
  const raw = value as Record<string, unknown>;
  const month = shortText(raw.month, "month", 7);
  if (!validMonth(month)) throw new Error("month must be YYYY-MM.");
  const basisMonth = shortText(raw.basisMonth, "basisMonth", 7, false);
  if (basisMonth && !validMonth(basisMonth)) throw new Error("basisMonth must be YYYY-MM.");
  const status = raw.status === "approved" ? "approved" : raw.status === "draft" ? "draft" : null;
  if (!status) throw new Error("status must be draft or approved.");

  if (!Array.isArray(raw.courses) || raw.courses.length === 0 || raw.courses.length > 40) {
    throw new Error("courses must contain between 1 and 40 rows.");
  }
  const courseKeys = new Set<string>();
  const courses = raw.courses.map((entry, index): MediaPlanCourseTarget => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`Course ${index + 1} must be an object.`);
    }
    const row = entry as Record<string, unknown>;
    const key = shortText(row.key, `Course ${index + 1} key`, 64).toLowerCase();
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(key)) {
      throw new Error(`Course ${index + 1} key may only use letters, numbers, - and _.`);
    }
    if (courseKeys.has(key)) throw new Error(`Duplicate course key: ${key}.`);
    courseKeys.add(key);
    return {
      key,
      label: shortText(row.label, `Course ${index + 1} label`, 100),
      targetLeads: boundedNumber(row.targetLeads, `Course ${index + 1} target leads`, 10_000_000),
      targetCpl: boundedNumber(row.targetCpl, `Course ${index + 1} target CPL`, 1_000_000),
      ...(row.budgetUsd !== undefined
        ? { budgetUsd: boundedNumber(row.budgetUsd, `Course ${index + 1} budget`, 100_000_000) }
        : {}),
      owners: stringList(row.owners, `Course ${index + 1} owners`, 20),
      matchTerms: Array.isArray(row.matchTerms)
        ? stringList(row.matchTerms, `Course ${index + 1} match terms`, 20)
        : [],
    };
  });

  if (!Array.isArray(raw.additionalActivities) || raw.additionalActivities.length > 20) {
    throw new Error("additionalActivities must be an array with at most 20 rows.");
  }
  const activityKeys = new Set<string>();
  const additionalActivities = raw.additionalActivities.map(
    (entry, index): MediaPlanActivityBudget => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`Activity ${index + 1} must be an object.`);
      }
      const row = entry as Record<string, unknown>;
      const key = shortText(row.key, `Activity ${index + 1} key`, 64).toLowerCase();
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(key)) {
        throw new Error(`Activity ${index + 1} key may only use letters, numbers, - and _.`);
      }
      if (activityKeys.has(key)) throw new Error(`Duplicate activity key: ${key}.`);
      activityKeys.add(key);
      return {
        key,
        label: shortText(row.label, `Activity ${index + 1} label`, 100),
        budgetUsd: boundedNumber(row.budgetUsd, `Activity ${index + 1} budget`, 100_000_000),
        ...(Array.isArray(row.owners)
          ? { owners: stringList(row.owners, `Activity ${index + 1} owners`, 20) }
          : {}),
        ...(typeof row.category === "string"
          ? { category: row.category as MediaPlanDeliverableCategory }
          : {}),
        ...(typeof row.metric === "string"
          ? { metric: row.metric as MediaPlanDeliverableMetric }
          : {}),
        ...(row.target !== undefined
          ? { target: boundedNumber(row.target, `Activity ${index + 1} target`, 10_000_000) }
          : {}),
        ...(row.unit !== undefined
          ? { unit: shortText(row.unit, `Activity ${index + 1} unit`, 40, false) }
          : {}),
        ...(row.actualSource !== undefined
          ? {
              actualSource: shortText(row.actualSource, `Activity ${index + 1} actual source`, 120),
            }
          : {}),
        ...(row.reportedActual !== undefined &&
        row.reportedActual !== null &&
        row.reportedActual !== ""
          ? {
              reportedActual: boundedNumber(
                row.reportedActual,
                `Activity ${index + 1} manually reported actual`,
                10_000_000,
              ),
            }
          : {}),
        matchTerms: Array.isArray(row.matchTerms)
          ? stringList(row.matchTerms, `Activity ${index + 1} match terms`, 20)
          : [],
      };
    },
  );

  const paidLeadTarget = boundedNumber(raw.paidLeadTarget, "paidLeadTarget", 10_000_000);
  const organicWebinarLeadTarget = boundedNumber(
    raw.organicWebinarLeadTarget,
    "organicWebinarLeadTarget",
    10_000_000,
  );
  return {
    month,
    status,
    ...(basisMonth ? { basisMonth } : {}),
    // This total is derived so the three plan headlines can never disagree.
    leadTarget: paidLeadTarget + organicWebinarLeadTarget,
    paidLeadTarget,
    organicWebinarLeadTarget,
    leadGenerationBudgetUsd: boundedNumber(
      raw.leadGenerationBudgetUsd,
      "leadGenerationBudgetUsd",
      100_000_000,
    ),
    ...(raw.overallMarketingBudgetUsd !== undefined && raw.overallMarketingBudgetUsd !== null
      ? {
          overallMarketingBudgetUsd: boundedNumber(
            raw.overallMarketingBudgetUsd,
            "overallMarketingBudgetUsd",
            100_000_000,
          ),
        }
      : {}),
    salesTargetUsd: boundedNumber(raw.salesTargetUsd, "salesTargetUsd", 1_000_000_000),
    courses,
    additionalActivities,
  };
}
