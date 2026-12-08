import { createFileRoute } from "@tanstack/react-router";
import { Linkedin, RefreshCw } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useApi } from "@/lib/use-api";

export const Route = createFileRoute("/linkedin-ads")({ component: LinkedInAds });

type Metrics = { spend: number; impressions: number; clicks: number };
type ConnectedReport = {
  canConnect: boolean;
  state: "connected";
  currency: string;
  from: string;
  to: string;
  totals: Metrics;
  rows: (Metrics & { date: string })[];
};
type Report = { canConnect: boolean; state: "not-connected" } | ConnectedReport;

function LinkedInAds() {
  const { lang } = useI18n();
  const a = lang === "ar";
  const { data, isLoading, error, refetch, isFetching } = useApi<Report>("/api/linkedin/report");
  const report: ConnectedReport | null =
    data?.state === "connected" ? (data as ConnectedReport) : null;
  const number = (n: number) => new Intl.NumberFormat(a ? "ar-EG" : "en-US").format(n);
  const money = (n: number) =>
    new Intl.NumberFormat(a ? "ar-EG" : "en-US", {
      style: "currency",
      currency: report?.currency ?? "USD",
    }).format(n);
  const percent = (n: number) =>
    new Intl.NumberFormat(a ? "ar-EG" : "en-US", {
      style: "percent",
      maximumFractionDigits: 2,
    }).format(n);
  const connected = report && !error;
  const metrics = connected
    ? [
        [a ? "صرف الإعلانات" : "Ad spend", money(report.totals.spend)],
        [a ? "مرات الظهور" : "Impressions", number(report.totals.impressions)],
        [a ? "النقرات" : "Clicks", number(report.totals.clicks)],
        [
          "CTR",
          report.totals.impressions
            ? percent(report.totals.clicks / report.totals.impressions)
            : "—",
        ],
        ["CPC", report.totals.clicks ? money(report.totals.spend / report.totals.clicks) : "—"],
      ]
    : [];

  return (
    <div className="mx-auto grid w-full gap-5">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#0A55BC] p-6 text-white md:p-8">
        <div className="flex items-start gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/15">
            <Linkedin aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold md:text-3xl">
              {a ? "إعلانات LinkedIn" : "LinkedIn Ads"}
            </h1>
            <p className="mt-1 text-sm text-white/85">
              {a
                ? "أداء حساب إعلانات Engosoft مباشرة من LinkedIn حسب الفترة المختارة."
                : "Engosoft’s ad account performance, directly from LinkedIn for the selected dates."}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={isFetching}
          onClick={() => void refetch()}
          className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold disabled:opacity-60"
        >
          <RefreshCw size={15} aria-hidden="true" />
          {a ? "تحديث" : "Refresh"}
        </button>
      </header>
      {isLoading && (
        <p role="status" className="rounded-2xl border bg-card p-6">
          {a ? "جارٍ قراءة التقرير من LinkedIn…" : "Reading the report from LinkedIn…"}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-2xl border bg-card p-6">
          {error.message}
        </p>
      )}
      {!error && data?.state === "not-connected" && (
        <section className="rounded-2xl border bg-card p-6">
          <h2 className="text-lg font-bold">
            {a ? "الربط يحتاج تفعيل" : "Connection needs authorization"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {a
              ? "أرقام الحملة لن تظهر إلا بعد حفظ تفويض القراءة لحساب LinkedIn."
              : "Metrics will appear after an administrator authorizes read-only reporting."}
          </p>
          {data.canConnect && (
            <form action="/api/linkedin/connect" method="post" className="mt-4">
              <button
                type="submit"
                className="rounded-full bg-[#0A55BC] px-5 py-2 text-sm font-semibold text-white"
              >
                {a ? "فعّل قراءة LinkedIn Ads" : "Authorize LinkedIn Ads reporting"}
              </button>
            </form>
          )}
        </section>
      )}
      {connected && (
        <>
          <p className="text-sm text-muted-foreground" dir="ltr">
            {report.from} → {report.to} · {report.currency}
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {metrics.map(([label, value]) => (
              <div key={label} className="rounded-2xl border bg-card p-4">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
          <section className="overflow-hidden rounded-2xl border bg-card">
            <h2 className="px-5 py-4 text-lg font-bold">
              {a ? "الأداء اليومي" : "Daily performance"}
            </h2>
            {report.rows.length ? (
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-sm">
                  <thead className="bg-muted/50 text-muted-foreground">
                    <tr>
                      {[
                        a ? "اليوم" : "Date",
                        a ? "الإنفاق" : "Spend",
                        a ? "الظهور" : "Impressions",
                        a ? "النقرات" : "Clicks",
                      ].map((v) => (
                        <th key={v} scope="col" className="px-5 py-3 text-start">
                          {v}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((row) => (
                      <tr key={row.date} className="border-t tabular-nums">
                        <th scope="row" className="px-5 py-3 text-start" dir="ltr">
                          {row.date}
                        </th>
                        <td className="px-5 py-3">{money(row.spend)}</td>
                        <td className="px-5 py-3">{number(row.impressions)}</td>
                        <td className="px-5 py-3">{number(row.clicks)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-5 pb-5 text-sm text-muted-foreground">
                {a
                  ? "LinkedIn لم يُرجع نشاطًا في الفترة دي."
                  : "LinkedIn did not report activity for these dates."}
              </p>
            )}
          </section>
          <p className="text-xs text-muted-foreground">
            {a
              ? "المصدر: LinkedIn Ads Reporting. فلتر التاريخ فقط ينطبق هنا؛ النتائج لا تشمل Odoo أو المنصات الأخرى."
              : "Source: LinkedIn Ads Reporting. Only the date filter applies. Odoo and other platforms are not included."}
          </p>
        </>
      )}
    </div>
  );
}
