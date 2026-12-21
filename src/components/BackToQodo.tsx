import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Lang } from "@/lib/i18n";

const QODO_WORKSPACE_HOME = "https://qodo-production.up.railway.app/";

/** Insights is opened as a top-level page by Qodo SSO, not in Qodo's frame. */
export function BackToQodo({ lang }: { lang: Lang }) {
  const arabic = lang === "ar";
  const Arrow = arabic ? ArrowRight : ArrowLeft;
  const label = arabic ? "رجوع إلى مساحة عمل Qodo" : "Back to Qodo workspace";

  return (
    <a
      href={QODO_WORKSPACE_HOME}
      aria-label={label}
      title={label}
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-brand/30 bg-brand-soft px-2.5 text-[13px] font-semibold text-text hover:border-brand/60 hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-3"
    >
      <Arrow size={16} className="shrink-0 text-brand" aria-hidden="true" />
      <span className="hidden xl:inline">{arabic ? "رجوع إلى" : "Back to"} </span>
      <span dir="ltr">Qodo</span>
    </a>
  );
}
