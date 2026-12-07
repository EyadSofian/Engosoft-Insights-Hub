import { Card, SectionTitle } from "@/components/ui-bits";
import { fmtNum, fmtPct, fmtUSDFull } from "@/lib/i18n";
import { DECEMBER_2026_SOURCE, MEDIA_PLANS } from "@/lib/media-plan";

export function DecemberPlanDetails({ lang }: { lang: "ar" | "en" }) {
  const ar = lang === "ar";
  const source = DECEMBER_2026_SOURCE;
  const original = MEDIA_PLANS["2026-12"];
  const website = original.additionalActivities.find((row) => row.key === "website")!;
  const youtube = original.additionalActivities.find((row) => row.key === "youtube")!;
  const table = "w-full min-w-[480px] text-xs";
  const header = "bg-surface-2 text-text-muted";
  const cell = "px-3 py-2 text-start";
  const figure = "num whitespace-nowrap px-3 py-2 text-end";

  return (
    <Card>
      <SectionTitle
        hint={
          ar
            ? "تفاصيل ملف ديسمبر الأصلي. التوزيعات والاختبارات جزء من الميزانية، مش مبالغ إضافية."
            : "Original December PDF. The allocations and tests are parts of the budget, not extra spend."
        }
      >
        {ar
          ? "تفاصيل خطة ديسمبر · الأسواق والمنصات والاختبارات"
          : "December plan · markets, platforms and tests"}
      </SectionTitle>
      <div className="grid gap-3 text-xs sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface-2 p-3">
          <b>{ar ? "وحدة الموقع" : "Website unit"}</b>
          <p className="mt-2 text-text-muted">
            {fmtUSDFull(website.budgetUsd)}{" "}
            {ar ? "ميزانية لتحقيق مبيعات" : "budget for a sales target of"}{" "}
            {fmtUSDFull(website.target)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface-2 p-3">
          <b>YouTube</b>
          <p className="mt-2 text-text-muted">
            {fmtUSDFull(youtube.budgetUsd)} · {fmtNum(youtube.target ?? 0)}{" "}
            {ar ? "ليد مستقل" : "separate leads"}
          </p>
          <p className="mt-1 text-text-muted">
            {source.youtubeTargets.map((row) => `${row.course}: ${fmtNum(row.leads)}`).join(" · ")}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface-2 p-3">
          <b>{ar ? "براندينج · اكتساب متابعين" : "Branding · follower acquisition"}</b>
          <p className="mt-2 text-text-muted">
            {source.brandingAllocations
              .map((row) => `${row.platform}: ${fmtUSDFull(row.budgetUsd)}`)
              .join(" · ")}
          </p>
        </div>
      </div>

      <details className="mt-4 rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-semibold text-brand">
          {ar ? "توزيع الأسواق وقنوات كل كورس" : "Market split and channels by course"}
        </summary>
        <dl className="mt-3 grid gap-2 sm:grid-cols-3">
          {source.markets.map((row) => (
            <div key={row.en} className="rounded-lg bg-surface-2 p-3 text-xs">
              <dt className="font-semibold">{ar ? row.ar : row.en}</dt>
              <dd className="num mt-1 text-text-muted">
                {fmtPct(row.share, 0)} · {fmtUSDFull(row.budgetUsd)}
              </dd>
            </div>
          ))}
        </dl>
        <p className="my-3 text-xs text-text-muted">
          {ar
            ? "Meta للاكتساب الأساسي، TikTok لاختبار الجودة، Google Search لنية البحث، وLinkedIn لـCFM وCMRP. Snapchat متوقف في الخطة."
            : "Meta is the main acquisition channel, TikTok tests lead quality, Google captures search intent, and LinkedIn is for CFM and CMRP. Snapchat is paused in the plan."}
        </p>
        <div className="overflow-x-auto">
          <table className={table}>
            <thead className={header}>
              <tr>
                <th scope="col" className={cell}>
                  {ar ? "الكورس" : "Course"}
                </th>
                <th scope="col" className={cell}>
                  {ar ? "قنوات التنفيذ" : "Delivery channels"}
                </th>
                <th scope="col" className={cell}>
                  {ar ? "اختبارات الجودة" : "Quality tests"}
                </th>
              </tr>
            </thead>
            <tbody>
              {source.courseChannels.map((row) => (
                <tr key={row.key} className="border-b border-border last:border-0">
                  <th scope="row" className={cell}>
                    {original.courses.find((item) => item.key === row.key)?.label}
                  </th>
                  <td className={cell}>{row.channels.join(" · ")}</td>
                  <td className={cell}>{row.tests.join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <details className="mt-3 rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-semibold text-brand">
          {ar
            ? "جدول اختبارات ديسمبر ومعايير التقييم"
            : "December test calendar and evaluation rules"}
        </summary>
        <div className="mt-3 overflow-x-auto">
          <table className={table}>
            <thead className={header}>
              <tr>
                <th scope="col" className={cell}>
                  {ar ? "الاختبار" : "Test"}
                </th>
                <th scope="col" className={cell}>
                  {ar ? "الكورسات" : "Courses"}
                </th>
                <th scope="col" className={figure}>
                  {ar ? "الميزانية" : "Budget"}
                </th>
                <th scope="col" className={figure}>
                  {ar ? "ديسمبر" : "December"}
                </th>
              </tr>
            </thead>
            <tbody>
              {source.qualityTests.map((row) => (
                <tr key={row.name} className="border-b border-border last:border-0">
                  <th scope="row" className={cell}>
                    {row.name}
                  </th>
                  <td className={cell}>{row.courses}</td>
                  <td className={figure}>{fmtUSDFull(row.budgetUsd)}</td>
                  <td className={figure} dir="ltr">
                    {row.startDay}–{row.endDay}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-text-muted">
          {ar
            ? "قواعد الخطة: أقل عينة للحكم 50 ليد. التوسّع لو تكلفة الليد المؤهل (CPQL) أفضل من Meta أو فيه بيع فعلي. الإيقاف عند CPQL فوق 150% أو صرف ضعف CPQL بدون ليد مؤهل. دي معايير مراجعة، مش أوامر تلقائية للحملات."
            : "Plan rules: judge after at least 50 leads. Scale if cost per qualified lead (CPQL) beats Meta or there is an actual sale. Stop if CPQL exceeds the plan’s 150% threshold or spend reaches twice CPQL without a qualified lead. These are review criteria, not automated campaign actions."}
        </p>
      </details>
      <p className="mt-3 text-xs text-text-muted">
        {ar
          ? `الملف كاتب ≈ ${source.dailyCourseLeadsApprox} ليد يوميًا للدورات. المسؤولون غير مذكورين؛ هدف الموقع ويوتيوب منفصل عن الكروت الرئيسية.`
          : `The PDF quotes ≈ ${source.dailyCourseLeadsApprox} course leads per day. Owners are not specified; Website and YouTube goals are separate from the main KPIs.`}
      </p>
    </Card>
  );
}
