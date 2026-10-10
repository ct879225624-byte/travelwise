import { PromotionCard } from "@/components/promotion-card";
import { SectionHeading } from "@/components/section-heading";
import { listPromotions } from "@/modules/intelligence/service";

export const dynamic = "force-dynamic";

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const params = await searchParams;
  const promotions = await listPromotions({ search: params.q, category: params.category });
  return <section className="mx-auto max-w-6xl px-5 py-12 sm:py-16 lg:px-8"><SectionHeading eyebrow="Intelligence" title="发现值得核对的优惠" description="公开情报会标明来源、规则版本和 DEMO 状态。任何资格或叠加关系未知时，页面会保留未知。" /><form className="mt-8 flex flex-col gap-3 sm:flex-row"><input name="q" defaultValue={params.q} placeholder="搜索活动标题" className="rounded-xl border border-line bg-surface px-4 py-3 text-sm" /><input name="category" defaultValue={params.category} placeholder="类别筛选（如住宿积分）" className="rounded-xl border border-line bg-surface px-4 py-3 text-sm" /><button className="rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white">搜索</button></form><p className="mt-6 rounded-2xl border border-line bg-surface px-4 py-3 text-sm font-semibold text-muted">{promotions.length} 条公开情报</p>{promotions.length ? <div className="mt-5 grid gap-5 md:grid-cols-2">{promotions.map((promotion) => <PromotionCard key={promotion.id} promotion={promotion} />)}</div> : <p className="mt-8 text-sm text-muted">暂无公开活动。</p>}</section>;
}
