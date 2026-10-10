import Link from "next/link";
import { ArrowUpRight, CalendarDays, CircleAlert, Coins } from "lucide-react";
import type { PublicPromotion } from "@/modules/intelligence/model";
import { getPromotionState } from "@/modules/intelligence/model";
import { formatInstant } from "@/shared/time";
import { Card } from "@/components/ui/card";

export function DemoMark() {
  return <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-extrabold tracking-[.08em] text-amber-800"><CircleAlert size={12} />DEMO</span>;
}

export function PromotionCard({ promotion }: Readonly<{ promotion: PublicPromotion }>) {
  const state = getPromotionState(promotion);
  return (
    <Card role="article" className="group flex h-full flex-col rounded-3xl p-5 shadow-[0_10px_35px_rgba(23,72,61,.05)] transition hover:-translate-y-0.5 hover:border-brand/35 hover:shadow-[0_16px_40px_rgba(23,72,61,.11)] sm:p-6" data-testid="promotion-card">
      <div className="flex items-start justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-surface-soft px-2.5 py-1 text-[11px] font-bold text-brand">{promotion.category}</span>{promotion.isDemo && <DemoMark />}</div><span className="text-xs font-semibold text-muted">{state}</span></div>
      <h3 className="mt-5 text-xl font-bold leading-tight tracking-[-.02em] text-brand-deep">{promotion.title}</h3>
      <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted">{promotion.summary}</p>
      <div className="mt-5 space-y-2 border-t border-line pt-4 text-xs text-muted">
        <div className="flex items-center gap-2"><Coins size={15} className="text-accent" /><span>{promotion.programName} · {promotion.pointsName}</span></div>
        <div className="flex items-center gap-2"><CalendarDays size={15} className="text-brand" /><span>截至 {promotion.endsAt ? formatInstant(promotion.endsAt, promotion.timeZone) : "未知"}</span></div>
      </div>
      <Link href={`/discover/${promotion.slug}`} className="focus-ring mt-6 inline-flex items-center justify-between rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white transition hover:bg-brand-deep">查看规则与证据<ArrowUpRight size={17} /></Link>
    </Card>
  );
}
