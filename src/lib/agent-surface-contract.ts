import { LEAD_OWNERSHIP_INTERPRETATION } from "./lead-ownership-audit";
/**
 * THE AGENT SURFACE CONTRACT — what every analytical surface promises an agent.
 *
 * WHY THIS FILE EXISTS. `agent-insights-registry.ts` listed the endpoints a
 * surface is built from, and `/api/agent-insights` then read `endpoints[0]` and
 * threw the rest away. Five surfaces are built from more than one source, so
 * five surfaces were reporting CONNECTED while serving a fraction of what the
 * page shows: `campaigns` never carried risk, `leads` never carried call or
 * uncalled-lead evidence, `accounting` could not reach profitability,
 * `media_plan` had no activity, `social_media` was ads-only. The agent was not
 * wrong about the numbers it had. It was wrong about which numbers existed.
 *
 * WHAT A CONTRACT DECLARES. Routes, views, allowed operations, supported
 * filters, selectable entities, the required data sources IN MERGE ORDER, the
 * summary paths each source contributes, the row collections that may be
 * projected, where freshness lives, the standing caveats a reader must be told,
 * and a sensitivity classification. Everything the gateway needs to answer, and
 * everything the contract audit needs to prove it answered.
 *
 * WHAT IT IS NOT. No figures, no computation, no business data. The endpoints
 * named here are the dashboard's own, so the agent and the screen cannot
 * disagree.
 *
 * REQUIRED ARGUMENTS ARE DECLARED, NOT DISCOVERED. `/api/agent-course-
 * intelligence` answers HTTP 400 without `course`. The coverage audit used to
 * call it bare, receive the 400, print a line and carry on to report PASS. A
 * source that needs an argument says so here and carries a fixture argument the
 * audit must use, so "we never actually exercised it" is not a passing state.
 */

/** Bumped when the shape of AgentSurfaceResult changes in a breaking way. */
export const AGENT_CONTRACT_VERSION = "1.0.0";

export type SurfaceStatus =
  "CONNECTED" | "PARTIAL" | "MISSING" | "NOT_AGENT_SAFE" | "NOT_APPLICABLE";

export type SurfaceOperation = "summary" | "list" | "detail" | "compare" | "trend" | "search";

/**
 * How careful the gateway must be with a surface's payload.
 *
 * `personal` is the one that changes behaviour: row collections are dropped
 * unless the contract explicitly projects them, and then only the fields it
 * names travel.
 */
export type Sensitivity = "public" | "internal" | "personal";

export interface Bilingual {
  ar: string;
  en: string;
}

/**
 * One dashboard endpoint a surface is built from.
 *
 * `as` is the namespace the payload occupies in the merged evidence. Two
 * sources that both carry `totals` would otherwise silently overwrite each
 * other, which is the defect class that made the agent read lost-lead counts as
 * CRM counts.
 */
export interface SurfaceSource {
  /** The served path — matched against the route files by a test. */
  endpoint: string;
  /** Namespace in the merged evidence. The first source may claim the root. */
  as: string;
  /**
   * A required source that fails makes the whole answer UPSTREAM_ERROR. An
   * optional one that fails degrades the result to PARTIAL and is named in
   * `coverage.degraded`, because a missing enrichment is not a missing answer.
   */
  required: boolean;
  /** Query parameters the endpoint refuses to work without. */
  requiredArgs?: readonly string[];
  /** Valid values the contract audit must call it with. Required whenever `requiredArgs` is set. */
  auditArgs?: Readonly<Record<string, string>>;
  /** Dot paths inside THIS source whose scalars belong in the flat summary. */
  summaryPaths?: readonly string[];
  /** Fetched only for these operations. Absent means every operation. */
  operations?: readonly SurfaceOperation[];
  /** Fetched only for these views. Absent means every view. */
  views?: readonly string[];
  /** Why this source is part of the surface — read by humans, not by code. */
  why: string;
}

/** One analytical view a page switches between without changing its pathname. */
export interface SurfaceView {
  id: string;
  title: Bilingual;
  /** Narrows the surface's operations when a view supports fewer. */
  operations?: readonly SurfaceOperation[];
  caveats?: readonly Bilingual[];
}

/**
 * A row collection the agent may see, and the only fields of it that travel.
 *
 * An ALLOW-list on purpose. A deny-list rots dangerously: a phone-number column
 * added upstream tomorrow would ship to a chat transcript by default.
 */
export interface RowProjection {
  /** Key of the array in the merged payload, e.g. "agents" or "rows". */
  collection: string;
  /** What one row is, for the reader: "salesperson", "campaign", "course". */
  kind: string;
  fields: readonly string[];
  /** Hard cap on rows returned. Ranking answers need names, not a database. */
  limit: number;
}

export interface SurfaceContract {
  id: string;
  /** Routes that resolve here, including legacy aliases. */
  routes: readonly string[];
  section: string;
  title: Bilingual;
  status: SurfaceStatus;
  sensitivity: Sensitivity;
  views: readonly SurfaceView[];
  /**
   * Which views apply when the caller names none.
   *
   * "No view" means "the whole surface", and without this a view-gated source
   * was silently dropped: asking for `social_media` with no view returned the
   * team aggregates and neither paid nor organic, because both are gated. It
   * must never be possible for an unspecified view to produce LESS evidence
   * than a specified one by accident.
   *
   * Accounting is the case that shows why it cannot just be "all views": its
   * profitability source is REQUIRED for the profitability tab, so including it
   * by default would let a profitability outage sink a plain revenue question.
   */
  defaultViews?: readonly string[];
  operations: readonly SurfaceOperation[];
  /** Global filter keys this surface honours. Anything else is ignored, not forwarded. */
  filters: readonly string[];
  /** Entity kinds a user can select on this surface. */
  entities: readonly string[];
  /** In merge order. The first is the spine; the rest enrich it. */
  sources: readonly SurfaceSource[];
  /** Summary paths applied to the merged payload, on top of each source's own. */
  summaryPaths?: readonly string[];
  rows?: readonly RowProjection[];
  /** Dot paths carrying "as of" / "generated at" style freshness markers. */
  freshnessPaths?: readonly string[];
  /** Standing limitations a reader must be told, every time. */
  caveats?: readonly Bilingual[];
  /** Why, when the status is not CONNECTED. */
  note?: string;
}

const t = (ar: string, en: string): Bilingual => ({ ar, en });

/** Filters nearly every reporting endpoint accepts. */
const PERIOD_FILTERS = ["from", "to", "range", "month", "company"] as const;

/**
 * The attribution caveat that applies wherever paid spend meets collected
 * revenue. Stated once here rather than retyped per surface, because a caveat
 * that drifts between two surfaces is worse than no caveat at all.
 */
const ATTRIBUTION_CAVEAT = t(
  "جزء من الإيراد المحصّل مش منسوب لأي حملة، فالـROAS بيقلل الحقيقة مش بيزودها.",
  "Some collected revenue is not attributed to any campaign, so ROAS understates rather than overstates return.",
);

/**
 * The data-health block every reporting endpoint publishes.
 *
 * Declared per SOURCE, not per surface. When these lived on the surface only,
 * the secondary sources' health counters were unreachable — and "is this figure
 * trustworthy?" is exactly the question a health counter answers.
 */
const HEALTH_PATHS = [
  "health",
  "health.accountingDirect",
  "health.crmExclusions",
  "health.lostExclusions",
] as const;

/** The best/worst performer block campaign-shaped payloads carry. */
const ACTIVITY_PATHS = ["activity", "activity.best", "activity.worst"] as const;

const COLLECTION_BASIS_CAVEAT = t(
  "الإيراد هنا بالتحصيل الفعلي من Odoo بتاريخ الدفع، مش الفواتير المفتوحة.",
  "Revenue here is collected cash from Odoo by payment date, not open invoices.",
);

export const SURFACE_CONTRACTS: readonly SurfaceContract[] = [
  {
    id: "overview",
    routes: ["/"],
    section: "business",
    title: t("تحليلات البيزنس", "Business analytics"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [],
    operations: ["summary", "trend"],
    filters: [...PERIOD_FILTERS, "platform", "account", "course", "source"],
    entities: [],
    /**
     * The target block is on this page and lives in /api/teams, not
     * /api/overview. Reading only the first endpoint is why a manager pointing
     * at "إجمالي التارجت $162,000" was told there was no target data.
     */
    sources: [
      {
        endpoint: "/api/overview",
        as: "root",
        required: true,
        why: "Company-wide KPIs, deltas, best/worst performers and the funnel.",
        summaryPaths: [
          "ownershipAudit",
          "activity.best",
          "activity.worst",
          "best",
          "bestCPL",
          "deltas",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "leak",
          "coverage",
        ],
      },
      {
        endpoint: "/api/teams",
        as: "teamAggregates",
        required: false,
        why: "The monthly target and achievement block the overview renders but does not serve.",
        summaryPaths: ["targets", "chatwoot", "summary", "ownershipAudit", ...HEALTH_PATHS],
      },
      {
        endpoint: "/api/marketing-costs",
        as: "messagingCosts",
        required: false,
        why: "Separate advertising usage, Meta WhatsApp account usage, broadcast dispatch coverage and reconciliation availability.",
        summaryPaths: ["ads", "whatsapp", "campaigns", "billing"],
      },
    ],
    freshnessPaths: ["syncedAt", "health"],
    caveats: [ATTRIBUTION_CAVEAT, COLLECTION_BASIS_CAVEAT, LEAD_OWNERSHIP_INTERPRETATION],
  },
  {
    id: "campaigns",
    routes: ["/campaigns"],
    section: "campaigns",
    title: t("الحملات", "Campaigns"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [],
    operations: ["summary", "list", "detail", "compare"],
    filters: [...PERIOD_FILTERS, "platform", "account", "campaign", "campaignKey", "course"],
    entities: ["campaign"],
    sources: [
      {
        endpoint: "/api/campaigns",
        as: "root",
        required: true,
        why: "Per-campaign spend, leads, sales and return.",
        summaryPaths: [
          "activity.best",
          "activity.worst",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
        ],
      },
      {
        /**
         * Risk is a judgement about a campaign, not a figure on it, so it is
         * fetched only when the question is one risk can answer. On `summary`
         * it would double the payload to enrich a total nobody asked about.
         */
        endpoint: "/api/campaign-risk",
        as: "risk",
        required: false,
        operations: ["detail", "compare", "list"],
        why: "Delivery and return risk per campaign — the reason to act, not just the number.",
        summaryPaths: [...ACTIVITY_PATHS],
      },
    ],
    rows: [
      {
        collection: "rows",
        kind: "campaign",
        fields: [
          "name",
          "platform",
          "account",
          "spend",
          "impressions",
          "clicks",
          "leads",
          "crmLeads",
          "cpl",
          "won",
          "revenue",
          "roas",
          "conversionRate",
          "status",
        ],
        limit: 40,
      },
    ],
    freshnessPaths: ["health"],
    caveats: [ATTRIBUTION_CAVEAT],
  },
  {
    id: "ads",
    /**
     * `/creatives` already declares itself as this surface's `creatives` tab
     * through `useRegisterNexusView("ads", …)`, but its pathname was not on any
     * contract — so the page said "you are on ads/creatives" and the router
     * said the route did not exist. Both now agree.
     */
    routes: ["/ads", "/creatives"],
    section: "campaigns",
    title: t("الإعلانات", "Ads"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [
      { id: "delivery", title: t("التسليم والإنفاق", "Delivery and spend") },
      { id: "creatives", title: t("المواد الإعلانية", "Creatives") },
    ],
    defaultViews: ["delivery"],
    operations: ["summary", "list", "detail"],
    filters: [...PERIOD_FILTERS, "platform", "account", "campaign", "adset", "ad"],
    entities: ["campaign", "adset", "ad"],
    sources: [
      {
        endpoint: "/api/ads",
        as: "root",
        required: true,
        why: "Ad and ad-set delivery: impressions, clicks, leads and spend.",
        summaryPaths: [
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "platformCoverageAll",
        ],
      },
      {
        endpoint: "/api/ads-creatives",
        as: "creatives",
        required: false,
        views: ["creatives"],
        why: "Per-creative delivery and spend, which the ad-level table cannot answer because one creative runs under several ads.",
        summaryPaths: ["totals", "summary"],
      },
    ],
    rows: [
      {
        collection: "byAdset",
        kind: "adset",
        fields: ["name", "platform", "spend", "impressions", "clicks", "leads", "cpl", "ctr"],
        limit: 25,
      },
    ],
    freshnessPaths: ["health"],
    caveats: [
      t(
        "الليدز هنا من المنصة، والمبيعات من الـCRM — التطابق بينهم مش كامل.",
        "Leads here come from the ad platform and sales from the CRM; the two do not match one-for-one.",
      ),
    ],
  },
  {
    id: "website",
    routes: ["/website"],
    section: "campaigns",
    title: t("أداء الموقع", "Website performance"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [
      { id: "owner", title: t("ملخص المالك", "Owner summary") },
      { id: "campaigns", title: t("حملات الموقع", "Website campaigns") },
      { id: "operations", title: t("الليدز والمبيعات", "Leads and sales") },
    ],
    defaultViews: ["owner"],
    operations: ["summary", "list", "detail"],
    filters: [...PERIOD_FILTERS, "course", "campaign", "source"],
    entities: ["campaign", "course", "owner"],
    sources: [
      {
        endpoint: "/api/website",
        as: "root",
        required: true,
        why: "Website orders, revenue, attribution and Odoo reconciliation.",
        summaryPaths: [
          "detail",
          "health",
          "insights",
          "insights.bestSellingCourse",
          "insights.highestDemandUnsoldCourse",
          "leadSources",
          "reconciliation",
          "salesDetail",
          "sheetSalesAnalysis",
          "websiteCampaignAttribution",
        ],
      },
    ],
    rows: [
      {
        collection: "websiteCampaigns",
        kind: "campaign",
        fields: ["name", "platform", "spend", "leads", "orders", "revenue", "roas"],
        limit: 25,
      },
      {
        collection: "soldCourses",
        kind: "course",
        fields: ["name", "label", "orders", "revenue", "leads"],
        limit: 25,
      },
    ],
    freshnessPaths: ["asOf", "health"],
    caveats: [
      t(
        "مبيعات الموقع متطابقة بين Odoo وشيت المبيعات بعد منع تكرار رقم الأوردر.",
        "Website sales are reconciled between Odoo and the sales sheet, de-duplicated by order id.",
      ),
    ],
  },
  {
    id: "accounting",
    routes: ["/accounting", "/full-invoiced", "/products", "/sales"],
    section: "sales",
    title: t("المبيعات والمحاسبة", "Sales and accounting"),
    status: "CONNECTED",
    // Invoice rows carry customer names.
    sensitivity: "personal",
    views: [
      { id: "summary", title: t("الملخص", "Summary") },
      { id: "months", title: t("الشهور", "Months"), operations: ["summary", "trend"] },
      {
        id: "profitability",
        title: t("الربحية", "Profitability"),
        caveats: [
          t(
            "الربحية بتعتمد على تكاليف مسجلة يدويًا؛ الكورس اللي متكلفش بيبان هامشه أعلى من الحقيقة.",
            "Profitability depends on manually recorded costs; a course with no costs entered looks more profitable than it is.",
          ),
        ],
      },
      {
        id: "marketing",
        title: t("أداء المبيعات من التسويق", "Sales performance (marketing → revenue)"),
        caveats: [
          t(
            "الإيراد هنا مؤرخ بتاريخ وصول العميل، أما ملخص الحسابات فبتاريخ الدفع؛ الرقمان لا يتساويان ولا يُجمعان.",
            "Revenue here is dated by when the lead arrived; the accounting summary dates it by payment. The totals do not match and must not be added.",
          ),
        ],
      },
      {
        id: "messaging-costs",
        title: t("مصروفات الإعلانات وواتساب", "Advertising and WhatsApp costs"),
      },
    ],
    defaultViews: ["summary"],
    operations: ["summary", "list", "trend"],
    filters: [...PERIOD_FILTERS, "course", "mainCategory", "salesTeam", "salesperson", "dateBasis"],
    entities: ["course", "product", "salesperson"],
    sources: [
      {
        endpoint: "/api/accounting",
        as: "root",
        required: true,
        why: "Collected revenue, invoices and the course revenue summary.",
        summaryPaths: [
          "courses.summary",
          "detail",
          "fxRates",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "source",
        ],
      },
      {
        endpoint: "/api/marketing-costs",
        as: "messagingCosts",
        required: true,
        views: ["messaging-costs"],
        why: "Live Meta WhatsApp usage, complete authenticated campaign history, Odoo source revenue and conservative invoice-assistance evidence. No inferred card charges or tax.",
        summaryPaths: ["ads", "whatsapp", "campaigns", "billing"],
      },
      {
        endpoint: "/api/acquisition/closed-loop",
        as: "marketingRevenue",
        required: true,
        views: ["marketing"],
        why: "Every tracked lead's campaign, ad, creative, CRM outcome, order, invoice and paid revenue, dated by acquisition.",
        summaryPaths: ["kpis", "insights", "coverageSummary"],
      },
      {
        /**
         * The profitability tab reads a different service. With endpoints[0]
         * this view returned the summary payload and no margin at all.
         */
        endpoint: "/api/profitability",
        as: "profitability",
        required: true,
        views: ["profitability"],
        why: "Margin after cost — the whole content of the profitability view.",
        summaryPaths: ["snapshot", "source"],
      },
      {
        endpoint: "/api/sales",
        as: "salesFunnel",
        required: false,
        operations: ["summary", "list"],
        why: "The funnel and best-converting source/campaign the summary tab shows beside revenue.",
        summaryPaths: [
          "funnel",
          "insights.bestConvertingCampaign",
          "insights.bestConvertingSource",
          "insights.bestSellingCampaign",
          "insights.bestSellingSource",
          ...HEALTH_PATHS,
        ],
      },
    ],
    rows: [
      {
        collection: "byProduct",
        kind: "product",
        fields: ["name", "label", "productCode", "invoices", "salesOrders", "revenue", "share"],
        limit: 30,
      },
      {
        collection: "messagingCosts.whatsapp.campaigns",
        kind: "broadcast campaign",
        fields: [
          "campaign",
          "templates",
          "operators",
          "accepted",
          "estimatedUsd",
          "assistedInvoices",
          "assistedRevenue",
          "errors",
          "skipped",
        ],
        limit: 100,
      },
      {
        collection: "byMainCategory",
        kind: "category",
        fields: ["name", "label", "revenue", "invoices", "share"],
        limit: 15,
      },
    ],
    freshnessPaths: ["health", "source"],
    caveats: [COLLECTION_BASIS_CAVEAT],
  },
  {
    id: "courses",
    routes: ["/courses"],
    section: "sales",
    title: t("الدورات", "Courses"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [
      { id: "campaigns", title: t("الحملات", "Campaigns") },
      { id: "alerts", title: t("التنبيهات", "Alerts") },
      { id: "all", title: t("كل الكورسات", "All courses") },
    ],
    defaultViews: ["campaigns"],
    operations: ["summary", "list", "detail", "compare", "trend"],
    filters: [...PERIOD_FILTERS, "course", "mainCategory", "campaign", "platform"],
    entities: ["course", "campaign", "product"],
    sources: [
      {
        endpoint: "/api/courses",
        as: "root",
        required: true,
        why: "Every course's spend, leads, sales and revenue for the period.",
        summaryPaths: [
          "comparisonPeriod",
          "freshness",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "prevRange",
        ],
      },
      {
        /**
         * HTTP 400 without `course`. Declared required-arg so the gateway only
         * calls it when a course is actually in play, and so the audit calls it
         * with a real one instead of scoring a 400 as a pass.
         */
        endpoint: "/api/agent-course-intelligence",
        as: "courseIntelligence",
        required: false,
        requiredArgs: ["course"],
        auditArgs: { course: "CFM" },
        operations: ["detail", "compare"],
        why: "One named course in depth: its campaigns, sold variants and per-campaign product mix.",
        summaryPaths: [
          "summary",
          "attributed",
          "dataQuality",
          "period",
          // Attribution quality is the caveat this surface must always carry.
          "dataQuality.attribution",
          "dataQuality.attribution.spendBySource",
          "dataQuality.health",
          "dataQuality.health.accountingDirect",
          "dataQuality.health.crmExclusions",
          "dataQuality.health.lostExclusions",
        ],
      },
      {
        endpoint: "/api/course-lead-alerts",
        as: "alerts",
        required: true,
        views: ["alerts"],
        why: "Which courses have moved enough against baseline to need attention.",
        summaryPaths: ["summary", "comparisonPeriod", "freshness"],
      },
    ],
    rows: [
      {
        collection: "courses",
        kind: "course",
        fields: [
          "name",
          "label",
          "key",
          "mainCategory",
          "spend",
          "leads",
          "crmLeads",
          "cpl",
          "won",
          "revenue",
          "roas",
          "conversionRate",
        ],
        limit: 30,
      },
    ],
    freshnessPaths: ["freshness", "health"],
    caveats: [ATTRIBUTION_CAVEAT],
  },
  {
    id: "pricing",
    routes: ["/pricing"],
    section: "sales",
    title: t("الأسعار", "Pricing"),
    status: "PARTIAL",
    sensitivity: "internal",
    views: [],
    operations: ["summary", "search"],
    filters: ["company", "course", "mainCategory"],
    entities: ["product"],
    sources: [
      {
        // The file is pricing.catalog.ts; TanStack serves it at /api/pricing/catalog.
        endpoint: "/api/pricing/catalog",
        as: "root",
        required: true,
        why: "The internal catalogue view only. It is not the sell-price authority.",
        summaryPaths: ["book", "demandPeriod"],
      },
    ],
    note: "Current sell price is PriceEngo's, not this page's. The agent quotes PriceEngo; this surface exposes the internal catalogue view only.",
    caveats: [
      t(
        "ده الكتالوج الداخلي. السعر الحالي المعتمد بييجي من PriceEngo لوحده.",
        "This is the internal catalogue. The authoritative current price comes from PriceEngo alone.",
      ),
    ],
  },
  {
    id: "leads",
    /**
     * `/lead-distribution` and `/lead-sources` are separate pathnames rather
     * than views, but they are the same subject and the same CRM population,
     * so a lead question asked while standing on either must resolve here.
     * Both shipped with no contract at all, which is how "كام ليد في كل كورس؟"
     * could be answered on screen and refused by the assistant on the same page.
     */
    routes: ["/leads", "/lead-distribution", "/lead-sources"],
    section: "leads",
    title: t("الليدز", "Leads"),
    status: "CONNECTED",
    // Lead rows carry phone and email.
    sensitivity: "personal",
    views: [
      { id: "crm", title: t("سجل العملاء والـCRM", "Leads and CRM") },
      { id: "intelligence", title: t("تحليل الليدز حسب الكورس", "Course lead intelligence") },
      { id: "weekly", title: t("متابعة ليدز الأسبوع", "Weekly lead follow-up") },
      {
        id: "performance",
        title: t("أداء الليدز والمبيعات · ٦ أشهر", "Leads and sales · six months"),
        caveats: [
          t(
            "التحويل هنا حد أدنى مثبت: أمر بيع مرتبط بالفرصة مباشرةً وصافي فواتيره موجب. Won في الـCRM مش محتسب.",
            "Conversion here is a verified lower bound: an exactly opportunity-linked sale order with a positive net. CRM Won is not counted.",
          ),
          t(
            "المجموعات بشهر دخول الليد، فالبيع المتأخر يرجع لشهر دخوله مش لشهر الدفع.",
            "Cohorts follow the lead's entry month, so a later sale stays with its entry month rather than its payment month.",
          ),
        ],
      },
    ],
    /**
     * The CRM table is what `/leads` opens on, so it is what "no view" means.
     * The cohort report is deliberately NOT a default: it is a fixed six-month
     * window that ignores the global date filter, and folding it into an
     * unscoped lead question would answer a question about March with figures
     * from a window the caller never asked for.
     */
    defaultViews: ["crm"],
    operations: ["summary", "list", "trend"],
    filters: [
      ...PERIOD_FILTERS,
      "source",
      "course",
      "salesTeam",
      "salesperson",
      "campaign",
      "month",
    ],
    entities: ["source", "course", "salesperson"],
    sources: [
      {
        endpoint: "/api/leads",
        as: "root",
        required: true,
        why: "The CRM funnel: leads by stage, source, course, team and campaign.",
        summaryPaths: [
          "ownershipAudit",
          "detail",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "pipeline",
          "origin",
          "salesFunnel.funnel",
          "salesFunnel.insights.bestConvertingCampaign",
          "salesFunnel.insights.bestConvertingSource",
          "salesFunnel.insights.bestSellingCampaign",
          "salesFunnel.insights.bestSellingSource",
          "salesFunnel.totals",
        ],
      },
      {
        /**
         * "Are we calling our leads?" is a lead question and was unreachable:
         * both of these sit behind endpoints[0].
         */
        endpoint: "/api/crm-calls",
        as: "calls",
        required: false,
        why: "Call volume and answer rates against the leads in the same window.",
        summaryPaths: ["totals"],
      },
      {
        endpoint: "/api/uncalled-leads",
        as: "uncalled",
        required: false,
        why: "Explicit contact-evidence report only. Do not infer never-called from missing current owner or Lost status.",
        summaryPaths: ["summary", "range", "leads"],
      },
      {
        /**
         * The six-month entry-cohort report: duplicates, unqualified reasons,
         * PBX attempt distribution, time to first contact, and conversion to a
         * verified paid enrollment. Every one of those is a question management
         * asks in words, and none of them was reachable.
         */
        endpoint: "/api/lead-performance",
        as: "cohorts",
        required: false,
        views: ["performance"],
        why: "Entry-month cohorts: duplicate and unqualified rates, call attempts, first-contact lag, and conversion to a verified paid enrollment.",
        summaryPaths: [
          "selectedMonth",
          "asOf",
          "selected",
          "coverage",
          "availability",
          "ownershipAudit",
        ],
      },
      {
        endpoint: "/api/lead-intelligence",
        as: "intelligence",
        required: false,
        views: ["intelligence"],
        why: "Per-course lead targets, close lifecycle, lead quality and the unit economics of one lead.",
        summaryPaths: ["totals", "summary"],
      },
      {
        endpoint: "/api/weekly-lead-followup",
        as: "weekly",
        required: false,
        views: ["weekly"],
        why: "This week's leads and whether each one has actually been followed up yet.",
        summaryPaths: ["summary", "totals"],
      },
      {
        endpoint: "/api/lead-course-distribution",
        as: "distribution",
        required: false,
        why: "How the CRM population splits across courses and specialties, by record type and stage.",
        summaryPaths: ["totals", "summary"],
      },
      {
        endpoint: "/api/lead-source-matrix",
        as: "sourceMatrix",
        required: false,
        why: "Lead source against course as a matrix, which neither breakdown answers on its own.",
        summaryPaths: ["totals", "summary"],
      },
    ],
    rows: [
      {
        collection: "cohorts.bySalesOwner",
        kind: "current_crm_owner",
        fields: [
          "name",
          "leads",
          "lost",
          "confirmedDuplicate",
          "duplicateSameMonth",
          "duplicateEarlierMonth",
          "crmWon",
          "contact0",
          "contact1",
          "contact2",
          "contact3Plus",
          "paidLeads",
          "conversionRate",
        ],
        limit: 60,
      },
      {
        collection: "bySource",
        kind: "source",
        fields: ["name", "label", "leads", "won", "lost", "conversionRate", "revenue"],
        limit: 25,
      },
      {
        collection: "byCourse",
        kind: "course",
        fields: ["name", "label", "leads", "won", "lost", "conversionRate", "revenue"],
        limit: 25,
      },
    ],
    freshnessPaths: ["health"],
    caveats: [
      LEAD_OWNERSHIP_INTERPRETATION,
      t(
        "أرقام الليدز مجمّعة. بيانات التواصل الشخصية مش بتوصل للمساعد أصلًا.",
        "Lead figures are aggregates. Personal contact details never reach the assistant at all.",
      ),
    ],
  },
  {
    id: "lost",
    routes: ["/lost"],
    section: "leads",
    title: t("الصفقات الضائعة", "Lost deals"),
    status: "CONNECTED",
    sensitivity: "personal",
    views: [
      { id: "team", title: t("بالفريق", "By team") },
      { id: "course", title: t("بالكورس", "By course") },
    ],
    defaultViews: ["team"],
    operations: ["summary", "list"],
    filters: [...PERIOD_FILTERS, "course", "salesTeam", "salesperson", "source"],
    entities: ["course", "team", "salesperson"],
    sources: [
      {
        endpoint: "/api/lost",
        as: "root",
        required: true,
        why: "Lost reasons by team and by course, and closure movement.",
        summaryPaths: [
          "breakdown",
          "breakdown.reasonByCourse",
          "breakdown.reasonByTeam",
          "closureMovement",
          "detail",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
        ],
      },
    ],
    rows: [
      {
        collection: "teamLostRates",
        kind: "team",
        fields: ["name", "team", "lost", "leads", "lostRate", "topReason"],
        limit: 20,
      },
    ],
    freshnessPaths: ["health"],
    caveats: [
      LEAD_OWNERSHIP_INTERPRETATION,
      t(
        "سبب الخسارة بيتكتب يدوي من المندوب، فهو رأي مش قياس.",
        "The loss reason is typed by the rep — it is an opinion, not a measurement.",
      ),
    ],
  },
  {
    id: "teams",
    routes: ["/teams"],
    section: "leads",
    title: t("أداء الموظفين", "Employee performance"),
    status: "CONNECTED",
    sensitivity: "personal",
    views: [
      { id: "targets", title: t("أداء الوحدات والتيمات", "Units and team performance") },
      { id: "agents", title: t("أداء كل موظف", "Per-employee performance") },
    ],
    defaultViews: ["targets"],
    operations: ["summary", "list", "detail", "compare"],
    filters: [...PERIOD_FILTERS, "salesTeam", "salesperson", "course"],
    entities: ["team", "salesperson"],
    sources: [
      {
        endpoint: "/api/teams",
        as: "root",
        required: true,
        why: "Targets and achievement — the company, each unit and each team (targetUnits: units[].leaders[] with target, paidRevenue, achievement, remaining), per-rep conversion and each person's course mix.",
        summaryPaths: [
          "ownershipAudit",
          "chatwoot",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "targets",
          "targetUnits",
          "sla",
          "callsHub",
        ],
      },
    ],
    /**
     * `people` is the field name. The agent looked for `salespeople`, found
     * nothing, and reported insufficient data with the evidence in hand — so
     * the real name is declared here and asserted by a contract test.
     *
     * THE PER-COURSE RANKING IS NOT A SEPARATE ENDPOINT. It was, briefly, and
     * that made the agent depend on a dashboard deploy to answer "مين أنسب موظف
     * يبيع CFM؟" — the contract declared a route production did not serve, and
     * the coverage audit correctly went red. The ranking is arithmetic over
     * THIS payload's `agents[].courseProfile`, so it belongs in the agent,
     * beside its own tests, with one implementation rather than two that drift.
     */
    rows: [
      {
        collection: "agents",
        kind: "salesperson",
        fields: [
          "name",
          "displayName",
          "team",
          "target",
          "paidRevenue",
          "achievementPaid",
          "cleanLeads",
          "won",
          "lost",
          "conversionRate",
          "decidedConversionRate",
          "invoices",
          "totalCalls",
          "outboundCalls",
          "inboundCalls",
          "answeredCalls",
          "answerRate",
          "courses",
        ],
        limit: 60,
      },
      {
        collection: "teams",
        kind: "team",
        fields: [
          "name",
          "key",
          "crmLeads",
          "won",
          "lost",
          "conversionRate",
          "revenue",
          "orders",
          "avgOrder",
          "people",
        ],
        limit: 20,
      },
      {
        collection: "leaderboard",
        kind: "salesperson",
        fields: ["name", "displayName", "team", "conversionRate", "won", "cleanLeads"],
        limit: 15,
      },
      {
        collection: "needsAttention",
        kind: "salesperson",
        fields: ["name", "displayName", "team", "conversionRate", "won", "cleanLeads"],
        limit: 15,
      },
    ],
    freshnessPaths: ["sla", "callsHub", "chatwoot", "health"],
    caveats: [
      COLLECTION_BASIS_CAVEAT,
      LEAD_OWNERSHIP_INTERPRETATION,
      t(
        "دي أرقام أداء، مش تقييم موظف. مينفعش تتاخد كقرار توظيف أو فصل أو حافز.",
        "These are performance figures, not an employee evaluation. They are not a hiring, firing or compensation decision.",
      ),
    ],
  },
  {
    id: "weekend",
    routes: ["/weekend"],
    section: "comparisons",
    title: t("الويك إند", "Weekend"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [],
    operations: ["summary", "compare"],
    filters: [...PERIOD_FILTERS, "platform", "course"],
    entities: [],
    sources: [
      {
        endpoint: "/api/weekend",
        as: "root",
        required: true,
        why: "Weekend against weekday across spend, leads and sales.",
        summaryPaths: [
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "portfolio",
          "portfolio.comparison",
          "portfolio.weekend",
          "window",
          "budgetPlan",
        ],
      },
    ],
    freshnessPaths: ["window", "health"],
    caveats: [
      t(
        "المقارنة بتتأثر بعدد أيام الويك إند في الفترة، مش بالأداء لوحده.",
        "The comparison is affected by how many weekend days fall in the period, not by performance alone.",
      ),
    ],
  },
  {
    id: "number_review",
    routes: ["/number-review"],
    section: "data",
    title: t("مراجعة الأرقام", "Number review"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [],
    operations: ["summary"],
    filters: [...PERIOD_FILTERS],
    entities: [],
    sources: [
      {
        endpoint: "/api/source-reconciliation",
        as: "root",
        required: true,
        why: "Whether each headline number equals the figure in the system it came from.",
        summaryPaths: ["period", "generatedAt", "summary", "worst", "groups"],
      },
    ],
    freshnessPaths: ["generatedAt", "period"],
    caveats: [
      t(
        "أخضر هنا معناه إن المصدر نفسه اتسأل ووافق. الرقم اللي مفيش طريقة نسأل مصدره عنه بيظهر «مش متأكدين» ومينفعش يتعامل معاه كأنه مظبوط.",
        "Green here means the source itself was asked and agreed. A number whose source cannot be reached is reported as unverified and must not be treated as confirmed.",
      ),
      t(
        "صرف Snapchat مش مراجع، لأن مفيش مفاتيح Snapchat على السيرفر.",
        "Snapchat spend is unverified: no Snapchat credentials are deployed.",
      ),
    ],
  },
  {
    id: "yoy",
    routes: ["/yoy"],
    section: "comparisons",
    title: t("سنة بسنة", "Year on year"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [],
    operations: ["summary", "compare", "trend"],
    filters: [...PERIOD_FILTERS, "course", "mainCategory"],
    entities: ["course"],
    sources: [
      {
        endpoint: "/api/yoy",
        as: "root",
        required: true,
        why: "This year against last over the same window.",
        summaryPaths: [
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "metricAvailability",
          "annual.currentFrom",
          "annual.currentTo",
          "annual.previousFrom",
          "annual.previousTo",
          "annual.coverage",
        ],
      },
    ],
    freshnessPaths: ["health"],
    caveats: [
      t(
        "المقارنة تتوقف عند الشهر المختار ونفس اليوم للشهر الجاري. النواقص التاريخية ظاهرة في annual.coverage وmetricAvailability، ولا تُعتبر صفرًا.",
        "The comparison stops at the selected month and the same day for an unfinished current month. Missing history appears in annual.coverage and metricAvailability; it is not a zero.",
      ),
    ],
  },
  {
    id: "media_buyers",
    routes: ["/media-buyers"],
    section: "media-buyers",
    title: t("الميديا بايرز", "Media buyers"),
    status: "CONNECTED",
    sensitivity: "personal",
    views: [],
    operations: ["summary", "list", "compare"],
    filters: [...PERIOD_FILTERS, "platform", "account", "campaign"],
    entities: ["media_buyer", "campaign"],
    sources: [
      {
        endpoint: "/api/media-buyers",
        as: "root",
        required: true,
        why: "Spend and outcomes per buyer, plus how much spend is assigned at all.",
        summaryPaths: [
          "coverage",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "mapping",
        ],
      },
    ],
    rows: [
      {
        collection: "buyers",
        kind: "media_buyer",
        fields: ["name", "spend", "leads", "cpl", "campaigns", "revenue", "roas"],
        limit: 20,
      },
    ],
    freshnessPaths: ["health"],
    caveats: [
      t(
        "جزء من الإنفاق مش متعيّن لأي ميديا باير؛ نسبة التغطية في coverage.",
        "Some spend is assigned to no buyer at all; the assigned share is in coverage.",
      ),
    ],
  },
  {
    id: "media_plan",
    routes: ["/media-plan"],
    section: "media-buyers",
    title: t("خطة الميديا", "Media plan"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [],
    operations: ["summary", "list"],
    filters: ["month", "company", "course", "platform"],
    entities: ["campaign", "media_buyer", "course"],
    sources: [
      {
        endpoint: "/api/media-plan",
        as: "root",
        required: true,
        why: "The plan itself: lead, paid-lead, budget, CPL and sales targets, against actuals.",
        summaryPaths: [
          "actual",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "plan",
          "window",
        ],
      },
      {
        /**
         * "Are the planned campaigns actually running?" is a plan question, and
         * the answer is in a second endpoint that endpoints[0] never reached.
         */
        endpoint: "/api/media-plan-activity",
        as: "activity",
        required: false,
        why: "Whether the planned campaigns are live on the platform right now.",
        summaryPaths: ["window", "linkedCount", "unlinkedCount"],
      },
    ],
    rows: [
      {
        collection: "courses",
        kind: "course",
        fields: [
          "key",
          "label",
          "targetLeads",
          "targetCpl",
          "targetBudgetUsd",
          "owners",
          "actual",
          "periodSpend",
          "periodLeads",
          "activeCampaigns",
        ],
        limit: 20,
      },
      {
        collection: "unplanned",
        kind: "course",
        fields: ["course", "spend", "platformLeads", "crmLeads"],
        limit: 15,
      },
    ],
    freshnessPaths: ["window", "generatedAt", "health"],
    caveats: [
      t(
        "الخطة ممكن تكون لسه draft، والنِسَب بتتقارن بجزء الشهر اللي عدّى مش بالشهر كله.",
        "The plan may still be a draft, and achievement must be read against the elapsed part of the month, not the whole month.",
      ),
    ],
  },
  {
    id: "management_review",
    routes: ["/management-review"],
    section: "media-buyers",
    title: t("مراجعة الأداء والخطة", "Performance and plan review"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [],
    operations: ["summary", "list", "compare", "trend"],
    filters: [
      ...PERIOD_FILTERS,
      "month",
      "course",
      "platform",
      "account",
      "channel",
      "source",
      "mainCategory",
      "salesTeam",
      "salesperson",
      "company",
      "campaign",
      "campaignKey",
      "adset",
      "adsetKey",
      "ad",
      "adKey",
    ],
    entities: ["course"],
    sources: [
      {
        endpoint: "/api/management-review",
        as: "root",
        required: true,
        why: "Monthly Odoo creation cohorts, canonical Lost, paid revenue, platform spend and saved media-plan targets.",
        summaryPaths: [
          "selectedPeriod",
          "appliedFilters",
          "targetBasis",
          "selected.month",
          "selected.coverage",
          "selected.target",
          "selected.actual",
          "selected.achievement",
          "selected.funnel.lostRate",
          "selected.funnel.noAnswerRate",
          "selected.funnel.freshConversion",
          "selected.funnel.oldConversion",
          "selected.funnel.turnaroundDays",
          "selected.funnel.reasons",
          "selected.funnel.topConversionCourse",
          "selected.funnel.topFreshCourse",
          "historical",
          "methodology",
        ],
      },
    ],
    rows: [
      {
        collection: "rows",
        kind: "month",
        fields: [
          "month",
          "planStatus",
          "coverage",
          "target",
          "actual",
          "achievement",
          "funnelAvailable",
        ],
        limit: 24,
      },
    ],
    freshnessPaths: ["today", "historical.syncedAt"],
    caveats: [
      t(
        "مراجعة الإدارة تتبع فلتر التاريخ العلوي. تحقق من selectedPeriod قبل المقارنة. الخطة هي خطة الميديا الشهرية الكاملة وليست تارجت الموظفين؛ نسبة تحقيق التارجت ليست معدل تحويل الليدز.",
        "Management review follows the top-bar date filter. Check selectedPeriod before comparing. Targets are full saved monthly media plans, not employee sales targets; target attainment is not lead conversion.",
      ),
      t(
        "حالة الـWon/Lost الحالية محسوبة على شهر إنشاء الليد، وليست لقطة بنهاية ذلك الشهر. تحويل Fresh/Old Data يقتصر على الليدز الموسومة في Odoo.",
        "Current Won/Lost states are attributed to creation month, not saved month-end states. Fresh/Old conversion uses only explicitly tagged Odoo leads.",
      ),
    ],
  },
  {
    id: "daily_updates",
    routes: ["/daily-updates"],
    section: "overview",
    title: t("دايلي أبديتس", "Daily Updates"),
    status: "CONNECTED",
    sensitivity: "personal",
    views: [],
    operations: ["summary", "list", "compare"],
    filters: ["course", "platform", "source", "salesperson", "salesTeam", "company", "day"],
    entities: ["course", "campaign"],
    sources: [
      {
        endpoint: "/api/daily-updates",
        as: "root",
        required: true,
        why: "Cairo-day live CRM entries and the canonical Lost workspace close-date population, exact paid-order links, existing accounting and course ad attribution. Interior is partitioned into Online, Offline and Unattributed rows, not extra courses to add to an Interior parent. Chatter event evidence is optional and separate.",
        summaryPaths: ["day", "monthFrom", "totals", "availability", "errors", "sources"],
      },
    ],
    rows: [
      {
        collection: "rows",
        kind: "course",
        fields: [
          "course",
          "leadsDay",
          "leadsMonth",
          "cplDay",
          "cplMonth",
          "wonDay",
          "wonMonth",
          "cohortLostDay",
          "cohortLostMonth",
          "cohortLostRate",
          "cohortLostRateMonth",
          "closureRateDay",
          "closureRateMonth",
          "lostDay",
          "lostLeadsDay",
          "lostOpportunitiesDay",
          "conversionDay",
          "conversionMonth",
          "revenueDay",
          "revenueMonth",
          "spendDay",
          "spendMonth",
          "roasDay",
          "roasMonth",
          "campaigns",
        ],
        limit: 100,
      },
    ],
    freshnessPaths: ["generatedAt", "sources"],
    caveats: [
      t(
        "صفوف الديكور أونلاين وأوفلاين وغير منسوب أجزاء غير متكررة من نفس الكورس. كلمة off / offline المستقلة في اسم الحملة تحدد الأوفلاين. لا تنسب التحصيل غير المنسوب تخمينًا لأي نوع؛ التقرير المرتبط خارج الصفحة يفتح كورس الديكور كاملًا.",
        "Interior Online, Offline and Unattributed rows partition one course without duplication. A standalone off / offline campaign-name token identifies Offline. Do not assign unattributed collections by assumption; related reports outside this page open the full Interior course.",
      ),
      t(
        "حركة Lost بتاريخ الإغلاق منفصلة عن حالة مجموعة الدخول. نسبة الإغلاق = Won ÷ (Won + Lost) لنفس المجموعة. CR للتحويل لدفع مثبت، وROAS تحصيل الفترة ÷ صرفها وليس إسنادًا سببيًا. التاريخ مستقل عن فلتر الفترة العلوي.",
        "Lost movement by close date is separate from entry-cohort status. Closure rate is Won ÷ (Won + Lost) in the cohort. CR uses evidenced payment, and ROAS is period revenue ÷ spend, not causal attribution. The day is independent of the header period.",
      ),
    ],
  },
  {
    id: "quarter_leads_review",
    routes: ["/quarter-leads-review"],
    section: "overview",
    title: t("تقرير الليدز 8–10 · مؤقت", "Aug–Oct leads · temporary"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [],
    operations: ["summary", "list", "compare"],
    filters: ["course", "platform", "fxEgp", "fxSar"],
    entities: ["course"],
    sources: [
      {
        endpoint: "/api/quarter-leads-review",
        as: "root",
        required: true,
        why: "Fixed Aug–Oct cohorts, lead-only campaign spend, native platform forms and exact Opportunity-linked collections.",
        summaryPaths: ["months", "coverage", "asOf", "sources", "linksReady", "tiktokNativeReady"],
      },
    ],
    rows: [
      {
        collection: "comparison",
        kind: "course",
        fields: [
          "month",
          "course",
          "platform",
          "spend",
          "nativeLeads",
          "nativeCpl",
          "crmLeads",
          "won",
          "lost",
          "wonRate",
          "lostRate",
          "cohortRevenue",
          "cohortRoas",
          "cycleMean",
          "cycleMedian",
          "datedClosures",
          "undatedClosures",
        ],
        limit: 100,
      },
    ],
    freshnessPaths: ["asOf", "generatedAt", "sourceSyncs"],
    caveats: [
      t(
        "الفورم أحداث وليس أشخاص CRM؛ Fresh تعني مجموعة دخول الشهر. Won/Lost حالات حالية لا لقطة نهاية الشهر. الإيراد غير المرتبط لا يُنسب تخمينًا.",
        "Forms are events, not CRM people. Fresh is the creation-month cohort. Won/Lost are current states, not month-end snapshots. Unlinked revenue is not guessed into cohorts.",
      ),
    ],
  },
  {
    id: "social_media",
    routes: ["/social-media"],
    section: "social",
    title: t("السوشيال ميديا", "Social media"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [
      { id: "paid", title: t("المدفوع", "Paid") },
      { id: "organic", title: t("الأورجانيك", "Organic") },
    ],
    defaultViews: ["paid", "organic"],
    operations: ["summary", "list", "compare"],
    filters: [...PERIOD_FILTERS, "platform", "source", "course"],
    entities: ["campaign", "source"],
    /**
     * Paid and organic are DIFFERENT EVIDENCE and are namespaced apart. Merged
     * flat, `totals` from one silently replaced `totals` from the other and the
     * agent quoted paid spend against organic leads.
     */
    sources: [
      {
        endpoint: "/api/ads",
        as: "paid",
        required: true,
        views: ["paid"],
        why: "Paid social delivery and spend.",
        summaryPaths: ["totals", "platformCoverageAll", ...HEALTH_PATHS],
      },
      {
        endpoint: "/api/organic",
        as: "organic",
        required: true,
        views: ["organic"],
        why: "Unpaid social: sources, courses and the leads they produced.",
        summaryPaths: [
          "totals",
          "counts",
          "insights.bestConversionCourse",
          "insights.topLeadSource",
          "insights.topRevenueCourse",
          "insights.topRevenueSource",
          ...HEALTH_PATHS,
        ],
      },
      {
        endpoint: "/api/teams",
        as: "teamAggregates",
        required: false,
        operations: ["summary", "compare"],
        why: "Who handled the social leads, and against which target.",
        summaryPaths: ["targets", "chatwoot", ...HEALTH_PATHS],
      },
    ],
    freshnessPaths: ["health"],
    caveats: [
      t(
        "المدفوع والأورجانيك مصدرين مختلفين — متجمعش أرقامهم في رقم واحد من غير ما تقول.",
        "Paid and organic are two different sources — never add their figures into one without saying so.",
      ),
    ],
  },
  {
    id: "acquisition_performance",
    routes: ["/acquisition"],
    section: "campaigns",
    title: t("تحليل أداء الاستحواذ", "Acquisition performance"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [
      { id: "overview", title: t("نظرة عامة", "Overview") },
      { id: "ads", title: t("الإعلانات والمواد", "Ads & creatives") },
      { id: "leads", title: t("العملاء والجودة", "Leads & quality") },
      { id: "sales", title: t("المبيعات والإيراد", "Sales & revenue") },
      { id: "coverage", title: t("تغطية البيانات", "Data coverage") },
    ],
    defaultViews: ["overview"],
    operations: ["summary"],
    filters: [...PERIOD_FILTERS],
    entities: ["campaign", "source"],
    sources: [
      {
        endpoint: "/api/acquisition/performance",
        as: "root",
        required: true,
        operations: ["summary"],
        why: "Acquisitions by channel, campaign, ad set, ad, creative, landing page and Meta form, today and for the period, with exact-ID spend joins.",
        summaryPaths: ["kpis", "confidence", "metaAggregate", "unmatched", "today", "blockers"],
      },
      {
        endpoint: "/api/acquisition/closed-loop",
        as: "closedLoop",
        required: false,
        why: "The closed loop: each exact acquisition linked to its CRM lead by provider ID, with interest, quotation, win, sale order and paid revenue, rolled up by campaign, ad set, ad and creative.",
        summaryPaths: ["kpis", "coverageSummary", "insights", "sources", "matches", "refresh"],
      },
      {
        endpoint: "/api/acquisition/inferred-links",
        as: "inferredLinks",
        required: false,
        views: ["coverage"],
        why: "How safe the inferred phone-key CRM links are: day gaps, ambiguity and duplicate risk. Counts and IDs only.",
        summaryPaths: ["links", "dayGap", "ambiguity", "duplicateRisk", "outcomes"],
      },
      {
        endpoint: "/api/meta/messaging-readiness",
        as: "messagingReadiness",
        required: false,
        views: ["coverage"],
        why: "WhatsApp, Messenger and Instagram attribution readiness: checklist states, last infrastructure self-test, real deliveries.",
        summaryPaths: ["whatsapp.status", "messenger.status", "instagram.status", "generatedAt"],
      },
      {
        endpoint: "/api/meta/credential-health",
        as: "credentialHealth",
        required: false,
        views: ["coverage"],
        why: "Which Meta capabilities the configured credentials have (connected / not connected). No credential text.",
        summaryPaths: ["credentials"],
      },
      {
        endpoint: "/api/meta/catalog-reconcile",
        as: "catalogReconcile",
        required: false,
        views: ["coverage"],
        why: "The Meta catalog reconciliation state: ads read, lead forms and image URLs recovered, ads Meta refused.",
        summaryPaths: ["status", "summary", "catalog"],
      },
    ],
    rows: [
      {
        collection: "closedLoop.grains.campaign",
        kind: "campaign",
        fields: [
          "campaignName",
          "campaignId",
          "spend",
          "leads",
          "crmMatched",
          "qualified",
          "quotations",
          "won",
          "revenue",
          "cpl",
          "cac",
          "winRate",
          "roas",
        ],
        limit: 25,
      },
      {
        collection: "closedLoop.grains.creative",
        kind: "creative",
        fields: [
          "creativeName",
          "creativeId",
          "spend",
          "leads",
          "crmMatched",
          "qualified",
          "quotations",
          "won",
          "revenue",
          "cpl",
          "costPerQualified",
          "winRate",
          "roas",
        ],
        limit: 25,
      },
    ],
    freshnessPaths: ["generatedAt", "kpis.spendThrough", "closedLoop.refresh.finishedAt"],
    caveats: [
      t(
        "الحملة والإعلان والمادة تُنسب بالمعرّف الدقيق فقط؛ غير المعروف يبقى غير معروف ولا يُسمى عضويًا.",
        "Campaigns, ads and creatives are credited by exact ID only; unknown stays unknown and is never called organic.",
      ),
      t(
        "أرقام Meta المجمّعة (عملاء المنصة) تقارير وليست سجلات، ولا تُضاف إلى الأحداث.",
        "Meta aggregate lead totals are platform reporting, not records, and are never added to events.",
      ),
      t(
        "نسب الجودة والفوز مقامها العملاء المطابقون في CRM فقط؛ العميل غير المطابق نتيجته غير معروفة ولا يُحسب خسارة.",
        "Quality and win rates use CRM-matched leads as the denominator; an unmatched lead has an unknown outcome and is never counted as lost.",
      ),
      t(
        "الأصل (فيديو أو صورة) مؤشر تقارير فقط؛ التحويل يُنسب للمادة الإعلانية وليس لأصل بعينه.",
        "An asset (video or image) is a reporting signal only; conversions are credited to the creative, never to one asset.",
      ),
    ],
  },
  {
    id: "attribution",
    /**
     * `/landing-pages` is the same question one step earlier in the journey —
     * where a visit came from and what it did — so it resolves here rather
     * than being left without a contract, which is what it shipped with.
     */
    routes: ["/attribution", "/landing-pages"],
    section: "campaigns",
    title: t("إسناد محادثات واتساب", "Conversation attribution"),
    status: "CONNECTED",
    sensitivity: "personal",
    views: [
      { id: "conversations", title: t("المحادثات", "Conversations") },
      { id: "landing", title: t("صفحات الهبوط", "Landing pages") },
    ],
    defaultViews: ["conversations"],
    operations: ["summary", "list"],
    filters: [
      ...PERIOD_FILTERS,
      "platform",
      "source",
      "medium",
      "campaignId",
      "adsetId",
      "adId",
      "branchId",
      "inboxId",
      "agentId",
      "method",
      "confidence",
      "crmStatus",
    ],
    entities: ["campaign", "source"],
    sources: [
      {
        endpoint: "/api/attribution/summary",
        as: "root",
        required: true,
        operations: ["summary"],
        why: "Evidence-backed attribution totals, campaign breakdowns, spend coverage and trend.",
        summaryPaths: ["totals", "campaigns", "trend"],
      },
      {
        endpoint: "/api/attribution/conversations",
        as: "root",
        required: true,
        operations: ["list"],
        why: "The bounded conversation rows behind attribution totals and CRM outcomes.",
        summaryPaths: ["total"],
      },
      {
        endpoint: "/api/landing-attribution/summary",
        as: "landing",
        required: false,
        views: ["landing"],
        why: "Landing-page views, form starts, submissions and the step rates between them, by first or latest touch.",
        summaryPaths: ["totals", "pages"],
      },
    ],
    rows: [
      {
        collection: "rows",
        kind: "conversation attribution",
        fields: [
          "conversation_id",
          "latest_touch_at",
          "platform",
          "source",
          "medium",
          "campaign_name",
          "campaign_id",
          "branch_name",
          "branch_id",
          "attribution_method",
          "confidence",
          "crm_status",
          "crm_won",
          "revenue",
        ],
        limit: 50,
      },
    ],
    freshnessPaths: ["trend"],
    caveats: [
      t(
        "المصدر غير المعروف يفضل غير معروف؛ النظام لا يحوله تلقائيًا إلى أورجانيك.",
        "Unknown attribution stays unknown; the system never silently reclassifies it as organic.",
      ),
      t(
        "الصرف وCPL وCPA وROAS لا يظهروا إلا عند تطابق معرّف الحملة تطابقًا دقيقًا.",
        "Spend, CPL, CPA and ROAS appear only when campaign IDs match exactly.",
      ),
    ],
  },
  {
    id: "organic",
    routes: ["/organic"],
    section: "social",
    title: t("الأورجانيك", "Organic"),
    status: "CONNECTED",
    sensitivity: "internal",
    views: [],
    operations: ["summary", "list"],
    filters: [...PERIOD_FILTERS, "source", "course", "salesTeam"],
    entities: ["source", "course"],
    sources: [
      {
        endpoint: "/api/organic",
        as: "root",
        required: true,
        why: "Leads and sales that arrived with no ad spend behind them.",
        summaryPaths: [
          "counts",
          "health",
          "health.accountingDirect",
          "health.crmExclusions",
          "health.lostExclusions",
          "insights.bestConversionCourse",
          "insights.topLeadSource",
          "insights.topRevenueCourse",
          "insights.topRevenueSource",
          "insights.topSalesperson",
          "insights.topTeam",
        ],
      },
    ],
    rows: [
      {
        collection: "sources",
        kind: "source",
        fields: ["name", "label", "leads", "won", "revenue", "conversionRate"],
        limit: 25,
      },
      {
        collection: "courses",
        kind: "course",
        fields: ["name", "label", "leads", "won", "revenue", "conversionRate"],
        limit: 25,
      },
    ],
    freshnessPaths: ["health"],
    caveats: [
      t(
        "الأورجانيك مالوش إنفاق، فمينفعش يتقاس بـROAS.",
        "Organic has no spend, so it cannot be measured with ROAS.",
      ),
    ],
  },
  {
    id: "guide",
    routes: ["/guide"],
    section: "support",
    title: t("الدليل", "Guide"),
    status: "NOT_APPLICABLE",
    sensitivity: "public",
    views: [],
    operations: [],
    filters: [],
    entities: [],
    sources: [],
    note: "Documentation page. No analytics to retrieve.",
  },
];

// --- Lookups -----------------------------------------------------------------

const BY_ID = new Map(SURFACE_CONTRACTS.map((surface) => [surface.id, surface]));
const BY_ROUTE = new Map<string, SurfaceContract>();
for (const surface of SURFACE_CONTRACTS) {
  for (const route of surface.routes) BY_ROUTE.set(route, surface);
}

export const contractById = (id: string): SurfaceContract | null => BY_ID.get(id) ?? null;

export function contractForRoute(pathname: string): SurfaceContract | null {
  const normalized = (pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
  return (
    BY_ROUTE.get(normalized) ??
    SURFACE_CONTRACTS.find((surface) =>
      surface.routes.some((route) => route !== "/" && normalized.startsWith(`${route}/`)),
    ) ??
    null
  );
}

/**
 * The sources that actually apply to one request.
 *
 * This is the whole fix for `endpoints[0]`: a view or an operation narrows the
 * set, and everything that survives is fetched and merged. A source gated to a
 * view the caller did not ask for is skipped, not silently substituted.
 */
export function sourcesFor(
  surface: SurfaceContract,
  options: {
    view?: string | null;
    operation?: SurfaceOperation;
    args?: Record<string, string>;
  } = {},
): SurfaceSource[] {
  const { view = null, operation = "summary", args = {} } = options;
  /**
   * An unnamed view means the surface's default set, never "no views at all".
   */
  const activeViews: readonly string[] = view
    ? [view]
    : (surface.defaultViews ?? surface.views.map((entry) => entry.id));
  return surface.sources.filter((source) => {
    if (source.views && !source.views.some((declared) => activeViews.includes(declared))) {
      return false;
    }
    if (source.operations && !source.operations.includes(operation)) return false;
    // A source that needs an argument nobody supplied is skipped rather than
    // called into a 400 — but only when it is optional. A required one that is
    // missing its argument is a caller error and must surface as one.
    if (source.requiredArgs?.length && !source.required) {
      return source.requiredArgs.every((key) => Boolean(args[key]));
    }
    return true;
  });
}

/** Every view id a surface declares, plus the implicit default. */
export const viewIds = (surface: SurfaceContract): string[] => surface.views.map((v) => v.id);

/** The operations a view supports — its own, or the surface's. */
export function operationsFor(surface: SurfaceContract, view?: string | null): SurfaceOperation[] {
  const found = view ? surface.views.find((v) => v.id === view) : null;
  return [...(found?.operations ?? surface.operations)];
}

/** Standing caveats for a surface, plus anything the chosen view adds. */
export function caveatsFor(surface: SurfaceContract, view?: string | null): Bilingual[] {
  const found = view ? surface.views.find((v) => v.id === view) : null;
  return [...(surface.caveats ?? []), ...(found?.caveats ?? [])];
}

/**
 * Endpoints an agent must never call.
 *
 * Everything that publishes, imports, recalculates, refreshes, ingests or
 * sends. Read intelligence is the whole of this phase; a mutation reached by a
 * misread sentence is not a risk worth carrying.
 */
export const AGENT_FORBIDDEN_ENDPOINTS = [
  "/api/pricing.publish",
  "/api/pricing.recalculate",
  "/api/pricing.import.preview",
  "/api/refresh",
  "/api/ingest.dataset",
  "/api/telegram.send-daily",
  "/api/telegram.send-course-alerts",
  "/api/telegram.setup",
  "/api/telegram.preview",
  "/api/telegram.webhook",
  "/api/chatwoot.webhook",
  "/api/auth.sso",
  "/api/accounting-export",
  "/api/employee-call-recording",
  "/api/employee-call-detail",
] as const;
